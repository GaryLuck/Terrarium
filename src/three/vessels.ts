import * as THREE from 'three';
import type { VesselShape } from '../types/terrarium';
import type { TerrariumTexturePack } from './textures';

export interface VesselBuildResult {
  group: THREE.Group;
  glassMeshes: THREE.Mesh[];
  condensationMeshes: THREE.Mesh[];
  setGlassVisible: (visible: boolean) => void;
  setHumidity: (humidity: number) => void;
  dispose: () => void;
}

export function buildVessel(
  shape: VesselShape,
  textures: TerrariumTexturePack,
  isSoftwareGl: boolean
): VesselBuildResult {
  const group = new THREE.Group();
  const glassMeshes: THREE.Mesh[] = [];
  const condensationMeshes: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const walnutMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.025,
    roughness: 0.62,
    metalness: 0.04,
  });

  const brassMat = new THREE.MeshPhysicalMaterial({
    color: '#c9a35d',
    roughness: 0.26,
    metalness: 0.9,
    clearcoat: 0.25,
  });

  const corkMat = new THREE.MeshStandardMaterial({
    color: '#8f6f4c',
    bumpMap: textures.groundBump,
    bumpScale: 0.03,
    roughness: 0.94,
    metalness: 0.0,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#eef8f4',
    roughness: 0.05,
    metalness: 0.04,
    transparent: true,
    opacity: isSoftwareGl ? 0.14 : 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.5,
    reflectivity: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const dewMat = new THREE.MeshStandardMaterial({
    map: textures.dewMap,
    transparent: true,
    opacity: 0.35,
    roughness: 0.12,
    metalness: 0.05,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  disposables.push(walnutMat, brassMat, corkMat, glassMat, dewMat);

  if (shape === 'cloche') {
    // 1. Turned walnut plinth base
    const baseProfile = [
      new THREE.Vector2(0, -0.54),
      new THREE.Vector2(2.75, -0.54),
      new THREE.Vector2(2.92, -0.46),
      new THREE.Vector2(3.04, -0.34),
      new THREE.Vector2(3.08, -0.18),
      new THREE.Vector2(2.98, -0.06),
      new THREE.Vector2(2.98, 0.06),
      new THREE.Vector2(2.78, 0.06),
      new THREE.Vector2(2.76, 0.0),
      new THREE.Vector2(0, 0.0),
    ];
    const baseGeo = new THREE.LatheGeometry(baseProfile, 64);
    const baseMesh = new THREE.Mesh(baseGeo, walnutMat);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);
    disposables.push(baseGeo);

    // 2. Three turned brass feet under pedestal
    const footGeo = new THREE.CylinderGeometry(0.18, 0.13, 0.12, 16);
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const foot = new THREE.Mesh(footGeo, brassMat);
      foot.position.set(Math.cos(ang) * 2.25, -0.58, Math.sin(ang) * 2.25);
      foot.castShadow = true;
      group.add(foot);
    }
    disposables.push(footGeo);

    // 3. Brass rim collar cradling the glass bell
    const collarGeo = new THREE.TorusGeometry(2.89, 0.065, 16, 64);
    collarGeo.rotateX(Math.PI / 2);
    const collar = new THREE.Mesh(collarGeo, brassMat);
    collar.position.y = 0.065;
    collar.castShadow = true;
    group.add(collar);
    disposables.push(collarGeo);

    // 4. Inner cork gasket ring
    const gasketGeo = new THREE.TorusGeometry(2.77, 0.032, 10, 64);
    gasketGeo.rotateX(Math.PI / 2);
    const gasket = new THREE.Mesh(gasketGeo, corkMat);
    gasket.position.y = 0.03;
    group.add(gasket);
    disposables.push(gasketGeo);

    // 5. Blown-glass bell dome (LatheGeometry)
    const domePts = [
      new THREE.Vector2(2.84, 0.06),
      new THREE.Vector2(2.88, 1.4),
      new THREE.Vector2(2.86, 2.75),
      new THREE.Vector2(2.74, 3.45),
      new THREE.Vector2(2.44, 4.08),
      new THREE.Vector2(1.94, 4.62),
      new THREE.Vector2(1.24, 5.02),
      new THREE.Vector2(0.54, 5.21),
      new THREE.Vector2(0.18, 5.26),
    ];
    const domeGeo = new THREE.LatheGeometry(domePts, 56);
    const dome = new THREE.Mesh(domeGeo, glassMat);
    dome.renderOrder = 10;
    group.add(dome);
    glassMeshes.push(dome);
    disposables.push(domeGeo);

    // Dew condensation inner skirt
    const dewPts = domePts.slice(0, 5).map((p) => new THREE.Vector2(p.x - 0.02, p.y));
    const dewGeo = new THREE.LatheGeometry(dewPts, 48);
    const dew = new THREE.Mesh(dewGeo, dewMat);
    dew.renderOrder = 9;
    group.add(dew);
    condensationMeshes.push(dew);
    disposables.push(dewGeo);

    // 6. Antique brass crown finial at the apex
    const finialBaseGeo = new THREE.CylinderGeometry(0.26, 0.32, 0.14, 24);
    const finialBase = new THREE.Mesh(finialBaseGeo, brassMat);
    finialBase.position.y = 5.28;
    finialBase.castShadow = true;
    group.add(finialBase);

    const knobGeo = new THREE.SphereGeometry(0.16, 20, 16);
    const knob = new THREE.Mesh(knobGeo, brassMat);
    knob.position.y = 5.44;
    knob.scale.set(1, 0.9, 1);
    group.add(knob);

    const ringGeo = new THREE.TorusGeometry(0.22, 0.036, 12, 32);
    const ring = new THREE.Mesh(ringGeo, brassMat);
    ring.position.y = 5.72;
    group.add(ring);
    disposables.push(finialBaseGeo, knobGeo, ringGeo);

    // Subtle brass maker plaque on front face of plinth
    const plaqueGeo = new THREE.BoxGeometry(0.76, 0.18, 0.04);
    const plaque = new THREE.Mesh(plaqueGeo, brassMat);
    plaque.position.set(0, -0.26, 3.06);
    group.add(plaque);
    disposables.push(plaqueGeo);
  } else if (shape === 'wardian') {
    // Hexagonal Victorian Wardian glasshouse
    const R = 3.12;
    const wallH = 3.15;
    const roofH = 2.05;

    // 1. Stepped walnut hexagonal plinth
    const baseGeo = new THREE.CylinderGeometry(R * 1.03, R * 1.09, 0.48, 6);
    baseGeo.rotateY(Math.PI / 6);
    const baseMesh = new THREE.Mesh(baseGeo, walnutMat);
    baseMesh.position.y = -0.24;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);
    disposables.push(baseGeo);

    const brassRimGeo = new THREE.CylinderGeometry(R * 1.01, R * 1.02, 0.12, 6);
    brassRimGeo.rotateY(Math.PI / 6);
    const brassRim = new THREE.Mesh(brassRimGeo, brassMat);
    brassRim.position.y = 0.04;
    group.add(brassRim);
    disposables.push(brassRimGeo);

    // 2. Hexagonal glass walls + sloped glass roof
    const wallGeo = new THREE.CylinderGeometry(R * 0.96, R * 0.96, wallH, 6, 1, true);
    wallGeo.rotateY(Math.PI / 6);
    const wallMesh = new THREE.Mesh(wallGeo, glassMat);
    wallMesh.position.y = wallH / 2 + 0.06;
    wallMesh.renderOrder = 10;
    group.add(wallMesh);
    glassMeshes.push(wallMesh);
    disposables.push(wallGeo);

    const dewGeo = new THREE.CylinderGeometry(R * 0.945, R * 0.945, wallH * 0.78, 6, 1, true);
    dewGeo.rotateY(Math.PI / 6);
    const dewMesh = new THREE.Mesh(dewGeo, dewMat);
    dewMesh.position.y = wallH * 0.42 + 0.06;
    dewMesh.renderOrder = 9;
    group.add(dewMesh);
    condensationMeshes.push(dewMesh);
    disposables.push(dewGeo);

    const roofGeo = new THREE.CylinderGeometry(0.42, R * 0.96, roofH, 6, 1, true);
    roofGeo.rotateY(Math.PI / 6);
    const roofMesh = new THREE.Mesh(roofGeo, glassMat);
    roofMesh.position.y = wallH + roofH / 2 + 0.06;
    roofMesh.renderOrder = 10;
    group.add(roofMesh);
    glassMeshes.push(roofMesh);
    disposables.push(roofGeo);

    // 3. Brass structural corner mullions & roof ribs
    const postGeo = new THREE.CylinderGeometry(0.045, 0.045, wallH, 8);
    const midRingGeo = new THREE.CylinderGeometry(R * 0.975, R * 0.975, 0.07, 6, 1, true);
    midRingGeo.rotateY(Math.PI / 6);
    const midRing = new THREE.Mesh(midRingGeo, brassMat);
    midRing.position.y = wallH + 0.06;
    group.add(midRing);

    const footGeo = new THREE.SphereGeometry(0.14, 12, 10);
    const topV = new THREE.Vector3();
    const botV = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const cx = Math.sin(ang) * R * 0.96;
      const cz = Math.cos(ang) * R * 0.96;

      // Vertical post
      const post = new THREE.Mesh(postGeo, brassMat);
      post.position.set(cx, wallH / 2 + 0.06, cz);
      post.castShadow = true;
      group.add(post);

      // Sloped roof rib
      botV.set(cx, wallH + 0.06, cz);
      topV.set(Math.sin(ang) * 0.42, wallH + roofH + 0.06, Math.cos(ang) * 0.42);
      const len = botV.distanceTo(topV);
      const ribGeo = new THREE.CylinderGeometry(0.04, 0.045, len, 8);
      const rib = new THREE.Mesh(ribGeo, brassMat);
      rib.position.copy(botV).add(topV).multiplyScalar(0.5);
      const dir = topV.clone().sub(botV).normalize();
      rib.quaternion.setFromUnitVectors(up, dir);
      rib.castShadow = true;
      group.add(rib);
      disposables.push(ribGeo);

      // Brass corner ball foot
      const foot = new THREE.Mesh(footGeo, brassMat);
      foot.position.set(Math.sin(ang) * R * 0.96, -0.52, Math.cos(ang) * R * 0.96);
      group.add(foot);
    }

    // Top cupola vent cap & finial ring
    const capGeo = new THREE.CylinderGeometry(0.14, 0.48, 0.36, 6);
    capGeo.rotateY(Math.PI / 6);
    const cap = new THREE.Mesh(capGeo, brassMat);
    cap.position.y = wallH + roofH + 0.24;
    group.add(cap);

    const spireGeo = new THREE.TorusGeometry(0.19, 0.035, 10, 24);
    const spire = new THREE.Mesh(spireGeo, brassMat);
    spire.position.y = wallH + roofH + 0.58;
    group.add(spire);
    disposables.push(postGeo, midRingGeo, footGeo, capGeo, spireGeo);
  } else {
    // Open-neck artisan Spherical Glass Bowl on 3-legged walnut stand
    // 1. Glass globe profile (open top lip)
    const bowlPts = [
      new THREE.Vector2(0.0, -0.02),
      new THREE.Vector2(1.45, 0.02),
      new THREE.Vector2(2.38, 0.45),
      new THREE.Vector2(2.94, 1.15),
      new THREE.Vector2(3.16, 2.02),
      new THREE.Vector2(3.04, 2.95),
      new THREE.Vector2(2.58, 3.74),
      new THREE.Vector2(1.94, 4.28),
      new THREE.Vector2(1.74, 4.44),
    ];
    const bowlGeo = new THREE.LatheGeometry(bowlPts, 56);
    const bowl = new THREE.Mesh(bowlGeo, glassMat);
    bowl.renderOrder = 10;
    group.add(bowl);
    glassMeshes.push(bowl);
    disposables.push(bowlGeo);

    const dewPts = bowlPts.slice(1, 6).map((p) => new THREE.Vector2(p.x - 0.03, p.y));
    const dewGeo = new THREE.LatheGeometry(dewPts, 48);
    const dew = new THREE.Mesh(dewGeo, dewMat);
    dew.renderOrder = 9;
    group.add(dew);
    condensationMeshes.push(dew);
    disposables.push(dewGeo);

    // Hammered brass lip collar at the open rim
    const lipGeo = new THREE.TorusGeometry(1.74, 0.052, 14, 56);
    lipGeo.rotateX(Math.PI / 2);
    const lip = new THREE.Mesh(lipGeo, brassMat);
    lip.position.y = 4.44;
    group.add(lip);
    disposables.push(lipGeo);

    // 2. Sculpted three-legged walnut cradle stand
    const cradleRingGeo = new THREE.TorusGeometry(2.12, 0.14, 16, 48);
    cradleRingGeo.rotateX(Math.PI / 2);
    const cradleRing = new THREE.Mesh(cradleRingGeo, walnutMat);
    cradleRing.position.y = 0.08;
    cradleRing.castShadow = true;
    cradleRing.receiveShadow = true;
    group.add(cradleRing);
    disposables.push(cradleRingGeo);

    const legGeo = new THREE.CylinderGeometry(0.11, 0.085, 0.72, 14);
    const pinGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10);
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const leg = new THREE.Mesh(legGeo, walnutMat);
      leg.position.set(Math.cos(ang) * 2.18, -0.24, Math.sin(ang) * 2.18);
      leg.rotation.z = -Math.cos(ang) * 0.28;
      leg.rotation.x = Math.sin(ang) * 0.28;
      leg.castShadow = true;
      group.add(leg);

      // Brass joinery pin cap
      const pin = new THREE.Mesh(pinGeo, brassMat);
      pin.position.set(Math.cos(ang) * 2.14, 0.08, Math.sin(ang) * 2.14);
      pin.rotation.z = Math.PI / 2;
      pin.rotation.y = -ang;
      group.add(pin);
    }
    disposables.push(legGeo, pinGeo);
  }

  return {
    group,
    glassMeshes,
    condensationMeshes,
    setGlassVisible: (visible: boolean) => {
      for (const g of glassMeshes) g.visible = visible;
      for (const d of condensationMeshes) d.visible = visible && dewMat.opacity > 0.03;
    },
    setHumidity: (humidity: number) => {
      const h = THREE.MathUtils.clamp(humidity, 0, 1);
      dewMat.opacity = h * 0.56;
      for (const d of condensationMeshes) {
        d.visible = glassMeshes[0]?.visible !== false && dewMat.opacity > 0.03;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
