/**
 * Beacon Run — Ancient Great Wall Procedural Textures & 3D Architectural Models
 */

import * as THREE from '../vendor/three.module.min.js';

function makeTex(size, drawFn, repX = 1, repY = 1) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  return tex;
}

export function createWallTextures() {
  const flagstone = makeTex(256, (ctx, s) => {
    ctx.fillStyle = '#7c818a';
    ctx.fillRect(0, 0, s, s);
    for (let row = 0; row < 4; row += 1) {
      const y = row * 64;
      const off = (row % 2) * 32;
      for (let col = -1; col < 5; col += 1) {
        const shade = 122 + ((row * 17 + col * 23) % 24);
        ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade - 4})`;
        ctx.fillRect(col * 64 + off + 3, y + 3, 58, 58);
      }
    }
    // Subtle moss & weathered cracks
    ctx.fillStyle = 'rgba(74, 118, 66, 0.25)';
    ctx.fillRect(14, 18, 22, 10);
    ctx.fillRect(184, 140, 28, 12);
    // Warm sunset stone rim lines on left & right lanes
    ctx.fillStyle = 'rgba(245, 200, 120, 0.18)';
    ctx.fillRect(84, 0, 3, s);
    ctx.fillRect(169, 0, 3, s);
  }, 1, 2);

  const brickSide = makeTex(128, (ctx, s) => {
    ctx.fillStyle = '#5c616b';
    ctx.fillRect(0, 0, s, s);
    for (let row = 0; row < 4; row += 1) {
      const y = row * 32;
      const off = (row % 2) * 32;
      for (let col = -1; col < 3; col += 1) {
        const v = 98 + ((row * 13 + col * 19) % 18);
        ctx.fillStyle = `rgb(${v + 4}, ${v}, ${v - 4})`;
        ctx.fillRect(col * 64 + off + 2, y + 2, 60, 28);
      }
    }
  }, 2, 2);

  const woodBeam = makeTex(128, (ctx, s) => {
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#9a3412';
    for (let y = 0; y < s; y += 16) ctx.fillRect(0, y, s, 8);
    ctx.fillStyle = '#ffd426';
    ctx.fillRect(0, 0, s, 10);
    ctx.fillRect(0, s - 10, s, 10);
  });

  return { flagstone, brickSide, woodBeam };
}

export function makeSunsetSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#182447');
  g.addColorStop(0.32, '#4a3a66');
  g.addColorStop(0.62, '#c86042');
  g.addColorStop(0.84, '#f5ae62');
  g.addColorStop(1.0, '#ffe3a8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Ancient Border Scout Runner (Crimson-gold armor, flowing red cape, bamboo/iron hat, jade scroll!)
 */
export function createScoutMesh() {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const armorMat = new THREE.MeshLambertMaterial({ color: '#b91c1c' });
  const goldMat = new THREE.MeshLambertMaterial({ color: '#facc15', emissive: '#b45309', emissiveIntensity: 0.25 });
  const clothMat = new THREE.MeshLambertMaterial({ color: '#1e293b' });
  const skinMat = new THREE.MeshLambertMaterial({ color: '#f5c69c' });
  const capeMat = new THREE.MeshLambertMaterial({ color: '#ef4444', side: THREE.DoubleSide });
  const hatMat = new THREE.MeshLambertMaterial({ color: '#d4a359' });

  const makeLeg = (xOff) => {
    const hip = new THREE.Group();
    hip.position.set(xOff, 0.68, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.58, 0.26), clothMat);
    thigh.position.y = -0.29;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.34), armorMat);
    boot.position.set(0, -0.59, -0.04);
    hip.add(thigh, boot);
    return hip;
  };
  const legL = makeLeg(-0.16);
  const legR = makeLeg(0.16);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.36), armorMat);
  torso.position.y = 1.04;
  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.4), goldMat);
  sash.position.y = 0.78;
  const scroll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.62, 10),
    new THREE.MeshStandardMaterial({ color: '#34d399', emissive: '#10b981', emissiveIntensity: 0.55 }),
  );
  scroll.rotation.z = 0.55;
  scroll.position.set(0, 1.12, 0.24);

  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.82, 0.05), capeMat);
  cape.position.set(0, 0.92, 0.26);
  cape.rotation.x = 0.22;

  const makeArm = (xOff) => {
    const sh = new THREE.Group();
    sh.position.set(xOff, 1.32, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.52, 0.22), armorMat);
    sleeve.position.y = -0.24;
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.24), goldMat);
    cuff.position.y = -0.46;
    sh.add(sleeve, cuff);
    return sh;
  };
  const armL = makeArm(-0.42);
  const armR = makeArm(0.42);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
  head.position.y = 1.64;

  // Iconic conical woven scout hat (斗笠) with golden finial!
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.3, 14), hatMat);
  hat.position.y = 1.94;
  const hatTop = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), goldMat);
  hatTop.position.y = 2.1;

  // Jade Shield aura
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.25, 16, 14),
    new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.26, side: THREE.DoubleSide }),
  );
  shieldMesh.position.y = 1.05;
  shieldMesh.visible = false;

  // Dragon Flame Dash aura
  const flameMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 2.5, 12),
    new THREE.MeshBasicMaterial({ color: '#ff7b00', transparent: true, opacity: 0.45 }),
  );
  flameMesh.rotation.x = -Math.PI / 2;
  flameMesh.position.set(0, 1.0, -0.35);
  flameMesh.visible = false;

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.56, 16),
    new THREE.MeshBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.35 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;

  pivot.add(legL, legR, torso, sash, scroll, cape, armL, armR, head, hat, hatTop, shieldMesh, flameMesh);
  root.add(shadow);

  return { root, pivot, legL, legR, armL, armR, cape, shieldMesh, flameMesh, shadow };
}

/**
 * Pursuing Shadow Bronze War-Beasts (3 glowing-eyed stone/bronze guardians chasing right behind!)
 */
export function createPursuerPack() {
  const pack = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: '#272a30' });
  const bronzeMat = new THREE.MeshLambertMaterial({ color: '#855c2e', emissive: '#451a03', emissiveIntensity: 0.25 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#ff2a2a' });

  const beasts = [];
  const offsets = [
    { x: 0, z: 0, s: 1.08 },
    { x: -1.35, z: 0.85, s: 0.92 },
    { x: 1.35, z: 0.85, s: 0.92 },
  ];
  for (const off of offsets) {
    const g = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 1.25), bodyMat);
    torso.position.y = 0.82;
    const mane = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.86, 0.52), bronzeMat);
    mane.position.set(0, 0.96, -0.45);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.62, 0.62), bodyMat);
    head.position.set(0, 1.02, -0.78);
    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.08), eyeMat);
    eL.position.set(-0.18, 1.1, -1.1);
    const eR = eL.clone();
    eR.position.x = 0.18;
    const legFL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.56, 0.24), bronzeMat);
    legFL.position.set(-0.34, 0.28, -0.42);
    const legFR = legFL.clone();
    legFR.position.x = 0.34;
    g.add(torso, mane, head, eL, eR, legFL, legFR);
    g.scale.setScalar(off.s);
    g.position.set(off.x, 0, off.z);
    pack.add(g);
    beasts.push({ group: g, baseY: 0, phase: Math.random() * 6 });
  }
  return { pack, beasts };
}

/**
 * Ancient Chinese Square-Hole Brass Coin (开元通宝)
 */
export function createBrassCoinMesh() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffd426',
    emissive: '#d97706',
    emissiveIntensity: 0.42,
    metalness: 0.45,
    roughness: 0.25,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.11, 8, 16), mat);
  const holeFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.24, 0.16),
    new THREE.MeshBasicMaterial({ color: '#78350f' }),
  );
  g.add(ring, holeFrame);
  return g;
}

/**
 * Ancient Power-Up Orb (Magnet Jade, Jade Shield, Dragon Flame Dash)
 */
export function createPowerUpMesh(kind) {
  const palette = {
    magnet: '#38bdf8',
    shield: '#34d399',
    dash: '#ff6b00',
  };
  const col = palette[kind] || '#ffd426';
  const g = new THREE.Group();
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.65, roughness: 0.2 }),
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.06, 8, 20),
    new THREE.MeshBasicMaterial({ color: '#fef08a' }),
  );
  g.add(gem, ring);
  return g;
}

/**
 * Watchtower Corner Structure with Upturned Roof Eaves & Hanging Red Lanterns (飞檐敌楼 + 烽火)
 */
export function createWatchtowerCorner(width, texPack, openLeft, openRight) {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshLambertMaterial({ map: texPack.brickSide });
  const floorMat = new THREE.MeshLambertMaterial({ map: texPack.flagstone });
  const roofMat = new THREE.MeshLambertMaterial({ color: '#334155' });
  const redWood = new THREE.MeshLambertMaterial({ color: '#991b1b' });
  const lanternMat = new THREE.MeshBasicMaterial({ color: '#ff4d4f' });
  const glowGold = new THREE.MeshBasicMaterial({ color: '#ffd426' });

  // Broad square watchtower deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 4.0, width), [stoneMat, stoneMat, floorMat, stoneMat, stoneMat, stoneMat]);
  deck.position.y = -2.0;
  g.add(deck);

  // Back wall parapet (blocking forward straight run so player MUST turn left/right!)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(width, 2.2, 0.8), stoneMat);
  backWall.position.set(0, 1.1, -width / 2 + 0.4);
  g.add(backWall);

  // If only one turn is valid, wall off the closed side cleanly!
  if (!openLeft) {
    const leftBlock = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.2, width), stoneMat);
    leftBlock.position.set(-width / 2 + 0.4, 1.1, 0);
    g.add(leftBlock);
  }
  if (!openRight) {
    const rightBlock = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.2, width), stoneMat);
    rightBlock.position.set(width / 2 - 0.4, 1.1, 0);
    g.add(rightBlock);
  }

  // 4 Crimson Corner Pillars + Traditional Upturned Watchtower Roof high overhead (clear view!)
  const cornerOff = width / 2 - 0.55;
  for (const [cx, cz] of [[-cornerOff, -cornerOff], [cornerOff, -cornerOff], [-cornerOff, cornerOff], [cornerOff, cornerOff]]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.4, 0.5), redWood);
    p.position.set(cx, 2.7, cz);
    g.add(p);
  }

  // Tiered grey tiled roof
  const roof1 = new THREE.Mesh(new THREE.ConeGeometry(width * 0.86, 2.2, 4), roofMat);
  roof1.rotation.y = Math.PI / 4;
  roof1.position.y = 6.4;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), glowGold);
  finial.position.y = 7.6;
  g.add(roof1, finial);

  // Bright Golden Turn Arrows & Red Lanterns guiding the player!
  const addDirectionBeacon = (dirX) => {
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), lanternMat);
    lantern.position.set(dirX * (width / 2 - 0.3), 3.6, 0);
    const chevron = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 4), glowGold);
    chevron.rotation.z = dirX < 0 ? Math.PI / 2 : -Math.PI / 2;
    chevron.position.set(dirX * 1.4, 2.6, -width / 2 + 0.95);
    g.add(lantern, chevron);
  };
  if (openLeft) addDirectionBeacon(-1);
  if (openRight) addDirectionBeacon(1);

  return g;
}

/**
 * Obstacles on the Great Wall:
 *  - 'low_jump': Wooden Palisade / Blazing Iron Brazier (JUMP over!)
 *  - 'high_slide': Low Red-Wood Watchtower Arch Beam (SLIDE under!)
 *  - 'pillar': Single-lane stone battlement crate/pillar (WEAVE around!)
 */
export function createObstacleMesh(kind, width, texPack) {
  const g = new THREE.Group();
  if (kind === 'low_jump') {
    const woodMat = new THREE.MeshLambertMaterial({ map: texPack.woodBeam });
    const fireMat = new THREE.MeshBasicMaterial({ color: '#ff7b00' });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.9, 0.9, 0.72), woodMat);
    bar.position.y = 0.45;
    g.add(bar);
    // Glowing warning fire braziers atop the barrier
    for (const fx of [-1.4, 0, 1.4]) {
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 6), fireMat);
      fl.position.set(fx, 1.15, 0);
      g.add(fl);
    }
  } else if (kind === 'high_slide') {
    const woodMat = new THREE.MeshLambertMaterial({ map: texPack.woodBeam });
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.4, 0.52), woodMat);
    postL.position.set(-width / 2 + 0.35, 1.7, 0);
    const postR = postL.clone();
    postR.position.x = width / 2 - 0.35;
    // Low overhead lintel (gap y ∈ [0, 1.25] — standing hits, sliding passes cleanly!)
    const beam = new THREE.Mesh(new THREE.BoxGeometry(width - 0.5, 1.55, 0.72), woodMat);
    beam.position.set(0, 2.05, 0);
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.85, 0.14),
      new THREE.MeshBasicMaterial({ color: '#ffd426' }),
    );
    banner.position.set(0, 2.05, 0.42);
    g.add(postL, postR, beam, banner);
  } else {
    // Single-lane stone tower pillar
    const stoneMat = new THREE.MeshLambertMaterial({ map: texPack.brickSide });
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.8, 1.55), stoneMat);
    col.position.y = 1.4;
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.28, 1.75),
      new THREE.MeshLambertMaterial({ color: '#ef4444' }),
    );
    cap.position.y = 2.9;
    g.add(col, cap);
  }
  return g;
}

/**
 * Distant Ink-Wash Misty Mountain Ring (surrounds the camera so mountains always frame the Great Wall!)
 */
export function createMountainRing() {
  const group = new THREE.Group();
  const colors = ['#2b3556', '#3d4466', '#564d6d', '#333d5c'];
  for (let i = 0; i < 24; i += 1) {
    const ang = (i / 24) * Math.PI * 2;
    const dist = 85 + (i % 3) * 28;
    const h = 38 + (i % 4) * 18;
    const r = 24 + (i % 3) * 12;
    const peak = new THREE.Mesh(
      new THREE.ConeGeometry(r, h, 7),
      new THREE.MeshLambertMaterial({ color: colors[i % colors.length] }),
    );
    peak.position.set(Math.cos(ang) * dist, h * 0.32 - 22, Math.sin(ang) * dist);
    group.add(peak);
  }
  return group;
}
