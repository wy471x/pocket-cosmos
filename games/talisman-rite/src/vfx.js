/**
 * Talisman Rite — High-Contrast Moonlit Folklore Canvas VFX Engine
 * Renders ambient moonlight mist, drifting lantern embers, flying cinnabar paper talismans,
 * Five-Thunder lightning bolts, golden Bagua shields, peachwood sword arcs & floating popups.
 */

export class TalismanVfx {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.projectiles = [];
    this.bolts = [];
    this.slashes = [];
    this.rings = [];
    this.floats = [];
    this.flashAlpha = 0;
    this.flashColor = '#fde047';
    this.ambient = [];
    this.width = 1280;
    this.height = 720;
    this._seedAmbient();
    this.resize();
  }

  _seedAmbient() {
    this.ambient = [];
    for (let i = 0; i < 42; i += 1) {
      this.ambient.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.2 + Math.random() * 2.6,
        vx: (Math.random() - 0.5) * 0.015,
        vy: -0.008 - Math.random() * 0.018,
        phase: Math.random() * Math.PI * 2,
        warm: i % 3 === 0,
      });
    }
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(320, rect.width || window.innerWidth);
    this.height = Math.max(240, rect.height || window.innerHeight);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  spawnTalismanThrow(x0, y0, x1, y1, onImpact = null) {
    this.projectiles.push({
      x0, y0, x1, y1,
      t: 0,
      dur: 0.34,
      onImpact,
    });
  }

  spawnSwordSlash(x, y) {
    this.slashes.push({ x, y, life: 0.32, maxLife: 0.32, angle: -0.55, color: '#fde047' });
    this._burst(x, y, '#facc15', 16, 220);
    this._burst(x, y, '#ef4444', 8, 150);
  }

  spawnClawStrike(x, y) {
    this.slashes.push({ x, y, life: 0.34, maxLife: 0.34, angle: 0.6, color: '#38bdf8' });
    this.slashes.push({ x: x + 16, y: y - 10, life: 0.34, maxLife: 0.34, angle: 0.6, color: '#ef4444' });
    this._burst(x, y, '#ef4444', 18, 210);
    this.flashAlpha = 0.28;
    this.flashColor = '#dc2626';
  }

  spawnThunderStrike(x, y) {
    const pts = [];
    const segs = 9;
    for (let i = 0; i <= segs; i += 1) {
      const f = i / segs;
      pts.push({
        x: x + (i === 0 || i === segs ? 0 : (Math.random() - 0.5) * 44),
        y: y * f,
      });
    }
    this.bolts.push({ pts, life: 0.42, maxLife: 0.42 });
    this._burst(x, y, '#38bdf8', 22, 260);
    this._burst(x, y, '#fde047', 16, 200);
    this.flashAlpha = 0.36;
    this.flashColor = '#bae6fd';
  }

  spawnBaguaShield(x, y) {
    this.rings.push({ x, y, life: 0.65, maxLife: 0.65, r0: 28, r1: 118, color: '#facc15' });
    this._burst(x, y, '#fde047', 14, 140);
  }

  spawnRiceBurst(x, y) {
    this._burst(x, y, '#f8fafc', 26, 230);
    this._burst(x, y, '#fde047', 10, 160);
  }

  spawnFloatText(x, y, text, color = '#fde047') {
    this.floats.push({
      x: x + (Math.random() - 0.5) * 26,
      y,
      text,
      color,
      life: 1.05,
      maxLife: 1.05,
    });
  }

  _burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.65) * speed;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        r: 2 + Math.random() * 3.8,
        color,
        life: 0.38 + Math.random() * 0.34,
        maxLife: 0.72,
      });
    }
  }

  stepAndRender(dt, time) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. Ambient moonlit spirit fireflies & warm lantern embers
    for (const a of this.ambient) {
      a.x = (a.x + a.vx * dt + 1) % 1;
      a.y = (a.y + a.vy * dt + 1) % 1;
      const px = a.x * this.width;
      const py = a.y * this.height;
      const alpha = 0.25 + 0.38 * Math.sin(time * 2.4 + a.phase);
      ctx.fillStyle = a.warm
        ? `rgba(251, 191, 36, ${alpha.toFixed(2)})`
        : `rgba(125, 211, 252, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, a.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Flying yellow-and-cinnabar paper talismans
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const p = this.projectiles[i];
      p.t += dt;
      const u = Math.min(1, p.t / p.dur);
      const ease = 1 - Math.pow(1 - u, 2);
      const cx = p.x0 + (p.x1 - p.x0) * ease;
      const cy = p.y0 + (p.y1 - p.y0) * ease - Math.sin(u * Math.PI) * 58;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(u * Math.PI * 3.5);
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-10, -22, 20, 44);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-7, -18, 14, 36);
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(0, 13);
      ctx.moveTo(-4, -4);
      ctx.lineTo(4, -4);
      ctx.moveTo(-4, 5);
      ctx.lineTo(4, 5);
      ctx.stroke();
      ctx.restore();

      if (Math.random() < 0.7) {
        this.particles.push({
          x: cx, y: cy,
          vx: (Math.random() - 0.5) * 40,
          vy: (Math.random() - 0.5) * 40,
          r: 2.5,
          color: Math.random() < 0.5 ? '#fde047' : '#ef4444',
          life: 0.22,
          maxLife: 0.22,
        });
      }

      if (u >= 1) {
        this._burst(p.x1, p.y1, '#fde047', 18, 220);
        this._burst(p.x1, p.y1, '#ef4444', 12, 180);
        if (p.onImpact) p.onImpact();
        this.projectiles.splice(i, 1);
      }
    }

    // 3. Five-Thunder lightning bolts
    for (let i = this.bolts.length - 1; i >= 0; i -= 1) {
      const b = this.bolts[i];
      b.life -= dt;
      const a = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.strokeStyle = `rgba(186, 230, 253, ${a})`;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 22;
      ctx.lineWidth = 5 * a + 1;
      ctx.beginPath();
      b.pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 251, 235, ${a})`;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      if (b.life <= 0) this.bolts.splice(i, 1);
    }

    // 4. Sword / Claw slash arcs
    for (let i = this.slashes.length - 1; i >= 0; i -= 1) {
      const s = this.slashes[i];
      s.life -= dt;
      const a = Math.max(0, s.life / s.maxLife);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = a;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 18;
      ctx.lineWidth = 8 * a;
      ctx.beginPath();
      ctx.arc(0, 0, 74, -1.1, 1.1);
      ctx.stroke();
      ctx.restore();
      if (s.life <= 0) this.slashes.splice(i, 1);
    }

    // 5. Golden Bagua octagonal ward rings
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i];
      r.life -= dt;
      const u = 1 - Math.max(0, r.life / r.maxLife);
      const rad = r.r0 + (r.r1 - r.r0) * u;
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(u * 1.4);
      ctx.globalAlpha = 1 - u;
      ctx.strokeStyle = r.color;
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 18;
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let k = 0; k < 8; k += 1) {
        const ang = (k / 8) * Math.PI * 2;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
      if (r.life <= 0) this.rings.splice(i, 1);
    }

    // 6. Spark & rice particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy += 320 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const a = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    ctx.globalAlpha = 1;

    // 7. Floating damage / block / status numbers
    for (let i = this.floats.length - 1; i >= 0; i -= 1) {
      const f = this.floats[i];
      f.life -= dt;
      f.y -= 48 * dt;
      const a = Math.min(1, (f.life / f.maxLife) * 1.6);
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = '900 24px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#090d1a';
      ctx.lineWidth = 5;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
      if (f.life <= 0) this.floats.splice(i, 1);
    }

    // 8. Brief dramatic lightning / hit screen flash
    if (this.flashAlpha > 0.005) {
      ctx.fillStyle = this.flashColor;
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.globalAlpha = 1;
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
    }
  }
}
