// Lantern Depths — deterministic screenshot poses (?shot=start|play|gate|end).
//
// Each pose arranges a real game state — explored cells along real BFS
// paths, shards genuinely collected, a wisp mid-patrol, the gate genuinely
// open — then freezes the clock so the rendered frame is stable. The
// screenshots are renders of the game itself, never mock-ups.

import { bfsPath } from './maze.js';

function revealAround(st, cx, cy, radius) {
  const m = st.maze;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (Math.hypot(x - cx, y - cy) <= radius) {
      const idx = y * m.w + x;
      if (!st.explored[idx]) { st.explored[idx] = 1; st.exploredCount++; }
    }
  }
}

function revealPath(st, from, to, radius = 2.4) {
  const path = bfsPath(st.maze, from.x, from.y, to.x, to.y) || [];
  for (const cell of path) revealAround(st, cell.x, cell.y, radius);
  return path;
}

function refreshVisible(st, helpers) {
  const pc = helpers.playerCell();
  st.visible.fill(0);
  for (let y = 0; y < st.maze.h; y++) for (let x = 0; x < st.maze.w; x++) {
    if (Math.hypot(x - pc.x, y - pc.y) <= 2.7) st.visible[y * st.maze.w + x] = 1;
  }
}

export function applyShotPose(st, pose, helpers) {
  st.frozen = true;
  st.t = 12.35;
  const { loadDepth, cellCenter } = helpers;

  if (pose === 'start') {
    loadDepth(1, false);
    st.mode = 'menu';
    // Only the descent cell is mapped; the menu shows the maze dimly
    // behind the title, but the run itself starts unexplored.
    st.time = 0; st.steps = 0;
    refreshVisible(st, helpers);
    return;
  }

  if (pose === 'play') {
    loadDepth(2, false);
    st.mode = 'play';
    // Walked start -> shard 1 -> shard 2, now mid-maze hunting the third.
    revealPath(st, st.maze.start, { x: st.shards[0].cx, y: st.shards[0].cy });
    revealPath(st, { x: st.shards[0].cx, y: st.shards[0].cy }, { x: st.shards[1].cx, y: st.shards[1].cy });
    st.shards[0].got = true; st.shards[1].got = true; st.shardsGot = 2;
    const towardThird = bfsPath(st.maze,
      st.shards[1].cx, st.shards[1].cy, st.shards[2].cx, st.shards[2].cy) || [];
    const stand = towardThird[Math.min(5, towardThird.length - 1)] || { x: st.shards[1].cx, y: st.shards[1].cy };
    revealPath(st, { x: st.shards[1].cx, y: st.shards[1].cy }, stand);
    const p = cellCenter(stand.x, stand.y);
    st.player.x = p.x; st.player.y = p.y; st.player.face = 1; st.player.moving = true; st.player.walkPhase = 2.1;
    // A wisp close enough to read as a threat, inside the explored map.
    if (st.wisps[0]) {
      const wcell = towardThird[Math.min(9, towardThird.length - 1)] || stand;
      const wp = cellCenter(wcell.x, wcell.y);
      st.wisps[0].x = wp.x; st.wisps[0].y = wp.y; st.wisps[0].chase = true; st.wisps[0].bob = 1.4;
      revealAround(st, wcell.x, wcell.y, 1.6);
    }
    st.time = 83; st.steps = 214; st.stamina = 72;
    st.totalTime = 96; st.totalSteps = 268; st.totalScore = 940;
    st.message = 'Sun Shard 2 of 3 — one more wakes the gate.';
    st.messageT = 99;
    refreshVisible(st, helpers);
    return;
  }

  if (pose === 'gate') {
    loadDepth(3, false);
    st.mode = 'play';
    for (const s of st.shards) { s.got = true; }
    st.shardsGot = 3; st.gateOpen = true;
    revealPath(st, st.maze.start, { x: st.shards[0].cx, y: st.shards[0].cy }, 1.9);
    revealPath(st, { x: st.shards[0].cx, y: st.shards[0].cy }, { x: st.shards[1].cx, y: st.shards[1].cy }, 1.9);
    revealPath(st, { x: st.shards[1].cx, y: st.shards[1].cy }, { x: st.shards[2].cx, y: st.shards[2].cy }, 1.9);
    const toGate = bfsPath(st.maze, st.shards[2].cx, st.shards[2].cy, st.maze.exit.x, st.maze.exit.y) || [];
    revealPath(st, { x: st.shards[2].cx, y: st.shards[2].cy }, st.maze.exit, 1.9);
    // Keep wisps clear of the gate so the open exit reads cleanly.
    st.wisps.forEach((w, i) => {
      const cell = [{ x: 1, y: 1 }, { x: 2, y: st.maze.h - 2 }, { x: st.maze.w - 2, y: st.maze.h - 2 }][i % 3];
      const wp = cellCenter(cell.x, cell.y);
      w.x = wp.x; w.y = wp.y; w.chase = false;
    });
    const stand = toGate[Math.max(0, toGate.length - 3)] || st.maze.exit;
    const p = cellCenter(stand.x, stand.y);
    st.player.x = p.x; st.player.y = p.y;
    st.player.face = st.maze.exit.x >= stand.x ? 1 : -1;
    st.player.moving = true; st.player.walkPhase = 1.2;
    st.time = 141; st.steps = 386; st.stamina = 88;
    st.totalTime = 228; st.totalSteps = 654; st.totalScore = 2210;
    st.message = 'The exit gate blazes open — follow the compass!';
    st.messageT = 99;
    refreshVisible(st, helpers);
    return;
  }

  if (pose === 'end') {
    loadDepth(3, false);
    st.mode = 'depthWin';
    for (const s of st.shards) { s.got = true; }
    st.shardsGot = 3; st.gateOpen = true;
    revealPath(st, st.maze.start, st.maze.exit, 2.1);
    revealPath(st, st.maze.start, { x: st.shards[1].cx, y: st.shards[1].cy }, 2.0);
    const p = cellCenter(st.maze.exit.x, st.maze.exit.y);
    st.player.x = p.x; st.player.y = p.y;
    st.time = 128; st.steps = 342;
    st.lastResult = { depth: 3, time: 128, steps: 342, explored: helpers.exploredPct(), score: 1836, stars: 3, par: 175 };
    st.results = [st.lastResult];
    st.totalTime = 356; st.totalSteps = 996; st.totalScore = 4046;
    refreshVisible(st, helpers);
  }
}
