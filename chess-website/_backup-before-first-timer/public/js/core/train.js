// ===== Train tab: vision, aim, memory and endgame practice =====
const TR_KEY = 'chessfile.train';
const TR_DEF = {opnMode:'learn', opnGroup:'all', opnLine:'random', game:'find', time:30, coords:'hide', side:'w', piece:'any', memN:8, memLook:5, memSrc:'game', endId:'random', big:'on'};
const trSave = Object.assign({best:{}, mem:{}, end:{}, opn:{}}, lsGet(TR_KEY, {}));
trSave.cfg = Object.assign({}, TR_DEF, trSave.cfg || {});
for (const k of ['best', 'mem', 'end', 'opn']) if (!trSave[k] || typeof trSave[k] !== 'object') trSave[k] = {};
const trStore = () => lsSet(TR_KEY, trSave);

const TR_GAMES = [
  {id:'find',  cat:'Vision',   name:'Find the square',      desc:'A square name appears. Click that square on the board. Hide the coordinates to make it real practice.'},
  {id:'name',  cat:'Vision',   name:'Name the square',      desc:'A square lights up. Say its name with the buttons under the board, or type it, like e4.'},
  {id:'color', cat:'Vision',   name:'Square colour',        desc:'The board is blank. Is the named square light or dark? Press L or D, or use the buttons.'},
  {id:'tap',   cat:'Aim',      name:'Click the square',     desc:'A square lights up. Click it as fast as you can. Your average reaction time is tracked.'},
  {id:'move',  cat:'Aim',      name:'Make the move',        desc:'A piece appears with an arrow to one of its moves. Play that exact move as fast as you can, by clicking or dragging.'},
  {id:'mem',   cat:'Memory',   name:'Recreate the position', desc:'Study a position for a few seconds, then rebuild it from memory on an empty board.'},
  {id:'end',   cat:'Endgames', name:'Endgames',             desc:'Win or hold classic endgames against the computer. Every position was checked, so the result is the real theory.'},
  {id:'opn',  cat:'Openings', name:'Opening trainer',      desc:'Play the book moves of popular openings. Learn shows the next move and explains the idea; Drill makes you recall it from memory. Lines you miss come back more often.'}
];
const trTimed = id => id === 'find' || id === 'name' || id === 'color' || id === 'tap' || id === 'move';

// Endgame library. More positions are in js/endgames.js.
const TR_END = [
  {id:'kq',   grp:'Checkmates', name:'King and queen vs king', fen:'8/8/8/3k4/8/8/8/Q3K3 w - - 0 1', side:'w', goal:'mate', lvl:'Easy',
    hint:'Use the queen to box the king in, one knight\u2019s move away from it. Bring your own king up. Before every move check that you are not stalemating.'},
  {id:'kr',   grp:'Checkmates', name:'King and rook vs king', fen:'8/8/8/3k4/8/8/8/R3K3 w - - 0 1', side:'w', goal:'mate', lvl:'Easy',
    hint:'Cut the king off with the rook, shrink the box, then use the opposition and give the final rook check on the edge.'},
  {id:'k2r',  grp:'Checkmates', name:'Two rooks (the ladder)', fen:'8/8/4k3/8/8/8/8/R3K2R w - - 0 1', side:'w', goal:'mate', lvl:'Easy',
    hint:'Check with one rook, cut off the next rank with the other, and walk the king to the edge one rank at a time.'},
  {id:'k2b',  grp:'Checkmates', name:'Two bishops vs king', fen:'8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', side:'w', goal:'mate', lvl:'Medium',
    hint:'Put the bishops side by side on neighbouring diagonals to make a wall, then push the king to a corner with your king\u2019s help.'},
  {id:'kbn',  grp:'Checkmates', name:'Bishop and knight vs king', fen:'8/8/8/4k3/8/8/8/1N1BK3 w - - 0 1', side:'w', goal:'mate', lvl:'Nasty',
    hint:'The mate only happens in a corner the colour of your bishop (a8 or h1 here). Drive the king to the edge, then walk it along to the right corner. It can take around 30 moves.'},
  {id:'kp-key', grp:'Pawn endings: win', name:'Reach a key square', fen:'3k4/8/5K2/8/3P4/8/8/8 w - - 0 1', side:'w', goal:'promote', lvl:'Medium',
    hint:'Only one move wins. The key squares are the three squares two ranks in front of the pawn. Get your king onto one of them.'},
  {id:'kp-opp', grp:'Pawn endings: win', name:'Take the opposition', fen:'8/3k4/8/4K3/2P5/8/8/8 w - - 0 1', side:'w', goal:'promote', lvl:'Medium',
    hint:'Only one move wins. Step so that your king faces the enemy king with one square between them and it is their move.'},
  {id:'kp-push', grp:'Pawn endings: win', name:'Push with a check', fen:'8/8/5K2/8/4Pk2/8/8/8 w - - 0 1', side:'w', goal:'promote', lvl:'Hard',
    hint:'Your pawn is attacked and your king is far away. One pawn push solves both problems, because the king protects it.'},
  {id:'kp-d1', grp:'Pawn endings: hold the draw', name:'Take the opposition (defend)', fen:'8/4k3/8/8/3K4/3P4/8/8 b - - 0 1', side:'b', goal:'draw', hold:20, lvl:'Medium',
    hint:'Only one move holds. Stay in front of the pawn and keep the opposition, so the white king can never step ahead of its pawn.'},
  {id:'kp-d2', grp:'Pawn endings: hold the draw', name:'Stay in front of the pawn', fen:'8/4k3/8/4PK2/8/8/8/8 b - - 0 1', side:'b', goal:'draw', hold:20, lvl:'Hard',
    hint:'Only one move holds. Keep your king on the squares that stop the white king reaching the sixth rank in front of its pawn.'},
  {id:'kp-rook', grp:'Pawn endings: hold the draw', name:'Rook pawn: stay in the corner', fen:'k7/8/8/P1K5/8/8/8/8 b - - 0 1', side:'b', goal:'draw', hold:20, lvl:'Medium',
    hint:'A pawn on the a-file cannot win if the defending king reaches the corner. Never let the white king take the corner squares away from you.'},
  {id:'lucena', grp:'Rook endings', name:'The Lucena position', fen:'1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', side:'w', goal:'promote', lvl:'Hard',
    hint:'Check the king away first, then build a bridge: put your rook on the fourth rank so it can block the checks your king hides from.'}
].concat(TR_END_MORE).sort((a, b) => TR_LEVELS.indexOf(a.lvl) - TR_LEVELS.indexOf(b.lvl));
const trGoalText = p => p.goal === 'mate' ? 'Deliver checkmate' : p.goal === 'promote' ? 'Promote the pawn and keep the new piece' : 'Hold the draw';

const TR = {game:TR_DEF.game, view:'menu', seq:0, timer:0, to:0, run:null, mem:null, E:null, tool:'P', msg:'', cls:'', flash:new Map(),
  arrow:null, target:-1, marks:null, sig:'', rev:0, ans:{f:null, r:null}, bestEl:null};
TR.game = TR_GAMES.some(g => g.id === trSave.cfg.game) ? trSave.cfg.game : 'find';

// ----- small helpers -----
const trRand = n => Math.floor(Math.random() * n);
const trFmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const trGame = () => TR_GAMES.find(g => g.id === TR.game) || TR_GAMES[0];
function trSetPos(b, turn){
  cur = {b, turn:turn || 'w', c:0, ep:-1, half:0, full:1};
  log = []; keys = [posKey(cur)]; lastMove = null; sel = null; legalMoves = []; premoves = []; animMove = null;
  clearMarks();
}
function trSetStatus(msg, cls){
  TR.msg = msg || ''; TR.cls = cls || '';
  statusEl.className = TR.cls; statusEl.textContent = TR.msg;
  const d = $('drawerStatus'); if (d) d.textContent = TR.msg || 'Train';
}
function trFlash(i, cls, ms){
  TR.flash.set(i, cls); trainDecorate();
  setTimeout(() => { if (TR.flash.get(i) === cls){ TR.flash.delete(i); trainDecorate(); } }, ms || 280);
}
function trCount(side){
  let P = 0, X = 0;
  for (const p of cur.b){ if (!p || colorOf(p) !== side) continue; const t = p.toUpperCase(); if (t === 'P') P++; else if (t !== 'K') X++; }
  return {P, X};
}
function trBest(fen, ms, onScore){   // the engine's best move in UCI form, from Stockfish when it is loaded, otherwise the built-in engine
  return new Promise(res => {
    let last = null, done = false;
    const fin = () => { if (!done){ done = true; res(last); } };
    try {
      Eng.go(fen, {depth:20, time:ms, multipv:1}, info => { const l = info.lines && info.lines[0]; if (l && l.pv && l.pv.length){ last = l.pv[0]; if (onScore) onScore(l.mate != null ? (l.mate > 0 ? 10000 : -10000) : l.cp); } }, fin);
    } catch (e) { fin(); }
    setTimeout(fin, ms + 5000);
  });
}

// ----- board decoration: lit squares, flashes, arrows -----
function trainDecorate(){
  if (mode !== 'train') return;
  boardEl.querySelectorAll('.sq.trTarget,.sq.trOk,.sq.trBad,.sq.trMiss').forEach(el => el.classList.remove('trTarget', 'trOk', 'trBad', 'trMiss'));
  const add = (i, cls) => { const el = boardEl.querySelector('.sq[data-i="' + i + '"]'); if (el) el.classList.add(cls); };
  if (TR.target >= 0) add(TR.target, 'trTarget');
  if (TR.marks) for (const [i, cls] of TR.marks) add(i, cls);
  TR.flash.forEach((cls, i) => add(i, cls));
  drawArrowsTo(arrowsEl, (TR.arrow ? [TR.arrow] : []).concat(TR.E && TR.E.rev ? TR.E.rev.arrows : []));
}
function trBodyClasses(){
  const b = document.body, on = mode === 'train', g = TR.game, run = on && TR.view === 'run';
  b.classList.toggle('tr-hidecoords', !!(run && (g === 'color' || g === 'tap' || g === 'move' || ((g === 'find' || g === 'name') && trSave.cfg.coords === 'hide'))));
  b.classList.toggle('tr-blank', !!(run && g === 'color'));
}

// ----- leaving, entering, menu -----
function trainStop(){
  TR.seq++; clearInterval(TR.timer); clearTimeout(TR.to); TR.timer = 0; TR.to = 0;
  TR.parked = null; TR.run = null; TR.mem = null; TR.E = null; TR.O = null; TR.arrow = null; TR.target = -1; TR.marks = null; TR.flash.clear(); TR.ans = {f:null, r:null};
  try { Eng.stop(); } catch (e) {}
  document.body.classList.remove('tr-hidecoords', 'tr-blank');
  if (arrowsEl.firstChild) drawArrows([]);
}
function trMenuBoard(){
  TR.arrow = null; TR.target = -1; TR.marks = null;
  const p = TR.game === 'end' && !trSave.cfg.endId.startsWith('random') ? TR_END.find(x => x.id === trSave.cfg.endId) : null;
  if (p){
    cur = fromFen(p.fen); log = []; keys = [posKey(cur)]; lastMove = null; sel = null; legalMoves = []; premoves = []; clearMarks();
    flipped = p.side === 'b';
  } else { flipped = false; trSetPos(initial().b, 'w'); }
}
// Openings and endgames start from their own pages, so this menu no longer opens on them. Return false here to bring their old menu back.
const trListed = g => g === 'opn' || g === 'end';
function trainEnter(){
  if (trListed(TR.game)) TR.game = 'find';
  trainStop(); gen++; over = false; busy = false;   // gen++ cancels timers left over from the mode we came from
  TR.view = 'menu'; TR.rev++;
  trMenuBoard();
  trSetStatus(trGame().name + '. Press Start.');
  update();
}
function trToMenu(){
  trainStop(); over = false; busy = false; TR.view = 'menu'; TR.rev++;
  trMenuBoard(); trSetStatus(trGame().name + '. Press Start.'); update();
}
// Menu in an opening or an endgame: back to the page it was picked from. For an opening that is the list of its lines.
function trToList(){
  if (!window.blPages) return trToMenu();
  if (TR.game === 'end') return window.blGo('endgames');
  history[TR.O && TR.O.done ? 'replaceState' : 'pushState'](TR.O ? {opening:TR.O.it.r.id} : null, '', '#openings'); window.blGo('openings', false);
}
// Going back to Train during a drill: show the menu, and keep an unfinished opening, endgame or memory board for the Continue button.
// Timed drills and the memorising step are dropped without a score, because their clock cannot wait.
function trPark(){
  if (TR.view === 'menu') return;
  const {game, view, mem, E, O, msg, cls} = TR;
  const open = (O && !O.done) || (E && !E.done) || (mem && mem.state === 'build');
  const p = open ? {game, view, mem, E, O, msg, cls, cur, log, keys, lastMove, legalMoves, flipped, name:trGame().name + (O ? ': ' + (O.test ? 'the test of ' + O.it.r.name : O.it.title) : E ? ': ' + E.pos.name : '')} : null;
  trToMenu();
  if (p){ TR.parked = p; TR.rev++; update(); }
}
function trResume(){
  const p = TR.parked; if (!p || mode !== 'train') return;
  trainStop(); over = false; busy = false;
  ({cur, log, keys, lastMove, legalMoves, flipped} = p);
  sel = null; premoves = []; animMove = null; clearMarks();
  TR.game = p.game; TR.view = p.view; TR.mem = p.mem; TR.E = p.E; TR.O = p.O; TR.rev++;
  trSetStatus(p.msg, p.cls); update();
  if (TR.E && TR.E.busy) trEndReply();   // the computer was about to move when you left
  if (TR.O){ TR.O.busy = false; trOpnNext(); }
}
function trPick(id){   // choose a drill from the menu
  TR.game = id; trSave.cfg.game = id; trStore();
  if (mode !== 'train' || TR.view !== 'menu') return;   // still asking whether to leave a game: the menu opens on this drill afterwards
  TR.rev++; trMenuBoard(); trSetStatus(trGame().name + '. Press Start.'); update();
}
function trStart(){
  const g = TR.game;
  if (g === 'mem') trMemNew();
  else if (g === 'end') trEndStart(trSave.cfg.endId);
  else if (g === 'opn') trOpnStart();
  else trTimedStart();
}

// ----- timed drills: find, name, colour, tap, move -----
function trTimedStart(){
  const g = TR.game, c = trSave.cfg;
  trainStop(); over = false; busy = false;
  const run = {game:g, dur:c.time * 1000, state:'count', cd:3, score:0, miss:0, rts:[], t0:0, tPrompt:0, target:-1, last:-1, prompt:'', mv:null, res:null};
  TR.run = run; TR.view = 'run'; TR.rev++;
  flipped = (g === 'find' || g === 'name' || g === 'color') && (c.side === 'b' || (c.side === 'r' && Math.random() < .5));
  trSetPos(new Array(64).fill(''), 'w');
  trSetStatus('Get ready\u2026');
  const my = ++TR.seq;
  const step = () => {
    if (my !== TR.seq || !TR.run) return;
    if (run.cd > 0){ run.prompt = String(run.cd); Snd.tick(); run.cd--; trHudUpdate(); TR.to = setTimeout(step, 700); }
    else { Snd.go(); trLive(); }
  };
  update(); step();
}
function trLive(){
  const r = TR.run; if (!r) return;
  r.state = 'live'; r.t0 = performance.now(); TR.rev++;
  trSetStatus(trGame().name);
  clearInterval(TR.timer);
  const my = TR.seq;
  TR.timer = setInterval(() => {
    if (my !== TR.seq || !TR.run){ clearInterval(TR.timer); return; }
    const left = r.dur - (performance.now() - r.t0);
    if (left <= 0) trFinish(); else trHudUpdate(left);
  }, 100);
  trNext();
}
function trNext(){
  const r = TR.run; if (!r || r.state !== 'live') return;
  TR.arrow = null; TR.target = -1; TR.marks = null; TR.ans = {f:null, r:null};
  if (r.game === 'move') return trSpawnMove();
  let sq; do { sq = trRand(64); } while (sq === r.last);
  r.last = sq; r.target = sq;
  if (r.game === 'find') r.prompt = sqName(sq);
  else if (r.game === 'name'){ r.prompt = 'Which square?'; TR.target = sq; }
  else if (r.game === 'color') r.prompt = sqName(sq);
  else { r.prompt = 'Click the lit square'; TR.target = sq; }
  r.tPrompt = performance.now();
  update();
}
function trLoneTargets(t, col, sq){
  const r = sq >> 3, c = sq & 7, out = [];
  const add = (rr, cc) => { if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) out.push(rr * 8 + cc); };
  const slide = dirs => { for (const [dr, dc] of dirs) for (let k = 1; k < 8; k++){ const rr = r + dr * k, cc = c + dc * k; if (rr < 0 || rr > 7 || cc < 0 || cc > 7) break; out.push(rr * 8 + cc); } };
  if (t === 'N') for (const [dr, dc] of N_OFF) add(r + dr, c + dc);
  else if (t === 'K') for (const [dr, dc] of K_OFF) add(r + dr, c + dc);
  else if (t === 'B') slide(B_DIR);
  else if (t === 'R') slide(R_DIR);
  else if (t === 'Q') slide(B_DIR.concat(R_DIR));
  else { const d = col === 'w' ? -1 : 1, start = col === 'w' ? 6 : 1; add(r + d, c); if (r === start) add(r + 2 * d, c); }
  return out;
}
function trSpawnMove(){
  const r = TR.run, pc = trSave.cfg.piece;
  const pool = pc === 'any' ? ['N', 'N', 'B', 'B', 'R', 'R', 'Q', 'Q', 'K', 'P'] : [pc];
  for (let k = 0; k < 80; k++){
    const t = pool[trRand(pool.length)], col = Math.random() < .5 ? 'w' : 'b';
    let sq;
    if (t === 'P'){ const row = col === 'w' ? 2 + trRand(5) : 1 + trRand(5); sq = row * 8 + trRand(8); }   // never close enough to promote
    else sq = trRand(64);
    if (sq === r.last) continue;
    const tg = trLoneTargets(t, col, sq);
    if (!tg.length) continue;
    const to = tg[trRand(tg.length)];
    const b = new Array(64).fill(''); b[sq] = col === 'w' ? t : t.toLowerCase();
    trSetPos(b, col);
    legalMoves = tg.map(x => ({from:sq, to:x, promo:''}));
    r.last = sq; r.mv = {from:sq, to}; r.prompt = 'Play the arrow'; r.tPrompt = performance.now();
    TR.arrow = {from:sq, to, color:'#e3a83b'}; TR.marks = [[to, 'trMiss']];
    update();
    return;
  }
}
function trScore(ok, i){
  const r = TR.run; if (!r || r.state !== 'live') return;
  if (ok){
    r.score++; r.rts.push(performance.now() - r.tPrompt); Snd.good();
    if (r.game !== 'move' && r.game !== 'color') trFlash(i, 'trOk');
    trNext();
  } else {
    r.miss++; Snd.bad(); trFlash(i, 'trBad'); trHudUpdate();
  }
}
function trAnswerName(f, rk){
  const r = TR.run; if (!r || r.state !== 'live' || r.game !== 'name') return;
  if (f) TR.ans.f = f; if (rk) TR.ans.r = rk;
  r.prompt = 'Which square?';
  if (TR.ans.f && TR.ans.r){
    const nm = sqName(r.target), ok = TR.ans.f === nm[0] && TR.ans.r === nm[1];
    TR.ans = {f:null, r:null};
    trScore(ok, r.target);
  }
  trHudUpdate(); trPadMark();
}
function trAnswerColor(light){
  const r = TR.run; if (!r || r.state !== 'live' || r.game !== 'color') return;
  const lightSq = (((r.target >> 3) + (r.target & 7)) % 2) === 0;
  trScore(light === lightSq, r.target);
}
function trMoveTry(m){
  const r = TR.run; if (!r || r.state !== 'live' || !r.mv) return;
  if (m.from === r.mv.from && m.to === r.mv.to) trScore(true, m.to);
  else { sel = null; trScore(false, m.to); render(); }
}
function trFinish(){
  const r = TR.run; if (!r || r.state === 'done') return;
  clearInterval(TR.timer); TR.timer = 0; TR.seq++;
  r.state = 'done';
  const key = r.game + ':' + (r.dur / 1000), total = r.score + r.miss;
  const acc = total ? Math.round(100 * r.score / total) : 0;
  const avg = r.rts.length ? Math.round(r.rts.reduce((a, b) => a + b, 0) / r.rts.length) : 0;
  const prev = trSave.best[key] || {score:0, plays:0};
  const isBest = r.score > prev.score;
  const fast = (r.game === 'tap' || r.game === 'move') && avg ? Math.min(prev.fast || 1e9, avg) : prev.fast;
  trSave.best[key] = {score:Math.max(prev.score, r.score), plays:(prev.plays || 0) + 1, fast};
  trStore();
  r.res = {score:r.score, miss:r.miss, acc, avg, isBest, prev:prev.score};
  TR.view = 'result'; TR.rev++;
  TR.arrow = null; TR.target = -1; TR.flash.clear();
  if (isBest && r.score > 0){ Snd.win(); Confetti.fire(1); } else Snd.draw();
  trSetPos(new Array(64).fill(''), 'w');
  trSetStatus('Time\u2019s up. Score ' + r.score + ' \u00B7 ' + acc + '% accurate' + (avg ? ' \u00B7 ' + avg + ' ms average' : '') + (isBest && r.score > 0 ? ' \u00B7 New best!' : ''));
  update();
}

// keyboard answers for the name and colour drills (capture phase, because F and Z are shortcuts elsewhere)
window.addEventListener('keydown', e => {
  if (mode !== 'train' || e.ctrlKey || e.metaKey || e.altKey) return;
  const r = TR.run; if (!r || r.state !== 'live') return;
  const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
  const k = (e.key || '').toLowerCase();
  if (r.game === 'name'){
    if (/^[a-h]$/.test(k)){ e.preventDefault(); e.stopImmediatePropagation(); trAnswerName(k, null); }
    else if (/^[1-8]$/.test(k)){ e.preventDefault(); e.stopImmediatePropagation(); trAnswerName(null, k); }
  } else if (r.game === 'color'){
    if (k === 'l' || k === 'd'){ e.preventDefault(); e.stopImmediatePropagation(); trAnswerColor(k === 'l'); }
  }
}, true);

// ----- memory: recreate the position -----
const TR_MEM_N = [[5, 'Easy (5 pieces)'], [8, 'Medium (8)'], [12, 'Hard (12)'], [18, 'Expert (18)'], [26, 'Master (26)']];
function trMemPosition(n, src){
  if (src === 'random'){
    const b = new Array(64).fill('');
    const free = () => { for (;;){ const i = trRand(64); if (!b[i]) return i; } };
    const wk = free(); b[wk] = 'K';
    let bk; do { bk = trRand(64); } while (b[bk] || (Math.abs((bk >> 3) - (wk >> 3)) <= 1 && Math.abs((bk & 7) - (wk & 7)) <= 1));
    b[bk] = 'k';
    const pool = 'PPPPPPPPNNBBRRQ';
    for (let k = 2; k < n; k++){
      const p = pool[trRand(pool.length)], white = Math.random() < .5;
      let i; do { i = free(); } while (p === 'P' && ((i >> 3) === 0 || (i >> 3) === 7));
      b[i] = white ? p : p.toLowerCase();
    }
    return b;
  }
  let best = null, bestD = 1e9;
  for (let g = 0; g < 8; g++){
    let s = initial(), plies = 0;
    while (plies < 160){
      if (!genLegal(s).length) break;
      s = makeMove(s, pickMove(s, {depth:1, q:0, noise:90})); plies++;
      if (plies >= 8 && s.b.filter(Boolean).length <= n) break;
    }
    const d = Math.abs(s.b.filter(Boolean).length - n);
    if (d < bestD){ best = s; bestD = d; }
    if (d <= 1) break;
  }
  return best.b.slice();
}
function trMemNew(){
  const c = trSave.cfg;
  trainStop(); over = false; busy = false;
  const orig = trMemPosition(c.memN, c.memSrc);
  const M = TR.mem = {orig, n:orig.filter(Boolean).length, state:'look', placed:null, showOrig:false, res:null, t0:performance.now(), look:c.memLook * 1000};
  TR.view = 'mem'; TR.rev++; TR.tool = 'P';
  flipped = false; trSetPos(orig.slice(), 'w');
  trSetStatus(M.look ? 'Memorise the position.' : 'Memorise the position, then press Ready.');
  const my = TR.seq;
  if (M.look){
    TR.timer = setInterval(() => {
      if (my !== TR.seq || !TR.mem || TR.mem.state !== 'look'){ clearInterval(TR.timer); return; }
      const left = M.look - (performance.now() - M.t0);
      if (left <= 0){ trMemBuild(); } else trHudUpdate(left);
    }, 100);
  }
  update();
}
function trMemBuild(){
  const M = TR.mem; if (!M || M.state !== 'look') return;
  clearInterval(TR.timer); TR.timer = 0;
  M.state = 'build'; M.placed = new Array(64).fill(''); TR.rev++;
  trSetPos(M.placed, 'w');
  trSetStatus('Rebuild the position. Pick a piece, then click squares.');
  update();
}
function trMemPlace(i, remove){
  const M = TR.mem; if (!M || M.state !== 'build') return;
  const b = cur.b, t = TR.tool;
  if (remove || t === 'erase' || (t && b[i] === t)) b[i] = '';
  else if (t) b[i] = t;
  else b[i] = '';
  Snd.move();
  render(); trHudUpdate();
}
function trMemCheck(){
  const M = TR.mem; if (!M || M.state !== 'build') return;
  M.placed = cur.b.slice();
  let ok = 0, wrong = 0, miss = 0, extra = 0;
  const marks = [];
  for (let i = 0; i < 64; i++){
    const o = M.orig[i], p = M.placed[i];
    if (o && p === o){ ok++; marks.push([i, 'trOk']); }
    else if (o && p){ wrong++; marks.push([i, 'trBad']); }
    else if (o){ miss++; marks.push([i, 'trMiss']); }
    else if (p){ extra++; marks.push([i, 'trBad']); }
  }
  const acc = Math.round(100 * Math.max(0, ok - extra * .5) / M.n), perfect = ok === M.n && !wrong && !extra;
  M.res = {ok, wrong, miss, extra, acc, perfect};
  const key = String(trSave.cfg.memN), prev = trSave.mem[key] || {best:0, plays:0, perfect:0, streak:0};
  const nb = acc > prev.best;
  trSave.mem[key] = {best:Math.max(prev.best, acc), plays:prev.plays + 1, perfect:prev.perfect + (perfect ? 1 : 0), streak:perfect ? (prev.streak || 0) + 1 : 0};
  trStore();
  M.state = 'check'; M.showOrig = false; TR.marks = marks; TR.rev++;
  trSetPos(M.placed.slice(), 'w');
  if (perfect){ Snd.win(); Confetti.fire(1); } else Snd.draw();
  trSetStatus(perfect ? 'Perfect! All ' + M.n + ' pieces in the right place.' : ok + ' of ' + M.n + ' pieces right' + (extra ? ' \u00B7 ' + extra + ' extra' : '') + ' \u00B7 ' + acc + '%' + (nb ? ' \u00B7 New best!' : ''));
  update();
}
function trMemToggle(){
  const M = TR.mem; if (!M || M.state !== 'check') return;
  M.showOrig = !M.showOrig; TR.rev++;
  const keep = TR.marks;
  trSetPos((M.showOrig ? M.orig : M.placed).slice(), 'w'); TR.marks = keep;
  update();
}

