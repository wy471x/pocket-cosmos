/**
 * Iron Vanguard — 3 Handcrafted Run-and-Gun Stages & Multi-Phase Boss Definitions
 * Logical Canvas Space: 960 x 540 (ground baseline y = 446, water/hazard y = 502)
 */

export const WORLD_WIDTH = 960;
export const WORLD_HEIGHT = 540;
export const WATER_Y = 502;

export const WEAPONS = {
  DEFAULT: { id: 'DEFAULT', code: 'P', name: 'Pulse Rifle', color: '#fde68a', cooldown: 0.17, speed: 690, damage: 1 },
  S: { id: 'S', code: 'S', name: 'Spread Gun', color: '#fb7185', cooldown: 0.24, speed: 620, damage: 1 },
  M: { id: 'M', code: 'M', name: 'Machine Gun', color: '#38bdf8', cooldown: 0.085, speed: 780, damage: 1 },
  L: { id: 'L', code: 'L', name: 'Laser Beam', color: '#67e8f9', cooldown: 0.30, speed: 920, damage: 3 },
  F: { id: 'F', code: 'F', name: 'Flame Spiral', color: '#fb923c', cooldown: 0.23, speed: 520, damage: 2 },
};

export const POWERUP_INFO = {
  S: { label: 'SPREAD', color: '#fb7185' },
  M: { label: 'MACHINE', color: '#38bdf8' },
  L: { label: 'LASER', color: '#67e8f9' },
  F: { label: 'FLAME', color: '#fb923c' },
  R: { label: 'RAPID FIRE', color: '#facc15' },
  B: { label: 'BARRIER', color: '#a78bfa' },
};

export const STAGES = [
  // ======================== STAGE 1: JUNGLE BRIDGEHEAD ========================
  {
    id: 1,
    code: 'STAGE 01',
    name: 'Jungle Bridgehead',
    subtitle: 'Cross the demolition bridges and breach the fortress wall',
    length: 4100,
    bossTriggerX: 3260,
    theme: {
      skyTop: '#071324',
      skyMid: '#122c44',
      skyBottom: '#1d4955',
      mountainFar: '#0d2236',
      mountainNear: '#10313d',
      groundTop: '#36a869',
      groundBody: '#2b241f',
      groundAccent: '#58c980',
      platformFill: '#475569',
      platformTrim: '#94a3b8',
      hazardColor: '#0e7490',
      hazardHighlight: '#38bdf8',
      accent: '#fb7185',
      ambient: 'jungle',
    },
    platforms: [
      // Starting cliff & multi-tier jungle decks
      { x: 0, y: 446, w: 860, solid: true },
      { x: 180, y: 344, w: 280, solid: false },
      { x: 480, y: 274, w: 220, solid: false },
      { x: 640, y: 364, w: 210, solid: false },

      // Bridge 1 gap: x=860..1340 (480px exploding bridge)
      { x: 1340, y: 446, w: 720, solid: true },
      { x: 1440, y: 346, w: 240, solid: false },
      { x: 1710, y: 268, w: 250, solid: false },
      { x: 1840, y: 364, w: 210, solid: false },

      // Bridge 2 gap: x=2060..2480 (420px exploding bridge)
      { x: 2480, y: 446, w: 1640, solid: true },
      { x: 2620, y: 348, w: 220, solid: false },
      { x: 2870, y: 272, w: 220, solid: false },
      { x: 3120, y: 356, w: 200, solid: false },
      // Boss Arena tactical decks (x=3260..4100)
      { x: 3360, y: 352, w: 190, solid: false },
      { x: 3560, y: 278, w: 170, solid: false },
      { x: 3610, y: 368, w: 160, solid: false },
    ],
    bridges: [
      { x: 860, y: 446, segments: 6, segW: 80 },
      { x: 2060, y: 446, segments: 5, segW: 84 },
    ],
    capsules: [
      { triggerX: 160, y: 120, kind: 'S' },
      { triggerX: 980, y: 112, kind: 'R' },
      { triggerX: 1620, y: 128, kind: 'M' },
      { triggerX: 2350, y: 110, kind: 'L' },
      { triggerX: 2940, y: 124, kind: 'S' },
    ],
    spawns: [
      { x: 460, y: 446, type: 'runner' },
      { x: 580, y: 274, type: 'sniper' },
      { x: 740, y: 446, type: 'turret' },
      { x: 820, y: 364, type: 'runner' },
      { x: 1140, y: 446, type: 'runner' },
      { x: 1420, y: 446, type: 'runner' },
      { x: 1550, y: 346, type: 'sniper' },
      { x: 1660, y: 446, type: 'turret' },
      { x: 1830, y: 268, type: 'sniper' },
      { x: 1960, y: 446, type: 'runner' },
      { x: 2240, y: 190, type: 'drone' },
      { x: 2560, y: 446, type: 'runner' },
      { x: 2710, y: 348, type: 'sniper' },
      { x: 2820, y: 446, type: 'turret' },
      { x: 2980, y: 272, type: 'sniper' },
      { x: 3060, y: 446, type: 'heavy' },
      { x: 3190, y: 356, type: 'turret' },
    ],
    boss: {
      kind: 'bastion_wall',
      name: 'BASTION WALL CORE',
      x: 3960,
      y: 230,
      maxHp: 78,
      turrets: [
        { ox: -54, oy: 48, hp: 20, maxHp: 20 },
        { ox: -54, oy: 128, hp: 20, maxHp: 20 },
      ],
    },
  },

  // ======================== STAGE 2: WATERFALL ASCENT ========================
  {
    id: 2,
    code: 'STAGE 02',
    name: 'Waterfall Canyon',
    subtitle: 'Scale the misty ledges and shatter the Hydro Sentinel',
    length: 4200,
    bossTriggerX: 3360,
    theme: {
      skyTop: '#0b1026',
      skyMid: '#1f234b',
      skyBottom: '#354b6e',
      mountainFar: '#161b3a',
      mountainNear: '#223154',
      groundTop: '#64748b',
      groundBody: '#1e293b',
      groundAccent: '#94a3b8',
      platformFill: '#334155',
      platformTrim: '#7dd3fc',
      hazardColor: '#0284c7',
      hazardHighlight: '#bae6fd',
      accent: '#38bdf8',
      ambient: 'waterfall',
    },
    platforms: [
      { x: 0, y: 446, w: 680, solid: true },
      { x: 210, y: 356, w: 200, solid: false },
      { x: 440, y: 276, w: 220, solid: false },

      // Waterfall gorge stepping stones
      { x: 740, y: 410, w: 190, solid: false },
      { x: 960, y: 334, w: 220, solid: false },
      { x: 1020, y: 446, w: 320, solid: true },
      { x: 1220, y: 266, w: 210, solid: false },

      // Mid canyon bridge
      { x: 1500, y: 446, w: 560, solid: true },
      { x: 1580, y: 344, w: 210, solid: false },
      { x: 1810, y: 264, w: 230, solid: false },

      // Bridge over rapids x=2060..2480
      { x: 2480, y: 446, w: 680, solid: true },
      { x: 2560, y: 350, w: 180, solid: false },
      { x: 2780, y: 270, w: 220, solid: false },
      { x: 3020, y: 354, w: 190, solid: false },

      // Boss canyon terrace
      { x: 3240, y: 446, w: 960, solid: true },
      { x: 3420, y: 352, w: 190, solid: false },
      { x: 3650, y: 276, w: 180, solid: false },
      { x: 3680, y: 366, w: 170, solid: false },
    ],
    bridges: [
      { x: 2060, y: 446, segments: 5, segW: 84 },
    ],
    capsules: [
      { triggerX: 220, y: 118, kind: 'F' },
      { triggerX: 880, y: 112, kind: 'S' },
      { triggerX: 1640, y: 126, kind: 'B' },
      { triggerX: 2360, y: 114, kind: 'L' },
      { triggerX: 3060, y: 120, kind: 'R' },
    ],
    spawns: [
      { x: 420, y: 446, type: 'runner' },
      { x: 540, y: 276, type: 'sniper' },
      { x: 830, y: 410, type: 'turret' },
      { x: 1080, y: 334, type: 'sniper' },
      { x: 1180, y: 446, type: 'heavy' },
      { x: 1320, y: 266, type: 'sniper' },
      { x: 1460, y: 180, type: 'drone' },
      { x: 1640, y: 446, type: 'runner' },
      { x: 1700, y: 344, type: 'turret' },
      { x: 1920, y: 264, type: 'sniper' },
      { x: 2250, y: 170, type: 'drone' },
      { x: 2580, y: 446, type: 'runner' },
      { x: 2640, y: 350, type: 'sniper' },
      { x: 2880, y: 270, type: 'turret' },
      { x: 2950, y: 446, type: 'heavy' },
      { x: 3110, y: 354, type: 'sniper' },
      { x: 3180, y: 180, type: 'drone' },
    ],
    boss: {
      kind: 'hydro_sentinel',
      name: 'HYDRO SENTINEL',
      x: 4040,
      y: 245,
      maxHp: 105,
      turrets: [
        { ox: -72, oy: -42, hp: 26, maxHp: 26 },
        { ox: -72, oy: 74, hp: 26, maxHp: 26 },
      ],
    },
  },

  // ======================== STAGE 3: ORBITAL REACTOR ========================
  {
    id: 3,
    code: 'STAGE 03',
    name: 'Orbital Reactor',
    subtitle: 'Infiltrate the alien-mech citadel and destroy the Leviathan Core',
    length: 4400,
    bossTriggerX: 3560,
    theme: {
      skyTop: '#070614',
      skyMid: '#18102e',
      skyBottom: '#2d1436',
      mountainFar: '#140c28',
      mountainNear: '#23133b',
      groundTop: '#a855f7',
      groundBody: '#171126',
      groundAccent: '#f472b6',
      platformFill: '#2a1e44',
      platformTrim: '#67e8f9',
      hazardColor: '#be123c',
      hazardHighlight: '#fda4af',
      accent: '#67e8f9',
      ambient: 'reactor',
    },
    platforms: [
      { x: 0, y: 446, w: 920, solid: true },
      { x: 240, y: 348, w: 220, solid: false },
      { x: 520, y: 266, w: 240, solid: false },

      // Energy conduit bridge x=920..1340
      { x: 1340, y: 446, w: 860, solid: true },
      { x: 1460, y: 352, w: 200, solid: false },
      { x: 1700, y: 268, w: 260, solid: false },
      { x: 1960, y: 356, w: 210, solid: false },

      // Floating reactor platforms
      { x: 2260, y: 394, w: 180, solid: false },
      { x: 2490, y: 320, w: 200, solid: false },
      { x: 2720, y: 446, w: 720, solid: true },
      { x: 2820, y: 344, w: 220, solid: false },
      { x: 3080, y: 266, w: 220, solid: false },

      // Final Leviathan Chamber
      { x: 3440, y: 446, w: 980, solid: true },
      { x: 3620, y: 354, w: 200, solid: false },
      { x: 3840, y: 272, w: 190, solid: false },
      { x: 3860, y: 368, w: 180, solid: false },
    ],
    bridges: [
      { x: 920, y: 446, segments: 5, segW: 84 },
    ],
    capsules: [
      { triggerX: 200, y: 118, kind: 'S' },
      { triggerX: 980, y: 110, kind: 'B' },
      { triggerX: 1620, y: 122, kind: 'L' },
      { triggerX: 2380, y: 116, kind: 'R' },
      { triggerX: 3140, y: 112, kind: 'S' },
    ],
    spawns: [
      { x: 460, y: 446, type: 'heavy' },
      { x: 620, y: 266, type: 'sniper' },
      { x: 760, y: 190, type: 'drone' },
      { x: 840, y: 446, type: 'turret' },
      { x: 1160, y: 180, type: 'drone' },
      { x: 1460, y: 446, type: 'runner' },
      { x: 1550, y: 352, type: 'turret' },
      { x: 1810, y: 268, type: 'sniper' },
      { x: 1880, y: 446, type: 'heavy' },
      { x: 2060, y: 356, type: 'turret' },
      { x: 2340, y: 170, type: 'drone' },
      { x: 2580, y: 320, type: 'sniper' },
      { x: 2820, y: 446, type: 'heavy' },
      { x: 2920, y: 344, type: 'turret' },
      { x: 3180, y: 266, type: 'sniper' },
      { x: 3280, y: 175, type: 'drone' },
      { x: 3340, y: 446, type: 'heavy' },
    ],
    boss: {
      kind: 'crimson_leviathan',
      name: 'CRIMSON LEVIATHAN CORE',
      x: 4230,
      y: 238,
      maxHp: 145,
      turrets: [
        { ox: -84, oy: -58, hp: 32, maxHp: 32 },
        { ox: -84, oy: 82, hp: 32, maxHp: 32 },
      ],
    },
  },
];
