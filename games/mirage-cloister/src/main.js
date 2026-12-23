/**
 * Mirage Cloister — Main Entry Point
 * Entry Page + 12 Chapters + Per-Chapter Timer + Supabase Cloud Accounts & Leaderboards
 */

import {
  CHAPTERS,
  CONFIG,
  arriveAtTile,
  buildGraph,
  createChapterState,
  findPath,
  isTileRevealed,
  setMechanismStep,
  solveChapter,
} from './puzzle.js';
import { CloisterAudio } from './audio.js';
import { CloisterRenderer, HERO_SKINS, getHeroSkin } from './renderer.js';
import {
  AVATARS,
  MirageCloudClient,
  deriveAuthEmail,
  getAvatarMeta,
  validatePassword,
  validateUsername,
} from './cloud.js';

const SAVE_KEY = 'mirage_cloister_save_v2';

const getSdk = () => window.OpenDesignGameSDK;
const isYoutubeBuild = () => Boolean(window.__YOUTUBE_PLAYABLES_BUILD__ || getSdk()?.isYouTubePlayables);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDurationMs(ms, showTenths = false) {
  const safe = Math.max(0, Number.isFinite(ms) ? ms : 0);
  const totalSec = Math.floor(safe / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const base = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  if (!showTenths) return base;
  const tenths = Math.floor((safe % 1000) / 100);
  return `${base}.${tenths}`;
}

function chapterIdToNum(chapterId) {
  if (typeof chapterId === 'number' && chapterId >= 1 && chapterId <= CHAPTERS.length) return Math.round(chapterId);
  if (typeof chapterId === 'string' && /^\d+$/.test(chapterId)) {
    const n = Number(chapterId);
    if (n >= 1 && n <= CHAPTERS.length) return n;
  }
  const idx = CHAPTERS.findIndex((c) => c.id === chapterId);
  return idx >= 0 ? idx + 1 : null;
}

function chapterNumToId(num) {
  const idx = Number(num) - 1;
  return idx >= 0 && idx < CHAPTERS.length ? CHAPTERS[idx].id : null;
}

function normalizeSave(raw) {
  const fallback = {
    unlockedIndex: 0,
    completedIds: [],
    bestTimesMs: {},
    bestMoves: {},
    clearsByChapter: {},
    skinId: HERO_SKINS[0].id,
  };
  if (!raw || typeof raw !== 'object') return fallback;
  const validCompleted = [];
  if (Array.isArray(raw.completedIds)) {
    for (const item of raw.completedIds) {
      const num = chapterIdToNum(item);
      const cid = num ? chapterNumToId(num) : null;
      if (cid) validCompleted.push(cid);
    }
  }
  const mapByChapterId = (obj) => {
    const out = {};
    if (!obj || typeof obj !== 'object') return out;
    for (const [k, v] of Object.entries(obj)) {
      const num = chapterIdToNum(k);
      const cid = num ? chapterNumToId(num) : null;
      const val = Number(v);
      if (cid && Number.isFinite(val) && val > 0) {
        out[cid] = out[cid] ? Math.min(out[cid], val) : val;
      }
    }
    return out;
  };
  const clearsOut = {};
  if (raw.clearsByChapter && typeof raw.clearsByChapter === 'object') {
    for (const [k, v] of Object.entries(raw.clearsByChapter)) {
      const num = chapterIdToNum(k);
      const cid = num ? chapterNumToId(num) : null;
      const val = Number(v);
      if (cid && Number.isFinite(val) && val > 0) {
        clearsOut[cid] = Math.max(clearsOut[cid] || 0, Math.round(val));
      }
    }
  }
  return {
    unlockedIndex: Math.max(0, Math.min(CHAPTERS.length - 1, Number(raw.unlockedIndex) || 0)),
    completedIds: [...new Set(validCompleted)],
    bestTimesMs: mapByChapterId(raw.bestTimesMs),
    bestMoves: mapByChapterId(raw.bestMoves),
    clearsByChapter: clearsOut,
    skinId: getHeroSkin(raw.skinId).id,
  };
}

async function loadSave() {
  const storage = getSdk()?.storage;
  if (storage?.getJson) {
    try {
      const data = await storage.getJson(SAVE_KEY, null);
      if (data && typeof data === 'object') return normalizeSave(data);
    } catch (_) {}
  }
  try {
    const raw = window.localStorage?.getItem(SAVE_KEY);
    if (raw) return normalizeSave(JSON.parse(raw));
  } catch (_) {}
  return normalizeSave(null);
}

async function writeSave(value) {
  const storage = getSdk()?.storage;
  if (storage?.setJson) {
    try {
      await storage.setJson(SAVE_KEY, value);
      return;
    } catch (_) {}
  }
  try {
    window.localStorage?.setItem(SAVE_KEY, JSON.stringify(value));
  } catch (_) {}
}

class MirageCloisterApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.audio = new CloisterAudio();
    this.cloud = new MirageCloudClient();
    this.renderer = new CloisterRenderer(this.canvas, {
      onStepArrived: (tileId, edgeType) => this._handleStepArrived(tileId, edgeType),
    });

    this.phase = 'title';
    this.hasActiveSession = false;
    this.paused = false;
    this.tabHidden = Boolean(document.hidden);
    this.chapterIndex = 0;
    this.chapter = CHAPTERS[0];
    this.state = createChapterState(this.chapter);
    this.save = normalizeSave(null);
    this.totalMoves = 0;
    this.totalIllusions = 0;

    this.chapterElapsedMs = 0;
    this.totalElapsedMs = 0;
    this._lastRenderedTimerSec = -1;

    // Modal state
    this.activeModal = null; // null | 'account' | 'leaderboard'
    this.authMode = 'login'; // 'login' | 'register'
    this.selectedRegisterAvatar = 'spire';
    this.lbTab = 'overall'; // 'overall' | 'chapter' | 'progress'
    this.lbChapterId = 1;
    this._authBusy = false;
    this.showcaseIndex = 0;
    this._previewingShowcase = true;

    this._clearTimer = null;
    this._rafId = null;
    this._lastTime = performance.now();

    this._cacheDom();
    this._renderAvatarGrids();
    this._renderLeaderboardChapterBar();
    this._bindEvents();
    this._loadChapter(0, false);
    this.previewShowcaseChapter(0);
    this._syncSkinUi();
    this._renderAccountUi();
    this._renderEntryPage();
    this._renderHud();
    this._initSdk();
    this._exposeHooks();
    this._startLoop();
  }

  _cacheDom() {
    this.elHud = document.getElementById('hud');
    this.elChapterRoman = document.getElementById('chapter-roman');
    this.elChapterTitle = document.getElementById('chapter-title');
    this.elChapterSub = document.getElementById('chapter-sub');
    this.elTimerValue = document.getElementById('timer-value');
    this.elIllusionBadge = document.getElementById('illusion-badge');
    this.elMechBar = document.getElementById('mech-bar');
    this.elHintBar = document.getElementById('hint-bar');
    this.elTitleOverlay = document.getElementById('title-overlay');
    this.elBtnStart = document.getElementById('btn-start');
    this.elEntryProgressChip = document.getElementById('entry-progress-chip');
    this.elClearOverlay = document.getElementById('clear-overlay');
    this.elClearHeading = document.getElementById('clear-heading');
    this.elClearTimeRow = document.getElementById('clear-time-row');
    this.elClearSyncRow = document.getElementById('clear-sync-row');
    this.elClearDesc = document.getElementById('clear-desc');
    this.elBtnNext = document.getElementById('btn-next');
    this.elChapterDrawer = document.getElementById('chapter-drawer');
    this.elChapterList = document.getElementById('chapter-list');
    this.elChapterProgress = document.getElementById('chapter-progress');
    this.elBtnMute = document.getElementById('btn-mute');
    this.elToast = document.getElementById('toast');

    // Account & Entry Identity Bar
    this.elHudAvatarGlyph = document.getElementById('hud-avatar-glyph');
    this.elHudAccountLabel = document.getElementById('hud-account-label');
    this.elEntryAvatarCircle = document.getElementById('entry-avatar-circle');
    this.elEntryPlayerName = document.getElementById('entry-player-name');
    this.elEntryPlayerSub = document.getElementById('entry-player-sub');
    this.elBtnEntryAuth = document.getElementById('btn-entry-auth');
    this.elShowcaseSwitcher = document.getElementById('showcase-switcher');
    this.elSectorReadout = document.getElementById('sector-readout');
    this.elSkinBadge = document.getElementById('skin-badge');
    this.elSkinName = document.getElementById('skin-name');
    this.elBtnHudSkin = document.getElementById('btn-hud-skin');

    // Account / Profile Modal
    this.elAccountModal = document.getElementById('account-modal');
    this.elAccountModalTitle = document.getElementById('account-modal-title');
    this.elAuthView = document.getElementById('auth-view');
    this.elProfileView = document.getElementById('profile-view');
    this.elTabLogin = document.getElementById('tab-login');
    this.elTabRegister = document.getElementById('tab-register');
    this.elAuthForm = document.getElementById('auth-form');
    this.elInputUsername = document.getElementById('input-username');
    this.elInputPassword = document.getElementById('input-password');
    this.elRegisterAvatarSection = document.getElementById('register-avatar-section');
    this.elRegisterAvatarGrid = document.getElementById('register-avatar-grid');
    this.elAuthError = document.getElementById('auth-error');
    this.elBtnAuthSubmit = document.getElementById('btn-auth-submit');

    this.elProfileAvatarLg = document.getElementById('profile-avatar-lg');
    this.elProfileUsername = document.getElementById('profile-username');
    this.elProfileStatusTag = document.getElementById('profile-status-tag');
    this.elProfileAvatarGrid = document.getElementById('profile-avatar-grid');
    this.elStatCleared = document.getElementById('stat-cleared');
    this.elStatTotalTime = document.getElementById('stat-total-time');
    this.elStatTotalMoves = document.getElementById('stat-total-moves');
    this.elStatTotalIllusions = document.getElementById('stat-total-illusions');
    this.elProfileRecordsBody = document.getElementById('profile-records-body');

    // Leaderboard Modal
    this.elLeaderboardModal = document.getElementById('leaderboard-modal');
    this.elLbTabOverall = document.getElementById('lb-tab-overall');
    this.elLbTabChapter = document.getElementById('lb-tab-chapter');
    this.elLbTabProgress = document.getElementById('lb-tab-progress');
    this.elLbChapterBar = document.getElementById('lb-chapter-bar');
    this.elLbSubtitle = document.getElementById('lb-subtitle');
    this.elLbContent = document.getElementById('lb-content');
  }

  async _initSdk() {
    const sdk = getSdk();
    try {
      await sdk?.init?.();
    } catch (_) {}

    sdk?.platform?.onAudioChange?.((enabled) => {
      this.audio.setMuted(!enabled);
      this._syncMuteIcon();
    });
    sdk?.platform?.onPauseChange?.((paused) => {
      this.paused = Boolean(paused);
      this.audio.setPaused(this.paused);
    });

    const vp = sdk?.device?.getViewport?.();
    if (vp) {
      const capsuleBottom = vp.menuButton ? vp.menuButton.bottom + 8 : 0;
      const topInset = Math.max(14, vp.safeArea?.top ?? 0, capsuleBottom);
      if (this.elHud) this.elHud.style.paddingTop = `${topInset}px`;
    }

    const lifecycle = sdk?.lifecycle;
    // Notify host once the first WebGL frame has been painted
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
    lifecycle?.firstFrameReady?.();

    const saved = await loadSave();
    this._mergeIntoLocalSave(saved);

    // Restore cloud session only outside YouTube Playables (YouTube forbids external network calls)
    if (!isYoutubeBuild()) {
      const restored = await this.cloud.restoreSession();
      if (restored.signedIn && restored.profile) {
        this._absorbCloudRecords(restored.profile, restored.records);
      }
    }

    this._renderAccountUi();
    this._renderEntryPage();
    this._renderChapterList();
    lifecycle?.ready?.();
  }

  _mergeIntoLocalSave(incoming) {
    if (!incoming) return;
    this.save.unlockedIndex = Math.max(this.save.unlockedIndex, incoming.unlockedIndex || 0);
    const completed = new Set([...this.save.completedIds, ...(incoming.completedIds || [])]);
    this.save.completedIds = [...completed];

    for (const [id, ms] of Object.entries(incoming.bestTimesMs || {})) {
      if (typeof ms === 'number' && Number.isFinite(ms) && ms > 0) {
        this.save.bestTimesMs[id] = this.save.bestTimesMs[id]
          ? Math.min(this.save.bestTimesMs[id], ms)
          : ms;
      }
    }
    for (const [id, mv] of Object.entries(incoming.bestMoves || {})) {
      if (typeof mv === 'number' && Number.isFinite(mv) && mv > 0) {
        this.save.bestMoves[id] = this.save.bestMoves[id]
          ? Math.min(this.save.bestMoves[id], mv)
          : mv;
      }
    }
    for (const [id, cl] of Object.entries(incoming.clearsByChapter || {})) {
      if (typeof cl === 'number' && Number.isFinite(cl) && cl > 0) {
        this.save.clearsByChapter[id] = Math.max(this.save.clearsByChapter[id] || 0, cl);
      }
    }
    if (incoming.skinId) {
      this.save.skinId = getHeroSkin(incoming.skinId).id;
      this.renderer.setHeroSkin(this.save.skinId);
      this._syncSkinUi();
    }
  }

  _absorbCloudRecords(profile, records = []) {
    if (profile && typeof profile.unlocked_index === 'number') {
      this.save.unlockedIndex = Math.max(this.save.unlockedIndex, profile.unlocked_index);
    }
    const completed = new Set(this.save.completedIds);
    for (const rec of records || []) {
      const cid = chapterNumToId(rec.chapter_id);
      if (cid) {
        completed.add(cid);
        if (typeof rec.best_time_ms === 'number' && rec.best_time_ms > 0) {
          this.save.bestTimesMs[cid] = this.save.bestTimesMs[cid]
            ? Math.min(this.save.bestTimesMs[cid], rec.best_time_ms)
            : rec.best_time_ms;
        }
        if (typeof rec.best_moves === 'number' && rec.best_moves > 0) {
          this.save.bestMoves[cid] = this.save.bestMoves[cid]
            ? Math.min(this.save.bestMoves[cid], rec.best_moves)
            : rec.best_moves;
        }
        if (typeof rec.clears === 'number' && rec.clears > 0) {
          this.save.clearsByChapter[cid] = Math.max(this.save.clearsByChapter[cid] || 0, rec.clears);
        }
      }
    }
    this.save.completedIds = [...completed];
    this._persistSave();
  }

  _buildNumericMergePayload() {
    const bestTimesMs = {};
    const bestMoves = {};
    for (const [id, ms] of Object.entries(this.save.bestTimesMs || {})) {
      const num = chapterIdToNum(id);
      if (num && typeof ms === 'number' && Number.isFinite(ms) && ms >= 500) {
        bestTimesMs[num] = Math.round(ms);
        const mv = this.save.bestMoves?.[id];
        if (typeof mv === 'number' && Number.isFinite(mv) && mv >= 1) {
          bestMoves[num] = Math.round(mv);
        }
      }
    }
    return {
      unlockedIndex: this.save.unlockedIndex,
      bestTimesMs,
      bestMoves,
    };
  }

  _persistSave() {
    void writeSave(this.save);
  }

  _renderAvatarGrids() {
    const buildGrid = (container, selectedId, onSelect) => {
      if (!container) return;
      container.innerHTML = '';
      for (const av of AVATARS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `avatar-option ${av.id === selectedId ? 'selected' : ''}`;
        btn.dataset.avatarId = av.id;
        btn.innerHTML = `<span class="av-g">${av.glyph}</span><span class="av-l">${av.label}</span>`;
        btn.addEventListener('click', () => onSelect(av.id));
        container.appendChild(btn);
      }
    };

    buildGrid(this.elRegisterAvatarGrid, this.selectedRegisterAvatar, (id) => {
      this.selectedRegisterAvatar = id;
      this._renderAvatarGrids();
    });

    const curAvatar = this.cloud.profile?.avatar_id || 'spire';
    buildGrid(this.elProfileAvatarGrid, curAvatar, async (id) => {
      if (!this.cloud.isSignedIn() || id === this.cloud.profile?.avatar_id) return;
      const res = await this.cloud.updateAvatar(id);
      if (res.ok) {
        this._renderAccountUi();
        this._renderProfileView();
        this.showToast(`Emblem updated to ${getAvatarMeta(id).label}`);
      } else {
        this.showToast(res.error || 'Failed to update emblem');
      }
    });
  }

  _renderLeaderboardChapterBar() {
    if (!this.elLbChapterBar) return;
    this.elLbChapterBar.innerHTML = '';
    CHAPTERS.forEach((ch, idx) => {
      const chNum = idx + 1;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lb-ch-btn ${chNum === this.lbChapterId ? 'active' : ''}`;
      btn.textContent = `${ch.roman} · ${ch.title}`;
      btn.addEventListener('click', () => {
        this.lbChapterId = chNum;
        this._renderLeaderboardChapterBar();
        void this._loadLeaderboardData();
      });
      this.elLbChapterBar.appendChild(btn);
    });
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.renderer.resize());
    document.addEventListener('visibilitychange', () => {
      this.tabHidden = Boolean(document.hidden);
      if (!this.tabHidden) {
        this._lastTime = performance.now();
      }
    });

    document.getElementById('btn-skin-prev')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playTileTap();
      this.cycleHeroSkin(-1);
    });

    document.getElementById('btn-skin-next')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playTileTap();
      this.cycleHeroSkin(1);
    });

    this.elBtnHudSkin?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playTileTap();
      this.cycleHeroSkin(1);
    });

    this.elBtnStart?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playSwitch();
      if (this.hasActiveSession && !this.state.completed) {
        this.resumeGame();
      } else {
        this.startGame(this.chapterIndex);
      }
    });

    document.getElementById('btn-entry-chapters')?.addEventListener('click', () => {
      this.audio.unlock();
      this._renderChapterList();
      this.elChapterDrawer?.classList.remove('hidden');
    });

    this.elShowcaseSwitcher?.querySelectorAll('[data-showcase-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.showcaseIdx);
        if (!Number.isInteger(idx) || idx < 0 || idx >= CHAPTERS.length) return;
        this.audio.unlock();
        this.audio.playTileTap();
        this.previewShowcaseChapter(idx);
      });
    });

    this.elBtnEntryAuth?.addEventListener('click', () => {
      this.audio.unlock();
      this.openAccountModal();
    });

    document.getElementById('btn-entry-leaderboard')?.addEventListener('click', () => {
      this.audio.unlock();
      this.openLeaderboardModal('overall');
    });

    document.getElementById('btn-account')?.addEventListener('click', () => {
      this.audio.unlock();
      this.openAccountModal();
    });

    document.getElementById('btn-leaderboard')?.addEventListener('click', () => {
      this.audio.unlock();
      this.openLeaderboardModal('chapter', this.chapterIndex + 1);
    });

    document.getElementById('btn-clear-lb')?.addEventListener('click', () => {
      this.audio.unlock();
      this.openLeaderboardModal('chapter', this.chapterIndex + 1);
    });

    document.getElementById('btn-close-account')?.addEventListener('click', () => {
      this.closeModals();
    });

    document.getElementById('btn-close-lb')?.addEventListener('click', () => {
      this.closeModals();
    });

    document.getElementById('btn-lb-refresh')?.addEventListener('click', () => {
      void this._loadLeaderboardData();
    });

    this.elTabLogin?.addEventListener('click', () => this._setAuthMode('login'));
    this.elTabRegister?.addEventListener('click', () => this._setAuthMode('register'));

    this.elBtnAuthSubmit?.addEventListener('click', () => {
      void this._handleAuthSubmit();
    });
    const submitOnEnter = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void this._handleAuthSubmit();
      }
    };
    this.elInputUsername?.addEventListener('keydown', submitOnEnter);
    this.elInputPassword?.addEventListener('keydown', submitOnEnter);

    document.getElementById('btn-logout')?.addEventListener('click', () => {
      void this._handleLogout();
    });

    document.getElementById('btn-profile-sync')?.addEventListener('click', async () => {
      if (!this.cloud.isSignedIn()) return;
      this.showToast('Syncing archive with cloud...');
      const res = await this.cloud.mergeLocalProgress(this._buildNumericMergePayload());
      if (res.ok) {
        this._absorbCloudRecords(res.profile, res.records);
        this._renderAccountUi();
        this._renderProfileView();
        this._renderEntryPage();
        this._renderChapterList();
        this.showToast('Cloud archive synced ✨');
      } else {
        this.showToast(res.error || 'Sync failed');
      }
    });

    this.elLbTabOverall?.addEventListener('click', () => this._setLeaderboardTab('overall'));
    this.elLbTabChapter?.addEventListener('click', () => this._setLeaderboardTab('chapter'));
    this.elLbTabProgress?.addEventListener('click', () => this._setLeaderboardTab('progress'));

    // Click backdrop to close modals
    this.elAccountModal?.addEventListener('click', (e) => {
      if (e.target === this.elAccountModal) this.closeModals();
    });
    this.elLeaderboardModal?.addEventListener('click', (e) => {
      if (e.target === this.elLeaderboardModal) this.closeModals();
    });

    document.getElementById('btn-home')?.addEventListener('click', () => {
      this.audio.unlock();
      this.openEntryPage();
    });

    document.getElementById('btn-reset')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playMechanismMove();
      this._loadChapter(this.chapterIndex, true);
      this.showToast('Chapter and timer reset');
    });

    document.getElementById('btn-chapters')?.addEventListener('click', () => {
      this.audio.unlock();
      this._renderChapterList();
      this.elChapterDrawer?.classList.toggle('hidden');
    });

    document.getElementById('btn-close-drawer')?.addEventListener('click', () => {
      this.elChapterDrawer?.classList.add('hidden');
    });

    this.elBtnMute?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.toggleMute();
      this._syncMuteIcon();
    });

    this.elBtnNext?.addEventListener('click', () => {
      this.audio.unlock();
      if (this.chapterIndex + 1 < CHAPTERS.length) {
        this._loadChapter(this.chapterIndex + 1, true);
      } else {
        this.totalElapsedMs = 0;
        this.totalMoves = 0;
        this.totalIllusions = 0;
        this._loadChapter(0, true);
      }
      this.phase = 'playing';
      this.hasActiveSession = true;
      this.elClearOverlay?.classList.add('hidden');
      getSdk()?.lifecycle?.gameplayStart?.();
      this._renderHud();
    });

    document.getElementById('btn-replay-chapter')?.addEventListener('click', () => {
      this.audio.unlock();
      this._loadChapter(this.chapterIndex, true);
      this.phase = 'playing';
      this.hasActiveSession = true;
      this.elClearOverlay?.classList.add('hidden');
      getSdk()?.lifecycle?.gameplayStart?.();
      this._renderHud();
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.phase !== 'playing' || this.paused || this.activeModal) return;
      this.audio.unlock();
      const hit = this.renderer.pickAtClientPos(e.clientX, e.clientY);
      if (!hit) return;

      if (hit.hitKind === 'mechanism') {
        if (this.renderer.isWalking()) return;
        this.canvas.setPointerCapture?.(e.pointerId);
        this.renderer.beginMechanismDrag(hit.mechId, e.clientX, e.clientY);
      } else if (hit.hitKind === 'tile') {
        this._handleTileClick(hit.tileId);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.phase !== 'playing' || this.paused || this.activeModal) return;
      if (this.renderer.dragState) {
        this.renderer.updateMechanismDrag(e.clientX, e.clientY);
      } else {
        this.renderer.updateHover(e.clientX, e.clientY, this._getReachableSet());
      }
    });

    const finishDrag = (e) => {
      if (!this.renderer.dragState) return;
      this.canvas.releasePointerCapture?.(e.pointerId);
      const res = this.renderer.endMechanismDrag();
      if (res) {
        this._applyMechanism(res.mechId, res.targetStep);
      }
    };
    this.canvas.addEventListener('pointerup', finishDrag);
    this.canvas.addEventListener('pointercancel', finishDrag);

    window.addEventListener('keydown', (e) => {
      const tag = (e.target?.tagName || '').toUpperCase();
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable;

      if (e.key === 'Escape' && this.activeModal) {
        this.closeModals();
        return;
      }
      if (isTyping || this.activeModal) return;

      if (e.key === 'Enter' && this.phase === 'title') {
        this.audio.unlock();
        if (this.hasActiveSession && !this.state.completed) this.resumeGame();
        else this.startGame(this.chapterIndex);
        return;
      }
      if (e.key === 'Escape' && this.phase === 'playing') {
        this.openEntryPage();
        return;
      }
      if (this.phase !== 'playing' || this.paused) return;
      const key = e.key.toLowerCase();
      if (key === 'r') {
        this._loadChapter(this.chapterIndex, true);
        this.showToast('Chapter and timer reset');
      } else if (key === 'q' || key === 'e') {
        const rot = this.chapter.mechanisms.find((m) => m.type === 'rotator');
        if (rot && !this.renderer.isWalking()) {
          const cur = this.state.mechSteps[rot.id];
          this._applyMechanism(rot.id, cur + (key === 'e' ? 1 : 3));
        }
      } else if (key === 'w' || key === 's') {
        const sl = this.chapter.mechanisms.find((m) => m.type === 'slider');
        if (sl && !this.renderer.isWalking()) {
          const cur = this.state.mechSteps[sl.id];
          this._applyMechanism(sl.id, cur + (key === 'w' ? 1 : -1));
        }
      } else if (key === '[') {
        const prev = (this.chapterIndex - 1 + CHAPTERS.length) % CHAPTERS.length;
        this._loadChapter(prev, true);
        this.showToast(`Chapter ${CHAPTERS[prev].roman} · ${CHAPTERS[prev].title}`);
      } else if (key === ']') {
        const next = (this.chapterIndex + 1) % CHAPTERS.length;
        this._loadChapter(next, true);
        this.showToast(`Chapter ${CHAPTERS[next].roman} · ${CHAPTERS[next].title}`);
      } else if (key >= '1' && key <= '9') {
        const idx = Number(key) - 1;
        if (idx < CHAPTERS.length) {
          this._loadChapter(idx, true);
          this.showToast(`Chapter ${CHAPTERS[idx].roman} · ${CHAPTERS[idx].title}`);
        }
      }
    });
  }

  /* ==================== ACCOUNT / PROFILE / LEADERBOARD ==================== */

  _setAuthMode(mode) {
    this.authMode = mode === 'register' ? 'register' : 'login';
    this.elTabLogin?.classList.toggle('active', this.authMode === 'login');
    this.elTabRegister?.classList.toggle('active', this.authMode === 'register');
    this.elRegisterAvatarSection?.classList.toggle('hidden', this.authMode !== 'register');
    if (this.elInputPassword) {
      this.elInputPassword.autocomplete = this.authMode === 'register' ? 'new-password' : 'current-password';
    }
    if (this.elBtnAuthSubmit) {
      this.elBtnAuthSubmit.textContent = this.authMode === 'register' ? 'Create Account & Sync' : 'Sign In & Sync';
    }
    this._setAuthError('');
  }

  _setAuthError(msg) {
    if (!this.elAuthError) return;
    if (!msg) {
      this.elAuthError.textContent = '';
      this.elAuthError.classList.add('hidden');
    } else {
      this.elAuthError.textContent = msg;
      this.elAuthError.classList.remove('hidden');
    }
  }

  openAccountModal(defaultMode = 'login') {
    this.activeModal = 'account';
    this.elChapterDrawer?.classList.add('hidden');
    this.elLeaderboardModal?.classList.add('hidden');
    this.elAccountModal?.classList.remove('hidden');

    if (this.cloud.isSignedIn() && this.cloud.profile) {
      if (this.elAccountModalTitle) this.elAccountModalTitle.textContent = 'Pilgrim Archive';
      this.elAuthView?.classList.add('hidden');
      this.elProfileView?.classList.remove('hidden');
      this._renderProfileView();
    } else {
      if (this.elAccountModalTitle) this.elAccountModalTitle.textContent = 'Sign In / Register';
      this.elProfileView?.classList.add('hidden');
      this.elAuthView?.classList.remove('hidden');
      this._setAuthMode(defaultMode);
    }
  }

  openLeaderboardModal(tab = 'overall', chapterId = null) {
    this.activeModal = 'leaderboard';
    this.elChapterDrawer?.classList.add('hidden');
    this.elAccountModal?.classList.add('hidden');
    this.elLeaderboardModal?.classList.remove('hidden');
    if (chapterId && chapterId >= 1 && chapterId <= 12) {
      this.lbChapterId = chapterId;
    }
    this._setLeaderboardTab(tab);
  }

  closeModals() {
    this.activeModal = null;
    this.elAccountModal?.classList.add('hidden');
    this.elLeaderboardModal?.classList.add('hidden');
    this._lastTime = performance.now();
  }

  async _handleAuthSubmit() {
    if (this._authBusy) return;
    const username = this.elInputUsername?.value || '';
    const password = this.elInputPassword?.value || '';

    const uCheck = validateUsername(username);
    if (!uCheck.ok) {
      this._setAuthError(uCheck.error);
      return;
    }
    const pCheck = validatePassword(password);
    if (!pCheck.ok) {
      this._setAuthError(pCheck.error);
      return;
    }

    this._authBusy = true;
    this._setAuthError('');
    if (this.elBtnAuthSubmit) {
      this.elBtnAuthSubmit.disabled = true;
      this.elBtnAuthSubmit.textContent = this.authMode === 'register' ? 'Creating account...' : 'Signing in...';
    }

    try {
      const res =
        this.authMode === 'register'
          ? await this.cloud.register(uCheck.username, pCheck.password, this.selectedRegisterAvatar)
          : await this.cloud.login(uCheck.username, pCheck.password);

      if (!res.ok) {
        this._setAuthError(res.error || 'Authentication failed. Please try again.');
        return;
      }

      // Automatically merge guest local progress into cloud account
      const merged = await this.cloud.mergeLocalProgress(this._buildNumericMergePayload());
      if (merged.ok) {
        this._absorbCloudRecords(merged.profile, merged.records);
      } else {
        this._absorbCloudRecords(res.profile, res.records);
      }

      if (this.elInputPassword) this.elInputPassword.value = '';
      this._renderAccountUi();
      this._renderEntryPage();
      this._renderChapterList();
      this.openAccountModal();

      const mergedNote = merged.ok && merged.merged > 0 ? ` (${merged.merged} local records merged)` : '';
      this.showToast(`Welcome back, ${this.cloud.profile?.username || uCheck.username}${mergedNote}`);
    } finally {
      this._authBusy = false;
      if (this.elBtnAuthSubmit) {
        this.elBtnAuthSubmit.disabled = false;
        this.elBtnAuthSubmit.textContent =
          this.authMode === 'register' ? 'Create Account & Sync' : 'Sign In & Sync';
      }
    }
  }

  async _handleLogout() {
    await this.cloud.logout();
    this._renderAccountUi();
    this._renderEntryPage();
    this.openAccountModal('login');
    this.showToast('Signed out · Switched to Guest Mode');
  }

  _renderAccountUi() {
    const signedIn = this.cloud.isSignedIn() && Boolean(this.cloud.profile);
    const profile = this.cloud.profile;
    const avatar = getAvatarMeta(profile?.avatar_id || 'spire');

    if (this.elHudAvatarGlyph) this.elHudAvatarGlyph.textContent = avatar.glyph;
    if (this.elHudAccountLabel) {
      this.elHudAccountLabel.textContent = signedIn ? profile.username : 'Sign In';
    }

    if (this.elEntryAvatarCircle) this.elEntryAvatarCircle.textContent = avatar.glyph;
    if (this.elEntryPlayerName) {
      this.elEntryPlayerName.textContent = signedIn ? profile.username : 'Guest Pilgrim';
    }
    if (this.elEntryPlayerSub) {
      if (signedIn) {
        this.elEntryPlayerSub.textContent = `Cloud Synced · ${this.save.completedIds.length}/${CHAPTERS.length}`;
        this.elEntryPlayerSub.classList.add('synced');
      } else {
        this.elEntryPlayerSub.textContent = 'Local Save';
        this.elEntryPlayerSub.classList.remove('synced');
      }
    }
    if (this.elBtnEntryAuth) {
      this.elBtnEntryAuth.textContent = signedIn ? 'Profile' : 'Sign In';
    }
  }

  _renderProfileView() {
    const profile = this.cloud.profile;
    if (!profile) return;
    const avatar = getAvatarMeta(profile.avatar_id);

    if (this.elProfileAvatarLg) this.elProfileAvatarLg.textContent = avatar.glyph;
    if (this.elProfileUsername) this.elProfileUsername.textContent = profile.username;
    this._renderAvatarGrids();

    const recordMap = new Map();
    for (const r of this.cloud.records || []) {
      recordMap.set(Number(r.chapter_id), r);
    }

    let clearedCount = 0;
    let sumBestMs = 0;
    CHAPTERS.forEach((ch, idx) => {
      const rec = recordMap.get(idx + 1);
      const localBest = this.save.bestTimesMs[ch.id];
      const bestMs = rec?.best_time_ms ?? localBest ?? null;
      if (bestMs) {
        clearedCount += 1;
        sumBestMs += bestMs;
      }
    });

    if (this.elStatCleared) this.elStatCleared.textContent = `${clearedCount} / ${CHAPTERS.length}`;
    if (this.elStatTotalTime) {
      this.elStatTotalTime.textContent = clearedCount > 0 ? formatDurationMs(sumBestMs, true) : '--:--';
    }
    if (this.elStatTotalMoves) this.elStatTotalMoves.textContent = String(profile.total_moves ?? this.totalMoves);
    if (this.elStatTotalIllusions) {
      this.elStatTotalIllusions.textContent = String(profile.total_illusions ?? this.totalIllusions);
    }

    if (!this.elProfileRecordsBody) return;
    this.elProfileRecordsBody.innerHTML = '';
    CHAPTERS.forEach((ch, idx) => {
      const rec = recordMap.get(idx + 1);
      const bestMs = rec?.best_time_ms ?? this.save.bestTimesMs[ch.id] ?? null;
      const bestMoves = rec?.best_moves ?? this.save.bestMoves[ch.id] ?? null;
      const clears = rec?.clears ?? this.save.clearsByChapter[ch.id] ?? (bestMs ? 1 : 0);

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${ch.roman}</strong> · ${escapeHtml(ch.title)}</td>
        <td>${bestMs ? '<span style="color:var(--mint)">✦ Cleared</span>' : '<span style="opacity:0.55">Uncleared</span>'}</td>
        <td>${bestMs ? formatDurationMs(bestMs, true) : '--:--'}</td>
        <td>${bestMoves ? `${bestMoves}` : '-'}</td>
        <td>${clears > 0 ? `${clears}` : '-'}</td>
        <td style="text-align:right;"><button type="button" class="pill-btn" style="padding:3px 10px;font-size:11px;">Play</button></td>
      `;
      tr.querySelector('button')?.addEventListener('click', () => {
        this.closeModals();
        this.startGame(idx);
      });
      this.elProfileRecordsBody.appendChild(tr);
    });
  }

  _setLeaderboardTab(tab) {
    this.lbTab = tab;
    this.elLbTabOverall?.classList.toggle('active', tab === 'overall');
    this.elLbTabChapter?.classList.toggle('active', tab === 'chapter');
    this.elLbTabProgress?.classList.toggle('active', tab === 'progress');
    this.elLbChapterBar?.classList.toggle('hidden', tab !== 'chapter');
    this._renderLeaderboardChapterBar();

    if (this.elLbSubtitle) {
      if (tab === 'overall') {
        this.elLbSubtitle.textContent = 'Ranked by combined best time across all 12 chapters. Clear every monument to enter the Hall of Fame.';
      } else if (tab === 'chapter') {
        const ch = CHAPTERS[Math.max(0, Math.min(CHAPTERS.length - 1, (Number(this.lbChapterId) || 1) - 1))] || CHAPTERS[0];
        this.elLbSubtitle.textContent = `Chapter ${ch.roman} · ${ch.title} (${'★'.repeat(ch.difficulty || 1)}) fastest clear records.`;
      } else {
        this.elLbSubtitle.textContent = 'Ranked by chapters cleared, then combined best time. Clear any chapter while signed in to appear.';
      }
    }

    void this._loadLeaderboardData();
  }

  async _loadLeaderboardData() {
    if (!this.elLbContent) return;
    this.elLbContent.innerHTML = '<div class="lb-empty">Loading global speedrun records...</div>';

    let res;
    if (this.lbTab === 'overall') {
      res = await this.cloud.fetchOverallLeaderboard(50);
    } else if (this.lbTab === 'chapter') {
      res = await this.cloud.fetchChapterLeaderboard(this.lbChapterId, 50);
    } else {
      res = await this.cloud.fetchProgressLeaderboard(50);
    }

    if (!res.ok) {
      this.elLbContent.innerHTML = `<div class="lb-empty">${escapeHtml(res.error || 'Unable to load leaderboard right now. Please try again.')}</div>`;
      return;
    }

    const rows = res.rows || [];
    if (rows.length === 0) {
      const hint =
        this.lbTab === 'overall'
          ? 'No pilgrim has conquered all 12 chapters yet. Complete every cloister to claim #1 in the Hall of Fame!'
          : 'No records posted yet. Sign in and clear this chapter to claim #1!';
      this.elLbContent.innerHTML = `<div class="lb-empty">${hint}</div>`;
      return;
    }

    const myUid = this.cloud.getUserId();
    const formatRank = (rank) => {
      if (rank === 1) return '🥇 #1';
      if (rank === 2) return '🥈 #2';
      if (rank === 3) return '🥉 #3';
      return `#${rank}`;
    };

    const headCols =
      this.lbTab === 'chapter'
        ? '<th>Rank</th><th>Player</th><th>Best Time</th><th>Steps</th><th>Clears</th>'
        : this.lbTab === 'overall'
          ? '<th>Rank</th><th>Player</th><th>12-Ch Total</th><th>Clears</th>'
          : '<th>Rank</th><th>Player</th><th>Cleared</th><th>Total Best</th>';

    const bodyHtml = rows
      .map((row) => {
        const isSelf = Boolean(myUid && row.user_id === myUid);
        const av = getAvatarMeta(row.avatar_id);
        const selfBadge = isSelf ? '<span class="self-tag">YOU</span>' : '';
        const playerCell = `<div class="player-cell"><span class="acct-avatar-glyph">${av.glyph}</span><span>${escapeHtml(row.username)}</span>${selfBadge}</div>`;

        if (this.lbTab === 'chapter') {
          return `<tr class="${isSelf ? 'is-self' : ''}">
            <td class="rank-cell">${formatRank(row.rank)}</td>
            <td>${playerCell}</td>
            <td><strong>${formatDurationMs(row.best_time_ms, true)}</strong></td>
            <td>${row.best_moves ? `${row.best_moves}` : '-'}</td>
            <td>${row.clears || 1}</td>
          </tr>`;
        }
        if (this.lbTab === 'overall') {
          return `<tr class="${isSelf ? 'is-self' : ''}">
            <td class="rank-cell">${formatRank(row.rank)}</td>
            <td>${playerCell}</td>
            <td><strong>${formatDurationMs(Number(row.total_best_time_ms), true)}</strong></td>
            <td>${row.total_clears || 12}</td>
          </tr>`;
        }
        return `<tr class="${isSelf ? 'is-self' : ''}">
          <td class="rank-cell">${formatRank(row.rank)}</td>
          <td>${playerCell}</td>
          <td><strong>${row.chapters_cleared} / 12</strong></td>
          <td>${formatDurationMs(Number(row.total_best_time_ms), true)}</td>
        </tr>`;
      })
      .join('');

    this.elLbContent.innerHTML = `
      <table class="records-table">
        <thead><tr>${headCols}</tr></thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    `;
  }

  _syncSkinUi() {
    const skin = getHeroSkin(this.save.skinId);
    if (this.elSkinBadge) this.elSkinBadge.textContent = skin.badge;
    if (this.elSkinName) this.elSkinName.textContent = skin.name;
    if (this.elBtnHudSkin) this.elBtnHudSkin.textContent = `${skin.badge} ${skin.name}`;
  }

  selectHeroSkin(skinId) {
    const skin = getHeroSkin(skinId);
    this.save.skinId = skin.id;
    this.renderer.setHeroSkin(skin.id);
    this._syncSkinUi();
    this._persistSave();
    return skin;
  }

  cycleHeroSkin(delta = 1) {
    const curIdx = HERO_SKINS.findIndex((s) => s.id === this.save.skinId);
    const nextIdx = ((curIdx >= 0 ? curIdx : 0) + delta + HERO_SKINS.length) % HERO_SKINS.length;
    const nextSkin = this.selectHeroSkin(HERO_SKINS[nextIdx].id);
    this.showToast(`${nextSkin.badge} Hero: ${nextSkin.name}`);
  }

  /* ==================== ENTRY / CHAPTERS / GAMEPLAY ==================== */

  _renderEntryPage() {
    if (this.elEntryProgressChip) {
      this.elEntryProgressChip.textContent = `${this.save.completedIds.length} / ${CHAPTERS.length}`;
    }
    if (this.elBtnStart) {
      if (this.hasActiveSession && !this.state.completed) {
        this.elBtnStart.textContent = `RESUME CH ${this.chapter.roman} ➜`;
      } else {
        this.elBtnStart.textContent = 'START ➜';
      }
    }
    this._syncSkinUi();
    this._syncShowcaseButtons();
  }

  _syncShowcaseButtons() {
    if (!this.elShowcaseSwitcher) return;
    const activeIdx = this._previewingShowcase ? this.showcaseIndex : this.chapterIndex;
    this.elShowcaseSwitcher.querySelectorAll('[data-showcase-idx]').forEach((btn) => {
      const idx = Number(btn.dataset.showcaseIdx);
      btn.classList.toggle('active', idx === activeIdx);
    });
    if (this.elSectorReadout) {
      const sectorNames = {
        0: 'STAGE I // ROSE CLOISTER',
        3: 'STAGE IV // MIRROR WHEELS',
        6: 'STAGE VII // PORTAL ECHO',
        11: 'STAGE XII // ETERNAL MONUMENT',
      };
      const ch = CHAPTERS[activeIdx] || CHAPTERS[0];
      this.elSectorReadout.textContent = sectorNames[activeIdx] || `STAGE ${ch.roman} // ${ch.title}`;
    }
  }

  previewShowcaseChapter(idx) {
    const clamped = Math.max(0, Math.min(CHAPTERS.length - 1, idx));
    this.showcaseIndex = clamped;
    this._previewingShowcase = true;
    const previewChapter = CHAPTERS[clamped];
    const previewState = createChapterState(previewChapter);
    this.renderer.setShowcaseMode(true, true);
    this.renderer.loadChapter(previewChapter, previewState);
    this.renderer.spawnWaterRipple();
    this._syncShowcaseButtons();
  }

  openEntryPage() {
    this.phase = 'title';
    this._previewingShowcase = false;
    this.showcaseIndex = this.chapterIndex;
    this.closeModals();
    this.elChapterDrawer?.classList.add('hidden');
    this.elClearOverlay?.classList.add('hidden');
    this.elTitleOverlay?.classList.remove('hidden');
    this.renderer.setShowcaseMode(true, false);
    this._renderAccountUi();
    this._renderEntryPage();
    this._renderHud();
  }

  resumeGame() {
    if (this._previewingShowcase) {
      this._previewingShowcase = false;
      this.renderer.loadChapter(this.chapter, this.state);
    }
    this.phase = 'playing';
    this.hasActiveSession = true;
    this.closeModals();
    this.elTitleOverlay?.classList.add('hidden');
    this.elClearOverlay?.classList.add('hidden');
    this.elChapterDrawer?.classList.add('hidden');
    this.renderer.setShowcaseMode(false, false);
    this._lastTime = performance.now();
    getSdk()?.lifecycle?.gameplayStart?.();
    this._renderHud();
  }

  startGame(index = 0) {
    this._previewingShowcase = false;
    this._loadChapter(index, true);
    this.phase = 'playing';
    this.hasActiveSession = true;
    this.closeModals();
    this.elTitleOverlay?.classList.add('hidden');
    this.elClearOverlay?.classList.add('hidden');
    this.elChapterDrawer?.classList.add('hidden');
    this.renderer.setShowcaseMode(false, false);
    getSdk()?.lifecycle?.gameplayStart?.();
    this._renderHud();
  }

  _resetChapterTimer() {
    this.chapterElapsedMs = 0;
    this._lastRenderedTimerSec = -1;
    this._renderTimer(true);
  }

  _renderTimer(force = false) {
    if (!this.elTimerValue) return;
    const sec = Math.floor(this.chapterElapsedMs / 1000);
    if (!force && sec === this._lastRenderedTimerSec) return;
    this._lastRenderedTimerSec = sec;
    this.elTimerValue.textContent = formatDurationMs(this.chapterElapsedMs, false);
  }

  _loadChapter(index, announce = false) {
    if (this._clearTimer) {
      clearTimeout(this._clearTimer);
      this._clearTimer = null;
    }
    this.chapterIndex = Math.max(0, Math.min(CHAPTERS.length - 1, index));
    this.chapter = CHAPTERS[this.chapterIndex];
    this.state = createChapterState(this.chapter);
    this._resetChapterTimer();
    this.renderer.loadChapter(this.chapter, this.state);
    this._renderMechBar();
    this._renderHud();
    this._renderChapterList();
    if (announce) {
      this.renderer.spawnWaterRipple();
    }
  }

  _renderMechBar() {
    if (!this.elMechBar || !this.chapter) return;
    this.elMechBar.innerHTML = '';
    for (const mech of this.chapter.mechanisms) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn mech-pill';
      const icon = mech.type === 'rotator' ? '↻' : mech.axis === 'y' ? '↕' : '↔';
      btn.dataset.mechId = mech.id;
      btn.textContent = `${icon} ${mech.label || (mech.type === 'rotator' ? 'Rotate' : 'Slide')}`;
      btn.addEventListener('click', () => {
        if (this.phase !== 'playing' || this.paused || this.activeModal || this.renderer.isWalking()) return;
        this.audio.unlock();
        const cur = this.state.mechSteps[mech.id] ?? mech.initialStep;
        const nextStep =
          mech.type === 'rotator'
            ? (cur + 1) % 4
            : cur >= mech.maxStep
              ? mech.minStep
              : cur + 1;
        this._applyMechanism(mech.id, nextStep);
      });
      this.elMechBar.appendChild(btn);
    }
  }

  _getReachableSet() {
    const { adj } = buildGraph(this.chapter, this.state);
    const seen = new Set([this.state.playerTileId]);
    const queue = [this.state.playerTileId];
    while (queue.length > 0) {
      const c = queue.shift();
      for (const edge of adj.get(c) || []) {
        if (!seen.has(edge.to)) {
          seen.add(edge.to);
          queue.push(edge.to);
        }
      }
    }
    return seen;
  }

  _handleTileClick(tileId) {
    if (this.state.completed) return;
    if (this.renderer.isWalking()) return;
    const path = findPath(this.chapter, this.state, this.state.playerTileId, tileId);
    if (!path || path.length < 2) {
      this.audio.playInvalidTap();
      return;
    }
    this.audio.playTileTap();
    const pos = this.renderer._getTileLiveWorldPos(tileId);
    this.renderer.spawnRipple(pos, this.chapter.palette.accent, 1.5);
    this.renderer.startWalkPath(path);
  }

  _applyMechanism(mechId, targetStep) {
    if (this.state.completed) return false;
    const res = setMechanismStep(this.chapter, this.state, mechId, targetStep);
    this.state = res.state;
    this.renderer.syncState(this.state, false);
    if (res.changed) {
      this.renderer.spawnWaterRipple();
      if (res.formedIllusion) {
        this.audio.playIllusionSnap();
        this.showToast('Optical illusion path aligned ✨');
      } else {
        this.audio.playMechanismMove();
      }
    }
    this._renderHud();
    return res.changed;
  }

  _handleStepArrived(tileId, edgeType) {
    const prevSwitches = { ...this.state.switches };
    const res = arriveAtTile(this.chapter, this.state, tileId, edgeType);
    this.state = res.state;
    this.totalMoves += 1;
    if (edgeType === 'illusion') {
      this.totalIllusions += 1;
    }
    this.audio.playFootstep(edgeType);

    if (res.switchTriggered) {
      this.audio.playSwitch();
      this.renderer.syncState(this.state, false);
      const pos = this.renderer._getTileLiveWorldPos(tileId);
      this.renderer.spawnRipple(pos, this.chapter.palette.accent, 2.8);
      const newlyRevealed = this.chapter.tiles.some(
        (t) => (t.revealBy || t.revealByAll) && !isTileRevealed(t, prevSwitches) && isTileRevealed(t, this.state.switches),
      );
      this.showToast(newlyRevealed ? 'Seal triggered · Hidden bridge revealed' : 'Seal lit · Find the second seal');
    }

    if (res.completed && this.phase === 'playing') {
      this._onChapterCompleted();
    }
    this._renderHud();
  }

  _onChapterCompleted() {
    this.audio.playChapterComplete();
    this.renderer.triggerCelebration();
    getSdk()?.lifecycle?.gameplayStop?.();
    getSdk()?.device?.vibrate?.('medium');

    const clearTimeMs = Math.max(500, Math.round(this.chapterElapsedMs));
    this.totalElapsedMs += clearTimeMs;
    const prevBest = this.save.bestTimesMs[this.chapter.id];
    const isNewBest = !prevBest || clearTimeMs < prevBest;
    if (isNewBest) {
      this.save.bestTimesMs[this.chapter.id] = clearTimeMs;
    }

    const moves = Math.max(1, this.state.moves || 1);
    const prevMoves = this.save.bestMoves[this.chapter.id];
    if (!prevMoves || moves < prevMoves) {
      this.save.bestMoves[this.chapter.id] = moves;
    }
    this.save.clearsByChapter[this.chapter.id] = (this.save.clearsByChapter[this.chapter.id] || 0) + 1;

    const completedSet = new Set(this.save.completedIds);
    completedSet.add(this.chapter.id);
    this.save.completedIds = [...completedSet];
    this.save.unlockedIndex = Math.max(this.save.unlockedIndex, Math.min(CHAPTERS.length - 1, this.chapterIndex + 1));
    this._persistSave();
    this._renderAccountUi();
    this._renderEntryPage();
    this._renderTimer(true);

    // Report cumulative progress score to YouTube Playables when running in YT build
    const ytScore = this.save.completedIds.length * 1000 + this.totalIllusions * 100;
    getSdk()?.engagement?.sendScore?.(ytScore);

    // Sync clear record to Supabase if signed in (disabled in YouTube Playables offline sandbox)
    const ytBuild = isYoutubeBuild();
    const signedIn = !ytBuild && this.cloud.isSignedIn();
    const syncPromise = signedIn
      ? this.cloud.recordChapterClear({
          chapterId: this.chapterIndex + 1,
          timeMs: clearTimeMs,
          moves,
          illusions: this.state.illusionCrossings || 0,
          unlockedIndex: this.save.unlockedIndex,
        })
      : null;

    const isLast = this.chapterIndex >= CHAPTERS.length - 1;
    this.phase = isLast ? 'all_clear' : 'chapter_clear';

    this._clearTimer = setTimeout(() => {
      if (this.elClearHeading) {
        this.elClearHeading.textContent = isLast
          ? 'Eternal Monument · All 12 Cleared'
          : `Chapter ${this.chapter.roman} · ${this.chapter.title}`;
      }
      if (this.elClearTimeRow) {
        const bestMs = this.save.bestTimesMs[this.chapter.id];
        this.elClearTimeRow.textContent = isNewBest
          ? `⏱ Clear Time ${formatDurationMs(clearTimeMs, true)} · New Best ✨`
          : `⏱ Clear Time ${formatDurationMs(clearTimeMs, true)} · Best ${formatDurationMs(bestMs, true)}`;
      }
      if (this.elClearSyncRow) {
        if (ytBuild) {
          this.elClearSyncRow.classList.add('synced');
          this.elClearSyncRow.textContent = '☁ Progress saved to YouTube Cloud';
        } else if (signedIn) {
          this.elClearSyncRow.classList.add('synced');
          this.elClearSyncRow.textContent = '☁ Syncing record to global leaderboard...';
          syncPromise?.then((res) => {
            if (!this.elClearSyncRow) return;
            if (res?.ok) {
              this._absorbCloudRecords(res.profile, res.records);
              this._renderAccountUi();
              this.elClearSyncRow.textContent = `☁ Synced to cloud (${this.cloud.profile?.username || ''})`;
            } else {
              this.elClearSyncRow.classList.remove('synced');
              this.elClearSyncRow.textContent = '⚠ Cloud sync will retry later (saved locally)';
            }
          });
        } else {
          this.elClearSyncRow.classList.remove('synced');
          this.elClearSyncRow.innerHTML =
            'Guest Mode · <button type="button" class="inline-link-btn" id="btn-clear-login-link">Sign In / Register</button> to upload records to global leaderboards';
          this.elClearSyncRow.querySelector('#btn-clear-login-link')?.addEventListener('click', () => {
            this.openAccountModal('register');
          });
        }
      }
      if (this.elClearDesc) {
        this.elClearDesc.textContent = isLast
          ? `You have traversed all twelve impossible cloisters (Total ${formatDurationMs(this.totalElapsedMs, true)} · ${this.totalMoves} steps · ${this.totalIllusions} illusions crossed).`
          : `${this.state.moves} steps · ${this.state.mechUses} mechanism shifts${
              this.state.illusionCrossings > 0 ? ` · ${this.state.illusionCrossings} illusions crossed` : ''
            }`;
      }
      if (this.elBtnNext) {
        this.elBtnNext.textContent = isLast ? 'Replay Chapter I' : `Next: Chapter ${CHAPTERS[this.chapterIndex + 1].roman}`;
      }
      this.elClearOverlay?.classList.remove('hidden');
      this._renderChapterList();
    }, CONFIG.chapterTransitionDelayMs);
  }

  _renderHud() {
    if (!this.chapter) return;
    const showPlayUi = this.phase !== 'title';
    this.elHud?.classList.toggle('hidden', !showPlayUi);
    this.elMechBar?.classList.toggle('hidden', !showPlayUi);
    this.elHintBar?.classList.toggle('hidden', !showPlayUi);

    const stars = '★'.repeat(this.chapter.difficulty || 1);
    if (this.elChapterRoman) {
      this.elChapterRoman.textContent = `CHAPTER ${this.chapter.roman} / XII  ·  ${stars}`;
    }
    if (this.elChapterTitle) this.elChapterTitle.textContent = this.chapter.title;
    if (this.elChapterSub) this.elChapterSub.textContent = this.chapter.subtitle;
    if (this.elHintBar) this.elHintBar.textContent = this.chapter.hint;

    const { illusionSeams } = buildGraph(this.chapter, this.state);
    if (this.elIllusionBadge) {
      if (showPlayUi && illusionSeams.length > 0) {
        this.elIllusionBadge.classList.remove('hidden');
      } else {
        this.elIllusionBadge.classList.add('hidden');
      }
    }
    this._renderTimer(true);
    this._syncMuteIcon();
  }

  _syncMuteIcon() {
    if (!this.elBtnMute) return;
    this.elBtnMute.textContent = this.audio.isMuted() ? '🔇' : '🔊';
  }

  _renderChapterList() {
    if (!this.elChapterList) return;
    this.elChapterList.innerHTML = '';
    const done = new Set(this.save.completedIds);
    if (this.elChapterProgress) {
      this.elChapterProgress.textContent = `Twelve Cloisters (${done.size}/${CHAPTERS.length})`;
    }
    const acts = [
      { start: 0, label: 'ACT I · FIRST GEOMETRY' },
      { start: 3, label: 'ACT II · SHIFTED PERSPECTIVES' },
      { start: 6, label: 'ACT III · PORTAL ECHOES' },
      { start: 9, label: 'ACT IV · CELESTIAL FINALE' },
    ];
    CHAPTERS.forEach((ch, idx) => {
      const act = acts.find((a) => a.start === idx);
      if (act) {
        const hdr = document.createElement('div');
        hdr.className = 'act-divider';
        hdr.textContent = act.label;
        this.elChapterList.appendChild(hdr);
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `chapter-item ${idx === this.chapterIndex ? 'active' : ''}`;
      const stars = '★'.repeat(ch.difficulty || 1);
      const bestMs = this.save.bestTimesMs[ch.id];
      const bestHtml = bestMs ? `<span class="ci-time">${formatDurationMs(bestMs, false)}</span>` : '';
      btn.innerHTML = `
        <span class="ci-roman">${ch.roman}</span>
        <span class="ci-meta">
          <strong>${ch.title} <span class="ci-stars">${stars}</span></strong>
          <small>${ch.subtitle}</small>
        </span>
        <span class="ci-right">
          ${bestHtml}
          <span class="ci-mark">${done.has(ch.id) ? '✦' : idx === this.chapterIndex ? '●' : '○'}</span>
        </span>
      `;
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.startGame(idx);
      });
      this.elChapterList.appendChild(btn);
    });
  }

  showToast(text) {
    if (!this.elToast) return;
    this.elToast.textContent = text;
    this.elToast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.elToast.classList.remove('show');
    }, 2400);
  }

  _startLoop() {
    const tick = (now) => {
      const dt = Math.max(0, Math.min(0.1, (now - this._lastTime) / 1000));
      this._lastTime = now;
      if (!this.paused && !this.tabHidden) {
        if (this.phase === 'playing' && !this.state.completed && !this.activeModal) {
          this.chapterElapsedMs += dt * 1000;
          this._renderTimer(false);
        }
        this.renderer.update(dt);
      }
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  _exposeHooks() {
    window.__omGame = {
      config: CONFIG,
      getState: () => {
        const graph = buildGraph(this.chapter, this.state);
        const pos = this.renderer.pilgrimWorldPos;
        return {
          phase: this.phase,
          activeModal: this.activeModal,
          skinId: this.save.skinId,
          signedIn: this.cloud.isSignedIn(),
          username: this.cloud.profile?.username || null,
          chapterId: this.chapter.id,
          chapterIndex: this.chapterIndex,
          totalChapters: CHAPTERS.length,
          chapterElapsedMs: Math.round(this.chapterElapsedMs),
          bestTimeMs: this.save.bestTimesMs[this.chapter.id] ?? null,
          playerTileId: this.state.playerTileId,
          players: [{ id: 'pilgrim', x: +pos.x.toFixed(2), y: +pos.y.toFixed(2), z: +pos.z.toFixed(2) }],
          mechSteps: { ...this.state.mechSteps },
          switches: { ...this.state.switches },
          activeIllusionSeams: graph.illusionSeams.length,
          completed: this.state.completed,
          walking: this.renderer.isWalking(),
        };
      },
      getStats: () => ({
        score: this.save.completedIds.length * 100 + this.totalIllusions * 25,
        chaptersCompleted: this.save.completedIds.length,
        totalChapters: CHAPTERS.length,
        chapterElapsedMs: Math.round(this.chapterElapsedMs),
        totalElapsedMs: Math.round(this.totalElapsedMs),
        bestTimesMs: { ...this.save.bestTimesMs },
        moves: this.state.moves,
        totalMoves: this.totalMoves,
        mechUses: this.state.mechUses,
        illusionCrossings: this.state.illusionCrossings,
        totalIllusions: this.totalIllusions,
        audio: this.audio.getHealth(),
      }),
      sendAction: (action) => {
        if (!action || typeof action !== 'object') return { ok: false, error: 'invalid_action' };
        if (action.type === 'set_skin') {
          this.selectHeroSkin(action.skinId);
          return { ok: true, state: window.__omGame.getState() };
        }
        if (action.type === 'open_entry') {
          this.openEntryPage();
          return { ok: true, state: window.__omGame.getState() };
        }
        if (action.type === 'open_account') {
          this.openAccountModal(action.mode || 'login');
          return { ok: true, state: window.__omGame.getState() };
        }
        if (action.type === 'open_leaderboard') {
          this.openLeaderboardModal(action.tab || 'overall', action.chapterId || null);
          return { ok: true, state: window.__omGame.getState() };
        }
        if (action.type === 'close_modals') {
          this.closeModals();
          return { ok: true, state: window.__omGame.getState() };
        }
        if (action.type === 'start') {
          this.startGame(typeof action.chapterIndex === 'number' ? action.chapterIndex : 0);
          return { ok: true, state: window.__omGame.getState() };
        }
        if (action.type === 'load_chapter') {
          this.startGame(Number(action.chapterIndex) || 0);
          return { ok: true, state: window.__omGame.getState() };
        }
        if (action.type === 'set_mech') {
          const changed = this._applyMechanism(action.mechId, action.step);
          this.renderer.syncState(this.state, true);
          this.renderer.snapPilgrimToTile(this.state.playerTileId);
          return { ok: true, changed, state: window.__omGame.getState() };
        }
        if (action.type === 'walk_to') {
          const path = findPath(this.chapter, this.state, this.state.playerTileId, action.tileId);
          if (!path) return { ok: false, error: 'unreachable' };
          if (action.instant) {
            for (let i = 1; i < path.length; i += 1) {
              this._handleStepArrived(path[i].tileId, path[i].edgeType);
            }
            this.renderer.syncState(this.state, true);
            this.renderer.snapPilgrimToTile(this.state.playerTileId);
          } else {
            this.renderer.startWalkPath(path);
          }
          return { ok: true, steps: path.length - 1, state: window.__omGame.getState() };
        }
        if (action.type === 'solve_current') {
          const solved = solveChapter(this.chapter);
          if (!solved.solvable) return { ok: false, error: 'unsolvable' };
          for (const act of solved.actions) {
            if (act.type === 'mech') {
              this._applyMechanism(act.mechId, act.step);
            } else if (act.type === 'walk') {
              const p = findPath(this.chapter, this.state, this.state.playerTileId, act.to);
              if (p) {
                for (let i = 1; i < p.length; i += 1) {
                  this._handleStepArrived(p[i].tileId, p[i].edgeType);
                }
              }
            }
          }
          this.renderer.syncState(this.state, true);
          this.renderer.snapPilgrimToTile(this.state.playerTileId);
          return { ok: true, state: window.__omGame.getState() };
        }
        return { ok: false, error: 'unknown_action' };
      },
      runSelfTests: () => {
        const results = {};

        const chapterReports = CHAPTERS.map((ch) => solveChapter(ch));
        const allOk = CHAPTERS.length === 12 && chapterReports.every((r) => r.solvable && !r.triviallySolvable);
        results.all_12_chapters_solvable_and_nontrivial = {
          pass: allOk,
          detail: chapterReports.map((r, i) => `${CHAPTERS[i].roman}:${r.actionCount}st/${r.illusionCrossings}il`).join(', '),
        };

        const redundant = [];
        for (const ch of CHAPTERS) {
          for (const m of ch.mechanisms) {
            if (solveChapter(ch, { freezeMechId: m.id }).solvable) {
              redundant.push(`${ch.roman}:${m.id}`);
            }
          }
        }
        results.all_mechanisms_strictly_necessary = {
          pass: redundant.length === 0,
          detail: redundant.length === 0 ? 'all mechanisms across 12 chapters required' : `redundant: ${redundant.join(',')}`,
        };

        const ch3To12Illusions = chapterReports.slice(2).every((r) => r.usedIllusion);
        const ch12Illusions = chapterReports[11]?.illusionCrossings || 0;
        const difficultyMonotonic = CHAPTERS.every((c, i) => i === 0 || c.difficulty >= CHAPTERS[i - 1].difficulty);
        results.progressive_difficulty_and_illusions = {
          pass: ch3To12Illusions && ch12Illusions >= 3 && difficultyMonotonic,
          detail: `ch3To12=${ch3To12Illusions}, ch12Illusions=${ch12Illusions}, monotonic=${difficultyMonotonic}`,
        };

        const fmtOk =
          formatDurationMs(0, false) === '00:00' &&
          formatDurationMs(65430, false) === '01:05' &&
          formatDurationMs(65430, true) === '01:05.4' &&
          formatDurationMs(-500, true) === '00:00.0';
        const entryReady = Boolean(
          document.getElementById('title-overlay') &&
          document.getElementById('btn-start') &&
          document.getElementById('btn-entry-chapters') &&
          document.getElementById('btn-home') &&
          document.querySelectorAll('.feature-card').length === 4,
        );
        results.entry_page_and_timer_ready = {
          pass: fmtOk && entryReady,
          detail: `fmtOk=${fmtOk}, entryReady=${entryReady}`,
        };

        const validationOk =
          validateUsername('Pilgrim_01').ok &&
          !validateUsername('a').ok &&
          validatePassword('123456').ok &&
          !validatePassword('123').ok &&
          AVATARS.length === 6 &&
          chapterIdToNum(CHAPTERS[0].id) === 1 &&
          chapterNumToId(12) === CHAPTERS[11].id &&
          typeof deriveAuthEmail === 'function';
        const cloudDomReady = Boolean(
          document.getElementById('account-modal') &&
          document.getElementById('leaderboard-modal') &&
          document.getElementById('btn-account') &&
          document.getElementById('btn-leaderboard') &&
          document.getElementById('btn-entry-auth') &&
          document.getElementById('btn-entry-leaderboard') &&
          document.querySelectorAll('#register-avatar-grid .avatar-option').length === 6,
        );
        results.cloud_account_and_leaderboard_ready = {
          pass: validationOk && cloudDomReady,
          detail: `validationOk=${validationOk}, cloudDomReady=${cloudDomReady}`,
        };

        const rect = this.canvas.getBoundingClientRect();
        const glOk = Boolean(this.renderer?.renderer?.getContext?.());
        results.webgl_orthographic_renderer_ready = {
          pass: glOk && rect.width >= 300 && rect.height >= 200,
          detail: `gl=${glOk}, size=${Math.round(rect.width)}x${Math.round(rect.height)}`,
        };

        return results;
      },
    };
  }
}

const bootMirageCloister = () => {
  if (window.__mirageCloisterBooted) return;
  window.__mirageCloisterBooted = true;
  new MirageCloisterApp();
};

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootMirageCloister);
} else {
  bootMirageCloister();
}
