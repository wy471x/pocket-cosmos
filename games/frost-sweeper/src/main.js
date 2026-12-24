/**
 * Frost Sweeper — Modern Arctic Aesthetic Minesweeper
 * 3 difficulties (Glacier 9x9, Tundra 12x12, Arctic 16x12), guaranteed-safe first click,
 * BFS zero flood-fill, coral flag mode, satisfied-number chording, icy particle bursts,
 * and speedrun score calculation on Victory.
 */

import { createCasualShell } from '../../../shared/casual-shell.js';

const GAME_ID = 'frost-sweeper';
const SAVE_KEY = 'pocket_cosmos_frost_sweeper_v1';

const DIFFICULTIES = [
  {
    id: 'glacier',
    name: 'Glacier',
    label: 'Glacier · 9×9 · 10',
    cols: 9,
    rows: 9,
    mines: 10,
    baseScore: 1800,
    parSec: 55,
    speedRate: 28,
  },
  {
    id: 'tundra',
    name: 'Tundra',
    label: 'Tundra · 12×12 · 22',
    cols: 12,
    rows: 12,
    mines: 22,
    baseScore: 3600,
    parSec: 110,
    speedRate: 34,
  },
  {
    id: 'arctic',
    name: 'Arctic',
    label: 'Arctic · 16×12 · 36',
    cols: 16,
    rows: 12,
    mines: 36,
    baseScore: 6200,
    parSec: 180,
    speedRate: 40,
  },
];

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

class FrostSweeperApp {
  constructor() {
    this.diffIndex = 1; // Default Tundra 12x12
    this.flagMode = false;
    this.status = 'idle'; // 'idle' | 'ready' | 'playing' | 'won' | 'lost' | 'demo'
    this.boardReady = false;
    this.grid = [];
    this.tileEls = [];
    this.revealedSafe = 0;
    this.flagsPlaced = 0;
    this.elapsedSec = 0;
    this.lastScore = 0;

    this.particles = [];
    this.snowflakes = [];
    this.bgTime = 0;

    this.shell = createCasualShell({
      gameId: GAME_ID,
      title: 'Frost Sweeper',
      icon: '❄️',
      kicker: 'MODERN ARCTIC GLASS MINESWEEPER',
      description:
        'Carve through crystalline frost tiles without detonating cryo-mines! Your opening click is always guaranteed safe with an instant cascade. Plant glowing coral flags, chord satisfied numbers, and chase Arctic speedrun ranks.',
      ctaLabel: 'ENTER THE GLACIER ➜',
      guides: [
        { title: '🧊 Safe First Click', text: 'Mines generate after your first click and never touch your opening tile or its 8 neighbors.' },
        { title: '🚩 Coral Flag Mode', text: 'Right-click any frosted tile — or toggle Flag Mode (F) — to mark hidden cryo-mines.' },
        { title: '✨ Instant Chording', text: 'Click a revealed number once its surrounding flags match to burst open all safe neighbors.' },
        { title: '⏱ Speedrun Scores', text: 'Clear Glacier (9×9), Tundra (12×12), or Arctic (16×12) fast for massive speed bonuses.' },
      ],
      hudPills: [
        { id: 'mines', label: 'MINES', value: '22' },
        { id: 'time', label: 'TIME', value: '00:00' },
        { id: 'clear', label: 'CLEAR', value: '0%' },
        { id: 'best', label: 'BEST', value: '0' },
      ],
      saveKey: SAVE_KEY,
      defaultName: 'Frost Scout',
      extraColLabel: 'Clear',
      onStart: () => this.newBoard(this.diffIndex),
      onRestart: () => this.newBoard(this.diffIndex),
      onHome: () => {
        this.status = 'idle';
      },
      getEntryStats: (s) => `BEST SCORE ${s.bestScore.toLocaleString()} · EXPEDITIONS ${s.plays}`,
    });

    this._buildStage();
    this._setupCanvases();
    this._bindShortcuts();
    this.newBoard(this.diffIndex, { silent: true });
    this.status = 'idle';

    this._lastTs = performance.now();
    this._raf = requestAnimationFrame((ts) => this._frame(ts));
  }

  getDiff() {
    return DIFFICULTIES[this.diffIndex];
  }

  _buildStage() {
    const layout = document.createElement('div');
    layout.className = 'fs-layout';
    layout.innerHTML = `
      <div class="fs-controls">
        <div class="fs-diff-group" id="fs-diff-group">
          ${DIFFICULTIES.map(
            (d, i) =>
              `<button class="fs-diff-btn ${i === this.diffIndex ? 'active' : ''}" data-diff="${i}" type="button">${d.label}</button>`,
          ).join('')}
        </div>
        <button class="fs-flag-btn" id="fs-flag-toggle" type="button" aria-pressed="false">🚩 Flag Mode: OFF</button>
      </div>
      <div class="fs-board-area" id="fs-board-area">
        <div class="fs-board-frame" id="fs-board-frame">
          <div class="fs-grid" id="fs-grid" role="grid" aria-label="Frost Sweeper Board"></div>
        </div>
      </div>
      <div class="fs-hint"><strong>LEFT CLICK</strong> REVEAL / CHORD &nbsp;·&nbsp; <strong>RIGHT CLICK</strong> OR <strong>F</strong> TO FLAG</div>
    `;
    this.shell.stage.appendChild(layout);

    this.boardAreaEl = document.getElementById('fs-board-area');
    this.gridEl = document.getElementById('fs-grid');
    this.flagToggleBtn = document.getElementById('fs-flag-toggle');
    this.diffButtons = Array.from(layout.querySelectorAll('.fs-diff-btn'));

    this.diffButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.diff) || 0;
        this.shell.audio.unlock();
        this.newBoard(idx);
      });
    });

    this.flagToggleBtn.addEventListener('click', () => {
      this.shell.audio.unlock();
      this.setFlagMode(!this.flagMode);
    });

    this.gridEl.addEventListener('contextmenu', (e) => e.preventDefault());

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => this._updateTileSize());
      ro.observe(this.boardAreaEl);
    }
    window.addEventListener('resize', () => this._updateTileSize());
  }

  _bindShortcuts() {
    window.addEventListener('keydown', (e) => {
      if (this.status === 'idle' || this.shell.isModalOpen()) return;
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        this.setFlagMode(!this.flagMode);
      }
    });
  }

  setFlagMode(enabled) {
    this.flagMode = Boolean(enabled);
    this.flagToggleBtn.classList.toggle('active', this.flagMode);
    this.flagToggleBtn.setAttribute('aria-pressed', String(this.flagMode));
    this.flagToggleBtn.textContent = this.flagMode ? '🚩 Flag Mode: ON' : '🚩 Flag Mode: OFF';
  }

  _setupCanvases() {
    this.bgCanvas = document.getElementById('bg-frost-canvas');
    this.bgCtx = this.bgCanvas.getContext('2d');
    this.fxCanvas = document.getElementById('fs-fx-canvas');
    this.fxCtx = this.fxCanvas.getContext('2d');

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const [c, ctx] of [
        [this.bgCanvas, this.bgCtx],
        [this.fxCanvas, this.fxCtx],
      ]) {
        c.width = Math.floor(window.innerWidth * dpr);
        c.height = Math.floor(window.innerHeight * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();
    window.addEventListener('resize', resize);

    this.snowflakes = [];
    for (let i = 0; i < 48; i += 1) {
      this.snowflakes.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        r: 1 + Math.random() * 2.4,
        vy: 14 + Math.random() * 28,
        drift: Math.random() * Math.PI * 2,
        alpha: 0.25 + Math.random() * 0.5,
      });
    }
  }

  _updateTileSize() {
    const diff = this.getDiff();
    const rect = this.boardAreaEl?.getBoundingClientRect();
    const availW = Math.max(240, (rect?.width || window.innerWidth - 40) - 36);
    const availH = Math.max(220, (rect?.height || window.innerHeight - 180) - 32);
    const gap = 4;
    const maxW = Math.floor((availW - gap * (diff.cols - 1)) / diff.cols);
    const maxH = Math.floor((availH - gap * (diff.rows - 1)) / diff.rows);
    const size = Math.max(22, Math.min(46, maxW, maxH));
    document.documentElement.style.setProperty('--tile-size', `${size}px`);
  }

  newBoard(diffIndex = this.diffIndex, { silent = false } = {}) {
    this.diffIndex = Math.max(0, Math.min(DIFFICULTIES.length - 1, diffIndex));
    const diff = this.getDiff();
    this.status = 'ready';
    this.boardReady = false;
    this.revealedSafe = 0;
    this.flagsPlaced = 0;
    this.elapsedSec = 0;
    this.lastScore = 0;

    this.diffButtons.forEach((btn, i) => btn.classList.toggle('active', i === this.diffIndex));

    this.grid = [];
    for (let r = 0; r < diff.rows; r += 1) {
      const row = [];
      for (let c = 0; c < diff.cols; c += 1) {
        row.push({
          r,
          c,
          mine: false,
          revealed: false,
          flagged: false,
          adjacent: 0,
          exploded: false,
        });
      }
      this.grid.push(row);
    }

    this._renderGridDom();
    this._updateTileSize();
    this._syncHud();

    if (!silent) {
      this.shell.showToast(`❄️ ${diff.name} (${diff.cols}×${diff.rows} · ${diff.mines} mines)`);
    }
  }

  _renderGridDom() {
    const diff = this.getDiff();
    this.gridEl.innerHTML = '';
    this.gridEl.style.gridTemplateColumns = `repeat(${diff.cols}, var(--tile-size))`;
    this.tileEls = [];

    const frag = document.createDocumentFragment();
    for (let r = 0; r < diff.rows; r += 1) {
      const rowEls = [];
      for (let c = 0; c < diff.cols; c += 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fs-tile';
        btn.dataset.r = String(r);
        btn.dataset.c = String(c);
        btn.setAttribute('aria-label', `Row ${r + 1} Column ${c + 1}`);

        btn.addEventListener('click', (e) => {
          e.preventDefault();
          this._handlePrimaryClick(r, c);
        });
        btn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          this.toggleFlag(r, c);
        });
        btn.addEventListener('auxclick', (e) => {
          if (e.button === 1) {
            e.preventDefault();
            this.chordCell(r, c);
          }
        });

        rowEls.push(btn);
        frag.appendChild(btn);
      }
      this.tileEls.push(rowEls);
    }
    this.gridEl.appendChild(frag);
  }

  _neighbors(r, c) {
    const diff = this.getDiff();
    const out = [];
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < diff.rows && nc >= 0 && nc < diff.cols) {
          out.push(this.grid[nr][nc]);
        }
      }
    }
    return out;
  }

  _placeMinesSafely(safeR, safeC) {
    const diff = this.getDiff();
    const candidates = [];
    for (let r = 0; r < diff.rows; r += 1) {
      for (let c = 0; c < diff.cols; c += 1) {
        // Never place a mine on the clicked cell OR its 8 neighbors (guaranteed 0-adjacent opening)
        if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
        candidates.push(this.grid[r][c]);
      }
    }

    // Fisher-Yates shuffle
    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
    }

    const count = Math.min(diff.mines, candidates.length);
    for (let i = 0; i < count; i += 1) {
      candidates[i].mine = true;
    }

    this._computeAdjacency();
    this.boardReady = true;
  }

  _computeAdjacency() {
    const diff = this.getDiff();
    for (let r = 0; r < diff.rows; r += 1) {
      for (let c = 0; c < diff.cols; c += 1) {
        const cell = this.grid[r][c];
        if (cell.mine) {
          cell.adjacent = -1;
          continue;
        }
        let n = 0;
        for (const nb of this._neighbors(r, c)) {
          if (nb.mine) n += 1;
        }
        cell.adjacent = n;
      }
    }
  }

  _handlePrimaryClick(r, c) {
    if (this.status !== 'ready' && this.status !== 'playing') return;
    this.shell.audio.unlock();
    const cell = this.grid[r][c];

    if (cell.revealed) {
      this.chordCell(r, c);
      return;
    }

    if (this.flagMode) {
      this.toggleFlag(r, c);
      return;
    }

    this.revealCell(r, c);
  }

  toggleFlag(r, c, { silent = false } = {}) {
    if (this.status !== 'ready' && this.status !== 'playing') return false;
    const cell = this.grid[r]?.[c];
    if (!cell || cell.revealed) return false;

    cell.flagged = !cell.flagged;
    this.flagsPlaced += cell.flagged ? 1 : -1;
    this._syncTileEl(r, c);
    this._syncHud();

    if (!silent) {
      this.shell.audio.tone(cell.flagged ? 640 : 420, 0.08, 'triangle', 0.09, cell.flagged ? 880 : 320);
      if (cell.flagged) {
        this._burstFromTile(r, c, 7, ['#fb7185', '#fda4af', '#ffffff']);
      }
    }
    return cell.flagged;
  }

  chordCell(r, c, { silent = false, dryRun = false } = {}) {
    if (this.status !== 'playing') return 0;
    const cell = this.grid[r]?.[c];
    if (!cell || !cell.revealed || cell.adjacent <= 0) return 0;

    const nbs = this._neighbors(r, c);
    const flaggedCount = nbs.filter((n) => n.flagged).length;
    if (flaggedCount !== cell.adjacent) return 0;

    let opened = 0;
    for (const nb of nbs) {
      if (!nb.revealed && !nb.flagged) {
        opened += this.revealCell(nb.r, nb.c, { silent, dryRun });
        if (this.status === 'lost' || this.status === 'won') break;
      }
    }
    if (opened > 0 && !silent) {
      this.shell.audio.combo(Math.min(7, opened));
    }
    return opened;
  }

  revealCell(r, c, { silent = false, dryRun = false } = {}) {
    if (this.status !== 'ready' && this.status !== 'playing') return 0;
    const startCell = this.grid[r]?.[c];
    if (!startCell || startCell.revealed || startCell.flagged) return 0;

    if (!this.boardReady) {
      this._placeMinesSafely(r, c);
      this.status = 'playing';
    }

    if (startCell.mine) {
      startCell.revealed = true;
      startCell.exploded = true;
      this._triggerLoss({ silent, dryRun });
      return 1;
    }

    // BFS flood-fill zero expansion
    const queue = [startCell];
    const openedCells = [];
    startCell.revealed = true;

    while (queue.length > 0) {
      const cur = queue.shift();
      openedCells.push(cur);
      this.revealedSafe += 1;

      if (cur.adjacent === 0) {
        for (const nb of this._neighbors(cur.r, cur.c)) {
          if (!nb.revealed && !nb.flagged && !nb.mine) {
            nb.revealed = true;
            queue.push(nb);
          }
        }
      }
    }

    for (const cell of openedCells) {
      this._syncTileEl(cell.r, cell.c, true);
    }

    if (!silent) {
      if (openedCells.length >= 4) {
        this.shell.audio.combo(Math.min(7, Math.floor(openedCells.length / 3)));
      } else {
        this.shell.audio.pop(560 + startCell.adjacent * 55);
      }

      // Spawn icy shards across revealed region (capped for smooth performance)
      const step = Math.max(1, Math.floor(openedCells.length / 8));
      for (let i = 0; i < openedCells.length; i += step) {
        const cell = openedCells[i];
        this._burstFromTile(cell.r, cell.c, openedCells.length > 6 ? 5 : 8, ['#38bdf8', '#6ee7b7', '#e0f2fe']);
      }
    }

    this._syncHud();

    // Check Victory
    const diff = this.getDiff();
    const totalSafe = diff.rows * diff.cols - diff.mines;
    if (this.revealedSafe >= totalSafe) {
      this._triggerWin({ silent, dryRun });
    }

    return openedCells.length;
  }

  calculateVictoryScore() {
    const diff = this.getDiff();
    const speedBonus = Math.max(150, Math.round((diff.parSec - this.elapsedSec) * diff.speedRate));
    return diff.baseScore + speedBonus;
  }

  _triggerWin({ silent = false, dryRun = false } = {}) {
    this.status = 'won';
    const diff = this.getDiff();

    // Auto-flag all remaining mines with aurora shimmer
    for (let r = 0; r < diff.rows; r += 1) {
      for (let c = 0; c < diff.cols; c += 1) {
        const cell = this.grid[r][c];
        if (cell.mine) {
          if (!cell.flagged) {
            cell.flagged = true;
            this.flagsPlaced += 1;
          }
          this._syncTileEl(r, c);
          this.tileEls[r][c].classList.add('mine-safe');
        }
      }
    }

    this.lastScore = this.calculateVictoryScore();
    this._syncHud();

    if (!silent) {
      this.shell.audio.win();
      // Aurora victory burst across center of board
      const rect = this.gridEl.getBoundingClientRect();
      for (let i = 0; i < 42; i += 1) {
        this._spawnParticle(
          rect.left + Math.random() * rect.width,
          rect.top + Math.random() * rect.height,
          ['#6ee7b7', '#38bdf8', '#ffffff', '#fbbf24'][i % 4],
          1.4,
        );
      }
    }

    if (!dryRun) {
      this.shell.recordResult({
        score: this.lastScore,
        extra: `${diff.name} · ${formatClock(this.elapsedSec)}`,
        stage: this.diffIndex + 1,
        cleared: true,
        tag: `${diff.name.toUpperCase()} CLEARED`,
        heading: 'Glacial Victory! ❄️',
        summary: `Cleared ${diff.cols}×${diff.rows} (${diff.mines} mines) in ${formatClock(this.elapsedSec)} · Speedrun Score ${this.lastScore.toLocaleString()}`,
      });
    }
  }

  _triggerLoss({ silent = false, dryRun = false } = {}) {
    this.status = 'lost';
    const diff = this.getDiff();

    for (let r = 0; r < diff.rows; r += 1) {
      for (let c = 0; c < diff.cols; c += 1) {
        const cell = this.grid[r][c];
        if (cell.mine || cell.flagged) {
          this._syncTileEl(r, c);
        }
      }
    }

    const totalSafe = diff.rows * diff.cols - diff.mines;
    const pct = Math.round((this.revealedSafe / totalSafe) * 100);
    this.lastScore = this.revealedSafe * 12;
    this._syncHud();

    if (!silent) {
      this.shell.audio.fail();
      for (let r = 0; r < diff.rows; r += 1) {
        for (let c = 0; c < diff.cols; c += 1) {
          if (this.grid[r][c].exploded) {
            this._burstFromTile(r, c, 24, ['#fb7185', '#f43f5e', '#fde047', '#ffffff']);
          }
        }
      }
    }

    if (!dryRun) {
      this.shell.recordResult({
        score: this.lastScore,
        extra: `${diff.name} · ${pct}%`,
        stage: this.diffIndex + 1,
        cleared: false,
        tag: 'ICE FRACTURED',
        heading: 'Cryo-Mine Detonated!',
        summary: `Explored ${pct}% of ${diff.name} (${this.revealedSafe}/${totalSafe} safe tiles) in ${formatClock(this.elapsedSec)}. Try again!`,
      });
    }
  }

  _syncTileEl(r, c, animate = false) {
    const cell = this.grid[r][c];
    const el = this.tileEls[r]?.[c];
    if (!el) return;

    el.className = 'fs-tile';
    el.innerHTML = '';

    if (cell.revealed) {
      el.classList.add('revealed');
      if (animate) el.classList.add('just-opened');
      if (cell.mine) {
        el.classList.add('mine-hit');
        el.textContent = '✸';
      } else if (cell.adjacent > 0) {
        el.classList.add(`n${cell.adjacent}`, 'chordable');
        el.textContent = String(cell.adjacent);
      }
      return;
    }

    if (this.status === 'lost') {
      if (cell.mine && !cell.flagged) {
        el.classList.add('mine-show');
        el.textContent = '❄';
        el.style.color = '#fb7185';
        return;
      }
      if (!cell.mine && cell.flagged) {
        el.classList.add('wrong-flag');
        el.textContent = '✕';
        return;
      }
    }

    el.style.color = '';
    if (cell.flagged) {
      el.classList.add('flagged');
      el.innerHTML = '<span class="fs-flag-icon">🚩</span>';
    }
  }

  _syncHud() {
    const diff = this.getDiff();
    const totalSafe = diff.rows * diff.cols - diff.mines;
    const pct = totalSafe > 0 ? Math.round((this.revealedSafe / totalSafe) * 100) : 0;
    const best = Math.max(this.shell.getSave().bestScore, this.lastScore);

    this.shell.setHud('mines', Math.max(0, diff.mines - this.flagsPlaced));
    this.shell.setHud('time', formatClock(this.elapsedSec));
    this.shell.setHud('clear', `${pct}%`);
    this.shell.setHud('best', best.toLocaleString());
  }

  _burstFromTile(r, c, count, colors) {
    const el = this.tileEls[r]?.[c];
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    for (let i = 0; i < count; i += 1) {
      this._spawnParticle(cx, cy, colors[i % colors.length], 1);
    }
  }

  _spawnParticle(x, y, color, power = 1) {
    const ang = Math.random() * Math.PI * 2;
    const spd = (45 + Math.random() * 145) * power;
    this.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 30,
      size: 2.2 + Math.random() * 3.4,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
      color,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 9,
    });
  }

  _update(dt) {
    this.bgTime += dt;
    if (this.status === 'playing') {
      const prevSec = Math.floor(this.elapsedSec);
      this.elapsedSec += dt;
      if (Math.floor(this.elapsedSec) !== prevSec) {
        this.shell.setHud('time', formatClock(this.elapsedSec));
      }
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    for (const sf of this.snowflakes) {
      sf.y += sf.vy * dt;
      sf.x += Math.sin(this.bgTime * 0.8 + sf.drift) * 14 * dt;
      if (sf.y > h + 8) {
        sf.y = -8;
        sf.x = Math.random() * w;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.rot += p.vrot * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  _drawCanvases() {
    const w = window.innerWidth;
    const h = window.innerHeight;

    // 1. Ambient Arctic Aurora & Snowflakes
    const bctx = this.bgCtx;
    bctx.clearRect(0, 0, w, h);

    // Soft aurora ribbons
    const aur = bctx.createLinearGradient(0, 0, w, h * 0.55);
    aur.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
    aur.addColorStop(0.5, 'rgba(110, 231, 183, 0.11)');
    aur.addColorStop(1, 'rgba(56, 189, 248, 0.03)');
    bctx.fillStyle = aur;
    bctx.beginPath();
    bctx.moveTo(0, h * 0.25);
    for (let x = 0; x <= w; x += 60) {
      const y = h * 0.18 + Math.sin(x * 0.006 + this.bgTime * 0.55) * 42 + Math.cos(x * 0.011 - this.bgTime * 0.35) * 20;
      bctx.lineTo(x, y);
    }
    bctx.lineTo(w, 0);
    bctx.lineTo(0, 0);
    bctx.closePath();
    bctx.fill();

    for (const sf of this.snowflakes) {
      bctx.fillStyle = `rgba(224, 242, 254, ${sf.alpha})`;
      bctx.beginPath();
      bctx.arc(sf.x, sf.y, sf.r, 0, Math.PI * 2);
      bctx.fill();
    }

    // 2. Icy Crystal Shards FX Overlay
    const fctx = this.fxCtx;
    fctx.clearRect(0, 0, w, h);
    for (const p of this.particles) {
      fctx.save();
      fctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      fctx.translate(p.x, p.y);
      fctx.rotate(p.rot);
      fctx.fillStyle = p.color;
      fctx.shadowColor = p.color;
      fctx.shadowBlur = 8;
      // Diamond ice shard
      fctx.beginPath();
      fctx.moveTo(0, -p.size * 1.3);
      fctx.lineTo(p.size * 0.85, 0);
      fctx.lineTo(0, p.size * 1.3);
      fctx.lineTo(-p.size * 0.85, 0);
      fctx.closePath();
      fctx.fill();
      fctx.restore();
    }
  }

  _frame(ts) {
    const dt = Math.min(0.05, (ts - this._lastTs) / 1000);
    this._lastTs = ts;
    this._update(dt);
    this._drawCanvases();
    this._raf = requestAnimationFrame((next) => this._frame(next));
  }

  startDemoForCover() {
    this.shell.showGame();
    this.shell.hideToast();
    this.setFlagMode(false);
    this.newBoard(1, { silent: true }); // 12x12 Tundra · 22 mines
    this.status = 'demo';

    // Curated 22-mine layout framed around a generous central cleared cavern
    const mineCoords = [
      [0, 2], [0, 8], [0, 11],
      [1, 4], [1, 9],
      [2, 1], [2, 5], [2, 10],
      [3, 2], [3, 8],
      [4, 1], [4, 9],
      [5, 0], [5, 11],
      [6, 2], [6, 9],
      [7, 1], [7, 10],
      [8, 3], [8, 8],
      [9, 5], [10, 2],
    ];
    for (const [r, c] of mineCoords) {
      this.grid[r][c].mine = true;
    }
    this._computeAdjacency();
    this.boardReady = true;

    // Reveal central cavern & surrounding pockets showing rich color-coded numbers 1-3
    this.status = 'playing';
    const revealCoords = [
      [5, 5], [1, 6], [2, 6], [2, 7], [2, 8], [3, 9],
      [4, 2], [5, 2], [5, 9], [5, 10], [7, 2], [7, 8],
      [8, 4], [8, 5], [8, 6], [9, 6], [9, 7], [10, 7], [10, 8],
    ];
    for (const [r, c] of revealCoords) {
      this.revealCell(r, c, { silent: true, dryRun: true });
    }

    // Plant 11 glowing coral flags on genuine frontier mines
    const flagCoords = [
      [1, 4], [2, 5], [3, 2], [3, 8], [4, 1], [4, 9],
      [6, 2], [6, 9], [8, 3], [8, 8], [9, 5],
    ];
    for (const [r, c] of flagCoords) {
      if (!this.grid[r][c].revealed) {
        this.toggleFlag(r, c, { silent: true });
      }
    }

    this.status = 'demo';
    this.elapsedSec = 42;
    this._updateTileSize();
    this._syncHud();

    // Subtle icy sparkle burst along newly cleared border
    this._burstFromTile(5, 6, 12, ['#38bdf8', '#6ee7b7', '#ffffff']);
  }

  runSelfTests() {
    const checks = [];
    const assert = (name, cond, detail = '') => {
      checks.push({ name, ok: Boolean(cond), detail });
      if (!cond) throw new Error(`Frost Sweeper self-test failed: ${name} (${detail})`);
    };

    try {
      // 1. First reveal is always safe (0 adjacent mines) & flood-fill opens empty region
      this.newBoard(0, { silent: true }); // Glacier 9x9 · 10 mines
      const opened = this.revealCell(4, 4, { silent: true, dryRun: true });
      const firstCell = this.grid[4][4];
      assert(
        'first_click_always_safe_zero',
        !firstCell.mine && firstCell.adjacent === 0 && firstCell.revealed,
        `mine=${firstCell.mine}, adj=${firstCell.adjacent}`,
      );
      assert(
        'flood_fill_opens_region',
        opened >= 9 && this.revealedSafe === opened,
        `opened=${opened}, revealedSafe=${this.revealedSafe}`,
      );

      // 2. Flag toggle marks/unmarks unrevealed cells accurately
      let targetCell = null;
      for (const row of this.grid) {
        for (const cell of row) {
          if (!cell.revealed) {
            targetCell = cell;
            break;
          }
        }
        if (targetCell) break;
      }
      assert('unrevealed_cell_available_for_flag', Boolean(targetCell), 'none found');
      const flaggedOn = this.toggleFlag(targetCell.r, targetCell.c, { silent: true });
      assert(
        'flag_marks_cell',
        flaggedOn === true && targetCell.flagged === true && this.flagsPlaced === 1,
        `flagsPlaced=${this.flagsPlaced}`,
      );
      const flaggedOff = this.toggleFlag(targetCell.r, targetCell.c, { silent: true });
      assert(
        'flag_unmarks_cell',
        flaggedOff === false && targetCell.flagged === false && this.flagsPlaced === 0,
        `flagsPlaced=${this.flagsPlaced}`,
      );

      // 3. Revealing all safe cells triggers victory & computes speedrun score
      for (const row of this.grid) {
        for (const cell of row) {
          if (!cell.mine && !cell.revealed) {
            this.revealCell(cell.r, cell.c, { silent: true, dryRun: true });
          }
        }
      }
      assert(
        'revealing_all_safe_triggers_victory',
        this.status === 'won' && this.lastScore >= DIFFICULTIES[0].baseScore,
        `status=${this.status}, score=${this.lastScore}`,
      );
    } finally {
      // 4. Restore title screen cleanly
      this.setFlagMode(false);
      this.newBoard(1, { silent: true });
      this.status = 'idle';
      this.shell.hideToast();
      this.shell.showTitle();
    }

    return { ok: true, id: GAME_ID, passed: checks.length, total: checks.length, checks };
  }
}

const app = new FrostSweeperApp();

window.__casualGame = {
  id: GAME_ID,
  runSelfTests: () => app.runSelfTests(),
  startDemoForCover: () => app.startDemoForCover(),
};
