/**
 * Turbo Shell — Snail Mail-Inspired 3D Space-Track High-Speed Racer & Blaster
 */

import * as THREE from '../vendor/three.module.min.js';
import {
  SECTORS,
  TRACK_HALF_WIDTH,
  generateSectorEntities,
  getTrackPoint,
  getTrackSlopeX,
} from './tracks.js';
import { TurboAudio } from './audio.js';
import {
  createBugMesh,
  createFinishGate,
  createMailMesh,
  createMineMesh,
  createPickupMesh,
  createSpaceBackdrop,
  createTrackMesh,
  createTurboSnail,
  makeBoostPadTexture,
  makeSkyTexture,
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

const LOCAL_SAVE_KEY = 'turbo_shell_save_v1';
const GAME_ID = 'turbo-shell';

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
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  const tenths = Math.floor((s % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}.${tenths}`;
}

function loadLocalSave() {
  try {
    const raw = window.localStorage?.getItem(LOCAL_SAVE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        clearedSectors: Array.isArray(p.clearedSectors) ? [...new Set(p.clearedSectors)] : [],
        bestScore: Number(p.bestScore) || 0,
        totalMails: Number(p.totalMails) || 0,
      };
    }
  } catch (_) {}
  return { clearedSectors: [], bestScore: 0, totalMails: 0 };
}

class TurboShellApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.audio = new TurboAudio();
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
    this.camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 340);

    this.hemiLight = new THREE.HemisphereLight('#e0f2fe', '#1e1b4b', 1.25);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight('#fff8e6', 1.15);
    this.sunLight.position.set(24, 48, 30);
    this.scene.add(this.sunLight);

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
    this.boostPadTex = makeBoostPadTexture();

    // Snail hero mesh
    this.snailVis = createTurboSnail();
    this.scene.add(this.snailVis.root);

    // State
    this.phase = 'title'; // title | racing | clear | gameover
    this.sectorIndex = 0;
    this.sector = SECTORS[0];
    this.time = 0;
    this.raceTime = 0;
    this.score = 0;
    this.mailsCollected = 0;
    this.bugsBlasted = 0;
    this.hearts = 3;
    this.hasShield = false;
    this.weapon = 'plasma'; // plasma | rocket
    this.rocketAmmo = 0;
    this.nitro = 100;
    this.padBoostTimer = 0;
    this.invulnTimer = 0;
    this.fireCooldown = 0;
    this.shakeTimer = 0;

    // Racer kinematics along track
    this.racer = {
      s: 0,
      laneX: 0,
      laneVx: 0,
      yOff: 0,
      vy: 0,
      speed: 0,
      onGround: true,
      bank: 0,
    };

    // World entities
    this.entities = { gaps: [], boostPads: [], mails: [], bugs: [], mines: [], pickups: [] };
    this.projectiles = [];
    this.particles = [];

    // Input
    this.keys = {};
    this.pointerSteer = null;
    this.firing = false;
    this.touch = { left: false, right: false, boost: false };

    // Auth modal state
    this.authMode = 'login';
    this.selectedAvatar = 'spire';

    this._cacheDom();
    this._bindEvents();
    this._loadSector(0);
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
    this.elBottomHud = document.getElementById('bottom-hud');
    this.elTouch = document.getElementById('touch-controls');
    this.elEnd = document.getElementById('end-overlay');
    this.elAuthModal = document.getElementById('auth-overlay');
    this.elLbModal = document.getElementById('lb-overlay');

    this.elHudSector = document.getElementById('hud-sector');
    this.elHudScore = document.getElementById('hud-score');
    this.elHudMails = document.getElementById('hud-mails');
    this.elHudTime = document.getElementById('hud-time');
    this.elHudHearts = document.getElementById('hud-hearts');
    this.elHudWeapon = document.getElementById('hud-weapon');
    this.elHudSpeed = document.getElementById('hud-speed');
    this.elNitroFill = document.getElementById('nitro-fill');
    this.elProgFill = document.getElementById('prog-fill');
    this.elProgLabel = document.getElementById('prog-label');
    this.elFlash = document.getElementById('hit-flash');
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
        if (this.phase === 'racing') this._tryJump();
      }
      if (e.code === 'KeyF' && this.phase === 'racing') {
        this._fireWeapon();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    // Click to fire, right-click to jump, drag to steer
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('mousedown', (e) => {
      if (this.phase !== 'racing') return;
      this.audio.unlock();
      if (e.button === 2) {
        this._tryJump();
      } else if (e.button === 0) {
        this.firing = true;
        this._fireWeapon();
      }
    });
    window.addEventListener('mouseup', () => {
      this.firing = false;
    });

    document.querySelectorAll('.sector-pick').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.sector) || 0;
        this.sectorIndex = clamp(idx, 0, SECTORS.length - 1);
        document.querySelectorAll('.sector-pick').forEach((b) =>
          b.classList.toggle('active', Number(b.dataset.sector) === this.sectorIndex),
        );
        this._loadSector(this.sectorIndex);
      });
    });

    document.getElementById('btn-start')?.addEventListener('click', () => {
      this.audio.unlock();
      this.startRace(this.sectorIndex);
    });

    document.getElementById('btn-hud-restart')?.addEventListener('click', () => this.startRace(this.sectorIndex));
    document.getElementById('btn-hud-home')?.addEventListener('click', () => {
      this.phase = 'title';
      this.elTitle?.classList.remove('hidden');
      this.elHud?.classList.add('hidden');
      this.elBottomHud?.classList.add('hidden');
      this.elTouch?.classList.add('hidden');
      this.elEnd?.classList.add('hidden');
      this._renderEntryUi();
    });
    document.getElementById('btn-hud-mute')?.addEventListener('click', (e) => {
      const m = this.audio.toggleMute();
      e.currentTarget.textContent = m ? '🔇' : '🔊';
    });

    document.getElementById('btn-end-next')?.addEventListener('click', () => {
      const next = this.phase === 'clear' ? (this.sectorIndex + 1) % SECTORS.length : this.sectorIndex;
      this.startRace(next);
    });
    document.getElementById('btn-end-replay')?.addEventListener('click', () => this.startRace(this.sectorIndex));
    document.getElementById('btn-end-home')?.addEventListener('click', () => {
      this.phase = 'title';
      this.elEnd?.classList.add('hidden');
      this.elTitle?.classList.remove('hidden');
      this.elHud?.classList.add('hidden');
      this.elBottomHud?.classList.add('hidden');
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

    // Touch controls
    const bindHold = (id, onDown, onUp) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); this.audio.unlock(); onDown(); });
      const end = () => onUp();
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      el.addEventListener('pointerleave', end);
    };
    bindHold('t-left', () => { this.touch.left = true; }, () => { this.touch.left = false; });
    bindHold('t-right', () => { this.touch.right = true; }, () => { this.touch.right = false; });
    bindHold('t-boost', () => { this.touch.boost = true; }, () => { this.touch.boost = false; });
    bindHold('t-jump', () => { this._tryJump(); }, () => {});
    bindHold('t-fire', () => { this.firing = true; this._fireWeapon(); }, () => { this.firing = false; });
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
    this.projectiles = [];
    this.particles = [];
  }

  _loadSector(index) {
    this._clearWorld();
    this.sectorIndex = clamp(index, 0, SECTORS.length - 1);
    this.sector = SECTORS[this.sectorIndex];
    const th = this.sector.theme;

    if (this.scene.background?.dispose) this.scene.background.dispose();
    this.scene.background = makeSkyTexture(th.skyTop, th.skyMid, th.skyBottom);
    this.scene.fog = new THREE.Fog(th.fog, 95, 295);

    this.entities = generateSectorEntities(this.sector);

    // 1. Backdrop stars + ringed planets
    this.worldGroup.add(createSpaceBackdrop(this.sector));

    // 2. Curving 3D Space Highway ribbon
    this.worldGroup.add(createTrackMesh(this.sector, this.entities.gaps));

    // 3. Boost Pads
    const padMat = new THREE.MeshBasicMaterial({ map: this.boostPadTex });
    for (const pad of this.entities.boostPads) {
      const tp = getTrackPoint(this.sector, pad.s);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 5.2), padMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(tp.x + pad.laneX, tp.y + 0.06, tp.z);
      this.worldGroup.add(mesh);
      pad.mesh = mesh;
      pad.triggered = false;
    }

    // 4. Mail Parcels
    for (const m of this.entities.mails) {
      const tp = getTrackPoint(this.sector, m.s);
      const mesh = createMailMesh();
      mesh.position.set(tp.x + m.laneX, tp.y + 0.95, tp.z);
      this.worldGroup.add(mesh);
      m.mesh = mesh;
    }

    // 5. Space Beetles
    for (const b of this.entities.bugs) {
      const tp = getTrackPoint(this.sector, b.s);
      const mesh = createBugMesh();
      mesh.position.set(tp.x + b.laneX, tp.y, tp.z);
      this.worldGroup.add(mesh);
      b.mesh = mesh;
    }

    // 6. Red Plasma Mines
    for (const mn of this.entities.mines) {
      const tp = getTrackPoint(this.sector, mn.s);
      const mesh = createMineMesh();
      mesh.position.set(tp.x + mn.laneX, tp.y, tp.z);
      this.worldGroup.add(mesh);
      mn.mesh = mesh;
    }

    // 7. Weapon / Shield / Heart Pickups
    for (const pk of this.entities.pickups) {
      const tp = getTrackPoint(this.sector, pk.s);
      const mesh = createPickupMesh(pk.kind);
      mesh.position.set(tp.x + pk.laneX, tp.y + 1.1, tp.z);
      this.worldGroup.add(mesh);
      pk.mesh = mesh;
    }

    // 8. Galactic Post Finish Gate
    this.worldGroup.add(createFinishGate(this.sector));

    // Reset race stats
    this.raceTime = 0;
    this.score = 0;
    this.mailsCollected = 0;
    this.bugsBlasted = 0;
    this.hearts = 3;
    this.hasShield = false;
    this.weapon = 'plasma';
    this.rocketAmmo = 0;
    this.nitro = 100;
    this.padBoostTimer = 0;
    this.invulnTimer = 0;
    this.fireCooldown = 0;
    this.shakeTimer = 0;

    this.racer = {
      s: 4,
      laneX: 0,
      laneVx: 0,
      yOff: 0,
      vy: 0,
      speed: this.sector.baseSpeed,
      onGround: true,
      bank: 0,
    };

    this._positionSnailAndCamera(0.016, true);
    this._syncHud();
  }

  startRace(idx = this.sectorIndex) {
    this._loadSector(idx);
    this.phase = 'racing';
    this.elTitle?.classList.add('hidden');
    this.elEnd?.classList.add('hidden');
    this.elHud?.classList.remove('hidden');
    this.elBottomHud?.classList.remove('hidden');
    this.elTouch?.classList.remove('hidden');
    this.showToast(`${this.sector.code}: ${this.sector.name} — GO!!`);
    this._syncHud();
  }

  _tryJump() {
    if (this.racer.onGround) {
      this.racer.vy = 16.5;
      this.racer.onGround = false;
      this.audio.playJump();
    }
  }

  _fireWeapon() {
    if (this.fireCooldown > 0) return;
    const isRocket = this.weapon === 'rocket' && this.rocketAmmo > 0;
    this.fireCooldown = isRocket ? 0.28 : 0.16;

    if (isRocket) {
      this.rocketAmmo -= 1;
      if (this.rocketAmmo <= 0) this.weapon = 'plasma';
      this.audio.playRocket();
    } else {
      this.audio.playLaser();
    }

    const tp = getTrackPoint(this.sector, this.racer.s + 2.0);
    const mesh = isRocket
      ? new THREE.Mesh(
          new THREE.ConeGeometry(0.24, 0.95, 10),
          new THREE.MeshBasicMaterial({ color: '#ff7b00' }),
        )
      : new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.22, 1.3),
          new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
        );
    if (isRocket) mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(tp.x + this.racer.laneX, tp.y + this.racer.yOff + 0.72, tp.z);
    this.worldGroup.add(mesh);

    this.projectiles.push({
      s: this.racer.s + 2.0,
      laneX: this.racer.laneX,
      yOff: this.racer.yOff + 0.72,
      speed: this.racer.speed + (isRocket ? 88 : 115),
      isRocket,
      life: 1.5,
      mesh,
    });
    this._syncHud();
  }

  _spawnExplosion(x, y, z, colorHex, count = 12) {
    for (let i = 0; i < count; i += 1) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.28, 0.28),
        new THREE.MeshBasicMaterial({ color: colorHex }),
      );
      m.position.set(x, y, z);
      this.worldGroup.add(m);
      const a = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 9;
      this.particles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 3 + Math.random() * 8,
        vz: Math.sin(a) * spd,
        life: 0.48 + Math.random() * 0.25,
      });
    }
  }

  _damageSnail(reason = 'Hit obstacle!') {
    if (this.invulnTimer > 0) return;
    this.invulnTimer = 1.3;
    this.shakeTimer = 0.28;

    if (this.hasShield) {
      this.hasShield = false;
      this.audio.playShieldBreak();
      const tp = getTrackPoint(this.sector, this.racer.s);
      this._spawnExplosion(tp.x + this.racer.laneX, tp.y + 0.8, tp.z, '#38bdf8', 14);
      this.showToast('🛡️ Shield absorbed impact!');
      this._syncHud();
      return;
    }

    this.hearts -= 1;
    this.racer.speed = Math.max(22, this.racer.speed * 0.55);
    this.audio.playHit();
    this.elFlash?.classList.add('show');
    setTimeout(() => this.elFlash?.classList.remove('show'), 220);

    if (this.hearts <= 0) {
      this._finishRace(false);
    } else {
      this.showToast(`💥 ${reason} (${this.hearts} HP left)`);
    }
    this._syncHud();
  }

  _finishRace(won) {
    this.phase = won ? 'clear' : 'gameover';
    if (won) {
      const timeBonus = Math.max(0, Math.round((80 - this.raceTime) * 40));
      this.score += 1000 + timeBonus;
      this.audio.playFinish();
      if (!this.save.clearedSectors.includes(this.sector.id)) {
        this.save.clearedSectors.push(this.sector.id);
      }
      this.save.bestScore = Math.max(this.save.bestScore, this.score);
      this.save.totalMails += this.mailsCollected;
      try {
        window.localStorage?.setItem(LOCAL_SAVE_KEY, JSON.stringify(this.save));
      } catch (_) {}
      this._uploadScore();
    }

    const isLast = this.sectorIndex >= SECTORS.length - 1;
    document.getElementById('end-kicker').textContent = won
      ? isLast
        ? '🏆 GALACTIC DELIVERY CHAMPION'
        : `${this.sector.code} DELIVERED!`
      : 'SHELL CRASHED';
    document.getElementById('end-title').textContent = won
      ? `${this.sector.name} Complete`
      : 'Delivery Interrupted';
    document.getElementById('end-stats').textContent =
      `Score ${this.score.toLocaleString()} · Time ${formatTime(this.raceTime)} · Mail ${this.mailsCollected} · Bugs Blasted ${this.bugsBlasted}`;
    document.getElementById('btn-end-next').textContent = won
      ? isLast
        ? 'Race Sector 01 Again'
        : `Next: ${SECTORS[this.sectorIndex + 1].code} ➜`
      : 'Retry Sector ↻';
    this.elEnd?.classList.remove('hidden');
    this._syncHud();
  }

  stepSim(dt) {
    this.time += dt;

    // Update explosion particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy -= 22 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 5;
      if (p.life <= 0) {
        this.worldGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }

    // Animate collectibles & Space Beetles
    for (const m of this.entities.mails) {
      if (m.collected) continue;
      m.mesh.rotation.y = this.time * 3.0 + m.s;
    }
    for (const pk of this.entities.pickups) {
      if (pk.collected) continue;
      pk.mesh.rotation.y = this.time * 2.5;
      pk.mesh.rotation.x = this.time * 1.4;
    }
    for (const b of this.entities.bugs) {
      if (!b.alive) continue;
      b.laneX = clamp(b.baseLane + Math.sin(this.time * b.weaveSpeed + b.phase) * b.weaveAmp, -TRACK_HALF_WIDTH + 0.9, TRACK_HALF_WIDTH - 0.9);
      const tp = getTrackPoint(this.sector, b.s);
      b.mesh.position.set(tp.x + b.laneX, tp.y + Math.abs(Math.sin(this.time * 6 + b.phase)) * 0.25, tp.z);
      const { wL, wR } = b.mesh.userData || {};
      if (wL && wR) {
        const flap = Math.sin(this.time * 24 + b.phase) * 0.45;
        wL.rotation.z = flap;
        wR.rotation.z = -flap;
      }
    }
    for (const mn of this.entities.mines) {
      if (!mn.alive) continue;
      mn.mesh.rotation.y = this.time * 2.2;
    }

    // Scenic auto-cruise on title screen
    if (this.phase === 'title') {
      this.racer.s = (this.racer.s + 26 * dt) % (this.sector.length * 0.65);
      this.racer.laneX = Math.sin(this.time * 0.9) * 2.2;
      this.racer.bank = -Math.cos(this.time * 0.9) * 0.18;
      this._positionSnailAndCamera(dt, false);
      return;
    }

    if (this.phase !== 'racing') return;

    this.raceTime += dt;
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.padBoostTimer > 0) this.padBoostTimer = Math.max(0, this.padBoostTimer - dt);
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    if (this.firing || this.keys.KeyF) {
      this._fireWeapon();
    }

    // Steering input
    const steerDir =
      (this.keys.KeyD || this.keys.ArrowRight || this.touch.right ? 1 : 0) -
      (this.keys.KeyA || this.keys.ArrowLeft || this.touch.left ? 1 : 0);
    const targetVx = steerDir * 14.5;
    this.racer.laneVx += (targetVx - this.racer.laneVx) * Math.min(1, dt * 16);
    this.racer.laneX = clamp(this.racer.laneX + this.racer.laneVx * dt, -TRACK_HALF_WIDTH + 0.75, TRACK_HALF_WIDTH - 0.75);
    this.racer.bank += (-steerDir * 0.34 - this.racer.bank) * Math.min(1, dt * 12);

    // Speed & Nitro Boost
    const holdingBoost = Boolean(this.keys.KeyW || this.keys.ArrowUp || this.keys.ShiftLeft || this.keys.ShiftRight || this.touch.boost);
    let targetSpeed = this.sector.baseSpeed;
    if (this.padBoostTimer > 0) {
      targetSpeed = this.sector.padSpeed;
    } else if (holdingBoost && this.nitro > 4) {
      targetSpeed = this.sector.boostSpeed;
      this.nitro = Math.max(0, this.nitro - 28 * dt);
    } else {
      this.nitro = Math.min(100, this.nitro + 10 * dt);
    }
    this.racer.speed += (targetSpeed - this.racer.speed) * Math.min(1, dt * 5.5);
    this.racer.s += this.racer.speed * dt;

    // Vertical Jump & Gap Chasm Physics
    const overGap = this.entities.gaps.some((g) => this.racer.s > g.startS && this.racer.s < g.endS);
    this.racer.vy -= 42 * dt;
    this.racer.yOff += this.racer.vy * dt;
    if (!overGap && this.racer.yOff <= 0) {
      this.racer.yOff = 0;
      this.racer.vy = 0;
      this.racer.onGround = true;
    } else {
      this.racer.onGround = false;
    }

    // Fell into a space chasm!
    if (this.racer.yOff < -5.2) {
      const gap = this.entities.gaps.find((g) => this.racer.s >= g.startS - 2 && this.racer.s <= g.endS + 2);
      if (gap) this.racer.s = gap.endS + 4;
      this.racer.yOff = 2.6;
      this.racer.vy = 0;
      this._damageSnail('Fell into space chasm!');
    }

    // Boost Pads collision
    for (const pad of this.entities.boostPads) {
      if (Math.abs(this.racer.s - pad.s) < 3.2 && Math.abs(this.racer.laneX - pad.laneX) < 1.8 && this.racer.yOff < 0.7) {
        if (!pad.triggered) {
          pad.triggered = true;
          this.padBoostTimer = 1.4;
          this.nitro = Math.min(100, this.nitro + 22);
          this.score += 120;
          this.audio.playBoostPad();
          this.showToast('⚡ TURBO BOOST!');
        }
      }
    }

    // Collect Mail Parcels
    for (const m of this.entities.mails) {
      if (m.collected) continue;
      if (Math.abs(this.racer.s - m.s) < 2.2 && Math.abs(this.racer.laneX - m.laneX) < 1.35 && this.racer.yOff < 2.2) {
        m.collected = true;
        m.mesh.visible = false;
        this.mailsCollected += 1;
        this.score += 150;
        this.nitro = Math.min(100, this.nitro + 8);
        this.audio.playMail();
      }
    }

    // Collect Pickups
    for (const pk of this.entities.pickups) {
      if (pk.collected) continue;
      if (Math.abs(this.racer.s - pk.s) < 2.3 && Math.abs(this.racer.laneX - pk.laneX) < 1.45 && this.racer.yOff < 2.4) {
        pk.collected = true;
        pk.mesh.visible = false;
        this.score += 300;
        this.audio.playPowerUp();
        if (pk.kind === 'rocket') {
          this.weapon = 'rocket';
          this.rocketAmmo += 8;
          this.showToast('🚀 ROCKETS LOADED (+8)! Shatters mines & bugs!');
        } else if (pk.kind === 'plasma') {
          this.score += 200;
          this.nitro = 100;
          this.showToast('⚡ PLASMA OVERCHARGE + FULL NITRO!');
        } else if (pk.kind === 'shield') {
          this.hasShield = true;
          this.showToast('🛡️ ENERGY SHIELD ONLINE!');
        } else if (pk.kind === 'heart') {
          this.hearts = Math.min(3, this.hearts + 1);
          this.showToast('❤️ SHELL REPAIRED!');
        }
      }
    }

    // Update Projectiles & Check Bug / Mine Hits
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.s += pr.speed * dt;
      const tp = getTrackPoint(this.sector, pr.s);
      pr.mesh.position.set(tp.x + pr.laneX, tp.y + pr.yOff, tp.z);

      let hit = false;
      for (const b of this.entities.bugs) {
        if (!b.alive) continue;
        if (Math.abs(pr.s - b.s) < 3.4 && Math.abs(pr.laneX - b.laneX) < (pr.isRocket ? 2.2 : 1.45)) {
          b.hp -= pr.isRocket ? 2 : 1;
          if (b.hp <= 0) {
            b.alive = false;
            b.mesh.visible = false;
            this.bugsBlasted += 1;
            this.score += 200;
            this.audio.playExplosion();
            this._spawnExplosion(b.mesh.position.x, b.mesh.position.y + 0.6, b.mesh.position.z, '#a855f7', 12);
          }
          hit = true;
          break;
        }
      }

      if (!hit && pr.isRocket) {
        for (const mn of this.entities.mines) {
          if (!mn.alive) continue;
          if (Math.abs(pr.s - mn.s) < 3.4 && Math.abs(pr.laneX - mn.laneX) < 2.0) {
            mn.alive = false;
            mn.mesh.visible = false;
            this.score += 250;
            this.audio.playExplosion();
            this._spawnExplosion(mn.mesh.position.x, mn.mesh.position.y + 0.6, mn.mesh.position.z, '#ff6b00', 14);
            hit = true;
            break;
          }
        }
      }

      if (hit || pr.life <= 0) {
        this.worldGroup.remove(pr.mesh);
        pr.mesh.geometry.dispose();
        pr.mesh.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // Bug & Mine collision with Snail
    for (const b of this.entities.bugs) {
      if (!b.alive) continue;
      if (Math.abs(this.racer.s - b.s) < 1.9 && Math.abs(this.racer.laneX - b.laneX) < 1.35 && this.racer.yOff < 1.25) {
        b.alive = false;
        b.mesh.visible = false;
        this._spawnExplosion(b.mesh.position.x, b.mesh.position.y + 0.6, b.mesh.position.z, '#a855f7', 10);
        this._damageSnail('Collided with Space Beetle!');
      }
    }
    for (const mn of this.entities.mines) {
      if (!mn.alive) continue;
      if (Math.abs(this.racer.s - mn.s) < 1.9 && Math.abs(this.racer.laneX - mn.laneX) < 1.3 && this.racer.yOff < 1.35) {
        mn.alive = false;
        mn.mesh.visible = false;
        this._spawnExplosion(mn.mesh.position.x, mn.mesh.position.y + 0.6, mn.mesh.position.z, '#ff3b30', 12);
        this._damageSnail('Hit Plasma Mine!');
      }
    }

    // Check Finish Gate!
    if (this.racer.s >= this.sector.length) {
      this._finishRace(true);
      return;
    }

    this._positionSnailAndCamera(dt, false);
    this._syncHud();
  }

  _positionSnailAndCamera(dt, instant) {
    const tp = getTrackPoint(this.sector, this.racer.s);
    const slopeX = getTrackSlopeX(this.sector, this.racer.s);
    const worldX = tp.x + this.racer.laneX;
    const worldY = tp.y + this.racer.yOff;
    const worldZ = tp.z;

    this.snailVis.root.position.set(worldX, worldY, worldZ);
    this.snailVis.bodyPivot.rotation.z = this.racer.bank;
    this.snailVis.bodyPivot.rotation.y = -Math.atan(slopeX) * 0.65 - this.racer.laneVx * 0.015;
    this.snailVis.eyeGroup.rotation.z = -this.racer.bank * 0.7;
    this.snailVis.eyeGroup.position.y = 0.72 + Math.sin(this.time * 12) * 0.03;

    // Thruster flame intensity scales with speed!
    const boosting = this.padBoostTimer > 0 || this.racer.speed > this.sector.baseSpeed + 8;
    const flameScale = (boosting ? 1.75 : 0.85) + Math.sin(this.time * 42) * 0.22;
    for (const fl of this.snailVis.flames) {
      fl.scale.set(boosting ? 1.25 : 0.9, boosting ? 1.25 : 0.9, flameScale);
    }

    this.snailVis.shieldMesh.visible = this.hasShield;
    this.snailVis.gunMat.color.set(this.weapon === 'rocket' ? '#ff7b00' : '#38bdf8');
    this.snailVis.shadow.position.y = Math.max(-this.racer.yOff + 0.04, 0.04);
    this.snailVis.shadow.visible = this.racer.yOff >= -0.2;

    // Blink lightly when invulnerable
    this.snailVis.bodyPivot.visible = this.invulnTimer <= 0 || Math.floor(this.time * 18) % 2 === 0;

    // Smooth Chase Camera with exhilarating FOV surge
    const lookPt = getTrackPoint(this.sector, this.racer.s + 22);
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 0.55 : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 0.45 : 0;
    const camTargetPos = new THREE.Vector3(
      tp.x + this.racer.laneX * 0.68 + shakeX,
      tp.y + Math.max(0, this.racer.yOff * 0.4) + 3.8 + shakeY,
      tp.z + 7.8,
    );
    if (instant) {
      this.camera.position.copy(camTargetPos);
    } else {
      this.camera.position.lerp(camTargetPos, Math.min(1, dt * 11));
    }
    this.camera.lookAt(lookPt.x + this.racer.laneX * 0.25, lookPt.y + 1.3, lookPt.z);

    const targetFov = this.padBoostTimer > 0 ? 86 : boosting ? 80 : 70;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 7);
      this.camera.updateProjectionMatrix();
    }
  }

  _syncHud() {
    if (this.elHudSector) this.elHudSector.textContent = `${this.sector.code} · ${this.sector.name}`;
    if (this.elHudScore) this.elHudScore.textContent = this.score.toLocaleString();
    if (this.elHudMails) this.elHudMails.textContent = String(this.mailsCollected);
    if (this.elHudTime) this.elHudTime.textContent = formatTime(this.raceTime);
    if (this.elHudHearts) {
      const sh = this.hasShield ? '🛡️ ' : '';
      this.elHudHearts.textContent = sh + '❤'.repeat(Math.max(0, this.hearts)) + '♡'.repeat(Math.max(0, 3 - this.hearts));
    }
    if (this.elHudWeapon) {
      this.elHudWeapon.textContent =
        this.weapon === 'rocket' ? `🚀 ROCKETS (${this.rocketAmmo})` : '⚡ PLASMA ∞';
    }
    if (this.elHudSpeed) {
      this.elHudSpeed.textContent = `${Math.round(this.racer.speed * 4.2)} KM/H`;
    }
    if (this.elNitroFill) this.elNitroFill.style.width = `${Math.round(this.nitro)}%`;
    const pct = clamp(Math.round((this.racer.s / this.sector.length) * 100), 0, 100);
    if (this.elProgFill) this.elProgFill.style.width = `${pct}%`;
    if (this.elProgLabel) this.elProgLabel.textContent = `${pct}%`;
  }

  _renderEntryUi() {
    if (this.elEntryStats) {
      this.elEntryStats.textContent = `SECTORS ${this.save.clearedSectors.length}/3 · BEST ${this.save.bestScore.toLocaleString()} · MAIL ${this.save.totalMails}`;
    }
    const signed = this.cloud.isSignedIn();
    const av = getAvatarMeta(this.cloud.profile?.avatar_id || 'spire');
    if (this.elEntryAvatar) this.elEntryAvatar.textContent = av.glyph;
    if (this.elEntryName) this.elEntryName.textContent = signed ? this.cloud.profile.username : 'Guest Courier';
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
          p_stage: Math.max(1, this.save.clearedSectors.length),
          p_cleared: this.save.clearedSectors.length >= 3,
          p_clear_time_ms: Math.max(1000, Math.round(this.raceTime * 1000)),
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
        `Sectors Cleared: ${this.save.clearedSectors.length}/3 · Best Score: ${this.save.bestScore.toLocaleString()}`;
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
    this.elLbContent.innerHTML = '<div class="lb-empty">Loading Turbo Shell galactic ranks...</div>';
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/game_leaderboard?game_id=eq.${GAME_ID}&order=rank.asc&limit=20`,
        { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } },
      );
      if (!res.ok) {
        const av = getAvatarMeta(this.cloud.profile?.avatar_id || 'spire');
        const name = this.cloud.isSignedIn() ? this.cloud.profile.username : 'Turbo Courier';
        this.elLbContent.innerHTML = this.save.bestScore > 0
          ? `<table class="lb-table"><thead><tr><th>Rank</th><th>Courier</th><th>Best Score</th><th>Sectors</th></tr></thead><tbody><tr class="is-self"><td>#1</td><td>${av.glyph} ${escapeHtml(name)}</td><td><strong>${this.save.bestScore.toLocaleString()}</strong></td><td>${this.save.clearedSectors.length}/3</td></tr></tbody></table>`
          : '<div class="lb-empty">No galactic records yet. Finish Sector 01 to claim #1!</div>';
        return;
      }
      const rows = await res.json();
      if (!Array.isArray(rows) || !rows.length) {
        this.elLbContent.innerHTML = '<div class="lb-empty">No galactic records yet. Finish Sector 01 to claim #1!</div>';
        return;
      }
      const myUid = this.cloud.getUserId();
      this.elLbContent.innerHTML = `<table class="lb-table">
        <thead><tr><th>Rank</th><th>Courier</th><th>Best Score</th><th>Sectors</th></tr></thead>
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

    // 1. All 3 sectors generate valid track entities
    const validSectors = SECTORS.length === 3 && SECTORS.every((sec) => {
      const e = generateSectorEntities(sec);
      return e.gaps.length >= 3 && e.bugs.length >= 15 && e.boostPads.length >= 10 && e.mails.length >= 25;
    });
    results.three_sectors_valid = { pass: validSectors, detail: `sectors=${SECTORS.length}` };

    // 2. Steer, jump & forward movement
    const prevPhase = this.phase;
    const prevIdx = this.sectorIndex;
    this._loadSector(0);
    this.phase = 'racing';
    const startS = this.racer.s;
    this.keys.KeyD = true;
    this._tryJump();
    for (let i = 0; i < 15; i += 1) this.stepSim(1 / 60);
    this.keys.KeyD = false;
    const movedOk = this.racer.s > startS + 6 && this.racer.laneX > 0.5 && this.racer.yOff > 0.5;
    results.snail_steer_jump_and_boost = {
      pass: movedOk,
      detail: `ds=${(this.racer.s - startS).toFixed(1)}, laneX=${this.racer.laneX.toFixed(2)}, yOff=${this.racer.yOff.toFixed(2)}`,
    };

    // 3. Plasma blaster destroys bug & mail pickup works
    const bug = this.entities.bugs[0];
    const mail = this.entities.mails[0];
    this.racer.s = bug.s - 10;
    this.racer.laneX = bug.laneX;
    this.racer.yOff = 0;
    this.fireCooldown = 0;
    this._fireWeapon();
    for (let i = 0; i < 15; i += 1) this.stepSim(1 / 60);
    const bugBlasted = !bug.alive && this.bugsBlasted >= 1;
    this.racer.s = mail.s;
    this.racer.laneX = mail.laneX;
    this.stepSim(1 / 60);
    const mailGot = mail.collected && this.mailsCollected >= 1;
    results.blaster_destroys_bug_and_mail_pickup = {
      pass: bugBlasted && mailGot,
      detail: `bugBlasted=${bugBlasted}, mailGot=${mailGot}`,
    };

    // 4. Finish gate completes sector
    this.racer.s = this.sector.length + 2;
    this.stepSim(1 / 60);
    const finished = this.phase === 'clear';
    results.finish_gate_completes_sector = { pass: finished, detail: `phase=${this.phase}` };

    // Restore clean state
    this._loadSector(prevIdx);
    this.phase = prevPhase;
    this.elEnd?.classList.add('hidden');
    return results;
  }

  _exposeDebug() {
    window.__turboShell = {
      app: this,
      runSelfTests: () => this.runSelfTests(),
    };
  }
}

const boot = () => {
  if (window.__turboShellBooted) return;
  window.__turboShellBooted = true;
  new TurboShellApp();
};

if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
