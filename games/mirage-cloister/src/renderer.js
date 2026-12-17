/**
 * Mirage Cloister — Three.js Orthographic Isometric Architectural Renderer
 * True (+1, +1, +1) orthographic projection so optical illusions align with pixel precision.
 */

import * as THREE from '../vendor/three.module.min.js';
import { CONFIG, buildGraph, isTileRevealed } from './puzzle.js';

const ISO_DIR = new THREE.Vector3(1, 1, 1).normalize();
const WATER_Y = -3.15;

function makeBlockMaterials(topHex, sideAHex, sideBHex, emissiveHex = '#000000', emissiveIntensity = 0) {
  const matTop = new THREE.MeshLambertMaterial({
    color: topHex,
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

function makeWaterAlphaTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.58, 'rgba(255,255,255,0.48)');
  grad.addColorStop(0.86, 'rgba(255,255,255,0.14)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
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
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-7, 7, 5, -5, -90, 180);
    this.waterAlphaTex = makeWaterAlphaTexture();

    this.chapter = null;
    this.state = null;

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
    this.particlePoints = null;
    this.waterMesh = null;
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

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight('#fff5eb', '#4c3f59', 1.18);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff8ed', 1.05);
    this.sunLight.position.set(16, 26, 9);
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight('#d8e6ff', 0.36);
    this.rimLight.position.set(-14, 10, -16);
    this.scene.add(this.rimLight);
  }

  _setupHoverRing() {
    const geo = new THREE.RingGeometry(0.28, 0.36, 4);
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(Math.PI / 4);
    const mat = new THREE.MeshBasicMaterial({
      color: '#fff7d6',
      transparent: true,
      opacity: 0.85,
      depthTest: true,
    });
    this.hoverRing = new THREE.Mesh(geo, mat);
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);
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

  _clearGroup(group) {
    while (group.children.length > 0) {
      const child = group.children.pop();
      child.traverse?.((obj) => {
        if (obj.geometry) obj.geometry.dispose?.();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
        else if (obj.material) obj.material.dispose?.();
      });
    }
  }

  loadChapter(chapter, state) {
    this.chapter = chapter;
    this.state = state;
    this.walkQueue = [];
    this.activeStep = null;
    this.celebrating = false;
    this.celebrateTime = 0;
    this.ripples = [];
    this.obeliskMeshes = [];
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
    this.worldGroup.add(this.illusionGroup);
    this.worldGroup.add(this.rippleGroup);

    const pal = chapter.palette;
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

    this._buildWater(pal, chapter.cameraZoom || 1.0);
    this._buildAmbientParticles(pal);
    this._buildStaticTiles(chapter, state);
    this._buildMechanisms(chapter, state);
    this._buildDecor(chapter);
    this._buildPilgrim();

    this.snapPilgrimToTile(state.playerTileId);
    this.syncState(state, true);
    this.resize();
    this.renderer.render(this.scene, this.camera);
  }

  _buildWater(pal, zoom = 1.0) {
    const radius = Math.min(12.2, Math.max(7.6, 7.6 / Math.max(0.65, zoom)));
    const waterGeo = new THREE.CircleGeometry(radius, 48);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshLambertMaterial({
      color: pal.water,
      alphaMap: this.waterAlphaTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.set(this.cameraTarget.x, WATER_Y, this.cameraTarget.z);
    this.worldGroup.add(this.waterMesh);

    const ringR = radius * 0.56;
    const ringGeo = new THREE.RingGeometry(ringR, ringR + 0.09, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: pal.stoneTop,
      transparent: true,
      opacity: 0.22,
    });
    const decoRing = new THREE.Mesh(ringGeo, ringMat);
    decoRing.position.set(this.cameraTarget.x, WATER_Y + 0.02, this.cameraTarget.z);
    this.worldGroup.add(decoRing);
  }

  _buildAmbientParticles(pal) {
    const count = CONFIG.ambientParticleCount;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 18 + this.cameraTarget.x;
      positions[i * 3 + 1] = Math.random() * 10 - 1.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 18 + this.cameraTarget.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: pal.accent,
      size: 2.5,
      transparent: true,
      opacity: 0.65,
      sizeAttenuation: false,
    });
    this.particlePoints = new THREE.Points(geo, mat);
    this.worldGroup.add(this.particlePoints);
  }

  _createTileMesh(tile, isMech = false, pal = this.chapter.palette) {
    const group = new THREE.Group();
    const topHex = isMech ? pal.mechTop : pal.stoneTop;
    const sideA = isMech ? pal.mechSideA : pal.stoneSideA;
    const sideB = isMech ? pal.mechSideB : pal.stoneSideB;

    if (tile.kind === 'stair') {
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
        makeBlockMaterials(topHex, sideA, sideB),
      );
      group.add(box);

      const inlay = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.02, 0.76),
        new THREE.MeshLambertMaterial({ color: topHex, emissive: '#ffffff', emissiveIntensity: 0.06 }),
      );
      inlay.position.y = 0.502;
      group.add(inlay);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(1.03, 0.07, 1.03),
        makeBlockMaterials(topHex, sideA, sideB),
      );
      trim.position.y = 0.43;
      group.add(trim);
    }

    if (tile.pillar) {
      const colHeight = Math.max(1.0, tile.y - WATER_Y - 0.35);
      const col = new THREE.Mesh(
        new THREE.BoxGeometry(0.66, colHeight, 0.66),
        makeBlockMaterials(sideA, sideA, sideB),
      );
      col.position.y = -0.5 - colHeight / 2;
      group.add(col);

      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(0.84, 0.14, 0.84),
        makeBlockMaterials(topHex, sideA, sideB),
      );
      cap.position.y = -0.57;
      group.add(cap);
    }

    if (tile.arch) {
      const archGroup = new THREE.Group();
      const pillarGeo = new THREE.BoxGeometry(0.14, 1.48, 0.14);
      const archMats = makeBlockMaterials(topHex, sideA, sideB);
      const leftP = new THREE.Mesh(pillarGeo, archMats);
      const rightP = new THREE.Mesh(pillarGeo, archMats);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.22, 0.22), archMats);
      leftP.position.set(-0.42, 1.24, 0);
      rightP.position.set(0.42, 1.24, 0);
      lintel.position.set(0, 2.02, 0);
      const finial = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.32, 4),
        new THREE.MeshLambertMaterial({ color: pal.accent }),
      );
      finial.position.set(0, 2.28, 0);
      finial.rotation.y = Math.PI / 4;
      archGroup.add(leftP, rightP, lintel, finial);
      if (tile.arch === 'x') archGroup.rotation.y = Math.PI / 2;
      group.add(archGroup);
    }

    // Iconic Monument Valley glowing arched portal doorway
    if (tile.kind === 'door') {
      const doorGroup = new THREE.Group();
      const frameMats = makeBlockMaterials(topHex, sideA, sideB);
      // Back wall housing the recessed dark portal archway
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.32, 0.26), frameMats);
      housing.position.set(0, 1.16, -0.34);
      doorGroup.add(housing);

      // Dark starlight interior recess
      const voidMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.96, 0.08),
        new THREE.MeshBasicMaterial({ color: '#110f24' }),
      );
      voidMesh.position.set(0, 0.99, -0.2);
      doorGroup.add(voidMesh);

      // Luminous shimmering portal veil
      const veilMat = new THREE.MeshBasicMaterial({
        color: '#8ce8ff',
        transparent: true,
        opacity: 0.65,
      });
      const veil = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.88), veilMat);
      veil.position.set(0, 0.99, -0.155);
      doorGroup.add(veil);
      this.portalGlows.push(veil);

      // Golden keystone diamond above doorway + glowing threshold ring on tile floor
      const key = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.12, 0),
        new THREE.MeshBasicMaterial({ color: pal.accent }),
      );
      key.position.set(0, 1.94, -0.32);
      doorGroup.add(key);

      const threshold = new THREE.Mesh(
        new THREE.RingGeometry(0.24, 0.33, 16),
        new THREE.MeshBasicMaterial({ color: '#8ce8ff', transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
      );
      threshold.rotation.x = -Math.PI / 2;
      threshold.position.y = 0.525;
      doorGroup.add(threshold);

      group.add(doorGroup);
    }

    if (tile.kind === 'switch') {
      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.32, 0.08, 4),
        new THREE.MeshLambertMaterial({
          color: pal.accent,
          emissive: pal.accent,
          emissiveIntensity: 0.45,
        }),
      );
      plate.rotation.y = Math.PI / 4;
      plate.position.y = 0.54;
      group.add(plate);

      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.4, 4),
        new THREE.MeshBasicMaterial({
          color: pal.accent,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
        }),
      );
      halo.rotation.x = -Math.PI / 2;
      halo.rotation.z = Math.PI / 4;
      halo.position.y = 0.52;
      group.add(halo);
      this.switchVisuals.set(tile.switchId, { plate, halo, pressed: false });
    }

    if (tile.kind === 'goal') {
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.42, 0.1, 8),
        new THREE.MeshLambertMaterial({ color: pal.accent }),
      );
      plinth.position.y = 0.55;
      group.add(plinth);

      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshStandardMaterial({
          color: '#fff6d6',
          emissive: pal.accent,
          emissiveIntensity: 0.78,
          roughness: 0.2,
          metalness: 0.35,
        }),
      );
      core.position.y = 1.25;
      group.add(core);

      const ringOuter = new THREE.Mesh(
        new THREE.TorusGeometry(0.38, 0.025, 8, 28),
        new THREE.MeshBasicMaterial({ color: pal.accent, transparent: true, opacity: 0.85 }),
      );
      ringOuter.position.y = 1.25;
      group.add(ringOuter);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.36, 5.2, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#fff4cc',
          transparent: true,
          opacity: 0.0,
          side: THREE.DoubleSide,
        }),
      );
      beam.position.y = 3.1;
      group.add(beam);

      this.goalVisual = { core, ringOuter, beam, baseY: 1.25 };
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
      const group = this._createTileMesh(tile, false, chapter.palette);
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
    const pal = chapter.palette;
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
          color: mech.handleColor || pal.accent,
          emissive: mech.handleColor || pal.accent,
          emissiveIntensity: 0.28,
        });
        const pegMat = new THREE.MeshLambertMaterial({ color: '#fffaf2' });

        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.24, 16), hubMat);
        wheelGroup.add(hub);

        for (let i = 0; i < 4; i += 1) {
          const ang = (i * Math.PI) / 2;
          const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.0, 8), pegMat);
          spoke.rotation.z = Math.PI / 2;
          spoke.rotation.y = ang;
          spoke.position.set(Math.cos(ang) * 0.48, 0, Math.sin(ang) * 0.48);
          wheelGroup.add(spoke);

          const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), hubMat);
          knob.position.set(Math.cos(ang) * 0.96, 0, Math.sin(ang) * 0.96);
          wheelGroup.add(knob);
        }

        const halo = new THREE.Mesh(
          new THREE.RingGeometry(0.96, 1.05, 28),
          new THREE.MeshBasicMaterial({
            color: pal.accent,
            transparent: true,
            opacity: 0.52,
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
          ax ? railLen : 0.16,
          ay ? railLen : 0.16,
          az ? railLen : 0.16,
        );
        const rail = new THREE.Mesh(
          railGeo,
          new THREE.MeshLambertMaterial({ color: pal.stoneSideB, transparent: true, opacity: 0.72 }),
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

          const dotMat = new THREE.MeshBasicMaterial({ color: '#fff8e8' });
          const badgeMat = new THREE.MeshLambertMaterial({
            color: mech.handleColor || pal.accent,
            emissive: mech.handleColor || pal.accent,
            emissiveIntensity: 0.24,
          });

          const addGripFace = (side) => {
            const plate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.56), badgeMat);
            if (side === 'x') {
              plate.position.set(0.51, 0, 0);
            } else {
              plate.rotation.y = Math.PI / 2;
              plate.position.set(0, 0, 0.51);
            }
            tileGroup.add(plate);

            for (let d = -1; d <= 1; d += 1) {
              const dot = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), dotMat);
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
          new THREE.OctahedronGeometry(0.24, 0),
          new THREE.MeshStandardMaterial({
            color: '#fff4da',
            emissive: pal.accent,
            emissiveIntensity: 0.48,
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

  _buildDecor(chapter) {
    const pal = chapter.palette;
    const mats = makeBlockMaterials(pal.stoneTop, pal.stoneSideA, pal.stoneSideB);
    const accentMat = new THREE.MeshLambertMaterial({ color: pal.accent });

    for (const d of chapter.decor || []) {
      if (d.kind === 'spire') {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, d.h, 0.76), mats);
        body.position.y = d.h / 2 - 0.5;
        const neck = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.45, 0.56), mats);
        neck.position.y = d.h - 0.28;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 4), accentMat);
        tip.rotation.y = Math.PI / 4;
        tip.position.y = d.h + 0.4;
        const baseH = Math.max(1, d.y - WATER_Y - 0.4);
        const foundation = new THREE.Mesh(new THREE.BoxGeometry(0.62, baseH, 0.62), mats);
        foundation.position.y = -0.5 - baseH / 2;
        g.add(body, neck, tip, foundation);
        g.position.set(d.x, d.y, d.z);
        this.worldGroup.add(g);
      } else if (d.kind === 'column') {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, d.h, 12), mats[0]);
        col.position.set(d.x, d.y, d.z);
        this.worldGroup.add(col);
      } else if (d.kind === 'obelisk') {
        const ob = new THREE.Group();
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.52, d.h, 0.52), mats);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.65, 4), accentMat);
        cap.rotation.y = Math.PI / 4;
        cap.position.y = d.h / 2 + 0.32;
        ob.add(shaft, cap);
        ob.position.set(d.x, d.y, d.z);
        ob.userData = { baseY: d.y, phase: Math.random() * Math.PI * 2 };
        this.worldGroup.add(ob);
        this.obeliskMeshes.push(ob);
      }
    }
  }

  _buildPilgrim() {
    const group = new THREE.Group();

    const whiteMat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#fff8f0', emissiveIntensity: 0.16 });
    const legMat = new THREE.MeshLambertMaterial({ color: '#272434' });
    const goldMat = new THREE.MeshLambertMaterial({ color: '#f5c774', emissive: '#f5c774', emissiveIntensity: 0.3 });

    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.24, 8), legMat);
    legL.position.set(-0.06, 0.12, 0);
    const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.24, 8), legMat);
    legR.position.set(0.06, 0.12, 0);

    const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.52, 16), whiteMat);
    cloak.position.y = 0.44;

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 16), goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.68;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), legMat);
    head.position.y = 0.77;

    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.165, 0.46, 16), whiteMat);
    hat.position.y = 1.03;

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.22, 16),
      new THREE.MeshBasicMaterial({ color: '#1b1626', transparent: true, opacity: 0.26 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;

    const bodyPivot = new THREE.Group();
    bodyPivot.add(legL, legR, cloak, collar, head, hat);

    group.add(shadow, bodyPivot);
    this.worldGroup.add(group);
    this.pilgrim = { group, bodyPivot, legL, legR, shadow };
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
      swVis.plate.position.y = active ? 0.505 : 0.54;
      swVis.plate.material.emissiveIntensity = active ? 0.95 : 0.4;
      swVis.halo.material.opacity = active ? 0.95 : 0.45;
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
    const accent = this.chapter.palette.accent;

    for (const { a, b } of illusionSeams) {
      const high = a.y > b.y ? a : b;
      const low = a.y > b.y ? b : a;
      const dpx = high.px - low.px;
      const dpz = high.pz - low.pz;

      const edgeX = high.x - dpx * 0.5;
      const edgeZ = high.z - dpz * 0.5;
      const edgeY = high.y + 0.525;

      const barGeo = new THREE.BoxGeometry(dpx !== 0 ? 0.06 : 0.78, 0.02, dpz !== 0 ? 0.06 : 0.78);
      const barMat = new THREE.MeshBasicMaterial({
        color: '#fff6cc',
        transparent: true,
        opacity: 0.9 * CONFIG.illusionSeamGlowIntensity,
      });
      const bar = new THREE.Mesh(barGeo, barMat);
      bar.position.set(edgeX, edgeY, edgeZ);
      bar.userData = { seamPulse: true };
      this.illusionGroup.add(bar);

      const diamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.95 }),
      );
      diamond.position.set(edgeX, edgeY + 0.14, edgeZ);
      diamond.userData = { seamDiamond: true, baseY: edgeY + 0.14 };
      this.illusionGroup.add(diamond);
    }
  }

  spawnRipple(worldPos, colorHex = '#fff8df', maxScale = 1.6) {
    const geo = new THREE.RingGeometry(0.18, 0.25, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(worldPos.x, worldPos.y + 0.03, worldPos.z);
    this.rippleGroup.add(mesh);
    this.ripples.push({ mesh, age: 0, duration: 0.65, maxScale });
  }

  spawnWaterRipple() {
    this.spawnRipple(
      new THREE.Vector3(this.cameraTarget.x, WATER_Y + 0.04, this.cameraTarget.z),
      this.chapter?.palette?.stoneTop || '#ffffff',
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
    this.spawnRipple(pos, '#fff2b2', 3.4);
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
        rig.halo.material.opacity = 0.36 + Math.sin(this.time * 2.8) * 0.16;
      }
      if (rig.handleKnob) {
        rig.handleKnob.rotation.y = this.time * 1.3;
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
      veil.material.opacity = 0.48 + Math.sin(this.time * 3.4) * 0.22;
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
            this.spawnRipple(fromPos, '#8ce8ff', 2.0);
            this.spawnRipple(toPos, '#8ce8ff', 2.2);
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
          this.pilgrim.bodyPivot.position.y = Math.abs(Math.sin(t * Math.PI)) * 0.08;
          this.pilgrim.bodyPivot.rotation.y = this.pilgrimFacing;
          this.pilgrim.legL.rotation.x = stride * 0.45;
          this.pilgrim.legR.rotation.x = -stride * 0.45;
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
          }
        }
      }
    } else if (this.pilgrim) {
      if (anyMechMoving && this.state) {
        this.snapPilgrimToTile(this.state.playerTileId);
      }
      if (this.celebrating) {
        this.celebrateTime += clampedDt;
        this.pilgrim.bodyPivot.position.y = Math.sin(Math.min(1, this.celebrateTime * 1.4) * Math.PI * 0.5) * 0.35;
        this.pilgrim.bodyPivot.rotation.y += clampedDt * 2.2;
      } else {
        this.pilgrim.bodyPivot.position.y = Math.sin(this.time * 2.2) * 0.025;
      }
    }

    if (this.goalVisual) {
      this.goalVisual.core.rotation.y = this.time * 1.1;
      this.goalVisual.core.rotation.x = Math.sin(this.time * 0.8) * 0.25;
      this.goalVisual.ringOuter.rotation.x = this.time * 0.7;
      this.goalVisual.ringOuter.rotation.y = this.time * 0.5;
      if (this.celebrating) {
        const rise = Math.min(1, this.celebrateTime / 1.2);
        this.goalVisual.core.position.y = this.goalVisual.baseY + rise * 1.4;
        this.goalVisual.ringOuter.scale.setScalar(1 + rise * 1.6);
        this.goalVisual.beam.material.opacity = Math.sin(rise * Math.PI) * 0.42;
      } else {
        this.goalVisual.core.position.y = this.goalVisual.baseY + Math.sin(this.time * 2.4) * 0.08;
      }
    }

    for (const child of this.illusionGroup.children) {
      if (child.userData?.seamPulse) {
        child.material.opacity = 0.6 + Math.sin(this.time * 4.0) * 0.32;
      } else if (child.userData?.seamDiamond) {
        child.rotation.y = this.time * 2.2;
        child.position.y = child.userData.baseY + Math.sin(this.time * 3.5) * 0.05;
      }
    }

    for (const ob of this.obeliskMeshes) {
      ob.position.y = ob.userData.baseY + Math.sin(this.time * 0.9 + ob.userData.phase) * 0.12;
    }
    if (this.particlePoints) {
      const pos = this.particlePoints.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 1) {
        let y = pos.getY(i) + clampedDt * 0.18;
        if (y > 8.5) y = -1.5;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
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
        r.mesh.material.opacity = (1 - p) * 0.78;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this._clearGroup(this.worldGroup);
    this.waterAlphaTex?.dispose?.();
    this.renderer.dispose();
  }
}
