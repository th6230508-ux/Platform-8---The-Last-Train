import { DOORS, HIDING_SPOTS, PUZZLE_STATIONS } from './mapData.ts';
import {
  ITEM_DEFINITIONS,
  type DoorState,
  type ItemId,
  type PlayerNetworkState,
  type PuzzleProgressState,
  type WorldItemState,
} from './types.ts';

export interface InteractionResult {
  ok: boolean;
  message: string;
  noise?: { x: number; y: number; z: number; radius: number };
  revealCode?: string;
}

export interface WorldSimState {
  players: Record<string, PlayerNetworkState>;
  items: WorldItemState[];
  doors: Record<string, DoorState>;
  puzzles: PuzzleProgressState;
}

export function tryPickupItem(
  sim: WorldSimState,
  playerId: string,
  itemUid: string
): InteractionResult {
  const player = sim.players[playerId];
  if (!player || !player.alive || player.escaped || player.hidingSpotId) {
    return { ok: false, message: 'Cannot pick up right now.' };
  }
  const item = sim.items.find((it) => it.uid === itemUid);
  if (!item || !item.revealed || item.pickedBy !== null) {
    return { ok: false, message: 'Item no longer available.' };
  }
  const dist = Math.hypot(item.x - player.x, item.z - player.z);
  if (dist > 3.2 || Math.abs(item.y - (player.y + 1.0)) > 2.4) {
    return { ok: false, message: 'Too far away.' };
  }

  // If player already holds an item, drop the previous item cleanly at player feet
  if (player.heldItem) {
    const prevId = player.heldItem;
    const prevItem = sim.items.find((it) => it.pickedBy === playerId && it.itemId === prevId);
    if (prevItem) {
      prevItem.pickedBy = null;
      prevItem.x = player.x;
      prevItem.y = player.y + 0.18;
      prevItem.z = player.z;
    }
  }

  item.pickedBy = playerId;
  player.heldItem = item.itemId;
  return {
    ok: true,
    message: `Picked up ${ITEM_DEFINITIONS[item.itemId].name}`,
  };
}

export function tryDropItem(sim: WorldSimState, playerId: string): InteractionResult {
  const player = sim.players[playerId];
  if (!player || !player.alive || !player.heldItem) {
    return { ok: false, message: 'Nothing to drop.' };
  }
  const itemId = player.heldItem;
  const item = sim.items.find((it) => it.pickedBy === playerId && it.itemId === itemId);
  if (item) {
    item.pickedBy = null;
    item.x = player.x;
    item.y = player.y + 0.18;
    item.z = player.z;
    item.revealed = true;
  }
  player.heldItem = null;
  return {
    ok: true,
    message: `Dropped ${ITEM_DEFINITIONS[itemId].name}`,
    noise: { x: player.x, y: player.y, z: player.z, radius: 11.5 },
  };
}

function consumeHeldItem(sim: WorldSimState, player: PlayerNetworkState) {
  if (!player.heldItem) return;
  const item = sim.items.find((it) => it.pickedBy === player.id && it.itemId === player.heldItem);
  if (item) {
    item.pickedBy = '__consumed__';
    item.revealed = false;
  }
  player.heldItem = null;
}

export function tryInteractDoor(
  sim: WorldSimState,
  playerId: string,
  doorId: string
): InteractionResult {
  const player = sim.players[playerId];
  const doorDef = DOORS.find((d) => d.id === doorId);
  const door = sim.doors[doorId];
  if (!player || !player.alive || !doorDef || !door || player.hidingSpotId) {
    return { ok: false, message: 'Cannot interact.' };
  }

  const dist = Math.hypot(doorDef.x - player.x, doorDef.z - player.z);
  if (dist > 3.2 || Math.abs(doorDef.y - player.y) > 2.2) {
    return { ok: false, message: 'Move closer to the door.' };
  }

  if (door.isFrontEscape) {
    return tryInteractFrontDoor(sim, player, door);
  }

  if (door.isSecretBookshelf) {
    if (!sim.puzzles.leverPulled) {
      return {
        ok: false,
        message: 'A solid mahogany bookshelf. Something behind it sounds hollow...',
      };
    }
    door.isLocked = false;
    door.isOpen = !door.isOpen;
    return {
      ok: true,
      message: door.isOpen ? 'Secret passage opened.' : 'Secret passage closed.',
      noise: { x: doorDef.x, y: doorDef.y, z: doorDef.z, radius: 7 },
    };
  }

  if (door.isLocked) {
    if (door.requiredKey && player.heldItem === door.requiredKey) {
      door.isLocked = false;
      door.isOpen = true;
      const keyName = ITEM_DEFINITIONS[door.requiredKey].name;
      consumeHeldItem(sim, player);
      return {
        ok: true,
        message: `Unlocked ${door.label} with ${keyName}.`,
        noise: { x: doorDef.x, y: doorDef.y, z: doorDef.z, radius: 9 },
      };
    }
    const reqName = door.requiredKey ? ITEM_DEFINITIONS[door.requiredKey].name : 'a key';
    return {
      ok: false,
      message: `Locked — requires ${reqName}.`,
    };
  }

  door.isOpen = !door.isOpen;
  return {
    ok: true,
    message: door.isOpen ? `Opened ${door.label}` : `Closed ${door.label}`,
    noise: { x: doorDef.x, y: doorDef.y, z: doorDef.z, radius: 6.5 },
  };
}

function tryInteractFrontDoor(
  sim: WorldSimState,
  player: PlayerNetworkState,
  door: DoorState
): InteractionResult {
  const fl = door.frontLocks!;
  const puz = sim.puzzles;

  // Apply held item to whichever matching lock is still sealed
  if (!fl.plankRemoved && player.heldItem === 'crowbar') {
    fl.plankRemoved = true;
    puz.frontPlankRemoved = true;
    consumeHeldItem(sim, player);
    return {
      ok: true,
      message: 'Pried the wooden barricade off the Front Door!',
      noise: { x: 0, y: 0, z: 9.8, radius: 14 },
    };
  }

  if (!fl.padlockUnlocked && player.heldItem === 'padlock_key') {
    fl.padlockUnlocked = true;
    puz.frontPadlockOpen = true;
    consumeHeldItem(sim, player);
    return {
      ok: true,
      message: 'Unlocked the heavy brass Padlock!',
      noise: { x: 0, y: 0, z: 9.8, radius: 8 },
    };
  }

  if (!fl.chainCut && player.heldItem === 'bolt_cutters') {
    fl.chainCut = true;
    puz.frontChainCut = true;
    consumeHeldItem(sim, player);
    return {
      ok: true,
      message: 'Snipped the steel chain binding the Front Door!',
      noise: { x: 0, y: 0, z: 9.8, radius: 11 },
    };
  }

  if (!fl.keypadUnlocked && player.heldItem === 'keypad_note') {
    if (!puz.generatorOn) {
      return {
        ok: false,
        message: 'Electronic Keypad has no power. Restore the Basement Fuse Box first.',
      };
    }
    fl.powerRestored = true;
    fl.keypadUnlocked = true;
    puz.frontKeypadOpen = true;
    consumeHeldItem(sim, player);
    return {
      ok: true,
      message: `Entered code ${puz.keypadCode} — Electric Keypad disarmed!`,
      noise: { x: 0, y: 0, z: 9.8, radius: 9 },
    };
  }

  if (!fl.masterUnlocked && player.heldItem === 'master_key') {
    fl.masterUnlocked = true;
    puz.frontMasterOpen = true;
    consumeHeldItem(sim, player);
    return {
      ok: true,
      message: 'Turned the Master Escape Key in the deadbolt!',
      noise: { x: 0, y: 0, z: 9.8, radius: 9 },
    };
  }

  const allClear =
    fl.plankRemoved &&
    fl.padlockUnlocked &&
    fl.chainCut &&
    fl.keypadUnlocked &&
    fl.masterUnlocked;

  if (allClear) {
    door.isLocked = false;
    door.isOpen = true;
    return {
      ok: true,
      message: 'Front Escape Door unlocked! Step outside to escape!',
      noise: { x: 0, y: 0, z: 9.8, radius: 12 },
    };
  }

  const missing: string[] = [];
  if (!fl.plankRemoved) missing.push('Wood Plank (Crowbar)');
  if (!fl.padlockUnlocked) missing.push('Padlock (Padlock Key)');
  if (!fl.chainCut) missing.push('Steel Chain (Bolt Cutters)');
  if (!fl.keypadUnlocked)
    missing.push(
      puz.generatorOn ? 'Keypad (Keypad Note)' : 'Keypad (Restore Basement Power + Note)'
    );
  if (!fl.masterUnlocked) missing.push('Master Deadbolt (Master Key)');

  return {
    ok: false,
    message: `Remaining Escape Locks: ${missing.join(' · ')}`,
  };
}

export function tryInteractStation(
  sim: WorldSimState,
  playerId: string,
  stationId: string
): InteractionResult {
  const player = sim.players[playerId];
  const st = PUZZLE_STATIONS.find((s) => s.id === stationId);
  if (!player || !player.alive || !st || player.hidingSpotId) {
    return { ok: false, message: 'Cannot interact.' };
  }

  const dist = Math.hypot(st.x - player.x, st.z - player.z);
  if (dist > 3.2 || Math.abs(st.y - player.y) > 2.2) {
    return { ok: false, message: 'Move closer.' };
  }

  const puz = sim.puzzles;

  switch (st.type) {
    case 'front_door':
      return tryInteractDoor(sim, playerId, 'door_front_escape');

    case 'lever': {
      if (puz.leverPulled) {
        return { ok: false, message: 'The sconce lever has already been pulled.' };
      }
      puz.leverPulled = true;
      const secretDoor = sim.doors['door_secret_bookshelf'];
      if (secretDoor) {
        secretDoor.isLocked = false;
        secretDoor.isOpen = true;
      }
      return {
        ok: true,
        message: 'A stone mechanism grinds downstairs... The Study Bookshelf slid open!',
        noise: { x: 12, y: 0, z: 6.2, radius: 12 },
      };
    }

    case 'fuse_box': {
      if (puz.generatorOn) {
        return { ok: false, message: 'Basement power is already online.' };
      }
      if (player.heldItem === 'fuse_a' && !puz.fuseAInserted) {
        puz.fuseAInserted = true;
        consumeHeldItem(sim, player);
      } else if (player.heldItem === 'fuse_b' && !puz.fuseBInserted) {
        puz.fuseBInserted = true;
        consumeHeldItem(sim, player);
      } else {
        const needed: string[] = [];
        if (!puz.fuseAInserted) needed.push('Fuse Alpha');
        if (!puz.fuseBInserted) needed.push('Fuse Beta');
        return { ok: false, message: `Fuse Box missing: ${needed.join(' & ')}.` };
      }

      if (puz.fuseAInserted && puz.fuseBInserted) {
        puz.generatorOn = true;
        const front = sim.doors['door_front_escape'];
        if (front?.frontLocks) front.frontLocks.powerRestored = true;
        return {
          ok: true,
          message: 'Generator humming! Power restored to the Front Door Keypad.',
          noise: { x: st.x, y: st.y, z: st.z, radius: 13 },
        };
      }
      return {
        ok: true,
        message: 'Inserted fuse. One more fuse needed to power the breaker.',
      };
    }

    case 'workbench': {
      if (player.heldItem === 'crank_handle' && !puz.workbenchHasCrankArm) {
        puz.workbenchHasCrankArm = true;
        consumeHeldItem(sim, player);
      } else if (player.heldItem === 'iron_rod' && !puz.workbenchHasIronRod) {
        puz.workbenchHasIronRod = true;
        consumeHeldItem(sim, player);
      } else {
        const parts: string[] = [];
        if (!puz.workbenchHasCrankArm) parts.push('Broken Crank Arm');
        if (!puz.workbenchHasIronRod) parts.push('Threaded Iron Rod');
        return {
          ok: false,
          message:
            parts.length > 0
              ? `Workbench needs: ${parts.join(' + ')} to forge a Well Crank.`
              : 'Workbench forge complete.',
        };
      }

      if (puz.workbenchHasCrankArm && puz.workbenchHasIronRod) {
        const forgedUid = `item_forged_${Date.now()}`;
        const forgedItem: WorldItemState = {
          uid: forgedUid,
          itemId: 'well_crank',
          zoneId: st.zoneId,
          x: st.x,
          y: st.y + 0.9,
          z: st.z,
          pickedBy: player.heldItem === null ? player.id : null,
          revealed: true,
        };
        sim.items.push(forgedItem);
        if (player.heldItem === null) {
          player.heldItem = 'well_crank';
        }
        return {
          ok: true,
          message: 'Forged the Well Crank at the Workbench!',
          noise: { x: st.x, y: st.y, z: st.z, radius: 12 },
        };
      }
      return {
        ok: true,
        message: 'Placed component on Workbench. Bring the second part to forge.',
      };
    }

    case 'well': {
      if (puz.wellCranked) {
        return { ok: false, message: 'The well bucket has already been winched up.' };
      }
      if (player.heldItem !== 'well_crank') {
        return { ok: false, message: 'The winch spindle is stripped. Needs a Forged Well Crank.' };
      }
      puz.wellCranked = true;
      consumeHeldItem(sim, player);
      for (const it of sim.items) {
        if (it.containerId === 'station_well') {
          it.revealed = true;
          it.x = st.x + 0.55;
          it.y = st.y + 0.9;
          it.z = st.z;
        }
      }
      return {
        ok: true,
        message: 'Winched up the bucket from the well — something glints inside!',
        noise: { x: st.x, y: st.y, z: st.z, radius: 12 },
      };
    }

    case 'safe': {
      if (puz.safeOpened) {
        return { ok: false, message: 'The safe door stands open.' };
      }
      if (player.heldItem !== 'safe_wheel') {
        return { ok: false, message: 'The iron safe is missing its Safe Dial Wheel.' };
      }
      puz.safeOpened = true;
      consumeHeldItem(sim, player);
      for (const it of sim.items) {
        if (it.containerId === 'station_safe') {
          it.revealed = true;
          it.x = st.x - 0.55;
          it.y = st.y + 0.65;
          it.z = st.z;
        }
      }
      return {
        ok: true,
        message: 'Safe unlocked! The Master Escape Key rests inside.',
        noise: { x: st.x, y: st.y, z: st.z, radius: 9 },
      };
    }

    case 'jewelry_box': {
      if (puz.jewelryBoxOpened) {
        return { ok: false, message: 'The jewelry box is already open.' };
      }
      if (player.heldItem !== 'brass_key') {
        return { ok: false, message: 'Locked Jewelry Box — requires Small Brass Key.' };
      }
      puz.jewelryBoxOpened = true;
      consumeHeldItem(sim, player);
      for (const it of sim.items) {
        if (it.containerId === 'station_jewelry_box') {
          it.revealed = true;
          it.x = st.x - 0.35;
          it.y = st.y + 0.9;
          it.z = st.z;
        }
      }
      return {
        ok: true,
        message: 'Opened the Jewelry Box!',
      };
    }

    case 'attic_chest': {
      if (puz.atticChestOpened) {
        return { ok: false, message: 'The attic chest is already unchained.' };
      }
      if (player.heldItem !== 'bolt_cutters') {
        return { ok: false, message: 'Sealed with heavy chain — requires Bolt Cutters.' };
      }
      puz.atticChestOpened = true;
      // Note: bolt_cutters may also be needed at the Front Door! Only consume if not needed OR keep bolt_cutters reusable!
      // Keeping bolt_cutters reusable prevents softlocks if used on Attic Chest first!
      for (const it of sim.items) {
        if (it.containerId === 'station_attic_chest') {
          it.revealed = true;
          it.x = st.x + 0.45;
          it.y = st.y + 0.75;
          it.z = st.z;
        }
      }
      return {
        ok: true,
        message: 'Snipped the chest chain open! (Kept Bolt Cutters)',
        noise: { x: st.x, y: st.y, z: st.z, radius: 10 },
      };
    }

    case 'keypad_clue': {
      return {
        ok: true,
        message: `Security Ledger Entry: "Front Keypad Code — ${puz.keypadCode}"`,
        revealCode: puz.keypadCode,
      };
    }
  }
}

export function tryToggleHide(
  sim: WorldSimState,
  playerId: string,
  spotId?: string
): InteractionResult {
  const player = sim.players[playerId];
  if (!player || !player.alive || player.escaped) {
    return { ok: false, message: 'Cannot hide.' };
  }

  if (player.hidingSpotId) {
    const spot = HIDING_SPOTS.find((h) => h.id === player.hidingSpotId);
    player.hidingSpotId = null;
    if (spot) {
      player.x = spot.exitX;
      player.y = spot.y;
      player.z = spot.exitZ;
    }
    return { ok: true, message: 'Emerged from hiding.' };
  }

  if (!spotId) return { ok: false, message: 'No hiding place nearby.' };
  const spot = HIDING_SPOTS.find((h) => h.id === spotId);
  if (!spot) return { ok: false, message: 'Invalid hiding place.' };

  const dist = Math.hypot(spot.x - player.x, spot.z - player.z);
  if (dist > 2.6 || Math.abs(spot.y - player.y) > 2.0) {
    return { ok: false, message: 'Move closer to hide.' };
  }

  player.hidingSpotId = spot.id;
  player.x = spot.x;
  player.y = spot.y;
  player.z = spot.z;
  player.yaw = spot.lookYaw;
  return { ok: true, message: `Hiding inside ${spot.label}` };
}
