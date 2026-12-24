/**
 * Beacon Run — Ancient Great Wall Temple-Run-Inspired 3D Endless Runner
 */

import * as THREE from '../vendor/three.module.min.js';
import {
  DIRS,
  LANE_POSITIONS,
  WALL_WIDTH,
  buildWallSegment,
  localToWorld,
  turnLeftDir,
  turnRightDir,
} from './wall.js';
import { BeaconAudio } from './audio.js';
import { loadRealisticAssetBundle } from './assets.js';
import {
  createMountainRing,
  createPursuerPack,
  createRealisticTigerPursuers,
  createRealisticWarriorRunner,
  createScoutMesh,
  createWallTextures,
  makeSunsetSkyTexture,
} from './models.js';
import {
  AVATARS,
  CosmosCloudClient,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  getAvatarMeta,
  validatePassword,
  validateUsername,
} from '../../../shared/supabase.js';

const LOCAL_SAVE_KEY = 'beacon_run_save_v1';
const GAME_ID = 'beacon-run';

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

function shortestAngleDiff(from, to) {
  const twoPi = Math.PI * 2;
  let d = ((to - from) % twoPi + twoPi) % twoPi;
  if (d > Math.PI) d -= twoPi;
  return d;
}

function loadLocalSave() {
  try {
    const raw = window.localStorage?.getItem(LOCAL_SAVE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      const bestScore = Number(p.bestScore) || 0;
      const bestDistance = Number(p.bestDistance) || 0;
      const totalCoins = Number(p.totalCoins) || 0;
      const history = Array.isArray(p.history)
        ? p.history
            .filter((r) => r && Number.isFinite(Number(r.score)))
            .slice(0, 10)
        : [];
      return { bestScore, bestDistance, totalCoins, history };
    }
  } catch (_) {}
  return { bestScore: 0, bestDistance: 0, totalCoins: 0, history: [] };
}

class BeaconRunApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.audio = new BeaconAudio();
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
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = makeSunsetSkyTexture();
    this.scene.fog = new THREE.Fog('#c87e5a', 42, 155);

    this.camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.1, 240);

    // Golden-hour sunset lighting with real-time directional shadows
    this.hemiLight = new THREE.HemisphereLight('#ffebd1', '#38304a', 1.05);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight('#ffd08a', 1.65);
    this.sunLight.position.set(22, 32, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    this.sunLight.shadow.camera.left = -24;
    this.sunLight.shadow.camera.right = 24;
    this.sunLight.shadow.camera.top = 24;
    this.sunLight.shadow.camera.bottom = -24;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight('#ff8f5c', 0.55);
    this.rimLight.position.set(-18, 12, -24);
    this.scene.add(this.rimLight);

    this.texPack = createWallTextures();
    this.realAssets = null;
    this.realAssetsReady = false;
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    // Distant craggy displaced mountain ranges centered around player
    this.mountains = createMountainRing();
    this.scene.add(this.mountains);

    // Floating sunset atmospheric ember/dust motes
    const moteCount = 90;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i += 1) {
      motePos[i * 3] = (Math.random() - 0.5) * 32;
      motePos[i * 3 + 1] = Math.random() * 12;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 32;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    this.motes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({ color: '#ffd89b', size: 2.2, transparent: true, opacity: 0.65, sizeAttenuation: false }),
    );
    this.scene.add(this.motes);

    // Sculpted Scout runner & pursuing Bronze Guardian Lions
    this.scout = createScoutMesh(this.texPack);
    this.scene.add(this.scout.root);
    this.pursuers = createPursuerPack();
    this.scene.add(this.pursuers.pack);

    // Core runtime state
    this.phase = 'title'; // title | running | gameover
    this.time = 0;
    this.distance = 0;
    this.score = 0;
    this.coins = 0;
    this.coinStreak = 0;
    this.turnsCleared = 0;

    // Power-ups & Pursuer tension
    this.magnetTimer = 0;
    this.hasShield = false;
    this.dashTimer = 0;
    this.stumbleTimer = 0; // > 0 means Bronze Beasts are right behind your heels!
    this.shakeTimer = 0;

    // Runner kinematics along active Great Wall segment
    this.segments = [];
    this.activeSeg = null;
    this.segIndexCounter = 0;
    this.runner = {
      segDist: 4,
      laneIndex: 1, // 0, 1, 2
      laneX: 0,
      y: 0,
      vy: 0,
      onGround: true,
      slideTimer: 0,
      speed: 20,
      queuedTurn: null, // 'left' | 'right' | null
      queuedTurnAge: 0,
      camYaw: 0,
    };

    this.particles = [];
    this.touchStart = null;
    this.authMode = 'login';
    this.selectedAvatar = 'spire';

    this._cacheDom();
    this._bindEvents();
    this._resetRun(false);
    this._loadRealisticAssets();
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
    this.elTurnBanner = document.getElementById('turn-banner');
    this.elDangerBanner = document.getElementById('danger-banner');
    this.elEnd = document.getElementById('end-overlay');
    this.elAuthModal = document.getElementById('auth-overlay');
    this.elLbModal = document.getElementById('lb-overlay');

    this.elHudScore = document.getElementById('hud-score');
    this.elHudDist = document.getElementById('hud-dist');
    this.elHudCoins = document.getElementById('hud-coins');
    this.elHudPower = document.getElementById('hud-power');
    this.elHitFlash = document.getElementById('hit-flash');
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
      if (this.phase !== 'running') return;

      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        this._handleHorizontalInput('left');
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        this._handleHorizontalInput('right');
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
        e.preventDefault();
        this._tryJump();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        this._trySlide();
      }
    });

    // Native Temple Run swipe gestures on touch/mouse drag!
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.phase !== 'running') return;
      this.audio.unlock();
      this.touchStart = { x: e.clientX, y: e.clientY };
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.touchStart || this.phase !== 'running') return;
      const dx = e.clientX - this.touchStart.x;
      const dy = e.clientY - this.touchStart.y;
      if (Math.hypot(dx, dy) < 28) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        this._handleHorizontalInput(dx < 0 ? 'left' : 'right');
      } else if (dy < 0) {
        this._tryJump();
      } else {
        this._trySlide();
      }
      this.touchStart = null;
    });

    window.addEventListener('pointerup', () => { this.touchStart = null; });

    document.getElementById('btn-start')?.addEventListener('click', () => {
      this.audio.unlock();
      this.startRun();
    });

    document.getElementById('btn-hud-restart')?.addEventListener('click', () => this.startRun());
    document.getElementById('btn-hud-home')?.addEventListener('click', () => {
      this.phase = 'title';
      this.elTitle?.classList.remove('hidden');
      this.elHud?.classList.add('hidden');
      this.elTurnBanner?.classList.add('hidden');
      this.elDangerBanner?.classList.add('hidden');
      this.elEnd?.classList.add('hidden');
      this._renderEntryUi();
    });
    document.getElementById('btn-hud-mute')?.addEventListener('click', (e) => {
      const m = this.audio.toggleMute();
      e.currentTarget.textContent = m ? '🔇' : '🔊';
    });

    document.getElementById('btn-end-retry')?.addEventListener('click', () => this.startRun());
    document.getElementById('btn-end-home')?.addEventListener('click', () => {
      this.phase = 'title';
      this.elEnd?.classList.add('hidden');
      this.elTitle?.classList.remove('hidden');
      this.elHud?.classList.add('hidden');
      this._renderEntryUi();
    });

    // Auth & Leaderboard
    this.elBtnEntryAuth?.addEventListener('click', () => this._openAuthModal());
    document.getElementById('btn-entry-lb')?.addEventListener('click', () => this._openLbModal());
    document.getElementById('btn-end-lb')?.addEventListener('click', () => this._openLbModal());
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

  async _loadRealisticAssets() {
    try {
      const bundle = await loadRealisticAssetBundle(this.renderer);
      this.realAssets = bundle;

      if (bundle.sunsetSky) {
        this.scene.background = bundle.sunsetSky;
        if (this.scene.backgroundRotation) {
          this.scene.backgroundRotation.y = Math.PI * 0.72;
        }
      }
      if (bundle.envMap) {
        this.scene.environment = bundle.envMap;
        this.hemiLight.intensity = 0.72;
        this.sunLight.intensity = 2.05;
        this.renderer.toneMappingExposure = 1.28;
      }
      this.scene.fog = new THREE.Fog('#c88a64', 58, 210);

      // Upgrade mountain ranges with real Poly Haven photogrammetry cliff rock PBR!
      if (this.mountains) this.scene.remove(this.mountains);
      this.mountains = createMountainRing(bundle);
      this.scene.add(this.mountains);

      // Upgrade runner to rigged high-detail Ancient Chinese Terracotta Warrior!
      if (bundle.models.warrior) {
        this.scene.remove(this.scout.root);
        this.scout = createRealisticWarriorRunner(bundle);
        this.scene.add(this.scout.root);
      }

      // Upgrade pursuers to high-detail realistic Bengal Tigers!
      if (bundle.models.tiger) {
        this.scene.remove(this.pursuers.pack);
        this.pursuers = createRealisticTigerPursuers(bundle);
        this.scene.add(this.pursuers.pack);
      }

      // Rebuild active title wall immediately so PBR stone, paving, pines, lanterns & gate tower appear
      if (this.phase === 'title') {
        this._resetRun(false);
      } else {
        this._updateVisuals(0.016, true);
      }
    } catch (err) {
      console.warn('Realistic asset bundle fallback:', err);
    } finally {
      this.realAssetsReady = true;
    }
  }

  _disposeSegment(seg) {
    this.worldGroup.remove(seg.group);
    seg.group.traverse?.((c) => {
      if (c.geometry && !c.geometry.userData?.shared) c.geometry.dispose?.();
      if (Array.isArray(c.material)) {
        c.material.forEach((m) => { if (m && !m.userData?.shared) m.dispose?.(); });
      } else if (c.material && !c.material.userData?.shared) {
        c.material.dispose?.();
      }
    });
  }

  _clearWorld() {
    for (const seg of this.segments) this._disposeSegment(seg);
    this.segments = [];
    for (const p of this.particles) {
      this.worldGroup.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
    }
    this.particles = [];
  }

  _resetRun(startActive = false) {
    this._clearWorld();
    this.segIndexCounter = 0;

    const first = buildWallSegment({
      origin: { x: 0, z: 0 },
      dir: 0,
      index: this.segIndexCounter++,
      texPack: this.texPack,
      realAssets: this.realAssets,
    });
    this.worldGroup.add(first.group);
    this.segments.push(first);
    this.activeSeg = first;

    this.distance = 0;
    this.score = 0;
    this.coins = 0;
    this.coinStreak = 0;
    this.turnsCleared = 0;
    this.magnetTimer = 0;
    this.hasShield = false;
    this.dashTimer = 0;
    this.stumbleTimer = 2.8; // Iconic Temple Run intro: beasts start close behind you, then fall back!
    this.shakeTimer = 0;

    this.runner = {
      segDist: 5,
      laneIndex: 1,
      laneX: 0,
      y: 0,
      vy: 0,
      onGround: true,
      slideTimer: 0,
      speed: 20,
      queuedTurn: null,
      queuedTurnAge: 0,
      camYaw: DIRS[0].yaw,
    };

    this.phase = startActive ? 'running' : 'title';
    this._updateVisuals(0.016, true);
    this._syncHud();
  }

  startRun() {
    this._resetRun(true);
    this.elTitle?.classList.add('hidden');
    this.elEnd?.classList.add('hidden');
    this.elHud?.classList.remove('hidden');
    this.showToast('Escape the Bronze Beasts! Turn at the Watchtowers!');
  }

  _handleHorizontalInput(dirWord) {
    const seg = this.activeSeg;
    if (!seg) return;

    // Inside the Watchtower 90° Turn Zone? Execute turn immediately (or buffer it!)
    const distToTower = seg.length - this.runner.segDist;
    if (distToTower <= 9.5) {
      this.runner.queuedTurn = dirWord;
      this.runner.queuedTurnAge = 0.55;
      if (distToTower <= 2.4) {
        this._attemptExecuteTurn(dirWord);
      }
      return;
    }

    // Normal 3-lane weave on straight Great Wall
    const delta = dirWord === 'left' ? -1 : 1;
    const next = this.runner.laneIndex + delta;
    if (next < 0 || next > 2) {
      // Grazed the stone battlement parapet -> minor stumble!
      this._triggerStumble('Grazed wall battlement!');
      return;
    }
    this.runner.laneIndex = next;
    this.audio.playLane();
  }

  _tryJump() {
    if (this.runner.onGround) {
      this.runner.vy = 14.8;
      this.runner.onGround = false;
      this.runner.slideTimer = 0;
      this.audio.playJump();
    }
  }

  _trySlide() {
    this.runner.slideTimer = 0.68;
    if (!this.runner.onGround && this.runner.vy > -12) {
      this.runner.vy = -18; // Fast slam-down into slide!
    }
    this.audio.playSlide();
  }

  _attemptExecuteTurn(dirWord) {
    const seg = this.activeSeg;
    if (!seg) return false;
    const valid = (dirWord === 'left' && seg.openLeft) || (dirWord === 'right' && seg.openRight);
    if (!valid) {
      this._handleCrash('Turned into Watchtower wall!');
      return false;
    }

    const nextDir = dirWord === 'left' ? turnLeftDir(seg.dir) : turnRightDir(seg.dir);
    const nd = DIRS[nextDir];
    const nextOrigin = {
      x: seg.turnCenter.x + nd.fx * (WALL_WIDTH / 2),
      z: seg.turnCenter.z + nd.fz * (WALL_WIDTH / 2),
    };

    const nextSeg = buildWallSegment({
      origin: nextOrigin,
      dir: nextDir,
      index: this.segIndexCounter++,
      texPack: this.texPack,
      realAssets: this.realAssets,
    });
    this.worldGroup.add(nextSeg.group);
    this.segments.push(nextSeg);

    // Keep previous segment briefly behind camera so the corner remains visible during camera whip
    while (this.segments.length > 3) {
      const oldest = this.segments.shift();
      this._disposeSegment(oldest);
    }

    this.activeSeg = nextSeg;
    this.runner.segDist = 0.8;
    this.runner.laneIndex = 1;
    this.runner.laneX = 0;
    this.runner.queuedTurn = null;
    this.turnsCleared += 1;
    this.score += 150;
    this.audio.playTurn();
    const wp = localToWorld(nextSeg, 0.8, 0, 1.2);
    this._spawnBurst(wp.x, wp.y, wp.z, '#ffd426', 8);
    return true;
  }

  _spawnBurst(x, y, z, colorHex, count = 10) {
    for (let i = 0; i < count; i += 1) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.22, 0.22),
        new THREE.MeshBasicMaterial({ color: colorHex }),
      );
      m.position.set(x, y, z);
      this.worldGroup.add(m);
      const a = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 6;
      this.particles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 2.5 + Math.random() * 5.5,
        vz: Math.sin(a) * spd,
        life: 0.45 + Math.random() * 0.2,
      });
    }
  }

  _triggerStumble(reason) {
    if (this.dashTimer > 0) return;
    if (this.hasShield) {
      this.hasShield = false;
      this.audio.playShieldBreak();
      this.showToast('🛡️ Jade Shield protected you!');
      return;
    }
    this.shakeTimer = 0.3;
    this.audio.playStumble();
    this.elHitFlash?.classList.add('show');
    setTimeout(() => this.elHitFlash?.classList.remove('show'), 220);

    // Iconic Temple Run rule: stumble twice while beasts are on your heels -> caught!
    if (this.stumbleTimer > 0.4) {
      this._triggerGameOver('Caught by the Bronze Beasts!');
      return;
    }
    this.stumbleTimer = 6.2;
    this.runner.speed = Math.max(17, this.runner.speed * 0.84);
    this.showToast(`⚠ ${reason} Beasts are right behind you!`);
  }

  _handleCrash(reason) {
    if (this.dashTimer > 0) return;
    if (this.hasShield) {
      this.hasShield = false;
      this.audio.playShieldBreak();
      this.shakeTimer = 0.22;
      this.showToast('🛡️ Jade Shield shattered — keep running!');
      return;
    }
    this._triggerGameOver(reason);
  }

  _triggerGameOver(reason) {
    if (this.phase === 'gameover') return;
    this.phase = 'gameover';
    this.audio.playGameOver();
    this.elTurnBanner?.classList.add('hidden');
    this.elDangerBanner?.classList.add('hidden');

    const finalDist = Math.round(this.distance);
    const finalScore = Math.round(this.score);
    this.save.bestScore = Math.max(this.save.bestScore, finalScore);
    this.save.bestDistance = Math.max(this.save.bestDistance, finalDist);
    this.save.totalCoins += this.coins;
    if (finalScore > 0 || finalDist > 0) {
      const entry = {
        name: this.cloud.isSignedIn() ? this.cloud.profile.username : 'Border Scout',
        avatarId: this.cloud.profile?.avatar_id || this.selectedAvatar || 'spire',
        score: finalScore,
        distance: finalDist,
        coins: this.coins,
        turns: this.turnsCleared,
        at: Date.now(),
      };
      const list = Array.isArray(this.save.history) ? [...this.save.history, entry] : [entry];
      list.sort((a, b) => (b.score - a.score) || (b.distance - a.distance));
      this.save.history = list.slice(0, 10);
    }
    try {
      window.localStorage?.setItem(LOCAL_SAVE_KEY, JSON.stringify(this.save));
    } catch (_) {}

    this._uploadScore();

    document.getElementById('end-reason').textContent = reason;
    document.getElementById('end-stats').textContent =
      `Score ${Math.round(this.score).toLocaleString()} · Distance ${finalDist}m · Brass Coins ${this.coins} · Watchtowers ${this.turnsCleared}`;
    this.elEnd?.classList.remove('hidden');
    this._syncHud();
  }

  stepSim(dt) {
    this.time += dt;

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.life <= 0) {
        this.worldGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }

    // Spin coins & power-ups on active segment
    if (this.activeSeg) {
      for (const c of this.activeSeg.coins) {
        if (!c.collected && c.mesh) c.mesh.rotation.y = this.time * 3.4 + c.localDist;
      }
      for (const pk of this.activeSeg.powerUps) {
        if (!pk.collected && pk.mesh) {
          pk.mesh.rotation.y = this.time * 2.5;
          pk.mesh.rotation.x = this.time * 1.4;
        }
      }
    }

    // Scenic idle run preview on Title screen
    if (this.phase === 'title') {
      this.runner.segDist = 5 + ((this.time * 10) % 28);
      this.runner.laneX = Math.sin(this.time * 1.2) * 1.2;
      this._updateVisuals(dt, false);
      return;
    }

    if (this.phase !== 'running') return;

    const seg = this.activeSeg;
    if (!seg) return;

    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.runner.slideTimer > 0) this.runner.slideTimer = Math.max(0, this.runner.slideTimer - dt);
    if (this.runner.queuedTurnAge > 0) {
      this.runner.queuedTurnAge = Math.max(0, this.runner.queuedTurnAge - dt);
      if (this.runner.queuedTurnAge === 0) this.runner.queuedTurn = null;
    }

    // Progressive Great Wall sprint speed (20 m/s -> up to 34 m/s!)
    const targetSpeed = this.dashTimer > 0 ? 44 : Math.min(34, 20 + this.distance * 0.011);
    this.runner.speed += (targetSpeed - this.runner.speed) * Math.min(1, dt * 3.2);

    const stepDist = this.runner.speed * dt;
    this.runner.segDist += stepDist;
    this.distance += stepDist;
    this.score += stepDist * (this.dashTimer > 0 ? 4 : 2);

    // Smooth lateral lane interpolation
    const targetLaneX = LANE_POSITIONS[this.runner.laneIndex];
    this.runner.laneX += (targetLaneX - this.runner.laneX) * Math.min(1, dt * 18);

    // Jump & gravity
    const overGap = seg.obstacles.some(
      (o) => o.kind === 'gap' && Math.abs(this.runner.segDist - o.localDist) < o.gapHalf - 0.3,
    );
    this.runner.vy -= 38 * dt;
    this.runner.y += this.runner.vy * dt;
    if (!overGap && this.runner.y <= 0) {
      this.runner.y = 0;
      this.runner.vy = 0;
      this.runner.onGround = true;
    } else if (overGap && this.dashTimer > 0 && this.runner.y <= 0) {
      // Flame Dash glides right over gaps!
      this.runner.y = 0.2;
      this.runner.vy = 0;
      this.runner.onGround = true;
    } else {
      this.runner.onGround = false;
    }

    if (this.runner.y < -3.6) {
      this._triggerGameOver('Plunged through a Great Wall breach!');
      return;
    }

    // Watchtower 90° Turn Prompt & Execution Window
    const distToTurn = seg.length - this.runner.segDist;
    if (this.elTurnBanner) {
      if (distToTurn < 14 && distToTurn > -WALL_WIDTH) {
        this.elTurnBanner.classList.remove('hidden');
        this.elTurnBanner.textContent =
          seg.turnType === 'left'
            ? '◀ TURN LEFT [A / ←]'
            : seg.turnType === 'right'
              ? 'TURN RIGHT [D / →] ▶'
              : '◀ TURN LEFT OR RIGHT ▶';
      } else {
        this.elTurnBanner.classList.add('hidden');
      }
    }

    // Execute queued turn right as runner enters Watchtower deck
    if (this.runner.segDist >= seg.length + 0.6) {
      if (this.dashTimer > 0) {
        this._attemptExecuteTurn(seg.openRight ? 'right' : 'left');
        return;
      }
      if (this.runner.queuedTurn) {
        this._attemptExecuteTurn(this.runner.queuedTurn);
        return;
      }
      if (this.runner.segDist >= seg.length + WALL_WIDTH - 0.65) {
        if (this.hasShield) {
          this.hasShield = false;
          this.audio.playShieldBreak();
          this.showToast('🛡️ Jade Shield auto-turned at Watchtower!');
          this._attemptExecuteTurn(seg.openRight ? 'right' : 'left');
          return;
        }
        this._triggerGameOver('Missed the 90° Watchtower turn!');
        return;
      }
    }

    // Collect Coins (with optional Magnet pull!)
    for (const c of seg.coins) {
      if (c.collected) continue;
      const cLaneX = LANE_POSITIONS[c.lane];
      const dDist = Math.abs(this.runner.segDist - c.localDist);
      const dLane = Math.abs(this.runner.laneX - cLaneX);
      const dY = Math.abs(this.runner.y + 0.9 - c.y);

      if (this.magnetTimer > 0 && dDist < 7.5 && c.mesh) {
        c.mesh.position.x += (this.runner.laneX - c.mesh.position.x) * Math.min(1, dt * 16);
        c.mesh.position.y += (this.runner.y + 1.0 - c.mesh.position.y) * Math.min(1, dt * 16);
        c.mesh.position.z += (-this.runner.segDist - c.mesh.position.z) * Math.min(1, dt * 16);
        if (dDist < 2.2) {
          c.collected = true;
          c.mesh.visible = false;
          this.coins += 1;
          this.coinStreak += 1;
          this.score += 35;
          this.audio.playCoin(this.coinStreak);
        }
      } else if (dDist < 1.35 && dLane < 1.05 && dY < 1.35) {
        c.collected = true;
        if (c.mesh) c.mesh.visible = false;
        this.coins += 1;
        this.coinStreak += 1;
        this.score += 35;
        this.audio.playCoin(this.coinStreak);
      }
    }

    // Collect Power-Ups
    for (const pk of seg.powerUps) {
      if (pk.collected) continue;
      if (Math.abs(this.runner.segDist - pk.localDist) < 1.6 && Math.abs(this.runner.laneX - LANE_POSITIONS[pk.lane]) < 1.25) {
        pk.collected = true;
        if (pk.mesh) pk.mesh.visible = false;
        this.score += 250;
        this.audio.playPowerUp();
        if (pk.kind === 'magnet') {
          this.magnetTimer = 9.0;
          this.showToast('🧲 JADE MAGNET! Pulling all brass coins!');
        } else if (pk.kind === 'shield') {
          this.hasShield = true;
          this.showToast('🛡️ JADE SHIELD ACTIVE!');
        } else if (pk.kind === 'dash') {
          this.dashTimer = 4.2;
          this.stumbleTimer = 0;
          this.showToast('🔥 DRAGON FLAME DASH! Invincible auto-turn!');
        }
      }
    }

    // Obstacle Collision Checks
    for (const obs of seg.obstacles) {
      if (obs.hit || obs.kind === 'gap') continue;
      if (Math.abs(this.runner.segDist - obs.localDist) < 0.85) {
        if (obs.kind === 'low_jump') {
          if (this.runner.y < 0.95) {
            obs.hit = true;
            if (this.dashTimer > 0) {
              if (obs.mesh) obs.mesh.visible = false;
              this.score += 100;
            } else {
              this._triggerStumble('Tripped over fiery palisade!');
            }
          }
        } else if (obs.kind === 'high_slide') {
          if (this.runner.slideTimer <= 0) {
            obs.hit = true;
            if (this.dashTimer > 0) {
              if (obs.mesh) obs.mesh.visible = false;
              this.score += 100;
            } else {
              this._handleCrash('Smacked into low Watchtower beam!');
            }
          }
        } else if (obs.kind === 'pillar') {
          if (Math.abs(this.runner.laneX - LANE_POSITIONS[obs.lane]) < 1.15) {
            obs.hit = true;
            if (this.dashTimer > 0) {
              if (obs.mesh) obs.mesh.visible = false;
              this.score += 100;
            } else {
              this._handleCrash('Crashed into stone tower pillar!');
            }
          }
        }
      }
    }

    if (this.elDangerBanner) {
      this.elDangerBanner.classList.toggle('hidden', this.stumbleTimer <= 0 || this.phase !== 'running');
    }

    this._updateVisuals(dt, false);
    this._syncHud();
  }

  _updateVisuals(dt, instant) {
    const seg = this.activeSeg;
    if (!seg) return;
    const d = DIRS[seg.dir];
    const wp = localToWorld(seg, this.runner.segDist, this.runner.laneX, this.runner.y);

    // Position Scout Runner
    this.scout.root.position.set(wp.x, wp.y, wp.z);
    this.scout.root.rotation.y = d.yaw;

    const sliding = this.runner.slideTimer > 0;
    if (this.scout.isGlb) {
      if (this.scout.mixer) {
        const animRate = this.dashTimer > 0 ? 1.85 : this.phase === 'title' ? 1.0 : 1.35;
        this.scout.mixer.update(dt * animRate);
      }
      if (sliding) {
        this.scout.pivot.rotation.x = -1.1;
        this.scout.pivot.position.y = -0.32;
      } else {
        this.scout.pivot.rotation.x = 0.08;
        this.scout.pivot.position.y = 0;
      }
    } else {
      const stride = Math.sin(this.time * 15);
      if (sliding) {
        this.scout.pivot.rotation.x = -1.05;
        this.scout.pivot.position.y = -0.25;
        this.scout.legL.rotation.x = 0.2;
        this.scout.legR.rotation.x = -0.2;
      } else {
        this.scout.pivot.rotation.x = 0.14;
        this.scout.pivot.position.y = this.runner.onGround ? Math.abs(Math.sin(this.time * 15)) * 0.14 : 0.08;
        this.scout.legL.rotation.x = stride * 0.85;
        this.scout.legR.rotation.x = -stride * 0.85;
        this.scout.armL.rotation.x = -stride * 0.85;
        this.scout.armR.rotation.x = stride * 0.85;
      }
      if (this.scout.capeSegs) {
        this.scout.capeSegs.forEach((seg, idx) => {
          seg.rotation.x = (idx === 0 ? 0.34 : 0.08) + Math.sin(this.time * 16 - idx * 0.9) * (0.12 + idx * 0.04);
        });
      } else if (this.scout.cape) {
        this.scout.cape.rotation.x = 0.3 + Math.sin(this.time * 22) * 0.14;
      }
    }
    this.scout.shieldMesh.visible = this.hasShield;
    this.scout.flameMesh.visible = this.dashTimer > 0;
    this.scout.shadow.position.y = Math.max(-wp.y + 0.04, 0.04);

    // Pursuing Realistic Bengal Tigers (or fallback Sculpted Bronze Lions)
    const chaseLag = this.stumbleTimer > 0 ? 2.65 : 8.2;
    const beastPos = localToWorld(seg, this.runner.segDist - chaseLag, this.runner.laneX * 0.55, 0);
    this.pursuers.pack.position.set(beastPos.x, 0, beastPos.z);
    this.pursuers.pack.rotation.y = d.yaw;
    this.pursuers.pack.visible = this.stumbleTimer > 0 || this.phase === 'title';
    for (const b of this.pursuers.beasts) {
      const gallop = Math.sin(this.time * 14 + b.phase);
      b.group.position.y = Math.abs(gallop) * 0.28;
      b.group.rotation.x = gallop * 0.12;
      if (b.legs) {
        for (const l of b.legs) {
          l.leg.rotation.x = (l.isFront ? 1 : -1) * gallop * 0.65;
        }
      }
    }

    // Track real-time sun shadow frustum, distant mountains & sunset dust motes around runner
    this.mountains.position.set(wp.x, 0, wp.z);
    this.motes.position.set(wp.x, 0, wp.z);
    this.sunLight.position.set(wp.x + 18, 28, wp.z + 14);
    this.sunLight.target.position.set(wp.x, 0, wp.z - 6);
    this.sunLight.target.updateMatrixWorld();

    // Smooth 90° camera whip behind Scout
    if (instant) {
      this.runner.camYaw = d.yaw;
    } else {
      const diff = shortestAngleDiff(this.runner.camYaw, d.yaw);
      this.runner.camYaw += diff * Math.min(1, dt * 11);
    }

    const fwdX = -Math.sin(this.runner.camYaw);
    const fwdZ = -Math.cos(this.runner.camYaw);
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 0.45 : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 0.35 : 0;

    if (this.phase === 'title') {
      this.camera.position.set(wp.x - fwdX * 7.2 + 2.4, wp.y + 4.4, wp.z - fwdZ * 7.2);
      this.camera.lookAt(wp.x + fwdX * 14, wp.y + 1.8, wp.z + fwdZ * 14);
    } else {
      this.camera.position.set(
        wp.x - fwdX * 6.4 + shakeX,
        wp.y + 4.15 + shakeY,
        wp.z - fwdZ * 6.4,
      );
      this.camera.lookAt(wp.x + fwdX * 16, wp.y + 1.45, wp.z + fwdZ * 16);
    }

    const targetFov = this.dashTimer > 0 ? 84 : this.stumbleTimer > 0 ? 64 : 70;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 7);
      this.camera.updateProjectionMatrix();
    }
  }

  _syncHud() {
    if (this.elHudScore) this.elHudScore.textContent = Math.round(this.score).toLocaleString();
    if (this.elHudDist) this.elHudDist.textContent = `${Math.round(this.distance)}m`;
    if (this.elHudCoins) this.elHudCoins.textContent = String(this.coins);
    if (this.elHudPower) {
      const tags = [];
      if (this.dashTimer > 0) tags.push(`🔥 DASH ${Math.ceil(this.dashTimer)}s`);
      if (this.magnetTimer > 0) tags.push(`🧲 ${Math.ceil(this.magnetTimer)}s`);
      if (this.hasShield) tags.push('🛡️ SHIELD');
      this.elHudPower.textContent = tags.length ? tags.join(' · ') : '🏯 GREAT WALL';
    }
  }

  _renderEntryUi() {
    if (this.elEntryStats) {
      this.elEntryStats.textContent = `BEST ${this.save.bestScore.toLocaleString()} · FARTHEST ${this.save.bestDistance}m · COINS ${this.save.totalCoins}`;
    }
    const signed = this.cloud.isSignedIn();
    const av = getAvatarMeta(this.cloud.profile?.avatar_id || 'spire');
    if (this.elEntryAvatar) this.elEntryAvatar.textContent = av.glyph;
    if (this.elEntryName) this.elEntryName.textContent = signed ? this.cloud.profile.username : 'Border Scout';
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
          p_score: Math.round(this.score),
          p_stage: Math.max(1, this.turnsCleared + 1),
          p_cleared: this.turnsCleared >= 3,
          p_clear_time_ms: Math.max(1000, Math.round(this.distance * 40)),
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
        `Best Score: ${this.save.bestScore.toLocaleString()} · Farthest Run: ${this.save.bestDistance}m`;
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

  _renderLocalLeaderboard() {
    const entries = Array.isArray(this.save.history) && this.save.history.length
      ? this.save.history
      : this.save.bestScore > 0 || this.save.bestDistance > 0
        ? [{
            name: this.cloud.isSignedIn() ? this.cloud.profile.username : 'Border Scout',
            avatarId: this.cloud.profile?.avatar_id || this.selectedAvatar || 'spire',
            score: this.save.bestScore,
            distance: this.save.bestDistance,
            turns: 0,
          }]
        : [];

    if (!entries.length) {
      return `<div class="lb-empty">
        No Great Wall runs recorded yet.<br />
        Sprint the Wall to claim <strong>#1</strong> on the Hall of Fame!
      </div>`;
    }

    return `<table class="lb-table">
      <thead><tr><th>Rank</th><th>Scout</th><th>Score</th><th>Distance</th><th>Turns</th></tr></thead>
      <tbody>${entries.map((r, idx) => {
        const av = getAvatarMeta(r.avatarId);
        return `<tr class="${idx === 0 ? 'is-self' : ''}">
          <td>#${idx + 1}</td>
          <td>${av.glyph} ${escapeHtml(r.name)}</td>
          <td><strong>${Number(r.score).toLocaleString()}</strong></td>
          <td>${Number(r.distance || 0)}m</td>
          <td>${Number(r.turns || 0)}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>
    <div class="lb-empty" style="padding:10px 4px 0;font-size:12px;">
      Personal Hall of Fame · Best: <strong>${this.save.bestScore.toLocaleString()}</strong> · Farthest: <strong>${this.save.bestDistance}m</strong> · Coins: <strong>${this.save.totalCoins}</strong>
    </div>`;
  }

  async _openLbModal() {
    this.elLbModal?.classList.remove('hidden');
    if (!this.elLbContent) return;
    this.elLbContent.innerHTML = '<div class="lb-empty">Loading Great Wall ranks...</div>';
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/game_leaderboard?game_id=eq.${GAME_ID}&order=rank.asc&limit=20`,
        { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } },
      );
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length) {
          const myUid = this.cloud.getUserId();
          this.elLbContent.innerHTML = `<table class="lb-table">
            <thead><tr><th>Rank</th><th>Scout</th><th>Best Score</th><th>Turns</th></tr></thead>
            <tbody>${rows.map((r) => {
              const av = getAvatarMeta(r.avatar_id);
              const self = myUid && r.user_id === myUid;
              return `<tr class="${self ? 'is-self' : ''}"><td>#${r.rank}</td><td>${av.glyph} ${escapeHtml(r.username)}</td><td><strong>${Number(r.best_score).toLocaleString()}</strong></td><td>${r.clears}</td></tr>`;
            }).join('')}</tbody>
          </table>`;
          return;
        }
      }
      this.elLbContent.innerHTML = this._renderLocalLeaderboard();
    } catch (_) {
      this.elLbContent.innerHTML = this._renderLocalLeaderboard();
    }
  }

  showToast(text) {
    if (!this.elToast) return;
    this.elToast.textContent = text;
    this.elToast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.elToast.classList.remove('show'), 2200);
  }

  _loop() {
    const tick = (now) => {
      const dt = clamp((now - this._lastNow) / 1000, 0.001, 0.05);
      this._lastNow = now;
      this.stepSim(dt);
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  runSelfTests() {
    const results = {};
    const prevPhase = this.phase;

    // 1. Great Wall segment generator builds valid obstacles, coins, and Watchtower corner
    this._resetRun(true);
    const seg0 = this.activeSeg;
    const genOk = Boolean(seg0 && seg0.length >= 48 && seg0.obstacles.length >= 2 && seg0.coins.length >= 3);
    results.wall_segment_generation = {
      pass: genOk,
      detail: `len=${seg0.length}, obs=${seg0.obstacles.length}, coins=${seg0.coins.length}`,
    };

    // 2. 3-lane weave, jump & slide
    this._handleHorizontalInput('right');
    this._tryJump();
    for (let i = 0; i < 12; i += 1) this.stepSim(1 / 60);
    const moveOk = this.runner.laneIndex === 2 && this.runner.y > 0.5;
    this._trySlide();
    const slideOk = this.runner.slideTimer > 0.5;
    results.lane_jump_and_slide = {
      pass: moveOk && slideOk,
      detail: `lane=${this.runner.laneIndex}, y=${this.runner.y.toFixed(2)}, slide=${slideOk}`,
    };

    // 3. 90° Watchtower turn changes heading cleanly
    const dirBefore = this.activeSeg.dir;
    this.runner.segDist = this.activeSeg.length - 1;
    const turned = this._attemptExecuteTurn('right');
    const dirAfter = this.activeSeg.dir;
    results.watchtower_90deg_turn = {
      pass: turned && dirAfter === turnRightDir(dirBefore) && this.turnsCleared === 1,
      detail: `dir ${dirBefore} -> ${dirAfter}, turns=${this.turnsCleared}`,
    };

    // 4. Stumble -> second stumble triggers Pursuer capture
    this.stumbleTimer = 0;
    this.hasShield = false;
    this._triggerStumble('Test stumble 1');
    const beastsClose = this.stumbleTimer > 4 && this.phase === 'running';
    this._triggerStumble('Test stumble 2');
    const caught = this.phase === 'gameover';
    results.stumble_pursuer_and_capture = {
      pass: beastsClose && caught,
      detail: `beastsClose=${beastsClose}, caught=${caught}`,
    };

    // Restore clean title state
    this._resetRun(false);
    this.phase = prevPhase;
    this.elEnd?.classList.add('hidden');
    return results;
  }

  _exposeDebug() {
    window.__beaconRun = {
      app: this,
      runSelfTests: () => this.runSelfTests(),
    };
  }
}

const boot = () => {
  if (window.__beaconRunBooted) return;
  window.__beaconRunBooted = true;
  new BeaconRunApp();
};

if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
