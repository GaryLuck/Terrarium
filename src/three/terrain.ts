import * as THREE from 'three';
import type { SubstrateTheme, VesselShape } from '../types/terrarium';
import type { TerrariumTexturePack } from './textures';

export const SOIL_BASE_Y = 0.0;
export const SOIL_WALL_HEIGHT = 1.08;
export const POND_CENTER_X = 0.85;
export const POND_CENTER_Z = 0.72;
export const POND_RADIUS = 0.88;
export const POND_WATER_Y = SOIL_WALL_HEIGHT - 0.14;

export function getTerrainRadius(vessel: VesselShape): number {
  if (vessel === 'wardian') return 2.86;
  if (vessel === 'bowl') return 2.66;
  return 2.74;
}

export function getTerrainHeight(
  x: number,
  z: number,
  hasPond: boolean,
  substrate: SubstrateTheme = 'forest'
): number {
  const r = Math.hypot(x, z);
  const normR = Math.min(1.2, r / 2.8);

  // Gentle sculpted hillside rising subtly toward the back (-Z)
  let h = SOIL_WALL_HEIGHT;
  h += Math.max(0, -z * 0.16) * (1 - normR * 0.35);
  h += Math.sin(x * 1.15 + 0.4) * Math.cos(z * 1.05 - 0.2) * 0.11;
  h += Math.sin(x * 2.3 - z * 1.8) * 0.045;

  if (substrate === 'desert') {
    h += Math.sin(x * 1.55 + z * 0.55) * 0.12;
  }

  // Smooth rim containment taper so terrain meets the vessel wall cleanly
  const edgeFade = THREE.MathUtils.smoothstep(normR, 0.72, 1.0);
  h = THREE.MathUtils.lerp(h, SOIL_WALL_HEIGHT + 0.02, edgeFade * 0.75);

  if (hasPond) {
    const dx = x - POND_CENTER_X;
    const dz = z - POND_CENTER_Z;
    const pd = Math.hypot(dx * 0.92, dz * 1.1);
    const basin = 1 - THREE.MathUtils.smoothstep(pd, POND_RADIUS * 0.22, POND_RADIUS * 1.12);
    h -= basin * 0.36;
  }

  return Math.max(0.56, h);
}

export function isPointInPond(x: number, z: number, hasPond: boolean): boolean {
  if (!hasPond) return false;
  const dx = x - POND_CENTER_X;
  const dz = z - POND_CENTER_Z;
  return Math.hypot(dx * 0.92, dz * 1.1) < POND_RADIUS * 0.86;
}

export interface TerrainBuildResult {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  waterMesh: THREE.Mesh | null;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createSculptedTopGeometry(
  radius: number,
  segments: number,
  radialSegments: number,
  hasPond: boolean,
  substrate: SubstrateTheme,
  isHex: boolean
): THREE.BufferGeometry {
  const geom = new THREE.RingGeometry(0.001, radius, radialSegments, segments);
  geom.rotateX(-Math.PI / 2);

  const pos = geom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (isHex && r > 0.0001) {
      const ang = Math.atan2(z, x);
      const sector = Math.PI / 3;
      const offset = ((ang % sector) + sector) % sector - sector / 2;
      const hexFactor = Math.cos(Math.PI / 6) / Math.cos(offset);
      x *= hexFactor;
      z *= hexFactor;
      pos.setX(i, x);
      pos.setZ(i, z);
    }
    const y = getTerrainHeight(x, z, hasPond, substrate);
    pos.setY(i, y);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

function createSideWallGeometry(
  radius: number,
  radialSegments: number,
  hasPond: boolean,
  substrate: SubstrateTheme,
  isHex: boolean,
  isBowl: boolean
): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(radius, radius * 0.992, SOIL_WALL_HEIGHT, radialSegments, 12, true);
  geom.translate(0, SOIL_WALL_HEIGHT / 2, 0);

  const pos = geom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let z = pos.getZ(i);
    const y = pos.getY(i);
    if (isHex) {
      const ang = Math.atan2(z, x);
      const sector = Math.PI / 3;
      const offset = ((ang % sector) + sector) % sector - sector / 2;
      const hexFactor = Math.cos(Math.PI / 6) / Math.cos(offset);
      x *= hexFactor;
      z *= hexFactor;
    }
    const topT = y / SOIL_WALL_HEIGHT;
    const targetTopY = getTerrainHeight(x, z, hasPond, substrate);
    const finalY = THREE.MathUtils.lerp(SOIL_BASE_Y + (isBowl ? 0.08 : 0.01), targetTopY, topT);
    if (isBowl) {
      // Match spherical bowl inner contour: narrow at base, curving out toward equator
      const bowlMaxR =
        finalY < 0.45
          ? THREE.MathUtils.lerp(1.42, 2.30, THREE.MathUtils.clamp((finalY - 0.04) / 0.41, 0, 1))
          : THREE.MathUtils.lerp(2.30, 2.86, THREE.MathUtils.clamp((finalY - 0.45) / 0.70, 0, 1));
      const curR = Math.hypot(x, z);
      if (curR > 0.001) {
        const s = Math.min(1, bowlMaxR / curR);
        x *= s;
        z *= s;
      }
    }
    pos.setX(i, x);
    pos.setZ(i, z);
    pos.setY(i, finalY);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

function buildDriftwoodArch(textures: TerrariumTexturePack, substrate: SubstrateTheme): THREE.Group {
  const group = new THREE.Group();
  const points = [
    new THREE.Vector3(-1.35, 0.0, -0.15),
    new THREE.Vector3(-0.78, 0.48, -0.35),
    new THREE.Vector3(-0.08, 0.66, -0.22),
    new THREE.Vector3(0.42, 0.36, -0.45),
    new THREE.Vector3(0.75, -0.05, -0.62),
  ];
  const curve = new THREE.CatmullRomCurve3(points);
  const barkMat = new THREE.MeshStandardMaterial({
    color: substrate === 'desert' ? '#9e8467' : '#6e523a',
    map: textures.barkMap,
    bumpMap: textures.barkBump,
    bumpScale: 0.04,
    roughness: 0.9,
    metalness: 0.02,
  });

  const mainGeo = new THREE.TubeGeometry(curve, 28, 0.14, 10, false);
  // Taper along tube slightly
  const mPos = mainGeo.attributes.position as THREE.BufferAttribute;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i < mPos.count; i++) {
    const ring = Math.floor(i / 11);
    const t = ring / 28;
    const taper = 1.2 - t * 0.55 + Math.sin(t * 14) * 0.08;
    curve.getPointAt(Math.min(1, t), center);
    v.fromBufferAttribute(mPos, i).sub(center).multiplyScalar(taper).add(center);
    mPos.setXYZ(i, v.x, v.y, v.z);
  }
  mPos.needsUpdate = true;
  mainGeo.computeVertexNormals();

  const mainBranch = new THREE.Mesh(mainGeo, barkMat);
  mainBranch.castShadow = true;
  mainBranch.receiveShadow = true;
  group.add(mainBranch);

  // Secondary twig fork
  const forkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.58, -0.25),
    new THREE.Vector3(-0.08, 0.98, -0.06),
    new THREE.Vector3(0.18, 1.18, 0.04),
  ]);
  const forkMesh = new THREE.Mesh(new THREE.TubeGeometry(forkCurve, 12, 0.065, 8, false), barkMat);
  forkMesh.castShadow = true;
  group.add(forkMesh);

  // Tiny moss cap strip along upper driftwood arch in humid themes
  if (substrate !== 'desert') {
    const mossMat = new THREE.MeshStandardMaterial({
      color: substrate === 'bog' ? '#3d6b38' : '#58823c',
      bumpMap: textures.mossBump,
      bumpScale: 0.03,
      roughness: 0.94,
      metalness: 0,
    });
    for (let i = 0; i < 4; i++) {
      const p = curve.getPointAt(0.22 + i * 0.14);
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.11 + (i % 2) * 0.03, 10, 8), mossMat);
      tuft.scale.set(1.4, 0.42, 0.95);
      tuft.position.set(p.x, p.y + 0.11, p.z);
      tuft.receiveShadow = true;
      group.add(tuft);
    }
  }

  return group;
}

export function buildTerrain(
  vessel: VesselShape,
  substrate: SubstrateTheme,
  hasPond: boolean,
  textures: TerrariumTexturePack
): TerrainBuildResult {
  const group = new THREE.Group();
  const isHex = vessel === 'wardian';
  const isBowl = vessel === 'bowl';
  const radius = getTerrainRadius(vessel);
  const radialSegments = isHex ? 36 : 48;
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Cutaway layered substrate wall
  const sideGeo = createSideWallGeometry(radius, radialSegments, hasPond, substrate, isHex, isBowl);
  const sideMat = new THREE.MeshStandardMaterial({
    color: substrate === 'desert' ? '#c9a67c' : '#ffffff',
    map: textures.soilCutMap,
    bumpMap: textures.soilCutBump,
    bumpScale: 0.035,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const sideMesh = new THREE.Mesh(sideGeo, sideMat);
  sideMesh.receiveShadow = true;
  group.add(sideMesh);
  disposables.push(sideGeo, sideMat);

  // Bottom cap disk so viewing from below never sees inside
  const bottomGeo = new THREE.CircleGeometry(isBowl ? 1.42 : radius * 0.992, isHex ? 6 : 48);
  bottomGeo.rotateX(Math.PI / 2);
  bottomGeo.translate(0, SOIL_BASE_Y + (isBowl ? 0.08 : 0.01), 0);
  const bottomMat = new THREE.MeshStandardMaterial({ color: '#3b3732', roughness: 0.95 });
  const bottomMesh = new THREE.Mesh(bottomGeo, bottomMat);
  group.add(bottomMesh);
  disposables.push(bottomGeo, bottomMat);

  // 2. Top sculpted floor mesh (also used as placement raycast target!)
  const topGeo = createSculptedTopGeometry(radius, 18, radialSegments, hasPond, substrate, isHex);
  const topTex =
    substrate === 'desert'
      ? textures.groundDesertMap
      : substrate === 'bog'
      ? textures.groundBogMap
      : textures.groundForestMap;
  const topMat = new THREE.MeshStandardMaterial({
    map: topTex,
    bumpMap: textures.groundBump,
    bumpScale: 0.04,
    roughness: substrate === 'desert' ? 0.9 : 0.88,
    metalness: 0.0,
  });
  const hitMesh = new THREE.Mesh(topGeo, topMat);
  hitMesh.name = 'terrain-floor';
  hitMesh.receiveShadow = true;
  hitMesh.castShadow = false;
  hitMesh.layers.enable(1); // Raycast layer 1 for crisp placement picking
  group.add(hitMesh);
  disposables.push(topGeo, topMat);

  // 3. Optional tranquil pond water plane
  let waterMesh: THREE.Mesh | null = null;
  if (hasPond) {
    const waterGeo = new THREE.CircleGeometry(POND_RADIUS * 0.96, 32);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: substrate === 'bog' ? '#2c544b' : '#3a7a78',
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.78,
      bumpMap: textures.waterNormal,
      bumpScale: 0.015,
      depthWrite: false,
    });
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(POND_CENTER_X, POND_WATER_Y, POND_CENTER_Z);
    waterMesh.scale.set(1.06, 1, 0.92);
    waterMesh.receiveShadow = true;
    waterMesh.renderOrder = 2;
    group.add(waterMesh);
    disposables.push(waterGeo, waterMat);
  }

  // 4. Sculpted natural river stones (hero rocks) + instanced pebbles
  const rand = seededRand(812);
  const rockGeo = new THREE.DodecahedronGeometry(0.32, 1);
  // Slightly soften rock vertices
  const rPos = rockGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    const n = 0.86 + Math.sin(vx * 9 + vy * 7) * 0.12 + Math.cos(vz * 8) * 0.08;
    rPos.setXYZ(i, vx * n, vy * n * 0.72, vz * n);
  }
  rPos.needsUpdate = true;
  rockGeo.computeVertexNormals();

  const rockMat = new THREE.MeshStandardMaterial({
    color: substrate === 'desert' ? '#9e856d' : '#6f7370',
    roughness: 0.82,
    metalness: 0.04,
    bumpMap: textures.groundBump,
    bumpScale: 0.03,
  });
  disposables.push(rockGeo, rockMat);

  const heroRocks = [
    { x: -1.55, z: -0.25, s: 1.05, ry: 0.4 },
    { x: 1.65, z: -0.68, s: 0.95, ry: 1.7 },
    { x: 0.25, z: 1.65, s: 0.72, ry: 2.3 },
    { x: 1.48, z: 1.05, s: 0.65, ry: 0.9 },
  ];
  for (const rk of heroRocks) {
    const mesh = new THREE.Mesh(rockGeo, rockMat);
    const gy = getTerrainHeight(rk.x, rk.z, hasPond, substrate);
    mesh.position.set(rk.x, gy + 0.04 * rk.s, rk.z);
    mesh.rotation.set(rand() * 0.2, rk.ry, rand() * 0.2);
    mesh.scale.set(rk.s * (0.9 + rand() * 0.3), rk.s * 0.75, rk.s * (0.9 + rand() * 0.3));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Instanced scattered pebbles (36 small stones for tactile ground scale)
  const pebbleCount = 38;
  const pebbleGeo = new THREE.DodecahedronGeometry(0.085, 0);
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.74,
    metalness: 0.05,
  });
  const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const pebblePalette =
    substrate === 'desert'
      ? ['#c4a47d', '#a6825c', '#d6bea0', '#8f7254']
      : ['#7c7e78', '#5c605a', '#999284', '#6d6961'];
  for (let i = 0; i < pebbleCount; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * (radius * 0.84);
    const px = Math.cos(ang) * rad;
    const pz = Math.sin(ang) * rad;
    const py = getTerrainHeight(px, pz, hasPond, substrate);
    dummy.position.set(px, py + 0.015, pz);
    dummy.rotation.set(rand() * 0.5, rand() * Math.PI, rand() * 0.5);
    const sc = 0.6 + rand() * 1.15;
    dummy.scale.set(sc * 1.15, sc * 0.55, sc);
    dummy.updateMatrix();
    pebbles.setMatrixAt(i, dummy.matrix);
    color.set(pebblePalette[i % pebblePalette.length]);
    pebbles.setColorAt(i, color);
  }
  pebbles.instanceMatrix.needsUpdate = true;
  if (pebbles.instanceColor) pebbles.instanceColor.needsUpdate = true;
  pebbles.computeBoundingSphere();
  pebbles.receiveShadow = true;
  group.add(pebbles);
  disposables.push(pebbleGeo, pebbleMat);

  // 5. Instanced miniature clover/grass blades for lush organic grounding
  if (substrate !== 'desert') {
    const bladeCount = 72;
    const bladeGeo = new THREE.ConeGeometry(0.022, 0.22, 4);
    bladeGeo.translate(0, 0.11, 0);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.78,
      metalness: 0,
    });
    const blades = new THREE.InstancedMesh(bladeGeo, bladeMat, bladeCount);
    const bladeColors =
      substrate === 'bog'
        ? ['#456e3a', '#395c31', '#5a854a', '#2e4d29']
        : ['#588740', '#487335', '#6e9c4a', '#3e632f'];
    let placed = 0;
    let attempts = 0;
    while (placed < bladeCount && attempts < 300) {
      attempts++;
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * (radius * 0.85);
      const bx = Math.cos(ang) * rad;
      const bz = Math.sin(ang) * rad;
      if (isPointInPond(bx, bz, hasPond)) continue;
      const by = getTerrainHeight(bx, bz, hasPond, substrate);
      dummy.position.set(bx, by - 0.01, bz);
      dummy.rotation.set((rand() - 0.5) * 0.35, rand() * Math.PI * 2, (rand() - 0.5) * 0.35);
      const sc = 0.65 + rand() * 0.9;
      dummy.scale.set(sc, sc * (0.85 + rand() * 0.5), sc);
      dummy.updateMatrix();
      blades.setMatrixAt(placed, dummy.matrix);
      color.set(bladeColors[placed % bladeColors.length]);
      blades.setColorAt(placed, color);
      placed++;
    }
    blades.count = placed;
    blades.instanceMatrix.needsUpdate = true;
    if (blades.instanceColor) blades.instanceColor.needsUpdate = true;
    blades.computeBoundingSphere();
    group.add(blades);
    disposables.push(bladeGeo, bladeMat);
  }

  // 6. Signature driftwood arch piece grounded cleanly on the terrain
  const wood = buildDriftwoodArch(textures, substrate);
  wood.position.set(0.05, SOIL_WALL_HEIGHT - 0.04, -0.35);
  wood.rotation.y = 0.25;
  group.add(wood);
  wood.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      disposables.push(obj.geometry, obj.material as THREE.Material);
    }
  });

  // 7. Tiny accent quartz crystals in desert / bog themes
  if (substrate === 'desert' || substrate === 'bog') {
    const crystMat = new THREE.MeshPhysicalMaterial({
      color: substrate === 'desert' ? '#f0d8b4' : '#9ee6d4',
      roughness: 0.16,
      metalness: 0.05,
      clearcoat: 1.0,
      emissive: substrate === 'bog' ? '#235c50' : '#000000',
      emissiveIntensity: substrate === 'bog' ? 0.35 : 0,
    });
    const crystGeo = new THREE.ConeGeometry(0.08, 0.32, 6);
    crystGeo.translate(0, 0.16, 0);
    const cluster = new THREE.Group();
    const cx = -1.15;
    const cz = -1.0;
    cluster.position.set(cx, getTerrainHeight(cx, cz, hasPond, substrate) - 0.02, cz);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(crystGeo, crystMat);
      m.scale.set(0.75 + i * 0.12, 0.65 + (i % 3) * 0.32, 0.75 + i * 0.12);
      m.position.set((i - 1.5) * 0.07, 0, ((i % 2) - 0.5) * 0.06);
      m.rotation.set((i - 1.5) * 0.2, i * 1.1, (i % 2 === 0 ? 1 : -1) * 0.22);
      m.castShadow = true;
      cluster.add(m);
    }
    group.add(cluster);
    disposables.push(crystGeo, crystMat);
  }

  return {
    group,
    hitMesh,
    waterMesh,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
