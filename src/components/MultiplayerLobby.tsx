import React, { useEffect, useRef, useState } from 'react';
import {
  CHARACTER_PRESETS,
  DIFFICULTIES,
  type CharacterGender,
  type DifficultyId,
  type EnemyConfig,
  type MatchSnapshot,
  type RoomStatePayload,
  type RoomSummary,
} from '../shared/types.ts';
import {
  createLocalAccount,
  loginLocalAccount,
  logoutLocalAccount,
  updateAccountCharacter,
} from '../lib/accounts.ts';
import { WSClient } from '../lib/wsClient.ts';
import { CharacterPreview3D } from './CharacterPreview3D.tsx';

interface MultiplayerLobbyProps {
  account: { username: string; characterId: string } | null;
  onAccountChange: (acc: { username: string; characterId: string } | null) => void;
  onBack: () => void;
  onMatchStart: (params: {
    wsClient: WSClient;
    snapshot: MatchSnapshot;
    localPlayerId: string;
    difficulty: DifficultyId;
    enemies: EnemyConfig;
    characterId: string;
    username: string;
  }) => void;
}

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({
  account,
  onAccountChange,
  onBack,
  onMatchStart,
}) => {
  // Local Account Form State
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup');
  const [authUser, setAuthUser] = useState('');
  const [authPass, setAuthPass] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [authError, setAuthError] = useState('');

  // Character Selector State
  const [genderTab, setGenderTab] = useState<CharacterGender>('male');
  const selectedCharId = account?.characterId ?? CHARACTER_PRESETS[0].id;

  // WebSocket & Room Browser State
  const wsRef = useRef<WSClient | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [roomState, setRoomState] = useState<RoomStatePayload | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Create Room Form
  const [showCreate, setShowCreate] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [passEnabled, setPassEnabled] = useState(false);
  const [roomPassword, setRoomPassword] = useState('');
  const [createDiff, setCreateDiff] = useState<DifficultyId>('normal');
  const [createEnemies, setCreateEnemies] = useState<EnemyConfig>({
    granny: true,
    grandpa: true,
    slendrina: true,
  });

  // Password Prompt Modal for Joining Locked Rooms
  const [passwordPromptRoom, setPasswordPromptRoom] = useState<RoomSummary | null>(null);
  const [joinPassword, setJoinPassword] = useState('');

  // Chat Input
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const matchHandedOffRef = useRef(false);

  // Connect WS when account is logged in
  useEffect(() => {
    if (!account) return;
    const client = new WSClient();
    wsRef.current = client;

    let unsubs: Array<() => void> = [];
    client
      .connect()
      .then(() => {
        setWsConnected(true);
        client.send('list_rooms');
        unsubs = [
          client.on('rooms_list', (p) => {
            setRooms((p as { rooms: RoomSummary[] }).rooms);
          }),
          client.on('room_joined', (p) => {
            setRoomState(p as RoomStatePayload);
            setErrorMsg('');
            setPasswordPromptRoom(null);
            setJoinPassword('');
          }),
          client.on('room_state', (p) => {
            setRoomState(p as RoomStatePayload);
          }),
          client.on('error', (p) => {
            setErrorMsg((p as { message: string }).message);
          }),
          client.on('match_started', (p) => {
            const snap = p as MatchSnapshot;
            matchHandedOffRef.current = true;
            onMatchStart({
              wsClient: client,
              snapshot: snap,
              localPlayerId: client.playerId,
              difficulty: snap.difficulty,
              enemies: snap.enemiesEnabled,
              characterId: account.characterId,
              username: account.username,
            });
          }),
        ];
      })
      .catch(() => {
        setErrorMsg('Unable to connect to multiplayer server.');
      });

    return () => {
      unsubs.forEach((u) => u());
      if (!matchHandedOffRef.current) {
        client.disconnect();
      }
    };
  }, [account?.username]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [roomState?.chat.length]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (authMode === 'signup') {
      const res = await createLocalAccount(authUser, authPass, selectedCharId);
      if (!res.ok) setAuthError(res.error);
      else onAccountChange({ username: res.account.username, characterId: res.account.characterId });
    } else {
      const res = await loginLocalAccount(authUser, authPass, rememberMe);
      if (!res.ok) setAuthError(res.error);
      else onAccountChange({ username: res.account.username, characterId: res.account.characterId });
    }
  };

  const handleSelectCharacter = (charId: string) => {
    if (!account) return;
    updateAccountCharacter(account.username, charId);
    onAccountChange({ ...account, characterId: charId });
    wsRef.current?.send('select_character', { characterId: charId });
  };

  // ================= 1. LOCAL ACCOUNT LOGIN / SIGNUP GATE =================
  if (!account) {
    return (
      <div className="w-full h-full bg-[#06070a] flex items-center justify-center p-4 overflow-y-auto">
        <div className="w-full max-w-md bg-[#0c0d12] border border-stone-800 rounded-lg p-6 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl tracking-wider text-stone-100">SURVIVOR ACCOUNT</h2>
              <p className="text-xs text-stone-400 mt-1">
                Local account required for unique Multiplayer identity. No external login needed.
              </p>
            </div>
            <button
              onClick={onBack}
              className="px-3 py-1.5 bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-300 text-xs rounded cursor-pointer"
            >
              Back
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-stone-950 rounded border border-stone-800">
            <button
              onClick={() => {
                setAuthMode('signup');
                setAuthError('');
              }}
              className={`py-2 text-xs font-semibold rounded cursor-pointer ${
                authMode === 'signup' ? 'bg-red-900 text-white' : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Create Account
            </button>
            <button
              onClick={() => {
                setAuthMode('login');
                setAuthError('');
              }}
              className={`py-2 text-xs font-semibold rounded cursor-pointer ${
                authMode === 'login' ? 'bg-red-900 text-white' : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Login
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label className="block text-xs text-stone-300 mb-1">Username</label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={20}
                value={authUser}
                onChange={(e) => setAuthUser(e.target.value)}
                placeholder="Enter unique survivor name"
                className="w-full px-3 py-2 bg-stone-950 border border-stone-700 rounded text-sm text-stone-100 focus:outline-none focus:border-red-700"
              />
            </div>

            <div>
              <label className="block text-xs text-stone-300 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={4}
                value={authPass}
                onChange={(e) => setAuthPass(e.target.value)}
                placeholder="Minimum 4 characters"
                className="w-full px-3 py-2 bg-stone-950 border border-stone-700 rounded text-sm text-stone-100 focus:outline-none focus:border-red-700"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-stone-300 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="accent-red-700"
              />
              Remember my local account on this device
            </label>

            {authError && (
              <div className="p-2.5 bg-red-950/60 border border-red-800 rounded text-xs text-red-200">
                {authError}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 bg-red-900 hover:bg-red-800 text-white text-sm font-semibold rounded cursor-pointer"
            >
              {authMode === 'signup' ? 'Create Account & Enter Lobby' : 'Login & Enter Lobby'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const filteredCharacters = CHARACTER_PRESETS.filter((c) => c.gender === genderTab);
  const currentChar = CHARACTER_PRESETS.find((c) => c.id === selectedCharId) ?? CHARACTER_PRESETS[0];
  const meInRoom = roomState?.players.find((p) => p.id === wsRef.current?.playerId);
  const isHost = Boolean(meInRoom?.isHost);
  const allReady = Boolean(roomState && roomState.players.length > 0 && roomState.players.every((p) => p.ready));

  // ================= 2. INSIDE MULTIPLAYER ROOM LOBBY =================
  if (roomState) {
    return (
      <div className="w-full h-full bg-[#06070a] flex flex-col p-4 md:p-6 overflow-y-auto">
        <div className="max-w-6xl w-full mx-auto flex-1 flex flex-col gap-4">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0c0d12] border border-stone-800 px-5 py-3.5 rounded-lg">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="font-display text-xl text-stone-100">{roomState.room.name}</h2>
                <span className="text-xs font-mono text-amber-300">CODE: {roomState.room.id}</span>
                {roomState.room.hasPassword && <span className="text-xs text-stone-400">· Password Protected</span>}
              </div>
              <p className="text-xs text-stone-400 mt-0.5">
                Difficulty: {DIFFICULTIES[roomState.room.difficulty].label} · Enemies:{' '}
                {[
                  roomState.room.enemies.granny ? 'Granny' : null,
                  roomState.room.enemies.grandpa ? 'Grandpa' : null,
                  roomState.room.enemies.slendrina ? 'Slendrina' : null,
                ]
                  .filter(Boolean)
                  .join(', ') || 'None'}
              </p>
            </div>
            <button
              onClick={() => {
                wsRef.current?.send('leave_room');
                setRoomState(null);
                wsRef.current?.send('list_rooms');
              }}
              className="px-4 py-2 bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-300 text-xs font-medium rounded cursor-pointer"
            >
              Leave Room
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-950/60 border border-red-800 rounded text-xs text-red-200">{errorMsg}</div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
            {/* Left Column: Players + Host Enemy/Difficulty Controls */}
            <div className="lg:col-span-4 flex flex-col gap-4">
              <div className="bg-[#0c0d12] border border-stone-800 rounded-lg p-4 space-y-3">
                <h3 className="text-xs uppercase tracking-widest text-stone-400 font-semibold">
                  Survivors ({roomState.players.length}/4)
                </h3>
                <div className="space-y-2">
                  {roomState.players.map((pl) => {
                    const ch = CHARACTER_PRESETS.find((c) => c.id === pl.characterId) ?? CHARACTER_PRESETS[0];
                    return (
                      <div
                        key={pl.id}
                        className="flex items-center justify-between px-3 py-2.5 bg-stone-950 border border-stone-800 rounded"
                      >
                        <div>
                          <div className="text-sm font-medium text-stone-100">
                            {pl.username} {pl.isHost ? <span className="text-amber-400 text-xs">(Host)</span> : null}
                          </div>
                          <div className="text-xs text-stone-400">
                            {ch.name} · {ch.gender === 'male' ? 'Male' : 'Female'}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold ${
                            pl.ready ? 'text-emerald-400' : 'text-stone-500'
                          }`}
                        >
                          {pl.ready ? 'READY' : 'Not Ready'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Host Controls: Difficulty & Enemies */}
              <div className="bg-[#0c0d12] border border-stone-800 rounded-lg p-4 space-y-3">
                <h3 className="text-xs uppercase tracking-widest text-stone-400 font-semibold">
                  Match Rules {isHost ? '(Host Control)' : '(Host Controlled)'}
                </h3>

                <div>
                  <label className="block text-xs text-stone-400 mb-1.5">Difficulty</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['practice', 'easy', 'normal', 'hard', 'extreme'] as DifficultyId[]).map((d) => (
                      <button
                        key={d}
                        disabled={!isHost}
                        onClick={() => wsRef.current?.send('update_room_config', { difficulty: d })}
                        className={`py-1.5 px-2 rounded text-xs font-medium border cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                          roomState.room.difficulty === d
                            ? 'bg-red-900/75 border-red-500 text-white'
                            : 'bg-stone-950 border-stone-800 text-stone-400'
                        }`}
                      >
                        {DIFFICULTIES[d].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-stone-400 mb-1.5">Active Enemies</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['granny', 'grandpa', 'slendrina'] as const).map((enemy) => {
                      const on = roomState.room.enemies[enemy];
                      return (
                        <button
                          key={enemy}
                          disabled={!isHost}
                          onClick={() =>
                            wsRef.current?.send('update_room_config', {
                              enemies: { ...roomState.room.enemies, [enemy]: !on },
                            })
                          }
                          className={`py-2 rounded text-xs font-semibold border capitalize cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                            on
                              ? 'bg-red-950/80 border-red-700 text-red-100'
                              : 'bg-stone-950 border-stone-800 text-stone-500'
                          }`}
                        >
                          {enemy}: {on ? 'ON' : 'OFF'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Center Column: 3D Character Selection */}
            <div className="lg:col-span-4 bg-[#0c0d12] border border-stone-800 rounded-lg p-4 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs uppercase tracking-widest text-stone-400 font-semibold">
                  Character Selection
                </h3>
                <div className="flex gap-1 bg-stone-950 p-0.5 rounded border border-stone-800">
                  <button
                    onClick={() => setGenderTab('male')}
                    className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                      genderTab === 'male' ? 'bg-stone-800 text-white' : 'text-stone-400'
                    }`}
                  >
                    Male
                  </button>
                  <button
                    onClick={() => setGenderTab('female')}
                    className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                      genderTab === 'female' ? 'bg-stone-800 text-white' : 'text-stone-400'
                    }`}
                  >
                    Female
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-[240px] bg-stone-950/70 rounded border border-stone-800/80 overflow-hidden">
                <CharacterPreview3D characterId={selectedCharId} />
              </div>

              <div className="mt-3 text-center">
                <div className="text-sm font-semibold text-stone-100">{currentChar.name}</div>
                <div className="text-xs text-stone-400">{currentChar.role}</div>
              </div>

              <div className="grid grid-cols-3 gap-2 mt-3">
                {filteredCharacters.map((ch) => (
                  <button
                    key={ch.id}
                    onClick={() => handleSelectCharacter(ch.id)}
                    className={`py-2 px-2 rounded border text-xs font-medium cursor-pointer ${
                      selectedCharId === ch.id
                        ? 'bg-red-900/60 border-red-500 text-white'
                        : 'bg-stone-950 border-stone-800 text-stone-300 hover:border-stone-600'
                    }`}
                  >
                    {ch.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Right Column: Room Chat + Ready / Start */}
            <div className="lg:col-span-4 bg-[#0c0d12] border border-stone-800 rounded-lg p-4 flex flex-col">
              <h3 className="text-xs uppercase tracking-widest text-stone-400 font-semibold mb-2">
                Room Chat
              </h3>
              <div className="flex-1 min-h-[200px] max-h-[300px] overflow-y-auto bg-stone-950 border border-stone-800 rounded p-3 space-y-2">
                {roomState.chat.map((m) => (
                  <div key={m.id} className="text-xs">
                    {m.system ? (
                      <span className="text-amber-400/90 italic">{m.text}</span>
                    ) : (
                      <>
                        <span className="font-semibold text-stone-200">{m.sender}: </span>
                        <span className="text-stone-300">{m.text}</span>
                      </>
                    )}
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatInput.trim()) return;
                  wsRef.current?.send('chat', { text: chatInput });
                  setChatInput('');
                }}
                className="flex gap-2 mt-2.5"
              >
                <input
                  type="text"
                  maxLength={200}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Message teammates..."
                  className="flex-1 px-3 py-2 bg-stone-950 border border-stone-700 rounded text-xs text-stone-100 focus:outline-none focus:border-red-700"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 bg-stone-800 hover:bg-stone-700 text-stone-100 text-xs font-medium rounded cursor-pointer"
                >
                  Send
                </button>
              </form>

              <div className="mt-4 pt-3 border-t border-stone-800 space-y-2">
                <button
                  onClick={() => wsRef.current?.send('toggle_ready')}
                  className={`w-full py-2.5 rounded text-sm font-semibold cursor-pointer ${
                    meInRoom?.ready
                      ? 'bg-emerald-900/80 border border-emerald-500 text-emerald-100'
                      : 'bg-stone-800 hover:bg-stone-700 text-stone-100'
                  }`}
                >
                  {meInRoom?.ready ? 'READY (Click to Cancel)' : 'PRESS READY'}
                </button>

                {isHost && (
                  <button
                    disabled={!allReady}
                    onClick={() => wsRef.current?.send('start_match')}
                    className="w-full py-3 bg-red-900 hover:bg-red-800 disabled:bg-stone-900 disabled:text-stone-600 text-white font-display tracking-widest text-sm rounded cursor-pointer disabled:cursor-not-allowed"
                  >
                    {allReady ? 'PLAY MATCH' : 'WAITING FOR ALL READY'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ================= 3. ROOM BROWSER & CREATE / RANDOM JOIN =================
  return (
    <div className="w-full h-full bg-[#06070a] flex flex-col p-4 md:p-6 overflow-y-auto">
      <div className="max-w-5xl w-full mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0c0d12] border border-stone-800 px-5 py-4 rounded-lg">
          <div>
            <h2 className="font-display text-2xl text-stone-100">MULTIPLAYER SURVIVAL</h2>
            <p className="text-xs text-stone-400 mt-0.5">
              Signed in as <span className="text-stone-200 font-medium">{account.username}</span> ·{' '}
              {wsConnected ? 'Connected to Multiplayer Server' : 'Connecting...'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                logoutLocalAccount();
                onAccountChange(null);
              }}
              className="px-3 py-1.5 bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-300 text-xs rounded cursor-pointer"
            >
              Logout
            </button>
            <button
              onClick={onBack}
              className="px-4 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-100 text-xs font-medium rounded cursor-pointer"
            >
              Back
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-950/60 border border-red-800 rounded text-xs text-red-200">{errorMsg}</div>
        )}

        {/* Primary Multiplayer Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            onClick={() =>
              wsRef.current?.send('random_join', {
                username: account.username,
                characterId: account.characterId,
              })
            }
            className="py-3.5 px-4 bg-red-900 hover:bg-red-800 text-white font-semibold rounded-lg text-sm cursor-pointer"
          >
            Random Join Public Room
          </button>
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="py-3.5 px-4 bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-100 font-semibold rounded-lg text-sm cursor-pointer"
          >
            {showCreate ? 'Close Room Builder' : 'Create Room'}
          </button>
          <button
            onClick={() => wsRef.current?.send('list_rooms')}
            className="py-3.5 px-4 bg-stone-950 hover:bg-stone-900 border border-stone-800 text-stone-300 font-medium rounded-lg text-sm cursor-pointer"
          >
            Refresh Rooms
          </button>
        </div>

        {/* Create Room Panel */}
        {showCreate && (
          <div className="bg-[#0c0d12] border border-stone-700 rounded-lg p-5 space-y-4">
            <h3 className="font-display text-lg text-stone-100">CREATE ROOM</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-stone-400 mb-1">Room Name</label>
                <input
                  type="text"
                  maxLength={30}
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder={`${account.username}'s Manor`}
                  className="w-full px-3 py-2 bg-stone-950 border border-stone-700 rounded text-sm text-stone-100"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-stone-400">Room Password</label>
                  <button
                    type="button"
                    onClick={() => setPassEnabled((v) => !v)}
                    className={`px-2.5 py-0.5 rounded text-xs font-semibold cursor-pointer ${
                      passEnabled ? 'bg-amber-800 text-amber-100' : 'bg-stone-800 text-stone-400'
                    }`}
                  >
                    Password: {passEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                {passEnabled ? (
                  <input
                    type="password"
                    value={roomPassword}
                    onChange={(e) => setRoomPassword(e.target.value)}
                    placeholder="Enter room password"
                    className="w-full px-3 py-2 bg-stone-950 border border-stone-700 rounded text-sm text-stone-100"
                  />
                ) : (
                  <div className="px-3 py-2 bg-stone-950/60 border border-stone-800 rounded text-xs text-stone-500">
                    Public room — anyone can join
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-stone-400 mb-1.5">Difficulty</label>
                <div className="flex flex-wrap gap-1.5">
                  {(['practice', 'easy', 'normal', 'hard', 'extreme'] as DifficultyId[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setCreateDiff(d)}
                      className={`px-3 py-1.5 rounded text-xs font-medium border cursor-pointer ${
                        createDiff === d
                          ? 'bg-red-900 border-red-500 text-white'
                          : 'bg-stone-950 border-stone-800 text-stone-400'
                      }`}
                    >
                      {DIFFICULTIES[d].label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-stone-400 mb-1.5">Enemies</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['granny', 'grandpa', 'slendrina'] as const).map((enemy) => (
                    <button
                      key={enemy}
                      type="button"
                      onClick={() => setCreateEnemies((prev) => ({ ...prev, [enemy]: !prev[enemy] }))}
                      className={`py-1.5 rounded text-xs font-semibold border capitalize cursor-pointer ${
                        createEnemies[enemy]
                          ? 'bg-red-950/80 border-red-700 text-red-100'
                          : 'bg-stone-950 border-stone-800 text-stone-500'
                      }`}
                    >
                      {enemy}: {createEnemies[enemy] ? 'ON' : 'OFF'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              onClick={() =>
                wsRef.current?.send('create_room', {
                  username: account.username,
                  characterId: account.characterId,
                  roomName: roomName.trim() || `${account.username}'s Manor`,
                  hasPassword: passEnabled,
                  password: roomPassword,
                  difficulty: createDiff,
                  enemies: createEnemies,
                })
              }
              className="px-6 py-2.5 bg-red-900 hover:bg-red-800 text-white text-sm font-semibold rounded cursor-pointer"
            >
              Create & Open Lobby
            </button>
          </div>
        )}

        {/* Active Room List */}
        <div className="bg-[#0c0d12] border border-stone-800 rounded-lg p-5 space-y-3">
          <h3 className="text-xs uppercase tracking-widest text-stone-400 font-semibold">
            Available Rooms ({rooms.length})
          </h3>

          {rooms.length === 0 ? (
            <div className="py-8 text-center text-sm text-stone-500">
              No rooms open yet. Click Create Room to host a match!
            </div>
          ) : (
            <div className="space-y-2">
              {rooms.map((rm) => (
                <div
                  key={rm.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-stone-950 border border-stone-800 rounded"
                >
                  <div>
                    <div className="text-sm font-semibold text-stone-100">
                      {rm.name} <span className="text-xs font-mono text-stone-500">[{rm.id}]</span>
                    </div>
                    <div className="text-xs text-stone-400">
                      Host: {rm.hostName} · {DIFFICULTIES[rm.difficulty].label} ·{' '}
                      {rm.hasPassword ? 'Password Required' : 'Public'}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-stone-300 tabular-nums">
                      {rm.playerCount}/{rm.maxPlayers}
                    </span>
                    <button
                      onClick={() => {
                        if (rm.hasPassword) {
                          setPasswordPromptRoom(rm);
                          setJoinPassword('');
                        } else {
                          wsRef.current?.send('join_room', {
                            roomId: rm.id,
                            username: account.username,
                            characterId: account.characterId,
                          });
                        }
                      }}
                      className="px-4 py-1.5 bg-red-900 hover:bg-red-800 text-white text-xs font-semibold rounded cursor-pointer"
                    >
                      Join
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Password Prompt Modal */}
      {passwordPromptRoom && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#0c0d12] border border-stone-700 rounded-lg p-6 space-y-4">
            <h3 className="font-display text-lg text-stone-100">ENTER ROOM PASSWORD</h3>
            <p className="text-xs text-stone-400">Room: {passwordPromptRoom.name}</p>
            <input
              type="password"
              autoFocus
              value={joinPassword}
              onChange={(e) => setJoinPassword(e.target.value)}
              placeholder="Password"
              className="w-full px-3 py-2 bg-stone-950 border border-stone-700 rounded text-sm text-stone-100"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setPasswordPromptRoom(null)}
                className="px-4 py-2 bg-stone-800 text-stone-300 text-xs rounded cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  wsRef.current?.send('join_room', {
                    roomId: passwordPromptRoom.id,
                    username: account.username,
                    characterId: account.characterId,
                    password: joinPassword,
                  })
                }
                className="px-4 py-2 bg-red-900 hover:bg-red-800 text-white text-xs font-semibold rounded cursor-pointer"
              >
                Join Room
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
