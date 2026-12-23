/**
 * Beacon Run — Infinite Great Wall Segment Generator with 90° Watchtower Corners
 */

import * as THREE from '../vendor/three.module.min.js';
import {
  createBrassCoinMesh,
  createObstacleMesh,
  createPowerUpMesh,
  createWatchtowerCorner,
} from './models.js';

export const WALL_WIDTH = 6.2;
export const LANE_POSITIONS = [-1.85, 0, 1.85];

// Cardinal heading vectors: 0=North(-Z), 1=East(+X), 2=South(+Z), 3=West(-X)
export const DIRS = [
  { fx: 0, fz: -1, rx: 1, rz: 0, yaw: 0 },
  { fx: 1, fz: 0, rx: 0, rz: 1, yaw: -Math.PI / 2 },
  { fx: 0, fz: 1, rx: -1, rz: 0, yaw: -Math.PI },
  { fx: -1, fz: 0, rx: 0, rz: -1, yaw: -Math.PI * 1.5 },
];

export function turnLeftDir(dir) {
  return (dir + 3) % 4;
}

export function turnRightDir(dir) {
  return (dir + 1) % 4;
}

export function localToWorld(seg, dist, laneOffset = 0, y = 0) {
  const d = DIRS[seg.dir];
  return {
    x: seg.origin.x + d.fx * dist + d.rx * laneOffset,
    y,
    z: seg.origin.z + d.fz * dist + d.rz * laneOffset,
  };
}

/**
 * Generates one complete Great Wall straight rampart segment ending at a 90° Watchtower corner.
 */
export function buildWallSegment({ origin, dir, index, texPack, rng = Math.random }) {
  const d = DIRS[dir];
  const length = index === 0 ? 58 : Math.round(48 + rng() * 20);
  const turnRoll = rng();
  const turnType = index === 0 ? 'right' : turnRoll < 0.38 ? 'left' : turnRoll < 0.76 ? 'right' : 'both';

  const group = new THREE.Group();
  group.position.set(origin.x, 0, origin.z);
  group.rotation.y = d.yaw;

  const stoneMat = new THREE.MeshLambertMaterial({ map: texPack.brickSide });
  const floorMat = new THREE.MeshLambertMaterial({ map: texPack.flagstone });
  const merlonMat = new THREE.MeshLambertMaterial({ map: texPack.brickSide });
  const fireMat = new THREE.MeshBasicMaterial({ color: '#ff8a1f' });
  const lanternMat = new THREE.MeshBasicMaterial({ color: '#ff4d4f' });

  const obstacles = [];
  const coins = [];
  const powerUps = [];
  const gapIntervals = [];

  // Plan obstacle slots along straight wall (keep start 14m and pre-turn 10m clear!)
  const startSafe = index === 0 ? 18 : 13;
  const endSafe = length - 10;
  let cursor = startSafe;

  while (cursor < endSafe) {
    const r = rng();
    if (r < 0.24) {
      // Broken Great Wall Gap (jump over!)
      const gapLen = 4.2;
      gapIntervals.push({ start: cursor - gapLen / 2, end: cursor + gapLen / 2 });
      obstacles.push({ localDist: cursor, kind: 'gap', gapHalf: gapLen / 2, lane: 1, hit: false, mesh: null });
      // Guiding jump-arc coins over the gap!
      for (let k = -1; k <= 1; k += 1) {
        coins.push({ localDist: cursor + k * 2.1, lane: 1, y: k === 0 ? 2.4 : 1.55, collected: false });
      }
      cursor += 15 + rng() * 5;
    } else if (r < 0.5) {
      // Blazing Brazier / Palisade barrier (JUMP!)
      const obsMesh = createObstacleMesh('low_jump', WALL_WIDTH, texPack);
      obsMesh.position.set(0, 0, -cursor);
      group.add(obsMesh);
      obstacles.push({ localDist: cursor, kind: 'low_jump', lane: 1, hit: false, mesh: obsMesh });
      coins.push({ localDist: cursor, lane: 1, y: 2.35, collected: false });
      cursor += 14 + rng() * 5;
    } else if (r < 0.74) {
      // Low Crimson Watchtower Beam (SLIDE!)
      const obsMesh = createObstacleMesh('high_slide', WALL_WIDTH, texPack);
      obsMesh.position.set(0, 0, -cursor);
      group.add(obsMesh);
      obstacles.push({ localDist: cursor, kind: 'high_slide', lane: 1, hit: false, mesh: obsMesh });
      for (let k = -1; k <= 1; k += 1) {
        coins.push({ localDist: cursor + k * 1.8, lane: 1, y: 0.65, collected: false });
      }
      cursor += 14 + rng() * 5;
    } else {
      // Single or Dual Lane Stone Pillar (WEAVE!)
      const blockedLane = Math.floor(rng() * 3);
      const obsMesh = createObstacleMesh('pillar', WALL_WIDTH, texPack);
      obsMesh.position.set(LANE_POSITIONS[blockedLane], 0, -cursor);
      group.add(obsMesh);
      obstacles.push({ localDist: cursor, kind: 'pillar', lane: blockedLane, hit: false, mesh: obsMesh });

      const freeLane = (blockedLane + 1 + Math.floor(rng() * 2)) % 3;
      for (let k = -1; k <= 1; k += 1) {
        coins.push({ localDist: cursor + k * 2.0, lane: freeLane, y: 1.0, collected: false });
      }
      cursor += 13 + rng() * 4;
    }
  }

  // Add a guaranteed Power-Up roughly every 2 segments
  if (index > 0 && index % 2 === 1) {
    const pkKinds = ['magnet', 'shield', 'dash'];
    const kind = pkKinds[Math.floor(rng() * pkKinds.length)];
    const lane = Math.floor(rng() * 3);
    const localDist = Math.min(length - 7, Math.max(9, length * 0.52));
    if (!gapIntervals.some((g) => Math.abs(localDist - (g.start + g.end) / 2) < 4)) {
      const pm = createPowerUpMesh(kind);
      pm.position.set(LANE_POSITIONS[lane], 1.25, -localDist);
      group.add(pm);
      powerUps.push({ localDist, lane, kind, collected: false, mesh: pm });
    }
  }

  // Build straight Great Wall floor slabs (skipping gap cutouts cleanly!)
  gapIntervals.sort((a, b) => a.start - b.start);
  let slabStart = 0;
  const addSlab = (s0, s1) => {
    const slabLen = s1 - s0;
    if (slabLen < 0.2) return;
    const mid = (s0 + s1) / 2;
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(WALL_WIDTH, 4.0, slabLen),
      [stoneMat, stoneMat, floorMat, stoneMat, stoneMat, stoneMat],
    );
    slab.position.set(0, -2.0, -mid);
    group.add(slab);

    // Side parapet bases + iconic Great Wall crenellations (垛口)
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, slabLen), merlonMat);
      curb.position.set(side * (WALL_WIDTH / 2 - 0.21), 0.275, -mid);
      group.add(curb);
    }
    for (let z = s0 + 1.2; z < s1 - 1.0; z += 3.2) {
      for (const side of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.72, 1.45), merlonMat);
        m.position.set(side * (WALL_WIDTH / 2 - 0.22), 0.9, -z);
        group.add(m);
      }
      // Periodic warm glowing lanterns / beacon torches along battlements
      if (Math.floor(z) % 12 < 3) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), lanternMat);
        l.position.set(-(WALL_WIDTH / 2 - 0.22), 1.55, -z);
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 6), fireMat);
        f.position.set(WALL_WIDTH / 2 - 0.22, 1.55, -z);
        group.add(l, f);
      }
    }
  };

  for (const g of gapIntervals) {
    addSlab(slabStart, g.start);
    slabStart = g.end;
  }
  addSlab(slabStart, length);

  // Add Brass Coins to scene group
  for (const c of coins) {
    const cm = createBrassCoinMesh();
    cm.position.set(LANE_POSITIONS[c.lane], c.y, -c.localDist);
    group.add(cm);
    c.mesh = cm;
  }

  // Watchtower 90° Corner at end of straight wall
  const openLeft = turnType === 'left' || turnType === 'both';
  const openRight = turnType === 'right' || turnType === 'both';
  const tower = createWatchtowerCorner(WALL_WIDTH, texPack, openLeft, openRight);
  tower.position.set(0, 0, -(length + WALL_WIDTH / 2));
  group.add(tower);

  // Visual preview wall stubs extending out of the Watchtower so upcoming turns read clearly from afar!
  const addPreviewStub = (sideX) => {
    const stubLen = 28;
    const stub = new THREE.Mesh(
      new THREE.BoxGeometry(stubLen, 4.0, WALL_WIDTH),
      [stoneMat, stoneMat, floorMat, stoneMat, stoneMat, stoneMat],
    );
    stub.position.set(sideX * (WALL_WIDTH / 2 + stubLen / 2), -2.0, -(length + WALL_WIDTH / 2));
    group.add(stub);
    for (const sZ of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(stubLen, 0.7, 0.42), merlonMat);
      curb.position.set(sideX * (WALL_WIDTH / 2 + stubLen / 2), 0.35, -(length + WALL_WIDTH / 2) + sZ * (WALL_WIDTH / 2 - 0.21));
      group.add(curb);
    }
  };
  if (openLeft) addPreviewStub(-1);
  if (openRight) addPreviewStub(1);

  const turnCenter = {
    x: origin.x + d.fx * (length + WALL_WIDTH / 2),
    z: origin.z + d.fz * (length + WALL_WIDTH / 2),
  };

  return {
    index,
    origin,
    dir,
    length,
    turnType,
    openLeft,
    openRight,
    turnCenter,
    obstacles,
    coins,
    powerUps,
    group,
  };
}
