import { createCasualShell } from '../../../shared/casual-shell.js';

// 7 High-Contrast Electric Neon Circuit Colors (with subtle icon shapes for accessibility)
const FLOW_PALETTE = [
  { name: 'Cyan',    hex: '#38bdf8', glow: '#0ea5e9', core: '#e0f2fe', shape: 'circle' },
  { name: 'Amber',   hex: '#fb923c', glow: '#f97316', core: '#ffedd5', shape: 'diamond' },
  { name: 'Emerald', hex: '#34d399', glow: '#10b981', core: '#d1fae5', shape: 'square' },
  { name: 'Magenta', hex: '#f472b6', glow: '#ec4899', core: '#fce7f3', shape: 'triangle' },
  { name: 'Gold',    hex: '#facc15', glow: '#eab308', core: '#fef9c3', shape: 'hex' },
  { name: 'Violet',  hex: '#a78bfa', glow: '#8b5cf6', core: '#ede9fe', shape: 'star' },
  { name: 'Crimson', hex: '#fb7185', glow: '#f43f5e', core: '#ffe4e6', shape: 'cross' },
];

// 10 Mathematically Verified Solvable Levels (5x5 -> 7x7)
// Every level has a verified non-overlapping orthogonal path partition covering 100% of the grid
// with zero self-touching bends and non-adjacent endpoints (Manhattan distance >= 2).
const LEVELS = [
  {
    id: 1, name: 'Boot Sequence', size: 5,
    solution: [
      [[4,0],[3,0],[2,0],[1,0],[0,0],[0,1],[0,2]],
      [[4,1],[4,2],[4,3]],
      [[4,4],[3,4],[3,3],[3,2],[3,1]],
      [[0,3],[0,4],[1,4],[2,4],[2,3],[2,2]],
      [[1,3],[1,2],[1,1],[2,1]],
    ],
  },
  {
    id: 2, name: 'Signal Split', size: 5,
    solution: [
      [[0,4],[1,4],[2,4],[3,4],[4,4],[4,3]],
      [[0,0],[0,1],[0,2],[0,3],[1,3]],
      [[1,2],[1,1],[1,0],[2,0],[3,0],[4,0]],
      [[3,3],[2,3],[2,2],[2,1],[3,1]],
      [[4,1],[4,2],[3,2]],
    ],
  },
  {
    id: 3, name: 'Core Relay', size: 5,
    solution: [
      [[0,4],[1,4],[1,3],[2,3],[2,2],[2,1]],
      [[2,4],[3,4],[4,4],[4,3]],
      [[3,3],[3,2],[4,2],[4,1],[4,0]],
      [[0,3],[0,2],[1,2],[1,1]],
      [[3,1],[3,0],[2,0],[1,0],[0,0],[0,1]],
    ],
  },
  {
    id: 4, name: 'Bus Matrix', size: 6,
    solution: [
      [[5,5],[5,4],[5,3],[5,2],[5,1],[5,0]],
      [[0,0],[0,1],[0,2],[0,3],[0,4],[0,5],[1,5],[2,5],[3,5]],
      [[4,5],[4,4],[4,3],[4,2],[4,1],[4,0],[3,0],[2,0]],
      [[1,0],[1,1],[2,1],[3,1],[3,2],[3,3],[2,3]],
      [[2,2],[1,2],[1,3],[1,4],[2,4],[3,4]],
    ],
  },
  {
    id: 5, name: 'Neon Bridge', size: 6,
    solution: [
      [[0,0],[1,0],[2,0],[3,0],[4,0]],
      [[5,0],[5,1],[4,1],[3,1],[2,1],[1,1]],
      [[0,1],[0,2],[1,2],[2,2],[2,3],[3,3],[4,3],[4,4]],
      [[3,2],[4,2],[5,2],[5,3]],
      [[5,4],[5,5],[4,5],[3,5],[3,4],[2,4],[1,4],[1,3]],
      [[0,3],[0,4],[0,5],[1,5],[2,5]],
    ],
  },
  {
    id: 6, name: 'Pulse Grid', size: 6,
    solution: [
      [[5,0],[5,1],[5,2],[5,3],[4,3],[3,3]],
      [[4,0],[3,0],[2,0],[1,0],[0,0],[0,1],[0,2],[0,3]],
      [[5,4],[5,5],[4,5],[3,5]],
      [[4,4],[3,4],[2,4],[2,5],[1,5],[0,5],[0,4]],
      [[1,4],[1,3],[2,3],[2,2],[3,2]],
      [[4,2],[4,1],[3,1],[2,1],[1,1],[1,2]],
    ],
  },
  {
    id: 7, name: 'Phase Array', size: 6,
    solution: [
      [[0,0],[0,1],[0,2],[0,3],[0,4],[1,4]],
      [[0,5],[1,5],[2,5],[3,5],[4,5],[5,5],[5,4]],
      [[2,4],[3,4],[4,4],[4,3],[5,3],[5,2],[5,1]],
      [[5,0],[4,0],[4,1],[4,2],[3,2],[3,3],[2,3]],
      [[1,3],[1,2],[2,2],[2,1],[3,1]],
      [[3,0],[2,0],[1,0],[1,1]],
    ],
  },
  {
    id: 8, name: 'Hyper Conduit', size: 7,
    solution: [
      [[0,6],[1,6],[2,6],[3,6],[4,6],[5,6],[6,6],[6,5]],
      [[0,5],[0,4],[0,3],[0,2],[0,1],[0,0],[1,0],[2,0],[2,1]],
      [[1,1],[1,2],[2,2],[3,2],[3,1],[3,0],[4,0],[5,0],[6,0]],
      [[5,5],[4,5],[3,5],[2,5],[1,5],[1,4],[1,3]],
      [[6,4],[6,3],[6,2],[6,1],[5,1],[4,1],[4,2],[4,3],[3,3]],
      [[5,2],[5,3],[5,4],[4,4],[3,4],[2,4],[2,3]],
    ],
  },
  {
    id: 9, name: 'Quantum Trace', size: 7,
    solution: [
      [[6,0],[6,1],[6,2],[6,3],[6,4],[6,5],[6,6],[5,6],[4,6]],
      [[3,6],[2,6],[1,6],[0,6],[0,5],[0,4],[0,3]],
      [[0,2],[0,1],[0,0],[1,0],[2,0]],
      [[3,0],[4,0],[5,0],[5,1],[5,2],[5,3],[5,4]],
      [[5,5],[4,5],[3,5],[2,5],[1,5],[1,4],[1,3],[2,3],[3,3]],
      [[2,4],[3,4],[4,4],[4,3],[4,2],[4,1],[3,1],[2,1]],
      [[3,2],[2,2],[1,2],[1,1]],
    ],
  },
  {
    id: 10, name: 'Overclock Core', size: 7,
    solution: [
      [[6,0],[5,0],[4,0],[3,0],[2,0],[1,0],[0,0],[0,1]],
      [[6,1],[5,1],[4,1],[3,1],[2,1],[1,1],[1,2],[0,2]],
      [[0,3],[1,3],[1,4],[1,5],[2,5],[2,6],[3,6]],
      [[1,6],[0,6],[0,5],[0,4]],
      [[6,2],[6,3],[6,4],[6,5],[6,6],[5,6],[4,6],[4,5],[3,5]],
      [[5,5],[5,4],[5,3],[5,2],[4,2],[3,2],[3,3]],
      [[4,3],[4,4],[3,4],[2,4],[2,3],[2,2]],
    ],
  },
].map((lvl) => ({
  ...lvl,
  pairs: lvl.solution.map((path, colorIdx) => ({
    color: colorIdx,
    start: path[0],
    end: path[path.length - 1],
  })),
}));

const PROGRESS_KEY = 'pc_circuit_glow_progress_v1';
const BOARD_LOGICAL = 560;
const BOARD_PAD = 24;

function loadClearedSet() {
  try {
    const raw = window.localStorage?.getItem(PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed);
    }
  } catch (_) {}
  return new Set();
}

function saveClearedSet(set) {
  try {
    window.localStorage?.setItem(PROGRESS_KEY, JSON.stringify([...set]));
  } catch (_) {}
}

const clearedLevels = loadClearedSet();

const shell = createCasualShell({
  gameId: 'circuit-glow',
  title: 'Circuit Glow',
  icon: '⚡',
  kicker: 'POCKET COSMOS MICROCHIP PUZZLE',
  description:
    'Route glowing neon plasma conduits across 10 handcrafted microchip boards! Connect every matching terminal pair without crossing wires and energize 100% of the board.',
  ctaLabel: 'POWER ON BOARD ➜',
  saveKey: 'pc_circuit_glow_v1',
  defaultName: 'Circuit Architect',
  extraColLabel: 'Levels',
  hudPills: [
    { id: 'level', label: 'Level', value: '1/10' },
    { id: 'flows', label: 'Flows', value: '0/5' },
    { id: 'fill', label: 'Fill', value: '0%' },
    { id: 'moves', label: 'Moves', value: '0' },
    { id: 'score', label: 'Score', value: '0' },
  ],
  guides: [
    { title: '🔌 Drag to Route', text: 'Click or touch any glowing node and drag across tiles to connect its matching twin.' },
    { title: '↩ Backtrack & Cut', text: 'Drag backward to undo cleanly. Crossing another wire trims it automatically.' },
    { title: '🔋 100% Board Fill', text: 'Energize every tile on the microchip with zero dead cells to clear the level.' },
    { title: '⚡ 10 Handcrafted Boards', text: 'Scale from crisp 5×5 relays up to dense 7×7 masterboards — jump to any level anytime.' },
  ],
  onStart: () => startSession(),
  onRestart: () => {
    clearAutoAdvance();
    loadLevel(state.levelIndex, { silent: false });
    shell.audio.pop(460);
  },
  onHome: () => {
    clearAutoAdvance();
    state.mode = 'title';
    state.dragging = false;
    state.activeColor = -1;
  },
  getEntryStats: (save) =>
    `CLEARED ${clearedLevels.size}/10 · BEST SCORE ${save.bestScore.toLocaleString()}`,
});

// Build stage DOM: Level selector 1-10 + Microchip Canvas + Info bar
shell.stage.innerHTML = `
  <div class="cg-stage-wrap">
    <div class="cg-top-strip">
      <div class="cg-level-bar" id="cg-level-bar" role="tablist" aria-label="Select Level"></div>
      <div class="cg-mini-actions">
        <button class="pc-btn cg-mini-btn" id="cg-btn-hint" type="button">💡 Hint</button>
        <button class="pc-btn cg-mini-btn" id="cg-btn-clear" type="button">↺ Clear</button>
      </div>
    </div>
    <div class="cg-board-shell">
      <canvas id="circuit-canvas" width="${BOARD_LOGICAL}" height="${BOARD_LOGICAL}" aria-label="Circuit Glow Microchip Board"></canvas>
    </div>
    <div class="cg-footer-bar">
      <span class="cg-lvl-badge" id="cg-lvl-title">LVL 1 · BOOT SEQUENCE (5×5)</span>
      <span>Drag from node to matching node · Fill 100% of tiles</span>
    </div>
  </div>
`;

const canvas = document.getElementById('circuit-canvas');
const ctx = canvas.getContext('2d');
const bgCanvas = document.getElementById('bg-pcb');
const bgCtx = bgCanvas.getContext('2d');
const levelBar = document.getElementById('cg-level-bar');
const lvlTitleEl = document.getElementById('cg-lvl-title');

function fitBoardCanvas() {
  const frame = canvas.parentElement;
  if (!frame) return;
  const side = Math.max(180, Math.min(frame.clientWidth - 4, frame.clientHeight - 4, 620));
  canvas.style.width = `${Math.floor(side)}px`;
  canvas.style.height = `${Math.floor(side)}px`;
}

// Setup high-DPI backing buffer for crisp neon rendering
function configureCanvasDpr() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(BOARD_LOGICAL * dpr);
  canvas.height = Math.round(BOARD_LOGICAL * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  bgCanvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
  bgCanvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
  bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  fitBoardCanvas();
}
configureCanvasDpr();
window.addEventListener('resize', configureCanvasDpr);
if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
  new ResizeObserver(fitBoardCanvas).observe(canvas.parentElement);
}

// Ambient PCB background traces
const pcbPulses = Array.from({ length: 24 }, (_, i) => ({
  x: (i / 24) + Math.random() * 0.03,
  y: Math.random(),
  vertical: i % 2 === 0,
  speed: 0.04 + Math.random() * 0.06,
  hue: i % 3 === 0 ? '#fb923c' : '#38bdf8',
  len: 0.08 + Math.random() * 0.1,
}));

// Game state
const state = {
  mode: 'title', // 'title' | 'playing' | 'victory' | 'demo'
  levelIndex: 0,
  paths: [],       // Array of arrays of [r, c], indexed by colorId
  connected: [],   // Array of booleans, indexed by colorId
  endpointMap: [], // 2D array [r][c] => colorId or -1
  activeColor: -1,
  dragging: false,
  hoverCell: null,
  moves: 0,
  score: 0,
  hintsUsed: 0,
  levelCleared: false,
  silentTest: false,
  time: 0,
  victoryAnim: 0,
  pulses: [],      // { r, c, color, life, maxLife, maxR }
  sparks: [],      // { x, y, vx, vy, color, size, life, maxLife }
  autoAdvanceTimer: null,
};

function clearAutoAdvance() {
  if (state.autoAdvanceTimer) {
    clearTimeout(state.autoAdvanceTimer);
    state.autoAdvanceTimer = null;
  }
}

function getLevel() {
  return LEVELS[state.levelIndex];
}

function cellMetrics() {
  const size = getLevel().size;
  const inner = BOARD_LOGICAL - BOARD_PAD * 2;
  const cellSize = inner / size;
  return { size, inner, cellSize };
}

function cellCenter(r, c) {
  const { cellSize } = cellMetrics();
  return {
    x: BOARD_PAD + (c + 0.5) * cellSize,
    y: BOARD_PAD + (r + 0.5) * cellSize,
  };
}

function spawnNodePulse(r, c, colorHex, maxR = 46) {
  state.pulses.push({ r, c, color: colorHex, life: 0.55, maxLife: 0.55, maxR });
}

function spawnSparks(x, y, colorHex, count = 14, speed = 150) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const spd = speed * (0.4 + Math.random() * 0.85);
    state.sparks.push({
      x, y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      color: colorHex,
      size: 2 + Math.random() * 2.8,
      life: 0.35 + Math.random() * 0.3,
      maxLife: 0.65,
    });
  }
}

function isFlowConnected(colorIdx) {
  const lvl = getLevel();
  const path = state.paths[colorIdx];
  if (!path || path.length < 2) return false;
  const pair = lvl.pairs[colorIdx];
  const first = path[0];
  const last = path[path.length - 1];
  const fwd =
    first[0] === pair.start[0] && first[1] === pair.start[1] &&
    last[0] === pair.end[0] && last[1] === pair.end[1];
  const rev =
    first[0] === pair.end[0] && first[1] === pair.end[1] &&
    last[0] === pair.start[0] && last[1] === pair.start[1];
  return fwd || rev;
}

function computeStats() {
  const lvl = getLevel();
  const totalFlows = lvl.pairs.length;
  let connectedCount = 0;
  const occupied = new Set();

  for (let c = 0; c < totalFlows; c++) {
    state.connected[c] = isFlowConnected(c);
    if (state.connected[c]) connectedCount++;
    for (const [r, col] of state.paths[c]) {
      occupied.add(`${r},${col}`);
    }
    // Endpoints always count as occupied nodes only when part of a drawn path, OR wait:
    // In Flow Free, Board Fill % counts tiles covered by pipes (including endpoints once connected/drawn).
    // If all pipes cover 100% of grid cells, occupied.size === size * size!
  }

  const totalCells = lvl.size * lvl.size;
  const fillPercent = Math.round((occupied.size / totalCells) * 100);
  return { connectedCount, totalFlows, filledCells: occupied.size, totalCells, fillPercent };
}

function updateHud() {
  const lvl = getLevel();
  const stats = computeStats();
  shell.setHud('level', `${lvl.id}/${LEVELS.length}`);
  shell.setHud('flows', `${stats.connectedCount}/${stats.totalFlows}`);
  shell.setHud('fill', `${stats.fillPercent}%`);
  shell.setHud('moves', state.moves);
  shell.setHud('score', state.score.toLocaleString());
  lvlTitleEl.textContent = `LVL ${lvl.id} · ${lvl.name.toUpperCase()} (${lvl.size}×${lvl.size})`;
  renderLevelButtons();
  return stats;
}

function renderLevelButtons() {
  if (levelBar.children.length !== LEVELS.length) {
    levelBar.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cg-lvl-btn';
      btn.textContent = String(lvl.id);
      btn.title = `Level ${lvl.id}: ${lvl.name} (${lvl.size}×${lvl.size})`;
      btn.addEventListener('click', () => {
        clearAutoAdvance();
        loadLevel(idx, { silent: false });
        shell.audio.pop(480 + idx * 24);
      });
      levelBar.appendChild(btn);
    });
  }
  Array.from(levelBar.children).forEach((btn, idx) => {
    const lvlId = LEVELS[idx].id;
    btn.classList.toggle('active', idx === state.levelIndex);
    btn.classList.toggle('cleared', clearedLevels.has(lvlId));
  });
}

function loadLevel(index, { silent = false } = {}) {
  clearAutoAdvance();
  state.silentTest = silent;
  state.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
  const lvl = getLevel();
  state.mode = 'playing';
  state.paths = lvl.pairs.map(() => []);
  state.connected = lvl.pairs.map(() => false);
  state.endpointMap = Array.from({ length: lvl.size }, () => Array(lvl.size).fill(-1));
  lvl.pairs.forEach((p) => {
    state.endpointMap[p.start[0]][p.start[1]] = p.color;
    state.endpointMap[p.end[0]][p.end[1]] = p.color;
  });
  state.activeColor = -1;
  state.dragging = false;
  state.hoverCell = null;
  state.moves = 0;
  state.hintsUsed = 0;
  state.levelCleared = false;
  state.victoryAnim = 0;
  state.pulses = [];
  state.sparks = [];
  updateHud();
}

function startSession() {
  fitBoardCanvas();
  state.score = 0;
  // Start at first uncleared level, or Level 1 if all cleared
  let startIdx = 0;
  for (let i = 0; i < LEVELS.length; i++) {
    if (!clearedLevels.has(LEVELS[i].id)) {
      startIdx = i;
      break;
    }
  }
  loadLevel(startIdx, { silent: false });
  shell.audio.pop(520);
  shell.showToast(`⚡ Level ${LEVELS[startIdx].id}: ${LEVELS[startIdx].name} — Connect all flows!`);
}

function findWireAt(r, c) {
  for (let colorIdx = 0; colorIdx < state.paths.length; colorIdx++) {
    const path = state.paths[colorIdx];
    for (let i = 0; i < path.length; i++) {
      if (path[i][0] === r && path[i][1] === c) {
        return { colorIdx, cellIdx: i };
      }
    }
  }
  return null;
}

function startTrace(r, c) {
  if (state.mode !== 'playing' || state.levelCleared) return false;
  const lvl = getLevel();
  if (r < 0 || r >= lvl.size || c < 0 || c >= lvl.size) return false;

  const epColor = state.endpointMap[r][c];
  if (epColor !== -1) {
    state.activeColor = epColor;
    state.paths[epColor] = [[r, c]];
    state.dragging = true;
    state.moves += 1;
    const pal = FLOW_PALETTE[epColor % FLOW_PALETTE.length];
    spawnNodePulse(r, c, pal.hex, 36);
    if (!state.silentTest) shell.audio.pop(420 + epColor * 48);
    updateHud();
    return true;
  }

  const wireHit = findWireAt(r, c);
  if (wireHit) {
    state.activeColor = wireHit.colorIdx;
    state.paths[wireHit.colorIdx] = state.paths[wireHit.colorIdx].slice(0, wireHit.cellIdx + 1);
    state.dragging = true;
    state.moves += 1;
    if (!state.silentTest) shell.audio.pop(380 + wireHit.colorIdx * 40);
    updateHud();
    return true;
  }

  return false;
}

function stepTraceCell(nr, nc) {
  if (!state.dragging || state.activeColor === -1 || state.levelCleared) return false;
  const lvl = getLevel();
  if (nr < 0 || nr >= lvl.size || nc < 0 || nc >= lvl.size) return false;

  const color = state.activeColor;
  const path = state.paths[color];
  if (!path.length) return false;

  const [lastR, lastC] = path[path.length - 1];
  if (nr === lastR && nc === lastC) return false;
  if (Math.abs(nr - lastR) + Math.abs(nc - lastC) !== 1) return false;

  // 1. Dragging backward onto an earlier cell of the SAME path -> clean undo
  const existingIdx = path.findIndex(([pr, pc]) => pr === nr && pc === nc);
  if (existingIdx !== -1) {
    state.paths[color] = path.slice(0, existingIdx + 1);
    if (!state.silentTest) shell.audio.tone(330 + existingIdx * 18, 0.06, 'sine', 0.06);
    updateHud();
    return true;
  }

  // 2. If active path ALREADY reached its matching target endpoint, do not extend beyond it
  if (isFlowConnected(color)) {
    return false;
  }

  // 3. Cannot enter a DIFFERENT color's fixed terminal endpoint
  const ep = state.endpointMap[nr][nc];
  if (ep !== -1 && ep !== color) {
    return false;
  }

  // 4. Crossing another color's wire -> trim that wire intuitively right before (nr, nc)
  const hit = findWireAt(nr, nc);
  if (hit && hit.colorIdx !== color) {
    const otherPath = state.paths[hit.colorIdx];
    const trimmed = otherPath.slice(0, hit.cellIdx);
    state.paths[hit.colorIdx] = trimmed.length >= 1 ? trimmed : [];
    const pos = cellCenter(nr, nc);
    spawnSparks(pos.x, pos.y, FLOW_PALETTE[hit.colorIdx % FLOW_PALETTE.length].hex, 10, 120);
    if (!state.silentTest) shell.audio.tone(240, 0.08, 'sawtooth', 0.06, 170);
  }

  // 5. Append cell to active wire
  path.push([nr, nc]);

  const pal = FLOW_PALETTE[color % FLOW_PALETTE.length];
  const justConnected = isFlowConnected(color);
  if (justConnected) {
    const pair = lvl.pairs[color];
    spawnNodePulse(pair.start[0], pair.start[1], pal.hex, 54);
    spawnNodePulse(pair.end[0], pair.end[1], pal.hex, 54);
    const pos = cellCenter(nr, nc);
    spawnSparks(pos.x, pos.y, pal.hex, 18, 175);
    if (!state.silentTest) {
      const doneSoFar = state.paths.filter((_, idx) => isFlowConnected(idx)).length;
      shell.audio.combo(doneSoFar);
    }
  } else if (!state.silentTest) {
    shell.audio.tone(420 + Math.min(12, path.length) * 26, 0.055, 'triangle', 0.055);
  }

  const stats = updateHud();
  checkVictory(stats);
  return true;
}

function stepTraceToward(targetR, targetC) {
  if (!state.dragging || state.activeColor === -1 || state.levelCleared) return;
  const path = state.paths[state.activeColor];
  if (!path.length) return;

  // Handle fast pointer movement by stepping orthogonally up to 4 times
  for (let iter = 0; iter < 4; iter++) {
    const [cr, cc] = state.paths[state.activeColor][state.paths[state.activeColor].length - 1];
    const dr = targetR - cr;
    const dc = targetC - cc;
    if (dr === 0 && dc === 0) break;

    let moved = false;
    const tryOrder = Math.abs(dr) >= Math.abs(dc)
      ? [[Math.sign(dr), 0], [0, Math.sign(dc)]]
      : [[0, Math.sign(dc)], [Math.sign(dr), 0]];

    for (const [sr, sc] of tryOrder) {
      if (sr === 0 && sc === 0) continue;
      if (stepTraceCell(cr + sr, cc + sc)) {
        moved = true;
        break;
      }
    }
    if (!moved) break;
  }
}

function endTrace() {
  state.dragging = false;
  state.activeColor = -1;
}

function checkVictory(stats) {
  if (state.levelCleared) return;
  if (stats.connectedCount === stats.totalFlows && stats.fillPercent === 100) {
    triggerLevelClear();
  } else if (stats.connectedCount === stats.totalFlows && stats.fillPercent < 100 && !state.silentTest) {
    shell.showToast(`🔋 All flows linked! Route wires to fill 100% (${stats.fillPercent}% filled)`);
  }
}

function triggerLevelClear() {
  state.levelCleared = true;
  state.mode = 'victory';
  state.dragging = false;
  state.activeColor = -1;
  state.victoryAnim = 1.0;

  const lvl = getLevel();
  const basePts = lvl.size * 100 + lvl.pairs.length * 50;
  const moveBonus = Math.max(0, 200 - Math.max(0, state.moves - lvl.pairs.length) * 20);
  const hintPenalty = state.hintsUsed * 120;
  const gained = Math.max(150, basePts + moveBonus - hintPenalty);
  state.score += gained;

  // Celebrate with neon sparks & node pulses across every circuit!
  lvl.pairs.forEach((p) => {
    const pal = FLOW_PALETTE[p.color % FLOW_PALETTE.length];
    spawnNodePulse(p.start[0], p.start[1], pal.hex, 68);
    spawnNodePulse(p.end[0], p.end[1], pal.hex, 68);
    const sPos = cellCenter(p.start[0], p.start[1]);
    const ePos = cellCenter(p.end[0], p.end[1]);
    spawnSparks(sPos.x, sPos.y, pal.hex, 12, 190);
    spawnSparks(ePos.x, ePos.y, pal.hex, 12, 190);
  });

  if (state.silentTest) {
    updateHud();
    return;
  }

  clearedLevels.add(lvl.id);
  saveClearedSet(clearedLevels);
  updateHud();
  shell.audio.win();

  const isLastLevel = state.levelIndex >= LEVELS.length - 1;
  if (!isLastLevel) {
    shell.showToast(`⚡ Level ${lvl.id} Cleared! +${gained} pts — Advancing to Level ${lvl.id + 1}...`);
    clearAutoAdvance();
    state.autoAdvanceTimer = setTimeout(() => {
      if (state.mode === 'victory') {
        loadLevel(state.levelIndex + 1, { silent: false });
        shell.audio.pop(560);
      }
    }, 1250);
  } else {
    shell.showToast(`🏆 ALL 10 CIRCUITS ENERGIZED! +${gained} pts`);
    clearAutoAdvance();
    state.autoAdvanceTimer = setTimeout(() => {
      if (state.mode === 'victory') {
        shell.recordResult({
          score: state.score,
          extra: `${clearedLevels.size}/10 Lvls`,
          stage: LEVELS.length,
          cleared: true,
          tag: 'ALL 10 MICROCHIPS ENERGIZED',
          heading: 'Circuit Grandmaster!',
          summary: `Final Score ${state.score.toLocaleString()} · Cleared ${clearedLevels.size}/10 Boards · Masterpiece Routing!`,
        });
      }
    }, 1100);
  }
}

// Clear & Hint buttons
document.getElementById('cg-btn-clear').addEventListener('click', () => {
  if (state.mode === 'title') return;
  clearAutoAdvance();
  loadLevel(state.levelIndex, { silent: false });
  shell.audio.pop(360);
  shell.showToast('Board cleared');
});

document.getElementById('cg-btn-hint').addEventListener('click', () => {
  if (state.mode !== 'playing' || state.levelCleared) return;
  const lvl = getLevel();
  // Pick first unconnected flow and auto-route its verified solution cleanly
  let targetColor = -1;
  for (let c = 0; c < lvl.pairs.length; c++) {
    if (!isFlowConnected(c)) {
      targetColor = c;
      break;
    }
  }
  if (targetColor === -1) {
    // All connected but < 100% fill: pick a flow that diverges from verified solution
    for (let c = 0; c < lvl.pairs.length; c++) {
      if (state.paths[c].length !== lvl.solution[c].length) {
        targetColor = c;
        break;
      }
    }
  }
  if (targetColor === -1) return;

  state.hintsUsed += 1;
  // Clear any wires colliding with this solution path
  const sol = lvl.solution[targetColor];
  for (const [r, col] of sol) {
    const hit = findWireAt(r, col);
    if (hit && hit.colorIdx !== targetColor) {
      state.paths[hit.colorIdx] = [];
    }
  }
  state.paths[targetColor] = sol.map(([r, col]) => [r, col]);
  const pal = FLOW_PALETTE[targetColor % FLOW_PALETTE.length];
  const pair = lvl.pairs[targetColor];
  spawnNodePulse(pair.start[0], pair.start[1], pal.hex, 54);
  spawnNodePulse(pair.end[0], pair.end[1], pal.hex, 54);
  shell.audio.combo(targetColor + 1);
  const stats = updateHud();
  checkVictory(stats);
});

// Pointer coordinate helper
function pointerToCell(e) {
  const rect = canvas.getBoundingClientRect();
  const lx = ((e.clientX - rect.left) / rect.width) * BOARD_LOGICAL;
  const ly = ((e.clientY - rect.top) / rect.height) * BOARD_LOGICAL;
  const { size, cellSize } = cellMetrics();
  const c = Math.floor((lx - BOARD_PAD) / cellSize);
  const r = Math.floor((ly - BOARD_PAD) / cellSize);
  if (r < 0 || r >= size || c < 0 || c >= size) return null;
  return { r, c };
}

canvas.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'playing' || state.levelCleared) return;
  e.preventDefault();
  canvas.setPointerCapture?.(e.pointerId);
  const cell = pointerToCell(e);
  state.hoverCell = cell;
  if (cell) startTrace(cell.r, cell.c);
});

canvas.addEventListener('pointermove', (e) => {
  const cell = pointerToCell(e);
  state.hoverCell = cell;
  if (!state.dragging || state.mode !== 'playing' || !cell) return;
  e.preventDefault();
  stepTraceToward(cell.r, cell.c);
});

canvas.addEventListener('pointerup', () => endTrace());
canvas.addEventListener('pointercancel', () => endTrace());
canvas.addEventListener('pointerleave', () => { state.hoverCell = null; });

// =========================================================================
// Rendering: Electric Amber-Blue Microchip Board & Neon Conduits
// =========================================================================
function drawNodeGlyph(c, x, y, r, shape) {
  c.beginPath();
  if (shape === 'circle') {
    c.arc(x, y, r * 0.42, 0, Math.PI * 2);
  } else if (shape === 'diamond') {
    c.moveTo(x, y - r * 0.52);
    c.lineTo(x + r * 0.52, y);
    c.lineTo(x, y + r * 0.52);
    c.lineTo(x - r * 0.52, y);
    c.closePath();
  } else if (shape === 'square') {
    const s = r * 0.4;
    c.rect(x - s, y - s, s * 2, s * 2);
  } else if (shape === 'triangle') {
    c.moveTo(x, y - r * 0.52);
    c.lineTo(x + r * 0.48, y + r * 0.36);
    c.lineTo(x - r * 0.48, y + r * 0.36);
    c.closePath();
  } else if (shape === 'hex') {
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      const px = x + Math.cos(a) * r * 0.48;
      const py = y + Math.sin(a) * r * 0.48;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
  } else if (shape === 'star') {
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r * 0.52 : r * 0.22;
      const a = -Math.PI / 2 + (i * Math.PI) / 4;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
  } else {
    const s = r * 0.44;
    const t = r * 0.16;
    c.moveTo(x - t, y - s); c.lineTo(x + t, y - s);
    c.lineTo(x + t, y - t); c.lineTo(x + s, y - t);
    c.lineTo(x + s, y + t); c.lineTo(x + t, y + t);
    c.lineTo(x + t, y + s); c.lineTo(x - t, y + s);
    c.lineTo(x - t, y + t); c.lineTo(x - s, y + t);
    c.lineTo(x - s, y - t); c.lineTo(x - t, y - t);
    c.closePath();
  }
  c.fill();
}

function drawRoundedRect(c, x, y, w, h, rad) {
  c.beginPath();
  c.moveTo(x + rad, y);
  c.arcTo(x + w, y, x + w, y + h, rad);
  c.arcTo(x + w, y + h, x, y + h, rad);
  c.arcTo(x, y + h, x, y, rad);
  c.arcTo(x, y, x + w, y, rad);
  c.closePath();
}

function drawBoard() {
  const lvl = getLevel();
  const { size, inner, cellSize } = cellMetrics();
  const t = state.time;

  // PCB Substrate background
  const bg = ctx.createRadialGradient(
    BOARD_LOGICAL * 0.25, BOARD_LOGICAL * 0.2, 20,
    BOARD_LOGICAL * 0.5, BOARD_LOGICAL * 0.5, BOARD_LOGICAL * 0.78
  );
  bg.addColorStop(0, '#122040');
  bg.addColorStop(0.6, '#0a142a');
  bg.addColorStop(1, '#060c1a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, BOARD_LOGICAL, BOARD_LOGICAL);

  // Corner microchip mounting rivets & silk-screen accents
  const rivets = [
    [11, 11], [BOARD_LOGICAL - 11, 11],
    [11, BOARD_LOGICAL - 11], [BOARD_LOGICAL - 11, BOARD_LOGICAL - 11],
  ];
  for (const [rx, ry] of rivets) {
    ctx.fillStyle = '#1e355c';
    ctx.beginPath();
    ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(rx, ry, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Board frame bezel
  ctx.strokeStyle = state.levelCleared
    ? 'rgba(52, 211, 153, 0.75)'
    : 'rgba(56, 189, 248, 0.28)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, BOARD_PAD - 5, BOARD_PAD - 5, inner + 10, inner + 10, 12);
  ctx.stroke();

  // Map cell occupancy for subtle neon tile glow
  const cellColor = Array.from({ length: size }, () => Array(size).fill(-1));
  for (let c = 0; c < state.paths.length; c++) {
    for (const [r, col] of state.paths[c]) {
      cellColor[r][col] = c;
    }
  }

  // Draw individual microchip grid pads
  const padGap = 4;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const x = BOARD_PAD + c * cellSize + padGap / 2;
      const y = BOARD_PAD + r * cellSize + padGap / 2;
      const w = cellSize - padGap;
      const h = cellSize - padGap;

      const occ = cellColor[r][c];
      drawRoundedRect(ctx, x, y, w, h, 8);
      if (occ !== -1) {
        const pal = FLOW_PALETTE[occ % FLOW_PALETTE.length];
        ctx.fillStyle = `${pal.hex}24`;
        ctx.fill();
        ctx.strokeStyle = `${pal.hex}48`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(13, 25, 49, 0.86)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Subtle center solder dot on empty pad
        ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.beginPath();
        ctx.arc(x + w / 2, y + h / 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Draw glowing neon circuit conduits
  const wireW = Math.max(12, cellSize * 0.34);
  for (let colorIdx = 0; colorIdx < state.paths.length; colorIdx++) {
    const path = state.paths[colorIdx];
    if (path.length < 2) continue;
    const pal = FLOW_PALETTE[colorIdx % FLOW_PALETTE.length];
    const connected = state.connected[colorIdx];

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const tracePath = () => {
      ctx.beginPath();
      path.forEach(([r, c], i) => {
        const pt = cellCenter(r, c);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
    };

    // Outer neon bloom
    ctx.shadowColor = pal.glow;
    ctx.shadowBlur = connected ? 22 : 13;
    ctx.strokeStyle = pal.hex;
    ctx.lineWidth = wireW;
    tracePath();
    ctx.stroke();

    // Inner plasma core
    ctx.shadowBlur = 0;
    ctx.strokeStyle = connected ? pal.core : `${pal.core}cc`;
    ctx.lineWidth = wireW * 0.36;
    tracePath();
    ctx.stroke();

    // Traveling electric current dashes along completed circuits (or active trace!)
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = connected ? 0.65 : 0.45;
    ctx.lineWidth = Math.max(2, wireW * 0.16);
    ctx.setLineDash([8, 18]);
    ctx.lineDashOffset = -t * (connected ? 58 : 42);
    tracePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Active dragging cursor halo at the tip of active trace (also shown in demo cover!)
  if (state.activeColor !== -1 && state.paths[state.activeColor]?.length) {
    const path = state.paths[state.activeColor];
    const [tr, tc] = path[path.length - 1];
    const tip = cellCenter(tr, tc);
    const pal = FLOW_PALETTE[state.activeColor % FLOW_PALETTE.length];
    const pulseR = cellSize * (0.34 + 0.06 * Math.sin(t * 9));

    ctx.save();
    const grad = ctx.createRadialGradient(tip.x, tip.y, 2, tip.x, tip.y, pulseR * 1.65);
    grad.addColorStop(0, `${pal.core}cc`);
    grad.addColorStop(0.45, `${pal.hex}66`);
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, pulseR * 1.65, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, pulseR * 0.68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Draw glowing terminal endpoint sockets
  const nodeR = Math.max(14, cellSize * 0.34);
  for (const pair of lvl.pairs) {
    const pal = FLOW_PALETTE[pair.color % FLOW_PALETTE.length];
    const connected = state.connected[pair.color];
    const isAct = state.activeColor === pair.color;

    for (const [r, c] of [pair.start, pair.end]) {
      const pt = cellCenter(r, c);
      const scale = connected
        ? 1 + 0.045 * Math.sin(t * 5 + pair.color)
        : isAct
        ? 1.07
        : 1;

      ctx.save();
      // Connected radiant outer halo
      if (connected || isAct) {
        const halo = ctx.createRadialGradient(pt.x, pt.y, nodeR * 0.4, pt.x, pt.y, nodeR * 1.65);
        halo.addColorStop(0, `${pal.hex}75`);
        halo.addColorStop(1, 'transparent');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, nodeR * 1.65, 0, Math.PI * 2);
        ctx.fill();
      }

      // Metallic IC socket ring
      ctx.fillStyle = '#091326';
      ctx.strokeStyle = connected ? '#ffffff' : pal.hex;
      ctx.lineWidth = connected ? 3 : 2.4;
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = connected ? 18 : 10;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, nodeR * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Vibrant neon core
      ctx.shadowBlur = 0;
      const coreGrad = ctx.createRadialGradient(
        pt.x - nodeR * 0.25, pt.y - nodeR * 0.25, 1,
        pt.x, pt.y, nodeR * 0.82 * scale
      );
      coreGrad.addColorStop(0, pal.core);
      coreGrad.addColorStop(0.55, pal.hex);
      coreGrad.addColorStop(1, pal.glow);
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, nodeR * 0.78 * scale, 0, Math.PI * 2);
      ctx.fill();

      // Crisp inner shape emblem
      ctx.fillStyle = 'rgba(8, 15, 31, 0.75)';
      drawNodeGlyph(ctx, pt.x, pt.y, nodeR * 0.78 * scale, pal.shape);
      ctx.restore();
    }
  }

  // Expanding node completion pulse rings
  for (const p of state.pulses) {
    const a = Math.max(0, p.life / p.maxLife);
    const prog = 1 - a;
    const pt = cellCenter(p.r, p.c);
    ctx.save();
    ctx.strokeStyle = p.color;
    ctx.globalAlpha = a * 0.9;
    ctx.lineWidth = 3.2 * a + 0.8;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, nodeR + (p.maxR - nodeR) * prog, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Electric sparks
  for (const s of state.sparks) {
    const a = Math.max(0, s.life / s.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size * a + 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Victory electric banner overlay right over the energized board
  if (state.mode === 'victory') {
    ctx.save();
    ctx.fillStyle = 'rgba(6, 13, 28, 0.58)';
    drawRoundedRect(ctx, BOARD_LOGICAL * 0.14, BOARD_LOGICAL * 0.41, BOARD_LOGICAL * 0.72, 92, 18);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fb923c';
    ctx.font = '900 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('100% BOARD ENERGIZED', BOARD_LOGICAL / 2, BOARD_LOGICAL * 0.41 + 30);

    ctx.fillStyle = '#ffffff';
    ctx.font = '950 28px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`⚡ LEVEL ${lvl.id} CLEAR!`, BOARD_LOGICAL / 2, BOARD_LOGICAL * 0.41 + 66);
    ctx.restore();
  }
}

function drawBgPcb(dt) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  bgCtx.clearRect(0, 0, w, h);

  // Subtle ambient PCB trace grid
  bgCtx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
  bgCtx.lineWidth = 1;
  const step = 48;
  bgCtx.beginPath();
  for (let x = 0; x < w; x += step) {
    bgCtx.moveTo(x + 0.5, 0);
    bgCtx.lineTo(x + 0.5, h);
  }
  for (let y = 0; y < h; y += step) {
    bgCtx.moveTo(0, y + 0.5);
    bgCtx.lineTo(w, y + 0.5);
  }
  bgCtx.stroke();

  // Animated traveling data pulses
  for (const p of pcbPulses) {
    if (p.vertical) {
      p.y = (p.y + p.speed * dt) % 1.2;
      const x = Math.round((p.x * w) / step) * step + 0.5;
      const y1 = (p.y - p.len) * h;
      const y2 = p.y * h;
      const g = bgCtx.createLinearGradient(x, y1, x, y2);
      g.addColorStop(0, 'transparent');
      g.addColorStop(1, p.hue);
      bgCtx.strokeStyle = g;
      bgCtx.globalAlpha = 0.25;
      bgCtx.lineWidth = 2;
      bgCtx.beginPath();
      bgCtx.moveTo(x, y1);
      bgCtx.lineTo(x, y2);
      bgCtx.stroke();
    } else {
      p.x = (p.x + p.speed * dt) % 1.2;
      const y = Math.round((p.y * h) / step) * step + 0.5;
      const x1 = (p.x - p.len) * w;
      const x2 = p.x * w;
      const g = bgCtx.createLinearGradient(x1, y, x2, y);
      g.addColorStop(0, 'transparent');
      g.addColorStop(1, p.hue);
      bgCtx.strokeStyle = g;
      bgCtx.globalAlpha = 0.22;
      bgCtx.lineWidth = 2;
      bgCtx.beginPath();
      bgCtx.moveTo(x1, y);
      bgCtx.lineTo(x2, y);
      bgCtx.stroke();
    }
  }
  bgCtx.globalAlpha = 1;
}

// Initialize level 1 cleanly for background state
loadLevel(0, { silent: true });
state.mode = 'title';

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  state.time += dt;

  drawBgPcb(dt);

  for (let i = state.pulses.length - 1; i >= 0; i--) {
    state.pulses[i].life -= dt;
    if (state.pulses[i].life <= 0) state.pulses.splice(i, 1);
  }
  for (let i = state.sparks.length - 1; i >= 0; i--) {
    const s = state.sparks[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= 0.92;
    s.vy *= 0.92;
    s.life -= dt;
    if (s.life <= 0) state.sparks.splice(i, 1);
  }

  drawBoard();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// =========================================================================
// Verification & Cover Demo API
// =========================================================================
function runSelfTests() {
  const checks = [];
  const assert = (name, cond, detail = '') => {
    checks.push({ name, ok: Boolean(cond), detail });
    if (!cond) throw new Error(`Self-test failed [${name}]: ${detail}`);
  };

  try {
    clearAutoAdvance();

    // 1. Verify all 10 levels have valid paired endpoints inside bounds & 100% grid-covering solutions
    assert('ten_levels_present', LEVELS.length === 10, `count=${LEVELS.length}`);
    for (const lvl of LEVELS) {
      const seen = Array.from({ length: lvl.size }, () => Array(lvl.size).fill(-1));
      assert(`lvl_${lvl.id}_has_pairs`, lvl.pairs.length >= 5, `pairs=${lvl.pairs.length}`);
      lvl.solution.forEach((path, pIdx) => {
        assert(`lvl_${lvl.id}_p${pIdx}_len`, path.length >= 3, `len=${path.length}`);
        const [sr, sc] = path[0];
        const [er, ec] = path[path.length - 1];
        assert(
          `lvl_${lvl.id}_p${pIdx}_endpoints_in_bounds`,
          sr >= 0 && sr < lvl.size && sc >= 0 && sc < lvl.size &&
          er >= 0 && er < lvl.size && ec >= 0 && ec < lvl.size &&
          (sr !== er || sc !== ec),
          `start=(${sr},${sc}) end=(${er},${ec})`
        );
        path.forEach(([r, c], i) => {
          assert(`lvl_${lvl.id}_p${pIdx}_cell_valid`, seen[r][c] === -1, `overlap (${r},${c})`);
          seen[r][c] = pIdx;
          if (i > 0) {
            const d = Math.abs(r - path[i - 1][0]) + Math.abs(c - path[i - 1][1]);
            assert(`lvl_${lvl.id}_p${pIdx}_adj`, d === 1, `dist=${d}`);
          }
        });
      });
      for (let r = 0; r < lvl.size; r++) {
        for (let c = 0; c < lvl.size; c++) {
          assert(`lvl_${lvl.id}_full_cover`, seen[r][c] !== -1, `gap (${r},${c})`);
        }
      }
    }

    // 2. Tracing a valid path connects a flow pair
    shell.showGame();
    loadLevel(0, { silent: true });
    const sol0 = LEVELS[0].solution[0];
    assert('trace_start', startTrace(sol0[0][0], sol0[0][1]), 'startTrace failed');
    for (let i = 1; i < sol0.length; i++) {
      assert('trace_step', stepTraceCell(sol0[i][0], sol0[i][1]), `step ${i} failed`);
    }
    endTrace();
    const afterOne = computeStats();
    assert(
      'single_flow_connected',
      state.connected[0] === true && afterOne.connectedCount === 1,
      `connectedCount=${afterOne.connectedCount}`
    );

    // 3. Solving Level 1 programmatically via its verified solution triggers level clear
    for (let pIdx = 1; pIdx < LEVELS[0].solution.length; pIdx++) {
      const path = LEVELS[0].solution[pIdx];
      startTrace(path[0][0], path[0][1]);
      for (let i = 1; i < path.length; i++) {
        stepTraceCell(path[i][0], path[i][1]);
      }
      endTrace();
    }
    const finalStats = computeStats();
    assert(
      'level_1_cleared',
      state.levelCleared === true &&
      finalStats.connectedCount === LEVELS[0].pairs.length &&
      finalStats.fillPercent === 100,
      `cleared=${state.levelCleared}, flows=${finalStats.connectedCount}/${LEVELS[0].pairs.length}, fill=${finalStats.fillPercent}%`
    );

    // 4. Restore title screen cleanly
    clearAutoAdvance();
    state.silentTest = false;
    state.score = 0;
    loadLevel(0, { silent: true });
    state.mode = 'title';
    state.silentTest = false;
    shell.hideToast();
    shell.showTitle();

    return { ok: true, passed: true, checks };
  } catch (err) {
    clearAutoAdvance();
    state.mode = 'title';
    state.silentTest = false;
    shell.hideToast();
    shell.showTitle();
    return { ok: false, passed: false, error: err.message, checks };
  }
}

function startDemoForCover() {
  clearAutoAdvance();
  shell.showGame();
  fitBoardCanvas();
  shell.hideToast();
  loadLevel(4, { silent: false }); // Level 5 (6x6, 6 pairs — Neon Bridge)
  state.mode = 'demo';
  state.score = 2450;
  state.moves = 7;

  const lvl5 = LEVELS[4];
  // 4 vibrant glowing neon circuits already connected: 0 (Cyan), 1 (Amber), 3 (Magenta), 5 (Violet)
  for (const cIdx of [0, 1, 3, 5]) {
    state.paths[cIdx] = lvl5.solution[cIdx].map(([r, c]) => [r, c]);
    const pair = lvl5.pairs[cIdx];
    const pal = FLOW_PALETTE[cIdx % FLOW_PALETTE.length];
    spawnNodePulse(pair.end[0], pair.end[1], pal.hex, 50);
  }

  // 1 circuit (Flow 2 — Emerald) actively being traced 6 cells deep right across the center!
  state.paths[2] = lvl5.solution[2].slice(0, 6).map(([r, c]) => [r, c]);
  state.activeColor = 2;
  const tipCell = state.paths[2][state.paths[2].length - 1];
  const tipPos = cellCenter(tipCell[0], tipCell[1]);
  spawnSparks(tipPos.x, tipPos.y, FLOW_PALETTE[2].hex, 16, 85);

  updateHud();
  drawBoard();
}

window.__casualGame = {
  id: 'circuit-glow',
  runSelfTests,
  startDemoForCover,
};
