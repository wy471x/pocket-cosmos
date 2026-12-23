/**
 * Turbo Shell — 3D Cyber-Turbo Snail, Curving Space Highway & Cosmic Props
 */

import * as THREE from '../vendor/three.module.min.js';
import { TRACK_HALF_WIDTH, getTrackPoint } from './tracks.js';

export function makeSkyTexture(topHex, midHex, bottomHex) {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, topHex);
  g.addColorStop(0.55, midHex);
  g.addColorStop(1, bottomHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeRoadTexture(roadMain, stripeColor, railColor) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = roadMain;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle racing track grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Bright neon outer borders
  ctx.fillStyle = railColor;
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(242, 0, 14, 256);

  // Dashed lane dividers
  ctx.fillStyle = stripeColor;
  for (let y = 16; y < 256; y += 64) {
    ctx.fillRect(84, y, 6, 36);
    ctx.fillRect(166, y, 6, 36);
  }

  // Faint center racing line
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(126, 0, 4, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function makeBoostPadTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#072a28';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const y of [44, 88]) {
    ctx.beginPath();
    ctx.moveTo(22, y + 20);
    ctx.lineTo(64, y - 16);
    ctx.lineTo(106, y + 20);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTrackMesh(sector, gaps) {
  const group = new THREE.Group();
  const th = sector.theme;
  const roadTex = makeRoadTexture(th.roadMain, th.roadStripe, th.railColor);
  const roadMat = new THREE.MeshLambertMaterial({ map: roadTex });
  const underMat = new THREE.MeshLambertMaterial({ color: '#0b1224' });
  const railMat = new THREE.MeshBasicMaterial({ color: th.railColor });
  const warnMat = new THREE.MeshBasicMaterial({ color: '#facc15' });

  const STEP = 4;
  const hw = TRACK_HALF_WIDTH;

  const isGapSegment = (sMid) => gaps.some((g) => sMid > g.startS && sMid < g.endS);

  const positions = [];
  const uvs = [];
  const indices = [];
  const underPositions = [];
  const underIndices = [];

  let vIdx = 0;
  let uvIdx = 0;

  for (let s = 0; s < sector.length + 36; s += STEP) {
    const sNext = s + STEP;
    if (isGapSegment((s + sNext) * 0.5)) continue;

    const p0 = getTrackPoint(sector, s);
    const p1 = getTrackPoint(sector, sNext);

    // Top road quad
    positions.push(
      p0.x - hw, p0.y, p0.z,
      p0.x + hw, p0.y, p0.z,
      p1.x - hw, p1.y, p1.z,
      p1.x + hw, p1.y, p1.z,
    );
    const v0 = s / 16;
    const v1 = sNext / 16;
    uvs.push(0, v0, 1, v0, 0, v1, 1, v1);
    indices.push(vIdx, vIdx + 1, vIdx + 2, vIdx + 1, vIdx + 3, vIdx + 2);
    vIdx += 4;

    // Thick side skirt so highway looks solid from above & during jumps
    const thick = 0.7;
    underPositions.push(
      p0.x - hw, p0.y, p0.z,
      p0.x - hw, p0.y - thick, p0.z,
      p1.x - hw, p1.y, p1.z,
      p1.x - hw, p1.y - thick, p1.z,

      p0.x + hw, p0.y, p0.z,
      p0.x + hw, p0.y - thick, p0.z,
      p1.x + hw, p1.y, p1.z,
      p1.x + hw, p1.y - thick, p1.z,
    );
    underIndices.push(
      uvIdx, uvIdx + 2, uvIdx + 1, uvIdx + 1, uvIdx + 2, uvIdx + 3,
      uvIdx + 4, uvIdx + 5, uvIdx + 6, uvIdx + 5, uvIdx + 7, uvIdx + 6,
    );
    uvIdx += 8;
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roadGeo.setIndex(indices);
  roadGeo.computeVertexNormals();
  group.add(new THREE.Mesh(roadGeo, roadMat));

  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(underPositions, 3));
  skirtGeo.setIndex(underIndices);
  skirtGeo.computeVertexNormals();
  group.add(new THREE.Mesh(skirtGeo, underMat));

  // Glowing side light pylons every 28m + yellow warning bars before every gap
  for (let s = 16; s < sector.length; s += 28) {
    if (isGapSegment(s)) continue;
    const p = getTrackPoint(sector, s);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.22), railMat);
      post.position.set(p.x + side * (hw + 0.14), p.y + 0.36, p.z);
      group.add(post);
    }
  }

  for (const g of gaps) {
    const p = getTrackPoint(sector, g.startS - 1.2);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.9, 0.12, 0.9), warnMat);
    bar.position.set(p.x, p.y + 0.08, p.z);
    group.add(bar);
  }

  return group;
}

export function createTurboSnail() {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const skinMat = new THREE.MeshLambertMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.16 });
  const bellyMat = new THREE.MeshLambertMaterial({ color: '#bae6fd' });
  const shellMain = new THREE.MeshLambertMaterial({ color: '#ef4444', emissive: '#b91c1c', emissiveIntensity: 0.18 });
  const shellGold = new THREE.MeshLambertMaterial({ color: '#ffd426', emissive: '#f59e0b', emissiveIntensity: 0.28 });
  const metalMat = new THREE.MeshLambertMaterial({ color: '#cbd5e1' });

  // Elongated sleek cyber-snail body (facing -Z)
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 2.05), skinMat);
  body.position.set(0, 0.3, 0.05);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 2.2), bellyMat);
  foot.position.set(0, 0.09, 0.05);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 12), skinMat);
  head.position.set(0, 0.44, -0.92);

  // Cute tall bobbing eye stalks
  const eyeGroup = new THREE.Group();
  eyeGroup.position.set(0, 0.72, -1.04);
  const eyeW = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const eyeB = new THREE.MeshBasicMaterial({ color: '#0f172a' });
  for (const sx of [-0.24, 0.24]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.56, 8), skinMat);
    stalk.position.set(sx, 0.22, -0.06);
    stalk.rotation.x = 0.22;
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 12), eyeW);
    globe.position.set(sx, 0.52, -0.14);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), eyeB);
    pupil.position.set(sx, 0.52, -0.27);
    eyeGroup.add(stalk, globe, pupil);
  }

  // Racing Spiral Shell + Aero Spoiler Fin
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.94, 20), shellMain);
  shell.rotation.z = Math.PI / 2;
  shell.position.set(0, 0.92, 0.26);

  const spiralRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 8, 20), shellGold);
  spiralRing.rotation.y = Math.PI / 2;
  spiralRing.position.set(0.46, 0.92, 0.26);
  const spiralRingL = spiralRing.clone();
  spiralRingL.position.x = -0.46;

  const racingStripe = new THREE.Mesh(new THREE.TorusGeometry(0.69, 0.055, 8, 22), shellGold);
  racingStripe.rotation.y = Math.PI / 2;
  racingStripe.position.set(0, 0.92, 0.26);

  const spoilerWing = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 0.34), shellGold);
  spoilerWing.position.set(0, 1.56, 0.72);
  const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.14), metalMat);
  strutL.position.set(-0.36, 1.38, 0.68);
  const strutR = strutL.clone();
  strutR.position.x = 0.36;

  // Twin rear jet thrusters + blazing animated exhaust cones!
  const flameMatOuter = new THREE.MeshBasicMaterial({ color: '#ff7b00', transparent: true, opacity: 0.9 });
  const flameMatInner = new THREE.MeshBasicMaterial({ color: '#67e8f9', transparent: true, opacity: 0.95 });
  const flames = [];
  for (const sx of [-0.34, 0.34]) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.42, 12), metalMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(sx, 0.56, 1.02);
    bodyPivot.add(nozzle);

    const flame = new THREE.Group();
    flame.position.set(sx, 0.56, 1.24);
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85, 10), flameMatOuter);
    outer.rotation.x = Math.PI / 2;
    outer.position.z = 0.42;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.58, 8), flameMatInner);
    inner.rotation.x = Math.PI / 2;
    inner.position.z = 0.28;
    flame.add(outer, inner);
    bodyPivot.add(flame);
    flames.push(flame);
  }

  // Twin side plasma blasters
  const gunMat = new THREE.MeshLambertMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.45 });
  const gunL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.52, 8), gunMat);
  gunL.rotation.x = Math.PI / 2;
  gunL.position.set(-0.56, 0.44, -0.58);
  const gunR = gunL.clone();
  gunR.position.x = 0.56;

  // Energy Shield dome (hidden unless shield active)
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.48, 18, 14),
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.28,
      wireframe: false,
      side: THREE.DoubleSide,
    }),
  );
  shieldMesh.position.set(0, 0.75, 0.1);
  shieldMesh.visible = false;

  // Crisp ground shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.82, 16),
    new THREE.MeshBasicMaterial({ color: '#020617', transparent: true, opacity: 0.42 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;

  bodyPivot.add(body, foot, head, eyeGroup, shell, spiralRing, spiralRingL, racingStripe, spoilerWing, strutL, strutR, gunL, gunR, shieldMesh);
  root.add(shadow);

  return { root, bodyPivot, eyeGroup, flames, shieldMesh, gunMat, shadow };
}

export function createMailMesh() {
  const g = new THREE.Group();
  const env = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.58, 0.22),
    new THREE.MeshStandardMaterial({
      color: '#ffd426',
      emissive: '#f59e0b',
      emissiveIntensity: 0.42,
      roughness: 0.25,
    }),
  );
  const seal = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.24, 0.28),
    new THREE.MeshBasicMaterial({ color: '#ef4444' }),
  );
  g.add(env, seal);
  return g;
}

export function createBugMesh() {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(0.74, 12, 10),
    new THREE.MeshLambertMaterial({ color: '#a855f7', emissive: '#6b21a8', emissiveIntensity: 0.22 }),
  );
  shell.scale.set(1.05, 0.78, 1.18);
  shell.position.y = 0.58;
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.24, 0.22),
    new THREE.MeshBasicMaterial({ color: '#ff3b30' }),
  );
  visor.position.set(0, 0.62, 0.74);
  const wingMat = new THREE.MeshBasicMaterial({ color: '#a3e635', transparent: true, opacity: 0.78 });
  const wL = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.44), wingMat);
  wL.position.set(-0.78, 0.96, 0);
  const wR = wL.clone();
  wR.position.x = 0.78;
  g.add(shell, visor, wL, wR);
  g.userData = { wL, wR };
  return g;
}

export function createMineMesh() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.68, 0),
    new THREE.MeshLambertMaterial({ color: '#475569', emissive: '#dc2626', emissiveIntensity: 0.35 }),
  );
  core.position.y = 0.7;
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.09, 8, 16),
    new THREE.MeshBasicMaterial({ color: '#ff3b30' }),
  );
  band.position.y = 0.7;
  g.add(core, band);
  return g;
}

export function createPickupMesh(kind) {
  const colors = {
    plasma: '#38bdf8',
    rocket: '#ff6b00',
    shield: '#3b82f6',
    heart: '#f43f5e',
  };
  const col = colors[kind] || '#ffd426';
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.54, 0),
    new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.55, roughness: 0.2 }),
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.06, 8, 20),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  );
  g.add(core, ring);
  return g;
}

export function createFinishGate(sector) {
  const p = getTrackPoint(sector, sector.length);
  const g = new THREE.Group();
  const postMat = new THREE.MeshLambertMaterial({ color: '#facc15', emissive: '#b45309', emissiveIntensity: 0.3 });
  const bannerMat = new THREE.MeshBasicMaterial({ color: '#22d3ee' });

  const left = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7.5, 0.8), postMat);
  left.position.set(-TRACK_HALF_WIDTH - 0.2, 3.75, 0);
  const right = left.clone();
  right.position.x = TRACK_HALF_WIDTH + 0.2;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2 + 1.4, 1.2, 0.9), bannerMat);
  beam.position.set(0, 7.2, 0);

  // Checkered finish tape strip on road
  const tape = new THREE.Mesh(
    new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2, 0.08, 2.0),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  );
  tape.position.set(0, 0.05, 0);

  g.add(left, right, beam, tape);
  g.position.set(p.x, p.y, p.z);
  return g;
}

export function createSpaceBackdrop(sector) {
  const group = new THREE.Group();
  const th = sector.theme;

  // Starfield points
  const count = 900;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    pos[i * 3] = (Math.random() - 0.5) * 260;
    pos[i * 3 + 1] = (Math.random() - 0.3) * 140;
    pos[i * 3 + 2] = 40 - Math.random() * (sector.length + 260);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: '#ffffff', size: 1.8, sizeAttenuation: false }),
  );
  group.add(stars);

  // Iconic giant ringed planets floating beside the cosmic highway
  for (let i = 0; i < 4; i += 1) {
    const pg = new THREE.Group();
    const r = 12 + (i % 2) * 8;
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(r, 20, 16),
      new THREE.MeshLambertMaterial({ color: th.planetColor, emissive: th.planetColor, emissiveIntensity: 0.22 }),
    );
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r * 1.35, r * 1.95, 32),
      new THREE.MeshBasicMaterial({ color: th.ringColor, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    ring.rotation.x = Math.PI * 0.42;
    ring.rotation.y = 0.25;
    pg.add(sphere, ring);
    const side = i % 2 === 0 ? -1 : 1;
    pg.position.set(side * (62 + i * 10), 22 + (i % 2) * 14, -220 - i * 480);
    group.add(pg);
  }

  return group;
}
