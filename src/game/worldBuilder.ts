import * as THREE from 'three';
import {
  DOORS,
  HIDING_SPOTS,
  PUZZLE_STATIONS,
  WALLS,
  type DoorDefinition,
} from '../shared/mapData.ts';
import type { ManorMaterials } from './textures.ts';

export interface DoorVisual {
  def: DoorDefinition;
  pivot: THREE.Group;
  currentAngle: number;
  frontPlank?: THREE.Mesh;
  frontPadlock?: THREE.Mesh;
  frontChain?: THREE.Mesh;
  frontKeypadLight?: THREE.Mesh;
}

export interface StationVisual {
  id: string;
  group: THREE.Group;
  leverArm?: THREE.Group;
  fuseLedA?: THREE.Mesh;
  fuseLedB?: THREE.Mesh;
  safeDoor?: THREE.Group;
}

export interface BuiltManorWorld {
  root: THREE.Group;
  doors: Map<string, DoorVisual>;
  stations: Map<string, StationVisual>;
  interactables: THREE.Object3D[];
  flickerLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }>;
}

function tagInteractable(
  obj: THREE.Object3D,
  interactType: 'door' | 'station' | 'hide' | 'item',
  targetId: string,
  label: string
) {
  obj.traverse((child) => {
    child.userData.interactType = interactType;
    child.userData.targetId = targetId;
    child.userData.label = label;
  });
}

export function buildManorWorld(mats: ManorMaterials, graphicsQuality: 'low' | 'medium' | 'high'): BuiltManorWorld {
  const root = new THREE.Group();
  const doors = new Map<string, DoorVisual>();
  const stations = new Map<string, StationVisual>();
  const interactables: THREE.Object3D[] = [];
  const flickerLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }> = [];

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    receiveShadow = true,
    castShadow = false
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = receiveShadow;
    mesh.castShadow = castShadow;
    root.add(mesh);
    return mesh;
  };

  // ================= 1. FLOOR SLABS & CEILINGS =================
  // Ground Floor (y=0) — split around Basement Stairwell opening x:[4.1..6.9], z:[-6.5..-0.5]
  addBox(16.2, 0.2, 19.6, -4.1, -0.1, 0.5, mats.woodFloor); // x: -12.2..4.0
  addBox(5.2, 0.2, 9.0, 9.6, -0.1, 5.5, mats.woodFloor); // Study x:4..12, z:1..10
  addBox(3.0, 0.2, 2.0, 5.5, -0.1, 0.5, mats.woodFloor); // Basement entry landing
  addBox(5.2, 0.2, 11.0, 9.6, -0.1, -4.0, mats.woodFloor); // East of stairwell
  addBox(3.5, 0.2, 4.2, 13.5, -0.1, 6.4, mats.stone); // Secret Alcove floor
  // Porch exterior cobblestones (z: 10..22)
  addBox(28, 0.25, 14, 0, -0.14, 17, mats.stone);

  // Upper Floor Slab (y=3.4) — split around Grand Stairwell opening x:[-1.45..1.45], z:[-2.8..2.3]
  addBox(10.6, 0.22, 19.6, -6.8, 3.29, 0.5, mats.woodFloor); // West of stairs
  addBox(10.6, 0.22, 19.6, 6.8, 3.29, 0.5, mats.woodFloor); // East of stairs
  addBox(3.2, 0.22, 7.8, 0, 3.29, 6.2, mats.woodFloor); // South of stairs
  addBox(3.2, 0.22, 6.4, 0, 3.29, -6.0, mats.woodFloor); // North of stairs

  // Upper Floor Ceiling / Roof (y=6.6)
  addBox(24.6, 0.25, 19.8, 0, 6.7, 0.5, mats.ceiling, true, false);

  // Basement Floor (y=-3.2) & Ceiling (y=-0.2)
  addBox(16.6, 0.25, 14.4, -0.9, -3.32, -2.5, mats.concrete);
  addBox(3.2, 0.2, 3.2, 13.5, 3.29, 6.4, mats.stone);

  // Grand Staircase Steps (z: 2.2 -> -2.8, y: 0 -> 3.4)
  for (let s = 0; s < 16; s++) {
    const t = (s + 0.5) / 16;
    const sy = t * 3.4 - 0.1;
    const sz = 2.2 - t * 5.0;
    addBox(2.7, 0.22, 0.34, 0, sy, sz, mats.darkWood, true, true);
  }

  // Basement Staircase Steps (x: 4.2..6.8, z: -0.5 -> -6.5, y: 0 -> -3.2)
  for (let s = 0; s < 16; s++) {
    const t = (s + 0.5) / 16;
    const sy = -t * 3.2 - 0.1;
    const sz = -0.5 - t * 6.0;
    addBox(2.5, 0.22, 0.4, 5.5, sy, sz, mats.stone, true, true);
  }

  // ================= 2. WALLS =================
  const wallMatMap = {
    plaster: mats.wallpaper,
    wood: mats.darkWood,
    brick: mats.brick,
    concrete: mats.concrete,
    stone: mats.stone,
    bookshelf: mats.bookshelf,
    metal: mats.metal,
  };

  for (const w of WALLS) {
    const sx = w.maxX - w.minX;
    const sy = w.maxY - w.minY;
    const sz = w.maxZ - w.minZ;
    addBox(
      sx,
      sy,
      sz,
      (w.minX + w.maxX) / 2,
      (w.minY + w.maxY) / 2,
      (w.minZ + w.maxZ) / 2,
      wallMatMap[w.material],
      true,
      graphicsQuality !== 'low'
    );
  }

  // ================= 3. EXTERIOR FOREST (INSTANCED TREES) =================
  const treeCount = 28;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.32, 6.5, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.95 });
  const trees = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < treeCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const tx = side * (7.5 + ((i * 3.7) % 10));
    const tz = 11.5 + ((i * 2.9) % 14);
    const sc = 0.85 + ((i * 17) % 30) / 100;
    dummy.position.set(tx, 3.1 * sc, tz);
    dummy.scale.set(sc, sc, sc);
    dummy.rotation.y = i * 1.1;
    dummy.updateMatrix();
    trees.setMatrixAt(i, dummy.matrix);
  }
  trees.computeBoundingSphere();
  root.add(trees);

  // ================= 4. INTERACTIVE HINGED DOORS =================
  for (const d of DOORS) {
    const pivot = new THREE.Group();
    const halfW = d.width / 2;
    if (d.axis === 'x') {
      pivot.position.set(d.x + d.hingeSide * halfW, d.y, d.z);
    } else {
      pivot.position.set(d.x, d.y, d.z + d.hingeSide * halfW);
    }

    const leafMat = d.isSecretBookshelf ? mats.bookshelf : mats.darkWood;
    const leafGeo =
      d.axis === 'x'
        ? new THREE.BoxGeometry(d.width, d.height, 0.14)
        : new THREE.BoxGeometry(0.14, d.height, d.width);
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.castShadow = graphicsQuality === 'high';
    leaf.receiveShadow = true;

    if (d.axis === 'x') {
      leaf.position.set(-d.hingeSide * halfW, d.height / 2, 0);
    } else {
      leaf.position.set(0, d.height / 2, -d.hingeSide * halfW);
    }
    pivot.add(leaf);

    // Brass doorknob
    if (!d.isSecretBookshelf) {
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), mats.brass);
      if (d.axis === 'x') {
        knob.position.set(-d.hingeSide * (d.width - 0.25), 1.05, 0.1);
      } else {
        knob.position.set(0.1, 1.05, -d.hingeSide * (d.width - 0.25));
      }
      pivot.add(knob);
    }

    const doorVis: DoorVisual = { def: d, pivot, currentAngle: 0 };

    // Front Escape Door locks visuals
    if (d.isFrontEscape) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.08), mats.darkWood);
      plank.position.set(halfW, 1.35, -0.12);
      plank.rotation.z = 0.06;
      pivot.add(plank);
      doorVis.frontPlank = plank;

      const padlock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.1), mats.brass);
      padlock.position.set(halfW + 0.55, 1.0, -0.14);
      pivot.add(padlock);
      doorVis.frontPadlock = padlock;

      const chain = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.03, 6, 12), mats.metal);
      chain.position.set(halfW, 0.8, -0.12);
      pivot.add(chain);
      doorVis.frontChain = chain;

      const kpLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.24, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0x991b1b, emissiveIntensity: 1.2 })
      );
      kpLed.position.set(halfW - 0.65, 1.45, -0.14);
      pivot.add(kpLed);
      doorVis.frontKeypadLight = kpLed;
    }

    tagInteractable(pivot, 'door', d.id, d.label);
    interactables.push(pivot);
    doors.set(d.id, doorVis);
    root.add(pivot);
  }

  // ================= 5. HIDING SPOTS =================
  for (const h of HIDING_SPOTS) {
    const hg = new THREE.Group();
    hg.position.set(h.x, h.y, h.z);

    if (h.type === 'wardrobe') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.25, 0.85), mats.darkWood);
      body.position.y = 1.125;
      body.castShadow = graphicsQuality !== 'low';
      body.receiveShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 0.92), mats.darkWood);
      trim.position.y = 2.28;
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.0, 0.87), mats.metal);
      seam.position.y = 1.1;
      hg.add(body, trim, seam);
    } else if (h.type === 'bed') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 1.65), mats.darkWood);
      frame.position.y = 0.58;
      const mattress = new THREE.Mesh(
        new THREE.BoxGeometry(1.95, 0.22, 1.5),
        new THREE.MeshStandardMaterial({ color: 0x5c534a, roughness: 0.95 })
      );
      mattress.position.y = 0.78;
      const headboard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.4, 1.65), mats.darkWood);
      headboard.position.set(0.98, 0.7, 0);
      hg.add(frame, mattress, headboard);
    } else if (h.type === 'crate') {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.35, 1.25), mats.darkWood);
      crate.position.y = 0.675;
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.1, 1.28), mats.metal);
      band.position.y = 1.1;
      hg.add(crate, band);
    } else {
      // curtain + clawfoot tub
      const tub = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.65, 1.85),
        new THREE.MeshStandardMaterial({ color: 0xc2c5c8, roughness: 0.35 })
      );
      tub.position.y = 0.35;
      const curtain = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 2.0, 1.75),
        new THREE.MeshStandardMaterial({ color: 0x6b675e, roughness: 0.95, transparent: true, opacity: 0.88 })
      );
      curtain.position.set(0.55, 1.25, 0);
      hg.add(tub, curtain);
    }

    tagInteractable(hg, 'hide', h.id, `Hide: ${h.label}`);
    interactables.push(hg);
    root.add(hg);
  }

  // ================= 6. PUZZLE STATIONS =================
  for (const st of PUZZLE_STATIONS) {
    if (st.type === 'front_door') continue; // Handled directly on door_front_escape

    const sg = new THREE.Group();
    sg.position.set(st.x, st.y, st.z);
    const vis: StationVisual = { id: st.id, group: sg };

    if (st.type === 'lever') {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.3), mats.metal);
      plate.position.y = 1.4;
      const armGroup = new THREE.Group();
      armGroup.position.set(-0.06, 1.4, 0);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8), mats.brass);
      rod.position.set(-0.14, 0.16, 0);
      rod.rotation.z = 0.55;
      armGroup.add(rod);
      sg.add(plate, armGroup);
      vis.leverArm = armGroup;
    } else if (st.type === 'fuse_box') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.9, 0.72), mats.metal);
      box.position.y = 1.45;
      const ledA = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0x991b1b, emissiveIntensity: 1.5 })
      );
      ledA.position.set(0.16, 1.65, -0.14);
      const ledB = ledA.clone();
      ledB.material = (ledA.material as THREE.MeshStandardMaterial).clone();
      ledB.position.z = 0.14;
      sg.add(box, ledA, ledB);
      vis.fuseLedA = ledA;
      vis.fuseLedB = ledB;
    } else if (st.type === 'workbench') {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.9, 0.9), mats.darkWood);
      bench.position.y = 0.45;
      const vise = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), mats.metal);
      vise.position.set(0.55, 1.0, 0.25);
      sg.add(bench, vise);
    } else if (st.type === 'well') {
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.92, 0.85, 14, 1, true), mats.stone);
      rim.position.y = 0.42;
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.6, 0.12), mats.darkWood);
      postL.position.set(-0.78, 0.8, 0);
      const postR = postL.clone();
      postR.position.x = 0.78;
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.65, 8), mats.metal);
      axle.rotation.z = Math.PI / 2;
      axle.position.y = 1.42;
      sg.add(rim, postL, postR, axle);
    } else if (st.type === 'safe') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.0, 0.85), mats.metal);
      body.position.y = 0.5;
      const doorGrp = new THREE.Group();
      doorGrp.position.set(-0.43, 0.5, 0.35);
      const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.72), mats.metal);
      doorMesh.position.set(0, 0, -0.35);
      doorGrp.add(doorMesh);
      sg.add(body, doorGrp);
      vis.safeDoor = doorGrp;
    } else if (st.type === 'jewelry_box') {
      const table = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.65), mats.darkWood);
      table.position.y = 0.375;
      const jbox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.26), mats.brass);
      jbox.position.y = 0.85;
      sg.add(table, jbox);
    } else if (st.type === 'attic_chest') {
      const chest = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.65, 0.72), mats.darkWood);
      chest.position.y = 0.325;
      const chain = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 0.76), mats.metal);
      chain.position.y = 0.5;
      sg.add(chest, chain);
    } else if (st.type === 'keypad_clue') {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.82, 0.6), mats.darkWood);
      counter.position.y = 0.41;
      const ledger = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.04, 0.3),
        new THREE.MeshStandardMaterial({ color: 0xd8cfb8, roughness: 0.9 })
      );
      ledger.position.y = 0.84;
      sg.add(counter, ledger);
    }

    tagInteractable(sg, 'station', st.id, st.label);
    interactables.push(sg);
    stations.set(st.id, vis);
    root.add(sg);
  }

  // ================= 7. ATMOSPHERIC FURNITURE & PROPS =================
  // Foyer Persian rug
  addBox(4.2, 0.02, 5.4, 0, 0.015, 6.2, mats.rug, true, false);
  // Foyer side table
  addBox(1.1, 0.75, 0.8, -2.6, 0.375, 8.6, mats.darkWood, true, true);
  // Living Room Sofa, Coffee Table, Fireplace & Grandfather Clock
  addBox(2.4, 0.85, 0.95, -8.0, 0.425, 8.2, mats.rug, true, true);
  addBox(1.5, 0.48, 0.9, -8.0, 0.24, 6.0, mats.darkWood, true, true);
  addBox(0.8, 1.05, 1.9, -11.5, 0.525, 3.6, mats.brick, true, true);
  addBox(0.65, 2.25, 0.55, -4.6, 1.125, 8.8, mats.darkWood, true, true);
  // Kitchen Dining Table & Counter
  addBox(2.2, 0.78, 1.25, -8.2, 0.39, -3.2, mats.darkWood, true, true);
  addBox(0.85, 0.88, 3.2, -11.4, 0.44, -0.5, mats.stone, true, true);
  // Rear Shed Shelf
  addBox(1.6, 0.82, 0.7, -3.1, 0.41, -8.2, mats.darkWood, true, true);
  // Study Desk & Side Table
  addBox(1.9, 0.78, 1.05, 8.4, 0.39, 6.4, mats.darkWood, true, true);
  addBox(1.1, 0.82, 0.8, 5.5, 0.41, 9.0, mats.darkWood, true, true);
  // Basement Tables
  addBox(1.8, 0.76, 0.9, -2.2, -2.82, -5.5, mats.metal, true, true);
  addBox(1.4, 0.8, 0.8, 2.6, -2.8, -2.5, mats.metal, true, true);
  // Upper Hall Console & Bedroom Nightstand/Desk
  addBox(1.4, 0.82, 0.6, -2.8, 3.81, 8.8, mats.darkWood, true, true);
  addBox(1.6, 0.78, 0.85, 6.2, 3.79, -7.8, mats.darkWood, true, true);
  addBox(0.7, 0.62, 0.6, 11.0, 3.71, 3.2, mats.darkWood, true, true);
  // Attic Props
  addBox(1.3, 0.72, 0.9, -6.8, 3.76, -6.8, mats.darkWood, true, true);
  addBox(1.0, 0.78, 1.0, -9.5, 3.79, -1.8, mats.stone, true, true);
  // Bathroom Sink
  addBox(1.0, 0.82, 0.65, -5.4, 3.81, 9.0, mats.stone, true, true);

  // ================= 8. ATMOSPHERIC SCONCE POINT LIGHTS =================
  const sconces: Array<[number, number, number, number, number]> = [
    [0, 2.6, 6.0, 0xffa75e, 3.2], // Foyer warm lantern
    [-8.0, 2.4, 4.5, 0xff8c42, 2.6], // Living Room fireplace glow
    [7.5, 2.5, 6.0, 0xffaa64, 2.2], // Study
    [-3.5, -0.6, -4.5, 0x8fb3c9, 2.4], // Basement cold bulb
    [0, 5.8, 1.5, 0xd8b88a, 2.8], // Upper Landing
    [8.0, 5.7, 3.5, 0xffa05c, 2.1], // Bedroom
    [-8.0, 5.7, -2.0, 0x8ea3b8, 1.8], // Attic
  ];

  sconces.forEach(([x, y, z, col, intensity], idx) => {
    const pt = new THREE.PointLight(col, intensity, 13, 1.8);
    pt.position.set(x, y, z);
    root.add(pt);
    flickerLights.push({ light: pt, baseIntensity: intensity, phase: idx * 1.9 });
  });

  return { root, doors, stations, interactables, flickerLights };
}
