// Lantern Depths — hand-in program for make.fun's best-maze-game bounty.
//
// The game is plain static files under game/ (game/index.html plus its ES
// modules, no library, no network request at all). This program hands it
// in: it copies game/ and screenshots/ from beside this file to /output
// and writes /output/dossier.json with the kit's vendored library.
//
// Local run:  MAKEFUN_OUTPUT_DIR=/tmp/maze-out node main.ts
// Play it:    node serve.ts   then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Scorer caps from the kit rules: dossier text 160 KiB, at most 4
// screenshots of 256 KiB each, game/ at most 993 entries / 48 MiB, no
// path over 1,000 bytes, index.html at most 1 MiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const gameIndex = join(here, 'game', 'index.html');
const shotsDir = join(here, 'screenshots');

if (!existsSync(gameIndex)) {
  console.error('main.ts: game/index.html is missing — the game has no page to open.');
  process.exitCode = 1;
} else if (!existsSync(shotsDir) || readdirSync(shotsDir).filter((n) => !n.startsWith('.')).length === 0) {
  console.error('main.ts: screenshots/ holds no image — the judge needs 3 or 4 screenshots of the game.');
  process.exitCode = 1;
} else {
  const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
  const problems: string[] = [];
  if (shots.length < 3 || shots.length > 4) {
    problems.push(`screenshots/ holds ${shots.length} image(s), the scorer wants 3 or 4`);
  }
  for (const shot of shots) {
    const size = statSync(join(shotsDir, shot)).size;
    if (size > (caps.screenshots?.max_bytes ?? 262144)) {
      problems.push(`${shot} is ${size} bytes, over the 256 KiB screenshot cap`);
    }
  }
  const indexSize = statSync(gameIndex).size;
  if (indexSize > 1048576) {
    problems.push(`game/index.html is ${indexSize} bytes, over the 1 MiB cap`);
  }
  if (problems.length > 0) {
    for (const problem of problems) console.error(`main.ts: ${problem}.`);
    process.exitCode = 1;
  } else {
    mkdirSync(out, { recursive: true });
    cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
    mkdirSync(join(out, 'screenshots'), { recursive: true });
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
    try {
      const dossier = buildDossier(out, caps);
      writeFileSync(join(out, 'dossier.json'), dossier);
      const shotSizes = shots
        .map((shot) => `${shot} ${statSync(join(out, 'screenshots', shot)).size} bytes`)
        .join(', ');
      console.log(`main.ts: handed in game/ + ${shots.length} screenshot(s) + dossier.json (${dossier.length} bytes) to ${out}`);
      console.log(`main.ts: screenshots: ${shotSizes}`);
    } catch (err) {
      if (err instanceof DossierError) {
        console.error(`main.ts: no dossier.json written: ${err.message}`);
        process.exitCode = 1;
      } else {
        throw err;
      }
    }
  }
}
