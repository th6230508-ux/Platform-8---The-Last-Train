import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createInitialEnemies, stepEnemies, type EnemyRuntime, type NoiseEvent } from '../shared/enemyAI.ts';
import {
  tryDropItem,
  tryInteractDoor,
  tryInteractStation,
  tryPickupItem,
  tryToggleHide,
  type WorldSimState,
} from '../shared/gameLogic.ts';
import {
  getFloorYAt,
  HIDING_SPOTS,
  PLAYER_HEIGHT_CROUCH,
  PLAYER_HEIGHT_STAND,
  PLAYER_RADIUS,
  resolveEntityCollision,
} from '../shared/mapData.ts';
import { generateValidatedPuzzle } from '../shared/puzzles.ts';
import {
  CHARACTER_PRESETS,
  DIFFICULTIES,
  FIXED_MAX_DAYS,
  ITEM_DEFINITIONS,
  type DifficultyId,
  type DoorState,
  type EnemyConfig,
  type EnemyType,
  type GameSettings,
  type ItemId,
  type MatchSnapshot,
  type PlayerNetworkState,
  type WorldItemState,
} from '../shared/types.ts';
import { buildCharacterModel, buildGrandpaModel, buildGrannyModel, buildItemMesh, buildSlendrinaModel, type ArticulatedCharacterRig } from '../game/models.ts';
import { createManorMaterials } from '../game/textures.ts';
import { buildManorWorld } from '../game/worldBuilder.ts';
import { audioEngine } from '../lib/audio.ts';
import type { WSClient } from '../lib/wsClient.ts';
import { recordMatchResult } from '../lib/accounts.ts';

interface GameViewportProps {
  mode: 'solo' | 'multiplayer';
  difficulty: DifficultyId;
  enemiesEnabled: EnemyConfig;
  characterId: string;
  username: string;
  settings: GameSettings;
  wsClient?: WSClient | null;
  initialSnapshot?: MatchSnapshot | null;
  localPlayerId?: string;
  onExitToMenu: () => void;
  onOpenSettings: () => void;
}

interface FocusedTarget {
  type: 'door' | 'item' | 'station' | 'hide';
  id: string;
  label: string;
  actionLabel: string;
}

interface HudState {
  day: number;
  maxDays: number;
  phase: 'day_intro' | 'playing' | 'capture' | 'spectating' | 'escaped' | 'game_over';
  captureEnemy: EnemyType | null;
  heldItem: ItemId | null;
  crouching: boolean;
  hidingLabel: string | null;
  flashlightOn: boolean;
  focused: FocusedTarget | null;
  feedbackText: string;
  keypadCodeHint: string | null;
  slendrinaDanger: number; // 0..1 when looking away from Slendrina
  slendrinaPresent: boolean;
  spectatingName: string | null;
  survivorsAlive: number;
  winnerNames: string[];
  eliminatedReason: string;
  isPaused: boolean;
}

const _vec3 = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

export const GameViewport: React.FC<GameViewportProps> = ({
  mode,
  difficulty,
  enemiesEnabled,
  characterId,
  username,
  settings,
  wsClient,
  initialSnapshot,
  localPlayerId,
  onExitToMenu,
  onOpenSettings,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [hud, setHud] = useState<HudState>({
    day: initialSnapshot?.day ?? 1,
    maxDays: FIXED_MAX_DAYS,
    phase: 'day_intro',
    captureEnemy: null,
    heldItem: null,
    crouching: false,
    hidingLabel: null,
    flashlightOn: true,
    focused: null,
    feedbackText: '',
    keypadCodeHint: null,
    slendrinaDanger: 0,
    slendrinaPresent: false,
    spectatingName: null,
    survivorsAlive: 1,
    winnerNames: [],
    eliminatedReason: '',
    isPaused: false,
  });

  // Input & action bridge refs so WebGL loop stays 100% isolated from React renders
  const inputRef = useRef({
    forward: 0,
    strafe: 0,
    yaw: Math.PI,
    pitch: 0,
    crouch: false,
    flashlightOn: true,
    pointerLocked: false,
  });

  const actionTriggerRef = useRef<{
    interact: () => void;
    drop: () => void;
    hide: () => void;
    toggleCrouch: () => void;
    toggleFlashlight: () => void;
    cycleSpectator: (dir: 1 | -1) => void;
    togglePause: () => void;
  }>({
    interact: () => {},
    drop: () => {},
    hide: () => {},
    toggleCrouch: () => {},
    toggleFlashlight: () => {},
    cycleSpectator: () => {},
    togglePause: () => {},
  });

  const joystickTouchRef = useRef<{ id: number | null; cx: number; cy: number; dx: number; dy: number }>({
    id: null,
    cx: 0,
    cy: 0,
    dx: 0,
    dy: 0,
  });
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0, active: false });
  const lookTouchRef = useRef<{ id: number | null; lastX: number; lastY: number }>({
    id: null,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    audioEngine.setVolumes(settingsRef.current.soundVolume, settingsRef.current.musicVolume);
    audioEngine.startAmbientMusic();

    // 1. Software WebGL Guard + Studio PBR Renderer
    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const quality = settingsRef.current.graphicsQuality;
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && quality !== 'low',
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, quality === 'high' ? 2 : quality === 'medium' ? 1.5 : 1)
    );
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = !isSoftwareGl && quality !== 'low';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06070a);
    scene.fog = new THREE.FogExp2(0x06070a, 0.068);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(72, container.clientWidth / container.clientHeight, 0.08, 60);
    scene.add(camera);

    // Moonlit Hemisphere Fill + Player Flashlight SpotLight
    const hemi = new THREE.HemisphereLight(0x4b5c78, 0x1a1410, 0.52);
    scene.add(hemi);

    const flashlight = new THREE.SpotLight(0xfff1d6, 4.2, 18, Math.PI / 4.2, 0.55, 1.4);
    flashlight.position.set(0.12, -0.08, 0);
    flashlight.target.position.set(0, -0.1, -5);
    flashlight.castShadow = !isSoftwareGl && quality === 'high';
    flashlight.shadow.mapSize.set(512, 512);
    flashlight.shadow.bias = -0.0005;
    camera.add(flashlight);
    camera.add(flashlight.target);

    const mats = createManorMaterials(renderer.capabilities.getMaxAnisotropy());
    const world = buildManorWorld(mats, quality);
    scene.add(world.root);

    // 2. Enemy 3D Models
    const grannyRig = buildGrannyModel();
    const grandpaRig = buildGrandpaModel();
    const slendrinaRig = buildSlendrinaModel();
    scene.add(grannyRig.root, grandpaRig.root, slendrinaRig.root);
    grannyRig.root.visible = false;
    grandpaRig.root.visible = false;
    slendrinaRig.root.visible = false;

    const remotePlayerRigs = new Map<string, ArticulatedCharacterRig>();
    const itemMeshes = new Map<string, THREE.Group>();

    // 3. Simulation State (Solo local vs Multiplayer server snapshot)
    const myId = localPlayerId ?? 'solo_player';
    let matchStartTimestamp = performance.now();
    let soloDay = 1;
    let soloPhase: 'day_intro' | 'playing' | 'capture' | 'escaped' | 'game_over' = 'day_intro';
    let phaseTimer = 2.6;
    let captureTimer = 0;
    let captureEnemy: EnemyType | null = null;
    let isPaused = false;
    let feedbackTimeout: number | null = null;
    let currentFeedback = '';
    let keypadCodeHint: string | null = null;
    let spectatorIndex = 0;
    let localDead = false;
    let matchEnded = false;

    const showFeedback = (msg: string) => {
      currentFeedback = msg;
      if (feedbackTimeout) window.clearTimeout(feedbackTimeout);
      feedbackTimeout = window.setTimeout(() => {
        currentFeedback = '';
      }, 3200);
    };

    // Solo initial puzzle & enemies
    const soloPuzzle = mode === 'solo' ? generateValidatedPuzzle(difficulty) : null;
    const soloPlayers: Record<string, PlayerNetworkState> = {
      [myId]: {
        id: myId,
        username,
        characterId,
        x: 7.5,
        y: 3.4,
        z: 4.5,
        yaw: Math.PI,
        pitch: 0,
        crouching: false,
        hidingSpotId: null,
        heldItem: null,
        alive: true,
        escaped: false,
        flashlightOn: true,
      },
    };
    let soloEnemies: Record<EnemyType, EnemyRuntime> | null =
      mode === 'solo' ? createInitialEnemies(difficulty, enemiesEnabled) : null;
    let soloNoises: NoiseEvent[] = [];

    let mpSnapshot: MatchSnapshot | null = initialSnapshot ?? null;

    // Sync world items to 3D meshes
    const syncItemsVisuals = (items: WorldItemState[]) => {
      const seen = new Set<string>();
      for (const it of items) {
        seen.add(it.uid);
        let mesh = itemMeshes.get(it.uid);
        if (!mesh) {
          mesh = buildItemMesh(ITEM_DEFINITIONS[it.itemId]);
          mesh.traverse((c) => {
            c.userData.interactType = 'item';
            c.userData.targetId = it.uid;
            c.userData.label = ITEM_DEFINITIONS[it.itemId].name;
          });
          itemMeshes.set(it.uid, mesh);
          world.interactables.push(mesh);
          scene.add(mesh);
        }
        mesh.visible = it.revealed && it.pickedBy === null;
        mesh.position.set(it.x, it.y, it.z);
      }
      for (const [uid, mesh] of itemMeshes.entries()) {
        if (!seen.has(uid)) {
          scene.remove(mesh);
          itemMeshes.delete(uid);
        }
      }
    };

    // Multiplayer listeners
    const unsubFns: Array<() => void> = [];
    if (mode === 'multiplayer' && wsClient) {
      unsubFns.push(
        wsClient.on('match_snapshot', (snap) => {
          const prevPhase = mpSnapshot?.phase;
          mpSnapshot = snap as MatchSnapshot;
          if (mpSnapshot.phase === 'day_intro' && prevPhase !== 'day_intro') {
            const me = mpSnapshot.players[myId];
            if (me && me.alive) {
              inputRef.current.yaw = me.yaw;
            }
          }
          if (mpSnapshot.phase === 'escaped' && !matchEnded) {
            matchEnded = true;
            const me = mpSnapshot.players[myId];
            recordMatchResult(
              username,
              Boolean(me?.escaped || mpSnapshot.winnerNames.length > 0),
              (performance.now() - matchStartTimestamp) / 1000,
              difficulty
            );
          }
          if (mpSnapshot.phase === 'game_over' && !matchEnded) {
            matchEnded = true;
            recordMatchResult(username, false, (performance.now() - matchStartTimestamp) / 1000, difficulty);
          }
        }),
        wsClient.on('interaction_feedback', (res) => {
          const r = res as { ok: boolean; message: string; revealCode?: string };
          showFeedback(r.message);
          if (r.revealCode) keypadCodeHint = r.revealCode;
          if (r.ok) audioEngine.playUnlock();
          else audioEngine.playLockedRattle();
        }),
        wsClient.on('player_caught', (ev) => {
          const data = ev as { playerId: string; byEnemy: EnemyType; username: string };
          if (data.playerId === myId) {
            localDead = true;
            captureEnemy = data.byEnemy;
            captureTimer = 2.4;
            audioEngine.playJumpscare(data.byEnemy);
          } else {
            showFeedback(`${data.username} was caught by ${data.byEnemy.toUpperCase()}!`);
          }
        }),
        wsClient.on('grandpa_shot', () => {
          audioEngine.playShotgunBlast();
        }),
        wsClient.on('slendrina_appear', (ev) => {
          const data = ev as { targetId: string };
          if (data.targetId === myId) {
            audioEngine.playSlendrinaSting();
          }
        })
      );
    }

    // Raycaster strictly for contextual center-screen focus
    const raycaster = new THREE.Raycaster();
    raycaster.far = 2.85;
    const screenCenter = new THREE.Vector2(0, 0);

    const getSim = (): WorldSimState => {
      if (mode === 'multiplayer' && mpSnapshot) {
        return {
          players: mpSnapshot.players,
          items: mpSnapshot.items,
          doors: mpSnapshot.doors,
          puzzles: mpSnapshot.puzzles,
        };
      }
      return {
        players: soloPlayers,
        items: soloPuzzle!.items,
        doors: soloPuzzle!.doors,
        puzzles: soloPuzzle!.puzzles,
      };
    };

    const getFocusedTarget = (): FocusedTarget | null => {
      const sim = getSim();
      const me = sim.players[myId];
      if (!me || !me.alive || me.escaped) return null;

      if (me.hidingSpotId) {
        const spot = HIDING_SPOTS.find((s) => s.id === me.hidingSpotId);
        return {
          type: 'hide',
          id: me.hidingSpotId,
          label: spot?.label ?? 'Hiding Place',
          actionLabel: 'Exit Hiding',
        };
      }

      raycaster.setFromCamera(screenCenter, camera);
      const hits = raycaster.intersectObjects(world.interactables, true);
      for (const hit of hits) {
        if (hit.distance > 2.75) break;
        const ud = hit.object.userData;
        if (!ud?.interactType || !ud?.targetId) continue;

        if (ud.interactType === 'item') {
          const item = sim.items.find((i) => i.uid === ud.targetId);
          if (!item || !item.revealed || item.pickedBy !== null) continue;
          return {
            type: 'item',
            id: ud.targetId,
            label: ud.label,
            actionLabel: `Pick up ${ud.label}`,
          };
        }

        if (ud.interactType === 'door') {
          const door = sim.doors[ud.targetId];
          if (!door) continue;
          let actionLabel = door.isOpen ? 'Close Door' : 'Open Door';
          if (door.isFrontEscape) actionLabel = 'Inspect / Unlock Front Door';
          else if (door.isSecretBookshelf && !sim.puzzles.leverPulled) actionLabel = 'Examine Bookshelf';
          else if (door.isLocked) actionLabel = 'Unlock Door';
          return {
            type: 'door',
            id: ud.targetId,
            label: ud.label,
            actionLabel,
          };
        }

        if (ud.interactType === 'hide') {
          return {
            type: 'hide',
            id: ud.targetId,
            label: ud.label,
            actionLabel: 'Hide',
          };
        }

        if (ud.interactType === 'station') {
          return {
            type: 'station',
            id: ud.targetId,
            label: ud.label,
            actionLabel: `Use ${ud.label}`,
          };
        }
      }
      return null;
    };

    const handleSoloInteractResult = (res: { ok: boolean; message: string; noise?: { x: number; y: number; z: number; radius: number }; revealCode?: string }) => {
      showFeedback(res.message);
      if (res.revealCode) keypadCodeHint = res.revealCode;
      if (res.noise) soloNoises.push({ ...res.noise, time: performance.now() });
      if (res.ok) audioEngine.playUnlock();
      else audioEngine.playLockedRattle();
    };

    // Action Triggers
    actionTriggerRef.current.interact = () => {
      if (isPaused || localDead || captureTimer > 0) return;
      const focused = getFocusedTarget();
      if (!focused) return;

      if (mode === 'multiplayer' && wsClient) {
        wsClient.send('interact', { action: focused.type === 'item' ? 'pickup' : focused.type, targetId: focused.id });
        return;
      }

      const sim = getSim();
      if (focused.type === 'item') {
        const res = tryPickupItem(sim, myId, focused.id);
        if (res.ok) audioEngine.playPickup();
        handleSoloInteractResult(res);
      } else if (focused.type === 'door') {
        const res = tryInteractDoor(sim, myId, focused.id);
        if (res.ok) audioEngine.playDoorCreak();
        handleSoloInteractResult(res);
      } else if (focused.type === 'station') {
        handleSoloInteractResult(tryInteractStation(sim, myId, focused.id));
      } else if (focused.type === 'hide') {
        handleSoloInteractResult(tryToggleHide(sim, myId, focused.id));
      }
    };

    actionTriggerRef.current.drop = () => {
      if (isPaused || localDead || captureTimer > 0) return;
      if (mode === 'multiplayer' && wsClient) {
        wsClient.send('interact', { action: 'drop', targetId: '' });
        return;
      }
      const res = tryDropItem(getSim(), myId);
      if (res.ok) audioEngine.playDrop();
      handleSoloInteractResult(res);
    };

    actionTriggerRef.current.hide = () => {
      if (isPaused || localDead || captureTimer > 0) return;
      const sim = getSim();
      const me = sim.players[myId];
      if (!me) return;
      let targetSpotId = me.hidingSpotId ?? '';
      if (!targetSpotId) {
        // Find nearest hiding spot within 2.5m
        let bestDist = 2.5;
        for (const h of HIDING_SPOTS) {
          const d = Math.hypot(h.x - me.x, h.z - me.z);
          if (d < bestDist && Math.abs(h.y - me.y) < 1.8) {
            bestDist = d;
            targetSpotId = h.id;
          }
        }
      }
      if (!targetSpotId) return;
      if (mode === 'multiplayer' && wsClient) {
        wsClient.send('interact', { action: 'hide', targetId: targetSpotId });
      } else {
        handleSoloInteractResult(tryToggleHide(sim, myId, targetSpotId));
      }
    };

    actionTriggerRef.current.toggleCrouch = () => {
      inputRef.current.crouch = !inputRef.current.crouch;
    };

    actionTriggerRef.current.toggleFlashlight = () => {
      inputRef.current.flashlightOn = !inputRef.current.flashlightOn;
      flashlight.visible = inputRef.current.flashlightOn;
    };

    actionTriggerRef.current.cycleSpectator = (dir) => {
      spectatorIndex += dir;
    };

    actionTriggerRef.current.togglePause = () => {
      isPaused = !isPaused;
      if (isPaused && document.pointerLockElement) {
        document.exitPointerLock();
      }
    };

    // Keyboard & Mouse Controls
    const keys: Record<string, boolean> = {};
    const onKeyDown = (e: KeyboardEvent) => {
      keys[e.code] = true;
      if (e.code === 'KeyE') actionTriggerRef.current.interact();
      if (e.code === 'KeyG') actionTriggerRef.current.drop();
      if (e.code === 'KeyH') actionTriggerRef.current.hide();
      if (e.code === 'KeyC' || e.code === 'ControlLeft') actionTriggerRef.current.toggleCrouch();
      if (e.code === 'KeyF') actionTriggerRef.current.toggleFlashlight();
      if (e.code === 'Escape') {
        isPaused = !isPaused;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };
    const onBlur = () => {
      Object.keys(keys).forEach((k) => {
        keys[k] = false;
      });
    };

    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== renderer.domElement || isPaused || captureTimer > 0) return;
      const sens = 0.0022 * settingsRef.current.sensitivity;
      inputRef.current.yaw -= e.movementX * sens;
      inputRef.current.pitch = Math.max(
        -1.35,
        Math.min(1.35, inputRef.current.pitch - e.movementY * sens)
      );
    };

    const onCanvasClick = () => {
      if (!isPaused && !localDead && captureTimer <= 0 && !('ontouchstart' in window)) {
        renderer.domElement.requestPointerLock?.();
      }
    };

    const onPointerLockChange = () => {
      inputRef.current.pointerLocked = document.pointerLockElement === renderer.domElement;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('mousemove', onMouseMove);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    renderer.domElement.addEventListener('click', onCanvasClick);

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // ==================== MAIN 60FPS GAME LOOP ====================
    let frameId = 0;
    let lastTime = performance.now();
    let netSendAccum = 0;
    let hudSyncAccum = 0;
    let currentEyeHeight = PLAYER_HEIGHT_STAND;
    let walkBobTime = 0;
    let lastHeartbeat = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const animateRig = (rig: ArticulatedCharacterRig, isMoving: boolean, t: number, aiState?: string, aimProgress = 0) => {
      const stride = isMoving ? Math.sin(t * 7.5) * 0.52 : 0;
      rig.legL.rotation.x = stride;
      rig.legR.rotation.x = -stride;

      if (aiState === 'aiming' || aiState === 'firing') {
        rig.armR.rotation.x = -Math.PI * 0.48 * Math.min(1, aimProgress + 0.35);
        rig.armL.rotation.x = -Math.PI * 0.35;
        if (rig.muzzleFlash) {
          const mat = rig.muzzleFlash.material as THREE.MeshBasicMaterial;
          mat.opacity = aiState === 'firing' ? 0.95 : 0;
        }
      } else if (aiState === 'reloading') {
        rig.armR.rotation.x = -0.3 + Math.sin(t * 9) * 0.25;
        rig.armL.rotation.x = -0.45;
      } else if (aiState === 'chase') {
        rig.armR.rotation.x = -0.95 + Math.sin(t * 10) * 0.35;
        rig.armL.rotation.x = -0.6 + Math.cos(t * 10) * 0.25;
      } else {
        rig.armL.rotation.x = -stride * 0.7;
        rig.armR.rotation.x = stride * 0.7;
        if (rig.muzzleFlash) {
          (rig.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 0;
        }
      }
    };

    const tick = () => {
      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      const elapsed = now / 1000;

      // Update flickering manor sconces
      for (const s of world.flickerLights) {
        s.light.intensity = s.baseIntensity * (0.86 + Math.sin(elapsed * 7 + s.phase) * 0.08 + Math.sin(elapsed * 19 + s.phase) * 0.06);
      }

      const sim = getSim();
      const me = sim.players[myId];

      // Solo phase management
      if (mode === 'solo' && !isPaused) {
        if (soloPhase === 'day_intro') {
          phaseTimer -= dt;
          if (phaseTimer <= 0) soloPhase = 'playing';
        } else if (soloPhase === 'capture') {
          captureTimer -= dt;
          if (captureTimer <= 0) {
            captureEnemy = null;
            if (soloDay >= FIXED_MAX_DAYS) {
              soloPhase = 'game_over';
              if (!matchEnded) {
                matchEnded = true;
                recordMatchResult(username, false, (now - matchStartTimestamp) / 1000, difficulty);
              }
            } else {
              soloDay += 1;
              soloPhase = 'day_intro';
              phaseTimer = 2.6;
              if (me) {
                me.x = 7.5;
                me.y = 3.4;
                me.z = 4.5;
                me.hidingSpotId = null;
                me.alive = true;
              }
              soloEnemies = createInitialEnemies(difficulty, enemiesEnabled);
            }
          }
        }
      } else if (mode === 'multiplayer' && captureTimer > 0) {
        captureTimer -= dt;
        if (captureTimer <= 0) captureEnemy = null;
      }

      const activePlaying =
        mode === 'solo'
          ? soloPhase === 'playing' && !isPaused
          : mpSnapshot?.phase === 'playing' && !isPaused;

      // Movement & Physics for local alive player
      const doorOpenMap: Record<string, boolean> = {};
      for (const [id, d] of Object.entries(sim.doors)) {
        doorOpenMap[id] = d.isOpen;
      }

      let isMoving = false;
      if (me && me.alive && !me.escaped && activePlaying && captureTimer <= 0) {
        if (!me.hidingSpotId) {
          let moveZ = 0;
          let moveX = 0;
          if (keys['KeyW'] || keys['ArrowUp']) moveZ += 1;
          if (keys['KeyS'] || keys['ArrowDown']) moveZ -= 1;
          if (keys['KeyA'] || keys['ArrowLeft']) moveX -= 1;
          if (keys['KeyD'] || keys['ArrowRight']) moveX += 1;
          moveZ += inputRef.current.forward;
          moveX += inputRef.current.strafe;

          const mag = Math.hypot(moveX, moveZ);
          if (mag > 0.05) {
            isMoving = true;
            const normX = moveX / Math.max(1, mag);
            const normZ = moveZ / Math.max(1, mag);
            const prof = DIFFICULTIES[difficulty];
            const speed = (inputRef.current.crouch ? 0.56 : 1.0) * prof.playerMoveSpeed;

            const sinY = Math.sin(inputRef.current.yaw);
            const cosY = Math.cos(inputRef.current.yaw);
            // Forward vector is (-sinY, -cosY), Right vector is (cosY, -sinY)
            const vx = (-sinY * normZ + cosY * normX) * speed * dt;
            const vz = (-cosY * normZ - sinY * normX) * speed * dt;

            const resolved = resolveEntityCollision(me.x + vx, me.y, me.z + vz, PLAYER_RADIUS, doorOpenMap);
            me.x = resolved.x;
            me.z = resolved.z;
            me.y = getFloorYAt(me.x, me.z, me.y);

            walkBobTime += dt * (inputRef.current.crouch ? 5.5 : 9.0);
            audioEngine.playFootstep(inputRef.current.crouch);

            if (mode === 'solo' && !inputRef.current.crouch && Math.random() < 0.08) {
              soloNoises.push({ x: me.x, y: me.y, z: me.z, radius: 7.0, time: now });
            }
          }
        }

        me.yaw = inputRef.current.yaw;
        me.pitch = inputRef.current.pitch;
        me.crouching = inputRef.current.crouch;
        me.flashlightOn = inputRef.current.flashlightOn;

        // Solo escape check
        if (mode === 'solo' && me.z > 10.7 && me.y < 1.2 && !sim.doors['door_front_escape']?.isLocked) {
          me.escaped = true;
          soloPhase = 'escaped';
          if (!matchEnded) {
            matchEnded = true;
            recordMatchResult(username, true, (now - matchStartTimestamp) / 1000, difficulty);
          }
        }
      }

      // Solo AI Tick
      if (mode === 'solo' && soloPhase === 'playing' && !isPaused && soloEnemies) {
        soloNoises = soloNoises.filter((n) => now - n.time < 3000);
        stepEnemies(soloEnemies, soloPlayers, doorOpenMap, soloNoises, difficulty, dt, {
          onPlayerCaught: (_pid, byEnemy) => {
            soloPhase = 'capture';
            captureEnemy = byEnemy;
            captureTimer = 2.5;
            audioEngine.playJumpscare(byEnemy);
          },
          onGrandpaShot: () => {
            audioEngine.playShotgunBlast();
          },
          onSlendrinaAppear: () => {
            audioEngine.playSlendrinaSting();
          },
          onEnemyAlert: (enemy, state) => {
            if (enemy === 'grandpa' && state === 'aiming') audioEngine.playGrandpaCock();
          },
        });
      }

      // Send Multiplayer Player State (~20Hz)
      if (mode === 'multiplayer' && wsClient && me && me.alive && !me.escaped) {
        netSendAccum += dt;
        if (netSendAccum >= 0.05) {
          netSendAccum = 0;
          wsClient.send('player_input', {
            x: me.x,
            y: me.y,
            z: me.z,
            yaw: me.yaw,
            pitch: me.pitch,
            crouching: me.crouching,
            flashlightOn: me.flashlightOn,
            moving: isMoving,
          });
        }
      }

      // Update Doors, Puzzle Station visuals, and Items
      for (const [id, dv] of world.doors.entries()) {
        const ds = sim.doors[id];
        if (!ds) continue;
        const targetAngle = ds.isOpen ? dv.def.openAngle : 0;
        dv.currentAngle = THREE.MathUtils.damp(dv.currentAngle, targetAngle, 9, dt);
        dv.pivot.rotation.y = dv.currentAngle;

        if (dv.def.isFrontEscape && ds.frontLocks) {
          if (dv.frontPlank) dv.frontPlank.visible = !ds.frontLocks.plankRemoved;
          if (dv.frontPadlock) dv.frontPadlock.visible = !ds.frontLocks.padlockUnlocked;
          if (dv.frontChain) dv.frontChain.visible = !ds.frontLocks.chainCut;
          if (dv.frontKeypadLight) {
            const mat = dv.frontKeypadLight.material as THREE.MeshStandardMaterial;
            mat.emissive.setHex(ds.frontLocks.keypadUnlocked ? 0x16a34a : ds.frontLocks.powerRestored ? 0xd97706 : 0x991b1b);
          }
        }
      }

      const leverVis = world.stations.get('station_lever');
      if (leverVis?.leverArm) {
        leverVis.leverArm.rotation.z = THREE.MathUtils.damp(
          leverVis.leverArm.rotation.z,
          sim.puzzles.leverPulled ? -0.9 : 0,
          10,
          dt
        );
      }
      const fuseVis = world.stations.get('station_fuse_box');
      if (fuseVis?.fuseLedA && fuseVis?.fuseLedB) {
        (fuseVis.fuseLedA.material as THREE.MeshStandardMaterial).emissive.setHex(
          sim.puzzles.fuseAInserted ? 0x22c55e : 0x991b1b
        );
        (fuseVis.fuseLedB.material as THREE.MeshStandardMaterial).emissive.setHex(
          sim.puzzles.fuseBInserted ? 0x22c55e : 0x991b1b
        );
      }
      const safeVis = world.stations.get('station_safe');
      if (safeVis?.safeDoor) {
        safeVis.safeDoor.rotation.y = THREE.MathUtils.damp(
          safeVis.safeDoor.rotation.y,
          sim.puzzles.safeOpened ? -1.45 : 0,
          8,
          dt
        );
      }

      syncItemsVisuals(sim.items);

      // Update Remote Teammate Models in Multiplayer
      const aliveList = Object.values(sim.players).filter((p) => p.alive && !p.escaped);
      const activeIds = new Set<string>();
      for (const p of Object.values(sim.players)) {
        if (p.id === myId || !p.alive || p.escaped) continue;
        activeIds.add(p.id);
        let rig = remotePlayerRigs.get(p.id);
        if (!rig) {
          const preset = CHARACTER_PRESETS.find((c) => c.id === p.characterId) ?? CHARACTER_PRESETS[0];
          rig = buildCharacterModel(preset);
          remotePlayerRigs.set(p.id, rig);
          scene.add(rig.root);
        }
        rig.root.visible = !p.hidingSpotId;
        rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, p.x, 12, dt);
        rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, p.y, 12, dt);
        rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, p.z, 12, dt);
        rig.root.rotation.y = p.yaw + Math.PI;
        rig.root.scale.y = p.crouching ? 0.72 : 1.0;
        animateRig(rig, true, elapsed);
      }
      for (const [id, rig] of remotePlayerRigs.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(rig.root);
          remotePlayerRigs.delete(id);
        }
      }

      // Update Enemy Visuals & Animations
      const enemyStates =
        mode === 'solo' && soloEnemies
          ? {
              granny: soloEnemies.granny.state,
              grandpa: soloEnemies.grandpa.state,
              slendrina: soloEnemies.slendrina.state,
            }
          : mpSnapshot?.enemies;

      let closestThreatDist = 99;
      if (enemyStates) {
        const g = enemyStates.granny;
        grannyRig.root.visible = g.enabled;
        if (g.enabled) {
          grannyRig.root.position.set(
            THREE.MathUtils.damp(grannyRig.root.position.x, g.x, 12, dt),
            THREE.MathUtils.damp(grannyRig.root.position.y, g.y, 12, dt),
            THREE.MathUtils.damp(grannyRig.root.position.z, g.z, 12, dt)
          );
          grannyRig.root.rotation.y = g.yaw;
          animateRig(grannyRig, true, elapsed, g.aiState);
          if (me) closestThreatDist = Math.min(closestThreatDist, Math.hypot(g.x - me.x, g.z - me.z) + Math.abs(g.y - me.y) * 2);
        }

        const gp = enemyStates.grandpa;
        grandpaRig.root.visible = gp.enabled;
        if (gp.enabled) {
          grandpaRig.root.position.set(
            THREE.MathUtils.damp(grandpaRig.root.position.x, gp.x, 12, dt),
            THREE.MathUtils.damp(grandpaRig.root.position.y, gp.y, 12, dt),
            THREE.MathUtils.damp(grandpaRig.root.position.z, gp.z, 12, dt)
          );
          grandpaRig.root.rotation.y = gp.yaw;
          animateRig(grandpaRig, gp.aiState === 'patrol' || gp.aiState === 'investigate', elapsed, gp.aiState, gp.aimProgress);
          if (me) closestThreatDist = Math.min(closestThreatDist, Math.hypot(gp.x - me.x, gp.z - me.z) + Math.abs(gp.y - me.y) * 2);
        }

        const sl = enemyStates.slendrina;
        slendrinaRig.root.visible = sl.enabled && sl.aiState === 'manifested';
        if (slendrinaRig.root.visible) {
          slendrinaRig.root.position.set(sl.x, sl.y + Math.sin(elapsed * 3.5) * 0.1, sl.z);
          slendrinaRig.root.rotation.y = sl.yaw;
          slendrinaRig.armL.rotation.x = -0.8 + Math.sin(elapsed * 4) * 0.15;
          slendrinaRig.armR.rotation.x = -0.8 + Math.cos(elapsed * 4) * 0.15;
        }
      }

      // Heartbeat proximity tension
      if (closestThreatDist < 8.5 && activePlaying && now - lastHeartbeat > Math.max(450, closestThreatDist * 110)) {
        lastHeartbeat = now;
        audioEngine.playHeartbeat();
      }

      // ==================== CAMERA POSITIONING (ALIVE / CAPTURE / SPECTATOR) ====================
      let spectatingTarget: PlayerNetworkState | null = null;
      if (captureTimer > 0 && captureEnemy) {
        // Original Terrifying Capture Sequence Camera Choreography
        const t = 1 - captureTimer / 2.5;
        const capRig =
          captureEnemy === 'granny' ? grannyRig : captureEnemy === 'grandpa' ? grandpaRig : slendrinaRig;
        capRig.root.visible = true;
        if (me) {
          // Place enemy directly 1.05m in front of player and snap camera straight onto their face!
          const faceX = me.x - Math.sin(me.yaw) * 1.05;
          const faceZ = me.z - Math.cos(me.yaw) * 1.05;
          capRig.root.position.set(faceX, me.y, faceZ);
          capRig.root.rotation.y = me.yaw;
          if (captureEnemy === 'granny') {
            capRig.armR.rotation.x = -2.2 + Math.min(1, t * 2.2) * 1.9;
          } else if (captureEnemy === 'grandpa') {
            capRig.armR.rotation.x = -Math.PI * 0.52;
          } else {
            capRig.root.position.y = me.y + Math.sin(elapsed * 22) * 0.08;
          }

          const shake = Math.sin(elapsed * 45) * 0.045;
          camera.position.set(me.x + shake, me.y + 1.48 - t * 0.55 + shake, me.z + shake);
          _vec3.set(faceX, me.y + 1.52, faceZ);
          camera.lookAt(_vec3);
        }
      } else if (me && me.alive && !me.escaped) {
        const targetEye = me.hidingSpotId ? 1.15 : me.crouching ? PLAYER_HEIGHT_CROUCH : PLAYER_HEIGHT_STAND;
        currentEyeHeight = THREE.MathUtils.damp(currentEyeHeight, targetEye, 10, dt);
        const bobY = isMoving && !me.hidingSpotId ? Math.sin(walkBobTime) * 0.038 : 0;

        camera.position.set(me.x, me.y + currentEyeHeight + bobY, me.z);
        camera.rotation.order = 'YXZ';
        camera.rotation.y = me.yaw;
        camera.rotation.x = me.pitch;
        camera.rotation.z = 0;
      } else if (mode === 'multiplayer' && aliveList.length > 0) {
        // Spectator Mode: First-person view of surviving teammates
        const idx = ((spectatorIndex % aliveList.length) + aliveList.length) % aliveList.length;
        spectatingTarget = aliveList[idx];
        const eye = spectatingTarget.crouching ? PLAYER_HEIGHT_CROUCH : PLAYER_HEIGHT_STAND;
        _vec3.set(spectatingTarget.x, spectatingTarget.y + eye, spectatingTarget.z);
        camera.position.lerp(_vec3, Math.min(1, dt * 14));
        camera.rotation.order = 'YXZ';
        camera.rotation.y = spectatingTarget.yaw;
        camera.rotation.x = spectatingTarget.pitch;
        camera.rotation.z = 0;
      }

      // Sync React HUD at ~12Hz to prevent per-frame React overhead
      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.08) {
        hudSyncAccum = 0;
        const focused = captureTimer <= 0 && me?.alive ? getFocusedTarget() : null;
        const slState = enemyStates?.slendrina;
        const slTargeted = Boolean(slState?.enabled && slState.aiState === 'manifested' && slState.targetPlayerId === myId);
        const hideSpot = me?.hidingSpotId ? HIDING_SPOTS.find((h) => h.id === me.hidingSpotId) : null;

        let derivedPhase: HudState['phase'] = 'playing';
        if (captureTimer > 0) derivedPhase = 'capture';
        else if (mode === 'solo') derivedPhase = soloPhase;
        else if (mpSnapshot) {
          if (mpSnapshot.phase === 'escaped') derivedPhase = 'escaped';
          else if (mpSnapshot.phase === 'game_over') derivedPhase = 'game_over';
          else if (mpSnapshot.phase === 'day_intro') derivedPhase = 'day_intro';
          else if (localDead || (me && !me.alive)) derivedPhase = 'spectating';
          else derivedPhase = 'playing';
        }

        setHud({
          day: mode === 'solo' ? soloDay : mpSnapshot?.day ?? 1,
          maxDays: FIXED_MAX_DAYS,
          phase: derivedPhase,
          captureEnemy,
          heldItem: me?.heldItem ?? null,
          crouching: inputRef.current.crouch,
          hidingLabel: hideSpot?.label ?? null,
          flashlightOn: inputRef.current.flashlightOn,
          focused,
          feedbackText: currentFeedback,
          keypadCodeHint,
          slendrinaDanger: slTargeted ? slState?.aimProgress ?? 0 : 0,
          slendrinaPresent: slTargeted,
          spectatingName: spectatingTarget?.username ?? null,
          survivorsAlive: aliveList.length,
          winnerNames: mode === 'solo' ? (soloPhase === 'escaped' ? [username] : []) : mpSnapshot?.winnerNames ?? [],
          eliminatedReason:
            mode === 'solo'
              ? 'You did not survive the five days inside Hollow Manor.'
              : mpSnapshot?.eliminatedReason ?? 'All survivors perished.',
          isPaused,
        });
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      if (feedbackTimeout) clearTimeout(feedbackTimeout);
      audioEngine.stopAmbientMusic();
      unsubFns.forEach((u) => u());
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      renderer.domElement.removeEventListener('click', onCanvasClick);
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock();
      }
      mats.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [mode, difficulty, enemiesEnabled, characterId, username, wsClient, localPlayerId]);

  // Mobile Touch Controls Handlers
  const ctrl = settings.controls;
  const scale = ctrl.controlSize / 100;

  const onJoyStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    const t = e.changedTouches[0];
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    joystickTouchRef.current = {
      id: t.identifier,
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      dx: 0,
      dy: 0,
    };
    setJoyKnob({ x: 0, y: 0, active: true });
  };

  const onJoyMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    const ref = joystickTouchRef.current;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === ref.id) {
        const maxR = 38 * scale;
        const rawX = t.clientX - ref.cx;
        const rawY = t.clientY - ref.cy;
        const dist = Math.hypot(rawX, rawY) || 1;
        const clamped = Math.min(maxR, dist);
        const nx = (rawX / dist) * clamped;
        const ny = (rawY / dist) * clamped;
        inputRef.current.strafe = nx / maxR;
        inputRef.current.forward = -ny / maxR;
        setJoyKnob({ x: nx, y: ny, active: true });
      }
    }
  };

  const onJoyEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    joystickTouchRef.current.id = null;
    inputRef.current.forward = 0;
    inputRef.current.strafe = 0;
    setJoyKnob({ x: 0, y: 0, active: false });
  };

  const onLookStart = (e: React.TouchEvent) => {
    const t = e.changedTouches[0];
    if (t.clientX < window.innerWidth * 0.35) return;
    lookTouchRef.current = { id: t.identifier, lastX: t.clientX, lastY: t.clientY };
  };

  const onLookMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchRef.current.id) {
        const dx = t.clientX - lookTouchRef.current.lastX;
        const dy = t.clientY - lookTouchRef.current.lastY;
        lookTouchRef.current.lastX = t.clientX;
        lookTouchRef.current.lastY = t.clientY;
        const sens = 0.0045 * settings.sensitivity;
        inputRef.current.yaw -= dx * sens;
        inputRef.current.pitch = Math.max(-1.35, Math.min(1.35, inputRef.current.pitch - dy * sens));
      }
    }
  };

  const onLookEnd = () => {
    lookTouchRef.current.id = null;
  };

  // Detect if player is near a hiding spot to show Hide button contextually
  const showContextualInteract = Boolean(hud.focused) && hud.phase === 'playing';
  const showContextualHide =
    (hud.focused?.type === 'hide' || Boolean(hud.hidingLabel)) && hud.phase === 'playing';

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#06070a]"
      onTouchStart={onLookStart}
      onTouchMove={onLookMove}
      onTouchEnd={onLookEnd}
    >
      {/* Isolated WebGL Viewport */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Slendrina Eye-Contact Warning Vignette */}
      {hud.slendrinaPresent && hud.phase === 'playing' && (
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-150"
          style={{
            boxShadow: `inset 0 0 ${70 + hud.slendrinaDanger * 120}px rgba(185, 28, 28, ${0.35 + hud.slendrinaDanger * 0.55})`,
          }}
        >
          <div className="absolute top-20 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-black/75 border border-red-800/70 text-red-200 text-xs tracking-widest uppercase">
            {hud.slendrinaDanger > 0.15 ? 'LOOK AT HER NOW!' : 'DO NOT LOOK AWAY'}
          </div>
        </div>
      )}

      {/* Center Reticle */}
      {hud.phase === 'playing' && !hud.isPaused && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className={`rounded-full transition-all duration-100 ${
              hud.focused ? 'w-2.5 h-2.5 bg-amber-300 ring-2 ring-amber-400/40' : 'w-1.5 h-1.5 bg-white/55'
            }`}
          />
        </div>
      )}

      {/* Minimal Top HUD Cluster (<= 15% footprint, no backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute top-3 left-4 right-4 flex items-start justify-between z-10">
        <div className="bg-black/70 border border-stone-800 px-3.5 py-2 rounded">
          <div className="font-display text-sm tracking-wider text-stone-100 tabular-nums">
            DAY {hud.day} / {hud.maxDays}
          </div>
          <div className="text-xs text-stone-400 mt-0.5">
            {DIFFICULTIES[difficulty].label} · {hud.hidingLabel ? `Hiding (${hud.hidingLabel})` : hud.crouching ? 'Crouching' : 'Standing'}
            {hud.keypadCodeHint ? ` · Code: ${hud.keypadCodeHint}` : ''}
          </div>
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          {hud.heldItem && (
            <div className="bg-black/75 border border-amber-800/60 px-3 py-1.5 rounded text-xs text-amber-200">
              Holding: {ITEM_DEFINITIONS[hud.heldItem].name}
            </div>
          )}
          <button
            onClick={() => actionTriggerRef.current.togglePause()}
            className="bg-black/75 hover:bg-stone-900 border border-stone-700 text-stone-200 px-3 py-1.5 rounded text-xs font-medium cursor-pointer"
          >
            Pause
          </button>
        </div>
      </div>

      {/* Contextual Focus Target Label (disappears immediately on look away) */}
      {hud.focused && hud.phase === 'playing' && (
        <div className="pointer-events-none absolute bottom-32 left-1/2 -translate-x-1/2 z-10 text-center">
          <div className="bg-black/80 border border-stone-700 px-3.5 py-1.5 rounded text-xs text-stone-100">
            {hud.focused.actionLabel} <span className="text-stone-400">[E]</span>
          </div>
        </div>
      )}

      {/* Temporary Action Feedback */}
      {hud.feedbackText && (
        <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 z-10 max-w-md text-center">
          <div className="bg-black/85 border border-stone-700 px-4 py-2 rounded text-xs text-amber-100">
            {hud.feedbackText}
          </div>
        </div>
      )}

      {/* Spectator Mode Banner & Controls */}
      {hud.phase === 'spectating' && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 bg-black/85 border border-red-900/70 px-5 py-3 rounded flex items-center gap-4">
          <button
            onClick={() => actionTriggerRef.current.cycleSpectator(-1)}
            className="px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs rounded cursor-pointer"
          >
            Prev
          </button>
          <div className="text-center">
            <div className="text-[11px] uppercase tracking-widest text-red-400">Spectator Mode — Eliminated</div>
            <div className="text-sm font-medium text-stone-100">
              Watching: {hud.spectatingName ?? 'Survivor'} ({hud.survivorsAlive} alive)
            </div>
          </div>
          <button
            onClick={() => actionTriggerRef.current.cycleSpectator(1)}
            className="px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs rounded cursor-pointer"
          >
            Next
          </button>
        </div>
      )}

      {/* Customizable Mobile Controls Overlay (strictly contextual Interact & Hide) */}
      {hud.phase === 'playing' && !hud.isPaused && (
        <div className="absolute inset-0 pointer-events-none z-10">
          {/* Left Movement Joystick */}
          <div
            onTouchStart={onJoyStart}
            onTouchMove={onJoyMove}
            onTouchEnd={onJoyEnd}
            style={{
              left: `${ctrl.joystickPos.x}%`,
              bottom: `${ctrl.joystickPos.y}%`,
              width: `${96 * scale}px`,
              height: `${96 * scale}px`,
              transform: 'translate(-50%, 50%)',
            }}
            className="pointer-events-auto absolute rounded-full border-2 border-stone-500/45 bg-black/40 flex items-center justify-center touch-none"
          >
            <div
              style={{
                width: `${40 * scale}px`,
                height: `${40 * scale}px`,
                transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
              }}
              className="rounded-full bg-stone-300/65 border border-white/40"
            />
          </div>

          {/* Crouch Button */}
          <button
            onClick={() => actionTriggerRef.current.toggleCrouch()}
            style={{
              right: `${ctrl.crouchPos.x}%`,
              bottom: `${ctrl.crouchPos.y}%`,
              width: `${58 * scale}px`,
              height: `${58 * scale}px`,
              transform: 'translate(50%, 50%)',
              fontSize: `${11 * Math.max(0.75, Math.min(1.3, scale))}px`,
            }}
            className={`pointer-events-auto absolute rounded-full border font-semibold cursor-pointer ${
              hud.crouching
                ? 'bg-amber-900/80 border-amber-400 text-amber-100'
                : 'bg-black/60 border-stone-600 text-stone-200'
            }`}
          >
            Crouch
          </button>

          {/* Flashlight Button */}
          <button
            onClick={() => actionTriggerRef.current.toggleFlashlight()}
            style={{
              right: `${ctrl.flashlightPos.x}%`,
              bottom: `${ctrl.flashlightPos.y}%`,
              width: `${52 * scale}px`,
              height: `${52 * scale}px`,
              transform: 'translate(50%, 50%)',
              fontSize: `${11 * Math.max(0.75, Math.min(1.3, scale))}px`,
            }}
            className={`pointer-events-auto absolute rounded-full border font-semibold cursor-pointer ${
              hud.flashlightOn
                ? 'bg-stone-800/80 border-amber-300/70 text-amber-200'
                : 'bg-black/60 border-stone-700 text-stone-400'
            }`}
          >
            Light
          </button>

          {/* Drop Item Button (visible when holding an item) */}
          {hud.heldItem && (
            <button
              onClick={() => actionTriggerRef.current.drop()}
              style={{
                right: `${ctrl.dropPos.x}%`,
                bottom: `${ctrl.dropPos.y}%`,
                width: `${56 * scale}px`,
                height: `${56 * scale}px`,
                transform: 'translate(50%, 50%)',
                fontSize: `${11 * Math.max(0.75, Math.min(1.3, scale))}px`,
              }}
              className="pointer-events-auto absolute rounded-full bg-black/70 border border-stone-500 text-stone-100 font-semibold cursor-pointer"
            >
              Drop
            </button>
          )}

          {/* Contextual Interact Button (ONLY visible when looking at an interactable in range!) */}
          {showContextualInteract && (
            <button
              onClick={() => actionTriggerRef.current.interact()}
              style={{
                right: `${ctrl.interactPos.x}%`,
                bottom: `${ctrl.interactPos.y}%`,
                width: `${66 * scale}px`,
                height: `${66 * scale}px`,
                transform: 'translate(50%, 50%)',
                fontSize: `${12 * Math.max(0.75, Math.min(1.35, scale))}px`,
              }}
              className="pointer-events-auto absolute rounded-full bg-red-900/85 border-2 border-red-400 text-white font-bold shadow-lg cursor-pointer"
            >
              Use
            </button>
          )}

          {/* Contextual Hide Button (ONLY visible near usable hiding place or while hiding) */}
          {showContextualHide && (
            <button
              onClick={() => actionTriggerRef.current.hide()}
              style={{
                right: `${ctrl.hidePos.x}%`,
                bottom: `${ctrl.hidePos.y}%`,
                width: `${58 * scale}px`,
                height: `${58 * scale}px`,
                transform: 'translate(50%, 50%)',
                fontSize: `${11 * Math.max(0.75, Math.min(1.3, scale))}px`,
              }}
              className="pointer-events-auto absolute rounded-full bg-stone-900/85 border border-amber-500 text-amber-100 font-semibold cursor-pointer"
            >
              {hud.hidingLabel ? 'Exit' : 'Hide'}
            </button>
          )}
        </div>
      )}

      {/* Day Intro Overlay */}
      {hud.phase === 'day_intro' && (
        <div className="pointer-events-none absolute inset-0 bg-black/90 flex flex-col items-center justify-center z-30">
          <div className="font-display text-5xl md:text-6xl tracking-[0.22em] text-stone-100">
            DAY {hud.day}
          </div>
          <p className="mt-3 text-sm text-stone-400">
            {hud.day === 1 ? 'Find the keys, restore power, and escape through the Front Door.' : 'They heard you stirring in the dark...'}
          </p>
        </div>
      )}

      {/* Capture Horror Flash Tint */}
      {hud.phase === 'capture' && (
        <div className="pointer-events-none absolute inset-0 z-20 bg-red-950/35 flex items-end justify-center pb-12">
          <div className="font-display text-3xl tracking-widest text-red-400 uppercase">
            Caught by {hud.captureEnemy}
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {hud.isPaused && (
        <div className="absolute inset-0 z-40 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#0d0e13] border border-stone-800 rounded-lg p-6 text-center space-y-4">
            <h2 className="font-display text-2xl tracking-wider text-stone-100">PAUSED</h2>
            <p className="text-xs text-stone-400">
              WASD Move · Mouse/Touch Look · E Use · C Crouch · G Drop · F Light
            </p>
            <div className="space-y-2.5 pt-2">
              <button
                onClick={() => actionTriggerRef.current.togglePause()}
                className="w-full py-2.5 bg-red-900 hover:bg-red-800 text-white rounded text-sm font-semibold cursor-pointer"
              >
                Resume
              </button>
              <button
                onClick={onOpenSettings}
                className="w-full py-2.5 bg-stone-800 hover:bg-stone-700 text-stone-200 rounded text-sm font-medium cursor-pointer"
              >
                Settings
              </button>
              <button
                onClick={onExitToMenu}
                className="w-full py-2.5 bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-300 rounded text-sm font-medium cursor-pointer"
              >
                Leave Match
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Escaped Result Modal */}
      {hud.phase === 'escaped' && (
        <div className="absolute inset-0 z-40 bg-black/90 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0e1015] border border-amber-900/60 rounded-lg p-8 text-center space-y-4">
            <div className="text-xs uppercase tracking-[0.25em] text-amber-400">Survived Hollow Manor</div>
            <h2 className="font-display text-4xl text-stone-100">ESCAPED</h2>
            <p className="text-sm text-stone-300">
              {hud.winnerNames.length > 0
                ? `Escaped on Day ${hud.day}: ${hud.winnerNames.join(', ')}`
                : `Escaped into the night on Day ${hud.day}.`}
            </p>
            <button
              onClick={onExitToMenu}
              className="mt-4 w-full py-3 bg-amber-800 hover:bg-amber-700 text-white font-semibold rounded text-sm cursor-pointer"
            >
              Return to Main Menu
            </button>
          </div>
        </div>
      )}

      {/* Game Over Result Modal */}
      {hud.phase === 'game_over' && (
        <div className="absolute inset-0 z-40 bg-black/92 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#120b0d] border border-red-900/70 rounded-lg p-8 text-center space-y-4">
            <div className="text-xs uppercase tracking-[0.25em] text-red-500">Day 5 Claimed You</div>
            <h2 className="font-display text-4xl text-red-100">GAME OVER</h2>
            <p className="text-sm text-stone-400">{hud.eliminatedReason}</p>
            <button
              onClick={onExitToMenu}
              className="mt-4 w-full py-3 bg-red-900 hover:bg-red-800 text-white font-semibold rounded text-sm cursor-pointer"
            >
              Return to Main Menu
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
