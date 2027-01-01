import * as THREE from 'three';

export interface ManorMaterials {
  woodFloor: THREE.MeshStandardMaterial;
  wallpaper: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  darkWood: THREE.MeshStandardMaterial;
  bookshelf: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  rug: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createManorMaterials(maxAnisotropy: number): ManorMaterials {
  const textures: THREE.Texture[] = [];

  // 1. Aged creaking floorboards
  const [wfC, wf] = makeCanvas(256, 256);
  wf.fillStyle = '#2d1f16';
  wf.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    const y = i * 32;
    wf.fillStyle = i % 2 === 0 ? '#322217' : '#291b12';
    wf.fillRect(0, y + 1, 256, 30);
    wf.fillStyle = '#140c07';
    wf.fillRect(0, y, 256, 2);
    // Plank vertical seam
    const seam = ((i * 83) % 200) + 20;
    wf.fillRect(seam, y, 2, 32);
    // Grain streaks
    wf.fillStyle = 'rgba(20, 10, 5, 0.25)';
    for (let g = 0; g < 10; g++) {
      wf.fillRect((g * 37 + i * 19) % 240, y + ((g * 7) % 24) + 3, 28, 1);
    }
  }
  const woodTex = finalizeTexture(wfC, 6, 6, maxAnisotropy);
  textures.push(woodTex);

  // 2. Peeling damp Victorian wallpaper
  const [wpC, wp] = makeCanvas(256, 256);
  wp.fillStyle = '#2e312b';
  wp.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    wp.fillStyle = x % 64 === 0 ? 'rgba(18, 20, 16, 0.35)' : 'rgba(55, 58, 48, 0.22)';
    wp.fillRect(x, 0, 16, 256);
  }
  // Damp stains & grime
  for (let s = 0; s < 35; s++) {
    wp.fillStyle = 'rgba(14, 13, 11, 0.28)';
    wp.beginPath();
    wp.arc((s * 73) % 256, (s * 47) % 256, 8 + (s % 18), 0, Math.PI * 2);
    wp.fill();
  }
  const wpTex = finalizeTexture(wpC, 4, 2, maxAnisotropy);
  textures.push(wpTex);

  // 3. Cracked basement concrete
  const [ccC, cc] = makeCanvas(256, 256);
  cc.fillStyle = '#2b2d30';
  cc.fillRect(0, 0, 256, 256);
  for (let n = 0; n < 450; n++) {
    const shade = 28 + (n % 26);
    cc.fillStyle = `rgb(${shade},${shade},${shade + 2})`;
    cc.fillRect((n * 59) % 256, (n * 97) % 256, 3, 3);
  }
  cc.strokeStyle = '#151618';
  cc.lineWidth = 1.5;
  cc.beginPath();
  cc.moveTo(20, 10);
  cc.lineTo(95, 88);
  cc.lineTo(140, 170);
  cc.moveTo(190, 20);
  cc.lineTo(145, 110);
  cc.stroke();
  const concTex = finalizeTexture(ccC, 5, 5, maxAnisotropy);
  textures.push(concTex);

  // 4. Exterior weathered brick
  const [brC, br] = makeCanvas(256, 256);
  br.fillStyle = '#1b1817';
  br.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const offset = row % 2 === 0 ? 0 : 32;
    for (let col = -1; col < 5; col++) {
      const shade = 48 + ((row * 7 + col * 13) % 20);
      br.fillStyle = `rgb(${shade + 14}, ${shade - 4}, ${shade - 8})`;
      br.fillRect(col * 64 + offset + 2, row * 32 + 2, 60, 28);
    }
  }
  const brickTex = finalizeTexture(brC, 4, 2, maxAnisotropy);
  textures.push(brickTex);

  // 5. Bookshelf spines texture
  const [bkC, bk] = makeCanvas(256, 256);
  bk.fillStyle = '#1a110b';
  bk.fillRect(0, 0, 256, 256);
  const bookColors = ['#4d1e1e', '#263829', '#2b2f42', '#4a3b22', '#3d241c', '#292421'];
  for (let shelf = 0; shelf < 4; shelf++) {
    const sy = shelf * 64;
    bk.fillStyle = '#2d1c12';
    bk.fillRect(0, sy + 56, 256, 8);
    let bx = 4;
    let idx = shelf * 5;
    while (bx < 244) {
      const bw = 10 + (idx % 10);
      const bh = 38 + ((idx * 3) % 14);
      bk.fillStyle = bookColors[idx % bookColors.length];
      bk.fillRect(bx, sy + 56 - bh, bw, bh);
      bk.fillStyle = 'rgba(212, 175, 55, 0.35)';
      bk.fillRect(bx + 2, sy + 56 - bh + 6, bw - 4, 2);
      bx += bw + 2;
      idx++;
    }
  }
  const bookTex = finalizeTexture(bkC, 1, 1, maxAnisotropy);
  textures.push(bookTex);

  // 6. Tattered Persian Rug
  const [rgC, rg] = makeCanvas(256, 256);
  rg.fillStyle = '#3c1518';
  rg.fillRect(0, 0, 256, 256);
  rg.strokeStyle = '#6f4e27';
  rg.lineWidth = 10;
  rg.strokeRect(14, 14, 228, 228);
  rg.strokeStyle = '#241b16';
  rg.lineWidth = 4;
  rg.strokeRect(30, 30, 196, 196);
  rg.fillStyle = '#562122';
  rg.beginPath();
  rg.arc(128, 128, 48, 0, Math.PI * 2);
  rg.fill();
  const rugTex = finalizeTexture(rgC, 1, 1, maxAnisotropy);
  textures.push(rugTex);

  const woodFloor = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78, metalness: 0.05 });
  const wallpaper = new THREE.MeshStandardMaterial({ map: wpTex, roughness: 0.9, metalness: 0.02 });
  const concrete = new THREE.MeshStandardMaterial({ map: concTex, roughness: 0.92, metalness: 0.06 });
  const brick = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.88, metalness: 0.04 });
  const stone = new THREE.MeshStandardMaterial({ map: concTex, color: 0x6b6f75, roughness: 0.85, metalness: 0.08 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.65, metalness: 0.08 });
  const bookshelf = new THREE.MeshStandardMaterial({ map: bookTex, roughness: 0.75, metalness: 0.05 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x454a52, roughness: 0.42, metalness: 0.78 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb68f40, roughness: 0.3, metalness: 0.88 });
  const rug = new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95, metalness: 0.0 });
  const ceiling = new THREE.MeshStandardMaterial({ color: 0x1a1917, roughness: 0.95, metalness: 0.0 });

  const allMats = [woodFloor, wallpaper, concrete, brick, stone, darkWood, bookshelf, metal, brass, rug, ceiling];

  return {
    woodFloor,
    wallpaper,
    concrete,
    brick,
    stone,
    darkWood,
    bookshelf,
    metal,
    brass,
    rug,
    ceiling,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      allMats.forEach((m) => m.dispose());
    },
  };
}
