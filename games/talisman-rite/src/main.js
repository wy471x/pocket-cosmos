/**
 * Talisman Rite — Retro HK Moonlit Taoist Folklore Roguelike Deckbuilder
 * Complete Slay-the-Spire combat loop, 6-node expedition map, relics, Shrine & Ghost Market,
 * VFX integration, Web Audio sound effects, and Pocket Cosmos cloud/local Hall of Fame.
 */

import {
  CARD_DEFS,
  EXPEDITION_NODES,
  RELIC_DEFS,
  REWARD_POOL,
  createEnemyInstance,
  createStarterDeck,
  getCardStats,
} from './cards.js';
import { TalismanAudio } from './audio.js';
import { TalismanVfx } from './vfx.js';
import {
  AVATARS,
  CosmosCloudClient,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  getAvatarMeta,
  validatePassword,
  validateUsername,
} from '../../../shared/supabase.js';

const LOCAL_SAVE_KEY = 'talisman_rite_save_v1';
const GAME_ID = 'talisman-rite';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shuffle(arr, rng = Math.random) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function loadLocalSave() {
  try {
    const raw = window.localStorage?.getItem(LOCAL_SAVE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        bestScore: Number(p.bestScore) || 0,
        clears: Number(p.clears) || 0,
        bestNode: Number(p.bestNode) || 0,
        history: Array.isArray(p.history) ? p.history.slice(0, 10) : [],
      };
    }
  } catch (_) {}
  return { bestScore: 0, clears: 0, bestNode: 0, history: [] };
}

class TalismanRiteApp {
  constructor() {
    this.audio = new TalismanAudio();
    this.cloud = new CosmosCloudClient();
    this.save = loadLocalSave();

    this.vfxCanvas = document.getElementById('fx-canvas');
    this.vfx = new TalismanVfx(this.vfxCanvas);

    // Phase: 'title' | 'battle' | 'reward' | 'shrine' | 'market' | 'victory' | 'defeat'
    this.phase = 'title';
    this.busy = false;
    this.time = 0;

    // Run state
    this.nodeIndex = 0;
    this.score = 0;
    this.coins = 50;
    this.turnNumber = 1;
    this.firstAttackPlayedThisTurn = false;
    this.cardsPlayedTotal = 0;
    this.enemiesBanished = 0;

    this.hero = {
      hp: 72,
      maxHp: 72,
      block: 0,
      qi: 3,
      maxQi: 3,
      strength: 0,
      poison: 0,
      thorns: 0,
    };

    this.relics = ['luopan'];
    this.masterDeck = createStarterDeck();
    this.drawPile = [];
    this.hand = [];
    this.discardPile = [];
    this.enemies = [];
    this.selectedEnemyIdx = 0;

    this.rewardOptions = [];
    this.rewardRelic = null;
    this.marketOffers = [];
    this.marketPurgeUsed = false;
    this.marketTonicUsed = false;

    this.authMode = 'login';
    this.selectedAvatar = 'spire';

    this._cacheDom();
    this._bindEvents();
    this._initCloud();
    this._renderEntryUi();
    this._exposeDebug();

    this._lastNow = performance.now();
    this._loop();
  }

  _cacheDom() {
    this.elTitle = document.getElementById('title-overlay');
    this.elGame = document.getElementById('game-shell');
    this.elMapTrack = document.getElementById('map-track');
    this.elRelicsBar = document.getElementById('relics-bar');
    this.elHudHp = document.getElementById('hud-hp');
    this.elHudCoins = document.getElementById('hud-coins');
    this.elHudScore = document.getElementById('hud-score');
    this.elHudNode = document.getElementById('hud-node');

    this.elHeroCard = document.getElementById('hero-unit');
    this.elHeroHpBar = document.getElementById('hero-hp-fill');
    this.elHeroHpText = document.getElementById('hero-hp-text');
    this.elHeroStatuses = document.getElementById('hero-statuses');
    this.elEnemiesWrap = document.getElementById('enemies-wrap');

    this.elQiOrb = document.getElementById('qi-value');
    this.elDrawCount = document.getElementById('draw-count');
    this.elDiscardCount = document.getElementById('discard-count');
    this.elHand = document.getElementById('hand-fan');
    this.elBtnEndTurn = document.getElementById('btn-end-turn');

    this.elModalPanel = document.getElementById('event-overlay');
    this.elModalBody = document.getElementById('event-body');
    this.elEndOverlay = document.getElementById('end-overlay');
    this.elAuthModal = document.getElementById('auth-overlay');
    this.elLbModal = document.getElementById('lb-overlay');
    this.elLbContent = document.getElementById('lb-content');
    this.elDeckModal = document.getElementById('deck-overlay');
    this.elDeckContent = document.getElementById('deck-content');
    this.elToast = document.getElementById('toast');

    this.elEntryStats = document.getElementById('entry-stats');
    this.elEntryAvatar = document.getElementById('entry-avatar');
    this.elEntryName = document.getElementById('entry-name');
    this.elEntrySub = document.getElementById('entry-sub');
    this.elBtnEntryAuth = document.getElementById('btn-entry-auth');
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.vfx.resize());

    window.addEventListener('keydown', (e) => {
      if (this._isModalOpen() || this.phase !== 'battle' || this.busy) return;
      if (e.code === 'KeyE' || e.code === 'Space') {
        e.preventDefault();
        this.endPlayerTurn();
      } else if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        if (idx < this.hand.length) this.playCard(idx);
      } else if (e.code === 'Tab') {
        e.preventDefault();
        this._cycleTarget();
      }
    });

    document.getElementById('btn-start')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playBell();
      this.startNewRun();
    });

    this.elBtnEndTurn?.addEventListener('click', () => {
      this.audio.unlock();
      this.endPlayerTurn();
    });

    document.getElementById('btn-view-deck')?.addEventListener('click', () => this._openDeckModal());
    document.getElementById('btn-close-deck')?.addEventListener('click', () => this.elDeckModal?.classList.add('hidden'));

    document.getElementById('btn-hud-home')?.addEventListener('click', () => {
      this.phase = 'title';
      this.elTitle?.classList.remove('hidden');
      this.elGame?.classList.add('hidden');
      this.elModalPanel?.classList.add('hidden');
      this.elEndOverlay?.classList.add('hidden');
      this._renderEntryUi();
    });

    document.getElementById('btn-hud-restart')?.addEventListener('click', () => this.startNewRun());
    document.getElementById('btn-hud-mute')?.addEventListener('click', (e) => {
      const m = this.audio.toggleMute();
      e.currentTarget.textContent = m ? '🔇' : '🔊';
    });

    document.getElementById('btn-end-retry')?.addEventListener('click', () => this.startNewRun());
    document.getElementById('btn-end-home')?.addEventListener('click', () => {
      this.phase = 'title';
      this.elEndOverlay?.classList.add('hidden');
      this.elGame?.classList.add('hidden');
      this.elTitle?.classList.remove('hidden');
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
      !this.elLbModal?.classList.contains('hidden') ||
      !this.elDeckModal?.classList.contains('hidden')
    );
  }

  startNewRun() {
    this.nodeIndex = 0;
    this.score = 0;
    this.coins = 50;
    this.cardsPlayedTotal = 0;
    this.enemiesBanished = 0;
    this.hero = {
      hp: 72,
      maxHp: 72,
      block: 0,
      qi: 3,
      maxQi: 3,
      strength: 0,
      poison: 0,
      thorns: 0,
    };
    this.relics = ['luopan'];
    this.masterDeck = createStarterDeck();

    this.elTitle?.classList.add('hidden');
    this.elEndOverlay?.classList.add('hidden');
    this.elModalPanel?.classList.add('hidden');
    this.elGame?.classList.remove('hidden');
    this.vfx.resize();
    this._enterNode(0);
  }

  _enterNode(idx) {
    this.nodeIndex = idx;
    const node = EXPEDITION_NODES[idx];
    if (!node) {
      this._triggerRunEnd(true);
      return;
    }

    this.elModalPanel?.classList.add('hidden');
    this._renderMapTrack();

    if (node.type === 'shrine') {
      this.phase = 'shrine';
      this._renderShrine();
      this._renderHud();
      return;
    }

    if (node.type === 'market') {
      this.phase = 'market';
      this._initMarket();
      this._renderMarket();
      this._renderHud();
      return;
    }

    // Battle / Elite / Boss node
    this.phase = 'battle';
    this.busy = false;
    this.turnNumber = 1;
    this.hero.block = this.relics.includes('luopan') ? 6 : 0;
    this.hero.strength = 0;
    this.hero.poison = 0;
    this.hero.thorns = 0;

    this.enemies = node.enemies.map((tid) => createEnemyInstance(tid));
    this.selectedEnemyIdx = 0;

    this.drawPile = shuffle(this.masterDeck.map((c) => ({ ...c })));
    this.hand = [];
    this.discardPile = [];

    this._startPlayerTurn(true);
    this.showToast(`${node.icon} ${node.title} — ${node.chinese}`);
  }

  _startPlayerTurn(isFirstTurn = false) {
    this.firstAttackPlayedThisTurn = false;
    // Block resets at start of turn (keep Luopan start-of-battle shield on turn 1!)
    if (!isFirstTurn) {
      this.hero.block = 0;
    }
    this.hero.qi = this.hero.maxQi + (isFirstTurn && this.relics.includes('bronze_bell') ? 1 : 0);

    // Sticky Rice Pouch relic
    if (this.relics.includes('rice_pouch')) {
      if (this.hero.poison > 0) this.hero.poison = Math.max(0, this.hero.poison - 2);
      this.hero.block += 3;
    }

    // Hero Corpse Poison tick at start of turn
    if (!isFirstTurn && this.hero.poison > 0) {
      const dmg = this.hero.poison;
      this.hero.hp = Math.max(0, this.hero.hp - dmg);
      this.hero.poison = Math.max(0, this.hero.poison - 1);
      const hc = this._getElCenter(this.elHeroCard);
      this.vfx.spawnFloatText(hc.x, hc.y - 30, `☠ -${dmg}`, '#4ade80');
      if (this.hero.hp <= 0) {
        this._renderAll();
        this._triggerRunEnd(false);
        return;
      }
    }

    this._drawCards(5);
    this._ensureValidTarget();
    this._renderAll();
  }

  _drawCards(count) {
    for (let i = 0; i < count; i += 1) {
      if (this.hand.length >= 9) break;
      if (this.drawPile.length === 0) {
        if (this.discardPile.length === 0) break;
        this.drawPile = shuffle(this.discardPile);
        this.discardPile = [];
      }
      const next = this.drawPile.pop();
      if (next) this.hand.push(next);
    }
  }

  _ensureValidTarget() {
    const aliveIdx = this.enemies.findIndex((e) => e.hp > 0);
    if (aliveIdx === -1) return;
    if (!this.enemies[this.selectedEnemyIdx] || this.enemies[this.selectedEnemyIdx].hp <= 0) {
      this.selectedEnemyIdx = aliveIdx;
    }
  }

  _cycleTarget() {
    const alive = this.enemies
      .map((e, i) => ({ e, i }))
      .filter((x) => x.e.hp > 0);
    if (alive.length <= 1) return;
    const cur = alive.findIndex((x) => x.i === this.selectedEnemyIdx);
    this.selectedEnemyIdx = alive[(cur + 1) % alive.length].i;
    this._renderEnemies();
  }

  _getElCenter(el) {
    if (!el) return { x: this.vfx.width * 0.5, y: this.vfx.height * 0.45 };
    const r = el.getBoundingClientRect();
    const cr = this.vfxCanvas.getBoundingClientRect();
    return {
      x: r.left - cr.left + r.width * 0.5,
      y: r.top - cr.top + r.height * 0.45,
    };
  }

  _calcCardDamage(baseDmg, target) {
    let dmg = baseDmg + this.hero.strength;
    if (this.relics.includes('cinnabar_stone') && !this.firstAttackPlayedThisTurn) {
      dmg += 5;
    }
    if (target && target.vulnerable > 0) {
      dmg = Math.round(dmg * 1.5);
    }
    return Math.max(0, dmg);
  }

  playCard(handIdx) {
    if (this.phase !== 'battle' || this.busy) return false;
    const card = this.hand[handIdx];
    if (!card) return false;
    const def = CARD_DEFS[card.id];
    if (def.cost > this.hero.qi) {
      this.showToast('Not enough Qi! End Turn to recharge.');
      return false;
    }

    this._ensureValidTarget();
    const target = this.enemies[this.selectedEnemyIdx];
    const stats = getCardStats(card);

    this.hero.qi -= def.cost;
    this.hand.splice(handIdx, 1);
    this.discardPile.push(card);
    this.cardsPlayedTotal += 1;

    const heroPt = this._getElCenter(this.elHeroCard);
    const enemyEl = document.querySelector(`[data-enemy-idx="${this.selectedEnemyIdx}"]`);
    const targetPt = this._getElCenter(enemyEl);

    // Sound & VFX
    if (def.vfx === 'thunder') this.audio.playThunder();
    else if (def.vfx === 'sword') this.audio.playSword();
    else if (def.vfx === 'talisman') this.audio.playTalisman();
    else if (def.vfx === 'rice') this.audio.playBell();
    else this.audio.playWard();

    const applyHitToEnemy = (enemy, idx, rawDmg, extraEffects = {}) => {
      if (!enemy || enemy.hp <= 0) return;
      const eEl = document.querySelector(`[data-enemy-idx="${idx}"]`);
      const pt = this._getElCenter(eEl);

      let totalDmg = rawDmg;
      if (extraEffects.shatter && enemy.block > 0) {
        enemy.block = 0;
        totalDmg += extraEffects.bonusArmored || 0;
        this.vfx.spawnFloatText(pt.x, pt.y - 54, 'SHATTER!', '#fb7185');
      }

      const absorbed = Math.min(enemy.block, totalDmg);
      enemy.block -= absorbed;
      const hpDmg = Math.max(0, totalDmg - absorbed);
      enemy.hp = Math.max(0, enemy.hp - hpDmg);
      enemy.hitFlash = 0.25;
      this.score += hpDmg * 4 + absorbed * 2;

      if (extraEffects.weak) enemy.weak += extraEffects.weak;
      if (extraEffects.vuln) enemy.vulnerable += extraEffects.vuln;
      if (extraEffects.burn) enemy.burn += extraEffects.burn;

      if (def.vfx === 'thunder') this.vfx.spawnThunderStrike(pt.x, pt.y);
      else if (def.vfx === 'sword') this.vfx.spawnSwordSlash(pt.x, pt.y);
      else if (def.vfx === 'rice') this.vfx.spawnRiceBurst(pt.x, pt.y);
      else this.vfx.spawnTalismanThrow(heroPt.x + 25, heroPt.y - 10, pt.x, pt.y);

      if (hpDmg > 0) {
        this.vfx.spawnFloatText(pt.x, pt.y - 22, `-${hpDmg}`, '#fde047');
      } else if (absorbed > 0) {
        this.vfx.spawnFloatText(pt.x, pt.y - 22, `🛡 ${absorbed}`, '#93c5fd');
      }

      if (eEl) {
        eEl.classList.remove('hit-shake');
        void eEl.offsetWidth;
        eEl.classList.add('hit-shake');
      }
      if (enemy.hp <= 0) {
        this.enemiesBanished += 1;
        this.score += enemy.isBoss ? 600 : enemy.isElite ? 300 : 140;
      }
    };

    // Single-target damage
    if (stats.dmg && target) {
      const hits = stats.hits || 1;
      for (let h = 0; h < hits; h += 1) {
        if (target.hp <= 0) break;
        const dmg = this._calcCardDamage(stats.dmg, target);
        applyHitToEnemy(target, this.selectedEnemyIdx, dmg, {
          weak: h === 0 ? stats.weak : 0,
          vuln: h === 0 ? stats.vuln : 0,
          burn: h === 0 ? stats.burn : 0,
          shatter: h === 0 ? stats.shatter : false,
          bonusArmored: h === 0 ? stats.bonusArmored : 0,
        });
        if (def.type === 'attack') this.firstAttackPlayedThisTurn = true;
      }
    }

    // AoE damage / AoE weak
    if (stats.dmgAll || stats.weakAll) {
      this.enemies.forEach((en, idx) => {
        if (en.hp <= 0) return;
        const dmg = stats.dmgAll ? this._calcCardDamage(stats.dmgAll, en) : 0;
        if (dmg > 0) {
          applyHitToEnemy(en, idx, dmg, { weak: stats.weakAll || 0 });
        } else if (stats.weakAll) {
          en.weak += stats.weakAll;
          const pt = this._getElCenter(document.querySelector(`[data-enemy-idx="${idx}"]`));
          this.vfx.spawnFloatText(pt.x, pt.y - 30, `SEAL +${stats.weakAll}`, '#facc15');
        }
      });
      if (stats.dmgAll && def.type === 'attack') this.firstAttackPlayedThisTurn = true;
    }

    // Self Block / Buffs / Healing / Qi / Draw
    if (stats.block) {
      this.hero.block += stats.block;
      this.vfx.spawnBaguaShield(heroPt.x, heroPt.y);
      this.vfx.spawnFloatText(heroPt.x, heroPt.y - 34, `+${stats.block} 🛡`, '#60a5fa');
    }
    if (stats.cleanse && this.hero.poison > 0) {
      const cleared = Math.min(this.hero.poison, stats.cleanse);
      this.hero.poison -= cleared;
      this.vfx.spawnRiceBurst(heroPt.x, heroPt.y);
      this.vfx.spawnFloatText(heroPt.x, heroPt.y - 54, `PURIFIED -${cleared}☠`, '#e2e8f0');
    }
    if (stats.thorns) {
      this.hero.thorns += stats.thorns;
      this.vfx.spawnFloatText(heroPt.x, heroPt.y - 58, `MIRROR +${stats.thorns}`, '#fde047');
    }
    if (stats.strength) {
      this.hero.strength += stats.strength;
      this.vfx.spawnBaguaShield(heroPt.x, heroPt.y);
      this.vfx.spawnFloatText(heroPt.x, heroPt.y - 52, `YANG +${stats.strength}`, '#fb923c');
    }
    if (stats.heal) {
      const gained = Math.min(this.hero.maxHp - this.hero.hp, stats.heal);
      this.hero.hp += gained;
      if (gained > 0) this.vfx.spawnFloatText(heroPt.x, heroPt.y - 44, `+${gained} HP`, '#4ade80');
    }
    if (stats.qi) {
      this.hero.qi += stats.qi;
      this.vfx.spawnFloatText(heroPt.x, heroPt.y - 42, `+${stats.qi} QI`, '#38bdf8');
    }
    if (stats.draw) {
      this._drawCards(stats.draw);
    }

    this._ensureValidTarget();
    this._renderAll();

    // Check battle victory!
    if (this.enemies.every((e) => e.hp <= 0)) {
      this._handleBattleVictory();
    }
    return true;
  }

  endPlayerTurn() {
    if (this.phase !== 'battle' || this.busy) return;
    this.busy = true;
    this.audio.playEndTurn();

    // Discard remaining hand
    while (this.hand.length) this.discardPile.push(this.hand.pop());
    this._renderHand();

    // Resolve each living enemy's turn cleanly
    const living = this.enemies.filter((e) => e.hp > 0);
    let step = 0;

    const runNextEnemy = () => {
      if (this.phase !== 'battle') {
        this.busy = false;
        return;
      }
      if (step >= living.length) {
        this.busy = false;
        if (this.enemies.every((e) => e.hp <= 0)) {
          this._handleBattleVictory();
          return;
        }
        if (this.hero.hp <= 0) {
          this._triggerRunEnd(false);
          return;
        }
        this.turnNumber += 1;
        this._startPlayerTurn(false);
        return;
      }

      const enemy = living[step++];
      const eIdx = this.enemies.indexOf(enemy);
      const eEl = document.querySelector(`[data-enemy-idx="${eIdx}"]`);
      const ePt = this._getElCenter(eEl);
      const hPt = this._getElCenter(this.elHeroCard);

      // Yang Burn tick on enemy first!
      if (enemy.burn > 0) {
        const bDmg = enemy.burn;
        enemy.hp = Math.max(0, enemy.hp - bDmg);
        enemy.burn = Math.max(0, enemy.burn - 1);
        this.vfx.spawnFloatText(ePt.x, ePt.y - 36, `🔥 -${bDmg}`, '#fb923c');
        if (enemy.hp <= 0) {
          this.enemiesBanished += 1;
          this.score += enemy.isBoss ? 600 : enemy.isElite ? 300 : 140;
          this._renderEnemies();
          setTimeout(runNextEnemy, 260);
          return;
        }
      }

      enemy.block = 0;
      const intent = enemy.pattern[enemy.turnIdx % enemy.pattern.length];
      enemy.turnIdx += 1;

      const calcEnemyDmg = (base) => {
        let d = base + enemy.strength;
        if (enemy.weak > 0) d = Math.floor(d * 0.75);
        return Math.max(1, d);
      };

      if (intent.block) {
        enemy.block += intent.block;
        this.vfx.spawnFloatText(ePt.x, ePt.y - 30, `+${intent.block} 🛡`, '#93c5fd');
      }
      if (intent.strength) {
        enemy.strength += intent.strength;
        this.vfx.spawnFloatText(ePt.x, ePt.y - 52, `YIN +${intent.strength}`, '#c084fc');
      }

      if (intent.dmg) {
        const incoming = calcEnemyDmg(intent.dmg);
        const blocked = Math.min(this.hero.block, incoming);
        this.hero.block -= blocked;
        const hpLoss = incoming - blocked;
        this.hero.hp = Math.max(0, this.hero.hp - hpLoss);

        this.audio.playJiangshiHit();
        if (eEl) {
          eEl.classList.remove('enemy-lunge');
          void eEl.offsetWidth;
          eEl.classList.add('enemy-lunge');
        }
        this.vfx.spawnClawStrike(hPt.x, hPt.y);

        if (hpLoss > 0) {
          this.vfx.spawnFloatText(hPt.x, hPt.y - 26, `-${hpLoss}`, '#f87171');
          if (intent.poison) {
            this.hero.poison += intent.poison;
            this.vfx.spawnFloatText(hPt.x, hPt.y - 54, `☠ POISON +${intent.poison}`, '#4ade80');
          }
        } else {
          this.vfx.spawnFloatText(hPt.x, hPt.y - 26, `BLOCKED!`, '#60a5fa');
        }

        // Bagua Mirror reflection!
        if (this.hero.thorns > 0 && enemy.hp > 0) {
          enemy.hp = Math.max(0, enemy.hp - this.hero.thorns);
          this.vfx.spawnFloatText(ePt.x, ePt.y - 24, `☯ -${this.hero.thorns}`, '#fde047');
        }
      }

      // Decay debuffs on enemy
      if (enemy.weak > 0) enemy.weak -= 1;
      if (enemy.vulnerable > 0) enemy.vulnerable -= 1;

      this._renderAll();
      if (this.hero.hp <= 0) {
        this.busy = false;
        this._triggerRunEnd(false);
        return;
      }
      setTimeout(runNextEnemy, 340);
    };

    setTimeout(runNextEnemy, 180);
  }

  _handleBattleVictory() {
    const node = EXPEDITION_NODES[this.nodeIndex];
    this.audio.playVictory();
    this.coins += node.coins || 50;
    this.score += 180 + this.hero.hp * 2;

    if (this.relics.includes('jade_cicada')) {
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 10);
    }

    // Final boss vanquished!
    if (this.nodeIndex >= EXPEDITION_NODES.length - 1) {
      this.score += 800;
      this._triggerRunEnd(true);
      return;
    }

    // Offer 3 distinct new Taoist cards + optional Relic drop
    this.phase = 'reward';
    this.rewardOptions = shuffle(REWARD_POOL).slice(0, 3);
    this.rewardRelic = null;
    if (node.relicDrop) {
      const unowned = Object.keys(RELIC_DEFS).filter((id) => !this.relics.includes(id));
      if (unowned.length) {
        this.rewardRelic = unowned[Math.floor(Math.random() * unowned.length)];
        this.relics.push(this.rewardRelic);
      }
    }
    this._renderHud();
    this._renderRewardModal(node);
  }

  _renderRewardModal(node) {
    if (!this.elModalPanel || !this.elModalBody) return;
    const relicHtml = this.rewardRelic
      ? `<div class="relic-banner">✨ Sacred Relic Claimed: <strong>${RELIC_DEFS[this.rewardRelic].glyph} ${RELIC_DEFS[this.rewardRelic].name} (${RELIC_DEFS[this.rewardRelic].chinese})</strong> — ${RELIC_DEFS[this.rewardRelic].desc}</div>`
      : '';

    this.elModalBody.innerHTML = `
      <div class="ev-tag">EXORCISM COMPLETE · +${node.coins} SPIRIT COINS</div>
      <h2>Choose a New Talisman</h2>
      <p class="ev-sub">Add one Taoist technique to your deck before advancing deeper into the mist.</p>
      ${relicHtml}
      <div class="reward-grid">
        ${this.rewardOptions.map((id) => this._buildCardMarkup({ id, upgraded: false }, -1, 'reward-card')).join('')}
      </div>
      <div class="ev-actions">
        <button class="seal-btn" id="btn-skip-reward" type="button">Skip & Take +25 Coins</button>
      </div>
    `;
    this.elModalPanel.classList.remove('hidden');

    this.elModalBody.querySelectorAll('.reward-card').forEach((el, i) => {
      el.addEventListener('click', () => {
        const chosenId = this.rewardOptions[i];
        this.masterDeck.push({
          uid: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          id: chosenId,
          upgraded: false,
        });
        this.audio.playBell();
        this._enterNode(this.nodeIndex + 1);
      });
    });

    document.getElementById('btn-skip-reward')?.addEventListener('click', () => {
      this.coins += 25;
      this.audio.playBell();
      this._enterNode(this.nodeIndex + 1);
    });
  }

  _renderShrine() {
    if (!this.elModalPanel || !this.elModalBody) return;
    const healAmt = Math.round(this.hero.maxHp * 0.35);
    const upgradable = this.masterDeck.filter((c) => !c.upgraded);
    const unownedRelics = Object.keys(RELIC_DEFS).filter((id) => !this.relics.includes(id));

    this.elModalBody.innerHTML = `
      <div class="ev-tag">🕯 INCENSE SHRINE · 茅山香火观</div>
      <h2>Sanctuary Beneath the Moonlight</h2>
      <p class="ev-sub">Warm incense wards off the night chill. Choose one blessing before facing the Copper-Armored Corpse.</p>
      <div class="shrine-grid">
        <button class="shrine-opt" id="shrine-rest" type="button">
          <div class="sh-ico">🍵</div>
          <div class="sh-title">Burn Incense & Rest</div>
          <div class="sh-desc">Restore <strong>+${healAmt} HP</strong> (Current: ${this.hero.hp}/${this.hero.maxHp})</div>
        </button>
        <button class="shrine-opt" id="shrine-upgrade" type="button" ${upgradable.length ? '' : 'disabled'}>
          <div class="sh-ico">🖌</div>
          <div class="sh-title">Consecrate a Talisman</div>
          <div class="sh-desc">Upgrade any card in your deck to a golden <strong>+</strong> seal.</div>
        </button>
        <button class="shrine-opt" id="shrine-relic" type="button" ${unownedRelics.length ? '' : 'disabled'}>
          <div class="sh-ico">🧭</div>
          <div class="sh-title">Claim Temple Relic</div>
          <div class="sh-desc">Receive a random sacred Taoist Relic for the rest of this run.</div>
        </button>
      </div>
    `;
    this.elModalPanel.classList.remove('hidden');

    document.getElementById('shrine-rest')?.addEventListener('click', () => {
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + healAmt);
      this.audio.playWard();
      this.showToast(`Restored +${healAmt} HP!`);
      this._enterNode(this.nodeIndex + 1);
    });

    document.getElementById('shrine-upgrade')?.addEventListener('click', () => {
      this._renderUpgradePicker();
    });

    document.getElementById('shrine-relic')?.addEventListener('click', () => {
      if (unownedRelics.length) {
        const rid = unownedRelics[Math.floor(Math.random() * unownedRelics.length)];
        this.relics.push(rid);
        this.audio.playBell();
        this.showToast(`Claimed ${RELIC_DEFS[rid].glyph} ${RELIC_DEFS[rid].name}!`);
      }
      this._enterNode(this.nodeIndex + 1);
    });
  }

  _renderUpgradePicker() {
    const upgradable = this.masterDeck.filter((c) => !c.upgraded);
    this.elModalBody.innerHTML = `
      <div class="ev-tag">🖌 CONSECRATE TALISMAN</div>
      <h2>Select a Card to Upgrade (+)</h2>
      <div class="reward-grid compact-grid">
        ${upgradable.slice(0, 8).map((c) => this._buildCardMarkup({ ...c, upgraded: true }, -1, 'upg-card', c.uid)).join('')}
      </div>
    `;
    this.elModalBody.querySelectorAll('.upg-card').forEach((el) => {
      el.addEventListener('click', () => {
        const uid = el.getAttribute('data-uid');
        const target = this.masterDeck.find((c) => c.uid === uid);
        if (target) target.upgraded = true;
        this.audio.playTalisman();
        this.showToast(`Consecrated ${CARD_DEFS[target.id].name}+!`);
        this._enterNode(this.nodeIndex + 1);
      });
    });
  }

  _initMarket() {
    this.marketPurgeUsed = false;
    this.marketTonicUsed = false;
    const pool = shuffle(REWARD_POOL).slice(0, 3);
    this.marketOffers = pool.map((id) => ({
      id,
      price: CARD_DEFS[id].rarity === 'rare' ? 85 : CARD_DEFS[id].rarity === 'uncommon' ? 60 : 45,
      sold: false,
    }));
  }

  _renderMarket() {
    if (!this.elModalPanel || !this.elModalBody) return;
    this.elModalBody.innerHTML = `
      <div class="ev-tag">🪙 GHOST MARKET ALTAR · 午夜鬼市 · ${this.coins} COINS</div>
      <h2>Prepare for Emperor Jiangshi · Hanba</h2>
      <p class="ev-sub">Spend your Spirit Coins on rare talismans, healing sticky-rice tonic, or deck purification.</p>
      <div class="reward-grid">
        ${this.marketOffers.map((o, idx) => `
          <div class="market-slot ${o.sold ? 'sold' : ''}">
            ${this._buildCardMarkup({ id: o.id, upgraded: false }, -1, 'market-card')}
            <button class="seal-btn gold market-buy-btn" data-m-idx="${idx}" ${o.sold || this.coins < o.price ? 'disabled' : ''}>
              ${o.sold ? 'Purchased' : `Buy · 🪙 ${o.price}`}
            </button>
          </div>
        `).join('')}
      </div>
      <div class="ev-actions">
        <button class="seal-btn" id="btn-mkt-heal" ${this.marketTonicUsed || this.coins < 35 ? 'disabled' : ''}>
          🍵 Sticky Rice Tonic (+24 HP · 🪙 35)
        </button>
        <button class="seal-btn" id="btn-mkt-purge" ${this.marketPurgeUsed || this.coins < 40 || this.masterDeck.length <= 6 ? 'disabled' : ''}>
          🔥 Burn 1 Starter Card (🪙 40)
        </button>
        <button class="seal-btn launch" id="btn-mkt-boss">Face Emperor Hanba ➔</button>
      </div>
    `;
    this.elModalPanel.classList.remove('hidden');

    this.elModalBody.querySelectorAll('.market-buy-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-m-idx'));
        const o = this.marketOffers[i];
        if (!o || o.sold || this.coins < o.price) return;
        this.coins -= o.price;
        o.sold = true;
        this.masterDeck.push({
          uid: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          id: o.id,
          upgraded: false,
        });
        this.audio.playBell();
        this._renderHud();
        this._renderMarket();
      });
    });

    document.getElementById('btn-mkt-heal')?.addEventListener('click', () => {
      if (this.marketTonicUsed || this.coins < 35) return;
      this.coins -= 35;
      this.marketTonicUsed = true;
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 24);
      this.audio.playWard();
      this._renderHud();
      this._renderMarket();
    });

    document.getElementById('btn-mkt-purge')?.addEventListener('click', () => {
      if (this.marketPurgeUsed || this.coins < 40) return;
      const idx = this.masterDeck.findIndex((c) => c.id === 'peach_slash' || c.id === 'bagua_ward');
      if (idx === -1) return;
      this.coins -= 40;
      this.marketPurgeUsed = true;
      const removed = this.masterDeck.splice(idx, 1)[0];
      this.audio.playTalisman();
      this.showToast(`Purged ${CARD_DEFS[removed.id].name} from deck!`);
      this._renderHud();
      this._renderMarket();
    });

    document.getElementById('btn-mkt-boss')?.addEventListener('click', () => {
      this.audio.playBell();
      this._enterNode(this.nodeIndex + 1);
    });
  }

  _triggerRunEnd(victory) {
    this.phase = victory ? 'victory' : 'defeat';
    this.elModalPanel?.classList.add('hidden');
    if (victory) this.audio.playVictory();
    else this.audio.playDefeat();

    const finalScore = Math.round(this.score + this.coins * 2);
    this.save.bestScore = Math.max(this.save.bestScore, finalScore);
    this.save.bestNode = Math.max(this.save.bestNode, this.nodeIndex + (victory ? 1 : 0));
    if (victory) this.save.clears += 1;

    const entry = {
      name: this.cloud.isSignedIn() ? this.cloud.profile.username : 'Taoist Master',
      avatarId: this.cloud.profile?.avatar_id || this.selectedAvatar || 'spire',
      score: finalScore,
      stage: this.nodeIndex + 1,
      victory,
      at: Date.now(),
    };
    const list = Array.isArray(this.save.history) ? [...this.save.history, entry] : [entry];
    list.sort((a, b) => (b.score - a.score) || (b.stage - a.stage));
    this.save.history = list.slice(0, 10);
    try {
      window.localStorage?.setItem(LOCAL_SAVE_KEY, JSON.stringify(this.save));
    } catch (_) {}

    this._uploadScore(finalScore, victory);

    document.getElementById('end-kicker').textContent = victory
      ? 'THE BLOOD MOON IS SEALED'
      : 'THE MOONLIGHT FADES';
    document.getElementById('end-title').textContent = victory
      ? 'Emperor Hanba Banished!'
      : 'Fallen in the Yizhuang';
    document.getElementById('end-stats').textContent =
      `Score ${finalScore.toLocaleString()} · Stage ${this.nodeIndex + 1}/6 · Jiangshi Banished ${this.enemiesBanished} · Cards Cast ${this.cardsPlayedTotal}`;
    this.elEndOverlay?.classList.remove('hidden');
  }

  _renderAll() {
    this._renderHud();
    this._renderMapTrack();
    this._renderHero();
    this._renderEnemies();
    this._renderHand();
  }

  _renderHud() {
    const node = EXPEDITION_NODES[this.nodeIndex] || EXPEDITION_NODES[0];
    if (this.elHudHp) this.elHudHp.textContent = `${this.hero.hp}/${this.hero.maxHp}`;
    if (this.elHudCoins) this.elHudCoins.textContent = String(this.coins);
    if (this.elHudScore) this.elHudScore.textContent = Math.round(this.score).toLocaleString();
    if (this.elHudNode) this.elHudNode.textContent = `${node.icon} ${this.nodeIndex + 1}/6 · ${node.title}`;
    if (this.elQiOrb) this.elQiOrb.textContent = `${this.hero.qi}/${this.hero.maxQi}`;
    if (this.elDrawCount) this.elDrawCount.textContent = String(this.drawPile.length);
    if (this.elDiscardCount) this.elDiscardCount.textContent = String(this.discardPile.length);

    if (this.elRelicsBar) {
      this.elRelicsBar.innerHTML = this.relics
        .map((rid) => {
          const r = RELIC_DEFS[rid];
          return `<span class="relic-chip" title="${escapeHtml(`${r.name} (${r.chinese}): ${r.desc}`)}">${r.glyph} ${escapeHtml(r.name)}</span>`;
        })
        .join('');
    }
  }

  _renderMapTrack() {
    if (!this.elMapTrack) return;
    this.elMapTrack.innerHTML = EXPEDITION_NODES.map((n, i) => {
      const state = i < this.nodeIndex ? 'done' : i === this.nodeIndex ? 'current' : 'upcoming';
      return `<div class="map-node ${state}" title="${escapeHtml(`${n.title} (${n.chinese})`)}">
        <span>${n.icon}</span>
      </div>`;
    }).join('<div class="map-link"></div>');
  }

  _renderHero() {
    const pct = Math.max(0, Math.min(100, (this.hero.hp / this.hero.maxHp) * 100));
    if (this.elHeroHpBar) this.elHeroHpBar.style.width = `${pct}%`;
    if (this.elHeroHpText) this.elHeroHpText.textContent = `${this.hero.hp} / ${this.hero.maxHp}`;
    if (this.elHeroStatuses) {
      const pills = [];
      if (this.hero.block > 0) pills.push(`<span class="st-pill block">🛡 ${this.hero.block}</span>`);
      if (this.hero.strength > 0) pills.push(`<span class="st-pill str">🔥 Yang +${this.hero.strength}</span>`);
      if (this.hero.thorns > 0) pills.push(`<span class="st-pill str">☯ Mirror ${this.hero.thorns}</span>`);
      if (this.hero.poison > 0) pills.push(`<span class="st-pill poison">☠ Poison ${this.hero.poison}</span>`);
      this.elHeroStatuses.innerHTML = pills.join('');
    }
  }

  _renderEnemies() {
    if (!this.elEnemiesWrap) return;
    this.elEnemiesWrap.innerHTML = this.enemies
      .map((e, idx) => {
        const dead = e.hp <= 0;
        const selected = !dead && idx === this.selectedEnemyIdx;
        const pct = Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100));
        const intent = e.pattern[e.turnIdx % e.pattern.length];
        const previewDmg = intent.dmg
          ? Math.max(1, Math.floor((intent.dmg + e.strength) * (e.weak > 0 ? 0.75 : 1)))
          : 0;
        let intentBadge = '';
        if (!dead) {
          if (intent.type === 'heavy') intentBadge = `<span class="intent-pill heavy">🔥 ${intent.label} · ${previewDmg}</span>`;
          else if (intent.type === 'poison_attack') intentBadge = `<span class="intent-pill poison">☠ ${intent.label} · ${previewDmg} + ${intent.poison}☠</span>`;
          else if (intent.type === 'block_attack') intentBadge = `<span class="intent-pill atk">⚔ ${previewDmg} & 🛡 +${intent.block}</span>`;
          else if (intent.type === 'block' || intent.type === 'block_buff') intentBadge = `<span class="intent-pill def">🛡 ${intent.label} +${intent.block}</span>`;
          else intentBadge = `<span class="intent-pill atk">⚔ ${intent.label} · ${previewDmg}</span>`;
        }

        const st = [];
        if (e.block > 0) st.push(`<span class="st-pill block">🛡 ${e.block}</span>`);
        if (e.weak > 0) st.push(`<span class="st-pill weak">符 Seal ${e.weak}</span>`);
        if (e.vulnerable > 0) st.push(`<span class="st-pill vuln">💥 Exposed ${e.vulnerable}</span>`);
        if (e.burn > 0) st.push(`<span class="st-pill str">🔥 Burn ${e.burn}</span>`);
        if (e.strength > 0) st.push(`<span class="st-pill poison">👁 Yin +${e.strength}</span>`);

        return `<div class="unit-card enemy-unit ${selected ? 'targeted' : ''} ${dead ? 'dead' : ''} ${e.isBoss ? 'is-boss' : ''}" data-enemy-idx="${idx}">
          <div class="intent-row">${intentBadge || '<span class="intent-pill def">SEALED</span>'}</div>
          <div class="portrait-frame ${e.isBoss ? 'boss-frame' : e.isElite ? 'elite-frame' : ''}">
            <img src="${e.img}" alt="${escapeHtml(e.name)}" />
            ${selected ? '<div class="target-reticle">TARGET</div>' : ''}
          </div>
          <div class="unit-name">${escapeHtml(e.name)} <span class="cn-sub">${escapeHtml(e.chinese)}</span></div>
          <div class="hp-bar"><div class="hp-fill enemy-fill" style="width:${pct}%"></div><span>${e.hp} / ${e.maxHp}</span></div>
          <div class="status-row">${st.join('')}</div>
        </div>`;
      })
      .join('');

    this.elEnemiesWrap.querySelectorAll('.enemy-unit').forEach((el) => {
      el.addEventListener('click', () => {
        const i = Number(el.getAttribute('data-enemy-idx'));
        if (this.enemies[i] && this.enemies[i].hp > 0) {
          this.selectedEnemyIdx = i;
          this.audio.playCardHover();
          this._renderEnemies();
        }
      });
    });
  }

  _buildCardMarkup(cardInst, handIdx = -1, extraClass = '', dataUid = '') {
    const def = CARD_DEFS[cardInst.id];
    const stats = getCardStats(cardInst);
    const playable = handIdx >= 0 ? def.cost <= this.hero.qi && !this.busy : true;
    const typeLabel = def.type === 'attack' ? 'EXORCISM' : def.type === 'ward' ? 'WARD' : 'RITUAL';
    const hotkey = handIdx >= 0 ? `<span class="card-hotkey">${handIdx + 1}</span>` : '';
    return `<button class="talisman-card type-${def.type} ${cardInst.upgraded ? 'upgraded' : ''} ${playable ? 'playable' : 'unplayable'} ${extraClass}"
      type="button" ${handIdx >= 0 ? `data-hand-idx="${handIdx}"` : ''} ${dataUid ? `data-uid="${escapeHtml(dataUid)}"` : ''}>
      <div class="card-cost">${def.cost}</div>
      ${hotkey}
      <div class="card-head">
        <div class="card-title">${escapeHtml(def.name)}${cardInst.upgraded ? '+' : ''}</div>
        <div class="card-cn">${escapeHtml(def.chinese)}</div>
      </div>
      <div class="card-seal"><span>${def.glyph}</span></div>
      <div class="card-type">${typeLabel}</div>
      <div class="card-desc">${def.desc(stats)}</div>
    </button>`;
  }

  _renderHand() {
    if (!this.elHand) return;
    this.elHand.innerHTML = this.hand
      .map((c, idx) => this._buildCardMarkup(c, idx))
      .join('');

    this.elHand.querySelectorAll('.talisman-card').forEach((el) => {
      el.addEventListener('mouseenter', () => this.audio.playCardHover());
      el.addEventListener('click', () => {
        const idx = Number(el.getAttribute('data-hand-idx'));
        this.playCard(idx);
      });
    });
  }

  _openDeckModal() {
    if (!this.elDeckModal || !this.elDeckContent) return;
    this.elDeckContent.innerHTML = `<div class="reward-grid compact-grid">
      ${this.masterDeck.map((c) => this._buildCardMarkup(c, -1, 'deck-preview-card')).join('')}
    </div>`;
    this.elDeckModal.classList.remove('hidden');
  }

  _renderEntryUi() {
    if (this.elEntryStats) {
      this.elEntryStats.textContent = `BEST ${this.save.bestScore.toLocaleString()} · CLEARS ${this.save.clears} · DEEPEST STAGE ${this.save.bestNode}/6`;
    }
    const signed = this.cloud.isSignedIn();
    const av = getAvatarMeta(this.cloud.profile?.avatar_id || 'spire');
    if (this.elEntryAvatar) this.elEntryAvatar.textContent = av.glyph;
    if (this.elEntryName) this.elEntryName.textContent = signed ? this.cloud.profile.username : 'Taoist Master';
    if (this.elEntrySub) this.elEntrySub.textContent = signed ? '☁ Cloud Synced' : 'Local Save';
    if (this.elBtnEntryAuth) this.elBtnEntryAuth.textContent = signed ? 'Profile' : 'Sign In';
  }

  async _initCloud() {
    const res = await this.cloud.restoreSession();
    if (res?.signedIn) this._renderEntryUi();
  }

  async _uploadScore(finalScore, victory) {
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
          p_stage: this.nodeIndex + 1,
          p_cleared: victory,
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
        `Best Score: ${this.save.bestScore.toLocaleString()} · Exorcisms Completed: ${this.save.clears}`;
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
    const entries = Array.isArray(this.save.history) ? this.save.history : [];
    if (!entries.length) {
      return '<div class="lb-empty">No exorcisms recorded yet. Enter the Yizhuang to claim <strong>#1</strong>!</div>';
    }
    return `<table class="lb-table">
      <thead><tr><th>Rank</th><th>Exorcist</th><th>Score</th><th>Stage</th><th>Result</th></tr></thead>
      <tbody>${entries.map((r, i) => {
        const av = getAvatarMeta(r.avatarId);
        return `<tr class="${i === 0 ? 'is-self' : ''}">
          <td>#${i + 1}</td>
          <td>${av.glyph} ${escapeHtml(r.name)}</td>
          <td><strong>${Number(r.score).toLocaleString()}</strong></td>
          <td>${r.stage}/6</td>
          <td>${r.victory ? '🏮 Sealed' : '☠ Fallen'}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>
    <div class="lb-empty" style="padding:10px 4px 0;font-size:12px;">
      Personal Hall of Exorcists · Best: <strong>${this.save.bestScore.toLocaleString()}</strong> · Clears: <strong>${this.save.clears}</strong>
    </div>`;
  }

  async _openLbModal() {
    this.elLbModal?.classList.remove('hidden');
    if (!this.elLbContent) return;
    // Render local Hall of Exorcists instantaneously (zero latency, zero error flash!)
    this.elLbContent.innerHTML = this._renderLocalLeaderboard();
    if (!this.cloud.isSignedIn()) return;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3000);
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/game_leaderboard?game_id=eq.${GAME_ID}&order=rank.asc&limit=20`,
        { headers: { apikey: SUPABASE_PUBLISHABLE_KEY }, signal: ctrl.signal },
      );
      clearTimeout(timer);
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length) {
          const myUid = this.cloud.getUserId();
          this.elLbContent.innerHTML = `<table class="lb-table">
            <thead><tr><th>Rank</th><th>Exorcist</th><th>Best Score</th><th>Clears</th></tr></thead>
            <tbody>${rows.map((r) => {
              const av = getAvatarMeta(r.avatar_id);
              const self = myUid && r.user_id === myUid;
              return `<tr class="${self ? 'is-self' : ''}"><td>#${r.rank}</td><td>${av.glyph} ${escapeHtml(r.username)}</td><td><strong>${Number(r.best_score).toLocaleString()}</strong></td><td>${r.clears}</td></tr>`;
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
    this._toastTimer = setTimeout(() => this.elToast.classList.remove('show'), 2200);
  }

  _loop() {
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this._lastNow) / 1000));
      this._lastNow = now;
      this.time += dt;
      this.vfx.stepAndRender(dt, this.time);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  runSelfTests() {
    const results = {};
    const prevSave = JSON.stringify(this.save);

    // 1. Run boot & starter deck draw
    this.startNewRun();
    const bootOk = this.phase === 'battle' && this.hand.length === 5 && this.drawPile.length === 5 && this.hero.block === 6;
    results.deck_draw_and_relic = {
      pass: bootOk,
      detail: `hand=${this.hand.length}, draw=${this.drawPile.length}, startBlock=${this.hero.block}`,
    };

    // 2. Playing an Attack card consumes Qi and damages Jiangshi
    const atkIdx = this.hand.findIndex((c) => CARD_DEFS[c.id].type === 'attack');
    const hpBefore = this.enemies[0].hp;
    const qiBefore = this.hero.qi;
    const played = atkIdx >= 0 ? this.playCard(atkIdx) : false;
    const atkOk = played && this.enemies[0].hp < hpBefore && this.hero.qi < qiBefore;
    results.card_play_and_damage = {
      pass: atkOk,
      detail: `hp ${hpBefore}->${this.enemies[0].hp}, qi ${qiBefore}->${this.hero.qi}`,
    };

    // 3. Defeating enemy triggers Card Reward picker & advances map cleanly
    this.enemies[0].hp = 1;
    this.hero.qi = 3;
    this.hand.push({ uid: 'test_kill', id: 'peach_slash', upgraded: false });
    this.playCard(this.hand.length - 1);
    const rewardOk = this.phase === 'reward' && this.rewardOptions.length === 3;
    results.battle_victory_and_reward = {
      pass: rewardOk,
      detail: `phase=${this.phase}, rewards=${this.rewardOptions.length}`,
    };

    // 4. Shrine & Boss encounter initialization
    this._enterNode(2);
    const shrineOk = this.phase === 'shrine';
    this._enterNode(5);
    const bossOk = this.phase === 'battle' && this.enemies[0]?.isBoss === true && this.enemies[0]?.maxHp === 105;
    results.expedition_shrine_and_boss = {
      pass: shrineOk && bossOk,
      detail: `shrine=${shrineOk}, boss=${this.enemies[0]?.name}`,
    };

    // Restore clean title state without polluting localStorage
    this.save = JSON.parse(prevSave);
    this.phase = 'title';
    this.elModalPanel?.classList.add('hidden');
    this.elEndOverlay?.classList.add('hidden');
    this.elGame?.classList.add('hidden');
    this.elTitle?.classList.remove('hidden');
    this._renderEntryUi();
    return results;
  }

  _exposeDebug() {
    window.__talismanRite = {
      app: this,
      runSelfTests: () => this.runSelfTests(),
    };
  }
}

const boot = () => {
  if (window.__talismanRiteBooted) return;
  window.__talismanRiteBooted = true;
  new TalismanRiteApp();
};

if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
