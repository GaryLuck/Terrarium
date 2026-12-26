import * as THREE from 'three';

export interface TerrariumTexturePack {
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  soilCutMap: THREE.CanvasTexture;
  soilCutBump: THREE.CanvasTexture;
  groundForestMap: THREE.CanvasTexture;
  groundDesertMap: THREE.CanvasTexture;
  groundBogMap: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  mossBump: THREE.CanvasTexture;
  tableMap: THREE.CanvasTexture;
  tableBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dewMap: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function buildWoodTextures(anisotropy: number): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const [c, ctx] = makeCanvas(512, 256);
  const [b, bctx] = makeCanvas(512, 256);
  const rand = mulberry32(101);

  ctx.fillStyle = '#4a3222';
  ctx.fillRect(0, 0, 512, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 256);

  for (let y = 0; y < 256; y++) {
    const wave = Math.sin(y * 0.11) * 0.5 + Math.sin(y * 0.037) * 0.5;
    const tone = Math.floor(14 * wave + (rand() - 0.5) * 14);
    const r = Math.max(25, Math.min(125, 76 + tone));
    const g = Math.max(16, Math.min(90, 50 + Math.floor(tone * 0.72)));
    const bl = Math.max(12, Math.min(68, 34 + Math.floor(tone * 0.5)));
    ctx.fillStyle = `rgb(${r},${g},${bl})`;
    ctx.fillRect(0, y, 512, 1);

    const bv = Math.max(60, Math.min(200, 128 + tone * 2));
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(0, y, 512, 1);
  }

  // Subtle horizontal grain streaks
  for (let i = 0; i < 160; i++) {
    const y = rand() * 256;
    const x = rand() * 512;
    const len = 40 + rand() * 140;
    const dark = rand() > 0.45;
    ctx.fillStyle = dark ? 'rgba(28, 16, 10, 0.22)' : 'rgba(130, 92, 62, 0.14)';
    ctx.fillRect(x, y, len, 1 + rand() * 1.6);
    bctx.fillStyle = dark ? 'rgba(70,70,70,0.28)' : 'rgba(175,175,175,0.2)';
    bctx.fillRect(x, y, len, 1 + rand() * 1.5);
  }

  return [
    finalizeTexture(c, anisotropy, true, 2, 1),
    finalizeTexture(b, anisotropy, false, 2, 1),
  ];
}

function buildSoilCutTextures(anisotropy: number): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const [c, ctx] = makeCanvas(512, 256);
  const [b, bctx] = makeCanvas(512, 256);
  const rand = mulberry32(202);

  // Layer bands from top (y=0) to bottom (y=256):
  // Top humus/soil -> rich loam -> charcoal band -> drainage river pebbles
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#3a4a2b');
  grad.addColorStop(0.11, '#3d2c20');
  grad.addColorStop(0.56, '#2f2118');
  grad.addColorStop(0.59, '#191a1c');
  grad.addColorStop(0.71, '#1d1e21');
  grad.addColorStop(0.74, '#4d4841');
  grad.addColorStop(1.0, '#5a534a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 256);

  // Organic soil crumbs
  for (let i = 0; i < 2400; i++) {
    const x = rand() * 512;
    const y = 12 + rand() * 135;
    const r = 1 + rand() * 2.8;
    const shade = 30 + Math.floor(rand() * 48);
    ctx.fillStyle = `rgba(${shade + 16}, ${shade + 4}, ${Math.max(10, shade - 8)}, 0.58)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = 90 + Math.floor(rand() * 90);
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.55)`;
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  // Subtle wavy moss overhang at top rim
  for (let x = 0; x < 512; x += 3) {
    const h = 8 + Math.sin(x * 0.08) * 5 + Math.cos(x * 0.21) * 3 + rand() * 5;
    ctx.fillStyle = rand() > 0.3 ? 'rgba(65, 96, 48, 0.85)' : 'rgba(84, 118, 56, 0.72)';
    ctx.fillRect(x, 0, 4, h);
  }

  // Activated charcoal speckles
  for (let i = 0; i < 900; i++) {
    const x = rand() * 512;
    const y = 148 + rand() * 34;
    const r = 1.4 + rand() * 3.2;
    const v = 18 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.7, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drainage river pebbles along bottom
  for (let i = 0; i < 420; i++) {
    const x = rand() * 512;
    const y = 186 + rand() * 68;
    const rx = 5 + rand() * 11;
    const ry = 3.5 + rand() * 6.5;
    const palette = ['#8f877d', '#6e6a63', '#a69884', '#575551', '#b2a696', '#7d7368'];
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 18, 16, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();

    bctx.fillStyle = '#cfcfcf';
    bctx.beginPath();
    bctx.ellipse(x, y, rx * 0.9, ry * 0.9, (rand() - 0.5) * 0.45, 0, Math.PI * 2);
    bctx.fill();
  }

  return [
    finalizeTexture(c, anisotropy, true, 3, 1),
    finalizeTexture(b, anisotropy, false, 3, 1),
  ];
}

function buildGroundMap(
  anisotropy: number,
  seed: number,
  base: string,
  palette: string[],
  speckleCount: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = mulberry32(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  // Soft mottled patches
  for (let i = 0; i < 240; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 14 + rand() * 44;
    const col = palette[Math.floor(rand() * palette.length)];
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, col);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.28 + rand() * 0.24;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Fine granular speckles
  for (let i = 0; i < speckleCount; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 0.9 + rand() * 2.4;
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
    ctx.globalAlpha = 0.4 + rand() * 0.35;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  return finalizeTexture(c, anisotropy, true, 2, 2);
}

function buildBumpNoise(anisotropy: number, seed: number, strength = 70): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = mulberry32(seed);
  const img = ctx.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + Math.floor((rand() - 0.5) * strength * 2);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, anisotropy, false, 3, 3);
}

function buildBarkTextures(anisotropy: number): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);
  const rand = mulberry32(404);

  ctx.fillStyle = '#5c4635';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 2) {
    const ridge = Math.sin(x * 0.27) * 0.5 + Math.cos(x * 0.11) * 0.5;
    const tone = Math.floor(ridge * 18 + (rand() - 0.5) * 20);
    const r = Math.max(40, Math.min(130, 88 + tone));
    const g = Math.max(30, Math.min(100, 68 + Math.floor(tone * 0.8)));
    const bl = Math.max(22, Math.min(82, 52 + Math.floor(tone * 0.65)));
    ctx.fillStyle = `rgb(${r},${g},${bl})`;
    ctx.fillRect(x, 0, 2, 256);

    const bv = Math.max(40, Math.min(220, 128 + tone * 3));
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, 0, 2, 256);
  }

  // Lichen / dark fissure strokes
  for (let i = 0; i < 80; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.fillStyle = rand() > 0.25 ? 'rgba(34, 24, 18, 0.4)' : 'rgba(92, 114, 72, 0.3)';
    ctx.fillRect(x, y, 2 + rand() * 3, 18 + rand() * 44);
  }

  return [
    finalizeTexture(c, anisotropy, true, 1, 2),
    finalizeTexture(b, anisotropy, false, 1, 2),
  ];
}

function buildTableTextures(anisotropy: number): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const [c, ctx] = makeCanvas(512, 512);
  const [b, bctx] = makeCanvas(512, 512);
  const rand = mulberry32(505);

  ctx.fillStyle = '#333633';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  // Soft honed slate / stone mottling
  for (let i = 0; i < 320; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 18 + rand() * 64;
    const shade = 44 + Math.floor(rand() * 22);
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, `rgba(${shade}, ${shade + 3}, ${shade + 1}, 0.26)`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = 112 + Math.floor(rand() * 32);
    const bgrad = bctx.createRadialGradient(x, y, 2, x, y, r);
    bgrad.addColorStop(0, `rgba(${bv}, ${bv}, ${bv}, 0.22)`);
    bgrad.addColorStop(1, 'rgba(128,128,128,0)');
    bctx.fillStyle = bgrad;
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  // Faint fine mineral veins
  ctx.strokeStyle = 'rgba(210, 218, 208, 0.04)';
  for (let i = 0; i < 18; i++) {
    ctx.lineWidth = 0.8 + rand() * 1.4;
    ctx.beginPath();
    let vx = rand() * 512;
    let vy = rand() * 512;
    ctx.moveTo(vx, vy);
    for (let s = 0; s < 6; s++) {
      vx += (rand() - 0.5) * 90;
      vy += (rand() - 0.5) * 90;
      ctx.lineTo(vx, vy);
    }
    ctx.stroke();
  }

  return [
    finalizeTexture(c, anisotropy, true, 4, 4),
    finalizeTexture(b, anisotropy, false, 4, 4),
  ];
}

function buildContactShadow(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 124);
  grad.addColorStop(0, 'rgba(5, 8, 6, 0.72)');
  grad.addColorStop(0.55, 'rgba(5, 8, 6, 0.36)');
  grad.addColorStop(0.85, 'rgba(5, 8, 6, 0.08)');
  grad.addColorStop(1, 'rgba(5, 8, 6, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function buildDewTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = mulberry32(606);
  ctx.clearRect(0, 0, 512, 512);

  for (let i = 0; i < 420; i++) {
    const x = rand() * 512;
    const y = 120 + rand() * 340;
    const r = 1.2 + rand() * 4.2;
    const grad = ctx.createRadialGradient(x - r * 0.25, y - r * 0.25, 0.2, x, y, r);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.65, 'rgba(220, 238, 232, 0.4)');
    grad.addColorStop(1, 'rgba(220, 238, 232, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (1.1 + rand() * 0.4), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, anisotropy, true, 2, 1);
}

function buildWaterNormal(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = mulberry32(707);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 8 + rand() * 26;
    ctx.strokeStyle = 'rgba(205,205,205,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  return finalizeTexture(c, anisotropy, false, 2, 2);
}

export function createTerrariumTextures(renderer: THREE.WebGLRenderer): TerrariumTexturePack {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const [woodMap, woodBump] = buildWoodTextures(aniso);
  const [soilCutMap, soilCutBump] = buildSoilCutTextures(aniso);
  const groundForestMap = buildGroundMap(
    aniso,
    301,
    '#3e512e',
    ['#4f7539', '#324224', '#638041', '#4b3b29', '#758f48'],
    2200
  );
  const groundDesertMap = buildGroundMap(
    aniso,
    302,
    '#be9869',
    ['#d4b282', '#a87d50', '#c9a16f', '#9c6e44', '#decaa1'],
    2000
  );
  const groundBogMap = buildGroundMap(
    aniso,
    303,
    '#2f402a',
    ['#3d5934', '#263022', '#527042', '#3a3026', '#617a49'],
    2400
  );
  const groundBump = buildBumpNoise(aniso, 310, 65);
  const [barkMap, barkBump] = buildBarkTextures(aniso);
  const mossBump = buildBumpNoise(aniso, 311, 88);
  const [tableMap, tableBump] = buildTableTextures(aniso);
  const contactShadow = buildContactShadow();
  const dewMap = buildDewTexture(aniso);
  const waterNormal = buildWaterNormal(aniso);

  return {
    woodMap,
    woodBump,
    soilCutMap,
    soilCutBump,
    groundForestMap,
    groundDesertMap,
    groundBogMap,
    groundBump,
    barkMap,
    barkBump,
    mossBump,
    tableMap,
    tableBump,
    contactShadow,
    dewMap,
    waterNormal,
    dispose: () => {
      woodMap.dispose();
      woodBump.dispose();
      soilCutMap.dispose();
      soilCutBump.dispose();
      groundForestMap.dispose();
      groundDesertMap.dispose();
      groundBogMap.dispose();
      groundBump.dispose();
      barkMap.dispose();
      barkBump.dispose();
      mossBump.dispose();
      tableMap.dispose();
      tableBump.dispose();
      contactShadow.dispose();
      dewMap.dispose();
      waterNormal.dispose();
    },
  };
}
