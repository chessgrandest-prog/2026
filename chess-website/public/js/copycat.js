// The copycat bot: learns how one person plays from their games and plays like them. Used by the player lookup page.
//
//   Copycat.speeds(games)   the time controls to pick from: [{speed, label, games, enough, note, clock, clocks}]
//   Copycat.start({games, speed, clock, strength, name, onProgress}) -> {ok, reason, traits, engine, clock, note}
//   Copycat.stop()      turn the bot off          Copycat.cancel()  give up a start or test that is still running
//   Copycat.active()    null or {name, speed, clock, engine, stage}
//   Copycat.test({games, speed, onProgress})      how well it predicts games it was not shown
//
// How it picks a move. Maia 3 says how likely each move is for a player of a given rating. That is multiplied by what
// this person did before in the same position, with the same pieces of their own, and with the same pawns, and by their
// habits (checks, trades, retreats and so on). The weights below were measured on real players. While the game runs, the
// bot keeps learning: it finds the Maia rating that explains the person's moves best and fits the weights to them.
// This file also runs the plain "Maia (human-like)" computer.
(() => {
const q = id => document.getElementById(id);
const SPEEDS_WITHOUT_CLOCK = ['daily', 'correspondence'];
const PRIOR = [1.03, .28, .3, .32, .18];   // Maia, same position, same own pieces and last move, same own pieces, same pawns
const ELO_SHIFT = 150;                     // Maia's rating scale against the sites' ratings, before it has been measured
const LEARN = 900, BATCH = 8, SHIFT = {matched:0, stronger:300, weaker:-300, clean:0};
// Above 1, likely moves get likelier. 1.1 plays the person's real move more often and keeps their rate of bad moves (measured).
const SHARP = {matched:1.1, stronger:1.35, weaker:1, clean:1.1};
const VALUE = {P:1, N:3, B:3, R:5, Q:9, K:0};
const nap = () => new Promise(r => setTimeout(r, 0));
const median = a => a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : 0;
const phaseOf = move => move <= 10 ? 0 : move <= 30 ? 1 : 2;
const dist = (a, b) => Math.max(Math.abs((a >> 3) - (b >> 3)), Math.abs((a & 7) - (b & 7)));
const spread = (list, n) => { const step = Math.max(1, list.length / n), out = []; for (let i = 0; i < list.length && out.length < n; i += step) out.push(list[Math.floor(i)]); return out; };
const CANCEL = {};
let job = 0;                               // goes up whenever running work should be dropped
const alive = id => { if (id !== job) throw CANCEL; };
/** Waits for p, but lets go at once when the run is cancelled. */
const until = (p, id) => new Promise((ok, no) => {
  const t = setInterval(() => { if (id !== job){ clearInterval(t); no(CANCEL); } }, 150);
  p.then(x => { clearInterval(t); ok(x); }, e => { clearInterval(t); no(e); });
});

// ----- time controls -----
// Each time control is its own bot, made from its own games. Measured on 9 players, mixing in other speeds gave the move
// really played 1.4 points more chance with 10 games of the chosen speed, but only .5 with 100 and .2 with 300. So the bot
// borrows from other speeds only when there are few games, and says so.
const ENOUGH = 50;
const NAMES = {bullet:'Bullet', ultraBullet:'UltraBullet', blitz:'Blitz', rapid:'Rapid', classical:'Classical', daily:'Daily', correspondence:'Correspondence', unknown:'No clock'};
const nameOf = speed => NAMES[speed] || speed[0].toUpperCase() + speed.slice(1);
const many = (n, what) => `${n} ${what}game${n === 1 ? '' : 's'}`;
/** "180+2", or null when the game had no running clock. */
function clockOf(g){
  const m = !SPEEDS_WITHOUT_CLOCK.includes(g.speed) && g.pgn.match(/\[TimeControl "(\d+)(?:\+(\d+))?"/);
  return m && +m[1] ? `${+m[1]}+${+m[2] || 0}` : null;
}
function clockLabel(clock){
  if (!clock) return 'No clock';
  const [s, inc] = clock.split('+').map(Number);
  return (s < 60 ? s + ' sec' : inc ? +(s / 60).toFixed(2) : +(s / 60).toFixed(2) + ' min') + (inc ? '+' + inc : '');
}
function groupBy(games){
  const by = new Map();
  for (const g of games) if (g && g.pgn && g.speed) (by.get(g.speed) || by.set(g.speed, []).get(g.speed)).push(g);
  return [...by].sort((a, b) => b[1].length - a[1].length);
}
function usualClocks(games){
  const n = new Map();
  for (const g of games){ const c = clockOf(g); if (c) n.set(c, (n.get(c) || 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([clock, count]) => ({clock, label:clockLabel(clock), games:count}));
}
/** The games one bot learns from, and what to tell the player about them. */
function basis(games, speed){
  const own = games.filter(g => g.speed === speed);
  if (own.length >= ENOUGH) return {list:own, note:''};
  const rest = groupBy(games).filter(x => x[0] !== speed), main = rest.filter((x, i) => !i || i < 3 && x[1].length >= 10), few = `Only ${many(own.length, nameOf(speed).toLowerCase() + ' ')}`;
  if (!rest.length) return {list:own, note:`${few}, so expect a rough copy.`};
  return {list:games.filter(g => g.speed), note:`${few}, so it borrows habits from their ${main.map(([s, l]) => many(l.length, nameOf(s).toLowerCase() + ' ')).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`};
}
function speeds(games = []){
  const all = games.filter(g => g && g.pgn && g.speed);
  return groupBy(all).map(([speed, list]) => {
    const clocks = usualClocks(list);
    return {speed, label:nameOf(speed), games:list.length, enough:list.length >= ENOUGH, note:basis(all, speed).note, clock:clocks.length ? clocks[0].clock : null, clocks};
  });
}

// ----- reading games -----
function findMove(st, legal, token){
  const t = normSan(token), m = t.match(/^([KQRBN]?)([a-h]?)([1-8]?)x?([a-h][1-8])([QRBN]?)$/);
  if (!m) return legal.find(x => normSan(toSAN(st, x, legal)) === t);
  const hits = legal.filter(x => !x.castle && x.piece.toUpperCase() === (m[1] || 'P') && sqName(x.to) === m[4] &&
    (!m[2] || sqName(x.from)[0] === m[2]) && (!m[3] || sqName(x.from)[1] === m[3]) && (x.promo || '').toUpperCase() === m[5]);
  return hits.length < 2 ? hits[0] : legal.find(x => normSan(toSAN(st, x, legal)) === t);
}
/** Every position where the person had to move. */
function readGame(g, gi, out){
  const clk = [...g.pgn.matchAll(/%clk (\d+):(\d+):([\d.]+)/g)].map(m => m[1] * 3600 + m[2] * 60 + +m[3]);
  const tc = g.pgn.match(/\[TimeControl "(\d+)(?:\+(\d+))?"/) || [], base = +tc[1] || 0, inc = +tc[2] || 0;
  const timed = base > 0 && clk.length > 0 && !SPEEDS_WITHOUT_CLOCK.includes(g.speed);
  const line = [initial()], tokens = parsePGN(g.pgn).tokens;
  let last = null, before = null;
  for (let ply = 0; ply < tokens.length; ply++){
    const st = line[ply], legal = genLegal(st), m = findMove(st, legal, tokens[ply]);
    if (!m) break;
    if (st.turn === g.color) out.push({gi, ply, st, line, legal, m, last, before, speed:g.speed, base, inc,
      left:timed ? (ply >= 2 ? clk[ply - 2] : base) : null, opp:timed ? clk[ply - 1] : null,
      used:timed && ply >= 2 && clk[ply] !== undefined ? Math.max(0, clk[ply - 2] - clk[ply] + inc) : null});
    before = last; last = m; line.push(makeMove(st, m));
  }
  return line[line.length - 1];
}
async function readGames(games, id, say){
  const spots = [], ends = [];
  for (let i = 0; i < games.length; i++){
    ends.push(readGame(games[i], i, spots));
    if (i % 10 === 9){ say(i + 1, games.length); await nap(); alive(id); }
  }
  return {spots, ends};
}

// ----- what they did before -----
const ownPieces = st => st.b.map(p => p && colorOf(p) === st.turn ? p : '.').join('') + st.turn;
const KEYS = [
  p => toFen(p.st).split(' ').slice(0, 4).join(' '),
  p => ownPieces(p.st) + '|' + (p.last ? uci(p.last) : ''),
  p => ownPieces(p.st),
  p => p.st.b.map(x => x === 'P' || x === 'p' ? x : '.').join('') + p.st.turn
];
/** Counts per situation. A game of another speed counts half. */
function makeMemory(spots, speed){
  const maps = KEYS.map(() => new Map());
  for (const p of spots) KEYS.forEach((key, i) => {
    const k = key(p), list = maps[i].get(k) || maps[i].set(k, []).get(k);
    list.push([uci(p.m), p.gi, p.speed === speed ? 1 : .5]);
  });
  return (p, skip) => maps.map((map, i) => {   // skip: leave out one game, so a game is never explained by itself
    const seen = {}; let n = 0;
    for (const [u, gi, w] of map.get(KEYS[i](p)) || []) if (gi !== skip){ seen[u] = (seen[u] || 0) + w; n += w; }
    return [seen, n];
  });
}

// ----- how they like to move -----
function habits(p, m){
  const st = p.st, t = m.piece.toUpperCase(), king = kingSq(st.b, st.turn === 'w' ? 'b' : 'w'), target = st.b[m.to], file = m.to & 7;
  const taken = target ? VALUE[target.toUpperCase()] : -1;
  return [
    +!!inCheck(makeMove(st, m)),                                                        // checks
    +(taken === VALUE[t]), +(taken >= 0 && taken < VALUE[t]),                           // even trades, takes something cheaper
    +(t !== 'K' && dist(m.to, king) < dist(m.from, king)),                              // moves toward the enemy king
    +(t === 'P' && Math.abs(file - (king & 7)) <= 1),                                   // pawn storm
    +(st.turn === 'w' ? (m.to >> 3) > (m.from >> 3) : (m.to >> 3) < (m.from >> 3)),     // retreats
    +(m.castle === 'K'), +(m.castle === 'Q'), +(t === 'N'), +(t === 'B'), +(t === 'Q'),
    +!!(p.last && p.last.cap && p.last.to === m.to), +!!m.cap,                          // takes back, takes anything
    +!!(p.before && p.before.to === m.from),                                            // the same piece again
    +(t === 'P' && !m.cap), +(t === 'P' && (file === 0 || file === 7)), +(t === 'R'), +(t === 'K' && !m.castle),
    t === 'K' || t === 'P' ? 0 : dist(m.from, m.to) / 4, +!!(m.promo && m.promo.toLowerCase() !== 'q')
  ];
}
const DIMS = PRIOR.length + 20;
const defaults = () => Array.from({length:DIMS}, (_, i) => PRIOR[i] || 0);
function rowsOf(p, odds, memory, skip){
  const seen = memory(p, skip);
  return p.legal.map((m, i) => {
    const o = Math.max(odds[i], 1e-5), u = uci(m), x = [Math.log(o)];
    for (const [moves, n] of seen) x.push(Math.log(((moves[u] || 0) + o) / (n + 1) / o));
    return x.concat(habits(p, m));
  });
}
function choices(rows, w, sharp = 1){
  const s = rows.map(x => { let t = 0; for (let d = 0; d < DIMS; d++) t += w[d] * x[d]; return t * sharp; }), top = Math.max(...s);
  const e = s.map(v => Math.exp(v - top)), sum = e.reduce((a, b) => a + b, 0);
  return e.map(v => v / sum);
}
/** Weights that make the moves they really played likeliest, held near the measured starting values. */
async function fitWeights(rows, picks, id){
  const w = defaults(), start = defaults(), a = Array(DIMS).fill(0), v = Array(DIMS).fill(0), n = rows.length, steps = 70;
  for (let t = 1; t <= steps; t++){
    const g = w.map((x, d) => d ? 20 * (x - start[d]) / n : 0);
    rows.forEach((R, r) => choices(R, w).forEach((c, i) => {
      const e = (c - (i === picks[r] ? 1 : 0)) / n;
      if (Math.abs(e) > 1e-7) for (let d = 0; d < DIMS; d++) g[d] += e * R[i][d];
    }));
    for (let d = 0; d < DIMS; d++){
      a[d] = .9 * a[d] + .1 * g[d]; v[d] = .98 * v[d] + .02 * g[d] ** 2;
      w[d] -= .06 * (1 - t / steps * .8) * (a[d] / (1 - .9 ** t)) / (Math.sqrt(v[d] / (1 - .98 ** t)) + 1e-6);
    }
    if (t % 4 === 0){ await nap(); alive(id); }
  }
  return w;
}

// ----- how long they think -----
const logTime = s => Math.log(s + .3);
/** What the thinking time depends on. mind = {odds of the chosen move, spread of the odds}, or null when unknown. */
function timeFacts(p, m, mind){
  const caps = p.legal.filter(x => x.cap).length, left = Math.max(0, p.left);
  return [1, Math.min(p.ply, 24) / 24, Math.min(p.ply, 80) / 80, left / p.base, Math.log(left + 1) / 5, +(left < 30), Math.log(p.legal.length) / 3,
    mind ? mind.spread : 0, mind ? Math.log(mind.odds + .01) : 0, +!!(p.last && p.last.cap && m.to === p.last.to), +!!m.cap, +(caps >= 3), +!!m.castle,
    p.opp != null ? Math.max(-1, Math.min(1, (left - p.opp) / p.base)) : 0];
}
function ridge(X, y, l){
  const D = X[0].length, A = Array.from({length:D}, (_, i) => Array.from({length:D + 1}, (_, j) => i === j ? l : 0));
  X.forEach((x, r) => { for (let i = 0; i < D; i++){ for (let j = 0; j < D; j++) A[i][j] += x[i] * x[j]; A[i][D] += x[i] * y[r]; } });
  for (let i = 0; i < D; i++){
    const z = A[i][i];
    for (let j = i; j <= D; j++) A[i][j] /= z;
    for (let k = 0; k < D; k++) if (k !== i){ const f = A[k][i]; for (let j = i; j <= D; j++) A[k][j] -= f * A[i][j]; }
  }
  return A.map(r => r[D]);
}
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
/** Real thinking times, sorted by how long moves like that usually take. */
function learnTiming(spots, minds){
  const ok = [];
  spots.forEach((p, i) => { if (p.used != null && p.base) ok.push([timeFacts(p, p.m, minds && minds[i]), p.used, p]); });
  if (ok.length < 60) return null;
  const w = ridge(ok.map(x => x[0]), ok.map(x => logTime(x[1])), 5), real = ok.map(x => x[2]);
  return {w, minds:!!minds, base:median(real.map(p => p.base)), inc:median(real.map(p => p.inc)),
    list:ok.map(x => [+dot(x[0], w).toFixed(3), +x[1].toFixed(1)]).sort((a, b) => a[0] - b[0])};
}
/** One of their real thinking times, from moves that were about as hard. Seconds. */
function drawTime(T, p, m, mind){
  const z = dot(timeFacts(p, m, T.minds ? mind : null), T.w), n = T.list.length, near = Math.max(20, Math.min(120, n >> 3));
  let lo = 0, hi = n;
  while (lo < hi){ const mid = lo + hi >> 1; if (T.list[mid][0] < z) lo = mid + 1; else hi = mid; }
  const from = Math.max(0, Math.min(n - near, lo - (near >> 1)));
  return T.list[from + Math.floor(Math.random() * Math.min(near, n))][1];
}

// ----- when they give up -----
const deficit = st => -st.b.reduce((s, p) => p ? s + (colorOf(p) === st.turn ? 1 : -1) * VALUE[p.toUpperCase()] : s, 0);
const depthOf = d => d < 3 ? 0 : d < 6 ? 1 : d < 9 ? 2 : d < 13 ? 3 : 4;
function learnResigning(spots, ends, games){
  const turns = [0, 0, 0, 0, 0], quits = [0, 0, 0, 0, 0];
  for (const p of spots) if (p.ply >= 16 && games[p.gi].res === 'l') turns[depthOf(deficit(p.st))]++;
  let all = 0, lost = 0;
  games.forEach((g, i) => {
    if (g.res !== 'l') return;
    lost++;
    if (!/resign/i.test(g.end || '')) return;
    all++;
    const st = ends[i];
    quits[depthOf(st.turn === g.color ? deficit(st) : -deficit(st))]++;
  });
  return {rate:turns.map((n, i) => quits[i] / (n + 10)), share:lost >= 5 ? all / lost : null};
}

// ----- Maia -----
// Two sizes. Copies use the big one (25 MB, kept by the browser after the first time), which guesses people's moves better.
// The plain Maia computer uses the small one (10 MB), and so does a copy when the big one does not load.
const nets = {};
function loadMaia(size, say){
  const old = nets[size];
  if (old){ old.say = say; return old.ready; }
  const n = nets[size] = {worker:null, seq:0, waiting:new Map(), say};
  return n.ready = new Promise(done => {
    let timer = 0;
    const fail = () => {
      clearTimeout(timer);
      if (n.worker) n.worker.terminate();
      if (nets[size] === n) delete nets[size];
      for (const f of n.waiting.values()) f(null);
      n.waiting.clear(); done(false);
    };
    const patience = () => { clearTimeout(timer); timer = setTimeout(fail, 60000); };   // a slow download is fine, a stuck one is not
    patience();
    try { n.worker = new Worker('maia/maia3-worker.js?model=' + size); } catch (x) { return fail(); }
    n.worker.onerror = fail;
    n.worker.onmessage = e => {
      if (typeof e.data === 'object'){ const f = n.waiting.get(e.data.id); n.waiting.delete(e.data.id); if (f) f(e.data); return; }
      const line = String(e.data), load = line.match(/^info string load (\d+) (\d+)/);
      if (load){ patience(); if (n.say) n.say(+load[1], +load[2]); }
      else if (line === 'readyok'){ clearTimeout(timer); done(true); }
      else if (line.startsWith('info string error')) fail();
    };
    n.worker.postMessage('uci'); n.worker.postMessage('isready');
  });
}
/** The best size that loads, or null. */
const bestMaia = async say => await loadMaia('23m', say) ? '23m' : await loadMaia('5m', say) ? '5m' : null;
/** Odds of every legal move in each position, seen by a player of this rating. {odds:[…], win:[0..1]} or null. */
function askMaia(size, spots, elo){
  return new Promise(done => {
    const n = nets[size];
    if (!n) return done(null);
    const id = ++n.seq, timer = setTimeout(() => { n.waiting.delete(id); done(null); }, 30000);
    n.waiting.set(id, x => { clearTimeout(timer); done(x && x.odds ? x : null); });
    n.worker.postMessage({id, elo:Math.max(400, Math.min(3000, Math.round(elo))),
      items:spots.map(p => ({fens:p.line.slice(Math.max(0, p.ply - 7), p.ply + 1).map(toFen), moves:p.legal.map(uci)}))});
  });
}
async function askAll(size, spots, elo, id, say){
  const odds = [];
  for (let i = 0; i < spots.length; i += BATCH){
    const r = await askMaia(size, spots.slice(i, i + BATCH), elo);
    alive(id);
    if (!r) return null;
    odds.push(...r.odds); say(Math.min(spots.length, i + BATCH), spots.length);
  }
  return odds;
}
const mindOf = (odds, i) => ({odds:odds[i], spread:-odds.reduce((s, x) => s + (x > 1e-6 ? x * Math.log(x) : 0), 0)});

// ----- learning one player -----
const eloOf = (games, speed) => median(games.filter(g => g.speed === speed && g.mine).map(g => g.mine)) || median(games.map(g => g.mine).filter(Boolean)) || 1500;
const wait = f => { let t = 0; return (done, total) => { const now = performance.now(); if (now - t > 150 || done === total){ t = now; f(done, total); } }; };
async function meet(games, speed, id, say){
  const {spots, ends} = await readGames(games, id, say), same = spots.filter(p => p.speed === speed), rated = eloOf(games, speed);
  return {speed, rated, spots, same, memory:makeMemory(spots, speed), elo:rated + ELO_SHIFT, w:defaults(), timing:learnTiming(same.length < 60 ? spots : same.slice(0, 6000)), resign:learnResigning(spots, ends, games)};
}
/** The slow part, in the background: their Maia rating, then their weights, then their thinking time. */
async function study(who, id, say){
  const pool = who.same.length >= 200 ? who.same : who.spots, probe = spread(pool.filter(p => p.ply >= 12), 160);
  if (probe.length < 40) return false;
  const tried = new Map(), total = 5 * probe.length + LEARN;
  let step = 0;
  const mark = n => say(Math.min(step + n, total), total);
  // How well a rating explains their moves. Ratings far from the expected one need better evidence.
  const fit = async elo => {
    if (tried.has(elo)) return tried.get(elo);
    const odds = await askAll(who.size, probe, elo, id, mark);
    if (!odds) throw new Error('Maia stopped answering.');
    step += probe.length;
    const v = probe.reduce((s, p, i) => s + Math.log(Math.max(1e-4, odds[i][p.legal.indexOf(p.m)])), 0) - ((elo - who.rated - ELO_SHIFT) / 350) ** 2 / 2;
    tried.set(elo, v); return v;
  };
  const JUMP = 250; let mid = Math.round(who.rated + ELO_SHIFT);
  for (let i = 0; i < 4; i++){
    const a = await fit(mid - JUMP), b = await fit(mid), c = await fit(mid + JUMP);
    if (b >= a && b >= c){ who.elo = Math.round(mid + JUMP / 2 * (a - c) / (a - 2 * b + c || -1)); break; }
    mid += a > c ? -JUMP : JUMP; who.elo = mid;
  }
  who.elo = Math.max(500, Math.min(2900, who.elo));
  step = total - LEARN;
  const recent = pool.filter(p => p.gi < 400), sample = spread(recent.length > LEARN ? recent : pool, LEARN), odds = await askAll(who.size, sample, who.elo, id, mark);
  if (!odds) throw new Error('Maia stopped answering.');
  const rows = [], picks = [];
  for (let i = 0; i < sample.length; i++){
    rows.push(rowsOf(sample[i], odds[i], who.memory, sample[i].gi)); picks.push(sample[i].legal.indexOf(sample[i].m));
    if (i % 25 === 24){ await nap(); alive(id); }
  }
  if (rows.length >= 200) who.w = await fitWeights(rows, picks, id);
  who.timing = learnTiming(sample, odds.map((o, i) => mindOf(o, picks[i]))) || who.timing;
  who.learned = true;
  return true;
}
/** Odds of every legal move for this person here. */
async function theirOdds(who, spots, strength = 'matched'){
  const r = await askMaia(who.size, spots, who.elo + SHIFT[strength]);
  return r && {win:r.win, maia:r.odds, odds:spots.map((p, i) => choices(rowsOf(p, r.odds[i], who.memory, -1), who.w, SHARP[strength]))};
}
/** One move at random, by the odds. Moves with hardly any chance are left out, because nobody plays them. */
function pick(odds, no){
  const floor = Math.max(...odds) * .01, ok = odds.map((x, i) => x >= floor && !(no && no.has(i)) ? x : 0);
  let r = Math.random() * ok.reduce((a, b) => a + b, 0);
  const i = ok.findIndex(x => x && (r -= x) < 0);
  return i >= 0 ? i : odds.indexOf(Math.max(...odds));
}

// ----- the site's Stockfish: the "clean" bot, the test, and the spare bot for when Maia does not load -----
const think = (st, time = 500) => new Promise(done => {
  const end = termInfo(st);
  if (end) return done({ev:end});
  let last = null;
  const finish = () => { clearTimeout(timer); const x = last && last.lines[0]; done(x ? {ev:lineEv(x, st.turn), best:x.pv[0]} : null); };
  const timer = setTimeout(finish, time + 5500);
  Eng.go(toFen(st), {depth:12, time, multipv:1}, info => { last = info; }, finish);
});
const dropOf = (st, m, a, b) => !a || !b ? 0 : uci(m) === a.best ? 0 : Math.max(0, povWin(a.ev, st.turn) - povWin(b.ev, st.turn));
async function cleanPick(p, odds){   // their move, unless it throws the game away
  const ref = await think(p.st, 250), no = new Set();
  for (let i = 0; i < 4; i++){
    const k = pick(odds, no), m = p.legal[k];
    if (!m || no.has(k)) break;
    if (dropOf(p.st, m, ref, await think(makeMove(p.st, m), 200)) < 8) return k;
    no.add(k);
  }
  const best = ref && p.legal.findIndex(m => uci(m) === ref.best);
  return best >= 0 ? best : pick(odds);
}
async function measure(who, id, say){
  const c = [0, 1, 2].map(() => [0, 0, 0, 0]), list = spread(who.same.filter(p => p.ply >= 8), 150);
  for (let i = 0; i < list.length; i++){
    const p = list[i], a = await think(p.st, 200), b = await think(makeMove(p.st, p.m), 200);
    alive(id); say(i + 1, list.length);
    const drop = dropOf(p.st, p.m, a, b);
    c[phaseOf(Math.floor(p.ply / 2) + 1)][drop >= 20 ? 3 : drop >= 10 ? 2 : drop >= 5 ? 1 : 0]++;
  }
  const all = [0, 1, 2, 3].map(k => c[0][k] + c[1][k] + c[2][k]), total = all.reduce((x, y) => x + y, 0);
  if (!total) return null;
  // Phases with few moves lean on the overall rates
  return c.map(row => { const n = row.reduce((x, y) => x + y, 0); return row.map((v, k) => (v + 10 * all[k] / total) / (n + 10)); });
}
const errorMove = (p, rates, strength, w) => new Promise(done => {
  const {st, legal} = p, flat = legal.map(() => 1 / legal.length);
  let last = null, ended = false;
  const finish = () => {
    if (ended) return;
    ended = true; clearTimeout(timer);
    if (!last) return done(null);
    const moves = last.lines.filter(l => l && l.pv[0]).map(l => ({u:l.pv[0], v:povWin(lineEv(l, st.turn), st.turn)})).sort((a, b) => b.v - a.v);
    if (!moves.length) return done(null);
    const row = rates[phaseOf(Math.floor(p.ply / 2) + 1)], k = {matched:.6, stronger:.25, weaker:1, clean:0}[strength];
    let r = Math.random(), kind = 0;
    for (let i = 3; i > 0; i--) if ((r -= row[i] * k) < 0){ kind = i; break; }
    // Nobody misses a plain recapture
    const best = legal.find(x => uci(x) === moves[0].u);
    if (best && best.cap && p.last && best.to === p.last.to && (moves.length < 2 || moves[0].v - moves[1].v >= 10)) kind = 0;
    const lo = [-101, 5, 10, 20], hi = [5, 10, 20, 40];
    let pool = [];
    for (; kind >= 0 && !pool.length; kind--) pool = moves.filter(x => moves[0].v - x.v >= lo[kind] && moves[0].v - x.v < hi[kind]);
    const lean = choices(legal.map((m, i) => { const x = Array(PRIOR.length).fill(0).concat(habits(p, m)); return x; }), w), odds = legal.map(() => 0);
    pool.slice(0, 6).forEach((x, i) => { const at = legal.findIndex(y => uci(y) === x.u); if (at >= 0) odds[at] = .65 ** i * lean[at] / flat[at]; });
    done(Math.max(...odds) > 0 ? legal[pick(odds)] : null);
  };
  const timer = setTimeout(finish, 9000);
  Eng.go(toFen(st), {depth:6, time:8000, multipv:Math.min(30, legal.length)}, i => { last = i; }, finish);
});

// ----- playing -----
let on = null;                             // the bot that is switched on
/** The game on the board, in the same shape as a position from their games. */
function here(st, legal){
  const line = log.map(e => e.prev).concat(st), clock = !!ck, base = clock ? tc.min * 60 : 0;
  const T = on.who.timing, scale = clock && base && T ? (T.base + 20 * T.inc) / (base + 20 * ck.inc / 1000) : 1;
  return {st, legal, line, ply:line.length - 1, last:log.length ? log[log.length - 1].move : null, before:log.length > 1 ? log[log.length - 2].move : null, scale,
    // the clocks, as they would look in the time control the bot learned from
    base:T ? T.base : 0, left:clock ? ckRemain(st.turn) / 1000 * scale : T ? T.base * Math.max(.3, 1 - log.length / 120) : 0, opp:clock ? ckRemain(st.turn === 'w' ? 'b' : 'w') / 1000 * scale : null};
}
function givesUp(p, win){
  if (win == null || win > .1 || p.ply < 16) return false;
  return Math.random() < on.who.resign.rate[depthOf(deficit(p.st))] * (win > .05 ? .5 : 1);
}
async function mimic(st, legal){
  const bot = on, who = bot.who, g = gen, p = here(st, legal);
  bot.mind = null;
  if (bot.engine === 'maia'){
    const r = await theirOdds(who, [p], bot.strength);
    if (r){
      if (g !== gen || on !== bot) return null;
      if (bot.strength !== 'clean' && givesUp(p, r.win[0])){
        await new Promise(f => setTimeout(f, 1200 + Math.random() * 2500));
        if (g !== gen || on !== bot || over || mode !== 'cpu') return null;
        gen++; busy = false; premoves = [];
        result = `${colorName(st.turn)} resigned. You win.`;
        update();
        return null;
      }
      const k = bot.strength === 'clean' ? await cleanPick(p, r.odds[0]) : pick(r.odds[0]);
      bot.mind = {...mindOf(r.maia[0], k), p, m:legal[k]};
      return legal[k];
    }
  }
  const [seen, n] = who.memory(p, -1)[0], known = n ? pick(legal.map(m => seen[uci(m)] || 0)) : -1;
  if (known >= 0) return legal[known];
  return who.rates ? errorMove(p, who.rates, bot.strength, who.w) : null;
}
/** Milliseconds to wait before playing m, or null for the site's own timing. */
function mimicMs(m){
  const who = on && on.who, mind = on && on.mind;
  if (!who || !who.timing) return null;
  const p = mind && mind.m === m ? mind.p : here(cur, legalMoves);
  if (p.ply < 2) return 400 + Math.random() * 1100;
  const s = drawTime(who.timing, p, m, mind && mind.m === m ? mind : {odds:.4, spread:1.5}) / p.scale, left = ck ? ckRemain(cur.turn) / 1000 : Infinity;
  return Math.max(150, 1000 * Math.min(s, ck ? left * .4 : 25));
}
function describe(who, games){
  const first = {}, bits = [], count = c => games.filter(g => g.color === c).length;
  for (const p of who.spots) if (p.ply === 0){ const s = toSAN(p.st, p.m, p.legal); first[s] = (first[s] || 0) + 1; }
  const top = Object.entries(first).sort((a, b) => b[1] - a[1])[0];
  if (top && count('w') >= 5) bits.push(`opens with 1.${top[0]} ${Math.round(100 * top[1] / count('w'))}% of the time`);
  const castles = who.spots.filter(p => p.m.castle), short = castles.filter(p => p.m.castle === 'K').length;
  if (castles.length >= 10 && castles.length - short > castles.length * .4) bits.push('likes to castle long');
  if (who.resign.share != null) bits.push(who.resign.share < .2 ? 'almost never resigns' : who.resign.share > .7 ? 'resigns when it gets ugly' : 'sometimes resigns lost games');
  return bits.length ? `This bot ${bits.length > 1 ? bits.slice(0, -1).join(', ') + ' and ' + bits[bits.length - 1] : bits[0]}.` : 'This bot has seen too few games to have habits yet.';
}

// What was learned is kept, so the same player starts fully trained next time
const KEEP = 'copycat3:';
const keyOf = (name, speed, games, size) => `${KEEP}${size}:${name || ''}:${speed}:${games.length}:${games[0].t}`;
function recall(key, who){
  try { const x = JSON.parse(localStorage.getItem(key)); if (!x) return false; if (x.w && x.w.length === DIMS) Object.assign(who, x); return !!who.learned || !!who.rates; } catch (e) { return false; }
}
function keep(key, who){
  try {
    const old = Object.keys(localStorage).filter(k => /^(copycat\d|scRates):/.test(k));
    const past = old.filter(k => !k.startsWith(KEEP)); for (const k of old.length > 12 ? old : past) localStorage.removeItem(k);
    localStorage.setItem(key, JSON.stringify({elo:who.elo, w:who.w.map(x => +x.toFixed(4)), timing:who.timing, learned:who.learned, rates:who.rates}));
  } catch (e) {}
}
const teller = f => (stage, text) => wait((done, total) => f && f({stage, done, total, text:text(done, total)}));
const pct = (a, b) => Math.round(100 * a / b);
const choose = (games, speed) => { const by = groupBy(games); return by.some(x => x[0] === speed) ? speed : by[0]?.[0]; };
const excuse = e => { if (e === CANCEL) return {ok:false, reason:'Cancelled.'}; console.error(e); return {ok:false, reason:'Something went wrong while learning this player.'}; };

async function start({games = [], speed, clock, strength = 'matched', name = '', onProgress} = {}){
  stop();
  const id = ++job, tell = teller(onProgress);
  try {
    games = games.filter(g => g && g.pgn);
    speed = choose(games, speed);
    if (!speed) return {ok:false, reason:'There are no games to learn from.'};
    const {list, note} = basis(games, speed), usual = usualClocks(games.filter(g => g.speed === speed))[0];
    clock = /^\d+\+\d+$/.test(clock || '') ? clock : usual ? usual.clock : null;
    games = list;
    if (!(strength in SHIFT)) strength = 'matched';
    const who = await meet(games, speed, id, tell('read', (a, b) => `Reading game ${a} of ${b}\u2026`));
    if (!who.spots.length) return {ok:false, reason:'None of these games could be read.'};
    const maia = who.size = await until(bestMaia(tell('load', (a, b) => `Downloading the brain, first time only\u2026 ${pct(a, b)}%`)), id);
    alive(id);
    const key = keyOf(name, speed, games, maia || 'none'), known = recall(key, who);
    if (!maia && !who.rates){
      who.rates = await measure(who, id, tell('measure', (a, b) => `Counting their mistakes: ${a} of ${b}\u2026`));
      if (!who.rates) return {ok:false, reason:'There are not enough moves to learn from.'};
      keep(key, who);
    }
    const bot = {who, name, speed, clock:clockLabel(clock), strength, engine:maia ? 'maia' : 'stockfish', stage:'', mind:null};
    if (maia && !known){
      bot.stage = 'Still learning their habits, 0%';
      study(who, id, (a, b) => { bot.stage = `Still learning their habits, ${pct(a, b)}%`; })
        .then(ok => { bot.stage = ''; if (ok) keep(key, who); }, e => { bot.stage = ''; if (e !== CANCEL) console.error(e); });
    }
    Eng.stop();
    const kind = $('cpuKind'), variant = $('variant');
    kind.value = 'sf'; document.body.classList.remove('maiaOn');
    if (variant.value !== 'std'){ variant.value = 'std'; variant.dispatchEvent(new Event('change', {bubbles:true})); }
    on = bot; window.mimic = mimic; window.mimicMs = mimicMs;
    const [secs, inc] = clock ? clock.split('+').map(Number) : [0, 0];
    setTCUI({min:+(secs / 60).toFixed(4), inc});
    $('mode').value = 'cpu'; $('opp').value = 'cpu'; newGame();
    label();
    const traits = describe(who, games);
    return {ok:true, traits:maia ? traits : 'Maia did not load, so this is the simpler Stockfish copy. ' + traits, engine:bot.engine, clock:bot.clock, note};
  } catch (e) { return excuse(e); }
}
function stop(){ if (window.mimic === mimic) window.mimic = null; if (window.mimicMs === mimicMs) window.mimicMs = null; on = null; job++; label(); }
/** Gives up a start or a test. A bot that is already playing stays, with what it has learned so far. */
function cancel(){ if (!active() || testing) job++; }
function active(){
  if (!on || window.mimic !== mimic) return null;
  return {name:on.name, speed:on.speed, clock:on.clock, engine:on.engine, stage:on.stage};
}

// The Strength menu means nothing while a copy plays, so the setup panel says who is playing instead
const sign = document.createElement('div'), off = document.createElement('button'), who_ = document.createElement('span'), css = document.createElement('style');
sign.id = 'copyMsg'; sign.className = 'cpuOnly'; sign.hidden = true; off.type = 'button'; off.textContent = 'Turn off'; off.onclick = () => stop();
css.textContent = 'html[data-copycat] :is(.sfOnly,#eloRow,#adaptRow){display:none!important}#copyMsg{grid-column:1/-1;order:2;font:.85rem/1.4 system-ui,sans-serif;color:var(--muted)}#copyMsg[hidden]{display:none!important}#copyMsg button{margin-left:8px}';
sign.append(who_, off); document.head.append(css); q('maiaMsg').after(sign);
function label(){
  document.documentElement.toggleAttribute('data-copycat', !!on);
  sign.hidden = !on; who_.textContent = on ? `Playing a copy of ${on.name || 'a real player'} (${nameOf(on.speed)}).` : '';
}

// ----- how convincing is it -----
let testing = false;
async function test({games = [], speed, onProgress} = {}){
  const id = ++job, tell = teller(onProgress);
  testing = true;
  try {
    games = games.filter(g => g && g.pgn);
    speed = choose(games, speed);
    const same = games.filter(g => g.speed === speed), hidden = new Set(same.slice(0, Math.min(40, Math.floor(same.length / 5)))), {list:train, note} = basis(games.filter(g => !hidden.has(g)), speed);
    if (hidden.size < 2) return {ok:false, reason:'Load at least 10 games of this speed first.'};
    const who = await meet(train, speed, id, tell('read', (a, b) => `Reading game ${a} of ${b}\u2026`));
    if (!(who.size = await until(bestMaia(tell('load', (a, b) => `Downloading the brain, first time only\u2026 ${pct(a, b)}%`)), id))) return {ok:false, reason:'Maia did not load, so there is nothing to test.'};
    alive(id);
    await study(who, id, tell('learn', (a, b) => `Learning their habits: ${pct(a, b)}%`));
    const {spots} = await readGames([...hidden], id, () => {}), list = spread(spots, 800), say = tell('test', (a, b) => `Guessing moves it has never seen: ${a} of ${b}\u2026`);
    let same_ = 0, book = 0, bookSame = 0; const guess = [], theirs = [], ours = [];
    for (let i = 0; i < list.length; i += BATCH){
      const part = list.slice(i, i + BATCH), r = await theirOdds(who, part);
      alive(id);
      if (!r) return {ok:false, reason:'Maia stopped answering.'};
      part.forEach((p, j) => {
        const o = r.odds[j], hit = p.legal[o.indexOf(Math.max(...o))] === p.m, k = pick(o);
        same_ += hit; if (who.memory(p, -1)[0][1]){ book++; bookSame += hit; }
        guess.push(p.legal[k]);
        if (p.used != null && who.timing){ theirs.push(p.used); ours.push(Math.min(drawTime(who.timing, p, p.legal[k], mindOf(r.maia[j], k)), p.left * .4)); }
      });
      say(Math.min(list.length, i + BATCH), list.length);
    }
    const few = spread(list.map((p, i) => [p, guess[i]]), 80), look = tell('engine', (a, b) => `Comparing mistakes: ${a} of ${b}\u2026`);
    let strong = 0, seen = 0, bad = [0, 0];
    for (let i = 0; i < few.length; i++){
      const [p, m] = few[i], a = await think(p.st, 150), b = await think(makeMove(p.st, p.m), 150), c = m === p.m ? b : await think(makeMove(p.st, m), 150);
      alive(id); look(i + 1, few.length);
      if (!a) continue;
      seen++; strong += a.best === uci(p.m); bad[0] += dropOf(p.st, p.m, a, b) >= 10; bad[1] += dropOf(p.st, m, a, c) >= 10;
    }
    const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null, match = 100 * same_ / list.length, engineMatch = seen ? 100 * strong / seen : null;
    return {ok:true, reason:'', note, positions:list.length, match, engineMatch, bookPositions:book, bookMatch:book ? 100 * bookSame / book : null,
      mistakes:seen ? {them:100 * bad[0] / seen, bot:100 * bad[1] / seen} : null, seconds:theirs.length ? {them:mean(theirs), bot:mean(ours)} : null,
      text:`Shown ${list.length} positions from ${hidden.size} games it had never seen, the bot's first guess was the move really played ${Math.round(match)}% of the time, give or take ${Math.max(1, Math.round(196 * Math.sqrt(match * (100 - match) / list.length) / 100))}.` +
        (engineMatch == null ? '' : ` A strong engine's was ${Math.round(engineMatch)}%.`)};
  } catch (e) { return excuse(e); }
  finally { testing = false; }
}

// ----- the plain Maia computer -----
function maiaChoice(){
  const yes = q('cpuKind').value === 'maia';
  document.body.classList.toggle('maiaOn', yes);
  q('maiaMsg').textContent = '';
  if (on) stop();   // choosing a computer here replaces any copied player
  if (!yes) return;
  loadMaia('5m', (a, b) => { q('maiaMsg').textContent = `Loading Maia\u2026 ${pct(a, b)}%`; }).then(ok => { q('maiaMsg').textContent = ok ? '' : 'Maia did not load, so the standard computer will play.'; });
}
q('cpuKind').addEventListener('change', maiaChoice);
window.playMaia = async (st, legal, elo, before) => {
  if (!await loadMaia('5m')) return null;
  const line = (before || log.map(e => e.prev)).concat(st), r = await askMaia('5m', [{st, legal, line, ply:line.length - 1}], elo || +q('maiaElo').value);
  return r ? legal[pick(r.odds[0])] : null;
};
window.Copycat = {speeds, start, stop, cancel, active, test};
maiaChoice();
if (window.__copycatTest) Object.assign(window.__copycatTest, {meet, study, theirOdds, spread, pick, drawTime, mindOf, learnTiming, readGames, loadMaia, begin:() => ++job, cleanPick, givesUp});
})();
