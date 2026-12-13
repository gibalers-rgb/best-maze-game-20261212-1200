// Lantern Depths — all drawing. Canvas 2D, procedural stone and light.
//
// The maze is drawn whole, then fog is laid over it cell by cell:
// unexplored cells sink into near-black, explored cells stay dimly mapped,
// and the lantern radius burns clear with a warm radial glow. The side
// panel repeats the explored map as a minimap that visibly fills in, next
// to the shard sockets, a gate compass and the timed, counted run stats.

import { DEPTHS, VIEW, formatTime } from './config.js';

function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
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

function panelBox(ctx, x, y, w, h, fill = 'rgba(16,20,26,0.88)') {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,94,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawFloorAndWalls(ctx, st) {
  const m = st.maze, c = st.cell, th = DEPTHS[st.depth - 1].theme;
  // Floor tiles with per-cell variation, cracks and puddles.
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const px = st.ox + x * c, py = st.oy + y * c;
    ctx.fillStyle = (x + y) % 2 ? th.floorA : th.floorB;
    ctx.fillRect(px, py, c, c);
    const h1 = hash(x, y, m.seed);
    if (h1 > 0.72) { // worn crack
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = Math.max(1, c * 0.03);
      ctx.beginPath();
      ctx.moveTo(px + c * (0.2 + h1 * 0.3), py + c * 0.25);
      ctx.lineTo(px + c * 0.55, py + c * 0.55);
      ctx.lineTo(px + c * (0.45 + h1 * 0.25), py + c * 0.82);
      ctx.stroke();
    }
    if (h1 < 0.16) { // puddle catching the light
      const g = ctx.createRadialGradient(px + c / 2, py + c / 2, 1, px + c / 2, py + c / 2, c * 0.42);
      g.addColorStop(0, 'rgba(190,225,255,0.34)');
      g.addColorStop(0.55, th.water + '55');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px + c / 2, py + c / 2, c * 0.42, c * 0.26, h1 * 3, 0, 6.29);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.20)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, c - 1, c - 1);
  }
  // Start marker: a worn chalk circle where the keeper descended.
  const sx = st.ox + (m.start.x + 0.5) * c, sy = st.oy + (m.start.y + 0.5) * c;
  ctx.strokeStyle = 'rgba(255,240,200,0.4)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath(); ctx.arc(sx, sy, c * 0.34, 0, 6.29); ctx.stroke();
  ctx.setLineDash([]);

  drawGate(ctx, st);
  drawShards(ctx, st);

  // Walls: thick beveled stone segments with moss and speckle.
  const t = Math.max(5, c * 0.24);
  const seg = (x0, y0, x1, y1, seedKey) => {
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = t + 4;
    ctx.beginPath(); ctx.moveTo(x0, y0 + 3); ctx.lineTo(x1, y1 + 3); ctx.stroke();
    ctx.strokeStyle = th.wall;
    ctx.lineWidth = t;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = th.wallTop;
    ctx.lineWidth = Math.max(2, t * 0.42);
    ctx.beginPath(); ctx.moveTo(x0, y0 - t * 0.18); ctx.lineTo(x1, y1 - t * 0.18); ctx.stroke();
    // Stone joints + moss flecks along the segment.
    const len = Math.hypot(x1 - x0, y1 - y0);
    const joints = Math.max(1, Math.round(len / (c * 0.5)));
    for (let i = 1; i < joints; i++) {
      const jx = x0 + ((x1 - x0) * i) / joints, jy = y0 + ((y1 - y0) * i) / joints;
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (x0 === x1) { ctx.moveTo(jx - t / 2, jy); ctx.lineTo(jx + t / 2, jy); }
      else { ctx.moveTo(jx, jy - t / 2); ctx.lineTo(jx, jy + t / 2); }
      ctx.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const f = hash(seedKey, i, m.seed);
      if (f < 0.45) continue;
      const mx = x0 + (x1 - x0) * f, my = y0 + (y1 - y0) * f;
      ctx.fillStyle = th.moss + 'aa';
      ctx.beginPath(); ctx.arc(mx, my + t * 0.22, 1.6 + f * 2.4, 0, 6.29); ctx.fill();
    }
  };
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const walls = m.cells[y * m.w + x];
    const x0 = st.ox + x * c, y0 = st.oy + y * c, x1 = x0 + c, y1 = y0 + c;
    if (walls & 1) seg(x0, y0, x1, y0, x * 31 + y * 7 + 1);
    if (walls & 8) seg(x0, y0, x0, y1, x * 17 + y * 13 + 2);
    if (x === m.w - 1 && (walls & 2)) seg(x1, y0, x1, y1, x * 19 + y * 3 + 3);
    if (y === m.h - 1 && (walls & 4)) seg(x0, y1, x1, y1, x * 23 + y * 11 + 4);
  }
  drawTorches(ctx, st);
}

function drawTorches(ctx, st) {
  const m = st.maze, c = st.cell;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (hash(x, y, 777) > 0.13) continue;
    if (!st.explored[y * m.w + x] && st.mode !== 'menu') continue;
    const px = st.ox + (x + 0.5) * c, py = st.oy + y * c + c * 0.16;
    const flick = 0.82 + 0.18 * Math.sin(st.t * 11 + x * 3.1 + y * 5.7);
    const g = ctx.createRadialGradient(px, py, 1, px, py, c * 0.85 * flick);
    g.addColorStop(0, 'rgba(255,180,80,0.42)');
    g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(px, py, c * 0.85 * flick, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#5a3d22';
    ctx.fillRect(px - 2, py, 4, c * 0.22);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.ellipse(px, py - c * 0.07, c * 0.09 * flick, c * 0.16 * flick, 0, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#fff0c0';
    ctx.beginPath();
    ctx.ellipse(px, py - c * 0.05, c * 0.045, c * 0.09 * flick, 0, 0, 6.29);
    ctx.fill();
  }
}

function drawShards(ctx, st) {
  const c = st.cell;
  for (const s of st.shards) {
    if (s.got) continue;
    const explored = st.explored[s.cy * st.maze.w + s.cx];
    if (!explored && st.mode !== 'menu') continue;
    const px = st.ox + (s.cx + 0.5) * c;
    const py = st.oy + (s.cy + 0.5) * c + Math.sin(st.t * 2.4 + s.spin) * c * 0.06;
    const pulse = 0.75 + 0.25 * Math.sin(st.t * 3.2 + s.spin);
    const g = ctx.createRadialGradient(px, py, 1, px, py, c * 0.75);
    g.addColorStop(0, `rgba(255,215,110,${0.55 * pulse})`);
    g.addColorStop(1, 'rgba(255,190,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(px, py, c * 0.75, 0, 6.29); ctx.fill();
    // Rotating sun-crystal.
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.sin(st.t * 1.6 + s.spin) * 0.35);
    const r = c * 0.30;
    const grad = ctx.createLinearGradient(0, -r, 0, r);
    grad.addColorStop(0, '#fff6cf'); grad.addColorStop(0.5, '#ffd166'); grad.addColorStop(1, '#e08a1e');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.62, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.62, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,0,0.7)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, r);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.stroke();
    ctx.restore();
    // Sparkles.
    ctx.fillStyle = 'rgba(255,240,190,0.9)';
    for (let i = 0; i < 3; i++) {
      const a = st.t * 2 + s.spin + i * 2.1;
      ctx.beginPath();
      ctx.arc(px + Math.cos(a) * c * 0.4, py + Math.sin(a) * c * 0.3, 1.8, 0, 6.29);
      ctx.fill();
    }
  }
}

function drawGate(ctx, st) {
  const m = st.maze, c = st.cell;
  const px = st.ox + (m.exit.x + 0.5) * c, py = st.oy + (m.exit.y + 0.5) * c;
  const open = st.gateOpen;
  const pulse = 0.7 + 0.3 * Math.sin(st.t * (open ? 4.5 : 1.6));
  if (open || st.mode === 'menu') {
    const g = ctx.createRadialGradient(px, py, 1, px, py, c * 1.25);
    g.addColorStop(0, `rgba(255,225,150,${open ? 0.65 * pulse : 0.22})`);
    g.addColorStop(1, 'rgba(255,200,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(px, py, c * 1.25, 0, 6.29); ctx.fill();
  }
  // Stone arch with rune ring.
  ctx.save();
  ctx.translate(px, py);
  ctx.fillStyle = open ? '#8a6a3a' : '#4c4c58';
  roundRect(ctx, -c * 0.42, -c * 0.46, c * 0.84, c * 0.92, c * 0.16);
  ctx.fill();
  ctx.strokeStyle = open ? '#ffd166' : '#77778a';
  ctx.lineWidth = 2.5; ctx.stroke();
  const inner = ctx.createRadialGradient(0, 0, 1, 0, 0, c * 0.34);
  if (open) { inner.addColorStop(0, '#fff8dc'); inner.addColorStop(0.6, '#ffd166'); inner.addColorStop(1, '#b97a1e'); }
  else { inner.addColorStop(0, '#23232e'); inner.addColorStop(1, '#0e0e16'); }
  ctx.fillStyle = inner;
  ctx.beginPath(); ctx.arc(0, -c * 0.04, c * 0.30, 0, 6.29); ctx.fill();
  // Runes around the ring, lit per shard collected.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + st.t * (open ? 0.5 : 0.08);
    const lit = open || i < st.shardsGot * 3;
    ctx.fillStyle = lit ? '#ffe9a8' : 'rgba(160,160,180,0.5)';
    ctx.save();
    ctx.translate(Math.cos(a) * c * 0.40, -c * 0.04 + Math.sin(a) * c * 0.40);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillRect(-1.5, -c * 0.05, 3, c * 0.1);
    ctx.restore();
  }
  if (!open) {
    // Three shard sockets on the gate face.
    for (let i = 0; i < 3; i++) {
      const gx = (i - 1) * c * 0.24, gy = c * 0.33;
      ctx.fillStyle = i < st.shardsGot ? '#ffd166' : 'rgba(20,20,28,0.9)';
      ctx.beginPath();
      ctx.moveTo(gx, gy - c * 0.09); ctx.lineTo(gx + c * 0.07, gy);
      ctx.lineTo(gx, gy + c * 0.09); ctx.lineTo(gx - c * 0.07, gy);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,150,0.6)'; ctx.lineWidth = 1; ctx.stroke();
    }
  }
  ctx.restore();
  // Label so the way out reads at a glance.
  ctx.font = `700 ${Math.max(11, c * 0.30)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = open ? '#ffe9a8' : 'rgba(220,220,235,0.85)';
  ctx.fillText(open ? 'EXIT OPEN' : 'EXIT', px, py - c * 0.56);
}

function drawKeeper(ctx, st) {
  const p = st.player, c = st.cell;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * c * 0.06 : Math.sin(st.t * 2) * c * 0.015;
  const blink = st.invuln > 0 && Math.floor(st.t * 10) % 2 === 0;
  ctx.save();
  ctx.translate(p.x, p.y - bob);
  if (blink) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(0, c * 0.34 + bob, c * 0.30, c * 0.11, 0, 0, 6.29); ctx.fill();
  // Cloak.
  const sway = p.moving ? Math.sin(p.walkPhase) * c * 0.05 : 0;
  const cloak = ctx.createLinearGradient(0, -c * 0.42, 0, c * 0.36);
  cloak.addColorStop(0, '#7a4a8c'); cloak.addColorStop(1, '#43284f');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -c * 0.44);
  ctx.quadraticCurveTo(c * 0.34, -c * 0.30, c * 0.30 + sway, c * 0.34);
  ctx.quadraticCurveTo(0, c * 0.24, -c * 0.30 + sway, c * 0.34);
  ctx.quadraticCurveTo(-c * 0.34, -c * 0.30, 0, -c * 0.44);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,94,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-c * 0.30 + sway, c * 0.34);
  ctx.quadraticCurveTo(0, c * 0.24, c * 0.30 + sway, c * 0.34);
  ctx.stroke();
  // Hood + face in shadow, eyes catching lantern light.
  ctx.fillStyle = '#5b3670';
  ctx.beginPath(); ctx.arc(0, -c * 0.34, c * 0.21, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#1d1426';
  ctx.beginPath(); ctx.arc(p.face * c * 0.04, -c * 0.32, c * 0.145, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(p.face * c * 0.09 - c * 0.05, -c * 0.33, c * 0.028, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(p.face * c * 0.09 + c * 0.05, -c * 0.33, c * 0.028, 0, 6.29); ctx.fill();
  // Scarf.
  ctx.fillStyle = '#e0a33e';
  roundRect(ctx, -c * 0.16, -c * 0.20, c * 0.32, c * 0.11, c * 0.05);
  ctx.fill();
  // Swinging lantern in the leading hand.
  const swing = Math.sin(p.walkPhase * 0.9) * (p.moving ? c * 0.10 : c * 0.03);
  const lx = p.face * c * 0.40 + swing, ly = c * 0.02 + Math.abs(Math.cos(p.walkPhase * 0.9)) * c * 0.04;
  ctx.strokeStyle = '#3a2c1c'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(p.face * c * 0.22, -c * 0.08); ctx.lineTo(lx, ly - c * 0.14); ctx.stroke();
  const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, c * 0.5);
  lg.addColorStop(0, 'rgba(255,220,140,0.85)');
  lg.addColorStop(1, 'rgba(255,180,70,0)');
  ctx.fillStyle = lg;
  ctx.beginPath(); ctx.arc(lx, ly, c * 0.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#2c2114';
  roundRect(ctx, lx - c * 0.11, ly - c * 0.15, c * 0.22, c * 0.30, 3);
  ctx.fill();
  ctx.fillStyle = '#ffdf9e';
  roundRect(ctx, lx - c * 0.07, ly - c * 0.09, c * 0.14, c * 0.18, 2);
  ctx.fill();
  ctx.restore();
}

function drawWisps(ctx, st) {
  const c = st.cell;
  for (const w of st.wisps) {
    const cx = Math.floor((w.x - st.ox) / c), cy = Math.floor((w.y - st.oy) / c);
    const seen = cx >= 0 && cy >= 0 && cx < st.maze.w && cy < st.maze.h
      && st.explored[cy * st.maze.w + cx];
    if (!seen && st.mode !== 'menu') continue;
    const bobY = Math.sin(w.bob) * c * 0.08;
    const col = w.chase ? '255,120,130' : '150,220,255';
    const g = ctx.createRadialGradient(w.x, w.y + bobY, 1, w.x, w.y + bobY, c * 0.62);
    g.addColorStop(0, `rgba(${col},0.55)`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(w.x, w.y + bobY, c * 0.62, 0, 6.29); ctx.fill();
    // Ghostly teardrop body with a wavy tail.
    ctx.fillStyle = w.chase ? 'rgba(255,170,175,0.92)' : 'rgba(200,238,255,0.92)';
    ctx.beginPath();
    ctx.arc(w.x, w.y + bobY - c * 0.06, c * 0.24, Math.PI, 0);
    for (let i = 0; i <= 4; i++) {
      const fx = w.x + c * 0.24 - (i / 4) * c * 0.48;
      const fy = w.y + bobY + c * 0.30 + Math.sin(w.bob * 2 + i * 1.7) * c * 0.05;
      ctx.lineTo(fx, fy);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#10202e';
    ctx.beginPath(); ctx.arc(w.x - c * 0.09, w.y + bobY - c * 0.08, c * 0.045, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(w.x + c * 0.09, w.y + bobY - c * 0.08, c * 0.045, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(w.x, w.y + bobY + c * 0.05, c * 0.05, c * 0.075, 0, 0, 6.29); ctx.fill();
  }
}

function drawFogAndLight(ctx, st) {
  const m = st.maze, c = st.cell, th = DEPTHS[st.depth - 1].theme;
  const menuReveal = st.mode === 'menu';
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const idx = y * m.w + x;
    let alpha;
    if (menuReveal) alpha = 0.20;
    else if (st.visible[idx]) alpha = 0;
    else if (st.explored[idx]) alpha = 0.52;
    else alpha = 0.90;
    if (alpha <= 0) continue;
    ctx.fillStyle = hexA(th.fog, alpha);
    ctx.fillRect(st.ox + x * c - 0.5, st.oy + y * c - 0.5, c + 1, c + 1);
  }
  // Lantern glow + soft vignette over the playfield.
  const p = st.player;
  const R = c * (st.flare > 0 ? 5.0 : 3.1);
  const glow = ctx.createRadialGradient(p.x, p.y, c * 0.2, p.x, p.y, R);
  glow.addColorStop(0, 'rgba(255,214,130,0.30)');
  glow.addColorStop(0.55, 'rgba(255,190,90,0.12)');
  glow.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(st.ox, st.oy, m.w * c, m.h * c);
  const vig = ctx.createRadialGradient(p.x, p.y, R * 0.55, p.x, p.y, R * 1.9);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(st.ox, st.oy, m.w * c, m.h * c);
}

function hexA(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function drawPathHint(ctx, st) {
  if (!st.path.length || st.mode !== 'play') return;
  const c = st.cell;
  ctx.fillStyle = 'rgba(255,220,150,0.85)';
  st.path.forEach((cell, i) => {
    if (i % 2) return;
    ctx.beginPath();
    ctx.arc(st.ox + (cell.x + 0.5) * c, st.oy + (cell.y + 0.5) * c, 3, 0, 6.29);
    ctx.fill();
  });
  if (st.pathTarget) {
    const px = st.ox + (st.pathTarget.x + 0.5) * c, py = st.oy + (st.pathTarget.y + 0.5) * c;
    ctx.strokeStyle = 'rgba(255,220,150,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py, c * 0.3 + Math.sin(st.t * 5) * 2, 0, 6.29); ctx.stroke();
  }
}

function drawParticles(ctx, st) {
  for (const pt of st.particles) {
    const a = 0.25 + 0.55 * Math.abs(Math.sin(st.t * 1.3 + pt.ph));
    ctx.fillStyle = `rgba(255,230,170,${a})`;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.s, 0, 6.29); ctx.fill();
  }
}

function drawTopBar(ctx, st) {
  const cfg = DEPTHS[st.depth - 1];
  panelBox(ctx, 22, 14, VIEW.w - 44, 58);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 26px Georgia, serif';
  ctx.fillText('LANTERN DEPTHS', 42, 52);
  const titleW = ctx.measureText('LANTERN DEPTHS').width;
  ctx.font = '600 15px Georgia, serif';
  ctx.fillStyle = 'rgba(230,235,245,0.85)';
  ctx.fillText(`Depth ${st.depth}/5 · ${cfg.name}`, 42 + titleW + 26, 52);

  const explored = Math.round((st.exploredCount / (st.maze.w * st.maze.h)) * 100);
  const stats = [
    ['TIME', formatTime(st.time)],
    ['STEPS', String(st.steps)],
    ['SHARDS', `${st.shardsGot}/3`],
    ['EXPLORED', `${explored}%`],
  ];
  let x = 700;
  for (const [label, value] of stats) {
    ctx.textAlign = 'left';
    ctx.font = '700 11px Verdana, sans-serif';
    ctx.fillStyle = 'rgba(180,190,205,0.8)';
    ctx.fillText(label, x, 36);
    ctx.font = '700 24px Verdana, sans-serif';
    ctx.fillStyle = label === 'SHARDS' && st.gateOpen ? '#ffe9a8' : '#f4f6fb';
    ctx.fillText(value, x, 62);
    x += label === 'EXPLORED' ? 150 : 118;
  }
}

function drawPanel(ctx, st) {
  const x = VIEW.panelX, w = VIEW.panelW;
  panelBox(ctx, x, VIEW.playY, w, VIEW.playH);
  const m = st.maze;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 17px Georgia, serif';
  ctx.fillText('MAP — FILLS AS YOU EXPLORE', x + 20, VIEW.playY + 34);

  // Minimap.
  const mapX = x + 20, mapY = VIEW.playY + 50, mapW = w - 40, mapH = 252;
  ctx.fillStyle = 'rgba(8,11,16,0.92)';
  roundRect(ctx, mapX, mapY, mapW, mapH, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,94,0.3)'; ctx.lineWidth = 1.5; ctx.stroke();
  const mc = Math.min(mapW / m.w, mapH / m.h);
  const mox = mapX + (mapW - mc * m.w) / 2, moy = mapY + (mapH - mc * m.h) / 2;
  const th = DEPTHS[st.depth - 1].theme;
  for (let cy = 0; cy < m.h; cy++) for (let cx = 0; cx < m.w; cx++) {
    const idx = cy * m.w + cx;
    if (!st.explored[idx] && st.mode !== 'menu') continue;
    ctx.fillStyle = st.visible[idx] ? '#8fa5b8' : (st.mode === 'menu' ? '#46586a' : '#54687c');
    ctx.fillRect(mox + cx * mc + 0.5, moy + cy * mc + 0.5, mc - 1, mc - 1);
  }
  ctx.strokeStyle = 'rgba(10,14,20,0.85)';
  ctx.lineWidth = Math.max(1.4, mc * 0.16);
  ctx.beginPath();
  for (let cy = 0; cy < m.h; cy++) for (let cx = 0; cx < m.w; cx++) {
    if (!st.explored[cy * m.w + cx] && st.mode !== 'menu') continue;
    const walls = m.cells[cy * m.w + cx];
    const x0 = mox + cx * mc, y0 = moy + cy * mc;
    if (walls & 1) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + mc, y0); }
    if (walls & 8) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + mc); }
    if (cx === m.w - 1 && (walls & 2)) { ctx.moveTo(x0 + mc, y0); ctx.lineTo(x0 + mc, y0 + mc); }
    if (cy === m.h - 1 && (walls & 4)) { ctx.moveTo(x0, y0 + mc); ctx.lineTo(x0 + mc, y0 + mc); }
  }
  ctx.stroke();
  const dot = (cx, cy, r, col) => {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(mox + (cx + 0.5) * mc, moy + (cy + 0.5) * mc, r, 0, 6.29); ctx.fill();
  };
  for (const s of st.shards) {
    if (!s.got && (st.explored[s.cy * m.w + s.cx] || st.mode === 'menu')) dot(s.cx, s.cy, 4, '#ffd166');
  }
  if (st.explored[m.exit.y * m.w + m.exit.x] || st.gateOpen || st.mode === 'menu') {
    const pulse = 4.5 + Math.sin(st.t * 5) * 1.4;
    dot(m.exit.x, m.exit.y, st.gateOpen ? pulse : 4.5, st.gateOpen ? '#fff3b0' : '#9aa3b8');
  }
  for (const wsp of st.wisps) {
    const cx = Math.floor((wsp.x - st.ox) / st.cell), cy = Math.floor((wsp.y - st.oy) / st.cell);
    if (cx >= 0 && cy >= 0 && cx < m.w && cy < m.h && st.explored[cy * m.w + cx]) {
      dot(cx, cy, 3.4, wsp.chase ? '#ff8a94' : '#a8dcff');
    }
  }
  const pcx = (st.player.x - st.ox) / st.cell, pcy = (st.player.y - st.oy) / st.cell;
  ctx.fillStyle = '#fff6d8';
  ctx.strokeStyle = '#e0a33e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(mox + pcx * mc, moy + pcy * mc, 5.5, 0, 6.29); ctx.fill(); ctx.stroke();

  const explored = Math.round((st.exploredCount / (m.w * m.h)) * 100);
  let y = mapY + mapH + 34;
  ctx.font = '700 15px Verdana, sans-serif';
  ctx.fillStyle = '#f4f6fb';
  ctx.fillText(`Explored  ${explored}%`, x + 20, y);
  // Explored bar.
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x + 20, y + 10, w - 40, 12, 6); ctx.fill();
  ctx.fillStyle = th.accent;
  if (explored > 0) { roundRect(ctx, x + 20, y + 10, ((w - 40) * explored) / 100, 12, 6); ctx.fill(); }

  y += 56;
  ctx.font = '700 15px Verdana, sans-serif';
  ctx.fillStyle = '#f4f6fb';
  ctx.fillText('Sun Shards', x + 20, y);
  for (let i = 0; i < 3; i++) {
    const gx = x + 170 + i * 44, gy = y - 6;
    ctx.fillStyle = i < st.shardsGot ? '#ffd166' : 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(gx, gy - 13); ctx.lineTo(gx + 10, gy); ctx.lineTo(gx, gy + 13); ctx.lineTo(gx - 10, gy);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,150,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  ctx.font = '600 14px Verdana, sans-serif';
  ctx.fillStyle = st.gateOpen ? '#ffe9a8' : 'rgba(220,228,240,0.85)';
  ctx.fillText(st.gateOpen ? 'Gate OPEN — escape!' : 'Gate sealed — find the shards', x + 20, y + 30);

  // Compass toward the gate once it is open (or explored).
  y += 66;
  const ccx = x + 52, ccy = y + 26;
  ctx.strokeStyle = 'rgba(255,201,94,0.45)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(ccx, ccy, 30, 0, 6.29); ctx.stroke();
  ctx.font = '700 11px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(220,228,240,0.8)';
  ctx.textAlign = 'center';
  ctx.fillText('N', ccx, ccy - 36);
  const gatePx = st.ox + (m.exit.x + 0.5) * st.cell, gatePy = st.oy + (m.exit.y + 0.5) * st.cell;
  const ang = Math.atan2(gatePy - st.player.y, gatePx - st.player.x);
  const showNeedle = st.gateOpen || st.explored[m.exit.y * m.w + m.exit.x];
  ctx.save();
  ctx.translate(ccx, ccy);
  ctx.rotate(showNeedle ? ang : -Math.PI / 2 + Math.sin(st.t * 0.8) * 0.6);
  ctx.fillStyle = showNeedle ? '#ffd166' : 'rgba(160,170,190,0.7)';
  ctx.beginPath();
  ctx.moveTo(24, 0); ctx.lineTo(-8, -7); ctx.lineTo(-3, 0); ctx.lineTo(-8, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.font = '600 13.5px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(226,233,244,0.92)';
  const gateDist = Math.round(Math.hypot(m.exit.x - pcx, m.exit.y - pcy));
  ctx.fillText(showNeedle ? `Exit gate: ${gateDist} cells away` : 'Compass sleeps until the', x + 100, ccy - 4);
  if (!showNeedle) ctx.fillText('gate wakes (3 shards).', x + 100, ccy + 16);

  // Stamina + run totals + controls.
  y += 92;
  ctx.font = '700 13px Verdana, sans-serif';
  ctx.fillStyle = '#f4f6fb';
  ctx.fillText('Dash stamina (Shift)', x + 20, y);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x + 20, y + 9, w - 40, 11, 5); ctx.fill();
  ctx.fillStyle = st.stamina > 25 ? '#8fd47a' : '#e08a5a';
  if (st.stamina > 1) { roundRect(ctx, x + 20, y + 9, ((w - 40) * st.stamina) / 100, 11, 5); ctx.fill(); }

  y += 52;
  ctx.font = '600 13.5px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(226,233,244,0.92)';
  ctx.fillText(`Run total  ${formatTime(st.totalTime + (st.mode === 'play' ? st.time : 0))} · ${st.totalSteps + st.steps} steps`, x + 20, y);
  ctx.fillText(`Score so far  ${st.totalScore}`, x + 20, y + 22);
  ctx.fillStyle = 'rgba(180,192,210,0.85)';
  ctx.font = '600 12.5px Verdana, sans-serif';
  ctx.fillText('WASD/arrows move · click = walk there', x + 20, y + 50);
  ctx.fillText('Shift dash · F flare · P pause · R restart · M mute', x + 20, y + 70);
}

function drawMessage(ctx, st) {
  if (st.messageT <= 0 || !st.message) return;
  ctx.font = '700 19px Georgia, serif';
  const w = ctx.measureText(st.message).width + 48;
  const x = VIEW.playX + (VIEW.playW - w) / 2, y = VIEW.playY + 16;
  panelBox(ctx, x, y, w, 42, 'rgba(24,20,12,0.92)');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(st.message, x + w / 2, y + 28);
}

function starsRow(ctx, cx, y, stars, size = 30) {
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * (size * 2.1);
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? size * 0.45 : size;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = i < stars ? '#ffd166' : 'rgba(255,255,255,0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,150,0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}

function drawMenu(ctx, st) {
  const cx = VIEW.playX + VIEW.playW / 2;
  ctx.fillStyle = 'rgba(6,9,13,0.45)';
  ctx.fillRect(VIEW.playX, VIEW.playY, VIEW.playW, VIEW.playH);
  panelBox(ctx, cx - 340, 168, 680, 468, 'rgba(13,17,24,0.92)');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 60px Georgia, serif';
  ctx.fillText('LANTERN DEPTHS', cx, 252);
  ctx.font = 'italic 600 20px Georgia, serif';
  ctx.fillStyle = 'rgba(232,238,248,0.92)';
  ctx.fillText('Five drowned labyrinths. One lantern. Three Sun Shards a depth.', cx, 286);
  // Shard trio emblem.
  for (let i = 0; i < 3; i++) {
    const gx = cx + (i - 1) * 56, gy = 332 + Math.sin(st.t * 2.4 + i) * 4;
    const g = ctx.createRadialGradient(gx, gy, 1, gx, gy, 34);
    g.addColorStop(0, 'rgba(255,215,110,0.6)'); g.addColorStop(1, 'rgba(255,190,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(gx, gy, 34, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(gx, gy - 20); ctx.lineTo(gx + 13, gy); ctx.lineTo(gx, gy + 20); ctx.lineTo(gx - 13, gy);
    ctx.closePath(); ctx.fill();
  }
  ctx.font = '600 18px Verdana, sans-serif';
  ctx.fillStyle = '#eef2f9';
  const lines = [
    'Explore by lantern-light — the map fills as you go.',
    'Collect 3 Sun Shards to wake the exit gate, then escape.',
    'Wisps patrol the dark: a touch costs +10 seconds.',
    'Every depth is timed and step-counted. Earn 3 stars.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, cx, 398 + i * 30));
  ctx.font = '600 15.5px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(190,202,220,0.95)';
  ctx.fillText('WASD / arrows move · Shift dash · F lantern flare · click to walk', cx, 540);
  ctx.fillText('P pause · R restart depth · M mute · swipe / tap on touch', cx, 566);
  const pulse = 0.75 + 0.25 * Math.sin(st.t * 3.4);
  ctx.font = '700 25px Georgia, serif';
  ctx.fillStyle = `rgba(255,233,168,${pulse})`;
  ctx.fillText('Press ENTER to descend', cx, 618);
}

function drawWin(ctx, st) {
  const cx = VIEW.playX + VIEW.playW / 2;
  ctx.fillStyle = 'rgba(6,9,13,0.52)';
  ctx.fillRect(VIEW.playX, VIEW.playY, VIEW.playW, VIEW.playH);
  const final = st.mode === 'finalWin';
  panelBox(ctx, cx - 350, final ? 128 : 158, 700, final ? 548 : 472, 'rgba(13,17,24,0.94)');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 46px Georgia, serif';
  ctx.fillText(final ? 'THE HEART IS LIT' : `DEPTH ${st.depth} CLEARED`, cx, final ? 208 : 238);
  const r = st.lastResult;
  if (r) starsRow(ctx, cx, final ? 262 : 292, r.stars, 30);
  ctx.font = '600 19px Verdana, sans-serif';
  ctx.fillStyle = '#eef2f9';
  if (r) {
    ctx.fillText(`Time ${formatTime(r.time)}  (par ${formatTime(r.par)})    Steps ${r.steps}`, cx, final ? 330 : 360);
    ctx.fillText(`Explored ${r.explored}%    Shards 3/3    Depth score ${r.score}`, cx, final ? 362 : 392);
  }
  if (final) {
    ctx.font = '700 17px Verdana, sans-serif';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('FULL DESCENT', cx, 414);
    ctx.font = '600 17px Verdana, sans-serif';
    ctx.fillStyle = '#eef2f9';
    st.results.forEach((res, i) => {
      ctx.fillText(`Depth ${res.depth}:  ${formatTime(res.time)} · ${res.steps} steps · ${res.explored}% mapped · ${'★'.repeat(res.stars)}${'☆'.repeat(3 - res.stars)}`,
        cx, 446 + i * 27);
    });
    ctx.font = '700 21px Verdana, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(`Total ${formatTime(st.totalTime)} · ${st.totalSteps} steps · Score ${st.totalScore}`, cx, 446 + st.results.length * 27 + 14);
    ctx.font = '700 22px Georgia, serif';
    ctx.fillText('ENTER — back to the surface', cx, 652);
  } else {
    ctx.font = 'italic 600 18px Georgia, serif';
    ctx.fillStyle = 'rgba(232,238,248,0.92)';
    ctx.fillText(`Next: Depth ${st.depth + 1} — ${DEPTHS[st.depth].name}`, cx, 452);
    ctx.font = '700 24px Georgia, serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('Press ENTER to descend deeper', cx, 540);
    ctx.font = '600 15px Verdana, sans-serif';
    ctx.fillStyle = 'rgba(190,202,220,0.9)';
    ctx.fillText(`Run so far: ${formatTime(st.totalTime)} · ${st.totalSteps} steps · score ${st.totalScore}`, cx, 582);
  }
}

function drawPause(ctx, st) {
  const cx = VIEW.playX + VIEW.playW / 2, cy = VIEW.playY + VIEW.playH / 2;
  ctx.fillStyle = 'rgba(6,9,13,0.55)';
  ctx.fillRect(VIEW.playX, VIEW.playY, VIEW.playW, VIEW.playH);
  panelBox(ctx, cx - 230, cy - 110, 460, 220, 'rgba(13,17,24,0.94)');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 40px Georgia, serif';
  ctx.fillText('PAUSED', cx, cy - 34);
  ctx.font = '600 17px Verdana, sans-serif';
  ctx.fillStyle = '#eef2f9';
  ctx.fillText(`Depth ${st.depth} · ${formatTime(st.time)} · ${st.steps} steps · shards ${st.shardsGot}/3`, cx, cy + 12);
  ctx.fillText('P resume · R restart depth · M mute', cx, cy + 48);
}

export function draw(ctx, st) {
  // Backdrop.
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  bg.addColorStop(0, '#10151d'); bg.addColorStop(1, '#090c11');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Playfield frame.
  panelBox(ctx, VIEW.playX - 6, VIEW.playY - 6, VIEW.playW + 12, VIEW.playH + 12, 'rgba(20,25,33,0.9)');
  ctx.save();
  roundRect(ctx, VIEW.playX, VIEW.playY, VIEW.playW, VIEW.playH, 10);
  ctx.clip();
  ctx.fillStyle = DEPTHS[st.depth - 1].theme.fog;
  ctx.fillRect(VIEW.playX, VIEW.playY, VIEW.playW, VIEW.playH);
  drawFloorAndWalls(ctx, st);
  drawPathHint(ctx, st);
  drawWisps(ctx, st);
  drawKeeper(ctx, st);
  drawFogAndLight(ctx, st);
  drawParticles(ctx, st);
  if (st.penaltyFlash > 0) {
    ctx.fillStyle = `rgba(255,70,80,${st.penaltyFlash * 0.28})`;
    ctx.fillRect(VIEW.playX, VIEW.playY, VIEW.playW, VIEW.playH);
    ctx.textAlign = 'center';
    ctx.font = '700 44px Georgia, serif';
    ctx.fillStyle = `rgba(255,190,195,${st.penaltyFlash})`;
    ctx.fillText('+10s', st.player.x, st.player.y - st.cell * 0.9);
  }
  ctx.restore();

  drawTopBar(ctx, st);
  drawPanel(ctx, st);
  drawMessage(ctx, st);
  if (st.mode === 'menu') drawMenu(ctx, st);
  else if (st.mode === 'depthWin' || st.mode === 'finalWin') drawWin(ctx, st);
  else if (st.mode === 'pause') drawPause(ctx, st);
  if (st.muted) {
    ctx.textAlign = 'right';
    ctx.font = '700 13px Verdana, sans-serif';
    ctx.fillStyle = 'rgba(220,228,240,0.8)';
    ctx.fillText('MUTED (M)', VIEW.w - 40, VIEW.h - 18);
  }
}
