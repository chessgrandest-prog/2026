// Downloads the extra open-source piece sets from Lichess's repository into ./public/pieces
// Usage:  node get-pieces.mjs        (Node 18 or newer)
import { mkdir, writeFile } from 'node:fs/promises';

const SETS = ['staunty', 'cardinal', 'maestro', 'fresca', 'gioco', 'tatiana', 'pirouetti'];
const FILES = ['K', 'Q', 'R', 'B', 'N', 'P'].flatMap(p => ['w' + p, 'b' + p]);
const BASE = 'https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/';
let failed = 0;

for (const set of SETS) {
  await mkdir(`public/pieces/${set}`, { recursive: true });
  let ok = 0;
  for (const f of FILES) {
    try {
      const res = await fetch(`${BASE}${set}/${f}.svg`);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      await writeFile(`public/pieces/${set}/${f}.svg`, Buffer.from(await res.arrayBuffer()));
      ok++;
    } catch (e) { failed++; console.log(`  ${set}/${f}.svg failed: ${e.message}`); }
  }
  console.log(`${set}: ${ok}/${FILES.length} files`);
}

await writeFile('public/pieces/CREDITS.txt', `Piece sets from the Lichess collection (https://github.com/lichess-org/lila, see COPYING.md there).
staunty, cardinal, maestro, fresca, gioco, tatiana: by sadsnake1, CC BY-NC-SA 4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/)
pirouetti: by pirouetti, AGPL-3.0 or later
Please check COPYING.md in the Lichess repository for the current licence of each set.
`);
console.log(failed ? `\n${failed} file(s) failed. Check your connection and run it again.` : '\nDone. Put the "public" folder next to your index.html if you are not already using it.');
