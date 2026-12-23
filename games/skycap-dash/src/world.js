/**
 * Skycap Dash — Procedural Textures, 3D Assets & First-Person Scene Builder
 */

import * as THREE from '../vendor/three.module.min.js';

function makeCanvasTex(size, drawFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export function createTexturePack() {
  const qblock = makeCanvasTex(128, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#ffe45e');
    g.addColorStop(0.55, '#ffb703');
    g.addColorStop(1, '#e68a00');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);

    ctx.strokeStyle = '#7c3f00';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, s - 8, s - 8);

    // 4 corner bolts
    ctx.fillStyle = '#7c3f00';
    for (const [bx, by] of [[18, 18], [s - 18, 18], [18, s - 18], [s - 18, s - 18]]) {
      ctx.beginPath();
      ctx.arc(bx, by, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bold '?' symbol with shadow
    ctx.font = '900 84px "Fredoka", "Avenir Next", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7c3f00';
    ctx.fillText('?', s / 2 + 4, s / 2 + 6);
    ctx.fillStyle = '#fffef0';
    ctx.fillText('?', s / 2, s / 2 + 2);
  });

  const usedBlock = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#8b684c';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#4a3525';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, s - 8, s - 8);
    ctx.fillStyle = '#4a3525';
    for (const [bx, by] of [[18, 18], [s - 18, 18], [18, s - 18], [s - 18, s - 18]]) {
      ctx.beginPath();
      ctx.arc(bx, by, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  const brick = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#c85a2b';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#e0723f';
    for (let row = 0; row < 4; row += 1) {
      const y = row * 32;
      const offset = (row % 2) * 32;
      for (let col = -1; col < 3; col += 1) {
        ctx.fillRect(col * 64 + offset + 3, y + 3, 58, 25);
      }
    }
    ctx.fillStyle = '#5c2610';
    for (let row = 0; row < 4; row += 1) {
      ctx.fillRect(0, row * 32, s, 4);
      const offset = (row % 2) * 32;
      for (let col = 0; col < 3; col += 1) {
        ctx.fillRect((col * 64 + offset) % s, row * 32, 4, 32);
      }
    }
  });

  const grassTop = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#58c73a';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#6ad649';
    for (let y = 0; y < s; y += 32) {
      for (let x = 0; x < s; x += 32) {
        if (((x + y) / 32) % 2 === 0) ctx.fillRect(x, y, 32, 32);
      }
    }
    // Subtle playful stud dots
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let y = 16; y < s; y += 32) {
      for (let x = 16; x < s; x += 32) {
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, 2, 2);

  const grassSide = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#b96d35';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#995322';
    for (let i = 0; i < 16; i += 1) {
      ctx.fillRect(((i * 37) % 112), 34 + ((i * 29) % 80), 14, 12);
    }
    // Lush green grass lip on top
    ctx.fillStyle = '#4cb830';
    ctx.fillRect(0, 0, s, 28);
    ctx.fillStyle = '#389622';
    for (let x = 0; x < s; x += 16) {
      ctx.fillRect(x, 24, 10, 8);
    }
  });

  const fortress = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#5a6475';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#737f94';
    for (let row = 0; row < 4; row += 1) {
      const y = row * 32;
      const off = (row % 2) * 32;
      for (let col = -1; col < 3; col += 1) {
        ctx.fillRect(col * 64 + off + 3, y + 3, 58, 25);
      }
    }
    ctx.fillStyle = '#2d3440';
    for (let row = 0; row < 4; row += 1) ctx.fillRect(0, row * 32, s, 4);
  });

  const lava = makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#ff5900';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#ffdf4d';
    ctx.lineWidth = 8;
    for (let row = 0; row < 4; row += 1) {
      const y = row * 64 + 32;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(64, y - 22, 128, y + 22, 192, y - 16);
      ctx.lineTo(s, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fff9c4';
    ctx.lineWidth = 3;
    for (let row = 0; row < 4; row += 1) {
      const y = row * 64 + 32;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(64, y - 22, 128, y + 22, 192, y - 16);
      ctx.lineTo(s, y);
      ctx.stroke();
    }
  }, 16, 26);

  return { qblock, usedBlock, brick, grassTop, grassSide, fortress, lava };
}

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

export function createPipeMesh(height = 2.6, radius = 0.95) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: '#1eb83d' });
  const rimMat = new THREE.MeshLambertMaterial({ color: '#29d64c' });
  const holeMat = new THREE.MeshBasicMaterial({ color: '#071b0d' });

  const bodyH = Math.max(0.6, height - 0.52);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.86, radius * 0.86, bodyH, 18), bodyMat);
  body.position.y = -0.26;
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.52, 18), rimMat);
  lip.position.y = height / 2 - 0.26;
  const hole = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.72, 16), holeMat);
  hole.rotation.x = -Math.PI / 2;
  hole.position.y = height / 2 + 0.005;

  g.add(body, lip, hole);
  return g;
}

export function createSpringMesh() {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshLambertMaterial({ color: '#475569' });
  const coilMat = new THREE.MeshLambertMaterial({ color: '#ffd426', emissive: '#f59e0b', emissiveIntensity: 0.25 });
  const topMat = new THREE.MeshLambertMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.2 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 1.36), baseMat);
  base.position.y = -0.22;
  const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), coilMat);
  coil.position.y = 0;
  const pad = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.18, 1.36), topMat);
  pad.position.y = 0.2;

  g.add(base, coil, pad);
  g.userData = { pad, coil };
  return g;
}

export function createCoinMesh() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffd426',
    emissive: '#f59e0b',
    emissiveIntensity: 0.35,
    metalness: 0.4,
    roughness: 0.25,
  });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.11, 16), mat);
  disc.rotation.z = Math.PI / 2;
  const slot = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.36, 0.12),
    new THREE.MeshBasicMaterial({ color: '#fff7ad' }),
  );
  g.add(disc, slot);
  return g;
}

export function createPowerUpMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'super') {
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.32, 0.38, 12),
      new THREE.MeshLambertMaterial({ color: '#fde2b8' }),
    );
    stem.position.y = 0.19;
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      new THREE.MeshLambertMaterial({ color: '#ef233c', emissive: '#b91c1c', emissiveIntensity: 0.18 }),
    );
    cap.position.y = 0.32;
    const dotMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    for (const [dx, dy, dz] of [[0, 0.72, 0], [0.32, 0.52, 0], [-0.32, 0.52, 0], [0, 0.52, 0.32], [0, 0.52, -0.32]]) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), dotMat);
      dot.position.set(dx, dy, dz);
      g.add(dot);
    }
    g.add(stem, cap);
  } else if (kind === 'fire') {
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.42, 8),
      new THREE.MeshLambertMaterial({ color: '#22c55e' }),
    );
    stem.position.y = 0.21;
    const head = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.13, 10, 16),
      new THREE.MeshLambertMaterial({ color: '#ff5500', emissive: '#ff3300', emissiveIntensity: 0.45 }),
    );
    head.position.y = 0.58;
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 10, 10),
      new THREE.MeshBasicMaterial({ color: '#fff3a1' }),
    );
    core.position.y = 0.58;
    g.add(stem, head, core);
  } else {
    // Invincibility Star
    const starMat = new THREE.MeshStandardMaterial({
      color: '#ffe642',
      emissive: '#ff9900',
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.35,
    });
    const oct = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), starMat);
    oct.position.y = 0.52;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.54, 0.05, 8, 20),
      new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    );
    ring.position.y = 0.52;
    g.add(oct, ring);
  }
  return g;
}

export function createEnemyMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'koopa') {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 14, 12),
      new THREE.MeshLambertMaterial({ color: '#22c55e', emissive: '#15803d', emissiveIntensity: 0.15 }),
    );
    shell.scale.set(0.95, 1.05, 1.12);
    shell.position.y = 0.62;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.08, 8, 16),
      new THREE.MeshLambertMaterial({ color: '#f8fafc' }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.42;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.38, 0.42),
      new THREE.MeshLambertMaterial({ color: '#facc15' }),
    );
    head.position.set(0, 0.88, 0.46);
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#111827' });
    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.04), eyeMat);
    eL.position.set(-0.1, 0.94, 0.68);
    const eR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.04), eyeMat);
    eR.position.set(0.1, 0.94, 0.68);
    const footMat = new THREE.MeshLambertMaterial({ color: '#ea580c' });
    const fL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.34), footMat);
    fL.position.set(-0.24, 0.12, 0.06);
    const fR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.34), footMat);
    fR.position.set(0.24, 0.12, 0.06);
    g.add(shell, rim, head, eL, eR, fL, fR);
    g.userData = { fL, fR };
  } else {
    // Classic Shroomie enemy (brown mushroom cap + angry brows + waddling shoes)
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(0.64, 0.68, 14),
      new THREE.MeshLambertMaterial({ color: '#9c4a1a' }),
    );
    cap.position.y = 0.84;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.32, 0.44, 12),
      new THREE.MeshLambertMaterial({ color: '#f6d1a4' }),
    );
    body.position.y = 0.42;
    const eyeW = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const eyeB = new THREE.MeshBasicMaterial({ color: '#111827' });
    for (const sx of [-0.14, 0.14]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.05), eyeW);
      w.position.set(sx, 0.56, 0.36);
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.06), eyeB);
      p.position.set(sx, 0.55, 0.38);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.06), eyeB);
      brow.position.set(sx, 0.66, 0.38);
      brow.rotation.z = sx < 0 ? -0.3 : 0.3;
      g.add(w, p, brow);
    }
    const footMat = new THREE.MeshLambertMaterial({ color: '#3b2314' });
    const fL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.36), footMat);
    fL.position.set(-0.22, 0.11, 0.04);
    const fR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.36), footMat);
    fR.position.set(0.22, 0.11, 0.04);
    g.add(cap, body, fL, fR);
    g.userData = { fL, fR };
  }
  return g;
}

export function createFlagpoleAndCastle(flagSpec, castlePos, texPack) {
  const group = new THREE.Group();

  // Flagpole base block
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 1.2, 1.4),
    new THREE.MeshLambertMaterial({ map: texPack.usedBlock }),
  );
  base.position.set(flagSpec.x, flagSpec.y + 0.6, flagSpec.z);

  // Tall white pole + golden finial sphere
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, flagSpec.height, 12),
    new THREE.MeshLambertMaterial({ color: '#f8fafc' }),
  );
  pole.position.set(flagSpec.x, flagSpec.y + 1.2 + flagSpec.height / 2, flagSpec.z);

  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 14, 14),
    new THREE.MeshStandardMaterial({ color: '#ffd426', emissive: '#f59e0b', emissiveIntensity: 0.45 }),
  );
  finial.position.set(flagSpec.x, flagSpec.y + 1.2 + flagSpec.height + 0.25, flagSpec.z);

  // Sliding Goal Flag
  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.35, 0.09),
    new THREE.MeshLambertMaterial({ color: '#ef4444', emissive: '#b91c1c', emissiveIntensity: 0.22 }),
  );
  const flagTopY = flagSpec.y + 1.2 + flagSpec.height - 0.85;
  flag.position.set(flagSpec.x + 1.25, flagTopY, flagSpec.z);

  const flagStar = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.35, 0),
    new THREE.MeshBasicMaterial({ color: '#ffd426' }),
  );
  flagStar.position.set(0, 0, 0.08);
  flag.add(flagStar);

  group.add(base, pole, finial, flag);

  // Iconic Brick Castle behind the flagpole
  const castle = new THREE.Group();
  const wallMat = new THREE.MeshLambertMaterial({ map: texPack.brick });
  const darkMat = new THREE.MeshBasicMaterial({ color: '#111827' });

  const mainWall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.2, 5.2), wallMat);
  mainWall.position.y = 2.6;
  const upperKeep = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.0, 3.8), wallMat);
  upperKeep.position.y = 6.5;
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.8, 0.4), darkMat);
  door.position.set(0, 1.4, 2.5);
  castle.add(mainWall, upperKeep, door);

  // Battlements / Crenellations
  for (let i = -3; i <= 3; i += 1.5) {
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.9, 0.95), wallMat);
    merlon.position.set(i, 5.55, 2.15);
    castle.add(merlon);
  }
  for (let i = -1.6; i <= 1.6; i += 1.6) {
    const topM = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.8, 0.85), wallMat);
    topM.position.set(i, 8.3, 1.45);
    castle.add(topM);
  }

  castle.position.set(castlePos.x, castlePos.y, castlePos.z);
  group.add(castle);

  return { group, flag, flagTopY, flagBottomY: flagSpec.y + 1.9 };
}

export function createCheckpointMesh(pos) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 3.6, 10),
    new THREE.MeshLambertMaterial({ color: '#e2e8f0' }),
  );
  pole.position.y = 1.8;
  const mat = new THREE.MeshLambertMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.25 });
  const banner = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 0.08), mat);
  banner.position.set(0.75, 2.9, 0);
  g.add(pole, banner);
  g.position.set(pos.x, pos.y, pos.z);
  return { group: g, banner, bannerMat: mat };
}

export function createFirstPersonHand() {
  const handGroup = new THREE.Group();
  const sleeveMat = new THREE.MeshLambertMaterial({ color: '#ef233c' });
  const gloveMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const goldMat = new THREE.MeshLambertMaterial({ color: '#ffd426', emissive: '#f59e0b', emissiveIntensity: 0.25 });

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.34), sleeveMat);
  arm.position.set(0, -0.02, 0.18);
  const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.05), goldMat);
  cuff.position.set(0, -0.02, 0.02);
  const fist = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 0.17), gloveMat);
  fist.position.set(0, -0.01, -0.08);
  const fireOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 10, 10),
    new THREE.MeshBasicMaterial({ color: '#ff7700' }),
  );
  fireOrb.position.set(0, 0.08, -0.14);
  fireOrb.visible = false;

  handGroup.add(arm, cuff, fist, fireOrb);
  handGroup.position.set(0.46, -0.36, -0.62);
  handGroup.userData = { sleeveMat, fireOrb, basePos: handGroup.position.clone() };
  return handGroup;
}
