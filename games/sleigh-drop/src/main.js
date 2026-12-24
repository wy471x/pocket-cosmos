/**
 * Sleigh Drop — Aurora Rooftop Christmas Gift Delivery Game
 * Glide Santa & Rudolph's sleigh across an aurora-lit snowy village, drop ribboned gifts
 * into glowing chimneys to play Jingle Bells combos, trigger Rainbow Aurora Fever, and light up Christmas Eve!
 */

import { SleighAudio } from './audio.js';
import {
  AVATARS,
  CosmosCloudClient,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  getAvatarMeta,
  validatePassword,
  validateUsername,
} from '../../../shared/supabase.js';

const LOCAL_SAVE_KEY = 'sleigh_drop_save_v1';
const GAME_ID = 'sleigh-drop';
const ROUND_SECONDS = 90;

const GIFT_PALETTES = [
  { box: '#ef4444', ribbon: '#fde047' },
  { box: '#10b981', ribbon: '#fef08a' },
  { box: '#3b82f6', ribbon: '#f8fafc' },
  { box: '#ec4899', ribbon: '#fde047' },
  { box: '#a855f7', ribbon: '#fef08a' },
];

const HOUSE_PALETTES = [
  { wall: '#312e4a', roof: '#4c1d24' },
  { wall: '#28384c', roof: '#1e3a4c' },
  { wall: '#3f2e3e', roof: '#5b2333' },
  { wall: '#253939', roof: '#1a4236' },
];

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

function loadLocalSave() {
  try {
    const raw = window.localStorage?.getItem(LOCAL_SAVE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        bestScore: Number(p.bestScore) || 0,
        bestDelivered: Number(p.bestDelivered) || 0,
        bestCombo: Number(p.bestCombo) || 0,
        history: Array.isArray(p.history) ? p.history.slice(0, 10) : [],
      };
    }
  } catch (_) {}
  return { bestScore: 0, bestDelivered: 0, bestCombo: 0, history: [] };
}

function getChristmasRank(score) {
  if (score >= 6500) return '🎅 Chief Santa of the Aurora';
  if (score >= 4000) return '🦌 Rudolph\'s Star Navigator';
  if (score >= 2200) return '🎄 Master Toymaker';
  if (score >= 1000) return '🔔 Jolly Chimney Ace';
  return '🎁 Merry Apprentice Elf';
}

class SleighDropApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.audio = new SleighAudio();
    this.cloud = new CosmosCloudClient();
    this.save = loadLocalSave();

    this.width = 1280;
    this.height = 720;
    this.phase = 'title'; // 'title' | 'playing' | 'gameover'
    this.time = 0;

    // Gameplay state
    this.timeLeft = ROUND_SECONDS;
    this.score = 0;
    this.delivered = 0;
    this.goldenDelivered = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.feverTimer = 0;
    this.magnetTimer = 0;
    this.wobbleTimer = 0;
    this.dropCooldown = 0;
    this.scrollSpeed = 235;
    this.distance = 0;

    // Sleigh kinematics
    this.sleigh = {
      x: 240,
      y: 175,
      targetY: 175,
      vy: 0,
      tilt: 0,
    };

    this.keys = { up: false, down: false };
    this.houses = [];
    this.gifts = [];
    this.treats = [];
    this.clouds = [];
    this.particles = [];
    this.floats = [];
    this.stars = [];
    this.snowflakes = [];
    this.nextHouseX = 0;
    this.nextTreatTimer = 3.2;
    this.nextCloudTimer = 5.0;

    this.authMode = 'login';
    this.selectedAvatar = 'spire';

    this._seedSky();
    this._cacheDom();
    this._bindEvents();
    this._resize();
    this._resetWorld();
    this._initCloud();
    this._renderEntryUi();
    this._exposeDebug();

    this._lastNow = performance.now();
    this._loop();
  }

  _seedSky() {
    this.stars = [];
    for (let i = 0; i < 85; i += 1) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.56,
        r: 0.8 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.snowflakes = [];
    for (let i = 0; i < 110; i += 1) {
      this.snowflakes.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.2 + Math.random() * 3.0,
        speed: 0.05 + Math.random() * 0.11,
        drift: (Math.random() - 0.5) * 0.035,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  _cacheDom() {
    this.elTitle = document.getElementById('title-overlay');
    this.elHud = document.getElementById('hud');
    this.elEnd = document.getElementById('end-overlay');
    this.elAuthModal = document.getElementById('auth-overlay');
    this.elLbModal = document.getElementById('lb-overlay');
    this.elLbContent = document.getElementById('lb-content');
    this.elToast = document.getElementById('toast');

    this.elHudScore = document.getElementById('hud-score');
    this.elHudDelivered = document.getElementById('hud-delivered');
    this.elHudCombo = document.getElementById('hud-combo');
    this.elHudTime = document.getElementById('hud-time');
    this.elHudBuff = document.getElementById('hud-buff');

    this.elEntryStats = document.getElementById('entry-stats');
    this.elEntryAvatar = document.getElementById('entry-avatar');
    this.elEntryName = document.getElementById('entry-name');
    this.elEntrySub = document.getElementById('entry-sub');
    this.elBtnEntryAuth = document.getElementById('btn-entry-auth');
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resize());

    window.addEventListener('keydown', (e) => {
      if (this._isModalOpen()) return;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keys.up = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.keys.down = true;
      if (e.code === 'Space' && this.phase === 'playing') {
        e.preventDefault();
        this.dropGift();
      }
      if (e.code === 'KeyR' && this.phase === 'playing') this.startRun();
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keys.up = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.keys.down = false;
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.phase !== 'playing') return;
      const r = this.canvas.getBoundingClientRect();
      const py = e.clientY - r.top;
      this.sleigh.targetY = clamp(py, 92, this.height * 0.48);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.phase !== 'playing') return;
      this.audio.unlock();
      const r = this.canvas.getBoundingClientRect();
      this.sleigh.targetY = clamp(e.clientY - r.top, 92, this.height * 0.48);
      this.dropGift();
    });

    document.getElementById('btn-start')?.addEventListener('click', () => {
      this.audio.unlock();
      this.startRun();
    });
    document.getElementById('btn-hud-restart')?.addEventListener('click', () => this.startRun());
    document.getElementById('btn-hud-home')?.addEventListener('click', () => {
      this.phase = 'title';
      this.elTitle?.classList.remove('hidden');
      this.elHud?.classList.add('hidden');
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
      this.elHud?.classList.add('hidden');
      this.elTitle?.classList.remove('hidden');
      this._renderEntryUi();
    });

    // Auth & Ranks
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
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, window.innerWidth);
    this.height = Math.max(240, window.innerHeight);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.sleigh.x = Math.min(270, this.width * 0.24);
  }

  _resetWorld() {
    this.houses = [];
    this.gifts = [];
    this.treats = [];
    this.clouds = [];
    this.particles = [];
    this.floats = [];
    this.nextHouseX = 60;
    while (this.nextHouseX < this.width + 520) {
      this._spawnHouse();
    }
  }

  _spawnHouse() {
    const w = 138 + Math.random() * 68;
    const h = 115 + Math.random() * 82;
    const palette = HOUSE_PALETTES[Math.floor(Math.random() * HOUSE_PALETTES.length)];
    const isGolden = Math.random() < 0.22;
    const roofH = 44 + Math.random() * 20;
    const chimneyW = isGolden ? 44 : 38;
    const chimneyH = 38;
    const chimneyOffset = 0.24 + Math.random() * 0.52;

    this.houses.push({
      x: this.nextHouseX,
      w,
      h,
      roofH,
      palette,
      isGolden,
      chimneyW,
      chimneyH,
      chimneyX: this.nextHouseX + w * chimneyOffset - chimneyW / 2,
      delivered: false,
      cheerAnim: 0,
      hasTree: Math.random() < 0.55,
    });
    this.nextHouseX += w + 46 + Math.random() * 64;
  }

  startRun() {
    this.phase = 'playing';
    this.timeLeft = ROUND_SECONDS;
    this.score = 0;
    this.delivered = 0;
    this.goldenDelivered = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.feverTimer = 0;
    this.magnetTimer = 0;
    this.wobbleTimer = 0;
    this.dropCooldown = 0;
    this.scrollSpeed = 235;
    this.distance = 0;
    this.sleigh.y = clamp(this.height * 0.24, 110, 210);
    this.sleigh.targetY = this.sleigh.y;
    this.nextTreatTimer = 2.6;
    this.nextCloudTimer = 5.4;

    this._resetWorld();
    this.elTitle?.classList.add('hidden');
    this.elEnd?.classList.add('hidden');
    this.elHud?.classList.remove('hidden');
    this.audio.playFever();
    this.showToast('🎅 Click or Press SPACE to drop gifts into glowing chimneys!');
    this._syncHud();
  }

  dropGift() {
    if (this.phase !== 'playing' || this.dropCooldown > 0) return false;
    this.dropCooldown = this.feverTimer > 0 ? 0.14 : 0.22;
    const pal = GIFT_PALETTES[Math.floor(Math.random() * GIFT_PALETTES.length)];
    const makeBox = (dx = 0, vxOff = 0) => ({
      x: this.sleigh.x - 16 + dx,
      y: this.sleigh.y + 18,
      vx: this.scrollSpeed * 0.22 + vxOff,
      vy: 45,
      size: 24,
      rot: (Math.random() - 0.5) * 0.4,
      vrot: (Math.random() - 0.5) * 4.5,
      pal,
      done: false,
    });
    this.gifts.push(makeBox(0, 0));
    if (this.feverTimer > 0) {
      this.gifts.push(makeBox(-18, -32));
    }
    this.audio.playDrop();
    this._spawnSparkles(this.sleigh.x - 14, this.sleigh.y + 16, '#fde047', 6);
    return true;
  }

  _spawnSparkles(x, y, color, count = 14) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 190;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 65,
        r: 2.2 + Math.random() * 3.8,
        color,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
      });
    }
  }

  _spawnFloat(x, y, text, color = '#fde047') {
    this.floats.push({ x, y, text, color, life: 1.05, maxLife: 1.05 });
  }

  stepSim(dt) {
    this.time += dt;

    // Gentle snow & particle animation always runs (including title screen!)
    for (const s of this.snowflakes) {
      s.y += s.speed * dt;
      s.x += (s.drift + Math.sin(this.time * 1.4 + s.phase) * 0.014) * dt;
      if (s.y > 1.02) { s.y = -0.02; s.x = Math.random(); }
      if (s.x < -0.02) s.x = 1.02;
      if (s.x > 1.02) s.x = -0.02;
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy += 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floats.length - 1; i >= 0; i -= 1) {
      const f = this.floats[i];
      f.life -= dt;
      f.y -= 52 * dt;
      if (f.life <= 0) this.floats.splice(i, 1);
    }

    // Scenic autopiloted sleigh on Title screen
    if (this.phase === 'title') {
      const speed = 135;
      this.sleigh.y = this.height * 0.25 + Math.sin(this.time * 1.8) * 20;
      this.sleigh.tilt = Math.cos(this.time * 1.8) * 0.08;
      this._scrollHouses(speed * dt);
      return;
    }

    if (this.phase !== 'playing') return;

    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this._finishRun();
      return;
    }

    if (this.dropCooldown > 0) this.dropCooldown = Math.max(0, this.dropCooldown - dt);
    if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - dt);
    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.wobbleTimer > 0) this.wobbleTimer = Math.max(0, this.wobbleTimer - dt);

    // Keyboard altitude steering
    if (this.keys.up) this.sleigh.targetY = clamp(this.sleigh.targetY - 340 * dt, 92, this.height * 0.48);
    if (this.keys.down) this.sleigh.targetY = clamp(this.sleigh.targetY + 340 * dt, 92, this.height * 0.48);

    const prevY = this.sleigh.y;
    this.sleigh.y += (this.sleigh.targetY - this.sleigh.y) * Math.min(1, dt * 10);
    this.sleigh.tilt = clamp((this.sleigh.y - prevY) * 0.045, -0.22, 0.22);

    // Sleigh trail magic sparkles
    if (Math.random() < (this.feverTimer > 0 ? 0.9 : 0.45)) {
      this.particles.push({
        x: this.sleigh.x - 42,
        y: this.sleigh.y + 8 + (Math.random() - 0.5) * 14,
        vx: -90 - Math.random() * 50,
        vy: (Math.random() - 0.5) * 28,
        r: 2 + Math.random() * 2.6,
        color: this.feverTimer > 0
          ? ['#fde047', '#34d399', '#38bdf8', '#f472b6'][Math.floor(Math.random() * 4)]
          : '#fef08a',
        life: 0.45,
        maxLife: 0.45,
      });
    }

    const baseSpd = 235 + Math.min(115, this.delivered * 2.5);
    this.scrollSpeed = this.feverTimer > 0 ? baseSpd * 1.18 : baseSpd;
    const dx = this.scrollSpeed * dt;
    this.distance += dx;
    this._scrollHouses(dx);

    // Spawn floating holiday sky treats (Candy Stars & Hot Cocoa Magnets)
    this.nextTreatTimer -= dt;
    if (this.nextTreatTimer <= 0) {
      this.nextTreatTimer = 4.2 + Math.random() * 3.0;
      const isCocoa = Math.random() < 0.36;
      this.treats.push({
        x: this.width + 60,
        y: 110 + Math.random() * (this.height * 0.34),
        kind: isCocoa ? 'cocoa' : 'star',
        bob: Math.random() * 6,
      });
    }

    // Spawn playful snow clouds occasionally
    this.nextCloudTimer -= dt;
    if (this.nextCloudTimer <= 0) {
      this.nextCloudTimer = 5.5 + Math.random() * 3.5;
      this.clouds.push({
        x: this.width + 80,
        y: 120 + Math.random() * (this.height * 0.3),
        r: 32,
        hit: false,
      });
    }

    // Update sky treats
    for (let i = this.treats.length - 1; i >= 0; i -= 1) {
      const tr = this.treats[i];
      tr.x -= dx * 0.92;
      const ty = tr.y + Math.sin(this.time * 4 + tr.bob) * 10;
      if (Math.hypot(tr.x - this.sleigh.x, ty - this.sleigh.y) < 58) {
        this.audio.playTreat();
        if (tr.kind === 'cocoa') {
          this.magnetTimer = 7.5;
          this.score += 120;
          this._spawnFloat(tr.x, ty, '☕ GIFT MAGNET!', '#38bdf8');
          this.showToast('☕ Hot Cocoa Boost! Dropped gifts home into chimneys!');
        } else {
          this.timeLeft = Math.min(99, this.timeLeft + 3);
          this.score += 100;
          this._spawnFloat(tr.x, ty, '⭐ +100 · +3s', '#fde047');
        }
        this._spawnSparkles(tr.x, ty, '#fde047', 16);
        this.treats.splice(i, 1);
      } else if (tr.x < -60) {
        this.treats.splice(i, 1);
      }
    }

    // Update playful grumpy snow clouds
    for (let i = this.clouds.length - 1; i >= 0; i -= 1) {
      const cl = this.clouds[i];
      cl.x -= dx * 1.08;
      if (!cl.hit && Math.hypot(cl.x - this.sleigh.x, cl.y - this.sleigh.y) < 46) {
        cl.hit = true;
        if (this.feverTimer <= 0) {
          this.combo = 0;
          this.wobbleTimer = 0.55;
          this.audio.playCloudBump();
          this._spawnFloat(this.sleigh.x, this.sleigh.y - 30, '❄ Brrr! Snow Puff!', '#bae6fd');
        } else {
          this.score += 50;
          this._spawnFloat(cl.x, cl.y, '✨ MELTED +50', '#fde047');
        }
        this._spawnSparkles(cl.x, cl.y, '#e0f2fe', 14);
        this.clouds.splice(i, 1);
      } else if (cl.x < -90) {
        this.clouds.splice(i, 1);
      }
    }

    // Update dropped gifts & check chimney deliveries
    const groundY = this.height - 34;
    for (let i = this.gifts.length - 1; i >= 0; i -= 1) {
      const g = this.gifts[i];
      g.vy += 680 * dt;

      // Hot Cocoa Magnet gently curves gifts toward nearest undelivered chimney!
      if (this.magnetTimer > 0) {
        let best = null;
        let bestDist = 175;
        for (const h of this.houses) {
          if (h.delivered) continue;
          const cx = h.chimneyX + h.chimneyW / 2;
          const cy = groundY - h.h - h.roofH * 0.45;
          const d = Math.hypot(cx - g.x, cy - g.y);
          if (d < bestDist) {
            bestDist = d;
            best = { cx, cy };
          }
        }
        if (best) {
          g.vx += (best.cx - g.x) * 7.5 * dt;
        }
      }

      g.x += (g.vx - this.scrollSpeed * 0.65) * dt;
      g.y += g.vy * dt;
      g.rot += g.vrot * dt;

      let hitChimney = false;
      for (const h of this.houses) {
        if (h.delivered) continue;
        const chimTop = groundY - h.h - h.roofH - h.chimneyH * 0.45;
        const chimCenterX = h.chimneyX + h.chimneyW / 2;
        if (
          Math.abs(g.x - chimCenterX) < h.chimneyW * 0.85 &&
          g.y >= chimTop - 16 &&
          g.y <= chimTop + 44
        ) {
          hitChimney = true;
          h.delivered = true;
          h.cheerAnim = 1.0;
          this.delivered += 1;
          this.combo += 1;
          this.maxCombo = Math.max(this.maxCombo, this.combo);

          const mult = Math.min(5, 1 + Math.floor(this.combo / 3));
          const basePts = h.isGolden ? 300 : 100;
          const feverMul = this.feverTimer > 0 ? 2 : 1;
          const pts = basePts * mult * feverMul;
          this.score += pts;

          if (h.isGolden) {
            this.goldenDelivered += 1;
            this.timeLeft = Math.min(99, this.timeLeft + 4);
            this._spawnFloat(chimCenterX, chimTop - 22, `🌟 GOLDEN +${pts} (+4s)!`, '#fde047');
            this._spawnSparkles(chimCenterX, chimTop, '#fde047', 26);
          } else {
            this._spawnFloat(chimCenterX, chimTop - 18, `🎁 +${pts}${this.combo >= 3 ? ` (${this.combo}×)` : ''}`, '#fef08a');
            this._spawnSparkles(chimCenterX, chimTop, g.pal.box, 16);
            this._spawnSparkles(chimCenterX, chimTop, '#fde047', 10);
          }

          if (this.combo > 0 && this.combo % 5 === 0 && this.feverTimer <= 0.5) {
            this.feverTimer = 6.5;
            this.audio.playFever();
            this.showToast('🌈 AURORA FEVER! Double Gifts & 2× Score!');
          } else {
            this.audio.playDelivery(this.combo, h.isGolden);
          }
          break;
        }
      }

      if (hitChimney) {
        this.gifts.splice(i, 1);
      } else if (g.y >= groundY - 8) {
        // Soft snowy plop
        this._spawnSparkles(g.x, groundY - 6, '#e0f2fe', 7);
        this.gifts.splice(i, 1);
      }
    }

    this._syncHud();
  }

  _scrollHouses(dx) {
    for (const h of this.houses) {
      h.x -= dx;
      h.chimneyX -= dx;
      if (h.cheerAnim > 0) h.cheerAnim = Math.max(0, h.cheerAnim - 0.025);
    }
    this.nextHouseX -= dx;
    while (this.houses.length && this.houses[0].x + this.houses[0].w < -120) {
      this.houses.shift();
    }
    while (this.nextHouseX < this.width + 480) {
      this._spawnHouse();
    }
  }

  _finishRun() {
    this.phase = 'gameover';
    this.audio.playFinish();
    const finalScore = Math.round(this.score);
    this.save.bestScore = Math.max(this.save.bestScore, finalScore);
    this.save.bestDelivered = Math.max(this.save.bestDelivered, this.delivered);
    this.save.bestCombo = Math.max(this.save.bestCombo, this.maxCombo);

    const entry = {
      name: this.cloud.isSignedIn() ? this.cloud.profile.username : 'Jolly Santa',
      avatarId: this.cloud.profile?.avatar_id || this.selectedAvatar || 'spire',
      score: finalScore,
      delivered: this.delivered,
      combo: this.maxCombo,
      at: Date.now(),
    };
    const list = Array.isArray(this.save.history) ? [...this.save.history, entry] : [entry];
    list.sort((a, b) => (b.score - a.score) || (b.delivered - a.delivered));
    this.save.history = list.slice(0, 10);
    try {
      window.localStorage?.setItem(LOCAL_SAVE_KEY, JSON.stringify(this.save));
    } catch (_) {}

    this._uploadScore(finalScore);

    document.getElementById('end-rank').textContent = getChristmasRank(finalScore);
    document.getElementById('end-stats').textContent =
      `Score ${finalScore.toLocaleString()} · Gifts Delivered ${this.delivered} · Golden Chimneys ${this.goldenDelivered} · Max Streak ${this.maxCombo}×`;
    this.elEnd?.classList.remove('hidden');
    this._syncHud();
  }

  _render() {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const groundY = H - 34;

    // 1. Enchanted Christmas Eve Night Sky
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#07112b');
    sky.addColorStop(0.55, '#10244a');
    sky.addColorStop(1, '#1e3a5f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // 2. Flowing Northern Lights (Aurora Borealis — Rainbow in Fever Mode!)
    ctx.save();
    for (let band = 0; band < 3; band += 1) {
      ctx.beginPath();
      const baseY = H * (0.14 + band * 0.08);
      ctx.moveTo(0, baseY);
      for (let x = 0; x <= W; x += 48) {
        const y = baseY + Math.sin(x * 0.005 + this.time * (0.8 + band * 0.25) + band) * 32;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, baseY + 115);
      ctx.lineTo(0, baseY + 115);
      ctx.closePath();
      const ag = ctx.createLinearGradient(0, baseY - 30, 0, baseY + 115);
      if (this.feverTimer > 0) {
        const cols = ['rgba(250,204,21,0.34)', 'rgba(244,114,182,0.30)', 'rgba(56,189,248,0.32)'];
        ag.addColorStop(0, cols[band]);
      } else {
        const cols = ['rgba(52,211,153,0.26)', 'rgba(56,189,248,0.20)', 'rgba(167,139,250,0.16)'];
        ag.addColorStop(0, cols[band]);
      }
      ag.addColorStop(1, 'rgba(16, 36, 74, 0)');
      ctx.fillStyle = ag;
      ctx.fill();
    }
    ctx.restore();

    // 3. Twinkling stars & luminous Christmas moon
    for (const st of this.stars) {
      const a = 0.35 + 0.55 * Math.sin(this.time * 2.2 + st.phase);
      ctx.fillStyle = `rgba(254, 249, 195, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(st.x * W, st.y * H, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    const moonX = W * 0.84;
    const moonY = H * 0.17;
    const mg = ctx.createRadialGradient(moonX, moonY, 18, moonX, moonY, 120);
    mg.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
    mg.addColorStop(0.35, 'rgba(253, 224, 71, 0.28)');
    mg.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 34, 0, Math.PI * 2);
    ctx.fill();

    // 4. Distant snow-capped Alpine silhouette hills
    ctx.fillStyle = '#0e1d3c';
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    for (let x = 0; x <= W; x += 60) {
      const y = groundY - 125 - Math.sin((x + this.distance * 0.12) * 0.005) * 44 - Math.cos((x + this.distance * 0.12) * 0.011) * 20;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, groundY);
    ctx.closePath();
    ctx.fill();

    // 5. Snowy village houses & glowing chimneys
    for (const h of this.houses) {
      const topY = groundY - h.h;
      // Optional snow-covered pine beside house
      if (h.hasTree) {
        const tx = h.x - 24;
        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.moveTo(tx, groundY - 76);
        ctx.lineTo(tx - 24, groundY - 10);
        ctx.lineTo(tx + 24, groundY - 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(tx, groundY - 76);
        ctx.lineTo(tx - 11, groundY - 52);
        ctx.lineTo(tx + 11, groundY - 52);
        ctx.closePath();
        ctx.fill();
      }

      // Chimney (drawn behind pitched roof rim)
      const chimTop = topY - h.roofH - h.chimneyH * 0.45;
      ctx.fillStyle = h.isGolden ? '#d97706' : '#7f1d1d';
      ctx.fillRect(h.chimneyX, chimTop, h.chimneyW, h.chimneyH + h.roofH * 0.6);
      ctx.fillStyle = h.isGolden ? '#fde047' : '#f1f5f9';
      ctx.fillRect(h.chimneyX - 4, chimTop - 5, h.chimneyW + 8, 9);

      // Pulsing target beacon ring above undelivered chimneys!
      if (!h.delivered) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 5.2 + h.x * 0.02);
        const cx = h.chimneyX + h.chimneyW / 2;
        const glow = ctx.createRadialGradient(cx, chimTop - 6, 4, cx, chimTop - 6, h.isGolden ? 42 : 28);
        glow.addColorStop(0, h.isGolden ? `rgba(253, 224, 71, ${0.75 * pulse + 0.2})` : `rgba(251, 146, 60, ${0.55 * pulse + 0.15})`);
        glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, chimTop - 6, h.isGolden ? 42 : 28, 0, Math.PI * 2);
        ctx.fill();
        if (h.isGolden) {
          ctx.font = 'bold 18px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('⭐', cx, chimTop - 16 - pulse * 6);
        }
      }

      // House body
      ctx.fillStyle = h.palette.wall;
      ctx.fillRect(h.x, topY, h.w, h.h);

      // Steep pitched roof with snowy blanket
      ctx.fillStyle = h.palette.roof;
      ctx.beginPath();
      ctx.moveTo(h.x - 10, topY + 2);
      ctx.lineTo(h.x + h.w / 2, topY - h.roofH);
      ctx.lineTo(h.x + h.w + 10, topY + 2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(h.x - 10, topY + 2);
      ctx.lineTo(h.x + h.w / 2, topY - h.roofH);
      ctx.lineTo(h.x + h.w + 10, topY + 2);
      ctx.stroke();

      // Warm glowing cozy cottage windows (extra bright & festive once gift delivered!)
      const cols = Math.max(2, Math.floor(h.w / 52));
      const gap = h.w / (cols + 1);
      for (let c = 1; c <= cols; c += 1) {
        const wx = h.x + gap * c - 13;
        const wy = topY + 26;
        ctx.fillStyle = h.delivered ? '#fef08a' : '#f59e0b';
        ctx.fillRect(wx, wy, 26, 30);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.strokeRect(wx, wy, 26, 30);
        ctx.beginPath();
        ctx.moveTo(wx + 13, wy);
        ctx.lineTo(wx + 13, wy + 30);
        ctx.moveTo(wx, wy + 15);
        ctx.lineTo(wx + 26, wy + 15);
        ctx.stroke();
      }

      // Festive roofline string lights when delivered!
      if (h.delivered) {
        const bulbs = ['#ef4444', '#fde047', '#34d399', '#38bdf8'];
        for (let b = 0; b < 6; b += 1) {
          const bx = h.x + 12 + (b / 5) * (h.w - 24);
          ctx.fillStyle = bulbs[(b + Math.floor(this.time * 4)) % bulbs.length];
          ctx.beginPath();
          ctx.arc(bx, topY + 8, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 6. Deep snowy village ground blanket
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, groundY, W, H - groundY);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, groundY, W, 10);

    // 7. Floating Candy Stars & Hot Cocoa treats
    for (const tr of this.treats) {
      const ty = tr.y + Math.sin(this.time * 4 + tr.bob) * 10;
      const g = ctx.createRadialGradient(tr.x, ty, 4, tr.x, ty, 30);
      g.addColorStop(0, tr.kind === 'cocoa' ? 'rgba(56,189,248,0.65)' : 'rgba(253,224,71,0.72)');
      g.addColorStop(1, 'rgba(253,224,71,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(tr.x, ty, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tr.kind === 'cocoa' ? '☕' : '⭐', tr.x, ty);
    }

    // 8. Playful snowball clouds
    for (const cl of this.clouds) {
      ctx.save();
      ctx.fillStyle = 'rgba(203, 213, 225, 0.88)';
      ctx.beginPath();
      ctx.arc(cl.x - 16, cl.y + 4, 20, 0, Math.PI * 2);
      ctx.arc(cl.x + 16, cl.y + 4, 18, 0, Math.PI * 2);
      ctx.arc(cl.x, cl.y - 6, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(cl.x - 7, cl.y - 2, 3, 0, Math.PI * 2);
      ctx.arc(cl.x + 7, cl.y - 2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 9. Dropped Ribboned Gift Boxes
    for (const g of this.gifts) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.rot);
      const s = g.size;
      ctx.fillStyle = g.pal.box;
      ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.fillStyle = g.pal.ribbon;
      ctx.fillRect(-3.5, -s / 2, 7, s);
      ctx.fillRect(-s / 2, -3.5, s, 7);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-s / 2, -s / 2, s, s);
      ctx.restore();
    }

    // 10. Santa's Sleigh & Glowing-Nose Rudolph!
    this._drawSleighAndRudolph(ctx);

    // 11. Sparkles, Snowflakes & Floating Score Popups
    for (const p of this.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    for (const s of this.snowflakes) {
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const f of this.floats) {
      const a = Math.min(1, (f.life / f.maxLife) * 1.5);
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = '900 22px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#07112b';
      ctx.lineWidth = 5;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  _drawSleighAndRudolph(ctx) {
    const sx = this.sleigh.x;
    const sy = this.sleigh.y + (this.wobbleTimer > 0 ? Math.sin(this.time * 42) * 6 : 0);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(this.sleigh.tilt);

    // Golden reins connecting sleigh to Rudolph
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, -2);
    ctx.lineTo(66, -4 + Math.sin(this.time * 9) * 3);
    ctx.stroke();

    // Sleigh golden runners
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-42, 18);
    ctx.lineTo(24, 18);
    ctx.quadraticCurveTo(36, 18, 38, 6);
    ctx.stroke();

    // Gift sack in back
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(-22, -4, 15, 0, Math.PI * 2);
    ctx.fill();

    // Red wooden sleigh hull
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-36, 12);
    ctx.lineTo(24, 12);
    ctx.quadraticCurveTo(32, 0, 22, -10);
    ctx.lineTo(-28, -6);
    ctx.quadraticCurveTo(-40, 2, -36, 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Santa Claus!
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, -10, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(2, -21, 7.5, 0, Math.PI * 2);
    ctx.fill();
    // White fluffy beard & Santa hat
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(6, -17, 6, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-6, -25);
    ctx.lineTo(9, -25);
    ctx.lineTo(-10, -34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-10, -34, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Rudolph the Red-Nosed Reindeer leaping ahead!
    const rx = 74;
    const ry = -2 + Math.sin(this.time * 10) * 4;
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.ellipse(rx, ry, 18, 9, -0.08, 0, Math.PI * 2);
    ctx.fill();
    // Neck & head
    ctx.beginPath();
    ctx.ellipse(rx + 18, ry - 10, 10, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
    // Antlers
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(rx + 15, ry - 15);
    ctx.lineTo(rx + 12, ry - 27);
    ctx.moveTo(rx + 14, ry - 21);
    ctx.lineTo(rx + 21, ry - 25);
    ctx.stroke();
    // Glowing bright red nose!
    const ng = ctx.createRadialGradient(rx + 28, ry - 10, 1, rx + 28, ry - 10, 18);
    ng.addColorStop(0, 'rgba(239, 68, 68, 0.95)');
    ng.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(rx + 28, ry - 10, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff2a2a';
    ctx.beginPath();
    ctx.arc(rx + 28, ry - 10, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _syncHud() {
    if (this.elHudScore) this.elHudScore.textContent = Math.round(this.score).toLocaleString();
    if (this.elHudDelivered) this.elHudDelivered.textContent = String(this.delivered);
    if (this.elHudCombo) this.elHudCombo.textContent = `${this.combo}×`;
    if (this.elHudTime) this.elHudTime.textContent = `${Math.ceil(this.timeLeft)}s`;
    if (this.elHudBuff) {
      const b = [];
      if (this.feverTimer > 0) b.push(`🌈 FEVER ${Math.ceil(this.feverTimer)}s`);
      if (this.magnetTimer > 0) b.push(`☕ MAGNET ${Math.ceil(this.magnetTimer)}s`);
      this.elHudBuff.textContent = b.length ? b.join(' · ') : '🎄 CHRISTMAS EVE';
    }
  }

  _renderEntryUi() {
    if (this.elEntryStats) {
      this.elEntryStats.textContent = `BEST ${this.save.bestScore.toLocaleString()} · MOST GIFTS ${this.save.bestDelivered} · MAX STREAK ${this.save.bestCombo}×`;
    }
    const signed = this.cloud.isSignedIn();
    const av = getAvatarMeta(this.cloud.profile?.avatar_id || 'spire');
    if (this.elEntryAvatar) this.elEntryAvatar.textContent = av.glyph;
    if (this.elEntryName) this.elEntryName.textContent = signed ? this.cloud.profile.username : 'Jolly Santa';
    if (this.elEntrySub) this.elEntrySub.textContent = signed ? '☁ Cloud Synced' : 'Local Save';
    if (this.elBtnEntryAuth) this.elBtnEntryAuth.textContent = signed ? 'Profile' : 'Sign In';
  }

  async _initCloud() {
    const res = await this.cloud.restoreSession();
    if (res?.signedIn) this._renderEntryUi();
  }

  async _uploadScore(finalScore) {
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
          p_score: finalScore,
          p_stage: Math.max(1, this.delivered),
          p_cleared: this.delivered >= 15,
          p_clear_time_ms: null,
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
        `Best Score: ${this.save.bestScore.toLocaleString()} · Most Gifts Delivered: ${this.save.bestDelivered}`;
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
    this.showToast(`Merry Christmas, ${this.cloud.profile?.username || vu.username}!`);
  }

  _renderLocalLeaderboard() {
    const entries = Array.isArray(this.save.history) ? this.save.history : [];
    if (!entries.length) {
      return '<div class="lb-empty">No sleigh runs recorded yet. Deliver gifts to claim <strong>#1</strong>!</div>';
    }
    return `<table class="lb-table">
      <thead><tr><th>Rank</th><th>Santa</th><th>Score</th><th>Gifts</th><th>Streak</th></tr></thead>
      <tbody>${entries.map((r, i) => {
        const av = getAvatarMeta(r.avatarId);
        return `<tr class="${i === 0 ? 'is-self' : ''}">
          <td>#${i + 1}</td>
          <td>${av.glyph} ${escapeHtml(r.name)}</td>
          <td><strong>${Number(r.score).toLocaleString()}</strong></td>
          <td>${r.delivered}</td>
          <td>${r.combo}×</td>
        </tr>`;
      }).join('')}</tbody>
    </table>`;
  }

  async _openLbModal() {
    this.elLbModal?.classList.remove('hidden');
    if (!this.elLbContent) return;
    this.elLbContent.innerHTML = this._renderLocalLeaderboard();
    if (!this.cloud.isSignedIn()) return;
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 2800);
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/game_leaderboard?game_id=eq.${GAME_ID}&order=rank.asc&limit=20`,
        { headers: { apikey: SUPABASE_PUBLISHABLE_KEY }, signal: ctrl.signal },
      );
      clearTimeout(t);
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length) {
          const myUid = this.cloud.getUserId();
          this.elLbContent.innerHTML = `<table class="lb-table">
            <thead><tr><th>Rank</th><th>Santa</th><th>Best Score</th><th>Gifts</th></tr></thead>
            <tbody>${rows.map((r) => {
              const av = getAvatarMeta(r.avatar_id);
              const self = myUid && r.user_id === myUid;
              return `<tr class="${self ? 'is-self' : ''}"><td>#${r.rank}</td><td>${av.glyph} ${escapeHtml(r.username)}</td><td><strong>${Number(r.best_score).toLocaleString()}</strong></td><td>${r.best_stage}</td></tr>`;
            }).join('')}</tbody>
          </table>`;
        }
      }
    } catch (_) {}
  }

  showToast(text) {
    if (!this.elToast) return;
    this.elToast.textContent = text;
    this.elToast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.elToast.classList.remove('show'), 2300);
  }

  _loop() {
    const tick = (now) => {
      const dt = clamp((now - this._lastNow) / 1000, 0.001, 0.05);
      this._lastNow = now;
      this.stepSim(dt);
      this._render();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  runSelfTests() {
    const results = {};
    const prevSave = JSON.stringify(this.save);

    this.startRun();
    const bootOk = this.phase === 'playing' && this.houses.length >= 4 && this.timeLeft === ROUND_SECONDS;
    results.village_spawn_and_boot = { pass: bootOk, detail: `houses=${this.houses.length}` };

    const dropped = this.dropGift();
    const dropOk = dropped && this.gifts.length === 1;
    results.gift_drop_physics = { pass: dropOk, detail: `gifts=${this.gifts.length}` };

    // Place a gift right over the first house's chimney to verify delivery + combo + score
    const h = this.houses[0];
    const groundY = this.height - 34;
    const chimTop = groundY - h.h - h.roofH - h.chimneyH * 0.45;
    this.gifts[0].x = h.chimneyX + h.chimneyW / 2;
    this.gifts[0].y = chimTop;
    this.stepSim(0.016);
    const delivOk = this.delivered === 1 && this.score >= 100 && this.combo === 1 && h.delivered;
    results.chimney_delivery_and_scoring = { pass: delivOk, detail: `delivered=${this.delivered}, score=${this.score}` };

    // Trigger 5x combo to verify Aurora Fever activation
    this.combo = 4;
    const h2 = this.houses[1];
    h2.delivered = false;
    this.gifts.push({
      x: h2.chimneyX + h2.chimneyW / 2,
      y: groundY - h2.h - h2.roofH - h2.chimneyH * 0.45,
      vx: 0, vy: 50, size: 24, rot: 0, vrot: 0, pal: GIFT_PALETTES[0],
    });
    this.stepSim(0.016);
    const feverOk = this.feverTimer > 5 && this.combo === 5;
    results.aurora_fever_trigger = { pass: feverOk, detail: `combo=${this.combo}, fever=${this.feverTimer.toFixed(1)}s` };

    this.save = JSON.parse(prevSave);
    this.phase = 'title';
    this.elHud?.classList.add('hidden');
    this.elEnd?.classList.add('hidden');
    this.elTitle?.classList.remove('hidden');
    this._renderEntryUi();
    return results;
  }

  _exposeDebug() {
    window.__sleighDrop = {
      app: this,
      runSelfTests: () => this.runSelfTests(),
    };
  }
}

const boot = () => {
  if (window.__sleighDropBooted) return;
  window.__sleighDropBooted = true;
  new SleighDropApp();
};

if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
