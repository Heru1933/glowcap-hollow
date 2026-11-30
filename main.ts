// Glowcap Hollow — make.fun entry program (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library, no
// network request). This program hands it in: it copies game/ and
// screenshots/ from beside this file into the output directory and writes
// output/dossier.json, the summary the judge reads, using the vendored
// make.fun library.
//
// Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outDir, { recursive: true });
cpSync(join(repoDir, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoDir, 'screenshots'))) {
  cpSync(join(repoDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// The caps the scorer enforces: at most 4 screenshots of 256 KiB each, at
// most 993 files / 48 MiB under game/, no game/ path over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; list every refusal we can find
  // so a local run shows the whole problem before anything is submitted.
  console.error(refusalReport(outDir, caps, err));
  process.exitCode = 1;
}

// ---- dossier refusal listing (my own check, same caps as buildDossier) ----

import { lstatSync, openSync, closeSync, readSync, readdirSync } from 'node:fs';

// Walk a directory tree and return every file's path relative to the root,
// plus its size. Directories are returned too, flagged, so entry counts match
// how the dossier counts them.
function walkTree(root: string): { rel: string; bytes: number; dir: boolean }[] {
  const found: { rel: string; bytes: number; dir: boolean }[] = [];
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let entries;
    try {
      entries = readdirSync(rel === '' ? root : join(root, rel), { withFileTypes: true });
    } catch {
      return found;
    }
    for (const e of entries) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      let st;
      try {
        st = lstatSync(join(root, path));
      } catch {
        continue;
      }
      if (st.isDirectory()) {
        found.push({ rel: path, bytes: 0, dir: true });
        stack.push(path);
      } else if (st.isFile()) {
        found.push({ rel: path, bytes: st.size, dir: false });
      } else {
        found.push({ rel: path, bytes: 0, dir: false });
      }
    }
  }
  return found;
}

function firstBytes(path: string, n: number): Buffer {
  const buf = Buffer.alloc(n);
  const fd = openSync(path, 'r');
  try {
    readSync(fd, buf, 0, n, 0);
  } finally {
    closeSync(fd);
  }
  return buf;
}

// Every refusal buildDossier could make of this output directory, one line
// each: game/ shape problems, screenshot problems, and cap overruns.
function listRefusals(dir: string, caps: DossierCaps): string[] {
  const lines: string[] = [];
  const gameDir = join(dir, 'game');
  const gameFiles = walkTree(gameDir);
  if (!existsSync(gameDir)) {
    lines.push('dossier: game/ is missing (it holds the static game files)');
  } else {
    const files = gameFiles.filter((f) => !f.dir);
    const tooLong = gameFiles.filter((f) => Buffer.byteLength(f.rel) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES));
    for (const f of tooLong.slice(0, 5)) {
      lines.push(`dossier cap: game/${f.rel} is a path of ${Buffer.byteLength(f.rel)} bytes (max ${caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES})`);
    }
    if (gameFiles.length > (caps.game_max_files ?? Infinity)) {
      lines.push(`dossier cap: game/ has ${gameFiles.length} entries (max ${caps.game_max_files})`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > (caps.game_max_bytes ?? Infinity)) {
      lines.push(`dossier cap: game/ files come to ${total} bytes (max ${caps.game_max_bytes})`);
    }
    const index = files.find((f) => f.rel === 'index.html');
    if (!index) lines.push('dossier: game/index.html is missing (the page a browser opens)');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      lines.push(`dossier cap: game/index.html is ${index.bytes} bytes (max ${INDEX_HTML_MAX_BYTES})`);
    }
    const links = gameFiles.filter((f) => {
      try {
        return lstatSync(join(gameDir, f.rel)).isSymbolicLink();
      } catch {
        return false;
      }
    });
    for (const f of links) lines.push(`dossier: game/${f.rel} is a symbolic link (game/ holds plain files only)`);
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsDir)) {
    lines.push('dossier: screenshots/ is missing (it holds the screenshots)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) lines.push('dossier: screenshots/ holds no image');
    if (shots.length > maxShots) {
      lines.push(`dossier cap: screenshots/ has ${shots.length} files (max ${maxShots})`);
    }
    const pngHead = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        lines.push(`dossier: screenshots/${name}: bad name (letters, digits, . _ -, 1-128 chars)`);
      }
      const path = join(shotsDir, name);
      const size = lstatSync(path).size;
      if (size > maxShotBytes) {
        lines.push(`dossier cap: screenshots/${name} is ${size} bytes (max ${maxShotBytes})`);
      }
      const head = firstBytes(path, 8);
      const isPng = head.equals(pngHead);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) {
        lines.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return lines;
}

function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = listRefusals(dir, caps);
  } catch {
    // If the walk itself failed, buildDossier's own message still says why.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
