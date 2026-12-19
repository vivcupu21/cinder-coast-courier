// Cinder Coast Courier — make.fun entry program (Node 22, no dependencies).
// Copies the static game and its screenshots to the output directory and
// writes the dossier the judge reads, using the kit's vendored library.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Fail loudly before copying if the hand-in is incomplete: the game page and
// 3-4 screenshots must be present beside this program.
if (!existsSync(join(here, 'game', 'index.html'))) {
  throw new Error('cinder-coast-courier: game/index.html is missing');
}
const shots = readdirSync(join(here, 'screenshots')).filter((n) => /\.(png|jpe?g)$/i.test(n));
if (shots.length < 3 || shots.length > 4) {
  throw new Error(`cinder-coast-courier: expected 3-4 screenshots, found ${shots.length}`);
}

mkdirSync(out, { recursive: true });
for (const dir of ['game', 'screenshots']) {
  rmSync(join(out, dir), { recursive: true, force: true });
  cpSync(join(here, dir), join(out, dir), { recursive: true });
}
// The gate's caps, exactly as the vendored library documents them. Only
// text_max_bytes shapes the dossier bytes; the rest refuse an over-cap entry
// here, the same way the scorer would refuse it there.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
} as const;
const dossier = buildDossier(out, CAPS);
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(
  `cinder-coast-courier: game/ + ${shots.length} screenshots copied, ` +
    `dossier.json ${dossier.length} bytes -> ${out}`,
);
