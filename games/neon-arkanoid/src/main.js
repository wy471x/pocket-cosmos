import { createCasualShell } from '../../../shared/casual-shell.js';

const W = 800;
const H = 520;
const WALL_PAD = 12;
const TOP_HUD_SAFE = 14;
const BASE_PADDLE_W = 114;
const WIDE_PADDLE_W = 178;
const PADDLE_H = 16;
const PADDLE_Y = H - 34;
const BALL_R = 7.5;
const BASE_BALL_SPEED = 415;
const MAX_BALLS = 9;

// =========================================================================
// POWER-UP DEFINITIONS
// =========================================================================
const POWERUPS = {
  M: { code: 'M', name: 'MULTI-BALL 3×', color: '#f43f5e', glow: 'rgba(244, 63, 94, 0.85)' },
  W: { code: 'W', name: 'WIDE PADDLE', color: '#22d3ee', glow: 'rgba(34, 211, 238, 0.85)' },
  F: { code: 'F', name: 'FIREBALL', color: '#fb923c', glow: 'rgba(251, 146, 60, 0.9)' },
  L: { code: 'L', name: 'TWIN LASERS', color: '#facc15', glow: 'rgba(250, 204, 21, 0.88)' },
};
const POWERUP_KEYS = ['M', 'W', 'F', 'L'];

// =========================================================================
// 5 HANDCRAFTED NEON BRICK STAGES
// Legend: '.' empty, '1' pink, '2' cyan, '3' violet, '4' amber, '5' lime,
//         'A' 2-HP armored chrome-cyan, 'B' 2-HP armored ruby, 'X' 3-HP titanium core
// =========================================================================
const BRICK_PALETTE = {
  '1': { hp: 1, fill: '#f43f5e', edge: '#fda4af', pts: 60 },
  '2': { hp: 1, fill: '#22d3ee', edge: '#a5f3fc', pts: 60 },
  '3': { hp: 1, fill: '#a855f7', edge: '#e9d5ff', pts: 70 },
  '4': { hp: 1, fill: '#facc15', edge: '#fef08a', pts: 80 },
  '5': { hp: 1, fill: '#34d399', edge: '#a7f3d0', pts: 70 },
  'A': { hp: 2, fill: '#38bdf8', edge: '#e0f2fe', pts: 140, armored: true },
  'B': { hp: 2, fill: '#fb7185', edge: '#ffe4e6', pts: 140, armored: true },
  'X': { hp: 3, fill: '#eab308', edge: '#fef9c3', pts: 240, armored: true, core: true },
};

const STAGES = [
  {
    name: 'Cyber Grid',
    rows: [
      'B11111111B',
      '3333AA3333',
      '2222222222',
      '44.2XX2.44',
      '5555555555',
      '..22..22..',
    ],
  },
  {
    name: 'Diamond Core',
    rows: [
      '....11....',
      '...1AA1...',
      '..22XX22..',
      '.33AXXA33.',
      '..44XX44..',
      '...5BB5...',
      '....22....',
    ],
  },
  {
    name: 'Synth Pyramid',
    rows: [
      '....XX....',
      '...4444...',
      '..11AA11..',
      '.33322333.',
      '22B2222B22',
      '5555555555',
      'A.A.BB.A.A',
    ],
  },
  {
    name: 'Twin Fortress',
    rows: [
      'B11B..B11B',
      '1XX1..1XX1',
      '222A..A222',
      '3333..3333',
      '4A44..44A4',
      '5555..5555',
      'BB22..22BB',
    ],
  },
  {
    name: 'Rainbow Matrix',
    rows: [
      '1234554321',
      'A123XX321A',
      '2B345543B2',
      '34X1221X43',
      '4512AA2154',
      '5123443215',
      'B234XX432B',
    ],
  },
];

// =========================================================================
// AMBIENT SYNTHWAVE BACKGROUND
// =========================================================================
const bgCanvas = document.getElementById('bg-canvas');
const bgCtx = bgCanvas.getContext('2d');
const bgStars = Array.from({ length: 64 }, () => ({
  x: Math.random(),
  y: Math.random() * 0.62,
  r: 0.7 + Math.random() * 1.8,
  phase: Math.random() * Math.PI * 2,
  color: ['#22d3ee', '#f43f5e', '#c084fc', '#ffffff'][Math.floor(Math.random() * 4)],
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

  // Subtle synth horizon grid lines
  const horizon = h * 0.62;
  bgCtx.save();
  bgCtx.strokeStyle = 'rgba(244, 63, 94, 0.14)';
  bgCtx.lineWidth = 1;
  for (let i = -8; i <= 8; i++) {
    bgCtx.beginPath();
    bgCtx.moveTo(w / 2 + i * 48, horizon);
    bgCtx.lineTo(w / 2 + i * 240, h);
    bgCtx.stroke();
  }
  const scroll = (t * 0.35) % 1;
  for (let i = 0; i < 8; i++) {
    const p = ((i + scroll) / 8) ** 1.9;
    const y = horizon + p * (h - horizon);
    bgCtx.strokeStyle = `rgba(34, 211, 238, ${0.06 + p * 0.16})`;
    bgCtx.beginPath();
    bgCtx.moveTo(0, y);
    bgCtx.lineTo(w, y);
    bgCtx.stroke();
  }
  bgCtx.restore();

  for (const s of bgStars) {
    bgCtx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.6 + s.phase));
    bgCtx.fillStyle = s.color;
    bgCtx.beginPath();
    bgCtx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
    bgCtx.fill();
  }
  bgCtx.globalAlpha = 1;
}

// =========================================================================
// SHELL INITIALIZATION
// =========================================================================
const shell = createCasualShell({
  gameId: 'neon-arkanoid',
  title: 'Neon Arkanoid',
  icon: '⚡',
  kicker: 'SYNTHWAVE BRICK BREAKER',
  description: 'Shatter 5 handcrafted neon synthwave fortresses, chain airborne brick combos, and catch glowing Multi-Ball, Wide Paddle, Fireball & Twin Laser capsules!',
  ctaLabel: 'ENGAGE GRID ➜',
  saveKey: 'pocket_cosmos_neon_arkanoid_v1',
  defaultName: 'Cyber Pilot',
  extraColLabel: 'Stage',
  guides: [
    { title: '🕹️ Smooth Control', text: 'Move paddle with Mouse, Touch, or Arrow / A-D keys. Press SPACE or Click to launch.' },
    { title: '💥 5 Neon Stages', text: 'Break Cyber Grid, Diamond Core, Synth Pyramid, Twin Fortress & Rainbow Matrix.' },
    { title: '💊 Power Capsules', text: 'Catch glowing M (3× Multi-Ball), W (Wide Paddle), F (Piercing Fireball), and L (Twin Lasers).' },
    { title: '🔥 Combo Chimes', text: 'Hit bricks consecutively without returning to paddle for ascending combo bonuses!' },
  ],
  hudPills: [
    { id: 'score', label: 'Score', value: '0' },
    { id: 'stage', label: 'Stage', value: '1 / 5' },
    { id: 'lives', label: 'Lives', value: '♥♥♥' },
    { id: 'combo', label: 'Chain', value: '1×' },
  ],
  onStart: () => startNewRun(),
  onRestart: () => startNewRun(),
  onHome: () => {
    state.active = false;
    state.demoMode = false;
    shell.hideToast();
  },
  getEntryStats: (save) => `BEST SCORE ${save.bestScore.toLocaleString()} · RUNS ${save.plays}`,
});

const stageWrap = document.createElement('div');
stageWrap.className = 'ark-stage-wrap';
stageWrap.innerHTML = `
  <div class="ark-frame">
    <canvas id="ark-canvas"></canvas>
  </div>
  <div class="ark-legend">
    <span><i class="ark-badge" style="background:#f43f5e">M</i>Multi-Ball 3×</span>
    <span><i class="ark-badge" style="background:#22d3ee">W</i>Wide Paddle</span>
    <span><i class="ark-badge" style="background:#fb923c">F</i>Fireball</span>
    <span><i class="ark-badge" style="background:#facc15">L</i>Twin Lasers</span>
  </div>
`;
shell.stage.appendChild(stageWrap);

const canvas = document.getElementById('ark-canvas');
const ctx = canvas.getContext('2d');

function setupCanvasDpr() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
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
  score: 0,
  stageIndex: 0,
  lives: 3,
  combo: 0,
  maxCombo: 1,
  time: 0,
  shake: 0,
  wallPulse: 0,

  paddle: {
    x: W / 2,
    w: BASE_PADDLE_W,
    targetW: BASE_PADDLE_W,
    hitGlow: 0,
  },
  keys: { left: false, right: false },

  buffs: {
    wide: 0,
    fire: 0,
    laser: 0,
    laserCooldown: 0,
  },

  bricks: [],
  balls: [],
  capsules: [],
  lasers: [],
  particles: [],
  popups: [],
};

function updateHud() {
  shell.setHud('score', state.score.toLocaleString());
  shell.setHud('stage', `${state.stageIndex + 1} / ${STAGES.length}`);
  shell.setHud('lives', state.lives > 0 ? '♥'.repeat(state.lives) : '—');
  shell.setHud('combo', `${Math.max(1, state.combo)}×`);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// =========================================================================
// STAGE & ENTITY BUILDERS
// =========================================================================
function buildStageBricks(stageIdx) {
  const def = STAGES[stageIdx % STAGES.length];
  const rows = def.rows;
  const cols = rows[0].length;
  const sideMargin = 38;
  const gapX = 6;
  const gapY = 6;
  const bw = (W - sideMargin * 2 - gapX * (cols - 1)) / cols;
  const bh = 23;
  const topY = 52;

  const list = [];
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < cols; c++) {
      const ch = rows[r][c];
      const spec = BRICK_PALETTE[ch];
      if (!spec) continue;
      list.push({
        x: sideMargin + c * (bw + gapX),
        y: topY + r * (bh + gapY),
        w: bw,
        h: bh,
        hp: spec.hp,
        maxHp: spec.hp,
        fill: spec.fill,
        edge: spec.edge,
        pts: spec.pts,
        armored: Boolean(spec.armored),
        core: Boolean(spec.core),
        flash: 0,
      });
    }
  }
  return list;
}

function makeBall({ x, y, vx = 0, vy = -BASE_BALL_SPEED, stuck = false, offsetX = 0 }) {
  return {
    x,
    y,
    vx,
    vy,
    r: BALL_R,
    stuck,
    offsetX,
    trail: [],
  };
}

function resetPaddleAndBall() {
  state.paddle.x = W / 2;
  state.paddle.w = BASE_PADDLE_W;
  state.paddle.targetW = BASE_PADDLE_W;
  state.paddle.hitGlow = 0;
  state.buffs.wide = 0;
  state.buffs.fire = 0;
  state.buffs.laser = 0;
  state.buffs.laserCooldown = 0;
  state.lasers = [];
  state.capsules = [];
  state.combo = 0;
  state.balls = [
    makeBall({
      x: state.paddle.x,
      y: PADDLE_Y - PADDLE_H / 2 - BALL_R - 1,
      stuck: true,
      offsetX: 0,
    }),
  ];
}

function loadStage(idx, announce = true) {
  state.stageIndex = idx;
  state.bricks = buildStageBricks(idx);
  resetPaddleAndBall();
  updateHud();
  if (announce) {
    const def = STAGES[idx % STAGES.length];
    shell.showToast(`⚡ Stage ${idx + 1}: ${def.name}`);
    spawnPopup(`STAGE ${idx + 1}`, W / 2, H * 0.56, '#22d3ee', def.name.toUpperCase(), 1.15);
  }
}

function startNewRun() {
  state.demoMode = false;
  state.active = true;
  state.score = 0;
  state.lives = 3;
  state.combo = 0;
  state.maxCombo = 1;
  state.shake = 0;
  state.particles = [];
  state.popups = [];
  shell.hideToast();
  loadStage(0, true);
}

// =========================================================================
// VFX & POWER-UP ACTIONS
// =========================================================================
function spawnShatter(x, y, color, count = 12, speedScale = 1) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = (70 + Math.random() * 210) * speedScale;
    state.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 35,
      size: 2.5 + Math.random() * 4.5,
      color,
      life: 0.35 + Math.random() * 0.38,
      maxLife: 0.73,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 10,
    });
  }
}

function spawnPopup(text, x, y, color = '#22d3ee', sub = '', scale = 1, persist = false) {
  state.popups.push({
    text,
    sub,
    x: clamp(x, 90, W - 90),
    y: clamp(y, 44, H - 64),
    vy: persist ? 0 : -44,
    color,
    life: persist ? 999 : 1.0,
    maxLife: persist ? 999 : 1.0,
    scale,
    persist,
  });
}

function maybeDropCapsule(brick) {
  const chance = brick.core ? 0.65 : brick.armored ? 0.36 : 0.21;
  if (Math.random() > chance) return;
  const code = POWERUP_KEYS[Math.floor(Math.random() * POWERUP_KEYS.length)];
  state.capsules.push({
    x: brick.x + brick.w / 2,
    y: brick.y + brick.h / 2,
    vy: 148,
    w: 38,
    h: 18,
    code,
    pulse: Math.random() * Math.PI * 2,
  });
}

function applyPowerUp(code, silent = false) {
  const meta = POWERUPS[code];
  if (!meta) return;

  if (!silent) {
    shell.audio.win();
    spawnPopup(meta.name + '!', state.paddle.x, PADDLE_Y - 34, meta.color, '', 1.05);
  }

  if (code === 'M') {
    // Multi-Ball 3x: launch any stuck balls first, then clone active balls at crisp angles
    const current = [...state.balls];
    const additions = [];
    for (const b of current) {
      if (b.stuck) {
        b.stuck = false;
        const speed = BASE_BALL_SPEED + state.stageIndex * 16;
        b.vx = (Math.random() - 0.5) * 160;
        b.vy = -Math.sqrt(Math.max(20000, speed * speed - b.vx * b.vx));
      }
      const speed = Math.hypot(b.vx, b.vy) || BASE_BALL_SPEED;
      const baseAng = Math.atan2(b.vy, b.vx);
      for (const delta of [-0.34, 0.34]) {
        if (state.balls.length + additions.length >= MAX_BALLS) break;
        const a = baseAng + delta;
        let vx = Math.cos(a) * speed;
        let vy = Math.sin(a) * speed;
        if (Math.abs(vy) < speed * 0.3) vy = (vy >= 0 ? 1 : -1) * speed * 0.45;
        additions.push(makeBall({ x: b.x, y: b.y, vx, vy, stuck: false }));
      }
    }
    state.balls.push(...additions);
  } else if (code === 'W') {
    state.buffs.wide = 14;
    state.paddle.targetW = WIDE_PADDLE_W;
  } else if (code === 'F') {
    state.buffs.fire = 10;
  } else if (code === 'L') {
    state.buffs.laser = 11;
    state.buffs.laserCooldown = 0.05;
  }
}

function launchStuckBalls(silent = false) {
  let launched = false;
  const speed = BASE_BALL_SPEED + state.stageIndex * 16;
  for (const b of state.balls) {
    if (b.stuck) {
      b.stuck = false;
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.44;
      b.vx = Math.cos(angle) * speed;
      b.vy = Math.sin(angle) * speed;
      launched = true;
    }
  }
  if (launched && !silent) {
    shell.audio.pop(620);
    state.paddle.hitGlow = 1;
  }
  return launched;
}

// =========================================================================
// COLLISION & PHYSICS STEP
// =========================================================================
function damageBrick(brick, dmg = 1, fromLaser = false, silent = false) {
  brick.hp -= dmg;
  brick.flash = 1;
  const cx = brick.x + brick.w / 2;
  const cy = brick.y + brick.h / 2;

  if (brick.hp <= 0) {
    if (!fromLaser) {
      state.combo += 1;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
    }
    const mult = Math.min(6, Math.max(1, state.combo));
    const pts = brick.pts * mult;
    state.score += pts;
    spawnShatter(cx, cy, brick.fill, brick.armored ? 18 : 11, brick.armored ? 1.2 : 1);
    if (brick.armored) state.shake = Math.min(8, state.shake + 3.5);
    if (mult >= 3 || brick.armored) {
      spawnPopup(mult >= 2 ? `+${pts} ${mult}×` : `+${pts}`, cx, cy, brick.fill, '', mult >= 4 ? 1.05 : 0.9);
    }
    maybeDropCapsule(brick);
    if (!silent) {
      shell.audio.combo(Math.max(0, state.combo - 1));
    }
    updateHud();
    return true;
  } else {
    spawnShatter(cx, cy, '#ffffff', 5, 0.7);
    if (!silent) shell.audio.tone(360 + brick.hp * 80, 0.08, 'square', 0.08, 280);
    return false;
  }
}

function stepPhysics(dt, silent = false) {
  // Keyboard paddle control
  const paddleSpeed = 580;
  if (state.keys.left) state.paddle.x -= paddleSpeed * dt;
  if (state.keys.right) state.paddle.x += paddleSpeed * dt;

  // Buff timers
  if (state.buffs.wide > 0) {
    state.buffs.wide = Math.max(0, state.buffs.wide - dt);
    if (state.buffs.wide === 0) state.paddle.targetW = BASE_PADDLE_W;
  }
  if (state.buffs.fire > 0) state.buffs.fire = Math.max(0, state.buffs.fire - dt);
  if (state.buffs.laser > 0) {
    state.buffs.laser = Math.max(0, state.buffs.laser - dt);
    state.buffs.laserCooldown -= dt;
    if (state.buffs.laserCooldown <= 0 && !state.balls.every((b) => b.stuck)) {
      state.buffs.laserCooldown = 0.28;
      const offset = state.paddle.w / 2 - 11;
      state.lasers.push(
        { x: state.paddle.x - offset, y: PADDLE_Y - PADDLE_H / 2 - 6, vy: -680 },
        { x: state.paddle.x + offset, y: PADDLE_Y - PADDLE_H / 2 - 6, vy: -680 },
      );
      if (!silent) shell.audio.tone(920, 0.06, 'sawtooth', 0.05, 420);
    }
  }

  // Smooth paddle width & clamp
  state.paddle.w += (state.paddle.targetW - state.paddle.w) * Math.min(1, dt * 12);
  const halfP = state.paddle.w / 2;
  state.paddle.x = clamp(state.paddle.x, WALL_PAD + halfP, W - WALL_PAD - halfP);
  if (state.paddle.hitGlow > 0) state.paddle.hitGlow = Math.max(0, state.paddle.hitGlow - dt * 3.4);

  // Update lasers
  for (let i = state.lasers.length - 1; i >= 0; i--) {
    const l = state.lasers[i];
    l.y += l.vy * dt;
    if (l.y < TOP_HUD_SAFE) {
      state.lasers.splice(i, 1);
      continue;
    }
    let hit = false;
    for (let j = state.bricks.length - 1; j >= 0; j--) {
      const br = state.bricks[j];
      if (l.x >= br.x - 3 && l.x <= br.x + br.w + 3 && l.y >= br.y && l.y <= br.y + br.h) {
        const broke = damageBrick(br, 1, true, silent);
        if (broke) state.bricks.splice(j, 1);
        hit = true;
        break;
      }
    }
    if (hit) state.lasers.splice(i, 1);
  }

  // Update falling power-up capsules
  for (let i = state.capsules.length - 1; i >= 0; i--) {
    const cap = state.capsules[i];
    cap.y += cap.vy * dt;
    cap.pulse += dt * 7;
    if (
      cap.y + cap.h / 2 >= PADDLE_Y - PADDLE_H / 2 &&
      cap.y - cap.h / 2 <= PADDLE_Y + PADDLE_H / 2 &&
      Math.abs(cap.x - state.paddle.x) <= state.paddle.w / 2 + cap.w / 2
    ) {
      applyPowerUp(cap.code, silent);
      spawnShatter(cap.x, cap.y, POWERUPS[cap.code].color, 14, 1);
      state.capsules.splice(i, 1);
      continue;
    }
    if (cap.y > H + 24) state.capsules.splice(i, 1);
  }

  // Sub-step balls for crisp, zero-tunneling collisions
  const subSteps = 3;
  const subDt = dt / subSteps;
  const isFire = state.buffs.fire > 0;

  for (let bIdx = state.balls.length - 1; bIdx >= 0; bIdx--) {
    const b = state.balls[bIdx];
    if (b.stuck) {
      b.x = state.paddle.x + b.offsetX;
      b.y = PADDLE_Y - PADDLE_H / 2 - b.r - 1;
      continue;
    }

    for (let step = 0; step < subSteps; step++) {
      b.x += b.vx * subDt;
      b.y += b.vy * subDt;

      // Wall bounces
      if (b.x - b.r < WALL_PAD) {
        b.x = WALL_PAD + b.r;
        b.vx = Math.abs(b.vx);
        state.wallPulse = 0.6;
        if (!silent) shell.audio.pop(420);
      } else if (b.x + b.r > W - WALL_PAD) {
        b.x = W - WALL_PAD - b.r;
        b.vx = -Math.abs(b.vx);
        state.wallPulse = 0.6;
        if (!silent) shell.audio.pop(420);
      }
      if (b.y - b.r < TOP_HUD_SAFE) {
        b.y = TOP_HUD_SAFE + b.r;
        b.vy = Math.abs(b.vy);
        state.wallPulse = 0.6;
        if (!silent) shell.audio.pop(460);
      }

      // Paddle bounce
      const pTop = PADDLE_Y - PADDLE_H / 2;
      const pBot = PADDLE_Y + PADDLE_H / 2;
      if (
        b.vy > 0 &&
        b.y + b.r >= pTop &&
        b.y - b.r <= pBot &&
        b.x >= state.paddle.x - halfP - b.r * 0.7 &&
        b.x <= state.paddle.x + halfP + b.r * 0.7
      ) {
        const hitNorm = clamp((b.x - state.paddle.x) / halfP, -1, 1);
        const speed = Math.min(590, Math.hypot(b.vx, b.vy) * 1.012);
        const bounceAng = -Math.PI / 2 + hitNorm * 1.08;
        b.vx = Math.cos(bounceAng) * speed;
        b.vy = Math.sin(bounceAng) * speed;
        b.y = pTop - b.r - 0.5;
        state.paddle.hitGlow = 1;
        state.combo = 0;
        updateHud();
        spawnShatter(b.x, pTop, '#22d3ee', 7, 0.7);
        if (!silent) shell.audio.tone(240, 0.09, 'triangle', 0.13, 380);
      }

      // Brick collisions
      for (let j = state.bricks.length - 1; j >= 0; j--) {
        const br = state.bricks[j];
        const closestX = clamp(b.x, br.x, br.x + br.w);
        const closestY = clamp(b.y, br.y, br.y + br.h);
        const dx = b.x - closestX;
        const dy = b.y - closestY;
        if (dx * dx + dy * dy <= b.r * b.r) {
          const broke = damageBrick(br, isFire ? 2 : 1, false, silent);
          if (broke) state.bricks.splice(j, 1);

          if (!isFire) {
            // Determine collision normal via overlap depth
            const overlapLeft = b.x + b.r - br.x;
            const overlapRight = br.x + br.w - (b.x - b.r);
            const overlapTop = b.y + b.r - br.y;
            const overlapBottom = br.y + br.h - (b.y - b.r);
            const minX = Math.min(overlapLeft, overlapRight);
            const minY = Math.min(overlapTop, overlapBottom);
            if (minX < minY) {
              b.vx = -b.vx;
            } else {
              b.vy = -b.vy;
            }
            // Prevent shallow horizontal loops
            const spd = Math.hypot(b.vx, b.vy);
            if (Math.abs(b.vy) < spd * 0.22) {
              b.vy = (b.vy >= 0 ? 1 : -1) * spd * 0.28;
              b.vx = Math.sign(b.vx || 1) * Math.sqrt(Math.max(1, spd * spd - b.vy * b.vy));
            }
            break;
          }
        }
      }
    }

    // Record glowing trail
    b.trail.push({ x: b.x, y: b.y, fire: isFire });
    if (b.trail.length > 14) b.trail.shift();

    if (isFire && Math.random() < 0.45) {
      state.particles.push({
        x: b.x + (Math.random() - 0.5) * 6,
        y: b.y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 40,
        size: 2.5 + Math.random() * 2.5,
        color: Math.random() > 0.4 ? '#fb923c' : '#fef08a',
        life: 0.24,
        maxLife: 0.24,
        rot: 0,
        vrot: 4,
      });
    }

    // Ball lost below bottom
    if (b.y - b.r > H + 10) {
      state.balls.splice(bIdx, 1);
    }
  }

  // Check if all balls lost
  if (state.balls.length === 0 && state.active) {
    state.lives -= 1;
    state.shake = 7;
    updateHud();
    if (!silent) shell.audio.fail();
    if (state.lives <= 0) {
      state.active = false;
      shell.recordResult({
        score: state.score,
        extra: `Stage ${state.stageIndex + 1}`,
        stage: state.stageIndex + 1,
        cleared: false,
        tag: 'GRID BREACHED',
        heading: 'Out of Lives!',
        summary: `Score ${state.score.toLocaleString()} · Reached Stage ${state.stageIndex + 1} (${STAGES[state.stageIndex].name})`,
      });
      return;
    }
    resetPaddleAndBall();
    if (!silent) shell.showToast(`♥ ${state.lives} ${state.lives === 1 ? 'Life' : 'Lives'} Remaining — Launch!`);
  }

  // Check stage clear
  if (state.bricks.length === 0 && state.active) {
    const clearBonus = 500 + state.stageIndex * 250;
    state.score += clearBonus;
    state.shake = 7;
    if (!silent) shell.audio.win();

    if (state.stageIndex + 1 >= STAGES.length) {
      state.active = false;
      updateHud();
      shell.recordResult({
        score: state.score,
        extra: 'All 5 Cleared!',
        stage: STAGES.length,
        cleared: true,
        tag: 'SYNTHWAVE CHAMPION',
        heading: 'All 5 Grids Shattered!',
        summary: `Final Score ${state.score.toLocaleString()} · Peak Chain ${state.maxCombo}×`,
      });
      return;
    }
    loadStage(state.stageIndex + 1, !silent);
  }
}

// =========================================================================
// INPUT HANDLERS
// =========================================================================
function setPaddleFromPointer(clientX) {
  const rect = canvas.getBoundingClientRect();
  const px = ((clientX - rect.left) / rect.width) * W;
  const halfP = state.paddle.w / 2;
  state.paddle.x = clamp(px, WALL_PAD + halfP, W - WALL_PAD - halfP);
}

canvas.addEventListener('pointermove', (ev) => {
  if (!state.active || state.demoMode || shell.isModalOpen()) return;
  setPaddleFromPointer(ev.clientX);
});

canvas.addEventListener('pointerdown', (ev) => {
  if (!state.active || state.demoMode || shell.isModalOpen()) return;
  shell.audio.unlock();
  setPaddleFromPointer(ev.clientX);
  launchStuckBalls(false);
});

window.addEventListener('keydown', (ev) => {
  if (!state.active || state.demoMode || shell.isModalOpen()) return;
  if (ev.code === 'ArrowLeft' || ev.code === 'KeyA') state.keys.left = true;
  if (ev.code === 'ArrowRight' || ev.code === 'KeyD') state.keys.right = true;
  if (ev.code === 'Space' || ev.code === 'Enter') {
    ev.preventDefault();
    shell.audio.unlock();
    launchStuckBalls(false);
  }
});

window.addEventListener('keyup', (ev) => {
  if (ev.code === 'ArrowLeft' || ev.code === 'KeyA') state.keys.left = false;
  if (ev.code === 'ArrowRight' || ev.code === 'KeyD') state.keys.right = false;
});

// =========================================================================
// RENDERING: SYNTHWAVE ARENA, BRICKS, CAPSULES, LASERS, BALLS
// =========================================================================
function drawArenaBackdrop() {
  // Deep midnight-violet gradient
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#07071a');
  bg.addColorStop(0.55, '#130b2c');
  bg.addColorStop(1, '#1e0b38');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Distant synthwave sunset glow near center-bottom
  const sun = ctx.createRadialGradient(W / 2, H * 0.62, 16, W / 2, H * 0.62, 230);
  sun.addColorStop(0, 'rgba(244, 63, 94, 0.24)');
  sun.addColorStop(0.5, 'rgba(168, 85, 247, 0.12)');
  sun.addColorStop(1, 'rgba(9, 9, 30, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);

  // Subtle internal cyber perspective grid
  const hor = H * 0.64;
  ctx.save();
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.1)';
  ctx.lineWidth = 1;
  for (let i = -7; i <= 7; i++) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + i * 38, hor);
    ctx.lineTo(W / 2 + i * 150, H);
    ctx.stroke();
  }
  const scroll = (state.time * 0.5) % 1;
  for (let i = 0; i < 6; i++) {
    const p = ((i + scroll) / 6) ** 1.8;
    const y = hor + p * (H - hor);
    ctx.strokeStyle = `rgba(244, 63, 94, ${0.06 + p * 0.14})`;
    ctx.beginPath();
    ctx.moveTo(WALL_PAD, y);
    ctx.lineTo(W - WALL_PAD, y);
    ctx.stroke();
  }
  ctx.restore();

  // Neon arena wall rails
  ctx.save();
  const pulse = 0.45 + state.wallPulse * 0.55;
  ctx.strokeStyle = `rgba(34, 211, 238, ${pulse})`;
  ctx.lineWidth = 3;
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = 12 + state.wallPulse * 14;
  ctx.beginPath();
  ctx.moveTo(WALL_PAD, H - 6);
  ctx.lineTo(WALL_PAD, TOP_HUD_SAFE);
  ctx.lineTo(W - WALL_PAD, TOP_HUD_SAFE);
  ctx.lineTo(W - WALL_PAD, H - 6);
  ctx.stroke();
  ctx.restore();
}

function drawBrick(br) {
  ctx.save();
  ctx.shadowColor = br.fill;
  ctx.shadowBlur = br.core ? 14 : 8;

  const grad = ctx.createLinearGradient(br.x, br.y, br.x, br.y + br.h);
  grad.addColorStop(0, br.edge);
  grad.addColorStop(0.28, br.fill);
  grad.addColorStop(1, '#120b28');

  ctx.fillStyle = br.flash > 0.1 ? '#ffffff' : grad;
  ctx.beginPath();
  ctx.roundRect(br.x, br.y, br.w, br.h, 5);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = br.armored ? '#ffffff' : br.edge;
  ctx.lineWidth = br.armored ? 2 : 1.2;
  ctx.stroke();

  // Top glossy strip
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.fillRect(br.x + 4, br.y + 3, br.w - 8, 4);

  // Armored rivets & core badge
  if (br.armored) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(br.x + 7, br.y + br.h / 2, 2.2, 0, Math.PI * 2);
    ctx.arc(br.x + br.w - 7, br.y + br.h / 2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (br.core) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '900 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(br.hp), br.x + br.w / 2, br.y + br.h / 2 + 0.5);
  }

  // Fracture cracks when damaged
  if (br.hp < br.maxHp) {
    ctx.strokeStyle = 'rgba(10, 10, 26, 0.88)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(br.x + br.w * 0.35, br.y + 2);
    ctx.lineTo(br.x + br.w * 0.48, br.y + br.h * 0.55);
    ctx.lineTo(br.x + br.w * 0.38, br.y + br.h - 2);
    if (br.maxHp - br.hp >= 2) {
      ctx.moveTo(br.x + br.w * 0.68, br.y + 2);
      ctx.lineTo(br.x + br.w * 0.56, br.y + br.h * 0.62);
      ctx.lineTo(br.x + br.w * 0.72, br.y + br.h - 2);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawPaddle() {
  const { x, w, hitGlow } = state.paddle;
  const px = x - w / 2;
  const py = PADDLE_Y - PADDLE_H / 2;

  ctx.save();

  // Hit-glow aura burst
  if (hitGlow > 0.01) {
    ctx.strokeStyle = `rgba(34, 211, 238, ${hitGlow * 0.85})`;
    ctx.lineWidth = 3 + hitGlow * 4;
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.roundRect(px - 4, py - 4, w + 8, PADDLE_H + 8, 12);
    ctx.stroke();
  }

  // Twin Laser Cannons on paddle wings
  if (state.buffs.laser > 0) {
    const lx1 = px + 6;
    const lx2 = px + w - 14;
    ctx.fillStyle = '#facc15';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.roundRect(lx1, py - 10, 8, 12, 3);
    ctx.roundRect(lx2, py - 10, 8, 12, 3);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(lx1 + 2.5, py - 12, 3, 5);
    ctx.fillRect(lx2 + 2.5, py - 12, 3, 5);
  }

  // Main cyber paddle body
  ctx.shadowColor = state.buffs.wide > 0 ? '#22d3ee' : '#f43f5e';
  ctx.shadowBlur = 16;
  const pGrad = ctx.createLinearGradient(px, py, px, py + PADDLE_H);
  pGrad.addColorStop(0, '#e0f2fe');
  pGrad.addColorStop(0.45, '#22d3ee');
  pGrad.addColorStop(1, '#0e7490');
  ctx.fillStyle = pGrad;
  ctx.beginPath();
  ctx.roundRect(px, py, w, PADDLE_H, 8);
  ctx.fill();

  // Neon pink end bumpers
  ctx.shadowBlur = 8;
  ctx.shadowColor = '#f43f5e';
  ctx.fillStyle = '#f43f5e';
  ctx.beginPath();
  ctx.roundRect(px, py, 14, PADDLE_H, [8, 2, 2, 8]);
  ctx.roundRect(px + w - 14, py, 14, PADDLE_H, [2, 8, 8, 2]);
  ctx.fill();

  // Central energy core slit
  ctx.shadowBlur = 0;
  ctx.fillStyle = hitGlow > 0.2 ? '#ffffff' : '#fde047';
  ctx.beginPath();
  ctx.roundRect(x - 16, py + 4, 32, 4, 2);
  ctx.fill();

  ctx.restore();
}

function drawBall(b) {
  const isFire = state.buffs.fire > 0 || b.forceFire;

  // Glowing trail
  for (let i = 0; i < b.trail.length; i++) {
    const pt = b.trail[i];
    const frac = (i + 1) / b.trail.length;
    ctx.save();
    ctx.globalAlpha = frac * 0.55;
    ctx.fillStyle = pt.fire || isFire ? '#fb923c' : '#22d3ee';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, b.r * (0.35 + frac * 0.65), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Ball body + luminous halo
  ctx.save();
  ctx.shadowColor = isFire ? '#fb923c' : '#22d3ee';
  ctx.shadowBlur = isFire ? 20 : 16;
  const g = ctx.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, b.r);
  if (isFire) {
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, '#fde047');
    g.addColorStop(1, '#f97316');
  } else {
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, '#a5f3fc');
    g.addColorStop(1, '#f43f5e');
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCapsule(cap) {
  const meta = POWERUPS[cap.code];
  ctx.save();
  ctx.translate(cap.x, cap.y);
  const glow = 12 + Math.sin(cap.pulse) * 5;
  ctx.shadowColor = meta.color;
  ctx.shadowBlur = glow;

  // Pill body
  const g = ctx.createLinearGradient(0, -cap.h / 2, 0, cap.h / 2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.35, meta.color);
  g.addColorStop(1, '#09091e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(-cap.w / 2, -cap.h / 2, cap.w, cap.h, cap.h / 2);
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  // Crisp letter badge
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#060918';
  ctx.font = '900 12px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cap.code, 0, 0.5);
  ctx.restore();
}

function drawBuffBars() {
  const active = [];
  if (state.buffs.wide > 0) active.push({ label: 'WIDE', color: '#22d3ee', pct: Math.min(1, state.buffs.wide / 14) });
  if (state.buffs.fire > 0) active.push({ label: 'FIRE', color: '#fb923c', pct: Math.min(1, state.buffs.fire / 10) });
  if (state.buffs.laser > 0) active.push({ label: 'LASER', color: '#facc15', pct: Math.min(1, state.buffs.laser / 11) });
  if (!active.length) return;

  let bx = 24;
  const by = H - 14;
  for (const item of active) {
    ctx.save();
    ctx.fillStyle = 'rgba(9, 9, 30, 0.8)';
    ctx.beginPath();
    ctx.roundRect(bx, by - 8, 76, 10, 5);
    ctx.fill();
    ctx.fillStyle = item.color;
    ctx.beginPath();
    ctx.roundRect(bx + 1, by - 7, Math.max(4, 74 * item.pct), 8, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 9px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(item.label, bx + 4, by - 11);
    ctx.restore();
    bx += 86;
  }
}

function render() {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }

  drawArenaBackdrop();

  // Stage watermark label at top right inside arena
  ctx.save();
  ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
  ctx.font = '800 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(STAGES[state.stageIndex % STAGES.length].name.toUpperCase(), W - 24, 34);
  ctx.restore();

  // Bricks
  for (const br of state.bricks) drawBrick(br);

  // Twin laser beams
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const l of state.lasers) {
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.roundRect(l.x - 2.5, l.y - 16, 5, 22, 2.5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(l.x - 1, l.y - 14, 2, 18);
  }
  ctx.restore();

  // Falling capsules
  for (const cap of state.capsules) drawCapsule(cap);

  // Paddle
  drawPaddle();

  // Balls
  for (const b of state.balls) drawBall(b);

  // Launch prompt when ball is stuck
  if (state.active && !state.demoMode && state.balls.some((b) => b.stuck)) {
    const pulse = 0.55 + 0.45 * Math.sin(state.time * 5);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '800 14px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CLICK OR PRESS SPACE TO LAUNCH', W / 2, PADDLE_Y - 38);
    ctx.restore();
  }

  // Shatter particles
  for (const p of state.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    ctx.restore();
  }

  // Floating popups
  for (const pop of state.popups) {
    const a = pop.persist ? 1 : Math.min(1, (pop.life / pop.maxLife) * 1.6);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(pop.x, pop.y);
    ctx.scale(pop.scale, pop.scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 22px "Segoe UI", sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(6, 6, 22, 0.92)';
    ctx.strokeText(pop.text, 0, pop.sub ? -8 : 0);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, 0, pop.sub ? -8 : 0);
    if (pop.sub) {
      ctx.font = '800 13px "Segoe UI", sans-serif';
      ctx.strokeText(pop.sub, 0, 14);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(pop.sub, 0, 14);
    }
    ctx.restore();
  }

  drawBuffBars();
  ctx.restore();
}

// =========================================================================
// MAIN LOOP
// =========================================================================
let lastTime = performance.now();

function update(dt) {
  state.time += dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
  if (state.wallPulse > 0) state.wallPulse = Math.max(0, state.wallPulse - dt * 2.5);

  for (const br of state.bricks) {
    if (br.flash > 0) br.flash = Math.max(0, br.flash - dt * 6);
  }

  // Update VFX particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    if (state.demoMode && p.loop) {
      p.x += p.vx * dt * 0.28;
      p.y += p.vy * dt * 0.28;
      p.rot += p.vrot * dt * 0.5;
      p.life -= dt * 0.55;
      if (p.life <= 0) {
        p.x = p.ox;
        p.y = p.oy;
        p.life = p.maxLife;
      }
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 320 * dt;
    p.rot += p.vrot * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  for (let i = state.popups.length - 1; i >= 0; i--) {
    const pop = state.popups[i];
    if (pop.persist) continue;
    pop.y += pop.vy * dt;
    pop.vy *= 0.95;
    pop.life -= dt;
    if (pop.life <= 0) state.popups.splice(i, 1);
  }

  if (state.demoMode) {
    for (const cap of state.capsules) cap.pulse += dt * 7;
    state.paddle.hitGlow = 0.45 + 0.35 * Math.sin(state.time * 5);
    return;
  }

  if (state.active) {
    stepPhysics(dt, false);
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  drawBg(state.time);
  render();
  requestAnimationFrame(frame);
}

// Initialize initial stage preview so canvas isn't blank
state.bricks = buildStageBricks(0);
resetPaddleAndBall();
requestAnimationFrame(frame);

// =========================================================================
// SELF-TESTS & COVER DEMO HOOK
// =========================================================================
function runSelfTests() {
  const checks = [];
  const assert = (name, cond, detail = '') => {
    checks.push({ name, ok: Boolean(cond), detail });
    if (!cond) throw new Error(`Self-test failed: ${name} (${detail})`);
  };

  try {
    // 1. Stage spawns bricks across all 5 handcrafted stages
    for (let s = 0; s < STAGES.length; s++) {
      const b = buildStageBricks(s);
      assert(`stage_${s + 1}_spawns_bricks`, b.length >= 20, `count=${b.length}`);
    }

    startNewRun();
    const initBricks = state.bricks.length;
    assert('run_starts_with_bricks', initBricks > 0, `bricks=${initBricks}`);
    assert('ball_starts_stuck_on_paddle', state.balls.length === 1 && state.balls[0].stuck === true);

    // 2. Ball launches and bounces off wall
    const launched = launchStuckBalls(true);
    assert('ball_launches', launched && state.balls[0].stuck === false);
    const ball = state.balls[0];
    ball.x = WALL_PAD + ball.r + 2;
    ball.y = 260;
    ball.vx = -360;
    ball.vy = -120;
    stepPhysics(0.04, true);
    assert('ball_bounces_off_left_wall', ball.vx > 0, `vx=${ball.vx.toFixed(1)}`);

    // 3. Ball-brick collision breaks 1-HP brick & awards score
    const targetBrick = state.bricks.find((br) => br.hp === 1);
    assert('found_1hp_brick', Boolean(targetBrick));
    const beforeCount = state.bricks.length;
    const beforeScore = state.score;
    ball.x = targetBrick.x + targetBrick.w / 2;
    ball.y = targetBrick.y + targetBrick.h + ball.r + 2;
    ball.vx = 0;
    ball.vy = -420;
    stepPhysics(0.04, true);
    assert('brick_broken_on_collision', state.bricks.length === beforeCount - 1, `before=${beforeCount}, after=${state.bricks.length}`);
    assert('score_awarded_on_break', state.score > beforeScore, `score=${state.score}`);

    // 4. Power-up capsules apply Multi-Ball (M) and Wide Paddle (W)
    const ballsBeforeM = state.balls.length;
    applyPowerUp('M', true);
    assert('multiball_powerup_spawns_3x', state.balls.length >= ballsBeforeM * 3, `balls=${state.balls.length}`);

    applyPowerUp('W', true);
    assert('wide_paddle_powerup_expands', state.paddle.targetW === WIDE_PADDLE_W && state.buffs.wide > 0, `targetW=${state.paddle.targetW}`);

    applyPowerUp('F', true);
    applyPowerUp('L', true);
    assert('fireball_and_laser_active', state.buffs.fire > 0 && state.buffs.laser > 0);

    // 5. Restore title screen cleanly
    state.active = false;
    state.demoMode = false;
    state.particles = [];
    state.popups = [];
    state.lasers = [];
    state.capsules = [];
    state.bricks = buildStageBricks(0);
    resetPaddleAndBall();
    shell.hideToast();
    shell.showTitle();

    return { ok: true, id: 'neon-arkanoid', passed: checks.length, checks };
  } catch (err) {
    state.active = false;
    state.demoMode = false;
    shell.showTitle();
    return { ok: false, id: 'neon-arkanoid', error: err.message, checks };
  }
}

function startDemoForCover() {
  shell.hideToast();
  shell.showGame();

  state.active = true;
  state.demoMode = true;
  state.stageIndex = 4; // Rainbow Matrix for maximum neon vibrancy
  state.score = 12450;
  state.lives = 3;
  state.combo = 6;
  state.maxCombo = 6;
  state.shake = 0;
  state.wallPulse = 0.65;

  // Build Rainbow Matrix & carve a dramatic mid-battle breach in the lower-center
  state.bricks = buildStageBricks(4).filter((br, idx) => {
    const cx = br.x + br.w / 2;
    const cy = br.y + br.h / 2;
    if (cy > 180 && cx > 270 && cx < 530) return false;
    if (idx % 9 === 4 && cy > 130) return false;
    return true;
  });
  // Crack a couple armored bricks for battle-worn authenticity
  for (const br of state.bricks) {
    if (br.armored && br.x > 220 && br.x < 560) br.hp = Math.max(1, br.hp - 1);
  }

  // Wide paddle with Twin Laser Cannons active
  state.paddle.x = W * 0.48;
  state.paddle.w = WIDE_PADDLE_W;
  state.paddle.targetW = WIDE_PADDLE_W;
  state.paddle.hitGlow = 0.7;
  state.buffs.wide = 11.5;
  state.buffs.fire = 7.2;
  state.buffs.laser = 8.4;

  // Active twin laser beams streaking upward into bricks
  const wingOffset = WIDE_PADDLE_W / 2 - 11;
  state.lasers = [
    { x: state.paddle.x - wingOffset, y: 390, vy: -680 },
    { x: state.paddle.x + wingOffset, y: 390, vy: -680 },
    { x: state.paddle.x - wingOffset, y: 265, vy: -680 },
    { x: state.paddle.x + wingOffset, y: 265, vy: -680 },
  ];

  // 3 blazing balls mid-flight with crisp luminous trails
  const makeTrail = (x, y, dx, dy, fire = false) =>
    Array.from({ length: 13 }, (_, i) => ({
      x: x - dx * (13 - i) * 5.2,
      y: y - dy * (13 - i) * 5.2,
      fire,
    }));

  const b1 = makeBall({ x: 356, y: 238, vx: -240, vy: -320, stuck: false });
  b1.forceFire = true;
  b1.trail = makeTrail(356, 238, -0.58, -0.82, true);

  const b2 = makeBall({ x: 482, y: 204, vx: 260, vy: -290, stuck: false });
  b2.forceFire = false;
  b2.trail = makeTrail(482, 204, 0.65, -0.74, false);

  const b3 = makeBall({ x: 256, y: 316, vx: 290, vy: -260, stuck: false });
  b3.forceFire = false;
  b3.trail = makeTrail(256, 316, 0.72, -0.68, false);

  state.balls = [b1, b2, b3];

  // Falling glowing power-up capsules
  state.capsules = [
    { x: 298, y: 342, vy: 148, w: 38, h: 18, code: 'M', pulse: 0.4 },
    { x: 544, y: 318, vy: 148, w: 38, h: 18, code: 'L', pulse: 2.1 },
    { x: 422, y: 286, vy: 148, w: 38, h: 18, code: 'W', pulse: 3.8 },
  ];

  // Looping neon brick shatter bursts around impact points
  state.particles = [];
  const impactZones = [
    [356, 224, '#fb923c'],
    [482, 192, '#22d3ee'],
    [392, 178, '#f43f5e'],
    [438, 184, '#facc15'],
  ];
  for (const [ix, iy, col] of impactZones) {
    for (let i = 0; i < 14; i++) {
      const ang = (Math.PI * 2 * i) / 14 + Math.random() * 0.4;
      const spd = 45 + Math.random() * 140;
      const ox = ix + Math.cos(ang) * (6 + Math.random() * 14);
      const oy = iy + Math.sin(ang) * (6 + Math.random() * 14);
      state.particles.push({
        x: ox,
        y: oy,
        ox,
        oy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.random() * 4,
        color: col,
        life: 0.35 + Math.random() * 0.5,
        maxLife: 0.85,
        rot: Math.random() * Math.PI,
        vrot: 6,
        loop: true,
      });
    }
  }

  // Crisp floating action popups
  state.popups = [];
  spawnPopup('+360 6× CHAIN!', 410, 250, '#fde047', 'FIREBALL + TWIN LASERS', 1.12, true);

  updateHud();
  render();
}

window.__casualGame = {
  id: 'neon-arkanoid',
  runSelfTests,
  startDemoForCover,
};
