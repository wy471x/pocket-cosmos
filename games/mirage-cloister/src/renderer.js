/**
 * Mirage Cloister — Bright Blocky Toy-Brick & Molten Lava Orthographic 3D Renderer
 *
 * True (+1, +1, +1) orthographic projection so optical illusions align with pixel precision,
 * styled with LEGO-like studded bricks, glowing animated molten lava sea, sunny sky with
 * floating blocky clouds, toy courtyard props, and articulated blocky hero skins.
 */

import * as THREE from '../vendor/three.module.min.js';
import { CONFIG, buildGraph, isTileRevealed } from './puzzle.js';

const ISO_DIR = new THREE.Vector3(1, 1, 1).normalize();
const WATER_Y = -3.15;

export const HERO_SKINS = [
  {
    id: 'builder',
    name: 'Builder',
    badge: '👷',
    accent: '#ff8a1f',
    helmet: '#ffd426',
    helmetTrim: '#f59e0b',
    helmetStyle: 'hardhat',
    skin: '#f6c39b',
    hair: '#4a3121',
    beard: '#5c3c28',
    torso: '#ff6f1a',
    shirt: '#d7e0ea',
    stripe: '#eef6ff',
    pants: '#1d3a8a',
    boots: '#1f2937',
    pack: null,
  },
  {
    id: 'firefighter',
    name: 'Rescue',
    badge: '🚒',
    accent: '#ef4444',
    helmet: '#e52521',
    helmetTrim: '#ffd426',
    helmetStyle: 'fire',
    skin: '#f4c095',
    hair: '#2b2420',
    beard: null,
    torso: '#252a33',
    shirt: '#252a33',
    stripe: '#fde047',
    pants: '#1f242c',
    boots: '#111827',
    pack: '#94a3b8',
  },
  {
    id: 'medic',
    name: 'Medic',
    badge: '🩺',
    accent: '#14b8a6',
    helmet: '#14b8a6',
    helmetTrim: '#ffffff',
    helmetStyle: 'cap',
    skin: '#e8b08a',
    hair: '#1f232a',
    beard: null,
    torso: '#18b8a8',
    shirt: '#26cbb9',
    stripe: '#ffffff',
    pants: '#0f766e',
    boots: '#e2e8f0',
    pack: null,
  },
  {
    id: 'explorer',
    name: 'Captain',
    badge: '🧭',
    accent: '#3b82f6',
    helmet: '#2563eb',
    helmetTrim: '#ffd426',
    helmetStyle: 'cap',
    skin: '#f7c8a2',
    hair: '#5b3a24',
    beard: null,
    torso: '#facc15',
    shirt: '#fffbeb',
    stripe: '#2563eb',
    pants: '#1e40af',
    boots: '#7c2d12',
    pack: '#ea580c',
  },
];

export function getHeroSkin(skinId) {
  return HERO_SKINS.find((s) => s.id === skinId) || HERO_SKINS[0];
}

// Bright sunny toy-brick theme overrides per Act (keeps each act visually distinct while staying vivid & playful)
const ACT_THEMES = [
  {
    // Act I: Classic Sunny Grass Studs + Concrete Brick Stairs + Bright Orange Movers
    skyTop: '#2f98f4',
    skyMid: '#78d0ff',
    skyBottom: '#d8f4ff',
    hemiSky: '#ffffff',
    hemiGround: '#ffa84c',
    sunLight: '#fffbe8',
    stoneTop: '#73c93f',
    stoneSideA: '#55ab2b',
    stoneSideB: '#3f8a1e',
    stairTop: '#d9e1e8',
    stairSideA: '#b4c0cc',
    stairSideB: '#8e9dab',
    mechTop: '#ff9624',
    mechSideA: '#e06e0d',
    mechSideB: '#b85008',
    accent: '#ffd426',
  },
  {
    // Act II: Meadow Lime Studs + Sky-Blue Toy Movers
    skyTop: '#2491ef',
    skyMid: '#73d4ff',
    skyBottom: '#dcf7ff',
    hemiSky: '#ffffff',
    hemiGround: '#ff9a3d',
    sunLight: '#fffbe8',
    stoneTop: '#66c94c',
    stoneSideA: '#4ba835',
    stoneSideB: '#378726',
    stairTop: '#dfe7ee',
    stairSideA: '#b7c4d1',
    stairSideB: '#93a3b3',
    mechTop: '#38a3ff',
    mechSideA: '#1d7ee0',
    mechSideB: '#1660b3',
    accent: '#ffd426',
  },
  {
    // Act III: Tropical Emerald Studs + Golden-Coral Movers
    skyTop: '#3b90e8',
    skyMid: '#85caff',
    skyBottom: '#ffecc7',
    hemiSky: '#fffdf5',
    hemiGround: '#ff8a33',
    sunLight: '#fff5d9',
    stoneTop: '#56c25b',
    stoneSideA: '#3ca143',
    stoneSideB: '#2b8032',
    stairTop: '#e3e8ec',
    stairSideA: '#bec8d2',
    stairSideB: '#97a4b0',
    mechTop: '#ff6b4a',
    mechSideA: '#de482b',
    mechSideB: '#b33219',
    accent: '#ffd426',
  },
  {
    // Act IV: Sky Fortress Studs + Bright Gold-Azure Toy Movers
    skyTop: '#2783e6',
    skyMid: '#6fc3ff',
    skyBottom: '#d8f1ff',
    hemiSky: '#ffffff',
    hemiGround: '#ff9638',
    sunLight: '#fffaf0',
    stoneTop: '#76cc44',
    stoneSideA: '#57ab2c',
    stoneSideB: '#418a1f',
    stairTop: '#e5ebf2',
    stairSideA: '#c0ccd8',
    stairSideB: '#9aa8b8',
    mechTop: '#ffc726',
    mechSideA: '#e09b0d',
    mechSideB: '#b57606',
    accent: '#38bdf8',
  },
];

function getThemeForChapter(chapter) {
  const actIdx = Math.max(0, Math.min(ACT_THEMES.length - 1, (chapter?.act || 1) - 1));
  return ACT_THEMES[actIdx];
}

function makeStudTopTexture(baseHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle brick seam outline
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 125, 125);

  // Crisp 2x2 LEGO-style circular raised studs
  const centers = [
    [34, 34],
    [94, 34],
    [34, 94],
    [94, 94],
  ];
  for (const [cx, cy] of centers) {
    // Drop shadow under stud
    ctx.beginPath();
    ctx.arc(cx + 2, cy + 4, 17, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.17)';
    ctx.fill();

    // Stud base cylinder rim
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fillStyle = baseHex;
    ctx.fill();

    // Bright top bevel highlight
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.fill();

    // Inner bright cap
    ctx.beginPath();
    ctx.arc(cx - 2, cy - 2, 12, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLavaTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Rich warm molten orange magma base
  const bg = ctx.createLinearGradient(0, 0, 512, 512);
  bg.addColorStop(0.0, '#ff6a00');
  bg.addColorStop(0.5, '#f55100');
  bg.addColorStop(1.0, '#ff7300');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Soft organic magma heat patches (no hard polka-dots!)
  const drawWrapped = (fn) => {
    for (let ox = -512; ox <= 512; ox += 512) {
      for (let oy = -512; oy <= 512; oy += 512) {
        fn(ox, oy);
      }
    }
  };

  const patches = [
    [90, 80, 110, 68, 0.25, '#e03e00'],
    [290, 120, 130, 74, -0.2, '#d93800'],
    [450, 90, 95, 62, 0.4, '#e64500'],
    [150, 260, 125, 72, -0.3, '#d93800'],
    [360, 290, 115, 70, 0.18, '#e03e00'],
    [80, 420, 118, 66, -0.15, '#e03e00'],
    [280, 440, 124, 72, 0.32, '#d93800'],
    [460, 400, 105, 65, -0.25, '#e64500'],
  ];

  drawWrapped((ox, oy) => {
    for (const [x, y, rx, ry, rot, col] of patches) {
      const grad = ctx.createRadialGradient(x + ox, y + oy, 6, x + ox, y + oy, rx);
      grad.addColorStop(0, col);
      grad.addColorStop(0.7, 'rgba(224, 62, 0, 0.35)');
      grad.addColorStop(1, 'rgba(255, 110, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(x + ox, y + oy, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Organic wavy bright golden-yellow lava fracture veins (matching Floor-is-Lava flowing streaks)
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const veins = [
    [[0, 64], [92, 48], [186, 86], [286, 54], [392, 82], [512, 64]],
    [[0, 192], [110, 218], [220, 174], [336, 212], [430, 178], [512, 192]],
    [[0, 326], [88, 304], [198, 348], [308, 310], [422, 344], [512, 326]],
    [[0, 454], [116, 472], [234, 434], [352, 468], [448, 438], [512, 454]],
    // Cross-connecting crack forks
    [[186, 86], [206, 132], [220, 174]],
    [[336, 212], [320, 264], [308, 310]],
    [[198, 348], [218, 392], [234, 434]],
    [[422, 344], [436, 394], [448, 438]],
  ];

  // Outer warm glow pass
  for (const pts of veins) {
    ctx.strokeStyle = 'rgba(255, 214, 52, 0.42)';
    ctx.lineWidth = 18;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }
  // Mid bright yellow magma line
  for (const pts of veins) {
    ctx.strokeStyle = 'rgba(255, 234, 102, 0.85)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }
  // Core white-hot thin filament
  for (const pts of veins) {
    ctx.strokeStyle = 'rgba(255, 253, 218, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 3.2);
  return tex;
}

function makeBlockMaterials(topHex, sideAHex, sideBHex, topTexture = null, emissiveHex = '#000000', emissiveIntensity = 0) {
  const matTop = new THREE.MeshLambertMaterial({
    color: topTexture ? '#ffffff' : topHex,
    map: topTexture || null,
    emissive: emissiveHex,
    emissiveIntensity,
  });
  const matA = new THREE.MeshLambertMaterial({
    color: sideAHex,
    emissive: emissiveHex,
    emissiveIntensity: emissiveIntensity * 0.5,
  });
  const matB = new THREE.MeshLambertMaterial({
    color: sideBHex,
    emissive: emissiveHex,
    emissiveIntensity: emissiveIntensity * 0.5,
  });
  return [matA, matB, matTop, matB, matB, matA];
}

function makeSkyTexture(topHex, midHex, bottomHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, topHex);
  grad.addColorStop(0.55, midHex);
  grad.addColorStop(1.0, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CloisterRenderer {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-7, 7, 5, -5, -90, 180);
    this.lavaTex = makeLavaTexture();
    this.studTexCache = new Map();

    this.chapter = null;
    this.state = null;
    this.theme = ACT_THEMES[0];
    this.skinId = 'builder';

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2();

    this.tileHitMeshes = [];
    this.tileVisualMap = new Map();
    this.revealTileGroups = new Map();
    this.switchVisuals = new Map();
    this.portalGlows = [];
    this.mechRigMap = new Map();
    this.mechHitMeshes = [];

    this.goalVisual = null;
    this.illusionGroup = new THREE.Group();
    this.rippleGroup = new THREE.Group();
    this.dustGroup = new THREE.Group();
    this.particlePoints = null;
    this.lavaMesh = null;
    this.cloudMeshes = [];
    this.hoverRing = null;
    this.pilgrim = null;

    this.time = 0;
    this.walkQueue = [];
    this.activeStep = null;
    this.pilgrimWorldPos = new THREE.Vector3();
    this.pilgrimFacing = 0;
    this.celebrating = false;
    this.celebrateTime = 0;
    this.ripples = [];
    this.dustPuffs = [];
    this._dustCooldown = 0;
    this.obeliskMeshes = [];
    this.dragState = null;
    this.showcaseMode = true;
    this._showcaseMix = 1;
    this._viewportWidth = 1280;
    this._viewportHeight = 720;

    this._setupLights();
    this._setupHoverRing();
    this.resize();
  }

  _getStudTexture(hex) {
    if (!this.studTexCache.has(hex)) {
      this.studTexCache.set(hex, makeStudTopTexture(hex));
    }
    return this.studTexCache.get(hex);
  }

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight('#ffffff', '#ffa84c', 1.25);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fffbe8', 1.15);
    this.sunLight.position.set(16, 28, 10);
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight('#bae6fd', 0.42);
    this.rimLight.position.set(-14, 12, -16);
    this.scene.add(this.rimLight);
  }

  _setupHoverRing() {
    const geo = new THREE.RingGeometry(0.3, 0.39, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
      depthTest: true,
      side: THREE.DoubleSide,
    });
    this.hoverRing = new THREE.Mesh(geo, mat);
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);
  }

  setHeroSkin(skinId) {
    this.skinId = getHeroSkin(skinId).id;
    if (!this.chapter || !this.pilgrim) return;
    const savedPos = this.pilgrimWorldPos.clone();
    const savedFacing = this.pilgrimFacing;
    this.worldGroup.remove(this.pilgrim.group);
    this._disposeObject(this.pilgrim.group);
    this._buildPilgrim();
    this.pilgrimWorldPos.copy(savedPos);
    this.pilgrimFacing = savedFacing;
    this.pilgrim.group.position.copy(savedPos);
    this.pilgrim.bodyPivot.rotation.y = savedFacing;
    this.renderer.render(this.scene, this.camera);
  }

  setShowcaseMode(enabled, instant = false) {
    this.showcaseMode = Boolean(enabled);
    if (instant) {
      this._showcaseMix = this.showcaseMode ? 1 : 0;
      this._updateCameraFrustum(this._viewportWidth, this._viewportHeight);
      if (this.chapter) this.renderer.render(this.scene, this.camera);
    }
  }

  resize() {
    const parent = this.canvas.parentElement;
    const width = Math.max(320, parent ? parent.clientWidth : window.innerWidth);
    const height = Math.max(240, parent ? parent.clientHeight : window.innerHeight);
    this._viewportWidth = width;
    this._viewportHeight = height;
    this.renderer.setSize(width, height, false);
    this._updateCameraFrustum(width, height);
    if (this.chapter) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  _updateCameraFrustum(width, height) {
    const aspect = width / Math.max(1, height);
    const zoom = this.chapter ? this.chapter.cameraZoom : 1.0;
    const baseHalfH = aspect < 1 ? (6.4 / aspect) * 0.78 / zoom : 6.0 / zoom;
    const halfH = Math.max(5.0, Math.min(13.5, baseHalfH));
    const halfW = halfH * aspect;
    const mix = this._showcaseMix || 0;
    const isWide = width >= 840 && aspect >= 1.08;
    const shiftX = isWide ? halfW * 0.34 * mix : 0;
    const shiftY = isWide ? -halfH * 0.08 * mix : -halfH * 0.28 * mix;
    this.camera.left = -halfW - shiftX;
    this.camera.right = halfW - shiftX;
    this.camera.top = halfH + shiftY;
    this.camera.bottom = -halfH + shiftY;
    this.camera.updateProjectionMatrix();
  }

  _disposeObject(obj) {
    obj?.traverse?.((child) => {
      if (child.geometry) child.geometry.dispose?.();
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose?.());
      else if (child.material) child.material.dispose?.();
    });
  }

  _clearGroup(group) {
    while (group.children.length > 0) {
      const child = group.children.pop();
      this._disposeObject(child);
    }
  }

  loadChapter(chapter, state) {
    this.chapter = chapter;
    this.state = state;
    this.theme = getThemeForChapter(chapter);
    this.walkQueue = [];
    this.activeStep = null;
    this.celebrating = false;
    this.celebrateTime = 0;
    this.ripples = [];
    this.dustPuffs = [];
    this.obeliskMeshes = [];
    this.cloudMeshes = [];
    this.portalGlows = [];
    this.tileHitMeshes = [];
    this.tileVisualMap.clear();
    this.revealTileGroups.clear();
    this.switchVisuals.clear();
    this.mechRigMap.clear();
    this.mechHitMeshes = [];
    this.dragState = null;

    this._clearGroup(this.worldGroup);
    this._clearGroup(this.illusionGroup);
    this._clearGroup(this.rippleGroup);
    this._clearGroup(this.dustGroup);
    this.worldGroup.add(this.illusionGroup);
    this.worldGroup.add(this.rippleGroup);
    this.worldGroup.add(this.dustGroup);

    const pal = this.theme;
    if (this.scene.background && this.scene.background.dispose) {
      this.scene.background.dispose();
    }
    this.scene.background = makeSkyTexture(pal.skyTop, pal.skyMid, pal.skyBottom);
    this.hemiLight.color.set(pal.hemiSky);
    this.hemiLight.groundColor.set(pal.hemiGround);
    this.sunLight.color.set(pal.sunLight);

    const [tx, ty, tz] = chapter.cameraTarget;
    this.cameraTarget = new THREE.Vector3(tx, ty, tz);
    this.camera.position.copy(this.cameraTarget).addScaledVector(ISO_DIR, 48);
    this.camera.lookAt(this.cameraTarget);

    this._buildLavaSea();
    this._buildSkyClouds();
    this._buildAmbientEmbers();
    this._buildStaticTiles(chapter, state);
    this._buildMechanisms(chapter, state);
    this._buildDecor(chapter);
    this._buildPilgrim();

    this.snapPilgrimToTile(state.playerTileId);
    this.syncState(state, true);
    this.resize();
    this.renderer.render(this.scene, this.camera);
  }

  _buildLavaSea() {
    // Framed glowing molten lava basin below the brick towers so the sunny blue sky & clouds shine above!
    const zoom = this.chapter?.cameraZoom || 1.0;
    const radius = Math.min(11.0, Math.max(7.4, 7.6 / Math.max(0.68, zoom)));

    const lavaGeo = new THREE.CircleGeometry(radius, 48);
    lavaGeo.rotateX(-Math.PI / 2);
    const lavaMat = new THREE.MeshBasicMaterial({
      map: this.lavaTex,
      color: '#ffffff',
    });
    this.lavaMesh = new THREE.Mesh(lavaGeo, lavaMat);
    this.lavaMesh.position.set(this.cameraTarget.x, WATER_Y, this.cameraTarget.z);
    this.worldGroup.add(this.lavaMesh);

    // Chunky dark-basalt toy rim framing the floating lava island cleanly against the bright blue sky
    const rimGeo = new THREE.TorusGeometry(radius, 0.24, 8, 48);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = new THREE.MeshLambertMaterial({ color: '#c2410c', emissive: '#ff6a00', emissiveIntensity: 0.28 });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.position.set(this.cameraTarget.x, WATER_Y + 0.04, this.cameraTarget.z);
    this.worldGroup.add(rimMesh);

    // Warm inner magma shimmer ring
    const glowRingGeo = new THREE.RingGeometry(radius * 0.52, radius * 0.55, 48);
    glowRingGeo.rotateX(-Math.PI / 2);
    const glowRingMat = new THREE.MeshBasicMaterial({
      color: '#fff3a1',
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
    });
    const glowRing = new THREE.Mesh(glowRingGeo, glowRingMat);
    glowRing.position.set(this.cameraTarget.x, WATER_Y + 0.03, this.cameraTarget.z);
    this.worldGroup.add(glowRing);
  }

  _buildSkyClouds() {
    const cloudMat = new THREE.MeshLambertMaterial({
      color: '#ffffff',
      emissive: '#ffffff',
      emissiveIntensity: 0.45,
    });
    // Positioned in the upper sky behind the monument (negative X/Z relative to +1,+1,+1 ortho camera)
    const cloudSpecs = [
      { ox: -5.2, oy: 4.8, oz: -5.2, s: 1.05 },
      { ox: -1.8, oy: 5.8, oz: -6.8, s: 0.9 },
      { ox: -7.4, oy: 4.2, oz: -1.4, s: 0.95 },
      { ox: 2.2, oy: 5.5, oz: -6.2, s: 0.85 },
      { ox: -6.2, oy: 5.4, oz: -8.0, s: 1.15 },
    ];
    for (const c of cloudSpecs) {
      const g = new THREE.Group();
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 1.15), cloudMat);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.62, 0.96), cloudMat);
      b2.position.set(-0.28, 0.42, 0.05);
      const b3 = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.48, 0.88), cloudMat);
      b3.position.set(0.52, 0.28, -0.06);
      g.add(b1, b2, b3);
      g.scale.setScalar(c.s);
      g.position.set(this.cameraTarget.x + c.ox, this.cameraTarget.y + c.oy, this.cameraTarget.z + c.oz);
      g.userData = {
        baseX: g.position.x,
        baseY: g.position.y,
        phase: Math.random() * Math.PI * 2,
        speed: 0.25 + Math.random() * 0.2,
      };
      this.worldGroup.add(g);
      this.cloudMeshes.push(g);
    }
  }

  _buildAmbientEmbers() {
    const count = CONFIG.ambientParticleCount;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 20 + this.cameraTarget.x;
      positions[i * 3 + 1] = WATER_Y + Math.random() * 8.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 20 + this.cameraTarget.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#ffe566',
      size: 3.4,
      transparent: true,
      opacity: 0.85,
      sizeAttenuation: false,
    });
    this.particlePoints = new THREE.Points(geo, mat);
    this.worldGroup.add(this.particlePoints);
  }

  _createTileMesh(tile, isMech = false, pal = this.theme) {
    const group = new THREE.Group();
    const isStair = tile.kind === 'stair';
    const topHex = isMech ? pal.mechTop : isStair ? pal.stairTop : pal.stoneTop;
    const sideA = isMech ? pal.mechSideA : isStair ? pal.stairSideA : pal.stoneSideA;
    const sideB = isMech ? pal.mechSideB : isStair ? pal.stairSideB : pal.stoneSideB;
    const studTex = isStair ? null : this._getStudTexture(topHex);

    if (isStair) {
      const [sx, sz] = tile.stairDir || [1, 0];
      const baseMats = makeBlockMaterials(topHex, sideA, sideB);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 1), baseMats);
      base.position.y = -0.25;
      group.add(base);

      for (let i = 0; i < 4; i += 1) {
        const stepH = (i + 1) * 0.25;
        const stepSizeX = sx !== 0 ? 0.25 : 1.0;
        const stepSizeZ = sz !== 0 ? 0.25 : 1.0;
        const offset = -0.375 + i * 0.25;
        const stepMesh = new THREE.Mesh(
          new THREE.BoxGeometry(stepSizeX, stepH, stepSizeZ),
          makeBlockMaterials(topHex, sideA, sideB),
        );
        stepMesh.position.set(sx * offset, stepH * 0.5, sz * offset);
        group.add(stepMesh);
      }
    } else {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        makeBlockMaterials(topHex, sideA, sideB, studTex),
      );
      group.add(box);

      // Subtle crisp LEGO brick lip along the top edge
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(1.02, 0.08, 1.02),
        makeBlockMaterials(topHex, sideA, sideB, studTex),
      );
      trim.position.y = 0.46;
      group.add(trim);
    }

    if (tile.pillar) {
      const colHeight = Math.max(1.0, tile.y - WATER_Y - 0.35);
      // Chunky light-grey concrete/stone toy pillar descending into the molten lava
      const colMats = makeBlockMaterials(pal.stairTop, pal.stairSideA, pal.stairSideB);
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.74, colHeight, 0.74), colMats);
      col.position.y = -0.5 - colHeight / 2;
      group.add(col);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.9), colMats);
      cap.position.y = -0.58;
      group.add(cap);
    }

    if (tile.arch) {
      const archGroup = new THREE.Group();
      const pillarGeo = new THREE.BoxGeometry(0.16, 1.48, 0.16);
      const archMats = makeBlockMaterials(pal.stairTop, pal.stairSideA, pal.stairSideB);
      const leftP = new THREE.Mesh(pillarGeo, archMats);
      const rightP = new THREE.Mesh(pillarGeo, archMats);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.24, 0.24), archMats);
      leftP.position.set(-0.42, 1.24, 0);
      rightP.position.set(0.42, 1.24, 0);
      lintel.position.set(0, 2.02, 0);
      const finial = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.24, 0.24),
        new THREE.MeshLambertMaterial({ color: pal.accent }),
      );
      finial.position.set(0, 2.26, 0);
      archGroup.add(leftP, rightP, lintel, finial);
      if (tile.arch === 'x') archGroup.rotation.y = Math.PI / 2;
      group.add(archGroup);
    }

    // Playful glowing portal archway in bright toy-block style
    if (tile.kind === 'door') {
      const doorGroup = new THREE.Group();
      const frameMats = makeBlockMaterials('#38bdf8', '#0284c7', '#0369a1');
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.34, 0.28), frameMats);
      housing.position.set(0, 1.17, -0.34);
      doorGroup.add(housing);

      const voidMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.96, 0.08),
        new THREE.MeshBasicMaterial({ color: '#0f172a' }),
      );
      voidMesh.position.set(0, 0.99, -0.2);
      doorGroup.add(voidMesh);

      const veilMat = new THREE.MeshBasicMaterial({
        color: '#67e8f9',
        transparent: true,
        opacity: 0.72,
      });
      const veil = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.88), veilMat);
      veil.position.set(0, 0.99, -0.155);
      doorGroup.add(veil);
      this.portalGlows.push(veil);

      const key = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.2, 0.2),
        new THREE.MeshBasicMaterial({ color: '#ffd426' }),
      );
      key.position.set(0, 1.94, -0.32);
      key.rotation.y = Math.PI / 4;
      doorGroup.add(key);

      const threshold = new THREE.Mesh(
        new THREE.RingGeometry(0.24, 0.34, 16),
        new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.8, side: THREE.DoubleSide }),
      );
      threshold.rotation.x = -Math.PI / 2;
      threshold.position.y = 0.525;
      doorGroup.add(threshold);

      group.add(doorGroup);
    }

    if (tile.kind === 'switch') {
      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.34, 0.1, 16),
        new THREE.MeshLambertMaterial({
          color: '#ffd426',
          emissive: '#ff8800',
          emissiveIntensity: 0.4,
        }),
      );
      plate.position.y = 0.55;
      group.add(plate);

      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.34, 0.43, 20),
        new THREE.MeshBasicMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: 0.82,
          side: THREE.DoubleSide,
        }),
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.52;
      group.add(halo);
      this.switchVisuals.set(tile.switchId, { plate, halo, pressed: false });
    }

    if (tile.kind === 'goal') {
      // Bright golden trophy/flagstone goal pad with spinning golden star-gem & pennant
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.44, 0.12, 16),
        new THREE.MeshLambertMaterial({ color: '#ffd426' }),
      );
      plinth.position.y = 0.56;
      group.add(plinth);

      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.26, 0),
        new THREE.MeshStandardMaterial({
          color: '#fff59d',
          emissive: '#ffaa00',
          emissiveIntensity: 0.72,
          roughness: 0.2,
          metalness: 0.25,
        }),
      );
      core.position.y = 1.28;
      group.add(core);

      const ringOuter = new THREE.Mesh(
        new THREE.TorusGeometry(0.4, 0.032, 8, 28),
        new THREE.MeshBasicMaterial({ color: '#ffd426', transparent: true, opacity: 0.9 }),
      );
      ringOuter.position.y = 1.28;
      group.add(ringOuter);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.38, 5.2, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#fff59d',
          transparent: true,
          opacity: 0.0,
          side: THREE.DoubleSide,
        }),
      );
      beam.position.y = 3.1;
      group.add(beam);

      this.goalVisual = { core, ringOuter, beam, baseY: 1.28 };
    }

    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.98, 0.14, 0.98),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitMesh.position.y = 0.54;
    hitMesh.userData = { hitKind: 'tile', tileId: tile.id };
    group.add(hitMesh);
    this.tileHitMeshes.push(hitMesh);
    this.tileVisualMap.set(tile.id, group);

    return group;
  }

  _buildStaticTiles(chapter, state) {
    for (const tile of chapter.tiles) {
      const group = this._createTileMesh(tile, false, this.theme);
      if (tile.revealBy || tile.revealByAll) {
        const revealed = isTileRevealed(tile, state.switches);
        group.position.set(tile.x, revealed ? tile.y : tile.y - 2.6, tile.z);
        group.visible = revealed;
        this.revealTileGroups.set(tile.id, {
          tile,
          group,
          targetY: tile.y,
          hiddenY: tile.y - 2.6,
          animProgress: revealed ? 1 : 0,
        });
      } else {
        group.position.set(tile.x, tile.y, tile.z);
      }
      this.worldGroup.add(group);
    }
  }

  _buildMechanisms(chapter, state) {
    const pal = this.theme;
    for (const mech of chapter.mechanisms) {
      const step = state.mechSteps[mech.id] ?? mech.initialStep;
      if (mech.type === 'rotator') {
        const pivotGroup = new THREE.Group();
        pivotGroup.position.set(mech.pivot[0], mech.pivot[1], mech.pivot[2]);
        const initAngle = step * (Math.PI / 2);
        pivotGroup.rotation.y = initAngle;

        for (const mt of mech.tiles) {
          const tileGroup = this._createTileMesh({ ...mt, kind: 'mech' }, true, pal);
          tileGroup.position.set(mt.lx, mt.ly, mt.lz);

          const sideHitX = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.84, 0.9),
            new THREE.MeshBasicMaterial({ visible: false }),
          );
          sideHitX.position.set(0.51, -0.08, 0);
          sideHitX.userData = { hitKind: 'mechanism', mechId: mech.id };
          tileGroup.add(sideHitX);
          this.mechHitMeshes.push(sideHitX);

          const sideHitZ = new THREE.Mesh(
            new THREE.BoxGeometry(0.9, 0.84, 0.14),
            new THREE.MeshBasicMaterial({ visible: false }),
          );
          sideHitZ.position.set(0, -0.08, 0.51);
          sideHitZ.userData = { hitKind: 'mechanism', mechId: mech.id };
          tileGroup.add(sideHitZ);
          this.mechHitMeshes.push(sideHitZ);

          pivotGroup.add(tileGroup);
        }

        const wheelGroup = new THREE.Group();
        const [wx, wy, wz] = mech.wheelOffset || [0, -0.76, 0];
        wheelGroup.position.set(wx, wy, wz);

        const hubMat = new THREE.MeshLambertMaterial({
          color: '#ffd426',
          emissive: '#ff8a00',
          emissiveIntensity: 0.25,
        });
        const pegMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });

        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.26, 16), hubMat);
        wheelGroup.add(hub);

        for (let i = 0; i < 4; i += 1) {
          const ang = (i * Math.PI) / 2;
          const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.0, 8), pegMat);
          spoke.rotation.z = Math.PI / 2;
          spoke.rotation.y = ang;
          spoke.position.set(Math.cos(ang) * 0.48, 0, Math.sin(ang) * 0.48);
          wheelGroup.add(spoke);

          const knob = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), hubMat);
          knob.position.set(Math.cos(ang) * 0.96, 0, Math.sin(ang) * 0.96);
          wheelGroup.add(knob);
        }

        const halo = new THREE.Mesh(
          new THREE.RingGeometry(0.96, 1.08, 28),
          new THREE.MeshBasicMaterial({
            color: '#ffffff',
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
          }),
        );
        halo.rotation.x = -Math.PI / 2;
        wheelGroup.add(halo);

        const hitMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(1.18, 1.18, 0.52, 16),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        hitMesh.userData = { hitKind: 'mechanism', mechId: mech.id };
        wheelGroup.add(hitMesh);
        this.mechHitMeshes.push(hitMesh);

        pivotGroup.add(wheelGroup);
        this.worldGroup.add(pivotGroup);

        this.mechRigMap.set(mech.id, {
          mech,
          group: pivotGroup,
          halo,
          currentValue: initAngle,
          targetValue: initAngle,
          dragging: false,
        });
      } else if (mech.type === 'slider') {
        const sliderGroup = new THREE.Group();
        const ax = mech.axis === 'x' ? 1 : 0;
        const ay = mech.axis === 'y' ? 1 : 0;
        const az = mech.axis === 'z' ? 1 : 0;

        const firstTile = mech.tiles[0];
        const railLen = mech.maxStep - mech.minStep + 0.6;
        const midStep = (mech.minStep + mech.maxStep) / 2;
        const railGeo = new THREE.BoxGeometry(
          ax ? railLen : 0.18,
          ay ? railLen : 0.18,
          az ? railLen : 0.18,
        );
        const rail = new THREE.Mesh(
          railGeo,
          new THREE.MeshLambertMaterial({ color: '#cbd5e1' }),
        );
        rail.position.set(
          firstTile.x + ax * midStep,
          firstTile.y + ay * midStep - (ay ? 0.5 : 0.55),
          firstTile.z + az * midStep,
        );
        this.worldGroup.add(rail);

        for (const mt of mech.tiles) {
          const tileGroup = this._createTileMesh({ ...mt, kind: 'mech' }, true, pal);
          tileGroup.position.set(mt.x, mt.y, mt.z);

          const dotMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
          const badgeMat = new THREE.MeshLambertMaterial({
            color: '#2563eb',
            emissive: '#38bdf8',
            emissiveIntensity: 0.2,
          });

          const addGripFace = (side) => {
            const plate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.58, 0.58), badgeMat);
            if (side === 'x') {
              plate.position.set(0.51, 0, 0);
            } else {
              plate.rotation.y = Math.PI / 2;
              plate.position.set(0, 0, 0.51);
            }
            tileGroup.add(plate);

            for (let d = -1; d <= 1; d += 1) {
              const dot = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), dotMat);
              if (side === 'x') {
                dot.position.set(0.54, ay ? d * 0.16 : 0, ay ? 0 : d * 0.16);
              } else {
                dot.position.set(ay ? 0 : d * 0.16, ay ? d * 0.16 : 0, 0.54);
              }
              tileGroup.add(dot);
            }
          };
          addGripFace('x');
          addGripFace('z');

          const sideHitX = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.86, 0.92),
            new THREE.MeshBasicMaterial({ visible: false }),
          );
          sideHitX.position.set(0.54, -0.07, 0);
          sideHitX.userData = { hitKind: 'mechanism', mechId: mech.id };
          tileGroup.add(sideHitX);
          this.mechHitMeshes.push(sideHitX);

          const sideHitZ = new THREE.Mesh(
            new THREE.BoxGeometry(0.92, 0.86, 0.18),
            new THREE.MeshBasicMaterial({ visible: false }),
          );
          sideHitZ.position.set(0, -0.07, 0.54);
          sideHitZ.userData = { hitKind: 'mechanism', mechId: mech.id };
          tileGroup.add(sideHitZ);
          this.mechHitMeshes.push(sideHitZ);

          sliderGroup.add(tileGroup);
        }

        const handleKnob = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.32, 0.32),
          new THREE.MeshStandardMaterial({
            color: '#ffd426',
            emissive: '#ff8a00',
            emissiveIntensity: 0.36,
            roughness: 0.3,
          }),
        );
        handleKnob.position.set(firstTile.x, firstTile.y - 0.85, firstTile.z);
        handleKnob.userData = { hitKind: 'mechanism', mechId: mech.id };
        sliderGroup.add(handleKnob);
        this.mechHitMeshes.push(handleKnob);

        sliderGroup.position.set(ax * step, ay * step, az * step);
        this.worldGroup.add(sliderGroup);

        this.mechRigMap.set(mech.id, {
          mech,
          group: sliderGroup,
          handleKnob,
          currentValue: step,
          targetValue: step,
          dragging: false,
        });
      }
    }
  }

  _createToyTree(height = 1.6) {
    const g = new THREE.Group();
    const trunkMat = new THREE.MeshLambertMaterial({ color: '#8b5a2b' });
    const leafTop = new THREE.MeshLambertMaterial({ color: '#45b836' });
    const leafDark = new THREE.MeshLambertMaterial({ color: '#2f8f24' });

    const trunkH = Math.max(0.55, Math.min(1.0, height * 0.45));
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.28, trunkH, 0.28), trunkMat);
    trunk.position.y = trunkH / 2;
    const crownBase = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.58, 0.86), leafDark);
    crownBase.position.y = trunkH + 0.24;
    const crownTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.62), leafTop);
    crownTop.position.y = trunkH + 0.66;
    g.add(trunk, crownBase, crownTop);
    return g;
  }

  _createFlowerBox() {
    const g = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: '#a07855' });
    const dirt = new THREE.MeshLambertMaterial({ color: '#4a3525' });
    const petal = new THREE.MeshLambertMaterial({ color: '#ffd426', emissive: '#f59e0b', emissiveIntensity: 0.2 });
    const stem = new THREE.MeshLambertMaterial({ color: '#3ea32b' });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.22, 0.56), wood);
    frame.position.y = 0.11;
    const soil = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.42), dirt);
    soil.position.y = 0.2;
    g.add(frame, soil);

    const flowerOffsets = [[-0.18, -0.06], [0.16, 0.05], [0.02, -0.08]];
    for (const [fx, fz] of flowerOffsets) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.05), stem);
      st.position.set(fx, 0.28, fz);
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.14), petal);
      fl.position.set(fx, 0.36, fz);
      g.add(st, fl);
    }
    return g;
  }

  _buildDecor(chapter) {
    const pal = this.theme;
    const brickMats = makeBlockMaterials(pal.stairTop, pal.stairSideA, pal.stairSideB);
    const grassMats = makeBlockMaterials(pal.stoneTop, pal.stoneSideA, pal.stoneSideB, this._getStudTexture(pal.stoneTop));
    const flagMat = new THREE.MeshLambertMaterial({ color: '#22c55e', emissive: '#16a34a', emissiveIntensity: 0.2 });
    const poleMat = new THREE.MeshLambertMaterial({ color: '#e2e8f0' });

    const decorList = chapter.decor || [];
    decorList.forEach((d, idx) => {
      if (d.kind === 'spire') {
        // Chunky concrete brick tower topped with either a blocky toy tree or green pennant flag!
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.88, d.h, 0.88), brickMats);
        body.position.y = d.h / 2 - 0.5;
        const grassCap = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.24, 0.94), grassMats);
        grassCap.position.y = d.h - 0.38;

        const baseH = Math.max(1, d.y - WATER_Y - 0.4);
        const foundation = new THREE.Mesh(new THREE.BoxGeometry(0.76, baseH, 0.76), brickMats);
        foundation.position.y = -0.5 - baseH / 2;
        g.add(body, grassCap, foundation);

        if (idx % 3 === 0) {
          const tree = this._createToyTree(1.2);
          tree.position.y = d.h - 0.26;
          g.add(tree);
        } else if (idx % 3 === 1) {
          const box = this._createFlowerBox();
          box.position.y = d.h - 0.26;
          g.add(box);
        } else {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 8), poleMat);
          pole.position.y = d.h + 0.25;
          const flag = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.28, 0.05), flagMat);
          flag.position.set(0.24, d.h + 0.62, 0);
          g.add(pole, flag);
        }

        g.position.set(d.x, d.y, d.z);
        this.worldGroup.add(g);
      } else if (d.kind === 'column') {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.56, d.h, 0.56), brickMats);
        col.position.set(d.x, d.y, d.z);
        this.worldGroup.add(col);
      } else if (d.kind === 'obelisk') {
        // Floating LEGO sky-island block with mini tree
        const ob = new THREE.Group();
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 0.92), grassMats);
        const under = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.45, 0.76), brickMats);
        under.position.y = -0.52;
        const tree = this._createToyTree(1.0);
        tree.position.y = 0.31;
        ob.add(block, under, tree);
        ob.position.set(d.x, d.y, d.z);
        ob.userData = { baseY: d.y, phase: Math.random() * Math.PI * 2 };
        this.worldGroup.add(ob);
        this.obeliskMeshes.push(ob);
      }
    });
  }

  _buildPilgrim() {
    const s = getHeroSkin(this.skinId);
    const group = new THREE.Group();

    const skinMat = new THREE.MeshLambertMaterial({ color: s.skin });
    const hairMat = new THREE.MeshLambertMaterial({ color: s.hair });
    const helmetMat = new THREE.MeshLambertMaterial({ color: s.helmet });
    const trimMat = new THREE.MeshLambertMaterial({ color: s.helmetTrim });
    const torsoMat = new THREE.MeshLambertMaterial({ color: s.torso });
    const shirtMat = new THREE.MeshLambertMaterial({ color: s.shirt });
    const stripeMat = new THREE.MeshLambertMaterial({ color: s.stripe });
    const pantsMat = new THREE.MeshLambertMaterial({ color: s.pants });
    const bootsMat = new THREE.MeshLambertMaterial({ color: s.boots });
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#18181b' });

    const bodyPivot = new THREE.Group();

    // ---- Legs (pivoting cleanly at hips y = 0.36) ----
    const makeLeg = (xOff) => {
      const hip = new THREE.Group();
      hip.position.set(xOff, 0.36, 0);
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.28, 0.16), pantsMat);
      thigh.position.y = -0.14;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.09, 0.19), bootsMat);
      boot.position.set(0, -0.315, 0.015);
      hip.add(thigh, boot);
      return hip;
    };
    const legL = makeLeg(-0.09);
    const legR = makeLeg(0.09);

    // ---- Torso (broad blocky vest + reflective stripes) ----
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.22), torsoMat);
    torso.position.y = 0.55;

    // Front & back vest stripes (high-vis builder/firefighter/medic signature!)
    const stripeFL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.36, 0.02), stripeMat);
    stripeFL.position.set(-0.09, 0.55, 0.115);
    const stripeFR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.36, 0.02), stripeMat);
    stripeFR.position.set(0.09, 0.55, 0.115);
    const stripeBL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.36, 0.02), stripeMat);
    stripeBL.position.set(-0.09, 0.55, -0.115);
    const stripeBR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.36, 0.02), stripeMat);
    stripeBR.position.set(0.09, 0.55, -0.115);
    const beltBand = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.055, 0.23), stripeMat);
    beltBand.position.y = 0.42;

    bodyPivot.add(legL, legR, torso, stripeFL, stripeFR, stripeBL, stripeBR, beltBand);

    // Optional back tank / explorer backpack
    if (s.pack) {
      const packMat = new THREE.MeshLambertMaterial({ color: s.pack });
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.12), packMat);
      pack.position.set(0, 0.57, -0.16);
      bodyPivot.add(pack);
    }

    // ---- Arms (pivoting at shoulders y = 0.70) ----
    const makeArm = (xOff) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(xOff, 0.7, 0);
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.15), shirtMat);
      sleeve.position.y = -0.08;
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.19, 0.13), skinMat);
      forearm.position.y = -0.25;
      shoulder.add(sleeve, forearm);
      return shoulder;
    };
    const armL = makeArm(-0.25);
    const armR = makeArm(0.25);
    bodyPivot.add(armL, armR);

    // ---- Blocky Head + Face + Helmet/Cap ----
    const headGroup = new THREE.Group();
    headGroup.position.y = 0.89;

    const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.29, 0.29), skinMat);
    headGroup.add(headBox);

    // Hair along back and sides
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.305, 0.24, 0.12), hairMat);
    hairBack.position.set(0, 0.02, -0.095);
    headGroup.add(hairBack);

    // Crisp blocky eyes & eyebrows on front (+Z)
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.045, 0.02), eyeMat);
    eyeL.position.set(-0.065, 0.02, 0.148);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.045, 0.02), eyeMat);
    eyeR.position.set(0.065, 0.02, 0.148);
    const browL = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.022, 0.022), hairMat);
    browL.position.set(-0.065, 0.068, 0.15);
    const browR = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.022, 0.022), hairMat);
    browR.position.set(0.065, 0.068, 0.15);
    headGroup.add(eyeL, eyeR, browL, browR);

    if (s.beard) {
      const beardMat = new THREE.MeshLambertMaterial({ color: s.beard });
      const chin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.025), beardMat);
      chin.position.set(0, -0.095, 0.148);
      headGroup.add(chin);
    }

    // Helmet / Hat
    const hatCrown = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.34), helmetMat);
    hatCrown.position.y = 0.16;
    const hatTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.065, 0.26), helmetMat);
    hatTop.position.y = 0.245;
    const hatBrim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.16), trimMat);
    hatBrim.position.set(0, 0.115, 0.14);
    headGroup.add(hatCrown, hatTop, hatBrim);

    if (s.helmetStyle === 'hardhat') {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.28), trimMat);
      ridge.position.y = 0.26;
      headGroup.add(ridge);
    } else if (s.helmetStyle === 'fire') {
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.04), trimMat);
      shield.position.set(0, 0.17, 0.175);
      headGroup.add(shield);
    }

    bodyPivot.add(headGroup);

    // ---- Ground Shadow + Glowing Translucent Player Ring (iconic Floor-is-Lava marker!) ----
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 18),
      new THREE.MeshBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.28 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;

    const footRing = new THREE.Mesh(
      new THREE.RingGeometry(0.29, 0.36, 24),
      new THREE.MeshBasicMaterial({
        color: '#e0faff',
        transparent: true,
        opacity: 0.86,
        side: THREE.DoubleSide,
      }),
    );
    footRing.rotation.x = -Math.PI / 2;
    footRing.position.y = 0.022;

    group.add(shadow, footRing, bodyPivot);
    this.worldGroup.add(group);
    this.pilgrim = { group, bodyPivot, legL, legR, armL, armR, headGroup, shadow, footRing };
  }

  _spawnFootDust(worldPos) {
    const geo = new THREE.BoxGeometry(0.13, 0.13, 0.13);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
    });
    const puff = new THREE.Mesh(geo, mat);
    puff.position.set(
      worldPos.x + (Math.random() - 0.5) * 0.22,
      worldPos.y + 0.08,
      worldPos.z + (Math.random() - 0.5) * 0.22,
    );
    this.dustGroup.add(puff);
    this.dustPuffs.push({ mesh: puff, age: 0, duration: 0.42 });
  }

  _getTileLiveWorldPos(tileId) {
    const graph = buildGraph(this.chapter, this.state);
    const tile = graph.byId.get(tileId);
    if (!tile) return new THREE.Vector3();

    if (tile.mechId) {
      const rig = this.mechRigMap.get(tile.mechId);
      if (rig) {
        const mech = rig.mech;
        if (mech.type === 'rotator') {
          const mt = mech.tiles.find((t) => t.id === tileId);
          if (mt) {
            const ang = rig.currentValue;
            const c = Math.cos(ang);
            const s = Math.sin(ang);
            const rx = mt.lx * c + mt.lz * s;
            const rz = -mt.lx * s + mt.lz * c;
            return new THREE.Vector3(mech.pivot[0] + rx, mech.pivot[1] + mt.ly + 0.5, mech.pivot[2] + rz);
          }
        } else if (mech.type === 'slider') {
          const mt = mech.tiles.find((t) => t.id === tileId);
          if (mt) {
            const ax = mech.axis === 'x' ? 1 : 0;
            const ay = mech.axis === 'y' ? 1 : 0;
            const az = mech.axis === 'z' ? 1 : 0;
            return new THREE.Vector3(
              mt.x + ax * rig.currentValue,
              mt.y + ay * rig.currentValue + 0.5,
              mt.z + az * rig.currentValue,
            );
          }
        }
      }
    }

    const extraY = tile.kind === 'stair' ? 0.55 : 0.5;
    return new THREE.Vector3(tile.x, tile.y + extraY, tile.z);
  }

  snapPilgrimToTile(tileId) {
    const pos = this._getTileLiveWorldPos(tileId);
    this.pilgrimWorldPos.copy(pos);
    if (this.pilgrim) {
      this.pilgrim.group.position.copy(pos);
      this.pilgrim.bodyPivot.scale.setScalar(1);
    }
  }

  syncState(state, immediate = false) {
    this.state = state;
    if (!this.chapter) return;

    for (const [mechId, rig] of this.mechRigMap.entries()) {
      const step = state.mechSteps[mechId] ?? rig.mech.initialStep;
      const targetVal = rig.mech.type === 'rotator' ? this._nearestAngle(rig.currentValue, step * (Math.PI / 2)) : step;
      rig.targetValue = targetVal;
      if (immediate) {
        rig.currentValue = targetVal;
        this._applyRigTransform(rig);
      }
    }

    for (const [swId, swVis] of this.switchVisuals.entries()) {
      const active = Boolean(state.switches[swId]);
      swVis.pressed = active;
      swVis.plate.position.y = active ? 0.51 : 0.55;
      swVis.plate.material.emissiveIntensity = active ? 0.95 : 0.4;
      swVis.halo.material.opacity = active ? 0.95 : 0.5;
    }
    for (const info of this.revealTileGroups.values()) {
      const revealed = isTileRevealed(info.tile, state.switches);
      if (revealed) {
        info.group.visible = true;
        if (immediate) {
          info.animProgress = 1;
          info.group.position.y = info.targetY;
        }
      } else {
        info.animProgress = 0;
        info.group.visible = false;
        info.group.position.y = info.hiddenY;
      }
    }

    this._rebuildIllusionSeamVisuals();
  }

  _nearestAngle(current, targetMod) {
    const twoPi = Math.PI * 2;
    let diff = ((targetMod - current) % twoPi + twoPi) % twoPi;
    if (diff > Math.PI) diff -= twoPi;
    return current + diff;
  }

  _applyRigTransform(rig) {
    if (rig.mech.type === 'rotator') {
      rig.group.rotation.y = rig.currentValue;
    } else if (rig.mech.type === 'slider') {
      const ax = rig.mech.axis === 'x' ? 1 : 0;
      const ay = rig.mech.axis === 'y' ? 1 : 0;
      const az = rig.mech.axis === 'z' ? 1 : 0;
      rig.group.position.set(ax * rig.currentValue, ay * rig.currentValue, az * rig.currentValue);
    }
  }

  _rebuildIllusionSeamVisuals() {
    this._clearGroup(this.illusionGroup);
    if (!this.chapter || !this.state) return;
    const { illusionSeams } = buildGraph(this.chapter, this.state);

    for (const { a, b } of illusionSeams) {
      const high = a.y > b.y ? a : b;
      const low = a.y > b.y ? b : a;
      const dpx = high.px - low.px;
      const dpz = high.pz - low.pz;

      const edgeX = high.x - dpx * 0.5;
      const edgeZ = high.z - dpz * 0.5;
      const edgeY = high.y + 0.525;

      const barGeo = new THREE.BoxGeometry(dpx !== 0 ? 0.08 : 0.82, 0.03, dpz !== 0 ? 0.08 : 0.82);
      const barMat = new THREE.MeshBasicMaterial({
        color: '#fff6b3',
        transparent: true,
        opacity: 0.95 * CONFIG.illusionSeamGlowIntensity,
      });
      const bar = new THREE.Mesh(barGeo, barMat);
      bar.position.set(edgeX, edgeY, edgeZ);
      bar.userData = { seamPulse: true };
      this.illusionGroup.add(bar);

      const diamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.12, 0),
        new THREE.MeshBasicMaterial({ color: '#ffd426', transparent: true, opacity: 0.98 }),
      );
      diamond.position.set(edgeX, edgeY + 0.16, edgeZ);
      diamond.userData = { seamDiamond: true, baseY: edgeY + 0.16 };
      this.illusionGroup.add(diamond);
    }
  }

  spawnRipple(worldPos, colorHex = '#fff3a1', maxScale = 1.6) {
    const geo = new THREE.RingGeometry(0.18, 0.27, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(worldPos.x, worldPos.y + 0.03, worldPos.z);
    this.rippleGroup.add(mesh);
    this.ripples.push({ mesh, age: 0, duration: 0.65, maxScale });
  }

  spawnWaterRipple() {
    this.spawnRipple(
      new THREE.Vector3(this.cameraTarget.x, WATER_Y + 0.05, this.cameraTarget.z),
      '#ffe566',
      14.0,
    );
  }

  startWalkPath(pathSteps) {
    if (!pathSteps || pathSteps.length < 2) return;
    const { byId } = buildGraph(this.chapter, this.state);
    this.walkQueue = [];
    for (let i = 1; i < pathSteps.length; i += 1) {
      const fromTile = byId.get(pathSteps[i - 1].tileId);
      const toTile = byId.get(pathSteps[i].tileId);
      if (fromTile && toTile) {
        this.walkQueue.push({
          fromTile,
          toTile,
          edgeType: pathSteps[i].edgeType,
          progress: 0,
          portalFlashed: false,
        });
      }
    }
    this.activeStep = this.walkQueue.shift() || null;
  }

  isWalking() {
    return Boolean(this.activeStep || this.walkQueue.length > 0);
  }

  triggerCelebration() {
    this.celebrating = true;
    this.celebrateTime = 0;
    const pos = this._getTileLiveWorldPos(this.chapter.goalTileId);
    this.spawnRipple(pos, '#ffd426', 3.4);
    this.spawnWaterRipple();
  }

  pickAtClientPos(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const allHits = this.raycaster.intersectObjects([...this.mechHitMeshes, ...this.tileHitMeshes], false);
    for (const hit of allHits) {
      let visible = true;
      let p = hit.object;
      while (p) {
        if (p !== hit.object && !p.visible) {
          visible = false;
          break;
        }
        p = p.parent;
      }
      if (!visible) continue;
      const data = hit.object.userData;
      if (data?.hitKind === 'mechanism') {
        return { hitKind: 'mechanism', mechId: data.mechId, point: hit.point };
      }
      if (data?.hitKind === 'tile') {
        return { hitKind: 'tile', tileId: data.tileId, point: hit.point };
      }
    }
    return null;
  }

  updateHover(clientX, clientY, reachableSet) {
    if (this.dragState) {
      this.hoverRing.visible = false;
      this.canvas.style.cursor = 'grabbing';
      return;
    }
    const hit = this.pickAtClientPos(clientX, clientY);
    if (hit && hit.hitKind === 'mechanism') {
      this.hoverRing.visible = false;
      this.canvas.style.cursor = 'grab';
      return;
    }
    if (hit && hit.hitKind === 'tile' && reachableSet.has(hit.tileId)) {
      const pos = this._getTileLiveWorldPos(hit.tileId);
      this.hoverRing.position.set(pos.x, pos.y + 0.03, pos.z);
      this.hoverRing.visible = true;
      this.canvas.style.cursor = 'pointer';
      return;
    }
    this.hoverRing.visible = false;
    this.canvas.style.cursor = 'default';
  }

  beginMechanismDrag(mechId, clientX, clientY) {
    const rig = this.mechRigMap.get(mechId);
    if (!rig) return false;
    rig.dragging = true;
    this.dragState = {
      mechId,
      startX: clientX,
      startY: clientY,
      startValue: rig.currentValue,
      movedPx: 0,
    };
    return true;
  }

  updateMechanismDrag(clientX, clientY) {
    if (!this.dragState) return;
    const rig = this.mechRigMap.get(this.dragState.mechId);
    if (!rig) return;
    const dx = clientX - this.dragState.startX;
    const dy = clientY - this.dragState.startY;
    this.dragState.movedPx = Math.max(this.dragState.movedPx, Math.hypot(dx, dy));

    if (rig.mech.type === 'rotator') {
      const deltaAngle = (dx / CONFIG.dragSensitivityPx) * (Math.PI / 2) * 0.8;
      rig.currentValue = this.dragState.startValue + deltaAngle;
      rig.targetValue = rig.currentValue;
      this._applyRigTransform(rig);
    } else if (rig.mech.type === 'slider') {
      let deltaSteps = 0;
      if (rig.mech.axis === 'y') deltaSteps = -dy / CONFIG.dragSensitivityPx;
      else if (rig.mech.axis === 'x') deltaSteps = (dx - dy * 0.5) / CONFIG.dragSensitivityPx;
      else deltaSteps = (-dx - dy * 0.5) / CONFIG.dragSensitivityPx;
      const clamped = Math.max(rig.mech.minStep, Math.min(rig.mech.maxStep, this.dragState.startValue + deltaSteps));
      rig.currentValue = clamped;
      rig.targetValue = clamped;
      this._applyRigTransform(rig);
    }

    if (!this.isWalking() && this.state) {
      this.snapPilgrimToTile(this.state.playerTileId);
    }
  }

  endMechanismDrag() {
    if (!this.dragState) return null;
    const { mechId, movedPx } = this.dragState;
    const rig = this.mechRigMap.get(mechId);
    this.dragState = null;
    if (!rig) return null;
    rig.dragging = false;

    const wasTap = movedPx < 10;
    const currentStep = this.state.mechSteps[mechId] ?? rig.mech.initialStep;
    let targetStep;
    if (wasTap) {
      if (rig.mech.type === 'rotator') {
        targetStep = (currentStep + 1) % 4;
      } else {
        targetStep = currentStep >= rig.mech.maxStep ? rig.mech.minStep : currentStep + 1;
      }
    } else if (rig.mech.type === 'rotator') {
      targetStep = ((Math.round(rig.currentValue / (Math.PI / 2)) % 4) + 4) % 4;
    } else {
      targetStep = Math.max(rig.mech.minStep, Math.min(rig.mech.maxStep, Math.round(rig.currentValue)));
    }
    return { mechId, targetStep, wasTap };
  }

  update(dt) {
    const clampedDt = Math.min(dt, 0.05);
    this.time += clampedDt;
    this._dustCooldown = Math.max(0, this._dustCooldown - clampedDt);

    // Animate molten lava flow slowly across the arena floor
    if (this.lavaTex) {
      this.lavaTex.offset.x = (this.time * 0.022) % 1;
      this.lavaTex.offset.y = (this.time * 0.015) % 1;
    }

    // Drift puffy clouds gently across the sky
    for (const c of this.cloudMeshes) {
      c.position.x = c.userData.baseX + Math.sin(this.time * c.userData.speed + c.userData.phase) * 0.65;
      c.position.y = c.userData.baseY + Math.cos(this.time * 0.5 + c.userData.phase) * 0.14;
    }

    const targetMix = this.showcaseMode ? 1 : 0;
    if (Math.abs(this._showcaseMix - targetMix) > 0.001) {
      this._showcaseMix += (targetMix - this._showcaseMix) * Math.min(1, clampedDt * 5.8);
      if (Math.abs(this._showcaseMix - targetMix) < 0.002) {
        this._showcaseMix = targetMix;
      }
      this._updateCameraFrustum(this._viewportWidth, this._viewportHeight);
    }

    let anyMechMoving = false;
    for (const rig of this.mechRigMap.values()) {
      if (rig.dragging) continue;
      const diff = rig.targetValue - rig.currentValue;
      if (Math.abs(diff) > 0.001) {
        anyMechMoving = true;
        rig.currentValue += diff * Math.min(1, clampedDt * CONFIG.mechanismLerpSpeed);
        if (Math.abs(rig.targetValue - rig.currentValue) < 0.002) {
          rig.currentValue = rig.targetValue;
        }
        this._applyRigTransform(rig);
      }
      if (rig.halo) {
        rig.halo.material.opacity = 0.45 + Math.sin(this.time * 3.0) * 0.2;
      }
      if (rig.handleKnob) {
        rig.handleKnob.rotation.y = this.time * 1.4;
      }
    }

    for (const info of this.revealTileGroups.values()) {
      if (info.group.visible && info.animProgress < 1) {
        info.animProgress = Math.min(1, info.animProgress + clampedDt * 2.2);
        const ease = 1 - Math.pow(1 - info.animProgress, 3);
        info.group.position.y = info.hiddenY + (info.targetY - info.hiddenY) * ease;
      }
    }

    for (const veil of this.portalGlows) {
      veil.material.opacity = 0.52 + Math.sin(this.time * 3.4) * 0.22;
    }

    if (this.activeStep) {
      const speedMult = this.activeStep.edgeType === 'portal' ? 0.65 : 1.0;
      this.activeStep.progress += clampedDt * CONFIG.walkSpeedTilesPerSec * speedMult;
      const t = Math.min(1, this.activeStep.progress);
      const { fromTile, toTile, edgeType } = this.activeStep;

      const fromPos = new THREE.Vector3(fromTile.x, fromTile.y + (fromTile.kind === 'stair' ? 0.55 : 0.5), fromTile.z);
      const toPos = new THREE.Vector3(toTile.x, toTile.y + (toTile.kind === 'stair' ? 0.55 : 0.5), toTile.z);

      if (edgeType === 'portal') {
        if (t < 0.5) {
          const p = t / 0.5;
          this.pilgrimWorldPos.copy(fromPos);
          this.pilgrimWorldPos.z -= p * 0.18;
          if (this.pilgrim) {
            this.pilgrim.group.position.copy(this.pilgrimWorldPos);
            this.pilgrim.bodyPivot.scale.setScalar(Math.max(0.05, 1 - p * 0.92));
          }
        } else {
          if (!this.activeStep.portalFlashed) {
            this.activeStep.portalFlashed = true;
            this.spawnRipple(fromPos, '#67e8f9', 2.0);
            this.spawnRipple(toPos, '#67e8f9', 2.2);
          }
          const p = (t - 0.5) / 0.5;
          this.pilgrimWorldPos.copy(toPos);
          this.pilgrimWorldPos.z -= (1 - p) * 0.18;
          if (this.pilgrim) {
            this.pilgrim.group.position.copy(this.pilgrimWorldPos);
            this.pilgrim.bodyPivot.scale.setScalar(Math.max(0.05, 0.08 + p * 0.92));
          }
        }
      } else {
        if (edgeType === 'illusion') {
          const dy = toTile.y - fromTile.y;
          if (dy > 0) {
            fromPos.add(new THREE.Vector3(dy, dy, dy));
          } else if (dy < 0) {
            toPos.add(new THREE.Vector3(-dy, -dy, -dy));
          }
        }

        this.pilgrimWorldPos.lerpVectors(fromPos, toPos, t);
        const dirX = toPos.x - fromPos.x;
        const dirZ = toPos.z - fromPos.z;
        if (Math.hypot(dirX, dirZ) > 0.01) {
          this.pilgrimFacing = Math.atan2(dirX, dirZ);
        }

        if (this.pilgrim) {
          const stride = Math.sin(t * Math.PI * 2);
          this.pilgrim.bodyPivot.scale.setScalar(1);
          this.pilgrim.group.position.copy(this.pilgrimWorldPos);
          this.pilgrim.bodyPivot.position.y = Math.abs(Math.sin(t * Math.PI)) * 0.13;
          this.pilgrim.bodyPivot.rotation.y = this.pilgrimFacing;
          this.pilgrim.legL.rotation.x = stride * 0.72;
          this.pilgrim.legR.rotation.x = -stride * 0.72;
          this.pilgrim.armL.rotation.x = -stride * 0.78;
          this.pilgrim.armR.rotation.x = stride * 0.78;
          if (this._dustCooldown <= 0) {
            this._spawnFootDust(this.pilgrimWorldPos);
            this._dustCooldown = 0.13;
          }
        }
      }

      if (t >= 1) {
        const arrived = this.activeStep;
        this.activeStep = this.walkQueue.shift() || null;
        this.callbacks.onStepArrived?.(arrived.toTile.id, arrived.edgeType);
        if (!this.activeStep) {
          this.snapPilgrimToTile(arrived.toTile.id);
          if (this.pilgrim) {
            this.pilgrim.bodyPivot.position.y = 0;
            this.pilgrim.bodyPivot.scale.setScalar(1);
            this.pilgrim.legL.rotation.x = 0;
            this.pilgrim.legR.rotation.x = 0;
            this.pilgrim.armL.rotation.x = 0;
            this.pilgrim.armR.rotation.x = 0;
          }
        }
      }
    } else if (this.pilgrim) {
      if (anyMechMoving && this.state) {
        this.snapPilgrimToTile(this.state.playerTileId);
      }
      if (this.celebrating) {
        this.celebrateTime += clampedDt;
        this.pilgrim.bodyPivot.position.y = Math.abs(Math.sin(this.celebrateTime * 6.0)) * 0.34;
        this.pilgrim.bodyPivot.rotation.y += clampedDt * 3.0;
        this.pilgrim.armL.rotation.x = -2.4;
        this.pilgrim.armR.rotation.x = -2.4;
      } else {
        // Cheerful idle bounce & gentle sway like Floor-is-Lava character select!
        this.pilgrim.bodyPivot.position.y = Math.abs(Math.sin(this.time * 2.8)) * 0.04;
        this.pilgrim.armL.rotation.x = Math.sin(this.time * 2.8) * 0.14;
        this.pilgrim.armR.rotation.x = -Math.sin(this.time * 2.8) * 0.14;
        if (this.showcaseMode) {
          this.pilgrim.bodyPivot.rotation.y = Math.PI * 0.25 + Math.sin(this.time * 1.4) * 0.35;
        }
      }
    }

    if (this.goalVisual) {
      this.goalVisual.core.rotation.y = this.time * 1.3;
      this.goalVisual.core.rotation.x = Math.sin(this.time * 0.9) * 0.25;
      this.goalVisual.ringOuter.rotation.x = this.time * 0.7;
      this.goalVisual.ringOuter.rotation.y = this.time * 0.5;
      if (this.celebrating) {
        const rise = Math.min(1, this.celebrateTime / 1.2);
        this.goalVisual.core.position.y = this.goalVisual.baseY + rise * 1.4;
        this.goalVisual.ringOuter.scale.setScalar(1 + rise * 1.6);
        this.goalVisual.beam.material.opacity = Math.sin(rise * Math.PI) * 0.45;
      } else {
        this.goalVisual.core.position.y = this.goalVisual.baseY + Math.sin(this.time * 2.6) * 0.09;
      }
    }

    for (const child of this.illusionGroup.children) {
      if (child.userData?.seamPulse) {
        child.material.opacity = 0.65 + Math.sin(this.time * 4.2) * 0.3;
      } else if (child.userData?.seamDiamond) {
        child.rotation.y = this.time * 2.4;
        child.position.y = child.userData.baseY + Math.sin(this.time * 3.5) * 0.05;
      }
    }

    for (const ob of this.obeliskMeshes) {
      ob.position.y = ob.userData.baseY + Math.sin(this.time * 0.9 + ob.userData.phase) * 0.12;
    }

    if (this.particlePoints) {
      const pos = this.particlePoints.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 1) {
        let y = pos.getY(i) + clampedDt * 0.42;
        if (y > 6.5) y = WATER_Y + 0.1;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }

    // Update cartoon foot dust puffs
    for (let i = this.dustPuffs.length - 1; i >= 0; i -= 1) {
      const d = this.dustPuffs[i];
      d.age += clampedDt;
      const p = d.age / d.duration;
      if (p >= 1) {
        this.dustGroup.remove(d.mesh);
        d.mesh.geometry.dispose();
        d.mesh.material.dispose();
        this.dustPuffs.splice(i, 1);
      } else {
        d.mesh.position.y += clampedDt * 0.45;
        d.mesh.scale.setScalar(1 + p * 0.9);
        d.mesh.material.opacity = (1 - p) * 0.8;
      }
    }

    for (let i = this.ripples.length - 1; i >= 0; i -= 1) {
      const r = this.ripples[i];
      r.age += clampedDt;
      const p = r.age / r.duration;
      if (p >= 1) {
        this.rippleGroup.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.ripples.splice(i, 1);
      } else {
        r.mesh.scale.setScalar(1 + p * r.maxScale);
        r.mesh.material.opacity = (1 - p) * 0.8;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this._clearGroup(this.worldGroup);
    this.lavaTex?.dispose?.();
    for (const t of this.studTexCache.values()) t.dispose?.();
    this.studTexCache.clear();
    this.renderer.dispose();
  }
}
