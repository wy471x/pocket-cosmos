/**
 * Iron Vanguard — Fixed-Timestep Run-and-Gun Engine & Custom Canvas 2D Renderer
 */

import {
  POWERUP_INFO,
  STAGES,
  WATER_Y,
  WEAPONS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './stages.js';

const FIXED_DT = 1 / 60;
const GRAVITY = 1440;
const RUN_SPEED = 248;
const JUMP_VY = -555;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function computeAimVector(facing, input, onGround, prone) {
  if (prone) return { dx: facing, dy: 0 };
  const ix = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const iy = (input.down ? 1 : 0) - (input.up ? 1 : 0);

  if (ix === 0 && iy === 0) return { dx: facing, dy: 0 };
  if (ix === 0 && iy < 0) return { dx: 0, dy: -1 };
  if (ix === 0 && iy > 0) {
    return onGround ? { dx: facing, dy: 0 } : { dx: 0, dy: 1 };
  }
  if (iy === 0) return { dx: ix > 0 ? 1 : -1, dy: 0 };
  const inv = Math.SQRT1_2;
  return { dx: (ix > 0 ? 1 : -1) * inv, dy: (iy > 0 ? 1 : -1) * inv };
}

export class IronVanguardEngine {
  constructor(canvas, audio, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.callbacks = callbacks;

    this.phase = 'title'; // title | playing | paused | stage_clear | victory | gameover
    this.stageIndex = 0;
    this.stage = STAGES[0];

    this.lives = 3;
    this.startingLives = 3;
    this.konamiActivated = false;
    this.score = 0;
    this.kills = 0;
    this.elapsedMs = 0;

    this.cameraX = 0;
    this.cameraLocked = false;
    this.time = 0;
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.bannerText = '';
    this.bannerTimer = 0;
    this.stageClearTimer = 0;
    this.bossDeathTimer = 0;

    this.input = {
      left: false,
      right: false,
      up: false,
      down: false,
      fire: false,
      jump: false,
      jumpPressed: false,
    };

    this.player = null;
    this.platforms = [];
    this.bridges = [];
    this.capsules = [];
    this.powerups = [];
    this.enemies = [];
    this.spawnQueue = [];
    this.playerBullets = [];
    this.enemyBullets = [];
    this.particles = [];
    this.popups = [];
    this.boss = null;
    this.stars = this._generateStars();

    this._accumulator = 0;
    this._lastNow = performance.now();
    this._rafId = null;

    this._loadStage(0, true);
    this._startLoop();
  }

  _generateStars() {
    const out = [];
    for (let i = 0; i < 68; i += 1) {
      out.push({
        x: ((i * 197.3) % 1) * WORLD_WIDTH,
        y: ((i * 73.1) % 1) * 260,
        r: (i % 3 === 0 ? 1.8 : 1.1),
        phase: i * 0.7,
      });
    }
    return out;
  }

  activateKonami() {
    if (this.konamiActivated) return;
    this.konamiActivated = true;
    this.startingLives = 30;
    if (this.phase === 'title') this.lives = 30;
    else this.lives = Math.max(this.lives, 30);
    this.audio?.playKonami?.();
    this._emitHud();
  }

  startNewGame(stageIndex = 0) {
    this.score = 0;
    this.kills = 0;
    this.elapsedMs = 0;
    this.lives = this.startingLives;
    this.phase = 'playing';
    this._loadStage(stageIndex, false);
    this.audio?.startBgm?.(stageIndex, false);
    this._showBanner(`${this.stage.code} // ${this.stage.name.toUpperCase()}`, 2.4);
    this._emitHud();
  }

  setPaused(paused) {
    if (this.phase === 'playing' && paused) {
      this.phase = 'paused';
      this.audio?.stopBgm?.();
      this._emitHud();
    } else if (this.phase === 'paused' && !paused) {
      this.phase = 'playing';
      this._lastNow = performance.now();
      this.audio?.startBgm?.(this.stageIndex, Boolean(this.boss && this.boss.active));
      this._emitHud();
    }
  }

  returnToTitle() {
    this.phase = 'title';
    this.audio?.stopBgm?.();
    this._loadStage(0, true);
    this._emitHud();
  }

  _loadStage(index, isTitlePreview = false) {
    this.stageIndex = clamp(index, 0, STAGES.length - 1);
    this.stage = STAGES[this.stageIndex];
    this.cameraX = 0;
    this.cameraLocked = false;
    this.bossDeathTimer = 0;
    this.stageClearTimer = 0;
    this.shakeTime = 0;

    this.platforms = this.stage.platforms.map((p) => ({ ...p }));
    this.bridges = this.stage.bridges.map((b) => ({
      ...b,
      triggered: false,
      timer: 0,
      explodedCount: 0,
      segmentsState: Array.from({ length: b.segments }, (_, i) => ({
        x: b.x + i * b.segW,
        y: b.y,
        w: b.segW,
        intact: true,
      })),
    }));
    this.capsules = this.stage.capsules.map((c) => ({
      ...c,
      spawned: false,
      alive: false,
      x: 0,
      y: c.y,
      baseY: c.y,
      vx: -125,
      age: 0,
    }));
    this.spawnQueue = this.stage.spawns.map((s) => ({ ...s, spawned: false }));
    this.powerups = [];
    this.enemies = [];
    this.playerBullets = [];
    this.enemyBullets = [];
    this.particles = [];
    this.popups = [];

    const b = this.stage.boss;
    this.boss = {
      ...b,
      hp: b.maxHp,
      active: false,
      defeated: false,
      flash: 0,
      fireTimer: 1.2,
      phase2: false,
      age: 0,
      turrets: b.turrets.map((t) => ({
        ...t,
        hp: t.maxHp,
        alive: true,
        flash: 0,
        fireTimer: 0.9 + Math.random() * 0.8,
      })),
    };

    const prevWeapon = !isTitlePreview && this.player ? this.player.weapon : 'DEFAULT';
    const prevRapid = !isTitlePreview && this.player ? this.player.rapid : false;

    this.player = {
      x: 96,
      y: 360,
      vx: 0,
      vy: 0,
      w: 24,
      h: 46,
      facing: 1,
      onGround: false,
      onOneWay: false,
      prone: false,
      dropTimer: 0,
      weapon: prevWeapon,
      rapid: prevRapid,
      barrierTimer: 0,
      fireCooldown: 0,
      invulnTimer: isTitlePreview ? 0 : 1.6,
      muzzleTimer: 0,
      runAnim: 0,
      spinAngle: 0,
      aimDx: 1,
      aimDy: 0,
    };
  }

  _showBanner(text, duration = 2.0) {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  _addShake(mag = 6, dur = 0.22) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeTime = Math.max(this.shakeTime, dur);
  }

  _spawnPopup(x, y, text, color = '#fde68a') {
    this.popups.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
  }

  _spawnExplosion(x, y, count = 14, colorA = '#fb923c', colorB = '#fde047') {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 70 + Math.random() * 220;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        r: 2.5 + Math.random() * 4.5,
        color: i % 2 === 0 ? colorA : colorB,
        life: 0.28 + Math.random() * 0.36,
        maxLife: 0.64,
        gravity: 340,
      });
    }
  }

  _getAllWalkablePlatforms() {
    const out = this.platforms.slice();
    for (const br of this.bridges) {
      for (const seg of br.segmentsState) {
        if (seg.intact) {
          out.push({ x: seg.x, y: seg.y, w: seg.w, solid: true, isBridge: true });
        }
      }
    }
    return out;
  }

  step(dt) {
    this.time += dt;
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeMag = 0;
    }

    if (this.phase === 'title') {
      // Gentle scenic camera drift on title screen
      this.cameraX = 120 + Math.sin(this.time * 0.22) * 120;
      this._updateParticles(dt);
      return;
    }

    if (this.phase !== 'playing' && this.phase !== 'stage_clear') {
      this._updateParticles(dt);
      return;
    }

    if (this.phase === 'stage_clear') {
      this.stageClearTimer -= dt;
      this._updateParticles(dt);
      if (this.stageClearTimer <= 0) {
        if (this.stageIndex + 1 < STAGES.length) {
          this.phase = 'playing';
          this._loadStage(this.stageIndex + 1, false);
          this.audio?.startBgm?.(this.stageIndex, false);
          this._showBanner(`${this.stage.code} // ${this.stage.name.toUpperCase()}`, 2.4);
          this._emitHud();
        } else {
          this.phase = 'victory';
          this.audio?.stopBgm?.();
          this.callbacks.onGameEnded?.({
            victory: true,
            score: this.score,
            stage: STAGES.length,
            clearTimeMs: Math.round(this.elapsedMs),
            kills: this.kills,
          });
          this._emitHud();
        }
      }
      return;
    }

    // Active gameplay
    this.elapsedMs += dt * 1000;
    this._updatePlayer(dt);
    this._updateCamera();
    this._updateBridges(dt);
    this._updateSpawns();
    this._updateCapsules(dt);
    this._updatePowerups(dt);
    this._updateEnemies(dt);
    this._updateBoss(dt);
    this._updateBullets(dt);
    this._updateParticles(dt);

    this.input.jumpPressed = false;
  }

  _updatePlayer(dt) {
    const p = this.player;
    const inp = this.input;

    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.barrierTimer > 0) p.barrierTimer = Math.max(0, p.barrierTimer - dt);
    if (p.dropTimer > 0) p.dropTimer = Math.max(0, p.dropTimer - dt);
    if (p.fireCooldown > 0) p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    if (p.muzzleTimer > 0) p.muzzleTimer = Math.max(0, p.muzzleTimer - dt);

    const moveDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (moveDir !== 0) p.facing = moveDir;

    p.prone = p.onGround && inp.down && moveDir === 0;

    if (p.prone) {
      p.vx = 0;
    } else {
      p.vx = moveDir * RUN_SPEED;
    }

    // Jump or Drop-Through
    if (inp.jumpPressed && p.onGround) {
      if (inp.down && p.onOneWay) {
        p.dropTimer = 0.24;
        p.onGround = false;
        p.y += 4;
      } else {
        p.vy = JUMP_VY;
        p.onGround = false;
        p.prone = false;
        this.audio?.playJump?.();
      }
    }

    const prevBottom = p.y + p.h;
    p.x += p.vx * dt;
    p.vy = Math.min(820, p.vy + GRAVITY * dt);
    p.y += p.vy * dt;

    // Clamp to camera left and world right
    const minX = this.cameraX + 16;
    const maxX = this.cameraLocked ? this.cameraX + WORLD_WIDTH - 190 : this.stage.length - 180;
    p.x = clamp(p.x, minX, maxX);

    // Platform collision
    p.onGround = false;
    p.onOneWay = false;
    const nextBottom = p.y + p.h;
    const platforms = this._getAllWalkablePlatforms();
    if (p.vy >= 0) {
      for (const plat of platforms) {
        if (p.x + p.w - 4 > plat.x && p.x + 4 < plat.x + plat.w) {
          if (!plat.solid && p.dropTimer > 0) continue;
          if (prevBottom <= plat.y + 10 && nextBottom >= plat.y) {
            p.y = plat.y - p.h;
            p.vy = 0;
            p.onGround = true;
            p.onOneWay = !plat.solid;
            break;
          }
        }
      }
    }

    // Animation updates
    if (p.onGround && Math.abs(p.vx) > 10) {
      p.runAnim += dt * 13;
    } else if (!p.onGround) {
      p.spinAngle += dt * 14 * p.facing;
    } else {
      p.spinAngle = 0;
    }

    // Aim vector
    const aim = computeAimVector(p.facing, inp, p.onGround, p.prone);
    p.aimDx = aim.dx;
    p.aimDy = aim.dy;

    // Fire weapon
    if (inp.fire && p.fireCooldown <= 0) {
      this._firePlayerWeapon();
    }

    // Fell into water / pit
    if (p.y + p.h >= WATER_Y + 14) {
      this._spawnExplosion(p.x + p.w * 0.5, WATER_Y, 10, '#38bdf8', '#e0f2fe');
      this._damagePlayer(true);
    }
  }

  _firePlayerWeapon() {
    const p = this.player;
    const w = WEAPONS[p.weapon] || WEAPONS.DEFAULT;
    const rateMult = p.rapid ? 0.7 : 1.0;
    p.fireCooldown = w.cooldown * rateMult;
    p.muzzleTimer = 0.065;

    const originX = p.x + p.w * 0.5 + p.aimDx * 18;
    const originY = p.prone ? p.y + p.h - 11 : p.y + 18 + p.aimDy * 14;
    const baseAngle = Math.atan2(p.aimDy, p.aimDx);
    const speedMult = p.rapid ? 1.15 : 1.0;

    if (w.id === 'S') {
      // Iconic 5-way Spread Gun fan
      const offsets = [-0.34, -0.17, 0, 0.17, 0.34];
      for (const off of offsets) {
        const a = baseAngle + off;
        this.playerBullets.push({
          x: originX,
          y: originY,
          vx: Math.cos(a) * w.speed * speedMult,
          vy: Math.sin(a) * w.speed * speedMult,
          r: 5.5,
          damage: w.damage,
          color: w.color,
          kind: 'spread',
          pierce: 0,
          age: 0,
        });
      }
    } else if (w.id === 'L') {
      // Piercing Laser Bolt
      this.playerBullets.push({
        x: originX,
        y: originY,
        vx: Math.cos(baseAngle) * w.speed * speedMult,
        vy: Math.sin(baseAngle) * w.speed * speedMult,
        r: 6,
        damage: w.damage,
        color: w.color,
        kind: 'laser',
        angle: baseAngle,
        pierce: 4,
        hitIds: new Set(),
        age: 0,
      });
    } else if (w.id === 'F') {
      // Spiraling Flame Orb
      this.playerBullets.push({
        x: originX,
        y: originY,
        baseX: originX,
        baseY: originY,
        vx: Math.cos(baseAngle) * w.speed * speedMult,
        vy: Math.sin(baseAngle) * w.speed * speedMult,
        nx: -Math.sin(baseAngle),
        ny: Math.cos(baseAngle),
        r: 7,
        damage: w.damage,
        color: w.color,
        kind: 'flame',
        pierce: 0,
        age: 0,
      });
    } else if (w.id === 'M') {
      const jitter = (Math.random() - 0.5) * 0.05;
      const a = baseAngle + jitter;
      this.playerBullets.push({
        x: originX,
        y: originY,
        vx: Math.cos(a) * w.speed * speedMult,
        vy: Math.sin(a) * w.speed * speedMult,
        r: 4.5,
        damage: w.damage,
        color: w.color,
        kind: 'machine',
        pierce: 0,
        age: 0,
      });
    } else {
      this.playerBullets.push({
        x: originX,
        y: originY,
        vx: Math.cos(baseAngle) * w.speed * speedMult,
        vy: Math.sin(baseAngle) * w.speed * speedMult,
        r: 4,
        damage: w.damage,
        color: w.color,
        kind: 'default',
        pierce: 0,
        age: 0,
      });
    }

    this.audio?.playShot?.(w.id);
  }

  _damagePlayer(fromPit = false) {
    const p = this.player;
    if (!fromPit && (p.invulnTimer > 0 || p.barrierTimer > 0)) return;

    this.audio?.playPlayerHit?.();
    this._addShake(8, 0.3);
    this._spawnExplosion(p.x + p.w * 0.5, p.y + p.h * 0.5, 18, '#fb7185', '#fef08a');
    this.lives -= 1;

    if (this.lives <= 0) {
      this.lives = 0;
      this.phase = 'gameover';
      this.audio?.stopBgm?.();
      this.callbacks.onGameEnded?.({
        victory: false,
        score: this.score,
        stage: this.stageIndex + 1,
        clearTimeMs: Math.round(this.elapsedMs),
        kills: this.kills,
      });
      this._emitHud();
      return;
    }

    // Respawn safely above nearest solid ground behind/at player
    let safeX = clamp(p.x - 40, this.cameraX + 48, this.stage.length - 260);
    let safeY = 220;
    const plats = this._getAllWalkablePlatforms();
    let bestPlat = null;
    for (const pl of plats) {
      if (pl.x <= safeX + 40 && pl.x + pl.w >= safeX - 40 && pl.y <= 450) {
        bestPlat = pl;
        break;
      }
    }
    if (!bestPlat) {
      // Find closest intact platform within camera view
      bestPlat = plats.find((pl) => pl.x + pl.w > this.cameraX + 40 && pl.x < this.cameraX + WORLD_WIDTH - 80);
    }
    if (bestPlat) {
      safeX = clamp(safeX, bestPlat.x + 18, bestPlat.x + bestPlat.w - 38);
      safeY = bestPlat.y - p.h - 60;
    }

    p.x = safeX;
    p.y = safeY;
    p.vx = 0;
    p.vy = 0;
    p.weapon = 'DEFAULT';
    p.rapid = false;
    p.invulnTimer = 2.4;
    this._emitHud();
  }

  _updateCamera() {
    if (this.cameraLocked) return;
    const desired = this.player.x - WORLD_WIDTH * 0.36;
    if (desired > this.cameraX) {
      this.cameraX = Math.min(this.stage.length - WORLD_WIDTH, desired);
    }
    if (this.cameraX >= this.stage.bossTriggerX - 80) {
      this.cameraX = this.stage.length - WORLD_WIDTH;
      this.cameraLocked = true;
      if (!this.boss.active && !this.boss.defeated) {
        this.boss.active = true;
        this._showBanner(`WARNING // ${this.boss.name}`, 2.5);
        this.audio?.startBgm?.(this.stageIndex, true);
      }
    }
  }

  _updateBridges(dt) {
    for (const br of this.bridges) {
      if (!br.triggered && this.player.x + this.player.w >= br.x - 10) {
        br.triggered = true;
        br.timer = 0.36;
      }
      if (br.triggered && br.explodedCount < br.segmentsState.length) {
        br.timer -= dt;
        if (br.timer <= 0) {
          const seg = br.segmentsState[br.explodedCount];
          seg.intact = false;
          br.explodedCount += 1;
          br.timer = 0.44;
          this.audio?.playExplosion?.(true);
          this._addShake(7, 0.25);
          this._spawnExplosion(seg.x + seg.w * 0.5, seg.y, 20, '#fb923c', '#fde047');
          this._spawnExplosion(seg.x + seg.w * 0.5, WATER_Y, 8, '#38bdf8', '#e0f2fe');
        }
      }
    }
  }

  _updateSpawns() {
    const viewRight = this.cameraX + WORLD_WIDTH + 40;
    for (const sp of this.spawnQueue) {
      if (!sp.spawned && sp.x <= viewRight) {
        sp.spawned = true;
        this._spawnEnemy(sp);
      }
    }
  }

  _spawnEnemy(sp) {
    const base = {
      id: `e_${Math.random().toString(36).slice(2, 9)}`,
      type: sp.type,
      x: sp.x,
      y: sp.y - 42,
      vx: 0,
      vy: 0,
      w: 26,
      h: 42,
      facing: -1,
      hp: 1,
      maxHp: 1,
      score: 100,
      fireTimer: 0.7 + Math.random() * 0.8,
      flash: 0,
      age: 0,
      baseY: sp.y,
    };

    if (sp.type === 'runner') {
      base.vx = -128;
      base.hp = 1;
      base.maxHp = 1;
      base.score = 100;
    } else if (sp.type === 'sniper') {
      base.hp = 2;
      base.maxHp = 2;
      base.score = 200;
    } else if (sp.type === 'turret') {
      base.w = 34;
      base.h = 34;
      base.y = sp.y - 34;
      base.hp = 5;
      base.maxHp = 5;
      base.score = 350;
    } else if (sp.type === 'drone') {
      base.w = 34;
      base.h = 24;
      base.y = sp.y;
      base.vx = -86;
      base.hp = 3;
      base.maxHp = 3;
      base.score = 300;
    } else if (sp.type === 'heavy') {
      base.w = 32;
      base.h = 48;
      base.y = sp.y - 48;
      base.hp = 6;
      base.maxHp = 6;
      base.score = 450;
    }
    this.enemies.push(base);
  }

  _updateCapsules(dt) {
    for (const c of this.capsules) {
      if (!c.spawned && this.cameraX >= c.triggerX) {
        c.spawned = true;
        c.alive = true;
        c.x = this.cameraX + WORLD_WIDTH + 24;
        c.y = c.baseY;
      }
      if (!c.alive) continue;
      c.age += dt;
      c.x += c.vx * dt;
      c.y = c.baseY + Math.sin(c.age * 4.2) * 34;
      if (c.x < this.cameraX - 80) {
        c.alive = false;
      }
    }
  }

  _updatePowerups(dt) {
    const plats = this._getAllWalkablePlatforms();
    const pBox = this._playerHitbox();

    for (let i = this.powerups.length - 1; i >= 0; i -= 1) {
      const pu = this.powerups[i];
      pu.age += dt;
      const prevBottom = pu.y + pu.h;
      pu.x += pu.vx * dt;
      pu.vy = Math.min(540, pu.vy + GRAVITY * 0.72 * dt);
      pu.y += pu.vy * dt;

      if (pu.vy >= 0) {
        for (const pl of plats) {
          if (pu.x + pu.w > pl.x && pu.x < pl.x + pl.w) {
            if (prevBottom <= pl.y + 10 && pu.y + pu.h >= pl.y) {
              pu.y = pl.y - pu.h;
              pu.vy = 0;
              pu.vx *= 0.6;
              break;
            }
          }
        }
      }

      if (rectsOverlap(pBox, pu)) {
        this._collectPowerup(pu);
        this.powerups.splice(i, 1);
        continue;
      }

      if (pu.y > WORLD_HEIGHT + 40 || pu.x < this.cameraX - 80) {
        this.powerups.splice(i, 1);
      }
    }
  }

  _collectPowerup(pu) {
    const info = POWERUP_INFO[pu.kind] || { label: pu.kind, color: '#fde047' };
    if (pu.kind === 'R') {
      this.player.rapid = true;
    } else if (pu.kind === 'B') {
      this.player.barrierTimer = 8.5;
    } else if (WEAPONS[pu.kind]) {
      this.player.weapon = pu.kind;
    }
    this.score += 500;
    this.audio?.playPowerup?.();
    this._spawnPopup(pu.x, pu.y - 10, `${info.label}!`, info.color);
    this._emitHud();
  }

  _updateEnemies(dt) {
    const p = this.player;
    const pBox = this._playerHitbox();
    const plats = this._getAllWalkablePlatforms();

    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const e = this.enemies[i];
      e.age += dt;
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);

      const dxToP = p.x + p.w * 0.5 - (e.x + e.w * 0.5);
      const dyToP = p.y + p.h * 0.5 - (e.y + e.h * 0.5);
      e.facing = dxToP >= 0 ? 1 : -1;

      if (e.type === 'runner') {
        const prevB = e.y + e.h;
        e.x += e.vx * dt;
        e.vy = Math.min(720, e.vy + GRAVITY * dt);
        e.y += e.vy * dt;
        let grounded = false;
        if (e.vy >= 0) {
          for (const pl of plats) {
            if (e.x + e.w > pl.x && e.x < pl.x + pl.w && prevB <= pl.y + 10 && e.y + e.h >= pl.y) {
              e.y = pl.y - e.h;
              e.vy = 0;
              grounded = true;
              break;
            }
          }
        }
        // Leap across upcoming gaps
        if (grounded && !plats.some((pl) => pl.x <= e.x - 12 && pl.x + pl.w >= e.x - 12 && Math.abs(pl.y - (e.y + e.h)) < 16)) {
          e.vy = -420;
        }
      } else if (e.type === 'drone') {
        e.x += e.vx * dt;
        e.y = e.baseY + Math.sin(e.age * 3.6) * 32;
      }

      // Firing logic for ranged enemies
      if (e.type !== 'runner' && e.x < this.cameraX + WORLD_WIDTH - 12 && e.x > this.cameraX + 10) {
        e.fireTimer -= dt;
        if (e.fireTimer <= 0) {
          const ang = Math.atan2(dyToP, dxToP);
          const spd = e.type === 'turret' ? 275 : e.type === 'heavy' ? 305 : 255;
          this.enemyBullets.push({
            x: e.x + e.w * 0.5,
            y: e.y + e.h * 0.4,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            r: 5,
            color: '#fb7185',
          });
          if (e.type === 'heavy') {
            this.enemyBullets.push({
              x: e.x + e.w * 0.5,
              y: e.y + e.h * 0.4,
              vx: Math.cos(ang + 0.14) * spd,
              vy: Math.sin(ang + 0.14) * spd,
              r: 5,
              color: '#fb7185',
            });
          }
          e.fireTimer = e.type === 'turret' ? 1.55 : e.type === 'drone' ? 1.4 : 1.75;
        }
      }

      // Touching player
      if (rectsOverlap(pBox, e)) {
        this._damagePlayer(false);
      }

      if (e.x < this.cameraX - 140 || e.y > WORLD_HEIGHT + 80) {
        this.enemies.splice(i, 1);
      }
    }
  }

  _updateBoss(dt) {
    const b = this.boss;
    if (!b || !b.active) return;

    if (b.defeated) {
      this.bossDeathTimer -= dt;
      if (Math.random() < 0.35) {
        this._spawnExplosion(
          b.x - 40 + (Math.random() - 0.5) * 140,
          b.y + (Math.random() - 0.5) * 180,
          14,
          '#fb7185',
          '#fde047',
        );
      }
      if (this.bossDeathTimer <= 0) {
        this.phase = 'stage_clear';
        this.stageClearTimer = 2.4;
        this.audio?.playStageClear?.();
        this._showBanner(`${this.stage.code} CLEARED!`, 2.4);
        this._emitHud();
      }
      return;
    }

    b.age += dt;
    if (b.flash > 0) b.flash = Math.max(0, b.flash - dt);
    b.phase2 = b.hp <= b.maxHp * 0.5;

    const p = this.player;
    const pCx = p.x + p.w * 0.5;
    const pCy = p.y + p.h * 0.5;

    // Boss turrets fire
    for (const t of b.turrets) {
      if (!t.alive) continue;
      if (t.flash > 0) t.flash = Math.max(0, t.flash - dt);
      t.fireTimer -= dt;
      if (t.fireTimer <= 0) {
        const tx = b.x + t.ox;
        const ty = b.y + t.oy;
        const ang = Math.atan2(pCy - ty, pCx - tx);
        this.enemyBullets.push({
          x: tx,
          y: ty,
          vx: Math.cos(ang) * 290,
          vy: Math.sin(ang) * 290,
          r: 6,
          color: '#fb923c',
        });
        t.fireTimer = b.phase2 ? 1.1 : 1.65;
      }
    }

    // Main core attack pattern
    b.fireTimer -= dt;
    if (b.fireTimer <= 0) {
      const cx = b.x - 24;
      const cy = b.y + 62;
      const baseAng = Math.atan2(pCy - cy, pCx - cx);
      const count = b.phase2 ? 5 : 3;
      const spread = b.phase2 ? 0.2 : 0.22;
      const mid = (count - 1) * 0.5;
      for (let i = 0; i < count; i += 1) {
        const a = baseAng + (i - mid) * spread;
        const spd = b.phase2 ? 320 : 265;
        this.enemyBullets.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          r: 6.5,
          color: b.kind === 'crimson_leviathan' ? '#67e8f9' : '#fb7185',
        });
      }
      b.fireTimer = b.phase2 ? 1.35 : 1.95;
    }
  }

  _updateBullets(dt) {
    const pBox = this._playerHitbox();

    // Player bullets
    for (let i = this.playerBullets.length - 1; i >= 0; i -= 1) {
      const bl = this.playerBullets[i];
      bl.age += dt;
      if (bl.kind === 'flame') {
        bl.baseX += bl.vx * dt;
        bl.baseY += bl.vy * dt;
        const wave = Math.sin(bl.age * 24) * 18;
        bl.x = bl.baseX + bl.nx * wave;
        bl.y = bl.baseY + bl.ny * wave;
      } else {
        bl.x += bl.vx * dt;
        bl.y += bl.vy * dt;
      }

      if (
        bl.x < this.cameraX - 40 ||
        bl.x > this.cameraX + WORLD_WIDTH + 40 ||
        bl.y < -40 ||
        bl.y > WORLD_HEIGHT + 40
      ) {
        this.playerBullets.splice(i, 1);
        continue;
      }

      const bBox = { x: bl.x - bl.r, y: bl.y - bl.r, w: bl.r * 2, h: bl.r * 2 };
      let consumed = false;

      // Hit flying weapon capsules
      for (const c of this.capsules) {
        if (!c.alive) continue;
        if (rectsOverlap(bBox, { x: c.x - 18, y: c.y - 12, w: 36, h: 24 })) {
          c.alive = false;
          this.audio?.playExplosion?.(false);
          this._spawnExplosion(c.x, c.y, 12, '#fde047', '#fb7185');
          this.powerups.push({
            x: c.x - 14,
            y: c.y - 10,
            w: 28,
            h: 22,
            vx: 55,
            vy: -210,
            kind: c.kind,
            age: 0,
          });
          consumed = true;
          break;
        }
      }
      if (consumed) {
        this.playerBullets.splice(i, 1);
        continue;
      }

      // Hit enemies
      for (let j = this.enemies.length - 1; j >= 0; j -= 1) {
        const e = this.enemies[j];
        if (bl.hitIds && bl.hitIds.has(e.id)) continue;
        if (rectsOverlap(bBox, e)) {
          e.hp -= bl.damage;
          e.flash = 0.08;
          if (bl.hitIds) bl.hitIds.add(e.id);
          if (e.hp <= 0) {
            this.score += e.score;
            this.kills += 1;
            this.audio?.playExplosion?.(false);
            this._spawnExplosion(e.x + e.w * 0.5, e.y + e.h * 0.5, 14, '#fb923c', '#fde047');
            this._spawnPopup(e.x, e.y, `+${e.score}`, '#fef08a');
            this.enemies.splice(j, 1);
            this._emitHud();
          } else {
            this.audio?.playEnemyHit?.();
          }
          if (bl.pierce > 0) {
            bl.pierce -= 1;
          } else {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) {
        this.playerBullets.splice(i, 1);
        continue;
      }

      // Hit Boss turrets & core
      const b = this.boss;
      if (b && b.active && !b.defeated) {
        for (const t of b.turrets) {
          if (!t.alive) continue;
          const tBox = { x: b.x + t.ox - 18, y: b.y + t.oy - 16, w: 36, h: 32 };
          if (rectsOverlap(bBox, tBox)) {
            t.hp -= bl.damage;
            t.flash = 0.08;
            if (t.hp <= 0) {
              t.alive = false;
              this.score += 600;
              this.audio?.playExplosion?.(true);
              this._addShake(6, 0.22);
              this._spawnExplosion(b.x + t.ox, b.y + t.oy, 20, '#fb923c', '#fde047');
              this._spawnPopup(b.x + t.ox - 16, b.y + t.oy - 12, '+600', '#67e8f9');
              this._emitHud();
            } else {
              this.audio?.playEnemyHit?.();
            }
            consumed = true;
            break;
          }
        }

        if (!consumed) {
          const coreBox = { x: b.x - 42, y: b.y + 18, w: 68, h: 96 };
          if (rectsOverlap(bBox, coreBox)) {
            b.hp = Math.max(0, b.hp - bl.damage);
            b.flash = 0.08;
            this.audio?.playEnemyHit?.();
            if (b.hp <= 0) {
              this._defeatBoss();
            }
            consumed = true;
          }
        }
      }

      if (consumed) {
        this.playerBullets.splice(i, 1);
      }
    }

    // Enemy bullets
    for (let i = this.enemyBullets.length - 1; i >= 0; i -= 1) {
      const eb = this.enemyBullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (
        eb.x < this.cameraX - 40 ||
        eb.x > this.cameraX + WORLD_WIDTH + 40 ||
        eb.y < -40 ||
        eb.y > WORLD_HEIGHT + 40
      ) {
        this.enemyBullets.splice(i, 1);
        continue;
      }
      if (rectsOverlap(pBox, { x: eb.x - eb.r, y: eb.y - eb.r, w: eb.r * 2, h: eb.r * 2 })) {
        this.enemyBullets.splice(i, 1);
        this._damagePlayer(false);
      }
    }
  }

  _defeatBoss() {
    const b = this.boss;
    b.defeated = true;
    this.bossDeathTimer = 1.85;
    this.enemyBullets = [];
    this.enemies = [];
    this.score += 3000;
    this.audio?.playExplosion?.(true);
    this._addShake(11, 0.7);
    this._spawnExplosion(b.x - 20, b.y + 60, 32, '#fb7185', '#fde047');
    this._spawnPopup(b.x - 40, b.y, '+3000 BOSS CLEAR!', '#67e8f9');
    this._emitHud();
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.vy += (pt.gravity || 0) * dt;
      pt.y += pt.vy * dt;
    }
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.y -= 36 * dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  _playerHitbox() {
    const p = this.player;
    if (p.prone) {
      return { x: p.x - 4, y: p.y + p.h - 22, w: p.w + 10, h: 22 };
    }
    return { x: p.x + 3, y: p.y + 4, w: p.w - 6, h: p.h - 6 };
  }

  _emitHud() {
    this.callbacks.onHudUpdate?.({
      phase: this.phase,
      stageIndex: this.stageIndex,
      stageCode: this.stage.code,
      stageName: this.stage.name,
      score: this.score,
      lives: this.lives,
      weapon: this.player?.weapon || 'DEFAULT',
      rapid: Boolean(this.player?.rapid),
      barrier: Boolean(this.player && this.player.barrierTimer > 0),
      konami: this.konamiActivated,
      elapsedMs: Math.round(this.elapsedMs),
      bossActive: Boolean(this.boss?.active && !this.boss?.defeated),
      bossName: this.boss?.name || '',
      bossHp: this.boss?.hp || 0,
      bossMaxHp: this.boss?.maxHp || 1,
    });
  }

  /* ==================== RENDERING ==================== */

  render() {
    const ctx = this.ctx;
    if (!ctx) return;
    const th = this.stage.theme;

    ctx.save();
    if (this.shakeTime > 0) {
      const sx = (Math.random() - 0.5) * this.shakeMag * 2;
      const sy = (Math.random() - 0.5) * this.shakeMag * 2;
      ctx.translate(sx, sy);
    }

    // 1. Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    sky.addColorStop(0, th.skyTop);
    sky.addColorStop(0.55, th.skyMid);
    sky.addColorStop(1, th.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Stars
    for (const st of this.stars) {
      const sx = ((st.x - this.cameraX * 0.06) % WORLD_WIDTH + WORLD_WIDTH) % WORLD_WIDTH;
      const alpha = 0.35 + Math.sin(this.time * 2.2 + st.phase) * 0.3;
      ctx.fillStyle = `rgba(224, 244, 255, ${alpha.toFixed(2)})`;
      ctx.fillRect(sx, st.y, st.r, st.r);
    }

    // 2. Parallax distant mountains / orbital towers
    this._renderParallax(ctx, th);

    // World space
    ctx.save();
    ctx.translate(-Math.round(this.cameraX), 0);

    // 3. Water / Lava hazard floor
    this._renderHazard(ctx, th);

    // 4. Platforms & Bridges
    this._renderPlatforms(ctx, th);
    this._renderBridges(ctx);

    // 5. Capsules & Powerups
    this._renderCapsules(ctx);
    this._renderPowerups(ctx);

    // 6. Enemies & Boss
    this._renderEnemies(ctx);
    this._renderBoss(ctx);

    // 7. Player (hidden on pure title scenic backdrop? Actually show commando standing ready!)
    this._renderPlayer(ctx);

    // 8. Bullets, Particles & Score Popups
    this._renderBullets(ctx);
    this._renderParticles(ctx);

    ctx.restore();

    // 9. Stage / Boss Warning Banner
    if (this.bannerTimer > 0 && this.phase !== 'title') {
      const alpha = Math.min(1, this.bannerTimer * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(7, 13, 27, 0.78)';
      ctx.fillRect(0, WORLD_HEIGHT * 0.36, WORLD_WIDTH, 66);
      ctx.fillStyle = th.accent;
      ctx.fillRect(0, WORLD_HEIGHT * 0.36, WORLD_WIDTH, 2);
      ctx.fillRect(0, WORLD_HEIGHT * 0.36 + 64, WORLD_WIDTH, 2);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 22px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(this.bannerText, WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.36 + 41);
      ctx.restore();
    }

    ctx.restore();
  }

  _renderParallax(ctx, th) {
    // Far silhouettes
    ctx.fillStyle = th.mountainFar;
    const farOffset = -(this.cameraX * 0.16) % 320;
    for (let x = farOffset - 320; x < WORLD_WIDTH + 320; x += 320) {
      ctx.beginPath();
      ctx.moveTo(x, WORLD_HEIGHT);
      ctx.lineTo(x + 90, 220);
      ctx.lineTo(x + 170, 290);
      ctx.lineTo(x + 250, 185);
      ctx.lineTo(x + 320, WORLD_HEIGHT);
      ctx.closePath();
      ctx.fill();
    }

    // Mid-layer architecture (trees / waterfalls / reactor pillars)
    ctx.fillStyle = th.mountainNear;
    const nearOffset = -(this.cameraX * 0.34) % 240;
    for (let x = nearOffset - 240; x < WORLD_WIDTH + 240; x += 240) {
      if (th.ambient === 'waterfall') {
        ctx.fillStyle = th.mountainNear;
        ctx.fillRect(x + 10, 190, 110, 350);
        // Animated waterfall curtain
        ctx.fillStyle = 'rgba(125, 211, 252, 0.22)';
        ctx.fillRect(x + 132, 160, 56, 360);
        ctx.fillStyle = 'rgba(224, 242, 254, 0.35)';
        const streakY = ((this.time * 180) % 48);
        for (let sy = 160 + streakY; sy < 500; sy += 48) {
          ctx.fillRect(x + 144, sy, 8, 22);
          ctx.fillRect(x + 166, sy + 18, 6, 18);
        }
      } else if (th.ambient === 'reactor') {
        ctx.fillStyle = th.mountainNear;
        ctx.fillRect(x + 30, 110, 44, 430);
        ctx.fillStyle = 'rgba(103, 232, 249, 0.24)';
        ctx.fillRect(x + 48, 130, 8, 360);
        ctx.fillStyle = 'rgba(244, 114, 182, 0.22)';
        ctx.fillRect(x + 140, 210, 62, 12);
      } else {
        // Jungle canopy & ruin obelisks
        ctx.fillStyle = th.mountainNear;
        ctx.beginPath();
        ctx.arc(x + 70, 320, 64, 0, Math.PI * 2);
        ctx.arc(x + 145, 340, 52, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(x + 56, 340, 28, 190);
      }
    }
  }

  _renderHazard(ctx, th) {
    const startX = Math.floor(this.cameraX / 40) * 40 - 40;
    const endX = this.cameraX + WORLD_WIDTH + 80;
    ctx.fillStyle = th.hazardColor;
    ctx.fillRect(startX, WATER_Y, endX - startX, WORLD_HEIGHT - WATER_Y + 20);

    ctx.fillStyle = th.hazardHighlight;
    const waveShift = Math.sin(this.time * 4) * 10;
    for (let wx = startX; wx < endX; wx += 48) {
      ctx.fillRect(wx + waveShift, WATER_Y + 3, 26, 3);
      ctx.fillRect(wx - waveShift + 14, WATER_Y + 14, 18, 2);
    }
  }

  _renderPlatforms(ctx, th) {
    for (const pl of this.platforms) {
      if (pl.x + pl.w < this.cameraX - 40 || pl.x > this.cameraX + WORLD_WIDTH + 40) continue;
      if (pl.solid) {
        ctx.fillStyle = th.groundBody;
        ctx.fillRect(pl.x, pl.y, pl.w, WORLD_HEIGHT - pl.y);
        ctx.fillStyle = th.groundTop;
        ctx.fillRect(pl.x, pl.y, pl.w, 12);
        ctx.fillStyle = th.groundAccent;
        ctx.fillRect(pl.x, pl.y, pl.w, 3);
        // Subtle architectural stone lines
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        for (let gx = pl.x + 20; gx < pl.x + pl.w - 16; gx += 48) {
          ctx.fillRect(gx, pl.y + 22, 24, 6);
        }
      } else {
        // One-way tactical girder deck
        ctx.fillStyle = th.platformFill;
        ctx.fillRect(pl.x, pl.y, pl.w, 13);
        ctx.fillStyle = th.platformTrim;
        ctx.fillRect(pl.x, pl.y, pl.w, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        for (let gx = pl.x + 8; gx < pl.x + pl.w - 10; gx += 22) {
          ctx.fillRect(gx, pl.y + 6, 12, 4);
        }
      }
    }
  }

  _renderBridges(ctx) {
    for (const br of this.bridges) {
      for (const seg of br.segmentsState) {
        if (!seg.intact) continue;
        ctx.fillStyle = '#7c2d12';
        ctx.fillRect(seg.x, seg.y, seg.w - 2, 14);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(seg.x, seg.y, seg.w - 2, 4);
        // Warning explosive charge node
        const blink = br.triggered && Math.floor(this.time * 16) % 2 === 0;
        ctx.fillStyle = blink ? '#fef08a' : '#ef4444';
        ctx.beginPath();
        ctx.arc(seg.x + seg.w * 0.5, seg.y + 9, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _renderCapsules(ctx) {
    for (const c of this.capsules) {
      if (!c.alive) continue;
      ctx.save();
      ctx.translate(c.x, c.y);
      // Glowing winged supply pod
      ctx.fillStyle = 'rgba(251, 113, 133, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e11d48';
      ctx.fillRect(-16, -9, 32, 18);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-12, -5, 24, 10);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-20, -3, 6, 6);
      ctx.fillRect(14, -3, 6, 6);
      ctx.restore();
    }
  }

  _renderPowerups(ctx) {
    for (const pu of this.powerups) {
      const info = POWERUP_INFO[pu.kind] || { color: '#fde047' };
      ctx.save();
      ctx.translate(pu.x + pu.w * 0.5, pu.y + pu.h * 0.5);
      // Pulsing badge
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = info.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-14, -11, 28, 22, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = info.color;
      ctx.font = '700 14px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pu.kind, 0, 1);
      ctx.restore();
    }
  }

  _renderEnemies(ctx) {
    for (const e of this.enemies) {
      ctx.save();
      ctx.translate(e.x + e.w * 0.5, e.y + e.h * 0.5);
      const hitColor = e.flash > 0 ? '#ffffff' : null;

      if (e.type === 'turret') {
        ctx.fillStyle = hitColor || '#334155';
        ctx.beginPath();
        ctx.arc(0, 2, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Rotating barrel toward player
        const ang = Math.atan2(this.player.y - e.y, this.player.x - e.x);
        ctx.rotate(ang);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(2, -4, 18, 8);
      } else if (e.type === 'drone') {
        ctx.fillStyle = hitColor || '#6366f1';
        ctx.beginPath();
        ctx.moveTo(-17, 0);
        ctx.lineTo(0, -12);
        ctx.lineTo(17, 0);
        ctx.lineTo(0, 12);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Humanoid soldier (runner / sniper / heavy)
        ctx.scale(e.facing, 1);
        const bodyCol =
          hitColor ||
          (e.type === 'heavy' ? '#9333ea' : e.type === 'sniper' ? '#e11d48' : '#2563eb');
        // Legs
        const stride = e.type === 'runner' ? Math.sin(e.age * 16) * 6 : 0;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-7 + stride, 6, 6, 15);
        ctx.fillRect(2 - stride, 6, 6, 15);
        // Torso
        ctx.fillStyle = bodyCol;
        ctx.fillRect(-9, -10, 18, 18);
        // Helmet & visor
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-7, -21, 14, 11);
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(1, -18, 6, 4);
        // Rifle
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(2, -5, 16, 4);
      }
      ctx.restore();
    }
  }

  _renderBoss(ctx) {
    const b = this.boss;
    if (!b || b.defeated) return;
    if (b.x > this.cameraX + WORLD_WIDTH + 160) return;

    ctx.save();
    ctx.translate(b.x, b.y);
    const pulse = 0.72 + Math.sin(this.time * (b.phase2 ? 12 : 5)) * 0.28;

    // Armored fortress chassis
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-58, -80, 150, 296);
    ctx.strokeStyle = b.phase2 ? '#fb7185' : '#67e8f9';
    ctx.lineWidth = 3;
    ctx.strokeRect(-58, -80, 150, 296);

    // Metallic plating lines
    ctx.fillStyle = '#334155';
    ctx.fillRect(-48, -66, 120, 28);
    ctx.fillRect(-48, 162, 120, 38);

    // Glowing Central Weakpoint Core
    ctx.fillStyle = b.flash > 0 ? '#ffffff' : b.phase2 ? '#f43f5e' : '#fb923c';
    ctx.beginPath();
    ctx.arc(-14, 64, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(254, 240, 138, ${pulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(-14, 64, 18, 0, Math.PI * 2);
    ctx.fill();

    // Mounted Turrets
    for (const t of b.turrets) {
      if (!t.alive) {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(t.ox, t.oy, 14, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.save();
      ctx.translate(t.ox, t.oy);
      ctx.fillStyle = t.flash > 0 ? '#ffffff' : '#475569';
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-22, -4, 18, 8);
      ctx.restore();
    }

    ctx.restore();
  }

  _renderPlayer(ctx) {
    const p = this.player;
    if (!p) return;
    if (p.invulnTimer > 0 && Math.floor(this.time * 18) % 2 === 0) return;

    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;

    ctx.save();
    ctx.translate(cx, cy);

    // Energy Barrier Aura (B powerup)
    if (p.barrierTimer > 0) {
      ctx.strokeStyle = `rgba(103, 232, 249, ${(0.55 + Math.sin(this.time * 12) * 0.3).toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (!p.onGround) {
      // Classic Contra mid-air somersault tuck!
      ctx.rotate(p.spinAngle);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(-12, -3, 24, 6);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-5, -9, 10, 8);
    } else if (p.prone) {
      // Prone / Crouch low profile
      ctx.scale(p.facing, 1);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(-20, 11, 20, 10);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-4, 9, 18, 12);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(10, 6, 10, 10);
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(8, 8, 12, 3);
      // Rifle forward
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(14, 12, 18, 4);
    } else {
      // Running / Standing commando
      ctx.scale(p.facing, 1);
      const stride = Math.abs(p.vx) > 10 ? Math.sin(p.runAnim) * 7 : 0;
      // Legs
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(-7 + stride, 7, 6, 16);
      ctx.fillRect(2 - stride, 7, 6, 16);
      // Boots
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-7 + stride, 19, 8, 4);
      ctx.fillRect(2 - stride, 19, 8, 4);
      // Armor torso
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-8, -9, 16, 17);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-5, -6, 10, 5);
      // Head + crimson headband
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-6, -21, 12, 12);
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(-11, -19, 17, 4);
    }

    ctx.restore();

    // Separate directional rifle barrel + muzzle flash (world-aligned 8-way)
    if (p.onGround && !p.prone) {
      ctx.save();
      const shoulderX = cx;
      const shoulderY = p.y + 18;
      ctx.translate(shoulderX, shoulderY);
      ctx.rotate(Math.atan2(p.aimDy, p.aimDx));
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(2, -3, 20, 5);
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(16, -2, 6, 3);
      if (p.muzzleTimer > 0) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(24, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _renderBullets(ctx) {
    for (const bl of this.playerBullets) {
      ctx.save();
      if (bl.kind === 'laser') {
        ctx.translate(bl.x, bl.y);
        ctx.rotate(bl.angle);
        ctx.fillStyle = '#67e8f9';
        ctx.fillRect(-18, -3, 36, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-14, -1.5, 28, 3);
      } else {
        ctx.fillStyle = bl.color;
        ctx.beginPath();
        ctx.arc(bl.x, bl.y, bl.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(bl.x, bl.y, bl.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (const eb of this.enemyBullets) {
      ctx.fillStyle = eb.color;
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, eb.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff7ed';
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, eb.r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _renderParticles(ctx) {
    for (const pt of this.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.font = '700 13px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    for (const pop of this.popups) {
      ctx.globalAlpha = clamp(pop.life / pop.maxLife, 0, 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;
  }

  _startLoop() {
    const tick = (now) => {
      const dt = clamp((now - this._lastNow) / 1000, 0, 0.05);
      this._lastNow = now;
      this._accumulator += dt;
      while (this._accumulator >= FIXED_DT) {
        this.step(FIXED_DT);
        this._accumulator -= FIXED_DT;
      }
      this.render();
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  runSelfTests() {
    const results = {};

    // 1. 8-directional aim vectors
    const upRight = computeAimVector(1, { right: true, up: true }, true, false);
    const airDown = computeAimVector(1, { down: true }, false, false);
    const proneAim = computeAimVector(-1, { down: true }, true, true);
    results.eight_way_aim = {
      pass:
        Math.abs(upRight.dx - Math.SQRT1_2) < 0.01 &&
        Math.abs(upRight.dy + Math.SQRT1_2) < 0.01 &&
        airDown.dx === 0 &&
        airDown.dy === 1 &&
        proneAim.dx === -1 &&
        proneAim.dy === 0,
      detail: '8-way aiming & prone/air-down vectors verified',
    };

    // 2. Stages & weapons sanity
    results.stages_and_weapons = {
      pass: STAGES.length === 3 && Object.keys(WEAPONS).length === 5 && Object.keys(POWERUP_INFO).length === 6,
      detail: `${STAGES.length} stages, ${Object.keys(WEAPONS).length} weapons, ${Object.keys(POWERUP_INFO).length} capsules`,
    };

    // 3. Spread gun fires 5 projectiles
    const prevPhase = this.phase;
    const prevWeapon = this.player.weapon;
    const prevCount = this.playerBullets.length;
    this.player.weapon = 'S';
    this.player.fireCooldown = 0;
    this._firePlayerWeapon();
    const firedFive = this.playerBullets.length - prevCount === 5;
    this.playerBullets.splice(prevCount);
    this.player.weapon = prevWeapon;
    this.phase = prevPhase;
    results.spread_gun_five_way = {
      pass: firedFive,
      detail: firedFive ? 'Spread Gun fires 5-way fan' : 'Spread count mismatch',
    };

    // 4. Canvas ready
    results.canvas_ready = {
      pass: Boolean(this.ctx) && this.canvas.width === WORLD_WIDTH && this.canvas.height === WORLD_HEIGHT,
      detail: `${this.canvas.width}x${this.canvas.height}`,
    };

    return results;
  }
}
