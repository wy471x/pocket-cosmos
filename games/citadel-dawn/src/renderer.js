/**
 * Citadel Dawn — 2.5D Tactical Battlefield Renderer, Fog of War & Minimap
 */

import {
  BUILDING_DEFS,
  FACTIONS,
  FOG_CELL,
  FOG_COLS,
  FOG_ROWS,
  MAP_H,
  MAP_W,
  UNIT_DEFS,
} from './defs.js';

export class CitadelRenderer {
  constructor(canvas, minimapCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimapCanvas = minimapCanvas;
    this.mctx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
  }

  resize() {
    const parent = this.canvas.parentElement;
    const w = Math.max(320, parent ? parent.clientWidth : window.innerWidth);
    const h = Math.max(240, parent ? parent.clientHeight : window.innerHeight);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  render(sim, view) {
    const ctx = this.ctx;
    if (!ctx) return;
    const vw = this.canvas.width;
    const vh = this.canvas.height;
    const camX = Math.round(view.camX);
    const camY = Math.round(view.camY);

    ctx.save();
    ctx.fillStyle = '#14261c';
    ctx.fillRect(0, 0, vw, vh);

    ctx.translate(-camX, -camY);

    // 1. Painted Terrain & Strategic Cobblestone War-Road
    this._renderTerrain(ctx, camX, camY, vw, vh, sim.time);

    // 2. Gold Mines & Trees
    this._renderGoldMines(ctx, sim, camX, camY, vw, vh);
    this._renderTrees(ctx, sim, camX, camY, vw, vh);

    // 3. Buildings (respecting Fog of War: explored buildings stay visible, unexplored hidden)
    this._renderBuildings(ctx, sim, view.selectedIds);

    // 4. Units (live enemies only visible inside active vision!)
    this._renderUnits(ctx, sim, view.selectedIds);

    // 5. Projectiles, Spell Effects & Floating Popups
    this._renderProjectiles(ctx, sim);
    this._renderEffects(ctx, sim);

    // 6. Fog of War Layer
    this._renderFog(ctx, sim, camX, camY, vw, vh);

    // 7. Build Placement Ghost
    if (view.buildMode && view.mouseWorld) {
      this._renderBuildGhost(ctx, sim, view.buildMode, view.mouseWorld.x, view.mouseWorld.y);
    }

    // 8. Floating Popups above fog
    this._renderPopups(ctx, sim);

    ctx.restore();

    // 9. Screen-Space Selection Marquee Box
    if (view.dragBox) {
      const b = view.dragBox;
      ctx.save();
      ctx.fillStyle = 'rgba(103, 232, 249, 0.14)';
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 1.5;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.restore();
    }

    // 10. Minimap
    this._renderMinimap(sim, camX, camY, vw, vh);
  }

  _renderTerrain(ctx, camX, camY, vw, vh, time) {
    // Rich grassland tile pattern
    const tile = 80;
    const x0 = Math.floor(camX / tile) * tile;
    const y0 = Math.floor(camY / tile) * tile;
    for (let y = y0; y <= camY + vh + tile; y += tile) {
      for (let x = x0; x <= camX + vw + tile; x += tile) {
        const checker = ((x / tile + y / tile) & 1) === 0;
        ctx.fillStyle = checker ? '#1a3224' : '#1d3627';
        ctx.fillRect(x, y, tile, tile);
      }
    }

    // Diagonal tactical cobblestone road connecting Player Keep (320,1210) -> Mid (1100,760) -> AI Keep (1860,310)
    ctx.save();
    ctx.strokeStyle = 'rgba(120, 113, 98, 0.42)';
    ctx.lineWidth = 54;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(320, 1210);
    ctx.quadraticCurveTo(960, 920, 1100, 760);
    ctx.quadraticCurveTo(1320, 560, 1860, 310);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(168, 162, 146, 0.22)';
    ctx.lineWidth = 28;
    ctx.setLineDash([14, 18]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Shimmering alpine stream along upper-left & lower-right flanks
    ctx.strokeStyle = 'rgba(14, 116, 144, 0.52)';
    ctx.lineWidth = 36;
    ctx.beginPath();
    ctx.moveTo(0, 740);
    ctx.quadraticCurveTo(280, 620, 420, 0);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(1780, MAP_H);
    ctx.quadraticCurveTo(1920, 960, MAP_W, 780);
    ctx.stroke();

    ctx.strokeStyle = `rgba(125, 211, 252, ${(0.25 + Math.sin(time * 2.5) * 0.1).toFixed(2)})`;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, 740);
    ctx.quadraticCurveTo(280, 620, 420, 0);
    ctx.stroke();

    // Subtle map boundary frame
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, MAP_W - 8, MAP_H - 8);
    ctx.restore();
  }

  _renderGoldMines(ctx, sim, camX, camY, vw, vh) {
    for (const m of sim.goldMines) {
      if (m.x + 60 < camX || m.x - 60 > camX + vw || m.y + 60 < camY || m.y - 60 > camY + vh) continue;
      ctx.save();
      ctx.translate(m.x, m.y);
      // Stone quarry base
      ctx.fillStyle = '#44403c';
      ctx.beginPath();
      ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = m.gold > 0 ? '#facc15' : '#57534e';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Glowing gold ore veins
      if (m.gold > 0) {
        const pulse = 0.72 + Math.sin(sim.time * 3.5) * 0.28;
        ctx.fillStyle = `rgba(250, 204, 21, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(-14, 6);
        ctx.lineTo(-4, -14);
        ctx.lineTo(12, -8);
        ctx.lineTo(16, 10);
        ctx.lineTo(-4, 14);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fef9c3';
        ctx.font = '700 11px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${m.gold}G`, 0, m.radius + 15);
      }
      ctx.restore();
    }
  }

  _renderTrees(ctx, sim, camX, camY, vw, vh) {
    for (const t of sim.trees) {
      if (t.x + 30 < camX || t.x - 30 > camX + vw || t.y + 30 < camY || t.y - 30 > camY + vh) continue;
      ctx.save();
      ctx.translate(t.x, t.y);
      if (t.lumber <= 0) {
        // Chopped stump
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.arc(0, 4, 6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.beginPath();
        ctx.ellipse(4, 10, 14, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        // Trunk
        ctx.fillStyle = '#713f12';
        ctx.fillRect(-3, 2, 6, 10);
        // Layered emerald pine canopy
        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.arc(0, -2, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#166534';
        ctx.beginPath();
        ctx.arc(-2, -6, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(-4, -9, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _renderBuildings(ctx, sim, selectedIds) {
    for (const b of sim.buildings) {
      const fogVal = sim.fog[Math.min(FOG_ROWS - 1, Math.floor(b.y / FOG_CELL)) * FOG_COLS + Math.min(FOG_COLS - 1, Math.floor(b.x / FOG_CELL))];
      if (b.faction !== FACTIONS.PLAYER && fogVal === 0) continue;

      const isPlayer = b.faction === FACTIONS.PLAYER;
      const isSelected = selectedIds.includes(b.id);
      const factionColor = isPlayer ? '#38bdf8' : '#fb7185';
      const roofColor = b.flash > 0 ? '#ffffff' : isPlayer ? '#1e3a5f' : '#581c2e';

      ctx.save();
      ctx.translate(b.x, b.y);

      if (isSelected) {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(-b.w * 0.54, -b.h * 0.54, b.w * 1.08, b.h * 1.08);
      }

      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(-b.w * 0.48 + 6, -b.h * 0.48 + 8, b.w, b.h);

      // Base foundation
      ctx.globalAlpha = b.built ? 1 : 0.65;
      ctx.fillStyle = '#334155';
      ctx.fillRect(-b.w * 0.5, -b.h * 0.5, b.w, b.h);
      ctx.strokeStyle = factionColor;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-b.w * 0.5, -b.h * 0.5, b.w, b.h);

      // Architectural roof detail by building type
      ctx.fillStyle = roofColor;
      ctx.fillRect(-b.w * 0.38, -b.h * 0.38, b.w * 0.76, b.h * 0.76);

      if (b.type === 'keep') {
        // Citadel battlements & central golden spire
        ctx.fillStyle = factionColor;
        ctx.fillRect(-b.w * 0.5, -b.h * 0.5, 16, 16);
        ctx.fillRect(b.w * 0.5 - 16, -b.h * 0.5, 16, 16);
        ctx.fillRect(-b.w * 0.5, b.h * 0.5 - 16, 16, 16);
        ctx.fillRect(b.w * 0.5 - 16, b.h * 0.5 - 16, 16, 16);
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.type === 'tower') {
        ctx.fillStyle = factionColor;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.type === 'altar') {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.stroke();
      } else if (b.type === 'farm') {
        ctx.fillStyle = '#ca8a04';
        ctx.fillRect(-14, -12, 28, 24);
      }

      ctx.globalAlpha = 1;

      // Label
      ctx.fillStyle = '#f1f5f9';
      ctx.font = '600 10px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(b.built ? b.name.toUpperCase() : `BUILDING ${Math.round(b.buildProgress * 100)}%`, 0, b.h * 0.5 + 14);

      // HP bar (always shown if damaged or selected)
      if (b.hp < b.maxHp || isSelected || !b.built) {
        const bw = b.w * 0.85;
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(-bw * 0.5, -b.h * 0.5 - 12, bw, 6);
        ctx.fillStyle = isPlayer ? '#4ade80' : '#fb7185';
        ctx.fillRect(-bw * 0.5, -b.h * 0.5 - 12, bw * (b.hp / b.maxHp), 6);
      }

      // Queue progress indicator
      if (isPlayer && b.queue.length > 0) {
        const def = UNIT_DEFS[b.queue[0]];
        const pct = clamp(1 - b.trainTimer / Math.max(0.1, def.trainTime), 0, 1);
        const bw = b.w * 0.85;
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(-bw * 0.5, b.h * 0.5 + 2, bw, 4);
        ctx.fillStyle = '#67e8f9';
        ctx.fillRect(-bw * 0.5, b.h * 0.5 + 2, bw * pct, 4);
      }

      ctx.restore();
    }
  }

  _renderUnits(ctx, sim, selectedIds) {
    for (const u of sim.units) {
      if (u.faction !== FACTIONS.PLAYER && !sim.isVisibleToPlayer(u.x, u.y)) continue;

      const isSelected = selectedIds.includes(u.id);
      const isPlayer = u.faction === FACTIONS.PLAYER;
      const isNeutral = u.faction === FACTIONS.NEUTRAL;
      const factionRing = isPlayer ? '#38bdf8' : isNeutral ? '#fb923c' : '#fb7185';

      ctx.save();
      ctx.translate(u.x, u.y);

      // Selection ring
      if (isSelected) {
        ctx.strokeStyle = u.isHero ? '#facc15' : '#4ade80';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, 6, u.radius + 5, (u.radius + 5) * 0.62, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // War Banner Buff aura
      if (u.buffTimer > 0) {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, u.radius + 8, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.beginPath();
      ctx.ellipse(0, u.radius * 0.7, u.radius * 0.9, u.radius * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Unit body
      const fillCol = u.flash > 0 ? '#ffffff' : isPlayer ? (UNIT_DEFS[u.type]?.color || '#38bdf8') : factionRing;
      ctx.fillStyle = fillCol;
      ctx.beginPath();
      ctx.arc(0, 0, u.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = u.isHero ? '#facc15' : '#0f172a';
      ctx.lineWidth = u.isHero ? 3 : 2;
      ctx.stroke();

      // Role icon / detail
      if (u.isHero) {
        // Golden hero crown star
        ctx.fillStyle = '#fef08a';
        ctx.font = '700 12px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`★${u.level}`, 0, 1);
      } else if (u.isWorker && u.carryKind) {
        ctx.fillStyle = u.carryKind === 'gold' ? '#facc15' : '#4ade80';
        ctx.beginPath();
        ctx.arc(u.facing * 9, -4, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (u.type === 'knight') {
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(u.facing * 4, -8, 6, 12);
      } else if (u.ranged) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(u.facing * 5, 0, 7, -1, 1);
        ctx.stroke();
      }

      // Stun indicator
      if (u.stunTimer > 0) {
        ctx.fillStyle = '#facc15';
        ctx.font = '700 11px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('⚡', 0, -u.radius - 12);
      }

      // Overhead HP (and Mana for Heroes)
      if (u.hp < u.maxHp || isSelected || u.isHero) {
        const bw = u.isHero ? 36 : 26;
        const by = -u.radius - 10;
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillRect(-bw * 0.5, by, bw, 4);
        ctx.fillStyle = isPlayer ? '#4ade80' : isNeutral ? '#fb923c' : '#fb7185';
        ctx.fillRect(-bw * 0.5, by, bw * (u.hp / u.maxHp), 4);
        if (u.isHero && u.maxMana > 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.75)';
          ctx.fillRect(-bw * 0.5, by + 5, bw, 3);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(-bw * 0.5, by + 5, bw * (u.mana / u.maxMana), 3);
        }
      }

      ctx.restore();
    }
  }

  _renderProjectiles(ctx, sim) {
    for (const pr of sim.projectiles) {
      if (!sim.isVisibleToPlayer(pr.x, pr.y)) continue;
      ctx.save();
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.kind === 'bolt' ? 7.5 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (pr.kind === 'bolt') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderEffects(ctx, sim) {
    for (const ef of sim.effects) {
      const t = 1 - ef.life / ef.maxLife;
      const alpha = Math.max(0, 1 - t);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ef.color;
      ctx.lineWidth = ef.kind === 'nova' || ef.kind === 'banner' ? 3.5 : 2;
      ctx.beginPath();
      const rad = ef.kind === 'ring' ? ef.radius * (1 - t * 0.65) : ef.radius * (0.35 + t * 0.75);
      ctx.arc(ef.x, ef.y, Math.max(2, rad), 0, Math.PI * 2);
      ctx.stroke();
      if (ef.kind === 'boom' || ef.kind === 'nova' || ef.kind === 'levelup') {
        ctx.fillStyle = ef.color;
        ctx.globalAlpha = alpha * 0.24;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _renderFog(ctx, sim, camX, camY, vw, vh) {
    const c0 = Math.max(0, Math.floor(camX / FOG_CELL));
    const c1 = Math.min(FOG_COLS - 1, Math.ceil((camX + vw) / FOG_CELL));
    const r0 = Math.max(0, Math.floor(camY / FOG_CELL));
    const r1 = Math.min(FOG_ROWS - 1, Math.ceil((camY + vh) / FOG_CELL));

    for (let r = r0; r <= r1; r += 1) {
      const y = r * FOG_CELL;
      for (let c = c0; c <= c1; c += 1) {
        const val = sim.fog[r * FOG_COLS + c];
        if (val === 2) continue;
        ctx.fillStyle = val === 0 ? 'rgba(5, 10, 20, 0.88)' : 'rgba(5, 10, 20, 0.45)';
        ctx.fillRect(c * FOG_CELL, y, FOG_CELL + 1, FOG_CELL + 1);
      }
    }
  }

  _renderBuildGhost(ctx, sim, type, wx, wy) {
    const def = BUILDING_DEFS[type];
    if (!def) return;
    const valid = sim.canPlaceBuilding(type, wx, wy);
    ctx.save();
    ctx.fillStyle = valid ? 'rgba(74, 222, 128, 0.28)' : 'rgba(251, 113, 133, 0.34)';
    ctx.strokeStyle = valid ? '#4ade80' : '#fb7185';
    ctx.lineWidth = 2;
    ctx.fillRect(wx - def.w * 0.5, wy - def.h * 0.5, def.w, def.h);
    ctx.strokeRect(wx - def.w * 0.5, wy - def.h * 0.5, def.w, def.h);
    ctx.restore();
  }

  _renderPopups(ctx, sim) {
    ctx.save();
    ctx.font = '700 12px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    for (const pop of sim.popups) {
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }

  _renderMinimap(sim, camX, camY, vw, vh) {
    const mctx = this.mctx;
    if (!mctx) return;
    const mw = this.minimapCanvas.width;
    const mh = this.minimapCanvas.height;
    const sx = mw / MAP_W;
    const sy = mh / MAP_H;

    mctx.fillStyle = '#09131d';
    mctx.fillRect(0, 0, mw, mh);

    // Fog explored base on minimap
    for (let r = 0; r < FOG_ROWS; r += 1) {
      for (let c = 0; c < FOG_COLS; c += 1) {
        const v = sim.fog[r * FOG_COLS + c];
        if (v === 0) continue;
        mctx.fillStyle = v === 2 ? '#1e3c2a' : '#11241b';
        mctx.fillRect(c * FOG_CELL * sx, r * FOG_CELL * sy, FOG_CELL * sx + 1, FOG_CELL * sy + 1);
      }
    }

    // Gold Mines
    mctx.fillStyle = '#facc15';
    for (const m of sim.goldMines) {
      if (m.gold > 0) mctx.fillRect(m.x * sx - 2.5, m.y * sy - 2.5, 5, 5);
    }

    // Buildings
    for (const b of sim.buildings) {
      const f = sim.fog[Math.min(FOG_ROWS - 1, Math.floor(b.y / FOG_CELL)) * FOG_COLS + Math.min(FOG_COLS - 1, Math.floor(b.x / FOG_CELL))];
      if (b.faction !== FACTIONS.PLAYER && f === 0) continue;
      mctx.fillStyle = b.faction === FACTIONS.PLAYER ? '#38bdf8' : '#fb7185';
      mctx.fillRect(b.x * sx - 3.5, b.y * sy - 3.5, 7, 7);
    }

    // Units
    for (const u of sim.units) {
      if (u.faction !== FACTIONS.PLAYER && !sim.isVisibleToPlayer(u.x, u.y)) continue;
      mctx.fillStyle =
        u.faction === FACTIONS.PLAYER ? (u.isHero ? '#facc15' : '#67e8f9') : u.faction === FACTIONS.NEUTRAL ? '#fb923c' : '#fb7185';
      mctx.fillRect(u.x * sx - 2, u.y * sy - 2, 4, 4);
    }

    // Camera viewport box
    mctx.strokeStyle = '#ffffff';
    mctx.lineWidth = 1.5;
    mctx.strokeRect(camX * sx, camY * sy, vw * sx, vh * sy);
  }
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
