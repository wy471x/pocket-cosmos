/**
 * Beacon Run — Infinite Great Wall Segment Generator with 90° Watchtower Corners
 */

import * as THREE from '../vendor/three.module.min.js';
import { fitModelToHeight } from './assets.js';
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
export function buildWallSegment({ origin, dir, index, texPack, realAssets = null, rng = Math.random }) {
  const d = DIRS[dir];
  const length = index === 0 ? 58 : Math.round(48 + rng() * 20);
  const turnRoll = rng();
  const turnType = index === 0 ? 'right' : turnRoll < 0.38 ? 'left' : turnRoll < 0.76 ? 'right' : 'both';

  const group = new THREE.Group();
  group.position.set(origin.x, 0, origin.z);
  group.rotation.y = d.yaw;

  const stoneMat = realAssets?.materials?.wallStone || new THREE.MeshStandardMaterial({
    map: texPack.brickSide,
    bumpMap: texPack.brickBump,
    bumpScale: 0.08,
    roughness: 0.88,
  });
  const floorMat = realAssets?.materials?.roadPaving || new THREE.MeshStandardMaterial({
    map: texPack.flagstone,
    bumpMap: texPack.flagstoneBump,
    bumpScale: 0.06,
    roughness: 0.84,
  });
  const merlonMat = stoneMat;
  const copingMat = realAssets?.materials?.copingStone || new THREE.MeshStandardMaterial({ color: '#9ca0a6', roughness: 0.82 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#272b33', roughness: 0.48, metalness: 0.72 });
  const fireMat = new THREE.MeshBasicMaterial({ color: '#ff7b00' });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#ff4238',
    emissive: '#ff3300',
    emissiveIntensity: 0.9,
    roughness: 0.38,
  });
  const pineMat = new THREE.MeshStandardMaterial({ color: '#26422c', roughness: 0.92 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3222', roughness: 0.9 });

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
      const obsMesh = createObstacleMesh('low_jump', WALL_WIDTH, texPack, realAssets);
      obsMesh.position.set(0, 0, -cursor);
      group.add(obsMesh);
      obstacles.push({ localDist: cursor, kind: 'low_jump', lane: 1, hit: false, mesh: obsMesh });
      coins.push({ localDist: cursor, lane: 1, y: 2.35, collected: false });
      cursor += 14 + rng() * 5;
    } else if (r < 0.74) {
      // Low Crimson Watchtower Beam (SLIDE!)
      const obsMesh = createObstacleMesh('high_slide', WALL_WIDTH, texPack, realAssets);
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
      const obsMesh = createObstacleMesh('pillar', WALL_WIDTH, texPack, realAssets);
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

    // Tile Great Wall deck & side ramparts in uniform ~6m chunks so PBR cobblestone & masonry UVs stay crisp 1:1!
    const tileSize = 6.2;
    const chunks = Math.max(1, Math.round(slabLen / tileSize));
    const chunkLen = slabLen / chunks;
    for (let i = 0; i < chunks; i += 1) {
      const cMid = s0 + (i + 0.5) * chunkLen;
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(WALL_WIDTH, 6.2, chunkLen + 0.02),
        [stoneMat, stoneMat, floorMat, stoneMat, stoneMat, stoneMat],
      );
      slab.position.set(0, -3.1, -cMid);
      slab.receiveShadow = true;
      group.add(slab);

      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, chunkLen + 0.02), merlonMat);
        curb.position.set(side * (WALL_WIDTH / 2 - 0.23), 0.28, -cMid);
        curb.castShadow = true;
        curb.receiveShadow = true;
        group.add(curb);
      }
    }
    for (let z = s0 + 1.4; z < s1 - 1.0; z += 3.2) {
      for (const side of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.74, 1.5), merlonMat);
        m.position.set(side * (WALL_WIDTH / 2 - 0.24), 0.92, -z);
        m.castShadow = true;
        m.receiveShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 1.58), copingMat);
        cap.position.set(side * (WALL_WIDTH / 2 - 0.24), 1.32, -z);
        group.add(m, cap);
      }
      // Periodic warm silk lanterns, glowing iron fire braziers & cliffside twisted pines!
      if (Math.floor(z) % 12 < 3) {
        if (realAssets?.models?.lantern) {
          const { wrapper: lan } = fitModelToHeight(realAssets.models.lantern.scene, 0.92, 0, false);
          lan.position.set(-(WALL_WIDTH / 2 - 0.24), 1.38, -z);
          group.add(lan);
        } else {
          const l = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), lanternMat);
          l.scale.set(1, 1.25, 1);
          l.position.set(-(WALL_WIDTH / 2 - 0.24), 1.66, -z);
          group.add(l);
        }
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 0.22, 12), ironMat);
        bowl.position.set(WALL_WIDTH / 2 - 0.24, 1.46, -z);
        const emberGlow = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 10, 8),
          new THREE.MeshStandardMaterial({ color: '#ff5a00', emissive: '#ff4800', emissiveIntensity: 1.8, roughness: 0.35 }),
        );
        emberGlow.scale.set(1, 1.4, 1);
        emberGlow.position.set(WALL_WIDTH / 2 - 0.24, 1.68, -z);
        group.add(bowl, emberGlow);

        // Twisted ancient mountain pine rooted deep into the cliffside beside the Great Wall
        const sidePine = Math.floor(z) % 24 < 12 ? 1 : -1;
        if (realAssets?.models?.pine) {
          const pHeight = 6.4 + (Math.floor(z) % 3) * 0.8;
          const { wrapper: pine } = fitModelToHeight(realAssets.models.pine.scene, pHeight, z * 0.9, false);
          pine.position.set(sidePine * (WALL_WIDTH / 2 + 3.4), -5.6, -z);
          group.add(pine);
        } else {
          const pine = new THREE.Group();
          const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 2.2, 8), trunkMat);
          tr.position.y = 1.1;
          const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.2, 10), pineMat);
          c1.position.y = 2.4;
          const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.8, 10), pineMat);
          c2.position.y = 3.5;
          pine.add(tr, c1, c2);
          pine.position.set(sidePine * (WALL_WIDTH / 2 + 2.6), -4.2, -z);
          group.add(pine);
        }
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
  const tower = createWatchtowerCorner(WALL_WIDTH, texPack, openLeft, openRight, realAssets);
  tower.position.set(0, 0, -(length + WALL_WIDTH / 2));
  group.add(tower);

  // Visual preview wall stubs extending out of the Watchtower (tiled cleanly in 7m chunks for 1:1 PBR!)
  const addPreviewStub = (sideX) => {
    const chunkLen = 7.0;
    for (let i = 0; i < 4; i += 1) {
      const cx = sideX * (WALL_WIDTH / 2 + (i + 0.5) * chunkLen);
      const stub = new THREE.Mesh(
        new THREE.BoxGeometry(chunkLen + 0.02, 6.2, WALL_WIDTH),
        [stoneMat, stoneMat, floorMat, stoneMat, stoneMat, stoneMat],
      );
      stub.position.set(cx, -3.1, -(length + WALL_WIDTH / 2));
      stub.receiveShadow = true;
      group.add(stub);
      for (const sZ of [-1, 1]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(chunkLen + 0.02, 0.7, 0.44), merlonMat);
        curb.position.set(cx, 0.35, -(length + WALL_WIDTH / 2) + sZ * (WALL_WIDTH / 2 - 0.22));
        group.add(curb);
      }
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
