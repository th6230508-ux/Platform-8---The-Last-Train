import { DOORS, ITEM_SPAWN_SPOTS, PUZZLE_STATIONS } from './mapData.ts';
import {
  DIFFICULTIES,
  type DifficultyId,
  type DoorState,
  type ItemId,
  type PuzzleProgressState,
  type WorldItemState,
} from './types.ts';

export interface GeneratedMatchPuzzle {
  items: WorldItemState[];
  doors: Record<string, DoorState>;
  puzzles: PuzzleProgressState;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function randomCode4(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

/**
 * Generates randomized item & lock placements and validates via forward reachability simulation
 * so that NO required item is ever trapped behind its own lock and every match is 100% solvable.
 */
export function generateValidatedPuzzle(difficulty: DifficultyId): GeneratedMatchPuzzle {
  const complexity = DIFFICULTIES[difficulty].puzzleComplexity;

  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = buildCandidatePuzzle(complexity);
    if (verifyPuzzleSolvable(candidate, complexity)) {
      return candidate;
    }
  }

  // Deterministic guaranteed fallback (should never be needed since buildCandidatePuzzle is topological)
  return buildCandidatePuzzle(complexity, true);
}

function buildCandidatePuzzle(complexity: 1 | 2 | 3, deterministic = false): GeneratedMatchPuzzle {
  const keypadCode = deterministic ? '4829' : randomCode4();

  const doors: Record<string, DoorState> = {};
  for (const d of DOORS) {
    let isLocked = d.defaultLocked;
    // On Practice/Easy (complexity 1), Study door starts unlocked for smoother pacing
    if (complexity === 1 && d.id === 'door_study') {
      isLocked = false;
    }
    doors[d.id] = {
      id: d.id,
      label: d.label,
      isOpen: false,
      isLocked,
      requiredKey: d.requiredKey,
      isFrontEscape: d.isFrontEscape,
      isSecretBookshelf: d.isSecretBookshelf,
      frontLocks: d.isFrontEscape
        ? {
            plankRemoved: false,
            padlockUnlocked: false,
            chainCut: complexity === 1, // Chain lock only on Normal+
            powerRestored: complexity === 1, // Electric keypad only on Normal+
            keypadUnlocked: complexity === 1,
            masterUnlocked: false,
          }
        : undefined,
    };
  }

  const puzzles: PuzzleProgressState = {
    leverPulled: false,
    fuseAInserted: complexity === 1,
    fuseBInserted: complexity < 3, // Hard & Extreme require 2 fuses; Normal requires 1 fuse (fuse_a)
    generatorOn: complexity === 1,
    wellCranked: false,
    safeOpened: false,
    jewelryBoxOpened: false,
    atticChestOpened: false,
    workbenchHasCrankArm: false,
    workbenchHasIronRod: false,
    keypadCode,
    frontPlankRemoved: false,
    frontPadlockOpen: false,
    frontChainCut: complexity === 1,
    frontKeypadOpen: complexity === 1,
    frontMasterOpen: false,
  };

  // Group spawn spots by zone
  const spotsByZone = new Map<string, typeof ITEM_SPAWN_SPOTS>();
  for (const s of ITEM_SPAWN_SPOTS) {
    const list = spotsByZone.get(s.zoneId) ?? [];
    list.push(s);
    spotsByZone.set(s.zoneId, list);
  }

  const usedSpotIds = new Set<string>();
  const items: WorldItemState[] = [];
  let uidCounter = 1;

  const pickSpot = (allowedZones: string[]) => {
    const pool = ITEM_SPAWN_SPOTS.filter(
      (s) => allowedZones.includes(s.zoneId) && !usedSpotIds.has(s.id)
    );
    const chosen = deterministic ? pool[0] : shuffle(pool)[0];
    if (!chosen) return null;
    usedSpotIds.add(chosen.id);
    return chosen;
  };

  const addWorldItem = (itemId: ItemId, allowedZones: string[], containerId?: string) => {
    if (containerId) {
      const station = PUZZLE_STATIONS.find((st) => st.id === containerId)!;
      items.push({
        uid: `item_${uidCounter++}`,
        itemId,
        zoneId: station.zoneId,
        x: station.x,
        y: station.y + 0.85,
        z: station.z,
        pickedBy: null,
        revealed: false,
        containerId,
      });
      return;
    }
    const spot = pickSpot(allowedZones);
    if (!spot) return;
    items.push({
      uid: `item_${uidCounter++}`,
      itemId,
      zoneId: spot.zoneId,
      x: spot.x,
      y: spot.y,
      z: spot.z,
      pickedBy: null,
      revealed: true,
    });
  };

  // Tier 0 zones (always reachable immediately from Master Bedroom spawn)
  const tier0Zones = ['foyer', 'living', 'kitchen', 'rear_shed', 'upper_hall', 'bedroom', 'bathroom'];
  // If Study is unlocked on complexity 1, add it to tier0
  if (!doors['door_study'].isLocked) tier0Zones.push('study');

  // 1. Place Brass Key in Tier 0 -> opens Bedroom Jewelry Box
  addWorldItem('brass_key', ['foyer', 'living', 'kitchen', 'upper_hall', 'bathroom']);

  // 2. Jewelry Box holds Basement Key (or Study Key on Normal+)
  if (complexity === 1) {
    addWorldItem('basement_key', [], 'station_jewelry_box');
    addWorldItem('attic_key', tier0Zones);
    addWorldItem('crowbar', [...tier0Zones, 'basement']);
    addWorldItem('padlock_key', ['basement', 'attic', 'study']);
    addWorldItem('safe_wheel', [...tier0Zones, 'basement']);
    addWorldItem('master_key', [], 'station_safe');
  } else {
    // Normal / Hard / Extreme multi-step topological chain:
    // Tier 0 -> brass_key -> Jewelry Box -> study_key
    // Tier 0 -> well_crank (or crank_handle + iron_rod -> workbench) -> Well -> basement_key
    // Study + Tier 0 -> attic_key -> Attic
    // Study + Basement -> safe_wheel -> Secret Alcove Safe -> master_key
    addWorldItem('study_key', [], 'station_jewelry_box');

    // Basement Key goes inside the Courtyard Well!
    addWorldItem('basement_key', [], 'station_well');

    // How do we open the Well?
    if (complexity === 2) {
      // Normal: Well Crank spawns directly in Tier 0 or Study
      addWorldItem('well_crank', [...tier0Zones, 'study']);
      // Basement key opens Basement -> Fuse A spawns in Tier 0 / Study / Attic
      addWorldItem('attic_key', [...tier0Zones, 'study']);
      addWorldItem('fuse_a', [...tier0Zones, 'study', 'attic']);
      addWorldItem('bolt_cutters', ['basement', 'study', 'attic']);
      addWorldItem('crowbar', [...tier0Zones, 'study']);
      addWorldItem('padlock_key', [], 'station_attic_chest');
      addWorldItem('safe_wheel', ['basement', 'attic', 'study']);
      addWorldItem('master_key', [], 'station_safe');
      addWorldItem('keypad_note', ['bathroom', 'attic', 'study']);
    } else {
      // Hard / Extreme (complexity 3):
      // Need Basement open first? Wait: Workbench is in Basement!
      // So if Well needs Workbench to forge Well Crank, Basement can't be inside the Well!
      // Instead: Attic Key is in Jewelry Box or Study; Attic Chest (opened with Bolt Cutters) holds Basement Key!
      // And Well holds Padlock Key (forged at Basement Workbench using Crank Handle + Iron Rod)!
      // Let's re-assign cleanly so it's 100% acyclic:
      items.pop(); // remove well -> basement_key
      addWorldItem('padlock_key', [], 'station_well');
      addWorldItem('attic_key', ['study', 'living', 'kitchen', 'bathroom']);
      addWorldItem('bolt_cutters', ['study', 'upper_hall', 'bedroom', 'rear_shed']);
      addWorldItem('basement_key', [], 'station_attic_chest');
      addWorldItem('crank_handle', ['basement', 'study', 'kitchen']);
      addWorldItem('iron_rod', ['attic', 'rear_shed', 'living']);
      addWorldItem('fuse_a', ['attic', 'study', 'living']);
      addWorldItem('fuse_b', ['basement', 'bedroom', 'kitchen']);
      addWorldItem('crowbar', [...tier0Zones, 'study', 'basement']);
      addWorldItem('safe_wheel', ['basement', 'attic']);
      addWorldItem('master_key', [], 'station_safe');
      addWorldItem('keypad_note', ['attic', 'basement', 'study']);
    }
  }

  return { items, doors, puzzles };
}

/**
 * Forward BFS reachability verifier to prove the player can unlock every lock
 * and escape through the Front Escape Door without any softlocks.
 */
export function verifyPuzzleSolvable(
  puzzle: GeneratedMatchPuzzle,
  complexity: 1 | 2 | 3
): boolean {
  const owned = new Set<ItemId>();
  const unlockedZones = new Set<string>([
    'bedroom',
    'upper_hall',
    'bathroom',
    'foyer',
    'living',
    'kitchen',
    'rear_shed',
  ]);
  if (!puzzle.doors['door_study'].isLocked) unlockedZones.add('study');
  if (!puzzle.doors['door_basement'].isLocked) unlockedZones.add('basement');
  if (!puzzle.doors['door_attic'].isLocked) unlockedZones.add('attic');

  const openedContainers = new Set<string>();
  let leverPulled = puzzle.puzzles.leverPulled;
  let wellCranked = puzzle.puzzles.wellCranked;
  let generatorOn = puzzle.puzzles.generatorOn;

  let changed = true;
  let safetyCounter = 0;

  while (changed && safetyCounter < 30) {
    changed = false;
    safetyCounter++;

    // Collect all revealed items in currently reachable zones
    for (const item of puzzle.items) {
      if (item.revealed && unlockedZones.has(item.zoneId) && !owned.has(item.itemId)) {
        owned.add(item.itemId);
        changed = true;
      }
    }

    // Pull lever in upper_hall -> unlocks secret_alcove
    if (!leverPulled && unlockedZones.has('upper_hall')) {
      leverPulled = true;
      unlockedZones.add('secret_alcove');
      changed = true;
    }

    // Unlock doors if we have the key
    if (!unlockedZones.has('study') && owned.has('study_key')) {
      unlockedZones.add('study');
      changed = true;
    }
    if (!unlockedZones.has('basement') && owned.has('basement_key')) {
      unlockedZones.add('basement');
      changed = true;
    }
    if (!unlockedZones.has('attic') && owned.has('attic_key')) {
      unlockedZones.add('attic');
      changed = true;
    }

    // Workbench combination in basement
    if (
      unlockedZones.has('basement') &&
      owned.has('crank_handle') &&
      owned.has('iron_rod') &&
      !owned.has('well_crank')
    ) {
      owned.add('well_crank');
      changed = true;
    }

    // Open containers
    if (
      !openedContainers.has('station_jewelry_box') &&
      unlockedZones.has('bedroom') &&
      owned.has('brass_key')
    ) {
      openedContainers.add('station_jewelry_box');
      for (const it of puzzle.items) {
        if (it.containerId === 'station_jewelry_box') owned.add(it.itemId);
      }
      changed = true;
    }

    if (
      !openedContainers.has('station_attic_chest') &&
      unlockedZones.has('attic') &&
      owned.has('bolt_cutters')
    ) {
      openedContainers.add('station_attic_chest');
      for (const it of puzzle.items) {
        if (it.containerId === 'station_attic_chest') owned.add(it.itemId);
      }
      changed = true;
    }

    if (!wellCranked && unlockedZones.has('rear_shed') && owned.has('well_crank')) {
      wellCranked = true;
      for (const it of puzzle.items) {
        if (it.containerId === 'station_well') owned.add(it.itemId);
      }
      changed = true;
    }

    if (
      !openedContainers.has('station_safe') &&
      unlockedZones.has('secret_alcove') &&
      owned.has('safe_wheel')
    ) {
      openedContainers.add('station_safe');
      for (const it of puzzle.items) {
        if (it.containerId === 'station_safe') owned.add(it.itemId);
      }
      changed = true;
    }

    // Fuse box in basement
    if (!generatorOn && unlockedZones.has('basement')) {
      const hasFuseA = puzzle.puzzles.fuseAInserted || owned.has('fuse_a');
      const hasFuseB = puzzle.puzzles.fuseBInserted || owned.has('fuse_b');
      if (hasFuseA && hasFuseB) {
        generatorOn = true;
        changed = true;
      }
    }
  }

  // Check Front Escape Door requirements
  const hasPlankTool = owned.has('crowbar');
  const hasPadlock = owned.has('padlock_key');
  const hasMaster = owned.has('master_key');
  const hasChain = complexity === 1 || owned.has('bolt_cutters');
  const hasKeypad = complexity === 1 || (generatorOn && owned.has('keypad_note'));

  return hasPlankTool && hasPadlock && hasMaster && hasChain && hasKeypad;
}
