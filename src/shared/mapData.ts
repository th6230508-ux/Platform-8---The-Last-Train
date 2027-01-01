import type { ItemId } from './types.ts';

export interface WallBox {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  material: 'plaster' | 'wood' | 'brick' | 'concrete' | 'stone' | 'bookshelf' | 'metal';
  doorId?: string; // If present, collision is active only when door is closed
}

export interface DoorDefinition {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  axis: 'x' | 'z'; // 'z' means wall runs along Z (door blocks X); 'x' means wall runs along X (door blocks Z)
  hingeSide: 1 | -1;
  openAngle: number;
  defaultLocked: boolean;
  requiredKey?: ItemId;
  isFrontEscape?: boolean;
  isSecretBookshelf?: boolean;
}

export interface HidingSpotDef {
  id: string;
  label: string;
  type: 'wardrobe' | 'bed' | 'crate' | 'curtain';
  x: number;
  y: number;
  z: number;
  lookYaw: number;
  exitX: number;
  exitZ: number;
  zoneId: string;
}

export interface PuzzleStationDef {
  id: string;
  label: string;
  type: 'front_door' | 'lever' | 'fuse_box' | 'workbench' | 'well' | 'safe' | 'jewelry_box' | 'attic_chest' | 'keypad_clue';
  x: number;
  y: number;
  z: number;
  zoneId: string;
}

export interface ItemSpawnSpot {
  id: string;
  zoneId: string;
  x: number;
  y: number;
  z: number;
  tierHint?: 'furniture' | 'floor';
}

export interface WaypointNode {
  id: string;
  x: number;
  y: number;
  z: number;
  zoneId: string;
  neighbors: string[];
}

export const PLAYER_RADIUS = 0.38;
export const PLAYER_HEIGHT_STAND = 1.65;
export const PLAYER_HEIGHT_CROUCH = 1.0;

// Stair zones for smooth vertical movement
export function getFloorYAt(x: number, z: number, currentY: number): number {
  // Grand Staircase: x in [-1.45, 1.45], z from 2.2 (y=0) to -2.8 (y=3.4)
  if (x >= -1.45 && x <= 1.45 && z >= -2.9 && z <= 2.35 && currentY > -1.2) {
    const t = Math.max(0, Math.min(1, (2.2 - z) / 5.0));
    return t * 3.4;
  }

  // Basement Staircase: x in [4.1, 6.9], z from -0.5 (y=0) to -6.5 (y=-3.2)
  if (x >= 4.1 && x <= 6.9 && z >= -6.6 && z <= -0.35 && currentY < 1.8) {
    const t = Math.max(0, Math.min(1, (-0.5 - z) / 6.0));
    return -t * 3.2;
  }

  if (currentY >= 2.2) return 3.4;
  if (currentY <= -1.6) return -3.2;
  return 0;
}

export function getZoneAt(x: number, y: number, z: number): string {
  if (y < -1.5) return 'basement';
  if (y > 2.0) {
    if (x < -4) return z > 4.5 ? 'bathroom' : 'attic';
    if (x > 4) return 'bedroom';
    return 'upper_hall';
  }
  if (z > 10.1) return 'porch';
  if (x < -4) return z > 1.5 ? 'living' : 'kitchen';
  if (x > 11.9) return 'secret_alcove';
  if (x > 4) return z > 1.5 ? 'study' : 'basement_entry';
  if (z < -3.2) return 'rear_shed';
  return 'foyer';
}

export const DOORS: DoorDefinition[] = [
  {
    id: 'door_front_escape',
    label: 'Front Escape Door',
    x: 0,
    y: 0,
    z: 10,
    width: 2.2,
    height: 2.6,
    axis: 'x',
    hingeSide: -1,
    openAngle: -Math.PI * 0.55,
    defaultLocked: true,
    isFrontEscape: true,
  },
  {
    id: 'door_living',
    label: 'Living Room Door',
    x: -4,
    y: 0,
    z: 5.8,
    width: 2.0,
    height: 2.5,
    axis: 'z',
    hingeSide: -1,
    openAngle: Math.PI * 0.52,
    defaultLocked: false,
  },
  {
    id: 'door_kitchen',
    label: 'Kitchen Door',
    x: -4,
    y: 0,
    z: -1.0,
    width: 2.0,
    height: 2.5,
    axis: 'z',
    hingeSide: 1,
    openAngle: -Math.PI * 0.52,
    defaultLocked: false,
  },
  {
    id: 'door_study',
    label: 'Study Door',
    x: 4,
    y: 0,
    z: 5.8,
    width: 2.0,
    height: 2.5,
    axis: 'z',
    hingeSide: -1,
    openAngle: -Math.PI * 0.52,
    defaultLocked: true,
    requiredKey: 'study_key',
  },
  {
    id: 'door_basement',
    label: 'Basement Stair Door',
    x: 4,
    y: 0,
    z: -1.0,
    width: 2.0,
    height: 2.5,
    axis: 'z',
    hingeSide: -1,
    openAngle: -Math.PI * 0.52,
    defaultLocked: true,
    requiredKey: 'basement_key',
  },
  {
    id: 'door_rear_shed',
    label: 'Courtyard Shed Door',
    x: 0,
    y: 0,
    z: -3.2,
    width: 2.2,
    height: 2.5,
    axis: 'x',
    hingeSide: -1,
    openAngle: Math.PI * 0.52,
    defaultLocked: false,
  },
  {
    id: 'door_secret_bookshelf',
    label: 'Secret Bookshelf Passage',
    x: 12,
    y: 0,
    z: 6.2,
    width: 2.4,
    height: 2.8,
    axis: 'z',
    hingeSide: -1,
    openAngle: Math.PI * 0.48,
    defaultLocked: true,
    isSecretBookshelf: true,
  },
  {
    id: 'door_cellar',
    label: 'Cellar Gate',
    x: -5.5,
    y: -3.2,
    z: 0,
    width: 2.0,
    height: 2.5,
    axis: 'x',
    hingeSide: -1,
    openAngle: -Math.PI * 0.5,
    defaultLocked: false,
  },
  {
    id: 'door_bedroom',
    label: 'Master Bedroom Door',
    x: 4,
    y: 3.4,
    z: 3.5,
    width: 2.0,
    height: 2.5,
    axis: 'z',
    hingeSide: -1,
    openAngle: -Math.PI * 0.52,
    defaultLocked: false,
  },
  {
    id: 'door_attic',
    label: 'Attic Trophy Door',
    x: -4,
    y: 3.4,
    z: -3.5,
    width: 2.0,
    height: 2.5,
    axis: 'z',
    hingeSide: -1,
    openAngle: Math.PI * 0.52,
    defaultLocked: true,
    requiredKey: 'attic_key',
  },
  {
    id: 'door_bathroom',
    label: 'Bathroom Door',
    x: -4,
    y: 3.4,
    z: 7.0,
    width: 2.0,
    height: 2.5,
    axis: 'z',
    hingeSide: -1,
    openAngle: Math.PI * 0.52,
    defaultLocked: false,
  },
];

export const WALLS: WallBox[] = [
  // ================= GROUND FLOOR (y: 0..3.2) =================
  // Outer West wall
  { id: 'gf_west', minX: -12.3, maxX: -12, minY: 0, maxY: 3.2, minZ: -9.2, maxZ: 10.2, material: 'plaster' },
  // Outer North wall
  { id: 'gf_north', minX: -12.3, maxX: 12.3, minY: 0, maxY: 3.2, minZ: -9.3, maxZ: -9, material: 'plaster' },
  // Outer South wall (left & right of Front Door x: [-1.1, 1.1])
  { id: 'gf_south_l', minX: -12.3, maxX: -1.1, minY: 0, maxY: 3.2, minZ: 9.9, maxZ: 10.2, material: 'brick' },
  { id: 'gf_south_r', minX: 1.1, maxX: 12.3, minY: 0, maxY: 3.2, minZ: 9.9, maxZ: 10.2, material: 'brick' },
  // Outer East wall (split for Secret Alcove z: [5.0, 7.4])
  { id: 'gf_east_1', minX: 12, maxX: 12.3, minY: 0, maxY: 3.2, minZ: -9.2, maxZ: 5.0, material: 'plaster' },
  { id: 'gf_east_2', minX: 12, maxX: 12.3, minY: 0, maxY: 3.2, minZ: 7.4, maxZ: 10.2, material: 'plaster' },
  // Secret Alcove walls (x: [12, 15], z: [4.5, 8.2])
  { id: 'alcove_north', minX: 12, maxX: 15.2, minY: 0, maxY: 3.2, minZ: 4.3, maxZ: 4.6, material: 'stone' },
  { id: 'alcove_south', minX: 12, maxX: 15.2, minY: 0, maxY: 3.2, minZ: 8.0, maxZ: 8.3, material: 'stone' },
  { id: 'alcove_east', minX: 14.9, maxX: 15.2, minY: 0, maxY: 3.2, minZ: 4.3, maxZ: 8.3, material: 'stone' },

  // Interior West Partition x = -4 (door_living at z=[4.8, 6.8], door_kitchen at z=[-2.0, 0.0])
  { id: 'gf_int_w1', minX: -4.15, maxX: -3.85, minY: 0, maxY: 3.2, minZ: -9.0, maxZ: -2.0, material: 'plaster' },
  { id: 'gf_int_w2', minX: -4.15, maxX: -3.85, minY: 0, maxY: 3.2, minZ: 0.0, maxZ: 4.8, material: 'plaster' },
  { id: 'gf_int_w3', minX: -4.15, maxX: -3.85, minY: 0, maxY: 3.2, minZ: 6.8, maxZ: 10.0, material: 'plaster' },

  // Living/Kitchen divider z = 1.5 (doorway x=[-9, -7])
  { id: 'gf_lk_1', minX: -12, maxX: -9, minY: 0, maxY: 3.2, minZ: 1.35, maxZ: 1.65, material: 'plaster' },
  { id: 'gf_lk_2', minX: -7, maxX: -4, minY: 0, maxY: 3.2, minZ: 1.35, maxZ: 1.65, material: 'plaster' },

  // Interior East Partition x = 4 (door_study at z=[4.8, 6.8], door_basement at z=[-2.0, 0.0])
  { id: 'gf_int_e1', minX: 3.85, maxX: 4.15, minY: 0, maxY: 3.2, minZ: -9.0, maxZ: -2.0, material: 'plaster' },
  { id: 'gf_int_e2', minX: 3.85, maxX: 4.15, minY: 0, maxY: 3.2, minZ: 0.0, maxZ: 4.8, material: 'plaster' },
  { id: 'gf_int_e3', minX: 3.85, maxX: 4.15, minY: 0, maxY: 3.2, minZ: 6.8, maxZ: 10.0, material: 'plaster' },

  // Study/Basement Entry divider z = 1.5
  { id: 'gf_sb_div', minX: 4, maxX: 12, minY: 0, maxY: 3.2, minZ: 1.35, maxZ: 1.65, material: 'plaster' },
  // Basement Stairwell enclosure east wall x = 7.1
  { id: 'gf_bst_east', minX: 6.95, maxX: 7.25, minY: 0, maxY: 3.2, minZ: -9.0, maxZ: 1.5, material: 'stone' },

  // Rear Shed divider z = -3.2 (door_rear_shed at x=[-1.1, 1.1])
  { id: 'gf_rear_l', minX: -4, maxX: -1.1, minY: 0, maxY: 3.2, minZ: -3.35, maxZ: -3.05, material: 'wood' },
  { id: 'gf_rear_r', minX: 1.1, maxX: 4, minY: 0, maxY: 3.2, minZ: -3.35, maxZ: -3.05, material: 'wood' },

  // Porch boundary rails (keeps player inside escape courtyard)
  { id: 'porch_w', minX: -5.5, maxX: -5.2, minY: 0, maxY: 2.5, minZ: 10.0, maxZ: 16.5, material: 'stone' },
  { id: 'porch_e', minX: 5.2, maxX: 5.5, minY: 0, maxY: 2.5, minZ: 10.0, maxZ: 16.5, material: 'stone' },
  { id: 'porch_s', minX: -5.5, maxX: 5.5, minY: 0, maxY: 2.5, minZ: 16.2, maxZ: 16.5, material: 'stone' },

  // ================= BASEMENT (y: -3.2..0) =================
  { id: 'bm_west', minX: -9.2, maxX: -8.9, minY: -3.2, maxY: 0, minZ: -9.5, maxZ: 4.5, material: 'concrete' },
  { id: 'bm_east', minX: 7.0, maxX: 7.3, minY: -3.2, maxY: 0, minZ: -9.5, maxZ: 4.5, material: 'concrete' },
  { id: 'bm_north', minX: -9.2, maxX: 7.3, minY: -3.2, maxY: 0, minZ: -9.6, maxZ: -9.3, material: 'concrete' },
  { id: 'bm_south', minX: -9.2, maxX: 7.3, minY: -3.2, maxY: 0, minZ: 4.3, maxZ: 4.6, material: 'concrete' },
  // Cellar starting room divider (z = 0, doorway x=[-6.5, -4.5], plus east wall x=-2.5)
  { id: 'bm_cellar_z1', minX: -9.0, maxX: -6.5, minY: -3.2, maxY: 0, minZ: -0.15, maxZ: 0.15, material: 'metal' },
  { id: 'bm_cellar_z2', minX: -4.5, maxX: -2.5, minY: -3.2, maxY: 0, minZ: -0.15, maxZ: 0.15, material: 'metal' },
  { id: 'bm_cellar_e', minX: -2.65, maxX: -2.35, minY: -3.2, maxY: 0, minZ: 0, maxZ: 4.5, material: 'concrete' },
  // Basement stair side barrier (prevents walking under high stair until bottom)
  { id: 'bm_stair_w', minX: 3.9, maxX: 4.15, minY: -3.2, maxY: 0, minZ: -5.2, maxZ: 0.5, material: 'concrete' },

  // ================= UPPER FLOOR (y: 3.4..6.6) =================
  { id: 'uf_west', minX: -12.3, maxX: -12, minY: 3.4, maxY: 6.6, minZ: -9.2, maxZ: 10.2, material: 'plaster' },
  { id: 'uf_east', minX: 12, maxX: 12.3, minY: 3.4, maxY: 6.6, minZ: -9.2, maxZ: 10.2, material: 'plaster' },
  { id: 'uf_north', minX: -12.3, maxX: 12.3, minY: 3.4, maxY: 6.6, minZ: -9.3, maxZ: -9, material: 'plaster' },
  { id: 'uf_south', minX: -12.3, maxX: 12.3, minY: 3.4, maxY: 6.6, minZ: 9.9, maxZ: 10.2, material: 'plaster' },

  // Upper West Partition x = -4 (door_attic z=[-4.5, -2.5], door_bathroom z=[6.0, 8.0])
  { id: 'uf_int_w1', minX: -4.15, maxX: -3.85, minY: 3.4, maxY: 6.6, minZ: -9.0, maxZ: -4.5, material: 'wood' },
  { id: 'uf_int_w2', minX: -4.15, maxX: -3.85, minY: 3.4, maxY: 6.6, minZ: -2.5, maxZ: 6.0, material: 'wood' },
  { id: 'uf_int_w3', minX: -4.15, maxX: -3.85, minY: 3.4, maxY: 6.6, minZ: 8.0, maxZ: 10.0, material: 'wood' },
  // Attic/Bathroom divider z = 4.5
  { id: 'uf_ab_div', minX: -12, maxX: -4, minY: 3.4, maxY: 6.6, minZ: 4.35, maxZ: 4.65, material: 'wood' },

  // Upper East Partition x = 4 (door_bedroom z=[2.5, 4.5])
  { id: 'uf_int_e1', minX: 3.85, maxX: 4.15, minY: 3.4, maxY: 6.6, minZ: -9.0, maxZ: 2.5, material: 'plaster' },
  { id: 'uf_int_e2', minX: 3.85, maxX: 4.15, minY: 3.4, maxY: 6.6, minZ: 4.5, maxZ: 10.0, material: 'plaster' },

  // Upper stairwell safety railings (around opening x: [-1.45, 1.45], z: [-2.8, 2.3])
  { id: 'uf_rail_w', minX: -1.65, maxX: -1.45, minY: 3.4, maxY: 4.4, minZ: -2.8, maxZ: 2.3, material: 'wood' },
  { id: 'uf_rail_e', minX: 1.45, maxX: 1.65, minY: 3.4, maxY: 4.4, minZ: -2.8, maxZ: 2.3, material: 'wood' },
  { id: 'uf_rail_s', minX: -1.65, maxX: 1.65, minY: 3.4, maxY: 4.4, minZ: 2.25, maxZ: 2.45, material: 'wood' },
];

// Door blocker boxes (active when door is closed)
export function getDoorWallBox(door: DoorDefinition): WallBox {
  const halfW = door.width / 2;
  if (door.axis === 'x') {
    return {
      id: `door_col_${door.id}`,
      minX: door.x - halfW,
      maxX: door.x + halfW,
      minY: door.y,
      maxY: door.y + door.height,
      minZ: door.z - 0.14,
      maxZ: door.z + 0.14,
      material: door.isSecretBookshelf ? 'bookshelf' : 'wood',
      doorId: door.id,
    };
  }
  return {
    id: `door_col_${door.id}`,
    minX: door.x - 0.14,
    maxX: door.x + 0.14,
    minY: door.y,
    maxY: door.y + door.height,
    minZ: door.z - halfW,
    maxZ: door.z + halfW,
    material: door.isSecretBookshelf ? 'bookshelf' : 'wood',
    doorId: door.id,
  };
}

export const HIDING_SPOTS: HidingSpotDef[] = [
  {
    id: 'hide_living_wardrobe',
    label: 'Oak Wardrobe',
    type: 'wardrobe',
    x: -11.0,
    y: 0,
    z: 8.6,
    lookYaw: -Math.PI / 2,
    exitX: -9.8,
    exitZ: 8.6,
    zoneId: 'living',
  },
  {
    id: 'hide_kitchen_pantry',
    label: 'Pantry Closet',
    type: 'wardrobe',
    x: -11.0,
    y: 0,
    z: -7.5,
    lookYaw: -Math.PI / 2,
    exitX: -9.8,
    exitZ: -7.5,
    zoneId: 'kitchen',
  },
  {
    id: 'hide_shed_crate',
    label: 'Storage Crate',
    type: 'crate',
    x: 2.8,
    y: 0,
    z: -7.8,
    lookYaw: 0,
    exitX: 2.0,
    exitZ: -6.5,
    zoneId: 'rear_shed',
  },
  {
    id: 'hide_basement_locker',
    label: 'Iron Boiler Locker',
    type: 'wardrobe',
    x: -7.8,
    y: -3.2,
    z: -8.0,
    lookYaw: -Math.PI / 2,
    exitX: -6.4,
    exitZ: -8.0,
    zoneId: 'basement',
  },
  {
    id: 'hide_bedroom_bed',
    label: 'Under Four-Poster Bed',
    type: 'bed',
    x: 9.8,
    y: 3.4,
    z: 5.5,
    lookYaw: Math.PI / 2,
    exitX: 7.8,
    exitZ: 5.5,
    zoneId: 'bedroom',
  },
  {
    id: 'hide_bedroom_wardrobe',
    label: 'Bedroom Wardrobe',
    type: 'wardrobe',
    x: 11.0,
    y: 3.4,
    z: -6.5,
    lookYaw: Math.PI / 2,
    exitX: 9.8,
    exitZ: -6.5,
    zoneId: 'bedroom',
  },
  {
    id: 'hide_attic_wardrobe',
    label: 'Attic Trunk Closet',
    type: 'wardrobe',
    x: -11.0,
    y: 3.4,
    z: 2.5,
    lookYaw: -Math.PI / 2,
    exitX: -9.8,
    exitZ: 2.5,
    zoneId: 'attic',
  },
  {
    id: 'hide_bathroom_curtain',
    label: 'Bathtub Curtain',
    type: 'curtain',
    x: -10.8,
    y: 3.4,
    z: 8.6,
    lookYaw: -Math.PI / 2,
    exitX: -9.4,
    exitZ: 8.2,
    zoneId: 'bathroom',
  },
];

export const PUZZLE_STATIONS: PuzzleStationDef[] = [
  { id: 'station_front_door', label: 'Front Escape Locks', type: 'front_door', x: 0, y: 0, z: 9.6, zoneId: 'foyer' },
  { id: 'station_lever', label: 'Hidden Wall Sconce Lever', type: 'lever', x: 3.7, y: 3.4, z: 6.5, zoneId: 'upper_hall' },
  { id: 'station_fuse_box', label: 'Breaker & Fuse Box', type: 'fuse_box', x: -8.6, y: -3.2, z: -4.2, zoneId: 'basement' },
  { id: 'station_workbench', label: 'Forging Workbench', type: 'workbench', x: 0.5, y: -3.2, z: -8.6, zoneId: 'basement' },
  { id: 'station_well', label: 'Indoor Courtyard Well', type: 'well', x: -1.8, y: 0, z: -6.8, zoneId: 'rear_shed' },
  { id: 'station_safe', label: 'Concealed Iron Safe', type: 'safe', x: 14.1, y: 0, z: 6.3, zoneId: 'secret_alcove' },
  { id: 'station_jewelry_box', label: 'Locked Jewelry Box', type: 'jewelry_box', x: 10.6, y: 3.4, z: -2.0, zoneId: 'bedroom' },
  { id: 'station_attic_chest', label: 'Chained Attic Chest', type: 'attic_chest', x: -10.4, y: 3.4, z: -7.2, zoneId: 'attic' },
  { id: 'station_keypad_clue', label: 'Scrawled Security Ledger', type: 'keypad_clue', x: -6.8, y: 3.4, z: 9.1, zoneId: 'bathroom' },
];

export const ITEM_SPAWN_SPOTS: ItemSpawnSpot[] = [
  // Tier 0 reachable immediately (Foyer, Living, Kitchen, Rear Shed, Upper Hall, Bedroom, Bathroom)
  { id: 'sp_foyer_table', zoneId: 'foyer', x: -2.6, y: 0.78, z: 8.6 },
  { id: 'sp_living_coffee', zoneId: 'living', x: -8.0, y: 0.55, z: 6.0 },
  { id: 'sp_living_mantel', zoneId: 'living', x: -11.1, y: 1.1, z: 3.6 },
  { id: 'sp_kitchen_table', zoneId: 'kitchen', x: -8.2, y: 0.82, z: -3.2 },
  { id: 'sp_kitchen_counter', zoneId: 'kitchen', x: -11.1, y: 0.92, z: -0.5 },
  { id: 'sp_rear_shelf', zoneId: 'rear_shed', x: -3.1, y: 0.85, z: -8.2 },
  { id: 'sp_upper_console', zoneId: 'upper_hall', x: -2.8, y: 4.25, z: 8.8 },
  { id: 'sp_upper_landing', zoneId: 'upper_hall', x: 2.6, y: 3.45, z: -7.8 },
  { id: 'sp_bedroom_desk', zoneId: 'bedroom', x: 6.2, y: 4.2, z: -7.8 },
  { id: 'sp_bedroom_nightstand', zoneId: 'bedroom', x: 11.0, y: 4.05, z: 3.2 },
  { id: 'sp_bathroom_sink', zoneId: 'bathroom', x: -5.4, y: 4.25, z: 9.0 },

  // Gated zones (unlocked via progression)
  { id: 'sp_study_desk', zoneId: 'study', x: 8.4, y: 0.82, z: 6.4 },
  { id: 'sp_study_side', zoneId: 'study', x: 5.5, y: 0.85, z: 9.0 },
  { id: 'sp_basement_table', zoneId: 'basement', x: -2.2, y: -2.4, z: -5.5 },
  { id: 'sp_basement_shelf', zoneId: 'basement', x: 2.6, y: -2.35, z: -2.5 },
  { id: 'sp_attic_crate', zoneId: 'attic', x: -6.8, y: 4.15, z: -6.8 },
  { id: 'sp_attic_pedestal', zoneId: 'attic', x: -9.5, y: 4.2, z: -1.8 },
];

// Enemy navigation waypoints across all 3 floors
export const WAYPOINTS: WaypointNode[] = [
  // Ground floor
  { id: 'wp_foyer_s', x: 0, y: 0, z: 7.5, zoneId: 'foyer', neighbors: ['wp_foyer_n', 'wp_living_e', 'wp_study_w'] },
  { id: 'wp_foyer_n', x: -2.4, y: 0, z: 1.5, zoneId: 'foyer', neighbors: ['wp_foyer_s', 'wp_kitchen_e', 'wp_rear_n', 'wp_stair_bot', 'wp_foyer_e'] },
  { id: 'wp_foyer_e', x: 2.5, y: 0, z: -0.5, zoneId: 'foyer', neighbors: ['wp_foyer_n', 'wp_foyer_s', 'wp_bst_top', 'wp_rear_n'] },
  { id: 'wp_living_e', x: -5.5, y: 0, z: 5.8, zoneId: 'living', neighbors: ['wp_foyer_s', 'wp_living_c'] },
  { id: 'wp_living_c', x: -8.0, y: 0, z: 3.5, zoneId: 'living', neighbors: ['wp_living_e', 'wp_kitchen_n'] },
  { id: 'wp_kitchen_n', x: -8.0, y: 0, z: -0.5, zoneId: 'kitchen', neighbors: ['wp_living_c', 'wp_kitchen_e', 'wp_kitchen_s'] },
  { id: 'wp_kitchen_e', x: -5.2, y: 0, z: -1.0, zoneId: 'kitchen', neighbors: ['wp_foyer_n', 'wp_kitchen_n'] },
  { id: 'wp_kitchen_s', x: -8.5, y: 0, z: -5.5, zoneId: 'kitchen', neighbors: ['wp_kitchen_n'] },
  { id: 'wp_study_w', x: 5.8, y: 0, z: 5.8, zoneId: 'study', neighbors: ['wp_foyer_s', 'wp_study_e'] },
  { id: 'wp_study_e', x: 10.2, y: 0, z: 6.2, zoneId: 'study', neighbors: ['wp_study_w'] },
  { id: 'wp_rear_n', x: 0, y: 0, z: -5.2, zoneId: 'rear_shed', neighbors: ['wp_foyer_n', 'wp_foyer_e'] },

  // Grand Stairs
  { id: 'wp_stair_bot', x: 0, y: 0, z: 2.3, zoneId: 'foyer', neighbors: ['wp_foyer_s', 'wp_foyer_n', 'wp_stair_mid'] },
  { id: 'wp_stair_mid', x: 0, y: 1.7, z: -0.3, zoneId: 'foyer', neighbors: ['wp_stair_bot', 'wp_stair_top'] },
  { id: 'wp_stair_top', x: 0, y: 3.4, z: -3.2, zoneId: 'upper_hall', neighbors: ['wp_stair_mid', 'wp_uh_w', 'wp_uh_e', 'wp_uh_n'] },

  // Upper Floor
  { id: 'wp_uh_n', x: 0, y: 3.4, z: -6.5, zoneId: 'upper_hall', neighbors: ['wp_stair_top', 'wp_uh_w', 'wp_uh_e'] },
  { id: 'wp_uh_w', x: -2.6, y: 3.4, z: -3.5, zoneId: 'upper_hall', neighbors: ['wp_stair_top', 'wp_uh_n', 'wp_attic_e', 'wp_uh_s'] },
  { id: 'wp_uh_s', x: -2.6, y: 3.4, z: 7.0, zoneId: 'upper_hall', neighbors: ['wp_uh_w', 'wp_bath_e', 'wp_uh_e'] },
  { id: 'wp_uh_e', x: 2.6, y: 3.4, z: 3.5, zoneId: 'upper_hall', neighbors: ['wp_stair_top', 'wp_uh_n', 'wp_uh_s', 'wp_bed_w'] },
  { id: 'wp_bed_w', x: 6.2, y: 3.4, z: 3.5, zoneId: 'bedroom', neighbors: ['wp_uh_e', 'wp_bed_s', 'wp_bed_n'] },
  { id: 'wp_bed_s', x: 8.5, y: 3.4, z: 7.5, zoneId: 'bedroom', neighbors: ['wp_bed_w'] },
  { id: 'wp_bed_n', x: 8.5, y: 3.4, z: -4.5, zoneId: 'bedroom', neighbors: ['wp_bed_w'] },
  { id: 'wp_attic_e', x: -6.2, y: 3.4, z: -3.5, zoneId: 'attic', neighbors: ['wp_uh_w', 'wp_attic_c'] },
  { id: 'wp_attic_c', x: -8.5, y: 3.4, z: 0.5, zoneId: 'attic', neighbors: ['wp_attic_e'] },
  { id: 'wp_bath_e', x: -6.5, y: 3.4, z: 7.0, zoneId: 'bathroom', neighbors: ['wp_uh_s'] },

  // Basement Stairs & Basement
  { id: 'wp_bst_top', x: 5.5, y: 0, z: -0.8, zoneId: 'basement_entry', neighbors: ['wp_foyer_e', 'wp_bst_mid'] },
  { id: 'wp_bst_mid', x: 5.5, y: -1.6, z: -3.5, zoneId: 'basement_entry', neighbors: ['wp_bst_top', 'wp_bst_bot'] },
  { id: 'wp_bst_bot', x: 5.5, y: -3.2, z: -7.2, zoneId: 'basement', neighbors: ['wp_bst_mid', 'wp_bm_c'] },
  { id: 'wp_bm_c', x: -1.0, y: -3.2, z: -5.5, zoneId: 'basement', neighbors: ['wp_bst_bot', 'wp_bm_w', 'wp_bm_cellar'] },
  { id: 'wp_bm_w', x: -6.2, y: -3.2, z: -4.5, zoneId: 'basement', neighbors: ['wp_bm_c', 'wp_bm_cellar'] },
  { id: 'wp_bm_cellar', x: -5.5, y: -3.2, z: 2.0, zoneId: 'basement', neighbors: ['wp_bm_w', 'wp_bm_c'] },
];

const WAYPOINT_MAP = new Map(WAYPOINTS.map((w) => [w.id, w]));

export function findNearestWaypoint(x: number, y: number, z: number): WaypointNode {
  let best = WAYPOINTS[0];
  let bestDist = Infinity;
  for (const wp of WAYPOINTS) {
    const dy = (wp.y - y) * 2.5;
    const d2 = (wp.x - x) ** 2 + dy * dy + (wp.z - z) ** 2;
    if (d2 < bestDist) {
      bestDist = d2;
      best = wp;
    }
  }
  return best;
}

export function findNextWaypointTowards(
  fromX: number,
  fromY: number,
  fromZ: number,
  toX: number,
  toY: number,
  toZ: number
): WaypointNode {
  const start = findNearestWaypoint(fromX, fromY, fromZ);
  const goal = findNearestWaypoint(toX, toY, toZ);
  if (start.id === goal.id) return goal;

  const queue: string[] = [start.id];
  const parent = new Map<string, string | null>([[start.id, null]]);

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr === goal.id) break;
    const node = WAYPOINT_MAP.get(curr);
    if (!node) continue;
    for (const nb of node.neighbors) {
      if (!parent.has(nb)) {
        parent.set(nb, curr);
        queue.push(nb);
      }
    }
  }

  if (!parent.has(goal.id)) return start;
  let step = goal.id;
  while (parent.get(step) && parent.get(step) !== start.id) {
    step = parent.get(step)!;
  }
  return WAYPOINT_MAP.get(step) ?? goal;
}

// Circle-vs-AABB collision resolution in XZ plane for player/enemy movement
export function resolveEntityCollision(
  x: number,
  y: number,
  z: number,
  radius: number,
  doorOpenState: Record<string, boolean>
): { x: number; z: number } {
  let rx = x;
  let rz = z;
  const entMinY = y + 0.15;
  const entMaxY = y + 1.5;

  const allBoxes: WallBox[] = [...WALLS];
  for (const d of DOORS) {
    if (!doorOpenState[d.id]) {
      allBoxes.push(getDoorWallBox(d));
    }
  }

  // Two passes for corner stability
  for (let pass = 0; pass < 2; pass++) {
    for (const w of allBoxes) {
      if (entMaxY <= w.minY || entMinY >= w.maxY) continue;
      const closestX = Math.max(w.minX, Math.min(rx, w.maxX));
      const closestZ = Math.max(w.minZ, Math.min(rz, w.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // Inside box center fallback: push out along shallowest axis
          const penLeft = Math.abs(rx - w.minX);
          const penRight = Math.abs(w.maxX - rx);
          const penTop = Math.abs(rz - w.minZ);
          const penBot = Math.abs(w.maxZ - rz);
          const minPen = Math.min(penLeft, penRight, penTop, penBot);
          if (minPen === penLeft) rx = w.minX - radius;
          else if (minPen === penRight) rx = w.maxX + radius;
          else if (minPen === penTop) rz = w.minZ - radius;
          else rz = w.maxZ + radius;
        }
      }
    }
  }

  return { x: rx, z: rz };
}

// Ray-vs-AABB line-of-sight check for AI vision & Grandpa shooting
export function hasLineOfSight(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  doorOpenState: Record<string, boolean>
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (len < 0.01) return true;

  const allBoxes: WallBox[] = [...WALLS];
  for (const d of DOORS) {
    if (!doorOpenState[d.id]) {
      allBoxes.push(getDoorWallBox(d));
    }
  }

  for (const b of allBoxes) {
    let tmin = 0;
    let tmax = 1;
    const axes: Array<[number, number, number, number]> = [
      [x1, dx, b.minX, b.maxX],
      [y1, dy, b.minY, b.maxY],
      [z1, dz, b.minZ, b.maxZ],
    ];
    let hit = true;
    for (const [o, d, minB, maxB] of axes) {
      if (Math.abs(d) < 1e-6) {
        if (o < minB || o > maxB) {
          hit = false;
          break;
        }
      } else {
        let t1 = (minB - o) / d;
        let t2 = (maxB - o) / d;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) {
          hit = false;
          break;
        }
      }
    }
    if (hit && tmin > 0.02 && tmin < 0.98) {
      return false;
    }
  }
  return true;
}
