// Lantern Depths — entrypoint and game state.
//
// You are the lantern-keeper descending a drowned stone labyrinth. Each
// depth is a fresh seeded maze wrapped in fog: only your lantern radius is
// fully lit, but every cell you have seen stays dimly mapped — on the main
// view and on the side-panel minimap, which fills in as you explore.
// Three Sun Shards unlock the exit gate; pale wisps patrol the corridors
// and a touch costs you ten seconds. Every run is timed and step-counted.
//
// Controls: WASD / arrows move, Shift dashes (stamina), F flares the
// lantern wide for a moment (30 stamina — maps a big radius, but wisps
// notice the light), click a cell to pathfind-walk there, P pauses,
// M mutes, R restarts the depth, Enter starts / descends.

import { DEPTHS, VIEW } from './config.js';
import { generateMaze, bfsPath, bfsDistances, pickShardCells, mulberry32 } from './maze.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { draw } from './render.js';
import { applyShotPose } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.w;
canvas.height = VIEW.h;

const params = new URLSearchParams(location.search);
const baseSeed = Number.parseInt(params.get('seed') || '7', 10) || 7;
const shotPose = params.get('shot');

const audio = createAudio();
const input = createInput(canvas);

export const state = {
  mode: 'menu', // menu | play | pause | depthWin | finalWin
  depth: 1,
  seed: baseSeed,
  maze: null,
  cell: 40, ox: 0, oy: 0,
  player: { x: 0, y: 0, vx: 0, vy: 0, face: 1, walkPhase: 0, moving: false },
  explored: null, visible: null, exploredCount: 0,
  shards: [], shardsGot: 0, gateOpen: false,
  wisps: [],
  time: 0, totalTime: 0, steps: 0, totalSteps: 0, distPx: 0,
  stamina: 100, score: 0, totalScore: 0, flare: 0, dashLocked: false,
  path: [], pathTarget: null,
  message: '', messageT: 0,
  penaltyFlash: 0, invuln: 0, safeCell: null, safeTimer: 0,
  lastResult: null, results: [],
  t: 0, frozen: false, muted: false,
  particles: [],
};

function cellCenter(cx, cy) {
  return { x: state.ox + (cx + 0.5) * state.cell, y: state.oy + (cy + 0.5) * state.cell };
}
export function playerCell() {
  const m = state.maze;
  const cx = Math.max(0, Math.min(m.w - 1, Math.floor((state.player.x - state.ox) / state.cell)));
  const cy = Math.max(0, Math.min(m.h - 1, Math.floor((state.player.y - state.oy) / state.cell)));
  return { x: cx, y: cy };
}

export function loadDepth(depth, keepTotals = true) {
  const cfg = DEPTHS[depth - 1];
  const seed = (baseSeed * 100003 + depth * 7919) >>> 0;
  const maze = generateMaze(cfg.w, cfg.h, seed, cfg.loops);
  state.depth = depth;
  state.maze = maze;
  state.cell = Math.floor(Math.min(VIEW.playW / maze.w, VIEW.playH / maze.h));
  state.ox = VIEW.playX + Math.floor((VIEW.playW - state.cell * maze.w) / 2);
  state.oy = VIEW.playY + Math.floor((VIEW.playH - state.cell * maze.h) / 2);
  const start = cellCenter(maze.start.x, maze.start.y);
  state.player.x = start.x; state.player.y = start.y;
  state.player.vx = 0; state.player.vy = 0; state.player.face = 1;
  state.explored = new Uint8Array(maze.w * maze.h);
  state.visible = new Uint8Array(maze.w * maze.h);
  state.exploredCount = 0;
  const shardCells = pickShardCells(maze, 3, seed ^ 0x9e3779b9);
  state.shards = shardCells.map((c) => ({ cx: c.x, cy: c.y, got: false, spin: Math.random() * 6 }));
  state.shardsGot = 0;
  state.gateOpen = false;
  state.time = 0; state.steps = 0; state.distPx = 0;
  state.stamina = 100; state.flare = 0; state.dashLocked = false;
  state.path = []; state.pathTarget = null;
  state.penaltyFlash = 0; state.invuln = 0;
  state.safeCell = { ...maze.start }; state.safeTimer = 0;
  state.message = ''; state.messageT = 0;
  if (!keepTotals) { state.totalTime = 0; state.totalSteps = 0; state.totalScore = 0; state.results = []; }
  // Wisps spawn far from the start, on cells the keeper has not reached.
  const rng = mulberry32(seed ^ 0x51ab);
  const dist = bfsDistances(maze, maze.start.x, maze.start.y);
  const far = [];
  for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
    if (dist[y * maze.w + x] > maze.w * 0.7) far.push({ x, y });
  }
  state.wisps = [];
  for (let i = 0; i < cfg.wisps && far.length; i++) {
    const c = far[Math.floor(rng() * far.length)];
    const p = cellCenter(c.x, c.y);
    state.wisps.push({ x: p.x, y: p.y, cx: c.x, cy: c.y, path: [], repath: rng() * 2, bob: rng() * 6, chase: false });
  }
  state.particles = [];
  for (let i = 0; i < 70; i++) {
    state.particles.push({
      x: VIEW.playX + rng() * VIEW.playW, y: VIEW.playY + rng() * VIEW.playH,
      s: 0.6 + rng() * 1.8, ph: rng() * 6.28, sp: 4 + rng() * 10,
    });
  }
  updateVisibility();
}

function updateVisibility() {
  const m = state.maze;
  const pc = playerCell();
  // A lantern flare (F) briefly maps a much wider radius.
  const R = state.flare > 0 ? 4.6 : 2.7;
  state.visible.fill(0);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const d = Math.hypot(x - pc.x, y - pc.y);
    if (d <= R) {
      state.visible[y * m.w + x] = 1;
      if (!state.explored[y * m.w + x]) { state.explored[y * m.w + x] = 1; state.exploredCount++; }
    }
  }
}

export function exploredPct() {
  const m = state.maze;
  return Math.round((state.exploredCount / (m.w * m.h)) * 100);
}

function say(text, seconds = 2.6) { state.message = text; state.messageT = seconds; }

// Circle-vs-wall-segment collision: walls are axis-aligned segments on cell
// edges; push the keeper out of any segment closer than the body radius.
function collide(p, r) {
  const m = state.maze, c = state.cell;
  const pc = playerCell();
  for (let cy = Math.max(0, pc.y - 1); cy <= Math.min(m.h - 1, pc.y + 1); cy++) {
    for (let cx = Math.max(0, pc.x - 1); cx <= Math.min(m.w - 1, pc.x + 1); cx++) {
      const walls = m.cells[cy * m.w + cx];
      const x0 = state.ox + cx * c, y0 = state.oy + cy * c, x1 = x0 + c, y1 = y0 + c;
      const segs = [];
      if (walls & 1) segs.push([x0, y0, x1, y0]);
      if (walls & 2) segs.push([x1, y0, x1, y1]);
      if (walls & 4) segs.push([x0, y1, x1, y1]);
      if (walls & 8) segs.push([x0, y0, x0, y1]);
      for (const [ax, ay, bx, by] of segs) {
        const dx = bx - ax, dy = by - ay;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - ax) * dx + (p.y - ay) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const qx = ax + dx * t, qy = ay + dy * t;
        let ex = p.x - qx, ey = p.y - qy;
        const d = Math.hypot(ex, ey);
        if (d < r && d > 0.0001) { p.x = qx + (ex / d) * r; p.y = qy + (ey / d) * r; }
        else if (d <= 0.0001) { p.y = qy + r; }
      }
    }
  }
}

function movePlayer(dt) {
  const p = state.player;
  let mx = input.axis.x, my = input.axis.y;
  if (mx !== 0 || my !== 0) { state.path = []; state.pathTarget = null; }
  if ((mx === 0 && my === 0) && state.path.length) {
    const next = state.path[0];
    const c = cellCenter(next.x, next.y);
    const dx = c.x - p.x, dy = c.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < state.cell * 0.16) state.path.shift();
    else { mx = dx / d; my = dy / d; }
  }
  const mag = Math.hypot(mx, my);
  p.moving = mag > 0.01;
  // Dash lockout hysteresis: draining the bar dry locks dashing until it
  // recovers past a quarter, so holding Shift cannot stutter-dash.
  if (state.stamina <= 0.5) state.dashLocked = true;
  if (state.dashLocked && state.stamina >= 25) state.dashLocked = false;
  const dashing = input.dash && p.moving && !state.dashLocked && state.stamina > 1;
  if (dashing) state.stamina = Math.max(0, state.stamina - 42 * dt);
  else state.stamina = Math.min(100, state.stamina + 20 * dt);
  const speed = state.cell * (dashing ? 5.4 : 3.4);
  if (p.moving) {
    const nx = mx / (mag || 1), ny = my / (mag || 1);
    if (Math.abs(nx) > 0.2) p.face = nx > 0 ? 1 : -1;
    const ox = p.x, oy = p.y;
    p.x += nx * speed * dt;
    p.y += ny * speed * dt;
    collide(p, state.cell * 0.30);
    const moved = Math.hypot(p.x - ox, p.y - oy);
    state.distPx += moved;
    state.steps = Math.floor(state.distPx / (state.cell * 0.72));
    p.walkPhase += dt * (dashing ? 15 : 10);
    if (Math.floor(state.distPx / (state.cell * 0.72)) % 2 === 0 && moved > 0) audio.step();
  }
  updateVisibility();
}

function updateWisps(dt) {
  const m = state.maze;
  const pc = playerCell();
  const distFromPlayer = bfsDistances(m, pc.x, pc.y);
  for (const w of state.wisps) {
    w.bob += dt * 3;
    w.repath -= dt;
    const wcell = {
      x: Math.max(0, Math.min(m.w - 1, Math.floor((w.x - state.ox) / state.cell))),
      y: Math.max(0, Math.min(m.h - 1, Math.floor((w.y - state.oy) / state.cell))),
    };
    const dToPlayer = distFromPlayer[wcell.y * m.w + wcell.x];
    w.chase = dToPlayer >= 0 && dToPlayer <= 6;
    if (w.repath <= 0 || w.path.length === 0) {
      w.repath = w.chase ? 0.45 : 2.5;
      let target;
      if (w.chase) target = pc;
      else {
        // Patrol: wander to a random cell a few corridors away.
        target = { x: Math.floor(Math.random() * m.w), y: Math.floor(Math.random() * m.h) };
      }
      const path = bfsPath(m, wcell.x, wcell.y, target.x, target.y);
      if (path) w.path = path.slice(1);
    }
    if (w.path.length) {
      const c = cellCenter(w.path[0].x, w.path[0].y);
      const dx = c.x - w.x, dy = c.y - w.y, d = Math.hypot(dx, dy);
      const sp = state.cell * (w.chase ? 2.55 : 1.55);
      if (d < state.cell * 0.14) w.path.shift();
      else { w.x += (dx / d) * sp * dt; w.y += (dy / d) * sp * dt; }
    }
    // A wisp's touch: +10 seconds and back to the last safe cell.
    if (state.invuln <= 0 && Math.hypot(w.x - state.player.x, w.y - state.player.y) < state.cell * 0.52) {
      state.time += 10;
      state.penaltyFlash = 1;
      state.invuln = 2.2;
      const safe = cellCenter(state.safeCell.x, state.safeCell.y);
      state.player.x = safe.x; state.player.y = safe.y;
      state.path = []; state.pathTarget = null;
      say('A wisp brushes you — +10 seconds!', 2.8);
      audio.wispHit();
      updateVisibility();
    }
  }
  if (state.wisps.some((w) => w.chase)) audio.wispNear();
}

function checkPickupsAndGate() {
  const p = state.player;
  for (const s of state.shards) {
    if (s.got) continue;
    const c = cellCenter(s.cx, s.cy);
    if (Math.hypot(c.x - p.x, c.y - p.y) < state.cell * 0.55) {
      s.got = true;
      state.shardsGot++;
      audio.shard(state.shardsGot);
      if (state.shardsGot >= 3) {
        state.gateOpen = true;
        say('The exit gate blazes open — follow the compass!', 3.4);
        audio.gate();
      } else {
        say(`Sun Shard ${state.shardsGot} of 3 — the gate still sleeps.`, 2.6);
      }
    }
  }
  const m = state.maze;
  const gate = cellCenter(m.exit.x, m.exit.y);
  const nearGate = Math.hypot(gate.x - p.x, gate.y - p.y) < state.cell * 0.62;
  if (nearGate && !state.gateOpen && state.messageT <= 0) {
    say(`The gate is sealed. Sun Shards: ${state.shardsGot}/3.`, 1.6);
  }
  if (nearGate && state.gateOpen) finishDepth();
}

function finishDepth() {
  const cfg = DEPTHS[state.depth - 1];
  const timeBonus = Math.max(0, Math.round((cfg.par - state.time) * 8));
  const exploreBonus = exploredPct() * 4;
  const score = state.shardsGot * 300 + exploreBonus + timeBonus;
  const stars = state.time <= cfg.par * 0.75 ? 3 : state.time <= cfg.par * 1.25 ? 2 : 1;
  state.lastResult = {
    depth: state.depth, time: state.time, steps: state.steps,
    explored: exploredPct(), score, stars, par: cfg.par,
  };
  state.results.push(state.lastResult);
  state.totalTime += state.time;
  state.totalSteps += state.steps;
  state.totalScore += score;
  state.mode = state.depth >= DEPTHS.length ? 'finalWin' : 'depthWin';
  audio.win();
}

function handleClick() {
  if (!input.clicked) return;
  const { x, y } = input.clicked;
  input.clicked = null;
  if (state.mode === 'menu') { startRun(); return; }
  if (state.mode !== 'play') return;
  const m = state.maze;
  const cx = Math.floor((x - state.ox) / state.cell);
  const cy = Math.floor((y - state.oy) / state.cell);
  if (cx < 0 || cy < 0 || cx >= m.w || cy >= m.h) return;
  const pc = playerCell();
  const path = bfsPath(m, pc.x, pc.y, cx, cy);
  if (path && path.length > 1) {
    state.path = path.slice(1);
    state.pathTarget = { x: cx, y: cy };
    audio.click();
  }
}

function startRun() {
  loadDepth(1, false);
  state.mode = 'play';
  say('Find 3 Sun Shards to wake the gate.', 3.2);
  audio.start();
}

function handleKeys() {
  for (const key of input.pressed) {
    if (key === 'Enter' || key === ' ') {
      if (state.mode === 'menu') startRun();
      else if (state.mode === 'depthWin') { loadDepth(state.depth + 1); state.mode = 'play'; say(`Depth ${state.depth} — the dark deepens.`, 2.8); }
      else if (state.mode === 'finalWin') { state.mode = 'menu'; loadDepth(1, false); }
    }
    if (key === 'p' || key === 'P' || key === 'Escape') {
      if (state.mode === 'play') state.mode = 'pause';
      else if (state.mode === 'pause') state.mode = 'play';
    }
    if (key === 'm' || key === 'M') { state.muted = !state.muted; audio.setMuted(state.muted); }
    if ((key === 'f' || key === 'F') && state.mode === 'play' && state.flare <= 0) {
      if (state.stamina >= 30) {
        state.stamina -= 30;
        state.flare = 1.4;
        updateVisibility();
        // The flare is a beacon: nearby wisps turn toward the light.
        for (const w of state.wisps) w.repath = 0;
        say('Lantern flare — the map blooms, but wisps notice.', 2.2);
        audio.flare();
      } else {
        say('Not enough stamina to flare (needs 30).', 1.8);
      }
    }
    if ((key === 'r' || key === 'R') && (state.mode === 'play' || state.mode === 'pause')) {
      const depth = state.depth;
      loadDepth(depth);
      state.mode = 'play';
      say(`Depth ${depth} restarted.`, 2);
    }
  }
  input.pressed.length = 0;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.frozen) {
    state.t += dt;
    handleKeys();
    handleClick();
    if (state.mode === 'play') {
      state.time += dt;
      if (state.messageT > 0) state.messageT -= dt;
      if (state.penaltyFlash > 0) state.penaltyFlash = Math.max(0, state.penaltyFlash - dt * 1.4);
      if (state.invuln > 0) state.invuln -= dt;
      if (state.flare > 0) {
        state.flare -= dt;
        if (state.flare <= 0) updateVisibility();
      }
      state.safeTimer += dt;
      if (state.safeTimer > 3 && !state.wisps.some((w) => w.chase)) {
        state.safeCell = playerCell();
        state.safeTimer = 0;
      }
      movePlayer(dt);
      updateWisps(dt);
      checkPickupsAndGate();
    } else if (state.messageT > 0) {
      state.messageT -= dt;
    }
    for (const pt of state.particles) {
      pt.y -= pt.sp * dt * 0.35;
      pt.x += Math.sin(state.t * 0.7 + pt.ph) * 6 * dt;
      if (pt.y < VIEW.playY) pt.y = VIEW.playY + VIEW.playH;
    }
  }
  draw(ctx, state);
  requestAnimationFrame(frame);
}

loadDepth(1, false);
if (shotPose) applyShotPose(state, shotPose, { loadDepth, cellCenter, playerCell, exploredPct });
requestAnimationFrame(frame);
