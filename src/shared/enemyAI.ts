import {
  WAYPOINTS,
  findNextWaypointTowards,
  getFloorYAt,
  hasLineOfSight,
  resolveEntityCollision,
} from './mapData.ts';
import {
  DIFFICULTIES,
  type DifficultyId,
  type EnemyConfig,
  type EnemyNetworkState,
  type EnemyType,
  type PlayerNetworkState,
} from './types.ts';

export interface NoiseEvent {
  x: number;
  y: number;
  z: number;
  radius: number;
  time: number;
}

export interface EnemyRuntime {
  state: EnemyNetworkState;
  patrolWpIndex: number;
  targetPos: { x: number; y: number; z: number } | null;
  reactionTimer: number;
  stateTimer: number;
  slendrinaCooldown: number;
  slendrinaLookAwayTime: number;
  slendrinaBanishProgress: number;
  lastCheckedHideSpot: string | null;
}

export interface EnemyTickCallbacks {
  onPlayerCaught: (playerId: string, byEnemy: EnemyType) => void;
  onGrandpaShot?: (x: number, y: number, z: number, targetId: string, hit: boolean) => void;
  onSlendrinaAppear?: (targetId: string, x: number, y: number, z: number) => void;
  onEnemyAlert?: (enemy: EnemyType, state: string) => void;
}

export function createInitialEnemies(
  difficulty: DifficultyId,
  enabled: EnemyConfig
): Record<EnemyType, EnemyRuntime> {
  const prof = DIFFICULTIES[difficulty];
  return {
    granny: {
      state: {
        id: 'granny',
        enabled: enabled.granny && difficulty !== 'practice',
        x: -7.5,
        y: 0,
        z: 4.5,
        yaw: 0,
        aiState: 'patrol',
        targetPlayerId: null,
        aimProgress: 0,
        manifestTimer: 0,
      },
      patrolWpIndex: 3,
      targetPos: null,
      reactionTimer: 0,
      stateTimer: 0,
      slendrinaCooldown: 0,
      slendrinaLookAwayTime: 0,
      slendrinaBanishProgress: 0,
      lastCheckedHideSpot: null,
    },
    grandpa: {
      state: {
        id: 'grandpa',
        enabled: enabled.grandpa && difficulty !== 'practice',
        x: 0,
        y: 3.4,
        z: -5.5,
        yaw: Math.PI,
        aiState: 'patrol',
        targetPlayerId: null,
        aimProgress: 0,
        manifestTimer: 0,
      },
      patrolWpIndex: 14,
      targetPos: null,
      reactionTimer: 0,
      stateTimer: 0,
      slendrinaCooldown: 0,
      slendrinaLookAwayTime: 0,
      slendrinaBanishProgress: 0,
      lastCheckedHideSpot: null,
    },
    slendrina: {
      state: {
        id: 'slendrina',
        enabled: enabled.slendrina && difficulty !== 'practice',
        x: 0,
        y: -50,
        z: 0,
        yaw: 0,
        aiState: 'hidden',
        targetPlayerId: null,
        aimProgress: 0,
        manifestTimer: 0,
      },
      patrolWpIndex: 0,
      targetPos: null,
      reactionTimer: 0,
      stateTimer: 0,
      slendrinaCooldown:
        prof.slendrinaIntervalMin +
        Math.random() * (prof.slendrinaIntervalMax - prof.slendrinaIntervalMin) * 0.6,
      slendrinaLookAwayTime: 0,
      slendrinaBanishProgress: 0,
      lastCheckedHideSpot: null,
    },
  };
}

function moveEnemyToward(
  enemy: EnemyNetworkState,
  tx: number,
  ty: number,
  tz: number,
  speed: number,
  dt: number,
  doorOpenState: Record<string, boolean>
) {
  const nextWp = findNextWaypointTowards(enemy.x, enemy.y, enemy.z, tx, ty, tz);
  const directDist = Math.hypot(tx - enemy.x, tz - enemy.z) + Math.abs(ty - enemy.y) * 2;

  const goalX = directDist < 4.5 && Math.abs(ty - enemy.y) < 1.2 ? tx : nextWp.x;
  const goalZ = directDist < 4.5 && Math.abs(ty - enemy.y) < 1.2 ? tz : nextWp.z;

  const dx = goalX - enemy.x;
  const dz = goalZ - enemy.z;
  const dist = Math.hypot(dx, dz);

  if (dist > 0.08) {
    const step = Math.min(dist, speed * dt);
    const nx = enemy.x + (dx / dist) * step;
    const nz = enemy.z + (dz / dist) * step;
    const resolved = resolveEntityCollision(nx, enemy.y, nz, 0.34, doorOpenState);
    enemy.x = resolved.x;
    enemy.z = resolved.z;
    enemy.y = getFloorYAt(enemy.x, enemy.z, enemy.y);

    // Smooth yaw turn
    const targetYaw = Math.atan2(dx, dz);
    let diff = targetYaw - enemy.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    enemy.yaw += diff * Math.min(1, dt * 8);
  }
}

export function stepEnemies(
  enemies: Record<EnemyType, EnemyRuntime>,
  players: Record<string, PlayerNetworkState>,
  doorOpenState: Record<string, boolean>,
  noises: NoiseEvent[],
  difficulty: DifficultyId,
  dt: number,
  callbacks: EnemyTickCallbacks
) {
  if (difficulty === 'practice') return;
  const prof = DIFFICULTIES[difficulty];
  const alivePlayers = Object.values(players).filter((p) => p.alive && !p.escaped);
  if (alivePlayers.length === 0) return;

  // 1. GRANNY AI (Bat Patrol, Sound + Vision, Hiding Spot Checks, Chase)
  const granny = enemies.granny;
  if (granny.state.enabled) {
    const g = granny.state;
    let spottedPlayer: PlayerNetworkState | null = null;
    let spottedDist = Infinity;

    for (const p of alivePlayers) {
      if (p.hidingSpotId) continue;
      const dist = Math.hypot(p.x - g.x, p.z - g.z);
      const dy = Math.abs(p.y - g.y);
      if (dy > 2.2 || dist > prof.detectionRange) continue;

      const toP_x = (p.x - g.x) / Math.max(0.01, dist);
      const toP_z = (p.z - g.z) / Math.max(0.01, dist);
      const fwdX = Math.sin(g.yaw);
      const fwdZ = Math.cos(g.yaw);
      const dot = fwdX * toP_x + fwdZ * toP_z;

      const inVision = (dot > 0.25 || dist < 3.2) &&
        hasLineOfSight(g.x, g.y + 1.4, g.z, p.x, p.y + 1.2, p.z, doorOpenState);

      if (inVision && dist < spottedDist) {
        spottedPlayer = p;
        spottedDist = dist;
      }
    }

    if (spottedPlayer) {
      if (g.aiState !== 'chase') {
        granny.reactionTimer += dt;
        if (granny.reactionTimer >= prof.reactionDelay) {
          g.aiState = 'chase';
          g.targetPlayerId = spottedPlayer.id;
          granny.targetPos = { x: spottedPlayer.x, y: spottedPlayer.y, z: spottedPlayer.z };
          granny.stateTimer = 5.5;
          callbacks.onEnemyAlert?.('granny', 'chase');
        }
      } else {
        g.targetPlayerId = spottedPlayer.id;
        granny.targetPos = { x: spottedPlayer.x, y: spottedPlayer.y, z: spottedPlayer.z };
        granny.stateTimer = 5.5;
      }

      if (spottedDist < 1.3 && Math.abs(spottedPlayer.y - g.y) < 1.3) {
        callbacks.onPlayerCaught(spottedPlayer.id, 'granny');
        return;
      }
    } else {
      granny.reactionTimer = Math.max(0, granny.reactionTimer - dt);

      // Check recent noises
      const latestNoise = noises[noises.length - 1];
      if (latestNoise && g.aiState !== 'chase') {
        const ndist = Math.hypot(latestNoise.x - g.x, latestNoise.z - g.z);
        if (ndist <= latestNoise.radius + prof.detectionRange * 0.45) {
          g.aiState = 'investigate';
          granny.targetPos = { x: latestNoise.x, y: latestNoise.y, z: latestNoise.z };
          granny.stateTimer = 6.0;
        }
      }

      // If chasing a player who just hid right in front of Granny
      if (g.aiState === 'chase' && g.targetPlayerId) {
        const targetP = players[g.targetPlayerId];
        if (targetP?.hidingSpotId && Math.hypot(targetP.x - g.x, targetP.z - g.z) < 5.0) {
          g.aiState = 'searching';
          granny.targetPos = { x: targetP.x, y: targetP.y, z: targetP.z };
          granny.stateTimer = 3.5;
          if (Math.random() > prof.hidingEffectiveness) {
            // On Hard/Extreme if Granny saw them hide closely, she checks & catches!
            if (Math.hypot(targetP.x - g.x, targetP.z - g.z) < 2.2) {
              callbacks.onPlayerCaught(targetP.id, 'granny');
              return;
            }
          }
        }
      }
    }

    if (g.aiState === 'chase' || g.aiState === 'investigate' || g.aiState === 'searching') {
      granny.stateTimer -= dt;
      if (granny.targetPos) {
        moveEnemyToward(
          g,
          granny.targetPos.x,
          granny.targetPos.y,
          granny.targetPos.z,
          g.aiState === 'chase' ? prof.grannySpeed * 1.15 : prof.grannySpeed * 0.9,
          dt,
          doorOpenState
        );
        if (Math.hypot(granny.targetPos.x - g.x, granny.targetPos.z - g.z) < 0.8 && !spottedPlayer) {
          g.aiState = 'searching';
        }
      }
      if (granny.stateTimer <= 0) {
        g.aiState = 'patrol';
        g.targetPlayerId = null;
        granny.targetPos = null;
      }
    } else {
      const wp = WAYPOINTS[granny.patrolWpIndex % WAYPOINTS.length];
      moveEnemyToward(g, wp.x, wp.y, wp.z, prof.grannySpeed * 0.78, dt, doorOpenState);
      if (Math.hypot(wp.x - g.x, wp.z - g.z) < 0.8 && Math.abs(wp.y - g.y) < 0.8) {
        granny.patrolWpIndex = (granny.patrolWpIndex + 1 + Math.floor(Math.random() * 3)) % WAYPOINTS.length;
      }
    }
  }

  // 2. GRANDPA AI (Shotgun Patrol, Deliberate Aiming, Balanced Firing & Reloading)
  const grandpa = enemies.grandpa;
  if (grandpa.state.enabled) {
    const gp = grandpa.state;
    let visibleTarget: PlayerNetworkState | null = null;
    let visibleDist = Infinity;

    for (const p of alivePlayers) {
      if (p.hidingSpotId) continue;
      const dist = Math.hypot(p.x - gp.x, p.z - gp.z);
      const dy = Math.abs(p.y - gp.y);
      if (dy > 2.0 || dist > prof.detectionRange * 1.1) continue;

      const toP_x = (p.x - gp.x) / Math.max(0.01, dist);
      const toP_z = (p.z - gp.z) / Math.max(0.01, dist);
      const fwdX = Math.sin(gp.yaw);
      const fwdZ = Math.cos(gp.yaw);
      const dot = fwdX * toP_x + fwdZ * toP_z;

      const los = hasLineOfSight(gp.x, gp.y + 1.45, gp.z, p.x, p.y + (p.crouching ? 0.75 : 1.3), p.z, doorOpenState);
      if ((dot > 0.15 || dist < 4.0) && los && dist < visibleDist) {
        visibleTarget = p;
        visibleDist = dist;
      }
    }

    if (gp.aiState === 'reloading') {
      gp.aimProgress = 0;
      grandpa.stateTimer -= dt;
      if (grandpa.stateTimer <= 0) {
        gp.aiState = 'patrol';
      }
    } else if (gp.aiState === 'firing') {
      grandpa.stateTimer -= dt;
      if (grandpa.stateTimer <= 0) {
        gp.aiState = 'reloading';
        grandpa.stateTimer = prof.grandpaReloadTime;
      }
    } else if (visibleTarget) {
      // Turn deliberately toward target and aim (never instant-snap fire!)
      const dx = visibleTarget.x - gp.x;
      const dz = visibleTarget.z - gp.z;
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - gp.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      gp.yaw += diff * Math.min(1, dt * 4.5);

      if (gp.aiState !== 'aiming') {
        gp.aiState = 'aiming';
        gp.targetPlayerId = visibleTarget.id;
        gp.aimProgress = 0;
        callbacks.onEnemyAlert?.('grandpa', 'aiming');
      }

      gp.aimProgress = Math.min(1, gp.aimProgress + dt / prof.grandpaAimTime);

      // Melee / close grab check
      if (visibleDist < 1.25) {
        callbacks.onPlayerCaught(visibleTarget.id, 'grandpa');
        return;
      }

      if (gp.aimProgress >= 1) {
        // Fire shotgun!
        gp.aiState = 'firing';
        grandpa.stateTimer = 0.45;
        gp.aimProgress = 1;
        // Fair accuracy check: lethal if still in clear LOS and close/medium range or standing still
        const hitChance = visibleDist < 5.5 ? 0.95 : visibleDist < 10 ? 0.72 : 0.45;
        const hit = Math.random() < hitChance;
        callbacks.onGrandpaShot?.(gp.x, gp.y + 1.4, gp.z, visibleTarget.id, hit);
        if (hit) {
          callbacks.onPlayerCaught(visibleTarget.id, 'grandpa');
          return;
        }
      }
    } else {
      if (gp.aiState === 'aiming') {
        // Lost sight while aiming -> move to investigate last position
        gp.aiState = 'investigate';
        gp.aimProgress = 0;
        grandpa.stateTimer = 4.5;
      }

      if (gp.aiState === 'investigate' && grandpa.targetPos) {
        grandpa.stateTimer -= dt;
        moveEnemyToward(
          gp,
          grandpa.targetPos.x,
          grandpa.targetPos.y,
          grandpa.targetPos.z,
          prof.grandpaSpeed,
          dt,
          doorOpenState
        );
        if (grandpa.stateTimer <= 0) {
          gp.aiState = 'patrol';
          gp.targetPlayerId = null;
        }
      } else {
        // Patrol
        gp.aiState = 'patrol';
        gp.aimProgress = 0;
        const wp = WAYPOINTS[grandpa.patrolWpIndex % WAYPOINTS.length];
        moveEnemyToward(gp, wp.x, wp.y, wp.z, prof.grandpaSpeed * 0.85, dt, doorOpenState);
        if (Math.hypot(wp.x - gp.x, wp.z - gp.z) < 0.8 && Math.abs(wp.y - gp.y) < 0.8) {
          grandpa.patrolWpIndex = (grandpa.patrolWpIndex + 2) % WAYPOINTS.length;
        }
      }
    }
  }

  // 3. SLENDRINA AI (Unpredictable Manifestation + Camera Eye-Contact Check)
  const slendrina = enemies.slendrina;
  if (slendrina.state.enabled) {
    const sl = slendrina.state;
    if (sl.aiState === 'hidden') {
      slendrina.slendrinaCooldown -= dt;
      if (slendrina.slendrinaCooldown <= 0) {
        const candidates = alivePlayers.filter((p) => !p.hidingSpotId);
        if (candidates.length > 0) {
          const target = candidates[Math.floor(Math.random() * candidates.length)];
          // Spawn 2.9m in front of player (slight random offset) so she's visible on screen
          const angleOffset = (Math.random() - 0.5) * 0.55;
          const spawnAngle = target.yaw + angleOffset;
          const sx = target.x - Math.sin(spawnAngle) * 3.0;
          const sz = target.z - Math.cos(spawnAngle) * 3.0;
          const resolved = resolveEntityCollision(sx, target.y, sz, 0.3, doorOpenState);

          sl.aiState = 'manifested';
          sl.targetPlayerId = target.id;
          sl.x = resolved.x;
          sl.y = target.y;
          sl.z = resolved.z;
          sl.yaw = Math.atan2(target.x - sl.x, target.z - sl.z);
          sl.manifestTimer = 2.6;
          slendrina.slendrinaLookAwayTime = 0;
          slendrina.slendrinaBanishProgress = 0;
          callbacks.onSlendrinaAppear?.(target.id, sl.x, sl.y, sl.z);
        } else {
          slendrina.slendrinaCooldown = 8;
        }
      }
    } else if (sl.aiState === 'manifested') {
      const target = sl.targetPlayerId ? players[sl.targetPlayerId] : null;
      if (!target || !target.alive || target.escaped || target.hidingSpotId) {
        sl.aiState = 'hidden';
        sl.y = -50;
        slendrina.slendrinaCooldown =
          prof.slendrinaIntervalMin +
          Math.random() * (prof.slendrinaIntervalMax - prof.slendrinaIntervalMin);
        return;
      }

      // Compute camera forward vector from player yaw & pitch
      // In Three.js standard camera looking down -Z when yaw=0:
      // fwdX = -sin(yaw)*cos(pitch), fwdY = sin(pitch), fwdZ = -cos(yaw)*cos(pitch)
      const cosP = Math.cos(target.pitch);
      const camFwdX = -Math.sin(target.yaw) * cosP;
      const camFwdY = Math.sin(target.pitch);
      const camFwdZ = -Math.cos(target.yaw) * cosP;

      const toSlX = sl.x - target.x;
      const toSlY = sl.y + 1.4 - (target.y + (target.crouching ? 0.9 : 1.55));
      const toSlZ = sl.z - target.z;
      const dist = Math.hypot(toSlX, toSlY, toSlZ) || 1;

      const dot = (camFwdX * toSlX + camFwdY * toSlY + camFwdZ * toSlZ) / dist;
      sl.yaw = Math.atan2(target.x - sl.x, target.z - sl.z);

      // Eye-contact rule: Player MUST keep looking at Slendrina until she fades!
      // Looking away (dot < 0.5) accumulates fatal penalty.
      if (dot >= 0.5) {
        slendrina.slendrinaBanishProgress += dt;
        slendrina.slendrinaLookAwayTime = Math.max(0, slendrina.slendrinaLookAwayTime - dt * 0.6);
        sl.manifestTimer = Math.max(0, 2.4 - slendrina.slendrinaBanishProgress);
        if (slendrina.slendrinaBanishProgress >= 2.4) {
          // Banished safely!
          sl.aiState = 'hidden';
          sl.y = -50;
          sl.targetPlayerId = null;
          slendrina.slendrinaCooldown =
            prof.slendrinaIntervalMin +
            Math.random() * (prof.slendrinaIntervalMax - prof.slendrinaIntervalMin);
        }
      } else {
        slendrina.slendrinaLookAwayTime += dt;
        sl.aimProgress = Math.min(1, slendrina.slendrinaLookAwayTime / prof.slendrinaLookAwayLimit);
        if (slendrina.slendrinaLookAwayTime >= prof.slendrinaLookAwayLimit) {
          callbacks.onPlayerCaught(target.id, 'slendrina');
          sl.aiState = 'hidden';
          sl.y = -50;
          sl.targetPlayerId = null;
          slendrina.slendrinaCooldown = prof.slendrinaIntervalMin;
        }
      }
    }
  }
}
