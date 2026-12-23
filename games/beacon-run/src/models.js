/**
 * Beacon Run — Realistic PBR Textures, Sculpted Human Scout,
 * Guardian Beasts, Arched Great Wall Watchtowers & Craggy Mountain Ranges.
 */

import * as THREE from '../vendor/three.module.min.js';

function makeCanvasTex(size, drawFn, repX = 1, repY = 1, isColor = true) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  return tex;
}

function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Generates paired realistic Diffuse + Bump textures for weathered Great Wall stone,
 * kiln-fired Ming bricks, Chinese ceramic roof tiles, aged timber, and lamellar scale armor.
 */
export function createWallTextures() {
  // 1. Weathered Granite Flagstone (Diffuse + Bump)
  const drawFlagstone = (ctx, s, isBump) => {
    ctx.fillStyle = isBump ? '#222222' : '#4a4742';
    ctx.fillRect(0, 0, s, s);

    const rows = 4;
    const cols = 3;
    const rowH = s / rows;
    const colW = s / cols;

    for (let r = 0; r < rows; r += 1) {
      const off = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c += 1) {
        const x = c * colW + off;
        const y = r * rowH;
        const rnd = hash2(r * 7 + c, r * 13);
        const lum = Math.round(134 + rnd * 28);
        if (isBump) {
          ctx.fillStyle = `rgb(${195 + Math.round(rnd * 45)}, ${195 + Math.round(rnd * 45)}, ${195 + Math.round(rnd * 45)})`;
        } else {
          ctx.fillStyle = `rgb(${lum + 6}, ${lum + 2}, ${lum - 5})`;
        }
        ctx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

        // Micro stone speckles & grit
        for (let k = 0; k < 22; k += 1) {
          const sx = x + 5 + hash2(k + c * 3, r * 5) * (colW - 10);
          const sy = y + 5 + hash2(r * 9, k + c * 7) * (rowH - 10);
          const sz = 2 + hash2(k, r + c) * 4;
          ctx.fillStyle = isBump
            ? (k % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(60,60,60,0.25)')
            : (k % 3 === 0 ? 'rgba(72,66,58,0.22)' : 'rgba(218,210,196,0.16)');
          ctx.fillRect(sx, sy, sz, sz);
        }

        // Subtle weathering moss tucked along mortar edges
        if (!isBump && rnd > 0.68) {
          ctx.fillStyle = 'rgba(72, 92, 54, 0.28)';
          ctx.fillRect(x + 3, y + 3, colW * 0.35, 8);
        }
      }
    }
  };

  const flagstone = makeCanvasTex(256, (ctx, s) => drawFlagstone(ctx, s, false), 1, 2, true);
  const flagstoneBump = makeCanvasTex(256, (ctx, s) => drawFlagstone(ctx, s, true), 1, 2, false);

  // 2. Ming Dynasty Grey-Ochre Kiln Brick Wall (Diffuse + Bump)
  const drawBrick = (ctx, s, isBump) => {
    ctx.fillStyle = isBump ? '#181818' : '#3f3d39';
    ctx.fillRect(0, 0, s, s);
    const rows = 8;
    const cols = 4;
    const rh = s / rows;
    const cw = s / cols;
    for (let r = 0; r < rows; r += 1) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c += 1) {
        const x = c * cw + off;
        const y = r * rh;
        const rnd = hash2(c * 11 + r, r * 5);
        const v = Math.round(104 + rnd * 34);
        ctx.fillStyle = isBump
          ? `rgb(${190 + Math.round(rnd * 55)}, ${190 + Math.round(rnd * 55)}, ${190 + Math.round(rnd * 55)})`
          : `rgb(${v + 8}, ${v + 4}, ${v - 2})`;
        ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
      }
    }
    if (!isBump) {
      // Subtle vertical rain-streak patina
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, 'rgba(30,28,24,0.22)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(25,22,18,0.26)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
    }
  };

  const brickSide = makeCanvasTex(256, (ctx, s) => drawBrick(ctx, s, false), 2, 2, true);
  const brickBump = makeCanvasTex(256, (ctx, s) => drawBrick(ctx, s, true), 2, 2, false);

  // 3. Aged Carved Timber & Crimson Lacquer Beam
  const drawWood = (ctx, s, isBump) => {
    ctx.fillStyle = isBump ? '#999999' : '#6e2314';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 3) {
      const rnd = hash2(y, 19);
      ctx.fillStyle = isBump
        ? `rgba(${110 + Math.round(rnd * 110)}, ${110 + Math.round(rnd * 110)}, ${110 + Math.round(rnd * 110)}, 0.5)`
        : `rgba(${88 + Math.round(rnd * 42)}, ${26 + Math.round(rnd * 16)}, ${14 + Math.round(rnd * 10)}, 0.7)`;
      ctx.fillRect(0, y, s, 3);
    }
    if (!isBump) {
      // Decorative gilded bronze border bands
      ctx.fillStyle = '#c8963e';
      ctx.fillRect(0, 8, s, 7);
      ctx.fillRect(0, s - 15, s, 7);
    }
  };
  const woodBeam = makeCanvasTex(128, (ctx, s) => drawWood(ctx, s, false), 2, 1, true);
  const woodBump = makeCanvasTex(128, (ctx, s) => drawWood(ctx, s, true), 2, 1, false);

  // 4. Scalloped Chinese Ceramic Roof Tiles (筒瓦)
  const drawRoof = (ctx, s, isBump) => {
    ctx.fillStyle = isBump ? '#333333' : '#2d343e';
    ctx.fillRect(0, 0, s, s);
    const cols = 8;
    const cw = s / cols;
    for (let c = 0; c < cols; c += 1) {
      const grad = ctx.createLinearGradient(c * cw, 0, (c + 1) * cw, 0);
      if (isBump) {
        grad.addColorStop(0, '#303030');
        grad.addColorStop(0.5, '#f0f0f0');
        grad.addColorStop(1, '#303030');
      } else {
        grad.addColorStop(0, '#1f242c');
        grad.addColorStop(0.45, '#4c5664');
        grad.addColorStop(1, '#1c2128');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(c * cw, 0, cw, s);
    }
    ctx.fillStyle = isBump ? 'rgba(0,0,0,0.45)' : 'rgba(10,12,16,0.38)';
    for (let y = 0; y < s; y += 24) ctx.fillRect(0, y, s, 3);
  };
  const roofTiles = makeCanvasTex(128, (ctx, s) => drawRoof(ctx, s, false), 3, 2, true);
  const roofBump = makeCanvasTex(128, (ctx, s) => drawRoof(ctx, s, true), 3, 2, false);

  // 5. Lamellar Iron & Crimson Scale Armor (札甲)
  const armorTex = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#5c1414';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 16) {
      for (let x = 0; x < s; x += 16) {
        const off = ((y / 16) % 2) * 8;
        ctx.fillStyle = '#8b1e1e';
        ctx.fillRect(x + off - 6, y + 2, 13, 12);
        ctx.strokeStyle = '#d4a348';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + off - 6, y + 2, 13, 12);
      }
    }
  }, 1, 1, true);

  return { flagstone, flagstoneBump, brickSide, brickBump, woodBeam, woodBump, roofTiles, roofBump, armorTex };
}

/**
 * Painterly Realistic Golden-Hour Mountain Sunset Sky with Soft Sun Glow & Clouds
 */
export function makeSunsetSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#13203d');
  g.addColorStop(0.26, '#363b61');
  g.addColorStop(0.52, '#8b4f56');
  g.addColorStop(0.74, '#da834d');
  g.addColorStop(0.90, '#f4c078');
  g.addColorStop(1.0, '#fce0aa');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Warm sun atmospheric bloom near horizon
  const sunG = ctx.createRadialGradient(256, 360, 12, 256, 360, 185);
  sunG.addColorStop(0, 'rgba(255, 248, 215, 0.85)');
  sunG.addColorStop(0.3, 'rgba(255, 198, 120, 0.42)');
  sunG.addColorStop(1, 'rgba(255, 150, 80, 0)');
  ctx.fillStyle = sunG;
  ctx.fillRect(0, 0, 512, 512);

  // Wispy painted sunset cirrus clouds
  for (let i = 0; i < 16; i += 1) {
    const cx = (i * 97) % 512;
    const cy = 175 + ((i * 53) % 165);
    const rw = 48 + (i % 4) * 28;
    const rh = 7 + (i % 3) * 5;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rw);
    cg.addColorStop(0, 'rgba(255, 216, 168, 0.34)');
    cg.addColorStop(1, 'rgba(255, 170, 120, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Anatomically Sculpted Realistic Border Scout Runner (ZERO Minecraft cubes!)
 * Tapered limbs, lamellar scale armor, curved woven bamboo douli hat, flowing segmented cape.
 */
export function createScoutMesh(texPack) {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const armorMat = new THREE.MeshStandardMaterial({
    map: texPack?.armorTex || null,
    color: '#a32626',
    roughness: 0.48,
    metalness: 0.28,
  });
  const darkSilk = new THREE.MeshStandardMaterial({ color: '#1e2430', roughness: 0.82, metalness: 0.05 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: '#4a2c18', roughness: 0.72, metalness: 0.08 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: '#d4a348', roughness: 0.34, metalness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#e6b894', roughness: 0.65, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#181412', roughness: 0.85 });
  const capeMat = new THREE.MeshStandardMaterial({
    color: '#9e1c1c',
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const hatMat = new THREE.MeshStandardMaterial({ color: '#c49a5c', roughness: 0.82, side: THREE.DoubleSide });

  const enableShadow = (m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // ---- Sculpted Tapered Legs ----
  const makeLeg = (xOff) => {
    const hip = new THREE.Group();
    hip.position.set(xOff, 0.88, 0);

    const thigh = enableShadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.28, 6, 12), darkSilk));
    thigh.position.y = -0.22;

    const shin = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.072, 0.42, 12), leatherMat));
    shin.position.y = -0.58;

    const greave = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.082, 0.24, 12), bronzeMat));
    greave.position.y = -0.56;

    const boot = enableShadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.14, 6, 10), leatherMat));
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, -0.81, -0.05);

    hip.add(thigh, shin, greave, boot);
    return hip;
  };
  const legL = makeLeg(-0.145);
  const legR = makeLeg(0.145);

  // ---- Anatomically Tapered Torso & Lamellar Armor ----
  const pelvis = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.24, 14), armorMat));
  pelvis.position.y = 0.94;

  const waist = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.26, 14), leatherMat));
  waist.position.y = 1.12;

  const belt = enableShadow(new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.036, 8, 18), bronzeMat));
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 1.04;

  const chest = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.21, 0.44, 16), armorMat));
  chest.scale.set(1.06, 1, 0.78);
  chest.position.y = 1.38;

  // Sculpted Bronze Shoulder Pauldrons
  const pauldronL = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), bronzeMat));
  pauldronL.position.set(-0.31, 1.54, 0);
  pauldronL.rotation.z = 0.35;
  const pauldronR = pauldronL.clone();
  pauldronR.position.x = 0.31;
  pauldronR.rotation.z = -0.35;

  // ---- Tapered Arms & Bracers ----
  const makeArm = (xOff) => {
    const sh = new THREE.Group();
    sh.position.set(xOff, 1.5, 0);
    const upper = enableShadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.22, 6, 10), darkSilk));
    upper.position.y = -0.17;
    const bracer = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.06, 0.24, 10), bronzeMat));
    bracer.position.y = -0.4;
    const hand = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), skinMat));
    hand.position.y = -0.55;
    sh.add(upper, bracer, hand);
    return sh;
  };
  const armL = makeArm(-0.33);
  const armR = makeArm(0.33);

  // ---- Sculpted Head, Neck, Hair Bun & Curved Woven Douli Hat (LatheGeometry) ----
  const neck = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.14, 10), skinMat));
  neck.position.y = 1.65;

  const head = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 14), skinMat));
  head.scale.set(0.92, 1.06, 0.96);
  head.position.y = 1.8;

  const hairCap = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.172, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat));
  hairCap.position.set(0, 1.82, 0.01);

  const hairBun = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), hairMat));
  hairBun.position.set(0, 1.83, 0.17);

  // Smooth curved bamboo douli hat profile via LatheGeometry
  const hatPts = [
    new THREE.Vector2(0.0, 0.25),
    new THREE.Vector2(0.08, 0.22),
    new THREE.Vector2(0.22, 0.14),
    new THREE.Vector2(0.42, 0.05),
    new THREE.Vector2(0.56, 0.0),
  ];
  const hat = enableShadow(new THREE.Mesh(new THREE.LatheGeometry(hatPts, 24), hatMat));
  hat.position.set(0, 1.88, 0);
  const hatCrown = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), bronzeMat));
  hatCrown.position.y = 2.13;

  // ---- Carved Jade Imperial Scroll Strapped on Back ----
  const scrollGroup = new THREE.Group();
  const scrollTube = enableShadow(new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.068, 0.62, 14),
    new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#059669', emissiveIntensity: 0.55, roughness: 0.22, metalness: 0.2 }),
  ));
  const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.06, 12), bronzeMat);
  capT.position.y = 0.32;
  const capB = capT.clone();
  capB.position.y = -0.32;
  scrollGroup.add(scrollTube, capT, capB);
  scrollGroup.rotation.z = 0.62;
  scrollGroup.position.set(0, 1.38, 0.22);

  // ---- Multi-Segment Flowing Silk Cape (crisp billowing cloth ribbon!) ----
  const cape = new THREE.Group();
  cape.position.set(0, 1.54, 0.21);
  const capeSegs = [];
  let parentSeg = cape;
  for (let i = 0; i < 4; i += 1) {
    const seg = new THREE.Group();
    if (i > 0) seg.position.set(0, -0.23, 0.02);
    const w = 0.46 + i * 0.05;
    const panel = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, 0.035), capeMat));
    panel.position.y = -0.125;
    seg.add(panel);
    parentSeg.add(seg);
    capeSegs.push(seg);
    parentSeg = seg;
  }

  // Jade Shield aura & Dragon Flame Dash aura
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.22, 22, 18),
    new THREE.MeshPhysicalMaterial
      ? new THREE.MeshStandardMaterial({ color: '#34d399', emissive: '#059669', emissiveIntensity: 0.45, transparent: true, opacity: 0.26, roughness: 0.15 })
      : new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.24 }),
  );
  shieldMesh.position.y = 1.1;
  shieldMesh.visible = false;

  const flameMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 2.6, 16),
    new THREE.MeshBasicMaterial({ color: '#ff7b00', transparent: true, opacity: 0.42 }),
  );
  flameMesh.rotation.x = -Math.PI / 2;
  flameMesh.position.set(0, 1.1, -0.35);
  flameMesh.visible = false;

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.54, 20),
    new THREE.MeshBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.34 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;

  pivot.add(
    legL, legR, pelvis, waist, belt, chest, pauldronL, pauldronR,
    armL, armR, neck, head, hairCap, hairBun, hat, hatCrown,
    scrollGroup, cape, shieldMesh, flameMesh,
  );
  root.add(shadow);

  return { root, pivot, legL, legR, armL, armR, cape, capeSegs, shieldMesh, flameMesh, shadow };
}

/**
 * Realistic Sculpted Ancient Bronze Guardian Lions (青铜镇关石狮兽)
 */
export function createPursuerPack() {
  const pack = new THREE.Group();
  const obsidianMat = new THREE.MeshStandardMaterial({ color: '#2b2d33', roughness: 0.62, metalness: 0.35 });
  const agedBronze = new THREE.MeshStandardMaterial({ color: '#8a6234', roughness: 0.42, metalness: 0.72 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#ff3b1f' });

  const beasts = [];
  const offsets = [
    { x: 0, z: 0, s: 1.06 },
    { x: -1.48, z: 0.9, s: 0.92 },
    { x: 1.48, z: 0.9, s: 0.92 },
  ];

  for (const off of offsets) {
    const g = new THREE.Group();

    // Muscular arched quadruped body
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.48, 14, 12), obsidianMat);
    chest.scale.set(0.95, 0.92, 1.15);
    chest.position.set(0, 0.84, -0.28);
    chest.castShadow = true;

    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), obsidianMat);
    haunch.scale.set(0.88, 0.86, 1.1);
    haunch.position.set(0, 0.78, 0.38);
    haunch.castShadow = true;

    const spine = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.62, 6, 12), obsidianMat);
    spine.rotation.x = Math.PI / 2;
    spine.position.set(0, 0.82, 0.05);

    // Sculpted Bronze Mane Ruff
    const mane = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.14, 10, 16), agedBronze);
    mane.position.set(0, 0.96, -0.58);

    // Snarling Lion Head + Curved Bronze Horns
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), obsidianMat);
    head.scale.set(0.95, 0.88, 1.08);
    head.position.set(0, 1.02, -0.84);

    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.16, 6, 10), agedBronze);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.94, -1.08);

    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeMat);
      eye.position.set(sx * 0.14, 1.08, -1.1);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.38, 8), agedBronze);
      horn.position.set(sx * 0.2, 1.32, -0.78);
      horn.rotation.z = -sx * 0.35;
      horn.rotation.x = -0.35;
      g.add(eye, horn);
    }

    // 4 Articulated Bounding Limbs
    const legs = [];
    for (const [lx, lz] of [[-0.32, -0.46], [0.32, -0.46], [-0.28, 0.44], [0.28, 0.44]]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.66, lz);
      const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.38, 6, 10), agedBronze);
      limb.position.y = -0.28;
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), obsidianMat);
      paw.scale.set(1, 0.65, 1.25);
      paw.position.set(0, -0.54, -0.05);
      leg.add(limb, paw);
      g.add(leg);
      legs.push({ leg, isFront: lz < 0 });
    }

    // Curled Bronze Tail
    const tail = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 14, Math.PI * 1.2), agedBronze);
    tail.rotation.y = Math.PI / 2;
    tail.position.set(0, 1.02, 0.72);

    g.add(chest, haunch, spine, mane, head, snout, tail);
    g.scale.setScalar(off.s);
    g.position.set(off.x, 0, off.z);
    pack.add(g);
    beasts.push({ group: g, legs, phase: Math.random() * 6 });
  }
  return { pack, beasts };
}

/**
 * Ancient Chinese Square-Hole Brass Coin (开元通宝) with realistic metallic sheen
 */
export function createBrassCoinMesh() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: '#f2c14e',
    emissive: '#b45309',
    emissiveIntensity: 0.32,
    metalness: 0.78,
    roughness: 0.24,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.105, 10, 20), mat);
  const innerRim = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.23, 0.12), new THREE.MeshStandardMaterial({ color: '#63320d', roughness: 0.7 }));
  g.add(ring, innerRim);
  return g;
}

/**
 * Ancient Relic Power-Up Orb (Jade Magnet, Jade Shield, Dragon Flame Dash)
 */
export function createPowerUpMesh(kind) {
  const palette = { magnet: '#38bdf8', shield: '#10b981', dash: '#f97316' };
  const col = palette[kind] || '#facc15';
  const g = new THREE.Group();
  const orb = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.42, 1),
    new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.65, roughness: 0.18, metalness: 0.45 }),
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.055, 10, 24),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#d97706', emissiveIntensity: 0.4, metalness: 0.75, roughness: 0.25 }),
  );
  g.add(orb, ring);
  return g;
}

/**
 * Authentic Ming Dynasty Great Wall Watchtower Corner (敌楼)
 * Thick weathered brick walls, crimson lacquer pillars, sweeping curved tile roof (歇山顶飞檐) & silk lanterns!
 */
export function createWatchtowerCorner(width, texPack, openLeft, openRight) {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: texPack.brickSide,
    bumpMap: texPack.brickBump,
    bumpScale: 0.08,
    roughness: 0.88,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    map: texPack.flagstone,
    bumpMap: texPack.flagstoneBump,
    bumpScale: 0.06,
    roughness: 0.84,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: texPack.roofTiles,
    bumpMap: texPack.roofBump,
    bumpScale: 0.09,
    color: '#6e7b8f',
    emissive: '#1e2530',
    emissiveIntensity: 0.45,
    roughness: 0.52,
    metalness: 0.22,
    side: THREE.DoubleSide,
  });
  const crimsonWood = new THREE.MeshStandardMaterial({
    map: texPack.woodBeam,
    bumpMap: texPack.woodBump,
    bumpScale: 0.04,
    roughness: 0.58,
  });
  const goldTrim = new THREE.MeshStandardMaterial({ color: '#e6b44c', roughness: 0.32, metalness: 0.76 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#ff4238',
    emissive: '#ff3300',
    emissiveIntensity: 0.9,
    roughness: 0.4,
  });

  // Heavy masonry tower foundation
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(width, 6.0, width),
    [stoneMat, stoneMat, floorMat, stoneMat, stoneMat, stoneMat],
  );
  deck.position.y = -3.0;
  deck.receiveShadow = true;
  g.add(deck);

  // Back fortified brick wall with battlements
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(width, 2.3, 0.85), stoneMat);
  backWall.position.set(0, 1.15, -width / 2 + 0.42);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  g.add(backWall);

  if (!openLeft) {
    const leftBlock = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.3, width), stoneMat);
    leftBlock.position.set(-width / 2 + 0.42, 1.15, 0);
    leftBlock.castShadow = true;
    g.add(leftBlock);
  }
  if (!openRight) {
    const rightBlock = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.3, width), stoneMat);
    rightBlock.position.set(width / 2 - 0.42, 1.15, 0);
    rightBlock.castShadow = true;
    g.add(rightBlock);
  }

  // 4 Cylindrical Crimson Lacquer Pillars with Stone Bases & Brackets (斗拱)
  const off = width / 2 - 0.55;
  for (const [cx, cz] of [[-off, -off], [off, -off], [-off, off], [off, off]]) {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.45, 12), stoneMat);
    plinth.position.set(cx, 0.225, cz);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 5.1, 14), crimsonWood);
    col.position.set(cx, 2.95, cz);
    col.castShadow = true;
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.68), goldTrim);
    bracket.position.set(cx, 5.38, cz);
    g.add(plinth, col, bracket);
  }

  // Traditional Curved Chinese Sweeping Pagoda Roof via LatheGeometry!
  const eavePts = [
    new THREE.Vector2(0.0, 2.2),
    new THREE.Vector2(1.4, 1.4),
    new THREE.Vector2(3.1, 0.62),
    new THREE.Vector2(4.65, 0.08),
    new THREE.Vector2(5.15, 0.24), // Upturned eaves (飞檐)!
  ];
  const roofGeo = new THREE.LatheGeometry(eavePts, 4);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 5.45;
  roof.castShadow = true;
  g.add(roof);

  // Ornamental Ridge Finial
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), goldTrim);
  finial.position.y = 7.75;
  g.add(finial);

  // Ribbed Silk Red Lanterns & Golden Direction Beacons
  const addDirectionBeacon = (dirX) => {
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), lanternMat);
    lantern.scale.set(1.0, 1.25, 1.0);
    lantern.position.set(dirX * (width / 2 - 0.35), 4.15, 0);
    const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.1, 10), goldTrim);
    capT.position.set(dirX * (width / 2 - 0.35), 4.56, 0);
    const chevron = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.9, 8), goldTrim);
    chevron.rotation.z = dirX < 0 ? Math.PI / 2 : -Math.PI / 2;
    chevron.position.set(dirX * 1.45, 2.7, -width / 2 + 1.0);
    g.add(lantern, capT, chevron);
  };
  if (openLeft) addDirectionBeacon(-1);
  if (openRight) addDirectionBeacon(1);

  return g;
}

/**
 * Realistic Great Wall Obstacles:
 *  - 'low_jump': Crossed Timber Cheval-de-Frise (拒马桩) + Iron Fire Cauldron
 *  - 'high_slide': Crimson Carved Gatehouse Beam & Hanging Silk War Banner
 *  - 'pillar': Stacked Siege Barrels & Weathered Masonry Rubble Column
 */
export function createObstacleMesh(kind, width, texPack) {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: texPack.woodBeam,
    bumpMap: texPack.woodBump,
    bumpScale: 0.05,
    roughness: 0.72,
  });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.45, metalness: 0.72 });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: texPack.brickSide,
    bumpMap: texPack.brickBump,
    bumpScale: 0.07,
    roughness: 0.88,
  });

  if (kind === 'low_jump') {
    // Authentic horizontal timber cheval-de-frise log + crossed wooden stakes (拒马桩)
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, width - 1.1, 12), woodMat);
    log.rotation.z = Math.PI / 2;
    log.position.y = 0.56;
    log.castShadow = true;
    g.add(log);

    for (const sx of [-1.7, -0.55, 0.55, 1.7]) {
      for (const tilt of [-0.62, 0.62]) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 1.35, 8), woodMat);
        stake.position.set(sx, 0.54, 0);
        stake.rotation.x = tilt;
        stake.castShadow = true;
        g.add(stake);
      }
    }

    // Center blazing iron signal brazier
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.26, 0.34, 12), ironMat);
    bowl.position.set(0, 0.78, 0);
    const flameOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.68, 10),
      new THREE.MeshBasicMaterial({ color: '#ff6a00', transparent: true, opacity: 0.88 }),
    );
    flameOuter.position.set(0, 1.24, 0);
    const flameInner = new THREE.Mesh(
      new THREE.ConeGeometry(0.17, 0.42, 8),
      new THREE.MeshBasicMaterial({ color: '#fff2a1' }),
    );
    flameInner.position.set(0, 1.14, 0);
    g.add(bowl, flameOuter, flameInner);
  } else if (kind === 'high_slide') {
    // Cylindrical Crimson Gate Posts + Carved Overhead Timber Beam + Silk War Banner
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 3.6, 12), woodMat);
      post.position.set(side * (width / 2 - 0.42), 1.8, 0);
      post.castShadow = true;
      g.add(post);
    }
    const mainBeam = new THREE.Mesh(new THREE.BoxGeometry(width - 0.6, 0.78, 0.62), woodMat);
    mainBeam.position.set(0, 2.38, 0);
    mainBeam.castShadow = true;
    const subBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, width - 0.8, 12), woodMat);
    subBeam.rotation.z = Math.PI / 2;
    subBeam.position.set(0, 1.56, 0);
    subBeam.castShadow = true;

    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.96),
      new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.75, side: THREE.DoubleSide }),
    );
    banner.position.set(0, 1.98, 0.35);
    const emblem = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.3, 18),
      new THREE.MeshBasicMaterial({ color: '#ffd426', side: THREE.DoubleSide }),
    );
    emblem.position.set(0, 1.98, 0.37);
    g.add(mainBeam, subBeam, banner, emblem);
  } else {
    // Weathered Stone Watch-Pillar + Wooden Garrison Barrel Stack
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 1.15, 12), stoneMat);
    base.position.y = 0.58;
    base.castShadow = true;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.66, 1.45, 12), stoneMat);
    upper.position.y = 1.82;
    upper.castShadow = true;
    const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.3, 0.32, 12), ironMat);
    brazier.position.y = 2.68;
    const ember = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 8),
      new THREE.MeshBasicMaterial({ color: '#ff7b00' }),
    );
    ember.position.y = 2.92;
    g.add(base, upper, brazier, ember);
  }
  return g;
}

/**
 * Realistic Craggy Displaced Mountain Range Ring with Vertex-Colored Rock, Pine Slopes & Valley Mist!
 * Replaces low-poly cones completely.
 */
export function createMountainRing() {
  const group = new THREE.Group();

  const buildRidgeBand = (innerR, outerR, heightScale, seed, lowCol, midCol, highCol) => {
    const segsAround = 72;
    const segsRadial = 14;
    const geo = new THREE.BufferGeometry();
    const positions = [];
    const colors = [];
    const indices = [];

    const cLow = new THREE.Color(lowCol);
    const cMid = new THREE.Color(midCol);
    const cHigh = new THREE.Color(highCol);
    const tmp = new THREE.Color();

    for (let r = 0; r <= segsRadial; r += 1) {
      const rf = r / segsRadial;
      const radius = innerR + (outerR - innerR) * rf;
      // Mountain ridge profile peaks in the middle of the ring and tapers smoothly at edges
      const ridgeEnvelope = Math.sin(rf * Math.PI);

      for (let a = 0; a <= segsAround; a += 1) {
        const ang = (a % segsAround) / segsAround * Math.PI * 2;
        const n1 = Math.sin(ang * 5 + seed) * 0.34 + Math.cos(ang * 8 - seed * 1.4) * 0.24;
        const n2 = Math.sin(ang * 13 + seed * 2.1) * 0.14 * Math.sin(rf * Math.PI);
        const n3 = Math.cos(ang * 21 - seed) * 0.07;
        const ridgeSharp = Math.pow(Math.abs(Math.sin(ang * 4 + seed * 0.6)), 1.4) * 0.32;
        const hNorm = Math.max(0, (0.48 + n1 + n2 + n3 + ridgeSharp) * ridgeEnvelope);
        const y = -26 + hNorm * heightScale;

        positions.push(Math.cos(ang) * radius, y, Math.sin(ang) * radius);

        if (hNorm < 0.42) {
          tmp.copy(cLow).lerp(cMid, hNorm / 0.42);
        } else {
          tmp.copy(cMid).lerp(cHigh, Math.min(1, (hNorm - 0.42) / 0.58));
        }
        colors.push(tmp.r, tmp.g, tmp.b);
      }
    }

    const rowStride = segsAround + 1;
    for (let r = 0; r < segsRadial; r += 1) {
      for (let a = 0; a < segsAround; a += 1) {
        const i0 = r * rowStride + a;
        const i1 = i0 + 1;
        const i2 = i0 + rowStride;
        const i3 = i2 + 1;
        indices.push(i0, i1, i2, i1, i3, i2);
      }
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    return new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
  };

  // Near rolling granite-and-pine Yan Mountains slopes (zero seam, natural silhouette!)
  group.add(buildRidgeBand(38, 108, 34, 1.2, '#243028', '#524b44', '#b08666'));
  // Distant hazy sunset mountain peaks
  group.add(buildRidgeBand(88, 175, 50, 4.7, '#34324a', '#78535c', '#d9936a'));

  // Soft glowing golden mist layer floating in the valley abyss beneath the Great Wall
  const mistGeo = new THREE.RingGeometry(12, 160, 48);
  mistGeo.rotateX(-Math.PI / 2);
  const mistMesh = new THREE.Mesh(
    mistGeo,
    new THREE.MeshBasicMaterial({
      color: '#e8a878',
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
    }),
  );
  mistMesh.position.y = -13.5;
  group.add(mistMesh);

  return group;
}
