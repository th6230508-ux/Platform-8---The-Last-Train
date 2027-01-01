export type DifficultyId = 'practice' | 'easy' | 'normal' | 'hard' | 'extreme';

export type EnemyType = 'granny' | 'grandpa' | 'slendrina';

export type CharacterGender = 'male' | 'female';

export interface CharacterPreset {
  id: string;
  name: string;
  gender: CharacterGender;
  role: string;
  coatColor: string;
  shirtColor: string;
  pantsColor: string;
  hairColor: string;
  skinColor: string;
  hairStyle: 'short' | 'parted' | 'curly' | 'bob' | 'ponytail' | 'long';
  accessory: 'none' | 'glasses' | 'scarf' | 'hat';
}

export const CHARACTER_PRESETS: CharacterPreset[] = [
  {
    id: 'arthur',
    name: 'Arthur Vance',
    gender: 'male',
    role: 'Investigator',
    coatColor: '#2d3138',
    shirtColor: '#8d8b84',
    pantsColor: '#1b1d22',
    hairColor: '#2b2018',
    skinColor: '#cfa78a',
    hairStyle: 'parted',
    accessory: 'scarf',
  },
  {
    id: 'marcus',
    name: 'Marcus Cole',
    gender: 'male',
    role: 'Journalist',
    coatColor: '#433227',
    shirtColor: '#6d757d',
    pantsColor: '#212529',
    hairColor: '#181512',
    skinColor: '#7a523c',
    hairStyle: 'short',
    accessory: 'glasses',
  },
  {
    id: 'julian',
    name: 'Julian Grey',
    gender: 'male',
    role: 'Locksmith',
    coatColor: '#24302c',
    shirtColor: '#9c9689',
    pantsColor: '#1e1f24',
    hairColor: '#6b5340',
    skinColor: '#dfc0a7',
    hairStyle: 'curly',
    accessory: 'hat',
  },
  {
    id: 'elena',
    name: 'Elena Rostova',
    gender: 'female',
    role: 'Archivist',
    coatColor: '#4a2125',
    shirtColor: '#b5afa6',
    pantsColor: '#1a1a20',
    hairColor: '#211411',
    skinColor: '#dcbaa1',
    hairStyle: 'long',
    accessory: 'scarf',
  },
  {
    id: 'clara',
    name: 'Clara Mercer',
    gender: 'female',
    role: 'Paramedic',
    coatColor: '#25313d',
    shirtColor: '#9ca3af',
    pantsColor: '#191c22',
    hairColor: '#8c5a32',
    skinColor: '#d7ae90',
    hairStyle: 'ponytail',
    accessory: 'none',
  },
  {
    id: 'nadia',
    name: 'Nadia Okafor',
    gender: 'female',
    role: 'Electrician',
    coatColor: '#3a342a',
    shirtColor: '#7d8387',
    pantsColor: '#1d1f21',
    hairColor: '#141212',
    skinColor: '#6a4531',
    hairStyle: 'bob',
    accessory: 'glasses',
  },
];

export interface EnemyConfig {
  granny: boolean;
  grandpa: boolean;
  slendrina: boolean;
}

export interface DifficultyProfile {
  id: DifficultyId;
  label: string;
  description: string;
  grannySpeed: number;
  grandpaSpeed: number;
  detectionRange: number;
  reactionDelay: number;
  grandpaAimTime: number;
  grandpaReloadTime: number;
  slendrinaIntervalMin: number;
  slendrinaIntervalMax: number;
  slendrinaLookAwayLimit: number;
  puzzleComplexity: 1 | 2 | 3;
  playerMoveSpeed: number;
  hidingEffectiveness: number;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyProfile> = {
  practice: {
    id: 'practice',
    label: 'Practice',
    description: 'Safe exploration to learn the house layout, interactions, and puzzle paths.',
    grannySpeed: 0,
    grandpaSpeed: 0,
    detectionRange: 0,
    reactionDelay: 99,
    grandpaAimTime: 99,
    grandpaReloadTime: 5,
    slendrinaIntervalMin: 9999,
    slendrinaIntervalMax: 9999,
    slendrinaLookAwayLimit: 99,
    puzzleComplexity: 1,
    playerMoveSpeed: 4.5,
    hidingEffectiveness: 1,
  },
  easy: {
    id: 'easy',
    label: 'Easy',
    description: 'Slower stalkers, forgiving reaction times, and streamlined escape locks.',
    grannySpeed: 2.35,
    grandpaSpeed: 1.95,
    detectionRange: 9.5,
    reactionDelay: 0.75,
    grandpaAimTime: 2.1,
    grandpaReloadTime: 3.4,
    slendrinaIntervalMin: 34,
    slendrinaIntervalMax: 52,
    slendrinaLookAwayLimit: 2.6,
    puzzleComplexity: 1,
    playerMoveSpeed: 4.3,
    hidingEffectiveness: 0.95,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    description: 'Balanced survival horror with interconnected locks and alert patrols.',
    grannySpeed: 2.95,
    grandpaSpeed: 2.4,
    detectionRange: 13.0,
    reactionDelay: 0.45,
    grandpaAimTime: 1.55,
    grandpaReloadTime: 2.7,
    slendrinaIntervalMin: 24,
    slendrinaIntervalMax: 42,
    slendrinaLookAwayLimit: 2.0,
    puzzleComplexity: 2,
    playerMoveSpeed: 4.1,
    hidingEffectiveness: 0.85,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    description: 'Faster enemies, sharper hearing, and full multi-step puzzle chains.',
    grannySpeed: 3.55,
    grandpaSpeed: 2.85,
    detectionRange: 16.5,
    reactionDelay: 0.25,
    grandpaAimTime: 1.15,
    grandpaReloadTime: 2.2,
    slendrinaIntervalMin: 18,
    slendrinaIntervalMax: 32,
    slendrinaLookAwayLimit: 1.55,
    puzzleComplexity: 3,
    playerMoveSpeed: 4.0,
    hidingEffectiveness: 0.72,
  },
  extreme: {
    id: 'extreme',
    label: 'Extreme',
    description: 'Relentless pursuit, razor-thin escape margins, and maximum puzzle depth.',
    grannySpeed: 4.05,
    grandpaSpeed: 3.25,
    detectionRange: 20.0,
    reactionDelay: 0.12,
    grandpaAimTime: 0.88,
    grandpaReloadTime: 1.85,
    slendrinaIntervalMin: 14,
    slendrinaIntervalMax: 25,
    slendrinaLookAwayLimit: 1.2,
    puzzleComplexity: 3,
    playerMoveSpeed: 3.95,
    hidingEffectiveness: 0.6,
  },
};

export const FIXED_MAX_DAYS = 5;

export type ItemId =
  | 'crowbar'
  | 'padlock_key'
  | 'basement_key'
  | 'study_key'
  | 'attic_key'
  | 'brass_key'
  | 'master_key'
  | 'fuse_a'
  | 'fuse_b'
  | 'crank_handle'
  | 'iron_rod'
  | 'well_crank'
  | 'safe_wheel'
  | 'bolt_cutters'
  | 'keypad_note'
  | 'shotgun_shell';

export interface ItemDefinition {
  id: ItemId;
  name: string;
  description: string;
  color: string;
  shape: 'key' | 'tool' | 'fuse' | 'wheel' | 'note' | 'crank';
}

export const ITEM_DEFINITIONS: Record<ItemId, ItemDefinition> = {
  crowbar: {
    id: 'crowbar',
    name: 'Rusty Crowbar',
    description: 'Pries wooden barricades and nailed boards off doors.',
    color: '#8f2c24',
    shape: 'tool',
  },
  padlock_key: {
    id: 'padlock_key',
    name: 'Padlock Key',
    description: 'Unlocks the heavy brass padlock on the Front Escape Door.',
    color: '#c9a23f',
    shape: 'key',
  },
  basement_key: {
    id: 'basement_key',
    name: 'Basement Key',
    description: 'Unlocks the iron-bolted Basement stairwell door.',
    color: '#7a8288',
    shape: 'key',
  },
  study_key: {
    id: 'study_key',
    name: 'Study Key',
    description: 'Unlocks the heavy oak Study door on the ground floor.',
    color: '#9e7c44',
    shape: 'key',
  },
  attic_key: {
    id: 'attic_key',
    name: 'Attic Key',
    description: 'Unlocks the upper-floor Attic Trophy Room.',
    color: '#8c6d46',
    shape: 'key',
  },
  brass_key: {
    id: 'brass_key',
    name: 'Small Brass Key',
    description: 'Opens the ornate Jewelry Box in the Master Bedroom.',
    color: '#d4af37',
    shape: 'key',
  },
  master_key: {
    id: 'master_key',
    name: 'Master Escape Key',
    description: 'The final deadbolt key for the Front Escape Door.',
    color: '#d9d3c3',
    shape: 'key',
  },
  fuse_a: {
    id: 'fuse_a',
    name: 'Ceramic Fuse (Alpha)',
    description: 'Insert into the Basement Fuse Box to restore security power.',
    color: '#c87e32',
    shape: 'fuse',
  },
  fuse_b: {
    id: 'fuse_b',
    name: 'Ceramic Fuse (Beta)',
    description: 'Second fuse required for the Basement Fuse Box.',
    color: '#b8682c',
    shape: 'fuse',
  },
  crank_handle: {
    id: 'crank_handle',
    name: 'Broken Crank Arm',
    description: 'Combine with an Iron Rod at the Workbench to forge a Well Crank.',
    color: '#696e75',
    shape: 'crank',
  },
  iron_rod: {
    id: 'iron_rod',
    name: 'Threaded Iron Rod',
    description: 'Combine with the Broken Crank Arm at the Basement Workbench.',
    color: '#5a626a',
    shape: 'tool',
  },
  well_crank: {
    id: 'well_crank',
    name: 'Forged Well Crank',
    description: 'Turns the Courtyard Well winch to raise the bucket.',
    color: '#96774e',
    shape: 'crank',
  },
  safe_wheel: {
    id: 'safe_wheel',
    name: 'Safe Dial Wheel',
    description: 'Attaches to the hidden Study Safe to crack its lock.',
    color: '#76808a',
    shape: 'wheel',
  },
  bolt_cutters: {
    id: 'bolt_cutters',
    name: 'Bolt Cutters',
    description: 'Snips rusted steel chains sealing the Front Door or Attic.',
    color: '#5a7859',
    shape: 'tool',
  },
  keypad_note: {
    id: 'keypad_note',
    name: 'Keypad Code Note',
    description: 'Scrawled 4-digit security code for the Front Door keypad.',
    color: '#d8cfb8',
    shape: 'note',
  },
  shotgun_shell: {
    id: 'shotgun_shell',
    name: 'Blank Shell',
    description: 'Distraction prop.',
    color: '#8f2424',
    shape: 'fuse',
  },
};

export interface WorldItemState {
  uid: string;
  itemId: ItemId;
  zoneId: string;
  x: number;
  y: number;
  z: number;
  pickedBy: string | null; // player id or null if in world
  revealed: boolean; // false if inside safe/well/jewelry box/chest until opened
  containerId?: string;
}

export interface DoorState {
  id: string;
  label: string;
  isOpen: boolean;
  isLocked: boolean;
  requiredKey?: ItemId;
  isFrontEscape?: boolean;
  isSecretBookshelf?: boolean;
  frontLocks?: {
    plankRemoved: boolean;
    padlockUnlocked: boolean;
    chainCut: boolean;
    powerRestored: boolean;
    keypadUnlocked: boolean;
    masterUnlocked: boolean;
  };
}

export interface PuzzleProgressState {
  leverPulled: boolean; // Opens Study secret bookshelf
  fuseAInserted: boolean;
  fuseBInserted: boolean;
  generatorOn: boolean;
  wellCranked: boolean;
  safeOpened: boolean;
  jewelryBoxOpened: boolean;
  atticChestOpened: boolean;
  workbenchHasCrankArm: boolean;
  workbenchHasIronRod: boolean;
  keypadCode: string;
  frontPlankRemoved: boolean;
  frontPadlockOpen: boolean;
  frontChainCut: boolean;
  frontKeypadOpen: boolean;
  frontMasterOpen: boolean;
}

export interface EnemyNetworkState {
  id: EnemyType;
  enabled: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  aiState: 'patrol' | 'investigate' | 'chase' | 'aiming' | 'firing' | 'reloading' | 'searching' | 'hidden' | 'manifested';
  targetPlayerId: string | null;
  aimProgress: number; // 0..1 for Grandpa
  manifestTimer: number; // for Slendrina
}

export interface PlayerNetworkState {
  id: string;
  username: string;
  characterId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  hidingSpotId: string | null;
  heldItem: ItemId | null;
  alive: boolean;
  escaped: boolean;
  flashlightOn: boolean;
  isHost?: boolean;
  ready?: boolean;
}

export interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  timestamp: number;
  system?: boolean;
}

export interface RoomSummary {
  id: string;
  name: string;
  hostName: string;
  hasPassword: boolean;
  playerCount: number;
  maxPlayers: number;
  difficulty: DifficultyId;
  enemies: EnemyConfig;
  status: 'lobby' | 'playing' | 'ended';
}

export interface RoomStatePayload {
  room: RoomSummary;
  players: Array<{
    id: string;
    username: string;
    characterId: string;
    ready: boolean;
    isHost: boolean;
    connected: boolean;
  }>;
  chat: ChatMessage[];
}

export interface MatchSnapshot {
  day: number;
  maxDays: number;
  difficulty: DifficultyId;
  enemiesEnabled: EnemyConfig;
  phase: 'day_intro' | 'playing' | 'day_transition' | 'escaped' | 'game_over';
  phaseTimer: number;
  players: Record<string, PlayerNetworkState>;
  enemies: Record<EnemyType, EnemyNetworkState>;
  items: WorldItemState[];
  doors: Record<string, DoorState>;
  puzzles: PuzzleProgressState;
  winnerNames: string[];
  eliminatedReason?: string;
}

export interface ControlLayoutConfig {
  controlSize: number; // 40 to 200 (%)
  joystickPos: { x: number; y: number }; // % from left/bottom
  crouchPos: { x: number; y: number }; // % from right/bottom
  interactPos: { x: number; y: number };
  dropPos: { x: number; y: number };
  hidePos: { x: number; y: number };
  flashlightPos: { x: number; y: number };
}

export interface GameSettings {
  graphicsQuality: 'low' | 'medium' | 'high';
  soundVolume: number; // 0..1
  musicVolume: number; // 0..1
  sensitivity: number; // 0.2..2.5
  controls: ControlLayoutConfig;
}

export const DEFAULT_CONTROLS: ControlLayoutConfig = {
  controlSize: 100,
  joystickPos: { x: 11, y: 16 },
  crouchPos: { x: 20, y: 12 },
  interactPos: { x: 11, y: 31 },
  dropPos: { x: 24, y: 27 },
  hidePos: { x: 11, y: 47 },
  flashlightPos: { x: 24, y: 42 },
};

export const DEFAULT_SETTINGS: GameSettings = {
  graphicsQuality: 'high',
  soundVolume: 0.85,
  musicVolume: 0.6,
  sensitivity: 1.0,
  controls: DEFAULT_CONTROLS,
};
