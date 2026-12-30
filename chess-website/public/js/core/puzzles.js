// ----- puzzles (Lichess open database sample) -----
// js/puzzle-sample.js comes a moment after the page (js/lazy.js), so whoever may need this list waits for puzLocalReady() first
const PUZ_LOCAL = [];
function puzLocalFill(){
  if (typeof PUZZLES === 'undefined' || PUZ_LOCAL.length) return;
  for (const line of PUZZLES){
    const [id, fen, moves, rating, themes] = line.split('|');
    PUZ_LOCAL.push({id, fen, moves: moves.split(' '), rating: +rating, themes: themes.split(' ')});
  }
}
puzLocalFill(); document.addEventListener('bl:pack', puzLocalFill);
const puzLocalReady = async () => {
  if (puzDead()) await puzKept();
  if (!PUZ_LOCAL.length) try { await blLazy.need('sample'); } catch (e) {}
};
// For days without internet: the newest puzzles from the big collection that were not shown yet, kept in this browser
const PUZ_KEEP = 'blunderland-puzzles', PUZ_KEEP_MAX = 800;
let puzKeepAt = 0, puzKeptDone = false;
async function puzKeep(){
  if (!window.caches || Date.now() - puzKeepAt < 300000) return;
  puzKeepAt = Date.now();
  try { await (await caches.open(PUZ_KEEP)).put('/__puzzles', new Response(JSON.stringify(puzRemote.filter(p => !puzSeen.has(p.id)).slice(-PUZ_KEEP_MAX)))); } catch (e) {}
}
async function puzKept(){
  if (puzKeptDone || puzRemote.length) return;
  puzKeptDone = true;
  try {
    const r = await (await caches.open(PUZ_KEEP)).match('/__puzzles');
    for (const p of r ? await r.json() : []) if (p && p.id && !puzIds.has(p.id)){ puzIds.add(p.id); puzRemote.push(p); }
  } catch (e) {}
}
const puzWrap = $('puzWrap');
const BANDS = [[0, 999], [1000, 1499], [1500, 1999], [2000, 9999]];
const HIDE_THEMES = new Set(['short', 'long', 'veryLong', 'oneMove']);
// puzzles already shown: remembered between visits (this device) so the same ones don't come back
const PUZ_SEEN_KEY = 'chessfile.puz.seen', PUZ_SEEN_MAX = 6000;
class PuzSeen extends Set {
  constructor(){
    super();
    try { const a = JSON.parse(localStorage.getItem(PUZ_SEEN_KEY) || '[]'); if (Array.isArray(a)) a.forEach(id => super.add(id)); } catch (e) {}
    this._t = 0;
  }
  _save(){
    clearTimeout(this._t);
    this._t = setTimeout(() => {
      try {
        let a = Array.from(this);
        if (a.length > PUZ_SEEN_MAX) a = a.slice(a.length - PUZ_SEEN_MAX);   // forget the oldest
        localStorage.setItem(PUZ_SEEN_KEY, JSON.stringify(a));
      } catch (e) {}
    }, 400);
  }
  add(id){ const had = this.has(id); super.add(id); if (!had && this._save) this._save(); return this; }
  delete(id){ const r = super.delete(id); if (r) this._save(); return r; }
}
const puzSeen = new PuzSeen();
const PUZ_KEY = 'chessfile.puz';
const puzStats = Object.assign({solved:0, streak:0, best:0, rating:1500, attempts:0}, lsGet(PUZ_KEY, {}));
for (const k of ['solved', 'streak', 'best', 'rating', 'attempts']) if (!Number.isFinite(+puzStats[k])) puzStats[k] = k === 'rating' ? 1500 : 0;
const savePuz = () => lsSet(PUZ_KEY, puzStats);
// Difficulty: the last one used. New players start on Beginner, players from before it was remembered on Intermediate.
diffSel.value = [0, 1, 2, 3, 4].includes(puzStats.band) ? puzStats.band : puzStats.attempts ? 1 : 0;
function puzRate(score){
  if (!puz || puz.rated) return;
  puz.rated = true;
  const exp = 1 / (1 + Math.pow(10, (puz.p.rating - puzStats.rating) / 400));
  const delta = Math.round((puzStats.attempts < 20 ? 40 : 24) * (score - exp));
  puzStats.rating = Math.max(400, puzStats.rating + delta);
  puzStats.attempts++; puzStats.band = +diffSel.value; puz.delta = delta; savePuz(); window.blPoint?.('Puzzles', puzStats.rating);
}
let puz = null;

const uciSq = (u, k) => FILES.indexOf(u[k]) + (8 - +u[k + 1]) * 8;
function themeLabel(t){
  if (typeof THEME_NAME !== 'undefined' && THEME_NAME[t]) return THEME_NAME[t];
  const m = t.match(/^mateIn(\d)$/);
  if (m) return 'Mate in ' + m[1];
  const w = t.replace(/([A-Z])/g, ' $1').toLowerCase();
  return w[0].toUpperCase() + w.slice(1);
}
const puzPrompt = () => `${colorName(puz.solver)} to move. Find the best move.`;

// ----- the full Lichess puzzle CSV on GitHub: read in small random slices, never the whole file -----
const PUZ_CSV = 'https://raw.githubusercontent.com/chessgrandest-prog/2026/refs/heads/main/lichess_db_puzzles.csv';
const PUZ_CHUNK = 192 * 1024;              // bytes per request, roughly 1,000 puzzles
const PUZ_HEAD_BYTES = 2.5 * 1024 * 1024;  // if the host ignores Range requests, read only this much of the file
const PUZ_MAXPOOL = 20000;
const PUZ_BYTES = 95085913;                // the size of that file. Browsers cannot read it: a HEAD request gives the compressed size
const PUZ_SIZE_KEY = 'chessfile.puz.csvsize';
const puzRemote = [], puzIds = new Set();
const puzNet = {size:-1, cols:null, noRange:false, whole:false, inflight:null, fails:0, deadAt:0, told:false};
let puzLoading = false, puzReq = 0, puzLoadMsg = 'Loading puzzles\u2026';
const puzDead = () => !!puzNet.deadAt && Date.now() - puzNet.deadAt < 60000;
const puzCanLoad = () => !puzDead() && !puzNet.noRange && !puzNet.whole;
const puzBand = () => +diffSel.value === 4 ? [puzStats.rating - 200, puzStats.rating + 200] : BANDS[+diffSel.value];

function puzCols(header){
  const def = {id:0, fen:1, moves:2, rating:3, themes:7, tags:9};   // the standard Lichess column order
  if (!header || !/fen/i.test(header)) return def;
  const h = header.split(',').map(x => x.trim().toLowerCase());
  const at = (...names) => { for (const n of names){ const i = h.indexOf(n); if (i >= 0) return i; } return -1; };
  const c = {id:at('puzzleid', 'id'), fen:at('fen'), moves:at('moves'), rating:at('rating'), themes:at('themes'), tags:at('openingtags')};
  return (c.id < 0 || c.fen < 0 || c.moves < 0 || c.rating < 0) ? def : c;
}
function puzRow(line, c){
  const f = line.replace(/\r$/, '').split(',');
  const id = (f[c.id] || '').trim(), fen = (f[c.fen] || '').trim(), rating = +f[c.rating];
  const moves = (f[c.moves] || '').trim().split(/\s+/);
  if (!id || !(rating > 0) || moves.length < 2 || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(moves[0])) return null;
  if (fen.split('/').length !== 8 || fen.split(' ').length < 4) return null;
  const th = c.themes >= 0 ? (f[c.themes] || '').trim() : '';
  return {id, fen, moves, rating, themes: th ? th.split(/\s+/) : [], remote:true, open:(c.tags >= 0 && f[c.tags] || '').trim().split(/\s+/)[0]};
}
function puzIngest(text, fromStart, complete){
  const lines = text.split('\n');
  if (!fromStart) lines.shift();   // a slice from the middle of the file starts partway through a row
  if (!complete) lines.pop();      // and ends partway through one
  let added = 0;
  for (const ln of lines){
    const p = ln ? puzRow(ln, puzNet.cols) : null;
    if (!p || puzIds.has(p.id)) continue;
    puzIds.add(p.id); puzRemote.push(p); added++;
  }
  if (puzRemote.length > PUZ_MAXPOOL) puzRemote.splice(0, puzRemote.length - PUZ_MAXPOOL);
  return added;
}

async function puzFetch(start, end){
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const opts = {signal:ctl.signal};
    if (start != null) opts.headers = {Range:'bytes=' + start + '-' + end};
    const res = await fetch(PUZ_CSV, opts);
    if (res.status === 416) return {status:416, text:'', total:0};
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const cr = res.headers.get('Content-Range'), m = cr && cr.match(/\/(\d+)\s*$/);
    let text = '';
    if (res.status === 206 || !res.body) text = await res.text();
    else {   // the server ignored Range and is sending the whole file: keep the first few MB, then hang up
      const rd = res.body.getReader(), dec = new TextDecoder();
      let got = 0;
      while (got < PUZ_HEAD_BYTES){
        const r = await rd.read();
        if (r.done) break;
        got += r.value.length; text += dec.decode(r.value, {stream:true});
      }
      try { await rd.cancel(); } catch (e) {}
    }
    return {status:res.status, text, total: m ? +m[1] : 0};
  } finally { clearTimeout(timer); }
}
const puzProbe = async x => (await puzFetch(x, x)).status === 206;
async function puzSize(measure){   // a wrong PUZ_BYTES is harmless: past the end the server answers 416 and the file is measured
  if (!measure) return PUZ_BYTES;
  try {
    const c = JSON.parse(localStorage.getItem(PUZ_SIZE_KEY) || 'null');
    if (c && c.n > PUZ_CHUNK && Date.now() - c.t < 864e5) return c.n;
  } catch (e) {}
  let n = 0;
  try {   // a HEAD request usually reports the length. Confirm it with two one-byte probes.
    const h = await fetch(PUZ_CSV, {method:'HEAD'}), len = +h.headers.get('Content-Length');
    if (len > PUZ_CHUNK && await puzProbe(len - 1) && !(await puzProbe(len))) n = len;
  } catch (e) {}
  if (!n){   // otherwise find the end of the file with tiny parallel range probes
    const pts = []; for (let k = 20; k <= 36; k++) pts.push(2 ** k);
    const ok = await Promise.all(pts.map(puzProbe));
    let lo = 0, hi = pts[pts.length - 1] * 2;
    for (let i = 0; i < pts.length; i++){ if (ok[i]) lo = pts[i]; else { hi = pts[i]; break; } }
    while (hi - lo > 128 * 1024){
      const step = (hi - lo) / 8, xs = [1, 2, 3, 4, 5, 6, 7].map(k => Math.floor(lo + step * k));
      const r = await Promise.all(xs.map(puzProbe));
      let nlo = lo, nhi = hi;
      for (let i = 0; i < xs.length; i++){ if (r[i]) nlo = xs[i]; else { nhi = xs[i]; break; } }
      lo = nlo; hi = nhi;
    }
    n = lo + 1;
  }
  try { localStorage.setItem(PUZ_SIZE_KEY, JSON.stringify({n, t:Date.now()})); } catch (e) {}
  return n;
}

function puzLoadChunk(){
  if (puzNet.inflight) return puzNet.inflight;
  const run = async () => {
    if (puzNet.noRange || puzNet.whole) return 0;
    if (puzNet.size < 0){   // first contact: read just the header row and the file size, then fall through to a random slice
      let r;
      try { r = await puzFetch(0, 4095); }
      catch (e) { r = await puzFetch(null); }   // maybe the browser refused the Range header, so try a plain request
      const nl = r.text.indexOf('\n');
      puzNet.cols = puzCols(nl > 0 ? r.text.slice(0, nl) : '');
      if (r.status === 200){ puzNet.noRange = true; puzNet.size = 0; return puzIngest(r.text, true, false); }
      const size = r.total || await puzSize();
      if (size < PUZ_CHUNK - 1){   // a small file: take all of it
        puzNet.whole = true; puzNet.size = size;
        const w = await puzFetch(0, PUZ_CHUNK - 1);
        return puzIngest(w.text, true, true);
      }
      puzNet.size = size;   // otherwise do not ingest the start of the file, which would be the same puzzles every visit
    }
    const pick = () => Math.floor(Math.random() * Math.max(1, puzNet.size - PUZ_CHUNK));
    let off = pick(), r = await puzFetch(off, off + PUZ_CHUNK - 1);
    if (r.status === 416){   // the file got shorter since we measured it
      try { localStorage.removeItem(PUZ_SIZE_KEY); } catch (e) {}
      puzNet.size = await puzSize(true);
      off = pick(); r = await puzFetch(off, off + PUZ_CHUNK - 1);
    }
    if (r.status !== 206) throw new Error('range request not honoured');
    return puzIngest(r.text, false, false);
  };
  puzNet.inflight = run().then(n => { puzNet.fails = 0; puzNet.deadAt = 0; setTimeout(puzKeep, 1500); return n; }).finally(() => { puzNet.inflight = null; });
  return puzNet.inflight;
}
function puzFail(e){
  console.warn('Puzzle database unavailable:', e);
  puzNet.fails++;
  if (puzNet.size < 0 || puzNet.fails >= 3){
    puzNet.deadAt = Date.now();
    if (!puzNet.told){ puzNet.told = true; toast('Could not reach the puzzle database, so puzzles come from the ones kept here for now.', {ms:5000}); }
  }
}

function puzLegal(p){
  try { return genLegal0(fromFen(p.fen)).some(m => uci0(m) === p.moves[0]); } catch (e) { return false; }
}
function puzValid(list){   // random puzzle from the list whose first move really is legal
  const pool = list.slice();
  while (pool.length){
    const p = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    if (puzLegal(p)) return p;
    puzSeen.add(p.id);
  }
  return null;
}
const puzPick = (list, lo, hi) => { const th = puzTheme(); return puzValid(list.filter(p => p.rating >= lo && p.rating <= hi && !puzSeen.has(p.id) && (!th || p.themes.includes(th)))); };
function puzNearest(lo, hi){
  const t = hi >= 9999 ? lo + 300 : (lo + hi) / 2;
  const th = puzTheme();
  const pool = puzRemote.filter(p => !puzSeen.has(p.id) && (!th || p.themes.includes(th))).sort((a, b) => Math.abs(a.rating - t) - Math.abs(b.rating - t)).slice(0, 40);
  return puzValid(pool);
}
function puzLocalPick(lo, hi, th){
  const src = th ? PUZ_LOCAL.filter(p => p.themes.includes(th)) : PUZ_LOCAL;
  if (!src.length) return null;
  let inBand = src.filter(p => p.rating >= lo && p.rating <= hi);
  if (!inBand.length) inBand = src.slice().sort((a, b) => Math.abs(a.rating - puzStats.rating) - Math.abs(b.rating - puzStats.rating)).slice(0, 60);
  let pool = inBand.filter(p => !puzSeen.has(p.id));
  if (!pool.length){ inBand.forEach(p => puzSeen.delete(p.id)); pool = inBand; }
  return puzValid(pool) || pool[0];
}
function puzPrefetch(){   // quietly top up the pool so the next puzzle never waits
  if (!puzCanLoad() || puzNet.inflight) return;
  const [lo, hi] = puzBand();
  const th = puzTheme();
  const left = puzRemote.reduce((n, p) => n + (p.rating >= lo && p.rating <= hi && !puzSeen.has(p.id) && (!th || p.themes.includes(th)) ? 1 : 0), 0);
  if (left < 10) puzLoadChunk().catch(() => {});
}

async function nextPuzzle(){
  if (puz && !puz.done && (puz.misses || puz.idx > 1)) puzTaint(true);
  const my = ++puzReq, [lo, hi] = puzBand(), th = puzTheme();
  let p = null;
  if (puzOpen){
    puzLoading = true; puzLoadMsg = 'Loading ' + puzOpen.label + ' puzzles\u2026';
    if (puz) puz.busy = true;
    statusEl.className = ''; statusEl.textContent = puzLoadMsg;
    try { p = await puzOpenPick(lo, hi); } catch (e) { console.warn('Opening puzzles unavailable:', e); }
    if (my !== puzReq || mode !== 'puz') return;
    if (!p){ toast('Could not load the ' + puzOpen.label + ' puzzles, so here is a mixed one.', {ms:4500}); puzOpen = null; }
  }
  if (!p) p = puzPick(puzRemote, lo, hi);
  if (!p && puzCanLoad()){
    puzLoading = true;
    puzLoadMsg = th ? 'Searching for ' + themeLabel(th).toLowerCase() + ' puzzles\u2026' : 'Loading puzzles\u2026';
    if (puz) puz.busy = true;
    statusEl.className = ''; statusEl.textContent = puzLoadMsg;
    $('drawerStatus').textContent = puzLoadMsg;
    const tries = th ? 12 : 4;   // a rare theme can take several slices of the file to turn up
    for (let k = 0; k < tries && !p && puzCanLoad(); k++){
      try { await puzLoadChunk(); } catch (e) { puzFail(e); }
      if (my !== puzReq || mode !== 'puz') return;
      p = puzPick(puzRemote, lo, hi);
      if (!p && th && k >= 3) p = puzNearest(lo, hi);   // after a few slices, accept the closest difficulty
    }
  }
  if (my !== puzReq || mode !== 'puz') return;
  if (!p && puzRemote.length) p = puzNearest(lo, hi);
  if (!p && (!PUZ_LOCAL.length || puzDead() && !puzRemote.length)){
    await puzLocalReady();
    if (my !== puzReq || mode !== 'puz') return;
    p = puzPick(puzRemote, lo, hi) || puzNearest(lo, hi);
  }
  if (!p) p = puzLocalPick(lo, hi, th);
  if (!p && th){
    toast('Could not find any ' + themeLabel(th).toLowerCase() + ' puzzles right now, so here is a mixed one.', {ms:4500});
    p = puzLocalPick(lo, hi, '');
  }
  if (!p){ puzLoading = true; puzLoadMsg = 'No puzzles could be loaded. Check your connection.'; if (puz) puz.busy = true; statusEl.textContent = $('drawerStatus').textContent = puzLoadMsg; return; }
  puzSeen.add(p.id);
  loadPuzzle(p);
  puzPrefetch();
}
{
  const tab = document.querySelector('#modeTabs [data-m="puz"]');
  const warm = () => { if (!puzRemote.length && puzCanLoad()) puzLoadChunk().catch(() => {}); };
  if (tab){ tab.addEventListener('pointerenter', warm, {once:true}); tab.addEventListener('focus', warm, {once:true}); }
}

function loadPuzzle(p){
  puzLoading = false;
  gen++; busy = false; result = null; ck = null;
  gameSeq++; premoves = []; clearMarks();
  cur = fromFen(p.fen); log = []; keys = [posKey(cur)]; lastMove = null; sel = null;
  legalMoves = genLegal(cur);
  puz = {p, idx:0, solver: cur.turn === 'w' ? 'b' : 'w', done:false, tainted:false, rated:false, delta:null, misses:0, hint:0, busy:true, cls:'', msg:'Watch your opponent\u2019s move\u2026'};
  flipped = puz.solver === 'b';
  update();
  const my = gen;
  setTimeout(() => {
    if (my !== gen) return;
    playPuz(0); puz.idx = 1; puz.busy = false; puz.msg = puzPrompt(); update();
  }, 550);
}

function playPuz(i){
  const m = legalMoves.find(x => uci(x) === puz.p.moves[i]);
  if (m) doMove(m, false, true);
}

function puzTaint(noRate){
  if (puz.tainted) return;
  puz.tainted = true; puzStats.streak = 0;
  if (!noRate){ puzRate(0); graveBury(puz.p); puzLog(puz.p, false); }
  savePuz();
}

function puzTry(m){
  if (puzKind !== 'classic') return runTry(m);
  if (!puz || puz.done || puz.busy) return;
  let ok = uci(m) === puz.p.moves[puz.idx];
  if (!ok){
    const ns = makeMove(cur, m);
    if (inCheck(ns) && !genLegal(ns).length) ok = true;   // any checkmate solves the puzzle
  }
  if (!ok){
    (puz.wrong = puz.wrong || []).push({i:puz.idx, u:uci(m)});
    puz.misses++; puzTaint(); sel = null; Snd.bad();
    puz.cls = 'warn'; puz.msg = 'Not that one. Try another move.';
    update(); return;
  }
  puz.busy = true; puz.hint = 0; puz.cls = '';
  doMove(m, false, true);
  puz.idx++;
  if (!legalMoves.length || puz.idx >= puz.p.moves.length) return finishPuzzle(false);
  puz.msg = 'Correct. Keep going\u2026'; update();
  const my = gen;
  setTimeout(() => {
    if (my !== gen) return;
    playPuz(puz.idx); puz.idx++;
    puz.busy = false; puz.msg = puzPrompt(); update();
  }, 500);
}

function finishPuzzle(revealed){
  puz.done = true; puz.busy = false; puz.hint = 0; puz.cls = revealed ? '' : 'over';
  if (revealed) puz.msg = 'Solution shown. Try the next one.';
  else if (puz.tainted) puz.msg = 'Solved, with some help.';
  else { puzStats.solved++; puzStats.streak++; puzStats.best = Math.max(puzStats.best, puzStats.streak); puzRate(1); savePuz(); puzLog(puz.p, true); puz.msg = 'Solved!'; Snd.good(); window.blProgress?.puzzle(); }
  update();
}

function puzHint(){
  if (mode !== 'puz' || !puz || puz.done || puz.busy) return;
  puzTaint();
  puz.hint = Math.min(2, puz.hint + 1);
  puz.cls = '';
  puz.msg = puz.hint === 1 ? 'Hint: this piece should move.' : 'Hint: the highlighted squares show the move.';
  update();
}

function puzSolve(){
  if (mode !== 'puz' || !puz || puz.done || puz.busy) return;
  puzTaint(); puz.busy = true; puz.hint = 0; puz.cls = ''; puz.msg = 'Here is the solution.'; sel = null; update();
  const my = gen;
  const step = () => {
    if (my !== gen) return;
    playPuz(puz.idx); puz.idx++;
    if (puz.idx >= puz.p.moves.length) finishPuzzle(true); else setTimeout(step, 750);
  };
  setTimeout(step, 400);
}

function renderPuz(){
  if (!puz) return;
  $('hintBtn').disabled = $('solveBtn').disabled = !!puz.done;
  puzWrap.innerHTML = '';
  const line = (k, v) => {
    const p = document.createElement('p');
    const a = document.createElement('span'); a.className = 'k'; a.textContent = k + ' ';
    p.append(a, v); puzWrap.appendChild(p);
  };
  if (puzTheme()){
    line('Training', themeLabel(puzTheme()));
    if (THEME_INFO[puzTheme()]){ const d = document.createElement('p'); d.className = 'src'; d.textContent = THEME_INFO[puzTheme()]; puzWrap.appendChild(d); }
  }
  if (puzOpen) line('Training', puzOpen.label);
  if (puzOpen || puzTheme()){ const b = document.createElement('button'); b.type = 'button'; b.id = 'puzMixed'; b.textContent = 'Back to mixed puzzles'; b.onclick = puzMixed; puzWrap.appendChild(b); }
  line('Puzzle rating', String(puz.p.rating));
  if (puz.done){
    line('Themes', puz.p.themes.filter(t => !HIDE_THEMES.has(t)).map(themeLabel).join(', '));
    const a = document.createElement('a');
    a.href = 'https://lichess.org/training/' + puz.p.id; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = 'Open on Lichess';
    const p = document.createElement('p'); p.appendChild(a); puzWrap.appendChild(p);
    const an = document.createElement('button'); an.type = 'button'; an.id = 'puzAna'; an.textContent = 'Analyze this'; an.onclick = () => window.blPuzAnalyze(puz.p, puz.wrong || []);
    puzWrap.appendChild(an);
  } else {
    line('Themes', 'shown when you finish');
  }
  line('Your rating', puzStats.rating + (puz.delta != null ? ` (${puz.delta >= 0 ? '+' : ''}${puz.delta})` : ''));
  line('Solved', `${puzStats.solved}, streak ${puzStats.streak} (best ${puzStats.best})`);
  const src = document.createElement('p'); src.className = 'src';
  src.textContent = 'Puzzles come from the Lichess open puzzle database (CC0)' + (puz.p.remote ? '' : ', using the built-in sample while the full database is unavailable') + '. A solve counts only if you use no hints and make no wrong moves.';
  puzWrap.appendChild(src);
}

// ----- puzzle themes -----
const THEME_NAME = {attackingF2F7:'Attacking f2/f7', xRayAttack:'X-ray attack', enPassant:'En passant', underPromotion:'Underpromotion',
  killBoxMate:'Kill box mate', mateIn1:'Mate in 1', mateIn2:'Mate in 2', mateIn3:'Mate in 3', mateIn4:'Mate in 4', mateIn5:'Mate in 5',
  queenRookEndgame:'Queen and rook endgame', doubleBishopMate:'Double bishop mate', kingsideAttack:'Kingside attack', queensideAttack:'Queenside attack'};
const PUZ_THEME_GROUPS = [
  ['Checkmates', ['mate', 'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'backRankMate', 'smotheredMate', 'anastasiaMate', 'arabianMate', 'bodenMate', 'doubleBishopMate', 'dovetailMate', 'hookMate', 'killBoxMate', 'vukovicMate']],
  ['Tactics', ['fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'xRayAttack', 'deflection', 'attraction', 'clearance', 'interference', 'intermezzo', 'capturingDefender', 'sacrifice', 'quietMove', 'hangingPiece', 'trappedPiece', 'zugzwang', 'exposedKing', 'defensiveMove']],
  ['Pawns and special moves', ['advancedPawn', 'promotion', 'underPromotion', 'enPassant', 'castling', 'attackingF2F7', 'kingsideAttack', 'queensideAttack']],
  ['Game phase', ['opening', 'middlegame', 'endgame', 'pawnEndgame', 'rookEndgame', 'bishopEndgame', 'knightEndgame', 'queenEndgame', 'queenRookEndgame']],
  ['Goal', ['crushing', 'advantage', 'equality']]
];
const THEME_INFO = {
  mate:'Find a forced checkmate.', mateIn1:'Checkmate the king in one move.', mateIn2:'Force checkmate in two moves.', mateIn3:'Force checkmate in three moves.', mateIn4:'Force checkmate in four moves.',
  backRankMate:'Mate on the back rank, with the king boxed in by its own pawns.', smotheredMate:'A knight mates a king that is hemmed in by its own pieces.',
  anastasiaMate:'A knight and a rook trap the king against the edge and its own piece.', arabianMate:'A knight and a rook mate the king in the corner.',
  bodenMate:'Two bishops on crossing diagonals deliver mate.', doubleBishopMate:'Two bishops on neighbouring diagonals deliver mate.',
  dovetailMate:'A queen mates a king whose escape squares are blocked by its own pieces.', hookMate:'A rook, a knight and a pawn combine to mate.',
  killBoxMate:'A queen and a rook close in on the king together.', vukovicMate:'A rook and a knight mate with help from a third piece.',
  fork:'One piece attacks two or more targets at once.', pin:'A piece cannot move without exposing something more valuable behind it.',
  skewer:'A valuable piece is attacked, and when it moves it leaves a second piece to be captured.', discoveredAttack:'Moving one piece uncovers an attack by another.',
  doubleCheck:'Two pieces give check at the same time.', xRayAttack:'A piece attacks or defends through an enemy piece.',
  deflection:'Lure a defender away from the job it is doing.', attraction:'Drag a piece onto a square where it can be exploited.',
  clearance:'Move a piece away to open a line or square for another.', interference:'Block a line between two enemy pieces.',
  intermezzo:'Play an in-between move before the obvious recapture.', capturingDefender:'Remove the piece that guards something important.',
  sacrifice:'Give up material to win more back.', quietMove:'A calm move, neither check nor capture, that decides the position.',
  hangingPiece:'An undefended piece can simply be taken.', trappedPiece:'A piece has no safe square to go to.', zugzwang:'Any move the opponent makes makes things worse.',
  exposedKing:'The king has little cover.', defensiveMove:'Find the one move that holds the position.', advancedPawn:'A pawn far up the board drives the tactic.',
  promotion:'Push a pawn all the way and promote it.', underPromotion:'Promote to something other than a queen.', enPassant:'Capture a pawn en passant.',
  castling:'Castling is part of the solution.', attackingF2F7:'Go after the weak f2 or f7 square.', kingsideAttack:'Attack the king on the kingside.', queensideAttack:'Attack the king on the queenside.',
  opening:'Positions from the opening.', middlegame:'Positions from the middlegame.', endgame:'Positions from the endgame.',
  pawnEndgame:'Only kings and pawns are left.', rookEndgame:'Rooks and pawns.', bishopEndgame:'Bishops and pawns.', knightEndgame:'Knights and pawns.',
  queenEndgame:'Queens and pawns.', queenRookEndgame:'Queens, rooks and pawns.',
  crushing:'Get a winning advantage.', advantage:'Get a clear edge.', equality:'Hold or reach equality from a worse position.'
};
const themeSel = $('theme'), THEME_KEY = 'chessfile.puz.theme';
let puzKind = 'classic';
const puzTheme = () => puzKind === 'arm' ? 'mateIn' + armMate() : puzKind !== 'classic' ? '' : (themeSel.value || '');
{
  const any = document.createElement('option'); any.value = ''; any.textContent = 'Any theme'; themeSel.appendChild(any);
  for (const [g, keys] of PUZ_THEME_GROUPS){
    const og = document.createElement('optgroup'); og.label = g;
    for (const k of keys){ const o = document.createElement('option'); o.value = k; o.textContent = themeLabel(k); og.appendChild(o); }
    themeSel.appendChild(og);
  }
  const saved = lsGet(THEME_KEY, '');
  if (typeof saved === 'string' && Array.from(themeSel.options).some(o => o.value === saved)) themeSel.value = saved;
  themeSel.addEventListener('change', () => {
    puzOpen = null;
    lsSet(THEME_KEY, themeSel.value);
    setTimeout(syncModeUI, 0);
    if (mode === 'puz' && puzKind === 'classic') nextPuzzle();
  });
}

