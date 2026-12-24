import { createCasualShell } from '../../../shared/casual-shell.js';

const GRID = 8;
const LOGICAL_SIZE = 640;
const BOARD_PAD = 16;
const CELL_SIZE = (LOGICAL_SIZE - BOARD_PAD * 2) / GRID;
const STARTING_MOVES = 30;
const MAX_MULTIPLIER = 5;

const GEM_TYPES = [
  { name: 'Ruby', shape: 'hexagon', main: '#f43f5e', dark: '#9f1239', light: '#fda4af', glow: 'rgba(244, 63, 94, 0.75)' },
  { name: 'Sapphire', shape: 'diamond', main: '#38bdf8', dark: '#0369a1', light: '#bae6fd', glow: 'rgba(56, 189, 248, 0.75)' },
  { name: 'Emerald', shape: 'octagon', main: '#10b981', dark: '#065f46', light: '#6ee7b7', glow: 'rgba(16, 185, 129, 0.75)' },
  { name: 'Topaz', shape: 'star', main: '#facc15', dark: '#b45309', light: '#fef08a', glow: 'rgba(250, 204, 21, 0.78)' },
  { name: 'Amethyst', shape: 'triangle', main: '#c084fc', dark: '#6b21a8', light: '#f3e8ff', glow: 'rgba(192, 132, 252, 0.75)' },
  { name: 'Pearl', shape: 'pearl', main: '#e2e8f0', dark: '#64748b', light: '#ffffff', glow: 'rgba(224, 242, 254, 0.8)' },
];

let nextGemId = 1;
function makeGem(type, special = null, row = 0, col = 0) {
  return {
    id: nextGemId++,
    type,
    special, // null | 'stripe-h' | 'stripe-v' | 'rainbow'
    x: col,
    y: row,
    scale: 1,
    alpha: 1,
    sparklePhase: Math.random() * Math.PI * 2,
  };
}

// =========================================================================
// AMBIENT COSMIC BACKGROUND
// =========================================================================
const bgCanvas = document.getElementById('bg-canvas');
const bgCtx = bgCanvas.getContext('2d');
const bgStars = Array.from({ length: 72 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: 0.7 + Math.random() * 2.1,
  speed: 0.008 + Math.random() * 0.018,
  phase: Math.random() * Math.PI * 2,
  tint: ['#38bdf8', '#fde047', '#f472b6', '#c084fc', '#ffffff'][Math.floor(Math.random() * 5)],
}));

function resizeBg() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  bgCanvas.width = Math.floor(window.innerWidth * dpr);
  bgCanvas.height = Math.floor(window.innerHeight * dpr);
  bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resizeBg();
window.addEventListener('resize', resizeBg);

function drawBg(t) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  bgCtx.clearRect(0, 0, w, h);
  for (const s of bgStars) {
    const y = ((s.y - t * s.speed * 0.08) % 1 + 1) % 1;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + s.phase));
    bgCtx.globalAlpha = tw * 0.75;
    bgCtx.fillStyle = s.tint;
    bgCtx.beginPath();
    bgCtx.arc(s.x * w, y * h, s.r, 0, Math.PI * 2);
    bgCtx.fill();
  }
  bgCtx.globalAlpha = 1;
}

// =========================================================================
// SHELL INITIALIZATION
// =========================================================================
const shell = createCasualShell({
  gameId: 'gem-cascade',
  title: 'Gem Cascade',
  icon: '💎',
  kicker: 'COSMIC JEWEL MATCH-3',
  description: 'Swap radiant faceted jewels to ignite cascading combos, forge Striped Line Blasters & Rainbow Stars, and climb the cosmic jewel ranks.',
  ctaLabel: 'START CASCADE ➜',
  saveKey: 'pocket_cosmos_gem_cascade_v1',
  defaultName: 'Jewel Weaver',
  extraColLabel: 'Max Chain',
  guides: [
    { title: '💎 Swap & Match', text: 'Click or drag adjacent gems to align 3+ matching shapes and trigger gravity cascades.' },
    { title: '⚡ 4-Match Blaster', text: 'Match 4 in a line to forge a Striped Line Blaster that vaporizes an entire row or column.' },
    { title: '🌈 5-Match Rainbow', text: 'Match 5 gems to craft a Rainbow Star — swap it with any jewel to clear every gem of that color!' },
    { title: '🔥 Chain Multipliers', text: 'Cascading matches ramp score up to 5× and award bonus moves on 3×+ mega cascades!' },
  ],
  hudPills: [
    { id: 'score', label: 'Score', value: '0' },
    { id: 'moves', label: 'Moves', value: String(STARTING_MOVES) },
    { id: 'combo', label: 'Chain', value: '1×' },
    { id: 'best', label: 'Best', value: '0' },
  ],
  onStart: () => startNewGame(),
  onRestart: () => startNewGame(),
  onHome: () => {
    state.active = false;
    state.demoMode = false;
    shell.hideToast();
  },
  getEntryStats: (save) => `BEST SCORE ${save.bestScore.toLocaleString()} · RUNS ${save.plays}`,
});

// Insert Hint Button into HUD actions
const hintBtn = document.createElement('button');
hintBtn.className = 'pc-btn';
hintBtn.id = 'btn-hint';
hintBtn.type = 'button';
hintBtn.textContent = '💡 Hint';
hintBtn.addEventListener('click', () => triggerHint(true));
shell.hudActions.prepend(hintBtn);

// Build stage canvas
const stageWrap = document.createElement('div');
stageWrap.className = 'gem-stage-wrap';
stageWrap.innerHTML = `
  <div class="gem-board-frame">
    <canvas id="gem-canvas"></canvas>
  </div>
  <div class="gem-legend">
    <span><strong>4-Match</strong> = ⚡ Line Blaster</span>
    <span><strong>5-Match</strong> = 🌈 Rainbow Star</span>
    <span><strong>3×+ Cascade</strong> = +1 Bonus Move</span>
  </div>
`;
shell.stage.appendChild(stageWrap);

const canvas = document.getElementById('gem-canvas');
const ctx = canvas.getContext('2d');

function setupCanvasDpr() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = LOGICAL_SIZE * dpr;
  canvas.height = LOGICAL_SIZE * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
setupCanvasDpr();
window.addEventListener('resize', setupCanvasDpr);

// =========================================================================
// GAME STATE
// =========================================================================
const state = {
  active: false,
  demoMode: false,
  phase: 'idle', // 'idle' | 'swapping' | 'bouncing' | 'clearing' | 'falling' | 'gameover'
  grid: [],
  score: 0,
  moves: STARTING_MOVES,
  chain: 0,
  maxChain: 1,
  selected: null, // { r, c }
  dragStart: null, // { r, c, px, py }
  hintPair: null, // [{ r, c }, { r, c }]
  idleTimer: 0,

  // Animation states
  swapAnim: null, // { a, b, gemA, gemB, progress, duration, revert }
  clearAnim: null, // { cells: [{ r, c, gem }], progress, duration, spawns: [...] }
  fallAnim: null, // { moves: [{ gem, fromY, toY, col }], progress, duration }

  // Juice VFX
  particles: [],
  beams: [], // { type: 'row'|'col'|'bolt', r, c, r2, c2, color, life, maxLife }
  popups: [], // { text, sub, x, y, vy, color, life, maxLife, scale, persist }
  shake: 0,
  time: 0,
};

function updateHud() {
  const best = Math.max(shell.getSave().bestScore, state.score);
  shell.setHud('score', state.score.toLocaleString());
  shell.setHud('moves', state.moves);
  shell.setHud('combo', `${Math.max(1, Math.min(MAX_MULTIPLIER, state.chain || 1))}×`);
  shell.setHud('best', best.toLocaleString());
}

function cellCenter(r, c) {
  return {
    x: BOARD_PAD + (c + 0.5) * CELL_SIZE,
    y: BOARD_PAD + (r + 0.5) * CELL_SIZE,
  };
}

function inBounds(r, c) {
  return r >= 0 && r < GRID && c >= 0 && c < GRID;
}

// =========================================================================
// BOARD GENERATION & MATCH ENGINE
// =========================================================================
function findRuns(grid) {
  const runs = [];
  // Horizontal runs
  for (let r = 0; r < GRID; r++) {
    let c = 0;
    while (c < GRID) {
      const g = grid[r][c];
      if (!g || g.special === 'rainbow') {
        c++;
        continue;
      }
      let end = c + 1;
      while (end < GRID && grid[r][end] && grid[r][end].special !== 'rainbow' && grid[r][end].type === g.type) {
        end++;
      }
      const len = end - c;
      if (len >= 3) {
        const cells = [];
        for (let k = c; k < end; k++) cells.push({ r, c: k });
        runs.push({ dir: 'h', type: g.type, len, cells });
      }
      c = end;
    }
  }
  // Vertical runs
  for (let c = 0; c < GRID; c++) {
    let r = 0;
    while (r < GRID) {
      const g = grid[r][c];
      if (!g || g.special === 'rainbow') {
        r++;
        continue;
      }
      let end = r + 1;
      while (end < GRID && grid[end][c] && grid[end][c].special !== 'rainbow' && grid[end][c].type === g.type) {
        end++;
      }
      const len = end - r;
      if (len >= 3) {
        const cells = [];
        for (let k = r; k < end; k++) cells.push({ r: k, c });
        runs.push({ dir: 'v', type: g.type, len, cells });
      }
      r = end;
    }
  }
  return runs;
}

function createFreshBoard() {
  for (let attempt = 0; attempt < 60; attempt++) {
    const grid = Array.from({ length: GRID }, () => Array(GRID).fill(null));
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        const forbidden = new Set();
        if (c >= 2 && grid[r][c - 1].type === grid[r][c - 2].type) forbidden.add(grid[r][c - 1].type);
        if (r >= 2 && grid[r - 1][c].type === grid[r - 2][c].type) forbidden.add(grid[r - 1][c].type);
        const choices = [];
        for (let t = 0; t < GEM_TYPES.length; t++) {
          if (!forbidden.has(t)) choices.push(t);
        }
        const pick = choices[Math.floor(Math.random() * choices.length)];
        grid[r][c] = makeGem(pick, null, r, c);
      }
    }
    if (findRuns(grid).length === 0 && findValidMove(grid)) {
      return grid;
    }
  }
  // Guaranteed fallback pattern with a valid move
  const grid = Array.from({ length: GRID }, (_, r) =>
    Array.from({ length: GRID }, (_, c) => makeGem((r * 2 + c) % GEM_TYPES.length, null, r, c))
  );
  // Inject one valid swap near center without starting match
  grid[3][2] = makeGem(0, null, 3, 2);
  grid[3][3] = makeGem(0, null, 3, 3);
  grid[3][4] = makeGem(1, null, 3, 4);
  grid[2][4] = makeGem(0, null, 2, 4);
  return grid;
}

function isSpecialSwapValid(gA, gB) {
  if (!gA || !gB) return false;
  if (gA.special === 'rainbow' || gB.special === 'rainbow') return true;
  if (gA.special && gB.special) return true;
  return false;
}

function findValidMove(grid) {
  const dirs = [[0, 1], [1, 0]];
  for (let r = 0; r < GRID; r++) {
    for (let c = 0; c < GRID; c++) {
      const a = grid[r][c];
      if (!a) continue;
      for (const [dr, dc] of dirs) {
        const r2 = r + dr;
        const c2 = c + dc;
        if (!inBounds(r2, c2)) continue;
        const b = grid[r2][c2];
        if (!b) continue;
        if (isSpecialSwapValid(a, b)) {
          return [{ r, c }, { r: r2, c: c2 }];
        }
        if (a.type === b.type) continue;
        grid[r][c] = b;
        grid[r2][c2] = a;
        const matched = findRuns(grid).length > 0;
        grid[r][c] = a;
        grid[r2][c2] = b;
        if (matched) return [{ r, c }, { r: r2, c: c2 }];
      }
    }
  }
  return null;
}

function reshuffleBoard() {
  const specials = [];
  for (let r = 0; r < GRID; r++) {
    for (let c = 0; c < GRID; c++) {
      if (state.grid[r][c]?.special) {
        specials.push({ r, c, type: state.grid[r][c].type, special: state.grid[r][c].special });
      }
    }
  }
  state.grid = createFreshBoard();
  for (const s of specials) {
    state.grid[s.r][s.c] = makeGem(s.type, s.special, s.r, s.c);
  }
  // Ensure no accidental starting matches after restoring specials
  if (findRuns(state.grid).length > 0) {
    state.grid = createFreshBoard();
  }
  shell.showToast('✨ Board Reshuffled!');
  shell.audio.pop(660);
}

// =========================================================================
// VFX HELPERS
// =========================================================================
function spawnBurst(r, c, color, count = 14) {
  const { x, y } = cellCenter(r, c);
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const spd = 65 + Math.random() * 190;
    state.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 20,
      size: 2.5 + Math.random() * 4.5,
      color,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
      star: Math.random() > 0.45,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 8,
    });
  }
}

function spawnBeam(type, r, c, color, r2 = r, c2 = c) {
  state.beams.push({
    type, // 'row' | 'col' | 'bolt'
    r,
    c,
    r2,
    c2,
    color,
    life: 0.42,
    maxLife: 0.42,
  });
}

function spawnPopup(text, x, y, color = '#fde047', sub = '', scale = 1, persist = false) {
  state.popups.push({
    text,
    sub,
    x: Math.max(105, Math.min(LOGICAL_SIZE - 105, x)),
    y: Math.max(60, Math.min(LOGICAL_SIZE - 50, y)),
    vy: persist ? 0 : -46,
    color,
    life: persist ? 999 : 1.15,
    maxLife: persist ? 999 : 1.15,
    scale,
    persist,
  });
}

// =========================================================================
// RESOLUTION & SPECIAL BLAST LOGIC
// =========================================================================
function keyOf(r, c) {
  return `${r},${c}`;
}

function pickMostAbundantColor(grid) {
  const counts = Array(GEM_TYPES.length).fill(0);
  for (let r = 0; r < GRID; r++) {
    for (let c = 0; c < GRID; c++) {
      const g = grid[r][c];
      if (g && g.special !== 'rainbow') counts[g.type]++;
    }
  }
  let bestT = 0;
  for (let t = 1; t < counts.length; t++) {
    if (counts[t] > counts[bestT]) bestT = t;
  }
  return bestT;
}

/**
 * Compute full blast set and new special spawns from matched runs or direct special swap.
 */
function computeResolution({ runs = [], swapCells = null, specialCombo = null }) {
  const toClear = new Map(); // key -> { r, c }
  const spawns = []; // { r, c, type, special }
  const specialQueue = []; // { r, c, special, targetType, color }
  const triggered = new Set();

  const addCell = (r, c) => {
    if (!inBounds(r, c) || !state.grid[r][c]) return;
    const k = keyOf(r, c);
    if (!toClear.has(k)) {
      toClear.set(k, { r, c });
      const g = state.grid[r][c];
      if (g.special && !triggered.has(k)) {
        triggered.add(k);
        specialQueue.push({
          r,
          c,
          special: g.special,
          targetType: g.special === 'rainbow' ? pickMostAbundantColor(state.grid) : g.type,
          color: g.special === 'rainbow' ? '#fde047' : GEM_TYPES[g.type].main,
        });
      }
    }
  };

  // Direct special swaps (Rainbow + Gem, Rainbow + Rainbow, Stripe + Stripe, Rainbow + Stripe)
  if (specialCombo) {
    const { a, b, gemA, gemB } = specialCombo;
    if (gemA.special === 'rainbow' && gemB.special === 'rainbow') {
      // Clear entire board!
      triggered.add(keyOf(a.r, a.c));
      triggered.add(keyOf(b.r, b.c));
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          if (state.grid[r][c]) toClear.set(keyOf(r, c), { r, c });
        }
      }
      spawnBeam('row', a.r, a.c, '#fde047');
      spawnBeam('col', a.r, a.c, '#38bdf8');
      spawnBeam('row', b.r, b.c, '#f43f5e');
      spawnBeam('col', b.r, b.c, '#c084fc');
    } else if (gemA.special === 'rainbow' || gemB.special === 'rainbow') {
      const rbPos = gemA.special === 'rainbow' ? a : b;
      const otherPos = gemA.special === 'rainbow' ? b : a;
      const otherGem = gemA.special === 'rainbow' ? gemB : gemA;
      const targetType = otherGem.type;
      triggered.add(keyOf(rbPos.r, rbPos.c));
      toClear.set(keyOf(rbPos.r, rbPos.c), rbPos);
      addCell(otherPos.r, otherPos.c);
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          const g = state.grid[r][c];
          if (g && g.special !== 'rainbow' && g.type === targetType) {
            spawnBeam('bolt', rbPos.r, rbPos.c, GEM_TYPES[targetType].main, r, c);
            addCell(r, c);
          }
        }
      }
    } else if (gemA.special && gemB.special) {
      // Twin Line Blasters -> Mega Cross Blast!
      triggered.add(keyOf(a.r, a.c));
      triggered.add(keyOf(b.r, b.c));
      toClear.set(keyOf(a.r, a.c), a);
      toClear.set(keyOf(b.r, b.c), b);
      spawnBeam('row', b.r, b.c, GEM_TYPES[gemB.type].main);
      spawnBeam('col', b.r, b.c, GEM_TYPES[gemA.type].main);
      for (let i = 0; i < GRID; i++) {
        addCell(b.r, i);
        addCell(i, b.c);
      }
    }
  }

  // Group overlapping runs of same color so L/T 5+ intersections can award Rainbow Stars cleanly
  const usedRuns = new Set();
  for (let i = 0; i < runs.length; i++) {
    if (usedRuns.has(i)) continue;
    const group = [runs[i]];
    usedRuns.add(i);
    let expanded = true;
    while (expanded) {
      expanded = false;
      const groupKeys = new Set(group.flatMap((rn) => rn.cells.map((p) => keyOf(p.r, p.c))));
      for (let j = 0; j < runs.length; j++) {
        if (usedRuns.has(j) || runs[j].type !== runs[i].type) continue;
        if (runs[j].cells.some((p) => groupKeys.has(keyOf(p.r, p.c)))) {
          group.push(runs[j]);
          usedRuns.add(j);
          expanded = true;
        }
      }
    }

    const uniqueCellsMap = new Map();
    let maxRunLen = 0;
    let primaryDir = 'h';
    for (const rn of group) {
      if (rn.len > maxRunLen) {
        maxRunLen = rn.len;
        primaryDir = rn.dir;
      }
      for (const cell of rn.cells) {
        uniqueCellsMap.set(keyOf(cell.r, cell.c), cell);
      }
    }
    const uniqueCells = [...uniqueCellsMap.values()];

    // Determine special spawn for 4-in-a-row or 5+ match
    let spawnSpecial = null;
    if (maxRunLen >= 5 || uniqueCells.length >= 5) {
      spawnSpecial = 'rainbow';
    } else if (maxRunLen === 4) {
      spawnSpecial = primaryDir === 'h' ? 'stripe-h' : 'stripe-v';
    }

    if (spawnSpecial) {
      let anchor = uniqueCells[Math.floor(uniqueCells.length / 2)];
      if (swapCells) {
        const hit = uniqueCells.find((p) => swapCells.some((s) => s.r === p.r && s.c === p.c));
        if (hit) anchor = hit;
      }
      spawns.push({ r: anchor.r, c: anchor.c, type: runs[i].type, special: spawnSpecial });
    }

    for (const cell of uniqueCells) {
      addCell(cell.r, cell.c);
    }
  }

  // Expand special trigger chain reactions
  while (specialQueue.length > 0) {
    const sp = specialQueue.shift();
    if (sp.special === 'stripe-h') {
      spawnBeam('row', sp.r, sp.c, sp.color);
      for (let c = 0; c < GRID; c++) addCell(sp.r, c);
    } else if (sp.special === 'stripe-v') {
      spawnBeam('col', sp.r, sp.c, sp.color);
      for (let r = 0; r < GRID; r++) addCell(r, sp.c);
    } else if (sp.special === 'rainbow') {
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          const g = state.grid[r][c];
          if (g && g.special !== 'rainbow' && g.type === sp.targetType) {
            spawnBeam('bolt', sp.r, sp.c, GEM_TYPES[sp.targetType].main, r, c);
            addCell(r, c);
          }
        }
      }
    }
  }

  return { clearList: [...toClear.values()], spawns };
}

function beginClear(resolution, silent = false) {
  const { clearList, spawns } = resolution;
  if (clearList.length === 0) {
    finishCascade();
    return;
  }

  state.chain += 1;
  const mult = Math.min(MAX_MULTIPLIER, state.chain);
  state.maxChain = Math.max(state.maxChain, state.chain);

  const basePts = clearList.length * 50 + (clearList.length > 3 ? (clearList.length - 3) * 40 : 0);
  const gained = basePts * mult;
  state.score += gained;

  // Bonus move on 3x+ cascade or huge single blast (8+ gems)
  let bonusMove = 0;
  if (state.chain >= 3 || clearList.length >= 8) {
    bonusMove = state.chain >= 4 ? 2 : 1;
    state.moves += bonusMove;
  }

  // Calculate centroid for floating popup
  let sx = 0;
  let sy = 0;
  const clearingCells = [];
  for (const pos of clearList) {
    const gem = state.grid[pos.r][pos.c];
    if (!gem) continue;
    clearingCells.push({ r: pos.r, c: pos.c, gem });
    const pt = cellCenter(pos.r, pos.c);
    sx += pt.x;
    sy += pt.y;
    const col = gem.special === 'rainbow' ? '#fde047' : GEM_TYPES[gem.type].main;
    spawnBurst(pos.r, pos.c, col, clearList.length >= 6 ? 14 : 9);
  }
  const cx = clearingCells.length ? sx / clearingCells.length : LOGICAL_SIZE / 2;
  const cy = clearingCells.length ? sy / clearingCells.length : LOGICAL_SIZE / 2;

  const label = mult >= 2 ? `+${gained} ${mult}× CASCADE!` : `+${gained}`;
  const sub = bonusMove > 0 ? `+${bonusMove} BONUS MOVE${bonusMove > 1 ? 'S' : ''}!` : (spawns.length ? (spawns[0].special === 'rainbow' ? '🌈 RAINBOW STAR!' : '⚡ LINE BLASTER!') : '');
  spawnPopup(label, cx, cy, mult >= 3 ? '#fde047' : mult === 2 ? '#38bdf8' : '#ffffff', sub, mult >= 3 ? 1.2 : 1.0);

  if (clearList.length >= 5 || mult >= 2) {
    state.shake = Math.min(10, 3 + clearList.length * 0.55 + mult * 1.4);
  }

  if (!silent) {
    shell.audio.combo(state.chain - 1);
    if (spawns.length) shell.audio.pop(860);
  }

  state.clearAnim = {
    cells: clearingCells,
    spawns,
    progress: 0,
    duration: 0.24,
  };
  state.phase = 'clearing';
  updateHud();
}

function applyClearAndBuildFalls() {
  const { cells, spawns } = state.clearAnim;
  for (const item of cells) {
    state.grid[item.r][item.c] = null;
  }
  for (const sp of spawns) {
    const g = makeGem(sp.type, sp.special, sp.r, sp.c);
    g.scale = 0.25;
    state.grid[sp.r][sp.c] = g;
  }

  const moves = [];
  for (let c = 0; c < GRID; c++) {
    let writeR = GRID - 1;
    for (let r = GRID - 1; r >= 0; r--) {
      if (state.grid[r][c]) {
        const g = state.grid[r][c];
        if (writeR !== r) {
          state.grid[writeR][c] = g;
          state.grid[r][c] = null;
          moves.push({ gem: g, fromY: r, toY: writeR, col: c });
        } else {
          g.x = c;
          g.y = r;
        }
        writeR--;
      }
    }
    let spawnOffset = 1;
    for (let r = writeR; r >= 0; r--) {
      const t = Math.floor(Math.random() * GEM_TYPES.length);
      const startY = -spawnOffset;
      const g = makeGem(t, null, startY, c);
      state.grid[r][c] = g;
      moves.push({ gem: g, fromY: startY, toY: r, col: c });
      spawnOffset++;
    }
  }

  state.clearAnim = null;
  if (moves.length > 0) {
    state.fallAnim = { moves, progress: 0, duration: 0.28 };
    state.phase = 'falling';
  } else {
    checkPostFallMatches();
  }
}

function checkPostFallMatches(silent = false) {
  const runs = findRuns(state.grid);
  if (runs.length > 0) {
    const res = computeResolution({ runs });
    beginClear(res, silent);
  } else {
    finishCascade();
  }
}

function finishCascade() {
  state.phase = 'idle';
  state.chain = 0;
  state.hintPair = null;
  state.idleTimer = 0;
  updateHud();

  if (state.moves <= 0) {
    state.phase = 'gameover';
    state.active = false;
    const bestBefore = shell.getSave().bestScore;
    const isRecord = state.score > bestBefore && state.score > 0;
    if (state.score >= 2500 || isRecord) {
      shell.audio.win();
    } else {
      shell.audio.fail();
    }
    shell.recordResult({
      score: state.score,
      extra: `${state.maxChain}× Chain`,
      stage: Math.max(1, Math.floor(state.score / 1500) + 1),
      cleared: state.score >= 3000,
      tag: isRecord ? 'NEW HIGH SCORE' : 'CASCADE COMPLETE',
      heading: isRecord ? 'Brilliant Gem Master!' : 'Out of Moves!',
      summary: `Final Score ${state.score.toLocaleString()} · Peak Cascade ${state.maxChain}×`,
    });
    return;
  }

  if (!findValidMove(state.grid)) {
    reshuffleBoard();
  }
}

// =========================================================================
// PLAYER SWAP & HINT CONTROLS
// =========================================================================
function attemptSwap(a, b) {
  if (state.phase !== 'idle' || !state.active || state.demoMode) return false;
  if (!inBounds(a.r, a.c) || !inBounds(b.r, b.c)) return false;
  if (Math.abs(a.r - b.r) + Math.abs(a.c - b.c) !== 1) return false;

  const gemA = state.grid[a.r][a.c];
  const gemB = state.grid[b.r][b.c];
  if (!gemA || !gemB) return false;

  state.selected = null;
  state.hintPair = null;
  state.idleTimer = 0;

  // Test validity
  let valid = isSpecialSwapValid(gemA, gemB);
  if (!valid) {
    state.grid[a.r][a.c] = gemB;
    state.grid[b.r][b.c] = gemA;
    valid = findRuns(state.grid).length > 0;
    state.grid[a.r][a.c] = gemA;
    state.grid[b.r][b.c] = gemB;
  }

  shell.audio.pop(valid ? 560 : 280);
  state.swapAnim = {
    a,
    b,
    gemA,
    gemB,
    progress: 0,
    duration: 0.16,
    revert: !valid,
    phaseBack: false,
  };
  state.phase = valid ? 'swapping' : 'bouncing';
  return valid;
}

function triggerHint(fromButton = false) {
  if (!state.active || state.demoMode || state.phase !== 'idle') return;
  const pair = findValidMove(state.grid);
  if (pair) {
    state.hintPair = pair;
    if (fromButton) {
      shell.audio.pop(740);
      shell.showToast('💡 Swap the glowing gems!');
    }
  } else {
    reshuffleBoard();
  }
}

function pointerToCell(ev) {
  const rect = canvas.getBoundingClientRect();
  const px = ((ev.clientX - rect.left) / rect.width) * LOGICAL_SIZE;
  const py = ((ev.clientY - rect.top) / rect.height) * LOGICAL_SIZE;
  const c = Math.floor((px - BOARD_PAD) / CELL_SIZE);
  const r = Math.floor((py - BOARD_PAD) / CELL_SIZE);
  return { r, c, px, py };
}

canvas.addEventListener('pointerdown', (ev) => {
  if (!state.active || state.demoMode || state.phase !== 'idle' || shell.isModalOpen()) return;
  shell.audio.unlock();
  const { r, c, px, py } = pointerToCell(ev);
  if (!inBounds(r, c)) return;
  canvas.setPointerCapture?.(ev.pointerId);
  state.dragStart = { r, c, px, py };

  if (state.selected) {
    if (state.selected.r === r && state.selected.c === c) {
      state.selected = null;
    } else if (Math.abs(state.selected.r - r) + Math.abs(state.selected.c - c) === 1) {
      const prev = state.selected;
      state.dragStart = null;
      attemptSwap(prev, { r, c });
    } else {
      state.selected = { r, c };
      shell.audio.pop(440);
    }
  } else {
    state.selected = { r, c };
    shell.audio.pop(440);
  }
});

canvas.addEventListener('pointermove', (ev) => {
  if (!state.dragStart || state.phase !== 'idle' || !state.active || state.demoMode) return;
  const { px, py } = pointerToCell(ev);
  const dx = px - state.dragStart.px;
  const dy = py - state.dragStart.py;
  const thresh = CELL_SIZE * 0.34;
  if (Math.hypot(dx, dy) >= thresh) {
    const start = state.dragStart;
    state.dragStart = null;
    const dr = Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) : 0;
    const dc = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0;
    const target = { r: start.r + dr, c: start.c + dc };
    if (inBounds(target.r, target.c)) {
      attemptSwap({ r: start.r, c: start.c }, target);
    }
  }
});

window.addEventListener('pointerup', () => {
  state.dragStart = null;
});

// =========================================================================
// LIFECYCLE
// =========================================================================
function startNewGame() {
  state.demoMode = false;
  state.active = true;
  state.phase = 'idle';
  state.score = 0;
  state.moves = STARTING_MOVES;
  state.chain = 0;
  state.maxChain = 1;
  state.selected = null;
  state.dragStart = null;
  state.hintPair = null;
  state.idleTimer = 0;
  state.swapAnim = null;
  state.clearAnim = null;
  state.fallAnim = null;
  state.particles = [];
  state.beams = [];
  state.popups = [];
  state.shake = 0;
  state.grid = createFreshBoard();
  updateHud();
  shell.hideToast();
}

// =========================================================================
// RENDERING: FACETED GEMS & VFX
// =========================================================================
function polygonPath(cx, cy, radius, sides, rotOffset = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotOffset + (i * Math.PI * 2) / sides;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function starPath(cx, cy, outerR, innerR, points, rotOffset = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rotOffset + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawSparkleCross(x, y, size, alpha = 0.9, color = '#ffffff') {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x + size * 0.16, y - size * 0.16, x + size, y);
  ctx.quadraticCurveTo(x + size * 0.16, y + size * 0.16, x, y + size);
  ctx.quadraticCurveTo(x - size * 0.16, y + size * 0.16, x - size, y);
  ctx.quadraticCurveTo(x - size * 0.16, y - size * 0.16, x, y - size);
  ctx.fill();
  ctx.restore();
}

function drawRainbowGem(cx, cy, r, t) {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer prismatic halo
  const halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.25);
  halo.addColorStop(0, 'rgba(255,255,255,0.95)');
  halo.addColorStop(0.5, 'rgba(253,224,71,0.55)');
  halo.addColorStop(0.8, 'rgba(56,189,248,0.32)');
  halo.addColorStop(1, 'rgba(192,132,252,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
  ctx.fill();

  // Spinning prismatic star petals
  const colors = ['#f43f5e', '#facc15', '#10b981', '#38bdf8', '#c084fc', '#f472b6', '#22d3ee', '#fde047'];
  const rot = t * 1.3;
  for (let i = 0; i < 8; i++) {
    const a1 = rot + (i * Math.PI * 2) / 8;
    const a2 = rot + ((i + 0.5) * Math.PI * 2) / 8;
    const a3 = rot + ((i + 1) * Math.PI * 2) / 8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a1) * r * 0.56, Math.sin(a1) * r * 0.56);
    ctx.lineTo(Math.cos(a2) * r * 1.04, Math.sin(a2) * r * 1.04);
    ctx.lineTo(Math.cos(a3) * r * 0.56, Math.sin(a3) * r * 0.56);
    ctx.closePath();
    ctx.fillStyle = colors[i];
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // Radiant core diamond
  starPath(0, 0, r * 0.52, r * 0.24, 4, -rot * 1.4);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // Orbiting mini sparkles
  for (let i = 0; i < 3; i++) {
    const oa = t * 2.4 + (i * Math.PI * 2) / 3;
    drawSparkleCross(Math.cos(oa) * r * 0.85, Math.sin(oa) * r * 0.85, 5, 0.9, '#fef08a');
  }
  ctx.restore();
}

function drawGem(gem, cx, cy, size, t) {
  const r = size * 0.41 * gem.scale;
  if (r <= 1) return;

  ctx.save();
  ctx.globalAlpha = gem.alpha;

  if (gem.special === 'rainbow') {
    drawRainbowGem(cx, cy, r, t);
    ctx.restore();
    return;
  }

  const meta = GEM_TYPES[gem.type];

  // Subtle drop shadow + gem glow
  ctx.shadowColor = meta.glow;
  ctx.shadowBlur = gem.special ? 18 : 9;

  // Build radial body gradient
  const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  grad.addColorStop(0, meta.light);
  grad.addColorStop(0.42, meta.main);
  grad.addColorStop(1, meta.dark);

  if (meta.shape === 'hexagon') {
    // Ruby Hexagon
    polygonPath(cx, cy, r * 1.02, 6, -Math.PI / 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(255,255,255,0.62)';
    ctx.stroke();

    ctx.shadowBlur = 0;
    // Inner crown table & facet lines
    polygonPath(cx, cy, r * 0.56, 6, -Math.PI / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.56, cy + Math.sin(a) * r * 0.56);
      ctx.lineTo(cx + Math.cos(a) * r * 1.02, cy + Math.sin(a) * r * 1.02);
      ctx.stroke();
    }
  } else if (meta.shape === 'diamond') {
    // Sapphire Diamond (elongated crystal kite)
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.08);
    ctx.lineTo(cx + r * 0.88, cy);
    ctx.lineTo(cx, cy + r * 1.08);
    ctx.lineTo(cx - r * 0.88, cy);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.stroke();

    ctx.shadowBlur = 0;
    // Upper-left bright facet
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.08);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx - r * 0.88, cy);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fill();

    // Inner diamond table
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.54);
    ctx.lineTo(cx + r * 0.44, cy);
    ctx.lineTo(cx, cy + r * 0.54);
    ctx.lineTo(cx - r * 0.44, cy);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (meta.shape === 'octagon') {
    // Emerald Octagon (step-cut jewel)
    polygonPath(cx, cy, r * 1.02, 8, Math.PI / 8);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.stroke();

    ctx.shadowBlur = 0;
    const tw = r * 0.54;
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.strokeStyle = 'rgba(255,255,255,0.48)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.rect(cx - tw, cy - tw, tw * 2, tw * 2);
    ctx.fill();
    ctx.stroke();

    // Diagonal step corners
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * tw, cy + sy * tw);
      ctx.lineTo(cx + sx * r * 0.82, cy + sy * r * 0.82);
      ctx.stroke();
    }
  } else if (meta.shape === 'star') {
    // Topaz 5-Point Crystal Star
    starPath(cx, cy + r * 0.05, r * 1.12, r * 0.48, 5, -Math.PI / 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.stroke();

    ctx.shadowBlur = 0;
    starPath(cx, cy + r * 0.05, r * 0.55, r * 0.25, 5, -Math.PI / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fill();
  } else if (meta.shape === 'triangle') {
    // Amethyst Trillion Triangle
    const ty = cy + r * 0.14;
    polygonPath(cx, ty, r * 1.14, 3, -Math.PI / 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(255,255,255,0.68)';
    ctx.stroke();

    ctx.shadowBlur = 0;
    // Inner inverted facet
    polygonPath(cx, ty - r * 0.04, r * 0.54, 3, Math.PI / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.26)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else {
    // Pearl Circle (opalescent lunar medallion with crescent luster & filigree ring)
    const pGrad = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.36, r * 0.1, cx, cy, r * 0.96);
    pGrad.addColorStop(0, '#ffffff');
    pGrad.addColorStop(0.38, '#f0f9ff');
    pGrad.addColorStop(0.75, '#cbd5e1');
    pGrad.addColorStop(1, '#64748b');
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.94, 0, Math.PI * 2);
    ctx.fillStyle = pGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
    ctx.stroke();

    ctx.shadowBlur = 0;
    // Iridescent inner ring
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.68, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Glossy pearl crescent
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.28, cy - r * 0.32, r * 0.32, r * 0.16, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.fill();
  }

  // Glossy specular glint on every gem
  const glint = 0.45 + 0.55 * Math.sin(t * 2.6 + gem.sparklePhase);
  drawSparkleCross(cx - r * 0.32, cy - r * 0.32, 4.2 + glint * 2.2, 0.65 + glint * 0.35, '#ffffff');

  // Striped Line Blaster overlay
  if (gem.special === 'stripe-h' || gem.special === 'stripe-v') {
    const pulse = 0.72 + 0.28 * Math.sin(t * 8);
    ctx.save();
    ctx.translate(cx, cy);
    if (gem.special === 'stripe-v') ctx.rotate(Math.PI / 2);

    // Pulsing outer energy ring
    ctx.strokeStyle = `rgba(253, 224, 71, ${0.55 + pulse * 0.4})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.08, 0, Math.PI * 2);
    ctx.stroke();

    // Glowing energy bands
    ctx.shadowColor = '#fde047';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-r * 0.95, -5.5, r * 1.9, 3);
    ctx.fillRect(-r * 0.95, 2.5, r * 1.9, 3);

    // Left/Right directional laser chevrons
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(-r * 1.18, 0);
    ctx.lineTo(-r * 0.82, -6);
    ctx.lineTo(-r * 0.82, 6);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(r * 1.18, 0);
    ctx.lineTo(r * 0.82, -6);
    ctx.lineTo(r * 0.82, 6);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  ctx.restore();
}

function renderBoard() {
  ctx.clearRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }

  // Deep indigo velvet board backdrop
  const bg = ctx.createLinearGradient(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
  bg.addColorStop(0, '#0a0e29');
  bg.addColorStop(0.5, '#141138');
  bg.addColorStop(1, '#1d1342');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  // Subtle checkerboard jewel slots
  for (let r = 0; r < GRID; r++) {
    for (let c = 0; c < GRID; c++) {
      const x = BOARD_PAD + c * CELL_SIZE;
      const y = BOARD_PAD + r * CELL_SIZE;
      const alt = (r + c) % 2 === 0;
      ctx.fillStyle = alt ? 'rgba(56, 189, 248, 0.08)' : 'rgba(255, 255, 255, 0.03)';
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, CELL_SIZE - 4, CELL_SIZE - 4, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // Hint pulse highlight
  if (state.hintPair && state.phase === 'idle') {
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 7);
    for (const pos of state.hintPair) {
      const x = BOARD_PAD + pos.c * CELL_SIZE;
      const y = BOARD_PAD + pos.r * CELL_SIZE;
      ctx.save();
      ctx.strokeStyle = `rgba(253, 224, 71, ${0.55 + pulse * 0.45})`;
      ctx.fillStyle = `rgba(253, 224, 71, ${0.12 + pulse * 0.14})`;
      ctx.lineWidth = 3;
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.roundRect(x + 3, y + 3, CELL_SIZE - 6, CELL_SIZE - 6, 12);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Selected gem glow frame
  if (state.selected && state.phase === 'idle') {
    const { r, c } = state.selected;
    const x = BOARD_PAD + c * CELL_SIZE;
    const y = BOARD_PAD + r * CELL_SIZE;
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.roundRect(x + 3, y + 3, CELL_SIZE - 6, CELL_SIZE - 6, 12);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Clip gems to board inner area so falling top gems emerge cleanly
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(BOARD_PAD, BOARD_PAD, LOGICAL_SIZE - BOARD_PAD * 2, LOGICAL_SIZE - BOARD_PAD * 2, 10);
  ctx.clip();

  // Draw all gems
  for (let r = 0; r < GRID; r++) {
    for (let c = 0; c < GRID; c++) {
      const g = state.grid[r]?.[c];
      if (!g) continue;
      const cx = BOARD_PAD + (g.x + 0.5) * CELL_SIZE;
      const cy = BOARD_PAD + (g.y + 0.5) * CELL_SIZE;
      drawGem(g, cx, cy, CELL_SIZE, state.time);
    }
  }
  ctx.restore();

  // Draw active line blaster beams & rainbow lightning bolts
  for (const b of state.beams) {
    const a = Math.max(0, b.life / b.maxLife);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (b.type === 'row') {
      const { y } = cellCenter(b.r, 0);
      const grad = ctx.createLinearGradient(0, y - 24, 0, y + 24);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, b.color);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = grad;
      ctx.fillRect(BOARD_PAD, y - 24 * a, LOGICAL_SIZE - BOARD_PAD * 2, 48 * a);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(BOARD_PAD, y - 5 * a, LOGICAL_SIZE - BOARD_PAD * 2, 10 * a);
    } else if (b.type === 'col') {
      const { x } = cellCenter(0, b.c);
      const grad = ctx.createLinearGradient(x - 24, 0, x + 24, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, b.color);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = grad;
      ctx.fillRect(x - 24 * a, BOARD_PAD, 48 * a, LOGICAL_SIZE - BOARD_PAD * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 5 * a, BOARD_PAD, 10 * a, LOGICAL_SIZE - BOARD_PAD * 2);
    } else if (b.type === 'bolt') {
      const p1 = cellCenter(b.r, b.c);
      const p2 = cellCenter(b.r2, b.c2);
      ctx.globalAlpha = a;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 6 * a;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      const mx = (p1.x + p2.x) / 2 + Math.sin(state.time * 40 + b.r2) * 14;
      const my = (p1.y + p2.y) / 2 + Math.cos(state.time * 40 + b.c2) * 14;
      ctx.quadraticCurveTo(mx, my, p2.x, p2.y);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2 * a;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw sparkle particles
  for (const p of state.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    if (p.star) {
      drawSparkleCross(p.x, p.y, p.size * 1.4, a, p.color);
    } else {
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    }
    ctx.restore();
  }

  // Draw floating score popups
  for (const pop of state.popups) {
    const a = pop.persist ? 1 : Math.min(1, (pop.life / pop.maxLife) * 1.6);
    const pulse = pop.persist ? 1 + 0.04 * Math.sin(state.time * 4.5) : 1;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(pop.x, pop.y);
    ctx.scale(pop.scale * pulse, pop.scale * pulse);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Banner glow pill for major cascade popups
    if (pop.persist || pop.text.includes('CASCADE')) {
      ctx.font = '900 28px "Segoe UI", sans-serif';
      const tw = ctx.measureText(pop.text).width + 36;
      const bh = pop.sub ? 62 : 44;
      ctx.fillStyle = 'rgba(10, 14, 42, 0.84)';
      ctx.strokeStyle = pop.color;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = pop.color;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -bh / 2, tw, bh, 22);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    ctx.font = '900 26px "Segoe UI", sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(8, 10, 28, 0.92)';
    ctx.strokeText(pop.text, 0, pop.sub ? -10 : 0);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, 0, pop.sub ? -10 : 0);

    if (pop.sub) {
      ctx.font = '800 14px "Segoe UI", sans-serif';
      ctx.strokeText(pop.sub, 0, 16);
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(pop.sub, 0, 16);
    }
    ctx.restore();
  }

  ctx.restore();
}

// =========================================================================
// MAIN LOOP
// =========================================================================
let lastTime = performance.now();

function update(dt) {
  state.time += dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 28);

  // Update VFX particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    if (state.demoMode && p.loop) {
      p.x += p.vx * dt * 0.35;
      p.y += p.vy * dt * 0.35;
      p.life -= dt * 0.5;
      if (p.life <= 0) {
        p.x = p.ox;
        p.y = p.oy;
        p.life = p.maxLife;
      }
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 240 * dt;
    p.rot += p.vrot * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  for (let i = state.beams.length - 1; i >= 0; i--) {
    const b = state.beams[i];
    if (state.demoMode && b.persist) {
      b.life = b.maxLife * (0.68 + 0.32 * Math.sin(state.time * 5 + i));
      continue;
    }
    b.life -= dt;
    if (b.life <= 0) state.beams.splice(i, 1);
  }

  for (let i = state.popups.length - 1; i >= 0; i--) {
    const pop = state.popups[i];
    if (pop.persist) continue;
    pop.y += pop.vy * dt;
    pop.vy *= 0.96;
    pop.life -= dt;
    if (pop.life <= 0) state.popups.splice(i, 1);
  }

  // Smoothly grow newly spawned specials back to scale 1
  for (let r = 0; r < GRID; r++) {
    for (let c = 0; c < GRID; c++) {
      const g = state.grid[r]?.[c];
      if (g && state.phase !== 'clearing' && g.scale < 1) {
        g.scale = Math.min(1, g.scale + dt * 5.5);
      }
    }
  }

  if (!state.active || state.demoMode) return;

  if (state.phase === 'idle') {
    state.idleTimer += dt;
    if (state.idleTimer >= 9 && !state.hintPair) {
      triggerHint(false);
    }
  } else if (state.phase === 'swapping' || state.phase === 'bouncing') {
    const anim = state.swapAnim;
    anim.progress += dt / anim.duration;
    const t = Math.min(1, anim.progress);
    const ease = t * (2 - t);

    if (!anim.phaseBack) {
      anim.gemA.x = anim.a.c + (anim.b.c - anim.a.c) * ease;
      anim.gemA.y = anim.a.r + (anim.b.r - anim.a.r) * ease;
      anim.gemB.x = anim.b.c + (anim.a.c - anim.b.c) * ease;
      anim.gemB.y = anim.b.r + (anim.a.r - anim.b.r) * ease;
    } else {
      anim.gemA.x = anim.b.c + (anim.a.c - anim.b.c) * ease;
      anim.gemA.y = anim.b.r + (anim.a.r - anim.b.r) * ease;
      anim.gemB.x = anim.a.c + (anim.b.c - anim.a.c) * ease;
      anim.gemB.y = anim.a.r + (anim.b.r - anim.a.r) * ease;
    }

    if (anim.progress >= 1) {
      if (anim.revert && !anim.phaseBack) {
        anim.phaseBack = true;
        anim.progress = 0;
        shell.audio.tone(190, 0.1, 'sine', 0.08, 140);
      } else if (anim.revert && anim.phaseBack) {
        anim.gemA.x = anim.a.c;
        anim.gemA.y = anim.a.r;
        anim.gemB.x = anim.b.c;
        anim.gemB.y = anim.b.r;
        state.swapAnim = null;
        state.phase = 'idle';
      } else {
        // Commit swap
        state.grid[anim.a.r][anim.a.c] = anim.gemB;
        state.grid[anim.b.r][anim.b.c] = anim.gemA;
        anim.gemA.x = anim.b.c;
        anim.gemA.y = anim.b.r;
        anim.gemB.x = anim.a.c;
        anim.gemB.y = anim.a.r;
        state.moves = Math.max(0, state.moves - 1);
        state.chain = 0;
        state.swapAnim = null;

        const specialCombo = isSpecialSwapValid(anim.gemA, anim.gemB)
          ? { a: anim.b, b: anim.a, gemA: anim.gemA, gemB: anim.gemB }
          : null;
        const runs = findRuns(state.grid);
        const res = computeResolution({ runs, swapCells: [anim.a, anim.b], specialCombo });
        beginClear(res);
      }
    }
  } else if (state.phase === 'clearing') {
    const anim = state.clearAnim;
    anim.progress += dt / anim.duration;
    const t = Math.min(1, anim.progress);
    for (const item of anim.cells) {
      item.gem.scale = Math.max(0.05, 1 + 0.25 * Math.sin(t * Math.PI) - t * 0.95);
      item.gem.alpha = Math.max(0, 1 - t);
    }
    if (anim.progress >= 1) {
      applyClearAndBuildFalls();
    }
  } else if (state.phase === 'falling') {
    const anim = state.fallAnim;
    anim.progress += dt / anim.duration;
    const t = Math.min(1, anim.progress);
    // Gravity ease-out bounce feel
    const ease = t < 0.85 ? (t / 0.85) ** 2 : 1 - Math.sin(((t - 0.85) / 0.15) * Math.PI) * 0.06;
    for (const mv of anim.moves) {
      mv.gem.x = mv.col;
      mv.gem.y = mv.fromY + (mv.toY - mv.fromY) * Math.min(1.02, ease);
    }
    if (anim.progress >= 1) {
      for (const mv of anim.moves) {
        mv.gem.x = mv.col;
        mv.gem.y = mv.toY;
      }
      state.fallAnim = null;
      checkPostFallMatches();
    }
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  drawBg(state.time);
  if (state.grid.length) renderBoard();
  requestAnimationFrame(frame);
}

// Initialize a board immediately so render loop is ready
state.grid = createFreshBoard();
requestAnimationFrame(frame);

// =========================================================================
// SELF-TESTS & COVER DEMO HOOK
// =========================================================================
function buildDeterministicBoard() {
  // Repeating pattern with zero 3-in-a-row matches
  const grid = [];
  for (let r = 0; r < GRID; r++) {
    const row = [];
    for (let c = 0; c < GRID; c++) {
      row.push(makeGem((r * 2 + c) % GEM_TYPES.length, null, r, c));
    }
    grid.push(row);
  }
  return grid;
}

function runSelfTests() {
  const checks = [];
  const assert = (name, cond, detail = '') => {
    checks.push({ name, ok: Boolean(cond), detail });
    if (!cond) throw new Error(`Self-test failed: ${name} (${detail})`);
  };

  try {
    // 1. Verify fresh board has zero starting matches & at least 1 valid move
    startNewGame();
    const initRuns = findRuns(state.grid);
    assert('zero_starting_matches', initRuns.length === 0, `runs=${initRuns.length}`);
    assert('valid_move_exists', Boolean(findValidMove(state.grid)), 'expected valid move');

    // 2. Forced match swap clears gems & increases score
    state.grid = buildDeterministicBoard();
    state.score = 0;
    state.moves = 20;
    // Place Ruby (0) at (2,0), (2,1), and (3,2) -> swapping (2,2) with (3,2) makes horizontal 3-match at row 2!
    state.grid[2][0] = makeGem(0, null, 2, 0);
    state.grid[2][1] = makeGem(0, null, 2, 1);
    state.grid[2][2] = makeGem(1, null, 2, 2);
    state.grid[3][2] = makeGem(0, null, 3, 2);
    assert('forced_board_clean_before_swap', findRuns(state.grid).length === 0);

    // Execute swap & resolve step
    const gA = state.grid[2][2];
    const gB = state.grid[3][2];
    state.grid[2][2] = gB;
    state.grid[3][2] = gA;
    const runs1 = findRuns(state.grid);
    assert('forced_swap_creates_match', runs1.length >= 1, `runs=${runs1.length}`);
    const res1 = computeResolution({ runs: runs1, swapCells: [{ r: 2, c: 2 }, { r: 3, c: 2 }] });
    assert('forced_match_clears_gems', res1.clearList.length >= 3, `cleared=${res1.clearList.length}`);
    beginClear(res1, true);
    assert('forced_match_increases_score', state.score > 0, `score=${state.score}`);
    applyClearAndBuildFalls();

    // 3. Special Line Blaster clears entire row (8 gems)
    state.grid = buildDeterministicBoard();
    state.score = 0;
    state.grid[4][1] = makeGem(2, 'stripe-h', 4, 1);
    state.grid[4][2] = makeGem(2, null, 4, 2);
    state.grid[4][3] = makeGem(2, null, 4, 3);
    const lineRuns = findRuns(state.grid);
    const lineRes = computeResolution({ runs: lineRuns });
    assert('line_blaster_clears_full_row', lineRes.clearList.length >= GRID, `cleared=${lineRes.clearList.length}`);
    beginClear(lineRes, true);
    const scoreAfterLine = state.score;
    assert('line_blaster_awards_score', scoreAfterLine >= GRID * 50, `score=${scoreAfterLine}`);

    // 4. Special Rainbow Star clears all gems of swapped color
    state.grid = buildDeterministicBoard();
    const targetType = 3; // Topaz
    let expectedTopazCount = 0;
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        if (state.grid[r][c].type === targetType) expectedTopazCount++;
      }
    }
    state.grid[3][3] = makeGem(0, 'rainbow', 3, 3);
    state.grid[3][4] = makeGem(targetType, null, 3, 4);
    // Recount exact targetType gems after placing rainbow & partner
    expectedTopazCount = 0;
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        if (state.grid[r][c].special !== 'rainbow' && state.grid[r][c].type === targetType) expectedTopazCount++;
      }
    }
    const rbRes = computeResolution({
      runs: [],
      specialCombo: {
        a: { r: 3, c: 3 },
        b: { r: 3, c: 4 },
        gemA: state.grid[3][3],
        gemB: state.grid[3][4],
      },
    });
    assert('rainbow_star_clears_all_of_color', rbRes.clearList.length === expectedTopazCount + 1, `cleared=${rbRes.clearList.length}, expected=${expectedTopazCount + 1}`);
    beginClear(rbRes, true);
    assert('rainbow_star_awards_score', state.score > scoreAfterLine, `score=${state.score}`);

    // 5. Restore title screen cleanly
    state.active = false;
    state.demoMode = false;
    state.phase = 'idle';
    state.particles = [];
    state.beams = [];
    state.popups = [];
    state.grid = createFreshBoard();
    shell.hideToast();
    shell.showTitle();

    return { ok: true, id: 'gem-cascade', passed: checks.length, checks };
  } catch (err) {
    state.active = false;
    state.demoMode = false;
    shell.showTitle();
    return { ok: false, id: 'gem-cascade', error: err.message, checks };
  }
}

function startDemoForCover() {
  shell.hideToast();
  shell.showGame();

  state.active = true;
  state.demoMode = true;
  state.phase = 'idle';
  state.score = 4850;
  state.moves = 18;
  state.chain = 3;
  state.maxChain = 4;
  state.selected = { r: 4, c: 3 };
  state.hintPair = null;
  state.particles = [];
  state.beams = [];
  state.popups = [];
  state.shake = 0;

  // Craft a lush, colorful jewel board packed with glowing specials
  const layout = [
    [0, 1, 2, 3, 4, 5, 0, 1],
    [3, 4, 5, 0, 1, 2, 3, 4],
    [1, 2, 0, 4, 5, 1, 2, 0],
    [4, 5, 3, 1, 0, 3, 5, 2],
    [2, 0, 1, 3, 4, 2, 1, 5],
    [5, 3, 4, 2, 1, 0, 4, 3],
    [0, 1, 2, 5, 3, 4, 0, 1],
    [4, 2, 5, 0, 2, 1, 3, 4],
  ];
  state.grid = layout.map((row, r) => row.map((t, c) => makeGem(t, null, r, c)));
  state.grid[3][3] = makeGem(3, 'rainbow', 3, 3);
  state.grid[4][5] = makeGem(1, 'stripe-h', 4, 5);
  state.grid[2][2] = makeGem(0, 'stripe-v', 2, 2);
  state.grid[5][6] = makeGem(2, 'stripe-h', 5, 6);

  // Active glowing energy beams & prismatic lightning bolts
  state.beams.push({ type: 'row', r: 4, c: 5, r2: 4, c2: 5, color: '#38bdf8', life: 0.42, maxLife: 0.42, persist: true });
  state.beams.push({ type: 'bolt', r: 3, c: 3, r2: 1, c2: 6, color: '#fde047', life: 0.42, maxLife: 0.42, persist: true });
  state.beams.push({ type: 'bolt', r: 3, c: 3, r2: 5, c2: 1, color: '#f43f5e', life: 0.42, maxLife: 0.42, persist: true });
  state.beams.push({ type: 'bolt', r: 3, c: 3, r2: 2, c2: 2, color: '#c084fc', life: 0.42, maxLife: 0.42, persist: true });

  // Lush looping sparkle bursts around the action center
  const burstSpots = [
    [3, 3, '#fde047'],
    [4, 4, '#38bdf8'],
    [4, 5, '#38bdf8'],
    [2, 2, '#f43f5e'],
    [4, 2, '#c084fc'],
    [5, 1, '#10b981'],
  ];
  for (const [r, c, color] of burstSpots) {
    const { x, y } = cellCenter(r, c);
    for (let i = 0; i < 12; i++) {
      const ang = (Math.PI * 2 * i) / 12 + Math.random() * 0.4;
      const spd = 40 + Math.random() * 110;
      const ox = x + Math.cos(ang) * (8 + Math.random() * 20);
      const oy = y + Math.sin(ang) * (8 + Math.random() * 20);
      state.particles.push({
        x: ox,
        y: oy,
        ox,
        oy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.random() * 4.5,
        color,
        life: 0.35 + Math.random() * 0.55,
        maxLife: 0.9,
        star: i % 2 === 0,
        rot: Math.random() * Math.PI,
        vrot: 3,
        loop: true,
      });
    }
  }

  // Hero floating cascade popup
  spawnPopup('+450 3× CASCADE!', LOGICAL_SIZE * 0.5, LOGICAL_SIZE * 0.37, '#fde047', '+1 BONUS MOVE!', 1.15, true);

  shell.setHud('score', '4,850');
  shell.setHud('moves', '18');
  shell.setHud('combo', '3×');
  shell.setHud('best', Math.max(6420, shell.getSave().bestScore).toLocaleString());
  renderBoard();
}

window.__casualGame = {
  id: 'gem-cascade',
  runSelfTests,
  startDemoForCover,
};
