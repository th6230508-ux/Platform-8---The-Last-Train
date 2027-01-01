import crypto from 'node:crypto';
import express from 'express';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { createInitialEnemies, stepEnemies, type EnemyRuntime, type NoiseEvent } from './src/shared/enemyAI.ts';
import {
  tryDropItem,
  tryInteractDoor,
  tryInteractStation,
  tryPickupItem,
  tryToggleHide,
  type WorldSimState,
} from './src/shared/gameLogic.ts';
import { getFloorYAt, resolveEntityCollision } from './src/shared/mapData.ts';
import { generateValidatedPuzzle } from './src/shared/puzzles.ts';
import {
  CHARACTER_PRESETS,
  DIFFICULTIES,
  FIXED_MAX_DAYS,
  type ChatMessage,
  type DifficultyId,
  type DoorState,
  type EnemyConfig,
  type EnemyType,
  type MatchSnapshot,
  type PlayerNetworkState,
  type PuzzleProgressState,
  type RoomStatePayload,
  type RoomSummary,
  type WorldItemState,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const DAY_DURATION_SEC = 180; // 3 minutes per day in multiplayer; 5 days = 15m max match

// ==================== LOCAL ACCOUNT SERVER REGISTRY (IN-MEMORY + SECURE HASHING) ====================
interface AccountRecord {
  username: string;
  usernameLower: string;
  salt: string;
  passwordHash: string;
  characterId: string;
  createdAt: number;
}

const accounts = new Map<string, AccountRecord>();
const sessions = new Map<string, { username: string; createdAt: number }>();

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

// ==================== MULTIPLAYER ROOM & MATCH STATE ====================
interface RoomPlayer {
  id: string;
  username: string;
  characterId: string;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  reconnectToken: string;
  ws: WebSocket | null;
}

interface RoomMatch {
  day: number;
  maxDays: number;
  difficulty: DifficultyId;
  enemiesEnabled: EnemyConfig;
  phase: 'day_intro' | 'playing' | 'day_transition' | 'escaped' | 'game_over';
  phaseTimer: number;
  dayClock: number;
  players: Record<string, PlayerNetworkState>;
  enemies: Record<EnemyType, EnemyRuntime>;
  items: WorldItemState[];
  doors: Record<string, DoorState>;
  puzzles: PuzzleProgressState;
  noises: NoiseEvent[];
  winnerNames: string[];
  eliminatedReason?: string;
}

interface GameRoom {
  id: string;
  name: string;
  hasPassword: boolean;
  passwordSalt?: string;
  passwordHash?: string;
  hostId: string;
  difficulty: DifficultyId;
  enemies: EnemyConfig;
  status: 'lobby' | 'playing' | 'ended';
  players: Map<string, RoomPlayer>;
  chat: ChatMessage[];
  match: RoomMatch | null;
  lastTickMs: number;
}

const rooms = new Map<string, GameRoom>();
const wsToClient = new Map<WebSocket, { playerId: string; roomId: string | null }>();

function sanitizeText(str: unknown, maxLen: number): string {
  if (typeof str !== 'string') return '';
  return str.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function toRoomSummary(room: GameRoom): RoomSummary {
  const host = room.players.get(room.hostId);
  return {
    id: room.id,
    name: room.name,
    hostName: host?.username ?? 'Host',
    hasPassword: room.hasPassword,
    playerCount: room.players.size,
    maxPlayers: 4,
    difficulty: room.difficulty,
    enemies: { ...room.enemies },
    status: room.status,
  };
}

function toRoomPayload(room: GameRoom): RoomStatePayload {
  return {
    room: toRoomSummary(room),
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      username: p.username,
      characterId: p.characterId,
      ready: p.ready,
      isHost: p.isHost,
      connected: p.connected,
    })),
    chat: room.chat.slice(-60),
  };
}

function sendToClient(ws: WebSocket | null, type: string, payload: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, payload }));
  }
}

function broadcastRoom(room: GameRoom, type: string, payload: unknown) {
  const raw = JSON.stringify({ type, payload });
  for (const p of room.players.values()) {
    if (p.ws && p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(raw);
    }
  }
}

function addSystemChat(room: GameRoom, text: string) {
  room.chat.push({
    id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    sender: 'Manor',
    text,
    timestamp: Date.now(),
    system: true,
  });
  if (room.chat.length > 80) room.chat.shift();
}

function startMatchForRoom(room: GameRoom) {
  const generated = generateValidatedPuzzle(room.difficulty);
  const players: Record<string, PlayerNetworkState> = {};

  const spawns = [
    { x: 7.2, y: 3.4, z: 4.5 },
    { x: 8.6, y: 3.4, z: 4.5 },
    { x: 7.2, y: 3.4, z: 6.2 },
    { x: 8.6, y: 3.4, z: 6.2 },
  ];

  let idx = 0;
  for (const rp of room.players.values()) {
    const sp = spawns[idx % spawns.length];
    idx++;
    players[rp.id] = {
      id: rp.id,
      username: rp.username,
      characterId: rp.characterId,
      x: sp.x,
      y: sp.y,
      z: sp.z,
      yaw: Math.PI,
      pitch: 0,
      crouching: false,
      hidingSpotId: null,
      heldItem: null,
      alive: true,
      escaped: false,
      flashlightOn: true,
      isHost: rp.isHost,
      ready: rp.ready,
    };
  }

  room.status = 'playing';
  room.match = {
    day: 1,
    maxDays: FIXED_MAX_DAYS,
    difficulty: room.difficulty,
    enemiesEnabled: { ...room.enemies },
    phase: 'day_intro',
    phaseTimer: 3.2,
    dayClock: DAY_DURATION_SEC,
    players,
    enemies: createInitialEnemies(room.difficulty, room.enemies),
    items: generated.items,
    doors: generated.doors,
    puzzles: generated.puzzles,
    noises: [],
    winnerNames: [],
  };
  room.lastTickMs = Date.now();
  broadcastRoom(room, 'match_started', buildMatchSnapshot(room.match));
}

function buildMatchSnapshot(match: RoomMatch): MatchSnapshot {
  return {
    day: match.day,
    maxDays: match.maxDays,
    difficulty: match.difficulty,
    enemiesEnabled: match.enemiesEnabled,
    phase: match.phase,
    phaseTimer: match.phaseTimer,
    players: match.players,
    enemies: {
      granny: match.enemies.granny.state,
      grandpa: match.enemies.grandpa.state,
      slendrina: match.enemies.slendrina.state,
    },
    items: match.items,
    doors: match.doors,
    puzzles: match.puzzles,
    winnerNames: match.winnerNames,
    eliminatedReason: match.eliminatedReason,
  };
}

function removePlayerFromRoom(playerId: string, roomId: string, reason = 'left') {
  const room = rooms.get(roomId);
  if (!room) return;
  const player = room.players.get(playerId);
  if (!player) return;

  room.players.delete(playerId);
  addSystemChat(room, `${player.username} ${reason} the room.`);

  if (room.players.size === 0) {
    rooms.delete(roomId);
    return;
  }

  // Host migration if host departed
  if (room.hostId === playerId) {
    const nextHost = Array.from(room.players.values())[0];
    if (nextHost) {
      nextHost.isHost = true;
      room.hostId = nextHost.id;
      addSystemChat(room, `${nextHost.username} is now the Host.`);
    }
  }

  if (room.match && room.match.players[playerId]) {
    // Drop their held item so teammates aren't softlocked
    const sim: WorldSimState = {
      players: room.match.players,
      items: room.match.items,
      doors: room.match.doors,
      puzzles: room.match.puzzles,
    };
    tryDropItem(sim, playerId);
    room.match.players[playerId].alive = false;
    checkMatchEnd(room);
  }

  broadcastRoom(room, 'room_state', toRoomPayload(room));
}

function checkMatchEnd(room: GameRoom) {
  const match = room.match;
  if (!match || match.phase === 'escaped' || match.phase === 'game_over') return;

  const allPlayers = Object.values(match.players);
  const alive = allPlayers.filter((p) => p.alive && !p.escaped);
  const escaped = allPlayers.filter((p) => p.escaped);

  if (escaped.length > 0 && alive.length === 0) {
    match.phase = 'escaped';
    match.winnerNames = escaped.map((p) => p.username);
    room.status = 'ended';
    broadcastRoom(room, 'match_snapshot', buildMatchSnapshot(match));
    return;
  }

  if (alive.length === 0 && escaped.length === 0) {
    match.phase = 'game_over';
    match.eliminatedReason = 'All survivors were eliminated inside Hollow Manor.';
    room.status = 'ended';
    broadcastRoom(room, 'match_snapshot', buildMatchSnapshot(match));
  }
}

function advanceDay(room: GameRoom) {
  const match = room.match;
  if (!match) return;
  if (match.day >= FIXED_MAX_DAYS) {
    match.phase = 'game_over';
    match.eliminatedReason = 'Nightfall of Day 5 claimed the remaining survivors.';
    room.status = 'ended';
    broadcastRoom(room, 'match_snapshot', buildMatchSnapshot(match));
    return;
  }

  match.day += 1;
  match.phase = 'day_intro';
  match.phaseTimer = 3.2;
  match.dayClock = DAY_DURATION_SEC;

  const spawns = [
    { x: 7.2, y: 3.4, z: 4.5 },
    { x: 8.6, y: 3.4, z: 4.5 },
    { x: 7.2, y: 3.4, z: 6.2 },
    { x: 8.6, y: 3.4, z: 6.2 },
  ];
  let i = 0;
  for (const p of Object.values(match.players)) {
    if (p.alive && !p.escaped) {
      const sp = spawns[i % spawns.length];
      i++;
      p.x = sp.x;
      p.y = sp.y;
      p.z = sp.z;
      p.hidingSpotId = null;
    }
  }
  // Reset enemy positions for new day
  match.enemies = createInitialEnemies(match.difficulty, match.enemiesEnabled);
  broadcastRoom(room, 'match_snapshot', buildMatchSnapshot(match));
}

// ==================== SERVER AUTHORITATIVE MATCH LOOP (20Hz) ====================
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    const match = room.match;
    if (!match || room.status !== 'playing') continue;

    const dt = Math.min(0.1, (now - room.lastTickMs) / 1000);
    room.lastTickMs = now;

    if (match.phase === 'day_intro') {
      match.phaseTimer -= dt;
      if (match.phaseTimer <= 0) {
        match.phase = 'playing';
      }
      broadcastRoom(room, 'match_snapshot', buildMatchSnapshot(match));
      continue;
    }

    if (match.phase !== 'playing') continue;

    match.dayClock -= dt;
    if (match.dayClock <= 0) {
      advanceDay(room);
      continue;
    }

    // Expire old noise events (> 3s)
    match.noises = match.noises.filter((n) => now - n.time < 3000);

    const doorOpenState: Record<string, boolean> = {};
    for (const [k, d] of Object.entries(match.doors)) {
      doorOpenState[k] = d.isOpen;
    }

    stepEnemies(
      match.enemies,
      match.players,
      doorOpenState,
      match.noises,
      match.difficulty,
      dt,
      {
        onPlayerCaught: (playerId, byEnemy) => {
          const p = match.players[playerId];
          if (!p || !p.alive) return;
          const sim: WorldSimState = {
            players: match.players,
            items: match.items,
            doors: match.doors,
            puzzles: match.puzzles,
          };
          tryDropItem(sim, playerId);
          p.alive = false;
          p.hidingSpotId = null;
          broadcastRoom(room, 'player_caught', { playerId, byEnemy, username: p.username });
          checkMatchEnd(room);
        },
        onGrandpaShot: (x, y, z, targetId, hit) => {
          broadcastRoom(room, 'grandpa_shot', { x, y, z, targetId, hit });
        },
        onSlendrinaAppear: (targetId, x, y, z) => {
          broadcastRoom(room, 'slendrina_appear', { targetId, x, y, z });
        },
      }
    );

    broadcastRoom(room, 'match_snapshot', buildMatchSnapshot(match));
  }
}, 50);

// ==================== EXPRESS + VITE MIDDLEWARE + WS SETUP ====================
async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.post('/api/accounts/register', (req, res) => {
    const username = sanitizeText(req.body?.username, 20);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const characterId = sanitizeText(req.body?.characterId, 24) || CHARACTER_PRESETS[0].id;

    if (username.length < 3) {
      res.status(400).json({ error: 'Username must be at least 3 characters.' });
      return;
    }
    if (password.length < 4) {
      res.status(400).json({ error: 'Password must be at least 4 characters.' });
      return;
    }

    const key = username.toLowerCase();
    if (accounts.has(key)) {
      res.status(409).json({ error: 'That username is already taken online.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    accounts.set(key, {
      username,
      usernameLower: key,
      salt,
      passwordHash,
      characterId,
      createdAt: Date.now(),
    });

    const token = crypto.randomBytes(24).toString('hex');
    sessions.set(token, { username, createdAt: Date.now() });
    res.json({ ok: true, username, characterId, token });
  });

  app.post('/api/accounts/login', (req, res) => {
    const username = sanitizeText(req.body?.username, 20);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const key = username.toLowerCase();

    const rec = accounts.get(key);
    if (!rec) {
      // Allow seamless first-time registration sync if client had an offline local account
      if (username.length >= 3 && password.length >= 4) {
        const salt = crypto.randomBytes(16).toString('hex');
        const passwordHash = hashPassword(password, salt);
        const charId = sanitizeText(req.body?.characterId, 24) || CHARACTER_PRESETS[0].id;
        accounts.set(key, {
          username,
          usernameLower: key,
          salt,
          passwordHash,
          characterId: charId,
          createdAt: Date.now(),
        });
        const token = crypto.randomBytes(24).toString('hex');
        sessions.set(token, { username, createdAt: Date.now() });
        res.json({ ok: true, username, characterId: charId, token });
        return;
      }
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    if (!verifyPassword(password, rec.salt, rec.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = crypto.randomBytes(24).toString('hex');
    sessions.set(token, { username: rec.username, createdAt: Date.now() });
    res.json({ ok: true, username: rec.username, characterId: rec.characterId, token });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values())
      .filter((r) => r.status === 'lobby')
      .map(toRoomSummary);
    res.json({ rooms: list });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const httpServer = createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    const playerId = `p_${crypto.randomBytes(6).toString('hex')}`;
    const reconnectToken = crypto.randomBytes(12).toString('hex');
    wsToClient.set(ws, { playerId, roomId: null });
    sendToClient(ws, 'welcome', { playerId, reconnectToken });

    ws.on('message', (raw) => {
      let msg: { type?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      const client = wsToClient.get(ws);
      if (!client) return;
      const p = msg.payload ?? {};

      switch (msg.type) {
        case 'list_rooms': {
          const list = Array.from(rooms.values())
            .filter((r) => r.status === 'lobby')
            .map(toRoomSummary);
          sendToClient(ws, 'rooms_list', { rooms: list });
          break;
        }

        case 'create_room': {
          const username = sanitizeText(p.username, 20) || 'Survivor';
          const characterId = sanitizeText(p.characterId, 24) || CHARACTER_PRESETS[0].id;
          const roomName = sanitizeText(p.roomName, 30) || `${username}'s Manor`;
          const hasPassword = Boolean(p.hasPassword);
          const password = typeof p.password === 'string' ? p.password : '';
          const difficulty = (DIFFICULTIES[p.difficulty as DifficultyId]
            ? p.difficulty
            : 'normal') as DifficultyId;
          const rawEnemies = (p.enemies ?? {}) as Partial<EnemyConfig>;
          const enemies: EnemyConfig = {
            granny: rawEnemies.granny !== false,
            grandpa: rawEnemies.grandpa !== false,
            slendrina: rawEnemies.slendrina !== false,
          };

          if (hasPassword && password.length < 1) {
            sendToClient(ws, 'error', { message: 'Enter a room password or turn Password OFF.' });
            return;
          }

          if (client.roomId) removePlayerFromRoom(client.playerId, client.roomId);

          const roomId = crypto.randomBytes(3).toString('hex').toUpperCase();
          const salt = hasPassword ? crypto.randomBytes(8).toString('hex') : undefined;
          const passwordHash =
            hasPassword && salt ? hashPassword(password, salt) : undefined;

          const room: GameRoom = {
            id: roomId,
            name: roomName,
            hasPassword,
            passwordSalt: salt,
            passwordHash,
            hostId: client.playerId,
            difficulty,
            enemies,
            status: 'lobby',
            players: new Map(),
            chat: [],
            match: null,
            lastTickMs: Date.now(),
          };

          room.players.set(client.playerId, {
            id: client.playerId,
            username,
            characterId,
            ready: false,
            isHost: true,
            connected: true,
            reconnectToken,
            ws,
          });
          addSystemChat(room, `${username} created room ${roomId}.`);
          rooms.set(roomId, room);
          client.roomId = roomId;
          sendToClient(ws, 'room_joined', toRoomPayload(room));
          break;
        }

        case 'join_room': {
          const roomId = sanitizeText(p.roomId, 12).toUpperCase();
          const username = sanitizeText(p.username, 20) || 'Survivor';
          const characterId = sanitizeText(p.characterId, 24) || CHARACTER_PRESETS[0].id;
          const password = typeof p.password === 'string' ? p.password : '';

          const room = rooms.get(roomId);
          if (!room) {
            sendToClient(ws, 'error', { message: 'Room not found.' });
            return;
          }
          if (room.status !== 'lobby') {
            sendToClient(ws, 'error', { message: 'Match is already in progress.' });
            return;
          }
          if (room.players.size >= 4) {
            sendToClient(ws, 'error', { message: 'Room is full (4/4 players).' });
            return;
          }
          if (room.hasPassword && room.passwordSalt && room.passwordHash) {
            if (!password || !verifyPassword(password, room.passwordSalt, room.passwordHash)) {
              sendToClient(ws, 'error', { message: 'Incorrect room password.' });
              return;
            }
          }

          // Enforce unique username inside room
          for (const existing of room.players.values()) {
            if (existing.username.toLowerCase() === username.toLowerCase()) {
              sendToClient(ws, 'error', { message: 'A player with that username is already in this room.' });
              return;
            }
          }

          if (client.roomId) removePlayerFromRoom(client.playerId, client.roomId);

          room.players.set(client.playerId, {
            id: client.playerId,
            username,
            characterId,
            ready: false,
            isHost: false,
            connected: true,
            reconnectToken,
            ws,
          });
          client.roomId = room.id;
          addSystemChat(room, `${username} joined the room.`);
          sendToClient(ws, 'room_joined', toRoomPayload(room));
          broadcastRoom(room, 'room_state', toRoomPayload(room));
          break;
        }

        case 'random_join': {
          const username = sanitizeText(p.username, 20) || 'Survivor';
          const characterId = sanitizeText(p.characterId, 24) || CHARACTER_PRESETS[0].id;

          const openRoom = Array.from(rooms.values()).find(
            (r) =>
              r.status === 'lobby' &&
              !r.hasPassword &&
              r.players.size < 4 &&
              !Array.from(r.players.values()).some(
                (ep) => ep.username.toLowerCase() === username.toLowerCase()
              )
          );

          if (!openRoom) {
            sendToClient(ws, 'error', {
              message: 'No open public rooms available right now. Create a new room!',
            });
            return;
          }

          if (client.roomId) removePlayerFromRoom(client.playerId, client.roomId);

          openRoom.players.set(client.playerId, {
            id: client.playerId,
            username,
            characterId,
            ready: false,
            isHost: false,
            connected: true,
            reconnectToken,
            ws,
          });
          client.roomId = openRoom.id;
          addSystemChat(openRoom, `${username} joined via Random Matchmaking.`);
          sendToClient(ws, 'room_joined', toRoomPayload(openRoom));
          broadcastRoom(openRoom, 'room_state', toRoomPayload(openRoom));
          break;
        }

        case 'leave_room': {
          if (client.roomId) {
            removePlayerFromRoom(client.playerId, client.roomId);
            client.roomId = null;
          }
          break;
        }

        case 'toggle_ready': {
          const room = client.roomId ? rooms.get(client.roomId) : null;
          if (!room || room.status !== 'lobby') return;
          const rp = room.players.get(client.playerId);
          if (!rp) return;
          rp.ready = !rp.ready;
          broadcastRoom(room, 'room_state', toRoomPayload(room));
          break;
        }

        case 'select_character': {
          const room = client.roomId ? rooms.get(client.roomId) : null;
          if (!room || room.status !== 'lobby') return;
          const rp = room.players.get(client.playerId);
          const charId = sanitizeText(p.characterId, 24);
          if (rp && CHARACTER_PRESETS.some((c) => c.id === charId)) {
            rp.characterId = charId;
            broadcastRoom(room, 'room_state', toRoomPayload(room));
          }
          break;
        }

        case 'update_room_config': {
          const room = client.roomId ? rooms.get(client.roomId) : null;
          if (!room || room.status !== 'lobby' || room.hostId !== client.playerId) return;
          if (typeof p.difficulty === 'string' && DIFFICULTIES[p.difficulty as DifficultyId]) {
            room.difficulty = p.difficulty as DifficultyId;
          }
          if (p.enemies && typeof p.enemies === 'object') {
            const e = p.enemies as Partial<EnemyConfig>;
            room.enemies = {
              granny: e.granny !== undefined ? Boolean(e.granny) : room.enemies.granny,
              grandpa: e.grandpa !== undefined ? Boolean(e.grandpa) : room.enemies.grandpa,
              slendrina: e.slendrina !== undefined ? Boolean(e.slendrina) : room.enemies.slendrina,
            };
          }
          broadcastRoom(room, 'room_state', toRoomPayload(room));
          break;
        }

        case 'chat': {
          const room = client.roomId ? rooms.get(client.roomId) : null;
          if (!room) return;
          const rp = room.players.get(client.playerId);
          const text = sanitizeText(p.text, 220);
          if (!rp || !text) return;
          room.chat.push({
            id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            sender: rp.username,
            text,
            timestamp: Date.now(),
          });
          if (room.chat.length > 80) room.chat.shift();
          broadcastRoom(room, 'room_state', toRoomPayload(room));
          break;
        }

        case 'start_match': {
          const room = client.roomId ? rooms.get(client.roomId) : null;
          if (!room || room.status !== 'lobby' || room.hostId !== client.playerId) return;
          const allReady = Array.from(room.players.values()).every((rp) => rp.ready);
          if (!allReady) {
            sendToClient(ws, 'error', { message: 'All players must press READY before starting.' });
            return;
          }
          startMatchForRoom(room);
          break;
        }

        case 'player_input': {
          const room = client.roomId ? rooms.get(client.roomId) : null;
          const match = room?.match;
          if (!room || !match || match.phase !== 'playing') return;
          const pl = match.players[client.playerId];
          if (!pl || !pl.alive || pl.escaped) return;

          if (!pl.hidingSpotId) {
            const doorOpen: Record<string, boolean> = {};
            for (const [k, d] of Object.entries(match.doors)) doorOpen[k] = d.isOpen;

            const nx = typeof p.x === 'number' ? p.x : pl.x;
            const ny = typeof p.y === 'number' ? p.y : pl.y;
            const nz = typeof p.z === 'number' ? p.z : pl.z;
            // Clamp step distance per packet to prevent teleport exploits
            const stepDist = Math.hypot(nx - pl.x, nz - pl.z);
            if (stepDist < 2.5) {
              const resolved = resolveEntityCollision(nx, ny, nz, 0.38, doorOpen);
              pl.x = resolved.x;
              pl.z = resolved.z;
              pl.y = getFloorYAt(pl.x, pl.z, ny);
            }
          }

          if (typeof p.yaw === 'number') pl.yaw = p.yaw;
          if (typeof p.pitch === 'number') pl.pitch = Math.max(-1.45, Math.min(1.45, p.pitch));
          pl.crouching = Boolean(p.crouching);
          if (typeof p.flashlightOn === 'boolean') pl.flashlightOn = p.flashlightOn;

          if (p.moving && !pl.crouching && !pl.hidingSpotId && Math.random() < 0.15) {
            match.noises.push({ x: pl.x, y: pl.y, z: pl.z, radius: 6.5, time: Date.now() });
          }

          // Escape check: stepped onto front porch past unlocked front door
          if (pl.z > 10.7 && pl.y < 1.2 && !match.doors['door_front_escape']?.isLocked) {
            pl.escaped = true;
            match.winnerNames.push(pl.username);
            broadcastRoom(room, 'player_escaped', { playerId: pl.id, username: pl.username });
            // If all remaining alive players escaped (or solo), end match in Victory!
            const stillInside = Object.values(match.players).filter((o) => o.alive && !o.escaped);
            if (stillInside.length === 0) {
              match.phase = 'escaped';
              room.status = 'ended';
              broadcastRoom(room, 'match_snapshot', buildMatchSnapshot(match));
            }
          }
          break;
        }

        case 'interact': {
          const room = client.roomId ? rooms.get(client.roomId) : null;
          const match = room?.match;
          if (!room || !match || match.phase !== 'playing') return;
          const pl = match.players[client.playerId];
          if (!pl || !pl.alive || pl.escaped) return;

          const sim: WorldSimState = {
            players: match.players,
            items: match.items,
            doors: match.doors,
            puzzles: match.puzzles,
          };

          const action = p.action as string;
          const targetId = typeof p.targetId === 'string' ? p.targetId : '';
          let res;
          if (action === 'pickup') res = tryPickupItem(sim, client.playerId, targetId);
          else if (action === 'drop') res = tryDropItem(sim, client.playerId);
          else if (action === 'door') res = tryInteractDoor(sim, client.playerId, targetId);
          else if (action === 'station') res = tryInteractStation(sim, client.playerId, targetId);
          else if (action === 'hide') res = tryToggleHide(sim, client.playerId, targetId);

          if (res) {
            sendToClient(ws, 'interaction_feedback', res);
            if (res.noise) {
              match.noises.push({ ...res.noise, time: Date.now() });
            }
            broadcastRoom(room, 'match_snapshot', buildMatchSnapshot(match));
          }
          break;
        }
      }
    });

    ws.on('close', () => {
      const client = wsToClient.get(ws);
      if (client) {
        if (client.roomId) {
          removePlayerFromRoom(client.playerId, client.roomId, 'disconnected from');
        }
        wsToClient.delete(ws);
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Hollow Manor server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
