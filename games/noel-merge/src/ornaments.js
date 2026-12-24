/**
 * Noel Merge — 11 Glossy Hand-Painted Christmas Ornament Tiers
 * Pre-renders crisp high-DPI circular holiday baubles with spherical specular shading,
 * festive motifs, and adorable cozy expressions.
 */

export const ORNAMENT_TIERS = [
  { tier: 0, name: 'Peppermint',    emoji: '🍬', r: 19,  points: 2,    bg1: '#fecdd3', bg2: '#e11d48', rim: '#ffffff' },
  { tier: 1, name: 'Gingerbread',   emoji: '🍪', r: 25,  points: 6,    bg1: '#fcd34d', bg2: '#b45309', rim: '#fef3c7' },
  { tier: 2, name: 'Jingle Bell',   emoji: '🔔', r: 32,  points: 14,   bg1: '#fef08a', bg2: '#d97706', rim: '#fffbeb' },
  { tier: 3, name: 'Stocking',      emoji: '🧦', r: 40,  points: 28,   bg1: '#fca5a5', bg2: '#b91c1c', rim: '#fef08a' },
  { tier: 4, name: 'Holly Wreath',  emoji: '🎀', r: 49,  points: 56,   bg1: '#6ee7b7', bg2: '#047857', rim: '#fde047' },
  { tier: 5, name: 'Snowman',       emoji: '⛄', r: 58,  points: 110,  bg1: '#e0f2fe', bg2: '#0284c7', rim: '#ffffff' },
  { tier: 6, name: 'Gift Box',      emoji: '🎁', r: 68,  points: 220,  bg1: '#f472b6', bg2: '#9d174d', rim: '#fde047' },
  { tier: 7, name: 'Rudolph',       emoji: '🦌', r: 79,  points: 420,  bg1: '#fdba74', bg2: '#9a3412', rim: '#fde047' },
  { tier: 8, name: 'Star Sleigh',   emoji: '🛷', r: 91,  points: 800,  bg1: '#c4b5fd', bg2: '#6d28d9', rim: '#fef08a' },
  { tier: 9, name: 'Noel Tree',     emoji: '🎄', r: 104, points: 1500, bg1: '#86efac', bg2: '#15803d', rim: '#fde047' },
  { tier: 10, name: 'Jolly Santa',  emoji: '🎅', r: 118, points: 3000, bg1: '#fde047', bg2: '#dc2626', rim: '#ffffff' },
];

export function buildOrnamentSprites() {
  return ORNAMENT_TIERS.map((t) => {
    const pad = 6;
    const size = (t.r + pad) * 2;
    const dpr = 2;
    const c = document.createElement('canvas');
    c.width = size * dpr;
    c.height = size * dpr;
    const ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const r = t.r;

    // Glossy spherical ornament base gradient
    const g = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.32, r * 0.12, cx, cy, r);
    g.addColorStop(0, t.bg1);
    g.addColorStop(0.72, t.bg2);
    g.addColorStop(1, '#1e0b14');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle candy-cane stripe / snowflake decorative ring inside larger baubles
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = Math.max(2, r * 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
    ctx.stroke();

    // Specular glass highlight crescent
    const hl = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.38, 1, cx - r * 0.34, cy - r * 0.38, r * 0.45);
    hl.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    hl.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = hl;
    ctx.beginPath();
    ctx.arc(cx - r * 0.34, cy - r * 0.38, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Gold/white festive rim
    ctx.strokeStyle = t.rim;
    ctx.lineWidth = Math.max(2.2, r * 0.055);
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1.2, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp holiday emblem centered in ornament
    ctx.font = `${Math.round(r * 1.05)}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.emoji, cx, cy + r * 0.05);

    // Subtle tier sparkle on top tiers
    if (t.tier >= 8) {
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(cx + r * 0.48, cy - r * 0.46, Math.max(3, r * 0.06), 0, Math.PI * 2);
      ctx.fill();
    }

    return c;
  });
}
