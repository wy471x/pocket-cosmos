/**
 * Skycap Dash — 3 Handcrafted First-Person Mario-Inspired 3D Courses
 *
 * Coordinate convention:
 *   - Player runs forward along -Z (facing yaw = 0 looks toward -Z).
 *   - X is left (-X) / right (+X).
 *   - Y is vertical up (+Y).
 *   - Every solid box is defined as { x, y, z, w, h, d, kind } centered at (x, y, z).
 */

export const PLAYER_CONFIG = {
  eyeHeight: 1.52,
  halfWidth: 0.42,
  height: 1.82,
  walkSpeed: 8.6,
  sprintSpeed: 12.2,
  starSpeedMult: 1.32,
  gravity: 30.0,
  jumpVel: 12.2,
  superJumpVel: 13.0,
  springVel: 19.6,
  stompBounceVel: 11.4,
  coyoteTime: 0.14,
  jumpBufferTime: 0.14,
  groundAccel: 58.0,
  airAccel: 26.0,
};

function makeGround(x, y, z, w, h, d, kind = 'grass') {
  return { x, y, z, w, h, d, kind };
}

function makeBlock(x, y, z, kind = 'qblock', reward = 'coin') {
  return { x, y, z, w: 1.25, h: 1.25, d: 1.25, kind, reward };
}

function makePipe(x, baseY, z, height = 2.6, radius = 0.95) {
  return { x, y: baseY + height / 2, z, w: radius * 2, h: height, d: radius * 2, kind: 'pipe', height, radius };
}

function makeSpring(x, baseY, z) {
  return { x, y: baseY + 0.3, z, w: 1.4, h: 0.6, d: 1.4, kind: 'spring' };
}

export const COURSES = [
  {
    id: '1-1',
    code: 'WORLD 1-1',
    name: 'Sunny Meadow',
    subtitle: 'Bonk ? blocks, stomp Shroomies, vault Warp Pipes & grab the Flagpole!',
    theme: {
      skyTop: '#2488f0',
      skyMid: '#76ceff',
      skyBottom: '#d9f5ff',
      fogColor: '#9adfff',
      groundTop: '#56c73a',
      groundSide: '#b86b35',
      hazard: 'void',
      ambient: '#ffffff',
      sun: '#fff9e6',
    },
    spawn: { x: 0, y: 1.2, z: 4 },
    fallY: -10,
    checkpoint: { x: 0, y: 0, z: -64 },
    flagpole: { x: 0, y: 0, z: -124, height: 11 },
    castlePos: { x: 0, y: 0, z: -133 },
    platforms: [
      // Starting runway
      makeGround(0, -1, -12, 10, 2, 40, 'grass'),
      // Mid canyon islands
      makeGround(0, -1, -40, 8, 2, 8, 'grass'),
      makeGround(0, -0.2, -52, 8, 2, 8, 'grass'),
      // Checkpoint meadow
      makeGround(0, -1, -72, 10, 2, 24, 'grass'),
      // Brick stepping stones over valley
      makeGround(-2.2, 0.2, -89, 4.5, 1.5, 4.5, 'stone'),
      makeGround(2.2, 1.0, -96, 4.5, 1.5, 4.5, 'stone'),
      // Classic ascending staircase + final flagpole plaza
      makeGround(0, -1, -118, 12, 2, 34, 'grass'),
      // Staircase pyramid leading to high flagpole grab
      makeGround(0, 0.5, -106, 5, 1, 2.2, 'stone'),
      makeGround(0, 1.5, -108.2, 5, 1, 2.2, 'stone'),
      makeGround(0, 2.5, -110.4, 5, 1, 2.2, 'stone'),
      makeGround(0, 3.5, -112.6, 5, 1, 2.2, 'stone'),
      makeGround(0, 4.5, -114.8, 5, 1, 2.6, 'stone'),
    ],
    movingPlatforms: [],
    blocks: [
      // Classic World 1-1 opening ? & brick row
      makeBlock(-2.6, 3.4, -7, 'qblock', 'coin'),
      makeBlock(-1.3, 3.4, -7, 'brick', 'none'),
      makeBlock(0.0, 3.4, -7, 'qblock', 'super'),
      makeBlock(1.3, 3.4, -7, 'brick', 'none'),
      makeBlock(2.6, 3.4, -7, 'qblock', 'coin'),
      makeBlock(0.0, 6.8, -7, 'qblock', 'coin'),

      // Pipe runway bonus blocks
      makeBlock(-1.4, 3.5, -24, 'qblock', 'coin'),
      makeBlock(0.0, 3.5, -24, 'qblock', 'fire'),
      makeBlock(1.4, 3.5, -24, 'qblock', 'coin'),

      // Mid meadow blocks
      makeBlock(-1.5, 3.5, -72, 'brick', 'none'),
      makeBlock(0.0, 3.5, -72, 'qblock', 'star'),
      makeBlock(1.5, 3.5, -72, 'brick', 'none'),
    ],
    pipes: [
      makePipe(-3.2, 0, -15, 2.2, 0.9),
      makePipe(3.1, 0, -21, 3.0, 0.95),
      makePipe(-2.8, 0, -29, 2.6, 0.95),
      makePipe(3.4, 0, -68, 2.8, 0.95),
    ],
    springs: [
      makeSpring(0, 0, -30.2),
      makeSpring(2.2, 1.75, -97.4),
    ],
    coins: [
      // Guide arc over first gap
      { x: 0, y: 2.2, z: -34 }, { x: 0, y: 3.1, z: -35.5 }, { x: 0, y: 2.6, z: -37 },
      // Guide arc over second gap
      { x: 0, y: 2.4, z: -45.5 }, { x: 0, y: 3.2, z: -47 },
      // Meadow line
      { x: -2.2, y: 1.4, z: -61 }, { x: 0, y: 1.4, z: -61 }, { x: 2.2, y: 1.4, z: -61 },
      // Stepping stones
      { x: -2.2, y: 2.2, z: -89 }, { x: 2.2, y: 3.0, z: -96 },
      // Staircase coins
      { x: 0, y: 2.0, z: -106 }, { x: 0, y: 3.0, z: -108.2 }, { x: 0, y: 4.0, z: -110.4 }, { x: 0, y: 5.0, z: -112.6 }, { x: 0, y: 6.2, z: -114.8 },
    ],
    enemies: [
      { kind: 'shroom', x: 0.4, y: 0, z: -13, patrolAxis: 'x', range: 3.2, speed: 2.4 },
      { kind: 'shroom', x: -0.5, y: 0, z: -26, patrolAxis: 'x', range: 2.8, speed: 2.6 },
      { kind: 'shroom', x: 0, y: 0, z: -40, patrolAxis: 'x', range: 2.8, speed: 2.5 },
      { kind: 'koopa', x: 0.5, y: 0, z: -76, patrolAxis: 'x', range: 3.6, speed: 3.0 },
      { kind: 'shroom', x: -1.8, y: 0, z: -80, patrolAxis: 'x', range: 3.0, speed: 2.6 },
    ],
  },

  {
    id: '1-2',
    code: 'WORLD 1-2',
    name: 'Cloudtop Archipelago',
    subtitle: 'Ride sky shuttles, launch off spring pads, and torch airborne guards!',
    theme: {
      skyTop: '#1a6de0',
      skyMid: '#63beff',
      skyBottom: '#f2f9ff',
      fogColor: '#bfe7ff',
      groundTop: '#4ed178',
      groundSide: '#d6a45c',
      hazard: 'void',
      ambient: '#ffffff',
      sun: '#fffbe6',
    },
    spawn: { x: 0, y: 1.2, z: 4 },
    fallY: -10,
    checkpoint: { x: 0, y: 2.0, z: -66 },
    flagpole: { x: 0, y: 4.0, z: -132, height: 11 },
    castlePos: { x: 0, y: 4.0, z: -141 },
    platforms: [
      makeGround(0, -1, -6, 10, 2, 24, 'grass'),
      makeGround(0, 1.0, -34, 8, 2, 10, 'grass'),
      makeGround(0, 1.0, -68, 10, 2, 16, 'grass'),
      makeGround(0, 3.0, -96, 8, 2, 10, 'stone'),
      makeGround(0, 3.0, -128, 12, 2, 28, 'grass'),
      // Final climb steps
      makeGround(0, 4.5, -118, 5, 1, 2.4, 'stone'),
      makeGround(0, 5.5, -120.5, 5, 1, 2.4, 'stone'),
      makeGround(0, 6.5, -123.0, 5, 1, 2.8, 'stone'),
    ],
    movingPlatforms: [
      { x: 0, y: 0.4, z: -23, w: 4.2, h: 1.0, d: 4.2, axis: 'x', amp: 3.6, speed: 1.5, phase: 0 },
      { x: 0, y: 1.5, z: -48, w: 4.4, h: 1.0, d: 4.4, axis: 'z', amp: 4.5, speed: 1.35, phase: 0.8 },
      { x: 0, y: 2.6, z: -83, w: 4.2, h: 1.0, d: 4.2, axis: 'x', amp: 4.0, speed: 1.7, phase: 1.5 },
      { x: 0, y: 3.4, z: -108, w: 4.4, h: 1.0, d: 4.4, axis: 'y', amp: 1.6, speed: 1.6, phase: 0.4 },
    ],
    blocks: [
      makeBlock(-1.4, 3.4, -7, 'qblock', 'fire'),
      makeBlock(0.0, 3.4, -7, 'brick', 'none'),
      makeBlock(1.4, 3.4, -7, 'qblock', 'coin'),
      makeBlock(0.0, 5.4, -34, 'qblock', 'super'),
      makeBlock(-1.5, 5.4, -68, 'qblock', 'coin'),
      makeBlock(0.0, 5.4, -68, 'qblock', 'star'),
      makeBlock(1.5, 5.4, -68, 'qblock', 'coin'),
    ],
    pipes: [
      makePipe(-3.2, 0, -12, 2.4, 0.9),
      makePipe(3.2, 2, -64, 2.6, 0.9),
      makePipe(-3.2, 4, -95, 2.4, 0.9),
    ],
    springs: [
      makeSpring(0, 0, -16.2),
      makeSpring(0, 2.0, -38.0),
      makeSpring(0, 2.0, -74.5),
    ],
    coins: [
      { x: 0, y: 3.8, z: -19 }, { x: 0, y: 4.6, z: -21 },
      { x: -2.0, y: 3.3, z: -34 }, { x: 2.0, y: 3.3, z: -34 },
      { x: 0, y: 3.5, z: -48 }, { x: 0, y: 3.5, z: -51 },
      { x: 0, y: 4.6, z: -83 }, { x: 0, y: 5.5, z: -96 },
      { x: 0, y: 5.6, z: -108 }, { x: 0, y: 8.2, z: -123 },
    ],
    enemies: [
      { kind: 'shroom', x: 0, y: 0, z: -11, patrolAxis: 'x', range: 3.4, speed: 2.8 },
      { kind: 'koopa', x: 0, y: 2.0, z: -34, patrolAxis: 'x', range: 2.8, speed: 3.1 },
      { kind: 'shroom', x: -1.8, y: 2.0, z: -70, patrolAxis: 'x', range: 3.2, speed: 2.9 },
      { kind: 'koopa', x: 0, y: 4.0, z: -96, patrolAxis: 'x', range: 2.9, speed: 3.3 },
    ],
  },

  {
    id: '1-3',
    code: 'WORLD 1-3',
    name: 'Lava Fortress Run',
    subtitle: 'Sprint above molten magma, chain enemy stomps, and conquer the Citadel!',
    theme: {
      skyTop: '#24142c',
      skyMid: '#6b2232',
      skyBottom: '#ff6a00',
      fogColor: '#4c1d24',
      groundTop: '#8f9aa8',
      groundSide: '#4a5568',
      hazard: 'lava',
      ambient: '#ffd8b0',
      sun: '#ffb366',
    },
    spawn: { x: 0, y: 1.2, z: 4 },
    fallY: -4.2,
    checkpoint: { x: 0, y: 0, z: -68 },
    flagpole: { x: 0, y: 1.0, z: -136, height: 11 },
    castlePos: { x: 0, y: 1.0, z: -145 },
    platforms: [
      makeGround(0, -1, -8, 10, 2, 28, 'fortress'),
      makeGround(-2.2, -0.5, -28, 5, 2, 6, 'fortress'),
      makeGround(2.2, 0.2, -37, 5, 2, 6, 'fortress'),
      makeGround(0, -1, -72, 10, 2, 22, 'fortress'),
      makeGround(0, 0, -104, 8, 2, 12, 'fortress'),
      makeGround(0, 0, -132, 12, 2, 30, 'fortress'),
      // Fortress staircase
      makeGround(0, 1.5, -122, 5, 1, 2.2, 'fortress'),
      makeGround(0, 2.5, -124.2, 5, 1, 2.2, 'fortress'),
      makeGround(0, 3.5, -126.4, 5, 1, 2.2, 'fortress'),
      makeGround(0, 4.5, -128.6, 5, 1, 2.6, 'fortress'),
    ],
    movingPlatforms: [
      { x: 0, y: 0.4, z: -49, w: 4.5, h: 1.0, d: 4.5, axis: 'x', amp: 3.8, speed: 1.8, phase: 0 },
      { x: 0, y: 0.6, z: -57, w: 4.5, h: 1.0, d: 4.5, axis: 'x', amp: 3.8, speed: 1.8, phase: Math.PI },
      { x: 0, y: 0.9, z: -90, w: 4.4, h: 1.0, d: 4.4, axis: 'z', amp: 4.0, speed: 1.65, phase: 0.5 },
      { x: 0, y: 1.2, z: -115, w: 4.6, h: 1.0, d: 4.6, axis: 'x', amp: 3.4, speed: 2.0, phase: 0.2 },
    ],
    blocks: [
      makeBlock(-1.4, 3.4, -8, 'qblock', 'super'),
      makeBlock(0.0, 3.4, -8, 'qblock', 'fire'),
      makeBlock(1.4, 3.4, -8, 'qblock', 'coin'),
      makeBlock(-1.4, 3.5, -72, 'qblock', 'coin'),
      makeBlock(0.0, 3.5, -72, 'qblock', 'star'),
      makeBlock(1.4, 3.5, -72, 'qblock', 'coin'),
      makeBlock(0.0, 4.4, -104, 'qblock', 'fire'),
    ],
    pipes: [
      makePipe(-3.4, 0, -16, 2.6, 0.9),
      makePipe(3.4, 0, -16, 2.6, 0.9),
      makePipe(-3.4, 0, -76, 2.8, 0.9),
      makePipe(3.4, 0, -76, 2.8, 0.9),
    ],
    springs: [
      makeSpring(2.2, 1.2, -39.2),
      makeSpring(0, 1.0, -108.8),
    ],
    coins: [
      { x: -2.2, y: 1.8, z: -28 }, { x: 2.2, y: 2.5, z: -37 },
      { x: 0, y: 2.4, z: -49 }, { x: 0, y: 2.6, z: -57 },
      { x: -2, y: 1.4, z: -65 }, { x: 0, y: 1.4, z: -65 }, { x: 2, y: 1.4, z: -65 },
      { x: 0, y: 2.9, z: -90 },
      { x: -1.8, y: 2.3, z: -104 }, { x: 1.8, y: 2.3, z: -104 },
      { x: 0, y: 6.2, z: -128.6 },
    ],
    enemies: [
      { kind: 'shroom', x: 0, y: 0, z: -14, patrolAxis: 'x', range: 2.6, speed: 3.1 },
      { kind: 'koopa', x: 0, y: 0, z: -74, patrolAxis: 'x', range: 2.6, speed: 3.4 },
      { kind: 'shroom', x: -1.6, y: 0, z: -79, patrolAxis: 'x', range: 2.8, speed: 3.2 },
      { kind: 'koopa', x: 0, y: 1.0, z: -104, patrolAxis: 'x', range: 3.0, speed: 3.5 },
      { kind: 'shroom', x: 0, y: 1.0, z: -120, patrolAxis: 'x', range: 3.2, speed: 3.2 },
    ],
  },
];
