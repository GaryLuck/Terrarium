import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type {
  EditorTool,
  LightingMood,
  SelectedEntity,
  SubstrateTheme,
  TerrariumState,
  VesselShape,
} from '../types/terrarium';
import { buildCreature, type AnimatedCreature } from './creatures';
import { buildPlant, type BuiltPlant } from './plants';
import {
  buildTerrain,
  getTerrainHeight,
  getTerrainRadius,
  type TerrainBuildResult,
} from './terrain';
import { createTerrariumTextures, type TerrariumTexturePack } from './textures';
import { buildVessel, type VesselBuildResult } from './vessels';

export interface EngineCallbacks {
  onSelectEntity: (entity: SelectedEntity | null) => void;
  onPlaceAt: (x: number, z: number) => void;
}

interface MoodPalette {
  bg: number;
  fog: number;
  keyColor: number;
  keyIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  nightGlow: number;
  exposure: number;
  moteColor: number;
  moteSize: number;
}

const MOOD_PALETTES: Record<LightingMood, MoodPalette> = {
  morning: {
    bg: 0x1e2621,
    fog: 0x1e2621,
    keyColor: 0xfff3dc,
    keyIntensity: 2.35,
    hemiSky: 0xbfd8e6,
    hemiGround: 0x423a2e,
    hemiIntensity: 1.05,
    rimColor: 0x9cd0be,
    rimIntensity: 0.72,
    nightGlow: 0.0,
    exposure: 1.08,
    moteColor: 0xf4f0d8,
    moteSize: 0.045,
  },
  golden: {
    bg: 0x241d17,
    fog: 0x241d17,
    keyColor: 0xffc684,
    keyIntensity: 2.7,
    hemiSky: 0xe6b58a,
    hemiGround: 0x4a3324,
    hemiIntensity: 0.85,
    rimColor: 0xffd2a0,
    rimIntensity: 0.88,
    nightGlow: 0.05,
    exposure: 1.06,
    moteColor: 0xffe0a3,
    moteSize: 0.05,
  },
  mist: {
    bg: 0x1c2426,
    fog: 0x1c2426,
    keyColor: 0xd9e8ec,
    keyIntensity: 1.55,
    hemiSky: 0xaabfc4,
    hemiGround: 0x2f3b38,
    hemiIntensity: 1.25,
    rimColor: 0x92b8bf,
    rimIntensity: 0.65,
    nightGlow: 0.0,
    exposure: 1.04,
    moteColor: 0xd8eef0,
    moteSize: 0.042,
  },
  night: {
    bg: 0x0e1514,
    fog: 0x0e1514,
    keyColor: 0x6ea0b5,
    keyIntensity: 0.65,
    hemiSky: 0x334f5a,
    hemiGround: 0x141d19,
    hemiIntensity: 0.48,
    rimColor: 0x5cc7b5,
    rimIntensity: 0.58,
    nightGlow: 2.6,
    exposure: 1.02,
    moteColor: 0x9ef7d4,
    moteSize: 0.08,
  },
};

// Pre-allocated scratch helpers (zero GC allocations inside render loop)
const _targetBg = new THREE.Color();
const _targetKey = new THREE.Color();
const _targetSky = new THREE.Color();
const _targetGround = new THREE.Color();
const _targetRim = new THREE.Color();
const _targetMote = new THREE.Color();
const _pointer = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class TerrariumEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: TerrariumTexturePack;
  private fog: THREE.FogExp2;

  // Lights
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private nightPoint: THREE.PointLight;
  private softbox: THREE.RectAreaLight | null = null;

  // Scene hierarchy
  private worldGroup = new THREE.Group();
  private plantsGroup = new THREE.Group();
  private creaturesGroup = new THREE.Group();
  private vesselResult: VesselBuildResult | null = null;
  private terrainResult: TerrainBuildResult | null = null;
  private builtPlants = new Map<string, { itemKey: string; built: BuiltPlant }>();
  private builtCreatures = new Map<string, { itemKey: string; built: AnimatedCreature }>();

  // Ambient motes & mist burst particles
  private moteGeo: THREE.BufferGeometry;
  private moteMat: THREE.PointsMaterial;
  private motePoints: THREE.Points;
  private moteSeeds: Float32Array;
  private mistGeo: THREE.BufferGeometry;
  private mistMat: THREE.PointsMaterial;
  private mistPoints: THREE.Points;
  private mistVelocities: Float32Array;
  private mistTimer = 0;

  // Interactive rings
  private previewRing: THREE.Mesh;
  private selectRing: THREE.Mesh;

  // Current logical state
  private currentVessel: VesselShape | null = null;
  private currentSubstrate: SubstrateTheme | null = null;
  private currentHasPond: boolean | null = null;
  private currentMood: LightingMood = 'morning';
  private currentLightScale = 1.05;
  private currentHumidity = 0.58;
  private currentTool: EditorTool = 'inspect';
  private selectedEntity: SelectedEntity | null = null;

  // Camera transition damping
  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;

  // Loop & lifecycle
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private disposed = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverRaycast = 0;
  private resizeObserver: ResizeObserver;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundDblClick: () => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & horizon-matched fog
    this.scene = new THREE.Scene();
    const initialPal = MOOD_PALETTES.morning;
    this.scene.background = new THREE.Color(initialPal.bg);
    this.fog = new THREE.FogExp2(initialPal.fog, 0.036);
    this.scene.fog = this.fog;

    // Studio RoomEnvironment PMREM reflections on all devices
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera positioned at an inviting 3/4 gallery angle
    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 80);
    this.camera.position.set(5.4, 5.2, 8.8);

    // OrbitControls with exponential damping
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.target.set(0, 2.05, 0);
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 17.5;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minPolarAngle = 0.18;
    this.controls.enablePan = false;
    this.controls.addEventListener('start', () => {
      this.camGoalPos = null;
      this.camGoalTarget = null;
    });
    this.controls.update();

    // Procedural texture pack
    this.textures = createTerrariumTextures(this.renderer);

    // 3-point warm/cool studio lighting rig
    this.hemiLight = new THREE.HemisphereLight(
      initialPal.hemiSky,
      initialPal.hemiGround,
      initialPal.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(initialPal.keyColor, initialPal.keyIntensity);
    this.keyLight.position.set(6.5, 10.5, 5.8);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 26;
    const d = 5.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(initialPal.rimColor, initialPal.rimIntensity);
    this.rimLight.position.set(-6.0, 5.2, -6.5);
    this.scene.add(this.rimLight);

    this.nightPoint = new THREE.PointLight(0x7ef2d2, 0.0, 8.5, 1.5);
    this.nightPoint.position.set(0, 2.0, 0);
    this.scene.add(this.nightPoint);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      this.softbox = new THREE.RectAreaLight(0xfff8eb, 1.6, 5.5, 3.2);
      this.softbox.position.set(-4.8, 6.2, 4.2);
      this.softbox.lookAt(0, 2.0, 0);
      this.scene.add(this.softbox);
    }

    // Minimalist honed slate tabletop + soft radial contact shadow
    const tableGeo = new THREE.CircleGeometry(28, 64);
    tableGeo.rotateX(-Math.PI / 2);
    const tableMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: this.textures.tableMap,
      bumpMap: this.textures.tableBump,
      bumpScale: 0.02,
      roughness: 0.78,
      metalness: 0.06,
    });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.position.y = -0.62;
    table.receiveShadow = true;
    this.scene.add(table);

    const shadowGeo = new THREE.PlaneGeometry(8.6, 8.6);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadow,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const contactPlane = new THREE.Mesh(shadowGeo, shadowMat);
    contactPlane.position.y = -0.605;
    this.scene.add(contactPlane);

    // Organize world hierarchy
    this.worldGroup.add(this.plantsGroup, this.creaturesGroup);
    this.scene.add(this.worldGroup);

    // Interactive placement preview ring
    const previewGeo = new THREE.RingGeometry(0.24, 0.31, 32);
    previewGeo.rotateX(-Math.PI / 2);
    const previewMat = new THREE.MeshBasicMaterial({
      color: 0xa6e0b0,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.previewRing = new THREE.Mesh(previewGeo, previewMat);
    this.previewRing.visible = false;
    this.previewRing.renderOrder = 15;
    this.scene.add(this.previewRing);

    // Selected organism ground halo
    const selectGeo = new THREE.RingGeometry(0.36, 0.43, 36);
    selectGeo.rotateX(-Math.PI / 2);
    const selectMat = new THREE.MeshBasicMaterial({
      color: 0xe6d48a,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.selectRing = new THREE.Mesh(selectGeo, selectMat);
    this.selectRing.visible = false;
    this.selectRing.renderOrder = 14;
    this.scene.add(this.selectRing);

    // Floating dust/pollen/firefly motes inside dome
    const moteCount = 46;
    const motePositions = new Float32Array(moteCount * 3);
    this.moteSeeds = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 2.15;
      const y = 1.35 + Math.random() * 2.75;
      motePositions[i * 3] = Math.cos(a) * r;
      motePositions[i * 3 + 1] = y;
      motePositions[i * 3 + 2] = Math.sin(a) * r;
      this.moteSeeds[i * 3] = a;
      this.moteSeeds[i * 3 + 1] = y;
      this.moteSeeds[i * 3 + 2] = Math.random() * Math.PI * 2;
    }
    this.moteGeo = new THREE.BufferGeometry();
    this.moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    this.moteMat = new THREE.PointsMaterial({
      color: initialPal.moteColor,
      size: initialPal.moteSize,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.motePoints = new THREE.Points(this.moteGeo, this.moteMat);
    this.motePoints.renderOrder = 8;
    this.scene.add(this.motePoints);

    // Mist shower particle cloud (activated by Mist button)
    const mistCount = 160;
    const mistPositions = new Float32Array(mistCount * 3);
    this.mistVelocities = new Float32Array(mistCount);
    for (let i = 0; i < mistCount; i++) {
      mistPositions[i * 3] = 0;
      mistPositions[i * 3 + 1] = -10;
      mistPositions[i * 3 + 2] = 0;
      this.mistVelocities[i] = 1.1 + Math.random() * 1.4;
    }
    this.mistGeo = new THREE.BufferGeometry();
    this.mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
    this.mistMat = new THREE.PointsMaterial({
      color: 0xdff5f0,
      size: 0.055,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.mistPoints = new THREE.Points(this.mistGeo, this.mistMat);
    this.mistPoints.visible = false;
    this.mistPoints.renderOrder = 12;
    this.scene.add(this.mistPoints);

    // Bind events
    const dom = this.renderer.domElement;
    this.boundPointerDown = (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    this.boundPointerMove = (e) => this.handlePointerMove(e);
    this.boundPointerUp = (e) => this.handlePointerUp(e);
    this.boundDblClick = () => this.resetCamera();
    this.boundContextLost = (e) => {
      e.preventDefault();
      this.stopLoop();
    };
    this.boundContextRestored = () => {
      if (!this.disposed) this.startLoop();
    };

    dom.addEventListener('pointerdown', this.boundPointerDown);
    dom.addEventListener('pointermove', this.boundPointerMove);
    dom.addEventListener('pointerup', this.boundPointerUp);
    dom.addEventListener('dblclick', this.boundDblClick);
    dom.addEventListener('webglcontextlost', this.boundContextLost);
    dom.addEventListener('webglcontextrestored', this.boundContextRestored);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Pre-warm shaders on hardware GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.startLoop();
  }

  public syncState(
    state: TerrariumState,
    tool: EditorTool,
    selected: SelectedEntity | null
  ): void {
    const { environment, plants, creatures } = state;
    this.currentTool = tool;
    this.selectedEntity = selected;
    this.currentMood = environment.mood;
    this.currentLightScale = environment.lightIntensity;
    this.currentHumidity = environment.humidity;

    if (tool === 'inspect') {
      this.previewRing.visible = false;
      this.renderer.domElement.style.cursor = 'grab';
    } else {
      this.renderer.domElement.style.cursor = 'crosshair';
    }

    // Rebuild vessel when shape changes
    if (this.currentVessel !== environment.vessel) {
      this.currentVessel = environment.vessel;
      if (this.vesselResult) {
        this.worldGroup.remove(this.vesselResult.group);
        this.vesselResult.dispose();
      }
      this.vesselResult = buildVessel(environment.vessel, this.textures, this.isSoftwareGl);
      this.worldGroup.add(this.vesselResult.group);
    }
    this.vesselResult?.setGlassVisible(environment.glassVisible);
    this.vesselResult?.setHumidity(environment.humidity);

    // Rebuild terrain when vessel, substrate, or pond toggle changes
    const terrainChanged =
      !this.terrainResult ||
      this.currentSubstrate !== environment.substrate ||
      this.currentHasPond !== environment.hasPond ||
      this.terrainResult.group.userData.vessel !== environment.vessel;

    if (terrainChanged) {
      this.currentSubstrate = environment.substrate;
      this.currentHasPond = environment.hasPond;
      if (this.terrainResult) {
        this.worldGroup.remove(this.terrainResult.group);
        this.terrainResult.dispose();
      }
      this.terrainResult = buildTerrain(
        environment.vessel,
        environment.substrate,
        environment.hasPond,
        this.textures
      );
      this.terrainResult.group.userData.vessel = environment.vessel;
      this.worldGroup.add(this.terrainResult.group);
    }

    // Reconcile plants
    const nextPlantIds = new Set(plants.map((p) => p.id));
    for (const [id, entry] of this.builtPlants) {
      if (!nextPlantIds.has(id)) {
        this.plantsGroup.remove(entry.built.group);
        entry.built.dispose();
        this.builtPlants.delete(id);
      }
    }
    const maxR = getTerrainRadius(environment.vessel) * 0.84;
    for (const item of plants) {
      const clampedR = Math.hypot(item.x, item.z);
      const px = clampedR > maxR ? (item.x / clampedR) * maxR : item.x;
      const pz = clampedR > maxR ? (item.z / clampedR) * maxR : item.z;
      const py = getTerrainHeight(px, pz, environment.hasPond, environment.substrate);
      const itemKey = `${item.species}|${item.color}|${item.accentColor}|${item.density.toFixed(2)}`;
      let entry = this.builtPlants.get(item.id);
      if (!entry || entry.itemKey !== itemKey) {
        if (entry) {
          this.plantsGroup.remove(entry.built.group);
          entry.built.dispose();
        }
        const built = buildPlant(item, this.textures);
        this.plantsGroup.add(built.group);
        entry = { itemKey, built };
        this.builtPlants.set(item.id, entry);
      }
      entry.built.group.position.set(px, py - 0.025, pz);
      entry.built.group.rotation.y = item.rotation;
      entry.built.group.scale.setScalar(item.scale);

      const isNight = environment.mood === 'night';
      for (const gm of entry.built.glowMaterials) {
        gm.emissiveIntensity = isNight ? 1.15 : 0.0;
      }
    }

    // Reconcile creatures
    const nextCreatureIds = new Set(creatures.map((c) => c.id));
    for (const [id, entry] of this.builtCreatures) {
      if (!nextCreatureIds.has(id)) {
        this.creaturesGroup.remove(entry.built.group);
        entry.built.dispose();
        this.builtCreatures.delete(id);
      }
    }
    for (const item of creatures) {
      const itemKey = `${item.species}|${item.color}|${item.accentColor}`;
      let entry = this.builtCreatures.get(item.id);
      if (!entry || entry.itemKey !== itemKey) {
        const prevPos = entry ? { x: entry.built.x, z: entry.built.z } : null;
        if (entry) {
          this.creaturesGroup.remove(entry.built.group);
          entry.built.dispose();
        }
        const built = buildCreature({
          ...item,
          x: prevPos ? prevPos.x : item.x,
          z: prevPos ? prevPos.z : item.z,
        });
        this.creaturesGroup.add(built.group);
        entry = { itemKey, built };
        this.builtCreatures.set(item.id, entry);
      } else {
        entry.built.item = item;
      }
      entry.built.group.scale.setScalar(item.scale);
    }
  }

  public triggerMist(): void {
    this.mistTimer = 2.8;
    const pos = this.mistGeo.attributes.position as THREE.BufferAttribute;
    const maxR = getTerrainRadius(this.currentVessel ?? 'cloche') * 0.78;
    for (let i = 0; i < pos.count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * maxR;
      pos.setXYZ(i, Math.cos(a) * r, 3.0 + Math.random() * 1.9, Math.sin(a) * r);
    }
    pos.needsUpdate = true;
    this.mistPoints.visible = true;
    this.mistMat.opacity = 0.78;
  }

  public resetCamera(): void {
    this.camGoalPos = new THREE.Vector3(5.4, 5.2, 8.8);
    this.camGoalTarget = new THREE.Vector3(0, 2.05, 0);
  }

  public captureSnapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  private updatePointer(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.currentTool === 'inspect' || !this.terrainResult) {
      this.previewRing.visible = false;
      return;
    }
    const now = performance.now();
    if (now - this.lastHoverRaycast < 35) return;
    this.lastHoverRaycast = now;

    this.updatePointer(e);
    _raycaster.layers.set(1);
    _raycaster.setFromCamera(_pointer, this.camera);
    const hits = _raycaster.intersectObject(this.terrainResult.hitMesh, false);
    if (hits.length > 0) {
      const p = hits[0].point;
      this.previewRing.position.set(p.x, p.y + 0.035, p.z);
      this.previewRing.visible = true;
    } else {
      this.previewRing.visible = false;
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    const moved = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (moved > 6) return; // User was orbiting camera

    this.updatePointer(e);

    if (this.currentTool !== 'inspect' && this.terrainResult) {
      _raycaster.layers.set(1);
      _raycaster.setFromCamera(_pointer, this.camera);
      const hits = _raycaster.intersectObject(this.terrainResult.hitMesh, false);
      if (hits.length > 0) {
        const p = hits[0].point;
        this.callbacks.onPlaceAt(p.x, p.z);
      }
      return;
    }

    // Select an existing plant or creature
    _raycaster.layers.set(2);
    _raycaster.setFromCamera(_pointer, this.camera);
    const targets: THREE.Object3D[] = [this.creaturesGroup, this.plantsGroup];
    const hits = _raycaster.intersectObjects(targets, true);
    if (hits.length > 0) {
      const data = hits[0].object.userData as {
        entityKind?: 'plant' | 'creature';
        entityId?: string;
      };
      if (data.entityKind && data.entityId) {
        this.callbacks.onSelectEntity({ kind: data.entityKind, id: data.entityId });
        return;
      }
    }
    this.callbacks.onSelectEntity(null);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.elapsed += dt;

      this.stepSimulation(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(dt: number): void {
    // 1. Smoothly damp camera preset transitions
    if (this.camGoalPos && this.camGoalTarget) {
      const k = 1 - Math.exp(-6.5 * dt);
      this.camera.position.lerp(this.camGoalPos, k);
      this.controls.target.lerp(this.camGoalTarget, k);
      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.02 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.02
      ) {
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
    }
    this.controls.update();

    // 2. Smoothly damp lighting mood & atmosphere
    const pal = MOOD_PALETTES[this.currentMood];
    const lk = 1 - Math.exp(-3.4 * dt);
    _targetBg.setHex(pal.bg);
    _targetKey.setHex(pal.keyColor);
    _targetSky.setHex(pal.hemiSky);
    _targetGround.setHex(pal.hemiGround);
    _targetRim.setHex(pal.rimColor);
    _targetMote.setHex(pal.moteColor);

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(_targetBg, lk);
    }
    this.fog.color.lerp(_targetBg, lk);
    this.keyLight.color.lerp(_targetKey, lk);
    this.keyLight.intensity = THREE.MathUtils.lerp(
      this.keyLight.intensity,
      pal.keyIntensity * this.currentLightScale,
      lk
    );
    this.hemiLight.color.lerp(_targetSky, lk);
    this.hemiLight.groundColor.lerp(_targetGround, lk);
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      this.hemiLight.intensity,
      pal.hemiIntensity * Math.max(0.65, this.currentLightScale),
      lk
    );
    this.rimLight.color.lerp(_targetRim, lk);
    this.rimLight.intensity = THREE.MathUtils.lerp(this.rimLight.intensity, pal.rimIntensity, lk);
    this.nightPoint.intensity = THREE.MathUtils.lerp(
      this.nightPoint.intensity,
      pal.nightGlow + Math.sin(this.elapsed * 2.2) * (pal.nightGlow > 0.2 ? 0.22 : 0),
      lk
    );
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
      this.renderer.toneMappingExposure,
      pal.exposure,
      lk
    );
    this.moteMat.color.lerp(_targetMote, lk);
    this.moteMat.size = THREE.MathUtils.lerp(this.moteMat.size, pal.moteSize, lk);
    this.moteMat.opacity = THREE.MathUtils.lerp(
      this.moteMat.opacity,
      this.currentMood === 'night' ? 0.88 : 0.34 + this.currentHumidity * 0.24,
      lk
    );

    if (this.softbox) {
      this.softbox.intensity = THREE.MathUtils.lerp(
        this.softbox.intensity,
        this.currentMood === 'night' ? 0.25 : 1.55 * this.currentLightScale,
        lk
      );
    }

    // 3. Gentle water ripple drift
    if (this.terrainResult?.waterMesh) {
      this.textures.waterNormal.offset.x = (this.elapsed * 0.025) % 1;
      this.textures.waterNormal.offset.y = (this.elapsed * 0.018) % 1;
    }

    // 4. Subtle organic breeze sway on plants
    const swayAmp = 0.026 + this.currentHumidity * 0.012;
    for (const entry of this.builtPlants.values()) {
      const s = entry.built.seed * 6.283;
      const parts = entry.built.swayParts;
      for (let i = 0; i < parts.length; i++) {
        parts[i].rotation.z = Math.sin(this.elapsed * 1.15 + s + i * 0.7) * swayAmp;
      }
    }

    // 5. Update animated creatures
    const vessel = this.currentVessel ?? 'cloche';
    const hasPond = this.currentHasPond ?? true;
    const substrate = this.currentSubstrate ?? 'forest';
    for (const entry of this.builtCreatures.values()) {
      entry.built.update(dt, this.elapsed, vessel, hasPond, substrate);
    }

    // 6. Floating pollen / firefly motes
    const motePos = this.moteGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < motePos.count; i++) {
      const baseAngle = this.moteSeeds[i * 3];
      const baseY = this.moteSeeds[i * 3 + 1];
      const phase = this.moteSeeds[i * 3 + 2];
      const curX = motePos.getX(i);
      const curZ = motePos.getZ(i);
      const rad = Math.min(2.25, Math.max(0.35, Math.hypot(curX, curZ)));
      const ang = baseAngle + this.elapsed * (0.08 + (i % 4) * 0.02);
      motePos.setXYZ(
        i,
        Math.cos(ang) * rad,
        baseY + Math.sin(this.elapsed * 0.85 + phase) * 0.24,
        Math.sin(ang) * rad
      );
    }
    motePos.needsUpdate = true;

    // 7. Mist shower particles
    if (this.mistTimer > 0) {
      this.mistTimer -= dt;
      const mistPos = this.mistGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < mistPos.count; i++) {
        let my = mistPos.getY(i) - this.mistVelocities[i] * dt;
        if (my < 1.12) my = 3.8 + Math.random() * 0.8;
        mistPos.setY(i, my);
      }
      mistPos.needsUpdate = true;
      this.mistMat.opacity = Math.min(0.75, this.mistTimer * 0.45);
      if (this.mistTimer <= 0) {
        this.mistPoints.visible = false;
      }
    }

    // 8. Selection halo ring tracks selected organism smoothly
    if (this.selectedEntity) {
      if (this.selectedEntity.kind === 'plant') {
        const p = this.builtPlants.get(this.selectedEntity.id);
        if (p) {
          this.selectRing.visible = true;
          this.selectRing.position.set(
            p.built.group.position.x,
            p.built.group.position.y + 0.06,
            p.built.group.position.z
          );
          const sc = 0.85 + p.built.group.scale.x * 0.55;
          this.selectRing.scale.setScalar(sc);
        } else {
          this.selectRing.visible = false;
        }
      } else {
        const c = this.builtCreatures.get(this.selectedEntity.id);
        if (c) {
          this.selectRing.visible = true;
          const gy = getTerrainHeight(c.built.x, c.built.z, hasPond, substrate);
          this.selectRing.position.set(c.built.x, gy + 0.055, c.built.z);
          this.selectRing.scale.setScalar(0.85);
        } else {
          this.selectRing.visible = false;
        }
      }
    } else {
      this.selectRing.visible = false;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.boundPointerDown);
    dom.removeEventListener('pointermove', this.boundPointerMove);
    dom.removeEventListener('pointerup', this.boundPointerUp);
    dom.removeEventListener('dblclick', this.boundDblClick);
    dom.removeEventListener('webglcontextlost', this.boundContextLost);
    dom.removeEventListener('webglcontextrestored', this.boundContextRestored);

    this.vesselResult?.dispose();
    this.terrainResult?.dispose();
    for (const p of this.builtPlants.values()) p.built.dispose();
    for (const c of this.builtCreatures.values()) c.built.dispose();
    this.builtPlants.clear();
    this.builtCreatures.clear();
    this.textures.dispose();
    this.moteGeo.dispose();
    this.moteMat.dispose();
    this.mistGeo.dispose();
    this.mistMat.dispose();
    this.previewRing.geometry.dispose();
    (this.previewRing.material as THREE.Material).dispose();
    this.selectRing.geometry.dispose();
    (this.selectRing.material as THREE.Material).dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
