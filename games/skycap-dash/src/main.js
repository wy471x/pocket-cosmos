/**
 * Skycap Dash — First-Person Mario-Inspired 3D Platformer Engine & Controller
 */

import * as THREE from '../vendor/three.module.min.js';
import { COURSES, PLAYER_CONFIG } from './courses.js';
import { SkycapAudio } from './audio.js';
import {
  createCheckpointMesh,
  createCoinMesh,
  createEnemyMesh,
  createFirstPersonHand,
  createFlagpoleAndCastle,
  createPipeMesh,
  createPowerUpMesh,
  createSpringMesh,
  createTexturePack,
  makeSkyTexture,
} from './world.js';
import {
  AVATARS,
  CosmosCloudClient,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  getAvatarMeta,
  validatePassword,
  validateUsername,
} from '../../../shared/supabase.js';

const LOCAL_SAVE_KEY = 'skycap_dash_save_v1';
const GAME_ID = 'skycap-dash';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function loadLocalSave() {
  try {
    const raw = window.localStorage?.getItem(LOCAL_SAVE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        clearedCourses: Array.isArray(p.clearedCourses) ? [...new Set(p.clearedCourses)] : [],
        bestScore: Number(p.bestScore) || 0,
        totalCoins: Number(p.totalCoins) || 0,
      };
    }
  } catch (_) {}
  return { clearedCourses: [], bestScore: 0, totalCoins: 0 };
}

class SkycapDashApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.audio = new SkycapAudio();
    this.cloud = new CosmosCloudClient();
    this.save = loadLocalSave();

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(76, 16 / 9, 0.1, 220);
    this.scene.add(this.camera);

    this.texPack = createTexturePack();
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight('#ffffff', '#6fb848', 1.15);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight('#fff8e6', 1.1);
    this.sunLight.position.set(22, 42, 18);
    this.scene.add(this.sunLight);

    // First-person gloved hand attached to camera
    this.fpHand = createFirstPersonHand();
    this.camera.add(this.fpHand);

    // Ground landing reticle (critical aid for pinpoint first-person jumping!)
    const retGeo = new THREE.RingGeometry(0.32, 0.44, 24);
    retGeo.rotateX(-Math.PI / 2);
    this.landingRing = new THREE.Mesh(
      retGeo,
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    );
    this.landingRing.visible = false;
    this.scene.add(this.landingRing);

    // Core runtime state
    this.phase = 'title'; // title | playing | clearing | clear
    this.courseIndex = 0;
    this.course = COURSES[0];
    this.time = 0;
    this.courseTimer = 0;
    this.score = 0;
    this.coins = 0;
    this.hearts = 3;
    this.power = 'normal'; // normal | super | fire
    this.starTimer = 0;
    this.invulnTimer = 0;
    this.stompCombo = 0;
    this.checkpointReached = false;
    this.respawnPos = { x: 0, y: 1.2, z: 4 };
    this.handPunch = 0;
    this.bobPhase = 0;
    this.clearAnimTimer = 0;
    this.flagBonus = 0;

    // Player physics state
    this.player = {
      x: 0,
      y: 1.2,
      z: 4,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: -0.05,
      onGround: false,
      coyote: 0,
      jumpBuffer: 0,
    };

    // World entities
    this.solids = [];
    this.movingSolids = [];
    this.blocks = [];
    this.springs = [];
    this.coinItems = [];
    this.powerUps = [];
    this.enemies = [];
    this.fireballs = [];
    this.fxParticles = [];
    this.clouds = [];
    this.lavaMesh = null;
    this.checkpointObj = null;
    this.flagObj = null;

    // Input state
    this.keys = {};
    this.pointerLocked = false;
    this.draggingLook = false;
    this.lastPointer = { x: 0, y: 0 };
    this.touchMove = { forward: 0, strafe: 0, turn: 0 };

    // Auth modal state
    this.authMode = 'login';
    this.selectedAvatar = 'spire';

    this._cacheDom();
    this._bindEvents();
    this._loadCourse(0, false);
    this._resize();
    this._initCloud();
    this._renderEntryUi();
    this._exposeDebug();

    this._lastNow = performance.now();
    this._loop();
  }

  _cacheDom() {
    this.elTitle = document.getElementById('title-overlay');
    this.elHud = document.getElementById('hud');
    this.elCrosshair = document.getElementById('crosshair');
    this.elTouch = document.getElementById('touch-controls');
    this.elClear = document.getElementById('clear-overlay');
    this.elAuthModal = document.getElementById('auth-overlay');
    this.elLbModal = document.getElementById('lb-overlay');

    this.elHudWorld = document.getElementById('hud-world');
    this.elHudScore = document.getElementById('hud-score');
    this.elHudCoins = document.getElementById('hud-coins');
    this.elHudTime = document.getElementById('hud-time');
    this.elHudHearts = document.getElementById('hud-hearts');
    this.elHudPower = document.getElementById('hud-power');
    this.elLockHint = document.getElementById('lock-hint');
    this.elDamageFlash = document.getElementById('damage-flash');
    this.elStarBanner = document.getElementById('star-banner');
    this.elToast = document.getElementById('toast');

    this.elEntryStats = document.getElementById('entry-stats');
    this.elEntryAvatar = document.getElementById('entry-avatar');
    this.elEntryName = document.getElementById('entry-name');
    this.elEntrySub = document.getElementById('entry-sub');
    this.elBtnEntryAuth = document.getElementById('btn-entry-auth');
    this.elLbContent = document.getElementById('lb-content');
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resize());

    window.addEventListener('keydown', (e) => {
      if (this._isModalOpen()) return;
      this.keys[e.code] = true;
      if (e.code === 'Space') {
        e.preventDefault();
        if (this.phase === 'playing') {
          this.player.jumpBuffer = PLAYER_CONFIG.jumpBufferTime;
        }
      }
      if (e.code === 'KeyF' && this.phase === 'playing') {
        this._shootFireball();
      }
      if (e.code === 'KeyR' && this.phase === 'playing') {
        this._respawnAtCheckpoint();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    // Pointer lock + drag-look fallback
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (this.elLockHint) {
        this.elLockHint.classList.toggle('hidden', this.pointerLocked || this.phase !== 'playing');
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.phase !== 'playing') return;
      if (this.pointerLocked) {
        this.player.yaw -= e.movementX * 0.0024;
        this.player.pitch = clamp(this.player.pitch - e.movementY * 0.0022, -1.15, 1.15);
      } else if (this.draggingLook) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        this.player.yaw -= dx * 0.0042;
        this.player.pitch = clamp(this.player.pitch - dy * 0.0036, -1.15, 1.15);
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.phase !== 'playing') return;
      this.audio.unlock();
      if (e.button === 0) {
        if (this.pointerLocked) {
          this._shootFireball();
        } else {
          this.draggingLook = true;
          this.lastPointer = { x: e.clientX, y: e.clientY };
          if (this.power === 'fire') this._shootFireball();
          this.canvas.requestPointerLock?.();
        }
      }
    });

    window.addEventListener('mouseup', () => {
      this.draggingLook = false;
    });

    // Entry course picker pills
    document.querySelectorAll('.course-pick').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.course) || 0;
        this.courseIndex = clamp(idx, 0, COURSES.length - 1);
        document.querySelectorAll('.course-pick').forEach((b) =>
          b.classList.toggle('active', Number(b.dataset.course) === this.courseIndex),
        );
        this._loadCourse(this.courseIndex, false);
      });
    });

    document.getElementById('btn-start')?.addEventListener('click', () => {
      this.audio.unlock();
      this.startCourse(this.courseIndex);
    });

    document.getElementById('btn-hud-home')?.addEventListener('click', () => {
      this._exitPointerLock();
      this.phase = 'title';
      this.elTitle?.classList.remove('hidden');
      this.elHud?.classList.add('hidden');
      this.elCrosshair?.classList.add('hidden');
      this.elTouch?.classList.add('hidden');
      this.elClear?.classList.add('hidden');
      this._renderEntryUi();
    });

    document.getElementById('btn-hud-restart')?.addEventListener('click', () => {
      this.startCourse(this.courseIndex);
    });

    document.getElementById('btn-hud-mute')?.addEventListener('click', (e) => {
      const m = this.audio.toggleMute();
      e.currentTarget.textContent = m ? '🔇' : '🔊';
    });

    document.getElementById('btn-next-course')?.addEventListener('click', () => {
      const nextIdx = (this.courseIndex + 1) % COURSES.length;
      this.startCourse(nextIdx);
    });

    document.getElementById('btn-replay-course')?.addEventListener('click', () => {
      this.startCourse(this.courseIndex);
    });

    document.getElementById('btn-clear-home')?.addEventListener('click', () => {
      this.phase = 'title';
      this.elClear?.classList.add('hidden');
      this.elTitle?.classList.remove('hidden');
      this.elHud?.classList.add('hidden');
      this._renderEntryUi();
    });

    // Auth & Leaderboard
    this.elBtnEntryAuth?.addEventListener('click', () => this._openAuthModal());
    document.getElementById('btn-entry-lb')?.addEventListener('click', () => this._openLbModal());
    document.getElementById('btn-clear-lb')?.addEventListener('click', () => this._openLbModal());
    document.getElementById('btn-close-auth')?.addEventListener('click', () => this.elAuthModal?.classList.add('hidden'));
    document.getElementById('btn-close-lb')?.addEventListener('click', () => this.elLbModal?.classList.add('hidden'));
    document.getElementById('tab-login')?.addEventListener('click', () => this._setAuthMode('login'));
    document.getElementById('tab-register')?.addEventListener('click', () => this._setAuthMode('register'));
    document.getElementById('btn-auth-submit')?.addEventListener('click', () => this._submitAuth());
    document.getElementById('btn-signout')?.addEventListener('click', async () => {
      await this.cloud.signOut();
      this._renderEntryUi();
      this.elAuthModal?.classList.add('hidden');
      this.showToast('Signed out');
    });

    // Mobile touch buttons
    const bindHold = (id, onDown, onUp) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.audio.unlock();
        onDown();
      });
      const end = () => onUp();
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      el.addEventListener('pointerleave', end);
    };
    bindHold('t-fwd', () => { this.touchMove.forward = 1; }, () => { this.touchMove.forward = 0; });
    bindHold('t-back', () => { this.touchMove.forward = -1; }, () => { this.touchMove.forward = 0; });
    bindHold('t-left', () => { this.touchMove.turn = 1; }, () => { this.touchMove.turn = 0; });
    bindHold('t-right', () => { this.touchMove.turn = -1; }, () => { this.touchMove.turn = 0; });
    bindHold('t-jump', () => { this.player.jumpBuffer = PLAYER_CONFIG.jumpBufferTime; }, () => {});
    bindHold('t-fire', () => { this._shootFireball(); }, () => {});
  }

  _exitPointerLock() {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  _isModalOpen() {
    return (
      !this.elAuthModal?.classList.contains('hidden') ||
      !this.elLbModal?.classList.contains('hidden')
    );
  }

  _resize() {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _clearWorld() {
    while (this.worldGroup.children.length > 0) {
      const obj = this.worldGroup.children.pop();
      obj.traverse?.((c) => {
        if (c.geometry) c.geometry.dispose?.();
        if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose?.());
        else if (c.material) c.material.dispose?.();
      });
    }
    this.solids = [];
    this.movingSolids = [];
    this.blocks = [];
    this.springs = [];
    this.coinItems = [];
    this.powerUps = [];
    this.enemies = [];
    this.fireballs = [];
    this.fxParticles = [];
    this.clouds = [];
    this.lavaMesh = null;
    this.checkpointObj = null;
    this.flagObj = null;
  }

  _loadCourse(index, resetScore = false) {
    this._clearWorld();
    this.courseIndex = clamp(index, 0, COURSES.length - 1);
    this.course = COURSES[this.courseIndex];
    const th = this.course.theme;

    if (this.scene.background?.dispose) this.scene.background.dispose();
    this.scene.background = makeSkyTexture(th.skyTop, th.skyMid, th.skyBottom);
    this.scene.fog = new THREE.Fog(th.fogColor, 44, 155);
    this.hemiLight.color.set(th.ambient);
    this.sunLight.color.set(th.sun);

    // 1. Static ground & platforms
    for (const p of this.course.platforms) {
      let mats;
      if (p.kind === 'grass') {
        const top = new THREE.MeshLambertMaterial({ map: this.texPack.grassTop });
        const side = new THREE.MeshLambertMaterial({ map: this.texPack.grassSide });
        mats = [side, side, top, side, side, side];
      } else if (p.kind === 'fortress') {
        mats = new THREE.MeshLambertMaterial({ map: this.texPack.fortress });
      } else {
        mats = new THREE.MeshLambertMaterial({ map: this.texPack.brick });
      }
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d), mats);
      mesh.position.set(p.x, p.y, p.z);
      this.worldGroup.add(mesh);
      this.solids.push({ ...p, mesh, solid: true });
    }

    // 2. Moving platforms
    for (const mp of this.course.movingPlatforms || []) {
      const mat = new THREE.MeshLambertMaterial({ color: '#ffd426', emissive: '#b45309', emissiveIntensity: 0.16 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(mp.w, mp.h, mp.d), mat);
      mesh.position.set(mp.x, mp.y, mp.z);
      this.worldGroup.add(mesh);
      const item = {
        ...mp,
        baseX: mp.x,
        baseY: mp.y,
        baseZ: mp.z,
        dx: 0,
        dy: 0,
        dz: 0,
        mesh,
        solid: true,
      };
      this.movingSolids.push(item);
      this.solids.push(item);
    }

    // 3. ? Mystery Blocks & Brick Blocks
    for (const b of this.course.blocks) {
      const mat = new THREE.MeshLambertMaterial({
        map: b.kind === 'qblock' ? this.texPack.qblock : this.texPack.brick,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
      mesh.position.set(b.x, b.y, b.z);
      this.worldGroup.add(mesh);
      const item = {
        ...b,
        baseY: b.y,
        used: false,
        broken: false,
        bonkAnim: 0,
        mesh,
        mat,
        solid: true,
      };
      this.blocks.push(item);
      this.solids.push(item);
    }

    // 4. Green Warp Pipes
    for (const pipe of this.course.pipes) {
      const mesh = createPipeMesh(pipe.height, pipe.radius);
      mesh.position.set(pipe.x, pipe.y, pipe.z);
      this.worldGroup.add(mesh);
      this.solids.push({ ...pipe, mesh, solid: true });
    }

    // 5. Spring Pads
    for (const sp of this.course.springs || []) {
      const mesh = createSpringMesh();
      mesh.position.set(sp.x, sp.y, sp.z);
      this.worldGroup.add(mesh);
      this.springs.push({ ...sp, mesh, compress: 0 });
    }

    // 6. Floating Coins
    for (const c of this.course.coins) {
      const mesh = createCoinMesh();
      mesh.position.set(c.x, c.y, c.z);
      this.worldGroup.add(mesh);
      this.coinItems.push({ x: c.x, y: c.y, z: c.z, collected: false, mesh, phase: Math.random() * 6 });
    }

    // 7. Patrol Enemies (Shroomies & Shell Troopers)
    for (const e of this.course.enemies) {
      const mesh = createEnemyMesh(e.kind);
      mesh.position.set(e.x, e.y, e.z);
      this.worldGroup.add(mesh);
      this.enemies.push({
        ...e,
        baseX: e.x,
        baseZ: e.z,
        dir: 1,
        alive: true,
        squashed: 0,
        walkT: Math.random() * 6,
        mesh,
      });
    }

    // 8. Checkpoint Flag
    if (this.course.checkpoint) {
      this.checkpointObj = createCheckpointMesh(this.course.checkpoint);
      this.worldGroup.add(this.checkpointObj.group);
    }

    // 9. Goal Flagpole & Brick Castle
    this.flagObj = createFlagpoleAndCastle(this.course.flagpole, this.course.castlePos, this.texPack);
    this.worldGroup.add(this.flagObj.group);

    // 10. Sky Clouds & Distant Scenery / Molten Lava Sea
    const cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#e0f2fe', emissiveIntensity: 0.35 });
    for (let i = 0; i < 18; i += 1) {
      const cg = new THREE.Group();
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.5, 2.8), cloudMat);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.3, 2.4), cloudMat);
      b2.position.set(0.5, 1.0, 0);
      cg.add(b1, b2);
      const side = i % 2 === 0 ? -1 : 1;
      cg.position.set(side * (12 + (i % 4) * 7), 12 + (i % 3) * 4, 8 - i * 9);
      cg.userData = { baseX: cg.position.x, phase: i * 0.8 };
      this.worldGroup.add(cg);
      this.clouds.push(cg);
    }

    if (th.hazard === 'lava') {
      const lavaGeo = new THREE.PlaneGeometry(140, 220);
      lavaGeo.rotateX(-Math.PI / 2);
      const lavaMat = new THREE.MeshBasicMaterial({ map: this.texPack.lava });
      this.lavaMesh = new THREE.Mesh(lavaGeo, lavaMat);
      this.lavaMesh.position.set(0, -4.4, -70);
      this.worldGroup.add(this.lavaMesh);
    } else {
      // Decorative distant Mario hills on the flanks
      const hillMat = new THREE.MeshLambertMaterial({ color: '#3ea832' });
      for (let i = 0; i < 10; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const h = new THREE.Mesh(new THREE.ConeGeometry(8 + (i % 3) * 3, 14 + (i % 4) * 3, 8), hillMat);
        h.position.set(side * (24 + (i % 2) * 10), -5, -10 - i * 14);
        this.worldGroup.add(h);
      }
    }

    // Reset course progress
    this.checkpointReached = false;
    this.respawnPos = { ...this.course.spawn };
    this.courseTimer = 0;
    this.hearts = 3;
    this.starTimer = 0;
    this.invulnTimer = 0;
    this.stompCombo = 0;
    if (resetScore) {
      this.score = 0;
      this.coins = 0;
      this.power = 'normal';
    }
    this._resetPlayerPos(this.respawnPos);
    this._syncHud();
  }

  _resetPlayerPos(pos) {
    this.player.x = pos.x;
    this.player.y = pos.y;
    this.player.z = pos.z;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.player.yaw = 0;
    this.player.pitch = -0.05;
    this.player.onGround = false;
    this.player.coyote = 0;
    this.player.jumpBuffer = 0;
  }

  startCourse(idx = this.courseIndex) {
    this._loadCourse(idx, false);
    this.phase = 'playing';
    this.elTitle?.classList.add('hidden');
    this.elClear?.classList.add('hidden');
    this.elHud?.classList.remove('hidden');
    this.elCrosshair?.classList.remove('hidden');
    this.elTouch?.classList.remove('hidden');
    this.elLockHint?.classList.remove('hidden');
    this.showToast(`${this.course.code}: ${this.course.name} — Click screen to lock mouse!`);
    this._syncHud();
  }

  _respawnAtCheckpoint() {
    this.hearts = 3;
    this.power = 'normal';
    this.starTimer = 0;
    this.invulnTimer = 1.2;
    this._resetPlayerPos(this.respawnPos);
    this.audio.playHurt();
    this._flashDamage();
    this.showToast(this.checkpointReached ? 'Respawned at Checkpoint!' : 'Try again!');
    this._syncHud();
  }

  _flashDamage() {
    if (!this.elDamageFlash) return;
    this.elDamageFlash.classList.add('show');
    setTimeout(() => this.elDamageFlash?.classList.remove('show'), 220);
  }

  _spawnBurst(x, y, z, colorHex, count = 10, speed = 6.5) {
    for (let i = 0; i < count; i += 1) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.24, 0.24),
        new THREE.MeshBasicMaterial({ color: colorHex }),
      );
      mesh.position.set(x, y, z);
      this.worldGroup.add(mesh);
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      this.fxParticles.push({
        mesh,
        vx: Math.cos(ang) * speed * (0.4 + Math.random() * 0.7),
        vy: speed * (0.5 + Math.random() * 0.8),
        vz: Math.sin(ang) * speed * (0.4 + Math.random() * 0.7),
        life: 0.55 + Math.random() * 0.25,
      });
    }
  }

  _shootFireball() {
    if (this.power !== 'fire') return;
    if (this.fireballs.length >= 4) return;
    this.audio.playFireball();
    this.handPunch = 1.0;

    const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.player.pitch, this.player.yaw, 0, 'YXZ'));
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshBasicMaterial({ color: '#ff6b00' }),
    );
    const sx = this.player.x + dir.x * 0.75;
    const sy = this.player.y + PLAYER_CONFIG.eyeHeight - 0.18 + dir.y * 0.5;
    const sz = this.player.z + dir.z * 0.75;
    mesh.position.set(sx, sy, sz);
    this.worldGroup.add(mesh);

    this.fireballs.push({
      x: sx,
      y: sy,
      z: sz,
      vx: dir.x * 20,
      vy: Math.max(-2, dir.y * 12 + 3.2),
      vz: dir.z * 20,
      life: 2.2,
      mesh,
    });
  }

  _bonkBlock(block) {
    if (block.broken) return;
    block.bonkAnim = 1.0;
    this.handPunch = 0.8;

    if (block.kind === 'qblock' && !block.used) {
      block.used = true;
      block.mat.map = this.texPack.usedBlock;
      block.mat.needsUpdate = true;

      if (block.reward === 'coin') {
        this.coins += 1;
        this.score += 100;
        this.audio.playCoin();
        this._spawnBurst(block.x, block.y + 0.9, block.z, '#ffd426', 8, 5.2);
        this.showToast('+1 Coin (+100)');
      } else {
        this.audio.playPowerUp();
        const mesh = createPowerUpMesh(block.reward);
        mesh.position.set(block.x, block.y + 0.9, block.z);
        this.worldGroup.add(mesh);
        this.powerUps.push({
          kind: block.reward,
          x: block.x,
          y: block.y + 0.9,
          z: block.z,
          vy: 5.2,
          collected: false,
          mesh,
        });
        const label = block.reward === 'super' ? 'Super Mushroom!' : block.reward === 'fire' ? 'Fire Blossom!' : 'Invincibility Star!';
        this.showToast(`✨ ${label}`);
      }
      this._syncHud();
      return;
    }

    if (block.kind === 'brick' && (this.power !== 'normal' || this.starTimer > 0)) {
      block.broken = true;
      block.solid = false;
      block.mesh.visible = false;
      this.score += 50;
      this.audio.playBrickBreak();
      this._spawnBurst(block.x, block.y, block.z, '#d96b38', 12, 7.5);
      this._syncHud();
      return;
    }

    this.audio.playBonk();
  }

  _collectPowerUp(pu) {
    pu.collected = true;
    pu.mesh.visible = false;
    this.score += 500;
    this.audio.playPowerUp();
    this._spawnBurst(pu.x, pu.y + 0.4, pu.z, '#ffd426', 12, 6);

    if (pu.kind === 'super') {
      if (this.power === 'normal') this.power = 'super';
      this.hearts = Math.min(3, this.hearts + 1);
      this.showToast('🍄 SUPER CAP! Bigger jump + smash bricks!');
    } else if (pu.kind === 'fire') {
      this.power = 'fire';
      this.hearts = Math.min(3, this.hearts + 1);
      this.showToast('🔥 FIRE CAP! Left-Click or [F] to throw Fireballs!');
    } else if (pu.kind === 'star') {
      this.starTimer = 8.5;
      this.showToast('⭐ STAR POWER! Invincible speed boost!');
    }
    this._syncHud();
  }

  _damagePlayer() {
    if (this.invulnTimer > 0 || this.starTimer > 0) return;
    this.audio.playHurt();
    this._flashDamage();
    this.invulnTimer = 1.6;
    this.player.vy = 6.5;

    if (this.power === 'fire') {
      this.power = 'super';
      this.showToast('Fire Cap lost!');
    } else if (this.power === 'super') {
      this.power = 'normal';
      this.showToast('Super Cap lost!');
    } else {
      this.hearts -= 1;
      if (this.hearts <= 0) {
        this._respawnAtCheckpoint();
        return;
      }
      this.showToast(`Ouch! ${this.hearts} Heart${this.hearts > 1 ? 's' : ''} left`);
    }
    this._syncHud();
  }

  _triggerFlagClear() {
    if (this.phase !== 'playing') return;
    this.phase = 'clearing';
    this.clearAnimTimer = 0;
    this._exitPointerLock();

    const flag = this.course.flagpole;
    const heightRatio = clamp((this.player.y - flag.y) / flag.height, 0, 1);
    this.flagBonus = Math.round(500 + heightRatio * 1500);
    const timeBonus = Math.max(0, Math.round((120 - this.courseTimer) * 15));
    this.score += this.flagBonus + timeBonus;

    this.audio.playFlagClear();
    this._spawnBurst(flag.x, flag.y + 8, flag.z, '#ffd426', 18, 9);
    this._spawnBurst(flag.x + 2, flag.y + 9.5, flag.z, '#ef4444', 16, 8.5);
    this._spawnBurst(flag.x - 2, flag.y + 9, flag.z, '#38bdf8', 16, 8.5);

    // Save progress locally & upload to Supabase if signed in
    if (!this.save.clearedCourses.includes(this.course.id)) {
      this.save.clearedCourses.push(this.course.id);
    }
    this.save.bestScore = Math.max(this.save.bestScore, this.score);
    this.save.totalCoins += this.coins;
    try {
      window.localStorage?.setItem(LOCAL_SAVE_KEY, JSON.stringify(this.save));
    } catch (_) {}

    this._uploadScore();
    this._syncHud();
  }

  _showClearModal() {
    this.phase = 'clear';
    const isFinal = this.courseIndex >= COURSES.length - 1;
    document.getElementById('clear-kicker').textContent = isFinal ? '👑 KINGDOM CONQUERED' : `${this.course.code} CLEARED!`;
    document.getElementById('clear-title').textContent = `${this.course.name} Complete`;
    document.getElementById('clear-stats').textContent =
      `Score ${this.score.toLocaleString()} · Flag Bonus +${this.flagBonus} · Coins ${this.coins} · Time ${formatTime(this.courseTimer)}`;
    document.getElementById('btn-next-course').textContent = isFinal ? 'Play World 1-1 Again' : `Next: ${COURSES[this.courseIndex + 1].code} ➜`;
    this.elClear?.classList.remove('hidden');
  }

  _aabbOverlaps(px, py, pz, box) {
    const hw = PLAYER_CONFIG.halfWidth;
    const ph = PLAYER_CONFIG.height;
    return (
      px + hw > box.x - box.w / 2 &&
      px - hw < box.x + box.w / 2 &&
      py + ph > box.y - box.h / 2 &&
      py < box.y + box.h / 2 &&
      pz + hw > box.z - box.d / 2 &&
      pz - hw < box.z + box.d / 2
    );
  }

  stepPhysics(dt) {
    this.time += dt;

    // 1. Update moving platforms & track delta
    for (const mp of this.movingSolids) {
      const prevX = mp.x;
      const prevY = mp.y;
      const prevZ = mp.z;
      const offset = Math.sin(this.time * mp.speed + mp.phase) * mp.amp;
      if (mp.axis === 'x') mp.x = mp.baseX + offset;
      else if (mp.axis === 'y') mp.y = mp.baseY + offset;
      else if (mp.axis === 'z') mp.z = mp.baseZ + offset;
      mp.dx = mp.x - prevX;
      mp.dy = mp.y - prevY;
      mp.dz = mp.z - prevZ;
      mp.mesh.position.set(mp.x, mp.y, mp.z);
    }

    // Lava scrolling & sky clouds
    if (this.lavaMesh) {
      this.texPack.lava.offset.y = (this.time * 0.08) % 1;
    }
    for (const c of this.clouds) {
      c.position.x = c.userData.baseX + Math.sin(this.time * 0.25 + c.userData.phase) * 2.2;
    }

    // Block bonk bounce animations
    for (const b of this.blocks) {
      if (b.bonkAnim > 0) {
        b.bonkAnim = Math.max(0, b.bonkAnim - dt * 6.5);
        b.mesh.position.y = b.baseY + Math.sin(b.bonkAnim * Math.PI) * 0.42;
      }
    }

    // Spring animations
    for (const sp of this.springs) {
      if (sp.compress > 0) {
        sp.compress = Math.max(0, sp.compress - dt * 5.0);
        sp.mesh.scale.y = 1 + Math.sin(sp.compress * Math.PI) * 0.45;
      }
    }

    // Spinning coins
    for (const c of this.coinItems) {
      if (c.collected) continue;
      c.mesh.rotation.y = this.time * 3.0 + c.phase;
      c.mesh.position.y = c.y + Math.sin(this.time * 3.2 + c.phase) * 0.14;
    }

    // Power-ups pop physics
    for (const pu of this.powerUps) {
      if (pu.collected) continue;
      pu.vy -= 14 * dt;
      pu.y += pu.vy * dt;
      // Rest gently above platforms/blocks
      for (const s of this.solids) {
        if (!s.solid) continue;
        if (Math.abs(pu.x - s.x) < s.w / 2 + 0.3 && Math.abs(pu.z - s.z) < s.d / 2 + 0.3) {
          const topY = s.y + s.h / 2;
          if (pu.y < topY && pu.y > topY - 0.9 && pu.vy <= 0) {
            pu.y = topY;
            pu.vy = 0;
          }
        }
      }
      pu.mesh.position.set(pu.x, pu.y, pu.z);
      pu.mesh.rotation.y += dt * 2.6;
    }

    // FX particles
    for (let i = this.fxParticles.length - 1; i >= 0; i -= 1) {
      const p = this.fxParticles[i];
      p.life -= dt;
      p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 5;
      if (p.life <= 0) {
        this.worldGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.fxParticles.splice(i, 1);
      }
    }

    // Enemies patrol
    for (const e of this.enemies) {
      if (!e.alive) {
        if (e.squashed > 0) {
          e.squashed = Math.max(0, e.squashed - dt * 2.5);
          e.mesh.scale.y = Math.max(0.15, e.squashed * 0.3);
          if (e.squashed === 0) e.mesh.visible = false;
        }
        continue;
      }
      e.walkT += dt * e.speed * 2.4;
      if (e.patrolAxis === 'x') {
        e.x += e.dir * e.speed * dt;
        if (e.x > e.baseX + e.range) { e.x = e.baseX + e.range; e.dir = -1; }
        if (e.x < e.baseX - e.range) { e.x = e.baseX - e.range; e.dir = 1; }
        e.mesh.rotation.y = e.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      e.mesh.position.set(e.x, e.y, e.z);
      const { fL, fR } = e.mesh.userData || {};
      if (fL && fR) {
        fL.position.z = Math.sin(e.walkT) * 0.14;
        fR.position.z = -Math.sin(e.walkT) * 0.14;
      }
    }

    // Title screen scenic camera flythrough
    if (this.phase === 'title') {
      const zFly = 8 - ((this.time * 4.2) % 36);
      this.camera.position.set(Math.sin(this.time * 0.45) * 3.8, 4.4, zFly);
      this.camera.lookAt(0, 2.2, zFly - 16);
      this.fpHand.visible = false;
      this.landingRing.visible = false;
      return;
    }

    // Flagpole clear celebration animation
    if (this.phase === 'clearing') {
      this.clearAnimTimer += dt;
      const p = clamp(this.clearAnimTimer / 1.35, 0, 1);
      if (this.flagObj) {
        this.flagObj.flag.position.y =
          this.flagObj.flagTopY + (this.flagObj.flagBottomY - this.flagObj.flagTopY) * p;
      }
      const fp = this.course.flagpole;
      this.camera.position.set(fp.x + Math.sin(p * 1.6) * 5.2, fp.y + 4.2, fp.z + 8.5);
      this.camera.lookAt(fp.x, fp.y + 4.0, fp.z - 4);
      this.fpHand.visible = false;
      this.landingRing.visible = false;
      if (p >= 1) this._showClearModal();
      return;
    }

    if (this.phase !== 'playing') return;

    this.fpHand.visible = true;
    this.courseTimer += dt;
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.starTimer > 0) {
      this.starTimer = Math.max(0, this.starTimer - dt);
      if (this.elStarBanner) this.elStarBanner.classList.toggle('hidden', this.starTimer <= 0);
    }

    // Keyboard / Touch turning (works alongside mouse look!)
    const turnInput =
      (this.keys.ArrowLeft || this.keys.KeyQ ? 1 : 0) -
      (this.keys.ArrowRight || this.keys.KeyE ? 1 : 0) +
      this.touchMove.turn;
    if (turnInput !== 0) {
      this.player.yaw += turnInput * 2.15 * dt;
    }

    // Forward / Strafe input relative to camera yaw
    const fwdInput =
      (this.keys.KeyW || this.keys.ArrowUp ? 1 : 0) -
      (this.keys.KeyS || this.keys.ArrowDown ? 1 : 0) +
      this.touchMove.forward;
    const strafeInput =
      (this.keys.KeyD ? 1 : 0) -
      (this.keys.KeyA ? 1 : 0) +
      this.touchMove.strafe;

    const sprinting = Boolean(this.keys.ShiftLeft || this.keys.ShiftRight);
    let maxSpeed = sprinting ? PLAYER_CONFIG.sprintSpeed : PLAYER_CONFIG.walkSpeed;
    if (this.starTimer > 0) maxSpeed *= PLAYER_CONFIG.starSpeedMult;

    const sinY = Math.sin(this.player.yaw);
    const cosY = Math.cos(this.player.yaw);
    let wishX = -sinY * fwdInput + cosY * strafeInput;
    let wishZ = -cosY * fwdInput - sinY * strafeInput;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 1) {
      wishX /= wishLen;
      wishZ /= wishLen;
    }

    const accel = this.player.onGround ? PLAYER_CONFIG.groundAccel : PLAYER_CONFIG.airAccel;
    const targetVx = wishX * maxSpeed;
    const targetVz = wishZ * maxSpeed;
    const blend = Math.min(1, accel * dt / Math.max(1, maxSpeed));
    this.player.vx += (targetVx - this.player.vx) * blend;
    this.player.vz += (targetVz - this.player.vz) * blend;

    // Coyote time & jump buffer
    if (this.player.onGround) {
      this.player.coyote = PLAYER_CONFIG.coyoteTime;
      this.stompCombo = 0;
    } else {
      this.player.coyote = Math.max(0, this.player.coyote - dt);
    }
    if (this.player.jumpBuffer > 0) {
      this.player.jumpBuffer = Math.max(0, this.player.jumpBuffer - dt);
    }
    if (this.player.jumpBuffer > 0 && this.player.coyote > 0) {
      const isSuper = this.power !== 'normal' || this.starTimer > 0;
      this.player.vy = isSuper ? PLAYER_CONFIG.superJumpVel : PLAYER_CONFIG.jumpVel;
      this.player.onGround = false;
      this.player.coyote = 0;
      this.player.jumpBuffer = 0;
      this.audio.playJump(isSuper);
    }

    // Gravity
    this.player.vy -= PLAYER_CONFIG.gravity * dt;

    // Resolve X axis
    this.player.x += this.player.vx * dt;
    for (const box of this.solids) {
      if (!box.solid) continue;
      if (this._aabbOverlaps(this.player.x, this.player.y, this.player.z, box)) {
        if (this.player.vx > 0) this.player.x = box.x - box.w / 2 - PLAYER_CONFIG.halfWidth - 0.001;
        else if (this.player.vx < 0) this.player.x = box.x + box.w / 2 + PLAYER_CONFIG.halfWidth + 0.001;
        this.player.vx = 0;
      }
    }

    // Resolve Z axis
    this.player.z += this.player.vz * dt;
    for (const box of this.solids) {
      if (!box.solid) continue;
      if (this._aabbOverlaps(this.player.x, this.player.y, this.player.z, box)) {
        if (this.player.vz > 0) this.player.z = box.z - box.d / 2 - PLAYER_CONFIG.halfWidth - 0.001;
        else if (this.player.vz < 0) this.player.z = box.z + box.d / 2 + PLAYER_CONFIG.halfWidth + 0.001;
        this.player.vz = 0;
      }
    }

    // Resolve Y axis (landing + Mario head-bonk on ?/brick blocks!)
    this.player.y += this.player.vy * dt;
    this.player.onGround = false;
    let standingOn = null;
    for (const box of this.solids) {
      if (!box.solid) continue;
      if (this._aabbOverlaps(this.player.x, this.player.y, this.player.z, box)) {
        if (this.player.vy <= 0) {
          this.player.y = box.y + box.h / 2;
          this.player.vy = 0;
          this.player.onGround = true;
          standingOn = box;
        } else {
          this.player.y = box.y - box.h / 2 - PLAYER_CONFIG.height - 0.001;
          this.player.vy = -1.2;
          if (box.kind === 'qblock' || box.kind === 'brick') {
            this._bonkBlock(box);
          }
        }
      }
    }

    // Inherit moving platform motion
    if (standingOn && (standingOn.dx || standingOn.dy || standingOn.dz)) {
      this.player.x += standingOn.dx || 0;
      this.player.y += standingOn.dy || 0;
      this.player.z += standingOn.dz || 0;
    }

    // Spring Pads
    for (const sp of this.springs) {
      const distXZ = Math.hypot(this.player.x - sp.x, this.player.z - sp.z);
      if (distXZ < 1.05 && Math.abs(this.player.y - (sp.y + sp.h / 2)) < 0.75 && this.player.vy <= 2) {
        this.player.vy = PLAYER_CONFIG.springVel;
        this.player.onGround = false;
        sp.compress = 1.0;
        this.audio.playSpring();
        this._spawnBurst(sp.x, sp.y + 0.4, sp.z, '#ffd426', 8, 5);
      }
    }

    // Collect floating coins
    for (const c of this.coinItems) {
      if (c.collected) continue;
      const d = Math.hypot(this.player.x - c.x, this.player.y + 0.9 - c.y, this.player.z - c.z);
      if (d < 1.15) {
        c.collected = true;
        c.mesh.visible = false;
        this.coins += 1;
        this.score += 100;
        this.audio.playCoin();
        this._spawnBurst(c.x, c.y, c.z, '#ffd426', 6, 4.2);
      }
    }

    // Collect Power-Ups
    for (const pu of this.powerUps) {
      if (pu.collected) continue;
      const d = Math.hypot(this.player.x - pu.x, this.player.y + 0.9 - pu.y, this.player.z - pu.z);
      if (d < 1.35) {
        this._collectPowerUp(pu);
      }
    }

    // Fireballs update & enemy hits
    for (let i = this.fireballs.length - 1; i >= 0; i -= 1) {
      const fb = this.fireballs[i];
      fb.life -= dt;
      fb.vy -= 26 * dt;
      fb.x += fb.vx * dt;
      fb.y += fb.vy * dt;
      fb.z += fb.vz * dt;

      // Bounce off platforms
      for (const s of this.solids) {
        if (!s.solid) continue;
        if (Math.abs(fb.x - s.x) < s.w / 2 + 0.2 && Math.abs(fb.z - s.z) < s.d / 2 + 0.2) {
          const topY = s.y + s.h / 2 + 0.22;
          if (fb.y < topY && fb.y > topY - 0.8 && fb.vy < 0) {
            fb.y = topY;
            fb.vy = 8.4;
          }
        }
      }

      // Check enemy hit
      let hit = false;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (Math.hypot(fb.x - e.x, fb.y - (e.y + 0.6), fb.z - e.z) < 1.0) {
          e.alive = false;
          e.squashed = 0.01;
          e.mesh.visible = false;
          this.score += 250;
          this.audio.playStomp(2);
          this._spawnBurst(e.x, e.y + 0.6, e.z, '#ff7700', 12, 7);
          hit = true;
          break;
        }
      }

      fb.mesh.position.set(fb.x, fb.y, fb.z);
      if (hit || fb.life <= 0 || fb.y < this.course.fallY) {
        this.worldGroup.remove(fb.mesh);
        fb.mesh.geometry.dispose();
        fb.mesh.material.dispose();
        this.fireballs.splice(i, 1);
      }
    }

    // Enemy Stomp / Side Hit
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const distXZ = Math.hypot(this.player.x - e.x, this.player.z - e.z);
      const dy = this.player.y - e.y;
      if (distXZ < 1.05 && dy > -0.7 && dy < 1.35) {
        const isStomp = (this.player.vy < -0.5 && dy > 0.32) || this.starTimer > 0;
        if (isStomp) {
          e.alive = false;
          e.squashed = 1.0;
          this.stompCombo += 1;
          const pts = 200 * this.stompCombo;
          this.score += pts;
          if (this.starTimer <= 0) {
            this.player.vy = PLAYER_CONFIG.stompBounceVel;
            this.player.onGround = false;
          }
          this.audio.playStomp(this.stompCombo);
          this._spawnBurst(e.x, e.y + 0.5, e.z, '#fff3a1', 10, 5.8);
          this.showToast(this.stompCombo > 1 ? `STOMP x${this.stompCombo}! +${pts}` : `STOMP! +${pts}`);
        } else {
          this._damagePlayer();
        }
      }
    }

    // Checkpoint check
    if (!this.checkpointReached && this.course.checkpoint) {
      const cp = this.course.checkpoint;
      if (Math.hypot(this.player.x - cp.x, this.player.z - cp.z) < 2.8) {
        this.checkpointReached = true;
        this.respawnPos = { x: cp.x, y: cp.y + 1.2, z: cp.z };
        this.audio.playCheckpoint();
        if (this.checkpointObj) {
          this.checkpointObj.bannerMat.color.set('#ffd426');
          this.checkpointObj.bannerMat.emissive.set('#f59e0b');
        }
        this._spawnBurst(cp.x, cp.y + 2.8, cp.z, '#ffd426', 12, 6);
        this.showToast('🚩 Checkpoint Reached!');
      }
    }

    // Goal Flagpole check
    const fp = this.course.flagpole;
    if (Math.hypot(this.player.x - fp.x, this.player.z - fp.z) < 2.1 && this.player.y >= fp.y - 1) {
      this._triggerFlagClear();
      return;
    }

    // Abyss / Lava fall check
    if (this.player.y < this.course.fallY) {
      this._respawnAtCheckpoint();
      return;
    }

    // Update Camera + Smooth FOV + First-Person Hand Bob + Ground Landing Reticle
    const horizSpeed = Math.hypot(this.player.vx, this.player.vz);
    if (this.player.onGround && horizSpeed > 0.6) {
      this.bobPhase += dt * horizSpeed * 1.15;
    }
    const bobY = this.player.onGround ? Math.sin(this.bobPhase) * 0.045 : 0;

    this.camera.position.set(this.player.x, this.player.y + PLAYER_CONFIG.eyeHeight + bobY, this.player.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.player.yaw;
    this.camera.rotation.x = this.player.pitch;

    const targetFov = sprinting || this.starTimer > 0 ? 83 : 76;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    }

    // First-person gloved hand motion & power-up styling
    this.handPunch = Math.max(0, this.handPunch - dt * 5.5);
    const { basePos, sleeveMat, fireOrb } = this.fpHand.userData;
    this.fpHand.position.set(
      basePos.x + Math.cos(this.bobPhase * 0.5) * 0.025,
      basePos.y + Math.abs(Math.sin(this.bobPhase * 0.5)) * 0.03 + this.handPunch * 0.14,
      basePos.z - this.handPunch * 0.18,
    );
    sleeveMat.color.set(
      this.starTimer > 0 ? '#ffd426' : this.power === 'fire' ? '#ffffff' : this.power === 'super' ? '#ef233c' : '#e11d48',
    );
    fireOrb.visible = this.power === 'fire';

    // Ground landing reticle when airborne
    if (!this.player.onGround) {
      let bestTop = -999;
      for (const s of this.solids) {
        if (!s.solid) continue;
        if (Math.abs(this.player.x - s.x) <= s.w / 2 && Math.abs(this.player.z - s.z) <= s.d / 2) {
          const topY = s.y + s.h / 2;
          if (topY <= this.player.y + 0.1 && topY > bestTop) bestTop = topY;
        }
      }
      if (bestTop > -900) {
        this.landingRing.visible = true;
        this.landingRing.position.set(this.player.x, bestTop + 0.04, this.player.z);
        const dropH = Math.max(0, this.player.y - bestTop);
        this.landingRing.scale.setScalar(clamp(1.25 - dropH * 0.06, 0.55, 1.25));
      } else {
        this.landingRing.visible = false;
      }
    } else {
      this.landingRing.visible = false;
    }

    this._syncHud();
  }

  _syncHud() {
    if (this.elHudWorld) this.elHudWorld.textContent = `${this.course.code} · ${this.course.name}`;
    if (this.elHudScore) this.elHudScore.textContent = this.score.toLocaleString();
    if (this.elHudCoins) this.elHudCoins.textContent = String(this.coins);
    if (this.elHudTime) this.elHudTime.textContent = formatTime(this.courseTimer);
    if (this.elHudHearts) {
      this.elHudHearts.textContent = '❤'.repeat(Math.max(0, this.hearts)) + '♡'.repeat(Math.max(0, 3 - this.hearts));
    }
    if (this.elHudPower) {
      this.elHudPower.textContent =
        this.starTimer > 0
          ? `⭐ STAR ${Math.ceil(this.starTimer)}s`
          : this.power === 'fire'
            ? '🔥 FIRE CAP'
            : this.power === 'super'
              ? '🍄 SUPER CAP'
              : '🧢 NORMAL';
    }
  }

  _renderEntryUi() {
    if (this.elEntryStats) {
      this.elEntryStats.textContent = `WORLDS ${this.save.clearedCourses.length}/3 · BEST ${this.save.bestScore.toLocaleString()} · COINS ${this.save.totalCoins}`;
    }
    const signed = this.cloud.isSignedIn();
    const av = getAvatarMeta(this.cloud.profile?.avatar_id || 'spire');
    if (this.elEntryAvatar) this.elEntryAvatar.textContent = av.glyph;
    if (this.elEntryName) this.elEntryName.textContent = signed ? this.cloud.profile.username : 'Guest Jumper';
    if (this.elEntrySub) this.elEntrySub.textContent = signed ? '☁ Cloud Synced' : 'Local Save';
    if (this.elBtnEntryAuth) this.elBtnEntryAuth.textContent = signed ? 'Profile' : 'Sign In';
  }

  async _initCloud() {
    const res = await this.cloud.restoreSession();
    if (res?.signedIn) this._renderEntryUi();
  }

  async _uploadScore() {
    if (!this.cloud.isSignedIn()) return;
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/rpc/submit_game_score`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${this.cloud.session.access_token}`,
        },
        body: JSON.stringify({
          p_game_id: GAME_ID,
          p_score: this.score,
          p_stage: Math.max(1, this.save.clearedCourses.length),
          p_cleared: this.save.clearedCourses.length >= 3,
          p_clear_time_ms: Math.max(1000, Math.round(this.courseTimer * 1000)),
        }),
      });
    } catch (_) {}
  }

  _openAuthModal() {
    const signed = this.cloud.isSignedIn();
    document.getElementById('auth-form-box')?.classList.toggle('hidden', signed);
    document.getElementById('auth-profile-box')?.classList.toggle('hidden', !signed);
    if (signed) {
      document.getElementById('profile-name').textContent = this.cloud.profile.username;
      document.getElementById('profile-stats').textContent =
        `Worlds Cleared: ${this.save.clearedCourses.length} / 3 · Best Score: ${this.save.bestScore.toLocaleString()}`;
    } else {
      const grid = document.getElementById('avatar-grid');
      if (grid && !grid.children.length) {
        AVATARS.forEach((a) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `avatar-opt ${a.id === this.selectedAvatar ? 'selected' : ''}`;
          btn.innerHTML = `<span>${a.glyph}</span><span>${a.label}</span>`;
          btn.addEventListener('click', () => {
            this.selectedAvatar = a.id;
            grid.querySelectorAll('.avatar-opt').forEach((el) => el.classList.remove('selected'));
            btn.classList.add('selected');
          });
          grid.appendChild(btn);
        });
      }
      this._setAuthMode('login');
    }
    this.elAuthModal?.classList.remove('hidden');
  }

  _setAuthMode(mode) {
    this.authMode = mode;
    document.getElementById('tab-login')?.classList.toggle('active', mode === 'login');
    document.getElementById('tab-register')?.classList.toggle('active', mode === 'register');
    document.getElementById('avatar-wrap')?.classList.toggle('hidden', mode !== 'register');
    document.getElementById('btn-auth-submit').textContent = mode === 'login' ? 'Sign In' : 'Create Account';
    document.getElementById('auth-err')?.classList.add('hidden');
  }

  async _submitAuth() {
    const u = document.getElementById('in-user')?.value || '';
    const p = document.getElementById('in-pass')?.value || '';
    const errEl = document.getElementById('auth-err');
    const vu = validateUsername(u);
    if (!vu.ok) { errEl.textContent = vu.error; errEl.classList.remove('hidden'); return; }
    const vp = validatePassword(p);
    if (!vp.ok) { errEl.textContent = vp.error; errEl.classList.remove('hidden'); return; }
    errEl.classList.add('hidden');
    const res = this.authMode === 'login'
      ? await this.cloud.signIn(vu.username, vp.password)
      : await this.cloud.register(vu.username, vp.password, this.selectedAvatar);
    if (!res.ok) { errEl.textContent = res.error || 'Authentication failed'; errEl.classList.remove('hidden'); return; }
    this.elAuthModal?.classList.add('hidden');
    this._renderEntryUi();
    this.showToast(`Welcome, ${this.cloud.profile?.username || vu.username}!`);
  }

  async _openLbModal() {
    this.elLbModal?.classList.remove('hidden');
    if (!this.elLbContent) return;
    this.elLbContent.innerHTML = '<div class="lb-empty">Loading global Skycap Dash ranks...</div>';
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/game_leaderboard?game_id=eq.${GAME_ID}&order=rank.asc&limit=20`,
        { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } },
      );
      if (!res.ok) {
        const av = getAvatarMeta(this.cloud.profile?.avatar_id || 'spire');
        const name = this.cloud.isSignedIn() ? this.cloud.profile.username : 'Sky Runner';
        this.elLbContent.innerHTML = this.save.bestScore > 0
          ? `<table class="lb-table"><thead><tr><th>Rank</th><th>Player</th><th>Best Score</th><th>Worlds</th></tr></thead><tbody><tr class="is-self"><td>#1</td><td>${av.glyph} ${escapeHtml(name)}</td><td><strong>${this.save.bestScore.toLocaleString()}</strong></td><td>${this.save.clearedCourses.length}/3</td></tr></tbody></table>`
          : '<div class="lb-empty">No records yet. Grab the Flagpole to claim #1!</div>';
        return;
      }
      const rows = await res.json();
      if (!Array.isArray(rows) || !rows.length) {
        this.elLbContent.innerHTML = '<div class="lb-empty">No global scores yet. Grab the Flagpole to claim #1!</div>';
        return;
      }
      const myUid = this.cloud.getUserId();
      this.elLbContent.innerHTML = `<table class="lb-table">
        <thead><tr><th>Rank</th><th>Player</th><th>Best Score</th><th>Worlds</th></tr></thead>
        <tbody>${rows.map((r) => {
          const av = getAvatarMeta(r.avatar_id);
          const self = myUid && r.user_id === myUid;
          return `<tr class="${self ? 'is-self' : ''}"><td>#${r.rank}</td><td>${av.glyph} ${escapeHtml(r.username)}</td><td><strong>${Number(r.best_score).toLocaleString()}</strong></td><td>${r.clears}</td></tr>`;
        }).join('')}</tbody>
      </table>`;
    } catch (_) {
      this.elLbContent.innerHTML = `<div class="lb-empty">Offline · Local Best: <strong>${this.save.bestScore.toLocaleString()}</strong></div>`;
    }
  }

  showToast(text) {
    if (!this.elToast) return;
    this.elToast.textContent = text;
    this.elToast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.elToast.classList.remove('show'), 2500);
  }

  _loop() {
    const tick = (now) => {
      const dt = clamp((now - this._lastNow) / 1000, 0.001, 0.05);
      this._lastNow = now;
      this.stepPhysics(dt);
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  runSelfTests() {
    const results = {};

    // 1. All 3 courses build cleanly
    const courseOk = COURSES.length === 3 && COURSES.every((c) =>
      c.platforms.length >= 5 && c.blocks.length >= 5 && c.enemies.length >= 4 && c.flagpole && c.castlePos,
    );
    results.three_courses_configured = { pass: courseOk, detail: `courses=${COURSES.length}` };

    // 2. First-person jump, gravity & platform landing
    const prevPhase = this.phase;
    const prevIdx = this.courseIndex;
    this._loadCourse(0, true);
    this.phase = 'playing';
    for (let i = 0; i < 30; i += 1) this.stepPhysics(1 / 60);
    const landed = this.player.onGround && Math.abs(this.player.y) < 0.05;
    this.player.jumpBuffer = 0.14;
    this.stepPhysics(1 / 60);
    const jumped = this.player.vy > 10;
    results.fp_jump_and_collision = { pass: landed && jumped, detail: `landed=${landed}, vy=${this.player.vy.toFixed(1)}` };

    // 3. ? Block bonk spawns coin & power-up
    const coinBlock = this.blocks.find((b) => b.kind === 'qblock' && b.reward === 'coin');
    const superBlock = this.blocks.find((b) => b.kind === 'qblock' && b.reward === 'super');
    const coinsBefore = this.coins;
    if (coinBlock) this._bonkBlock(coinBlock);
    if (superBlock) this._bonkBlock(superBlock);
    const bonkOk = this.coins === coinsBefore + 1 && Boolean(coinBlock?.used) && this.powerUps.length >= 1;
    results.qblock_bonk_coin_and_powerup = { pass: bonkOk, detail: `coins=${this.coins}, powerUps=${this.powerUps.length}` };

    // 4. Enemy stomp bounce & flagpole course clear
    const enemy = this.enemies[0];
    this.player.x = enemy.x;
    this.player.z = enemy.z;
    this.player.y = enemy.y + 0.85;
    this.player.vy = -5.0;
    this.stepPhysics(1 / 60);
    const stomped = !enemy.alive && this.player.vy > 8;
    const fp = this.course.flagpole;
    this.player.x = fp.x;
    this.player.z = fp.z;
    this.player.y = fp.y + 5;
    this.stepPhysics(1 / 60);
    const flagCleared = this.phase === 'clearing';
    results.enemy_stomp_and_flagpole = { pass: stomped && flagCleared, detail: `stomped=${stomped}, flagCleared=${flagCleared}` };

    // Restore clean state
    this._loadCourse(prevIdx, true);
    this.phase = prevPhase;
    return results;
  }

  _exposeDebug() {
    window.__skycapDash = {
      app: this,
      runSelfTests: () => this.runSelfTests(),
    };
  }
}

const boot = () => {
  if (window.__skycapDashBooted) return;
  window.__skycapDashBooted = true;
  new SkycapDashApp();
};

if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
