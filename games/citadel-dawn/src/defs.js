/**
 * Citadel Dawn — Fantasy RTS Unit, Building, Hero Skill & Map Definitions
 */

export const MAP_W = 2200;
export const MAP_H = 1520;
export const FOG_CELL = 40;
export const FOG_COLS = Math.ceil(MAP_W / FOG_CELL);
export const FOG_ROWS = Math.ceil(MAP_H / FOG_CELL);

export const FACTIONS = {
  PLAYER: 'player',
  AI: 'ai',
  NEUTRAL: 'neutral',
};

export const DIFFICULTIES = {
  recruit: { id: 'recruit', label: 'Recruit', aiIncomeMult: 0.8, aiWaveSec: 52, aiStartGold: 220 },
  veteran: { id: 'veteran', label: 'Veteran', aiIncomeMult: 1.05, aiWaveSec: 38, aiStartGold: 300 },
  warlord: { id: 'warlord', label: 'Warlord', aiIncomeMult: 1.35, aiWaveSec: 28, aiStartGold: 420 },
};

export const UNIT_DEFS = {
  peasant: {
    type: 'peasant',
    name: 'Peasant',
    role: 'Worker · Harvests Gold & Lumber, Builds',
    costGold: 60,
    costLumber: 0,
    food: 1,
    trainTime: 4.5,
    hp: 90,
    damage: 6,
    armor: 0,
    range: 26,
    attackCd: 1.2,
    speed: 108,
    radius: 12,
    vision: 230,
    isWorker: true,
    hotkey: 'P',
    color: '#93c5fd',
  },
  footman: {
    type: 'footman',
    name: 'Footman',
    role: 'Armored Melee Infantry',
    costGold: 95,
    costLumber: 0,
    food: 2,
    trainTime: 5.5,
    hp: 210,
    damage: 16,
    armor: 3,
    range: 30,
    attackCd: 1.0,
    speed: 118,
    radius: 14,
    vision: 250,
    hotkey: 'F',
    color: '#38bdf8',
  },
  archer: {
    type: 'archer',
    name: 'Ranger',
    role: 'Long-Range Precision Bow',
    costGold: 110,
    costLumber: 25,
    food: 2,
    trainTime: 6.0,
    hp: 135,
    damage: 18,
    armor: 1,
    range: 195,
    attackCd: 1.05,
    speed: 124,
    radius: 13,
    vision: 300,
    ranged: true,
    projColor: '#fde047',
    hotkey: 'A',
    color: '#34d399',
  },
  knight: {
    type: 'knight',
    name: 'Sun Knight',
    role: 'Heavy Shock Cavalry',
    costGold: 175,
    costLumber: 45,
    food: 3,
    trainTime: 8.0,
    hp: 360,
    damage: 28,
    armor: 5,
    range: 34,
    attackCd: 0.95,
    speed: 152,
    radius: 17,
    vision: 270,
    hotkey: 'K',
    color: '#facc15',
  },
  hero: {
    type: 'hero',
    name: 'Solar Commander',
    role: 'Hero · Levels 1–5 · Storm Bolt / Holy Nova / War Banner',
    costGold: 150,
    costLumber: 0,
    food: 0,
    trainTime: 6.5,
    hp: 460,
    maxMana: 180,
    manaRegen: 6.5,
    damage: 32,
    armor: 5,
    range: 36,
    attackCd: 0.9,
    speed: 142,
    radius: 18,
    vision: 340,
    isHero: true,
    hotkey: 'H',
    color: '#67e8f9',
  },
  // Neutral Creep Archetypes
  wolf: {
    type: 'wolf',
    name: 'Shadow Wolf',
    role: 'Neutral Creep',
    hp: 165,
    damage: 14,
    armor: 1,
    range: 28,
    attackCd: 1.0,
    speed: 122,
    radius: 13,
    vision: 200,
    xpReward: 55,
    goldReward: 25,
    color: '#fb923c',
  },
  golem: {
    type: 'golem',
    name: 'Rune Golem',
    role: 'Elite Neutral Guardian',
    hp: 390,
    damage: 26,
    armor: 4,
    range: 34,
    attackCd: 1.25,
    speed: 88,
    radius: 20,
    vision: 210,
    xpReward: 125,
    goldReward: 65,
    color: '#f97316',
  },
};

export const BUILDING_DEFS = {
  keep: {
    type: 'keep',
    name: 'Citadel Keep',
    role: 'Main Stronghold · Drop-off Point · +12 Food',
    costGold: 320,
    costLumber: 140,
    hp: 1500,
    armor: 6,
    w: 92,
    h: 92,
    vision: 380,
    foodProvide: 12,
    isDropoff: true,
    trains: ['peasant'],
  },
  farm: {
    type: 'farm',
    name: 'Solar Farm',
    role: 'Supplies +6 Food Capacity',
    costGold: 55,
    costLumber: 20,
    hp: 340,
    armor: 2,
    w: 54,
    h: 54,
    vision: 210,
    foodProvide: 6,
    hotkey: 'F',
    trains: [],
  },
  barracks: {
    type: 'barracks',
    name: 'Barracks',
    role: 'Trains Footmen, Rangers & Sun Knights',
    costGold: 120,
    costLumber: 40,
    hp: 780,
    armor: 4,
    w: 80,
    h: 72,
    vision: 260,
    hotkey: 'B',
    trains: ['footman', 'archer', 'knight'],
  },
  tower: {
    type: 'tower',
    name: 'Guard Tower',
    role: 'Automated Defensive Cannon',
    costGold: 95,
    costLumber: 35,
    hp: 520,
    armor: 5,
    w: 50,
    h: 50,
    vision: 330,
    damage: 22,
    range: 245,
    attackCd: 1.0,
    hotkey: 'T',
    trains: [],
  },
  altar: {
    type: 'altar',
    name: 'Altar of Light',
    role: 'Summons or Revives Solar Commander Hero',
    costGold: 135,
    costLumber: 45,
    hp: 640,
    armor: 4,
    w: 72,
    h: 72,
    vision: 260,
    hotkey: 'A',
    trains: ['hero'],
  },
};

export const HERO_SKILLS = {
  Q: {
    key: 'Q',
    name: 'Storm Bolt',
    desc: 'Hurls a lightning hammer (95+ dmg & 1.8s stun)',
    mana: 45,
    cooldown: 7.0,
    range: 270,
    targetType: 'enemy',
  },
  W: {
    key: 'W',
    name: 'Holy Nova',
    desc: 'AoE pulse: heals nearby allies & burns nearby foes',
    mana: 55,
    cooldown: 9.0,
    radius: 175,
    targetType: 'instant',
  },
  E: {
    key: 'E',
    name: 'War Banner',
    desc: 'Inspires nearby allies (+35% attack & speed for 8s)',
    mana: 50,
    cooldown: 14.0,
    radius: 210,
    targetType: 'instant',
  },
};

export const LEVEL_XP = [0, 100, 240, 440, 720];

export function createMapLayout() {
  const goldMines = [
    { id: 'mine_p_main', x: 165, y: 1210, gold: 4500, radius: 34 },
    { id: 'mine_p_exp', x: 520, y: 540, gold: 3200, radius: 32 },
    { id: 'mine_mid', x: 1100, y: 760, gold: 4200, radius: 34 },
    { id: 'mine_ai_exp', x: 1680, y: 980, gold: 3200, radius: 32 },
    { id: 'mine_ai_main', x: 2035, y: 310, gold: 4500, radius: 34 },
  ];

  // Deterministic pine tree clusters
  const trees = [];
  const clusters = [
    // Player base lumber belt
    { cx: 120, cy: 1410, cols: 7, rows: 2 },
    { cx: 520, cy: 1380, cols: 6, rows: 2 },
    // Mid-field tactical ridges
    { cx: 780, cy: 1020, cols: 5, rows: 2 },
    { cx: 1360, cy: 480, cols: 5, rows: 2 },
    { cx: 280, cy: 360, cols: 5, rows: 2 },
    { cx: 1780, cy: 1220, cols: 5, rows: 2 },
    // AI base lumber belt
    { cx: 1620, cy: 110, cols: 6, rows: 2 },
    { cx: 1960, cy: 115, cols: 5, rows: 2 },
  ];

  let tid = 1;
  for (const cl of clusters) {
    for (let r = 0; r < cl.rows; r += 1) {
      for (let c = 0; c < cl.cols; c += 1) {
        const jx = ((tid * 17) % 13) - 6;
        const jy = ((tid * 29) % 13) - 6;
        trees.push({
          id: `t_${tid}`,
          x: cl.cx + c * 38 + jx,
          y: cl.cy + r * 36 + jy,
          lumber: 140,
          maxLumber: 140,
          radius: 15,
        });
        tid += 1;
      }
    }
  }

  // Neutral Creep Camps guarding expansion mines & center
  const creepCamps = [
    {
      id: 'camp_nw',
      x: 560,
      y: 620,
      units: [
        { type: 'wolf', ox: -28, oy: 12 },
        { type: 'wolf', ox: 26, oy: 18 },
        { type: 'golem', ox: 0, oy: -18 },
      ],
    },
    {
      id: 'camp_mid',
      x: 1100,
      y: 830,
      units: [
        { type: 'wolf', ox: -36, oy: 16 },
        { type: 'wolf', ox: 36, oy: 16 },
        { type: 'golem', ox: 0, oy: -20 },
      ],
    },
    {
      id: 'camp_se',
      x: 1620,
      y: 920,
      units: [
        { type: 'wolf', ox: -26, oy: 14 },
        { type: 'golem', ox: 18, oy: -12 },
      ],
    },
  ];

  return { goldMines, trees, creepCamps };
}
