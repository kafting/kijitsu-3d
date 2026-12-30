import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  getThemeById,
  generateVesselLevel,
  createVesselTextures,
  createStoneTextures,
  sampleProfile,
  surfacePoint,
  surfaceNormal,
} from './vessels.js';

const WALL_THICKNESS = 0.088;
const MAX_VISIBLE_TRAY = 6;
const SNAP_SCREEN_DIST_PX = 86;

const HOLO_VERT = `
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying float vLocalY;
  void main() {
    vLocalY = position.y;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BEAM_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BEAM_FRAG = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float fade = pow(1.0 - vUv.y, 1.8) * smoothstep(0.0, 0.14, vUv.y);
    gl_FragColor = vec4(uColor, fade * uOpacity);
  }
`;

const HOLO_FRAG = `
  uniform vec3 uColor;
  uniform vec3 uRimColor;
  uniform float uTime;
  uniform float uOpacity;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying float vLocalY;
  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = abs(dot(normalize(vNormalWorld), V));
    float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.15);
    float scan = 0.86 + 0.14 * sin(vLocalY * 26.0 - uTime * 2.4);
    float fine = 0.94 + 0.06 * sin(vLocalY * 95.0 + uTime * 4.5);
    float pulse = 0.92 + 0.08 * sin(uTime * 1.9);
    vec3 col = mix(uColor, uRimColor, fresnel * 0.85) * scan * fine * pulse;
    float alpha = (0.14 + fresnel * 0.72) * scan * uOpacity;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
  }
`;

function shortestAngleDiff(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function createGlowSpriteTexture(innerRgba, midRgba) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, innerRgba);
  g.addColorStop(0.45, midRgba);
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRingGlowTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size * 0.49);
  g.addColorStop(0.0, 'rgba(102,242,255,0.28)');
  g.addColorStop(0.54, 'rgba(102,242,255,0.06)');
  g.addColorStop(0.68, 'rgba(200,252,255,0.92)');
  g.addColorStop(0.76, 'rgba(102,242,255,0.45)');
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function pushTri(pos, norm, uv, a, b, c, na, nb, nc, ua, ub, uc, expectedOutward) {
  const ab = new THREE.Vector3().subVectors(b, a);
  const ac = new THREE.Vector3().subVectors(c, a);
  const fn = new THREE.Vector3().crossVectors(ab, ac);
  if (fn.dot(expectedOutward) < 0) {
    // Flip winding so front-face points along expectedOutward
    pos.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
    norm.push(na.x, na.y, na.z, nc.x, nc.y, nc.z, nb.x, nb.y, nb.z);
    uv.push(ua.x, ua.y, uc.x, uc.y, ub.x, ub.y);
  } else {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    norm.push(na.x, na.y, na.z, nb.x, nb.y, nb.z, nc.x, nc.y, nc.z);
    uv.push(ua.x, ua.y, ub.x, ub.y, uc.x, uc.y);
  }
}

export class KijitsuGame {
  constructor({ canvas, container, sound, initialLevel = 1, themeId = 'amphora', callbacks = {} }) {
    this.canvas = canvas;
    this.container = container;
    this.sound = sound;
    this.callbacks = callbacks;

    this.mode = 'menu'; // 'menu' | 'playing' | 'win'
    this.level = Math.max(1, initialLevel);
    this.theme = getThemeById(themeId);

    this.levelData = null;
    this.shards = []; // runtime shard records
    this.placedCount = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.hintShardId = null;
    this.hoveredShardId = null;

    // Free 360° vase orbit state (NEVER snaps back!)
    this.vaseYaw = 0.0;
    this.velYaw = 0.0;
    this.targetYaw = null;
    this.isAutoOrbiting = false;
    this.pitch = 0.18;
    this.camDist = 10.2;
    this.targetCamDist = 10.2;
    this.shakeTime = 0;
    this.shakeMag = 0;

    // Input state
    this.activePointers = new Map();
    this.dragMode = 'none'; // 'none' | 'orbit' | 'shard'
    this.draggedShard = null;
    this.dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this.dragStartScreen = { x: 0, y: 0 };
    this.lastPointer = { x: 0, y: 0 };
    this.lastPinchDist = null;
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();

    // FX pools
    this.sparks = [];
    this.shockwaves = [];
    this.confetti = [];
    this.ambientMotes = [];
    this.flyAnims = []; // active smooth snap / golden restore flights

    this.holoOpacity = 1.0;
    this.targetHoloOpacity = 1.0;

    this._initScene();
    this._initBackdropAndAltar();
    this._initAmbientMotes();
    this._bindEvents();

    this.loadLevel(this.level, { keepMode: true });

    this._lastTime = performance.now();
    this._rafId = null;
    this._loop(this._lastTime);
  }

  _initScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();

    // Studio IBL reflections for glossy painted ceramics & gleaming 24K gold seams
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.62;

    this.camera = new THREE.PerspectiveCamera(40, 9 / 16, 0.1, 80);
    this.camera.position.set(0, 1.35, this.camDist);
    this.camera.lookAt(0, -0.05, 0);

    // Three-point ancient sanctuary lighting
    this.hemiLight = new THREE.HemisphereLight(0xd9f7ff, 0x3a3222, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(new THREE.Color(this.theme.sunColor), 2.15);
    this.sunLight.position.set(5.2, 8.8, 6.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.03;
    this.sunLight.shadow.radius = 4;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 26;
    const sh = 4.6;
    this.sunLight.shadow.camera.left = -sh;
    this.sunLight.shadow.camera.right = sh;
    this.sunLight.shadow.camera.top = sh;
    this.sunLight.shadow.camera.bottom = -sh;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
    this.sunLight.target.position.set(0, -0.4, 0);

    this.rimLight = new THREE.DirectionalLight(0x7beeff, 0.9);
    this.rimLight.position.set(-5.5, 4.0, -4.5);
    this.scene.add(this.rimLight);

    this.altarGlowLight = new THREE.PointLight(new THREE.Color(this.theme.holoColor), 2.4, 9, 1.5);
    this.altarGlowLight.position.set(0, -1.55, 0.8);
    this.scene.add(this.altarGlowLight);

    // Root scene groups
    this.envGroup = new THREE.Group();
    this.altarGroup = new THREE.Group();
    this.vaseGroup = new THREE.Group();
    this.trayGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.scene.add(this.envGroup, this.altarGroup, this.vaseGroup, this.trayGroup, this.fxGroup);

    // Shared glow sprite textures
    this.auraTex = createGlowSpriteTexture('rgba(168,125,255,0.68)', 'rgba(85,220,255,0.28)');
    this.goldAuraTex = createGlowSpriteTexture('rgba(255,232,120,0.92)', 'rgba(255,180,45,0.38)');
    this.ringGlowTex = createRingGlowTexture();

    // Shared FX geometries
    this.sparkGeo = new THREE.OctahedronGeometry(0.065, 0);
    this.confettiGeo = new THREE.PlaneGeometry(0.14, 0.24);
    this.shockwaveGeo = new THREE.RingGeometry(0.28, 0.38, 32);

    this._handleResize();
  }

  _initBackdropAndAltar() {
    // 1. Distant atmospheric temple columns (left & right framing like the reference!)
    this.columnMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.stoneDark),
      roughness: 0.92,
      metalness: 0.04,
      transparent: true,
      opacity: 0.42,
    });
    const colPositions = [
      [-4.1, 0.2, -5.8, 0.48, 8.6],
      [-2.8, 0.6, -7.2, 0.36, 9.2],
      [4.0, 0.1, -5.6, 0.50, 8.8],
      [2.7, 0.5, -7.6, 0.38, 9.4],
    ];
    for (const [x, y, z, r, h] of colPositions) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, h, 14), this.columnMat);
      col.position.set(x, y, z);
      this.envGroup.add(col);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(r * 2.5, 0.32, r * 2.5), this.columnMat);
      cap.position.set(x, y + h * 0.5 + 0.12, z);
      this.envGroup.add(cap);
    }

    // 2. Stepped 3-Tier Carved Ancient Travertine Altar Plinth
    this.stoneTex = createStoneTextures(this.theme);
    this.stoneMat = new THREE.MeshStandardMaterial({
      map: this.stoneTex,
      roughness: 0.84,
      metalness: 0.05,
    });
    this.stoneTrimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.stoneBase),
      roughness: 0.78,
      metalness: 0.08,
    });

    const altarY = -1.78;
    this.altarGroup.position.set(0, altarY, 0);

    // Tier 1 (top altar plate)
    const t1 = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.48, 0.26, 40), this.stoneMat);
    t1.position.y = 0.0;
    t1.receiveShadow = true;
    t1.castShadow = true;
    this.altarGroup.add(t1);

    // Carved gold/stone collar around top lip
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.045, 10, 48), this.stoneTrimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.12;
    this.altarGroup.add(rim);

    // Tier 2
    const t2 = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.84, 0.30, 40), this.stoneMat);
    t2.position.y = -0.26;
    t2.receiveShadow = true;
    t2.castShadow = true;
    this.altarGroup.add(t2);

    // Tier 3 (wide base)
    const t3 = new THREE.Mesh(new THREE.CylinderGeometry(2.12, 2.28, 0.42, 40), this.stoneMat);
    t3.position.y = -0.58;
    t3.receiveShadow = true;
    this.altarGroup.add(t3);

    // Glowing holographic reflection ring on top of altar
    this.holoRingMat = new THREE.MeshBasicMaterial({
      map: this.ringGlowTex,
      color: new THREE.Color(this.theme.holoColor),
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.holoRing = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 2.15), this.holoRingMat);
    this.holoRing.rotation.x = -Math.PI / 2;
    this.holoRing.position.y = 0.145;
    this.altarGroup.add(this.holoRing);

    // Upward soft fading holographic projection cone (no hard top edge!)
    this.beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(this.theme.holoColor) },
        uOpacity: { value: 0.18 },
      },
      vertexShader: BEAM_VERT,
      fragmentShader: BEAM_FRAG,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 0.96, 2.5, 32, 1, true), this.beamMat);
    beam.position.y = 1.38;
    this.altarGroup.add(beam);

    // 3D moss tufts & ivy vine leaves draped around stone tiers
    this.mossMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.mossColor),
      roughness: 0.9,
      metalness: 0.02,
    });
    const leafGeo = new THREE.DodecahedronGeometry(0.11, 0);
    const mossAngles = [0.2, 0.48, 0.92, 1.45, 2.1, 2.65, 3.05, 3.6, 4.35, 5.1, 5.7];
    mossAngles.forEach((ang, i) => {
      const tierR = i % 2 === 0 ? 1.56 : 1.94;
      const tierY = i % 2 === 0 ? -0.11 : -0.39;
      for (let k = 0; k < 3; k++) {
        const a = ang + k * 0.11;
        const m = new THREE.Mesh(leafGeo, this.mossMat);
        m.position.set(Math.cos(a) * tierR, tierY - k * 0.055, Math.sin(a) * tierR);
        m.scale.set(1.3 - k * 0.2, 0.65, 1.1 - k * 0.15);
        this.altarGroup.add(m);
      }
    });
  }

  _initAmbientMotes() {
    const geo = new THREE.SphereGeometry(0.032, 6, 6);
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0x9bf8ff : 0xffdf78,
        transparent: true,
        opacity: 0.35 + Math.random() * 0.45,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const ang = Math.random() * Math.PI * 2;
      const r = 1.6 + Math.random() * 2.2;
      const baseY = -1.6 + Math.random() * 4.4;
      mesh.position.set(Math.cos(ang) * r, baseY, Math.sin(ang) * r * 0.7 - 0.5);
      this.scene.add(mesh);
      this.ambientMotes.push({
        mesh,
        baseX: mesh.position.x,
        baseY,
        baseZ: mesh.position.z,
        speed: 0.4 + Math.random() * 0.7,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  _clearGroup(group) {
    while (group.children.length > 0) {
      const obj = group.children[0];
      group.remove(obj);
      obj.traverse((child) => {
        if (child.geometry && !child.userData.sharedGeo) child.geometry.dispose();
        if (child.material && !child.userData.sharedMat) {
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
          else child.material.dispose();
        }
      });
    }
  }

  loadLevel(level, { keepMode = false } = {}) {
    this.level = Math.max(1, Math.floor(level));
    this._clearGroup(this.vaseGroup);
    this._clearGroup(this.trayGroup);
    this._clearGroup(this.fxGroup);
    this.shards = [];
    this.sparks = [];
    this.shockwaves = [];
    this.confetti = [];
    this.flyAnims = [];
    this.draggedShard = null;
    this.dragMode = 'none';
    this.hintShardId = null;
    this.hoveredShardId = null;
    this.placedCount = 0;
    this.streak = 0;
    this.isAutoOrbiting = false;
    this.vaseYaw = 0;
    this.velYaw = 0;
    this.targetYaw = null;
    this.holoOpacity = 1.0;
    this.targetHoloOpacity = 1.0;

    if (!keepMode) this.mode = 'playing';

    // Dispose old vessel textures if any
    this.vesselColorTex?.dispose();
    this.vesselBumpTex?.dispose();

    this.levelData = generateVesselLevel(this.level);
    const { archetype, seed, shards } = this.levelData;

    const { colorTex, bumpTex } = createVesselTextures(this.theme, seed);
    this.vesselColorTex = colorTex;
    this.vesselBumpTex = bumpTex;

    // Shared materials for this vessel
    this.outerCeramicMat = new THREE.MeshPhysicalMaterial({
      map: colorTex,
      bumpMap: bumpTex,
      bumpScale: 0.018,
      roughness: 0.24,
      metalness: 0.14,
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
      side: THREE.FrontSide,
    });
    this.innerClayMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.clayColor),
      roughness: 0.9,
      metalness: 0.04,
      side: THREE.FrontSide,
    });
    this.goldRimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.goldColor),
      emissive: new THREE.Color(this.theme.goldColor),
      emissiveIntensity: 0.18,
      metalness: 0.9,
      roughness: 0.2,
      side: THREE.DoubleSide,
    });

    // Position vessel smoothly floating just above the glowing stone altar ring
    const vesselCenterY = -0.18;
    this.vaseGroup.position.set(0, vesselCenterY, 0);
    this.vaseGroup.rotation.set(0, this.vaseYaw, 0);

    // 1. Holographic Spirit Vessel Ghost (LatheGeometry from exact spline profile!)
    const lathePts = [];
    const profileSteps = 44;
    for (let i = 0; i <= profileSteps; i++) {
      const v = i / profileSteps;
      const { r, y } = sampleProfile(archetype, v);
      lathePts.push(new THREE.Vector2(Math.max(0.05, r), y));
    }
    const holoGeo = new THREE.LatheGeometry(lathePts, 52);
    this.holoMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(this.theme.holoColor) },
        uRimColor: { value: new THREE.Color(this.theme.holoRim) },
        uTime: { value: 0 },
        uOpacity: { value: 1.0 },
      },
      vertexShader: HOLO_VERT,
      fragmentShader: HOLO_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.holoMesh = new THREE.Mesh(holoGeo, this.holoMat);
    this.vaseGroup.add(this.holoMesh);

    // Glowing holographic mouth rim ring
    const topP = sampleProfile(archetype, 1.0);
    this.mouthRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.theme.holoRim),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.mouthRing = new THREE.Mesh(new THREE.TorusGeometry(topP.r, 0.032, 10, 48), this.mouthRingMat);
    this.mouthRing.rotation.x = Math.PI / 2;
    this.mouthRing.position.y = topP.y;
    this.vaseGroup.add(this.mouthRing);

    // Twin 3D Curved Handles (when vessel has handles — starts holographic, turns gilded ceramic on win!)
    this.handleMeshes = [];
    if (archetype.hasHandles) {
      this.handleCeramicMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(this.theme.goldColor),
        roughness: 0.24,
        metalness: 0.72,
        clearcoat: 0.65,
      });
      const sides = archetype.handleType === 'ewer' ? [1] : [-1, 1];
      for (const sgn of sides) {
        const pTop = sampleProfile(archetype, archetype.handleType === 'urn' ? 0.80 : 0.88);
        const pMid = sampleProfile(archetype, archetype.handleType === 'urn' ? 0.70 : 0.74);
        const pBot = sampleProfile(archetype, archetype.handleType === 'urn' ? 0.56 : 0.60);
        const outX = archetype.handleType === 'urn' ? 0.36 : 0.48;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sgn * (pTop.r - 0.04), pTop.y, 0),
          new THREE.Vector3(sgn * (pTop.r + outX * 0.92), pTop.y + 0.08, 0),
          new THREE.Vector3(sgn * (pMid.r + outX), pMid.y + 0.14, 0),
          new THREE.Vector3(sgn * (pBot.r + outX * 0.42), pBot.y + 0.04, 0),
          new THREE.Vector3(sgn * (pBot.r - 0.05), pBot.y, 0),
        ]);
        const hGeo = new THREE.TubeGeometry(curve, 24, 0.068, 12, false);
        const hMesh = new THREE.Mesh(hGeo, this.holoMat);
        hMesh.castShadow = true;
        this.vaseGroup.add(hMesh);
        this.handleMeshes.push(hMesh);
      }
    }

    // 2. Build all solid curved 3D ceramic shards + etched crack outlines on the hologram
    for (const sData of shards) {
      const meshGroup = this._buildCurvedShardMesh(archetype, sData);
      const outline = this._buildSocketOutline(archetype, sData);
      this.vaseGroup.add(outline);

      // Compute clean local quaternion that faces the shard's painted exterior straight at +Z camera
      const outwardFlat = new THREE.Vector3(sData.targetNormal.x, 0, sData.targetNormal.z);
      if (outwardFlat.lengthSq() < 0.001) outwardFlat.set(0, 0, 1);
      outwardFlat.normalize();
      const faceYaw = -Math.atan2(outwardFlat.x, outwardFlat.z);
      const trayQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.06, faceYaw, 0));

      // Glow aura sprite behind floating unplaced shard
      const auraMat = new THREE.SpriteMaterial({
        map: this.auraTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const aura = new THREE.Sprite(auraMat);
      aura.scale.set(1.5, 1.5, 1);
      aura.position.set(0, 0, -0.05);
      aura.userData.isAura = true;
      meshGroup.add(aura);

      const rec = {
        data: sData,
        mesh: meshGroup,
        outline,
        aura,
        auraMat,
        trayQuat,
        placedPos: sData.targetPos.clone(),
        trayPos: new THREE.Vector3(),
        trayScale: 0.44,
        side: 0, // -1 left, +1 right
        slotIndex: -1,
        visibleInTray: false,
        isPlaced: false,
        floatPhase: Math.random() * Math.PI * 2,
      };
      meshGroup.userData.shard = rec;
      meshGroup.traverse((c) => { c.userData.shard = rec; });

      this.trayGroup.add(meshGroup);
      this.shards.push(rec);
    }

    this._refreshTrayLayout(true);

    // Pre-place 1 hero showcase shard on Level 1 start facing directly toward the camera (+Z)!
    this.heroYaw = 0;
    if (this.level === 1 && this.shards.length >= 6) {
      const frontShard = [...this.shards].sort((a, b) => {
        const scoreA = a.data.targetNormal.z * 2.0 - Math.abs(a.data.centerV - 0.34);
        const scoreB = b.data.targetNormal.z * 2.0 - Math.abs(b.data.centerV - 0.34);
        return scoreB - scoreA;
      })[0];
      if (frontShard) {
        this._commitShardPlaced(frontShard, { silent: true, instant: true });
        this.heroYaw = frontShard.data.idealRotY;
        this.vaseYaw = this.heroYaw;
        this.vaseGroup.rotation.y = this.vaseYaw;
      }
    }

    // Also slightly scale vessel so floating left/right shards frame magnificently inside 9:16 portrait!
    this.vaseGroup.scale.setScalar(0.84);

    // Gentle friendly first-piece hint on Level 1 (no clutter numbers!)
    if (this.level === 1) {
      const next = this.shards.find((s) => !s.isPlaced && s.visibleInTray);
      if (next) this.hintShardId = next.data.id;
    }

    this._emitHud();
    this.callbacks.onOrbitChange?.(false);
    this.callbacks.onLevelLoaded?.({
      level: this.level,
      shapeKey: archetype.key,
      placed: this.placedCount,
      total: this.shards.length,
    });
  }

  _buildCurvedShardMesh(archetype, sData) {
    const outerPos = [];
    const outerNorm = [];
    const outerUv = [];
    const innerPos = [];
    const innerNorm = [];
    const innerUv = [];
    const rimPos = [];
    const rimNorm = [];
    const rimUv = [];

    const b = sData.boundary;
    const cT = sData.centerTheta;
    const cV = sData.centerV;
    const origin = sData.targetPos;
    const ringSteps = 4;

    const getPt = (theta, v, rOff) => surfacePoint(archetype, theta, v, rOff).sub(origin);
    const getNorm = (theta, v) => surfaceNormal(archetype, theta, v);
    const getUv = (theta, v) => new THREE.Vector2(
      ((theta / (Math.PI * 2)) % 1 + 1) % 1,
      Math.max(0.01, Math.min(0.99, v))
    );
    // Keep UVs continuous across seam wrap relative to centerTheta
    const getContinuousUv = (theta, v) => new THREE.Vector2(
      theta / (Math.PI * 2),
      Math.max(0.01, Math.min(0.99, v))
    );

    const n = b.length;
    for (let i = 0; i < n; i++) {
      const p1 = b[i];
      const p2 = b[(i + 1) % n];
      for (let s = 0; s < ringSteps; s++) {
        const f0 = s / ringSteps;
        const f1 = (s + 1) / ringSteps;

        const lerpTV = (pt, f) => ({
          theta: cT + (pt.theta - cT) * f,
          v: cV + (pt.v - cV) * f,
        });

        const a0 = lerpTV(p1, f0);
        const b0 = lerpTV(p2, f0);
        const a1 = lerpTV(p1, f1);
        const b1 = lerpTV(p2, f1);

        const pushQuad = (q1, q2, q3, q4) => {
          const outA = getPt(q1.theta, q1.v, 0.04);
          const outB = getPt(q2.theta, q2.v, 0.04);
          const outC = getPt(q3.theta, q3.v, 0.04);
          const outD = getPt(q4.theta, q4.v, 0.04);
          const nA = getNorm(q1.theta, q1.v);
          const nB = getNorm(q2.theta, q2.v);
          const nC = getNorm(q3.theta, q3.v);
          const nD = getNorm(q4.theta, q4.v);
          const uA = getContinuousUv(q1.theta, q1.v);
          const uB = getContinuousUv(q2.theta, q2.v);
          const uC = getContinuousUv(q3.theta, q3.v);
          const uD = getContinuousUv(q4.theta, q4.v);

          pushTri(outerPos, outerNorm, outerUv, outA, outB, outC, nA, nB, nC, uA, uB, uC, nA);
          pushTri(outerPos, outerNorm, outerUv, outA, outC, outD, nA, nC, nD, uA, uC, uD, nA);

          const inA = getPt(q1.theta, q1.v, 0.04 - WALL_THICKNESS);
          const inB = getPt(q2.theta, q2.v, 0.04 - WALL_THICKNESS);
          const inC = getPt(q3.theta, q3.v, 0.04 - WALL_THICKNESS);
          const inD = getPt(q4.theta, q4.v, 0.04 - WALL_THICKNESS);
          const niA = nA.clone().negate();
          const niB = nB.clone().negate();
          const niC = nC.clone().negate();
          const niD = nD.clone().negate();

          pushTri(innerPos, innerNorm, innerUv, inA, inB, inC, niA, niB, niC, uA, uB, uC, niA);
          pushTri(innerPos, innerNorm, innerUv, inA, inC, inD, niA, niC, niD, uA, uC, uD, niA);
        };

        if (s === 0) {
          const cTV = { theta: cT, v: cV };
          const out0 = getPt(cTV.theta, cTV.v, 0.04);
          const out1 = getPt(a1.theta, a1.v, 0.04);
          const out2 = getPt(b1.theta, b1.v, 0.04);
          const nc = getNorm(cTV.theta, cTV.v);
          const n1 = getNorm(a1.theta, a1.v);
          const n2 = getNorm(b1.theta, b1.v);
          const uc = getContinuousUv(cTV.theta, cTV.v);
          const u1 = getContinuousUv(a1.theta, a1.v);
          const u2 = getContinuousUv(b1.theta, b1.v);
          pushTri(outerPos, outerNorm, outerUv, out0, out1, out2, nc, n1, n2, uc, u1, u2, nc);

          const in0 = getPt(cTV.theta, cTV.v, 0.04 - WALL_THICKNESS);
          const in1 = getPt(a1.theta, a1.v, 0.04 - WALL_THICKNESS);
          const in2 = getPt(b1.theta, b1.v, 0.04 - WALL_THICKNESS);
          const nic = nc.clone().negate();
          const ni1 = n1.clone().negate();
          const ni2 = n2.clone().negate();
          pushTri(innerPos, innerNorm, innerUv, in0, in1, in2, nic, ni1, ni2, uc, u1, u2, nic);
        } else {
          pushQuad(a0, a1, b1, b0);
        }
      }

      // Gleaming 24K Kintsugi gold rim wall connecting outer edge -> inner edge
      const o1 = getPt(p1.theta, p1.v, 0.041);
      const o2 = getPt(p2.theta, p2.v, 0.041);
      const i1 = getPt(p1.theta, p1.v, 0.04 - WALL_THICKNESS);
      const i2 = getPt(p2.theta, p2.v, 0.04 - WALL_THICKNESS);
      const edgeDir = new THREE.Vector3().subVectors(o2, o1);
      const inDir = new THREE.Vector3().subVectors(i1, o1);
      const outN = new THREE.Vector3().crossVectors(edgeDir, inDir).normalize();
      // Point away from shard center
      const midE = new THREE.Vector3().addVectors(o1, o2).multiplyScalar(0.5);
      if (outN.dot(midE) < 0) outN.negate();
      const du = new THREE.Vector2(0, 0);
      pushTri(rimPos, rimNorm, rimUv, o1, o2, i2, outN, outN, outN, du, du, du, outN);
      pushTri(rimPos, rimNorm, rimUv, o1, i2, i1, outN, outN, outN, du, du, du, outN);
    }

    const group = new THREE.Group();

    const makeMesh = (posArr, normArr, uvArr, mat, shadow = true) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
      const m = new THREE.Mesh(g, mat);
      m.castShadow = shadow;
      m.receiveShadow = shadow;
      m.userData.sharedMat = true;
      return m;
    };

    const outerMesh = makeMesh(outerPos, outerNorm, outerUv, this.outerCeramicMat, true);
    const innerMesh = makeMesh(innerPos, innerNorm, innerUv, this.innerClayMat, false);
    const rimMesh = makeMesh(rimPos, rimNorm, rimUv, this.goldRimMat, true);
    group.add(outerMesh, innerMesh, rimMesh);

    // Generous invisible hit sphere for effortless mobile thumb grabbing
    const hitGeo = new THREE.SphereGeometry(0.68, 8, 8);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hit = new THREE.Mesh(hitGeo, hitMat);
    group.add(hit);

    return group;
  }

  _buildSocketOutline(archetype, sData) {
    const pts = sData.boundary.map((p) => surfacePoint(archetype, p.theta, p.v, 0.048));
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: new THREE.Color(this.theme.holoRim),
      transparent: true,
      opacity: 0.56,
    });
    const loop = new THREE.LineLoop(geo, mat);
    return loop;
  }

  _refreshTrayLayout(instant = false) {
    const unplaced = this.shards
      .filter((s) => !s.isPlaced)
      .sort((a, b) => a.data.order - b.data.order);

    const visible = unplaced.slice(0, MAX_VISIBLE_TRAY);
    const leftCount = Math.ceil(visible.length / 2);
    const rightCount = visible.length - leftCount;

    const placeArc = (list, side) => {
      list.forEach((s, i) => {
        const count = list.length;
        const frac = count === 1 ? 0.5 : i / (count - 1);
        // Keep floating shards cleanly below side buttons (Orbit/Hint) & fully inside portrait edges!
        const y = 0.52 - frac * 1.56;
        const bow = Math.sin(frac * Math.PI) * 0.14;
        const x = side * (1.36 + bow);
        const z = 0.55 + (1 - Math.abs(frac - 0.5) * 2) * 0.16;
        s.side = side;
        s.slotIndex = i;
        s.trayPos.set(x, y, z);
        s.visibleInTray = true;
        s.mesh.visible = true;
        s.aura.visible = true;
        if (instant && this.draggedShard !== s) {
          s.mesh.position.copy(s.trayPos);
          s.mesh.quaternion.copy(s.trayQuat);
          s.mesh.scale.setScalar(s.trayScale);
        }
      });
    };

    // Hide queued overflow shards until space opens on left/right flanks
    for (const s of unplaced.slice(MAX_VISIBLE_TRAY)) {
      s.visibleInTray = false;
      s.mesh.visible = false;
      s.aura.visible = false;
    }

    placeArc(visible.slice(0, leftCount), -1);
    placeArc(visible.slice(leftCount, leftCount + rightCount), 1);
  }

  _commitShardPlaced(rec, { silent = false, instant = false } = {}) {
    if (rec.isPlaced) return;
    rec.isPlaced = true;
    rec.visibleInTray = false;
    rec.aura.visible = false;
    if (this.hintShardId === rec.data.id) this.hintShardId = null;

    // Reparent shard from trayGroup into vaseGroup so it rotates seamlessly with the vase!
    this.trayGroup.remove(rec.mesh);
    this.vaseGroup.add(rec.mesh);
    rec.outline.visible = false;
    rec.mesh.visible = true;

    this.placedCount++;
    if (!silent) {
      this.streak++;
      if (this.streak > this.bestStreak) this.bestStreak = this.streak;
      this.sound.playSnap(this.streak);
      this.callbacks.onHaptic?.('medium');
      this.callbacks.onShardPlaced?.(1, this.streak);
    }

    if (instant) {
      rec.mesh.position.copy(rec.placedPos);
      rec.mesh.quaternion.identity();
      rec.mesh.scale.setScalar(1);
    } else {
      const worldPos = this._getTargetWorldPos(rec);
      this._spawnSparks(worldPos, 16, this.theme.goldColor);
      this._spawnShockwave(worldPos, this.theme.goldColor, 1.35);
      this.shakeTime = 0.12;
      this.shakeMag = 0.05;
      this.flyAnims.push({
        rec,
        startPos: rec.mesh.position.clone(),
        startQuat: rec.mesh.quaternion.clone(),
        startScale: rec.mesh.scale.x,
        t: 0,
        dur: 0.22,
      });
    }

    this._refreshTrayLayout(false);
    this._emitHud();

    if (!silent) {
      if (this.streak >= 3) {
        this.callbacks.onFloat?.({ key: 'combo', vars: { n: this.streak } }, 'gold');
      } else {
        this.callbacks.onFloat?.({ key: 'perfect' }, 'gold');
      }
      if (this.placedCount >= this.shards.length) {
        this._triggerWin();
      }
    }
  }

  _getTargetWorldPos(rec) {
    this.vaseGroup.updateMatrixWorld(true);
    return rec.placedPos.clone().applyMatrix4(this.vaseGroup.matrixWorld);
  }

  _getTargetWorldNormal(rec) {
    this.vaseGroup.updateMatrixWorld(true);
    const n = rec.data.targetNormal.clone();
    return n.transformDirection(this.vaseGroup.matrixWorld).normalize();
  }

  _projectToScreen(worldPos) {
    const p = worldPos.clone().project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (p.x * 0.5 + 0.5) * rect.width,
      y: (-p.y * 0.5 + 0.5) * rect.height,
      z: p.z,
    };
  }

  _triggerWin() {
    this.mode = 'win';
    this.isAutoOrbiting = true;
    this.targetHoloOpacity = 0.0;
    this.sound.playWin();
    this.callbacks.onHaptic?.('heavy');

    // Upgrade handles to gleaming golden ceramic!
    for (const h of this.handleMeshes) {
      h.material = this.handleCeramicMat;
    }
    if (this.goldRimMat) this.goldRimMat.emissiveIntensity = 0.52;

    this._spawnConfetti();
    const bonusGems = 20 + this.level * 3;
    this.callbacks.onWin?.({
      level: this.level,
      shapeKey: this.levelData.archetype.key,
      bonusGems,
      bestStreak: this.bestStreak,
    });
    this.callbacks.onStateChange?.('win');
  }

  // ===== Public Controls called by main.js =====

  startGame() {
    this.sound.unlock();
    this.mode = 'playing';
    this.isAutoOrbiting = false;
    this.velYaw = 0;
    // Smoothly frame the hero pre-placed shard facing the player when entering gameplay!
    this.targetYaw = this.vaseYaw + shortestAngleDiff(this.vaseYaw, this.heroYaw || 0);
    this.callbacks.onOrbitChange?.(false);
    this.callbacks.onStateChange?.('playing');
    this._emitHud();
  }

  goHome() {
    this.mode = 'menu';
    this.isAutoOrbiting = false;
    this.draggedShard = null;
    this.dragMode = 'none';
    this.callbacks.onOrbitChange?.(false);
    this.callbacks.onStateChange?.('menu');
  }

  restartLevel() {
    this.sound.playUi();
    this.loadLevel(this.level, { keepMode: false });
    this.callbacks.onStateChange?.('playing');
  }

  nextLevel() {
    this.sound.playUi();
    this.loadLevel(this.level + 1, { keepMode: false });
    this.callbacks.onStateChange?.('playing');
  }

  toggleOrbit() {
    this.sound.playUi();
    this.isAutoOrbiting = !this.isAutoOrbiting;
    this.velYaw = 0;
    this.targetYaw = null;
    this.callbacks.onOrbitChange?.(this.isAutoOrbiting);
    return this.isAutoOrbiting;
  }

  useHint() {
    if (this.mode !== 'playing') return false;
    const candidate =
      this.shards.find((s) => !s.isPlaced && s.visibleInTray) ||
      this.shards.find((s) => !s.isPlaced);
    if (!candidate) return false;

    // Ensure candidate is visible in tray
    if (!candidate.visibleInTray) {
      candidate.data.order = -1;
      this._refreshTrayLayout(false);
    }

    this.hintShardId = candidate.data.id;
    this.isAutoOrbiting = false;
    this.velYaw = 0;
    this.targetYaw = this.vaseYaw + shortestAngleDiff(this.vaseYaw, candidate.data.idealRotY);
    this.callbacks.onOrbitChange?.(false);
    this.sound.playHint();
    this.callbacks.onFloat?.({ key: 'hintToast' }, 'gold');
    return true;
  }

  triggerGoldenRestore(count = 3) {
    if (this.mode !== 'playing') return 0;
    const remaining = this.shards.filter((s) => !s.isPlaced);
    if (remaining.length === 0) {
      this.callbacks.onFloat?.({ key: 'noShardsLeft' }, 'gold');
      return 0;
    }

    // Prioritize currently front-facing / visible shards so the animation looks dramatic!
    const picked = [...remaining]
      .sort((a, b) => {
        const va = a.visibleInTray ? 1 : 0;
        const vb = b.visibleInTray ? 1 : 0;
        if (va !== vb) return vb - va;
        return this._getTargetWorldNormal(b).z - this._getTargetWorldNormal(a).z;
      })
      .slice(0, Math.min(count, remaining.length));

    this.sound.playRestoreBlast();
    this.callbacks.onHaptic?.('heavy');
    this.shakeTime = 0.34;
    this.shakeMag = 0.14;

    // Rotate smoothly toward first restored piece
    this.isAutoOrbiting = false;
    this.velYaw = 0;
    this.targetYaw = this.vaseYaw + shortestAngleDiff(this.vaseYaw, picked[0].data.idealRotY);
    this.callbacks.onOrbitChange?.(false);

    picked.forEach((rec, idx) => {
      setTimeout(() => {
        if (!rec.isPlaced && this.shards.includes(rec)) {
          this._commitShardPlaced(rec, { silent: false, instant: false });
        }
      }, idx * 140);
    });

    this.callbacks.onFloat?.({ key: 'restoreToast', vars: { count: picked.length } }, 'gold');
    return picked.length;
  }

  setTheme(themeId) {
    this.theme = getThemeById(themeId);
    // Update lighting, altar stone, moss, and regenerate current vessel textures live!
    this.sunLight.color.set(this.theme.sunColor);
    this.altarGlowLight.color.set(this.theme.holoColor);
    this.holoRingMat.color.set(this.theme.holoColor);
    if (this.beamMat?.uniforms?.uColor) this.beamMat.uniforms.uColor.value.set(this.theme.holoColor);
    this.mossMat.color.set(this.theme.mossColor);
    this.stoneTrimMat.color.set(this.theme.stoneBase);
    this.columnMat.color.set(this.theme.stoneDark);

    this.stoneTex?.dispose();
    this.stoneTex = createStoneTextures(this.theme);
    this.stoneMat.map = this.stoneTex;
    this.stoneMat.needsUpdate = true;

    if (this.holoMat) {
      this.holoMat.uniforms.uColor.value.set(this.theme.holoColor);
      this.holoMat.uniforms.uRimColor.value.set(this.theme.holoRim);
    }
    if (this.mouthRingMat) this.mouthRingMat.color.set(this.theme.holoRim);

    if (this.levelData) {
      this.vesselColorTex?.dispose();
      this.vesselBumpTex?.dispose();
      const { colorTex, bumpTex } = createVesselTextures(this.theme, this.levelData.seed);
      this.vesselColorTex = colorTex;
      this.vesselBumpTex = bumpTex;
      this.outerCeramicMat.map = colorTex;
      this.outerCeramicMat.bumpMap = bumpTex;
      this.outerCeramicMat.needsUpdate = true;
      this.innerClayMat.color.set(this.theme.clayColor);
      this.goldRimMat.color.set(this.theme.goldColor);
      this.goldRimMat.emissive.set(this.theme.goldColor);
      if (this.handleCeramicMat) this.handleCeramicMat.color.set(this.theme.goldColor);
    }
  }

  _emitHud() {
    this.callbacks.onHudUpdate?.({
      level: this.level,
      shapeKey: this.levelData?.archetype?.key || 'ancient_amphora',
      placed: this.placedCount,
      total: this.shards.length,
      bestStreak: this.bestStreak,
    });
  }

  // ===== FX Spawners =====

  _spawnSparks(pos, count = 14, colorHex = '#ffd25a') {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : new THREE.Color(colorHex),
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(pos);
      const speed = 1.6 + Math.random() * 2.8;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const vel = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed * 0.8 + 0.8,
        Math.sin(phi) * Math.sin(theta) * speed
      );
      this.fxGroup.add(mesh);
      this.sparks.push({ mesh, vel, life: 0.45 + Math.random() * 0.35, maxLife: 0.8 });
    }
  }

  _spawnShockwave(pos, colorHex = '#ffd25a', targetScale = 1.4) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
    mesh.position.copy(pos);
    mesh.lookAt(this.camera.position);
    this.fxGroup.add(mesh);
    this.shockwaves.push({ mesh, life: 0.42, maxLife: 0.42, targetScale });
  }

  _spawnConfetti() {
    const colors = [0xffd25a, 0x66f2ff, 0xffffff, 0x38bdf8, 0xf59e0b];
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.confettiGeo, mat);
      mesh.position.set(
        (Math.random() - 0.5) * 3.4,
        2.2 + Math.random() * 1.4,
        (Math.random() - 0.5) * 2.2
      );
      this.fxGroup.add(mesh);
      this.confetti.push({
        mesh,
        vx: (Math.random() - 0.5) * 1.2,
        vy: -(1.4 + Math.random() * 1.8),
        vz: (Math.random() - 0.5) * 0.9,
        rx: (Math.random() - 0.5) * 7,
        ry: (Math.random() - 0.5) * 7,
        life: 3.4 + Math.random() * 1.5,
      });
    }
  }

  // ===== Pointer & Touch Controls (Free 360° Orbit + Shard Drag-and-Snap) =====

  _updateNdc(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  _bindEvents() {
    this._onPointerDown = (e) => this._handlePointerDown(e);
    this._onPointerMove = (e) => this._handlePointerMove(e);
    this._onPointerUp = (e) => this._handlePointerUp(e);
    this._onWheel = (e) => this._handleWheel(e);
    this._onResize = () => this._handleResize();

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
    window.addEventListener('resize', this._onResize);
  }

  _handlePointerDown(e) {
    this.sound.unlock();
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.canvas.setPointerCapture?.(e.pointerId);

    if (this.activePointers.size >= 2) {
      const pts = Array.from(this.activePointers.values());
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.dragMode = 'none';
      return;
    }

    this.lastPointer = { x: e.clientX, y: e.clientY };
    this.dragStartScreen = { x: e.clientX, y: e.clientY };

    // Stop auto-orbit immediately for crisp manual control
    if (this.isAutoOrbiting && this.mode === 'playing') {
      this.isAutoOrbiting = false;
      this.callbacks.onOrbitChange?.(false);
    }
    this.targetYaw = null;
    this.velYaw = 0;

    // Only allow grabbing floating shards during active gameplay
    if (this.mode === 'playing') {
      this._updateNdc(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.ndc, this.camera);
      const candidates = this.shards
        .filter((s) => !s.isPlaced && s.visibleInTray)
        .map((s) => s.mesh);
      const hits = this.raycaster.intersectObjects(candidates, true);
      if (hits.length > 0) {
        const rec = hits[0].object.userData.shard;
        if (rec && !rec.isPlaced) {
          this.dragMode = 'shard';
          this.draggedShard = rec;
          rec.aura.visible = true;
          this.sound.playGrab();
          this.callbacks.onHaptic?.('light');
          return;
        }
      }
    }

    this.dragMode = 'orbit';
  }

  _handlePointerMove(e) {
    if (!this.activePointers.has(e.pointerId)) return;
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Pinch zoom
    if (this.activePointers.size >= 2) {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.lastPinchDist !== null) {
        const delta = this.lastPinchDist - dist;
        this.targetCamDist = Math.max(6.8, Math.min(13.2, this.targetCamDist + delta * 0.015));
      }
      this.lastPinchDist = dist;
      return;
    }

    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.lastPointer = { x: e.clientX, y: e.clientY };

    if (this.dragMode === 'orbit') {
      // FREE 360° HORIZONTAL ROTATION — zero clamping, silky momentum!
      this.vaseYaw += dx * 0.011;
      this.velYaw = dx * 0.010;
      this.pitch = Math.max(-0.08, Math.min(0.45, this.pitch + dy * 0.004));
      return;
    }

    if (this.dragMode === 'shard' && this.draggedShard) {
      // Lift slightly above finger so thumb never obscures the curved shard
      this._updateNdc(e.clientX, e.clientY - 26);
      this.raycaster.setFromCamera(this.ndc, this.camera);
      this.dragPlane.setFromNormalAndCoplanarPoint(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 0, 0.95)
      );
      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
        this.draggedShard.mesh.position.copy(hitPt);
      }

      // Check proximity to matching front-facing 3D socket
      const targetWorld = this._getTargetWorldPos(this.draggedShard);
      const targetNorm = this._getTargetWorldNormal(this.draggedShard);
      const sTarget = this._projectToScreen(targetWorld);
      const rect = this.canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top - 26;
      const dPx = Math.hypot(px - sTarget.x, py - sTarget.y);

      if (targetNorm.z > 0.06 && dPx < SNAP_SCREEN_DIST_PX) {
        this.hoveredShardId = this.draggedShard.data.id;
      } else {
        this.hoveredShardId = null;
      }
    }
  }

  _handlePointerUp(e) {
    if (!this.activePointers.has(e.pointerId)) return;
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) this.lastPinchDist = null;

    if (this.dragMode === 'shard' && this.draggedShard) {
      const rec = this.draggedShard;
      this.draggedShard = null;
      this.hoveredShardId = null;

      const targetWorld = this._getTargetWorldPos(rec);
      const targetNorm = this._getTargetWorldNormal(rec);
      const sShard = this._projectToScreen(rec.mesh.position);
      const sTarget = this._projectToScreen(targetWorld);
      const distPx = Math.hypot(sShard.x - sTarget.x, sShard.y - sTarget.y);

      if (targetNorm.z > 0.06 && distPx <= SNAP_SCREEN_DIST_PX) {
        this._commitShardPlaced(rec);
      } else {
        // Check if player dropped it directly over the vase while its slot faces the back!
        const sCenter = this._projectToScreen(this.vaseGroup.position);
        const overVase = Math.hypot(sShard.x - sCenter.x, sShard.y - sCenter.y) < 115;
        if (overVase && targetNorm.z <= 0.06) {
          this.callbacks.onFloat?.({ key: 'rotateHint' }, 'hint');
        }
        this.sound.playReturn();
      }
    }

    this.dragMode = 'none';
  }

  _handleWheel(e) {
    e.preventDefault();
    this.targetCamDist = Math.max(6.8, Math.min(13.2, this.targetCamDist + e.deltaY * 0.005));
  }

  _handleResize() {
    const w = this.container.clientWidth || 390;
    const h = this.container.clientHeight || 800;
    const aspect = w / h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    // Responsive distance so floating side shards never clip on tall 19.5:9 iPhone screens!
    const idealDist = Math.max(9.8, Math.min(13.2, 5.45 / Math.max(0.4, aspect)));
    if (Math.abs(this.targetCamDist - 10.2) < 0.05 || this.targetCamDist < idealDist) {
      this.targetCamDist = idealDist;
      this.camDist = idealDist;
    }
  }

  // ===== Main Animation Loop =====

  _loop(now) {
    this._rafId = requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
    this._lastTime = now;
    const tSec = now * 0.001;

    // Smooth camera distance & subtle elevation tilt
    this.camDist += (this.targetCamDist - this.camDist) * Math.min(1, dt * 8);
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      shakeX = (Math.random() - 0.5) * this.shakeMag;
      shakeY = (Math.random() - 0.5) * this.shakeMag;
    }
    this.camera.position.set(shakeX, 0.95 + Math.sin(this.pitch) * 2.9 + shakeY, Math.cos(this.pitch) * this.camDist);
    this.camera.lookAt(0, -0.25, 0);

    // Gentle oscillation on home screen so the hero painted shard stays prominently in front!
    if (this.mode === 'menu') {
      this.vaseYaw = (this.heroYaw || 0) + Math.sin(tSec * 0.55) * 0.42;
    } else if (this.targetYaw !== null) {
      const diff = this.targetYaw - this.vaseYaw;
      if (Math.abs(diff) < 0.008) {
        this.vaseYaw = this.targetYaw;
        this.targetYaw = null;
      } else {
        this.vaseYaw += diff * Math.min(1, dt * 8.5);
      }
    } else if (this.mode === 'win') {
      this.vaseYaw += dt * 0.55;
    } else if (this.isAutoOrbiting) {
      this.vaseYaw += dt * 0.58;
    } else if (this.dragMode !== 'orbit' && Math.abs(this.velYaw) > 0.0004) {
      this.vaseYaw += this.velYaw;
      this.velYaw *= Math.pow(0.92, dt * 60);
    }

    // Gentle levitation hover of vessel above altar reflection ring
    const hoverY = Math.sin(tSec * 1.4) * 0.055;
    this.vaseGroup.position.y = -0.26 + hoverY;
    this.vaseGroup.rotation.y = this.vaseYaw;

    // Soften altar reflection ring slightly so the scene feels museum-balanced
    if (this.holoRingMat) {
      this.holoRingMat.opacity = 0.46 + 0.16 * Math.sin(tSec * 2.2);
    }

    // Update hologram shader time & fade out on victory
    this.holoOpacity += (this.targetHoloOpacity - this.holoOpacity) * Math.min(1, dt * 4.5);
    if (this.holoMat) {
      this.holoMat.uniforms.uTime.value = tSec;
      this.holoMat.uniforms.uOpacity.value = this.holoOpacity;
    }
    if (this.holoMesh) this.holoMesh.visible = this.holoOpacity > 0.02;
    if (this.mouthRingMat) this.mouthRingMat.opacity = 0.85 * this.holoOpacity;
    if (this.mouthRing) this.mouthRing.visible = this.holoOpacity > 0.02;

    // Animate sockets & floating unplaced shards
    const pulse = 0.5 + 0.5 * Math.sin(tSec * 5.2);
    for (const s of this.shards) {
      if (s.isPlaced) continue;
      const isHint = s.data.id === this.hintShardId;
      const isHover = s.data.id === this.hoveredShardId;

      if (s.outline) {
        if (isHover) {
          s.outline.material.color.set('#ffe066');
          s.outline.material.opacity = 1.0;
        } else if (isHint) {
          s.outline.material.color.set('#ffd25a');
          s.outline.material.opacity = 0.45 + 0.55 * pulse;
        } else {
          s.outline.material.color.set(this.theme.holoRim);
          s.outline.material.opacity = 0.36;
        }
      }

      if (!s.visibleInTray) continue;

      if (this.draggedShard === s) {
      this.draggedShard.mesh.scale.lerp(new THREE.Vector3(0.84, 0.84, 0.84), Math.min(1, dt * 12));
        // Orient smoothly toward vase orientation when near socket, otherwise gently face camera
        if (isHover) {
          const targetQuat = this.vaseGroup.quaternion.clone();
          s.mesh.quaternion.slerp(targetQuat, Math.min(1, dt * 12));
          s.auraMat.map = this.goldAuraTex;
          s.auraMat.opacity = 0.95;
        } else {
          s.mesh.quaternion.slerp(s.trayQuat, Math.min(1, dt * 10));
          s.auraMat.map = isHint ? this.goldAuraTex : this.auraTex;
          s.auraMat.opacity = 0.85;
        }
      } else {
        // Gentle symmetric levitation in left/right flanks
        const floatY = Math.sin(tSec * 1.6 + s.floatPhase) * 0.08;
        const targetPos = s.trayPos.clone().add(new THREE.Vector3(0, floatY, 0));
        s.mesh.position.lerp(targetPos, Math.min(1, dt * 8));
        s.mesh.quaternion.slerp(s.trayQuat, Math.min(1, dt * 8));
        const sc = isHint ? s.trayScale * (1.03 + 0.06 * pulse) : s.trayScale;
        s.mesh.scale.lerp(new THREE.Vector3(sc, sc, sc), Math.min(1, dt * 9));
        s.auraMat.map = isHint ? this.goldAuraTex : this.auraTex;
        s.auraMat.opacity = isHint ? 0.6 + 0.35 * pulse : 0.65;
      }
    }

    // Active snap-in / Golden Restore flights
    for (let i = this.flyAnims.length - 1; i >= 0; i--) {
      const a = this.flyAnims[i];
      a.t += dt;
      const u = Math.min(1, a.t / a.dur);
      const ease = 1 - Math.pow(1 - u, 3);
      // Note: parent already switched to vaseGroup; interpolate in local vase space!
      a.rec.mesh.position.lerp(a.rec.placedPos, Math.max(0.28, ease));
      a.rec.mesh.quaternion.slerp(new THREE.Quaternion(), Math.max(0.28, ease));
      const sc = a.startScale + (1 - a.startScale) * ease;
      a.rec.mesh.scale.setScalar(sc);
      if (u >= 1) {
        a.rec.mesh.position.copy(a.rec.placedPos);
        a.rec.mesh.quaternion.identity();
        a.rec.mesh.scale.setScalar(1);
        this.flyAnims.splice(i, 1);
      }
    }

    // Ambient golden/cyan sanctuary motes
    for (const m of this.ambientMotes) {
      m.mesh.position.y = m.baseY + Math.sin(tSec * m.speed + m.phase) * 0.28;
      m.mesh.position.x = m.baseX + Math.cos(tSec * m.speed * 0.6 + m.phase) * 0.14;
    }

    // Sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      sp.vel.y -= 4.2 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.rotation.x += dt * 7;
      sp.mesh.rotation.y += dt * 9;
      sp.mesh.material.opacity = Math.max(0, sp.life / sp.maxLife);
      if (sp.life <= 0) {
        this.fxGroup.remove(sp.mesh);
        sp.mesh.material.dispose();
        this.sparks.splice(i, 1);
      }
    }

    // Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const p = 1 - Math.max(0, sw.life / sw.maxLife);
      const sc = 0.6 + p * sw.targetScale * 2.2;
      sw.mesh.scale.setScalar(sc);
      sw.mesh.lookAt(this.camera.position);
      sw.mesh.material.opacity = Math.max(0, (1 - p) * 0.85);
      if (sw.life <= 0) {
        this.fxGroup.remove(sw.mesh);
        sw.mesh.material.dispose();
        this.shockwaves.splice(i, 1);
      }
    }

    // Victory confetti
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.life -= dt;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.x += c.rx * dt;
      c.mesh.rotation.y += c.ry * dt;
      if (c.life <= 0 || c.mesh.position.y < -3.2) {
        this.fxGroup.remove(c.mesh);
        c.mesh.material.dispose();
        this.confetti.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this._rafId !== null) cancelAnimationFrame(this._rafId);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('resize', this._onResize);
    this.vesselColorTex?.dispose();
    this.vesselBumpTex?.dispose();
    this.stoneTex?.dispose();
    this.auraTex?.dispose();
    this.goldAuraTex?.dispose();
    this.ringGlowTex?.dispose();
    this.envRT?.dispose();
    this.pmrem?.dispose();
    this.renderer.dispose();
  }
}
