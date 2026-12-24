/**
 * Iron Vanguard — Main Controller (Controls, Konami Code, Shared Supabase Auth & Leaderboards)
 */

import { IronVanguardEngine } from './engine.js';
import { VanguardAudio } from './audio.js';
import { STAGES, WEAPONS } from './stages.js';
import {
  AVATARS,
  CosmosCloudClient,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  getAvatarMeta,
  validatePassword,
  validateUsername,
} from '../../../shared/supabase.js';

const LOCAL_SAVE_KEY = 'iron_vanguard_save_v1';
const GAME_ID = 'iron-vanguard';
const KONAMI_SEQ = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'KeyB',
  'KeyA',
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTime(ms) {
  const safe = Math.max(0, Number.isFinite(ms) ? ms : 0);
  const totalSec = Math.floor(safe / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function loadLocalSave() {
  try {
    const raw = window.localStorage?.getItem(LOCAL_SAVE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        bestScore: Number(p.bestScore) || 0,
        bestStage: Number(p.bestStage) || 0,
        clears: Number(p.clears) || 0,
        bestClearTimeMs: Number(p.bestClearTimeMs) || null,
      };
    }
  } catch (_) {}
  return { bestScore: 0, bestStage: 0, clears: 0, bestClearTimeMs: null };
}

function writeLocalSave(save) {
  try {
    window.localStorage?.setItem(LOCAL_SAVE_KEY, JSON.stringify(save));
  } catch (_) {}
}

class IronVanguardApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.audio = new VanguardAudio();
    this.cloud = new CosmosCloudClient();
    this.save = loadLocalSave();
    this.konamiIndex = 0;
    this.selectedStage = 0;
    this.authMode = 'login';
    this.selectedAvatar = 'spire';
    this.authBusy = false;

    this._cacheDom();
    this._renderAvatars();

    this.engine = new IronVanguardEngine(this.canvas, this.audio, {
      onHudUpdate: (hud) => this._renderHud(hud),
      onGameEnded: (report) => this._handleGameEnded(report),
    });

    this._bindEvents();
    this._renderIdentity();
    this._renderHud({
      phase: 'title',
      stageIndex: 0,
      stageCode: STAGES[0].code,
      stageName: STAGES[0].name,
      score: 0,
      lives: 3,
      weapon: 'DEFAULT',
      rapid: false,
      barrier: false,
      konami: false,
      elapsedMs: 0,
      bossActive: false,
      bossName: '',
      bossHp: 0,
      bossMaxHp: 1,
    });

    this._restoreCloud();
    this._exposeDebug();
  }

  _cacheDom() {
    this.elTitleOverlay = document.getElementById('title-overlay');
    this.elHud = document.getElementById('hud');
    this.elHudStage = document.getElementById('hud-stage');
    this.elHudScore = document.getElementById('hud-score');
    this.elHudLives = document.getElementById('hud-lives');
    this.elHudWeapon = document.getElementById('hud-weapon');
    this.elHudTimer = document.getElementById('hud-timer');
    this.elBossBar = document.getElementById('boss-bar');
    this.elBossName = document.getElementById('boss-name');
    this.elBossFill = document.getElementById('boss-fill');
    this.elTouchControls = document.getElementById('touch-controls');
    this.elBtnMute = document.getElementById('btn-mute');
    this.elBtnPause = document.getElementById('btn-pause');

    this.elEntryAvatar = document.getElementById('entry-avatar');
    this.elEntryName = document.getElementById('entry-name');
    this.elEntrySub = document.getElementById('entry-sub');
    this.elBtnEntryAuth = document.getElementById('btn-entry-auth');
    this.elBestChip = document.getElementById('best-score-chip');
    this.elKonamiBadge = document.getElementById('konami-badge');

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
    if (res.signedIn) {
      this._renderIdentity();
    }
  }

  _bindEvents() {
    document.getElementById('btn-deploy')?.addEventListener('click', () => {
      this.audio.unlock();
      this.elEndOverlay?.classList.add('hidden');
      this.engine.startNewGame(this.selectedStage);
    });

    document.querySelectorAll('[data-stage-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.stagePick);
        if (!Number.isInteger(idx)) return;
        this.selectedStage = idx;
        document.querySelectorAll('[data-stage-pick]').forEach((b) => {
          b.classList.toggle('active', Number(b.dataset.stagePick) === idx);
        });
        this.engine._loadStage(idx, true);
      });
    });

    document.getElementById('btn-home')?.addEventListener('click', () => {
      this.elEndOverlay?.classList.add('hidden');
      this.engine.returnToTitle();
    });

    this.elBtnPause?.addEventListener('click', () => {
      if (this.engine.phase === 'playing') this.engine.setPaused(true);
      else if (this.engine.phase === 'paused') this.engine.setPaused(false);
    });

    this.elBtnMute?.addEventListener('click', () => {
      this.audio.unlock();
      const muted = this.audio.toggleMute();
      this.elBtnMute.textContent = muted ? '🔇' : '🔊';
    });

    document.getElementById('btn-retry')?.addEventListener('click', () => {
      this.audio.unlock();
      this.elEndOverlay?.classList.add('hidden');
      this.engine.startNewGame(0);
    });

    document.getElementById('btn-end-home')?.addEventListener('click', () => {
      this.elEndOverlay?.classList.add('hidden');
      this.engine.returnToTitle();
    });

    document.getElementById('btn-end-lb')?.addEventListener('click', () => {
      this.openLeaderboard();
    });

    document.getElementById('btn-entry-lb')?.addEventListener('click', () => {
      this.openLeaderboard();
    });

    document.getElementById('btn-close-lb')?.addEventListener('click', () => {
      this.elLbModal?.classList.add('hidden');
    });

    document.getElementById('btn-refresh-lb')?.addEventListener('click', () => {
      void this._loadLeaderboard();
    });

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

    document.getElementById('btn-close-auth')?.addEventListener('click', () => {
      this.elAuthModal?.classList.add('hidden');
    });

    this.elTabLogin?.addEventListener('click', () => this._setAuthMode('login'));
    this.elTabRegister?.addEventListener('click', () => this._setAuthMode('register'));
    this.elBtnAuthSubmit?.addEventListener('click', () => void this._submitAuth());
    this.elInputPass?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void this._submitAuth();
    });

    this.elAuthModal?.addEventListener('click', (e) => {
      if (e.target === this.elAuthModal) this.elAuthModal.classList.add('hidden');
    });
    this.elLbModal?.addEventListener('click', (e) => {
      if (e.target === this.elLbModal) this.elLbModal.classList.add('hidden');
    });

    // Keyboard Controls + Konami Code Detector
    window.addEventListener('keydown', (e) => {
      const tag = (e.target?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (this.engine.phase === 'title') {
        if (e.code === KONAMI_SEQ[this.konamiIndex]) {
          this.konamiIndex += 1;
          if (this.konamiIndex === KONAMI_SEQ.length) {
            this.konamiIndex = 0;
            this.audio.unlock();
            this.engine.activateKonami();
            this.showToast('KONAMI CODE ACTIVATED · 30 LIVES GRANTED!');
          }
        } else {
          this.konamiIndex = e.code === KONAMI_SEQ[0] ? 1 : 0;
        }
        if (e.code === 'Enter' && this.elAuthModal?.classList.contains('hidden') && this.elLbModal?.classList.contains('hidden')) {
          this.audio.unlock();
          this.engine.startNewGame(this.selectedStage);
        }
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (this.engine.phase === 'playing') this.engine.setPaused(true);
        else if (this.engine.phase === 'paused') this.engine.setPaused(false);
        return;
      }

      this._setKey(e.code, true);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      this._setKey(e.code, false);
    });

    window.addEventListener('blur', () => {
      Object.assign(this.engine.input, { left: false, right: false, up: false, down: false, fire: false, jump: false });
    });

    // Touch Virtual Controls
    const bindHold = (id, field, isJump = false) => {
      const el = document.getElementById(id);
      if (!el) return;
      const down = (ev) => {
        ev.preventDefault();
        this.audio.unlock();
        if (isJump && !this.engine.input.jump) this.engine.input.jumpPressed = true;
        this.engine.input[field] = true;
      };
      const up = (ev) => {
        ev.preventDefault();
        this.engine.input[field] = false;
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    };

    bindHold('tc-left', 'left');
    bindHold('tc-right', 'right');
    bindHold('tc-up', 'up');
    bindHold('tc-down', 'down');
    bindHold('tc-fire', 'fire');
    bindHold('tc-jump', 'jump', true);
  }

  _setKey(code, pressed) {
    const inp = this.engine.input;
    if (code === 'ArrowLeft' || code === 'KeyA') inp.left = pressed;
    else if (code === 'ArrowRight' || code === 'KeyD') inp.right = pressed;
    else if (code === 'ArrowUp' || code === 'KeyW') inp.up = pressed;
    else if (code === 'ArrowDown' || code === 'KeyS') inp.down = pressed;
    else if (code === 'KeyJ' || code === 'KeyZ' || code === 'Space') inp.fire = pressed;
    else if (code === 'KeyK' || code === 'KeyX') {
      if (pressed && !inp.jump) inp.jumpPressed = true;
      inp.jump = pressed;
    }
  }

  _renderHud(hud) {
    const onTitle = hud.phase === 'title';
    this.elTitleOverlay?.classList.toggle('hidden', !onTitle);
    this.elHud?.classList.toggle('hidden', onTitle);
    this.elTouchControls?.classList.toggle('hidden', onTitle);

    if (this.elKonamiBadge) {
      this.elKonamiBadge.classList.toggle('hidden', !hud.konami);
    }
    if (this.elBestChip) {
      this.elBestChip.textContent = `HIGH SCORE ${String(this.save.bestScore).padStart(6, '0')}`;
    }

    if (this.elHudStage) this.elHudStage.textContent = `${hud.stageCode} · ${hud.stageName}`;
    if (this.elHudScore) this.elHudScore.textContent = String(hud.score).padStart(6, '0');
    if (this.elHudLives) this.elHudLives.textContent = `×${hud.lives}`;
    if (this.elHudTimer) this.elHudTimer.textContent = formatTime(hud.elapsedMs);

    if (this.elHudWeapon) {
      const w = WEAPONS[hud.weapon] || WEAPONS.DEFAULT;
      const flags = `${hud.rapid ? ' +R' : ''}${hud.barrier ? ' +SHIELD' : ''}`;
      this.elHudWeapon.textContent = `[${w.code}] ${w.name}${flags}`;
      this.elHudWeapon.style.borderColor = w.color;
    }

    if (this.elBtnPause) {
      this.elBtnPause.textContent = hud.phase === 'paused' ? 'Resume' : 'Pause';
    }

    if (this.elBossBar) {
      this.elBossBar.classList.toggle('hidden', !hud.bossActive);
      if (hud.bossActive) {
        if (this.elBossName) this.elBossName.textContent = hud.bossName;
        if (this.elBossFill) {
          const pct = Math.max(0, Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100));
          this.elBossFill.style.width = `${pct.toFixed(1)}%`;
        }
      }
    }
  }

  async _handleGameEnded(report) {
    const prevBest = this.save.bestScore;
    if (report.score > this.save.bestScore) this.save.bestScore = report.score;
    if (report.stage > this.save.bestStage) this.save.bestStage = report.stage;
    if (report.victory) {
      this.save.clears += 1;
      if (!this.save.bestClearTimeMs || report.clearTimeMs < this.save.bestClearTimeMs) {
        this.save.bestClearTimeMs = report.clearTimeMs;
      }
    }
    writeLocalSave(this.save);

    if (this.elEndKicker) {
      this.elEndKicker.textContent = report.victory ? 'MISSION ACCOMPLISHED' : 'SIGNAL LOST';
    }
    if (this.elEndHeading) {
      this.elEndHeading.textContent = report.victory ? 'CRIMSON LEVIATHAN DESTROYED' : 'MISSION FAILED';
    }
    if (this.elEndStats) {
      const recordTag = report.score > prevBest ? ' · NEW BEST' : '';
      this.elEndStats.textContent = `Score ${report.score}${recordTag} · Stage ${report.stage}/3 · Kills ${report.kills} · Time ${formatTime(report.clearTimeMs)}`;
    }
    this.elEndOverlay?.classList.remove('hidden');

    if (this.cloud.isSignedIn()) {
      if (this.elEndSync) this.elEndSync.textContent = 'Syncing score to Pocket Cosmos cloud...';
      const synced = await this._submitCloudScore(report);
      if (this.elEndSync) {
        this.elEndSync.textContent = synced.ok
          ? `Cloud score synced (${this.cloud.profile?.username || ''})`
          : 'Saved locally (run migration 002 in Supabase to enable global Iron Vanguard ranks)';
      }
    } else if (this.elEndSync) {
      this.elEndSync.textContent = 'Guest Mode · Sign in on the title screen to upload scores to global leaderboards.';
    }
  }

  async _submitCloudScore(report) {
    if (!this.cloud.isSignedIn()) return { ok: false };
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
          p_score: Math.round(report.score),
          p_stage: report.stage,
          p_cleared: Boolean(report.victory),
          p_clear_time_ms: report.victory ? Math.round(report.clearTimeMs) : null,
        }),
      });
      return { ok: res.ok };
    } catch (_) {
      return { ok: false };
    }
  }

  openLeaderboard() {
    this.elLbModal?.classList.remove('hidden');
    void this._loadLeaderboard();
  }

  async _loadLeaderboard() {
    if (!this.elLbContent) return;
    this.elLbContent.innerHTML = '<div class="lb-empty">Loading global scores...</div>';
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/game_leaderboard?game_id=eq.${GAME_ID}&select=*&order=rank.asc&limit=30`,
        { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } },
      );
      if (!res.ok) {
        const av = getAvatarMeta(this.cloud.profile?.avatar_id || 'spire');
        const name = this.cloud.isSignedIn() ? this.cloud.profile.username : 'Vanguard Trooper';
        this.elLbContent.innerHTML = this.save.bestScore > 0
          ? `<table class="lb-table"><thead><tr><th>Rank</th><th>Trooper</th><th>Best Score</th><th>Stage</th></tr></thead><tbody><tr class="is-self"><td class="rank-cell">#1</td><td><span class="av-g">${av.glyph}</span> ${escapeHtml(name)}</td><td><strong>${this.save.bestScore.toLocaleString()}</strong></td><td>Stage ${this.save.bestStage || 1}/3</td></tr></tbody></table>`
          : '<div class="lb-empty">No scores posted yet. Deploy and claim #1!</div>';
        return;
      }
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length === 0) {
        this.elLbContent.innerHTML = '<div class="lb-empty">No global scores posted yet. Deploy and claim #1!</div>';
        return;
      }
      const myUid = this.cloud.getUserId();
      const body = rows
        .map((r) => {
          const av = getAvatarMeta(r.avatar_id);
          const isSelf = Boolean(myUid && r.user_id === myUid);
          return `<tr class="${isSelf ? 'is-self' : ''}">
            <td class="rank-cell">#${r.rank}</td>
            <td><span class="av-g">${av.glyph}</span> ${escapeHtml(r.username)}${isSelf ? ' <span class="self-tag">YOU</span>' : ''}</td>
            <td><strong>${Number(r.best_score).toLocaleString()}</strong></td>
            <td>Stage ${r.best_stage}/3</td>
            <td>${r.best_clear_time_ms ? formatTime(r.best_clear_time_ms) : '-'}</td>
          </tr>`;
        })
        .join('');
      this.elLbContent.innerHTML = `<table class="lb-table">
        <thead><tr><th>Rank</th><th>Commander</th><th>High Score</th><th>Reached</th><th>Best Clear</th></tr></thead>
        <tbody>${body}</tbody>
      </table>`;
    } catch (_) {
      this.elLbContent.innerHTML = `<div class="lb-empty">Offline mode · Local High Score: <strong>${this.save.bestScore}</strong></div>`;
    }
  }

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
    if (this.elBtnAuthSubmit) {
      this.elBtnAuthSubmit.textContent = mode === 'register' ? 'Create Account' : 'Sign In';
    }
    this.elAuthErr?.classList.add('hidden');
  }

  async _submitAuth() {
    if (this.authBusy) return;
    const u = validateUsername(this.elInputUser?.value || '');
    if (!u.ok) {
      this.elAuthErr.textContent = u.error;
      this.elAuthErr.classList.remove('hidden');
      return;
    }
    const p = validatePassword(this.elInputPass?.value || '');
    if (!p.ok) {
      this.elAuthErr.textContent = p.error;
      this.elAuthErr.classList.remove('hidden');
      return;
    }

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

  showToast(text) {
    if (!this.elToast) return;
    this.elToast.textContent = text;
    this.elToast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.elToast.classList.remove('show'), 2500);
  }

  _exposeDebug() {
    window.__ironVanguard = {
      engine: this.engine,
      runSelfTests: () => this.engine.runSelfTests(),
      activateKonami: () => this.engine.activateKonami(),
      startStage: (idx) => this.engine.startNewGame(idx),
    };
  }
}

const boot = () => {
  if (window.__ironVanguardBooted) return;
  window.__ironVanguardBooted = true;
  new IronVanguardApp();
};

if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
