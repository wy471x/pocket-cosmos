/**
 * Bubble Reef — Ocean Coral Bubble Shooter
 * Pocket Cosmos Casual Arcade
 */

import { createCasualShell } from '../../../shared/casual-shell.js';

// ================= LOGICAL DIMENSIONS & HEX GRID CONSTANTS =================
const W = 520;
const H = 600;
const R = 21;
const D = R * 2;
const ROW_H = R * Math.sqrt(3); // ~36.373
const WALL_LEFT = 29;
const WALL_RIGHT = W - 29; // 491 -> fits 11 even bubbles (11 * 42 = 462)
const BASE_TOP_Y = 26;
const MAX_ROWS = 15;
const DANGER_Y = 486;
const LAUNCH_X = W / 2;
const LAUNCH_Y = 544;
const SWAP_X = 148;
const SWAP_Y = 550;
const SWAP_HIT_R = 34;
const LAUNCH_SPEED = 780;
const SHOTS_PER_DESCENT = 6;
const MIN_AIM_ANGLE = -Math.PI + 0.16;
const MAX_AIM_ANGLE = -0.16;

// 6 Vibrant Coral Pearl Colors
const COLORS = [
  { name: 'Coral', light: '#fda4af', mid: '#f43f5e', dark: '#9f1239', glow: 'rgba(244,63,94,0.55)', glyph: 'dot' },
  { name: 'Lagoon', light: '#99f6e4', mid: '#14b8a6', dark: '#115e59', glow: 'rgba(45,212,191,0.55)', glyph: 'ring' },
  { name: 'Sunburst', light: '#fde68a', mid: '#f59e0b', dark: '#92400e', glow: 'rgba(251,191,36,0.55)', glyph: 'star' },
  { name: 'Anemone', light: '#ddd6fe', mid: '#8b5cf6', dark: '#4c1d95', glow: 'rgba(167,139,250,0.55)', glyph: 'diamond' },
  { name: 'Azure', light: '#bae6fd', mid: '#0ea5e9', dark: '#075985', glow: 'rgba(56,189,248,0.55)', glyph: 'wave' },
  { name: 'Seafoam', light: '#bbf7d0', mid: '#22c55e', dark: '#166534', glow: 'rgba(74,222,128,0.55)', glyph: 'tri' },
];

// ================= AMBIENT DEEP-SEA BACKGROUND =================
const bgCanvas = document.getElementById('bg-canvas');
const bgCtx = bgCanvas.getContext('2d');
const bgBubbles = Array.from({ length: 34 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: 2 + Math.random() * 6,
  vy: 0.015 + Math.random() * 0.032,
  wobble: Math.random() * Math.PI * 2,
  alpha: 0.12 + Math.random() * 0.24,
}));

function resizeBg() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  bgCanvas.width = Math.floor(window.innerWidth * dpr);
  bgCanvas.height = Math.floor(window.innerHeight * dpr);
  bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resizeBg();
window.addEventListener('resize', resizeBg);

// ================= SHELL SETUP =================
const shell = createCasualShell({
  gameId: 'bubble-reef',
  title: 'Bubble Reef',
  icon: '🫧',
  kicker: 'POCKET COSMOS LAGOON',
  description: 'Aim luminescent coral pearls off bioluminescent reef walls, pop clusters of 3+, and trigger massive 2× avalanche drops before the coral tide descends.',
  ctaLabel: 'DIVE IN ➜',
  guides: [
    { title: '🎯 Bank & Aim', text: 'Aim with Mouse/Touch or Left/Right keys — bounce shots off reef walls.' },
    { title: '🔄 Pearl Swap', text: 'Press C or click the Next Pearl badge to swap your active color.' },
    { title: '🌊 2× Avalanches', text: 'Sever clusters from the coral ceiling to drop floating islands for 2× points!' },
    { title: '🐚 Reef Stages', text: 'Every 6 non-popping shots lowers the ceiling. Clear the reef for big bonuses!' },
  ],
  hudPills: [
    { id: 'score', label: 'SCORE', value: '0' },
    { id: 'stage', label: 'STAGE', value: '1' },
    { id: 'tide', label: 'TIDE', value: '6/6' },
    { id: 'best', label: 'BEST', value: '0' },
  ],
  saveKey: 'pc_bubble_reef_v1',
  defaultName: 'Reef Diver',
  extraColLabel: 'Stage',
  getEntryStats: (s) => `BEST SCORE ${s.bestScore.toLocaleString()} · DIVES ${s.plays}`,
  onStart: () => startNewGame(),
  onRestart: () => startNewGame(),
  onHome: () => {
    isPlaying = false;
    demoShowcase = false;
  },
});

const swapHudBtn = document.createElement('button');
swapHudBtn.className = 'pc-btn reef-swap-btn';
swapHudBtn.id = 'reef-btn-swap';
swapHudBtn.type = 'button';
swapHudBtn.textContent = '⇄ Swap (C)';
swapHudBtn.addEventListener('click', () => swapBubble());
shell.hudActions.prepend(swapHudBtn);

shell.stage.innerHTML = `
  <div class="reef-wrap">
    <div class="reef-canvas-shell">
      <canvas id="reef-canvas"></canvas>
    </div>
    <div class="reef-hint">Aim Mouse / ← → · Click or SPACE to Shoot · C to Swap Pearl</div>
  </div>
`;

const canvas = document.getElementById('reef-canvas');
const ctx = canvas.getContext('2d');

function setupCanvasDpr() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
setupCanvasDpr();
window.addEventListener('resize', setupCanvasDpr);

// ================= GAME STATE =================
let grid = Array.from({ length: MAX_ROWS }, (_, r) => Array(r % 2 === 1 ? 10 : 11).fill(-1));
let score = 0;
let stage = 1;
let ceilingOffsetRows = 0;
let visualCeilingY = BASE_TOP_Y;
let shotsUntilDrop = SHOTS_PER_DESCENT;
let aimAngle = -Math.PI / 2;
let currentColor = 0;
let nextColor = 1;
let activeProjectile = null;
let comboStreak = 0;
let isPlaying = false;
let isGameOver = false;
let demoShowcase = false;
let screenShake = 0;
let swapSpin = 0;
let keysHeld = { left: false, right: false };

// Effects & Ambient Canvas Entities
const popRings = [];
const particles = [];
const fallingBubbles = [];
const floatTexts = [];
const microBubbles = Array.from({ length: 28 }, () => ({
  x: WALL_LEFT + Math.random() * (WALL_RIGHT - WALL_LEFT),
  y: Math.random() * H,
  r: 1.5 + Math.random() * 3.8,
  vy: 14 + Math.random() * 26,
  phase: Math.random() * Math.PI * 2,
  alpha: 0.16 + Math.random() * 0.28,
}));

// ================= HEX GRID HELPERS =================
function maxCols(row) {
  return row % 2 === 1 ? 10 : 11;
}

function getCeilingY() {
  return BASE_TOP_Y + ceilingOffsetRows * ROW_H;
}

function createEmptyGrid() {
  return Array.from({ length: MAX_ROWS }, (_, r) => Array(maxCols(r)).fill(-1));
}

function inBounds(r, c) {
  return r >= 0 && r < MAX_ROWS && c >= 0 && c < maxCols(r);
}

function cellCenter(r, c, ceilY = getCeilingY()) {
  const shifted = r % 2 === 1;
  return {
    x: WALL_LEFT + R + c * D + (shifted ? R : 0),
    y: ceilY + R + r * ROW_H,
  };
}

function getNeighbors(r, c) {
  const even = r % 2 === 0;
  const dirs = even
    ? [
        [0, -1], [0, 1],
        [-1, -1], [-1, 0],
        [1, -1], [1, 0],
      ]
    : [
        [0, -1], [0, 1],
        [-1, 0], [-1, 1],
        [1, 0], [1, 1],
      ];
  const out = [];
  for (const [dr, dc] of dirs) {
    const nr = r + dr;
    const nc = c + dc;
    if (inBounds(nr, nc)) out.push({ r: nr, c: nc });
  }
  return out;
}

function countGridBubbles() {
  let count = 0;
  for (let r = 0; r < MAX_ROWS; r++) {
    for (let c = 0; c < maxCols(r); c++) {
      if (grid[r][c] >= 0) count++;
    }
  }
  return count;
}

function getPresentColors() {
  const set = new Set();
  for (let r = 0; r < MAX_ROWS; r++) {
    for (let c = 0; c < maxCols(r); c++) {
      if (grid[r][c] >= 0) set.add(grid[r][c]);
    }
  }
  return Array.from(set);
}

function pickNextColor() {
  const present = getPresentColors();
  if (!present.length) return Math.floor(Math.random() * COLORS.length);
  return present[Math.floor(Math.random() * present.length)];
}

function ensureShooterColorsValid() {
  const present = getPresentColors();
  if (!present.length) return;
  if (!present.includes(currentColor)) currentColor = present[Math.floor(Math.random() * present.length)];
  if (!present.includes(nextColor)) nextColor = present[Math.floor(Math.random() * present.length)];
}

// ================= STAGE GENERATOR =================
function populateStage(stageNum) {
  grid = createEmptyGrid();
  ceilingOffsetRows = 0;
  visualCeilingY = BASE_TOP_Y;
  shotsUntilDrop = SHOTS_PER_DESCENT;
  activeProjectile = null;

  const numRows = Math.min(7, 4 + Math.min(3, Math.floor((stageNum + 1) / 2)));
  const colorCount = COLORS.length;

  for (let r = 0; r < numRows; r++) {
    const cols = maxCols(r);
    for (let c = 0; c < cols; c++) {
      // Sculpt organic reef silhouettes on lower rows
      if (r >= numRows - 1 && stageNum % 2 === 1 && (c === 0 || c === cols - 1)) continue;
      if (r >= numRows - 2 && stageNum % 3 === 0 && Math.abs(c - cols / 2) < 1.2) continue;

      // Bias clusters so matching is satisfying and tactical
      let colIdx;
      if (c > 0 && grid[r][c - 1] >= 0 && Math.random() < 0.44) {
        colIdx = grid[r][c - 1];
      } else if (r > 0 && grid[r - 1][Math.min(c, maxCols(r - 1) - 1)] >= 0 && Math.random() < 0.34) {
        colIdx = grid[r - 1][Math.min(c, maxCols(r - 1) - 1)];
      } else {
        colIdx = Math.floor(Math.random() * colorCount);
      }
      grid[r][c] = colIdx;
    }
  }

  // Ensure row 0 has solid coral anchor coverage
  for (let c = 0; c < maxCols(0); c++) {
    if (grid[0][c] < 0) grid[0][c] = Math.floor(Math.random() * colorCount);
  }

  // Prune any accidental unanchored bubbles during generation
  const anchored = findAnchoredSet();
  for (let r = 0; r < MAX_ROWS; r++) {
    for (let c = 0; c < maxCols(r); c++) {
      if (grid[r][c] >= 0 && !anchored.has(`${r},${c}`)) grid[r][c] = -1;
    }
  }

  currentColor = pickNextColor();
  nextColor = pickNextColor();
  updateHud();
}

function updateHud() {
  const best = Math.max(score, shell.getSave().bestScore || 0);
  shell.setHud('score', score.toLocaleString());
  shell.setHud('stage', stage);
  shell.setHud('tide', `${shotsUntilDrop}/${SHOTS_PER_DESCENT}`);
  shell.setHud('best', best.toLocaleString());
}

function startNewGame({ silent = false } = {}) {
  score = 0;
  stage = 1;
  comboStreak = 0;
  isGameOver = false;
  isPlaying = true;
  demoShowcase = false;
  aimAngle = -Math.PI / 2;
  popRings.length = 0;
  particles.length = 0;
  fallingBubbles.length = 0;
  floatTexts.length = 0;
  populateStage(1);
  if (!silent) shell.audio.pop(520);
}

// ================= MATCHING & FLOATING AVALANCHE LOGIC =================
function findMatchCluster(startR, startC) {
  if (!inBounds(startR, startC)) return [];
  const targetColor = grid[startR][startC];
  if (targetColor < 0) return [];

  const visited = new Set([`${startR},${startC}`]);
  const queue = [{ r: startR, c: startC }];
  const cluster = [];

  while (queue.length) {
    const cur = queue.shift();
    cluster.push(cur);
    for (const nb of getNeighbors(cur.r, cur.c)) {
      const key = `${nb.r},${nb.c}`;
      if (!visited.has(key) && grid[nb.r][nb.c] === targetColor) {
        visited.add(key);
        queue.push(nb);
      }
    }
  }
  return cluster;
}

function findAnchoredSet() {
  const anchored = new Set();
  const queue = [];
  for (let c = 0; c < maxCols(0); c++) {
    if (grid[0][c] >= 0) {
      const key = `0,${c}`;
      anchored.add(key);
      queue.push({ r: 0, c });
    }
  }
  while (queue.length) {
    const cur = queue.shift();
    for (const nb of getNeighbors(cur.r, cur.c)) {
      const key = `${nb.r},${nb.c}`;
      if (!anchored.has(key) && grid[nb.r][nb.c] >= 0) {
        anchored.add(key);
        queue.push(nb);
      }
    }
  }
  return anchored;
}

function spawnPopEffect(x, y, colorIdx, big = false) {
  const col = COLORS[colorIdx % COLORS.length];
  popRings.push({ x, y, r: R * 0.65, maxR: R * (big ? 2.4 : 1.9), color: col.light, life: 1 });
  const count = big ? 12 : 8;
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const spd = 70 + Math.random() * (big ? 150 : 105);
    particles.push({
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 20,
      r: 2.2 + Math.random() * 3.4,
      color: i % 2 === 0 ? col.light : col.mid,
      life: 1,
      decay: 1.5 + Math.random() * 0.8,
      gravity: 160,
    });
  }
}

function dropFloatingBubbles({ silent = false } = {}) {
  const anchored = findAnchoredSet();
  const dropped = [];
  const ceilY = getCeilingY();

  for (let r = 0; r < MAX_ROWS; r++) {
    for (let c = 0; c < maxCols(r); c++) {
      const colorIdx = grid[r][c];
      if (colorIdx >= 0 && !anchored.has(`${r},${c}`)) {
        grid[r][c] = -1;
        const pos = cellCenter(r, c, ceilY);
        dropped.push({ r, c, colorIdx, x: pos.x, y: pos.y });
        fallingBubbles.push({
          x: pos.x,
          y: pos.y,
          vx: (Math.random() - 0.5) * 140,
          vy: -60 - Math.random() * 80,
          colorIdx,
          rot: 0,
        });
      }
    }
  }

  if (dropped.length) {
    // 2x bonus points per dropped avalanche bubble!
    const bonusPerBubble = 40 * 2;
    const avalanchePts = dropped.length * bonusPerBubble;
    score += avalanchePts;

    if (!silent) {
      const avgX = dropped.reduce((s, d) => s + d.x, 0) / dropped.length;
      const avgY = dropped.reduce((s, d) => s + d.y, 0) / dropped.length;
      floatTexts.push({
        x: Math.max(85, Math.min(W - 85, avgX)),
        y: avgY,
        vy: -54,
        text: `2× DROP +${avalanchePts}`,
        color: '#fbbf24',
        life: 1.35,
        scale: 1.15,
      });
      shell.audio.combo(Math.min(7, comboStreak + 2));
      if (dropped.length >= 3) {
        shell.showToast(`🌊 AVALANCHE! ${dropped.length} bubbles dropped for +${avalanchePts}!`);
      }
    }
  }

  return dropped;
}

function resolveMatchesAt(r, c, { silent = false } = {}) {
  const cluster = findMatchCluster(r, c);
  if (cluster.length < 3) {
    comboStreak = 0;
    return { popped: 0, dropped: 0, points: 0 };
  }

  const colorIdx = grid[r][c];
  const ceilY = getCeilingY();
  let sumX = 0;
  let sumY = 0;
  for (const cell of cluster) {
    grid[cell.r][cell.c] = -1;
    const pos = cellCenter(cell.r, cell.c, ceilY);
    sumX += pos.x;
    sumY += pos.y;
    if (!silent) spawnPopEffect(pos.x, pos.y, colorIdx, cluster.length >= 5);
  }

  comboStreak += 1;
  const basePts = cluster.length * 40 + Math.max(0, cluster.length - 3) * 25 + (comboStreak - 1) * 30;
  score += basePts;

  if (!silent) {
    const cx = sumX / cluster.length;
    const cy = sumY / cluster.length;
    floatTexts.push({
      x: Math.max(70, Math.min(W - 70, cx)),
      y: cy,
      vy: -46,
      text: `+${basePts}`,
      color: '#ccfbf1',
      life: 1.1,
      scale: cluster.length >= 5 ? 1.15 : 1,
    });
    shell.audio.combo(Math.min(7, comboStreak - 1));
    screenShake = Math.min(6, 2 + cluster.length * 0.5);
  }

  const dropped = dropFloatingBubbles({ silent });
  return { popped: cluster.length, dropped: dropped.length, points: basePts + dropped.length * 80 };
}

// ================= SHOOTING & SNAPPING =================
function launchBubble(angle = aimAngle, { silent = false } = {}) {
  if (isGameOver) return null;
  if (demoShowcase) {
    demoShowcase = false;
    activeProjectile = null;
  }
  if (activeProjectile) return null;
  const clamped = Math.max(MIN_AIM_ANGLE, Math.min(MAX_AIM_ANGLE, angle));
  aimAngle = clamped;
  activeProjectile = {
    x: LAUNCH_X + Math.cos(clamped) * 24,
    y: LAUNCH_Y + Math.sin(clamped) * 24,
    vx: Math.cos(clamped) * LAUNCH_SPEED,
    vy: Math.sin(clamped) * LAUNCH_SPEED,
    colorIdx: currentColor,
    trail: [],
  };
  currentColor = nextColor;
  nextColor = pickNextColor();
  if (!silent) shell.audio.pop(460);
  return activeProjectile;
}

function swapBubble({ silent = false } = {}) {
  if (isGameOver) return;
  if (demoShowcase) demoShowcase = false;
  const tmp = currentColor;
  currentColor = nextColor;
  nextColor = tmp;
  swapSpin = 1;
  if (!silent) shell.audio.pop(620);
}

function findBestSnapCell(px, py) {
  const ceilY = getCeilingY();
  const estRow = Math.max(0, Math.min(MAX_ROWS - 1, Math.round((py - ceilY - R) / ROW_H)));
  let best = null;
  let bestDist = Infinity;

  const isAnchoredCandidate = (r, c) => {
    if (r === 0) return true;
    return getNeighbors(r, c).some((nb) => grid[nb.r][nb.c] >= 0);
  };

  // Search local neighborhood first
  for (let r = Math.max(0, estRow - 2); r <= Math.min(MAX_ROWS - 1, estRow + 2); r++) {
    for (let c = 0; c < maxCols(r); c++) {
      if (grid[r][c] >= 0) continue;
      if (!isAnchoredCandidate(r, c)) continue;
      const pos = cellCenter(r, c, ceilY);
      const d = Math.hypot(px - pos.x, py - pos.y);
      if (d < bestDist) {
        bestDist = d;
        best = { r, c };
      }
    }
  }

  // Fallback across whole board if needed
  if (!best) {
    for (let r = 0; r < MAX_ROWS; r++) {
      for (let c = 0; c < maxCols(r); c++) {
        if (grid[r][c] >= 0) continue;
        const pos = cellCenter(r, c, ceilY);
        const d = Math.hypot(px - pos.x, py - pos.y);
        if (d < bestDist) {
          bestDist = d;
          best = { r, c };
        }
      }
    }
  }
  return best;
}

function checkDangerLine() {
  const ceilY = getCeilingY();
  for (let r = 0; r < MAX_ROWS; r++) {
    for (let c = 0; c < maxCols(r); c++) {
      if (grid[r][c] >= 0) {
        const pos = cellCenter(r, c, ceilY);
        if (pos.y + R >= DANGER_Y) return true;
      }
    }
  }
  return false;
}

function triggerGameOver() {
  if (isGameOver) return;
  isGameOver = true;
  activeProjectile = null;
  shell.audio.fail();
  setTimeout(() => {
    if (!isGameOver || !isPlaying) return;
    shell.recordResult({
      score,
      extra: `Stage ${stage}`,
      stage,
      cleared: stage > 1,
      tag: 'REEF TIDE OVERFLOW',
      heading: `Stage ${stage} Complete`,
      summary: `Score ${score.toLocaleString()} · Reached Stage ${stage}`,
    });
  }, 360);
}

function landProjectile(proj) {
  const snap = findBestSnapCell(proj.x, proj.y);
  activeProjectile = null;
  if (!snap) {
    triggerGameOver();
    return;
  }

  grid[snap.r][snap.c] = proj.colorIdx;
  const res = resolveMatchesAt(snap.r, snap.c);

  if (res.popped === 0) {
    shell.audio.pop(290);
    shotsUntilDrop -= 1;
    if (shotsUntilDrop <= 0) {
      shotsUntilDrop = SHOTS_PER_DESCENT;
      ceilingOffsetRows += 1;
      screenShake = 5;
      shell.audio.tone(180, 0.22, 'triangle', 0.12, 120);
      shell.showToast('🌊 Coral tide lowered!');
    }
  } else {
    shotsUntilDrop = SHOTS_PER_DESCENT;
  }

  // Stage Clear check!
  if (countGridBubbles() === 0) {
    const clearBonus = 500 * stage;
    score += clearBonus;
    shell.audio.win();
    for (let i = 0; i < 6; i++) {
      spawnPopEffect(90 + i * 68, 170 + (i % 2) * 55, i, true);
    }
    shell.showToast(`🌟 STAGE ${stage} CLEARED! +${clearBonus} Reef Bonus!`);
    stage += 1;
    populateStage(stage);
    return;
  }

  ensureShooterColorsValid();
  updateHud();

  if (checkDangerLine()) {
    triggerGameOver();
  }
}

// ================= RAYCAST TRAJECTORY PREVIEW =================
function computeTrajectory(angle) {
  const ceilY = getCeilingY();
  const points = [{ x: LAUNCH_X, y: LAUNCH_Y }];
  let x = LAUNCH_X;
  let y = LAUNCH_Y;
  let dx = Math.cos(angle);
  let dy = Math.sin(angle);
  const step = 6;
  const maxSteps = 210;
  let bounces = 0;

  for (let i = 0; i < maxSteps; i++) {
    x += dx * step;
    y += dy * step;

    if (x <= WALL_LEFT + R) {
      x = WALL_LEFT + R + (WALL_LEFT + R - x);
      dx = -dx;
      bounces++;
      points.push({ x: WALL_LEFT + R, y });
    } else if (x >= WALL_RIGHT - R) {
      x = WALL_RIGHT - R - (x - (WALL_RIGHT - R));
      dx = -dx;
      bounces++;
      points.push({ x: WALL_RIGHT - R, y });
    }

    if (y <= ceilY + R) {
      points.push({ x, y: ceilY + R });
      break;
    }

    let hit = false;
    for (let r = 0; r < MAX_ROWS && !hit; r++) {
      for (let c = 0; c < maxCols(r); c++) {
        if (grid[r][c] < 0) continue;
        const pos = cellCenter(r, c, ceilY);
        if (Math.hypot(x - pos.x, y - pos.y) <= R * 1.84) {
          hit = true;
          break;
        }
      }
    }
    if (hit) {
      points.push({ x, y });
      break;
    }
    if (bounces > 2) break;
  }

  if (points.length === 1) points.push({ x, y });
  return points;
}

// ================= POINTER & KEYBOARD CONTROLS =================
function clientToLogical(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * W,
    y: ((clientY - rect.top) / rect.height) * H,
  };
}

function aimAtPoint(lx, ly) {
  const dx = lx - LAUNCH_X;
  const dy = Math.min(-18, ly - LAUNCH_Y);
  const ang = Math.atan2(dy, dx);
  aimAngle = Math.max(MIN_AIM_ANGLE, Math.min(MAX_AIM_ANGLE, ang));
}

canvas.addEventListener('pointermove', (e) => {
  if (!isPlaying || isGameOver || demoShowcase) return;
  const pt = clientToLogical(e.clientX, e.clientY);
  aimAtPoint(pt.x, pt.y);
});

canvas.addEventListener('pointerdown', (e) => {
  if (!isPlaying || isGameOver || shell.isModalOpen()) return;
  const pt = clientToLogical(e.clientX, e.clientY);
  if (Math.hypot(pt.x - SWAP_X, pt.y - SWAP_Y) <= SWAP_HIT_R) {
    swapBubble();
    return;
  }
  aimAtPoint(pt.x, pt.y);
  launchBubble(aimAngle);
});

window.addEventListener('keydown', (e) => {
  if (!isPlaying || isGameOver || shell.isModalOpen()) return;
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
    keysHeld.left = true;
    e.preventDefault();
  } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
    keysHeld.right = true;
    e.preventDefault();
  } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    e.preventDefault();
    launchBubble(aimAngle);
  } else if (e.code === 'KeyC' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    e.preventDefault();
    swapBubble();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysHeld.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keysHeld.right = false;
});

// ================= RENDERING =================
function drawPearlBubble(x, y, radius, colorIdx, alpha = 1) {
  const col = COLORS[colorIdx % COLORS.length];
  ctx.save();
  ctx.globalAlpha = alpha;

  // Soft outer bioluminescent aura
  ctx.shadowColor = col.glow;
  ctx.shadowBlur = 10;

  // Main glossy pearl sphere
  const grad = ctx.createRadialGradient(
    x - radius * 0.34,
    y - radius * 0.36,
    radius * 0.1,
    x,
    y,
    radius,
  );
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.22, col.light);
  grad.addColorStop(0.68, col.mid);
  grad.addColorStop(1, col.dark);

  ctx.beginPath();
  ctx.arc(x, y, radius - 0.6, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.shadowBlur = 0;

  // Rim highlight
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.stroke();

  // Subtle translucent motif inside each pearl for extra clarity
  ctx.save();
  ctx.translate(x, y + radius * 0.08);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1.5;
  if (col.glyph === 'ring') {
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.34, 0, Math.PI * 2);
    ctx.stroke();
  } else if (col.glyph === 'diamond') {
    const s = radius * 0.36;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s, 0);
    ctx.lineTo(0, s);
    ctx.lineTo(-s, 0);
    ctx.closePath();
    ctx.stroke();
  } else if (col.glyph === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * radius * 0.38, Math.sin(a) * radius * 0.38);
    }
    ctx.stroke();
  } else if (col.glyph === 'tri') {
    const s = radius * 0.34;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.9, s * 0.75);
    ctx.lineTo(-s * 0.9, s * 0.75);
    ctx.closePath();
    ctx.stroke();
  } else if (col.glyph === 'wave') {
    ctx.beginPath();
    ctx.arc(-radius * 0.16, 0, radius * 0.18, Math.PI, 0);
    ctx.arc(radius * 0.16, 0, radius * 0.18, 0, Math.PI);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Top-left crescent specular highlight
  ctx.save();
  ctx.translate(x - radius * 0.33, y - radius * 0.36);
  ctx.rotate(-0.55);
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 0.28, radius * 0.15, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.fill();
  ctx.restore();

  // Bottom caustic bounce light
  ctx.beginPath();
  ctx.arc(x + radius * 0.24, y + radius * 0.34, radius * 0.14, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.fill();

  ctx.restore();
}

function drawLagoonBackdrop(timeSec) {
  // Deep lagoon ocean gradient
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#072a40');
  bg.addColorStop(0.5, '#072035');
  bg.addColorStop(1, '#041322');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Volumetric swaying underwater light rays
  ctx.save();
  for (let i = 0; i < 5; i++) {
    const sway = Math.sin(timeSec * 0.55 + i * 1.4) * 28;
    const topX = 65 + i * 102 + sway * 0.5;
    const rayW = 48 + (i % 2) * 26;
    const g = ctx.createLinearGradient(topX, 0, topX + 60, H * 0.88);
    g.addColorStop(0, 'rgba(45, 212, 191, 0.14)');
    g.addColorStop(0.55, 'rgba(56, 189, 248, 0.05)');
    g.addColorStop(1, 'rgba(6, 26, 43, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(topX - rayW * 0.4, 0);
    ctx.lineTo(topX + rayW * 0.4, 0);
    ctx.lineTo(topX + rayW * 1.55 + sway, H);
    ctx.lineTo(topX - rayW * 0.55 + sway, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Ambient drifting micro-bubbles
  for (const b of microBubbles) {
    const bx = b.x + Math.sin(timeSec * 1.6 + b.phase) * 4;
    ctx.beginPath();
    ctx.arc(bx, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(153, 246, 228, ${b.alpha})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 255, 255, ${b.alpha * 0.9})`;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // Reef coral side walls
  const drawWall = (x, width, flip) => {
    const wg = ctx.createLinearGradient(x, 0, x + width, 0);
    wg.addColorStop(flip ? 1 : 0, '#041423');
    wg.addColorStop(flip ? 0 : 1, 'rgba(13, 62, 88, 0.72)');
    ctx.fillStyle = wg;
    ctx.fillRect(x, 0, width, H);

    ctx.strokeStyle = 'rgba(45, 212, 191, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const edgeX = flip ? x : x + width;
    ctx.moveTo(edgeX, 0);
    ctx.lineTo(edgeX, H);
    ctx.stroke();
  };
  drawWall(0, WALL_LEFT, false);
  drawWall(WALL_RIGHT, W - WALL_RIGHT, true);

  // Subtle swaying kelp accents at bottom corners
  ctx.save();
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.22)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  const kelpPositions = [42, 62, W - 44, W - 64];
  kelpPositions.forEach((kx, idx) => {
    const sw = Math.sin(timeSec * 1.3 + idx * 1.7) * 10;
    ctx.beginPath();
    ctx.moveTo(kx, H);
    ctx.quadraticCurveTo(kx + sw, H - 55, kx - sw * 0.6, H - 95 - (idx % 2) * 24);
    ctx.stroke();
  });
  ctx.restore();
}

function drawCoralCeiling(ceilY) {
  const cg = ctx.createLinearGradient(0, 0, 0, ceilY);
  cg.addColorStop(0, '#041220');
  cg.addColorStop(1, '#114460');
  ctx.fillStyle = cg;
  ctx.fillRect(WALL_LEFT, 0, WALL_RIGHT - WALL_LEFT, ceilY);

  // Glowing coral rim along ceiling bottom
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 3;
  ctx.shadowColor = 'rgba(45, 212, 191, 0.75)';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(WALL_LEFT, ceilY);
  ctx.lineTo(WALL_RIGHT, ceilY);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Decorative scalloped coral rivets
  ctx.fillStyle = 'rgba(251, 191, 36, 0.42)';
  for (let x = WALL_LEFT + 22; x < WALL_RIGHT - 10; x += 42) {
    ctx.beginPath();
    ctx.arc(x, ceilY - 8, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrajectory(timeSec) {
  if (activeProjectile && !demoShowcase) return;
  const pts = computeTrajectory(aimAngle);
  if (pts.length < 2) return;

  const col = COLORS[currentColor % COLORS.length];
  ctx.save();

  // Soft laser glow line
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.strokeStyle = col.glow;
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.25;
  ctx.stroke();

  // Animated marching pearl dots along the bounce trajectory
  ctx.globalAlpha = 0.92;
  const dotSpacing = 17;
  let carry = (timeSec * 65) % dotSpacing;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 1) continue;
    const ux = (b.x - a.x) / segLen;
    const uy = (b.y - a.y) / segLen;
    let dist = carry;
    while (dist < segLen) {
      const dx = a.x + ux * dist;
      const dy = a.y + uy * dist;
      ctx.beginPath();
      ctx.arc(dx, dy, 3.3, 0, Math.PI * 2);
      ctx.fillStyle = col.light;
      ctx.shadowColor = col.mid;
      ctx.shadowBlur = 8;
      ctx.fill();
      dist += dotSpacing;
    }
    carry = dist - segLen;
  }

  // Target landing ring preview at end of ray
  const end = pts[pts.length - 1];
  ctx.beginPath();
  ctx.arc(end.x, end.y, R * 0.72, 0, Math.PI * 2);
  ctx.strokeStyle = col.light;
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawLauncher(timeSec) {
  // Danger current line
  ctx.save();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.36)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([8, 8]);
  ctx.lineDashOffset = -timeSec * 18;
  ctx.beginPath();
  ctx.moveTo(WALL_LEFT + 4, DANGER_Y);
  ctx.lineTo(WALL_RIGHT - 4, DANGER_Y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Launcher pedestal
  ctx.save();
  const baseGrad = ctx.createRadialGradient(LAUNCH_X, LAUNCH_Y + 6, 8, LAUNCH_X, LAUNCH_Y + 6, 48);
  baseGrad.addColorStop(0, 'rgba(45, 212, 191, 0.38)');
  baseGrad.addColorStop(1, 'rgba(6, 26, 43, 0.82)');
  ctx.beginPath();
  ctx.arc(LAUNCH_X, LAUNCH_Y + 4, 44, Math.PI, 0);
  ctx.fillStyle = baseGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Rotating bioluminescent turret barrel
  ctx.translate(LAUNCH_X, LAUNCH_Y);
  ctx.rotate(aimAngle + Math.PI / 2);
  ctx.fillStyle = '#0e3c57';
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-14, -46, 28, 36, 10);
  ctx.fill();
  ctx.stroke();
  // Gold muzzle ring
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(-15, -45, 30, 5);
  ctx.restore();

  // Active pearl inside launcher
  if (!activeProjectile || demoShowcase) {
    drawPearlBubble(LAUNCH_X, LAUNCH_Y, R, currentColor, 1);
  }

  // Next-bubble Swap Badge (left of launcher)
  ctx.save();
  ctx.translate(SWAP_X, SWAP_Y);
  if (swapSpin > 0) {
    ctx.rotate(swapSpin * Math.PI);
  }
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(6, 26, 43, 0.86)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  drawPearlBubble(0, 0, 15, nextColor, 1);
  ctx.restore();

  ctx.save();
  ctx.font = '800 10px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('SWAP [C]', SWAP_X, SWAP_Y + 39);
  ctx.restore();

  // Tide countdown pips (right of launcher)
  const tideX = W - 148;
  const tideY = 548;
  ctx.save();
  ctx.font = '800 10px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#99f6e4';
  ctx.fillText('TIDE DROP', tideX, tideY + 24);
  for (let i = 0; i < SHOTS_PER_DESCENT; i++) {
    const px = tideX - ((SHOTS_PER_DESCENT - 1) * 14) / 2 + i * 14;
    const active = i < shotsUntilDrop;
    ctx.beginPath();
    ctx.arc(px, tideY, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = active ? (shotsUntilDrop <= 2 ? '#fb7185' : '#2dd4bf') : 'rgba(255,255,255,0.14)';
    ctx.fill();
    if (active) {
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ================= MAIN UPDATE & RENDER LOOP =================
let lastTs = performance.now();
function loop(now) {
  const dt = Math.min(0.035, (now - lastTs) / 1000);
  lastTs = now;
  const timeSec = now / 1000;

  // Ambient page background bubbles
  const bw = window.innerWidth;
  const bh = window.innerHeight;
  bgCtx.clearRect(0, 0, bw, bh);
  for (const b of bgBubbles) {
    b.y -= b.vy * dt;
    if (b.y < -0.05) {
      b.y = 1.05;
      b.x = Math.random();
    }
    const px = b.x * bw + Math.sin(timeSec * 1.2 + b.wobble) * 10;
    const py = b.y * bh;
    bgCtx.beginPath();
    bgCtx.arc(px, py, b.r, 0, Math.PI * 2);
    bgCtx.fillStyle = `rgba(45, 212, 191, ${b.alpha})`;
    bgCtx.fill();
    bgCtx.strokeStyle = `rgba(255, 255, 255, ${b.alpha * 0.8})`;
    bgCtx.lineWidth = 0.8;
    bgCtx.stroke();
  }

  // Update canvas micro-bubbles
  for (const mb of microBubbles) {
    mb.y -= mb.vy * dt;
    if (mb.y < -8) {
      mb.y = H + 8;
      mb.x = WALL_LEFT + Math.random() * (WALL_RIGHT - WALL_LEFT);
    }
  }

  // Keyboard aiming
  if (isPlaying && !isGameOver && !demoShowcase) {
    const turnSpeed = 1.65;
    if (keysHeld.left) aimAngle = Math.max(MIN_AIM_ANGLE, aimAngle - turnSpeed * dt);
    if (keysHeld.right) aimAngle = Math.min(MAX_AIM_ANGLE, aimAngle + turnSpeed * dt);
  }

  if (swapSpin > 0) swapSpin = Math.max(0, swapSpin - dt * 5);
  if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 18);

  // Smooth ceiling drop visual interpolation
  const targetCeilY = getCeilingY();
  visualCeilingY += (targetCeilY - visualCeilingY) * Math.min(1, dt * 12);

  // Substep active projectile physics
  if (activeProjectile && !demoShowcase) {
    const dist = Math.hypot(activeProjectile.vx, activeProjectile.vy) * dt;
    const substeps = Math.max(1, Math.ceil(dist / (R * 0.35)));
    const subDt = dt / substeps;
    let landed = false;

    for (let s = 0; s < substeps; s++) {
      activeProjectile.x += activeProjectile.vx * subDt;
      activeProjectile.y += activeProjectile.vy * subDt;

      // Wall bounce
      if (activeProjectile.x <= WALL_LEFT + R) {
        activeProjectile.x = WALL_LEFT + R + (WALL_LEFT + R - activeProjectile.x);
        activeProjectile.vx = Math.abs(activeProjectile.vx);
        shell.audio.pop(580);
      } else if (activeProjectile.x >= WALL_RIGHT - R) {
        activeProjectile.x = WALL_RIGHT - R - (activeProjectile.x - (WALL_RIGHT - R));
        activeProjectile.vx = -Math.abs(activeProjectile.vx);
        shell.audio.pop(580);
      }

      // Ceiling collision
      if (activeProjectile.y <= targetCeilY + R) {
        activeProjectile.y = targetCeilY + R;
        landed = true;
        break;
      }

      // Occupied bubble collision
      for (let r = 0; r < MAX_ROWS && !landed; r++) {
        for (let c = 0; c < maxCols(r); c++) {
          if (grid[r][c] < 0) continue;
          const pos = cellCenter(r, c, targetCeilY);
          if (Math.hypot(activeProjectile.x - pos.x, activeProjectile.y - pos.y) <= R * 1.84) {
            landed = true;
            break;
          }
        }
      }
      if (landed) break;
    }

    if (activeProjectile) {
      activeProjectile.trail.push({ x: activeProjectile.x, y: activeProjectile.y });
      if (activeProjectile.trail.length > 9) activeProjectile.trail.shift();
    }
    if (landed && activeProjectile) landProjectile(activeProjectile);
  }

  // Update falling avalanche bubbles
  for (let i = fallingBubbles.length - 1; i >= 0; i--) {
    const fb = fallingBubbles[i];
    fb.vy += 680 * dt;
    fb.x += fb.vx * dt;
    fb.y += fb.vy * dt;
    if (Math.random() < 0.35) {
      particles.push({
        x: fb.x,
        y: fb.y,
        vx: (Math.random() - 0.5) * 40,
        vy: -20,
        r: 2.2,
        color: COLORS[fb.colorIdx % COLORS.length].light,
        life: 0.7,
        decay: 1.8,
        gravity: 40,
      });
    }
    if (fb.y > H + R) {
      fallingBubbles.splice(i, 1);
    }
  }

  // Update pop rings, particles, float texts (keep gentle shimmer in demoShowcase)
  if (!demoShowcase) {
    for (let i = popRings.length - 1; i >= 0; i--) {
      const pr = popRings[i];
      pr.life -= dt * 2.8;
      if (pr.life <= 0) popRings.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= p.decay * dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.life -= dt * 1.1;
      if (ft.life <= 0) {
        floatTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
    }
  }

  // ===== DRAW CANVAS =====
  ctx.save();
  if (screenShake > 0.2) {
    ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
  }

  drawLagoonBackdrop(timeSec);
  drawCoralCeiling(visualCeilingY);

  // Draw hex grid bubbles
  for (let r = 0; r < MAX_ROWS; r++) {
    for (let c = 0; c < maxCols(r); c++) {
      const colorIdx = grid[r][c];
      if (colorIdx < 0) continue;
      const pos = cellCenter(r, c, visualCeilingY);
      drawPearlBubble(pos.x, pos.y, R, colorIdx, 1);
    }
  }

  // Draw wall-bounce trajectory preview
  drawTrajectory(timeSec);

  // Draw active projectile + wake trail
  if (activeProjectile) {
    const col = COLORS[activeProjectile.colorIdx % COLORS.length];
    activeProjectile.trail.forEach((tp, idx) => {
      const frac = (idx + 1) / activeProjectile.trail.length;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, R * 0.45 * frac, 0, Math.PI * 2);
      ctx.fillStyle = col.glow;
      ctx.globalAlpha = frac * 0.45;
      ctx.fill();
      ctx.globalAlpha = 1;
    });
    drawPearlBubble(activeProjectile.x, activeProjectile.y, R, activeProjectile.colorIdx, 1);
  }

  // Draw falling avalanche bubbles
  for (const fb of fallingBubbles) {
    drawPearlBubble(fb.x, fb.y, R, fb.colorIdx, 0.92);
  }

  // Draw pop rings
  for (const pr of popRings) {
    const progress = 1 - pr.life;
    const rad = pr.r + (pr.maxR - pr.r) * progress;
    ctx.save();
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, rad, 0, Math.PI * 2);
    ctx.strokeStyle = pr.color;
    ctx.globalAlpha = Math.max(0, pr.life);
    ctx.lineWidth = 3 * pr.life;
    ctx.shadowColor = pr.color;
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.restore();
  }

  // Draw sparkling splash particles
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Draw launcher, next-bubble swap badge & tide pips
  drawLauncher(timeSec);

  // Draw floating score popups
  for (const ft of floatTexts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, ft.life * 1.2));
    ctx.font = `900 ${Math.round(18 * ft.scale)}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = ft.color;
    ctx.shadowColor = 'rgba(4, 14, 26, 0.95)';
    ctx.shadowBlur = 8;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  ctx.restore();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ================= SELF-TESTS & COVER DEMO API =================
window.__casualGame = {
  id: 'bubble-reef',

  runSelfTests() {
    const results = [];
    const assert = (name, cond, detail = '') => {
      results.push({ name, pass: Boolean(cond), detail });
      if (!cond) throw new Error(`Bubble Reef self-test failed: ${name} (${detail})`);
    };

    try {
      shell.showGame();

      // 1. Hex grid populates top rows
      startNewGame({ silent: true });
      const row0Count = grid[0].filter((c) => c >= 0).length;
      const totalPopulated = countGridBubbles();
      assert('hex-grid-populates-top-rows', row0Count === maxCols(0) && totalPopulated > 25, `row0=${row0Count}, total=${totalPopulated}`);

      // 2. Launching a bubble sets projectile velocity
      const proj = launchBubble(-Math.PI / 3, { silent: true });
      const speed = proj ? Math.hypot(proj.vx, proj.vy) : 0;
      assert('launch-sets-projectile-velocity', Boolean(proj) && speed > 500 && proj.vy < 0, `vx=${proj?.vx?.toFixed(1)}, vy=${proj?.vy?.toFixed(1)}`);
      activeProjectile = null;

      // 3. 3-match cluster detection pops bubbles & awards score
      grid = createEmptyGrid();
      score = 0;
      comboStreak = 0;
      grid[0][0] = 2;
      grid[0][1] = 2;
      grid[0][2] = 2;
      grid[0][4] = 1; // keep unrelated bubble intact
      const matchRes = resolveMatchesAt(0, 2, { silent: true });
      assert(
        'three-match-pops-and-scores',
        matchRes.popped === 3 && grid[0][0] === -1 && grid[0][1] === -1 && grid[0][2] === -1 && grid[0][4] === 1 && score > 0,
        `popped=${matchRes.popped}, score=${score}`,
      );

      // 4. Floating island drop detection removes unanchored bubbles
      grid = createEmptyGrid();
      score = 0;
      grid[0][0] = 0; // anchored to ceiling
      grid[2][4] = 3; // floating unanchored island
      grid[3][4] = 5; // floating unanchored island connected to (2,4)
      const dropped = dropFloatingBubbles({ silent: true });
      assert(
        'floating-island-drop-removes-unanchored',
        dropped.length === 2 && grid[0][0] === 0 && grid[2][4] === -1 && grid[3][4] === -1 && score === 160,
        `dropped=${dropped.length}, score=${score}`,
      );

      // Clean restore to title screen
      fallingBubbles.length = 0;
      popRings.length = 0;
      particles.length = 0;
      floatTexts.length = 0;
      activeProjectile = null;
      isPlaying = false;
      isGameOver = false;
      demoShowcase = false;
      shell.hideToast();
      shell.showTitle();

      return { ok: true, id: 'bubble-reef', tests: results };
    } catch (err) {
      isPlaying = false;
      demoShowcase = false;
      shell.showTitle();
      return { ok: false, id: 'bubble-reef', error: String(err.message || err), tests: results };
    }
  },

  startDemoForCover() {
    shell.showGame();
    shell.hideToast();
    isPlaying = true;
    isGameOver = false;
    demoShowcase = true;

    // Lush coral reef canopy pattern across all 6 vibrant pearl colors
    grid = createEmptyGrid();
    ceilingOffsetRows = 0;
    visualCeilingY = BASE_TOP_Y;
    shotsUntilDrop = 4;
    stage = 2;
    score = 8450;

    const canopy = [
      [1, 1, 0, 0, 2, 2, 4, 4, 3, 3, 5],
      [1, 0, 0, 2, 2, 4, 4, 3, 5, 5],
      [4, 4, 0, 5, 5, 1, 1, 2, 3, 3, 0],
      [4, 3, 5, 5, 1, 1, 2, 2, 0, 0],
      [-1, 3, 3, 0, -1, 1, 4, 4, 2, -1, -1],
      [-1, -1, 3, -1, -1, -1, 4, 2, -1, -1],
    ];
    for (let r = 0; r < canopy.length; r++) {
      for (let c = 0; c < canopy[r].length && c < maxCols(r); c++) {
        grid[r][c] = canopy[r][c];
      }
    }

    currentColor = 0; // Coral Rose pearl loaded
    nextColor = 1; // Lagoon Turquoise pearl in swap badge
    aimAngle = -0.62; // Crisp wall-bounce aiming laser off the right coral wall!

    // Mid-flight glowing turquoise pearl ascending left-center with luminous wake trail
    activeProjectile = {
      x: 204,
      y: 342,
      vx: -240,
      vy: -710,
      colorIdx: 1,
      trail: [
        { x: 244, y: 458 },
        { x: 237, y: 438 },
        { x: 230, y: 418 },
        { x: 223, y: 398 },
        { x: 217, y: 380 },
        { x: 210, y: 360 },
        { x: 204, y: 342 },
      ],
    };

    // Sparkling pop bursts & floating bonus popups frozen in vibrant showcase frame
    popRings.length = 0;
    particles.length = 0;
    fallingBubbles.length = 0;
    floatTexts.length = 0;

    const burstA = { x: 174, y: 218, colorIdx: 2 };
    const burstB = { x: 356, y: 216, colorIdx: 1 };
    [burstA, burstB].forEach((b) => {
      const col = COLORS[b.colorIdx];
      popRings.push({ x: b.x, y: b.y, r: R * 0.9, maxR: R * 2.5, color: col.light, life: 0.65 });
      popRings.push({ x: b.x, y: b.y, r: R * 1.4, maxR: R * 3.1, color: '#ffffff', life: 0.4 });
      for (let i = 0; i < 16; i++) {
        const a = (Math.PI * 2 * i) / 16;
        const dist = 16 + (i % 3) * 14;
        particles.push({
          x: b.x + Math.cos(a) * dist,
          y: b.y + Math.sin(a) * dist,
          vx: 0,
          vy: 0,
          r: 2.5 + (i % 3) * 1.4,
          color: i % 2 === 0 ? col.light : '#fde68a',
          life: 0.95,
          decay: 0,
          gravity: 0,
        });
      }
    });

    floatTexts.push(
      { x: 174, y: 196, vy: 0, text: '+180', color: '#ccfbf1', life: 1, scale: 1.15 },
      { x: 356, y: 196, vy: 0, text: '2× DROP +240', color: '#fbbf24', life: 1, scale: 1.15 },
    );

    updateHud();
  },
};
