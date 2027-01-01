import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { floorHeightFor } from './config';
import {
  applyWorkstationUpgradeVisuals,
  buildCharacterModel,
  buildOfficeEnvironment,
  buildUpperFloorEnvironment,
  buildWorkstationModel,
  type CharacterRig,
  type PlantSet,
  type WorkstationRig,
} from './models3d';
import type { EmployeeBubble, GameState } from './types';

export interface ProjectedBubble {
  employeeId: string;
  x: number;
  y: number;
  bubble: EmployeeBubble;
  isSelected: boolean;
}

export interface FloatingGain {
  id: number;
  x: number;
  y: number;
  text: string;
  opacity: number;
}

interface ActiveGain3D {
  id: number;
  pos: THREE.Vector3;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
}

export interface OfficeSceneCallbacks {
  onSelectEmployee: (employeeId: string) => void;
  onSelectWorkstation: (workstationId: string) => void;
  /** Phase 03: the CEO character is a first-class 3D actor. */
  onSelectCeo?: () => void;
  onBubblesUpdate: (bubbles: ProjectedBubble[], gains: FloatingGain[]) => void;
  onTickSimulation: (dt: number) => Array<{ revenue: number; x: number; z: number; y?: number }>;
  getState: () => GameState;
  getScreenMode: () => 'title' | 'playing' | 'paused';
  getSelection: () => { type: 'employee' | 'workstation' | null; id: string | null };
}

const _projVec = new THREE.Vector3();
const _dayBg = new THREE.Color('#8bc6fc');
const _sunsetBg = new THREE.Color('#f7b286');
const _nightBg = new THREE.Color('#1d2d57');
const _curBg = new THREE.Color();
const _sunDay = new THREE.Color('#fff6e0');
const _sunSunset = new THREE.Color('#ffaa77');
const _sunNight = new THREE.Color('#8ca8ff');
const _curSun = new THREE.Color();

function hasCeoSelection(sel: { type: 'employee' | 'workstation' | null; id: string | null }): boolean {
  return sel.type === 'employee' && sel.id === 'ceo';
}

export type RenderQuality = 'low' | 'balanced' | 'high';

/**
 * Picks a starting quality tier from what the device reports. Phones with little RAM/CPU
 * land on 'low', which disables shadows, caps the pixel ratio at 1 and strides character
 * animation. Nothing here is a substitute for real-device profiling — it is a safe default.
 */
export function detectRenderQuality(): RenderQuality {
  try {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const mem = nav.deviceMemory ?? 4;
    const cores = nav.hardwareConcurrency ?? 4;
    if (mem <= 2 || cores <= 2) return 'low';
    if (mem <= 4 || cores <= 4) return 'balanced';
    return 'high';
  } catch {
    return 'balanced';
  }
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class OfficeSceneController {
  private container: HTMLElement;
  private cb: OfficeSceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private nightFillLight: THREE.PointLight;
  private plantSet: PlantSet;
  private envGroup!: THREE.Group;
  private upperFloor2!: THREE.Group;
  private upperFloor3!: THREE.Group;
  private shadowTex: THREE.CanvasTexture;
  private monitorTextures: THREE.CanvasTexture[];

  private wsRigs = new Map<string, WorkstationRig>();
  private empRigs = new Map<string, CharacterRig>();
  private ceoRig: CharacterRig | null = null;
  private quality: RenderQuality = 'balanced';
  private animFrame = 0;
  private animStride = 2;
  private hidden = false;
  private pickables: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

  // Isometric camera state
  private frustumSize = 16.5;
  private zoom = 1.0;
  private targetZoom = 1.0;
  private panTarget = new THREE.Vector3(-0.3, 0.4, -0.4);
  private curPan = new THREE.Vector3(-0.3, 0.4, -0.4);
  private titleOrbit = 0;

  // Input drag/pan tracking
  private isDragging = false;
  private dragMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private keys = new Set<string>();

  // Loop & FX
  private frameId = 0;
  private disposed = false;
  private animationQuality: 'low' | 'high' = 'high';
  private reduceMotion = false;
  private lastTimeMs = performance.now();
  private bubbleBroadcastAcc = 0;
  private gains3D: ActiveGain3D[] = [];
  private nextGainId = 1;
  private width = 1280;
  private height = 720;

  // Listeners for clean removal
  private resizeObserver: ResizeObserver;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onVisibilityBound: () => void;

  constructor(container: HTMLElement, callbacks: OfficeSceneCallbacks) {
    this.container = container;
    this.cb = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    const rect = container.getBoundingClientRect();
    this.width = Math.max(320, rect.width || window.innerWidth);
    this.height = Math.max(240, rect.height || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.dataset.testid = 'office-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = _dayBg.clone();
    this.scene.fog = new THREE.Fog('#8bc6fc', 42, 95);

    // Studio environment map on all devices for crisp metallic/screen reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // True Isometric Orthographic Camera
    const aspect = this.width / this.height;
    this.camera = new THREE.OrthographicCamera(
      (-this.frustumSize * aspect) / 2,
      (this.frustumSize * aspect) / 2,
      this.frustumSize / 2,
      -this.frustumSize / 2,
      0.5,
      160
    );
    this.updateCameraTransform(0);

    // Balanced warm/cool 3-point lighting rig (1 shadow caster!)
    this.hemiLight = new THREE.HemisphereLight('#dbeafe', '#64748b', 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff2d6', 1.25);
    this.sunLight.position.set(16, 26, 18);
    this.scene.environmentIntensity = 0.72;
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 70;
    const d = 15;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.nightFillLight = new THREE.PointLight('#fef08a', 0, 28, 1.3);
    this.nightFillLight.position.set(0, 6, 0);
    this.scene.add(this.nightFillLight);

    // Build office environment
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const env = buildOfficeEnvironment(maxAniso);
    this.envGroup = env.group;
    this.scene.add(env.group);
    const upper2 = buildUpperFloorEnvironment(2, maxAniso);
    const upper3 = buildUpperFloorEnvironment(3, maxAniso);
    this.upperFloor2 = upper2.group; this.upperFloor2.position.y = floorHeightFor('floor_2');
    this.upperFloor3 = upper3.group; this.upperFloor3.position.y = floorHeightFor('floor_3');
    this.scene.add(this.upperFloor2, this.upperFloor3);
    env.plantSet.serverLedMats.push(...upper2.serverLedMats, ...upper3.serverLedMats);
    env.plantSet.floorGroups = { floor_1: env.group, floor_2: this.upperFloor2, floor_3: this.upperFloor3 };
    this.plantSet = env.plantSet;
    this.monitorTextures = env.monitorTextures;
    this.shadowTex = env.shadowTex;

    // Build initial workstations & characters
    this.syncEntities(this.cb.getState());

    // Raycast only on layer 1 (invisible simplified hitboxes)
    this.raycaster.layers.set(1);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = (e) => this.handlePointerUp(e);
    this.onWheelBound = (e) => this.handleWheel(e);
    this.onKeyDownBound = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      this.keys.add(e.code);
    };
    this.onVisibilityBound = () => {
      this.hidden = document.visibilityState === 'hidden';
      if (this.hidden) this.keys.clear();
    };
    this.onKeyUpBound = (e) => this.keys.delete(e.code);
    this.onBlurBound = () => {
      this.keys.clear();
      this.isDragging = false;
    };

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    dom.addEventListener('wheel', this.onWheelBound, { passive: false });
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('visibilitychange', this.onVisibilityBound);

    this.resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(320, Math.floor(entry.contentRect.width));
      const h = Math.max(240, Math.floor(entry.contentRect.height));
      if (w !== this.width || h !== this.height) {
        this.width = w;
        this.height = h;
        this.renderer.setSize(w, h);
        this.updateCameraProjection();
        this.renderer.render(this.scene, this.camera);
      }
    });
    this.resizeObserver.observe(container);

    this.lastTimeMs = performance.now();
    this.tick();
  }

  public setZoomStep(delta: number) {
    this.targetZoom = Math.max(0.68, Math.min(2.1, this.targetZoom + delta));
  }

  public resetCamera() {
    this.panTarget.set(-0.3, 0.4, -0.4);
    this.targetZoom = 1.0;
  }

  public applyAnimationSettings(quality: 'low' | 'high', reduceMotion: boolean) {
    this.animationQuality = quality;
    this.reduceMotion = reduceMotion;
    this.animStride = reduceMotion || quality === 'low' ? 3 : this.quality === 'high' ? 1 : this.quality === 'balanced' ? 2 : 3;
  }

  public applyGraphicsQuality(quality: RenderQuality) {
    this.quality = quality === 'high' || quality === 'balanced' || quality === 'low' ? quality : 'balanced';
    this.animStride = this.reduceMotion || this.animationQuality === 'low' ? 3 : this.quality === 'high' ? 1 : this.quality === 'balanced' ? 2 : 3;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    this.renderer.shadowMap.enabled = this.quality !== 'low';
    this.renderer.setPixelRatio(this.quality === 'high' ? Math.min(dpr, 2) : this.quality === 'balanced' ? Math.min(dpr, 1.5) : 1);
    if (this.sunLight?.shadow) {
      const size = this.quality === 'high' ? 2048 : this.quality === 'balanced' ? 1024 : 512;
      if (this.sunLight.shadow.mapSize.x !== size) {
        this.sunLight.shadow.mapSize.set(size, size);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null as unknown as THREE.WebGLRenderTarget;
      }
    }
    // Lower tier also trims the shadow-casting distance.
    this.sunLight.shadow.camera.far = this.quality === 'high' ? 60 : this.quality === 'balanced' ? 46 : 36;
    this.sunLight.shadow.camera.updateProjectionMatrix();
  }

  /** QA hook: live renderer counters (used by the browser performance procedure). */
  public getRenderStats() {
    const info = this.renderer.info;
    return {
      quality: this.quality,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      pixelRatio: this.renderer.getPixelRatio(),
      shadowsEnabled: this.renderer.shadowMap.enabled,
      characters: this.empRigs.size + (this.ceoRig ? 1 : 0),
      animStride: this.animStride,
    };
  }

  private updateCameraProjection() {
    const aspect = this.width / this.height;
    const baseFrustum = aspect < 0.85 ? 28.5 : aspect < 1.1 ? 22 : this.frustumSize;
    const h = baseFrustum / this.zoom;
    const w = h * aspect;
    this.camera.left = -w / 2;
    this.camera.right = w / 2;
    this.camera.top = h / 2;
    this.camera.bottom = -h / 2;
    this.camera.updateProjectionMatrix();
  }

  private updateCameraTransform(dt: number) {
    const mode = this.cb.getScreenMode();
    if (mode === 'title') {
      this.titleOrbit += dt * 0.16;
      const ox = Math.sin(this.titleOrbit) * 2.4;
      const oz = Math.cos(this.titleOrbit * 0.7) * 1.2;
      this.camera.position.set(17 + ox, 16.5, 19 + oz);
      this.camera.lookAt(-0.5, 0.6, -0.5);
      this.zoom = THREE.MathUtils.damp(this.zoom, this.width < 640 ? 0.8 : 0.96, 4, dt || 0.016);
      this.updateCameraProjection();
      return;
    }

    // Keyboard camera pan (WASD / Arrows)
    const panSpeed = 9.0 / this.zoom;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) {
      this.panTarget.x -= panSpeed * dt * 0.7;
      this.panTarget.z -= panSpeed * dt * 0.7;
    }
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) {
      this.panTarget.x += panSpeed * dt * 0.7;
      this.panTarget.z += panSpeed * dt * 0.7;
    }
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) {
      this.panTarget.x -= panSpeed * dt * 0.7;
      this.panTarget.z += panSpeed * dt * 0.7;
    }
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) {
      this.panTarget.x += panSpeed * dt * 0.7;
      this.panTarget.z -= panSpeed * dt * 0.7;
    }

    this.panTarget.x = Math.max(-9, Math.min(9, this.panTarget.x));
    this.panTarget.z = Math.max(-7, Math.min(7, this.panTarget.z));

    const stateNow = this.cb.getState();
    const desiredY = floorHeightFor(stateNow.viewFloorId ?? 'floor_1');
    this.panTarget.y = desiredY;
    const k = 1 - Math.exp(-9 * Math.max(dt, 0.001));
    this.curPan.lerp(this.panTarget, k);
    this.zoom = THREE.MathUtils.lerp(this.zoom, this.targetZoom, k);
    this.updateCameraProjection();

    this.camera.position.set(this.curPan.x + 17.5, 16.5 + this.curPan.y, this.curPan.z + 18.5);
    this.camera.lookAt(this.curPan.x, this.curPan.y, this.curPan.z);
  }

  private handlePointerDown(e: PointerEvent) {
    if (this.cb.getScreenMode() !== 'playing') return;
    this.isDragging = true;
    this.dragMoved = false;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  }

  private handlePointerMove(e: PointerEvent) {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    const factor = (this.frustumSize / this.zoom) / Math.max(300, this.height);
    // Project screen drag onto isometric floor plane
    const rightX = 0.707;
    const rightZ = -0.707;
    const fwdX = -0.707;
    const fwdZ = -0.707;
    this.panTarget.x -= (dx * rightX - dy * fwdX) * factor * 1.15;
    this.panTarget.z -= (dx * rightZ - dy * fwdZ) * factor * 1.15;
  }

  private handlePointerUp(e: PointerEvent) {
    if (!this.isDragging) return;
    this.isDragging = false;
    if (!this.dragMoved && this.cb.getScreenMode() === 'playing') {
      this.pickAt(e.clientX, e.clientY);
    }
  }

  private handleWheel(e: WheelEvent) {
    if (this.cb.getScreenMode() !== 'playing') return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    this.targetZoom = Math.max(0.68, Math.min(2.1, this.targetZoom + delta));
  }

  private pickAt(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false).filter((h) => {
      if (h.object.userData.pickType === 'workstation' && h.object.userData.unlocked === false) return false;
      return true;
    });
    if (hits.length === 0) return;

    // Prefer employee over workstation if both overlap
    const empHit = hits.find((h) => h.object.userData.pickType === 'employee');
    const ceoHit = hits.find((h) => h.object.userData.pickType === 'ceo');
    const hit = ceoHit ?? empHit ?? hits[0];
    const { pickType, id } = hit.object.userData;
    if (pickType === 'ceo') {
      this.cb.onSelectCeo?.();
    } else if (pickType === 'employee' && typeof id === 'string') {
      this.cb.onSelectEmployee(id);
    } else if (pickType === 'workstation' && typeof id === 'string') {
      this.cb.onSelectWorkstation(id);
    }
  }

  private syncEntities(state: GameState) {
    // Workstations
    const viewedFloor = state.viewFloorId ?? 'floor_1';
    if (this.envGroup) {
      this.envGroup.visible = viewedFloor === 'floor_1';
      if (this.upperFloor2) this.upperFloor2.visible = viewedFloor === 'floor_2';
      if (this.upperFloor3) this.upperFloor3.visible = viewedFloor === 'floor_3';
    }
    state.workstations.forEach((ws, idx) => {
      let rig = this.wsRigs.get(ws.id);
      if (!rig) {
        const deptTexIdx: Record<string, number> = { development: 1, it: 1, finance: 0, management: 0, sales: 0, marketing: 2, rnd: 2, hr: 3, operations: 3, support: 3 };
        rig = buildWorkstationModel(
          ws,
          this.monitorTextures[(deptTexIdx[ws.departmentId] ?? idx) % this.monitorTextures.length],
          this.renderer.capabilities.getMaxAnisotropy()
        );
        this.wsRigs.set(ws.id, rig);
        this.scene.add(rig.root);
        this.pickables.push(rig.hitBox);
      }
      rig.root.visible = ws.unlocked && (ws.floorId ?? 'floor_1') === viewedFloor;
      rig.root.position.y = floorHeightFor(ws.floorId ?? 'floor_1');
      rig.hitBox.visible = false;
      rig.hitBox.userData.unlocked = ws.unlocked;
      applyWorkstationUpgradeVisuals(rig, ws);
    });

    // Extra decor plants & facility upgrades unlock visually
    this.plantSet.decorMeshes.forEach((p, idx) => {
      p.visible = state.officeUpgrades.decorLevel >= idx + 2;
    });
    this.plantSet.serverExtraRack.visible = state.officeUpgrades.powerLevel >= 2;
    this.plantSet.meetingUpgradeProps.visible = state.officeUpgrades.meetingRoomLevel >= 2;
    this.plantSet.securityTerminal.visible = state.officeUpgrades.securityLevel >= 2;

    // Employees
    const activeIds = new Set<string>();
    state.employees.forEach((emp) => {
      activeIds.add(emp.id);
      let rig = this.empRigs.get(emp.id);
      if (!rig) {
        rig = buildCharacterModel(emp.id, emp.appearance, this.shadowTex);
        this.empRigs.set(emp.id, rig);
        this.scene.add(rig.root);
        this.pickables.push(rig.hitBox);
      }
    });

    // Phase 03: CEO character — built once from the CEO profile, never an employee record.
    const ceoProfile = state.phase3?.ceo;
    if (ceoProfile) {
      if (!this.ceoRig) {
        this.ceoRig = buildCharacterModel('ceo', ceoProfile.appearance, this.shadowTex);
        this.ceoRig.root.userData = { pickType: 'ceo', id: 'ceo' };
        this.ceoRig.hitBox.userData = { pickType: 'ceo', id: 'ceo' };
        this.scene.add(this.ceoRig.root);
        this.pickables.push(this.ceoRig.hitBox);
      }
      const onFloor1 = (state.viewFloorId ?? 'floor_1') === 'floor_1';
      this.ceoRig.root.visible = onFloor1;
    } else if (this.ceoRig) {
      this.scene.remove(this.ceoRig.root);
      this.pickables = this.pickables.filter((p) => p !== this.ceoRig!.hitBox);
      this.ceoRig = null;
    }

    // Remove fired employees cleanly
    for (const [id, rig] of this.empRigs.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.root);
        this.pickables = this.pickables.filter((p) => p !== rig.hitBox);
        this.empRigs.delete(id);
      }
    }
  }

  private updateDayNightLighting(hour: number, outageDim = false) {
    // Smooth lighting transitions across Morning / Day / Sunset / Night
    let nightFactor = 0;
    let sunsetFactor = 0;
    if (hour >= 19.5 || hour < 6.0) {
      nightFactor = 1;
    } else if (hour >= 17.0 && hour < 19.5) {
      const t = (hour - 17.0) / 2.5;
      sunsetFactor = Math.sin(t * Math.PI);
      nightFactor = t;
    } else if (hour >= 6.0 && hour < 8.0) {
      const t = (hour - 6.0) / 2.0;
      sunsetFactor = Math.sin(t * Math.PI) * 0.7;
      nightFactor = 1 - t;
    }

    _curBg.copy(_dayBg).lerp(_nightBg, nightFactor);
    if (sunsetFactor > 0.01) _curBg.lerp(_sunsetBg, sunsetFactor * 0.65);
    (this.scene.background as THREE.Color).copy(_curBg);
    (this.scene.fog as THREE.Fog).color.copy(_curBg);

    _curSun.copy(_sunDay).lerp(_sunNight, nightFactor);
    if (sunsetFactor > 0.01) _curSun.lerp(_sunSunset, sunsetFactor * 0.75);
    this.sunLight.color.copy(_curSun);
    this.sunLight.intensity = THREE.MathUtils.lerp(1.25, 0.22, nightFactor) * (outageDim ? 0.35 : 1);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.85, 0.2, nightFactor) * (outageDim ? 0.4 : 1);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.72, 0.16, nightFactor) * (outageDim ? 0.4 : 1);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.02, 0.78, nightFactor);
    this.nightFillLight.intensity = THREE.MathUtils.lerp(0.0, 2.8, nightFactor);

    for (const mat of this.plantSet.nightWindowMats) {
      mat.emissive.set(nightFactor > 0.5 ? '#1e3a8a' : '#38bdf8');
      mat.emissiveIntensity = THREE.MathUtils.lerp(0.2, 0.65, nightFactor);
    }
    for (const mat of this.plantSet.lampMats) {
      mat.emissiveIntensity = THREE.MathUtils.lerp(0.28, 1.2, nightFactor);
    }
  }

  private animateCharacters(state: GameState, nowSec: number) {
    if (this.reduceMotion || this.animationQuality === 'low') nowSec = 0;
    const sel = this.cb.getSelection();
    this.animFrame = (this.animFrame + 1) % 6;
    let idx = 0;
    for (const emp of state.employees) {
      idx += 1;
      const rig = this.empRigs.get(emp.id);
      if (!rig) continue;

      const viewedFloor = state.viewFloorId ?? 'floor_1';
      const empFloor = emp.floorId ?? 'floor_1';
      const inElevator = emp.state === 'using_elevator';
      let baseY = floorHeightFor(empFloor);
      if (inElevator && emp.elevatorFromFloorId && emp.elevatorToFloorId) {
        baseY = THREE.MathUtils.lerp(floorHeightFor(emp.elevatorFromFloorId), floorHeightFor(emp.elevatorToFloorId), emp.rideProgress ?? 0);
      }
      rig.root.visible = emp.state !== 'off_duty' && (empFloor === viewedFloor || inElevator);
      // Perf: never spend animation work on hidden rigs, and stagger the rest by quality tier.
      if (!rig.root.visible) continue;
      if (this.animStride > 1 && (this.animFrame + idx) % this.animStride !== 0) continue;
      rig.root.position.set(emp.position2D.x, baseY, emp.position2D.z);
      rig.root.rotation.y = emp.facingRad;
      rig.selectRing.visible = sel.type === 'employee' && sel.id === emp.id;
      rig.coffeeCup.visible = emp.state === 'drinking_coffee' || emp.state === 'drinking_water' || emp.state === 'eating';
      rig.armL.rotation.z = 0; rig.armR.rotation.z = 0;

      if (emp.seated || emp.state === 'working' || emp.state === 'thinking') {
        rig.bodyGroup.position.y = -0.06;
        rig.legL.rotation.x = -1.35;
        rig.legR.rotation.x = -1.35;
        if (emp.state === 'working') {
          const t = emp.workAnimTime * 11;
          rig.armL.rotation.x = -0.95 + Math.sin(t) * 0.14;
          rig.armR.rotation.x = -0.95 + Math.cos(t * 1.15) * 0.14;
          rig.headGroup.rotation.x = 0.08 + Math.sin(t * 0.25) * 0.04;
          rig.headGroup.rotation.y = Math.sin(nowSec * 1.3 + emp.walkPhase) * 0.08;
        } else {
          // Thinking pose: hand lifted toward chin
          rig.armR.rotation.x = -1.55;
          rig.armL.rotation.x = -0.65;
          rig.headGroup.rotation.x = -0.08;
          rig.headGroup.rotation.y = Math.sin(nowSec * 2 + emp.walkPhase) * 0.15;
        }
      } else if (emp.state === 'walking' || emp.state === 'leaving_office') {
        const p = emp.walkPhase;
        rig.bodyGroup.position.y = Math.abs(Math.sin(p)) * 0.07;
        rig.legL.rotation.x = Math.sin(p) * 0.58;
        rig.legR.rotation.x = -Math.sin(p) * 0.58;
        rig.armL.rotation.x = -Math.sin(p) * 0.48;
        rig.armR.rotation.x = Math.sin(p) * 0.48;
        rig.headGroup.rotation.x = 0;
        rig.headGroup.rotation.y = 0;
      } else if (emp.state === 'drinking_coffee') {
        rig.bodyGroup.position.y = 0;
        rig.legL.rotation.x = 0;
        rig.legR.rotation.x = 0;
        rig.armL.rotation.x = -0.15;
        rig.armR.rotation.x = -1.35 + Math.sin(nowSec * 3.5) * 0.25;
        rig.headGroup.rotation.x = -0.12 + Math.sin(nowSec * 3.5) * 0.06;
      } else if (emp.state === 'talking' || emp.state === 'gossiping' || emp.state === 'meeting_manager') {
        rig.bodyGroup.position.y = Math.sin(nowSec * 4 + emp.walkPhase) * 0.025;
        rig.legL.rotation.x = 0;
        rig.legR.rotation.x = 0;
        rig.armL.rotation.x = -0.55 + Math.sin(nowSec * 6) * 0.25;
        rig.armR.rotation.x = -0.45 + Math.cos(nowSec * 5) * 0.28;
        rig.headGroup.rotation.y = Math.sin(nowSec * 3.2) * 0.18;
      } else if (emp.state === 'using_elevator') {
        rig.bodyGroup.position.y = 0;
        rig.legL.rotation.x = 0; rig.legR.rotation.x = 0;
        rig.armL.rotation.x = -0.08; rig.armR.rotation.x = -0.08;
        rig.headGroup.rotation.x = -0.18;
        rig.headGroup.rotation.y = Math.sin(nowSec * 1.2 + emp.walkPhase) * 0.12;
      } else if (emp.state === 'drinking_water') {
        rig.bodyGroup.position.y = 0;
        rig.legL.rotation.x = 0; rig.legR.rotation.x = 0;
        rig.armL.rotation.x = -0.12;
        rig.armR.rotation.x = -1.5 + Math.sin(nowSec * 2.4) * 0.18;
        rig.headGroup.rotation.x = -0.2;
      } else if (emp.state === 'eating') {
        rig.bodyGroup.position.y = Math.sin(nowSec * 3 + emp.walkPhase) * 0.02;
        rig.legL.rotation.x = 0; rig.legR.rotation.x = 0;
        rig.armL.rotation.x = -0.7 + Math.sin(nowSec * 2.6) * 0.12;
        rig.armR.rotation.x = -1.25 + Math.sin(nowSec * 2.6 + 1) * 0.3;
        rig.headGroup.rotation.x = 0.12 + Math.sin(nowSec * 2.6) * 0.08;
      } else if (emp.state === 'relaxing') {
        rig.bodyGroup.position.y = 0;
        rig.legL.rotation.x = 0.12; rig.legR.rotation.x = -0.08;
        rig.armL.rotation.x = -0.75; rig.armR.rotation.x = -0.75;
        rig.armL.rotation.z = 0.55; rig.armR.rotation.z = -0.55;
        rig.headGroup.rotation.z = 0.12;
        rig.headGroup.rotation.x = -0.06;
      } else if (emp.state === 'checking_phone') {
        rig.bodyGroup.position.y = 0;
        rig.legL.rotation.x = 0; rig.legR.rotation.x = 0;
        rig.armL.rotation.x = -0.15;
        rig.armR.rotation.x = -1.05; rig.armR.rotation.z = -0.25;
        rig.headGroup.rotation.x = 0.38;
      } else {
        rig.bodyGroup.position.y = Math.sin(nowSec * 2 + emp.walkPhase) * 0.015;
        rig.legL.rotation.x = 0;
        rig.legR.rotation.x = 0;
        rig.armL.rotation.x = -0.05;
        rig.armR.rotation.x = -0.05;
        rig.headGroup.rotation.x = 0;
        rig.headGroup.rotation.y = 0;
      }
    }
  }

  private broadcastBubbles(state: GameState, dt: number) {
    // Advance floating income gains
    for (let i = this.gains3D.length - 1; i >= 0; i--) {
      const g = this.gains3D[i];
      g.life += dt;
      g.pos.y += g.vy * dt;
      if (g.life >= g.maxLife) this.gains3D.splice(i, 1);
    }

    this.bubbleBroadcastAcc += dt;
    if (this.bubbleBroadcastAcc < 0.065) return; // ~15Hz UI bubble update (smooth & light!)
    this.bubbleBroadcastAcc = 0;

    const mode = this.cb.getScreenMode();
    if (mode !== 'playing' || !state.settings.showBubbles) {
      this.cb.onBubblesUpdate([], []);
      return;
    }

    const sel = this.cb.getSelection();
    const projected: ProjectedBubble[] = [];

    const isNarrow = this.width < 640;
    const maxBubbles = isNarrow ? 2 : 5;
    const padX = isNarrow ? 96 : 48;

    // Cap visible bubbles to avoid clutter (selected / request / complaint first!)
    const viewedFloorB = state.viewFloorId ?? 'floor_1';
    const candidates = state.employees
      .filter((e) => e.state !== 'off_duty' && e.bubble && ((e.floorId ?? 'floor_1') === viewedFloorB || e.state === 'using_elevator'))
      .sort((a, b) => {
        const prio = (e: typeof a) =>
          (sel.type === 'employee' && sel.id === e.id ? 10 : 0) +
          (e.bubble?.kind === 'request' ? 6 : e.bubble?.kind === 'complaint' ? 5 : e.bubble?.kind === 'speech' ? 3 : 1);
        return prio(b) - prio(a);
      })
      .slice(0, maxBubbles);

    for (const emp of candidates) {
      _projVec.set(emp.position2D.x, 1.98 + floorHeightFor(emp.floorId ?? 'floor_1'), emp.position2D.z);
      _projVec.project(this.camera);
      if (_projVec.z < -1 || _projVec.z > 1) continue;
      const sx = ((_projVec.x + 1) / 2) * this.width;
      const sy = ((-_projVec.y + 1) / 2) * this.height;
      if (sx < padX || sx > this.width - padX || sy < 72 || sy > this.height - 96) continue;
      projected.push({
        employeeId: emp.id,
        x: Math.round(sx),
        y: Math.round(sy),
        bubble: emp.bubble!,
        isSelected: sel.type === 'employee' && sel.id === emp.id,
      });
    }

    const gains: FloatingGain[] = [];
    for (const g of this.gains3D) {
      _projVec.copy(g.pos).project(this.camera);
      if (_projVec.z < -1 || _projVec.z > 1) continue;
      gains.push({
        id: g.id,
        x: Math.round(((_projVec.x + 1) / 2) * this.width),
        y: Math.round(((-_projVec.y + 1) / 2) * this.height),
        text: g.text,
        opacity: Math.max(0, 1 - g.life / g.maxLife),
      });
    }

    this.cb.onBubblesUpdate(projected, gains);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  /** CEO animation: walks the office floor, sits at the executive desk, attends meetings. */
  private animateCeo(state: GameState, nowSec: number) {
    const rig = this.ceoRig;
    const ceo = state.phase3?.ceo;
    if (!rig || !ceo) return;
    const walking = ceo.activity === 'walking';
    rig.root.position.set(ceo.position.x, 0, ceo.position.z);
    rig.root.rotation.y = ceo.facingRad;
    rig.selectRing.visible = hasCeoSelection(this.cb.getSelection());
    rig.coffeeCup.visible = false;

    if (walking) {
      const p = ceo.walkPhase;
      rig.bodyGroup.position.y = Math.abs(Math.sin(p)) * 0.07;
      rig.legL.rotation.x = Math.sin(p) * 0.58;
      rig.legR.rotation.x = -Math.sin(p) * 0.58;
      rig.armL.rotation.x = -Math.sin(p) * 0.48;
      rig.armR.rotation.x = Math.sin(p) * 0.48;
      rig.headGroup.rotation.x = 0;
      rig.headGroup.rotation.y = 0;
    } else if (ceo.seated) {
      rig.bodyGroup.position.y = -0.06;
      rig.legL.rotation.x = -1.35;
      rig.legR.rotation.x = -1.35;
      if (ceo.activity === 'using_computer' || ceo.activity === 'reviewing_reports') {
        const t = nowSec * 9;
        rig.armL.rotation.x = -0.95 + Math.sin(t) * 0.12;
        rig.armR.rotation.x = -0.95 + Math.cos(t * 1.1) * 0.12;
        rig.headGroup.rotation.x = 0.06;
      } else if (ceo.activity === 'reading_documents') {
        rig.armL.rotation.x = -1.15;
        rig.armR.rotation.x = -1.15;
        rig.headGroup.rotation.x = 0.18;
      } else {
        rig.armL.rotation.x = -0.55;
        rig.armR.rotation.x = -0.55;
        rig.headGroup.rotation.x = -0.04;
        rig.headGroup.rotation.y = Math.sin(nowSec * 0.9) * 0.12;
      }
    } else {
      // Standing / in a meeting: subtle idle sway.
      rig.bodyGroup.position.y = 0;
      rig.legL.rotation.x = 0;
      rig.legR.rotation.x = 0;
      rig.armL.rotation.x = Math.sin(nowSec * 1.6) * 0.12;
      rig.armR.rotation.x = -Math.sin(nowSec * 1.6) * 0.12;
      rig.headGroup.rotation.x = 0;
      rig.headGroup.rotation.y = Math.sin(nowSec * 1.1) * 0.2;
    }
  }

  private animateEnvironment(state: GameState, nowSec: number, dt: number) {
    if (this.reduceMotion || this.animationQuality === 'low') { nowSec = 0; dt = 0; }
    // 1. Moving outdoor cars on front road
    for (const car of this.plantSet.movingCars) {
      car.group.position.x += car.speed * car.dir * dt;
      if (car.dir === 1 && car.group.position.x > 34) car.group.position.x = -34;
      if (car.dir === -1 && car.group.position.x < -34) car.group.position.x = 34;
    }

    // 2. Subtle breeze sway on indoor potted plants
    this.plantSet.swayPlants.forEach((p, idx) => {
      if (!p.visible) return;
      p.rotation.z = Math.sin(nowSec * 1.4 + idx * 1.1) * 0.025;
    });

    // 3. Server room blinking LEDs (red/amber alarm pulse during server_outage event!)
    const outage = state.activeEvents.some((e) => !e.resolved && e.kind === 'server_outage') || Boolean(state.infrastructure?.active);
    this.plantSet.serverLedMats.forEach((mat, idx) => {
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * (outage ? 10 : 3.2) + idx * 1.4);
      if (outage) {
        mat.color.set('#ef4444');
        mat.emissive.set('#ef4444');
        mat.emissiveIntensity = 0.4 + pulse * 1.6;
      } else {
        const col = idx % 2 === 0 ? '#22c55e' : '#38bdf8';
        mat.color.set(col);
        mat.emissive.set(col);
        mat.emissiveIntensity = 0.55 + pulse * 0.9;
      }
    });
  }

  private tick = () => {
    if (this.disposed) return;

    // Pause simulation & GPU rendering when browser tab is hidden
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      this.lastTimeMs = performance.now();
      this.frameId = window.setTimeout(this.tick, 250);
      return;
    }

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimeMs) / 1000);
    const dt = Math.min(rawDt, 0.05);
    this.lastTimeMs = now;

    const gains = this.cb.onTickSimulation(dt);
    if (gains.length > 0) {
      for (const g of gains) {
        this.gains3D.push({
          id: this.nextGainId++,
          pos: new THREE.Vector3(g.x, (g as any).y ?? 1.55, g.z),
          vy: 0.9,
          life: 0,
          maxLife: 1.5,
          text: `+$${Math.round(g.revenue).toLocaleString('en-US')}`,
        });
      }
    }

    if (this.hidden) {
      // Tab is in the background: drop the frame entirely (the simulation itself is
      // paused/throttled by App, and dt is clamped on resume so nothing teleports).
      this.renderer.render(this.scene, this.camera);
      this.frameId = requestAnimationFrame(this.tick);
      return;
    }

    const state = this.cb.getState();
    this.syncEntities(state);
    this.updateCameraTransform(dt);
    this.updateDayNightLighting(state.clock.hour, Boolean(state.infrastructure?.active && !state.infrastructure.generatorOwned));
    this.animateEnvironment(state, now / 1000, dt);
    this.animateCharacters(state, now / 1000);
    this.animateCeo(state, now / 1000);
    this.broadcastBubbles(state, dt);

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    dom.removeEventListener('wheel', this.onWheelBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('visibilitychange', this.onVisibilityBound);
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
