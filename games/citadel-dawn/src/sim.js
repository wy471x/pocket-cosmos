/**
 * Citadel Dawn — Pure Deterministic RTS Simulation & AI Engine
 * Decoupled from DOM/Canvas so L2 online multiplayer can reuse this exact core.
 */

import {
  BUILDING_DEFS,
  DIFFICULTIES,
  FACTIONS,
  FOG_CELL,
  FOG_COLS,
  FOG_ROWS,
  HERO_SKILLS,
  LEVEL_XP,
  MAP_H,
  MAP_W,
  UNIT_DEFS,
  createMapLayout,
} from './defs.js';

function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class CitadelSim {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.difficulty = DIFFICULTIES.veteran;
    this.reset('veteran');
  }

  reset(diffId = 'veteran') {
    this.difficulty = DIFFICULTIES[diffId] || DIFFICULTIES.veteran;
    this.time = 0;
    this.nextId = 1;
    this.phase = 'title'; // title | playing | paused | victory | defeat
    this.winner = null;

    const layout = createMapLayout();
    this.goldMines = layout.goldMines;
    this.trees = layout.trees;
    this.units = [];
    this.buildings = [];
    this.projectiles = [];
    this.effects = [];
    this.popups = [];

    // Fog of war: 0 = unexplored, 1 = explored shroud, 2 = live visible
    this.fog = new Uint8Array(FOG_COLS * FOG_ROWS);
    this._fogTimer = 0;

    this.factions = {
      [FACTIONS.PLAYER]: {
        gold: 280,
        lumber: 120,
        foodUsed: 0,
        foodCap: 0,
        kills: 0,
        structuresBuilt: 0,
        heroRevives: 0,
      },
      [FACTIONS.AI]: {
        gold: this.difficulty.aiStartGold,
        lumber: 140,
        foodUsed: 0,
        foodCap: 0,
        kills: 0,
        structuresBuilt: 0,
        heroRevives: 0,
      },
    };

    // AI brain state
    this.aiState = {
      thinkTimer: 1.5,
      waveTimer: this.difficulty.aiWaveSec,
      waveCount: 0,
    };

    // Spawn Player Base (Bottom-Left)
    this._spawnBuilding(FACTIONS.PLAYER, 'keep', 320, 1210, true);
    const pW1 = this._spawnUnit(FACTIONS.PLAYER, 'peasant', 250, 1220);
    const pW2 = this._spawnUnit(FACTIONS.PLAYER, 'peasant', 270, 1260);
    const pW3 = this._spawnUnit(FACTIONS.PLAYER, 'peasant', 300, 1315);
    this._spawnUnit(FACTIONS.PLAYER, 'hero', 415, 1175);
    this._spawnUnit(FACTIONS.PLAYER, 'footman', 445, 1210);
    this._spawnUnit(FACTIONS.PLAYER, 'footman', 425, 1248);

    // Auto-start player workers harvesting immediately
    this.orderHarvest(pW1, 'gold', this.goldMines[0]);
    this.orderHarvest(pW2, 'gold', this.goldMines[0]);
    this.orderHarvest(pW3, 'lumber', this._findNearestTree(pW3.x, pW3.y));

    // Spawn AI Base (Top-Right)
    this._spawnBuilding(FACTIONS.AI, 'keep', 1860, 310, true);
    this._spawnBuilding(FACTIONS.AI, 'barracks', 1730, 390, true);
    this._spawnBuilding(FACTIONS.AI, 'tower', 1650, 310, true);
    const aW1 = this._spawnUnit(FACTIONS.AI, 'peasant', 1930, 320);
    const aW2 = this._spawnUnit(FACTIONS.AI, 'peasant', 1920, 275);
    const aW3 = this._spawnUnit(FACTIONS.AI, 'peasant', 1850, 215);
    const aiHero = this._spawnUnit(FACTIONS.AI, 'hero', 1755, 455);
    aiHero.name = 'Dread Warlord';
    this._spawnUnit(FACTIONS.AI, 'footman', 1715, 470);
    this._spawnUnit(FACTIONS.AI, 'archer', 1790, 480);

    const aiMine = this.goldMines[this.goldMines.length - 1];
    this.orderHarvest(aW1, 'gold', aiMine);
    this.orderHarvest(aW2, 'gold', aiMine);
    this.orderHarvest(aW3, 'lumber', this._findNearestTree(aW3.x, aW3.y));

    // Spawn Neutral Creep Camps
    for (const camp of layout.creepCamps) {
      for (const spec of camp.units) {
        const u = this._spawnUnit(FACTIONS.NEUTRAL, spec.type, camp.x + spec.ox, camp.y + spec.oy);
        u.homeX = u.x;
        u.homeY = u.y;
      }
    }

    this._recomputeFood();
    this._updateFog();
  }

  _genId(prefix) {
    const id = `${prefix}_${this.nextId}`;
    this.nextId += 1;
    return id;
  }

  _spawnUnit(faction, type, x, y) {
    const def = UNIT_DEFS[type];
    const u = {
      id: this._genId('u'),
      faction,
      type,
      name: faction === FACTIONS.AI && type === 'hero' ? 'Dread Warlord' : def.name,
      x: clamp(x, 28, MAP_W - 28),
      y: clamp(y, 28, MAP_H - 28),
      hp: def.hp,
      maxHp: def.hp,
      mana: def.maxMana || 0,
      maxMana: def.maxMana || 0,
      damage: def.damage,
      armor: def.armor,
      range: def.range,
      attackCd: def.attackCd,
      speed: def.speed,
      radius: def.radius,
      vision: def.vision,
      ranged: Boolean(def.ranged),
      isWorker: Boolean(def.isWorker),
      isHero: Boolean(def.isHero),
      level: 1,
      xp: 0,
      skillCds: { Q: 0, W: 0, E: 0 },
      buffTimer: 0,
      stunTimer: 0,
      attackTimer: 0,
      facing: faction === FACTIONS.PLAYER ? 1 : -1,
      state: 'idle', // idle | move | attack_move | attack | harvest_go | harvesting | harvest_return | build_go
      targetX: x,
      targetY: y,
      targetId: null,
      harvestKind: null,
      harvestTargetId: null,
      harvestTimer: 0,
      carryKind: null,
      carryAmount: 0,
      buildOrder: null,
      homeX: x,
      homeY: y,
      flash: 0,
    };
    this.units.push(u);
    this._recomputeFood();
    return u;
  }

  _spawnBuilding(faction, type, x, y, built = true) {
    const def = BUILDING_DEFS[type];
    const b = {
      id: this._genId('b'),
      faction,
      type,
      name: def.name,
      x: clamp(x, 60, MAP_W - 60),
      y: clamp(y, 60, MAP_H - 60),
      w: def.w,
      h: def.h,
      hp: built ? def.hp : Math.round(def.hp * 0.25),
      maxHp: def.hp,
      armor: def.armor,
      vision: def.vision,
      foodProvide: def.foodProvide || 0,
      isDropoff: Boolean(def.isDropoff),
      built,
      buildProgress: built ? 1 : 0.2,
      queue: [],
      trainTimer: 0,
      rallyX: x + (faction === FACTIONS.PLAYER ? 75 : -75),
      rallyY: y + (faction === FACTIONS.PLAYER ? -55 : 65),
      attackTimer: 0,
      damage: def.damage || 0,
      range: def.range || 0,
      attackCd: def.attackCd || 1.0,
      flash: 0,
    };
    this.buildings.push(b);
    this._recomputeFood();
    return b;
  }

  _recomputeFood() {
    for (const fKey of [FACTIONS.PLAYER, FACTIONS.AI]) {
      let used = 0;
      let cap = 0;
      for (const u of this.units) {
        if (u.faction === fKey) used += UNIT_DEFS[u.type]?.food || 0;
      }
      for (const b of this.buildings) {
        if (b.faction === fKey && b.built) cap += b.foodProvide || 0;
      }
      this.factions[fKey].foodUsed = used;
      this.factions[fKey].foodCap = cap;
    }
  }

  _emitEvent(kind, payload = {}) {
    this.callbacks.onEvent?.(kind, payload);
  }

  _addPopup(x, y, text, color = '#fde047') {
    this.popups.push({ x, y, text, color, life: 1.05, maxLife: 1.05 });
  }

  _addEffect(kind, x, y, radius, color, duration = 0.45) {
    this.effects.push({ kind, x, y, radius, color, life: duration, maxLife: duration });
  }

  /* ==================== PLAYER / AI COMMANDS ==================== */

  orderMove(unitIds, x, y, attackMove = false) {
    const selected = this.units.filter((u) => unitIds.includes(u.id));
    if (selected.length === 0) return;
    const cols = Math.ceil(Math.sqrt(selected.length));
    selected.forEach((u, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const ox = (col - (cols - 1) * 0.5) * 34;
      const oy = (row - (Math.ceil(selected.length / cols) - 1) * 0.5) * 34;
      u.state = attackMove ? 'attack_move' : 'move';
      u.targetX = clamp(x + ox, 24, MAP_W - 24);
      u.targetY = clamp(y + oy, 24, MAP_H - 24);
      u.targetId = null;
      u.buildOrder = null;
    });
    this._addEffect('ring', x, y, 22, attackMove ? '#fb7185' : '#4ade80', 0.42);
  }

  orderAttackTarget(unitIds, targetId) {
    const selected = this.units.filter((u) => unitIds.includes(u.id));
    for (const u of selected) {
      u.state = 'attack';
      u.targetId = targetId;
      u.buildOrder = null;
    }
  }

  orderHarvest(unit, kind, resourceObj) {
    if (!unit || !unit.isWorker || !resourceObj) return;
    unit.state = 'harvest_go';
    unit.harvestKind = kind;
    unit.harvestTargetId = resourceObj.id;
    unit.targetId = null;
    unit.buildOrder = null;
  }

  canPlaceBuilding(type, x, y) {
    const def = BUILDING_DEFS[type];
    if (!def) return false;
    if (x < 70 || x > MAP_W - 70 || y < 70 || y > MAP_H - 70) return false;
    for (const b of this.buildings) {
      if (Math.abs(b.x - x) < (b.w + def.w) * 0.56 && Math.abs(b.y - y) < (b.h + def.h) * 0.56) {
        return false;
      }
    }
    for (const m of this.goldMines) {
      if (dist(m.x, m.y, x, y) < m.radius + Math.max(def.w, def.h) * 0.65) return false;
    }
    for (const t of this.trees) {
      if (t.lumber > 0 && dist(t.x, t.y, x, y) < t.radius + Math.max(def.w, def.h) * 0.52) return false;
    }
    return true;
  }

  orderBuild(worker, type, x, y) {
    const def = BUILDING_DEFS[type];
    if (!worker || !worker.isWorker || !def) return { ok: false, reason: 'Select a Peasant first' };
    const fac = this.factions[worker.faction];
    if (fac.gold < def.costGold || fac.lumber < def.costLumber) {
      return { ok: false, reason: `Requires ${def.costGold} Gold & ${def.costLumber} Lumber` };
    }
    if (!this.canPlaceBuilding(type, x, y)) {
      return { ok: false, reason: 'Location obstructed' };
    }
    worker.state = 'build_go';
    worker.buildOrder = { type, x, y };
    worker.targetX = x;
    worker.targetY = y;
    return { ok: true };
  }

  queueTrainUnit(building, unitType) {
    if (!building || !building.built) return { ok: false, reason: 'Building not ready' };
    const def = UNIT_DEFS[unitType];
    if (!def) return { ok: false, reason: 'Unknown unit' };
    const fac = this.factions[building.faction];

    if (unitType === 'hero') {
      const hasHero =
        this.units.some((u) => u.faction === building.faction && u.isHero) ||
        this.buildings.some((b) => b.faction === building.faction && b.queue.includes('hero'));
      if (hasHero) return { ok: false, reason: 'Hero already active or summoning' };
    }

    const foodQueued = this.buildings
      .filter((b) => b.faction === building.faction)
      .reduce((sum, b) => sum + b.queue.reduce((q, t) => q + (UNIT_DEFS[t]?.food || 0), 0), 0);

    if (def.food > 0 && fac.foodUsed + foodQueued + def.food > fac.foodCap) {
      return { ok: false, reason: 'Not enough Food — build a Solar Farm' };
    }
    if (fac.gold < def.costGold || fac.lumber < def.costLumber) {
      return { ok: false, reason: `Need ${def.costGold}G${def.costLumber ? ` / ${def.costLumber}L` : ''}` };
    }
    if (building.queue.length >= 5) {
      return { ok: false, reason: 'Production queue full' };
    }

    fac.gold -= def.costGold;
    fac.lumber -= def.costLumber;
    building.queue.push(unitType);
    if (building.queue.length === 1) {
      building.trainTimer = def.trainTime;
    }
    return { ok: true };
  }

  castHeroSkill(hero, skillKey, targetEntity = null) {
    if (!hero || !hero.isHero || hero.stunTimer > 0) return { ok: false, reason: 'Hero unavailable' };
    const sk = HERO_SKILLS[skillKey];
    if (!sk) return { ok: false, reason: 'Unknown skill' };
    if (hero.skillCds[skillKey] > 0) {
      return { ok: false, reason: `${sk.name} cooling down (${hero.skillCds[skillKey].toFixed(1)}s)` };
    }
    if (hero.mana < sk.mana) {
      return { ok: false, reason: `Not enough Mana (needs ${sk.mana})` };
    }

    if (skillKey === 'Q') {
      // Storm Bolt: target selected enemy or auto-pick closest enemy in range
      let target = targetEntity;
      if (!target || target.faction === hero.faction) {
        target = this._findNearestEnemyEntity(hero.faction, hero.x, hero.y, sk.range + 60);
      }
      if (!target) return { ok: false, reason: 'No enemy in Storm Bolt range' };
      if (dist(hero.x, hero.y, target.x, target.y) > sk.range + 75) {
        return { ok: false, reason: 'Enemy out of Storm Bolt range' };
      }
      hero.mana -= sk.mana;
      hero.skillCds.Q = sk.cooldown;
      const dmg = 95 + (hero.level - 1) * 24;
      this.projectiles.push({
        x: hero.x,
        y: hero.y,
        targetId: target.id,
        speed: 520,
        damage: dmg,
        stun: 1.8,
        faction: hero.faction,
        sourceId: hero.id,
        color: '#facc15',
        kind: 'bolt',
      });
      this._emitEvent('storm_bolt', { faction: hero.faction });
      return { ok: true };
    }

    if (skillKey === 'W') {
      // Holy Nova: AoE heal allies + burn enemies
      hero.mana -= sk.mana;
      hero.skillCds.W = sk.cooldown;
      const healAmt = 95 + (hero.level - 1) * 24;
      const burnAmt = 75 + (hero.level - 1) * 20;
      this._addEffect('nova', hero.x, hero.y, sk.radius, '#67e8f9', 0.55);

      for (const u of [...this.units]) {
        const d = dist(hero.x, hero.y, u.x, u.y);
        if (d > sk.radius) continue;
        if (u.faction === hero.faction) {
          const gained = Math.min(u.maxHp - u.hp, healAmt);
          u.hp += gained;
          if (gained > 0) this._addPopup(u.x, u.y - 16, `+${Math.round(gained)}`, '#4ade80');
        } else {
          this._applyDamage(u, burnAmt, hero.faction, hero.id);
        }
      }
      this._emitEvent('holy_nova', { faction: hero.faction });
      return { ok: true };
    }

    if (skillKey === 'E') {
      // War Banner: buff nearby allies
      hero.mana -= sk.mana;
      hero.skillCds.E = sk.cooldown;
      this._addEffect('banner', hero.x, hero.y, sk.radius, '#facc15', 0.65);
      for (const u of this.units) {
        if (u.faction === hero.faction && dist(hero.x, hero.y, u.x, u.y) <= sk.radius) {
          u.buffTimer = 8.0;
        }
      }
      this._addPopup(hero.x, hero.y - 26, 'WAR BANNER!', '#facc15');
      this._emitEvent('banner', { faction: hero.faction });
      return { ok: true };
    }
    return { ok: false };
  }

  /* ==================== SIMULATION TICK ==================== */

  step(dt) {
    if (this.phase !== 'playing') return;
    this.time += dt;

    this._updateBuildings(dt);
    this._updateUnits(dt);
    this._updateProjectiles(dt);
    this._updateEffects(dt);
    this._updateAi(dt);

    this._fogTimer -= dt;
    if (this._fogTimer <= 0) {
      this._fogTimer = 0.14;
      this._updateFog();
    }

    this._checkWinLoss();
  }

  _updateBuildings(dt) {
    for (const b of this.buildings) {
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt);

      if (!b.built) {
        b.buildProgress = Math.min(1, b.buildProgress + dt * 0.28);
        b.hp = Math.min(b.maxHp, b.hp + b.maxHp * dt * 0.24);
        if (b.buildProgress >= 1) {
          b.built = true;
          b.hp = b.maxHp;
          this.factions[b.faction].structuresBuilt += 1;
          this._recomputeFood();
          this._addPopup(b.x, b.y - 30, `${b.name} Ready`, '#67e8f9');
          if (b.faction === FACTIONS.PLAYER) this._emitEvent('build_done');
        }
        continue;
      }

      // Training queue
      if (b.queue.length > 0) {
        b.trainTimer -= dt;
        if (b.trainTimer <= 0) {
          const unitType = b.queue.shift();
          const sx = b.x + (b.faction === FACTIONS.PLAYER ? b.w * 0.5 + 22 : -b.w * 0.5 - 22);
          const sy = b.y + 12;
          const u = this._spawnUnit(b.faction, unitType, sx, sy);
          if (unitType === 'peasant') {
            const nearMine = this._findNearestMine(u.x, u.y);
            if (nearMine) this.orderHarvest(u, 'gold', nearMine);
          } else {
            this.orderMove([u.id], b.rallyX, b.rallyY, true);
          }
          if (b.faction === FACTIONS.PLAYER) this._emitEvent('unit_ready', { type: unitType });
          if (b.queue.length > 0) {
            b.trainTimer = UNIT_DEFS[b.queue[0]].trainTime;
          }
        }
      }

      // Guard Tower auto-attack
      if (b.damage > 0) {
        if (b.attackTimer > 0) b.attackTimer -= dt;
        if (b.attackTimer <= 0) {
          const target = this._findNearestEnemyEntity(b.faction, b.x, b.y, b.range);
          if (target) {
            b.attackTimer = b.attackCd;
            this.projectiles.push({
              x: b.x,
              y: b.y - 18,
              targetId: target.id,
              speed: 440,
              damage: b.damage,
              faction: b.faction,
              color: b.faction === FACTIONS.PLAYER ? '#67e8f9' : '#fb7185',
              kind: 'arrow',
            });
            if (b.faction === FACTIONS.PLAYER) this._emitEvent('arrow');
          }
        }
      }
    }
  }

  _updateUnits(dt) {
    for (const u of [...this.units]) {
      if (u.hp <= 0) continue;
      if (u.flash > 0) u.flash = Math.max(0, u.flash - dt);
      if (u.attackTimer > 0) u.attackTimer = Math.max(0, u.attackTimer - dt);
      if (u.buffTimer > 0) u.buffTimer = Math.max(0, u.buffTimer - dt);

      if (u.isHero) {
        u.mana = Math.min(u.maxMana, u.mana + (UNIT_DEFS.hero.manaRegen + u.level * 0.8) * dt);
        for (const k of ['Q', 'W', 'E']) {
          if (u.skillCds[k] > 0) u.skillCds[k] = Math.max(0, u.skillCds[k] - dt);
        }
      }

      if (u.stunTimer > 0) {
        u.stunTimer = Math.max(0, u.stunTimer - dt);
        continue;
      }

      const speedMult = u.buffTimer > 0 ? 1.3 : 1.0;
      const moveSpeed = u.speed * speedMult;

      // Neutral creep leashing
      if (u.faction === FACTIONS.NEUTRAL && dist(u.x, u.y, u.homeX, u.homeY) > 340) {
        u.state = 'move';
        u.targetId = null;
        u.targetX = u.homeX;
        u.targetY = u.homeY;
      }

      if (u.state === 'build_go' && u.buildOrder) {
        const bo = u.buildOrder;
        if (dist(u.x, u.y, bo.x, bo.y) <= 68) {
          const def = BUILDING_DEFS[bo.type];
          const fac = this.factions[u.faction];
          if (fac.gold >= def.costGold && fac.lumber >= def.costLumber && this.canPlaceBuilding(bo.type, bo.x, bo.y)) {
            fac.gold -= def.costGold;
            fac.lumber -= def.costLumber;
            this._spawnBuilding(u.faction, bo.type, bo.x, bo.y, false);
            if (u.faction === FACTIONS.PLAYER) this._emitEvent('build_start');
          }
          u.buildOrder = null;
          u.state = 'idle';
        } else {
          this._moveUnitToward(u, bo.x, bo.y, moveSpeed, dt);
        }
        continue;
      }

      if (u.state === 'harvest_go') {
        const res =
          u.harvestKind === 'gold'
            ? this.goldMines.find((m) => m.id === u.harvestTargetId && m.gold > 0) || this._findNearestMine(u.x, u.y)
            : this.trees.find((t) => t.id === u.harvestTargetId && t.lumber > 0) || this._findNearestTree(u.x, u.y);
        if (!res) {
          u.state = 'idle';
          continue;
        }
        u.harvestTargetId = res.id;
        if (dist(u.x, u.y, res.x, res.y) <= res.radius + u.radius + 12) {
          u.state = 'harvesting';
          u.harvestTimer = u.harvestKind === 'gold' ? 1.55 : 1.75;
        } else {
          this._moveUnitToward(u, res.x, res.y, moveSpeed, dt);
        }
        continue;
      }

      if (u.state === 'harvesting') {
        u.harvestTimer -= dt;
        if (u.harvestTimer <= 0) {
          if (u.harvestKind === 'gold') {
            const mine = this.goldMines.find((m) => m.id === u.harvestTargetId);
            const amt = mine ? Math.min(14, mine.gold) : 0;
            if (mine) mine.gold -= amt;
            u.carryKind = 'gold';
            u.carryAmount = amt;
          } else {
            const tree = this.trees.find((t) => t.id === u.harvestTargetId);
            const amt = tree ? Math.min(10, tree.lumber) : 0;
            if (tree) tree.lumber -= amt;
            u.carryKind = 'lumber';
            u.carryAmount = amt;
          }
          u.state = 'harvest_return';
        }
        continue;
      }

      if (u.state === 'harvest_return') {
        const drop = this._findNearestDropoff(u.faction, u.x, u.y);
        if (!drop) {
          u.state = 'idle';
          continue;
        }
        if (dist(u.x, u.y, drop.x, drop.y) <= drop.w * 0.55 + u.radius + 14) {
          const mult = u.faction === FACTIONS.AI ? this.difficulty.aiIncomeMult : 1.0;
          const amount = Math.round(u.carryAmount * mult);
          if (u.carryKind === 'gold') {
            this.factions[u.faction].gold += amount;
            if (u.faction === FACTIONS.PLAYER && amount > 0) this._addPopup(drop.x, drop.y - 36, `+${amount}G`, '#facc15');
          } else if (u.carryKind === 'lumber') {
            this.factions[u.faction].lumber += amount;
            if (u.faction === FACTIONS.PLAYER && amount > 0) this._addPopup(drop.x, drop.y - 36, `+${amount}L`, '#4ade80');
          }
          u.carryKind = null;
          u.carryAmount = 0;
          u.state = 'harvest_go';
        } else {
          this._moveUnitToward(u, drop.x, drop.y, moveSpeed, dt);
        }
        continue;
      }

      // Combat targeting for idle / attack_move / attack
      if (u.state === 'attack') {
        const tgt = this._findEntityById(u.targetId);
        if (!tgt || tgt.hp <= 0) {
          u.targetId = null;
          u.state = 'idle';
        } else {
          this._engageTarget(u, tgt, moveSpeed, dt);
          continue;
        }
      }

      if (u.state === 'attack_move' || (u.state === 'idle' && !u.isWorker)) {
        const aggroRange = u.faction === FACTIONS.NEUTRAL ? 160 : 210;
        const foe = this._findNearestEnemyEntity(u.faction, u.x, u.y, aggroRange);
        if (foe) {
          this._engageTarget(u, foe, moveSpeed, dt);
          continue;
        }
      }

      if (u.state === 'move' || u.state === 'attack_move') {
        if (dist(u.x, u.y, u.targetX, u.targetY) <= 10) {
          u.state = 'idle';
        } else {
          this._moveUnitToward(u, u.targetX, u.targetY, moveSpeed, dt);
        }
      }
    }

    // Soft separation (Boids) so squads spread cleanly into Warcraft formations
    for (let i = 0; i < this.units.length; i += 1) {
      const a = this.units[i];
      for (let j = i + 1; j < this.units.length; j += 1) {
        const b = this.units[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minD = a.radius + b.radius + 3;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < minD) {
          const push = (minD - d) * 0.42;
          const nx = dx / d;
          const ny = dy / d;
          a.x = clamp(a.x - nx * push, 24, MAP_W - 24);
          a.y = clamp(a.y - ny * push, 24, MAP_H - 24);
          b.x = clamp(b.x + nx * push, 24, MAP_W - 24);
          b.y = clamp(b.y + ny * push, 24, MAP_H - 24);
        }
      }
    }
  }

  _engageTarget(u, tgt, moveSpeed, dt) {
    const tgtRadius = tgt.w ? Math.max(tgt.w, tgt.h) * 0.48 : tgt.radius || 14;
    const d = dist(u.x, u.y, tgt.x, tgt.y);
    u.facing = tgt.x >= u.x ? 1 : -1;

    if (d <= u.range + tgtRadius) {
      if (u.attackTimer <= 0) {
        const cdMult = u.buffTimer > 0 ? 0.72 : 1.0;
        u.attackTimer = u.attackCd * cdMult;
        const dmg = u.buffTimer > 0 ? Math.round(u.damage * 1.25) : u.damage;
        if (u.ranged) {
          this.projectiles.push({
            x: u.x,
            y: u.y - 6,
            targetId: tgt.id,
            speed: 420,
            damage: dmg,
            faction: u.faction,
            sourceId: u.id,
            color: UNIT_DEFS[u.type]?.projColor || '#fde047',
            kind: 'arrow',
          });
          if (u.faction === FACTIONS.PLAYER) this._emitEvent('arrow');
        } else {
          this._applyDamage(tgt, dmg, u.faction, u.id);
          this._addEffect('slash', tgt.x, tgt.y, 18, u.faction === FACTIONS.PLAYER ? '#67e8f9' : '#fb7185', 0.18);
          if (u.faction === FACTIONS.PLAYER) this._emitEvent('sword');
        }
      }
    } else {
      this._moveUnitToward(u, tgt.x, tgt.y, moveSpeed, dt);
    }
  }

  _moveUnitToward(u, tx, ty, speed, dt) {
    const dx = tx - u.x;
    const dy = ty - u.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.01) return;
    u.facing = dx >= 0 ? 1 : -1;
    const step = Math.min(d, speed * dt);
    u.x = clamp(u.x + (dx / d) * step, 24, MAP_W - 24);
    u.y = clamp(u.y + (dy / d) * step, 24, MAP_H - 24);
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const pr = this.projectiles[i];
      const tgt = this._findEntityById(pr.targetId);
      if (!tgt || tgt.hp <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }
      const dx = tgt.x - pr.x;
      const dy = tgt.y - pr.y;
      const d = Math.hypot(dx, dy);
      if (d <= pr.speed * dt + 12) {
        this._applyDamage(tgt, pr.damage, pr.faction, pr.sourceId);
        if (pr.stun && tgt.stunTimer !== undefined) {
          tgt.stunTimer = Math.max(tgt.stunTimer, pr.stun);
          this._addEffect('bolt_hit', tgt.x, tgt.y, 34, '#facc15', 0.38);
          this._addPopup(tgt.x, tgt.y - 20, 'STUNNED!', '#facc15');
        }
        this.projectiles.splice(i, 1);
      } else {
        pr.x += (dx / d) * pr.speed * dt;
        pr.y += (dy / d) * pr.speed * dt;
      }
    }
  }

  _applyDamage(target, rawDmg, attackerFaction) {
    if (!target || target.hp <= 0) return;
    const dmg = Math.max(2, Math.round(rawDmg - (target.armor || 0) * 0.65));
    target.hp = Math.max(0, target.hp - dmg);
    target.flash = 0.1;

    if (target.hp <= 0) {
      const isBuilding = Boolean(target.w);
      this._addEffect('boom', target.x, target.y, isBuilding ? 56 : 24, '#fb923c', 0.42);

      if (attackerFaction === FACTIONS.PLAYER || attackerFaction === FACTIONS.AI) {
        this.factions[attackerFaction].kills += 1;
        const goldReward = target.faction === FACTIONS.NEUTRAL
          ? UNIT_DEFS[target.type]?.goldReward || 30
          : isBuilding ? 60 : target.isHero ? 120 : 20;
        this.factions[attackerFaction].gold += goldReward;

        if (attackerFaction === FACTIONS.PLAYER) {
          this._addPopup(target.x, target.y - 12, `+${goldReward}G`, '#facc15');
        }

        // Grant XP to allied Hero
        const hero = this.units.find((u) => u.faction === attackerFaction && u.isHero);
        if (hero && !isBuilding) {
          const xpGain = target.faction === FACTIONS.NEUTRAL
            ? UNIT_DEFS[target.type]?.xpReward || 45
            : target.isHero ? 150 : 32;
          this._grantHeroXp(hero, xpGain);
        }
      }

      if (isBuilding) {
        this.buildings = this.buildings.filter((b) => b.id !== target.id);
      } else {
        this.units = this.units.filter((u) => u.id !== target.id);
      }
      this._recomputeFood();
    }
  }

  _grantHeroXp(hero, amount) {
    if (hero.level >= 5) return;
    hero.xp += amount;
    while (hero.level < 5 && hero.xp >= LEVEL_XP[hero.level]) {
      hero.level += 1;
      hero.maxHp += 85;
      hero.hp = hero.maxHp;
      hero.maxMana += 25;
      hero.mana = hero.maxMana;
      hero.damage += 6;
      hero.armor += 1;
      this._addEffect('levelup', hero.x, hero.y, 68, '#facc15', 0.8);
      if (hero.faction === FACTIONS.PLAYER) {
        this._addPopup(hero.x, hero.y - 30, `LEVEL ${hero.level}!`, '#facc15');
        this._emitEvent('level_up', { level: hero.level });
      }
    }
  }

  _updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i -= 1) {
      this.effects[i].life -= dt;
      if (this.effects[i].life <= 0) this.effects.splice(i, 1);
    }
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      this.popups[i].life -= dt;
      this.popups[i].y -= 28 * dt;
      if (this.popups[i].life <= 0) this.popups.splice(i, 1);
    }
  }

  /* ==================== INTELLIGENT STATE-MACHINE AI ==================== */

  _updateAi(dt) {
    this.aiState.thinkTimer -= dt;
    this.aiState.waveTimer -= dt;

    if (this.aiState.thinkTimer <= 0) {
      this.aiState.thinkTimer = 2.4;
      const aiKeep = this.buildings.find((b) => b.faction === FACTIONS.AI && b.type === 'keep');
      if (!aiKeep) return;
      const fac = this.factions[FACTIONS.AI];

      // 1. Keep workers harvesting (up to 4)
      const workers = this.units.filter((u) => u.faction === FACTIONS.AI && u.isWorker);
      for (const w of workers) {
        if (w.state === 'idle') {
          const mine = this._findNearestMine(w.x, w.y);
          if (mine && fac.lumber >= 80) this.orderHarvest(w, 'gold', mine);
          else this.orderHarvest(w, 'lumber', this._findNearestTree(w.x, w.y));
        }
      }
      if (workers.length < 4 && aiKeep.queue.length === 0) {
        this.queueTrainUnit(aiKeep, 'peasant');
      }

      // 2. Build Farm if near food cap
      const idleWorker = workers[0];
      if (idleWorker && fac.foodCap - fac.foodUsed <= 3 && fac.gold >= 55 && fac.lumber >= 20) {
        const fx = aiKeep.x - 160 + ((this.aiState.waveCount * 68) % 210);
        const fy = aiKeep.y + 160 + ((this.aiState.waveCount * 41) % 110);
        if (this.canPlaceBuilding('farm', fx, fy)) {
          this.orderBuild(idleWorker, 'farm', fx, fy);
        }
      }

      // 3. Build Altar if AI Hero died
      const hasAltar = this.buildings.some((b) => b.faction === FACTIONS.AI && b.type === 'altar');
      const hasHero = this.units.some((u) => u.faction === FACTIONS.AI && u.isHero);
      if (!hasHero && !hasAltar && idleWorker && fac.gold >= 135 && fac.lumber >= 45) {
        const ax = aiKeep.x - 140;
        const ay = aiKeep.y - 10;
        if (this.canPlaceBuilding('altar', ax, ay)) this.orderBuild(idleWorker, 'altar', ax, ay);
      } else if (!hasHero && hasAltar) {
        const altar = this.buildings.find((b) => b.faction === FACTIONS.AI && b.type === 'altar' && b.built);
        if (altar) this.queueTrainUnit(altar, 'hero');
      }

      // 4. Train army at Barracks
      const rax = this.buildings.find((b) => b.faction === FACTIONS.AI && b.type === 'barracks' && b.built);
      if (rax && rax.queue.length < 2) {
        const roll = (this.nextId + this.aiState.waveCount) % 5;
        const pick = roll === 4 && fac.gold >= 175 && fac.lumber >= 45
          ? 'knight'
          : roll >= 2 && fac.lumber >= 25
            ? 'archer'
            : 'footman';
        this.queueTrainUnit(rax, pick);
      }

      // 5. AI Hero casts skills in combat!
      const aiHero = this.units.find((u) => u.faction === FACTIONS.AI && u.isHero);
      if (aiHero) {
        const nearFoe = this._findNearestEnemyEntity(FACTIONS.AI, aiHero.x, aiHero.y, 240);
        if (nearFoe) {
          if (aiHero.hp < aiHero.maxHp * 0.65) this.castHeroSkill(aiHero, 'W');
          else this.castHeroSkill(aiHero, 'Q', nearFoe);
        }
      }

      // 6. Base Defense check
      const invader = this._findNearestEnemyEntity(FACTIONS.AI, aiKeep.x, aiKeep.y, 380);
      if (invader) {
        const defenders = this.units.filter((u) => u.faction === FACTIONS.AI && !u.isWorker).map((u) => u.id);
        this.orderMove(defenders, invader.x, invader.y, true);
      }
    }

    // Coordinated Attack Wave
    if (this.aiState.waveTimer <= 0) {
      this.aiState.waveTimer = this.difficulty.aiWaveSec;
      this.aiState.waveCount += 1;
      const army = this.units.filter((u) => u.faction === FACTIONS.AI && !u.isWorker);
      const minArmy = this.difficulty.id === 'recruit' ? 3 : 4;
      if (army.length >= minArmy) {
        const playerKeep = this.buildings.find((b) => b.faction === FACTIONS.PLAYER && b.type === 'keep');
        if (playerKeep) {
          this.orderMove(army.map((u) => u.id), playerKeep.x, playerKeep.y, true);
        }
      }
    }
  }

  _updateFog() {
    // Downgrade live visible (2) -> explored shroud (1)
    for (let i = 0; i < this.fog.length; i += 1) {
      if (this.fog[i] === 2) this.fog[i] = 1;
    }

    const reveal = (cx, cy, radius) => {
      const rCells = Math.ceil(radius / FOG_CELL);
      const col0 = clamp(Math.floor(cx / FOG_CELL) - rCells, 0, FOG_COLS - 1);
      const col1 = clamp(Math.floor(cx / FOG_CELL) + rCells, 0, FOG_COLS - 1);
      const row0 = clamp(Math.floor(cy / FOG_CELL) - rCells, 0, FOG_ROWS - 1);
      const row1 = clamp(Math.floor(cy / FOG_CELL) + rCells, 0, FOG_ROWS - 1);
      const rSq = radius * radius;
      for (let r = row0; r <= row1; r += 1) {
        const py = (r + 0.5) * FOG_CELL;
        for (let c = col0; c <= col1; c += 1) {
          const px = (c + 0.5) * FOG_CELL;
          const dx = px - cx;
          const dy = py - cy;
          if (dx * dx + dy * dy <= rSq) {
            this.fog[r * FOG_COLS + c] = 2;
          }
        }
      }
    };

    for (const u of this.units) {
      if (u.faction === FACTIONS.PLAYER) reveal(u.x, u.y, u.vision);
    }
    for (const b of this.buildings) {
      if (b.faction === FACTIONS.PLAYER) reveal(b.x, b.y, b.vision);
    }
  }

  isVisibleToPlayer(x, y) {
    const c = clamp(Math.floor(x / FOG_CELL), 0, FOG_COLS - 1);
    const r = clamp(Math.floor(y / FOG_CELL), 0, FOG_ROWS - 1);
    return this.fog[r * FOG_COLS + c] === 2;
  }

  _checkWinLoss() {
    const playerKeep = this.buildings.some((b) => b.faction === FACTIONS.PLAYER && b.type === 'keep');
    const aiKeep = this.buildings.some((b) => b.faction === FACTIONS.AI && b.type === 'keep');
    if (!aiKeep) {
      this.phase = 'victory';
      this.winner = FACTIONS.PLAYER;
      this._emitEvent('victory', this.getMatchSummary(true));
    } else if (!playerKeep) {
      this.phase = 'defeat';
      this.winner = FACTIONS.AI;
      this._emitEvent('defeat', this.getMatchSummary(false));
    }
  }

  getMatchSummary(victory) {
    const pf = this.factions[FACTIONS.PLAYER];
    const hero = this.units.find((u) => u.faction === FACTIONS.PLAYER && u.isHero);
    const timeBonus = victory ? Math.max(0, 6000 - Math.round(this.time * 8)) : 0;
    const diffMult = this.difficulty.id === 'warlord' ? 1.5 : this.difficulty.id === 'veteran' ? 1.2 : 1.0;
    const score = Math.round((pf.kills * 150 + pf.structuresBuilt * 180 + (victory ? 3000 : 0) + timeBonus) * diffMult);
    return {
      victory,
      score,
      kills: pf.kills,
      structuresBuilt: pf.structuresBuilt,
      heroLevel: hero ? hero.level : 1,
      durationMs: Math.round(this.time * 1000),
      difficulty: this.difficulty.label,
    };
  }

  /* ==================== HELPERS ==================== */

  _findEntityById(id) {
    if (!id) return null;
    return this.units.find((u) => u.id === id) || this.buildings.find((b) => b.id === id) || null;
  }

  _findNearestMine(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const m of this.goldMines) {
      if (m.gold <= 0) continue;
      const d = dist(x, y, m.x, m.y);
      if (d < bestD) { bestD = d; best = m; }
    }
    return best;
  }

  _findNearestTree(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const t of this.trees) {
      if (t.lumber <= 0) continue;
      const d = dist(x, y, t.x, t.y);
      if (d < bestD) { bestD = d; best = t; }
    }
    return best;
  }

  _findNearestDropoff(faction, x, y) {
    let best = null;
    let bestD = Infinity;
    for (const b of this.buildings) {
      if (b.faction !== faction || !b.built || !b.isDropoff) continue;
      const d = dist(x, y, b.x, b.y);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  _findNearestEnemyEntity(faction, x, y, maxRange) {
    let best = null;
    let bestD = maxRange;
    for (const u of this.units) {
      if (u.faction === faction || u.hp <= 0) continue;
      if (faction === FACTIONS.NEUTRAL && u.faction === FACTIONS.NEUTRAL) continue;
      const d = dist(x, y, u.x, u.y);
      if (d < bestD) { bestD = d; best = u; }
    }
    if (best) return best;
    for (const b of this.buildings) {
      if (b.faction === faction || b.hp <= 0) continue;
      const d = dist(x, y, b.x, b.y) - Math.max(b.w, b.h) * 0.4;
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  runSelfTests() {
    const results = {};

    // 1. Initial economy & units
    const playerUnits = this.units.filter((u) => u.faction === FACTIONS.PLAYER);
    const aiUnits = this.units.filter((u) => u.faction === FACTIONS.AI);
    const neutrals = this.units.filter((u) => u.faction === FACTIONS.NEUTRAL);
    results.initial_armies_and_creeps = {
      pass: playerUnits.length >= 6 && aiUnits.length >= 5 && neutrals.length >= 8,
      detail: `player=${playerUnits.length}, ai=${aiUnits.length}, creeps=${neutrals.length}`,
    };

    // 2. Fog of war reveals player base while hiding enemy base
    const playerKeep = this.buildings.find((b) => b.faction === FACTIONS.PLAYER && b.type === 'keep');
    const aiKeep = this.buildings.find((b) => b.faction === FACTIONS.AI && b.type === 'keep');
    results.fog_of_war_working = {
      pass:
        this.isVisibleToPlayer(playerKeep.x, playerKeep.y) &&
        !this.isVisibleToPlayer(aiKeep.x, aiKeep.y),
      detail: 'Player Keep visible, Enemy Keep hidden under fog',
    };

    // 3. Training & Hero skills sanity (in isolated sim instance)
    const testSim = new CitadelSim();
    testSim.phase = 'playing';
    const keep = testSim.buildings.find((b) => b.faction === FACTIONS.PLAYER && b.type === 'keep');
    const trainRes = testSim.queueTrainUnit(keep, 'peasant');
    const hero = testSim.units.find((u) => u.faction === FACTIONS.PLAYER && u.isHero);
    const novaRes = testSim.castHeroSkill(hero, 'W');
    testSim._grantHeroXp(hero, 150);
    results.training_skills_and_hero_level = {
      pass: trainRes.ok && novaRes.ok && hero.level >= 2,
      detail: `train=${trainRes.ok}, nova=${novaRes.ok}, heroLv=${hero.level}`,
    };

    // 4. Simulation steps advance workers & harvest gold
    const startGold = testSim.factions[FACTIONS.PLAYER].gold;
    for (let i = 0; i < 600; i += 1) testSim.step(1 / 60);
    const endGold = testSim.factions[FACTIONS.PLAYER].gold;
    results.worker_harvest_loop = {
      pass: endGold > startGold,
      detail: `gold ${startGold} -> ${endGold} after 10s sim`,
    };

    return results;
  }
}
