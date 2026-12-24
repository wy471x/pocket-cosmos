import { createCasualShell } from '../../../shared/casual-shell.js';

const COLS = 24;
const ROWS = 18;
const TILE = 30;
const CANVAS_W = COLS * TILE; // 720
const CANVAS_H = ROWS * TILE; // 540

const BASE_TICK_MS = 136;
const MIN_TICK_MS = 82;
const BOOST_SPEED_FACTOR = 0.56; // ~1.78x faster while boosting
const SUPERFRUIT_LIFETIME_MS = 9000;
const SHIELD_LIFETIME_MS = 11500;
const MAX_SHIELDS = 2;

const shell = createCasualShell({
  gameId: 'starlight-serpent',
  title: 'Starlight Serpent',
  icon: '🐍',
  kicker: 'POCKET COSMOS NEBULA ARCADE',
  description:
    'Glide fluidly across an emerald-cyan starfield! Devour Star Berries, chase timed Golden Superfruits for 3× points, hold Space/Shift for Starlight Boost (2× score!), and grab Phase Shields to warp through walls.',
  ctaLabel: 'LAUNCH SERPENT ➜',
  saveKey: 'pc_starlight_serpent_v1',
  defaultName: 'Star Glider',
  extraColLabel: 'Length',
  hudPills: [
    { id: 'score', label: 'Score', value: '0' },
    { id: 'best', label: 'Best', value: '0' },
    { id: 'len', label: 'Length', value: '5' },
    { id: 'shield', label: 'Shield', value: '0' },
    { id: 'boost', label: 'Mode', value: 'CRUISE' },
  ],
  guides: [
    { title: '🧭 Smooth Steering', text: 'Use Arrow Keys, WASD, swipe, or the mobile D-pad to weave across the nebula.' },
    { title: '⚡ Starlight Boost', text: 'Hold Space or Shift to surge faster and earn 2× points on every berry & superfruit.' },
    { title: '🌟 Golden Superfruit', text: 'Timed starburst fruit worth 3× points (up to +60 with Boost!). Catch it before the ring fades.' },
    { title: '🛡 Phase Shield', text: 'Absorbs one wall impact by warping you across the board — or survives a self-bump!' },
  ],
  onStart: () => startGame(),
  onRestart: () => startGame(),
  onHome: () => {
    state.mode = 'title';
    state.boosting = false;
  },
  getEntryStats: (save) =>
    `BEST SCORE ${save.bestScore.toLocaleString()} · RUNS ${save.plays}`,
});

// Build game stage DOM
shell.stage.innerHTML = `
  <div class="serpent-stage-wrap">
    <div class="serpent-board-frame">
      <canvas id="game-canvas" width="${CANVAS_W}" height="${CANVAS_H}" aria-label="Starlight Serpent Arena"></canvas>
    </div>
    <div class="serpent-hint-bar">
      <span><kbd>WASD</kbd> / <kbd>↑↓←→</kbd> Steer</span>
      <span>Hold <kbd>SPACE</kbd> / <kbd>SHIFT</kbd> Starlight Boost (2× pts)</span>
      <span>🛡 Shield warps walls</span>
    </div>
    <div class="mobile-controls" id="mobile-controls">
      <div class="dpad" aria-label="Directional pad">
        <div class="dpad-empty"></div>
        <button class="dpad-btn" data-dir="up" type="button" aria-label="Up">▲</button>
        <div class="dpad-empty"></div>
        <button class="dpad-btn" data-dir="left" type="button" aria-label="Left">◀</button>
        <div class="dpad-empty"></div>
        <button class="dpad-btn" data-dir="right" type="button" aria-label="Right">▶</button>
        <div class="dpad-empty"></div>
        <button class="dpad-btn" data-dir="down" type="button" aria-label="Down">▼</button>
        <div class="dpad-empty"></div>
      </div>
      <button class="boost-pad-btn" id="btn-mobile-boost" type="button">⚡ STARLIGHT<br/>BOOST 2×</button>
    </div>
  </div>
`;

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const bgCanvas = document.getElementById('bg-nebula');
const bgCtx = bgCanvas.getContext('2d');
const mobileBoostBtn = document.getElementById('btn-mobile-boost');

// Ambient nebula background stars
const bgStars = Array.from({ length: 78 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: 0.7 + Math.random() * 1.8,
  speed: 0.004 + Math.random() * 0.012,
  phase: Math.random() * Math.PI * 2,
  hue: Math.random() < 0.7 ? 162 : Math.random() < 0.85 ? 190 : 48,
}));

// Arena inner starfield
const arenaStars = Array.from({ length: 56 }, () => ({
  x: Math.random() * CANVAS_W,
  y: Math.random() * CANVAS_H,
  r: 0.6 + Math.random() * 1.4,
  phase: Math.random() * Math.PI * 2,
  twinkle: 1.5 + Math.random() * 2.5,
}));

function fitArenaCanvas() {
  const frame = canvas.parentElement;
  if (!frame) return;
  const availW = Math.max(160, frame.clientWidth - 4);
  const availH = Math.max(120, frame.clientHeight - 4);
  const aspect = CANVAS_W / CANVAS_H;
  let w = availW;
  let h = w / aspect;
  if (h > availH) {
    h = availH;
    w = h * aspect;
  }
  canvas.style.width = `${Math.floor(w)}px`;
  canvas.style.height = `${Math.floor(h)}px`;
}

function resizeBgCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  bgCanvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
  bgCanvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
  bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  fitArenaCanvas();
}
resizeBgCanvas();
window.addEventListener('resize', resizeBgCanvas);
if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
  new ResizeObserver(fitArenaCanvas).observe(canvas.parentElement);
}

// Game state
const state = {
  mode: 'title', // 'title' | 'playing' | 'gameover' | 'demo'
  segments: [],
  prevSegments: [],
  dir: { x: 1, y: 0 },
  dirQueue: [],
  pendingGrowth: 0,
  score: 0,
  berriesEaten: 0,
  superfruitsEaten: 0,
  shields: 0,
  boosting: false,
  tickAccum: 0,
  moveProgress: 1,
  berry: null,
  superfruit: null, // { x, y, ttl, maxTtl }
  shieldOrb: null,  // { x, y, ttl, maxTtl }
  particles: [],
  rings: [],
  popups: [],
  shakeTime: 0,
  shakeMag: 0,
  phaseFlash: 0,
  time: 0,
  silentTest: false,
};

function currentTickMs() {
  const growthSpeedup = Math.min(54, Math.floor(state.berriesEaten * 1.9));
  const base = Math.max(MIN_TICK_MS, BASE_TICK_MS - growthSpeedup);
  return state.boosting ? base * BOOST_SPEED_FACTOR : base;
}

function updateHud() {
  const best = Math.max(shell.getSave().bestScore || 0, state.score);
  shell.setHud('score', state.score.toLocaleString());
  shell.setHud('best', best.toLocaleString());
  shell.setHud('len', state.segments.length);
  shell.setHud('shield', state.shields > 0 ? `🛡 ${state.shields}` : '0');
  shell.setHud('boost', state.boosting ? '⚡ 2× BOOST' : 'CRUISE');
  canvas.classList.toggle('boosting', state.boosting && (state.mode === 'playing' || state.mode === 'demo'));
  mobileBoostBtn.classList.toggle('active', state.boosting);
}

function isCellOccupied(x, y) {
  for (const s of state.segments) {
    if (s.x === x && s.y === y) return true;
  }
  if (state.berry && state.berry.x === x && state.berry.y === y) return true;
  if (state.superfruit && state.superfruit.x === x && state.superfruit.y === y) return true;
  if (state.shieldOrb && state.shieldOrb.x === x && state.shieldOrb.y === y) return true;
  return false;
}

function findFreeCell(avoidHeadDist = 0) {
  const head = state.segments[0];
  const candidates = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (isCellOccupied(x, y)) continue;
      if (avoidHeadDist > 0 && head) {
        const d = Math.abs(x - head.x) + Math.abs(y - head.y);
        if (d < avoidHeadDist) continue;
      }
      candidates.push({ x, y });
    }
  }
  if (!candidates.length && avoidHeadDist > 0) return findFreeCell(0);
  if (!candidates.length) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function spawnBerry() {
  const cell = findFreeCell(2);
  if (cell) state.berry = { x: cell.x, y: cell.y, bornAt: state.time };
}

function spawnSuperfruit() {
  if (state.superfruit) return;
  const cell = findFreeCell(3);
  if (cell) {
    state.superfruit = {
      x: cell.x,
      y: cell.y,
      ttl: SUPERFRUIT_LIFETIME_MS,
      maxTtl: SUPERFRUIT_LIFETIME_MS,
    };
    spawnRing((cell.x + 0.5) * TILE, (cell.y + 0.5) * TILE, '#facc15', 38);
  }
}

function spawnShieldOrb() {
  if (state.shieldOrb || state.shields >= MAX_SHIELDS) return;
  const cell = findFreeCell(3);
  if (cell) {
    state.shieldOrb = {
      x: cell.x,
      y: cell.y,
      ttl: SHIELD_LIFETIME_MS,
      maxTtl: SHIELD_LIFETIME_MS,
    };
    spawnRing((cell.x + 0.5) * TILE, (cell.y + 0.5) * TILE, '#a78bfa', 36);
  }
}

function spawnBurst(px, py, color, count = 18, speed = 150) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const spd = speed * (0.45 + Math.random() * 0.85);
    state.particles.push({
      x: px,
      y: py,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      size: 2.2 + Math.random() * 3.4,
      color,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
      sparkle: Math.random() < 0.5,
    });
  }
}

function spawnTrailParticle(px, py, boost) {
  const palette = boost
    ? ['#fde047', '#facc15', '#34d399', '#ffffff']
    : ['#34d399', '#22d3ee', '#6ee7b7', '#a7f3d0'];
  state.particles.push({
    x: px + (Math.random() - 0.5) * 10,
    y: py + (Math.random() - 0.5) * 10,
    vx: (Math.random() - 0.5) * (boost ? 42 : 20),
    vy: (Math.random() - 0.5) * (boost ? 42 : 20),
    size: boost ? 2.4 + Math.random() * 2.4 : 1.6 + Math.random() * 1.8,
    color: palette[Math.floor(Math.random() * palette.length)],
    life: boost ? 0.48 : 0.36,
    maxLife: boost ? 0.48 : 0.36,
    sparkle: Math.random() < 0.45,
  });
}

function spawnRing(x, y, color, maxRadius = 46) {
  state.rings.push({ x, y, r: 6, maxR: maxRadius, color, life: 0.48, maxLife: 0.48 });
}

function spawnPopup(x, y, text, color = '#fde047') {
  state.popups.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
}

function triggerShake(mag = 6, dur = 0.2) {
  state.shakeMag = Math.max(state.shakeMag, mag);
  state.shakeTime = Math.max(state.shakeTime, dur);
}

function resetGame({ silent = false } = {}) {
  state.silentTest = silent;
  state.mode = 'playing';
  state.segments = [
    { x: 10, y: 9 },
    { x: 9, y: 9 },
    { x: 8, y: 9 },
    { x: 7, y: 9 },
    { x: 6, y: 9 },
  ];
  state.prevSegments = state.segments.map((s) => ({ ...s }));
  state.dir = { x: 1, y: 0 };
  state.dirQueue = [];
  state.pendingGrowth = 0;
  state.score = 0;
  state.berriesEaten = 0;
  state.superfruitsEaten = 0;
  state.shields = 0;
  state.boosting = false;
  state.tickAccum = 0;
  state.moveProgress = 0;
  state.berry = null;
  state.superfruit = null;
  state.shieldOrb = null;
  state.particles = [];
  state.rings = [];
  state.popups = [];
  state.shakeTime = 0;
  state.shakeMag = 0;
  state.phaseFlash = 0;
  spawnBerry();
  updateHud();
}

function startGame() {
  fitArenaCanvas();
  resetGame({ silent: false });
  shell.audio.pop(480);
  shell.showToast('🐍 Glide & collect Star Berries! Hold SPACE to Boost 2×');
}

function queueDirection(dx, dy) {
  if (state.mode !== 'playing') return false;
  const last = state.dirQueue.length ? state.dirQueue[state.dirQueue.length - 1] : state.dir;
  // Ignore duplicate or 180-degree reversal
  if ((dx === last.x && dy === last.y) || (dx === -last.x && dy === -last.y)) {
    return false;
  }
  if (state.dirQueue.length < 2) {
    state.dirQueue.push({ x: dx, y: dy });
  } else {
    state.dirQueue[1] = { x: dx, y: dy };
  }
  return true;
}

function triggerGameOver(reason = 'Crashed!') {
  state.mode = 'gameover';
  state.boosting = false;
  const head = state.segments[0];
  if (head) {
    spawnBurst((head.x + 0.5) * TILE, (head.y + 0.5) * TILE, '#f87171', 26, 210);
    spawnRing((head.x + 0.5) * TILE, (head.y + 0.5) * TILE, '#f87171', 64);
  }
  triggerShake(9, 0.3);
  updateHud();
  if (!state.silentTest) {
    shell.audio.fail();
    const best = Math.max(shell.getSave().bestScore || 0, state.score);
    shell.recordResult({
      score: state.score,
      extra: `Len ${state.segments.length}`,
      stage: Math.max(1, Math.floor(state.segments.length / 5)),
      cleared: state.score >= 500,
      tag: 'NEBULA RUN COMPLETE',
      heading: state.score >= 300 ? 'Starlight Legend!' : reason,
      summary: `Score ${state.score.toLocaleString()} · Length ${state.segments.length} · Berries ${state.berriesEaten} · Best ${best.toLocaleString()}`,
    });
  }
}

function stepTick() {
  if (state.mode !== 'playing') return;

  // Snapshot previous positions for smooth interpolation
  state.prevSegments = state.segments.map((s) => ({ ...s }));

  if (state.dirQueue.length > 0) {
    state.dir = state.dirQueue.shift();
  }

  const head = state.segments[0];
  let nx = head.x + state.dir.x;
  let ny = head.y + state.dir.y;

  // Wall collision check
  const hitWall = nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS;
  if (hitWall) {
    if (state.shields > 0) {
      state.shields -= 1;
      nx = (nx + COLS) % COLS;
      ny = (ny + ROWS) % ROWS;
      state.phaseFlash = 0.55;
      triggerShake(6, 0.2);
      spawnRing((head.x + 0.5) * TILE, (head.y + 0.5) * TILE, '#a78bfa', 52);
      spawnRing((nx + 0.5) * TILE, (ny + 0.5) * TILE, '#22d3ee', 56);
      spawnBurst((nx + 0.5) * TILE, (ny + 0.5) * TILE, '#c4b5fd', 20, 175);
      spawnPopup((nx + 0.5) * TILE, (ny + 0.5) * TILE - 12, 'PHASE WARP!', '#c4b5fd');
      if (!state.silentTest) {
        shell.audio.tone(680, 0.22, 'sine', 0.14, 1180);
        shell.showToast('🛡 Phase Shield warped you through the wall!');
      }
    } else {
      triggerGameOver('Hit the Nebula Wall');
      return;
    }
  }

  // Self-collision check (tail tip vacates unless serpent is growing)
  const checkLen = state.pendingGrowth > 0 ? state.segments.length : state.segments.length - 1;
  let hitSelf = false;
  for (let i = 0; i < checkLen; i++) {
    if (state.segments[i].x === nx && state.segments[i].y === ny) {
      hitSelf = true;
      break;
    }
  }

  if (hitSelf) {
    if (state.shields > 0) {
      state.shields -= 1;
      state.phaseFlash = 0.55;
      triggerShake(6, 0.2);
      spawnRing((nx + 0.5) * TILE, (ny + 0.5) * TILE, '#a78bfa', 54);
      spawnBurst((nx + 0.5) * TILE, (ny + 0.5) * TILE, '#a78bfa', 20, 170);
      spawnPopup((nx + 0.5) * TILE, (ny + 0.5) * TILE - 12, 'SHIELD PHASE!', '#c4b5fd');
      if (!state.silentTest) {
        shell.audio.tone(540, 0.24, 'triangle', 0.14, 980);
        shell.showToast('🛡 Phase Shield absorbed a self-bump!');
      }
    } else {
      triggerGameOver('Tangled in Starlight');
      return;
    }
  }

  // Advance serpent
  state.segments.unshift({ x: nx, y: ny });
  if (state.pendingGrowth > 0) {
    state.pendingGrowth -= 1;
    // Duplicate last prevSegment so growing tail interpolates smoothly
    const tailPrev = state.prevSegments[state.prevSegments.length - 1];
    state.prevSegments.push({ ...tailPrev });
  } else {
    state.segments.pop();
  }

  const cx = (nx + 0.5) * TILE;
  const cy = (ny + 0.5) * TILE;
  const mult = state.boosting ? 2 : 1;

  // Check Regular Star Berry
  if (state.berry && state.berry.x === nx && state.berry.y === ny) {
    const pts = 10 * mult;
    state.score += pts;
    state.berriesEaten += 1;
    state.pendingGrowth += 1;
    spawnBurst(cx, cy, state.boosting ? '#fde047' : '#34d399', 18, 165);
    spawnRing(cx, cy, state.boosting ? '#facc15' : '#34d399', 42);
    spawnPopup(cx, cy - 10, state.boosting ? `+${pts} BOOST!` : `+${pts}`, state.boosting ? '#fde047' : '#6ee7b7');
    if (!state.silentTest) {
      shell.audio.combo(state.berriesEaten % 8);
    }
    state.berry = null;
    spawnBerry();

    if (state.berriesEaten % 4 === 0 && !state.superfruit) {
      spawnSuperfruit();
      if (!state.silentTest) shell.showToast('🌟 Golden Superfruit appeared! 3× points!');
    }
    if (state.berriesEaten % 5 === 0 && !state.shieldOrb && state.shields < MAX_SHIELDS) {
      spawnShieldOrb();
    }
  }

  // Check Golden Superfruit
  if (state.superfruit && state.superfruit.x === nx && state.superfruit.y === ny) {
    const pts = 30 * mult; // 3x regular berry!
    state.score += pts;
    state.superfruitsEaten += 1;
    state.pendingGrowth += 2;
    state.superfruit = null;
    triggerShake(7, 0.24);
    spawnBurst(cx, cy, '#facc15', 32, 230);
    spawnBurst(cx, cy, '#ffffff', 12, 160);
    spawnRing(cx, cy, '#facc15', 66);
    spawnPopup(cx, cy - 14, state.boosting ? `+${pts} SUPER 2×!` : `+${pts} GOLDEN!`, '#fef08a');
    if (!state.silentTest) {
      shell.audio.win();
      shell.showToast(`✨ Golden Starburst! +${pts} pts!`);
    }
  }

  // Check Phase Shield Orb
  if (state.shieldOrb && state.shieldOrb.x === nx && state.shieldOrb.y === ny) {
    state.shields = Math.min(MAX_SHIELDS, state.shields + 1);
    state.score += 15 * mult;
    state.shieldOrb = null;
    spawnBurst(cx, cy, '#a78bfa', 24, 185);
    spawnRing(cx, cy, '#a78bfa', 54);
    spawnPopup(cx, cy - 12, '🛡 PHASE SHIELD!', '#ddd6fe');
    if (!state.silentTest) {
      shell.audio.tone(587.33, 0.16, 'sine', 0.13, 880);
      shell.audio.tone(880, 0.2, 'triangle', 0.11, 1174.66, 0.06);
      shell.showToast('🛡 Phase Shield Ready! Pass through walls or survive a bump.');
    }
  }

  updateHud();
}

// Keyboard controls
window.addEventListener('keydown', (e) => {
  if (shell.isModalOpen()) return;
  if (state.mode !== 'playing') return;

  const k = e.key.toLowerCase();
  if (k === 'arrowup' || k === 'w') { e.preventDefault(); queueDirection(0, -1); }
  else if (k === 'arrowdown' || k === 's') { e.preventDefault(); queueDirection(0, 1); }
  else if (k === 'arrowleft' || k === 'a') { e.preventDefault(); queueDirection(-1, 0); }
  else if (k === 'arrowright' || k === 'd') { e.preventDefault(); queueDirection(1, 0); }
  else if (e.code === 'Space' || e.key === 'Shift') {
    e.preventDefault();
    if (!state.boosting) {
      state.boosting = true;
      updateHud();
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' || e.key === 'Shift') {
    if (state.boosting) {
      state.boosting = false;
      updateHud();
    }
  }
});

// Touch swipe on canvas
let swipeStart = null;
canvas.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'playing') return;
  swipeStart = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointermove', (e) => {
  if (!swipeStart || state.mode !== 'playing') return;
  const dx = e.clientX - swipeStart.x;
  const dy = e.clientY - swipeStart.y;
  if (Math.hypot(dx, dy) >= 24) {
    if (Math.abs(dx) > Math.abs(dy)) {
      queueDirection(dx > 0 ? 1 : -1, 0);
    } else {
      queueDirection(0, dy > 0 ? 1 : -1);
    }
    swipeStart = { x: e.clientX, y: e.clientY };
  }
});
canvas.addEventListener('pointerup', () => { swipeStart = null; });
canvas.addEventListener('pointercancel', () => { swipeStart = null; });

// Mobile D-pad + Boost buttons
document.querySelectorAll('.dpad-btn').forEach((btn) => {
  const dirMap = {
    up: [0, -1],
    down: [0, 1],
    left: [-1, 0],
    right: [1, 0],
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const d = dirMap[btn.dataset.dir];
    if (d) queueDirection(d[0], d[1]);
  });
});

mobileBoostBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (state.mode === 'playing') {
    state.boosting = true;
    updateHud();
  }
});
const endMobileBoost = () => {
  if (state.boosting) {
    state.boosting = false;
    updateHud();
  }
};
mobileBoostBtn.addEventListener('pointerup', endMobileBoost);
mobileBoostBtn.addEventListener('pointercancel', endMobileBoost);
mobileBoostBtn.addEventListener('pointerleave', endMobileBoost);

// Interpolated segment coordinates (wrap-aware!)
function getInterpolatedPoints(alpha) {
  const pts = [];
  const t = Math.max(0, Math.min(1, alpha));
  for (let i = 0; i < state.segments.length; i++) {
    const curr = state.segments[i];
    const prev = state.prevSegments[i] || curr;
    let dx = curr.x - prev.x;
    let dy = curr.y - prev.y;
    let wrapped = false;
    if (Math.abs(dx) > 1) {
      dx = dx > 0 ? dx - COLS : dx + COLS;
      wrapped = true;
    }
    if (Math.abs(dy) > 1) {
      dy = dy > 0 ? dy - ROWS : dy + ROWS;
      wrapped = true;
    }
    let gx = prev.x + dx * t;
    let gy = prev.y + dy * t;
    if (wrapped) {
      gx = ((gx % COLS) + COLS) % COLS;
      gy = ((gy % ROWS) + ROWS) % ROWS;
    }
    pts.push({
      x: (gx + 0.5) * TILE,
      y: (gy + 0.5) * TILE,
      wrapped,
    });
  }
  return pts;
}

function drawStarShape(c, x, y, outerR, innerR, points = 4, rot = 0) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rot + (i * Math.PI) / points;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
}

function drawArena() {
  const t = state.time;

  // Deep emerald-cyan nebula backdrop
  const bgGrad = ctx.createRadialGradient(
    CANVAS_W * 0.28, CANVAS_H * 0.22, 30,
    CANVAS_W * 0.5, CANVAS_H * 0.5, CANVAS_W * 0.78
  );
  bgGrad.addColorStop(0, '#0c2c34');
  bgGrad.addColorStop(0.55, '#071b23');
  bgGrad.addColorStop(1, '#040e14');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Subtle nebula clouds
  ctx.save();
  const neb1 = ctx.createRadialGradient(CANVAS_W * 0.78, CANVAS_H * 0.74, 10, CANVAS_W * 0.78, CANVAS_H * 0.74, 210);
  neb1.addColorStop(0, state.boosting ? 'rgba(250, 204, 21, 0.14)' : 'rgba(34, 211, 238, 0.11)');
  neb1.addColorStop(1, 'transparent');
  ctx.fillStyle = neb1;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const neb2 = ctx.createRadialGradient(CANVAS_W * 0.2, CANVAS_H * 0.8, 10, CANVAS_W * 0.2, CANVAS_H * 0.8, 190);
  neb2.addColorStop(0, 'rgba(52, 211, 153, 0.11)');
  neb2.addColorStop(1, 'transparent');
  ctx.fillStyle = neb2;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.restore();

  // Twinkling arena stars
  for (const s of arenaStars) {
    const a = 0.2 + 0.55 * (0.5 + 0.5 * Math.sin(t * s.twinkle + s.phase));
    ctx.fillStyle = `rgba(186, 250, 235, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle neon grid
  ctx.strokeStyle = state.boosting
    ? 'rgba(250, 204, 21, 0.08)'
    : 'rgba(52, 211, 153, 0.065)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = TILE; x < CANVAS_W; x += TILE) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, CANVAS_H);
  }
  for (let y = TILE; y < CANVAS_H; y += TILE) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(CANVAS_W, y + 0.5);
  }
  ctx.stroke();

  // Phase Shield border glow if active
  if (state.shields > 0) {
    const pulse = 0.35 + 0.25 * Math.sin(t * 5);
    ctx.save();
    ctx.strokeStyle = `rgba(167, 139, 250, ${pulse.toFixed(3)})`;
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, CANVAS_W - 5, CANVAS_H - 5);
    ctx.restore();
  }

  // Phase warp flash overlay
  if (state.phaseFlash > 0) {
    ctx.fillStyle = `rgba(167, 139, 250, ${(state.phaseFlash * 0.26).toFixed(3)})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
}

function drawCollectibles() {
  const t = state.time;

  // Regular Star Berry
  if (state.berry) {
    const bx = (state.berry.x + 0.5) * TILE;
    const by = (state.berry.y + 0.5) * TILE;
    const bob = Math.sin(t * 5.2) * 1.8;
    ctx.save();
    const glow = ctx.createRadialGradient(bx, by, 2, bx, by, 22);
    glow.addColorStop(0, 'rgba(52, 211, 153, 0.85)');
    glow.addColorStop(0.5, 'rgba(34, 211, 238, 0.32)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bx, by, 22, 0, Math.PI * 2);
    ctx.fill();

    // Berry core orb
    ctx.fillStyle = '#34d399';
    ctx.shadowColor = '#34d399';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(bx, by + bob, 9.5, 0, Math.PI * 2);
    ctx.fill();

    // Rotating 4-point starlight center
    ctx.fillStyle = '#ecfdf5';
    drawStarShape(ctx, bx, by + bob, 7.5, 2.6, 4, t * 2.4);
    ctx.fill();
    ctx.restore();
  }

  // Timed Golden Superfruit (3x points)
  if (state.superfruit) {
    const sf = state.superfruit;
    const sx = (sf.x + 0.5) * TILE;
    const sy = (sf.y + 0.5) * TILE;
    const frac = Math.max(0, sf.ttl / sf.maxTtl);
    const pulse = 1 + 0.14 * Math.sin(t * 8.5);

    ctx.save();
    // Golden aura
    const aura = ctx.createRadialGradient(sx, sy, 3, sx, sy, 32 * pulse);
    aura.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
    aura.addColorStop(0.45, 'rgba(250, 204, 21, 0.38)');
    aura.addColorStop(1, 'transparent');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(sx, sy, 32 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Radial countdown ring
    ctx.strokeStyle = frac < 0.3 ? '#fb7185' : '#fde047';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(sx, sy, 15.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.stroke();

    // Rotating 6-point golden starburst
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#facc15';
    drawStarShape(ctx, sx, sy, 12.2 * pulse, 5.4 * pulse, 6, t * 2.1);
    ctx.fill();

    ctx.fillStyle = '#fffbeb';
    drawStarShape(ctx, sx, sy, 6.2, 2.8, 4, -t * 3.2);
    ctx.fill();
    ctx.restore();
  }

  // Phase Shield Orb
  if (state.shieldOrb) {
    const sh = state.shieldOrb;
    const px = (sh.x + 0.5) * TILE;
    const py = (sh.y + 0.5) * TILE;
    const frac = Math.max(0, sh.ttl / sh.maxTtl);

    ctx.save();
    const glow = ctx.createRadialGradient(px, py, 2, px, py, 24);
    glow.addColorStop(0, 'rgba(196, 181, 253, 0.85)');
    glow.addColorStop(0.55, 'rgba(139, 92, 246, 0.3)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, 24, 0, Math.PI * 2);
    ctx.fill();

    // Timer arc
    ctx.strokeStyle = '#c4b5fd';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(px, py, 14.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.stroke();

    // Hexagon shield emblem
    ctx.shadowColor = '#a78bfa';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#8b5cf6';
    ctx.strokeStyle = '#ede9fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3 + t * 0.8;
      const rx = px + Math.cos(a) * 10;
      const ry = py + Math.sin(a) * 10;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawSerpent() {
  if (!state.segments.length) return;
  const pts = getInterpolatedPoints(state.moveProgress);
  const n = pts.length;
  const t = state.time;

  ctx.save();

  // Outer radiant spine segments (tail -> head so head layers cleanly on top)
  for (let i = n - 1; i >= 0; i--) {
    const p = pts[i];
    const ratio = i / Math.max(1, n - 1); // 0 = head, 1 = tail
    const radius = TILE * (0.46 - 0.19 * Math.pow(ratio, 0.85));

    // Smooth capsule connector to previous segment (skip across wall-wrap seam)
    if (i < n - 1) {
      const next = pts[i + 1];
      const dist = Math.hypot(p.x - next.x, p.y - next.y);
      if (dist < TILE * 2.2) {
        const segGrad = ctx.createLinearGradient(p.x, p.y, next.x, next.y);
        const c1 = state.boosting
          ? `hsl(${48 + ratio * 110}, 95%, ${62 - ratio * 14}%)`
          : `hsl(${158 + ratio * 38}, 88%, ${58 - ratio * 16}%)`;
        const c2 = state.boosting
          ? `hsl(${48 + Math.min(1, ratio + 0.08) * 110}, 95%, ${58 - ratio * 14}%)`
          : `hsl(${158 + Math.min(1, ratio + 0.08) * 38}, 88%, ${54 - ratio * 16}%)`;
        segGrad.addColorStop(0, c1);
        segGrad.addColorStop(1, c2);
        ctx.strokeStyle = segGrad;
        ctx.lineWidth = radius * 1.92;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(next.x, next.y);
        ctx.stroke();
      }
    }

    // Glowing body node
    const hue = state.boosting ? 46 + ratio * 118 : 156 + ratio * 40;
    const light = 60 - ratio * 16;
    ctx.fillStyle = `hsl(${hue}, 92%, ${light}%)`;
    if (i < 4) {
      ctx.shadowColor = state.boosting ? '#facc15' : '#34d399';
      ctx.shadowBlur = i === 0 ? 18 : 10;
    } else {
      ctx.shadowBlur = 0;
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Shimmering neon scale diamond along body
    if (i > 0 && i < n - 1) {
      const wave = 0.55 + 0.45 * Math.sin(t * 7.5 - i * 0.7);
      const prev = pts[i - 1];
      const angle = Math.atan2(prev.y - p.y, prev.x - p.x);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(angle);
      ctx.shadowBlur = 0;
      ctx.fillStyle = state.boosting
        ? `rgba(255, 251, 205, ${(0.22 + wave * 0.35).toFixed(3)})`
        : `rgba(209, 250, 229, ${(0.18 + wave * 0.32).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(radius * 0.55, 0);
      ctx.lineTo(-radius * 0.12, radius * 0.46);
      ctx.lineTo(-radius * 0.5, 0);
      ctx.lineTo(-radius * 0.12, -radius * 0.46);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Head details: Phase Shield halo, expressive eyes tracking target fruit, crown highlight
  const head = pts[0];
  const neck = pts[1] || { x: head.x - state.dir.x * TILE, y: head.y - state.dir.y * TILE };
  let heading = Math.atan2(state.dir.y, state.dir.x);
  if (Math.hypot(head.x - neck.x, head.y - neck.y) < TILE * 2.2) {
    heading = Math.atan2(head.y - neck.y, head.x - neck.x);
  }

  // Active Phase Shield energy halo around head
  if (state.shields > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(196, 181, 253, ${(0.65 + 0.25 * Math.sin(t * 8)).toFixed(3)})`;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = '#a78bfa';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(head.x, head.y, TILE * 0.64 + Math.sin(t * 6) * 1.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Determine nearest target for expressive eye tracking
  const target = state.superfruit || state.berry;
  let lookAngle = heading;
  let nearFruit = false;
  if (target) {
    const tx = (target.x + 0.5) * TILE;
    const ty = (target.y + 0.5) * TILE;
    lookAngle = Math.atan2(ty - head.y, tx - head.x);
    nearFruit = Math.hypot(tx - head.x, ty - head.y) < TILE * 4.5;
  }

  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(heading);

  // Cute plasma tongue flick when close to fruit!
  if (nearFruit && Math.sin(t * 16) > 0.15) {
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(19, 0);
    ctx.lineTo(22.5, -3);
    ctx.moveTo(19, 0);
    ctx.lineTo(22.5, 3);
    ctx.stroke();
  }

  // Head glossy crest
  ctx.fillStyle = state.boosting ? 'rgba(254, 249, 195, 0.55)' : 'rgba(209, 250, 229, 0.45)';
  ctx.beginPath();
  ctx.ellipse(2, 0, 7.5, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive eyes
  const relLook = lookAngle - heading;
  const pxOff = Math.cos(relLook) * 1.9;
  const pyOff = Math.sin(relLook) * 1.9;
  for (const side of [-1, 1]) {
    const ex = 4.6;
    const ey = side * 6.2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 4.3, state.boosting ? 3.4 : 4.1, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#041219';
    ctx.beginPath();
    ctx.arc(ex + pxOff, ey + pyOff, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + pxOff - 0.8, ey + pyOff - 0.8, 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

function drawEffects() {
  // Shockwave rings
  for (const r of state.rings) {
    const a = Math.max(0, r.life / r.maxLife);
    ctx.save();
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = a * 0.85;
    ctx.lineWidth = 2.6 * a + 0.6;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Stardust particles
  for (const p of state.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    if (p.sparkle) {
      drawStarShape(ctx, p.x, p.y, p.size * 1.4, p.size * 0.45, 4, state.time * 4);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a + 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Floating score popups
  for (const pop of state.popups) {
    const a = Math.max(0, pop.life / pop.maxLife);
    ctx.save();
    ctx.globalAlpha = Math.min(1, a * 1.4);
    ctx.font = '900 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#041016';
    ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }
}

function drawBgNebula(dt) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  bgCtx.clearRect(0, 0, w, h);
  for (const s of bgStars) {
    s.y = (s.y + s.speed * dt) % 1;
    const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(state.time * 2 + s.phase));
    bgCtx.fillStyle = `hsla(${s.hue}, 90%, 78%, ${alpha.toFixed(3)})`;
    bgCtx.beginPath();
    bgCtx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
    bgCtx.fill();
  }
}

let lastFrame = performance.now();
let trailCooldown = 0;

function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
  lastFrame = now;
  state.time += dt;

  drawBgNebula(dt);

  if (state.mode === 'playing') {
    const tickMs = currentTickMs();
    state.tickAccum += dt * 1000;
    while (state.tickAccum >= tickMs && state.mode === 'playing') {
      state.tickAccum -= tickMs;
      stepTick();
    }
    state.moveProgress = state.mode === 'playing' ? Math.min(1, state.tickAccum / currentTickMs()) : 1;

    // Timed collectibles countdown
    if (state.superfruit) {
      state.superfruit.ttl -= dt * 1000;
      if (state.superfruit.ttl <= 0) state.superfruit = null;
    }
    if (state.shieldOrb) {
      state.shieldOrb.ttl -= dt * 1000;
      if (state.shieldOrb.ttl <= 0) state.shieldOrb = null;
    }

    // Emit stardust trail from tail & head
    trailCooldown -= dt;
    if (trailCooldown <= 0 && state.segments.length > 0) {
      trailCooldown = state.boosting ? 0.022 : 0.055;
      const pts = getInterpolatedPoints(state.moveProgress);
      const tail = pts[pts.length - 1];
      spawnTrailParticle(tail.x, tail.y, state.boosting);
      if (state.boosting) {
        spawnTrailParticle(pts[0].x, pts[0].y, true);
      }
    }
  } else if (state.mode === 'demo') {
    // Gentle ambient stardust around the curated demo pose
    trailCooldown -= dt;
    if (trailCooldown <= 0 && state.segments.length > 0) {
      trailCooldown = 0.09;
      const tail = state.segments[state.segments.length - 1];
      spawnTrailParticle((tail.x + 0.5) * TILE, (tail.y + 0.5) * TILE, false);
      if (state.superfruit) {
        spawnTrailParticle(
          (state.superfruit.x + 0.5) * TILE,
          (state.superfruit.y + 0.5) * TILE,
          true
        );
      }
    }
  }

  // Update particles, rings, popups, shake
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.rings.length - 1; i >= 0; i--) {
    const r = state.rings[i];
    r.life -= dt;
    const progress = 1 - Math.max(0, r.life / r.maxLife);
    r.r = 6 + (r.maxR - 6) * (1 - Math.pow(1 - progress, 2));
    if (r.life <= 0) state.rings.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i--) {
    const pop = state.popups[i];
    pop.y -= 34 * dt;
    pop.life -= dt;
    if (pop.life <= 0) state.popups.splice(i, 1);
  }
  if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);
  if (state.phaseFlash > 0) state.phaseFlash = Math.max(0, state.phaseFlash - dt * 1.8);

  // Render arena
  ctx.save();
  if (state.shakeTime > 0) {
    const mag = state.shakeMag * (state.shakeTime / 0.3);
    ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
  }
  drawArena();
  drawCollectibles();
  drawSerpent();
  drawEffects();
  ctx.restore();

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
    shell.showGame();
    resetGame({ silent: true });

    // 1. Serpent initializes with length >= 4
    assert(
      'init_length_ge_4',
      state.segments.length >= 4,
      `length=${state.segments.length}`
    );

    // 2. Direction change queues cleanly without 180° self-suicide
    const reversedRejected = queueDirection(-state.dir.x, -state.dir.y) === false;
    assert('reject_180_turn', reversedRejected, 'opposite turn must be rejected');

    const turnAccepted = queueDirection(0, 1) === true;
    stepTick();
    assert(
      'queue_perpendicular_turn',
      turnAccepted && state.dir.x === 0 && state.dir.y === 1,
      `dir=(${state.dir.x},${state.dir.y})`
    );

    // 3. Eating fruit grows serpent & increases score
    const lenBefore = state.segments.length;
    const scoreBefore = state.score;
    const headNow = state.segments[0];
    state.berry = { x: headNow.x + state.dir.x, y: headNow.y + state.dir.y, bornAt: state.time };
    stepTick(); // eats berry (sets pendingGrowth = 1)
    stepTick(); // consumes pendingGrowth so length increases
    assert(
      'eat_fruit_grows_and_scores',
      state.segments.length > lenBefore && state.score > scoreBefore,
      `len ${lenBefore}->${state.segments.length}, score ${scoreBefore}->${state.score}`
    );

    // 4. Wall collision triggers Game Over when unshielded
    state.shields = 0;
    state.dir = { x: 1, y: 0 };
    state.dirQueue = [];
    state.segments = [
      { x: COLS - 1, y: 9 },
      { x: COLS - 2, y: 9 },
      { x: COLS - 3, y: 9 },
      { x: COLS - 4, y: 9 },
    ];
    state.prevSegments = state.segments.map((s) => ({ ...s }));
    stepTick();
    assert(
      'wall_collision_game_over',
      state.mode === 'gameover',
      `mode=${state.mode}`
    );

    // 5. Restore title screen cleanly
    state.mode = 'title';
    state.silentTest = false;
    shell.hideToast();
    shell.showTitle();

    return { ok: true, passed: true, checks };
  } catch (err) {
    state.mode = 'title';
    state.silentTest = false;
    shell.hideToast();
    shell.showTitle();
    return { ok: false, passed: false, error: err.message, checks };
  }
}

function startDemoForCover() {
  shell.showGame();
  fitArenaCanvas();
  shell.hideToast();
  state.silentTest = false;
  state.mode = 'demo';

  // Graceful S-curving 16-segment cyan-emerald serpent gliding toward a Golden Superfruit
  state.segments = [
    { x: 15, y: 8 },
    { x: 14, y: 8 },
    { x: 13, y: 8 },
    { x: 13, y: 9 },
    { x: 12, y: 9 },
    { x: 12, y: 10 },
    { x: 11, y: 10 },
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 },
    { x: 7, y: 10 },
    { x: 7, y: 9 },
    { x: 7, y: 8 },
    { x: 7, y: 7 },
    { x: 8, y: 7 },
    { x: 9, y: 7 },
  ];
  state.prevSegments = state.segments.map((s) => ({ ...s }));
  state.dir = { x: 1, y: 0 };
  state.dirQueue = [];
  state.moveProgress = 1;
  state.score = 1280;
  state.berriesEaten = 24;
  state.shields = 1;
  state.boosting = false;

  // Golden Superfruit gleaming right ahead of the serpent!
  state.superfruit = { x: 18, y: 8, ttl: 7400, maxTtl: SUPERFRUIT_LIFETIME_MS };
  state.berry = { x: 12, y: 4, bornAt: 0 };
  state.shieldOrb = { x: 18, y: 13, ttl: 9200, maxTtl: SHIELD_LIFETIME_MS };

  // Seed sparkling stardust trail & starburst rings for instant visual pop
  state.particles = [];
  state.rings = [];
  state.popups = [];
  for (let i = 2; i < state.segments.length; i++) {
    const s = state.segments[i];
    spawnTrailParticle((s.x + 0.5) * TILE, (s.y + 0.5) * TILE, i % 3 === 0);
    spawnTrailParticle((s.x + 0.5) * TILE, (s.y + 0.5) * TILE, false);
  }
  spawnRing(18.5 * TILE, 8.5 * TILE, '#facc15', 52);
  spawnBurst(18.5 * TILE, 8.5 * TILE, '#fde047', 14, 70);
  spawnPopup(15.5 * TILE, 6.9 * TILE, '+60 BOOST!', '#fde047');

  updateHud();
  drawArena();
  drawCollectibles();
  drawSerpent();
  drawEffects();
}

window.__casualGame = {
  id: 'starlight-serpent',
  runSelfTests,
  startDemoForCover,
};
