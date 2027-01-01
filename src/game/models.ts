import * as THREE from 'three';
import { type CharacterPreset, type ItemDefinition } from '../shared/types.ts';

export interface ArticulatedCharacterRig {
  root: THREE.Group;
  head: THREE.Group;
  torso: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  weaponGroup?: THREE.Group;
  muzzleFlash?: THREE.Mesh;
}

export function buildCharacterModel(preset: CharacterPreset): ArticulatedCharacterRig {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: preset.skinColor, roughness: 0.65, metalness: 0.02 });
  const coatMat = new THREE.MeshStandardMaterial({ color: preset.coatColor, roughness: 0.78, metalness: 0.08 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: preset.shirtColor, roughness: 0.85, metalness: 0.02 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: preset.pantsColor, roughness: 0.82, metalness: 0.04 });
  const hairMat = new THREE.MeshStandardMaterial({ color: preset.hairColor, roughness: 0.7, metalness: 0.05 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.45, metalness: 0.15 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2, metalness: 0.1 });

  // Legs (grounded at y=0)
  const makeLeg = (xOffset: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOffset, 0.75, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.68, 10), pantsMat);
    thigh.position.y = -0.34;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.22), bootMat);
    boot.position.set(0, -0.69, 0.04);
    boot.castShadow = true;
    leg.add(thigh, boot);
    return leg;
  };
  const legL = makeLeg(-0.13);
  const legR = makeLeg(0.13);
  root.add(legL, legR);

  // Torso (slim/wider silhouette by gender)
  const torso = new THREE.Group();
  torso.position.set(0, 1.08, 0);
  const chestW = preset.gender === 'female' ? 0.36 : 0.42;
  const chest = new THREE.Mesh(new THREE.BoxGeometry(chestW, 0.56, 0.23), coatMat);
  chest.castShadow = true;
  const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.245), shirtMat);
  lapel.position.y = 0.09;
  const belt = new THREE.Mesh(new THREE.BoxGeometry(chestW + 0.02, 0.06, 0.24), bootMat);
  belt.position.y = -0.22;
  torso.add(chest, lapel, belt);
  root.add(torso);

  // Arms
  const makeArm = (xOffset: number) => {
    const arm = new THREE.Group();
    arm.position.set(xOffset, 1.32, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.48, 10), coatMat);
    sleeve.position.y = -0.22;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), skinMat);
    hand.position.y = -0.49;
    arm.add(sleeve, hand);
    return arm;
  };
  const armL = makeArm(-(chestW / 2 + 0.07));
  const armR = makeArm(chestW / 2 + 0.07);
  root.add(armL, armR);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 1.51, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 8), skinMat);
  neck.position.y = -0.1;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 12), skinMat);
  cranium.scale.set(0.92, 1.08, 0.96);
  cranium.castShadow = true;

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 6), eyeMat);
  eyeL.position.set(-0.048, 0.02, 0.118);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.048;

  // Hair variations
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.142, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
  hairCap.position.y = 0.015;
  hairCap.rotation.x = -0.2;
  head.add(neck, cranium, eyeL, eyeR, hairCap);

  if (preset.hairStyle === 'long' || preset.hairStyle === 'bob') {
    const backLen = preset.hairStyle === 'long' ? 0.34 : 0.18;
    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.24, backLen, 0.12), hairMat);
    backHair.position.set(0, -backLen * 0.38, -0.09);
    head.add(backHair);
  } else if (preset.hairStyle === 'ponytail') {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.25, 8), hairMat);
    tail.position.set(0, -0.06, -0.15);
    tail.rotation.x = -0.4;
    head.add(tail);
  }

  // Accessories
  if (preset.accessory === 'glasses') {
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xb0965c, roughness: 0.25, metalness: 0.85 });
    const lensL = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.005, 6, 12), rimMat);
    lensL.position.set(-0.048, 0.02, 0.128);
    const lensR = lensL.clone();
    lensR.position.x = 0.048;
    head.add(lensL, lensR);
  } else if (preset.accessory === 'hat') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 14), bootMat);
    brim.position.y = 0.11;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.135, 0.11, 14), coatMat);
    crown.position.y = 0.17;
    head.add(brim, crown);
  } else if (preset.accessory === 'scarf') {
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0x6b2424, roughness: 0.9 });
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 8, 14), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = -0.12;
    head.add(scarf);
  }

  root.add(head);

  return { root, head, torso, armL, armR, legL, legR };
}

export function buildGrannyModel(): ArticulatedCharacterRig {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x9c9689, roughness: 0.85, metalness: 0.02 });
  const dressMat = new THREE.MeshStandardMaterial({ color: 0x262428, roughness: 0.92, metalness: 0.04 });
  const shawlMat = new THREE.MeshStandardMaterial({ color: 0x3f2d2c, roughness: 0.95 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xbcbab4, roughness: 0.85 });
  const glowEyeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xdbe6ff,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  // Legs under tattered skirt
  const legL = new THREE.Group();
  legL.position.set(-0.12, 0.6, 0);
  const shinL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.58, 8), skinMat);
  shinL.position.y = -0.29;
  legL.add(shinL);
  const legR = legL.clone();
  legR.position.x = 0.12;
  root.add(legL, legR);

  // Hunched torso & tattered dress
  const torso = new THREE.Group();
  torso.position.set(0, 0.96, 0);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.34, 0.85, 12), dressMat);
  skirt.position.y = -0.22;
  skirt.castShadow = true;
  const upper = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.24), shawlMat);
  upper.position.set(0, 0.24, 0.04);
  upper.rotation.x = 0.22; // Hunched posture
  upper.castShadow = true;
  torso.add(skirt, upper);
  root.add(torso);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 1.48, 0.12);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), skinMat);
  skull.scale.set(0.88, 1.12, 0.95);
  const eyeSocketMat = new THREE.MeshStandardMaterial({ color: 0x090808, roughness: 0.9 });
  const socketL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeSocketMat);
  socketL.position.set(-0.048, 0.02, 0.118);
  const socketR = socketL.clone();
  socketR.position.x = 0.048;
  const pupilL = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), glowEyeMat);
  pupilL.position.set(-0.048, 0.02, 0.142);
  const pupilR = pupilL.clone();
  pupilR.position.x = 0.048;
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.026, 0.02), eyeSocketMat);
  mouth.position.set(0, -0.065, 0.126);
  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), hairMat);
  bun.position.set(0, 0.08, -0.14);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.148, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hairCap.rotation.x = -0.25;
  head.add(skull, socketL, socketR, pupilL, pupilR, mouth, bun, hairCap);
  root.add(head);

  // Arms
  const armL = new THREE.Group();
  armL.position.set(-0.24, 1.32, 0.06);
  const armLMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.55, 8), dressMat);
  armLMesh.position.y = -0.25;
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
  handL.position.y = -0.54;
  armL.add(armLMesh, handL);

  const armR = new THREE.Group();
  armR.position.set(0.24, 1.32, 0.06);
  const armRMesh = armLMesh.clone();
  const handR = handL.clone();
  armR.add(armRMesh, handR);

  // Baseball Bat attached to Granny's right hand
  const batGroup = new THREE.Group();
  batGroup.position.set(0, -0.52, 0.04);
  batGroup.rotation.x = Math.PI * 0.42;
  const batWood = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.72, metalness: 0.05 });
  const nailMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.35, metalness: 0.85 });
  const batShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.02, 0.82, 10), batWood);
  batShaft.position.y = 0.36;
  batShaft.castShadow = true;
  batGroup.add(batShaft);
  for (let n = 0; n < 4; n++) {
    const nail = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.065, 5), nailMat);
    nail.position.set(0, 0.55 + n * 0.05, 0.042);
    nail.rotation.x = Math.PI / 2;
    nail.rotation.z = n * 1.1;
    batGroup.add(nail);
  }
  armR.add(batGroup);
  root.add(armL, armR);

  return { root, head, torso, armL, armR, legL, legR, weaponGroup: batGroup };
}

export function buildGrandpaModel(): ArticulatedCharacterRig {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x9a8f82, roughness: 0.82 });
  const coatMat = new THREE.MeshStandardMaterial({ color: 0x32332c, roughness: 0.88, metalness: 0.06 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x22201d, roughness: 0.85 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.32, metalness: 0.88 });
  const stockMat = new THREE.MeshStandardMaterial({ color: 0x4b2c1a, roughness: 0.68, metalness: 0.05 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2, metalness: 0.8 });

  const legL = new THREE.Group();
  legL.position.set(-0.13, 0.72, 0);
  const legLMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.068, 0.72, 8), pantsMat);
  legLMesh.position.y = -0.36;
  legL.add(legLMesh);
  const legR = legL.clone();
  legR.position.x = 0.13;
  root.add(legL, legR);

  const torso = new THREE.Group();
  torso.position.set(0, 1.08, 0);
  const coat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.68, 0.26), coatMat);
  coat.castShadow = true;
  torso.add(coat);
  root.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 1.56, 0.04);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), skinMat);
  cranium.scale.set(0.94, 1.06, 0.96);
  // Flat cap
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.15, 0.07, 12), coatMat);
  cap.position.y = 0.11;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.11), coatMat);
  visor.position.set(0, 0.085, 0.12);
  // Dark round spectacles
  const specL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.015, 10), glassMat);
  specL.rotation.x = Math.PI / 2;
  specL.position.set(-0.048, 0.02, 0.132);
  const specR = specL.clone();
  specR.position.x = 0.048;
  head.add(cranium, cap, visor, specL, specR);
  root.add(head);

  const armL = new THREE.Group();
  armL.position.set(-0.27, 1.32, 0);
  const sleeveL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.5, 8), coatMat);
  sleeveL.position.y = -0.22;
  armL.add(sleeveL);

  const armR = new THREE.Group();
  armR.position.set(0.27, 1.32, 0);
  const sleeveR = sleeveL.clone();
  armR.add(sleeveR);

  // Double-barrel shotgun
  const gunGroup = new THREE.Group();
  gunGroup.position.set(-0.05, -0.35, 0.25);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.34), stockMat);
  stock.position.z = -0.14;
  const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 8), steelMat);
  barrelL.rotation.x = Math.PI / 2;
  barrelL.position.set(-0.018, 0.03, 0.25);
  const barrelR = barrelL.clone();
  barrelR.position.x = 0.018;
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0 });
  const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), flashMat);
  muzzleFlash.position.set(0, 0.03, 0.62);
  gunGroup.add(stock, barrelL, barrelR, muzzleFlash);
  armR.add(gunGroup);
  root.add(armL, armR);

  return { root, head, torso, armL, armR, legL, legR, weaponGroup: gunGroup, muzzleFlash };
}

export function buildSlendrinaModel(): ArticulatedCharacterRig {
  const root = new THREE.Group();
  const shroudMat = new THREE.MeshStandardMaterial({
    color: 0x161519,
    roughness: 0.9,
    transparent: true,
    opacity: 0.92,
  });
  const paleMat = new THREE.MeshStandardMaterial({
    color: 0xd4d0c8,
    roughness: 0.7,
    emissive: 0x1b191f,
    emissiveIntensity: 0.4,
  });
  const voidMat = new THREE.MeshBasicMaterial({ color: 0x020203 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x0e0d10, roughness: 0.95 });

  const legL = new THREE.Group();
  const legR = new THREE.Group();

  const torso = new THREE.Group();
  torso.position.y = 1.0;
  const gown = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.55, 12, 1, true), shroudMat);
  gown.position.y = -0.15;
  torso.add(gown);
  root.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 1.72, 0);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), paleMat);
  face.scale.set(0.84, 1.22, 0.9);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), voidMat);
  eyeL.position.set(-0.045, 0.03, 0.118);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.045;
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), voidMat);
  mouth.scale.set(0.75, 1.45, 0.5);
  mouth.position.set(0, -0.065, 0.118);
  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.65, 0.12), hairMat);
  hairBack.position.set(0, -0.22, -0.09);
  head.add(face, eyeL, eyeR, mouth, hairBack);
  root.add(head);

  const armL = new THREE.Group();
  armL.position.set(-0.22, 1.45, 0);
  const limbL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.72, 8), paleMat);
  limbL.position.y = -0.35;
  armL.add(limbL);

  const armR = new THREE.Group();
  armR.position.set(0.22, 1.45, 0);
  const limbR = limbL.clone();
  armR.add(limbR);
  root.add(armL, armR);

  return { root, head, torso, armL, armR, legL, legR };
}

export function buildItemMesh(def: ItemDefinition): THREE.Group {
  const g = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({
    color: def.color,
    roughness: def.shape === 'note' ? 0.9 : 0.32,
    metalness: def.shape === 'note' ? 0.0 : 0.78,
    emissive: def.color,
    emissiveIntensity: 0.16,
  });

  if (def.shape === 'key') {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 8, 14), mainMat);
    bow.position.x = -0.09;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 8), mainMat);
    shaft.rotation.z = Math.PI / 2;
    const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.015), mainMat);
    tooth1.position.set(0.06, -0.025, 0);
    const tooth2 = tooth1.clone();
    tooth2.position.x = 0.02;
    g.add(bow, shaft, tooth1, tooth2);
  } else if (def.shape === 'tool') {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8), mainMat);
    bar.rotation.z = Math.PI / 2;
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.04), mainMat);
    hook.position.set(0.19, 0.03, 0);
    hook.rotation.z = 0.5;
    g.add(bar, hook);
  } else if (def.shape === 'fuse') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 10), mainMat);
    const capMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.25, metalness: 0.9 });
    const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 10), capMat);
    cap1.position.y = 0.08;
    const cap2 = cap1.clone();
    cap2.position.y = -0.08;
    g.add(body, cap1, cap2);
  } else if (def.shape === 'wheel') {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 16), mainMat);
    rim.rotation.x = Math.PI / 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.02, 0.02), mainMat);
    const spoke2 = spoke.clone();
    spoke2.rotation.y = Math.PI / 2;
    g.add(rim, spoke, spoke2);
  } else if (def.shape === 'note') {
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.015, 0.28), mainMat);
    const ink = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.018, 0.02),
      new THREE.MeshBasicMaterial({ color: 0x2b1212 })
    );
    g.add(sheet, ink);
  } else {
    // crank
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.04), mainMat);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 8), mainMat);
    grip.position.set(0.1, 0.06, 0);
    g.add(arm, grip);
  }

  return g;
}
