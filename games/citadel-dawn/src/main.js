/**
 * Citadel Dawn — RTS Controller (Box Select, Smart Right-Click, Hotkeys, Command Deck & Cloud Sync)
 */

import { CitadelSim } from './sim.js';
import { CitadelRenderer } from './renderer.js';
import { CitadelAudio } from './audio.js';
import {
  BUILDING_DEFS,
  FACTIONS,
  HERO_SKILLS,
  LEVEL_XP,
  MAP_H,
  MAP_W,
  UNIT_DEFS,
} from './defs.js';
import {
  AVATARS,
  CosmosCloudClient,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  getAvatarMeta,
  validatePassword,
  validateUsername,
} from '../../../shared/supabase.js';

const LOCAL_SAVE_KEY = 'citadel_dawn_save_v1';
const GAME_ID = 'citadel-dawn';
const FIXED_DT = 1 / 60;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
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
        wins: Number(p.wins) || 0,
        bestScore: Number(p.bestScore) || 0,
        fastestWinMs: Number(p.fastestWinMs) || null,
      };
    }
  } catch (_) {}
  return { wins: 0, bestScore: 0, fastestWinMs: null };
}

class CitadelDawnApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.audio = new CitadelAudio();
    this.cloud = new CosmosCloudClient();
    this.save = loadLocalSave();

    this.difficultyId = 'veteran';
    this.camX = 0;
    this.camY = MAP_H - 720;
    this.keys = {};
    this.selectedIds = [];
    this.controlGroups = { 1: [], 2: [], 3: [] };
    this.buildMode = null;
    this.attackMoveMode = false;
    this.dragStart = null;
    this.dragBox = null;
    this.mouseWorld = null;
    this.minimapDragging = false;
    this.authMode = 'login';
    this.selectedAvatar = 'spire';
    this.authBusy = false;

    this.sim = new CitadelSim({
      onEvent: (kind, payload) => this._handleSimEvent(kind, payload),
    });
    this.renderer = new CitadelRenderer(this.canvas, this.minimapCanvas);

    this._cacheDom();
    this._renderAvatars();
    this._bindEvents();
    this.renderer.resize();
    this._centerCameraOn(350, 1210);
    this._renderIdentity();
    this._updateUi();

    this._restoreCloud();
    this._exposeDebug();

    this._acc = 0;
    this._lastNow = performance.now();
    this._uiTick = 0;
    this._startLoop();
  }

  _cacheDom() {
    this.elTitle = document.getElementById('title-overlay');
    this.elTopHud = document.getElementById('top-hud');
    this.elBottomDeck = document.getElementById('bottom-deck');
    this.elGold = document.getElementById('res-gold');
    this.elLumber = document.getElementById('res-lumber');
    this.elFood = document.getElementById('res-food');
    this.elClock = document.getElementById('res-clock');
    this.elSelCard = document.getElementById('selection-panel');
    this.elCmdGrid = document.getElementById('command-grid');
    this.elModePill = document.getElementById('mode-pill');
    this.elBtnMute = document.getElementById('btn-mute');

    this.elEntryAvatar = document.getElementById('entry-avatar');
    this.elEntryName = document.getElementById('entry-name');
    this.elEntrySub = document.getElementById('entry-sub');
    this.elBtnEntryAuth = document.getElementById('btn-entry-auth');
    this.elStatsChip = document.getElementById('entry-stats-chip');

    this.elEndOverlay = document.getElementById('end-overlay');
    this.elEndKicker = document.getElementById('end-kicker');
    this.elEndHeading = document.getElementById('end-heading');
    this.elEndStats = document.getElementById('end-stats');
    this.elEndSync = document.getElementById('end-sync');

    this.elAuthModal = document.getElementById('auth-modal');
    this.elTabLogin = document.getElementById('tab-login');
    this.elTabRegister = document.getElementById('tab-register');
    this.elInputUser = document.getElementById('input-username');
    this.elInputPass = document.getElementById('input-password');
    this.elAvatarWrap = document.getElementById('avatar-wrap');
    this.elAvatarGrid = document.getElementById('avatar-grid');
    this.elAuthErr = document.getElementById('auth-error');
    this.elBtnAuthSubmit = document.getElementById('btn-auth-submit');

    this.elLbModal = document.getElementById('lb-modal');
    this.elLbContent = document.getElementById('lb-content');
    this.elToast = document.getElementById('toast');
  }

  async _restoreCloud() {
    const res = await this.cloud.restoreSession();
    if (res.signedIn) this._renderIdentity();
  }

  _centerCameraOn(wx, wy) {
    const vw = this.canvas.width || window.innerWidth;
    const vh = this.canvas.height || window.innerHeight;
    this.camX = clamp(wx - vw * 0.5, 0, Math.max(0, MAP_W - vw));
    this.camY = clamp(wy - vh * 0.44, 0, Math.max(0, MAP_H - vh));
  }

  _screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left + this.camX,
      y: clientY - rect.top + this.camY,
    };
  }

  startMatch() {
    this.audio.unlock();
    this.sim.reset(this.difficultyId);
    this.sim.phase = 'playing';
    this.buildMode = null;
    this.attackMoveMode = false;
    this.elEndOverlay?.classList.add('hidden');

    // Pre-select Hero & starting Footmen
    const starters = this.sim.units
      .filter((u) => u.faction === FACTIONS.PLAYER && !u.isWorker)
      .map((u) => u.id);
    this.selectedIds = starters;
    this.controlGroups[1] = [...starters];

    const keep = this.sim.buildings.find((b) => b.faction === FACTIONS.PLAYER && b.type === 'keep');
    if (keep) this._centerCameraOn(keep.x + 80, keep.y - 40);

    this._updateUi();
    this.showToast('Destroy the Crimson Clan Keep in the northeast! Clear Creep Camps to level your Hero.');
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.renderer.resize());

    document.getElementById('btn-start-battle')?.addEventListener('click', () => this.startMatch());
    document.getElementById('btn-retry')?.addEventListener('click', () => this.startMatch());

    document.querySelectorAll('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.difficultyId = btn.dataset.diff;
        document.querySelectorAll('[data-diff]').forEach((b) => {
          b.classList.toggle('active', b.dataset.diff === this.difficultyId);
        });
      });
    });

    document.getElementById('btn-home')?.addEventListener('click', () => {
      this.sim.phase = 'title';
      this.elEndOverlay?.classList.add('hidden');
      this._updateUi();
    });

    document.getElementById('btn-end-home')?.addEventListener('click', () => {
      this.sim.phase = 'title';
      this.elEndOverlay?.classList.add('hidden');
      this._updateUi();
    });

    document.getElementById('btn-select-hero')?.addEventListener('click', () => this._focusHero());
    document.getElementById('btn-select-keep')?.addEventListener('click', () => this._focusKeep());

    this.elBtnMute?.addEventListener('click', () => {
      this.audio.unlock();
      this.elBtnMute.textContent = this.audio.toggleMute() ? '🔇' : '🔊';
    });

    document.getElementById('btn-entry-lb')?.addEventListener('click', () => this.openLeaderboard());
    document.getElementById('btn-end-lb')?.addEventListener('click', () => this.openLeaderboard());
    document.getElementById('btn-close-lb')?.addEventListener('click', () => this.elLbModal?.classList.add('hidden'));
    document.getElementById('btn-refresh-lb')?.addEventListener('click', () => void this._loadLeaderboard());

    this.elBtnEntryAuth?.addEventListener('click', async () => {
      if (this.cloud.isSignedIn()) {
        await this.cloud.logout();
        this._renderIdentity();
        this.showToast('Signed out · Guest Mode');
      } else {
        this._setAuthMode('login');
        this.elAuthModal?.classList.remove('hidden');
      }
    });

    document.getElementById('btn-close-auth')?.addEventListener('click', () => this.elAuthModal?.classList.add('hidden'));
    this.elTabLogin?.addEventListener('click', () => this._setAuthMode('login'));
    this.elTabRegister?.addEventListener('click', () => this._setAuthMode('register'));
    this.elBtnAuthSubmit?.addEventListener('click', () => void this._submitAuth());
    this.elInputPass?.addEventListener('keydown', (e) => { if (e.key === 'Enter') void this._submitAuth(); });

    // Disable browser context menu on RTS canvas
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // RTS Mouse Interactions
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.sim.phase !== 'playing') return;
      this.audio.unlock();
      const world = this._screenToWorld(e.clientX, e.clientY);
      this.mouseWorld = world;

      // Right-click smart order
      if (e.button === 2) {
        if (this.buildMode || this.attackMoveMode) {
          this.buildMode = null;
          this.attackMoveMode = false;
          this._renderCommandDeck();
          return;
        }
        this._issueSmartRightClick(world);
        return;
      }

      if (e.button !== 0) return;

      // Build placement click
      if (this.buildMode) {
        const worker = this._getSelectedWorker();
        const res = this.sim.orderBuild(worker, this.buildMode, world.x, world.y);
        if (!res.ok) {
          this.showToast(res.reason);
        } else {
          this.audio.playCommand(false);
          this.buildMode = null;
          this._renderCommandDeck();
        }
        return;
      }

      // Attack-Move click
      if (this.attackMoveMode) {
        const unitIds = this._getSelectedPlayerUnitIds();
        if (unitIds.length > 0) {
          this.sim.orderMove(unitIds, world.x, world.y, true);
          this.audio.playCommand(true);
        }
        this.attackMoveMode = false;
        this._renderCommandDeck();
        return;
      }

      // Begin drag marquee selection
      const rect = this.canvas.getBoundingClientRect();
      this.dragStart = { sx: e.clientX - rect.left, sy: e.clientY - rect.top, wx: world.x, wy: world.y };
      this.dragBox = null;
    });

    window.addEventListener('pointermove', (e) => {
      if (this.minimapDragging) {
        this._jumpCameraFromMinimap(e.clientX, e.clientY);
        return;
      }
      if (this.sim.phase !== 'playing') return;
      this.mouseWorld = this._screenToWorld(e.clientX, e.clientY);
      if (!this.dragStart) return;
      const rect = this.canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      if (Math.hypot(cx - this.dragStart.sx, cy - this.dragStart.sy) > 6) {
        this.dragBox = {
          x: Math.min(this.dragStart.sx, cx),
          y: Math.min(this.dragStart.sy, cy),
          w: Math.abs(cx - this.dragStart.sx),
          h: Math.abs(cy - this.dragStart.sy),
        };
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (this.minimapDragging) {
        this.minimapDragging = false;
        return;
      }
      if (!this.dragStart || this.sim.phase !== 'playing') {
        this.dragStart = null;
        this.dragBox = null;
        return;
      }

      if (this.dragBox && this.dragBox.w > 6 && this.dragBox.h > 6) {
        // Box select player units (up to 12)
        const wx0 = this.dragBox.x + this.camX;
        const wy0 = this.dragBox.y + this.camY;
        const wx1 = wx0 + this.dragBox.w;
        const wy1 = wy0 + this.dragBox.h;
        const picked = this.sim.units
          .filter((u) => u.faction === FACTIONS.PLAYER && u.x >= wx0 && u.x <= wx1 && u.y >= wy0 && u.y <= wy1)
          .slice(0, 12)
          .map((u) => u.id);
        if (picked.length > 0) {
          this.selectedIds = picked;
          this.audio.playSelect();
        }
      } else {
        // Single click select unit or building
        const world = this._screenToWorld(e.clientX, e.clientY);
        this._selectSingleAt(world.x, world.y);
      }

      this.dragStart = null;
      this.dragBox = null;
      this._renderCommandDeck();
    });

    // Minimap Click & Drag Camera Jump
    this.minimapCanvas?.addEventListener('pointerdown', (e) => {
      if (this.sim.phase !== 'playing') return;
      if (e.button === 2) {
        const rect = this.minimapCanvas.getBoundingClientRect();
        const wx = ((e.clientX - rect.left) / rect.width) * MAP_W;
        const wy = ((e.clientY - rect.top) / rect.height) * MAP_H;
        const unitIds = this._getSelectedPlayerUnitIds();
        if (unitIds.length > 0) {
          this.sim.orderMove(unitIds, wx, wy, true);
          this.audio.playCommand(true);
        }
        return;
      }
      this.minimapDragging = true;
      this._jumpCameraFromMinimap(e.clientX, e.clientY);
    });
    this.minimapCanvas?.addEventListener('contextmenu', (e) => e.preventDefault());

    // Keyboard Hotkeys
    window.addEventListener('keydown', (e) => {
      const tag = (e.target?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      this.keys[e.code] = true;

      if (this.sim.phase !== 'playing') return;

      if (e.code === 'Escape') {
        this.buildMode = null;
        this.attackMoveMode = false;
        this._renderCommandDeck();
        return;
      }

      // Control groups 1/2/3
      if (['Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
        const num = Number(e.code.slice(-1));
        if (e.ctrlKey || e.metaKey) {
          this.controlGroups[num] = [...this.selectedIds];
          this.showToast(`Assigned Control Group ${num}`);
        } else if (this.controlGroups[num]?.length > 0) {
          this.selectedIds = this.controlGroups[num].filter((id) => Boolean(this.sim._findEntityById(id)));
          this.audio.playSelect();
          this._renderCommandDeck();
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        this._focusKeep();
        return;
      }

      if (e.code === 'KeyH') {
        this._focusHero();
        return;
      }

      // Hero Skills Q / W / E
      const hero = this._getSelectedHero();
      if (hero && ['KeyQ', 'KeyW', 'KeyE'].includes(e.code)) {
        const sk = e.code.slice(-1);
        const res = this.sim.castHeroSkill(hero, sk);
        if (!res.ok) this.showToast(res.reason);
        this._renderCommandDeck();
        return;
      }

      // Attack-Move hotkey A (when combat unit selected & not building)
      if (e.code === 'KeyA' && this._getSelectedPlayerUnitIds().length > 0 && !this._getSelectedWorker()) {
        this.attackMoveMode = true;
        this._renderCommandDeck();
        return;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
  }

  _jumpCameraFromMinimap(clientX, clientY) {
    const rect = this.minimapCanvas.getBoundingClientRect();
    const wx = ((clientX - rect.left) / rect.width) * MAP_W;
    const wy = ((clientY - rect.top) / rect.height) * MAP_H;
    this._centerCameraOn(wx, wy);
  }

  _focusHero() {
    const hero = this.sim.units.find((u) => u.faction === FACTIONS.PLAYER && u.isHero);
    if (!hero) {
      this.showToast('Hero fallen — revive at Altar of Light');
      return;
    }
    this.selectedIds = [hero.id];
    this._centerCameraOn(hero.x, hero.y);
    this.audio.playSelect();
    this._renderCommandDeck();
  }

  _focusKeep() {
    const keep = this.sim.buildings.find((b) => b.faction === FACTIONS.PLAYER && b.type === 'keep');
    if (!keep) return;
    this.selectedIds = [keep.id];
    this._centerCameraOn(keep.x, keep.y);
    this.audio.playSelect();
    this._renderCommandDeck();
  }

  _selectSingleAt(wx, wy) {
    // Check player units first
    for (const u of this.sim.units) {
      if (u.faction !== FACTIONS.PLAYER) continue;
      if (Math.hypot(u.x - wx, u.y - wy) <= u.radius + 10) {
        this.selectedIds = [u.id];
        this.audio.playSelect();
        return;
      }
    }
    // Check player buildings
    for (const b of this.sim.buildings) {
      if (b.faction !== FACTIONS.PLAYER) continue;
      if (Math.abs(b.x - wx) <= b.w * 0.55 && Math.abs(b.y - wy) <= b.h * 0.55) {
        this.selectedIds = [b.id];
        this.audio.playSelect();
        return;
      }
    }
  }

  _issueSmartRightClick(world) {
    const unitIds = this._getSelectedPlayerUnitIds();
    if (unitIds.length === 0) return;

    // 1. Check enemy unit or building
    for (const u of this.sim.units) {
      if (u.faction === FACTIONS.PLAYER) continue;
      if (!this.sim.isVisibleToPlayer(u.x, u.y)) continue;
      if (Math.hypot(u.x - world.x, u.y - world.y) <= u.radius + 14) {
        this.sim.orderAttackTarget(unitIds, u.id);
        this.audio.playCommand(true);
        return;
      }
    }
    for (const b of this.sim.buildings) {
      if (b.faction === FACTIONS.PLAYER) continue;
      if (Math.abs(b.x - world.x) <= b.w * 0.55 && Math.abs(b.y - world.y) <= b.h * 0.55) {
        this.sim.orderAttackTarget(unitIds, b.id);
        this.audio.playCommand(true);
        return;
      }
    }

    // 2. Check Gold Mine or Tree if workers selected
    const workers = this.sim.units.filter((u) => unitIds.includes(u.id) && u.isWorker);
    if (workers.length > 0) {
      for (const m of this.sim.goldMines) {
        if (m.gold > 0 && Math.hypot(m.x - world.x, m.y - world.y) <= m.radius + 16) {
          workers.forEach((w) => this.sim.orderHarvest(w, 'gold', m));
          this.audio.playCommand(false);
          return;
        }
      }
      for (const t of this.sim.trees) {
        if (t.lumber > 0 && Math.hypot(t.x - world.x, t.y - world.y) <= t.radius + 16) {
          workers.forEach((w) => this.sim.orderHarvest(w, 'lumber', t));
          this.audio.playCommand(false);
          return;
        }
      }
    }

    // 3. Move to terrain
    this.sim.orderMove(unitIds, world.x, world.y, false);
    this.audio.playCommand(false);
  }

  _getSelectedPlayerUnitIds() {
    return this.selectedIds.filter((id) => {
      const u = this.sim.units.find((x) => x.id === id);
      return Boolean(u && u.faction === FACTIONS.PLAYER);
    });
  }

  _getSelectedWorker() {
    return this.sim.units.find((u) => this.selectedIds.includes(u.id) && u.faction === FACTIONS.PLAYER && u.isWorker) || null;
  }

  _getSelectedHero() {
    return this.sim.units.find((u) => this.selectedIds.includes(u.id) && u.faction === FACTIONS.PLAYER && u.isHero) || null;
  }

  _getSelectedBuilding() {
    return this.sim.buildings.find((b) => this.selectedIds.includes(b.id) && b.faction === FACTIONS.PLAYER) || null;
  }

  _handleSimEvent(kind, payload) {
    if (kind === 'sword') this.audio.playSword();
    else if (kind === 'arrow') this.audio.playArrow();
    else if (kind === 'build_start' || kind === 'build_done') this.audio.playBuild();
    else if (kind === 'unit_ready') this.audio.playUnitReady();
    else if (kind === 'storm_bolt') this.audio.playStormBolt();
    else if (kind === 'holy_nova') this.audio.playHolyNova();
    else if (kind === 'banner') this.audio.playBanner();
    else if (kind === 'level_up') {
      this.audio.playLevelUp();
      this.showToast(`Solar Commander reached Level ${payload.level}!`);
    } else if (kind === 'victory' || kind === 'defeat') {
      if (kind === 'victory') this.audio.playVictory();
      else this.audio.playDefeat();
      void this._handleMatchEnd(payload);
    }
  }

  async _handleMatchEnd(summary) {
    if (summary.victory) {
      this.save.wins += 1;
      if (!this.save.fastestWinMs || summary.durationMs < this.save.fastestWinMs) {
        this.save.fastestWinMs = summary.durationMs;
      }
    }
    if (summary.score > this.save.bestScore) this.save.bestScore = summary.score;
    try {
      window.localStorage?.setItem(LOCAL_SAVE_KEY, JSON.stringify(this.save));
    } catch (_) {}

    if (this.elEndKicker) this.elEndKicker.textContent = summary.victory ? 'VICTORY // CITADEL SECURED' : 'DEFEAT // KEEP FALLEN';
    if (this.elEndHeading) this.elEndHeading.textContent = summary.victory ? 'CRIMSON CLAN VANQUISHED' : 'YOUR STRONGHOLD FELL';
    if (this.elEndStats) {
      this.elEndStats.textContent = `Score ${summary.score.toLocaleString()} · Difficulty ${summary.difficulty} · Kills ${summary.kills} · Hero Lv.${summary.heroLevel} · Time ${formatTime(summary.durationMs / 1000)}`;
    }
    this.elEndOverlay?.classList.remove('hidden');

    if (this.cloud.isSignedIn()) {
      this.elEndSync.textContent = 'Syncing score to Pocket Cosmos cloud...';
      try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/submit_game_score`, {
          method: 'POST',
          headers: {
            apikey: SUPABASE_PUBLISHABLE_KEY,
            Authorization: `Bearer ${this.cloud.session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            p_game_id: GAME_ID,
            p_score: summary.score,
            p_stage: summary.heroLevel,
            p_cleared: summary.victory,
            p_clear_time_ms: summary.victory ? summary.durationMs : null,
          }),
        });
        this.elEndSync.textContent = res.ok
          ? `Cloud score synced (${this.cloud.profile?.username || ''})`
          : 'Saved locally (run migration 002 in Supabase to unlock global Citadel Dawn ranks)';
      } catch (_) {
        this.elEndSync.textContent = 'Saved locally';
      }
    } else {
      this.elEndSync.textContent = 'Guest Mode · Sign in on title screen to upload scores to global leaderboards.';
    }
  }

  _updateUi() {
    const onTitle = this.sim.phase === 'title';
    this.elTitle?.classList.toggle('hidden', !onTitle);
    this.elTopHud?.classList.toggle('hidden', onTitle);
    this.elBottomDeck?.classList.toggle('hidden', onTitle);

    if (this.elStatsChip) {
      this.elStatsChip.textContent = `WINS ${this.save.wins} · BEST SCORE ${this.save.bestScore.toLocaleString()}`;
    }

    if (!onTitle) {
      const pf = this.sim.factions[FACTIONS.PLAYER];
      if (this.elGold) this.elGold.textContent = String(pf.gold);
      if (this.elLumber) this.elLumber.textContent = String(pf.lumber);
      if (this.elFood) this.elFood.textContent = `${pf.foodUsed} / ${pf.foodCap}`;
      if (this.elClock) this.elClock.textContent = formatTime(this.sim.time);
      this._renderCommandDeck();
    }
  }

  _renderCommandDeck() {
    if (!this.elSelCard || !this.elCmdGrid) return;

    // Clean dead IDs
    this.selectedIds = this.selectedIds.filter((id) => Boolean(this.sim._findEntityById(id)));

    if (this.elModePill) {
      if (this.buildMode) {
        this.elModePill.textContent = `BUILD MODE: Place ${BUILDING_DEFS[this.buildMode].name} (Right-click to cancel)`;
        this.elModePill.classList.remove('hidden');
      } else if (this.attackMoveMode) {
        this.elModePill.textContent = 'ATTACK-MOVE: Left-click destination';
        this.elModePill.classList.remove('hidden');
      } else {
        this.elModePill.classList.add('hidden');
      }
    }

    const building = this._getSelectedBuilding();
    const units = this.sim.units.filter((u) => this.selectedIds.includes(u.id) && u.faction === FACTIONS.PLAYER);
    const hero = this._getSelectedHero();
    const worker = this._getSelectedWorker();

    // Center Selection Inspector
    if (building) {
      const qStr = building.queue.length > 0 ? `Queue: ${building.queue.map((t) => UNIT_DEFS[t].name).join(', ')}` : 'Idle';
      this.elSelCard.innerHTML = `
        <div class="sel-title">${escapeHtml(building.name)}</div>
        <div class="sel-sub">${escapeHtml(BUILDING_DEFS[building.type].role)}</div>
        <div class="sel-bars">
          <span>HP ${Math.round(building.hp)} / ${building.maxHp}</span>
          <span>Armor ${building.armor}</span>
        </div>
        <div class="sel-sub" style="color:var(--cyan);margin-top:4px;">${escapeHtml(qStr)}</div>
      `;
    } else if (units.length === 1) {
      const u = units[0];
      const xpLine = u.isHero
        ? `Lv.${u.level} · XP ${u.xp}/${LEVEL_XP[u.level] || 'MAX'} · Mana ${Math.round(u.mana)}/${u.maxMana}`
        : UNIT_DEFS[u.type].role;
      this.elSelCard.innerHTML = `
        <div class="sel-title">${escapeHtml(u.name)}</div>
        <div class="sel-sub">${escapeHtml(xpLine)}</div>
        <div class="sel-bars">
          <span>HP ${Math.round(u.hp)} / ${u.maxHp}</span>
          <span>ATK ${u.damage}</span>
          <span>ARM ${u.armor}</span>
        </div>
      `;
    } else if (units.length > 1) {
      const summary = {};
      for (const u of units) summary[u.name] = (summary[u.name] || 0) + 1;
      const pills = Object.entries(summary)
        .map(([k, v]) => `<span class="squad-pill">${escapeHtml(k)} ×${v}</span>`)
        .join('');
      this.elSelCard.innerHTML = `
        <div class="sel-title">Squad Selected (${units.length})</div>
        <div class="squad-pills">${pills}</div>
      `;
    } else {
      this.elSelCard.innerHTML = `
        <div class="sel-title">No Selection</div>
        <div class="sel-sub">Left-click or drag a box to select units. Right-click to move, attack, or harvest.</div>
      `;
    }

    // Right 3x3 Command Grid
    const buttons = [];
    if (building && building.built) {
      const def = BUILDING_DEFS[building.type];
      for (const ut of def.trains || []) {
        const uDef = UNIT_DEFS[ut];
        buttons.push({
          key: uDef.hotkey,
          label: `Train ${uDef.name}`,
          cost: `${uDef.costGold}G${uDef.costLumber ? ` ${uDef.costLumber}L` : ''}`,
          onClick: () => {
            const r = this.sim.queueTrainUnit(building, ut);
            if (!r.ok) this.showToast(r.reason);
            else this.audio.playSelect();
          },
        });
      }
    } else if (worker) {
      for (const bType of ['farm', 'barracks', 'tower', 'altar']) {
        const bDef = BUILDING_DEFS[bType];
        buttons.push({
          key: bDef.hotkey,
          label: `Build ${bDef.name}`,
          cost: `${bDef.costGold}G ${bDef.costLumber}L`,
          active: this.buildMode === bType,
          onClick: () => {
            this.buildMode = bType;
            this.attackMoveMode = false;
            this._renderCommandDeck();
          },
        });
      }
      buttons.push({
        key: 'G',
        label: 'Mine Gold',
        cost: 'Auto',
        onClick: () => {
          const mine = this.sim._findNearestMine(worker.x, worker.y);
          if (mine) this.sim.orderHarvest(worker, 'gold', mine);
        },
      });
      buttons.push({
        key: 'L',
        label: 'Chop Lumber',
        cost: 'Auto',
        onClick: () => {
          const tree = this.sim._findNearestTree(worker.x, worker.y);
          if (tree) this.sim.orderHarvest(worker, 'lumber', tree);
        },
      });
    } else if (units.length > 0) {
      buttons.push({
        key: 'A',
        label: 'Attack-Move',
        cost: 'Advance',
        active: this.attackMoveMode,
        onClick: () => {
          this.attackMoveMode = true;
          this._renderCommandDeck();
        },
      });
      if (hero) {
        for (const skKey of ['Q', 'W', 'E']) {
          const sk = HERO_SKILLS[skKey];
          const cd = hero.skillCds[skKey];
          buttons.push({
            key: skKey,
            label: sk.name,
            cost: cd > 0 ? `${cd.toFixed(1)}s` : `${sk.mana} MP`,
            disabled: cd > 0 || hero.mana < sk.mana,
            onClick: () => {
              const r = this.sim.castHeroSkill(hero, skKey);
              if (!r.ok) this.showToast(r.reason);
              this._renderCommandDeck();
            },
          });
        }
      }
    }

    this.elCmdGrid.innerHTML = '';
    buttons.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cmd-btn ${item.active ? 'active' : ''}`;
      if (item.disabled) btn.disabled = true;
      btn.innerHTML = `<span class="cmd-key">${item.key}</span><span class="cmd-name">${escapeHtml(item.label)}</span><span class="cmd-cost">${escapeHtml(item.cost)}</span>`;
      btn.addEventListener('click', item.onClick);
      this.elCmdGrid.appendChild(btn);
    });
  }

  _updateCamera(dt) {
    if (this.sim.phase !== 'playing') return;
    const pan = 540 * dt;
    if (this.keys.ArrowLeft || this.keys.KeyA) this.camX -= pan;
    if (this.keys.ArrowRight || this.keys.KeyD) this.camX += pan;
    if (this.keys.ArrowUp || this.keys.KeyW) this.camY -= pan;
    if (this.keys.ArrowDown || this.keys.KeyS) this.camY += pan;

    const vw = this.canvas.width;
    const vh = this.canvas.height;
    this.camX = clamp(this.camX, 0, Math.max(0, MAP_W - vw));
    this.camY = clamp(this.camY, 0, Math.max(0, MAP_H - vh));
  }

  _startLoop() {
    const tick = (now) => {
      const dt = clamp((now - this._lastNow) / 1000, 0, 0.05);
      this._lastNow = now;

      this._updateCamera(dt);
      this._acc += dt;
      while (this._acc >= FIXED_DT) {
        this.sim.step(FIXED_DT);
        this._acc -= FIXED_DT;
      }

      this.renderer.render(this.sim, {
        camX: this.camX,
        camY: this.camY,
        selectedIds: this.selectedIds,
        buildMode: this.buildMode,
        dragBox: this.dragBox,
        mouseWorld: this.mouseWorld,
      });

      this._uiTick += dt;
      if (this._uiTick >= 0.2) {
        this._uiTick = 0;
        if (this.sim.phase === 'playing') this._updateUi();
      }

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ==================== SHARED CLOUD AUTH & LEADERBOARD ==================== */

  _renderIdentity() {
    const signedIn = this.cloud.isSignedIn() && Boolean(this.cloud.profile);
    const av = getAvatarMeta(this.cloud.profile?.avatar_id || 'spire');
    if (this.elEntryAvatar) this.elEntryAvatar.textContent = av.glyph;
    if (this.elEntryName) this.elEntryName.textContent = signedIn ? this.cloud.profile.username : 'Guest Commander';
    if (this.elEntrySub) {
      this.elEntrySub.textContent = signedIn ? 'Cosmos Cloud Synced' : 'Local Save';
      this.elEntrySub.classList.toggle('synced', signedIn);
    }
    if (this.elBtnEntryAuth) this.elBtnEntryAuth.textContent = signedIn ? 'Sign Out' : 'Sign In';
  }

  _renderAvatars() {
    if (!this.elAvatarGrid) return;
    this.elAvatarGrid.innerHTML = '';
    for (const av of AVATARS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `avatar-opt ${av.id === this.selectedAvatar ? 'selected' : ''}`;
      btn.innerHTML = `<span>${av.glyph}</span><span>${av.label}</span>`;
      btn.addEventListener('click', () => {
        this.selectedAvatar = av.id;
        this._renderAvatars();
      });
      this.elAvatarGrid.appendChild(btn);
    }
  }

  _setAuthMode(mode) {
    this.authMode = mode;
    this.elTabLogin?.classList.toggle('active', mode === 'login');
    this.elTabRegister?.classList.toggle('active', mode === 'register');
    this.elAvatarWrap?.classList.toggle('hidden', mode !== 'register');
    this.elBtnAuthSubmit.textContent = mode === 'register' ? 'Create Account' : 'Sign In';
    this.elAuthErr?.classList.add('hidden');
  }

  async _submitAuth() {
    if (this.authBusy) return;
    const u = validateUsername(this.elInputUser?.value || '');
    if (!u.ok) { this.elAuthErr.textContent = u.error; this.elAuthErr.classList.remove('hidden'); return; }
    const p = validatePassword(this.elInputPass?.value || '');
    if (!p.ok) { this.elAuthErr.textContent = p.error; this.elAuthErr.classList.remove('hidden'); return; }

    this.authBusy = true;
    this.elBtnAuthSubmit.disabled = true;
    this.elAuthErr.classList.add('hidden');
    try {
      const res =
        this.authMode === 'register'
          ? await this.cloud.register(u.username, p.password, this.selectedAvatar)
          : await this.cloud.login(u.username, p.password);
      if (!res.ok) {
        this.elAuthErr.textContent = res.error || 'Authentication failed';
        this.elAuthErr.classList.remove('hidden');
        return;
      }
      this.elInputPass.value = '';
      this.elAuthModal.classList.add('hidden');
      this._renderIdentity();
      this.showToast(`Welcome, Commander ${this.cloud.profile?.username || u.username}`);
    } finally {
      this.authBusy = false;
      this.elBtnAuthSubmit.disabled = false;
    }
  }

  openLeaderboard() {
    this.elLbModal?.classList.remove('hidden');
    void this._loadLeaderboard();
  }

  async _loadLeaderboard() {
    if (!this.elLbContent) return;
    this.elLbContent.innerHTML = '<div class="lb-empty">Loading global Citadel Dawn rankings...</div>';
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/game_leaderboard?game_id=eq.${GAME_ID}&select=*&order=rank.asc&limit=30`,
        { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } },
      );
      if (!res.ok) {
        const av = getAvatarMeta(this.cloud.profile?.avatar_id || 'spire');
        const name = this.cloud.isSignedIn() ? this.cloud.profile.username : 'Solar Commander';
        this.elLbContent.innerHTML = this.save.bestScore > 0 || this.save.wins > 0
          ? `<table class="lb-table"><thead><tr><th>Rank</th><th>Commander</th><th>Best Score</th><th>Wins</th></tr></thead><tbody><tr class="is-self"><td class="rank-cell">#1</td><td>${av.glyph} ${escapeHtml(name)}</td><td><strong>${this.save.bestScore.toLocaleString()}</strong></td><td>${this.save.wins} Wins</td></tr></tbody></table>`
          : '<div class="lb-empty">No victories recorded yet. Vanquish the Crimson Clan to claim #1!</div>';
        return;
      }
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length === 0) {
        this.elLbContent.innerHTML = '<div class="lb-empty">No global victories recorded yet. Vanquish the Crimson Clan to claim #1!</div>';
        return;
      }
      const myUid = this.cloud.getUserId();
      const body = rows
        .map((r) => {
          const av = getAvatarMeta(r.avatar_id);
          const isSelf = Boolean(myUid && r.user_id === myUid);
          return `<tr class="${isSelf ? 'is-self' : ''}">
            <td class="rank-cell">#${r.rank}</td>
            <td>${av.glyph} ${escapeHtml(r.username)}${isSelf ? ' <span class="self-tag">YOU</span>' : ''}</td>
            <td><strong>${Number(r.best_score).toLocaleString()}</strong></td>
            <td>${r.clears} Wins</td>
            <td>${r.best_clear_time_ms ? formatTime(r.best_clear_time_ms / 1000) : '-'}</td>
          </tr>`;
        })
        .join('');
      this.elLbContent.innerHTML = `<table class="lb-table">
        <thead><tr><th>Rank</th><th>Commander</th><th>Best Score</th><th>Wins</th><th>Fastest Win</th></tr></thead>
        <tbody>${body}</tbody>
      </table>`;
    } catch (_) {
      this.elLbContent.innerHTML = `<div class="lb-empty">Offline · Local Wins: <strong>${this.save.wins}</strong> · Best Score: <strong>${this.save.bestScore.toLocaleString()}</strong></div>`;
    }
  }

  showToast(text) {
    if (!this.elToast) return;
    this.elToast.textContent = text;
    this.elToast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.elToast.classList.remove('show'), 2800);
  }

  _exposeDebug() {
    window.__citadelDawn = {
      sim: this.sim,
      app: this,
      runSelfTests: () => this.sim.runSelfTests(),
    };
  }
}

const boot = () => {
  if (window.__citadelDawnBooted) return;
  window.__citadelDawnBooted = true;
  new CitadelDawnApp();
};

if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
