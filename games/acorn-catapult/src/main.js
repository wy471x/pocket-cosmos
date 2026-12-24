import { createCasualShell } from '../../../shared/casual-shell.js';

const W = 960;
const H = 520;
const GROUND_Y = 456;
const SLING_X = 162;
const SLING_Y = 356;
const MAX_PULL = 96;
const LAUNCH_POWER = 8.4;
const GRAVITY = 560;
const ACORN_R = 14;

// Subtle ambient autumn meadow canvas behind title screen
const bgCanvas = document.getElementById('bg-canvas');
const bgCtx = bgCanvas.getContext('2d');
const bgLeaves = Array.from({ length: 28 }, (_, i) => ({
  x: (i * 73) % 100,
  y: (i * 41) % 100,
  size: 5 + (i % 4) * 2.5,
  speed: 12 + (i % 5) * 6,
  drift: 0.6 + (i % 3) * 0.4,
  phase: i * 1.3,
  color: ['#f59e0b', '#fb923c', '#eab308', '#86efac', '#d97706'][i % 5],
}));

function resizeBg() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  bgCanvas.width = Math.floor(window.innerWidth * dpr);
  bgCanvas.height = Math.floor(window.innerHeight * dpr);
  bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeBg);
resizeBg();

function drawAmbientBg(t) {
  const bw = window.innerWidth;
  const bh = window.innerHeight;
  const grad = bgCtx.createLinearGradient(0, 0, 0, bh);
  grad.addColorStop(0, '#102116');
  grad.addColorStop(0.6, '#1f3b24');
  grad.addColorStop(1, '#3b2d17');
  bgCtx.fillStyle = grad;
  bgCtx.fillRect(0, 0, bw, bh);

  for (const lf of bgLeaves) {
    const px = ((lf.x / 100) * bw + t * lf.speed * 1.4 + Math.sin(t + lf.phase) * 24) % (bw + 40) - 20;
    const py = ((lf.y / 100) * bh + t * lf.speed) % (bh + 40) - 20;
    bgCtx.save();
    bgCtx.translate(px, py);
    bgCtx.rotate(Math.sin(t * lf.drift + lf.phase) * 1.2);
    bgCtx.fillStyle = lf.color;
    bgCtx.globalAlpha = 0.28;
    bgCtx.beginPath();
    bgCtx.ellipse(0, 0, lf.size, lf.size * 0.52, 0, 0, Math.PI * 2);
    bgCtx.fill();
    bgCtx.restore();
  }
}

// Materials definition
const MATERIALS = {
  wood: {
    hp: 62,
    mass: 1.0,
    score: 100,
    fill: '#b4692c',
    fillDark: '#854617',
    stroke: '#5c2d0c',
    particles: ['#d97706', '#b45309', '#fde68a', '#92400e'],
  },
  ice: {
    hp: 30,
    mass: 0.65,
    score: 120,
    fill: '#7dd3fc',
    fillDark: '#38bdf8',
    stroke: '#e0f2fe',
    particles: ['#e0f2fe', '#7dd3fc', '#38bdf8', '#ffffff'],
  },
  stone: {
    hp: 132,
    mass: 2.1,
    score: 160,
    fill: '#788496',
    fillDark: '#525e6e',
    stroke: '#334155',
    particles: ['#94a3b8', '#64748b', '#cbd5e1', '#475569'],
  },
};

function makeBlock(cx, bottomY, w, h, type) {
  const mat = MATERIALS[type];
  return {
    x: cx - w * 0.5,
    y: bottomY - h,
    w,
    h,
    vx: 0,
    vy: 0,
    angle: 0,
    vangle: 0,
    type,
    hp: mat.hp,
    maxHp: mat.hp,
    mass: mat.mass,
    alive: true,
    disturbed: false,
    hitFlash: 0,
  };
}

function makeSquirrel(cx, bottomY, isChief = false) {
  const r = isChief ? 21 : 17;
  return {
    x: cx,
    y: bottomY - r,
    r,
    vx: 0,
    vy: 0,
    hp: isChief ? 34 : 22,
    maxHp: isChief ? 34 : 22,
    alive: true,
    isChief,
    panic: 0,
    blinkPhase: Math.random() * 6,
    hitFlash: 0,
  };
}

// 5 handcrafted destructible fortresses
const STAGES = [
  {
    name: 'Acorn Outpost',
    acorns: 4,
    build: () => ({
      blocks: [
        makeBlock(635, GROUND_Y, 20, 76, 'wood'),
        makeBlock(755, GROUND_Y, 20, 76, 'wood'),
        makeBlock(695, GROUND_Y - 76, 156, 18, 'wood'),
        makeBlock(660, GROUND_Y - 94, 18, 58, 'ice'),
        makeBlock(730, GROUND_Y - 94, 18, 58, 'ice'),
        makeBlock(695, GROUND_Y - 152, 106, 16, 'wood'),
        makeBlock(695, GROUND_Y - 168, 42, 22, 'ice'),
      ],
      squirrels: [
        makeSquirrel(695, GROUND_Y, false),
        makeSquirrel(695, GROUND_Y - 94, false),
      ],
    }),
  },
  {
    name: 'Frostwood Keep',
    acorns: 4,
    build: () => ({
      blocks: [
        // Left watchtower
        makeBlock(562, GROUND_Y, 18, 72, 'wood'),
        makeBlock(622, GROUND_Y, 18, 72, 'ice'),
        makeBlock(592, GROUND_Y - 72, 88, 16, 'wood'),
        // Main hall
        makeBlock(680, GROUND_Y, 20, 82, 'wood'),
        makeBlock(745, GROUND_Y, 18, 82, 'ice'),
        makeBlock(810, GROUND_Y, 20, 82, 'wood'),
        makeBlock(745, GROUND_Y - 82, 164, 18, 'wood'),
        // Second tier ice pavilion
        makeBlock(705, GROUND_Y - 100, 18, 64, 'ice'),
        makeBlock(785, GROUND_Y - 100, 18, 64, 'ice'),
        makeBlock(745, GROUND_Y - 164, 122, 16, 'wood'),
        makeBlock(745, GROUND_Y - 180, 48, 24, 'ice'),
      ],
      squirrels: [
        makeSquirrel(592, GROUND_Y, false),
        makeSquirrel(778, GROUND_Y, false),
        makeSquirrel(745, GROUND_Y - 100, false),
      ],
    }),
  },
  {
    name: 'Twin Pine Towers',
    acorns: 5,
    build: () => ({
      blocks: [
        // Left tower
        makeBlock(558, GROUND_Y, 22, 78, 'stone'),
        makeBlock(628, GROUND_Y, 22, 78, 'stone'),
        makeBlock(593, GROUND_Y - 78, 100, 16, 'wood'),
        makeBlock(570, GROUND_Y - 94, 16, 56, 'wood'),
        makeBlock(616, GROUND_Y - 94, 16, 56, 'wood'),
        makeBlock(593, GROUND_Y - 150, 74, 14, 'wood'),
        // Ice skybridge
        makeBlock(695, GROUND_Y - 94, 134, 16, 'ice'),
        // Right tower
        makeBlock(762, GROUND_Y, 22, 78, 'stone'),
        makeBlock(832, GROUND_Y, 22, 78, 'stone'),
        makeBlock(797, GROUND_Y - 78, 100, 16, 'wood'),
        makeBlock(774, GROUND_Y - 94, 16, 56, 'ice'),
        makeBlock(820, GROUND_Y - 94, 16, 56, 'ice'),
        makeBlock(797, GROUND_Y - 150, 74, 14, 'wood'),
      ],
      squirrels: [
        makeSquirrel(593, GROUND_Y, false),
        makeSquirrel(695, GROUND_Y - 110, false),
        makeSquirrel(797, GROUND_Y, false),
      ],
    }),
  },
  {
    name: 'Stonehearth Bastion',
    acorns: 5,
    build: () => ({
      blocks: [
        // Front shield wall
        makeBlock(552, GROUND_Y, 28, 96, 'stone'),
        makeBlock(552, GROUND_Y - 96, 24, 38, 'ice'),
        // Inner vaulted hall
        makeBlock(628, GROUND_Y, 22, 84, 'stone'),
        makeBlock(718, GROUND_Y, 20, 84, 'wood'),
        makeBlock(808, GROUND_Y, 22, 84, 'stone'),
        makeBlock(718, GROUND_Y - 84, 210, 18, 'wood'),
        // Upper ice arcade
        makeBlock(656, GROUND_Y - 102, 18, 64, 'ice'),
        makeBlock(718, GROUND_Y - 102, 18, 64, 'ice'),
        makeBlock(780, GROUND_Y - 102, 18, 64, 'ice'),
        makeBlock(718, GROUND_Y - 166, 160, 16, 'wood'),
      ],
      squirrels: [
        makeSquirrel(673, GROUND_Y, false),
        makeSquirrel(763, GROUND_Y, false),
        makeSquirrel(687, GROUND_Y - 102, false),
        makeSquirrel(718, GROUND_Y - 182, false),
      ],
    }),
  },
  {
    name: 'Grand Bandit Citadel',
    acorns: 5,
    build: () => ({
      blocks: [
        // Ground tier
        makeBlock(572, GROUND_Y, 24, 82, 'stone'),
        makeBlock(654, GROUND_Y, 20, 82, 'ice'),
        makeBlock(746, GROUND_Y, 20, 82, 'ice'),
        makeBlock(828, GROUND_Y, 24, 82, 'stone'),
        makeBlock(615, GROUND_Y - 82, 116, 18, 'wood'),
        makeBlock(785, GROUND_Y - 82, 116, 18, 'wood'),
        makeBlock(700, GROUND_Y - 100, 112, 16, 'wood'),
        // Second tier
        makeBlock(626, GROUND_Y - 100, 18, 68, 'wood'),
        makeBlock(774, GROUND_Y - 100, 18, 68, 'wood'),
        makeBlock(700, GROUND_Y - 168, 182, 18, 'wood'),
        // Crown spire
        makeBlock(664, GROUND_Y - 186, 18, 56, 'ice'),
        makeBlock(736, GROUND_Y - 186, 18, 56, 'ice'),
        makeBlock(700, GROUND_Y - 242, 108, 16, 'wood'),
      ],
      squirrels: [
        makeSquirrel(613, GROUND_Y, false),
        makeSquirrel(700, GROUND_Y, false),
        makeSquirrel(787, GROUND_Y, false),
        makeSquirrel(700, GROUND_Y - 116, false),
        makeSquirrel(700, GROUND_Y - 186, true),
      ],
    }),
  },
];

// Create shell
let startNewRun;
let gameState = 'title'; // 'title' | 'aiming' | 'flying' | 'stage_clear' | 'over'

const shell = createCasualShell({
  gameId: 'acorn-catapult',
  title: 'Acorn Catapult',
  icon: '🌰',
  kicker: 'SLINGSHOT PHYSICS FORTRESS DEMOLITION',
  description:
    'Draw back the autumn meadow slingshot and hurl Acorn Bombs into 5 Bandit Squirrel fortresses! Shatter fragile ice supports, topple timber roofs, and tap mid-flight for a Triple Split burst.',
  ctaLabel: 'LAUNCH NOW ➜',
  saveKey: 'pc_acorn_catapult_v1',
  defaultName: 'Meadow Ranger',
  extraColLabel: 'Stage',
  guides: [
    { title: '1. Pull & Aim', text: 'Drag back from the wooden slingshot to aim using the golden dotted trajectory arc.' },
    { title: '2. Triple Split!', text: 'Tap or press SPACE mid-flight to split your Acorn Bomb into 3 spread projectiles.' },
    { title: '3. Chain Collapse', text: 'Shatter cyan Ice blocks & Timber planks to drop heavy upper floors onto squirrels.' },
    { title: '4. Unused Bonus', text: 'Clear all 5 fortresses with spare acorns left for +400 bonus points each!' },
  ],
  hudPills: [
    { id: 'stage', label: 'Stage', value: '1/5' },
    { id: 'score', label: 'Score', value: '0' },
    { id: 'acorns', label: 'Acorns', value: '4' },
    { id: 'squirrels', label: 'Bandits', value: '2' },
  ],
  onStart: () => startNewRun(),
  onRestart: () => startNewRun(),
  onHome: () => {
    gameState = 'title';
  },
  getEntryStats: (save) =>
    `BEST SCORE ${save.bestScore.toLocaleString()} · RUNS ${save.plays}`,
});

// Mount canvas
const wrap = document.createElement('div');
wrap.className = 'acorn-stage-wrap';
const canvas = document.createElement('canvas');
canvas.id = 'game-canvas';
const hintEl = document.createElement('div');
hintEl.className = 'acorn-hint';
hintEl.textContent = 'DRAG SLINGSHOT TO AIM · TAP MID-FLIGHT FOR TRIPLE SPLIT';
wrap.appendChild(canvas);
wrap.appendChild(hintEl);
shell.stage.appendChild(wrap);

const ctx = canvas.getContext('2d');
const DPR = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = W * DPR;
canvas.height = H * DPR;
ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

// Game state variables
let stageIndex = 0;
let score = 0;
let acornsLeft = 0;
let blocks = [];
let squirrels = [];
let projectiles = [];
let particles = [];
let popups = [];
let trailDots = [];
let dragging = false;
let pullX = SLING_X;
let pullY = SLING_Y;
let flightTimer = 0;
let settleTimer = 0;
let stageClearTimer = 0;
let shotCombo = 0;
let shakeTime = 0;
let shakeMag = 0;
let timeSec = 0;
let suppressRecord = false;
let demoFrozen = false;
let stageClearedFlag = false;

// Scenic autumn leaves inside canvas
const meadowLeaves = Array.from({ length: 16 }, (_, i) => ({
  x: (i * 67) % W,
  y: 40 + ((i * 59) % 280),
  vx: 14 + (i % 4) * 7,
  vy: 8 + (i % 3) * 5,
  size: 4 + (i % 3) * 2,
  phase: i * 0.9,
  color: ['#f59e0b', '#fb923c', '#facc15', '#ea580c'][i % 4],
}));

function aliveSquirrelsCount() {
  return squirrels.filter((s) => s.alive).length;
}

function updateHud() {
  shell.setHud('stage', `${stageIndex + 1}/${STAGES.length}`);
  shell.setHud('score', score.toLocaleString());
  shell.setHud('acorns', acornsLeft);
  shell.setHud('squirrels', aliveSquirrelsCount());
}

function loadStage(idx) {
  stageIndex = idx;
  const def = STAGES[idx];
  const built = def.build();
  blocks = built.blocks;
  squirrels = built.squirrels;
  projectiles = [];
  particles = [];
  popups = [];
  trailDots = [];
  acornsLeft = def.acorns;
  dragging = false;
  pullX = SLING_X;
  pullY = SLING_Y;
  flightTimer = 0;
  settleTimer = 0;
  stageClearTimer = 0;
  shotCombo = 0;
  stageClearedFlag = false;
  demoFrozen = false;
  gameState = 'aiming';
  updateHud();
  if (!suppressRecord) {
    shell.showToast(`Stage ${idx + 1}: ${def.name}`);
  }
}

startNewRun = function () {
  suppressRecord = false;
  score = 0;
  hintEl.classList.remove('fade');
  loadStage(0);
};

function spawnPopup(x, y, text, color = '#fde047', scale = 1) {
  popups.push({
    x,
    y,
    vy: -42,
    text,
    color,
    scale,
    life: 1.25,
    maxLife: 1.25,
  });
}

function spawnMaterialParticles(x, y, type, count = 14) {
  const mat = MATERIALS[type] || MATERIALS.wood;
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 65 + Math.random() * 195;
    particles.push({
      x: x + (Math.random() - 0.5) * 20,
      y: y + (Math.random() - 0.5) * 20,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 75,
      size: type === 'wood' ? 5 + Math.random() * 6 : 4 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 14,
      shape: type === 'wood' ? 'splinter' : type === 'ice' ? 'shard' : 'chunk',
      color: mat.particles[i % mat.particles.length],
      life: 0.55 + Math.random() * 0.45,
      maxLife: 1.0,
    });
  }
}

function spawnSquirrelPoof(sq) {
  for (let i = 0; i < 18; i++) {
    const ang = (Math.PI * 2 * i) / 18 + Math.random() * 0.25;
    const spd = 70 + Math.random() * 150;
    particles.push({
      x: sq.x,
      y: sq.y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 65,
      size: 4 + Math.random() * 4.5,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 10,
      shape: i % 3 === 0 ? 'star' : 'puff',
      color: i % 3 === 0 ? '#fde047' : i % 2 === 0 ? '#fb923c' : '#fef3c7',
      life: 0.65 + Math.random() * 0.35,
      maxLife: 1.0,
    });
  }
}

function launchAcorn(vx, vy) {
  if (acornsLeft <= 0) return null;
  acornsLeft -= 1;
  shotCombo = 0;
  trailDots = [];
  flightTimer = 0;
  settleTimer = 0;
  hintEl.classList.add('fade');

  const proj = {
    x: pullX,
    y: pullY,
    vx,
    vy,
    r: ACORN_R,
    angle: 0,
    vangle: 7.5,
    alive: true,
    isPrimary: true,
    splitUsed: false,
    hitSomething: false,
    restTime: 0,
  };
  projectiles = [proj];
  pullX = SLING_X;
  pullY = SLING_Y;
  dragging = false;
  gameState = 'flying';
  if (!suppressRecord) {
    shell.audio.tone(190, 0.14, 'triangle', 0.12, 340);
  }
  updateHud();
  return proj;
}

function triggerTripleSplit() {
  if (gameState !== 'flying') return false;
  const primary = projectiles.find((p) => p.alive && p.isPrimary && !p.splitUsed && !p.hitSomething);
  if (!primary) return false;

  primary.splitUsed = true;
  const baseAngle = Math.atan2(primary.vy, primary.vx);
  const speed = Math.hypot(primary.vx, primary.vy) * 1.04;
  const spreads = [-0.21, 0.21];

  for (const delta of spreads) {
    projectiles.push({
      x: primary.x,
      y: primary.y,
      vx: Math.cos(baseAngle + delta) * speed,
      vy: Math.sin(baseAngle + delta) * speed,
      r: ACORN_R - 2,
      angle: primary.angle,
      vangle: primary.vangle * (delta > 0 ? 1.2 : -1.2),
      alive: true,
      isPrimary: false,
      splitUsed: true,
      hitSomething: false,
      restTime: 0,
    });
  }

  for (let i = 0; i < 14; i++) {
    const a = (Math.PI * 2 * i) / 14;
    particles.push({
      x: primary.x,
      y: primary.y,
      vx: Math.cos(a) * 120,
      vy: Math.sin(a) * 120,
      size: 4,
      rot: 0,
      vrot: 6,
      shape: 'star',
      color: i % 2 === 0 ? '#fde047' : '#86efac',
      life: 0.45,
      maxLife: 0.45,
    });
  }
  spawnPopup(primary.x, primary.y - 22, '🌰 TRIPLE SPLIT!', '#86efac', 1.02);
  if (!suppressRecord) shell.audio.combo(3);
  return true;
}

function damageBlock(b, dmg, impulseX = 0, impulseY = 0) {
  if (!b.alive) return;
  b.disturbed = true;
  b.vx += impulseX / b.mass;
  b.vy += impulseY / b.mass;
  b.vangle += ((impulseX * 0.008) + (Math.random() - 0.5) * 1.2) / b.mass;
  b.hp -= dmg;
  b.hitFlash = 1;

  if (b.hp <= 0) {
    b.alive = false;
    shotCombo += 1;
    const mat = MATERIALS[b.type];
    const pts = mat.score + Math.min(200, (shotCombo - 1) * 35);
    score += pts;
    spawnMaterialParticles(b.x + b.w * 0.5, b.y + b.h * 0.5, b.type, b.type === 'ice' ? 18 : 14);
    const label = shotCombo >= 3 ? `+${pts} CRASH!` : `+${pts}`;
    spawnPopup(
      b.x + b.w * 0.5,
      b.y + b.h * 0.3,
      label,
      b.type === 'ice' ? '#7dd3fc' : '#fde047',
      shotCombo >= 3 ? 1.12 : 0.92
    );
    shakeTime = Math.max(shakeTime, 0.14);
    shakeMag = Math.max(shakeMag, b.type === 'stone' ? 5.5 : 3.4);
    if (!suppressRecord) {
      if (b.type === 'ice') shell.audio.tone(920, 0.14, 'sine', 0.11, 1480);
      else if (b.type === 'wood') shell.audio.pop(260 + Math.random() * 120);
      else shell.audio.tone(140, 0.18, 'sawtooth', 0.09, 75);
    }
    updateHud();
  } else if (dmg > 10 && !suppressRecord) {
    shell.audio.tone(b.type === 'ice' ? 760 : 220, 0.07, 'triangle', 0.07);
  }
}

function damageSquirrel(sq, dmg, impulseX = 0, impulseY = 0) {
  if (!sq.alive) return;
  sq.vx += impulseX * 0.65;
  sq.vy += impulseY * 0.65;
  sq.hp -= dmg;
  sq.panic = 1.5;
  sq.hitFlash = 1;

  if (sq.hp <= 0) {
    sq.alive = false;
    shotCombo += 1;
    const pts = (sq.isChief ? 750 : 500) + Math.min(300, (shotCombo - 1) * 50);
    score += pts;
    spawnSquirrelPoof(sq);
    spawnPopup(
      sq.x,
      sq.y - 14,
      sq.isChief ? `+${pts} CHIEF DOWN!` : `+${pts} BANDIT!`,
      '#86efac',
      1.15
    );
    shakeTime = Math.max(shakeTime, 0.2);
    shakeMag = Math.max(shakeMag, 5);
    if (!suppressRecord) shell.audio.combo(Math.min(7, shotCombo + 1));
    updateHud();
  }
}

// Wake unsupported blocks so towers collapse naturally when supports break
function checkBlockSupports() {
  for (const b of blocks) {
    if (!b.alive) continue;
    const onGround = b.y + b.h >= GROUND_Y - 1.5;
    if (onGround) continue;
    let supported = false;
    const bLeft = b.x + 3;
    const bRight = b.x + b.w - 3;
    for (const other of blocks) {
      if (!other.alive || other === b) continue;
      const verticalTouch = Math.abs((b.y + b.h) - other.y) <= 6;
      const horizOverlap = Math.min(bRight, other.x + other.w) - Math.max(bLeft, other.x);
      if (verticalTouch && horizOverlap > 5) {
        supported = true;
        if (other.disturbed && (Math.abs(other.vx) > 18 || Math.abs(other.vy) > 18)) {
          b.disturbed = true;
        }
        break;
      }
    }
    if (!supported) {
      b.disturbed = true;
    }
  }
}

function stepPhysics(dt) {
  if (demoFrozen) return;

  // 1. Update projectiles
  for (const p of projectiles) {
    if (!p.alive) continue;
    p.vy += GRAVITY * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.angle += p.vangle * dt;

    // Trail breadcrumbs for primary projectile
    if (p.isPrimary && !p.hitSomething && Math.random() < 0.55) {
      trailDots.push({ x: p.x, y: p.y, r: 3.1, alpha: 0.72 });
      if (trailDots.length > 42) trailDots.shift();
    }

    // Ground bounce
    if (p.y + p.r > GROUND_Y) {
      p.y = GROUND_Y - p.r;
      p.vy = -p.vy * 0.42;
      p.vx *= 0.76;
      p.vangle *= 0.72;
      p.hitSomething = true;
      if (Math.abs(p.vy) < 42) p.vy = 0;
    }

    // Offscreen cleanup
    if (p.x > W + 80 || p.x < -80 || p.y > H + 80) {
      p.alive = false;
      continue;
    }

    // Collide projectile vs blocks
    for (const b of blocks) {
      if (!b.alive) continue;
      const closestX = Math.max(b.x, Math.min(p.x, b.x + b.w));
      const closestY = Math.max(b.y, Math.min(p.y, b.y + b.h));
      const dx = p.x - closestX;
      const dy = p.y - closestY;
      const distSq = dx * dx + dy * dy;
      if (distSq < p.r * p.r) {
        const dist = Math.sqrt(distSq) || 0.001;
        const nx = dx / dist;
        const ny = dy / dist;
        const speed = Math.hypot(p.vx, p.vy);

        // Separate
        p.x = closestX + nx * p.r;
        p.y = closestY + ny * p.r;

        // Material damage multiplier
        const mult = b.type === 'ice' ? 1.55 : b.type === 'wood' ? 1.15 : 0.72;
        const dmg = Math.max(8, speed * 0.16 * mult);
        const impX = p.vx * 0.52;
        const impY = p.vy * 0.42;
        const wasAlive = b.alive;
        damageBlock(b, dmg, impX, impY);

        p.hitSomething = true;
        // Smash through fragile shattered ice/wood with reduced damping, bounce off stone
        if (wasAlive && !b.alive && b.type !== 'stone') {
          p.vx *= 0.74;
          p.vy *= 0.74;
        } else {
          const vn = p.vx * nx + p.vy * ny;
          if (vn < 0) {
            p.vx -= 1.42 * vn * nx;
            p.vy -= 1.42 * vn * ny;
            p.vx *= 0.62;
            p.vy *= 0.62;
          }
        }
      }
    }

    // Collide projectile vs squirrels
    for (const sq of squirrels) {
      if (!sq.alive) continue;
      const dx = p.x - sq.x;
      const dy = p.y - sq.y;
      const minD = p.r + sq.r;
      if (dx * dx + dy * dy < minD * minD) {
        const speed = Math.hypot(p.vx, p.vy);
        damageSquirrel(sq, Math.max(35, speed * 0.25), p.vx * 0.5, p.vy * 0.4);
        p.hitSomething = true;
        p.vx *= 0.72;
        p.vy *= 0.72;
      }
    }

    const spd = Math.hypot(p.vx, p.vy);
    if (spd < 28 && p.y + p.r >= GROUND_Y - 2) {
      p.restTime += dt;
      if (p.restTime > 0.75) p.alive = false;
    }
  }

  // 2. Wake unsupported blocks and simulate block physics
  checkBlockSupports();

  for (const b of blocks) {
    if (!b.alive) continue;
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 4);
    if (!b.disturbed) continue;

    b.vy += GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.vangle * dt;

    // Ground collision
    if (b.y + b.h > GROUND_Y) {
      const impact = Math.abs(b.vy);
      b.y = GROUND_Y - b.h;
      if (impact > 165) {
        damageBlock(b, (impact - 140) * 0.18, 0, 0);
      }
      b.vy = -b.vy * 0.18;
      if (Math.abs(b.vy) < 28) b.vy = 0;
      b.vx *= 0.8;
      b.vangle *= 0.74;
      b.angle *= 0.86;
    }

    // Slight air drag
    b.vx *= 1 - Math.min(0.4, dt * 0.45);
    b.vangle *= 1 - Math.min(0.4, dt * 1.4);

    if (b.x > W + 120 || b.x + b.w < -120) {
      b.alive = false;
    }
  }

  // 3. Block-to-block collisions & toppling transfer (2 solver iterations)
  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < blocks.length; i++) {
      const a = blocks[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < blocks.length; j++) {
        const b = blocks[j];
        if (!b.alive) continue;
        if (!a.disturbed && !b.disturbed) continue;

        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (overlapX > 0 && overlapY > 0) {
          const totalMass = a.mass + b.mass;
          const ra = b.mass / totalMass;
          const rb = a.mass / totalMass;
          const relSpeed = Math.hypot(a.vx - b.vx, a.vy - b.vy);

          if (overlapY < overlapX) {
            // Vertical separation
            if (a.y < b.y) {
              a.y -= overlapY * ra;
              b.y += overlapY * rb;
              if (a.vy > b.vy) {
                const avgVy = (a.vy * a.mass + b.vy * b.mass) / totalMass;
                a.vy = avgVy * 0.5;
                b.vy = avgVy * 0.5;
                a.vx *= 0.88;
              }
            } else {
              b.y -= overlapY * rb;
              a.y += overlapY * ra;
              if (b.vy > a.vy) {
                const avgVy = (a.vy * a.mass + b.vy * b.mass) / totalMass;
                a.vy = avgVy * 0.5;
                b.vy = avgVy * 0.5;
                b.vx *= 0.88;
              }
            }
          } else {
            // Horizontal push & cascade wake
            a.disturbed = true;
            b.disturbed = true;
            if (a.x < b.x) {
              a.x -= overlapX * ra;
              b.x += overlapX * rb;
            } else {
              b.x -= overlapX * rb;
              a.x += overlapX * ra;
            }
            const push = (a.vx - b.vx) * 0.55;
            a.vx -= push * ra;
            b.vx += push * rb;
          }

          // Heavy collision crush damage
          if (iter === 0 && relSpeed > 130) {
            const crush = (relSpeed - 115) * 0.14;
            damageBlock(a, crush * (b.mass / a.mass), 0, 0);
            damageBlock(b, crush * (a.mass / b.mass), 0, 0);
          }
        }
      }
    }
  }

  // 4. Squirrel physics & falling-block crush checks
  for (const sq of squirrels) {
    if (!sq.alive) continue;
    if (sq.panic > 0) sq.panic = Math.max(0, sq.panic - dt);
    if (sq.hitFlash > 0) sq.hitFlash = Math.max(0, sq.hitFlash - dt * 4);

    // Check if squirrel is supported by ground or a block
    let supported = sq.y + sq.r >= GROUND_Y - 1.5;
    if (!supported) {
      for (const b of blocks) {
        if (!b.alive) continue;
        if (
          sq.x >= b.x - 4 &&
          sq.x <= b.x + b.w + 4 &&
          Math.abs(sq.y + sq.r - b.y) <= 7
        ) {
          supported = true;
          sq.y = b.y - sq.r;
          if (b.disturbed && Math.abs(b.vx) > 25) {
            sq.vx += b.vx * 0.25 * dt * 10;
            sq.panic = 1.2;
          }
          break;
        }
      }
    }

    if (!supported || Math.abs(sq.vx) > 5 || Math.abs(sq.vy) > 5) {
      sq.vy += GRAVITY * dt;
      sq.x += sq.vx * dt;
      sq.y += sq.vy * dt;
      sq.vx *= 1 - Math.min(0.4, dt * 1.2);
    }

    // Ground impact for falling squirrel
    if (sq.y + sq.r > GROUND_Y) {
      const fallSpd = Math.abs(sq.vy);
      sq.y = GROUND_Y - sq.r;
      sq.vy = -sq.vy * 0.22;
      if (Math.abs(sq.vy) < 25) sq.vy = 0;
      sq.vx *= 0.78;
      if (fallSpd > 145) {
        damageSquirrel(sq, (fallSpd - 115) * 0.28, 0, 0);
      }
    }

    // Falling/moving blocks crushing squirrels
    for (const b of blocks) {
      if (!b.alive || !b.disturbed) continue;
      const closestX = Math.max(b.x, Math.min(sq.x, b.x + b.w));
      const closestY = Math.max(b.y, Math.min(sq.y, b.y + b.h));
      const dx = sq.x - closestX;
      const dy = sq.y - closestY;
      if (dx * dx + dy * dy < sq.r * sq.r) {
        const relSpd = Math.hypot(b.vx - sq.vx, b.vy - sq.vy);
        if (relSpd > 78) {
          damageSquirrel(sq, (relSpd - 55) * 0.36 * b.mass, b.vx * 0.4, b.vy * 0.4);
        }
        // Push squirrel out cleanly
        if (dy < 0 && sq.y < b.y) {
          sq.y = b.y - sq.r;
          sq.vy = Math.min(0, sq.vy);
        }
      }
    }

    // Panic if any projectile is close
    for (const p of projectiles) {
      if (p.alive && Math.hypot(p.x - sq.x, p.y - sq.y) < 140) {
        sq.panic = Math.max(sq.panic, 0.8);
      }
    }

    if (sq.x > W + 60 || sq.x < -60) {
      damageSquirrel(sq, 999, 0, 0);
    }
  }
}

function checkStageProgression(dt) {
  if (demoFrozen) return;

  if (gameState === 'stage_clear') {
    stageClearTimer -= dt;
    if (stageClearTimer <= 0) {
      if (stageIndex + 1 < STAGES.length) {
        loadStage(stageIndex + 1);
      } else {
        gameState = 'over';
        if (!suppressRecord) {
          shell.recordResult({
            score,
            extra: `${STAGES.length}/${STAGES.length} Cleared`,
            stage: STAGES.length,
            cleared: true,
            tag: 'WOODLAND CHAMPION',
            heading: 'All 5 Fortresses Toppled!',
            summary: `Total Score ${score.toLocaleString()} · Every Bandit Squirrel sent packing!`,
          });
        }
      }
    }
    return;
  }

  if (gameState === 'flying') {
    flightTimer += dt;

    // Immediate win check once all squirrels are gone and debris settles briefly
    if (aliveSquirrelsCount() === 0) {
      settleTimer += dt;
      if (settleTimer >= 0.9 || suppressRecord) {
        completeCurrentStage();
      }
      return;
    }

    const anyProjAlive = projectiles.some((p) => p.alive);
    const anyMoving =
      blocks.some((b) => b.alive && b.disturbed && Math.hypot(b.vx, b.vy) > 22) ||
      squirrels.some((s) => s.alive && Math.hypot(s.vx, s.vy) > 22);

    if ((!anyProjAlive && !anyMoving) || flightTimer > 5.4) {
      settleTimer += dt;
      if (settleTimer >= 0.45) {
        projectiles = [];
        if (aliveSquirrelsCount() === 0) {
          completeCurrentStage();
        } else if (acornsLeft > 0) {
          gameState = 'aiming';
          pullX = SLING_X;
          pullY = SLING_Y;
          updateHud();
        } else {
          gameState = 'over';
          if (!suppressRecord) {
            shell.audio.fail();
            shell.recordResult({
              score,
              extra: `Stage ${stageIndex + 1}/${STAGES.length}`,
              stage: stageIndex + 1,
              cleared: false,
              tag: 'OUT OF ACORNS',
              heading: `Stopped at ${STAGES[stageIndex].name}`,
              summary: `Score ${score.toLocaleString()} · ${aliveSquirrelsCount()} Bandit Squirrel(s) escaped!`,
            });
          }
        }
      }
    } else {
      settleTimer = 0;
    }
  }
}

function completeCurrentStage() {
  stageClearedFlag = true;
  const bonus = acornsLeft * 400;
  if (bonus > 0) {
    score += bonus;
    spawnPopup(W * 0.5, 165, `+${bonus} SPARE ACORN BONUS!`, '#fde047', 1.24);
  }
  spawnPopup(W * 0.5, 126, `🏆 STAGE ${stageIndex + 1} CLEARED!`, '#86efac', 1.35);
  if (!suppressRecord) {
    shell.audio.win();
    shell.showToast(
      bonus > 0
        ? `Stage ${stageIndex + 1} Cleared! +${bonus} Spare Acorn Bonus!`
        : `Stage ${stageIndex + 1} Cleared!`
    );
  }
  updateHud();
  gameState = 'stage_clear';
  stageClearTimer = 1.65;
}

// ================= INPUT =================

function toCanvasCoords(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * W,
    y: ((e.clientY - rect.top) / rect.height) * H,
  };
}

canvas.addEventListener('pointerdown', (e) => {
  if (shell.isModalOpen() || demoFrozen) return;
  shell.audio.unlock();

  if (gameState === 'flying') {
    triggerTripleSplit();
    return;
  }
  if (gameState !== 'aiming' || acornsLeft <= 0) return;

  const pt = toCanvasCoords(e);
  if (Math.hypot(pt.x - SLING_X, pt.y - SLING_Y) <= 125 || pt.x < 340) {
    dragging = true;
    canvas.classList.add('dragging');
    canvas.setPointerCapture(e.pointerId);
    updatePull(pt.x, pt.y);
  }
});

function updatePull(cx, cy) {
  let dx = cx - SLING_X;
  let dy = cy - SLING_Y;
  const dist = Math.hypot(dx, dy);
  if (dist > MAX_PULL) {
    dx = (dx / dist) * MAX_PULL;
    dy = (dy / dist) * MAX_PULL;
  }
  pullX = SLING_X + dx;
  pullY = Math.min(GROUND_Y - 18, SLING_Y + dy);
}

canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const pt = toCanvasCoords(e);
  updatePull(pt.x, pt.y);
});

function releaseSlingshot() {
  if (!dragging) return;
  dragging = false;
  canvas.classList.remove('dragging');
  const dx = SLING_X - pullX;
  const dy = SLING_Y - pullY;
  if (Math.hypot(dx, dy) < 18) {
    pullX = SLING_X;
    pullY = SLING_Y;
    return;
  }
  launchAcorn(dx * LAUNCH_POWER, dy * LAUNCH_POWER);
}

canvas.addEventListener('pointerup', releaseSlingshot);
canvas.addEventListener('pointercancel', () => {
  dragging = false;
  canvas.classList.remove('dragging');
  pullX = SLING_X;
  pullY = SLING_Y;
});

window.addEventListener('keydown', (e) => {
  if (shell.isModalOpen() || demoFrozen) return;
  if (e.code === 'Space' && gameState === 'flying') {
    e.preventDefault();
    triggerTripleSplit();
  }
});

// ================= RENDERING =================

function drawAutumnBackdrop() {
  // Warm golden-hour woodland sky
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, '#183327');
  sky.addColorStop(0.42, '#3d5a3b');
  sky.addColorStop(0.78, '#b47436');
  sky.addColorStop(1, '#f3ba64');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Glowing golden autumn sun + soft halo
  const sunX = 760;
  const sunY = 128;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 175);
  sunGlow.addColorStop(0, 'rgba(254, 243, 199, 0.85)');
  sunGlow.addColorStop(0.35, 'rgba(251, 191, 36, 0.34)');
  sunGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();

  // Distant sunlit hills
  ctx.fillStyle = '#2d4b2d';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(170, 315, 380, 385);
  ctx.quadraticCurveTo(600, 305, 820, 372);
  ctx.quadraticCurveTo(910, 355, W, 378);
  ctx.lineTo(W, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  // Autumn trees on distant ridge
  const trees = [
    { x: 96, y: 365, r: 28, c: '#d97706' },
    { x: 264, y: 362, r: 32, c: '#ea580c' },
    { x: 432, y: 374, r: 25, c: '#ca8a04' },
    { x: 642, y: 348, r: 30, c: '#d97706' },
    { x: 882, y: 362, r: 34, c: '#b45309' },
  ];
  for (const tr of trees) {
    ctx.fillStyle = '#452715';
    ctx.fillRect(tr.x - 4, tr.y, 8, 52);
    ctx.fillStyle = tr.c;
    ctx.beginPath();
    ctx.arc(tr.x, tr.y - 6, tr.r, 0, Math.PI * 2);
    ctx.arc(tr.x - tr.r * 0.55, tr.y + 4, tr.r * 0.72, 0, Math.PI * 2);
    ctx.arc(tr.x + tr.r * 0.55, tr.y + 5, tr.r * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }

  // Midground rolling meadow hill
  ctx.fillStyle = '#244625';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(230, 386, 480, 424);
  ctx.quadraticCurveTo(730, 392, W, 422);
  ctx.lineTo(W, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  // Drifting autumn leaves
  for (const lf of meadowLeaves) {
    ctx.save();
    ctx.translate(lf.x, lf.y);
    ctx.rotate(Math.sin(timeSec * 2 + lf.phase) * 0.9);
    ctx.fillStyle = lf.color;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.ellipse(0, 0, lf.size, lf.size * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Lush ground soil + mossy grass cap
  const soilGrad = ctx.createLinearGradient(0, GROUND_Y, 0, H);
  soilGrad.addColorStop(0, '#4d3219');
  soilGrad.addColorStop(1, '#26180c');
  ctx.fillStyle = soilGrad;
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);

  const grassGrad = ctx.createLinearGradient(0, GROUND_Y - 4, 0, GROUND_Y + 14);
  grassGrad.addColorStop(0, '#86efac');
  grassGrad.addColorStop(0.35, '#22c55e');
  grassGrad.addColorStop(1, '#15803d');
  ctx.fillStyle = grassGrad;
  ctx.fillRect(0, GROUND_Y - 2, W, 14);

  // Subtle grass tufts & pebbles
  ctx.fillStyle = '#4ade80';
  for (let gx = 24; gx < W; gx += 46) {
    ctx.beginPath();
    ctx.moveTo(gx, GROUND_Y);
    ctx.lineTo(gx + 4, GROUND_Y - 7);
    ctx.lineTo(gx + 8, GROUND_Y);
    ctx.fill();
  }
}

function drawAcornSprite(x, y, r, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Acorn nut body
  const bodyGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.1, 2, 0, 0, r * 1.15);
  bodyGrad.addColorStop(0, '#fcd34d');
  bodyGrad.addColorStop(0.5, '#d97706');
  bodyGrad.addColorStop(1, '#78350f');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.14, r * 0.86, r * 0.96, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Textured wooden cap
  ctx.fillStyle = '#5c2d0c';
  ctx.beginPath();
  ctx.arc(0, -r * 0.15, r * 0.94, Math.PI * 1.05, Math.PI * -0.05);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Stem & tiny leaf
  ctx.strokeStyle = '#5c2d0c';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.96);
  ctx.lineTo(2, -r * 1.35);
  ctx.stroke();

  ctx.fillStyle = '#86efac';
  ctx.beginPath();
  ctx.ellipse(7, -r * 1.18, 5, 2.5, -0.4, 0, Math.PI * 2);
  ctx.fill();

  // Specular glint
  ctx.fillStyle = 'rgba(255, 251, 235, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.32, r * 0.16, r * 0.18, r * 0.42, -0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawSlingshotBack() {
  // Waiting acorns lined up behind slingshot
  const waitingCount = gameState === 'aiming' ? Math.max(0, acornsLeft - 1) : acornsLeft;
  for (let i = 0; i < waitingCount; i++) {
    const hop = Math.abs(Math.sin(timeSec * 3.2 + i * 1.1)) * 4;
    drawAcornSprite(104 - i * 26, GROUND_Y - 11 - hop, 10.5, 0);
  }

  // Back wooden fork prong
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#4a2511';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(SLING_X, GROUND_Y + 2);
  ctx.lineTo(SLING_X, SLING_Y + 26);
  ctx.lineTo(SLING_X + 16, SLING_Y - 6);
  ctx.stroke();

  ctx.strokeStyle = '#7c3f18';
  ctx.lineWidth = 9;
  ctx.stroke();

  // Back elastic band
  const bandX = gameState === 'aiming' ? pullX : SLING_X;
  const bandY = gameState === 'aiming' ? pullY : SLING_Y;
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(SLING_X + 14, SLING_Y - 4);
  ctx.lineTo(bandX, bandY);
  ctx.stroke();
  ctx.restore();
}

function drawSlingshotFront() {
  const bandX = gameState === 'aiming' ? pullX : SLING_X;
  const bandY = gameState === 'aiming' ? pullY : SLING_Y;

  ctx.save();
  // Leather pouch when aiming
  if (gameState === 'aiming' && acornsLeft > 0) {
    drawAcornSprite(bandX, bandY, ACORN_R, Math.atan2(SLING_Y - bandY, SLING_X - bandX) * 0.2);
  }

  // Front elastic band
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(SLING_X - 15, SLING_Y - 2);
  ctx.lineTo(bandX, bandY);
  ctx.stroke();

  // Front wooden fork prong
  ctx.strokeStyle = '#4a2511';
  ctx.lineWidth = 14;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(SLING_X, GROUND_Y + 2);
  ctx.lineTo(SLING_X, SLING_Y + 26);
  ctx.lineTo(SLING_X - 16, SLING_Y - 4);
  ctx.stroke();

  ctx.strokeStyle = '#9a5223';
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.restore();
}

function drawTrajectoryPreview(vx, vy, originX = pullX, originY = pullY) {
  ctx.save();
  for (let i = 1; i <= 20; i++) {
    const t = i * 0.068;
    const px = originX + vx * t;
    const py = originY + vy * t + 0.5 * GRAVITY * t * t;
    if (py > GROUND_Y || px > W - 20) break;
    const alpha = Math.max(0.15, 0.95 - i * 0.042);
    const rad = Math.max(2.4, 5.2 - i * 0.14);
    ctx.fillStyle = `rgba(254, 240, 138, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(120, 53, 15, ${(alpha * 0.65).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();
}

function drawBlocks() {
  for (const b of blocks) {
    if (!b.alive) continue;
    const mat = MATERIALS[b.type];
    const dmgRatio = 1 - b.hp / b.maxHp;

    ctx.save();
    ctx.translate(b.x + b.w * 0.5, b.y + b.h * 0.5);
    ctx.rotate(b.angle);

    const hw = b.w * 0.5;
    const hh = b.h * 0.5;

    const grad = ctx.createLinearGradient(-hw, -hh, hw, hh);
    grad.addColorStop(0, mat.fill);
    grad.addColorStop(1, mat.fillDark);
    ctx.fillStyle = grad;

    if (b.type === 'ice') {
      ctx.globalAlpha = 0.86;
    }

    ctx.beginPath();
    ctx.roundRect(-hw, -hh, b.w, b.h, 3);
    ctx.fill();

    // Material texture details
    if (b.type === 'wood') {
      ctx.strokeStyle = 'rgba(69, 26, 3, 0.34)';
      ctx.lineWidth = 1.2;
      if (b.w > b.h) {
        ctx.beginPath();
        ctx.moveTo(-hw + 4, -hh * 0.25);
        ctx.lineTo(hw - 4, -hh * 0.25);
        ctx.moveTo(-hw + 8, hh * 0.3);
        ctx.lineTo(hw - 8, hh * 0.3);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-hw * 0.25, -hh + 4);
        ctx.lineTo(-hw * 0.25, hh - 4);
        ctx.moveTo(hw * 0.28, -hh + 6);
        ctx.lineTo(hw * 0.28, hh - 6);
        ctx.stroke();
      }
      // Corner nail dots
      ctx.fillStyle = '#451a03';
      ctx.beginPath();
      ctx.arc(-hw + 4.5, -hh + 4.5, 1.5, 0, Math.PI * 2);
      ctx.arc(hw - 4.5, hh - 4.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.type === 'ice') {
      // Crystal highlight sheen
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.beginPath();
      ctx.moveTo(-hw + 2, -hh + 2);
      ctx.lineTo(-hw + Math.min(b.w * 0.65, 22), -hh + 2);
      ctx.lineTo(-hw + 2, -hh + Math.min(b.h * 0.65, 22));
      ctx.closePath();
      ctx.fill();
    } else if (b.type === 'stone') {
      // Chiseled stone bevel highlight
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-hw + 2.5, -hh + 2.5, b.w - 5, b.h - 5);
    }

    // Cracks when damaged
    if (dmgRatio > 0.25) {
      ctx.strokeStyle = b.type === 'ice' ? '#ffffff' : '#1e1b18';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.35, -hh * 0.45);
      ctx.lineTo(0, 0);
      ctx.lineTo(hw * 0.3, -hh * 0.15);
      if (dmgRatio > 0.55) {
        ctx.moveTo(0, 0);
        ctx.lineTo(-hw * 0.18, hh * 0.5);
        ctx.moveTo(0, 0);
        ctx.lineTo(hw * 0.4, hh * 0.42);
      }
      ctx.stroke();
    }

    // Border & hit flash
    ctx.globalAlpha = 1;
    ctx.strokeStyle = mat.stroke;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    if (b.hitFlash > 0.05) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(b.hitFlash * 0.45).toFixed(3)})`;
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawSquirrels() {
  for (const sq of squirrels) {
    if (!sq.alive) continue;
    const r = sq.r;
    const bounce = Math.sin(timeSec * 4.5 + sq.blinkPhase) * 1.3;
    const blinking = Math.sin(timeSec * 2.1 + sq.blinkPhase) > 0.94;

    ctx.save();
    ctx.translate(sq.x, sq.y + bounce);

    // Bushy curled squirrel tail behind body
    ctx.fillStyle = '#c2410c';
    ctx.beginPath();
    ctx.ellipse(r * 0.78, -r * 0.12, r * 0.62, r * 0.88, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fdba74';
    ctx.beginPath();
    ctx.ellipse(r * 0.88, -r * 0.25, r * 0.34, r * 0.5, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Perked ears
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.ellipse(-r * 0.52, -r * 0.78, r * 0.28, r * 0.42, -0.3, 0, Math.PI * 2);
    ctx.ellipse(r * 0.48, -r * 0.78, r * 0.28, r * 0.42, 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Round body/head
    const bodyGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.25, 2, 0, 0, r * 1.05);
    bodyGrad.addColorStop(0, '#fb923c');
    bodyGrad.addColorStop(1, '#c2410c');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Creamy belly / cheeks
    ctx.fillStyle = '#ffedd5';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.35, r * 0.64, r * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cheeky bandit eye-mask!
    ctx.fillStyle = '#1e1b2e';
    ctx.beginPath();
    ctx.roundRect(-r * 0.76, -r * 0.36, r * 1.52, r * 0.46, r * 0.22);
    ctx.fill();

    // Bandit mask tie ribbon fluttering on right
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(r * 0.72, -r * 0.14);
    ctx.lineTo(r * 1.15, -r * 0.3);
    ctx.moveTo(r * 0.72, -r * 0.1);
    ctx.lineTo(r * 1.12, r * 0.04);
    ctx.stroke();

    // Eyes (wide if panicked, cheeky glint normally)
    const eyeR = sq.panic > 0 ? r * 0.22 : r * 0.17;
    if (blinking && sq.panic <= 0) {
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-r * 0.42, -r * 0.14);
      ctx.lineTo(-r * 0.14, -r * 0.14);
      ctx.moveTo(r * 0.14, -r * 0.14);
      ctx.lineTo(r * 0.42, -r * 0.14);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.14, eyeR, 0, Math.PI * 2);
      ctx.arc(r * 0.28, -r * 0.14, eyeR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-r * 0.31, -r * 0.14, eyeR * 0.52, 0, Math.PI * 2);
      ctx.arc(r * 0.25, -r * 0.14, eyeR * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }

    // Nose & cheeky bucktooth grin (or O-mouth if panicked)
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.arc(0, r * 0.12, r * 0.11, 0, Math.PI * 2);
    ctx.fill();

    if (sq.panic > 0) {
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.arc(0, r * 0.42, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-3.5, r * 0.28, 7, 5);
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-3.5, r * 0.28, 7, 5);
    }

    // Golden Bandit Chief Crown!
    if (sq.isChief) {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.52, -r * 0.85);
      ctx.lineTo(-r * 0.42, -r * 1.38);
      ctx.lineTo(-r * 0.12, -r * 1.05);
      ctx.lineTo(0, -r * 1.48);
      ctx.lineTo(r * 0.12, -r * 1.05);
      ctx.lineTo(r * 0.42, -r * 1.38);
      ctx.lineTo(r * 0.52, -r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawParticlesAndPopups() {
  // Dotted trail left behind flying acorn
  for (const d of trailDots) {
    ctx.fillStyle = `rgba(254, 240, 138, ${d.alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const pt of particles) {
    const a = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.fillStyle = pt.color;
    if (pt.shape === 'splinter') {
      ctx.fillRect(-pt.size, -pt.size * 0.28, pt.size * 2, pt.size * 0.56);
    } else if (pt.shape === 'shard') {
      ctx.beginPath();
      ctx.moveTo(0, -pt.size);
      ctx.lineTo(pt.size * 0.72, 0);
      ctx.lineTo(0, pt.size);
      ctx.lineTo(-pt.size * 0.72, 0);
      ctx.closePath();
      ctx.fill();
    } else if (pt.shape === 'star') {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const ang = (i * Math.PI * 2) / 5 - Math.PI / 2;
        ctx.lineTo(Math.cos(ang) * pt.size * 1.4, Math.sin(ang) * pt.size * 1.4);
        ctx.lineTo(Math.cos(ang + Math.PI / 5) * pt.size * 0.6, Math.sin(ang + Math.PI / 5) * pt.size * 0.6);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, pt.size * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  for (const pop of popups) {
    const a = Math.min(1, (pop.life / pop.maxLife) * 1.6);
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    ctx.font = `900 ${Math.round(18 * pop.scale)}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = 'rgba(16, 33, 22, 0.88)';
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }
}

function drawStageBanner() {
  const def = STAGES[stageIndex];
  if (!def) return;
  ctx.save();
  ctx.fillStyle = 'rgba(16, 33, 22, 0.72)';
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(16, 14, 232, 34, 999);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef3c7';
  ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`STAGE ${stageIndex + 1}/5 · ${def.name.toUpperCase()}`, 30, 35);
  ctx.restore();
}

function renderScene() {
  ctx.save();
  if (shakeTime > 0) {
    ctx.translate((Math.random() - 0.5) * shakeMag * 2, (Math.random() - 0.5) * shakeMag * 2);
  }

  drawAutumnBackdrop();
  drawSlingshotBack();

  // Trajectory arc while dragging
  if (dragging && gameState === 'aiming') {
    const dx = SLING_X - pullX;
    const dy = SLING_Y - pullY;
    if (Math.hypot(dx, dy) >= 18) {
      drawTrajectoryPreview(dx * LAUNCH_POWER, dy * LAUNCH_POWER, pullX, pullY);
    }
  }

  drawBlocks();
  drawSquirrels();

  // Active flying acorns
  for (const p of projectiles) {
    if (!p.alive) continue;
    drawAcornSprite(p.x, p.y, p.r, p.angle);
  }

  drawSlingshotFront();
  drawParticlesAndPopups();
  drawStageBanner();

  ctx.restore();
}

function update(dt) {
  timeSec += dt;

  // Drift meadow leaves
  for (const lf of meadowLeaves) {
    lf.x = (lf.x + lf.vx * dt) % (W + 30);
    lf.y += lf.vy * dt;
    if (lf.y > GROUND_Y - 12) {
      lf.y = -10;
      lf.x = Math.random() * W;
    }
  }

  if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

  if (!demoFrozen) {
    // Substep physics twice for extra stability
    const sub = dt * 0.5;
    stepPhysics(sub);
    stepPhysics(sub);
    checkStageProgression(dt);

    // Update particles & popups
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.vy += 420 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vrot * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.y += pop.vy * dt;
      pop.life -= dt;
      if (pop.life <= 0) popups.splice(i, 1);
    }
  }
}

let lastTs = performance.now();
function loop(ts) {
  const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;
  drawAmbientBg(ts * 0.001);
  update(dt);
  if (gameState !== 'title') {
    renderScene();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ================= SELF TESTS & COVER DEMO =================

function runSelfTests() {
  const checks = [];
  const assert = (name, cond, detail = '') => {
    checks.push({ name, ok: Boolean(cond), detail });
    if (!cond) throw new Error(`Self-test failed: ${name} (${detail})`);
  };

  suppressRecord = true;
  shell.showGame();
  score = 0;
  loadStage(0);

  // 1. Stage 1 loads blocks & squirrel targets
  assert(
    'stage1_loaded',
    stageIndex === 0 && blocks.length >= 5 && squirrels.length === 2,
    `blocks=${blocks.length}, squirrels=${squirrels.length}`
  );

  // 2. Launching an acorn sets projectile physics in flight
  pullX = SLING_X - 72;
  pullY = SLING_Y + 28;
  const proj = launchAcorn((SLING_X - pullX) * LAUNCH_POWER, (SLING_Y - pullY) * LAUNCH_POWER);
  assert(
    'acorn_launched_in_flight',
    Boolean(proj) && projectiles.length === 1 && proj.vx > 0 && gameState === 'flying',
    `projs=${projectiles.length}, vx=${proj?.vx?.toFixed(1)}, state=${gameState}`
  );

  // 3. Direct impact damages/eliminates target & increases score
  const target = squirrels[0];
  proj.x = target.x - target.r * 0.4;
  proj.y = target.y;
  proj.vx = 520;
  proj.vy = 0;
  const scoreBefore = score;
  stepPhysics(0.016);
  assert(
    'direct_impact_eliminates_target',
    !target.alive && score > scoreBefore,
    `targetAlive=${target.alive}, scoreBefore=${scoreBefore}, scoreAfter=${score}`
  );

  // 4. Clearing all remaining targets advances / wins stage
  for (const sq of squirrels) {
    if (sq.alive) damageSquirrel(sq, 999, 120, -40);
  }
  checkStageProgression(0.05);
  assert(
    'clear_all_targets_wins_stage',
    stageClearedFlag === true && gameState === 'stage_clear',
    `stageCleared=${stageClearedFlag}, state=${gameState}`
  );
  // Step stage clear timer to verify advancement to stage 2
  checkStageProgression(2.0);
  assert(
    'advances_to_stage2',
    stageIndex === 1 && squirrels.length === 3,
    `stageIndex=${stageIndex}, squirrels=${squirrels.length}`
  );

  // 5. Restore title screen cleanly
  suppressRecord = false;
  gameState = 'title';
  shell.hideToast();
  shell.showTitle();
  assert(
    'restored_title',
    !document.getElementById('pc-title-overlay').classList.contains('hidden'),
    'title visible'
  );

  return { ok: true, id: 'acorn-catapult', checks };
}

function startDemoForCover() {
  suppressRecord = true;
  shell.showGame();
  score = 1850;
  loadStage(1); // Stage 2: Frostwood Keep (timber & ice fortress)
  hintEl.classList.add('fade');

  // Craft a dramatic mid-flight action snapshot!
  const vx = 585;
  const vy = -385;
  trailDots = [];
  for (let i = 1; i <= 15; i++) {
    const t = i * 0.056;
    trailDots.push({
      x: SLING_X + vx * t,
      y: SLING_Y + vy * t + 0.5 * GRAVITY * t * t,
      r: Math.max(2.4, 4.8 - i * 0.12),
      alpha: 0.35 + (i / 15) * 0.55,
    });
  }

  // Primary acorn soaring toward upper Frostwood Keep
  const lastDot = trailDots[trailDots.length - 1];
  projectiles = [
    {
      x: lastDot.x + 22,
      y: lastDot.y + 8,
      vx: 440,
      vy: 60,
      r: ACORN_R,
      angle: 0.65,
      vangle: 8,
      alive: true,
      isPrimary: true,
      splitUsed: false,
      hitSomething: false,
      restTime: 0,
    },
  ];
  acornsLeft = 3;
  gameState = 'flying';

  // Shatter an ice column & tilt a timber beam for dynamic impact drama
  const icePillar = blocks[7]; // Upper ice left column
  if (icePillar) {
    icePillar.alive = false;
    spawnMaterialParticles(icePillar.x + 9, icePillar.y + 32, 'ice', 24);
  }
  const watchRoof = blocks[2];
  if (watchRoof) {
    watchRoof.angle = 0.22;
    watchRoof.y -= 6;
    watchRoof.hp = 24;
    spawnMaterialParticles(watchRoof.x + 44, watchRoof.y + 8, 'wood', 18);
  }
  const upperRoof = blocks[9];
  if (upperRoof) {
    upperRoof.angle = -0.14;
    upperRoof.y += 4;
  }

  // Wide-eyed panicked squirrels!
  for (const sq of squirrels) sq.panic = 1.5;

  // Floating +350 CRASH! popup clearly positioned above the shattering ice & wood
  popups = [
    {
      x: 745,
      y: 204,
      vy: 0,
      text: '+350 CRASH!',
      color: '#fde047',
      scale: 1.28,
      life: 1.2,
      maxLife: 1.2,
    },
  ];

  // Freeze showcase frame so cover screenshot is crisp and stable
  demoFrozen = true;
  suppressRecord = false;
  shell.hideToast();
  updateHud();
  renderScene();
}

window.__casualGame = {
  id: 'acorn-catapult',
  runSelfTests,
  startDemoForCover,
};
