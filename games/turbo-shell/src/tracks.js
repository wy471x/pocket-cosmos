/**
 * Turbo Shell — 3 Cosmic Snail Racing Sectors & Deterministic Track Curve Generator
 *
 * Track parameterization:
 *   s ∈ [0, length] is forward distance in meters.
 *   getTrackPoint(sector, s) returns smooth 3D centerline (x, y, z = -s) so the
 *   highway curves gracefully left/right and swoops up/down through outer space.
 */

export const TRACK_HALF_WIDTH = 4.9;

export const SECTORS = [
  {
    id: 'starlight',
    code: 'SECTOR 01',
    name: 'Starlight Express',
    subtitle: 'Weave across the sapphire spaceway, hit turbo chevrons & blast Space Beetles!',
    length: 1650,
    baseSpeed: 46,
    boostSpeed: 74,
    padSpeed: 92,
    curveA: 14,
    curveFreqA: 0.0085,
    curveB: 7,
    curveFreqB: 0.019,
    hillAmp: 4.5,
    hillFreq: 0.011,
    theme: {
      skyTop: '#060c24',
      skyMid: '#0f2354',
      skyBottom: '#1c4278',
      fog: '#0d1e48',
      roadMain: '#1b2b52',
      roadStripe: '#38bdf8',
      railColor: '#22d3ee',
      planetColor: '#f59e0b',
      ringColor: '#fde047',
    },
    seed: 101,
    gapCount: 3,
    bugCount: 22,
    mineCount: 18,
    padCount: 15,
    mailCount: 44,
    pickupCount: 10,
  },
  {
    id: 'crimson',
    code: 'SECTOR 02',
    name: 'Crimson Asteroid Belt',
    subtitle: 'Carve blazing S-bends, leap space chasms & shatter asteroid mines with Rockets!',
    length: 2050,
    baseSpeed: 54,
    boostSpeed: 84,
    padSpeed: 104,
    curveA: 18,
    curveFreqA: 0.0105,
    curveB: 9,
    curveFreqB: 0.023,
    hillAmp: 6.0,
    hillFreq: 0.013,
    theme: {
      skyTop: '#1d0718',
      skyMid: '#4c102e',
      skyBottom: '#8c2824',
      fog: '#3b0e24',
      roadMain: '#38192f',
      roadStripe: '#fb923c',
      railColor: '#f43f5e',
      planetColor: '#fb7185',
      ringColor: '#fdba74',
    },
    seed: 207,
    gapCount: 5,
    bugCount: 30,
    mineCount: 26,
    padCount: 18,
    mailCount: 54,
    pickupCount: 13,
  },
  {
    id: 'hypernova',
    code: 'SECTOR 03',
    name: 'Hypernova Citadel',
    subtitle: 'Mach-speed galactic sprint through plasma drones, mines & mega jump chasms!',
    length: 2450,
    baseSpeed: 62,
    boostSpeed: 94,
    padSpeed: 116,
    curveA: 21,
    curveFreqA: 0.012,
    curveB: 10,
    curveFreqB: 0.026,
    hillAmp: 7.2,
    hillFreq: 0.0145,
    theme: {
      skyTop: '#090624',
      skyMid: '#24145c',
      skyBottom: '#0e4f6e',
      fog: '#1c104a',
      roadMain: '#1e1b4b',
      roadStripe: '#e879f9',
      railColor: '#34d399',
      planetColor: '#38bdf8',
      ringColor: '#c084fc',
    },
    seed: 319,
    gapCount: 7,
    bugCount: 38,
    mineCount: 34,
    padCount: 22,
    mailCount: 64,
    pickupCount: 15,
  },
];

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function getTrackPoint(sector, s) {
  const safeS = Math.max(0, s);
  // Smooth ramp-in over the first 60m so starting runway is straight and inviting
  const ramp = Math.min(1, safeS / 70);
  const x = ramp * (Math.sin(safeS * sector.curveFreqA) * sector.curveA + Math.sin(safeS * sector.curveFreqB) * sector.curveB);
  const y = ramp * (Math.sin(safeS * sector.hillFreq) * sector.hillAmp);
  const z = -safeS;
  return { x, y, z };
}

export function getTrackSlopeX(sector, s) {
  const a = getTrackPoint(sector, Math.max(0, s - 1));
  const b = getTrackPoint(sector, s + 1);
  return (b.x - a.x) / 2;
}

export function generateSectorEntities(sector) {
  const rng = makeRng(sector.seed);
  const gaps = [];
  const boostPads = [];
  const mails = [];
  const bugs = [];
  const mines = [];
  const pickups = [];

  // 1. Place space gaps evenly along the middle 75% of the track (each preceded by a warning ramp / boost pad!)
  const gapSpan = (sector.length - 360) / Math.max(1, sector.gapCount);
  for (let i = 0; i < sector.gapCount; i += 1) {
    const startS = Math.round(240 + i * gapSpan + rng() * 50);
    const gapLen = 14 + (i % 2) * 3;
    gaps.push({ startS, endS: startS + gapLen });
    // Guaranteed boost pad right before every chasm so jumps are exhilarating and fair!
    boostPads.push({ s: startS - 12, laneX: 0 });
  }

  const inGap = (s, margin = 12) => gaps.some((g) => s >= g.startS - margin && s <= g.endS + margin);

  // 2. Boost Pads
  for (let i = 0; i < sector.padCount; i += 1) {
    const s = 55 + ((sector.length - 160) * i) / sector.padCount + rng() * 25;
    if (inGap(s, 14)) continue;
    const laneX = (Math.floor(rng() * 3) - 1) * 2.5;
    boostPads.push({ s, laneX });
  }

  // 3. Mail Parcel Chains (3-in-a-row ribbons guiding the racing line!)
  for (let i = 0; i < Math.floor(sector.mailCount / 3); i += 1) {
    const baseS = 45 + ((sector.length - 140) * i) / Math.floor(sector.mailCount / 3) + rng() * 18;
    const laneX = (Math.floor(rng() * 3) - 1) * 2.7;
    for (let k = 0; k < 3; k += 1) {
      const s = baseS + k * 7;
      if (s < sector.length - 50 && !inGap(s, 3)) {
        mails.push({ s, laneX, collected: false });
      }
    }
  }

  // 4. Weapon / Shield / Heart Pickups
  const pickupKinds = ['rocket', 'shield', 'plasma', 'heart'];
  for (let i = 0; i < sector.pickupCount; i += 1) {
    const s = 90 + ((sector.length - 200) * i) / sector.pickupCount + rng() * 20;
    if (inGap(s, 10)) continue;
    const laneX = (Math.floor(rng() * 3) - 1) * 2.6;
    const kind = i === 0 ? 'plasma' : i === 1 ? 'shield' : pickupKinds[i % pickupKinds.length];
    pickups.push({ s, laneX, kind, collected: false });
  }

  // 5. Space Beetles (shootable / jumpable enemies weaving on the highway!)
  for (let i = 0; i < sector.bugCount; i += 1) {
    const s = 85 + ((sector.length - 180) * i) / sector.bugCount + rng() * 24;
    if (inGap(s, 12)) continue;
    const baseLane = (rng() - 0.5) * 5.6;
    bugs.push({
      s,
      baseLane,
      laneX: baseLane,
      weaveAmp: 1.1 + rng() * 1.4,
      weaveSpeed: 1.4 + rng() * 1.6,
      phase: rng() * Math.PI * 2,
      hp: sector.id === 'hypernova' && i % 3 === 0 ? 2 : 1,
      alive: true,
    });
  }

  // 6. Meteorite / Plasma Mines (dodge, jump over, or blast with Rockets!)
  for (let i = 0; i < sector.mineCount; i += 1) {
    const s = 110 + ((sector.length - 190) * i) / sector.mineCount + rng() * 24;
    if (inGap(s, 14)) continue;
    const laneX = (Math.floor(rng() * 3) - 1) * 2.8 + (rng() - 0.5) * 0.5;
    mines.push({ s, laneX, alive: true });
  }

  return { gaps, boostPads, mails, bugs, mines, pickups };
}
