// Lantern Depths — seeded maze generation and pathfinding (pure, no DOM).
//
// Mazes are carved with a recursive backtracker, then a fraction of the
// remaining interior walls are knocked through ("loops") so there is never
// just one corridor to memorise — a wisp can always come around the other
// way. Walls are a bitmask per cell: N=1, E=2, S=4, W=8. The exit gate is
// the cell farthest from the start by BFS, and Sun Shards are placed by a
// greedy max-min spread over BFS distance so all three are worth hunting.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIRS = [
  { dx: 0, dy: -1, bit: 1, opp: 4 },
  { dx: 1, dy: 0, bit: 2, opp: 8 },
  { dx: 0, dy: 1, bit: 4, opp: 1 },
  { dx: -1, dy: 0, bit: 8, opp: 2 },
];

export function generateMaze(w, h, seed, loopFraction = 0.1) {
  const rng = mulberry32(seed);
  const cells = new Uint8Array(w * h).fill(15);
  const seen = new Uint8Array(w * h);
  const stack = [{ x: 0, y: h - 1 }];
  seen[(h - 1) * w] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      return nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[ny * w + nx];
    });
    if (!options.length) { stack.pop(); continue; }
    const d = options[Math.floor(rng() * options.length)];
    const nx = cur.x + d.dx, ny = cur.y + d.dy;
    cells[cur.y * w + cur.x] &= ~d.bit;
    cells[ny * w + nx] &= ~d.opp;
    seen[ny * w + nx] = 1;
    stack.push({ x: nx, y: ny });
  }
  // Knock through extra walls to create loops and shortcuts.
  const extra = Math.floor(w * h * loopFraction);
  for (let i = 0; i < extra; i++) {
    const x = Math.floor(rng() * w), y = Math.floor(rng() * h);
    const d = DIRS[Math.floor(rng() * 4)];
    const nx = x + d.dx, ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    cells[y * w + x] &= ~d.bit;
    cells[ny * w + nx] &= ~d.opp;
  }
  const maze = { w, h, cells, seed, start: { x: 0, y: h - 1 }, exit: { x: w - 1, y: 0 } };
  // The gate stands at the far end of the longest walk from the start.
  const dist = bfsDistances(maze, maze.start.x, maze.start.y);
  let best = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (dist[y * w + x] > best) { best = dist[y * w + x]; maze.exit = { x, y }; }
  }
  return maze;
}

export function neighbours(maze, x, y) {
  const walls = maze.cells[y * maze.w + x];
  const out = [];
  for (const d of DIRS) {
    if (walls & d.bit) continue;
    const nx = x + d.dx, ny = y + d.dy;
    if (nx >= 0 && ny >= 0 && nx < maze.w && ny < maze.h) out.push({ x: nx, y: ny });
  }
  return out;
}

export function bfsDistances(maze, sx, sy) {
  const dist = new Int32Array(maze.w * maze.h).fill(-1);
  const queue = [{ x: sx, y: sy }];
  dist[sy * maze.w + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const n of neighbours(maze, cur.x, cur.y)) {
      if (dist[n.y * maze.w + n.x] === -1) {
        dist[n.y * maze.w + n.x] = dist[cur.y * maze.w + cur.x] + 1;
        queue.push(n);
      }
    }
  }
  return dist;
}

export function bfsPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [{ x: sx, y: sy }];
  const prev = new Int32Array(maze.w * maze.h).fill(-2);
  prev[sy * maze.w + sx] = -1;
  const queue = [{ x: sx, y: sy }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const n of neighbours(maze, cur.x, cur.y)) {
      const idx = n.y * maze.w + n.x;
      if (prev[idx] !== -2) continue;
      prev[idx] = cur.y * maze.w + cur.x;
      if (n.x === tx && n.y === ty) {
        const path = [{ x: tx, y: ty }];
        let p = prev[idx];
        while (p !== -1) { path.push({ x: p % maze.w, y: Math.floor(p / maze.w) }); p = prev[p]; }
        return path.reverse();
      }
      queue.push(n);
    }
  }
  return null;
}

// Place `count` shards far from the start and far from each other: start
// with the farthest cell, then repeatedly add the cell whose nearest
// chosen point (start, exit or shard) is as distant as possible.
export function pickShardCells(maze, count, seed) {
  const rng = mulberry32(seed);
  const anchors = [maze.start, maze.exit];
  const distMaps = anchors.map((a) => bfsDistances(maze, a.x, a.y));
  const chosen = [];
  for (let k = 0; k < count; k++) {
    let bestScore = -1;
    let candidates = [];
    for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
      if (anchors.some((a) => a.x === x && a.y === y)) continue;
      if (chosen.some((c) => c.x === x && c.y === y)) continue;
      let nearest = Infinity;
      for (const dm of distMaps) nearest = Math.min(nearest, dm[y * maze.w + x]);
      const fromStart = distMaps[0][y * maze.w + x];
      const score = nearest * 2 + fromStart * 0.35 + rng() * 0.5;
      if (score > bestScore + 0.001) { bestScore = score; candidates = [{ x, y }]; }
      else if (score > bestScore - 2) candidates.push({ x, y });
    }
    const pick = candidates[Math.floor(rng() * candidates.length)] || { x: 1, y: 1 };
    chosen.push(pick);
    distMaps.push(bfsDistances(maze, pick.x, pick.y));
  }
  return chosen;
}
