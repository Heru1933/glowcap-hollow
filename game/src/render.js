// Glowcap Hollow — canvas renderer.
//
// Reads world state only; never mutates it. Draws the forest floor, resource
// nodes, buildings, the player, wraiths, light and darkness, then the HUD and
// the title / game-over / crafting overlays. Everything is drawn with plain
// canvas primitives — no images, no network.

import { CFG, PALETTE, RECIPES } from './config.js';

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function drawGround(ctx, w) {
  ctx.fillStyle = PALETTE.ground;
  ctx.fillRect(0, 0, CFG.worldW, CFG.worldH);
  // Deterministic ground patches from a cell hash — same forest every run.
  const cell = 90;
  for (let cx = 0; cx < CFG.worldW / cell; cx++) {
    for (let cy = 0; cy < CFG.worldH / cell; cy++) {
      const h = hash2(cx, cy);
      if (h < 0.45) {
        ctx.fillStyle = h < 0.22 ? PALETTE.groundLight : PALETTE.groundDark;
        ctx.globalAlpha = 0.35 + h * 0.3;
        ctx.beginPath();
        ctx.ellipse(cx * cell + 45, cy * cell + 45, 34 + h * 30, 24 + h * 22, h * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      if (h > 0.9) {
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = PALETTE.shadowPurple;
        ctx.beginPath();
        ctx.ellipse(cx * cell + 45, cy * cell + 45, 26, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}

function drawTree(ctx, n, t) {
  ctx.fillStyle = PALETTE.trunk;
  ctx.fillRect(n.x - 4, n.y - 6, 8, 22);
  ctx.fillStyle = PALETTE.canopyDark;
  ctx.beginPath();
  ctx.arc(n.x - 12, n.y - 12, 16, 0, Math.PI * 2);
  ctx.arc(n.x + 12, n.y - 12, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.canopy;
  ctx.beginPath();
  ctx.arc(n.x, n.y - 24, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(55, 242, 214, 0.12)';
  ctx.beginPath();
  ctx.arc(n.x, n.y - 24, 11, 0, Math.PI * 2);
  ctx.fill();
}

function drawRock(ctx, n) {
  ctx.fillStyle = PALETTE.rockDark;
  ctx.beginPath();
  ctx.moveTo(n.x - 16, n.y + 8);
  ctx.lineTo(n.x - 10, n.y - 12);
  ctx.lineTo(n.x + 8, n.y - 14);
  ctx.lineTo(n.x + 16, n.y + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.rock;
  ctx.beginPath();
  ctx.moveTo(n.x - 10, n.y + 6);
  ctx.lineTo(n.x - 6, n.y - 8);
  ctx.lineTo(n.x + 8, n.y - 8);
  ctx.lineTo(n.x + 12, n.y + 6);
  ctx.closePath();
  ctx.fill();
}

function drawGlowcap(ctx, n, t) {
  const pulse = 0.75 + 0.25 * Math.sin(t * 2 + n.x);
  ctx.save();
  ctx.shadowColor = PALETTE.glowcap;
  ctx.shadowBlur = 14 * pulse;
  ctx.fillStyle = '#e8fff9';
  ctx.fillRect(n.x - 2, n.y - 2, 4, 12);
  ctx.fillStyle = PALETTE.glowcap;
  ctx.beginPath();
  ctx.arc(n.x, n.y - 4, 10 * pulse, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = PALETTE.glowcapDark;
  ctx.beginPath();
  ctx.arc(n.x - 3, n.y - 6, 2, 0, Math.PI * 2);
  ctx.arc(n.x + 4, n.y - 7, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawShrub(ctx, n, t) {
  ctx.fillStyle = PALETTE.shrub;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.arc(n.x + i * 8, n.y - 4 + Math.abs(i) * 3, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#7dc383';
  ctx.beginPath();
  ctx.arc(n.x, n.y - 10, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawCampfire(ctx, b, t) {
  const flick = 0.85 + 0.15 * Math.sin(t * 9 + b.x);
  ctx.fillStyle = '#3f3f46';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * 18, b.y + Math.sin(a) * 13, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(b.x - 12, b.y + 4);
  ctx.lineTo(b.x + 12, b.y - 4);
  ctx.moveTo(b.x - 12, b.y - 4);
  ctx.lineTo(b.x + 12, b.y + 4);
  ctx.stroke();
  ctx.save();
  ctx.shadowColor = PALETTE.fire;
  ctx.shadowBlur = 22;
  ctx.fillStyle = PALETTE.ember;
  ctx.beginPath();
  ctx.ellipse(b.x, b.y - 8, 9 * flick, 14 * flick, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.fireCore;
  ctx.beginPath();
  ctx.ellipse(b.x, b.y - 5, 5 * flick, 8 * flick, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPalisade(ctx, b) {
  ctx.fillStyle = '#7c5a33';
  for (let i = -2; i <= 2; i++) {
    const x = b.x + i * 11;
    ctx.fillRect(x - 4, b.y - 20, 8, 40);
    ctx.beginPath();
    ctx.moveTo(x - 4, b.y - 20);
    ctx.lineTo(x, b.y - 27);
    ctx.lineTo(x + 4, b.y - 20);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#5a3d28';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(b.x - 26, b.y - 8);
  ctx.lineTo(b.x + 26, b.y - 8);
  ctx.stroke();
}

function drawPlayer(ctx, w, t) {
  const p = w.player;
  const blink = p.invuln > 0 && Math.floor(t * 12) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Lantern glow.
  ctx.save();
  ctx.shadowColor = '#ffd166';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(p.x + Math.cos(p.facing) * 20, p.y + Math.sin(p.facing) * 20, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Cloak.
  ctx.fillStyle = PALETTE.playerCloak;
  ctx.beginPath();
  ctx.arc(p.x, p.y, CFG.playerRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2f6fd0';
  ctx.beginPath();
  ctx.arc(p.x, p.y + 4, CFG.playerRadius - 4, 0, Math.PI);
  ctx.fill();
  // Face and hood.
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(p.x + Math.cos(p.facing) * 3, p.y + Math.sin(p.facing) * 3 - 2, 7, 0, Math.PI * 2);
  ctx.fill();
  // Spear in hand.
  const sx = p.x + Math.cos(p.facing) * 22;
  const sy = p.y + Math.sin(p.facing) * 22;
  ctx.strokeStyle = '#8b5a2b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x - Math.cos(p.facing) * 12, p.y - Math.sin(p.facing) * 12);
  ctx.lineTo(sx, sy);
  ctx.stroke();
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(sx + Math.cos(p.facing) * 10, sy + Math.sin(p.facing) * 10);
  ctx.lineTo(sx + Math.cos(p.facing + 2.5) * 6, sy + Math.sin(p.facing + 2.5) * 6);
  ctx.lineTo(sx + Math.cos(p.facing - 2.5) * 6, sy + Math.sin(p.facing - 2.5) * 6);
  ctx.closePath();
  ctx.fill();
  // Gathering progress ring.
  if (p.gatherTimer > 0) {
    ctx.strokeStyle = PALETTE.hudAccent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - p.gatherTimer / CFG.gatherTime));
    ctx.stroke();
  }
  ctx.restore();
}

function drawWraith(ctx, wr, t) {
  const isBoss = wr.kind === 'matriarch';
  const r = isBoss ? 26 : 16;
  const bob = Math.sin(t * 3 + wr.wobble) * 3;
  ctx.save();
  ctx.shadowColor = isBoss ? PALETTE.matriarch : PALETTE.wraith;
  ctx.shadowBlur = 16;
  ctx.fillStyle = isBoss ? PALETTE.matriarch : PALETTE.wraith;
  ctx.beginPath();
  ctx.arc(wr.x, wr.y + bob - 4, r, Math.PI, 0);
  ctx.moveTo(wr.x - r, wr.y + bob - 4);
  const waves = 4;
  for (let i = 0; i <= waves; i++) {
    const x = wr.x - r + (2 * r * i) / waves;
    const y = wr.y + bob + 12 - (i % 2 === 0 ? 8 : 0);
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Eyes.
  ctx.fillStyle = PALETTE.wraithEye;
  ctx.beginPath();
  ctx.arc(wr.x - 6, wr.y + bob - 8, 3, 0, Math.PI * 2);
  ctx.arc(wr.x + 6, wr.y + bob - 8, 3, 0, Math.PI * 2);
  ctx.fill();
  if (isBoss) {
    ctx.strokeStyle = '#f0abfc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wr.x - 12, wr.y + bob - 22);
    ctx.lineTo(wr.x - 6, wr.y + bob - 32);
    ctx.lineTo(wr.x, wr.y + bob - 22);
    ctx.lineTo(wr.x + 6, wr.y + bob - 32);
    ctx.lineTo(wr.x + 12, wr.y + bob - 22);
    ctx.stroke();
  }
  // Health bar for hurt wraiths.
  if (wr.hp < wr.maxHp) {
    const frac = Math.max(0, wr.hp / wr.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(wr.x - 18, wr.y + bob - 34, 36, 5);
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(wr.x - 18, wr.y + bob - 34, 36 * frac, 5);
  }
}

function drawLighting(ctx, w) {
  const darkness = Math.max(0, (1 - w.light) * 0.78);
  if (darkness <= 0.01) return;
  ctx.save();
  ctx.fillStyle = `rgba(5, 8, 32, ${darkness})`;
  ctx.fillRect(0, 0, CFG.worldW, CFG.worldH);
  ctx.globalCompositeOperation = 'lighter';
  const glow = (x, y, radius, color, alpha) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color.replace('A', String(alpha)));
    g.addColorStop(1, color.replace('A', '0'));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const b of w.buildings) {
    if (b.kind === 'campfire') {
      const r = CFG.campfireRadius + (b.fuel > 0 ? CFG.campfireFuelRadius : 0);
      glow(b.x, b.y, r, 'rgba(255, 154, 60, A)', 0.5);
    }
  }
  const p = w.player;
  glow(p.x, p.y, CFG.playerLanternRadius, 'rgba(255, 209, 102, A)', 0.28);
  if (p.hasTorch) glow(p.x, p.y, CFG.torchRadius, 'rgba(255, 170, 80, A)', 0.4);
  for (const n of w.nodes) {
    if (n.kind === 'glowcap') glow(n.x, n.y - 4, 34, 'rgba(55, 242, 214, A)', 0.22);
  }
  ctx.restore();
}

function drawStars(ctx, w) {
  if (w.light > 0.4) return;
  const alpha = (0.4 - w.light) / 0.4;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#e0e7ff';
  for (let i = 0; i < 60; i++) {
    const x = hash2(i, 7) * CFG.worldW;
    const y = hash2(i, 13) * CFG.worldH * 0.5;
    const s = hash2(i, 29) < 0.2 ? 2 : 1;
    ctx.fillRect(x, y, s, s);
  }
  ctx.restore();
}

function drawHud(ctx, w) {
  const p = w.player;
  ctx.save();
  // Top-left panel: health + hunger.
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, 12, 12, 250, 64, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('HEALTH', 24, 30);
  ctx.fillStyle = '#1f2937';
  roundRect(ctx, 88, 22, 160, 14, 7);
  ctx.fill();
  ctx.fillStyle = p.hp > 30 ? '#4ade80' : PALETTE.danger;
  roundRect(ctx, 88, 22, 160 * (p.hp / CFG.playerHp), 14, 7);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText('HUNGER', 24, 56);
  ctx.fillStyle = '#1f2937';
  roundRect(ctx, 88, 48, 160, 14, 7);
  ctx.fill();
  ctx.fillStyle = '#fb923c';
  roundRect(ctx, 88, 48, 160 * (p.hunger / CFG.hungerMax), 14, 7);
  ctx.fill();

  // Top-centre: day / phase clock.
  const cx = CFG.worldW / 2;
  ctx.fillStyle = PALETTE.hudBg;
  ctx.beginPath();
  ctx.arc(cx, 40, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudAccent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, 40, 26, 0, Math.PI * 2);
  ctx.stroke();
  const cycle = w.phase === 'day' ? w.phaseT / CFG.dayLen * 0.5
    : w.phase === 'dusk' ? 0.5 + (w.phaseT / CFG.duskLen) * 0.2
    : 0.7 + (w.phaseT / CFG.nightLen) * 0.3;
  const ang = -Math.PI / 2 + cycle * Math.PI * 2;
  ctx.fillStyle = w.phase === 'night' ? '#c7d2fe' : '#fde68a';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(ang) * 18, 40 + Math.sin(ang) * 18, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DAY ' + w.day, cx, 82);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#a7f3d0';
  ctx.fillText(w.phase.toUpperCase(), cx, 100);

  // Top-right: score + kills.
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, CFG.worldW - 212, 12, 200, 64, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('SCORE  ' + w.score, CFG.worldW - 24, 30);
  ctx.fillText('WRAITHS  ' + w.kills, CFG.worldW - 24, 56);

  // Bottom hotbar: inventory.
  const items = [
    ['WOOD', w.inv.wood, '#a16207'],
    ['STONE', w.inv.stone, '#9ca3af'],
    ['GLOWCAP', w.inv.glowcap, '#37f2d6'],
    ['FIBER', w.inv.fiber, '#4ade80'],
    ['COOKED', w.inv.cooked, '#fb923c'],
  ];
  const bw = 92;
  const total = items.length * bw + (items.length - 1) * 8;
  let bx = (CFG.worldW - total) / 2;
  const by = CFG.worldH - 52;
  items.forEach(([label, count, color], i) => {
    ctx.fillStyle = PALETTE.hudBg;
    roundRect(ctx, bx, by, bw, 40, 8);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(bx + 16, by + 20, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, bx + 28, by + 15);
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(String(count), bx + 28, by + 31);
    bx += bw + 8;
  });

  // Selected recipe hint.
  const recipe = RECIPES[w.selected];
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, 12, CFG.worldH - 52, 250, 40, 8);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('[' + recipe.key + '] ' + recipe.name, 24, CFG.worldH - 38);
  ctx.fillStyle = '#a7f3d0';
  ctx.font = '11px sans-serif';
  const costText = Object.entries(recipe.cost).map(([k, v]) => v + ' ' + k).join(' + ');
  ctx.fillText('Q place · ' + costText, 24, CFG.worldH - 22);

  // Message line.
  if (w.messageT > 0 && w.message) {
    ctx.fillStyle = 'rgba(6, 20, 19, 0.6)';
    const mw = ctx.measureText(w.message).width + 28;
    roundRect(ctx, (CFG.worldW - mw) / 2, 116, mw, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(w.message, CFG.worldW / 2, 132);
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawMenu(ctx, w) {
  if (!w.menuOpen) return;
  const pw = 340;
  const ph = 30 + RECIPES.length * 44;
  const px = (CFG.worldW - pw) / 2;
  const py = 170;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 20, 19, 0.88)';
  roundRect(ctx, px, py, pw, ph, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudAccent;
  ctx.lineWidth = 2;
  roundRect(ctx, px, py, pw, ph, 12);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CRAFTING — press 1-4, Q to place', px + 16, py + 22);
  RECIPES.forEach((r, i) => {
    const y = py + 34 + i * 44;
    const afford = Object.entries(r.cost).every(([k, v]) => w.inv[k] >= v);
    if (i === w.selected) {
      ctx.fillStyle = 'rgba(55, 242, 214, 0.18)';
      roundRect(ctx, px + 8, y - 16, pw - 16, 38, 8);
      ctx.fill();
    }
    ctx.fillStyle = afford ? PALETTE.hudText : '#6b7280';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('[' + r.key + '] ' + r.name, px + 16, y);
    ctx.font = '12px sans-serif';
    const costText = Object.entries(r.cost).map(([k, v]) => v + ' ' + k).join(' + ');
    ctx.fillText(costText + ' — ' + r.desc, px + 16, y + 15);
  });
  ctx.restore();
}

function drawTitle(ctx, w) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 12, 12, 0.62)';
  ctx.fillRect(0, 0, CFG.worldW, CFG.worldH);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.glowcap;
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('GLOWCAP HOLLOW', CFG.worldW / 2, 250);
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText('Gather by day. Build at dusk. Survive the night.', CFG.worldW / 2, 292);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Press ENTER to begin', CFG.worldW / 2, 360);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#a7f3d0';
  ctx.fillText('WASD move · E gather · SPACE attack · 1-4 craft · Q place · F eat', CFG.worldW / 2, 400);
  ctx.fillText('Campfire light burns wraiths. Hunger drains — eat glowcaps.', CFG.worldW / 2, 424);
  ctx.restore();
}

function drawGameOver(ctx, w) {
  ctx.save();
  ctx.fillStyle = 'rgba(20, 4, 12, 0.66)';
  ctx.fillRect(0, 0, CFG.worldW, CFG.worldH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f87171';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('THE HOLLOW CLAIMS YOU', CFG.worldW / 2, 300);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '20px sans-serif';
  ctx.fillText('You survived ' + (w.day - 1) + ' day' + (w.day - 1 === 1 ? '' : 's') + ' · ' + w.kills + ' wraiths slain · score ' + w.score, CFG.worldW / 2, 348);
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('Press R to try again', CFG.worldW / 2, 396);
  ctx.restore();
}

export function render(ctx, w) {
  const t = w.time;
  drawGround(ctx, w);
  for (const n of w.nodes) {
    if (n.kind === 'tree') drawTree(ctx, n, t);
    else if (n.kind === 'rock') drawRock(ctx, n);
    else if (n.kind === 'glowcap') drawGlowcap(ctx, n, t);
    else drawShrub(ctx, n, t);
  }
  for (const b of w.buildings) {
    if (b.kind === 'campfire') drawCampfire(ctx, b, t);
    else drawPalisade(ctx, b);
  }
  // Fireflies drift above the ground.
  ctx.save();
  for (const f of w.fireflies) {
    const a = 0.35 + 0.4 * Math.abs(Math.sin(f.phase));
    ctx.globalAlpha = a;
    ctx.fillStyle = '#a7f3d0';
    ctx.beginPath();
    ctx.arc(f.x, f.y, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  for (const pt of w.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawPlayer(ctx, w, t);
  for (const wr of w.wraiths) drawWraith(ctx, wr, t);
  drawStars(ctx, w);
  drawLighting(ctx, w);
  drawHud(ctx, w);
  drawMenu(ctx, w);
  if (w.mode === 'title') drawTitle(ctx, w);
  if (w.mode === 'over') drawGameOver(ctx, w);
}
