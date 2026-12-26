/* Puzzle run options: mate in 1, 2 or 3 for Checkmate Armageddon, and Puzzle Rush without a clock.
   Loaded before the main script in index.html, which calls these functions while a run is set up and played.

   How a run is described: run.kind is still 'rush', 'arm' or 'battle'.
     run.mins === 0          no clock (Puzzle Rush only)
     run.mate  1, 2 or 3     mate length (always 1 outside Armageddon)
   Best scores in 'chessfile.runs' are keyed <board>|<mins>|<strikes>, where the board is
     rush, arm, battle       as before (arm is mate in 1)
     arm2, arm3              Armageddon, mate in 2 and mate in 3
     rushEndless             Puzzle Rush without a clock. It must not start with 'rush|': the server
                             reads every 'rush|' key as a timed score for the "Rush best" on profiles. */

const MATE_RAMP = {   // where the puzzle ratings start, and how much each solve adds
  2: {base:550, step:35},
  3: {base:750, step:45}
};

// ----- options -----
const armMate = () => { const n = +$('runMate').value; return n === 2 || n === 3 ? n : 1; };
const runEndless = r => !!r && r.kind === 'rush' && r.mins === 0;
function runMinsFor(kind, v, fallback){   // 0 means no clock, and only Puzzle Rush has that
  if (xIs(kind)) return fallback;   // the modes in puzzle-extra.js have no time setting
  if (v == null || v === '') return fallback;
  return +v === 0 ? (kind === 'rush' ? 0 : fallback) : (+v || fallback);
}
function runBoard(kind, mins, mate){
  if (kind === 'rush' && mins === 0) return 'rushEndless';
  return kind === 'arm' && mate > 1 ? 'arm' + mate : kind;
}
const runRamp = (r, K) => r.kind === 'arm' && MATE_RAMP[r.mate] || K;

// ----- wording -----
const runMinsText = mins => mins === 0 ? 'Endless' : mins + ' min';
function runCfgText(c){ return (c.kind === 'arm' && c.mate > 1 ? 'mate in ' + c.mate + ' \u00B7 ' : '') + runMinsText(c.mins); }
function runBlurbText(c, K){
  if (runEndless(c)) return 'Solve as many puzzles as you can with no clock. They get harder as you go, and ' + (c.strikes === 1 ? 'one mistake ends' : 'three mistakes end') + ' the run.';
  if (c.kind === 'arm' && c.mate > 1) return 'Force checkmate in ' + (c.mate === 2 ? 'two' : 'three') + ' moves, as many times as you can before the clock runs out. Any move that still forces mate in time counts.';
  return K.blurb;
}
const runClockText = left => left === Infinity ? 'No clock' : mmss(left);

// ----- picking puzzles for mate in 2, mate in 3 and endless runs: the closest ratings, never twice in one run -----
function freshPick(target, r){
  const used = r.used || (r.used = new Set());
  const th = 'mateIn' + r.mate, len = r.mate * 2;   // the first move in the list is the opponent's
  const fits = p => !used.has(p.id) && (r.mate < 2 || (p.moves.length === len && p.themes.includes(th)));
  const near = list => list.sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target));
  const all = puzRemote.concat(PUZ_LOCAL).filter(fits);
  const fresh = near(all.filter(p => !puzSeen.has(p.id)));
  for (const pool of [fresh, near(all.filter(p => puzSeen.has(p.id)))]){   // seen ones only when nothing new is left
    while (pool.length){
      const p = pool.splice(Math.floor(Math.random() * Math.min(12, pool.length)), 1)[0];
      if (puzLegal(p)){ used.add(p.id); return p; }
    }
  }
  return null;
}

// ----- checking mates, so every correct solution is accepted -----
// Is the side to move checkmated / able to mate within n moves / to be mated within n more moves whatever it plays?
const mateNow = s => inCheck0(s) && !genLegal0(s).length;
function mateFind(s, n){   // a move that forces mate within n moves, or null
  const ms = genLegal0(s).map(m => { const ns = makeMove0(s, m); return {m, ns, ck:inCheck0(ns)}; });
  for (const x of ms) if (x.ck && !genLegal0(x.ns).length) return x.m;
  if (n < 2) return null;
  ms.sort((a, b) => b.ck - a.ck);   // checks first: they are usually the answer
  for (const x of ms) if (mateForced(x.ns, n - 1)) return x.m;
  return null;
}
function mateForced(s, n){
  const rs = genLegal0(s);
  if (!rs.length) return inCheck0(s);   // no moves and no check is stalemate, not mate
  if (n < 1) return false;
  for (const r of rs) if (!mateFind(makeMove0(s, r), n)) return false;
  return true;
}
function mateDistance(s, max){   // moves the attacker needs from here, or max + 1
  for (let n = 1; n <= max; n++) if (mateFind(s, n)) return n;
  return max + 1;
}
// The player chose m instead of the listed move, with n moves left to give mate, m included.
// Returns the rest of the solution from m on (longest defence, then mate), or null when m does not force mate.
function mateLine(s, m, n){
  let ns = makeMove0(s, m);
  if (!mateForced(ns, n - 1)) return null;
  const line = [uci0(m)];
  for (let left = n - 1; left > 0 && !mateNow(ns); left--){
    let reply = null, far = 0;
    for (const r of genLegal0(ns)){
      const d = mateDistance(makeMove0(ns, r), left);
      if (d > far){ far = d; reply = r; }
    }
    ns = makeMove0(ns, reply); line.push(uci0(reply));
    const mv = mateFind(ns, far);
    ns = makeMove0(ns, mv); line.push(uci0(mv));
    left = far;   // the loop takes one off
  }
  return line;
}
function runOtherMate(m){   // called for a move that is not the listed one; switches the puzzle to the player's own line if it works
  if (!run || run.kind !== 'arm' || !(run.mate > 1)) return false;
  const left = Math.ceil((puz.p.moves.length - puz.idx) / 2);
  const line = left > 1 ? mateLine(cur, m, left) : null;
  if (!line) return false;
  puz.p = Object.assign({}, puz.p, {moves:puz.p.moves.slice(0, puz.idx).concat(line)});   // a copy: the pool keeps the original
  return true;
}
