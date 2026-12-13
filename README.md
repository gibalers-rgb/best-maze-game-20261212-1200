[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/gibalers-rgb/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/gibalers-rgb/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Lantern Depths

You are the lantern-keeper descending five drowned stone labyrinths. Each
depth is a fresh seeded maze wrapped in fog: only your lantern radius burns
clear, but every corridor you have seen stays dimly mapped — on the main
view and on the side-panel minimap, which visibly fills in as you explore.

Collect **3 Sun Shards** scattered far from the start to wake the sealed
exit gate, then escape through it while pale **wisps** patrol the dark — a
wisp's touch costs **+10 seconds** and throws you back to your last safe
cell. Every run is **timed and step-counted**, scored on shards, explored
percentage and time against par, and rated up to 3 stars per depth. Mazes
grow from 15×11 to 31×21 across the five depths, each with its own theme:
Mossy Shallows, Flooded Galleries, Ember Vaults, Violet Dark, and the Heart
of the Labyrinth.

## How to play

- **WASD / arrow keys** — move (smooth pixel movement, wall collision)
- **Shift** — dash, drains the stamina bar (empty bar locks dash until it recovers)
- **F** — lantern flare: briefly maps a wide radius for 30 stamina, but wisps notice the light
- **Mouse click / tap** — pathfind-walk to that cell (any move key cancels)
- **Swipe** — nudge-move on touch screens
- **Enter** — start / descend to the next depth
- **P** pause · **R** restart depth · **M** mute

The HUD always shows depth, timer, steps, shards (0/3) and explored %.
Once the gate opens, the panel compass points you home.

## Run it

```sh
node serve.ts
# open http://localhost:8080 in desktop Chrome
```

No build step, no dependencies, no network requests: `game/index.html`
plus plain ES modules and a canvas. All art is procedural (beveled stone,
moss, puddles, torches, fireflies) and all sound is synthesized WebAudio.

Screenshot poses are deterministic: `?shot=start|play|gate|end&seed=1`.

## Source layout

- `game/index.html` — page shell and canvas
- `game/src/main.js` — entrypoint, game state, movement, wisps, scoring
- `game/src/maze.js` — seeded recursive-backtracker mazes with loops, BFS
  pathfinding, farthest-cell exit, spread-out Sun Shard placement
- `game/src/render.js` — fog of war, lantern light, minimap, HUD, screens
- `game/src/config.js` — stage layout, depth table, colour themes
- `game/src/input.js` — keyboard, mouse pathfind-clicks, touch swipe
- `game/src/audio.js` — synthesized footsteps, chimes, gate, wisps
- `game/src/shots.js` — deterministic screenshot poses
- `main.ts` — hand-in program (copies `game/` + `screenshots/`, writes the
  dossier via `vendor/makefun-game.ts`)
- `serve.ts` — tiny local static server
