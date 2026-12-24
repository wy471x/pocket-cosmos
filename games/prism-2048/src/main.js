/**
 * Prism 2048 — Glassmorphic Neon Sliding Tile Puzzle
 * Pocket Cosmos Casual Arcade
 */

import { createCasualShell } from '../../../shared/casual-shell.js';

const GRID_SIZE = 4;
const MAX_UNDO_CHARGES = 3;

const TILE_SPARK_COLORS = {
  2: '#7dd3fc',
  4: '#38bdf8',
  8: '#2dd4bf',
  16: '#34d399',
  32: '#818cf8',
  64: '#c084fc',
  128: '#f472b6',
  256: '#fb923c',
  512: '#fde047',
  1024: '#67e8f9',
  2048: '#fef08a',
  4096: '#f43f5e',
};

// ================= AMBIENT PRISM BACKGROUND =================
const bgCanvas = document.getElementById('bg-canvas');
const bgCtx = bgCanvas.getContext('2d');
const bgShards = Array.from({ length: 24 }, (_, i) => ({
  x: Math.random(),
  y: Math.random(),
  size: 16 + Math.random() * 44,
  rot: Math.random() * Math.PI * 2,
  vRot: (Math.random() - 0.5) * 0.25,
  vx: (Math.random() - 0.5) * 0.012,
  vy: -0.006 - Math.random() * 0.012,
  hue: i % 2 === 0 ? 'rgba(168, 85, 247, 0.11)' : 'rgba(56, 189, 248, 0.11)',
  stroke: i % 2 === 0 ? 'rgba(216, 180, 254, 0.18)' : 'rgba(125, 211, 252, 0.18)',
}));

function resizeBg() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  bgCanvas.width = Math.floor(window.innerWidth * dpr);
  bgCanvas.height = Math.floor(window.innerHeight * dpr);
  bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resizeBg();
window.addEventListener('resize', resizeBg);

// ================= GAME STATE =================
let nextTileId = 1;
let grid = createEmptyGrid();
let score = 0;
let moves = 0;
let bestTile = 2;
let undoCharges = MAX_UNDO_CHARGES;
let undoStack = [];
let won2048 = false;
let isGameOver = false;
let isPlaying = false;

// Visual FX state (particles & floating score popups on the board FX canvas)
const fxParticles = [];
const fxPopups = [];

function createEmptyGrid() {
  return Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
}

function makeTile(value, r, c) {
  return {
    id: nextTileId++,
    value,
    r,
    c,
    justSpawned: false,
    justMerged: false,
  };
}

function cloneGridValues(g) {
  return g.map((row) => row.map((cell) => (cell ? cell.value : 0)));
}

function loadGridFromValues(mat) {
  grid = createEmptyGrid();
  let maxV = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const v = mat[r]?.[c] || 0;
      if (v > 0) {
        grid[r][c] = makeTile(v, r, c);
        if (v > maxV) maxV = v;
      }
    }
  }
  bestTile = maxV || 2;
}

function getEmptyCells() {
  const cells = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (!grid[r][c]) cells.push({ r, c });
    }
  }
  return cells;
}

function spawnRandomTile(forcedVal = null) {
  const empty = getEmptyCells();
  if (!empty.length) return null;
  const pick = empty[Math.floor(Math.random() * empty.length)];
  const val = forcedVal ?? (Math.random() < 0.9 ? 2 : 4);
  const t = makeTile(val, pick.r, pick.c);
  t.justSpawned = true;
  grid[pick.r][pick.c] = t;
  if (val > bestTile) bestTile = val;
  return t;
}

function hasValidMoves() {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const cur = grid[r][c];
      if (!cur) return true;
      if (r + 1 < GRID_SIZE && grid[r + 1][c] && grid[r + 1][c].value === cur.value) return true;
      if (c + 1 < GRID_SIZE && grid[r][c + 1] && grid[r][c + 1].value === cur.value) return true;
    }
  }
  return false;
}

function countTiles() {
  let n = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c]) n++;
    }
  }
  return n;
}

// ================= CASUAL SHELL INIT =================
const shell = createCasualShell({
  gameId: 'prism-2048',
  title: 'Prism 2048',
  icon: '💎',
  kicker: 'POCKET COSMOS PUZZLE',
  description: 'Slide luminous glassmorphic prisms across a 4×4 neon matrix. Fuse matching powers of two to forge the radiant 2048 prism — and push beyond in Endless Mode.',
  ctaLabel: 'PLAY PRISM ➜',
  guides: [
    { title: '⌨️ Slide & Merge', text: 'Use Arrow keys, WASD, or swipe anywhere on the prism board.' },
    { title: '↩️ 3× Prism Undo', text: 'Rewind a tricky slide with 3 Undo charges (or press Z) per run.' },
    { title: '✨ Radiant Halos', text: 'Forge 512, 1024, and 2048 tiles to ignite neon prism halos & chimes.' },
    { title: '♾️ Endless Mode', text: 'Reach 2048 for a celebration bonus and keep chasing 4096+!' },
  ],
  hudPills: [
    { id: 'score', label: 'SCORE', value: '0' },
    { id: 'best', label: 'BEST', value: '0' },
    { id: 'top', label: 'TOP TILE', value: '2' },
    { id: 'moves', label: 'MOVES', value: '0' },
  ],
  saveKey: 'pc_prism_2048_v1',
  defaultName: 'Prism Pilot',
  extraColLabel: 'Top Tile',
  getEntryStats: (s) => `BEST SCORE ${s.bestScore.toLocaleString()} · RUNS ${s.plays}`,
  onStart: () => startNewGame(),
  onRestart: () => startNewGame(),
  onHome: () => {
    isPlaying = false;
  },
});

// Add Undo (3 charges) button into HUD actions
const undoBtn = document.createElement('button');
undoBtn.className = 'pc-btn prism-undo-btn';
undoBtn.id = 'prism-btn-undo';
undoBtn.type = 'button';
undoBtn.textContent = `↩ Undo (${MAX_UNDO_CHARGES})`;
undoBtn.addEventListener('click', () => performUndo());
shell.hudActions.prepend(undoBtn);

// Build Stage DOM
shell.stage.innerHTML = `
  <div class="prism-wrap">
    <div class="prism-board-frame" id="prism-board">
      <div class="prism-board-inner" id="prism-board-inner">
        <div class="prism-grid-bg">
          ${Array.from({ length: 16 }, () => '<div class="prism-slot"></div>').join('')}
        </div>
        <div class="prism-tile-layer" id="prism-tile-layer"></div>
        <canvas class="prism-fx-canvas" id="prism-fx-canvas"></canvas>
      </div>
    </div>
    <div class="prism-footer-hint">
      <span>Arrows / WASD / Swipe to merge</span>
      <span>·</span>
      <span>Z to Undo</span>
      <span class="endless-badge" id="prism-endless-badge">· ♾️ ENDLESS MODE</span>
    </div>
  </div>
`;

const boardFrame = document.getElementById('prism-board');
const boardInner = document.getElementById('prism-board-inner');
const tileLayer = document.getElementById('prism-tile-layer');
const fxCanvas = document.getElementById('prism-fx-canvas');
const fxCtx = fxCanvas.getContext('2d');
const endlessBadge = document.getElementById('prism-endless-badge');

function resizeFxCanvas() {
  const rect = fxCanvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  fxCanvas.width = Math.round(rect.width * dpr);
  fxCanvas.height = Math.round(rect.height * dpr);
  fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeFxCanvas);

function updateHud() {
  const savedBest = shell.getSave().bestScore || 0;
  shell.setHud('score', score.toLocaleString());
  shell.setHud('best', Math.max(score, savedBest).toLocaleString());
  shell.setHud('top', bestTile);
  shell.setHud('moves', moves);
  undoBtn.textContent = `↩ Undo (${undoCharges})`;
  undoBtn.disabled = undoCharges <= 0 || undoStack.length === 0 || isGameOver;
  endlessBadge.classList.toggle('active', won2048);
}

// ================= TILE DOM RENDERER =================
const tileNodes = new Map();

function tileClassForValue(val) {
  return val >= 4096 ? 'tile-v4096' : `tile-v${val}`;
}

function createTileNode(tile) {
  const el = document.createElement('div');
  el.className = `prism-tile ${tileClassForValue(tile.value)}`;
  el.style.setProperty('--r', tile.r);
  el.style.setProperty('--c', tile.c);
  el.innerHTML = `<div class="prism-tile-face"><span class="prism-tile-val">${tile.value}</span></div>`;
  return el;
}

function renderBoard({ ghosts = [], instant = false } = {}) {
  const activeIds = new Set();

  // First, update any ghost tiles that are sliding into a merge destination
  ghosts.forEach((g) => {
    let el = tileNodes.get(g.id);
    if (!el) {
      el = createTileNode(g);
      tileLayer.appendChild(el);
    }
    tileNodes.delete(g.id);
    el.classList.add('is-ghost');
    el.style.setProperty('--r', g.toR);
    el.style.setProperty('--c', g.toC);
    setTimeout(() => el.remove(), 125);
  });

  // Update or create live tiles
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const tile = grid[r][c];
      if (!tile) continue;
      activeIds.add(tile.id);
      let el = tileNodes.get(tile.id);
      if (!el) {
        el = createTileNode(tile);
        if (!instant) {
          if (tile.justSpawned) el.classList.add('anim-spawn');
          else if (tile.justMerged) el.classList.add('anim-merge', 'is-merged');
        }
        tileLayer.appendChild(el);
        tileNodes.set(tile.id, el);
      } else {
        el.style.setProperty('--r', tile.r);
        el.style.setProperty('--c', tile.c);
        el.classList.remove('anim-spawn', 'anim-merge', 'is-merged');
      }
      tile.justSpawned = false;
      tile.justMerged = false;
    }
  }

  // Remove stale tiles
  for (const [id, el] of tileNodes.entries()) {
    if (!activeIds.has(id)) {
      el.remove();
      tileNodes.delete(id);
    }
  }

  updateHud();
}

function clearAllTileNodes() {
  tileLayer.innerHTML = '';
  tileNodes.clear();
}

// ================= FX PARTICLES =================
function cellToFxCenter(r, c) {
  const rect = boardInner.getBoundingClientRect();
  const pad = 32; // fxCanvas inset -32px
  const w = rect.width || 444;
  const h = rect.height || 444;
  const gap = w < 380 ? 8 : 11;
  const cellW = (w - 3 * gap) / 4;
  const cellH = (h - 3 * gap) / 4;
  return {
    x: pad + c * (cellW + gap) + cellW / 2,
    y: pad + r * (cellH + gap) + cellH / 2,
  };
}

function spawnMergeBurst(r, c, value) {
  const pt = cellToFxCenter(r, c);
  const color = TILE_SPARK_COLORS[Math.min(value, 4096)] || '#c084fc';
  const count = value >= 512 ? 22 : value >= 64 ? 14 : 9;
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const spd = 65 + Math.random() * (value >= 512 ? 150 : 95);
    fxParticles.push({
      x: pt.x,
      y: pt.y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: 2.5 + Math.random() * (value >= 512 ? 4.5 : 3),
      color,
      life: 1,
      decay: 1.5 + Math.random() * 0.9,
      shape: i % 3 === 0 ? 'diamond' : 'circle',
    });
  }
  fxPopups.push({
    x: pt.x,
    y: pt.y - 6,
    vy: -48,
    text: `+${value}`,
    color: value >= 512 ? '#fef08a' : '#e0f2fe',
    life: 1,
    scale: value >= 512 ? 1.2 : 1,
  });
}

function spawnCelebrationConfetti() {
  const rect = fxCanvas.getBoundingClientRect();
  const cx = (rect.width || 508) / 2;
  const cy = (rect.height || 508) / 2;
  const palette = ['#fef08a', '#38bdf8', '#a855f7', '#f472b6', '#2dd4bf'];
  for (let i = 0; i < 48; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 90 + Math.random() * 210;
    fxParticles.push({
      x: cx,
      y: cy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 40,
      size: 4 + Math.random() * 4.5,
      color: palette[i % palette.length],
      life: 1.35,
      decay: 0.95 + Math.random() * 0.4,
      shape: 'diamond',
    });
  }
}

// ================= CORE SLIDE & MERGE ENGINE =================
function slide(dir, { silent = false, skipSpawn = false } = {}) {
  if (isGameOver) return false;

  const snapshot = {
    values: cloneGridValues(grid),
    score,
    moves,
    bestTile,
    won2048,
  };

  let moved = false;
  let gained = 0;
  let maxMerged = 0;
  let mergeCount = 0;
  const ghosts = [];
  const mergeEvents = [];

  const getLineCoords = (index) => {
    const coords = [];
    for (let k = 0; k < GRID_SIZE; k++) {
      if (dir === 'left') coords.push({ r: index, c: k });
      else if (dir === 'right') coords.push({ r: index, c: GRID_SIZE - 1 - k });
      else if (dir === 'up') coords.push({ r: k, c: index });
      else if (dir === 'down') coords.push({ r: GRID_SIZE - 1 - k, c: index });
    }
    return coords;
  };

  for (let i = 0; i < GRID_SIZE; i++) {
    const coords = getLineCoords(i);
    const tiles = coords.map(({ r, c }) => grid[r][c]).filter(Boolean);
    const result = [];

    let t = 0;
    while (t < tiles.length) {
      const cur = tiles[t];
      const nxt = tiles[t + 1];
      if (nxt && cur.value === nxt.value) {
        const target = coords[result.length];
        const mergedVal = cur.value * 2;
        ghosts.push(
          { id: cur.id, value: cur.value, r: cur.r, c: cur.c, toR: target.r, toC: target.c },
          { id: nxt.id, value: nxt.value, r: nxt.r, c: nxt.c, toR: target.r, toC: target.c },
        );
        const mergedTile = makeTile(mergedVal, target.r, target.c);
        mergedTile.justMerged = true;
        result.push(mergedTile);
        gained += mergedVal;
        mergeCount++;
        if (mergedVal > maxMerged) maxMerged = mergedVal;
        mergeEvents.push({ r: target.r, c: target.c, value: mergedVal });
        moved = true;
        t += 2;
      } else {
        const target = coords[result.length];
        if (cur.r !== target.r || cur.c !== target.c) moved = true;
        cur.r = target.r;
        cur.c = target.c;
        result.push(cur);
        t += 1;
      }
    }

    for (let k = 0; k < GRID_SIZE; k++) {
      const { r, c } = coords[k];
      grid[r][c] = result[k] || null;
    }
  }

  if (!moved) return false;

  // Save undo snapshot
  undoStack.push(snapshot);
  if (undoStack.length > 10) undoStack.shift();

  score += gained;
  moves += 1;
  if (maxMerged > bestTile) bestTile = maxMerged;

  if (!skipSpawn) spawnRandomTile();

  renderBoard({ ghosts });

  // Juice: particles, chimes, 2048 celebration
  if (!silent) {
    resizeFxCanvas();
    if (mergeEvents.length) {
      mergeEvents.forEach((ev) => spawnMergeBurst(ev.r, ev.c, ev.value));
      const step = Math.max(0, Math.round(Math.log2(maxMerged)) - 2) + Math.min(2, mergeCount - 1);
      shell.audio.combo(step);
    } else {
      shell.audio.pop(360 + Math.random() * 60);
    }

    if (maxMerged >= 2048 && !won2048) {
      won2048 = true;
      updateHud();
      shell.audio.win();
      spawnCelebrationConfetti();
      shell.showToast('💎 2048 PRISM FORGED! Endless Mode Unlocked!');
    }
  }

  // Check Game Over
  if (!hasValidMoves()) {
    isGameOver = true;
    updateHud();
    if (!silent) {
      shell.audio.fail();
      setTimeout(() => {
        if (!isGameOver || !isPlaying) return;
        shell.recordResult({
          score,
          extra: `${bestTile}`,
          stage: Math.max(1, Math.round(Math.log2(Math.max(2, bestTile)))),
          cleared: won2048,
          tag: won2048 ? 'ENDLESS PRISM COMPLETE' : 'MATRIX LOCKED',
          heading: won2048 ? `Radiant ${bestTile} Run!` : 'No Moves Left',
          summary: `Score ${score.toLocaleString()} · Top Tile ${bestTile} · ${moves} Moves`,
        });
      }, 420);
    }
  }

  return true;
}

function performUndo({ silent = false } = {}) {
  if (undoCharges <= 0 || undoStack.length === 0 || isGameOver) return false;
  const prev = undoStack.pop();
  undoCharges -= 1;
  clearAllTileNodes();
  loadGridFromValues(prev.values);
  score = prev.score;
  moves = prev.moves;
  bestTile = prev.bestTile;
  won2048 = prev.won2048;
  renderBoard({ instant: true });
  if (!silent) {
    shell.audio.pop(480);
    shell.showToast(`↩ Rewound slide · ${undoCharges} Undo left`);
  }
  return true;
}

function startNewGame({ silent = false } = {}) {
  clearAllTileNodes();
  grid = createEmptyGrid();
  score = 0;
  moves = 0;
  bestTile = 2;
  undoCharges = MAX_UNDO_CHARGES;
  undoStack = [];
  won2048 = false;
  isGameOver = false;
  isPlaying = true;
  fxParticles.length = 0;
  fxPopups.length = 0;

  spawnRandomTile();
  spawnRandomTile();
  renderBoard();
  requestAnimationFrame(resizeFxCanvas);
  if (!silent) shell.audio.pop(560);
}

// ================= INPUTS (KEYBOARD + TOUCH/MOUSE SWIPE) =================
const KEY_MAP = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
};

window.addEventListener('keydown', (e) => {
  if (!isPlaying || isGameOver || shell.isModalOpen()) return;
  if (e.code === 'KeyZ' || e.code === 'KeyU' || e.code === 'Backspace') {
    e.preventDefault();
    performUndo();
    return;
  }
  const dir = KEY_MAP[e.code];
  if (dir) {
    e.preventDefault();
    slide(dir);
  }
});

let swipeStart = null;
boardFrame.addEventListener('pointerdown', (e) => {
  if (!isPlaying || isGameOver) return;
  swipeStart = { x: e.clientX, y: e.clientY };
});

window.addEventListener('pointerup', (e) => {
  if (!swipeStart || !isPlaying || isGameOver) {
    swipeStart = null;
    return;
  }
  const dx = e.clientX - swipeStart.x;
  const dy = e.clientY - swipeStart.y;
  swipeStart = null;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (Math.max(absX, absY) < 24) return;
  if (absX > absY) slide(dx > 0 ? 'right' : 'left');
  else slide(dy > 0 ? 'down' : 'up');
});

// ================= ANIMATION LOOP (BG + FX) =================
let lastTs = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;

  // Ambient floating glass shards background
  const bw = window.innerWidth;
  const bh = window.innerHeight;
  bgCtx.clearRect(0, 0, bw, bh);
  for (const s of bgShards) {
    s.x = (s.x + s.vx * dt + 1.1) % 1.1;
    s.y = (s.y + s.vy * dt + 1.1) % 1.1;
    s.rot += s.vRot * dt;
    const px = (s.x - 0.05) * bw;
    const py = (s.y - 0.05) * bh;
    bgCtx.save();
    bgCtx.translate(px, py);
    bgCtx.rotate(s.rot);
    bgCtx.beginPath();
    bgCtx.moveTo(0, -s.size * 0.65);
    bgCtx.lineTo(s.size * 0.45, 0);
    bgCtx.lineTo(0, s.size * 0.65);
    bgCtx.lineTo(-s.size * 0.45, 0);
    bgCtx.closePath();
    bgCtx.fillStyle = s.hue;
    bgCtx.fill();
    bgCtx.strokeStyle = s.stroke;
    bgCtx.lineWidth = 1.2;
    bgCtx.stroke();
    bgCtx.restore();
  }

  // Board FX particles & score popups
  if (fxCanvas.width && fxCanvas.height) {
    const fw = fxCanvas.getBoundingClientRect().width;
    const fh = fxCanvas.getBoundingClientRect().height;
    fxCtx.clearRect(0, 0, fw, fh);

    for (let i = fxParticles.length - 1; i >= 0; i--) {
      const p = fxParticles[i];
      p.life -= p.decay * dt;
      if (p.life <= 0) {
        fxParticles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      const alpha = Math.min(1, p.life);
      fxCtx.save();
      fxCtx.globalAlpha = alpha;
      fxCtx.fillStyle = p.color;
      fxCtx.shadowColor = p.color;
      fxCtx.shadowBlur = 10;
      if (p.shape === 'diamond') {
        fxCtx.translate(p.x, p.y);
        fxCtx.rotate(p.life * 3);
        fxCtx.beginPath();
        fxCtx.moveTo(0, -p.size);
        fxCtx.lineTo(p.size * 0.75, 0);
        fxCtx.lineTo(0, p.size);
        fxCtx.lineTo(-p.size * 0.75, 0);
        fxCtx.closePath();
        fxCtx.fill();
      } else {
        fxCtx.beginPath();
        fxCtx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        fxCtx.fill();
      }
      fxCtx.restore();
    }

    for (let i = fxPopups.length - 1; i >= 0; i--) {
      const pop = fxPopups[i];
      pop.life -= 1.35 * dt;
      if (pop.life <= 0) {
        fxPopups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * dt;
      fxCtx.save();
      fxCtx.globalAlpha = Math.min(1, pop.life * 1.3);
      fxCtx.font = `900 ${Math.round(18 * pop.scale)}px "Segoe UI", sans-serif`;
      fxCtx.textAlign = 'center';
      fxCtx.fillStyle = pop.color;
      fxCtx.shadowColor = 'rgba(11, 16, 36, 0.9)';
      fxCtx.shadowBlur = 8;
      fxCtx.fillText(pop.text, pop.x, pop.y);
      fxCtx.restore();
    }
  }

  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

// ================= SELF-TESTS & COVER DEMO API =================
window.__casualGame = {
  id: 'prism-2048',

  runSelfTests() {
    const results = [];
    const assert = (name, cond, detail = '') => {
      results.push({ name, pass: Boolean(cond), detail });
      if (!cond) throw new Error(`Prism 2048 self-test failed: ${name} (${detail})`);
    };

    try {
      shell.showGame();

      // 1. Game starts with 2 tiles
      startNewGame({ silent: true });
      assert('starts-with-2-tiles', countTiles() === 2, `got ${countTiles()}`);

      // 2. Sliding merges identical adjacent tiles & increments score
      clearAllTileNodes();
      loadGridFromValues([
        [2, 2, 0, 0],
        [4, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ]);
      score = 0;
      moves = 0;
      undoCharges = MAX_UNDO_CHARGES;
      undoStack = [];
      isGameOver = false;
      renderBoard({ instant: true });

      const didMove = slide('left', { silent: true, skipSpawn: true });
      assert('slide-merges-adjacent', didMove && grid[0][0]?.value === 4 && !grid[0][1], `row0=${grid[0][0]?.value}`);
      assert('score-increments-on-merge', score === 4 && moves === 1, `score=${score}, moves=${moves}`);

      // 3. Undo restores prior board state
      const didUndo = performUndo({ silent: true });
      assert(
        'undo-restores-prior-state',
        didUndo && grid[0][0]?.value === 2 && grid[0][1]?.value === 2 && score === 0 && undoCharges === MAX_UNDO_CHARGES - 1,
        `r0=[${grid[0][0]?.value},${grid[0][1]?.value}], score=${score}, charges=${undoCharges}`,
      );

      // 4. Game-over detection works on a locked board
      clearAllTileNodes();
      loadGridFromValues([
        [2, 4, 8, 16],
        [32, 64, 128, 256],
        [512, 1024, 2, 64],
        [8, 16, 128, 128],
      ]);
      isGameOver = false;
      renderBoard({ instant: true });
      // Sliding left merges (3,2)+(3,3)->256, leaving only (3,3) empty next to 64 and 256;
      // spawning 2 or 4 in (3,3) deterministically locks the board and sets isGameOver = true.
      slide('left', { silent: true, skipSpawn: false });
      assert('locked-board-has-no-valid-moves', hasValidMoves() === false, 'expected no valid moves');
      assert('game-over-flag-triggered', isGameOver === true, `expected isGameOver=true, got ${isGameOver}`);

      // Restore title screen cleanly
      isPlaying = false;
      isGameOver = false;
      shell.hideToast();
      shell.showTitle();

      return { ok: true, id: 'prism-2048', tests: results };
    } catch (err) {
      isPlaying = false;
      shell.showTitle();
      return { ok: false, id: 'prism-2048', error: String(err.message || err), tests: results };
    }
  },

  startDemoForCover() {
    shell.showGame();
    shell.hideToast();
    clearAllTileNodes();
    loadGridFromValues([
      [1024, 512, 256, 128],
      [64, 32, 16, 8],
      [32, 16, 8, 4],
      [4, 2, 4, 2],
    ]);
    score = 14820;
    moves = 194;
    bestTile = 1024;
    undoCharges = 2;
    undoStack = [{ values: cloneGridValues(grid), score: 14564, moves: 193, bestTile: 1024, won2048: false }];
    won2048 = false;
    isGameOver = false;
    isPlaying = true;
    renderBoard({ instant: true });
    requestAnimationFrame(() => {
      resizeFxCanvas();
      spawnMergeBurst(0, 0, 1024);
      spawnMergeBurst(0, 1, 512);
    });
  },
};
