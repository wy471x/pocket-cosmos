/**
 * Mirage Cloister — 12-Chapter Isometric Optical Illusion Puzzle Engine
 *
 * Orthographic (+1, +1, +1) projection math:
 *   Projected 2D coordinates: px = x - y, pz = z - y
 *   Seamless Escher optical illusion seam between tiles A and B (different y):
 *     |pxB - pxA| + |pzB - pzA| === 1
 *     AND Golden Occlusion Rule: (dy > 0 && dpx + dpz === 1) || (dy < 0 && dpx + dpz === -1)
 *
 * Mechanics across 12 escalating chapters:
 *   - Straight & 4-way asymmetric L-shaped rotating bridges (pilgrim rides along)
 *   - Vertical (Y) & horizontal (X/Z) sliding monoliths (pilgrim rides along)
 *   - Single & dual-seal floor pressure switches (revealBy / revealByAll)
 *   - Paired arched portal doorways (doorPair)
 *   - Single, double, and triple-tier (y=0 -> y=2 -> y=4 -> y=6) optical illusion bridges
 */

export const CONFIG = {
  walkSpeedTilesPerSec: 3.2,
  mechanismLerpSpeed: 9.5,
  dragSensitivityPx: 54,
  illusionSeamGlowIntensity: 1.0,
  ambientParticleCount: 48,
  chapterTransitionDelayMs: 1450,
};

export function rotateLocalOffset(lx, ly, lz, axis, step) {
  const s = ((step % 4) + 4) % 4;
  if (axis === 'y') {
    if (s === 0) return [lx, ly, lz];
    if (s === 1) return [lz, ly, -lx];
    if (s === 2) return [-lx, ly, -lz];
    return [-lz, ly, lx];
  }
  return [lx, ly, lz];
}

export function isTileRevealed(tile, switches) {
  if (tile.revealBy && !switches[tile.revealBy]) return false;
  if (Array.isArray(tile.revealByAll) && tile.revealByAll.some((id) => !switches[id])) return false;
  return true;
}

export const CHAPTERS = [
  // ======================== ACT I: FIRST GEOMETRY (I - III) ========================
  {
    id: 'ch1-rose-cloister',
    index: 0,
    roman: 'I',
    difficulty: 1,
    title: 'Rose Cloister',
    subtitle: 'Rotate the stone bridge and ascend to the sanctum',
    hint: 'Click or drag the gold wheel to rotate the bridge · Tap tiles to guide the Pilgrim',
    palette: {
      skyTop: '#6b5375', skyMid: '#c98891', skyBottom: '#f5d4c8',
      stoneTop: '#faf0e4', stoneSideA: '#df887d', stoneSideB: '#b55e5d',
      accent: '#f5c273', mechTop: '#fce6cc', mechSideA: '#e89d6b', mechSideB: '#c2744e',
      water: '#4f7c87', ambientLight: '#fff3ea', sunLight: '#fff8eb', hemiSky: '#ffe0d4', hemiGround: '#59425c',
    },
    cameraZoom: 0.94,
    cameraTarget: [1.9, 0.5, -0.7],
    startTileId: 'c1_s0',
    goalTileId: 'c1_g',
    tiles: [
      { id: 'c1_s0', x: 0, y: 0, z: 3, kind: 'start', pillar: true },
      { id: 'c1_s1', x: 0, y: 0, z: 2, kind: 'normal' },
      { id: 'c1_s2', x: 0, y: 0, z: 1, kind: 'normal', arch: 'z' },
      { id: 'c1_u0', x: 0, y: 0, z: -3, kind: 'normal', pillar: true },
      { id: 'c1_u1', x: 1, y: 0, z: -3, kind: 'normal' },
      { id: 'c1_st', x: 2, y: 0, z: -3, kind: 'stair', stairDir: [1, 0] },
      { id: 'c1_u2', x: 3, y: 1, z: -3, kind: 'normal', pillar: true },
      { id: 'c1_u3', x: 4, y: 1, z: -3, kind: 'normal', arch: 'x' },
      { id: 'c1_g', x: 5, y: 1, z: -3, kind: 'goal', pillar: true },
    ],
    mechanisms: [
      {
        id: 'c1_r1', label: 'Rotate Bridge', type: 'rotator', axis: 'y',
        pivot: [0, 0, -1], initialStep: 1, wheelOffset: [0, -0.76, 0], handleColor: '#f5c273',
        tiles: [{ id: 'c1_r1_a', lx: 0, ly: 0, lz: -1 }, { id: 'c1_r1_c', lx: 0, ly: 0, lz: 0 }, { id: 'c1_r1_b', lx: 0, ly: 0, lz: 1 }],
      },
    ],
    decor: [
      { kind: 'spire', x: 5, y: 1, z: -4, h: 3.4 },
      { kind: 'spire', x: -1, y: 0, z: -3, h: 2.8 },
      { kind: 'column', x: 0, y: -2.1, z: -1, h: 2.2 },
      { kind: 'obelisk', x: -2.6, y: -1.6, z: 2.4, h: 2.9 },
    ],
  },
  {
    id: 'ch2-cerulean-pavilion',
    index: 1,
    roman: 'II',
    difficulty: 1,
    title: 'Azure Pavilion',
    subtitle: 'Raise the stone pillar to awaken the hidden stairs',
    hint: 'Drag or click the slider to lift the pillar · Step on the glowing seal to reveal the bridge',
    palette: {
      skyTop: '#294e61', skyMid: '#5da0a3', skyBottom: '#d0ede6',
      stoneTop: '#f2faf6', stoneSideA: '#6eb8ab', stoneSideB: '#427f80',
      accent: '#f5c66e', mechTop: '#f8ead2', mechSideA: '#e5a368', mechSideB: '#ba774a',
      water: '#2b5d6c', ambientLight: '#eefcf9', sunLight: '#fffbe8', hemiSky: '#cff2ec', hemiGround: '#244552',
    },
    cameraZoom: 0.98,
    cameraTarget: [0.8, 0.7, 0.2],
    startTileId: 'c2_s0',
    goalTileId: 'c2_g',
    tiles: [
      { id: 'c2_s0', x: -2, y: 0, z: 2, kind: 'start', pillar: true },
      { id: 'c2_s1', x: -1, y: 0, z: 2, kind: 'normal' },
      { id: 'c2_s2', x: 0, y: 0, z: 2, kind: 'normal', arch: 'x' },
      { id: 'c2_t0', x: 2, y: 2, z: 2, kind: 'normal', pillar: true },
      { id: 'c2_t1', x: 2, y: 2, z: 1, kind: 'normal' },
      { id: 'c2_sw', x: 2, y: 2, z: 0, kind: 'switch', switchId: 'c2_sw1', pillar: true },
      { id: 'c2_b0', x: 1, y: 0, z: 1, kind: 'normal', revealBy: 'c2_sw1' },
      { id: 'c2_b1', x: 1, y: 0, z: 0, kind: 'normal', revealBy: 'c2_sw1' },
      { id: 'c2_b2', x: 1, y: 0, z: -1, kind: 'normal', revealBy: 'c2_sw1' },
      { id: 'c2_e0', x: 2, y: 0, z: -1, kind: 'normal', pillar: true },
      { id: 'c2_e1', x: 3, y: 0, z: -1, kind: 'normal', arch: 'z' },
      { id: 'c2_g', x: 3, y: 0, z: -2, kind: 'goal', pillar: true },
    ],
    mechanisms: [
      {
        id: 'c2_sl1', label: 'Lift Pillar', type: 'slider', axis: 'y',
        minStep: 0, maxStep: 2, initialStep: 2, handleColor: '#e5a368',
        tiles: [{ id: 'c2_sl1_a', x: 1, y: 0, z: 2 }],
      },
    ],
    decor: [
      { kind: 'spire', x: 2, y: 2, z: -1, h: 2.2 },
      { kind: 'spire', x: 3, y: 0, z: -3, h: 3.6 },
      { kind: 'obelisk', x: -3, y: -1.5, z: 0, h: 3.2 },
    ],
  },
  {
    id: 'ch3-penrose-arch',
    index: 2,
    roman: 'III',
    difficulty: 2,
    title: 'Illusion Arch',
    subtitle: 'Where perspectives align, chasms become pathways',
    hint: 'Stand on the rotating arch and turn it until its span visually aligns with the upper tower',
    palette: {
      skyTop: '#4c3b68', skyMid: '#ab6a92', skyBottom: '#f5c290',
      stoneTop: '#fcf2e6', stoneSideA: '#de9c62', stoneSideB: '#a6685b',
      accent: '#ffe082', mechTop: '#f6e4f2', mechSideA: '#ab84ba', mechSideB: '#815e96',
      water: '#483a63', ambientLight: '#fff2e8', sunLight: '#ffefd1', hemiSky: '#f7c9a6', hemiGround: '#45345e',
    },
    cameraZoom: 0.96,
    cameraTarget: [0.8, 0.7, -0.4],
    startTileId: 'c3_s0',
    goalTileId: 'c3_g',
    tiles: [
      { id: 'c3_s0', x: -2, y: 0, z: -2, kind: 'start', pillar: true },
      { id: 'c3_s1', x: -1, y: 0, z: -2, kind: 'normal' },
      { id: 'c3_s2', x: 0, y: 0, z: -2, kind: 'normal', arch: 'z' },
      { id: 'c3_u0', x: 4, y: 2, z: 2, kind: 'normal', pillar: true },
      { id: 'c3_u1', x: 4, y: 2, z: 1, kind: 'normal', arch: 'z' },
      { id: 'c3_g', x: 4, y: 2, z: 0, kind: 'goal', pillar: true },
    ],
    mechanisms: [
      {
        id: 'c3_r1', label: 'Rotate Arch', type: 'rotator', axis: 'y',
        pivot: [0, 0, 0], initialStep: 1, wheelOffset: [0, -0.76, 0], handleColor: '#f5c273',
        tiles: [{ id: 'c3_r1_a', lx: 0, ly: 0, lz: -1 }, { id: 'c3_r1_c', lx: 0, ly: 0, lz: 0 }, { id: 'c3_r1_b', lx: 0, ly: 0, lz: 1 }],
      },
    ],
    decor: [
      { kind: 'spire', x: 4, y: 2, z: -1, h: 2.8 },
      { kind: 'spire', x: -3, y: 0, z: -2, h: 3.0 },
      { kind: 'column', x: 0, y: -2.1, z: 0, h: 2.2 },
      { kind: 'obelisk', x: 2.2, y: -1.4, z: -2.5, h: 3.2 },
    ],
  },

  // ======================== ACT II: SHIFTED PERSPECTIVES (IV - VI) ========================
  {
    id: 'ch4-twin-wheels',
    index: 3,
    roman: 'IV',
    difficulty: 2,
    title: 'Mirror Wheels',
    subtitle: 'Awaken the sky terrace, then cross by illusion',
    hint: 'Ride the rotor to the right seal to raise the cloud steps, then realign the illusion and lift the left pillar',
    palette: {
      skyTop: '#2b2d52', skyMid: '#6f5f8f', skyBottom: '#dba9b5',
      stoneTop: '#f5f1fc', stoneSideA: '#928ac0', stoneSideB: '#5c5887',
      accent: '#f7b674', mechTop: '#fcead8', mechSideA: '#e89a68', mechSideB: '#b56c4e',
      water: '#292d52', ambientLight: '#efeaff', sunLight: '#ffe9d6', hemiSky: '#d9bff0', hemiGround: '#272545',
    },
    cameraZoom: 0.86,
    cameraTarget: [-0.8, 0.65, 0.85],
    startTileId: 'c4_s0',
    goalTileId: 'c4_g',
    tiles: [
      { id: 'c4_s0', x: -3, y: 0, z: -2, kind: 'start', pillar: true },
      { id: 'c4_s1', x: -2, y: 0, z: -2, kind: 'normal' },
      { id: 'c4_s2', x: -1, y: 0, z: -2, kind: 'normal', arch: 'z' },
      { id: 'c4_e0', x: 1, y: 0, z: 0, kind: 'normal' },
      { id: 'c4_e1', x: 2, y: 0, z: 0, kind: 'normal', pillar: true },
      { id: 'c4_sw', x: 2, y: 0, z: -1, kind: 'switch', switchId: 'c4_sw1', pillar: true },
      { id: 'c4_rev', x: 1, y: 2, z: 4, kind: 'normal', revealBy: 'c4_sw1', pillar: true },
      { id: 'c4_u0', x: -1, y: 2, z: 4, kind: 'normal', arch: 'x', pillar: true },
      { id: 'c4_g', x: -2, y: 2, z: 4, kind: 'goal', pillar: true },
    ],
    mechanisms: [
      {
        id: 'c4_r1', label: 'Rotate Bridge', type: 'rotator', axis: 'y',
        pivot: [-1, 0, 0], initialStep: 1, wheelOffset: [0, -0.76, 0], handleColor: '#f7b674',
        tiles: [{ id: 'c4_r1_a', lx: 0, ly: 0, lz: -1 }, { id: 'c4_r1_c', lx: 0, ly: 0, lz: 0 }, { id: 'c4_r1_b', lx: 0, ly: 0, lz: 1 }],
      },
      {
        id: 'c4_sl1', label: 'Left Lift', type: 'slider', axis: 'y',
        minStep: 0, maxStep: 2, initialStep: 0, handleColor: '#f7b674',
        tiles: [{ id: 'c4_sl1_a', x: 0, y: 0, z: 4 }],
      },
    ],
    decor: [
      { kind: 'spire', x: 2, y: 0, z: -2, h: 3.1 },
      { kind: 'spire', x: -3, y: 2, z: 4, h: 2.6 },
      { kind: 'column', x: -1, y: -2.1, z: 0, h: 2.2 },
      { kind: 'obelisk', x: 3.4, y: -1.4, z: 2.2, h: 2.9 },
    ],
  },
  {
    id: 'ch5-celestial-sanctum',
    index: 4,
    roman: 'V',
    difficulty: 3,
    title: 'Starlight Sanctum',
    subtitle: 'Cross twin impossible bridges to reach the astral crest',
    hint: 'Cross two optical illusions: ascend to the mid-tier seal via the rotor, then slide the floating bridge to the summit',
    palette: {
      skyTop: '#171d3a', skyMid: '#434178', skyBottom: '#a67091',
      stoneTop: '#faf6ef', stoneSideA: '#7280b5', stoneSideB: '#445082',
      accent: '#f7cb80', mechTop: '#fff0d9', mechSideA: '#e8a278', mechSideB: '#b06d50',
      water: '#1d2448', ambientLight: '#edf0ff', sunLight: '#fff1d9', hemiSky: '#cbbdf5', hemiGround: '#1e2445',
    },
    cameraZoom: 0.84,
    cameraTarget: [0.2, 1.35, 1.15],
    startTileId: 'c5_s0',
    goalTileId: 'c5_g',
    tiles: [
      { id: 'c5_s0', x: -3, y: 0, z: -2, kind: 'start', pillar: true },
      { id: 'c5_s1', x: -2, y: 0, z: -2, kind: 'normal', arch: 'z' },
      { id: 'c5_m0', x: 2, y: 2, z: 2, kind: 'normal', pillar: true },
      { id: 'c5_m1', x: 3, y: 2, z: 2, kind: 'normal' },
      { id: 'c5_sw', x: 3, y: 2, z: 1, kind: 'switch', switchId: 'c5_sw1', pillar: true },
      { id: 'c5_m2', x: 2, y: 2, z: 3, kind: 'normal', arch: 'z' },
      { id: 'c5_rev', x: 3, y: 4, z: 7, kind: 'normal', revealBy: 'c5_sw1', pillar: true },
      { id: 'c5_t0', x: 2, y: 4, z: 7, kind: 'normal', arch: 'x' },
      { id: 'c5_g', x: 1, y: 4, z: 7, kind: 'goal', pillar: true },
    ],
    mechanisms: [
      {
        id: 'c5_r1', label: 'Lower Rotor', type: 'rotator', axis: 'y',
        pivot: [-2, 0, 0], initialStep: 1, wheelOffset: [0, -0.76, 0], handleColor: '#f7cb80',
        tiles: [{ id: 'c5_r1_a', lx: 0, ly: 0, lz: -1 }, { id: 'c5_r1_c', lx: 0, ly: 0, lz: 0 }, { id: 'c5_r1_b', lx: 0, ly: 0, lz: 1 }],
      },
      {
        id: 'c5_sl1', label: 'Mid-Tier Slide', type: 'slider', axis: 'x',
        minStep: 0, maxStep: 2, initialStep: 2, handleColor: '#f7cb80',
        tiles: [{ id: 'c5_sl1_a', x: 1, y: 2, z: 4 }, { id: 'c5_sl1_b', x: 2, y: 2, z: 4 }],
      },
    ],
    decor: [
      { kind: 'spire', x: 3, y: 2, z: 0, h: 3.4 },
      { kind: 'spire', x: 0, y: 4, z: 7, h: 2.8 },
      { kind: 'spire', x: -4, y: 0, z: -2, h: 3.1 },
      { kind: 'column', x: -2, y: -2.1, z: 0, h: 2.2 },
      { kind: 'obelisk', x: -3.8, y: -1.0, z: 2.4, h: 3.4 },
    ],
  },
  {
    id: 'ch6-elbow-viaduct',
    index: 5,
    roman: 'VI',
    difficulty: 3,
    title: 'Refracted Span',
    subtitle: 'An asymmetric L-bridge weaving four-way optical links',
    hint: 'The long arm connects high ledges across angles: turn right to press the seal, then pivot south toward the sanctum',
    palette: {
      skyTop: '#5c3b4d', skyMid: '#b56e65', skyBottom: '#f4cca6',
      stoneTop: '#fcf4e8', stoneSideA: '#d48266', stoneSideB: '#995047',
      accent: '#ffd87a', mechTop: '#faead7', mechSideA: '#c98e5b', mechSideB: '#8f5d3e',
      water: '#4f3a47', ambientLight: '#fff3e8', sunLight: '#ffefd9', hemiSky: '#f7cfb0', hemiGround: '#4a2f3d',
    },
    cameraZoom: 0.84,
    cameraTarget: [0.4, 0.7, 0.5],
    startTileId: 'c6_s0',
    goalTileId: 'c6_g',
    tiles: [
      { id: 'c6_s0', x: -1, y: 0, z: -3, kind: 'start', pillar: true },
      { id: 'c6_s1', x: 0, y: 0, z: -3, kind: 'normal', arch: 'z' },
      // East Switch Island (y=2, px=3,pz=0 -> kisses L-rotator long arm (2,0,0) at step=3!)
      { id: 'c6_e0', x: 5, y: 2, z: 2, kind: 'normal', pillar: true },
      { id: 'c6_sw', x: 5, y: 2, z: 1, kind: 'switch', switchId: 'c6_sw1', pillar: true },
      // South Sanctum (y=2, px=0,pz=3 -> kisses L-rotator long arm (0,0,2) at step=2!)
      { id: 'c6_rev', x: 2, y: 2, z: 5, kind: 'normal', revealBy: 'c6_sw1', pillar: true },
      { id: 'c6_u0', x: 1, y: 2, z: 5, kind: 'normal', arch: 'x' },
      { id: 'c6_g', x: 0, y: 2, z: 5, kind: 'goal', pillar: true },
    ],
    mechanisms: [
      {
        id: 'c6_r1', label: 'L-Shaped Bridge', type: 'rotator', axis: 'y',
        pivot: [0, 0, 0], initialStep: 2, wheelOffset: [0, -0.76, 0], handleColor: '#ffd87a',
        tiles: [
          { id: 'c6_r1_c', lx: 0, ly: 0, lz: 0 },
          { id: 'c6_r1_a', lx: 0, ly: 0, lz: -1 },
          { id: 'c6_r1_b', lx: 0, ly: 0, lz: -2 },
          { id: 'c6_r1_s', lx: 1, ly: 0, lz: 0 },
        ],
      },
    ],
    decor: [
      { kind: 'spire', x: 5, y: 2, z: 0, h: 3.1 },
      { kind: 'spire', x: -1, y: 2, z: 5, h: 2.6 },
      { kind: 'spire', x: -2, y: 0, z: -3, h: 2.9 },
      { kind: 'column', x: 0, y: -2.1, z: 0, h: 2.2 },
    ],
  },

  // ======================== ACT III: PORTAL ECHOES (VII - IX) ========================
  {
    id: 'ch7-threshold-echo',
    index: 6,
    roman: 'VII',
    difficulty: 3,
    title: 'Portal Echo',
    subtitle: 'Step through glowing arches to traverse isolated isles',
    hint: 'Ride the lift into the upper portal to trigger the eastern seal, then return and lower the pillar to cross the illusion',
    palette: {
      skyTop: '#1f4a4d', skyMid: '#4f8f84', skyBottom: '#cfe8d5',
      stoneTop: '#f5faf5', stoneSideA: '#6ab097', stoneSideB: '#3c7568',
      accent: '#f5cc70', mechTop: '#faf0db', mechSideA: '#dfa166', mechSideB: '#a86e43',
      water: '#1e4a52', ambientLight: '#effcf6', sunLight: '#fffbe6', hemiSky: '#ccebd8', hemiGround: '#1a3c40',
    },
    cameraZoom: 0.86,
    cameraTarget: [0.4, 0.7, 0.3],
    startTileId: 'c7_s0',
    goalTileId: 'c7_g',
    tiles: [
      { id: 'c7_s0', x: -3, y: 0, z: -1, kind: 'start', pillar: true },
      { id: 'c7_s1', x: -2, y: 0, z: -1, kind: 'normal' },
      // Upper portal ledge (y=2, reached by lifting c7_sl1 to step=2)
      { id: 'c7_p0', x: 0, y: 2, z: -1, kind: 'normal', pillar: true },
      { id: 'c7_da', x: 1, y: 2, z: -1, kind: 'door', doorPair: 'd1', pillar: true },
      // Isolated East Switch Island (y=0, reached via Portal Door B)
      { id: 'c7_db', x: 2, y: 0, z: -1, kind: 'door', doorPair: 'd1', pillar: true },
      { id: 'c7_e1', x: 3, y: 0, z: -1, kind: 'normal' },
      { id: 'c7_sw', x: 3, y: 0, z: 0, kind: 'switch', switchId: 'c7_sw1', pillar: true },
      // Floating Sanctum (y=2, revealed landing (2,2,1)[px=0,pz=-1] kisses slider (-1,0,-1)[px=-1,pz=-1] at step=0!)
      { id: 'c7_rev', x: 2, y: 2, z: 1, kind: 'normal', revealBy: 'c7_sw1', pillar: true },
      { id: 'c7_u0', x: 2, y: 2, z: 2, kind: 'normal', arch: 'z' },
      { id: 'c7_u1', x: 2, y: 2, z: 3, kind: 'normal', pillar: true },
      { id: 'c7_g', x: 1, y: 2, z: 3, kind: 'goal', pillar: true },
    ],
    mechanisms: [
      {
        id: 'c7_sl1', label: 'Lift Pillar', type: 'slider', axis: 'y',
        minStep: 0, maxStep: 2, initialStep: 2, handleColor: '#f5cc70',
        tiles: [{ id: 'c7_sl1_a', x: -1, y: 0, z: -1 }],
      },
    ],
    decor: [
      { kind: 'spire', x: 3, y: 0, z: -2, h: 3.3 },
      { kind: 'spire', x: -4, y: 0, z: -1, h: 2.9 },
      { kind: 'obelisk', x: -3.2, y: -1.4, z: 2.5, h: 3.0 },
    ],
  },
  {
    id: 'ch8-twin-astrolabe',
    index: 7,
    roman: 'VIII',
    difficulty: 4,
    title: 'Twin Astrolabe',
    subtitle: 'Two-tier rotating bridges ascending step by step',
    hint: 'Ascend to the mid deck on the lower rotor, then turn the upper rotor right for the seal before aligning the summit',
    palette: {
      skyTop: '#33264d', skyMid: '#7d547c', skyBottom: '#e3a8b4',
      stoneTop: '#faf4f8', stoneSideA: '#a67b9e', stoneSideB: '#6b496b',
      accent: '#f7c873', mechTop: '#fcecd9', mechSideA: '#e0936e', mechSideB: '#a6604b',
      water: '#2e2245', ambientLight: '#f7eeff', sunLight: '#fff0e0', hemiSky: '#e8c5db', hemiGround: '#2c1f40',
    },
    cameraZoom: 0.76,
    cameraTarget: [-0.2, 1.35, 1.6],
    startTileId: 'c8_s0',
    goalTileId: 'c8_g',
    tiles: [
      // Tier 1 (y=0)
      { id: 'c8_s0', x: -4, y: 0, z: -2, kind: 'start', pillar: true },
      { id: 'c8_s1', x: -3, y: 0, z: -2, kind: 'normal', arch: 'z' },
      // Tier 2 (y=2, Illusion #1 from R1 (-2,0,0)[px=-2,pz=0] -> (1,2,2)[px=-1,pz=0])
      { id: 'c8_m0', x: 1, y: 2, z: 2, kind: 'normal', pillar: true },
      { id: 'c8_m1', x: 2, y: 2, z: 2, kind: 'normal', arch: 'z' },
      // Tier 2 Switch Island (y=2, East of R2 at step=1)
      { id: 'c8_e0', x: 4, y: 2, z: 4, kind: 'normal', pillar: true },
      { id: 'c8_sw', x: 4, y: 2, z: 3, kind: 'switch', switchId: 'c8_sw1', pillar: true },
      // Tier 3 (y=4, Illusion #2 from R2 (2,2,5)[px=0,pz=3] -> (4,4,8)[px=0,pz=4])
      { id: 'c8_rev', x: 4, y: 4, z: 8, kind: 'normal', revealBy: 'c8_sw1', pillar: true },
      { id: 'c8_u0', x: 3, y: 4, z: 8, kind: 'normal', arch: 'x' },
      { id: 'c8_g', x: 2, y: 4, z: 8, kind: 'goal', pillar: true },
    ],
    mechanisms: [
      {
        id: 'c8_r1', label: 'Lower Astrolabe', type: 'rotator', axis: 'y',
        pivot: [-3, 0, 0], initialStep: 1, wheelOffset: [0, -0.76, 0], handleColor: '#f7c873',
        tiles: [{ id: 'c8_r1_a', lx: 0, ly: 0, lz: -1 }, { id: 'c8_r1_c', lx: 0, ly: 0, lz: 0 }, { id: 'c8_r1_b', lx: 0, ly: 0, lz: 1 }],
      },
      {
        id: 'c8_r2', label: 'Upper Astrolabe', type: 'rotator', axis: 'y',
        pivot: [2, 2, 4], initialStep: 1, wheelOffset: [0, -0.76, 0], handleColor: '#f7c873',
        tiles: [{ id: 'c8_r2_a', lx: 0, ly: 0, lz: -1 }, { id: 'c8_r2_c', lx: 0, ly: 0, lz: 0 }, { id: 'c8_r2_b', lx: 0, ly: 0, lz: 1 }],
      },
    ],
    decor: [
      { kind: 'spire', x: -5, y: 0, z: -2, h: 3.1 },
      { kind: 'spire', x: 4, y: 2, z: 2, h: 2.9 },
      { kind: 'spire', x: 1, y: 4, z: 8, h: 2.5 },
      { kind: 'column', x: -3, y: -2.1, z: 0, h: 2.2 },
    ],
  },
  {
    id: 'ch9-cascade-mirrors',
    index: 8,
    roman: 'IX',
    difficulty: 4,
    title: 'Mirrored Labyrinth',
    subtitle: 'Portals, dual sliders, and double celestial stairs',
    hint: 'Ride the lift through the portal to the eastern seal, then slide the horizontal bridge left to cross two optical stairs',
    palette: {
      skyTop: '#243b55', skyMid: '#567c99', skyBottom: '#d9d3cc',
      stoneTop: '#f5f6f7', stoneSideA: '#7a9bb5', stoneSideB: '#4b6882',
      accent: '#f5be72', mechTop: '#fcf0de', mechSideA: '#de9d6a', mechSideB: '#a86b48',
      water: '#22384f', ambientLight: '#f0f5fa', sunLight: '#fff7e8', hemiSky: '#d4e2f0', hemiGround: '#203347',
    },
    cameraZoom: 0.78,
    cameraTarget: [-0.7, 1.3, 1.3],
    startTileId: 'c9_s0',
    goalTileId: 'c9_g',
    tiles: [
      { id: 'c9_s0', x: -3, y: 0, z: -2, kind: 'start', pillar: true },
      { id: 'c9_s1', x: -2, y: 0, z: -2, kind: 'normal' },
      // Upper portal terrace (y=2)
      { id: 'c9_p0', x: 0, y: 2, z: -2, kind: 'normal', pillar: true },
      { id: 'c9_da', x: 1, y: 2, z: -2, kind: 'door', doorPair: 'd1', pillar: true },
      // East Switch Island (y=0)
      { id: 'c9_db', x: 1, y: 0, z: -1, kind: 'door', doorPair: 'd1', pillar: true },
      { id: 'c9_e1', x: 2, y: 0, z: -1, kind: 'normal' },
      { id: 'c9_sw', x: 2, y: 0, z: 0, kind: 'switch', switchId: 'c9_sw1', pillar: true },
      // Tier 2 (y=2, Illusion #1 from sl2 (-1,0,1)[px=-1,pz=1] at step=0 -> (1,2,4)[px=-1,pz=2])
      { id: 'c9_rev', x: 1, y: 2, z: 4, kind: 'normal', revealBy: 'c9_sw1', pillar: true },
      { id: 'c9_m1', x: 0, y: 2, z: 4, kind: 'normal', arch: 'x' },
      { id: 'c9_m2', x: -1, y: 2, z: 4, kind: 'normal', pillar: true },
      // Tier 3 (y=4, Illusion #2 from (-1,2,4)[px=-3,pz=2] -> (1,4,7)[px=-3,pz=3])
      { id: 'c9_t0', x: 1, y: 4, z: 7, kind: 'normal', pillar: true },
      { id: 'c9_t1', x: 0, y: 4, z: 7, kind: 'normal', arch: 'x' },
      { id: 'c9_g', x: -1, y: 4, z: 7, kind: 'goal', pillar: true },
    ],
    mechanisms: [
      {
        id: 'c9_sl1', label: 'Left Lift', type: 'slider', axis: 'y',
        minStep: 0, maxStep: 2, initialStep: 2, handleColor: '#f5be72',
        tiles: [{ id: 'c9_sl1_a', x: -1, y: 0, z: -2 }],
      },
      {
        id: 'c9_sl2', label: 'Slide Bridge', type: 'slider', axis: 'x',
        minStep: 0, maxStep: 2, initialStep: 2, handleColor: '#f5be72',
        tiles: [{ id: 'c9_sl2_a', x: -1, y: 0, z: 1 }, { id: 'c9_sl2_b', x: 0, y: 0, z: 1 }],
      },
    ],
    decor: [
      { kind: 'spire', x: 2, y: 0, z: -2, h: 3.1 },
      { kind: 'spire', x: -4, y: 0, z: -2, h: 2.9 },
      { kind: 'spire', x: -2, y: 4, z: 7, h: 2.4 },
    ],
  },

  // ======================== ACT IV: CELESTIAL FINALE (X - XII) ========================
  {
    id: 'ch10-dual-seals',
    index: 9,
    roman: 'X',
    difficulty: 4,
    title: 'Twin-Seal Altar',
    subtitle: 'Illuminate both eastern and western seals to summon the bridge',
    hint: 'Turn the L-bridge west for the first seal, cross east by illusion and raise the pillar for the second, then pivot south',
    palette: {
      skyTop: '#3d1c33', skyMid: '#8a465c', skyBottom: '#e8b69e',
      stoneTop: '#fcf3ec', stoneSideA: '#c46c74', stoneSideB: '#853d4b',
      accent: '#f7cf79', mechTop: '#fae8d4', mechSideA: '#d99362', mechSideB: '#9e5d40',
      water: '#36192e', ambientLight: '#fff0eb', sunLight: '#ffeed9', hemiSky: '#f2c4b8', hemiGround: '#33162a',
    },
    cameraZoom: 0.74,
    cameraTarget: [0.6, 0.85, 0.7],
    startTileId: 'c10_s0',
    goalTileId: 'c10_g',
    tiles: [
      { id: 'c10_s0', x: -1, y: 0, z: -3, kind: 'start', pillar: true },
      { id: 'c10_s1', x: 0, y: 0, z: -3, kind: 'normal', arch: 'z' },
      // West Seal 1 (y=0, flat from L-rotator step=1 (-2,0,0))
      { id: 'c10_w0', x: -3, y: 0, z: 0, kind: 'normal', pillar: true },
      { id: 'c10_sw1', x: -3, y: 0, z: -1, kind: 'switch', switchId: 'c10_s1', pillar: true },
      // East Seal 2 (y=2, Illusion #1 from L-rotator step=3 (2,0,0) -> (5,2,2) + Vertical Slider)
      { id: 'c10_e0', x: 5, y: 2, z: 2, kind: 'normal', revealBy: 'c10_s1', pillar: true },
      { id: 'c10_sw2', x: 7, y: 2, z: 2, kind: 'switch', switchId: 'c10_s2', pillar: true },
      // South Grand Sanctum (y=2, requires BOTH seals, Illusion #2 from L-rotator step=2 (0,0,2) -> (2,2,5))
      { id: 'c10_rev', x: 2, y: 2, z: 5, kind: 'normal', revealByAll: ['c10_s1', 'c10_s2'], pillar: true },
      { id: 'c10_u0', x: 1, y: 2, z: 5, kind: 'normal', arch: 'x' },
      { id: 'c10_g', x: 0, y: 2, z: 5, kind: 'goal', pillar: true },
    ],
    mechanisms: [
      {
        id: 'c10_r1', label: 'Center L-Bridge', type: 'rotator', axis: 'y',
        pivot: [0, 0, 0], initialStep: 2, wheelOffset: [0, -0.76, 0], handleColor: '#f7cf79',
        tiles: [
          { id: 'c10_r1_c', lx: 0, ly: 0, lz: 0 },
          { id: 'c10_r1_a', lx: 0, ly: 0, lz: -1 },
          { id: 'c10_r1_b', lx: 0, ly: 0, lz: -2 },
          { id: 'c10_r1_s', lx: 1, ly: 0, lz: 0 },
        ],
      },
      {
        id: 'c10_sl1', label: 'East Lift', type: 'slider', axis: 'y',
        minStep: 0, maxStep: 2, initialStep: 0, handleColor: '#f7cf79',
        tiles: [{ id: 'c10_sl1_a', x: 6, y: 0, z: 2 }],
      },
    ],
    decor: [
      { kind: 'spire', x: -3, y: 0, z: -2, h: 3.0 },
      { kind: 'spire', x: 7, y: 2, z: 1, h: 2.8 },
      { kind: 'spire', x: -1, y: 2, z: 5, h: 2.5 },
      { kind: 'column', x: 0, y: -2.1, z: 0, h: 2.2 },
    ],
  },
  {
    id: 'ch11-inverted-spire',
    index: 10,
    roman: 'XI',
    difficulty: 5,
    title: 'Inverted Spire',
    subtitle: 'Three mechanisms and portals woven across shifting space',
    hint: 'Use the west portal and lift for the first seal, cross the east illusion for the second, then slide the south bridge to the sanctum',
    palette: {
      skyTop: '#142642', skyMid: '#2e597a', skyBottom: '#9ec5bd',
      stoneTop: '#f2f7f7', stoneSideA: '#5c8ca6', stoneSideB: '#335773',
      accent: '#f7cf7c', mechTop: '#fcf0dc', mechSideA: '#de9d68', mechSideB: '#9e6242',
      water: '#12243d', ambientLight: '#ebf5fa', sunLight: '#fff5e0', hemiSky: '#bde0e0', hemiGround: '#102036',
    },
    cameraZoom: 0.72,
    cameraTarget: [-0.2, 0.85, 0.9],
    startTileId: 'c11_s0',
    goalTileId: 'c11_g',
    tiles: [
      { id: 'c11_s0', x: -1, y: 0, z: -3, kind: 'start', pillar: true },
      { id: 'c11_s1', x: 0, y: 0, z: -3, kind: 'normal', arch: 'z' },
      // West Portal Door A (y=0, reached from L-rotator step=1)
      { id: 'c11_da', x: -3, y: 0, z: 0, kind: 'door', doorPair: 'd1', pillar: true },
      // Isolated Northwest Sky Tower (y=2, Door B + Vertical Slider + Switch 1)
      { id: 'c11_db', x: -2, y: 2, z: -2, kind: 'door', doorPair: 'd1', pillar: true },
      { id: 'c11_sw1', x: -4, y: 2, z: -2, kind: 'switch', switchId: 'c11_s1', pillar: true },
      // East Wing (y=2, Illusion #1 from L-rotator step=3 (2,0,0) -> (5,2,2), Switch 2)
      { id: 'c11_e0', x: 5, y: 2, z: 2, kind: 'normal', revealBy: 'c11_s1', pillar: true },
      { id: 'c11_sw2', x: 6, y: 2, z: 2, kind: 'switch', switchId: 'c11_s2', pillar: true },
      // South Sanctum (y=2, Illusion #2 from L-rotator step=2 (0,0,2) -> (2,2,5) + Z-Slider c11_sl2)
      { id: 'c11_rev', x: 2, y: 2, z: 5, kind: 'normal', revealBy: 'c11_s2', pillar: true },
      { id: 'c11_u0', x: 0, y: 2, z: 5, kind: 'normal', arch: 'x', pillar: true },
      { id: 'c11_g', x: -1, y: 2, z: 5, kind: 'goal', pillar: true },
    ],
    mechanisms: [
      {
        id: 'c11_r1', label: 'Center L-Bridge', type: 'rotator', axis: 'y',
        pivot: [0, 0, 0], initialStep: 2, wheelOffset: [0, -0.76, 0], handleColor: '#f7cf7c',
        tiles: [
          { id: 'c11_r1_c', lx: 0, ly: 0, lz: 0 },
          { id: 'c11_r1_a', lx: 0, ly: 0, lz: -1 },
          { id: 'c11_r1_b', lx: 0, ly: 0, lz: -2 },
          { id: 'c11_r1_s', lx: 1, ly: 0, lz: 0 },
        ],
      },
      {
        id: 'c11_sl1', label: 'NW Lift', type: 'slider', axis: 'y',
        minStep: 0, maxStep: 2, initialStep: 0, handleColor: '#f7cf7c',
        tiles: [{ id: 'c11_sl1_a', x: -3, y: 0, z: -2 }],
      },
      {
        id: 'c11_sl2', label: 'South Slide', type: 'slider', axis: 'z',
        minStep: 0, maxStep: 2, initialStep: 2, handleColor: '#f7cf7c',
        tiles: [{ id: 'c11_sl2_a', x: 1, y: 2, z: 5 }],
      },
    ],
    decor: [
      { kind: 'spire', x: -5, y: 2, z: -2, h: 2.6 },
      { kind: 'spire', x: 6, y: 2, z: 1, h: 2.8 },
      { kind: 'spire', x: -2, y: 2, z: 5, h: 2.4 },
      { kind: 'column', x: 0, y: -2.1, z: 0, h: 2.2 },
    ],
  },
  {
    id: 'ch12-eternal-monument',
    index: 11,
    roman: 'XII',
    difficulty: 5,
    title: 'Eternal Monument',
    subtitle: 'Three-tier celestial illusions crowning the impossible tower',
    hint: 'Ascend three optical tiers: press the first seal and portal to the second, then turn the mid rotor and lift to the summit',
    palette: {
      skyTop: '#121530', skyMid: '#3c366b', skyBottom: '#c28ca3',
      stoneTop: '#fcf9f2', stoneSideA: '#7a83ba', stoneSideB: '#464d80',
      accent: '#ffe08a', mechTop: '#fff3df', mechSideA: '#eba875', mechSideB: '#b06d4d',
      water: '#151938', ambientLight: '#f2f3ff', sunLight: '#fff5e0', hemiSky: '#d9ccf7', hemiGround: '#161a3b',
    },
    cameraZoom: 0.66,
    cameraTarget: [0.4, 2.0, 2.3],
    startTileId: 'c12_s0',
    goalTileId: 'c12_g',
    tiles: [
      // Tier 1 (y=0)
      { id: 'c12_s0', x: -4, y: 0, z: -2, kind: 'start', pillar: true },
      { id: 'c12_s1', x: -3, y: 0, z: -2, kind: 'normal', arch: 'z' },
      // Tier 2 (y=2, Illusion #1 from R1 (-2,0,0) -> (1,2,2))
      { id: 'c12_m0', x: 1, y: 2, z: 2, kind: 'normal', pillar: true },
      { id: 'c12_m1', x: 2, y: 2, z: 2, kind: 'normal' },
      { id: 'c12_sw1', x: 2, y: 2, z: 1, kind: 'switch', switchId: 'c12_s1', pillar: true },
      // Tier 2 East Portal Wing (revealed by Switch 1, reached via R2 step=1)
      { id: 'c12_e0', x: 4, y: 2, z: 4, kind: 'normal', revealBy: 'c12_s1', pillar: true },
      { id: 'c12_da', x: 5, y: 2, z: 4, kind: 'door', doorPair: 'd1', revealBy: 'c12_s1', pillar: true },
      // High Isolated Seal Spire (y=4, Portal Door B -> Switch 2)
      { id: 'c12_db', x: 7, y: 4, z: 3, kind: 'door', doorPair: 'd1', pillar: true },
      { id: 'c12_sw2', x: 8, y: 4, z: 3, kind: 'switch', switchId: 'c12_s2', pillar: true },
      // Tier 3 (y=4, Illusion #2 from R2 (2,2,5) at step=0 -> (4,4,8), revealed by Switch 2)
      { id: 'c12_rev', x: 4, y: 4, z: 8, kind: 'normal', revealBy: 'c12_s2', pillar: true },
      // Tier 4 — Celestial Crown at y=6! (Illusion #3 from sl1 at step=2 (3,4,8)[px=-1,pz=4] -> (5,6,11)[px=-1,pz=5])
      { id: 'c12_c0', x: 5, y: 6, z: 11, kind: 'normal', pillar: true },
      { id: 'c12_c1', x: 4, y: 6, z: 11, kind: 'normal', arch: 'x' },
      { id: 'c12_g', x: 3, y: 6, z: 11, kind: 'goal', pillar: true },
    ],
    mechanisms: [
      {
        id: 'c12_r1', label: 'Lower Rotor', type: 'rotator', axis: 'y',
        pivot: [-3, 0, 0], initialStep: 1, wheelOffset: [0, -0.76, 0], handleColor: '#ffe08a',
        tiles: [{ id: 'c12_r1_a', lx: 0, ly: 0, lz: -1 }, { id: 'c12_r1_c', lx: 0, ly: 0, lz: 0 }, { id: 'c12_r1_b', lx: 0, ly: 0, lz: 1 }],
      },
      {
        id: 'c12_r2', label: 'Mid Rotor', type: 'rotator', axis: 'y',
        pivot: [2, 2, 4], initialStep: 1, wheelOffset: [0, -0.76, 0], handleColor: '#ffe08a',
        tiles: [{ id: 'c12_r2_a', lx: 0, ly: 0, lz: -1 }, { id: 'c12_r2_c', lx: 0, ly: 0, lz: 0 }, { id: 'c12_r2_b', lx: 0, ly: 0, lz: 1 }],
      },
      {
        id: 'c12_sl1', label: 'Cloud Lift', type: 'slider', axis: 'y',
        minStep: 0, maxStep: 2, initialStep: 0, handleColor: '#ffe08a',
        tiles: [{ id: 'c12_sl1_a', x: 3, y: 2, z: 8 }],
      },
    ],
    decor: [
      { kind: 'spire', x: -5, y: 0, z: -2, h: 3.1 },
      { kind: 'spire', x: 8, y: 4, z: 2, h: 2.6 },
      { kind: 'spire', x: 2, y: 6, z: 11, h: 2.5 },
      { kind: 'column', x: -3, y: -2.1, z: 0, h: 2.2 },
    ],
  },
];

export function createChapterState(chapter) {
  const mechSteps = {};
  for (const m of chapter.mechanisms) {
    mechSteps[m.id] = m.initialStep;
  }
  return {
    chapterId: chapter.id,
    chapterIndex: chapter.index,
    playerTileId: chapter.startTileId,
    mechSteps,
    switches: {},
    moves: 0,
    mechUses: 0,
    illusionCrossings: 0,
    completed: false,
  };
}

export function getActiveTiles(chapter, state) {
  const result = [];
  for (const t of chapter.tiles) {
    if (!isTileRevealed(t, state.switches)) continue;
    result.push({
      id: t.id,
      x: t.x,
      y: t.y,
      z: t.z,
      kind: t.kind || 'normal',
      stairDir: t.stairDir || null,
      switchId: t.switchId || null,
      doorPair: t.doorPair || null,
      mechId: null,
      px: t.x - t.y,
      pz: t.z - t.y,
    });
  }
  for (const m of chapter.mechanisms) {
    const step = state.mechSteps[m.id] ?? m.initialStep;
    if (m.type === 'rotator') {
      const [px0, py0, pz0] = m.pivot;
      for (const mt of m.tiles) {
        const [rx, ry, rz] = rotateLocalOffset(mt.lx, mt.ly, mt.lz, m.axis, step);
        const x = px0 + rx;
        const y = py0 + ry;
        const z = pz0 + rz;
        result.push({
          id: mt.id,
          x,
          y,
          z,
          kind: 'mech',
          stairDir: null,
          switchId: null,
          doorPair: null,
          mechId: m.id,
          px: x - y,
          pz: z - y,
        });
      }
    } else if (m.type === 'slider') {
      const dx = m.axis === 'x' ? step : 0;
      const dy = m.axis === 'y' ? step : 0;
      const dz = m.axis === 'z' ? step : 0;
      for (const mt of m.tiles) {
        const x = mt.x + dx;
        const y = mt.y + dy;
        const z = mt.z + dz;
        result.push({
          id: mt.id,
          x,
          y,
          z,
          kind: 'mech',
          stairDir: null,
          switchId: null,
          doorPair: null,
          mechId: m.id,
          px: x - y,
          pz: z - y,
        });
      }
    }
  }
  return result;
}

export function evaluateEdge(a, b) {
  // 0. Paired portal doorways connect instantaneously across towers
  if (a.doorPair && b.doorPair && a.doorPair === b.doorPair) {
    return { type: 'portal' };
  }

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const horiz = Math.abs(dx) + Math.abs(dz);

  // 1. Standard flat 3D neighbor
  if (dy === 0 && horiz === 1) {
    return { type: 'flat' };
  }

  // 2. Explicit stair transition
  if (Math.abs(dy) === 1 && horiz === 1) {
    if (a.kind === 'stair' && a.stairDir && dy === 1 && dx === a.stairDir[0] && dz === a.stairDir[1]) {
      return { type: 'stair' };
    }
    if (b.kind === 'stair' && b.stairDir && dy === -1 && -dx === b.stairDir[0] && -dz === b.stairDir[1]) {
      return { type: 'stair' };
    }
    return null;
  }

  // 3. True orthographic optical illusion seam
  if (dy !== 0 && a.kind !== 'stair' && b.kind !== 'stair') {
    const dpx = b.px - a.px;
    const dpz = b.pz - a.pz;
    if (Math.abs(dpx) + Math.abs(dpz) === 1) {
      const validOcclusion = (dy > 0 && dpx + dpz === 1) || (dy < 0 && dpx + dpz === -1);
      if (validOcclusion) {
        return {
          type: 'illusion',
          illusionShift: [dy, dy, dy],
        };
      }
    }
  }

  return null;
}

export function buildGraph(chapter, state) {
  const tiles = getActiveTiles(chapter, state);
  const byId = new Map();
  const adj = new Map();
  for (const t of tiles) {
    byId.set(t.id, t);
    adj.set(t.id, []);
  }
  const illusionSeams = [];
  for (let i = 0; i < tiles.length; i += 1) {
    for (let j = i + 1; j < tiles.length; j += 1) {
      const a = tiles[i];
      const b = tiles[j];
      const edge = evaluateEdge(a, b);
      if (!edge) continue;
      adj.get(a.id).push({ to: b.id, ...edge });
      const revEdge =
        edge.type === 'illusion'
          ? { type: 'illusion', illusionShift: [-edge.illusionShift[0], -edge.illusionShift[1], -edge.illusionShift[2]] }
          : { type: edge.type };
      adj.get(b.id).push({ to: a.id, ...revEdge });
      if (edge.type === 'illusion') {
        illusionSeams.push({ a, b });
      }
    }
  }
  return { tiles, byId, adj, illusionSeams };
}

export function findPath(chapter, state, fromId, toId) {
  if (fromId === toId) return [{ tileId: fromId, edgeType: 'start' }];
  const { adj } = buildGraph(chapter, state);
  if (!adj.has(fromId) || !adj.has(toId)) return null;

  const queue = [fromId];
  const prev = new Map();
  prev.set(fromId, null);

  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur === toId) break;
    for (const next of adj.get(cur) || []) {
      if (!prev.has(next.to)) {
        prev.set(next.to, { from: cur, edgeType: next.type });
        queue.push(next.to);
      }
    }
  }

  if (!prev.has(toId)) return null;
  const path = [];
  let cur = toId;
  while (cur !== null) {
    const info = prev.get(cur);
    path.push({ tileId: cur, edgeType: info ? info.edgeType : 'start' });
    cur = info ? info.from : null;
  }
  path.reverse();
  return path;
}

export function setMechanismStep(chapter, state, mechId, targetStep) {
  const mech = chapter.mechanisms.find((m) => m.id === mechId);
  if (!mech) return { changed: false, state, newIllusionCount: 0 };

  let normalized;
  if (mech.type === 'rotator') {
    normalized = ((Math.round(targetStep) % 4) + 4) % 4;
  } else {
    normalized = Math.max(mech.minStep, Math.min(mech.maxStep, Math.round(targetStep)));
  }

  if (state.mechSteps[mechId] === normalized) {
    return { changed: false, state, newIllusionCount: buildGraph(chapter, state).illusionSeams.length };
  }

  const prevSeams = buildGraph(chapter, state).illusionSeams.length;
  const nextState = {
    ...state,
    mechSteps: { ...state.mechSteps, [mechId]: normalized },
    mechUses: state.mechUses + 1,
  };
  const nextSeams = buildGraph(chapter, nextState).illusionSeams.length;
  return {
    changed: true,
    state: nextState,
    formedIllusion: nextSeams > prevSeams,
    newIllusionCount: nextSeams,
  };
}

export function arriveAtTile(chapter, state, tileId, edgeType = 'flat') {
  const { byId } = buildGraph(chapter, state);
  const tile = byId.get(tileId);
  if (!tile) return { state, switchTriggered: null, completed: false };

  let switchTriggered = null;
  const switches = { ...state.switches };
  if (tile.switchId && !switches[tile.switchId]) {
    switches[tile.switchId] = true;
    switchTriggered = tile.switchId;
  }

  const completed = state.completed || tileId === chapter.goalTileId;
  const nextState = {
    ...state,
    playerTileId: tileId,
    switches,
    moves: state.moves + 1,
    illusionCrossings: state.illusionCrossings + (edgeType === 'illusion' ? 1 : 0),
    completed,
  };
  return { state: nextState, switchTriggered, completed };
}

export function solveChapter(chapter, options = {}) {
  const frozenMechId = options.freezeMechId || null;
  const initial = createChapterState(chapter);
  const directPath = findPath(chapter, initial, initial.playerTileId, chapter.goalTileId);
  const triviallySolvable = Boolean(directPath);

  const keyOf = (st) =>
    `${st.playerTileId}|${chapter.mechanisms.map((m) => st.mechSteps[m.id]).join(',')}|${Object.keys(st.switches)
      .sort()
      .join(',')}`;

  const queue = [{ state: initial, actions: [] }];
  const visited = new Set([keyOf(initial)]);
  let solution = null;

  while (queue.length > 0 && visited.size < 16000) {
    const { state, actions } = queue.shift();
    if (state.completed) {
      solution = { actions, finalState: state };
      break;
    }

    const { tiles, adj } = buildGraph(chapter, state);
    const reachable = new Set();
    const bfs = [state.playerTileId];
    reachable.add(state.playerTileId);
    while (bfs.length > 0) {
      const c = bfs.shift();
      for (const e of adj.get(c) || []) {
        if (!reachable.has(e.to)) {
          reachable.add(e.to);
          bfs.push(e.to);
        }
      }
    }

    for (const t of tiles) {
      if (t.id === state.playerTileId || !reachable.has(t.id)) continue;
      const isGoal = t.id === chapter.goalTileId;
      const isNewSwitch = Boolean(t.switchId && !state.switches[t.switchId]);
      const isMechTile = Boolean(t.mechId);
      if (!isGoal && !isNewSwitch && !isMechTile) continue;

      const path = findPath(chapter, state, state.playerTileId, t.id);
      if (!path) continue;
      let next = state;
      for (let i = 1; i < path.length; i += 1) {
        next = arriveAtTile(chapter, next, path[i].tileId, path[i].edgeType).state;
      }
      const k = keyOf(next);
      if (!visited.has(k)) {
        visited.add(k);
        queue.push({ state: next, actions: [...actions, { type: 'walk', to: t.id }] });
      }
    }

    for (const m of chapter.mechanisms) {
      if (m.id === frozenMechId) continue;
      const cur = state.mechSteps[m.id];
      const candidates =
        m.type === 'rotator'
          ? [(cur + 1) % 4, (cur + 3) % 4]
          : [cur - 1, cur + 1].filter((v) => v >= m.minStep && v <= m.maxStep);
      for (const nextStep of candidates) {
        const res = setMechanismStep(chapter, state, m.id, nextStep);
        if (!res.changed) continue;
        const k = keyOf(res.state);
        if (!visited.has(k)) {
          visited.add(k);
          queue.push({
            state: res.state,
            actions: [...actions, { type: 'mech', mechId: m.id, step: nextStep }],
          });
        }
      }
    }
  }

  return {
    chapterId: chapter.id,
    triviallySolvable,
    solvable: Boolean(solution),
    usedIllusion: Boolean(solution && solution.finalState.illusionCrossings > 0),
    illusionCrossings: solution ? solution.finalState.illusionCrossings : 0,
    switchesUsed: solution ? Object.keys(solution.finalState.switches).length : 0,
    actionCount: solution ? solution.actions.length : 0,
    actions: solution ? solution.actions : [],
  };
}
