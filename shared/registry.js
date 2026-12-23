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
  {
    id: 'citadel-dawn',
    title: 'Citadel Dawn',
    tagline: 'Warcraft-Inspired Fantasy Real-Time Strategy',
    description:
      'Harvest gold and lumber, build barracks and towers under live Fog of War, level your Solar Commander Hero on creep camps, and crush the Crimson Clan AI.',
    path: './games/citadel-dawn/',
    cover: './games/citadel-dawn/assets/cover.png',
    genre: 'Fantasy RTS · vs AI',
    chapters: 3,
    saveKey: 'citadel_dawn_save_v1',
    metricType: 'rts',
    cloudSync: true,
    featured: false,
    status: 'live',
    accent: '#facc15',
  },
  {
    id: 'skycap-dash',
    title: 'Skycap Dash',
    tagline: 'First-Person Mario-Inspired 3D Platformer',
    description:
      'Leap through three vibrant 3D courses in first person: head-bonk ? blocks for Coins, Super Mushroom, Fire Blossom, and Star Power, chain enemy stomps, and grab the castle Flagpole.',
    path: './games/skycap-dash/',
    cover: './games/skycap-dash/assets/cover.png',
    genre: 'First-Person 3D Platformer',
    chapters: 3,
    saveKey: 'skycap_dash_save_v1',
    metricType: 'platformer',
    cloudSync: true,
    featured: false,
    status: 'live',
    accent: '#ef4444',
  },
  {
    id: 'turbo-shell',
    title: 'Turbo Shell',
    tagline: 'Snail Mail-Inspired 3D Space-Track Racer & Blaster',
    description:
      'Pilot a twin-jet cyber snail across three curving cosmic highways: hit neon boost pads, leap asteroid chasms, collect galactic mail parcels, and blast Space Beetles with Plasma and Rockets.',
    path: './games/turbo-shell/',
    cover: './games/turbo-shell/assets/cover.png',
    genre: '3D Space Snail Racer',
    chapters: 3,
    saveKey: 'turbo_shell_save_v1',
    metricType: 'racer',
    cloudSync: true,
    featured: false,
    status: 'live',
    accent: '#38bdf8',
  },
  {
    id: 'beacon-run',
    title: 'Beacon Run',
    tagline: 'Ancient Great Wall 3D Endless Runner',
    description:
      'Sprint across the sunset Great Wall carrying the Jade Imperial Scroll: whip 90-degree Watchtower corners, leap wall breaches & braziers, slide under crimson beams, and outrun Bronze Beasts.',
    path: './games/beacon-run/',
    cover: './games/beacon-run/assets/cover.png',
    genre: 'Great Wall 3D Runner',
    chapters: 1,
    saveKey: 'beacon_run_save_v1',
    metricType: 'runner',
    cloudSync: true,
    featured: false,
    status: 'live',
    accent: '#f59e0b',
  },
];
