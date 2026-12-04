// CHAIN hand-in (Node 22, standard library only).
//
// The game is plain static files under game/ (game/index.html and its ES
// modules, no library, no network request). This program hands it in: it
// copies game/ and screenshots/ from beside this file to the output
// directory and writes /output/dossier.json, the summary the judge reads,
// with the vendored make.fun dossier library.
//
// Play it locally without a build step:
//   python3 -m http.server 8080 --directory game
// then open http://localhost:8080 — or just double-click game/index.html.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (reference/gate.json): game/ at most 993 files and
// 48 MiB, index.html at most 1 MiB, screenshots at most 4 files of 256 KiB,
// and the dossier text at most 160 KiB.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; the grader keeps a run's
  // output from you, so a local run (above) is where you read this.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
