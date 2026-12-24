/**
 * Noel Merge — Snow Globe Christmas Physics Merge Game (Suika-Style)
 * Drop glossy Christmas ornaments into an enchanted glass snow globe, bounce and roll
 * with sub-stepped 2D circle physics, merge matching pairs up to Jolly Santa Claus!
 */

import { NoelAudio } from './audio.js';
import { ORNAMENT_TIERS, buildOrnamentSprites } from './ornaments.js';
import {
  AVATARS,
  CosmosCloudClient,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  getAvatarMeta,
  validatePassword,
  validateUsername,
} from '../../../shared/supabase.js';

const LOCAL_SAVE_KEY = 'noel_merge_save_v1';
const GAME_ID = 'noel-merge';

// Logical Snow Globe Playfield dimensions
const BOX_W = 430;
const BOX_H = 540;
const WALL_PAD = 14;
const DANGER_Y = 104;
const DROP_Y = 54;
const GRAVITY = 1380;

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
        highestTier: Number(p.highestTier) || 0,
        santasCrafted: Number(p.santasCrafted) || 0,
        history: Array.isArray(p.history) ? p.history.slice(0, 10) : [],
      };
    }
  } catch (_) {}
  return { bestScore: 0, highestTier: 0, santasCrafted: 0, history: [] };
}

class NoelMergeApp {
  constructor() {
    this.canvas = document.getElementById('globe-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.audio = new NoelAudio();
    this.cloud = new CosmosCloudClient();
    this.save = loadLocalSave();
    this.sprites = buildOrnamentSprites();

    this.phase = 'title'; // 'title' | 'playing' | 'gameover'
    this.time = 0;

    // Gameplay state
    this.bodies = [];
    this.particles = [];
    this.floats = [];
    this.snow = [];
    this.nextUid = 1;
    this.score = 0;
    this.highestTier = 0;
    this.mergesCount = 0;
    this.santasCrafted = 0;
    this.shakesLeft = 2;
    this.shakeAnim = 0;
    this.dangerTimer = 0;

    this.aimX = BOX_W / 2;
    this.currentTier = 0;
    this.nextTier = 1;
    this.dropCooldown = 0;
    this.chainCount = 0;
    this.chainResetTimer = 0;
    this.keys = { left: false, right: false };

    this.authMode = 'login';
    this.selectedAvatar = 'spire';

    this._seedSnow();
    this._setupCanvas();
    this._cacheDom();
    this._bindEvents();
    this._renderEvolutionStrip();
    this._initCloud();
    this._renderEntryUi();
    this._seedDemoScene();
    this._exposeDebug();

    this._lastNow = performance.now();
    this._loop();
  }

  _seedSnow() {
    this.snow = [];
    for (let i = 0; i < 65; i += 1) {
      this.snow.push({
        x: Math.random() * BOX_W,
        y: Math.random() * BOX_H,
        r: 1.2 + Math.random() * 2.5,
        vy: 20 + Math.random() * 40,
        phase: Math.random() * 6,
      });
    }
  }

  _setupCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = BOX_W * dpr;
    this.canvas.height = BOX_H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _cacheDom() {
    this.elTitle = document.getElementById('title-overlay');
    this.elShell = document.getElementById('game-shell');
    this.elEnd = document.getElementById('end-overlay');
    this.elAuthModal = document.getElementById('auth-overlay');
    this.elLbModal = document.getElementById('lb-overlay');
    this.elLbContent = document.getElementById('lb-content');
    this.elToast = document.getElementById('toast');

    this.elScore = document.getElementById('hud-score');
    this.elBest = document.getElementById('hud-best');
    this.elTier = document.getElementById('hud-tier');
    this.elNextBox = document.getElementById('next-preview');
    this.elBtnShake = document.getElementById('btn-shake');
    this.elEvoList = document.getElementById('evo-list');

    this.elEntryStats = document.getElementById('entry-stats');
    this.elEntryAvatar = document.getElementById('entry-avatar');
    this.elEntryName = document.getElementById('entry-name');
    this.elEntrySub = document.getElementById('entry-sub');
    this.elBtnEntryAuth = document.getElementById('btn-entry-auth');
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (this._isModalOpen()) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = true;
      if (e.code === 'Space' && this.phase === 'playing') {
        e.preventDefault();
        this.dropCurrentOrnament();
      }
      if (e.code === 'KeyS' && this.phase === 'playing') {
        this.triggerSnowShake();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
    });

    const mapPointerX = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * BOX_W;
      const r = ORNAMENT_TIERS[this.currentTier].r;
      this.aimX = clamp(x, WALL_PAD + r + 2, BOX_W - WALL_PAD - r - 2);
    };

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.phase !== 'playing') return;
      mapPointerX(e);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.phase !== 'playing') return;
      this.audio.unlock();
      mapPointerX(e);
      this.dropCurrentOrnament();
    });

    document.getElementById('btn-start')?.addEventListener('click', () => {
      this.audio.unlock();
      this.startRun();
    });
    this.elBtnShake?.addEventListener('click', () => this.triggerSnowShake());
    document.getElementById('btn-hud-restart')?.addEventListener('click', () => this.startRun());
    document.getElementById('btn-hud-home')?.addEventListener('click', () => {
      this.phase = 'title';
      this.elShell?.classList.add('hidden');
      this.elEnd?.classList.add('hidden');
      this.elTitle?.classList.remove('hidden');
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
      this.elShell?.classList.add('hidden');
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

  _pickDropTier() {
    // Classic Suika pool: tiers 0..4 weighted gently toward smaller baubles
    const weights = [30, 26, 20, 14, 10];
    const total = weights.reduce((a, b) => a + b, 0);
    let roll = Math.random() * total;
    for (let i = 0; i < weights.length; i += 1) {
      roll -= weights[i];
      if (roll <= 0) return i;
    }
    return 0;
  }

  _seedDemoScene() {
    this.bodies = [];
    const demo = [
      { tier: 5, x: 150, y: 450 },
      { tier: 6, x: 270, y: 445 },
      { tier: 3, x: 215, y: 365 },
      { tier: 4, x: 112, y: 360 },
      { tier: 2, x: 318, y: 350 },
    ];
    for (const d of demo) {
      this._spawnBody(d.tier, d.x, d.y);
    }
  }

  _spawnBody(tier, x, y, vx = 0, vy = 0) {
    const def = ORNAMENT_TIERS[tier];
    const b = {
      uid: this.nextUid++,
      tier,
      r: def.r,
      mass: def.r * def.r,
      x,
      y,
      vx,
      vy,
      rot: (Math.random() - 0.5) * 0.4,
      vrot: 0,
      age: 0,
      popAnim: 1.0,
    };
    this.bodies.push(b);
    return b;
  }

  startRun() {
    this.phase = 'playing';
    this.bodies = [];
    this.particles = [];
    this.floats = [];
    this.score = 0;
    this.highestTier = 0;
    this.mergesCount = 0;
    this.santasCrafted = 0;
    this.shakesLeft = 2;
    this.shakeAnim = 0;
    this.dangerTimer = 0;
    this.dropCooldown = 0;
    this.chainCount = 0;
    this.chainResetTimer = 0;
    this.aimX = BOX_W / 2;
    this.currentTier = 0;
    this.nextTier = 1;

    this.elTitle?.classList.add('hidden');
    this.elEnd?.classList.add('hidden');
    this.elShell?.classList.remove('hidden');
    this.audio.playShake();
    this._syncHud();
    this.showToast('🎄 Drop matching ornaments to merge up to Jolly Santa!');
  }

  dropCurrentOrnament() {
    if (this.phase !== 'playing' || this.dropCooldown > 0) return false;
    const def = ORNAMENT_TIERS[this.currentTier];
    const x = clamp(this.aimX, WALL_PAD + def.r + 2, BOX_W - WALL_PAD - def.r - 2);
    this._spawnBody(this.currentTier, x, DROP_Y, (Math.random() - 0.5) * 18, 40);
    this.audio.playDrop();
    this.dropCooldown = 0.34;
    this.currentTier = this.nextTier;
    this.nextTier = this._pickDropTier();
    this._syncHud();
    return true;
  }

  triggerSnowShake() {
    if (this.phase !== 'playing' || this.shakesLeft <= 0 || this.shakeAnim > 0) return false;
    this.shakesLeft -= 1;
    this.shakeAnim = 0.65;
    this.audio.playShake();
    for (const b of this.bodies) {
      b.vy -= 260 + Math.random() * 140;
      b.vx += (Math.random() - 0.5) * 260;
    }
    this._spawnSparkles(BOX_W / 2, BOX_H / 2, '#e0f2fe', 26);
    this.showToast('❄ Snow Globe Shaken! Watch for chain merges!');
    this._syncHud();
    return true;
  }

  _spawnSparkles(x, y, color, count = 16) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 170;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 45,
        r: 2 + Math.random() * 3.8,
        color,
        life: 0.42 + Math.random() * 0.4,
        maxLife: 0.82,
      });
    }
  }

  _spawnFloat(x, y, text, color = '#fde047') {
    this.floats.push({ x, y, text, color, life: 1.0, maxLife: 1.0 });
  }

  stepPhysics(dt) {
    this.time += dt;

    // Gentle internal snow globe flurry
    for (const s of this.snow) {
      s.y += (s.vy + (this.shakeAnim > 0 ? 180 : 0)) * dt;
      s.x += Math.sin(this.time * 1.8 + s.phase) * 18 * dt;
      if (s.y > BOX_H) { s.y = -4; s.x = Math.random() * BOX_W; }
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy += 280 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floats.length - 1; i >= 0; i -= 1) {
      const f = this.floats[i];
      f.life -= dt;
      f.y -= 48 * dt;
      if (f.life <= 0) this.floats.splice(i, 1);
    }

    if (this.phase === 'playing') {
      if (this.dropCooldown > 0) this.dropCooldown = Math.max(0, this.dropCooldown - dt);
      if (this.shakeAnim > 0) this.shakeAnim = Math.max(0, this.shakeAnim - dt);
      if (this.chainResetTimer > 0) {
        this.chainResetTimer = Math.max(0, this.chainResetTimer - dt);
        if (this.chainResetTimer === 0) this.chainCount = 0;
      }

      const r = ORNAMENT_TIERS[this.currentTier].r;
      if (this.keys.left) this.aimX -= 320 * dt;
      if (this.keys.right) this.aimX += 320 * dt;
      this.aimX = clamp(this.aimX, WALL_PAD + r + 2, BOX_W - WALL_PAD - r - 2);
    }

    // Sub-stepped 2D Circle Physics (6 substeps -> crisp, rock-solid non-jittery stacking!)
    const substeps = 6;
    const sdt = dt / substeps;
    const minX = WALL_PAD;
    const maxX = BOX_W - WALL_PAD;
    const floorY = BOX_H - WALL_PAD;

    for (let step = 0; step < substeps; step += 1) {
      for (const b of this.bodies) {
        b.age += sdt;
        if (b.popAnim > 0) b.popAnim = Math.max(0, b.popAnim - sdt * 4.2);
        b.vy += GRAVITY * sdt;
        b.vx *= 0.996;
        b.vy *= 0.998;
        b.x += b.vx * sdt;
        b.y += b.vy * sdt;
        b.rot += b.vrot * sdt;
        b.vrot *= 0.985;

        // Walls & Floor constraints
        if (b.x - b.r < minX) {
          b.x = minX + b.r;
          b.vx = Math.abs(b.vx) * 0.32;
        } else if (b.x + b.r > maxX) {
          b.x = maxX - b.r;
          b.vx = -Math.abs(b.vx) * 0.32;
        }
        if (b.y + b.r > floorY) {
          b.y = floorY - b.r;
          b.vy = -Math.abs(b.vy) * 0.24;
          b.vx *= 0.92;
          b.vrot = b.vx / Math.max(12, b.r);
        }
      }

      // Circle-circle collisions & same-tier merging!
      const mergedUids = new Set();
      const pendingSpawns = [];

      for (let i = 0; i < this.bodies.length; i += 1) {
        const a = this.bodies[i];
        if (mergedUids.has(a.uid)) continue;
        for (let j = i + 1; j < this.bodies.length; j += 1) {
          const b = this.bodies[j];
          if (mergedUids.has(b.uid)) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distSq = dx * dx + dy * dy;
          const minDist = a.r + b.r;

          if (distSq < minDist * minDist) {
            // Merge matching ornaments (up to Santa tier 10!)
            if (this.phase === 'playing' && a.tier === b.tier && a.tier < ORNAMENT_TIERS.length - 1) {
              mergedUids.add(a.uid);
              mergedUids.add(b.uid);
              pendingSpawns.push({
                tier: a.tier + 1,
                x: (a.x + b.x) * 0.5,
                y: (a.y + b.y) * 0.5,
                vx: (a.vx + b.vx) * 0.25,
                vy: Math.min(-90, (a.vy + b.vy) * 0.2 - 75),
              });
              break;
            }

            const dist = Math.sqrt(distSq) || 0.001;
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;
            const totalMass = a.mass + b.mass;
            const ratioA = b.mass / totalMass;
            const ratioB = a.mass / totalMass;

            a.x -= nx * overlap * ratioA;
            a.y -= ny * overlap * ratioA;
            b.x += nx * overlap * ratioB;
            b.y += ny * overlap * ratioB;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal < 0) {
              const e = 0.22;
              const jImp = (-(1 + e) * velAlongNormal) / (1 / a.mass + 1 / b.mass);
              const ix = jImp * nx;
              const iy = jImp * ny;
              a.vx -= ix / a.mass;
              a.vy -= iy / a.mass;
              b.vx += ix / b.mass;
              b.vy += iy / b.mass;

              // Subtle tangential roll friction
              const tx = -ny;
              const ty = nx;
              const vt = rvx * tx + rvy * ty;
              a.vrot += (vt * 0.012) / a.r;
              b.vrot -= (vt * 0.012) / b.r;
            }
          }
        }
      }

      if (mergedUids.size > 0) {
        this.bodies = this.bodies.filter((b) => !mergedUids.has(b.uid));
        for (const sp of pendingSpawns) {
          const nb = this._spawnBody(sp.tier, sp.x, sp.y, sp.vx, sp.vy);
          const def = ORNAMENT_TIERS[sp.tier];
          this.mergesCount += 1;
          this.chainCount += 1;
          this.chainResetTimer = 1.4;
          this.highestTier = Math.max(this.highestTier, sp.tier);

          const chainMul = Math.min(4, 1 + (this.chainCount - 1) * 0.5);
          const pts = Math.round(def.points * chainMul);
          this.score += pts;

          this.audio.playMerge(sp.tier, this.chainCount);
          this._spawnSparkles(nb.x, nb.y, def.bg1, sp.tier >= 8 ? 32 : 16);
          this._spawnSparkles(nb.x, nb.y, '#fde047', sp.tier >= 8 ? 24 : 10);

          const label = this.chainCount >= 2
            ? `${def.emoji} +${pts} (${this.chainCount}× CHAIN!)`
            : `${def.emoji} +${pts}`;
          this._spawnFloat(nb.x, nb.y - def.r * 0.5, label, '#fde047');

          if (sp.tier === ORNAMENT_TIERS.length - 1) {
            this.santasCrafted += 1;
            this.showToast('🎅 HO HO HO! JOLLY SANTA CLAUS CRAFTED! +3,000!');
          }
          this._syncHud();
        }
      }
    }

    // Check overflow line with generous 2.5s grace timer on settled ornaments
    if (this.phase === 'playing') {
      const overflowing = this.bodies.some((b) => b.age > 1.35 && b.y - b.r < DANGER_Y);
      if (overflowing) {
        this.dangerTimer += dt;
        if (this.dangerTimer >= 2.5) {
          this._finishRun();
        }
      } else {
        this.dangerTimer = Math.max(0, this.dangerTimer - dt * 2.5);
      }
    }
  }

  _finishRun() {
    this.phase = 'gameover';
    this.audio.playGameOver();
    const finalScore = Math.round(this.score);
    this.save.bestScore = Math.max(this.save.bestScore, finalScore);
    this.save.highestTier = Math.max(this.save.highestTier, this.highestTier);
    this.save.santasCrafted += this.santasCrafted;

    const topDef = ORNAMENT_TIERS[this.highestTier];
    const entry = {
      name: this.cloud.isSignedIn() ? this.cloud.profile.username : 'Globe Crafter',
      avatarId: this.cloud.profile?.avatar_id || this.selectedAvatar || 'spire',
      score: finalScore,
      topEmoji: topDef.emoji,
      topName: topDef.name,
      merges: this.mergesCount,
      at: Date.now(),
    };
    const list = Array.isArray(this.save.history) ? [...this.save.history, entry] : [entry];
    list.sort((a, b) => b.score - a.score);
    this.save.history = list.slice(0, 10);
    try {
      window.localStorage?.setItem(LOCAL_SAVE_KEY, JSON.stringify(this.save));
    } catch (_) {}

    this._uploadScore(finalScore);

    document.getElementById('end-title').textContent =
      this.highestTier >= 10 ? '🎅 Santa Claus Crafted!' : `Top Ornament: ${topDef.emoji} ${topDef.name}`;
    document.getElementById('end-stats').textContent =
      `Score ${finalScore.toLocaleString()} · Merges ${this.mergesCount} · Best Score ${this.save.bestScore.toLocaleString()}`;
    this.elEnd?.classList.remove('hidden');
  }

  _render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, BOX_W, BOX_H);

    ctx.save();
    if (this.shakeAnim > 0) {
      const mag = this.shakeAnim * 10;
      ctx.translate(Math.sin(this.time * 55) * mag, Math.cos(this.time * 48) * mag * 0.5);
    }

    // Cozy crystal snow globe interior backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, BOX_H);
    bg.addColorStop(0, '#0f2042');
    bg.addColorStop(0.65, '#19325c');
    bg.addColorStop(1, '#263a5e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, BOX_W, BOX_H);

    // Soft interior aurora & golden starlight bokeh
    const glow = ctx.createRadialGradient(BOX_W * 0.5, 130, 18, BOX_W * 0.5, 130, 220);
    glow.addColorStop(0, 'rgba(253, 224, 71, 0.16)');
    glow.addColorStop(0.5, 'rgba(56, 189, 248, 0.10)');
    glow.addColorStop(1, 'rgba(15, 32, 66, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, BOX_W, BOX_H);

    // Snowfall inside globe
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    for (const s of this.snow) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Overflow danger line
    ctx.save();
    ctx.setLineDash([8, 7]);
    ctx.strokeStyle = this.dangerTimer > 0
      ? `rgba(248, 113, 113, ${0.55 + 0.45 * Math.sin(this.time * 16)})`
      : 'rgba(253, 224, 71, 0.34)';
    ctx.lineWidth = this.dangerTimer > 0 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(WALL_PAD, DANGER_Y);
    ctx.lineTo(BOX_W - WALL_PAD, DANGER_Y);
    ctx.stroke();
    ctx.restore();

    if (this.dangerTimer > 0.1) {
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fca5a5';
      ctx.fillText(`⚠ OVERFLOW ${(2.5 - this.dangerTimer).toFixed(1)}s`, BOX_W - 18, DANGER_Y - 8);
    }

    // Aim guide & hovering ornament ready to drop
    if (this.phase === 'playing') {
      const def = ORNAMENT_TIERS[this.currentTier];
      ctx.save();
      ctx.setLineDash([5, 6]);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.aimX, DROP_Y + def.r);
      ctx.lineTo(this.aimX, BOX_H - WALL_PAD);
      ctx.stroke();
      ctx.restore();

      if (this.dropCooldown <= 0.08) {
        const sp = this.sprites[this.currentTier];
        const drawR = def.r + 6;
        ctx.drawImage(sp, this.aimX - drawR, DROP_Y - drawR, drawR * 2, drawR * 2);
      }
    }

    // Active ornaments inside the globe
    for (const b of this.bodies) {
      const sp = this.sprites[b.tier];
      const scale = 1 + Math.sin(b.popAnim * Math.PI) * 0.16;
      const drawR = (b.r + 6) * scale;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      ctx.drawImage(sp, -drawR, -drawR, drawR * 2, drawR * 2);
      ctx.restore();
    }

    // Snowy floor cushion & crystal glass walls
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, BOX_H - WALL_PAD, BOX_W, WALL_PAD);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(0, 0, WALL_PAD, BOX_H);
    ctx.fillRect(BOX_W - WALL_PAD, 0, WALL_PAD, BOX_H);

    // Sparkles & floating merge popups
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const f of this.floats) {
      const a = Math.min(1, (f.life / f.maxLife) * 1.5);
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = '900 18px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#180d14';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, clamp(f.x, 70, BOX_W - 70), f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, clamp(f.x, 70, BOX_W - 70), f.y);
      ctx.restore();
    }

    ctx.restore();
  }

  _renderEvolutionStrip() {
    if (!this.elEvoList) return;
    this.elEvoList.innerHTML = ORNAMENT_TIERS.map(
      (t) => `<div class="evo-item" data-evo-tier="${t.tier}">
        <span class="evo-em">${t.emoji}</span>
        <span class="evo-name">${escapeHtml(t.name)}</span>
      </div>`,
    ).join('');
  }

  _syncHud() {
    if (this.elScore) this.elScore.textContent = Math.round(this.score).toLocaleString();
    if (this.elBest) this.elBest.textContent = Math.max(this.save.bestScore, Math.round(this.score)).toLocaleString();
    const top = ORNAMENT_TIERS[this.highestTier];
    if (this.elTier) this.elTier.textContent = `${top.emoji} ${top.name}`;
    const nxt = ORNAMENT_TIERS[this.nextTier];
    if (this.elNextBox) this.elNextBox.innerHTML = `<span class="next-em">${nxt.emoji}</span><span>${escapeHtml(nxt.name)}</span>`;
    if (this.elBtnShake) {
      this.elBtnShake.textContent = `❄ Shake Globe (${this.shakesLeft})`;
      this.elBtnShake.disabled = this.shakesLeft <= 0;
    }
    if (this.elEvoList) {
      this.elEvoList.querySelectorAll('.evo-item').forEach((el) => {
        const tier = Number(el.getAttribute('data-evo-tier'));
        el.classList.toggle('unlocked', tier <= this.highestTier);
      });
    }
  }

  _renderEntryUi() {
    const top = ORNAMENT_TIERS[this.save.highestTier] || ORNAMENT_TIERS[0];
    if (this.elEntryStats) {
      this.elEntryStats.textContent = `BEST ${this.save.bestScore.toLocaleString()} · TOP ORNAMENT ${top.emoji} ${top.name.toUpperCase()} · SANTAS ${this.save.santasCrafted}`;
    }
    const signed = this.cloud.isSignedIn();
    const av = getAvatarMeta(this.cloud.profile?.avatar_id || 'spire');
    if (this.elEntryAvatar) this.elEntryAvatar.textContent = av.glyph;
    if (this.elEntryName) this.elEntryName.textContent = signed ? this.cloud.profile.username : 'Globe Crafter';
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
          p_stage: this.highestTier + 1,
          p_cleared: this.highestTier >= 10,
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
        `Best Score: ${this.save.bestScore.toLocaleString()} · Santas Crafted: ${this.save.santasCrafted}`;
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
      return '<div class="lb-empty">No snow globe records yet. Merge ornaments to claim <strong>#1</strong>!</div>';
    }
    return `<table class="lb-table">
      <thead><tr><th>Rank</th><th>Crafter</th><th>Score</th><th>Top</th></tr></thead>
      <tbody>${entries.map((r, i) => {
        const av = getAvatarMeta(r.avatarId);
        return `<tr class="${i === 0 ? 'is-self' : ''}">
          <td>#${i + 1}</td>
          <td>${av.glyph} ${escapeHtml(r.name)}</td>
          <td><strong>${Number(r.score).toLocaleString()}</strong></td>
          <td>${r.topEmoji || '🍬'} ${escapeHtml(r.topName || '')}</td>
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
            <thead><tr><th>Rank</th><th>Crafter</th><th>Best Score</th><th>Tier</th></tr></thead>
            <tbody>${rows.map((r) => {
              const av = getAvatarMeta(r.avatar_id);
              const self = myUid && r.user_id === myUid;
              return `<tr class="${self ? 'is-self' : ''}"><td>#${r.rank}</td><td>${av.glyph} ${escapeHtml(r.username)}</td><td><strong>${Number(r.best_score).toLocaleString()}</strong></td><td>${r.best_stage}/11</td></tr>`;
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
      const dt = clamp((now - this._lastNow) / 1000, 0.001, 0.04);
      this._lastNow = now;
      this.stepPhysics(dt);
      this._render();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  runSelfTests() {
    const results = {};
    const prevSave = JSON.stringify(this.save);

    this.startRun();
    const dropped = this.dropCurrentOrnament();
    results.drop_spawns_body = { pass: dropped && this.bodies.length === 1, detail: `bodies=${this.bodies.length}` };

    // Spawn two identical tier-1 ornaments touching to verify exact physics merge -> tier-2!
    this.bodies = [];
    this._spawnBody(1, 200, 420);
    this._spawnBody(1, 224, 420);
    this.stepPhysics(0.016);
    const mergedOk = this.bodies.length === 1 && this.bodies[0].tier === 2 && this.score >= 14 && this.mergesCount === 1;
    results.matching_ornament_merge = {
      pass: mergedOk,
      detail: `bodies=${this.bodies.length}, tier=${this.bodies[0]?.tier}, score=${this.score}`,
    };

    // Verify Snow Shake impulse & charge decrement
    const shook = this.triggerSnowShake();
    results.snow_shake_power = {
      pass: shook && this.shakesLeft === 1 && this.bodies[0].vy < -100,
      detail: `shakesLeft=${this.shakesLeft}, vy=${Math.round(this.bodies[0]?.vy || 0)}`,
    };

    // Verify Santa tier celebration (merging two tier-9 Noel Trees -> tier-10 Jolly Santa!)
    this.bodies = [];
    this._spawnBody(9, 200, 380);
    this._spawnBody(9, 260, 380);
    this.stepPhysics(0.016);
    const santaOk = this.bodies.length === 1 && this.bodies[0].tier === 10 && this.santasCrafted === 1;
    results.santa_final_tier_merge = {
      pass: santaOk,
      detail: `tier=${this.bodies[0]?.tier}, santas=${this.santasCrafted}`,
    };

    this.save = JSON.parse(prevSave);
    this.phase = 'title';
    this.elShell?.classList.add('hidden');
    this.elEnd?.classList.add('hidden');
    this.elTitle?.classList.remove('hidden');
    this._seedDemoScene();
    this._renderEntryUi();
    return results;
  }

  _exposeDebug() {
    window.__noelMerge = {
      app: this,
      runSelfTests: () => this.runSelfTests(),
    };
  }
}

const boot = () => {
  if (window.__noelMergeBooted) return;
  window.__noelMergeBooted = true;
  new NoelMergeApp();
};

if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
