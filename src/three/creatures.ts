import * as THREE from 'three';
import type { CreatureItem, SubstrateTheme } from '../types/terrarium';
import { getTerrainHeight, getTerrainRadius, isPointInPond } from './terrain';
import type { VesselShape } from '../types/terrarium';

export interface AnimatedCreature {
  id: string;
  item: CreatureItem;
  group: THREE.Group;
  x: number;
  z: number;
  y: number;
  heading: number;
  targetX: number;
  targetZ: number;
  waitTimer: number;
  phase: number;
  // Frog jump state
  isJumping: boolean;
  jumpT: number;
  jumpStartX: number;
  jumpStartZ: number;
  jumpStartY: number;
  jumpEndX: number;
  jumpEndZ: number;
  jumpEndY: number;
  // Butterfly state
  flyAngle: number;
  flyRadius: number;
  flyHeight: number;
  flySpeed: number;
  // Update & cleanup
  update: (
    dt: number,
    elapsed: number,
    vessel: VesselShape,
    hasPond: boolean,
    substrate: SubstrateTheme
  ) => void;
  dispose: () => void;
}

function createButterflyWingTexture(mainColor: string, accentColor: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createRadialGradient(40, 128, 12, 120, 128, 180);
  grad.addColorStop(0, mainColor);
  grad.addColorStop(0.72, mainColor);
  grad.addColorStop(1, accentColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Elegant border band
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 28;
  ctx.strokeRect(0, 0, 256, 256);

  // Delicate veins
  ctx.strokeStyle = 'rgba(15, 20, 18, 0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.quadraticCurveTo(100, 30 + i * 38, 256, 16 + i * 44);
    ctx.stroke();
  }

  // Luminous pale margin spots
  ctx.fillStyle = 'rgba(255, 252, 240, 0.85)';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(232, 36 + i * 46, 7.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function pickGroundTarget(
  vessel: VesselShape,
  hasPond: boolean,
  maxRatio = 0.72
): { x: number; z: number } {
  const rMax = getTerrainRadius(vessel) * maxRatio;
  for (let i = 0; i < 20; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * rMax;
    const tx = Math.cos(a) * r;
    const tz = Math.sin(a) * r;
    if (!isPointInPond(tx, tz, hasPond)) return { x: tx, z: tz };
  }
  return { x: -0.6, z: 0.4 };
}

function angleDiff(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function buildFrogCreature(item: CreatureItem): AnimatedCreature {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);
  const disposables: Array<{ dispose: () => void }> = [];

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: item.color,
    roughness: 0.28,
    metalness: 0.0,
    clearcoat: 0.75,
    clearcoatRoughness: 0.18,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: item.accentColor,
    roughness: 0.48,
    metalness: 0.0,
  });
  const eyeIrisMat = new THREE.MeshPhysicalMaterial({
    color: '#e6b842',
    roughness: 0.12,
    clearcoat: 1.0,
  });
  const pupilMat = new THREE.MeshStandardMaterial({ color: '#111412', roughness: 0.15 });
  disposables.push(skinMat, bellyMat, eyeIrisMat, pupilMat);

  // Main arched body
  const bodyGeo = new THREE.SphereGeometry(0.16, 16, 12);
  const body = new THREE.Mesh(bodyGeo, skinMat);
  body.scale.set(0.95, 0.72, 1.28);
  body.position.set(0, 0.13, -0.02);
  body.rotation.x = 0.24;
  body.castShadow = true;
  bodyRoot.add(body);

  // Warm cream/gold throat vocal sac (pulses while breathing)
  const throatGeo = new THREE.SphereGeometry(0.095, 12, 10);
  const throat = new THREE.Mesh(throatGeo, bellyMat);
  throat.scale.set(1.05, 0.75, 1.15);
  throat.position.set(0, 0.11, 0.12);
  bodyRoot.add(throat);

  // Tapered frog head
  const headGeo = new THREE.SphereGeometry(0.125, 14, 12);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.scale.set(1.12, 0.65, 1.02);
  head.position.set(0, 0.18, 0.14);
  head.castShadow = true;
  bodyRoot.add(head);

  // Bulging glossy golden eyes
  const eyeGeo = new THREE.SphereGeometry(0.048, 12, 10);
  const pupilGeo = new THREE.SphereGeometry(0.026, 8, 8);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeIrisMat);
    eye.position.set(side * 0.082, 0.24, 0.18);
    bodyRoot.add(eye);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(side * 0.098, 0.245, 0.212);
    pupil.scale.set(0.8, 0.65, 0.5);
    bodyRoot.add(pupil);
  }

  // Folded muscular hind legs
  const hindLegs: THREE.Group[] = [];
  const thighGeo = new THREE.CapsuleGeometry(0.052, 0.14, 6, 8);
  const shinGeo = new THREE.CapsuleGeometry(0.032, 0.14, 5, 8);
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.12, 0.09, -0.1);
    const thigh = new THREE.Mesh(thighGeo, skinMat);
    thigh.rotation.x = Math.PI * 0.38;
    thigh.rotation.z = side * -0.45;
    thigh.position.set(side * 0.04, 0.02, -0.02);
    thigh.castShadow = true;
    leg.add(thigh);

    const shin = new THREE.Mesh(shinGeo, bellyMat);
    shin.rotation.x = Math.PI * 0.5;
    shin.position.set(side * 0.06, -0.04, 0.03);
    leg.add(shin);

    bodyRoot.add(leg);
    hindLegs.push(leg);
  }

  // Splayed front forelegs
  const armGeo = new THREE.CapsuleGeometry(0.028, 0.11, 5, 8);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, skinMat);
    arm.position.set(side * 0.12, 0.075, 0.11);
    arm.rotation.x = -0.35;
    arm.rotation.z = side * 0.35;
    arm.castShadow = true;
    bodyRoot.add(arm);
  }

  disposables.push(bodyGeo, throatGeo, headGeo, eyeGeo, pupilGeo, thighGeo, shinGeo, armGeo);

  const creature: AnimatedCreature = {
    id: item.id,
    item,
    group,
    x: item.x,
    z: item.z,
    y: 1.1,
    heading: Math.random() * Math.PI * 2,
    targetX: item.x,
    targetZ: item.z,
    waitTimer: 1.2 + Math.random() * 2.4,
    phase: Math.random() * Math.PI * 2,
    isJumping: false,
    jumpT: 0,
    jumpStartX: item.x,
    jumpStartZ: item.z,
    jumpStartY: 1.1,
    jumpEndX: item.x,
    jumpEndZ: item.z,
    jumpEndY: 1.1,
    flyAngle: 0,
    flyRadius: 0,
    flyHeight: 0,
    flySpeed: 0,
    update(dt, elapsed, vessel, hasPond, substrate) {
      const spd = item.speed;
      // Throat breathing pulse
      const breath = 1 + Math.sin(elapsed * 3.8 + creature.phase) * 0.18;
      throat.scale.set(1.05, 0.72 * breath, 1.12 * breath);

      if (creature.isJumping) {
        creature.jumpT += dt * (1.75 * spd);
        const t = Math.min(1, creature.jumpT);
        creature.x = THREE.MathUtils.lerp(creature.jumpStartX, creature.jumpEndX, t);
        creature.z = THREE.MathUtils.lerp(creature.jumpStartZ, creature.jumpEndZ, t);
        const arc = Math.sin(t * Math.PI) * 0.56;
        creature.y = THREE.MathUtils.lerp(creature.jumpStartY, creature.jumpEndY, t) + arc;

        // Stretch body and extend hind legs mid-hop
        bodyRoot.rotation.x = Math.cos(t * Math.PI) * -0.45;
        const kick = Math.sin(t * Math.PI) * 0.85;
        hindLegs[0].rotation.x = -kick;
        hindLegs[1].rotation.x = -kick;

        if (t >= 1) {
          creature.isJumping = false;
          creature.waitTimer = (2.0 + Math.random() * 3.2) / spd;
          bodyRoot.rotation.x = 0;
          hindLegs[0].rotation.x = 0;
          hindLegs[1].rotation.x = 0;
        }
      } else {
        creature.y = getTerrainHeight(creature.x, creature.z, hasPond, substrate);
        bodyRoot.rotation.x = 0;
        creature.waitTimer -= dt;
        if (creature.waitTimer <= 0) {
          const tgt = pickGroundTarget(vessel, hasPond, 0.68);
          creature.jumpStartX = creature.x;
          creature.jumpStartZ = creature.z;
          creature.jumpStartY = creature.y;
          // Limit jump distance to natural hop size
          const dx = tgt.x - creature.x;
          const dz = tgt.z - creature.z;
          const dist = Math.hypot(dx, dz);
          const step = Math.min(dist, 0.85 + Math.random() * 0.55);
          creature.jumpEndX = creature.x + (dist > 0.01 ? (dx / dist) * step : 0.4);
          creature.jumpEndZ = creature.z + (dist > 0.01 ? (dz / dist) * step : 0.2);
          creature.jumpEndY = getTerrainHeight(
            creature.jumpEndX,
            creature.jumpEndZ,
            hasPond,
            substrate
          );
          creature.heading = Math.atan2(
            creature.jumpEndX - creature.x,
            creature.jumpEndZ - creature.z
          );
          creature.isJumping = true;
          creature.jumpT = 0;
        }
      }

      group.position.set(creature.x, creature.y, creature.z);
      group.rotation.y = creature.heading;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };

  return creature;
}

function buildBeetleCreature(item: CreatureItem): AnimatedCreature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const disposables: Array<{ dispose: () => void }> = [];

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: item.color,
    roughness: 0.16,
    metalness: 0.78,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    iridescence: 0.85,
    iridescenceIOR: 1.35,
  });
  const thoraxMat = new THREE.MeshPhysicalMaterial({
    color: item.accentColor,
    roughness: 0.22,
    metalness: 0.82,
    clearcoat: 0.9,
  });
  const legMat = new THREE.MeshStandardMaterial({
    color: '#1b1e1c',
    roughness: 0.45,
    metalness: 0.4,
  });
  disposables.push(shellMat, thoraxMat, legMat);

  // Wing case abdomen (elytra)
  const elytraGeo = new THREE.SphereGeometry(0.115, 16, 12);
  const elytra = new THREE.Mesh(elytraGeo, shellMat);
  elytra.scale.set(0.95, 0.65, 1.38);
  elytra.position.set(0, 0.095, -0.055);
  elytra.castShadow = true;
  body.add(elytra);

  // Pronotum thorax shield
  const thoraxGeo = new THREE.SphereGeometry(0.085, 12, 10);
  const thorax = new THREE.Mesh(thoraxGeo, thoraxMat);
  thorax.scale.set(1.05, 0.68, 0.95);
  thorax.position.set(0, 0.09, 0.095);
  thorax.castShadow = true;
  body.add(thorax);

  // Head + sweeping curved beetle horn
  const headGeo = new THREE.SphereGeometry(0.05, 10, 8);
  const head = new THREE.Mesh(headGeo, legMat);
  head.position.set(0, 0.075, 0.16);
  body.add(head);

  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.08, 0.16),
    new THREE.Vector3(0, 0.1, 0.25),
    new THREE.Vector3(0, 0.18, 0.28),
  ]);
  const hornGeo = new THREE.TubeGeometry(hornCurve, 10, 0.012, 6, false);
  const horn = new THREE.Mesh(hornGeo, thoraxMat);
  horn.castShadow = true;
  body.add(horn);

  // 6 articulated legs in tripod gait
  const legs: THREE.Group[] = [];
  const legGeo = new THREE.CapsuleGeometry(0.01, 0.09, 4, 6);
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1]) {
      const lg = new THREE.Group();
      lg.position.set(side * 0.08, 0.07, -0.08 + i * 0.085);
      const seg = new THREE.Mesh(legGeo, legMat);
      seg.rotation.z = side * 1.1;
      seg.position.set(side * 0.045, -0.025, 0);
      lg.add(seg);
      body.add(lg);
      legs.push(lg);
    }
  }

  disposables.push(elytraGeo, thoraxGeo, headGeo, hornGeo, legGeo);

  const creature: AnimatedCreature = {
    id: item.id,
    item,
    group,
    x: item.x,
    z: item.z,
    y: 1.1,
    heading: Math.random() * Math.PI * 2,
    targetX: item.x + 0.6,
    targetZ: item.z - 0.5,
    waitTimer: 0,
    phase: Math.random() * Math.PI * 2,
    isJumping: false,
    jumpT: 0,
    jumpStartX: 0,
    jumpStartZ: 0,
    jumpStartY: 0,
    jumpEndX: 0,
    jumpEndZ: 0,
    jumpEndY: 0,
    flyAngle: 0,
    flyRadius: 0,
    flyHeight: 0,
    flySpeed: 0,
    update(dt, elapsed, vessel, hasPond, substrate) {
      const dx = creature.targetX - creature.x;
      const dz = creature.targetZ - creature.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.14) {
        const next = pickGroundTarget(vessel, hasPond, 0.72);
        creature.targetX = next.x;
        creature.targetZ = next.z;
        creature.waitTimer = 0.5 + Math.random() * 1.4;
      }

      if (creature.waitTimer > 0) {
        creature.waitTimer -= dt;
      } else {
        const desiredHeading = Math.atan2(dx, dz);
        creature.heading += angleDiff(creature.heading, desiredHeading) * Math.min(1, dt * 4.5);
        const speed = 0.34 * item.speed;
        creature.x += Math.sin(creature.heading) * speed * dt;
        creature.z += Math.cos(creature.heading) * speed * dt;

        // Tripod walking animation
        const gait = elapsed * 14 * item.speed + creature.phase;
        legs.forEach((lg, idx) => {
          const swing = idx % 2 === 0 ? Math.sin(gait + idx) : -Math.sin(gait + idx);
          lg.rotation.y = swing * 0.36;
        });
      }

      creature.y = getTerrainHeight(creature.x, creature.z, hasPond, substrate);
      group.position.set(creature.x, creature.y, creature.z);
      group.rotation.y = creature.heading;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };

  return creature;
}

function buildSnailCreature(item: CreatureItem): AnimatedCreature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const disposables: Array<{ dispose: () => void }> = [];

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: item.color,
    roughness: 0.28,
    metalness: 0.05,
    clearcoat: 0.65,
    clearcoatRoughness: 0.22,
  });
  const footMat = new THREE.MeshStandardMaterial({
    color: item.accentColor,
    roughness: 0.62,
    metalness: 0.0,
  });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1b1b18', roughness: 0.2 });
  disposables.push(shellMat, footMat, eyeMat);

  // Soft undulating foot/mantle
  const footGeo = new THREE.CapsuleGeometry(0.052, 0.28, 6, 10);
  footGeo.rotateX(Math.PI / 2);
  const foot = new THREE.Mesh(footGeo, footMat);
  foot.scale.set(0.95, 0.56, 1.0);
  foot.position.set(0, 0.032, 0);
  foot.castShadow = true;
  body.add(foot);

  // Helical coiled spiral shell
  const shellGroup = new THREE.Group();
  shellGroup.position.set(0, 0.13, -0.05);
  const coils: THREE.Mesh[] = [];
  const baseGeo = new THREE.TorusGeometry(0.075, 0.048, 12, 24);
  const mainCoil = new THREE.Mesh(baseGeo, shellMat);
  mainCoil.rotation.y = Math.PI / 2;
  mainCoil.castShadow = true;
  shellGroup.add(mainCoil);
  coils.push(mainCoil);

  const innerGeo = new THREE.SphereGeometry(0.075, 14, 12);
  const inner = new THREE.Mesh(innerGeo, shellMat);
  inner.scale.set(0.95, 0.92, 0.92);
  shellGroup.add(inner);

  const lipGeo = new THREE.TorusGeometry(0.055, 0.015, 8, 16);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, footMat);
  lip.position.set(0.045, -0.03, 0.02);
  shellGroup.add(lip);

  body.add(shellGroup);

  // Upper swaying eye-stalks
  const stalks: THREE.Group[] = [];
  const stalkGeo = new THREE.CylinderGeometry(0.008, 0.011, 0.13, 6);
  stalkGeo.translate(0, 0.065, 0);
  const eyeGeo = new THREE.SphereGeometry(0.014, 8, 6);
  for (const side of [-1, 1]) {
    const sg = new THREE.Group();
    sg.position.set(side * 0.028, 0.052, 0.14);
    sg.rotation.x = 0.55;
    sg.rotation.z = side * -0.28;
    sg.add(new THREE.Mesh(stalkGeo, footMat));
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.y = 0.13;
    sg.add(eye);
    body.add(sg);
    stalks.push(sg);
  }

  disposables.push(footGeo, baseGeo, innerGeo, lipGeo, stalkGeo, eyeGeo);

  const creature: AnimatedCreature = {
    id: item.id,
    item,
    group,
    x: item.x,
    z: item.z,
    y: 1.1,
    heading: Math.random() * Math.PI * 2,
    targetX: item.x - 0.5,
    targetZ: item.z + 0.4,
    waitTimer: 0,
    phase: Math.random() * Math.PI * 2,
    isJumping: false,
    jumpT: 0,
    jumpStartX: 0,
    jumpStartZ: 0,
    jumpStartY: 0,
    jumpEndX: 0,
    jumpEndZ: 0,
    jumpEndY: 0,
    flyAngle: 0,
    flyRadius: 0,
    flyHeight: 0,
    flySpeed: 0,
    update(dt, elapsed, vessel, hasPond, substrate) {
      const dx = creature.targetX - creature.x;
      const dz = creature.targetZ - creature.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.12) {
        const next = pickGroundTarget(vessel, hasPond, 0.68);
        creature.targetX = next.x;
        creature.targetZ = next.z;
      }
      const desired = Math.atan2(dx, dz);
      creature.heading += angleDiff(creature.heading, desired) * Math.min(1, dt * 1.4);
      const speed = 0.11 * item.speed;
      creature.x += Math.sin(creature.heading) * speed * dt;
      creature.z += Math.cos(creature.heading) * speed * dt;

      // Gentle undulating stride & eye-stalk bobbing
      foot.scale.z = 1.0 + Math.sin(elapsed * 2.5 + creature.phase) * 0.08;
      stalks[0].rotation.x = 0.55 + Math.sin(elapsed * 2.1 + creature.phase) * 0.14;
      stalks[1].rotation.x = 0.55 + Math.cos(elapsed * 2.3 + creature.phase) * 0.14;

      creature.y = getTerrainHeight(creature.x, creature.z, hasPond, substrate);
      group.position.set(creature.x, creature.y, creature.z);
      group.rotation.y = creature.heading;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };

  return creature;
}

function buildButterflyCreature(item: CreatureItem): AnimatedCreature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const disposables: Array<{ dispose: () => void }> = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#1e201f',
    roughness: 0.7,
    metalness: 0.1,
  });
  const wingTex = createButterflyWingTexture(item.color, item.accentColor);
  const wingMat = new THREE.MeshStandardMaterial({
    map: wingTex,
    roughness: 0.42,
    metalness: 0.14,
    side: THREE.DoubleSide,
  });
  disposables.push(bodyMat, wingTex, wingMat);

  // Slender thorax & abdomen
  const abdomenGeo = new THREE.CapsuleGeometry(0.02, 0.16, 4, 8);
  abdomenGeo.rotateX(Math.PI / 2);
  const abdomen = new THREE.Mesh(abdomenGeo, bodyMat);
  body.add(abdomen);

  // Clubbed antennae
  const antCurveL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.012, 0.01, 0.085),
    new THREE.Vector3(-0.045, 0.045, 0.15),
    new THREE.Vector3(-0.068, 0.06, 0.18),
  ]);
  const antCurveR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.012, 0.01, 0.085),
    new THREE.Vector3(0.045, 0.045, 0.15),
    new THREE.Vector3(0.068, 0.06, 0.18),
  ]);
  const antGeoL = new THREE.TubeGeometry(antCurveL, 6, 0.004, 4, false);
  const antGeoR = new THREE.TubeGeometry(antCurveR, 6, 0.004, 4, false);
  body.add(new THREE.Mesh(antGeoL, bodyMat));
  body.add(new THREE.Mesh(antGeoR, bodyMat));

  // Contoured forewing & hindwing shape
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.01);
  wingShape.quadraticCurveTo(0.08, 0.17, 0.24, 0.18);
  wingShape.quadraticCurveTo(0.3, 0.11, 0.23, -0.01);
  wingShape.quadraticCurveTo(0.24, -0.11, 0.14, -0.15);
  wingShape.quadraticCurveTo(0.05, -0.14, 0, -0.03);
  const wingGeo = new THREE.ShapeGeometry(wingShape, 12);
  wingGeo.rotateX(-Math.PI / 2);

  // Normalize UVs cleanly onto [0,1]
  const uvs = wingGeo.attributes.uv as THREE.BufferAttribute;
  const pos = wingGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const u = THREE.MathUtils.clamp(pos.getX(i) / 0.29, 0, 1);
    const v = THREE.MathUtils.clamp((pos.getZ(i) + 0.18) / 0.36, 0, 1);
    uvs.setXY(i, u, v);
  }
  uvs.needsUpdate = true;

  const leftWing = new THREE.Group();
  const rightWing = new THREE.Group();
  const rwMesh = new THREE.Mesh(wingGeo, wingMat);
  const lwMesh = new THREE.Mesh(wingGeo, wingMat);
  lwMesh.scale.x = -1;
  leftWing.add(lwMesh);
  rightWing.add(rwMesh);
  body.add(leftWing, rightWing);

  disposables.push(abdomenGeo, antGeoL, antGeoR, wingGeo);

  const initAngle = Math.atan2(item.z, item.x);
  const creature: AnimatedCreature = {
    id: item.id,
    item,
    group,
    x: item.x,
    z: item.z,
    y: 2.55,
    heading: 0,
    targetX: 0,
    targetZ: 0,
    waitTimer: 0,
    phase: Math.random() * Math.PI * 2,
    isJumping: false,
    jumpT: 0,
    jumpStartX: 0,
    jumpStartZ: 0,
    jumpStartY: 0,
    jumpEndX: 0,
    jumpEndZ: 0,
    jumpEndY: 0,
    flyAngle: initAngle,
    flyRadius: 0.95 + Math.random() * 0.72,
    flyHeight: 2.35 + Math.random() * 0.95,
    flySpeed: 0.55 * item.speed,
    update(dt, elapsed, vessel) {
      const maxR = getTerrainRadius(vessel) * 0.56;
      const r = Math.min(maxR, creature.flyRadius + Math.sin(elapsed * 0.7 + creature.phase) * 0.42);
      creature.flyAngle += creature.flySpeed * dt;
      const nextX = Math.cos(creature.flyAngle) * r;
      const nextZ = Math.sin(creature.flyAngle * 1.15 + creature.phase) * r * 0.85;
      const nextY = creature.flyHeight + Math.sin(elapsed * 2.1 + creature.phase) * 0.34;

      const vx = nextX - creature.x;
      const vz = nextZ - creature.z;
      if (Math.hypot(vx, vz) > 0.0001) {
        creature.heading = Math.atan2(vx, vz);
      }

      creature.x = nextX;
      creature.z = nextZ;
      creature.y = nextY;

      // Graceful flapping wingbeat
      const flap = Math.sin(elapsed * (11.5 * item.speed) + creature.phase) * 0.92;
      leftWing.rotation.z = -flap;
      rightWing.rotation.z = flap;
      body.rotation.x = -0.14 + Math.cos(elapsed * 2.1 + creature.phase) * 0.08;

      group.position.set(creature.x, creature.y, creature.z);
      group.rotation.y = creature.heading;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };

  return creature;
}

export function buildCreature(item: CreatureItem): AnimatedCreature {
  let built: AnimatedCreature;
  switch (item.species) {
    case 'frog':
      built = buildFrogCreature(item);
      break;
    case 'beetle':
      built = buildBeetleCreature(item);
      break;
    case 'snail':
      built = buildSnailCreature(item);
      break;
    case 'butterfly':
      built = buildButterflyCreature(item);
      break;
  }

  built.group.name = `creature-${item.id}`;
  built.group.userData = { entityKind: 'creature', entityId: item.id };
  built.group.scale.setScalar(item.scale);

  // Invisible selection sphere proxy so small moving creatures are easy to tap
  const hitGeo = new THREE.SphereGeometry(0.32, 10, 8);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const proxy = new THREE.Mesh(hitGeo, hitMat);
  proxy.position.y = 0.14;
  proxy.userData = { entityKind: 'creature', entityId: item.id };
  proxy.layers.enable(2);
  built.group.add(proxy);

  const origDispose = built.dispose;
  built.dispose = () => {
    origDispose();
    hitGeo.dispose();
    hitMat.dispose();
  };

  return built;
}
