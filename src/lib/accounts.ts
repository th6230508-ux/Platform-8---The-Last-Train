import { CHARACTER_PRESETS, type DifficultyId } from '../shared/types.ts';

export interface PlayerProgress {
  escapes: number;
  matchesPlayed: number;
  fastestEscapeSec: number | null;
  completedDifficulties: DifficultyId[];
}

export interface LocalAccount {
  username: string;
  salt: string;
  passwordHash: string;
  characterId: string;
  progress: PlayerProgress;
  createdAt: number;
}

const ACCOUNTS_KEY = 'hm_local_accounts_v1';
const SESSION_KEY = 'hm_active_session_v1';
const GUEST_PROGRESS_KEY = 'hm_guest_progress_v1';

async function sha256Hex(input: string): Promise<string> {
  const enc = new TextEncoder().encode(input);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function randomSalt(): string {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function loadAccountsMap(): Record<string, LocalAccount> {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, LocalAccount>;
  } catch {
    return {};
  }
}

function saveAccountsMap(map: Record<string, LocalAccount>) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(map));
}

export function getRememberedSession(): {
  username: string;
  characterId: string;
  progress: PlayerProgress;
} | null {
  try {
    const remembered = localStorage.getItem(SESSION_KEY);
    if (!remembered) return null;
    const { username } = JSON.parse(remembered) as { username: string };
    const accounts = loadAccountsMap();
    const acc = accounts[username.toLowerCase()];
    if (!acc) return null;
    return {
      username: acc.username,
      characterId: acc.characterId,
      progress: acc.progress,
    };
  } catch {
    return null;
  }
}

export async function createLocalAccount(
  username: string,
  password: string,
  characterId: string
): Promise<{ ok: true; account: LocalAccount } | { ok: false; error: string }> {
  const cleanUser = username.trim().slice(0, 20);
  if (cleanUser.length < 3) {
    return { ok: false, error: 'Username must be at least 3 characters.' };
  }
  if (password.length < 4) {
    return { ok: false, error: 'Password must be at least 4 characters.' };
  }

  const accounts = loadAccountsMap();
  const key = cleanUser.toLowerCase();
  if (accounts[key]) {
    return { ok: false, error: 'An account with this username already exists on this device.' };
  }

  const salt = randomSalt();
  const passwordHash = await sha256Hex(`${salt}:${password}`);
  const account: LocalAccount = {
    username: cleanUser,
    salt,
    passwordHash,
    characterId: characterId || CHARACTER_PRESETS[0].id,
    progress: {
      escapes: 0,
      matchesPlayed: 0,
      fastestEscapeSec: null,
      completedDifficulties: [],
    },
    createdAt: Date.now(),
  };

  accounts[key] = account;
  saveAccountsMap(accounts);
  localStorage.setItem(SESSION_KEY, JSON.stringify({ username: account.username }));

  // Sync identity with multiplayer server if online
  try {
    await fetch('/api/accounts/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: cleanUser,
        password,
        characterId: account.characterId,
      }),
    });
  } catch {
    // Offline Solo remains unaffected
  }

  return { ok: true, account };
}

export async function loginLocalAccount(
  username: string,
  password: string,
  remember = true
): Promise<{ ok: true; account: LocalAccount } | { ok: false; error: string }> {
  const cleanUser = username.trim();
  const accounts = loadAccountsMap();
  const acc = accounts[cleanUser.toLowerCase()];
  if (!acc) {
    return { ok: false, error: 'No local account found with that username.' };
  }
  const check = await sha256Hex(`${acc.salt}:${password}`);
  if (check !== acc.passwordHash) {
    return { ok: false, error: 'Incorrect password.' };
  }

  if (remember) {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ username: acc.username }));
  }

  try {
    await fetch('/api/accounts/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: acc.username,
        password,
        characterId: acc.characterId,
      }),
    });
  } catch {
    // Safe fallback
  }

  return { ok: true, account: acc };
}

export function logoutLocalAccount() {
  localStorage.removeItem(SESSION_KEY);
}

export function updateAccountCharacter(username: string, characterId: string) {
  const accounts = loadAccountsMap();
  const acc = accounts[username.toLowerCase()];
  if (!acc) return;
  acc.characterId = characterId;
  saveAccountsMap(accounts);
}

export function recordMatchResult(
  username: string | null,
  escaped: boolean,
  durationSec: number,
  difficulty: DifficultyId
) {
  if (!username) {
    // Guest Solo progress saved locally
    try {
      const raw = localStorage.getItem(GUEST_PROGRESS_KEY);
      const prog: PlayerProgress = raw
        ? JSON.parse(raw)
        : { escapes: 0, matchesPlayed: 0, fastestEscapeSec: null, completedDifficulties: [] };
      prog.matchesPlayed += 1;
      if (escaped) {
        prog.escapes += 1;
        if (prog.fastestEscapeSec === null || durationSec < prog.fastestEscapeSec) {
          prog.fastestEscapeSec = Math.round(durationSec);
        }
        if (!prog.completedDifficulties.includes(difficulty)) {
          prog.completedDifficulties.push(difficulty);
        }
      }
      localStorage.setItem(GUEST_PROGRESS_KEY, JSON.stringify(prog));
    } catch {
      // Ignore storage error
    }
    return;
  }

  const accounts = loadAccountsMap();
  const acc = accounts[username.toLowerCase()];
  if (!acc) return;
  acc.progress.matchesPlayed += 1;
  if (escaped) {
    acc.progress.escapes += 1;
    if (acc.progress.fastestEscapeSec === null || durationSec < acc.progress.fastestEscapeSec) {
      acc.progress.fastestEscapeSec = Math.round(durationSec);
    }
    if (!acc.progress.completedDifficulties.includes(difficulty)) {
      acc.progress.completedDifficulties.push(difficulty);
    }
  }
  saveAccountsMap(accounts);
}
