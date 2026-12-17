/**
 * Pocket Cosmos — Central Game Registry
 *
 * To add a new game to the repository:
 * 1. Place its standalone web build inside ./games/<slug>/ (with index.html)
 * 2. Append one entry below. The Pocket Cosmos Hub renders it automatically.
 */

export const GAMES = [
  {
    id: 'mirage-cloister',
    title: 'Mirage Cloister',
    tagline: 'Orthographic 3D Optical Illusion Puzzle',
    description:
      'Reshape orthographic perception across twelve handcrafted monuments with four-way L-rotors, sliding lifts, twin seals, paired portals, and global speedrun leaderboards.',
    path: './games/mirage-cloister/',
    cover: './games/mirage-cloister/assets/cover.png',
    genre: '3D Isometric Puzzle',
    chapters: 12,
    saveKey: 'mirage_cloister_save_v2',
    metricType: 'chapters',
    cloudSync: true,
    featured: true,
    status: 'live',
    accent: '#67e8f9',
  },
  {
    id: 'iron-vanguard',
    title: 'Iron Vanguard',
    tagline: 'Contra-Inspired 8-Way Run-and-Gun Action',
    description:
      'Sprint across demolition bridges, crack flying supply pods for Spread, Machine, Laser, Flame, and Barrier power-ups, and conquer three multi-phase fortress bosses.',
    path: './games/iron-vanguard/',
    cover: './games/iron-vanguard/assets/cover.png',
    genre: 'Run-and-Gun Shooter',
    chapters: 3,
    saveKey: 'iron_vanguard_save_v1',
    metricType: 'score',
    cloudSync: true,
    featured: false,
    status: 'live',
    accent: '#fb7185',
  },
];
