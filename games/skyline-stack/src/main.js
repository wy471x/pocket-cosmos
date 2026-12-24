import { createCasualShell } from '../../../shared/casual-shell.js';

const W = 560;
const H = 620;
const ISO_X = 0.86;
const ISO_Y = 0.44;
const BASE_W = 148;
const BASE_D = 148;
const SLAB_H = 26;
const PERFECT_TOL = 7.5;
const SWING_PAD = 158;
const EXPAND_BONUS = 18;
const BASE_Y = 0;

// Subtle ambient twilight canvas for title screen atmosphere
const bgCanvas = document.getElementById('bg-canvas');
const bgCtx = bgCanvas.getContext('2d');
const bgStars = Array.from({ length: 72 }, (_, i) => ({
  x: ((i * 197.3) % 100) / 100,
  y: ((i * 83.7) % 68) / 100,
  r: 0.8 + (i % 3) * 0.65,
  phase: i * 1.1,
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
  grad.addColorStop(0, '#130c26');
  grad.addColorStop(0.55, '#2b1846');
  grad.addColorStop(0.86, '#5c2856');
  grad.addColorStop(1, '#8c3c5c');
  bgCtx.fillStyle = grad;
  bgCtx.fillRect(0, 0, bw, bh);

  for (const s of bgStars) {
    const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.4 + s.phase));
    bgCtx.fillStyle = `rgba(255, 245, 214, ${a.toFixed(3)})`;
    bgCtx.beginPath();
    bgCtx.arc(s.x * bw, s.y * bh, s.r, 0, Math.PI * 2);
    bgCtx.fill();
  }
}

// Create shell
let startNewRun;
let gameState = 'title'; // 'title' | 'playing' | 'over'

const shell = createCasualShell({
  gameId: 'skyline-stack',
  title: 'Skyline Stack',
  icon: '🏙️',
  kicker: 'PRECISION ISOMETRIC TOWER STACKER',
  description:
    'Drop sunset-tinted architectural slabs onto your rising skyscraper. Slice overhangs cleanly, chain golden Perfect snaps to widen your spire back, and climb past the clouds into twilight.',
  ctaLabel: 'STACK NOW ➜',
  saveKey: 'pc_skyline_stack_v1',
  defaultName: 'Sky Architect',
  extraColLabel: 'Floors',
  guides: [
    { title: '1. Tap or Space', text: 'Click, tap, or press SPACE right as the gliding slab aligns over your tower.' },
    { title: '2. Clean Slices', text: 'Any overhang shears off and tumbles into the sunset sky, narrowing your base.' },
    { title: '3. ✨ Perfect Snap', text: 'Land dead-center for a golden shockwave chime and ascending pentatonic combo.' },
    { title: '4. 5× Expand Bonus', text: 'Chain 5 consecutive Perfects to widen your slab back toward full size!' },
  ],
  hudPills: [
    { id: 'height', label: 'Floors', value: '0' },
    { id: 'score', label: 'Score', value: '0' },
    { id: 'streak', label: 'Perfect', value: '0' },
    { id: 'best', label: 'Best', value: '0' },
  ],
  onStart: () => startNewRun(),
  onRestart: () => startNewRun(),
  onHome: () => {
    gameState = 'title';
  },
  getEntryStats: (save) =>
    `BEST SCORE ${save.bestScore.toLocaleString()} · RUNS ${save.plays}`,
});

// Mount stage canvas
const wrap = document.createElement('div');
wrap.className = 'sky-canvas-wrap';
const canvas = document.createElement('canvas');
canvas.id = 'game-canvas';
const hintEl = document.createElement('div');
hintEl.className = 'sky-hint';
hintEl.textContent = 'CLICK / TAP / SPACE TO DROP';
wrap.appendChild(canvas);
wrap.appendChild(hintEl);
shell.stage.appendChild(wrap);

const ctx = canvas.getContext('2d');
const DPR = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = W * DPR;
canvas.height = H * DPR;
ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

// Game state
let tower = [];
let activeSlab = null;
let fallingPieces = [];
let shockwaves = [];
let particles = [];
let popups = [];
let score = 0;
let height = 0;
let perfectStreak = 0;
let bestStreak = 0;
let camY = 0;
let targetCamY = 0;
let shakeTime = 0;
let shakeMag = 0;
let timeSec = 0;
let lastDropResult = null;
let suppressRecord = false;
let demoFrozen = false;

// Scenic stars & clouds inside canvas
const skyStars = Array.from({ length: 85 }, (_, i) => ({
  x: ((i * 97.13) % W),
  y: ((i * 53.71) % (H * 0.72)),
  r: 0.75 + (i % 4) * 0.55,
  twinkle: i * 0.87,
  minAlt: (i % 5) * 45,
}));

const skyClouds = Array.from({ length: 12 }, (_, i) => ({
  x: ((i * 131) % (W + 160)) - 80,
  worldY: 85 + i * 95,
  scale: 0.65 + (i % 4) * 0.24,
  speed: 6 + (i % 3) * 4.5,
  tint: i % 2 === 0 ? 'rgba(255, 186, 179, 0.26)' : 'rgba(221, 174, 255, 0.22)',
}));

function slabColor(level) {
  // Sunset coral -> warm gold -> rose -> orchid -> periwinkle -> aurora mint -> coral
  const palette = [
    348, 4, 18, 34, 46, 22, 352, 330, 302, 272, 242, 212, 186, 164, 198, 258, 316,
  ];
  const idx = level % palette.length;
  const next = (level + 1) % palette.length;
  const frac = (level * 0.15) % 1;
  let h1 = palette[idx];
  let h2 = palette[next];
  let diff = h2 - h1;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  const hue = (h1 + diff * frac * 0.35 + 360) % 360;
  return {
    hue,
    sat: 78,
    light: 66,
  };
}

function project(x, y, z, cameraY = camY) {
  return {
    sx: W * 0.5 + (x - z) * ISO_X,
    sy: H * 0.73 + (x + z) * ISO_Y - (y - cameraY),
  };
}

function updateHud() {
  const best = Math.max(shell.getSave().bestScore, score);
  shell.setHud('height', height);
  shell.setHud('score', score.toLocaleString());
  shell.setHud('streak', perfectStreak > 0 ? `✨ ${perfectStreak}` : '0');
  shell.setHud('best', best.toLocaleString());
}

function createNextSlab() {
  const prev = tower[tower.length - 1];
  const level = tower.length;
  const axis = level % 2 === 1 ? 'x' : 'z';
  const col = slabColor(level);
  const swing = SWING_PAD + Math.min(28, level * 0.6);
  const speed = Math.min(340, 152 + level * 5.2);
  const dir = level % 4 < 2 ? 1 : -1;

  const slab = {
    x: axis === 'x' ? prev.x - dir * swing : prev.x,
    z: axis === 'z' ? prev.z - dir * swing : prev.z,
    w: prev.w,
    d: prev.d,
    y: prev.y + SLAB_H,
    h: SLAB_H,
    axis,
    dir,
    speed,
    anchor: axis === 'x' ? prev.x : prev.z,
    swing,
    level,
    ...col,
    flash: 0,
  };
  return slab;
}

function resetState() {
  const baseCol = slabColor(0);
  tower = [
    {
      x: -BASE_W * 0.5,
      z: -BASE_D * 0.5,
      w: BASE_W,
      d: BASE_D,
      y: BASE_Y,
      h: SLAB_H,
      level: 0,
      ...baseCol,
      perfect: false,
      flash: 0,
    },
  ];
  fallingPieces = [];
  shockwaves = [];
  particles = [];
  popups = [];
  score = 0;
  height = 0;
  perfectStreak = 0;
  bestStreak = 0;
  camY = 0;
  targetCamY = 0;
  shakeTime = 0;
  shakeMag = 0;
  lastDropResult = null;
  demoFrozen = false;
  activeSlab = createNextSlab();
  hintEl.classList.remove('fade');
  updateHud();
}

startNewRun = function () {
  suppressRecord = false;
  gameState = 'playing';
  resetState();
};

function spawnShockwave(slab, golden = true, extraScale = 1) {
  shockwaves.push({
    x: slab.x,
    z: slab.z,
    w: slab.w,
    d: slab.d,
    y: slab.y + 1,
    progress: 0,
    golden,
    extraScale,
  });
}

function spawnSparkles(slab, count = 18, golden = true) {
  const cx = slab.x + slab.w * 0.5;
  const cz = slab.z + slab.d * 0.5;
  const pt = project(cx, slab.y + slab.h * 0.8, cz);
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const spd = 65 + Math.random() * 145;
    particles.push({
      x: pt.sx + (Math.random() - 0.5) * 32,
      y: pt.sy + (Math.random() - 0.5) * 16,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd * 0.65 - 65 - Math.random() * 55,
      size: 2.2 + Math.random() * 3.4,
      life: 0.65 + Math.random() * 0.4,
      maxLife: 1.05,
      color: golden
        ? (i % 2 === 0 ? '#fde047' : '#fff7cc')
        : `hsl(${slab.hue}, 88%, 74%)`,
      star: golden && i % 2 === 0,
    });
  }
}

function spawnPopup(slab, text, color = '#fde047', scale = 1) {
  const pt = project(slab.x + slab.w * 0.5, slab.y + slab.h + 16, slab.z + slab.d * 0.5);
  popups.push({
    x: pt.sx,
    y: pt.sy,
    vy: -48,
    text,
    color,
    scale,
    life: 1.15,
    maxLife: 1.15,
  });
}

function spawnFallingPiece(piece, axis, sign) {
  fallingPieces.push({
    ...piece,
    vx: axis === 'x' ? sign * 52 : 0,
    vz: axis === 'z' ? sign * 52 : 0,
    vy: -18,
    rot: 0,
    vrot: sign * (1.8 + Math.random() * 1.4),
    alpha: 1,
  });
}

function dropActiveSlab() {
  if (gameState !== 'playing' || !activeSlab || demoFrozen) return null;
  hintEl.classList.add('fade');

  const prev = tower[tower.length - 1];
  const cur = activeSlab;
  const isX = cur.axis === 'x';
  const curStart = isX ? cur.x : cur.z;
  const curSize = isX ? cur.w : cur.d;
  const prevStart = isX ? prev.x : prev.z;
  const prevSize = isX ? prev.w : prev.d;

  const delta = curStart - prevStart;
  const absDelta = Math.abs(delta);

  // Case 1: PERFECT snap!
  if (absDelta <= PERFECT_TOL) {
    let placedW = prev.w;
    let placedD = prev.d;
    let placedX = prev.x;
    let placedZ = prev.z;

    perfectStreak += 1;
    bestStreak = Math.max(bestStreak, perfectStreak);

    let expanded = false;
    if (perfectStreak % 5 === 0) {
      const nextW = Math.min(BASE_W, placedW + EXPAND_BONUS);
      const nextD = Math.min(BASE_D, placedD + EXPAND_BONUS);
      if (nextW > placedW || nextD > placedD) {
        placedX -= (nextW - placedW) * 0.5;
        placedZ -= (nextD - placedD) * 0.5;
        placedW = nextW;
        placedD = nextD;
        expanded = true;
      }
    }

    const placed = {
      x: placedX,
      z: placedZ,
      w: placedW,
      d: placedD,
      y: cur.y,
      h: SLAB_H,
      level: cur.level,
      hue: cur.hue,
      sat: cur.sat,
      light: cur.light,
      perfect: true,
      flash: 1,
    };
    tower.push(placed);
    height = tower.length - 1;
    score += 100 + perfectStreak * 25 + (expanded ? 150 : 0);
    lastDropResult = 'perfect';

    spawnShockwave(placed, true, expanded ? 1.55 : 1.15);
    if (expanded) {
      spawnShockwave(placed, true, 1.95);
      spawnSparkles(placed, 28, true);
      spawnPopup(placed, `✨ PERFECT ×${perfectStreak}! +EXPAND`, '#fde047', 1.18);
      if (!suppressRecord) {
        shell.audio.win();
        shell.showToast(`✨ ${perfectStreak}× Perfect Streak — Slab Expanded!`);
      }
    } else {
      spawnSparkles(placed, 18, true);
      spawnPopup(
        placed,
        perfectStreak > 1 ? `✨ PERFECT ×${perfectStreak}` : '✨ PERFECT!',
        '#fde047',
        1.04
      );
      if (!suppressRecord) shell.audio.combo(perfectStreak - 1);
    }

    targetCamY = Math.max(0, (tower.length - 5) * SLAB_H);
    activeSlab = createNextSlab();
    updateHud();
    return 'perfect';
  }

  // Compute overlap
  const ovStart = Math.max(curStart, prevStart);
  const ovEnd = Math.min(curStart + curSize, prevStart + prevSize);
  const ovSize = ovEnd - ovStart;

  // Case 2: Complete miss -> Game Over
  if (ovSize <= 1.5) {
    const sign = delta >= 0 ? 1 : -1;
    spawnFallingPiece(
      {
        x: cur.x,
        z: cur.z,
        w: cur.w,
        d: cur.d,
        y: cur.y,
        h: cur.h,
        hue: cur.hue,
        sat: cur.sat,
        light: cur.light,
      },
      cur.axis,
      sign
    );
    activeSlab = null;
    perfectStreak = 0;
    gameState = 'over';
    lastDropResult = 'miss';
    shakeTime = 0.32;
    shakeMag = 7;
    shell.audio.fail();
    updateHud();

    if (!suppressRecord) {
      shell.recordResult({
        score,
        extra: `${height}F`,
        stage: Math.max(1, Math.floor(height / 5) + 1),
        cleared: height >= 25,
        tag: height >= 20 ? 'SKYLINE MASTER' : 'TOWER COMPLETE',
        heading: height >= 20 ? `Soaring ${height}-Floor Spire!` : `${height} Floors Stacked`,
        summary: `Score ${score.toLocaleString()} · Height ${height} floors · Best Perfect Streak ${bestStreak}`,
      });
    }
    return 'miss';
  }

  // Case 3: Partial overlap -> slice overhang
  perfectStreak = 0;
  const placed = {
    x: isX ? ovStart : cur.x,
    z: isX ? cur.z : ovStart,
    w: isX ? ovSize : cur.w,
    d: isX ? cur.d : ovSize,
    y: cur.y,
    h: SLAB_H,
    level: cur.level,
    hue: cur.hue,
    sat: cur.sat,
    light: cur.light,
    perfect: false,
    flash: 0.45,
  };
  tower.push(placed);

  // Spawn overhanging cut slice
  const cutSize = curSize - ovSize;
  const cutSign = delta > 0 ? 1 : -1;
  const cutStart = delta > 0 ? ovEnd : curStart;
  const cutPiece = {
    x: isX ? cutStart : cur.x,
    z: isX ? cur.z : cutStart,
    w: isX ? cutSize : cur.w,
    d: isX ? cur.d : cutSize,
    y: cur.y,
    h: SLAB_H,
    hue: cur.hue,
    sat: cur.sat,
    light: cur.light,
  };
  spawnFallingPiece(cutPiece, cur.axis, cutSign);
  spawnSparkles(cutPiece, 10, false);

  height = tower.length - 1;
  score += 50 + Math.round((ovSize / BASE_W) * 35);
  lastDropResult = 'sliced';
  shakeTime = 0.1;
  shakeMag = 2.2;
  shell.audio.pop(420 + Math.min(340, height * 10));

  targetCamY = Math.max(0, (tower.length - 5) * SLAB_H);
  activeSlab = createNextSlab();
  updateHud();
  return 'sliced';
}

// Input handlers
function handleDropInput(e) {
  if (shell.isModalOpen()) return;
  if (gameState !== 'playing') return;
  if (e && e.cancelable) e.preventDefault();
  shell.audio.unlock();
  dropActiveSlab();
}

canvas.addEventListener('pointerdown', handleDropInput);
window.addEventListener('keydown', (e) => {
  if (shell.isModalOpen()) return;
  if (gameState !== 'playing') return;
  if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowDown') {
    e.preventDefault();
    shell.audio.unlock();
    dropActiveSlab();
  }
});

// ================= RENDERING =================

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixRgb(c1, c2, t) {
  return `rgb(${Math.round(lerp(c1[0], c2[0], t))}, ${Math.round(lerp(c1[1], c2[1], t))}, ${Math.round(lerp(c1[2], c2[2], t))})`;
}

function drawSkyBackground() {
  // Smooth altitude transition from coral sunset -> violet dusk -> starry twilight
  const alt = Math.min(1, camY / 520);

  const topCol = mixRgb([45, 27, 74], [11, 13, 38], alt);
  const midCol = mixRgb([122, 48, 96], [34, 24, 72], alt);
  const botCol = mixRgb([251, 138, 128], [88, 44, 102], alt);

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, topCol);
  grad.addColorStop(0.56, midCol);
  grad.addColorStop(1, botCol);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Soft sunset / twilight glow disc
  const sunY = H * 0.72 + camY * 0.16;
  const sunGrad = ctx.createRadialGradient(W * 0.5, sunY, 12, W * 0.5, sunY, 240);
  sunGrad.addColorStop(0, `rgba(253, 224, 71, ${(0.34 * (1 - alt * 0.55)).toFixed(3)})`);
  sunGrad.addColorStop(0.45, `rgba(251, 113, 133, ${(0.22 * (1 - alt * 0.4)).toFixed(3)})`);
  sunGrad.addColorStop(1, 'rgba(251, 113, 133, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, W, H);

  // Crescent moon emerges as tower rises
  const moonAlpha = Math.min(0.92, Math.max(0.18, alt * 1.15));
  const moonX = W * 0.82;
  const moonY = 82;
  ctx.save();
  ctx.globalAlpha = moonAlpha;
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = topCol;
  ctx.beginPath();
  ctx.arc(moonX + 8, moonY - 5, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Twinkling stars
  for (const s of skyStars) {
    const vis = Math.max(0.15, Math.min(1, (camY + 90 - s.minAlt) / 220));
    const tw = 0.45 + 0.55 * Math.sin(timeSec * 2.1 + s.twinkle);
    ctx.fillStyle = `rgba(255, 250, 226, ${(vis * tw * 0.85).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drifting pastel clouds with parallax
  for (const c of skyClouds) {
    const sy = H * 0.72 - (c.worldY - camY * 0.58);
    if (sy < -70 || sy > H + 70) continue;
    const cx = ((c.x + timeSec * c.speed) % (W + 180)) - 90;
    ctx.save();
    ctx.translate(cx, sy);
    ctx.scale(c.scale, c.scale);
    ctx.fillStyle = c.tint;
    ctx.beginPath();
    ctx.arc(-28, 8, 22, 0, Math.PI * 2);
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.arc(30, 8, 22, 0, Math.PI * 2);
    ctx.arc(10, 14, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawIsoSlab(slab, isFoundation = false) {
  const { x, y, z, w, d, h, hue, sat, light } = slab;
  const flash = slab.flash || 0;

  const t0 = project(x, y + h, z);
  const t1 = project(x + w, y + h, z);
  const t2 = project(x + w, y + h, z + d);
  const t3 = project(x, y + h, z + d);

  const b1 = project(x + w, y, z);
  const b2 = project(x + w, y, z + d);
  const b3 = project(x, y, z + d);

  // Left-front face (z = z + d)
  const leftGrad = ctx.createLinearGradient(t3.sx, t3.sy, b2.sx, b2.sy);
  if (isFoundation) {
    leftGrad.addColorStop(0, '#442663');
    leftGrad.addColorStop(1, '#1c1133');
  } else {
    leftGrad.addColorStop(0, `hsl(${hue}, ${sat}%, ${Math.min(92, light - 11 + flash * 26)}%)`);
    leftGrad.addColorStop(1, `hsl(${(hue + 14) % 360}, ${sat - 6}%, ${Math.min(86, light - 22 + flash * 18)}%)`);
  }
  ctx.fillStyle = leftGrad;
  ctx.beginPath();
  ctx.moveTo(t3.sx, t3.sy);
  ctx.lineTo(t2.sx, t2.sy);
  ctx.lineTo(b2.sx, b2.sy);
  ctx.lineTo(b3.sx, b3.sy);
  ctx.closePath();
  ctx.fill();

  // Right-front face (x = x + w)
  const rightGrad = ctx.createLinearGradient(t2.sx, t2.sy, b1.sx, b1.sy);
  if (isFoundation) {
    rightGrad.addColorStop(0, '#5a3178');
    rightGrad.addColorStop(1, '#23153f');
  } else {
    rightGrad.addColorStop(0, `hsl(${(hue + 8) % 360}, ${sat}%, ${Math.min(94, light - 2 + flash * 26)}%)`);
    rightGrad.addColorStop(1, `hsl(${(hue + 20) % 360}, ${sat - 4}%, ${Math.min(88, light - 14 + flash * 18)}%)`);
  }
  ctx.fillStyle = rightGrad;
  ctx.beginPath();
  ctx.moveTo(t2.sx, t2.sy);
  ctx.lineTo(t1.sx, t1.sy);
  ctx.lineTo(b1.sx, b1.sy);
  ctx.lineTo(b2.sx, b2.sy);
  ctx.closePath();
  ctx.fill();

  // Subtle architectural glass windows on side faces for non-foundation slabs
  if (!isFoundation && h >= 18) {
    const winCountX = Math.max(1, Math.min(5, Math.floor(w / 28)));
    ctx.fillStyle = 'rgba(255, 248, 224, 0.24)';
    for (let i = 0; i < winCountX; i++) {
      const f0 = (i + 0.26) / winCountX;
      const f1 = (i + 0.74) / winCountX;
      const p0 = project(x + w * f0, y + h * 0.68, z + d);
      const p1 = project(x + w * f1, y + h * 0.68, z + d);
      const p2 = project(x + w * f1, y + h * 0.34, z + d);
      const p3 = project(x + w * f0, y + h * 0.34, z + d);
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.lineTo(p3.sx, p3.sy);
      ctx.closePath();
      ctx.fill();
    }

    const winCountZ = Math.max(1, Math.min(5, Math.floor(d / 28)));
    ctx.fillStyle = 'rgba(255, 248, 224, 0.32)';
    for (let i = 0; i < winCountZ; i++) {
      const f0 = (i + 0.26) / winCountZ;
      const f1 = (i + 0.74) / winCountZ;
      const p0 = project(x + w, y + h * 0.68, z + d * f0);
      const p1 = project(x + w, y + h * 0.68, z + d * f1);
      const p2 = project(x + w, y + h * 0.34, z + d * f1);
      const p3 = project(x + w, y + h * 0.34, z + d * f0);
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.lineTo(p3.sx, p3.sy);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Top face
  const topGrad = ctx.createLinearGradient(t0.sx, t0.sy, t2.sx, t2.sy);
  if (isFoundation) {
    topGrad.addColorStop(0, '#6a3b8c');
    topGrad.addColorStop(1, '#472566');
  } else {
    topGrad.addColorStop(0, `hsl(${(hue - 8 + 360) % 360}, ${sat + 6}%, ${Math.min(97, light + 16 + flash * 22)}%)`);
    topGrad.addColorStop(1, `hsl(${(hue + 10) % 360}, ${sat}%, ${Math.min(94, light + 6 + flash * 20)}%)`);
  }
  ctx.fillStyle = topGrad;
  ctx.beginPath();
  ctx.moveTo(t0.sx, t0.sy);
  ctx.lineTo(t1.sx, t1.sy);
  ctx.lineTo(t2.sx, t2.sy);
  ctx.lineTo(t3.sx, t3.sy);
  ctx.closePath();
  ctx.fill();

  // Crisp top highlight rim
  ctx.strokeStyle = slab.perfect
    ? `rgba(254, 240, 138, ${(0.55 + flash * 0.45).toFixed(3)})`
    : 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = slab.perfect ? 1.8 : 1.1;
  ctx.stroke();

  // Golden flash wash on fresh perfect snap
  if (flash > 0.02 && slab.perfect) {
    ctx.fillStyle = `rgba(254, 249, 195, ${(flash * 0.42).toFixed(3)})`;
    ctx.fill();
  }
}

function drawFallingPieces() {
  for (const fp of fallingPieces) {
    const center = project(fp.x + fp.w * 0.5, fp.y + fp.h * 0.5, fp.z + fp.d * 0.5);
    ctx.save();
    ctx.globalAlpha = Math.max(0, fp.alpha);
    ctx.translate(center.sx, center.sy);
    ctx.rotate(fp.rot);
    ctx.translate(-center.sx, -center.sy);
    drawIsoSlab(fp, false);
    ctx.restore();
  }
}

function drawShockwaves() {
  for (const sw of shockwaves) {
    const ease = 1 - Math.pow(1 - sw.progress, 3);
    const pad = ease * 46 * sw.extraScale;
    const alpha = Math.max(0, 1 - sw.progress);

    const p0 = project(sw.x - pad, sw.y, sw.z - pad);
    const p1 = project(sw.x + sw.w + pad, sw.y, sw.z - pad);
    const p2 = project(sw.x + sw.w + pad, sw.y, sw.z + sw.d + pad);
    const p3 = project(sw.x - pad, sw.y, sw.z + sw.d + pad);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p0.sx, p0.sy);
    ctx.lineTo(p1.sx, p1.sy);
    ctx.lineTo(p2.sx, p2.sy);
    ctx.lineTo(p3.sx, p3.sy);
    ctx.closePath();

    ctx.strokeStyle = sw.golden
      ? `rgba(253, 224, 71, ${(alpha * 0.95).toFixed(3)})`
      : `rgba(251, 113, 133, ${(alpha * 0.8).toFixed(3)})`;
    ctx.lineWidth = (4.5 - sw.progress * 2.8) * sw.extraScale;
    ctx.shadowColor = '#fde047';
    ctx.shadowBlur = 16;
    ctx.stroke();

    // Inner luminous fill pulse
    ctx.fillStyle = `rgba(254, 240, 138, ${(alpha * 0.16).toFixed(3)})`;
    ctx.fill();
    ctx.restore();
  }
}

function drawParticlesAndPopups() {
  for (const p of particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.translate(p.x, p.y);
    if (p.star) {
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2;
        ctx.lineTo(Math.cos(ang) * p.size * 1.8, Math.sin(ang) * p.size * 1.8);
        ctx.lineTo(Math.cos(ang + Math.PI / 4) * p.size * 0.6, Math.sin(ang + Math.PI / 4) * p.size * 0.6);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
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
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20, 10, 38, 0.82)';
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }
}

function drawInCanvasHeader() {
  // Minimalist altitude badge at top-center of canvas
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '900 54px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillText(String(height), W * 0.5, 68);
  ctx.fillStyle = 'rgba(255, 250, 240, 0.92)';
  ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
  ctx.shadowColor = 'rgba(251, 113, 133, 0.5)';
  ctx.shadowBlur = 14;
  ctx.fillText(String(height), W * 0.5, 64);

  if (perfectStreak >= 2) {
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#fde047';
    ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#fef08a';
    const nextExpand = 5 - (perfectStreak % 5);
    const label =
      perfectStreak % 5 === 0
        ? `✨ ${perfectStreak}× PERFECT STREAK — EXPANDED!`
        : `✨ ${perfectStreak}× STREAK · ${nextExpand} MORE TO EXPAND`;
    ctx.fillText(label, W * 0.5, 86);
  }
  ctx.restore();
}

function renderScene() {
  ctx.save();
  if (shakeTime > 0) {
    const sx = (Math.random() - 0.5) * shakeMag * 2;
    const sy = (Math.random() - 0.5) * shakeMag * 2;
    ctx.translate(sx, sy);
  }

  drawSkyBackground();

  // Deep foundation plinth under tower[0]
  if (tower.length > 0) {
    const b = tower[0];
    drawIsoSlab(
      {
        x: b.x - 10,
        z: b.z - 10,
        w: b.w + 20,
        d: b.d + 20,
        y: b.y - 240,
        h: 240,
        hue: 270,
        sat: 38,
        light: 28,
      },
      true
    );
  }

  // Draw stacked tower bottom-to-top
  for (let i = 0; i < tower.length; i++) {
    const s = tower[i];
    const screenTop = project(s.x, s.y + s.h, s.z).sy;
    if (screenTop > H + 120) continue;
    drawIsoSlab(s, false);
  }

  // Draw shockwaves around freshly snapped floor
  drawShockwaves();

  // Draw active gliding slab on top
  if (activeSlab) {
    // Subtle alignment guide shadow on top of previous floor
    const prev = tower[tower.length - 1];
    if (prev) {
      const p0 = project(prev.x, prev.y + prev.h + 0.5, prev.z);
      const p1 = project(prev.x + prev.w, prev.y + prev.h + 0.5, prev.z);
      const p2 = project(prev.x + prev.w, prev.y + prev.h + 0.5, prev.z + prev.d);
      const p3 = project(prev.x, prev.y + prev.h + 0.5, prev.z + prev.d);
      ctx.save();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.lineTo(p3.sx, p3.sy);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
    drawIsoSlab(activeSlab, false);
  }

  // Falling sheared chunks
  drawFallingPieces();

  // Sparkles & floating callouts
  drawParticlesAndPopups();

  // Floor counter overlay
  drawInCanvasHeader();

  ctx.restore();
}

function update(dt) {
  timeSec += dt;

  // Smooth camera tracking
  camY += (targetCamY - camY) * Math.min(1, dt * 6.5);

  if (shakeTime > 0) {
    shakeTime = Math.max(0, shakeTime - dt);
  }

  // Fade slab flash glow
  for (const s of tower) {
    if (s.flash > 0) s.flash = Math.max(0, s.flash - dt * 2.2);
  }

  // Glide active slab
  if (gameState === 'playing' && activeSlab) {
    const s = activeSlab;
    if (s.axis === 'x') {
      s.x += s.dir * s.speed * dt;
      if (s.x > s.anchor + s.swing) {
        s.x = s.anchor + s.swing;
        s.dir = -1;
      } else if (s.x < s.anchor - s.swing) {
        s.x = s.anchor - s.swing;
        s.dir = 1;
      }
    } else {
      s.z += s.dir * s.speed * dt;
      if (s.z > s.anchor + s.swing) {
        s.z = s.anchor + s.swing;
        s.dir = -1;
      } else if (s.z < s.anchor - s.swing) {
        s.z = s.anchor - s.swing;
        s.dir = 1;
      }
    }
  }

  // Update tumbling falling slices
  for (let i = fallingPieces.length - 1; i >= 0; i--) {
    const fp = fallingPieces[i];
    fp.vy -= 560 * dt;
    fp.y += fp.vy * dt;
    fp.x += fp.vx * dt;
    fp.z += fp.vz * dt;
    fp.rot += fp.vrot * dt;
    fp.alpha -= dt * 0.72;
    if (fp.alpha <= 0) fallingPieces.splice(i, 1);
  }

  // Update shockwaves
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.progress += dt * (demoFrozen ? 0.35 : 1.75);
    if (sw.progress >= 1) {
      if (demoFrozen) {
        sw.progress = 0.08;
      } else {
        shockwaves.splice(i, 1);
      }
    }
  }

  // Update particles & popups (keep crisp during frozen cover demo)
  if (!demoFrozen) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.vy += 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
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
  gameState = 'playing';
  resetState();

  // 1. Initializes with base block + moving slab
  assert(
    'init_tower_and_slab',
    tower.length === 1 && activeSlab !== null,
    `tower=${tower.length}, active=${Boolean(activeSlab)}`
  );

  // 2. Centered drop registers PERFECT & increments streak/height
  const top0 = tower[tower.length - 1];
  activeSlab.x = top0.x;
  activeSlab.z = top0.z;
  const r1 = dropActiveSlab();
  assert(
    'centered_drop_perfect',
    r1 === 'perfect' && perfectStreak === 1 && height === 1 && tower.length === 2,
    `res=${r1}, streak=${perfectStreak}, height=${height}`
  );

  // 3. Offset drop slices width/depth & spawns falling piece
  const top1 = tower[tower.length - 1];
  const prevSize = activeSlab.axis === 'x' ? top1.w : top1.d;
  if (activeSlab.axis === 'x') activeSlab.x = top1.x + 38;
  else activeSlab.z = top1.z + 38;
  const r2 = dropActiveSlab();
  const top2 = tower[tower.length - 1];
  const newSize = r2 === 'sliced' ? (top2.w < top1.w ? top2.w : top2.d) : prevSize;
  assert(
    'offset_drop_slices',
    r2 === 'sliced' && newSize < prevSize && fallingPieces.length >= 1,
    `res=${r2}, prevSize=${prevSize}, newSize=${newSize}, falling=${fallingPieces.length}`
  );

  // 4. Completely off drop triggers Game Over
  const top3 = tower[tower.length - 1];
  if (activeSlab.axis === 'x') activeSlab.x = top3.x + 320;
  else activeSlab.z = top3.z + 320;
  const r3 = dropActiveSlab();
  assert(
    'miss_triggers_game_over',
    r3 === 'miss' && gameState === 'over',
    `res=${r3}, state=${gameState}`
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

  return { ok: true, id: 'skyline-stack', checks };
}

function startDemoForCover() {
  suppressRecord = true;
  shell.showGame();
  gameState = 'playing';
  resetState();
  hintEl.classList.add('fade');

  // Stack 14 vibrant gradient isometric floors with subtle organic architectural steps + 5x Perfect run at top
  const offsets = [0, 8, -6, 0, 10, -7, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 14; i++) {
    const prev = tower[tower.length - 1];
    const off = offsets[i];
    if (activeSlab.axis === 'x') {
      activeSlab.x = prev.x + off;
      activeSlab.z = prev.z;
    } else {
      activeSlab.x = prev.x;
      activeSlab.z = prev.z + off;
    }
    dropActiveSlab();
  }

  // Snap camera straight to showcase the 14-floor spire & gliding top slab
  targetCamY = Math.max(0, (tower.length - 6.2) * SLAB_H);
  camY = targetCamY;

  // Position gliding top slab cleanly offset for dynamic motion look
  if (activeSlab) {
    const prev = tower[tower.length - 1];
    if (activeSlab.axis === 'x') activeSlab.x = prev.x + 68;
    else activeSlab.z = prev.z + 68;
  }

  // Ensure crisp golden PERFECT shockwave halo and sparkles on the 14th floor
  const top = tower[tower.length - 1];
  shockwaves = [
    { x: top.x, z: top.z, w: top.w, d: top.d, y: top.y + 1, progress: 0.34, golden: true, extraScale: 1.35 },
    { x: top.x, z: top.z, w: top.w, d: top.d, y: top.y + 1, progress: 0.62, golden: true, extraScale: 1.7 },
  ];
  top.flash = 0.85;
  particles = [];
  spawnSparkles(top, 26, true);
  popups = [];
  spawnPopup(top, '✨ PERFECT ×5!', '#fde047', 1.18);

  demoFrozen = true;
  suppressRecord = false;
  shell.hideToast();
  updateHud();
  renderScene();
}

window.__casualGame = {
  id: 'skyline-stack',
  runSelfTests,
  startDemoForCover,
};
