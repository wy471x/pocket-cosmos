/**
 * Pocket Cosmos — Shared Casual Arcade Shell & Synthesized Audio Kit
 * Provides unified entry screen, HUD bar, zero-error Hall of Fame leaderboard,
 * Pocket Cosmos account auth modal, local+cloud score persistence, and crisp Web Audio SFX.
 */

import {
  AVATARS,
  CosmosCloudClient,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  getAvatarMeta,
  validatePassword,
  validateUsername,
} from './supabase.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class CasualAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur = 0.16, type = 'triangle', vol = 0.13, endFreq = null, delay = 0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  pop(pitch = 520) {
    this.tone(pitch, 0.11, 'sine', 0.12, pitch * 1.45);
  }

  combo(step = 0) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
    const f = scale[step % scale.length];
    this.tone(f, 0.22, 'triangle', 0.13);
    this.tone(f * 1.5, 0.18, 'sine', 0.07, null, 0.03);
  }

  win() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.13, null, i * 0.08));
  }

  fail() {
    [349.23, 311.13, 261.63].forEach((f, i) => this.tone(f, 0.3, 'sawtooth', 0.1, null, i * 0.1));
  }
}

export function createCasualShell({
  gameId,
  title,
  icon = '🎮',
  kicker = 'POCKET COSMOS ARCADE',
  description = '',
  ctaLabel = 'PLAY NOW ➜',
  guides = [],
  hudPills = [],
  saveKey,
  defaultName = 'Cosmos Player',
  extraColLabel = 'Detail',
  onStart,
  onRestart,
  onHome,
  getEntryStats,
}) {
  const cloud = new CosmosCloudClient();
  const audio = new CasualAudio();

  const loadSave = () => {
    try {
      const raw = window.localStorage?.getItem(saveKey);
      if (raw) {
        const p = JSON.parse(raw);
        return {
          bestScore: Number(p.bestScore) || 0,
          bestExtra: p.bestExtra ?? 0,
          plays: Number(p.plays) || 0,
          history: Array.isArray(p.history) ? p.history.slice(0, 10) : [],
        };
      }
    } catch (_) {}
    return { bestScore: 0, bestExtra: 0, plays: 0, history: [] };
  };

  let save = loadSave();
  let authMode = 'login';
  let selectedAvatar = 'spire';
  let toastTimer = null;

  // Build shell DOM cleanly into document.body (preserving any existing background canvas)
  const wrapper = document.createElement('div');
  wrapper.innerHTML = `
    <div id="pc-toast"></div>

    <section id="pc-title-overlay">
      <div class="pc-entry-top">
        <div class="pc-brand-left">
          <a class="pc-back-pill" href="../../">← COSMOS</a>
          <span class="pc-brand-title">${icon} ${escapeHtml(title.toUpperCase())}</span>
        </div>
        <div class="pc-entry-right">
          <div class="pc-acct-chip">
            <div class="pc-acct-av" id="pc-entry-av">▲</div>
            <div>
              <div class="pc-acct-name" id="pc-entry-name">${escapeHtml(defaultName)}</div>
              <div class="pc-acct-sub" id="pc-entry-sub">Local Save</div>
            </div>
            <button class="pc-btn" id="pc-btn-auth" type="button">Sign In</button>
          </div>
          <button class="pc-btn gold" id="pc-btn-lb" type="button">Ranks</button>
        </div>
      </div>

      <div class="pc-entry-hero">
        <div class="pc-kicker">${escapeHtml(kicker)}</div>
        <h1>${escapeHtml(title.toUpperCase())}</h1>
        <p>${escapeHtml(description)}</p>
        <button class="pc-btn launch" id="pc-btn-start" type="button">${escapeHtml(ctaLabel)}</button>
        <div class="pc-entry-stats" id="pc-entry-stats">BEST 0</div>
      </div>

      <div class="pc-entry-footer">
        ${guides.slice(0, 4).map((g) => `<div class="pc-guide-box"><h3>${g.title}</h3><p>${g.text}</p></div>`).join('')}
      </div>
    </section>

    <main id="pc-game-shell" class="hidden">
      <header class="pc-hud">
        <div class="pc-hud-group" id="pc-hud-pills">
          ${hudPills.map((p) => `<span class="pc-pill">${p.label} <strong id="hud-${p.id}">${p.value ?? '0'}</strong></span>`).join('')}
        </div>
        <div class="pc-hud-group" id="pc-hud-actions">
          <button class="pc-btn gold" id="pc-btn-restart" type="button">Restart</button>
          <button class="pc-btn" id="pc-btn-home" type="button">Home</button>
          <button class="pc-btn" id="pc-btn-mute" type="button">🔊</button>
        </div>
      </header>
      <section class="pc-stage" id="pc-stage"></section>
    </main>

    <div id="pc-end-overlay" class="pc-modal-backdrop hidden">
      <div class="pc-modal-card">
        <div class="pc-ev-tag" id="pc-end-tag">RUN COMPLETE</div>
        <h2 id="pc-end-title">Great Game!</h2>
        <p class="pc-ev-sub" id="pc-end-stats"></p>
        <div class="pc-ev-actions">
          <button class="pc-btn gold" id="pc-btn-end-lb" type="button">Ranks</button>
          <button class="pc-btn" id="pc-btn-end-home" type="button">Home</button>
          <button class="pc-btn launch" id="pc-btn-end-retry" type="button">Play Again ↻</button>
        </div>
      </div>
    </div>

    <div id="pc-auth-overlay" class="pc-modal-backdrop hidden">
      <div class="pc-modal-card">
        <div class="pc-modal-head">
          <h2>☁ Pocket Cosmos Account</h2>
          <button class="pc-btn" id="pc-btn-close-auth" type="button">Close</button>
        </div>
        <div id="pc-auth-form">
          <div class="pc-auth-tabs">
            <button class="pc-auth-tab active" id="pc-tab-login" type="button">Sign In</button>
            <button class="pc-auth-tab" id="pc-tab-reg" type="button">Create Account</button>
          </div>
          <input class="pc-auth-input" id="pc-in-user" type="text" placeholder="Username (2-20 chars)" />
          <input class="pc-auth-input" id="pc-in-pass" type="password" placeholder="Password (6+ chars)" />
          <div id="pc-av-wrap" class="hidden"><div class="pc-avatar-grid" id="pc-av-grid"></div></div>
          <div class="pc-auth-err hidden" id="pc-auth-err"></div>
          <button class="pc-btn launch" id="pc-btn-auth-go" type="button" style="width:100%;">Sign In</button>
        </div>
        <div id="pc-auth-prof" class="hidden">
          <h3 id="pc-prof-name" style="color:var(--accent2);margin-bottom:6px;"></h3>
          <p id="pc-prof-stats" class="pc-ev-sub"></p>
          <button class="pc-btn" id="pc-btn-signout" type="button">Sign Out</button>
        </div>
      </div>
    </div>

    <div id="pc-lb-overlay" class="pc-modal-backdrop hidden">
      <div class="pc-modal-card">
        <div class="pc-modal-head">
          <h2>🏆 ${escapeHtml(title)} Ranks</h2>
          <button class="pc-btn" id="pc-btn-close-lb" type="button">Close</button>
        </div>
        <div id="pc-lb-content"></div>
      </div>
    </div>
  `;
  while (wrapper.firstElementChild) document.body.appendChild(wrapper.firstElementChild);

  const elTitle = document.getElementById('pc-title-overlay');
  const elShell = document.getElementById('pc-game-shell');
  const elStage = document.getElementById('pc-stage');
  const elEnd = document.getElementById('pc-end-overlay');
  const elAuth = document.getElementById('pc-auth-overlay');
  const elLb = document.getElementById('pc-lb-overlay');
  const elLbContent = document.getElementById('pc-lb-content');
  const elToast = document.getElementById('pc-toast');

  const showToast = (msg) => {
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.remove('show'), 2200);
  };

  const renderEntryUi = () => {
    const statEl = document.getElementById('pc-entry-stats');
    statEl.textContent = getEntryStats
      ? getEntryStats(save)
      : `BEST SCORE ${save.bestScore.toLocaleString()} · RUNS ${save.plays}`;
    const signed = cloud.isSignedIn();
    const av = getAvatarMeta(cloud.profile?.avatar_id || 'spire');
    document.getElementById('pc-entry-av').textContent = av.glyph;
    document.getElementById('pc-entry-name').textContent = signed ? cloud.profile.username : defaultName;
    document.getElementById('pc-entry-sub').textContent = signed ? '☁ Cloud Synced' : 'Local Save';
    document.getElementById('pc-btn-auth').textContent = signed ? 'Profile' : 'Sign In';
  };

  const renderLocalLb = () => {
    const rows = Array.isArray(save.history) ? save.history : [];
    if (!rows.length) {
      return `<div class="pc-lb-empty">No scores recorded yet. Play ${escapeHtml(title)} to claim <strong>#1</strong>!</div>`;
    }
    return `<table class="pc-lb-table">
      <thead><tr><th>Rank</th><th>Player</th><th>Score</th><th>${escapeHtml(extraColLabel)}</th></tr></thead>
      <tbody>${rows.map((r, i) => {
        const av = getAvatarMeta(r.avatarId);
        return `<tr class="${i === 0 ? 'is-self' : ''}">
          <td>#${i + 1}</td>
          <td>${av.glyph} ${escapeHtml(r.name)}</td>
          <td><strong>${Number(r.score).toLocaleString()}</strong></td>
          <td>${escapeHtml(r.extra ?? '-')}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>`;
  };

  const openLb = async () => {
    elLb.classList.remove('hidden');
    elLbContent.innerHTML = renderLocalLb();
    if (!cloud.isSignedIn()) return;
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 2600);
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/game_leaderboard?game_id=eq.${gameId}&order=rank.asc&limit=20`,
        { headers: { apikey: SUPABASE_PUBLISHABLE_KEY }, signal: ctrl.signal },
      );
      clearTimeout(t);
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length) {
          const myUid = cloud.getUserId();
          elLbContent.innerHTML = `<table class="pc-lb-table">
            <thead><tr><th>Rank</th><th>Player</th><th>Best Score</th><th>Stage</th></tr></thead>
            <tbody>${rows.map((r) => {
              const av = getAvatarMeta(r.avatar_id);
              const self = myUid && r.user_id === myUid;
              return `<tr class="${self ? 'is-self' : ''}"><td>#${r.rank}</td><td>${av.glyph} ${escapeHtml(r.username)}</td><td><strong>${Number(r.best_score).toLocaleString()}</strong></td><td>${r.best_stage}</td></tr>`;
            }).join('')}</tbody>
          </table>`;
        }
      }
    } catch (_) {}
  };

  const setAuthMode = (m) => {
    authMode = m;
    document.getElementById('pc-tab-login').classList.toggle('active', m === 'login');
    document.getElementById('pc-tab-reg').classList.toggle('active', m === 'register');
    document.getElementById('pc-av-wrap').classList.toggle('hidden', m !== 'register');
    document.getElementById('pc-btn-auth-go').textContent = m === 'login' ? 'Sign In' : 'Create Account';
    document.getElementById('pc-auth-err').classList.add('hidden');
  };

  const openAuth = () => {
    const signed = cloud.isSignedIn();
    document.getElementById('pc-auth-form').classList.toggle('hidden', signed);
    document.getElementById('pc-auth-prof').classList.toggle('hidden', !signed);
    if (signed) {
      document.getElementById('pc-prof-name').textContent = cloud.profile.username;
      document.getElementById('pc-prof-stats').textContent = `Best Score: ${save.bestScore.toLocaleString()} · Plays: ${save.plays}`;
    } else {
      const grid = document.getElementById('pc-av-grid');
      if (!grid.children.length) {
        AVATARS.forEach((a) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `pc-avatar-opt ${a.id === selectedAvatar ? 'selected' : ''}`;
          btn.innerHTML = `<span>${a.glyph}</span><span>${a.label}</span>`;
          btn.addEventListener('click', () => {
            selectedAvatar = a.id;
            grid.querySelectorAll('.pc-avatar-opt').forEach((el) => el.classList.remove('selected'));
            btn.classList.add('selected');
          });
          grid.appendChild(btn);
        });
      }
      setAuthMode('login');
    }
    elAuth.classList.remove('hidden');
  };

  // Wire controls
  document.getElementById('pc-btn-start').addEventListener('click', () => {
    audio.unlock();
    elTitle.classList.add('hidden');
    elEnd.classList.add('hidden');
    elShell.classList.remove('hidden');
    onStart?.();
  });

  document.getElementById('pc-btn-restart').addEventListener('click', () => {
    elEnd.classList.add('hidden');
    (onRestart || onStart)?.();
  });

  const goHome = () => {
    elEnd.classList.add('hidden');
    elShell.classList.add('hidden');
    elTitle.classList.remove('hidden');
    onHome?.();
    renderEntryUi();
  };
  document.getElementById('pc-btn-home').addEventListener('click', goHome);
  document.getElementById('pc-btn-end-home').addEventListener('click', goHome);
  document.getElementById('pc-btn-end-retry').addEventListener('click', () => {
    elEnd.classList.add('hidden');
    (onRestart || onStart)?.();
  });
  document.getElementById('pc-btn-mute').addEventListener('click', (e) => {
    e.currentTarget.textContent = audio.toggleMute() ? '🔇' : '🔊';
  });

  document.getElementById('pc-btn-auth').addEventListener('click', openAuth);
  document.getElementById('pc-btn-close-auth').addEventListener('click', () => elAuth.classList.add('hidden'));
  document.getElementById('pc-tab-login').addEventListener('click', () => setAuthMode('login'));
  document.getElementById('pc-tab-reg').addEventListener('click', () => setAuthMode('register'));
  document.getElementById('pc-btn-lb').addEventListener('click', openLb);
  document.getElementById('pc-btn-end-lb').addEventListener('click', openLb);
  document.getElementById('pc-btn-close-lb').addEventListener('click', () => elLb.classList.add('hidden'));

  document.getElementById('pc-btn-auth-go').addEventListener('click', async () => {
    const u = document.getElementById('pc-in-user').value || '';
    const p = document.getElementById('pc-in-pass').value || '';
    const errEl = document.getElementById('pc-auth-err');
    const vu = validateUsername(u);
    if (!vu.ok) { errEl.textContent = vu.error; errEl.classList.remove('hidden'); return; }
    const vp = validatePassword(p);
    if (!vp.ok) { errEl.textContent = vp.error; errEl.classList.remove('hidden'); return; }
    errEl.classList.add('hidden');
    const res = authMode === 'login'
      ? await cloud.signIn(vu.username, vp.password)
      : await cloud.register(vu.username, vp.password, selectedAvatar);
    if (!res.ok) { errEl.textContent = res.error || 'Authentication failed'; errEl.classList.remove('hidden'); return; }
    elAuth.classList.add('hidden');
    renderEntryUi();
    showToast(`Welcome, ${cloud.profile?.username || vu.username}!`);
  });

  document.getElementById('pc-btn-signout').addEventListener('click', async () => {
    await cloud.signOut();
    elAuth.classList.add('hidden');
    renderEntryUi();
    showToast('Signed out');
  });

  cloud.restoreSession().then((r) => { if (r?.signedIn) renderEntryUi(); });
  renderEntryUi();

  return {
    audio,
    cloud,
    stage: elStage,
    hudActions: document.getElementById('pc-hud-actions'),
    getSave: () => save,
    isModalOpen: () => !elAuth.classList.contains('hidden') || !elLb.classList.contains('hidden'),
    setHud(id, val) {
      const el = document.getElementById(`hud-${id}`);
      if (el) el.textContent = String(val);
    },
    showToast,
    hideToast() { elToast.classList.remove('show'); },
    showGame() {
      elTitle.classList.add('hidden');
      elEnd.classList.add('hidden');
      elShell.classList.remove('hidden');
    },
    showTitle() {
      elEnd.classList.add('hidden');
      elShell.classList.add('hidden');
      elTitle.classList.remove('hidden');
      renderEntryUi();
    },
    recordResult({ score, extra = '-', stage = 1, cleared = false, tag = 'RUN COMPLETE', heading = 'Great Game!', summary = '' }) {
      const s = Math.max(0, Math.round(score));
      save.bestScore = Math.max(save.bestScore, s);
      save.plays += 1;
      const entry = {
        name: cloud.isSignedIn() ? cloud.profile.username : defaultName,
        avatarId: cloud.profile?.avatar_id || selectedAvatar || 'spire',
        score: s,
        extra: String(extra),
        at: Date.now(),
      };
      save.history = [entry, ...(save.history || [])].sort((a, b) => b.score - a.score).slice(0, 10);
      try { window.localStorage?.setItem(saveKey, JSON.stringify(save)); } catch (_) {}

      if (cloud.isSignedIn()) {
        fetch(`${SUPABASE_URL}/rest/v1/rpc/submit_game_score`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_PUBLISHABLE_KEY,
            Authorization: `Bearer ${cloud.session.access_token}`,
          },
          body: JSON.stringify({
            p_game_id: gameId,
            p_score: s,
            p_stage: Math.max(1, Number(stage) || 1),
            p_cleared: Boolean(cleared),
            p_clear_time_ms: null,
          }),
        }).catch(() => {});
      }

      document.getElementById('pc-end-tag').textContent = tag;
      document.getElementById('pc-end-title').textContent = heading;
      document.getElementById('pc-end-stats').textContent = summary || `Score ${s.toLocaleString()} · Best ${save.bestScore.toLocaleString()}`;
      elEnd.classList.remove('hidden');
    },
  };
}
