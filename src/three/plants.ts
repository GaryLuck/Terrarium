import * as THREE from 'three';
import type { PlantItem } from '../types/terrarium';
import type { TerrariumTexturePack } from './textures';

export interface BuiltPlant {
  group: THREE.Group;
  swayParts: THREE.Object3D[];
  glowMaterials: THREE.MeshStandardMaterial[];
  seed: number;
  dispose: () => void;
}

function hashId(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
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

function createLeafBladeGeo(length: number, width: number, arch = 0.14): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(width * 0.6, length * 0.25, width * 0.42, length * 0.68);
  shape.quadraticCurveTo(width * 0.18, length * 0.92, 0, length);
  shape.quadraticCurveTo(-width * 0.18, length * 0.92, -width * 0.42, length * 0.68);
  shape.quadraticCurveTo(-width * 0.6, length * 0.25, 0, 0);
  const geo = new THREE.ShapeGeometry(shape, 8);
  geo.rotateX(-Math.PI / 2);

  // Add subtle natural curl & V-fold
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = -pos.getZ(i); // forward along -Z
    const t = THREE.MathUtils.clamp(z / length, 0, 1);
    const y = Math.sin(t * Math.PI) * arch + Math.abs(x) * 0.18 - t * t * arch * 0.6;
    pos.setY(i, y);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function buildFern(
  item: PlantItem,
  rand: () => number,
  disposables: Array<{ dispose: () => void }>,
  swayParts: THREE.Object3D[]
): THREE.Group {
  const root = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: item.color,
    roughness: 0.68,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: item.accentColor,
    roughness: 0.58,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const crownMat = new THREE.MeshStandardMaterial({
    color: '#4a3c29',
    roughness: 0.92,
    metalness: 0,
  });
  const leafletGeo = createLeafBladeGeo(0.24, 0.095, 0.04);
  const crownGeo = new THREE.SphereGeometry(0.13, 10, 8);
  disposables.push(baseMat, tipMat, crownMat, leafletGeo, crownGeo);

  // Rhizome crown seated flush on soil
  const crown = new THREE.Mesh(crownGeo, crownMat);
  crown.scale.set(1.2, 0.65, 1.2);
  crown.position.y = 0.04;
  crown.castShadow = true;
  root.add(crown);

  const frondCount = Math.max(6, Math.round(10 * item.density));
  for (let i = 0; i < frondCount; i++) {
    const tier = i < frondCount * 0.45 ? 0 : 1;
    const angle = (i / frondCount) * Math.PI * 2 + (rand() - 0.5) * 0.3;
    const frondLen = tier === 0 ? 0.72 + rand() * 0.25 : 1.05 + rand() * 0.28;
    const frondH = tier === 0 ? 0.78 + rand() * 0.16 : 0.64 + rand() * 0.22;

    const frondGroup = new THREE.Group();
    frondGroup.rotation.y = angle;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.03, 0),
      new THREE.Vector3(0, frondH * 0.68, -frondLen * 0.26),
      new THREE.Vector3(0, frondH * 0.92, -frondLen * 0.62),
      new THREE.Vector3(0, frondH * 0.48, -frondLen),
    ]);
    const stemGeo = new THREE.TubeGeometry(curve, 12, 0.014, 5, false);
    const stem = new THREE.Mesh(stemGeo, i % 2 === 0 ? baseMat : tipMat);
    stem.castShadow = true;
    frondGroup.add(stem);
    disposables.push(stemGeo);

    // Paired pinnate leaflets along rachis
    const pairs = 7;
    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    for (let p = 1; p <= pairs; p++) {
      const t = 0.16 + (p / (pairs + 0.5)) * 0.76;
      curve.getPointAt(t, pt);
      curve.getTangentAt(t, tan);
      const size = (1 - Math.abs(t - 0.52) * 1.15) * (0.95 + tier * 0.18);
      for (const side of [-1, 1]) {
        const leaf = new THREE.Mesh(leafletGeo, t > 0.6 ? tipMat : baseMat);
        leaf.position.copy(pt);
        leaf.rotation.y = side * (Math.PI * 0.42 - t * 0.18);
        leaf.rotation.x = tan.y * 0.45 - 0.18;
        leaf.rotation.z = side * 0.22;
        leaf.scale.setScalar(Math.max(0.45, size));
        leaf.castShadow = true;
        frondGroup.add(leaf);
      }
    }

    // Terminal leaflet tip
    curve.getPointAt(0.98, pt);
    const tip = new THREE.Mesh(leafletGeo, tipMat);
    tip.position.copy(pt);
    tip.rotation.x = -0.35;
    tip.scale.setScalar(0.55);
    frondGroup.add(tip);

    root.add(frondGroup);
    swayParts.push(frondGroup);
  }

  // Two coiled fiddleheads emerging from center
  for (let f = 0; f < 2; f++) {
    const fGroup = new THREE.Group();
    fGroup.rotation.y = f * 2.4 + rand();
    const fc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.04, 0),
      new THREE.Vector3(0, 0.26, -0.05),
      new THREE.Vector3(0, 0.42, -0.01),
      new THREE.Vector3(0, 0.4, 0.05),
      new THREE.Vector3(0, 0.34, 0.03),
    ]);
    const fGeo = new THREE.TubeGeometry(fc, 14, 0.018, 6, false);
    const fMesh = new THREE.Mesh(fGeo, tipMat);
    fGroup.add(fMesh);
    root.add(fGroup);
    disposables.push(fGeo);
    swayParts.push(fGroup);
  }

  return root;
}

function buildMoss(
  item: PlantItem,
  rand: () => number,
  textures: TerrariumTexturePack,
  disposables: Array<{ dispose: () => void }>,
  swayParts: THREE.Object3D[]
): THREE.Group {
  const root = new THREE.Group();
  const mossMat = new THREE.MeshStandardMaterial({
    color: item.color,
    bumpMap: textures.mossBump,
    bumpScale: 0.045,
    roughness: 0.96,
    metalness: 0,
  });
  const altColor = new THREE.Color(item.color).offsetHSL(0.02, 0.05, 0.08);
  const mossLightMat = new THREE.MeshStandardMaterial({
    color: altColor,
    bumpMap: textures.mossBump,
    bumpScale: 0.04,
    roughness: 0.94,
    metalness: 0,
  });
  const stalkMat = new THREE.MeshStandardMaterial({
    color: '#9c7844',
    roughness: 0.72,
    metalness: 0,
  });
  const sporeMat = new THREE.MeshStandardMaterial({
    color: item.accentColor,
    roughness: 0.42,
    metalness: 0.12,
  });
  const moundGeo = new THREE.SphereGeometry(0.32, 14, 10);
  const capGeo = new THREE.SphereGeometry(0.026, 8, 6);
  disposables.push(mossMat, mossLightMat, stalkMat, sporeMat, moundGeo, capGeo);

  const lobeCount = Math.max(4, Math.round(6 * item.density));
  for (let i = 0; i < lobeCount; i++) {
    const ang = (i / lobeCount) * Math.PI * 2 + rand() * 0.4;
    const dist = i === 0 ? 0 : 0.18 + rand() * 0.28;
    const sx = 0.85 + rand() * 0.65;
    const sy = 0.34 + rand() * 0.26;
    const sz = 0.85 + rand() * 0.65;
    const lobe = new THREE.Mesh(moundGeo, i % 2 === 0 ? mossMat : mossLightMat);
    lobe.position.set(Math.cos(ang) * dist, 0.02 + sy * 0.1, Math.sin(ang) * dist);
    lobe.scale.set(sx, sy, sz);
    lobe.castShadow = true;
    lobe.receiveShadow = true;
    root.add(lobe);
  }

  // Delicate upright sporophyte stalks with bronze capsules
  const stalkCount = Math.max(3, Math.round(7 * item.density));
  for (let s = 0; s < stalkCount; s++) {
    const sg = new THREE.Group();
    const ang = rand() * Math.PI * 2;
    const d = rand() * 0.34;
    const h = 0.2 + rand() * 0.18;
    sg.position.set(Math.cos(ang) * d, 0.12, Math.sin(ang) * d);
    const sc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3((rand() - 0.5) * 0.06, h * 0.6, (rand() - 0.5) * 0.06),
      new THREE.Vector3((rand() - 0.5) * 0.1, h, (rand() - 0.5) * 0.1),
    ]);
    const stGeo = new THREE.TubeGeometry(sc, 6, 0.008, 4, false);
    const stMesh = new THREE.Mesh(stGeo, stalkMat);
    sg.add(stMesh);
    const tip = sc.getPointAt(1);
    const cap = new THREE.Mesh(capGeo, sporeMat);
    cap.position.copy(tip);
    cap.scale.set(0.85, 1.4, 0.85);
    sg.add(cap);
    root.add(sg);
    disposables.push(stGeo);
    swayParts.push(sg);
  }

  return root;
}

function buildSucculent(
  item: PlantItem,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const root = new THREE.Group();
  const baseCol = new THREE.Color(item.color);
  const tipCol = new THREE.Color(item.accentColor);

  const petalMatCache: THREE.MeshStandardMaterial[] = [];
  for (let t = 0; t < 4; t++) {
    const blended = baseCol.clone().lerp(tipCol, t * 0.22);
    const m = new THREE.MeshStandardMaterial({
      color: blended,
      roughness: 0.42,
      metalness: 0.04,
    });
    petalMatCache.push(m);
    disposables.push(m);
  }

  // Thick spoon-shaped beveled succulent leaf
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.14, 0.1, 0.18, 0.3);
  shape.quadraticCurveTo(0.15, 0.46, 0, 0.52);
  shape.quadraticCurveTo(-0.15, 0.46, -0.18, 0.3);
  shape.quadraticCurveTo(-0.14, 0.1, 0, 0);
  const petalGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 8,
  });
  petalGeo.translate(0, 0, -0.028);
  petalGeo.rotateX(-Math.PI / 2);

  // Subtle upward cup curve
  const pos = petalGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const z = -pos.getZ(i);
    pos.setY(i, pos.getY(i) + z * z * 0.36);
  }
  pos.needsUpdate = true;
  petalGeo.computeVertexNormals();
  disposables.push(petalGeo);

  // Short woody stem collar
  const stemGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.12, 12);
  const stemMat = new THREE.MeshStandardMaterial({ color: '#6b5c49', roughness: 0.88 });
  const stem = new THREE.Mesh(stemGeo, stemMat);
  stem.position.y = 0.05;
  root.add(stem);
  disposables.push(stemGeo, stemMat);

  // Fibonacci golden-angle phyllotaxis spiral
  const count = Math.max(16, Math.round(28 * item.density));
  const goldenAngle = 2.39996323;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1); // 0 = inner tight bud, 1 = outer open whorl
    const ang = i * goldenAngle;
    const tilt = THREE.MathUtils.lerp(1.22, 0.18, Math.pow(t, 0.85));
    const scale = THREE.MathUtils.lerp(0.32, 1.05, Math.pow(t, 0.72));
    const matIdx = Math.min(3, Math.floor((1 - t * 0.65) * 3.5));

    const leaf = new THREE.Mesh(petalGeo, petalMatCache[matIdx]);
    leaf.position.set(
      Math.sin(ang) * (0.04 + t * 0.08),
      0.11 - t * 0.03,
      Math.cos(ang) * (0.04 + t * 0.08)
    );
    leaf.rotation.order = 'YXZ';
    leaf.rotation.y = ang + Math.PI;
    leaf.rotation.x = -tilt;
    leaf.scale.set(scale * 0.96, scale * 0.92, scale * 1.05);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    root.add(leaf);
  }

  return root;
}

function buildBonsai(
  item: PlantItem,
  rand: () => number,
  textures: TerrariumTexturePack,
  disposables: Array<{ dispose: () => void }>,
  swayParts: THREE.Object3D[]
): THREE.Group {
  const root = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({
    color: item.accentColor,
    map: textures.barkMap,
    bumpMap: textures.barkBump,
    bumpScale: 0.04,
    roughness: 0.88,
    metalness: 0.02,
  });
  const leafMainMat = new THREE.MeshStandardMaterial({
    color: item.color,
    roughness: 0.68,
    metalness: 0.02,
  });
  const leafLightMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(item.color).offsetHSL(0.025, 0.04, 0.1),
    roughness: 0.64,
    metalness: 0.02,
  });
  const padGeo = new THREE.DodecahedronGeometry(0.28, 1);
  disposables.push(barkMat, leafMainMat, leafLightMat, padGeo);

  // Exposed surface root flare (nebari)
  for (let r = 0; r < 4; r++) {
    const ang = (r / 4) * Math.PI * 2 + rand() * 0.5;
    const rc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.24, 0),
      new THREE.Vector3(Math.cos(ang) * 0.22, 0.08, Math.sin(ang) * 0.22),
      new THREE.Vector3(Math.cos(ang) * 0.42, 0.01, Math.sin(ang) * 0.42),
    ]);
    const rGeo = new THREE.TubeGeometry(rc, 10, 0.052, 7, false);
    const rMesh = new THREE.Mesh(rGeo, barkMat);
    rMesh.castShadow = true;
    root.add(rMesh);
    disposables.push(rGeo);
  }

  // Windswept S-curve gnarled trunk
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.0, 0),
    new THREE.Vector3(0.16, 0.48, -0.06),
    new THREE.Vector3(-0.22, 1.02, 0.1),
    new THREE.Vector3(0.08, 1.56, -0.05),
    new THREE.Vector3(0.22, 1.98, 0.08),
  ]);
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, 24, 0.125, 9, false);
  const tPos = trunkGeo.attributes.position as THREE.BufferAttribute;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i < tPos.count; i++) {
    const ring = Math.floor(i / 10);
    const t = ring / 24;
    const taper = THREE.MathUtils.lerp(1.25, 0.42, Math.pow(t, 0.85));
    trunkCurve.getPointAt(Math.min(1, t), center);
    v.fromBufferAttribute(tPos, i).sub(center).multiplyScalar(taper).add(center);
    tPos.setXYZ(i, v.x, v.y, v.z);
  }
  tPos.needsUpdate = true;
  trunkGeo.computeVertexNormals();
  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  root.add(trunk);
  disposables.push(trunkGeo);

  // Sculpted foliage cloud pads on secondary branches
  const branchSpecs = [
    { startT: 0.45, end: new THREE.Vector3(-0.78, 1.38, 0.34), radius: 0.95 },
    { startT: 0.62, end: new THREE.Vector3(0.76, 1.58, -0.28), radius: 0.9 },
    { startT: 0.78, end: new THREE.Vector3(-0.34, 1.88, -0.45), radius: 0.82 },
    { startT: 0.96, end: new THREE.Vector3(0.24, 2.22, 0.12), radius: 1.05 },
  ];

  const puffsPerPad = Math.max(4, Math.round(6 * item.density));
  for (let b = 0; b < branchSpecs.length; b++) {
    const spec = branchSpecs[b];
    const startPt = trunkCurve.getPointAt(spec.startT);
    const mid = startPt.clone().lerp(spec.end, 0.5);
    mid.y += 0.12;
    const bCurve = new THREE.CatmullRomCurve3([startPt, mid, spec.end]);
    const bGeo = new THREE.TubeGeometry(bCurve, 10, 0.048, 6, false);
    const branch = new THREE.Mesh(bGeo, barkMat);
    branch.castShadow = true;
    root.add(branch);
    disposables.push(bGeo);

    const padGroup = new THREE.Group();
    padGroup.position.copy(spec.end);
    for (let p = 0; p < puffsPerPad; p++) {
      const ang = (p / puffsPerPad) * Math.PI * 2 + rand() * 0.4;
      const dist = p === 0 ? 0 : 0.16 + rand() * 0.24;
      const puff = new THREE.Mesh(padGeo, p % 2 === 0 ? leafMainMat : leafLightMat);
      puff.position.set(
        Math.cos(ang) * dist * spec.radius,
        (p === 0 ? 0.08 : 0) + (rand() - 0.5) * 0.09,
        Math.sin(ang) * dist * spec.radius
      );
      puff.scale.set(
        (0.95 + rand() * 0.4) * spec.radius,
        0.5 + rand() * 0.22,
        (0.95 + rand() * 0.4) * spec.radius
      );
      puff.rotation.y = rand() * Math.PI;
      puff.castShadow = true;
      puff.receiveShadow = true;
      padGroup.add(puff);
    }
    root.add(padGroup);
    swayParts.push(padGroup);
  }

  return root;
}

function buildMushroomCluster(
  item: PlantItem,
  rand: () => number,
  disposables: Array<{ dispose: () => void }>,
  glowMaterials: THREE.MeshStandardMaterial[]
): THREE.Group {
  const root = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({
    color: '#ede2cb',
    roughness: 0.78,
    metalness: 0,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: item.color,
    roughness: 0.42,
    metalness: 0.02,
    emissive: item.accentColor,
    emissiveIntensity: 0.0,
  });
  const gillMat = new THREE.MeshStandardMaterial({
    color: '#d9c7a7',
    roughness: 0.85,
    emissive: item.accentColor,
    emissiveIntensity: 0.0,
  });
  const spotMat = new THREE.MeshStandardMaterial({
    color: item.accentColor,
    roughness: 0.5,
    emissive: item.accentColor,
    emissiveIntensity: 0.0,
  });
  glowMaterials.push(capMat, gillMat, spotMat);

  const capProfile = [
    new THREE.Vector2(0, 0.16),
    new THREE.Vector2(0.08, 0.15),
    new THREE.Vector2(0.18, 0.11),
    new THREE.Vector2(0.24, 0.03),
    new THREE.Vector2(0.25, -0.02),
    new THREE.Vector2(0.06, -0.01),
    new THREE.Vector2(0, 0.0),
  ];
  const capGeo = new THREE.LatheGeometry(capProfile, 20);
  const gillGeo = new THREE.CircleGeometry(0.23, 18);
  gillGeo.rotateX(Math.PI / 2);
  const spotGeo = new THREE.SphereGeometry(0.028, 7, 5);
  disposables.push(stemMat, capMat, gillMat, spotMat, capGeo, gillGeo, spotGeo);

  const count = Math.max(3, Math.round(5 * item.density));
  for (let i = 0; i < count; i++) {
    const isHero = i === 0;
    const ang = isHero ? 0 : (i / (count - 1)) * Math.PI * 2 + rand() * 0.4;
    const dist = isHero ? 0 : 0.16 + rand() * 0.22;
    const h = isHero ? 0.62 : 0.26 + rand() * 0.28;
    const sc = isHero ? 1.15 : 0.52 + rand() * 0.45;
    const leanX = (rand() - 0.5) * 0.14;
    const leanZ = (rand() - 0.5) * 0.14;

    const mush = new THREE.Group();
    mush.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);

    const stCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(leanX * 0.5, h * 0.55, leanZ * 0.5),
      new THREE.Vector3(leanX, h, leanZ),
    ]);
    const stGeo = new THREE.TubeGeometry(stCurve, 10, 0.045 * sc, 10, false);
    const stMesh = new THREE.Mesh(stGeo, stemMat);
    stMesh.castShadow = true;
    mush.add(stMesh);
    disposables.push(stGeo);

    // Subtle fluted ring collar below cap
    const collarGeo = new THREE.TorusGeometry(0.056 * sc, 0.015 * sc, 6, 12);
    collarGeo.rotateX(Math.PI / 2);
    const collarPt = stCurve.getPointAt(0.7);
    const collar = new THREE.Mesh(collarGeo, gillMat);
    collar.position.copy(collarPt);
    mush.add(collar);
    disposables.push(collarGeo);

    // Cap assembly
    const capGroup = new THREE.Group();
    capGroup.position.set(leanX, h - 0.02, leanZ);
    capGroup.rotation.set(leanZ * 1.1, rand() * Math.PI, -leanX * 1.1);
    capGroup.scale.setScalar(sc);

    const cap = new THREE.Mesh(capGeo, capMat);
    cap.castShadow = true;
    capGroup.add(cap);

    const gill = new THREE.Mesh(gillGeo, gillMat);
    gill.position.y = -0.015;
    capGroup.add(gill);

    // Painted cap spots
    for (let sp = 0; sp < 5; sp++) {
      const sa = (sp / 5) * Math.PI * 2 + rand() * 0.5;
      const sr = 0.08 + rand() * 0.1;
      const spot = new THREE.Mesh(spotGeo, spotMat);
      spot.position.set(Math.cos(sa) * sr, 0.14 - sr * sr * 2.2, Math.sin(sa) * sr);
      spot.scale.set(1, 0.4, 1);
      capGroup.add(spot);
    }

    mush.add(capGroup);
    root.add(mush);
  }

  return root;
}

function buildBromeliad(
  item: PlantItem,
  rand: () => number,
  disposables: Array<{ dispose: () => void }>,
  swayParts: THREE.Object3D[]
): THREE.Group {
  const root = new THREE.Group();
  const leafMat = new THREE.MeshStandardMaterial({
    color: item.color,
    roughness: 0.46,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const bractMat = new THREE.MeshStandardMaterial({
    color: item.accentColor,
    roughness: 0.42,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const strapGeo = createLeafBladeGeo(0.86, 0.24, 0.22);
  const bractGeo = createLeafBladeGeo(0.32, 0.13, 0.06);
  disposables.push(leafMat, bractMat, strapGeo, bractGeo);

  const leafCount = Math.max(8, Math.round(12 * item.density));
  for (let i = 0; i < leafCount; i++) {
    const tier = i / leafCount;
    const lg = new THREE.Group();
    lg.rotation.y = i * 2.3999 + rand() * 0.18;
    const leaf = new THREE.Mesh(strapGeo, leafMat);
    leaf.position.y = 0.05;
    leaf.rotation.x = THREE.MathUtils.lerp(0.62, 0.18, tier);
    const sc = THREE.MathUtils.lerp(0.75, 1.15, tier);
    leaf.scale.set(sc, sc, sc);
    leaf.castShadow = true;
    lg.add(leaf);
    root.add(lg);
    swayParts.push(lg);
  }

  // Central sculpted layered bract flower spike
  const spikeGroup = new THREE.Group();
  const stemGeo = new THREE.CylinderGeometry(0.04, 0.06, 0.48, 10);
  const stem = new THREE.Mesh(stemGeo, leafMat);
  stem.position.y = 0.24;
  spikeGroup.add(stem);
  disposables.push(stemGeo);

  for (let b = 0; b < 11; b++) {
    const t = b / 10;
    const bract = new THREE.Mesh(bractGeo, bractMat);
    bract.position.y = 0.34 + t * 0.38;
    bract.rotation.y = b * 2.1;
    bract.rotation.x = THREE.MathUtils.lerp(0.72, 1.25, t);
    bract.scale.setScalar(THREE.MathUtils.lerp(1.1, 0.55, t));
    bract.castShadow = true;
    spikeGroup.add(bract);
  }
  root.add(spikeGroup);
  swayParts.push(spikeGroup);

  return root;
}

export function buildPlant(item: PlantItem, textures: TerrariumTexturePack): BuiltPlant {
  const seed = hashId(item.id);
  const rand = seededRand(seed);
  const disposables: Array<{ dispose: () => void }> = [];
  const swayParts: THREE.Object3D[] = [];
  const glowMaterials: THREE.MeshStandardMaterial[] = [];

  let content: THREE.Group;
  switch (item.species) {
    case 'fern':
      content = buildFern(item, rand, disposables, swayParts);
      break;
    case 'moss':
      content = buildMoss(item, rand, textures, disposables, swayParts);
      break;
    case 'succulent':
      content = buildSucculent(item, disposables);
      break;
    case 'bonsai':
      content = buildBonsai(item, rand, textures, disposables, swayParts);
      break;
    case 'mushroom':
      content = buildMushroomCluster(item, rand, disposables, glowMaterials);
      break;
    case 'bromeliad':
      content = buildBromeliad(item, rand, disposables, swayParts);
      break;
  }

  const group = new THREE.Group();
  group.name = `plant-${item.id}`;
  group.userData = { entityKind: 'plant', entityId: item.id };
  group.add(content);
  group.scale.setScalar(item.scale);
  group.rotation.y = item.rotation;

  // Enable raycasting on invisible hitbox so selecting thin ferns feels effortless
  const hitGeo = new THREE.CylinderGeometry(0.45, 0.52, 0.9, 10);
  hitGeo.translate(0, 0.45, 0);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitProxy = new THREE.Mesh(hitGeo, hitMat);
  hitProxy.userData = { entityKind: 'plant', entityId: item.id };
  hitProxy.layers.enable(2); // Raycast layer 2 for entity selection
  group.add(hitProxy);
  disposables.push(hitGeo, hitMat);

  return {
    group,
    swayParts,
    glowMaterials,
    seed: (seed % 1000) / 1000,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
