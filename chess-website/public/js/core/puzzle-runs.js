// ===== timed puzzle runs: Puzzle Rush, Checkmate Armageddon and Puzzle Battle =====
const RUN_KIND_KEY = 'chessfile.puz.kind', RUN_BEST_KEY = 'chessfile.runs', RUN_CFG_KEY = 'chessfile.run.cfg';
const RUN_KINDS = {
  rush:   {name:'Puzzle Rush', mins:3, base:null, step:45, blurb:'Solve as many puzzles as you can before the clock runs out. They get harder as you go.'},
  arm:    {name:'Checkmate Armageddon', mins:2, base:400, step:30, blurb:'Mate in one, as many times as you can before the clock runs out. The positions get harder as you go.'},
  battle: {name:'Puzzle Battle', mins:3, base:700, step:40, blurb:'Race a friend through the same puzzles. The higher score when time is up wins.'},
  ...XRUNS   // js/puzzle-extra.js
};
const runBestMap = lsGet(RUN_BEST_KEY, {});
const runCfgSaved = lsGet(RUN_CFG_KEY, {});
const runMinsEl = $('runMins'), runStrikesEl = $('runStrikes'), kindSel = $('puzKind');
let run = null, runSeq = 0;
const runLive = () => !!run && run.state === 'live';
const runBusyState = () => !!run && (run.state === 'prep' || run.state === 'count' || run.state === 'live');
const runCfg = () => xCfg(puzKind) || ({kind:puzKind, mins:runMinsFor(puzKind, runMinsEl.value, RUN_KINDS[puzKind].mins), strikes:+runStrikesEl.value === 1 ? 1 : 3, mate:puzKind === 'arm' ? armMate() : 1});
const runKey = (k, mins, strikes) => k + '|' + mins + '|' + strikes;
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const clampNum = (v, lo, hi) => Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : lo;

// ----- picking puzzles quickly from what is already loaded -----
function rushPick(target){
  const th = puzTheme();
  if (run && (run.mate > 1 || runEndless(run))){ const p = freshPick(target, run); if (p) return p; }
  for (const w of [120, 250, 450, 800, 1500, 4000]){
    const p = puzPick(puzRemote, target - w, target + w) || puzLocalPick(target - w, target + w, th);
    if (p) return p;
  }
  return puzLocalPick(0, 9999, '') || PUZ_LOCAL[0];
}
function runUnseenNear(target){
  const th = puzTheme();
  return puzRemote.reduce((n, p) => n + (Math.abs(p.rating - target) <= 400 && !puzSeen.has(p.id) && (!th || p.themes.includes(th)) ? 1 : 0), 0);
}
async function runPrepare(my){
  const th = puzTheme();
  for (let k = 0; k < 8 && puzCanLoad(); k++){
    const have = puzRemote.reduce((n, p) => n + (!puzSeen.has(p.id) && (!th || p.themes.includes(th)) ? 1 : 0), 0);
    if (have >= 60) break;
    try { await puzLoadChunk(); } catch (e) { puzFail(e); await puzKept(); break; }
    if (!run || run.id !== my) return;
  }
}
function runTopUp(){
  if (!run || run.list || !puzCanLoad() || puzNet.inflight) return;
  if (runUnseenNear(runTarget()) < 8) puzLoadChunk().catch(() => {});
}
function runTarget(){
  const K = runRamp(run, RUN_KINDS[run.kind]);
  const base = K.base != null ? K.base : Math.max(400, Math.min(1300, puzStats.rating - 700));
  return Math.min(2900, base + run.solved * K.step);
}

// ----- loading a puzzle inside a run: no lead-in animation, no rating changes -----
function loadRunPuzzle(p){
  puzLoading = false;
  gen++; busy = false; result = null; ck = null;
  gameSeq++; premoves = []; clearMarks();
  cur = fromFen(p.fen); log = []; keys = [posKey(cur)]; lastMove = null; sel = null;
  legalMoves = genLegal(cur);
  puz = {p, idx:0, solver: cur.turn === 'w' ? 'b' : 'w', done:false, tainted:false, rated:true, delta:null, misses:0, hint:0, busy:true, cls:'', msg:''};
  flipped = puz.solver === 'b';
  quietMove = true;   // the first move is animated like any other, just without a sound
  playPuz(0); puz.idx = 1;
  quietMove = false;
  puz.busy = !runLive();
  update();
}
function runLoadNext(){
  let p;
  if (run.list){ p = run.list[run.i++]; if (!p) return false; }
  else p = rushPick(runTarget());
  if (!p) return false;
  puzSeen.add(p.id);
  loadRunPuzzle(p);
  runTopUp();
  return true;
}

// ----- the run itself -----
function runStop(){   // leave the run screens completely
  if (run){ clearInterval(run.tick); clearTimeout(run.cd); clearTimeout(run.wait); }
  run = null; runSeq++;
  battleLeave();
}
function runIdle(){
  runStop();
  run = {id:++runSeq, state:'idle', kind:puzKind};
  puz = null; gen++; busy = false; result = null; ck = null; premoves = []; clearMarks();
  cur = initial(); log = []; keys = [posKey(cur)]; lastMove = null; sel = null; legalMoves = []; flipped = false;
  const cfg = runCfgSaved[puzKind] || {};
  runMinsEl.value = String(runMinsFor(puzKind, cfg.mins, RUN_KINDS[puzKind].mins));
  $('runMate').value = String(cfg.mate === 2 || cfg.mate === 3 ? cfg.mate : 1);
  runStrikesEl.value = String(cfg.strikes === 1 ? 1 : 3);
  update();
}
function puzEnter(){
  runStop();
  if (puzKind === 'classic') nextPuzzle(); else runIdle();
}
function runButton(){   // the big button under the board
  if (puzKind === 'classic') return nextPuzzle();
  if (!run) return runIdle();
  if (run.state === 'live' || run.state === 'count' || run.state === 'prep'){
    return confirmDialog({title:'End this run?', text:xOn(run) ? XRUNS[run.kind].quit : 'Your score so far will be kept.', ok:'End run', cancel:'Keep going', danger:true})
      .then(ok => { if (ok && runBusyState()) runEnd('quit'); });
  }
  if (puzKind === 'battle') return battleStart();
  return runStart();
}
async function runStart(list, cfg, hold){
  if (runBusyState()) return;
  const c = cfg || runCfg();
  runCfgSaved[c.kind] = {mins:c.mins, strikes:c.strikes, mate:c.mate}; lsSet(RUN_CFG_KEY, runCfgSaved);
  const keepBattle = run && run.battle;
  clearInterval(run && run.tick);
  run = {id:++runSeq, state:'prep', kind:c.kind, mate:c.mate || 1, dur:xIs(c.kind) ? XRUNS[c.kind].dur() : runEndless(c) ? Infinity : c.mins * 60000, mins:c.mins, max:c.strikes, score:0, strikes:0, miss:0, solved:0, i:0, list:list || null, tick:0, cd:0, wait:0, battle:keepBattle || !!list};
  puz = null; update();
  const my = run.id;
  if (!run.list) await puzLocalReady();
  if (!run || run.id !== my) return;
  if (!run.list) await (xOn(run) && XRUNS[run.kind].prepare || runPrepare)(xOn(run) && XRUNS[run.kind].prepare ? run : my);
  if (!run || run.id !== my) return;
  if (!runLoadNext()){ run.state = 'idle'; toast('Could not load puzzles right now.', {ms:4000}); update(); return; }
  if (hold){ run.state = 'count'; run.n = 3; run.holdCount = true; update(); return; }
  runCountdown();
}
function runCountdown(){
  if (!run) return;
  run.state = 'count'; run.n = 3;
  const my = run.id;
  const step = () => {
    if (!run || run.id !== my || run.state !== 'count') return;
    if (run.n === 0) return runGo();
    update(); Snd.tick();
    run.n--; run.cd = setTimeout(step, 750);
  };
  step();
}
function runGo(){
  run.state = 'live'; run.t0 = performance.now(); run.last = run.t0; Snd.go();
  if (puz) puz.busy = false;
  run.tick = setInterval(runTick, 100);
  update(); runTick();
  if (!xOn(run) || run.kind === 'surv') window.blProgress?.runGo(run);   // the kinds with a leaderboard
}
function runTick(){
  if (!run || run.state !== 'live') return;
  const left = run.dur - (performance.now() - run.t0);
  if (left <= 0) return runEnd('time');
  runHud(left);
}
function runTry(m){
  if (!puz || puz.done || puz.busy || !runLive()) return;
  let ok = uci(m) === puz.p.moves[puz.idx];
  if (!ok){
    const ns = makeMove(cur, m);
    if (inCheck(ns) && !genLegal(ns).length) ok = true;   // any checkmate solves it
  }
  if (!ok) ok = runOtherMate(m);   // so does any other move that still forces mate in time
  if (!ok){ puz.wrong = [{i:puz.idx, u:uci(m)}]; return runStrike(); }
  puz.busy = true;
  doMove(m, false, true); puz.idx++;
  if (!legalMoves.length || puz.idx >= puz.p.moves.length) return runSolved();
  const my = gen;
  setTimeout(() => {
    if (my !== gen || !runLive()) return;
    playPuz(puz.idx); puz.idx++; puz.busy = false; update();
  }, 200);
}
function runSolved(){
  run.score++; run.solved++; run.last = performance.now(); run.flash = 'good'; Snd.good();
  xSolved(); puzLog(puz.p, true);
  puz.done = true; puz.busy = true; puz.cls = '';
  battleScore(); update();
  const my = gen, id = run.id;
  setTimeout(() => {
    if (my !== gen || !run || run.id !== id || !runLive()) return;
    if (!runLoadNext()) runEnd('done');
  }, 220);
}
function runStrike(){
  run.strikes++; run.miss++; run.flash = 'bad'; Snd.bad();
  xMissed();
  puz.busy = true; puz.cls = 'warn'; sel = null;
  battleScore(); update();
  const out = !xOn(run) && run.strikes >= run.max, my = gen, id = run.id, hold = xOn(run) && XRUNS[run.kind].hold || 800;
  setTimeout(() => {   // show the move that was needed, then go on
    if (my !== gen || !run || run.id !== id || !runLive()) return;
    playPuz(puz.idx);
    update();
    setTimeout(() => {
      if (!run || run.id !== id || !runLive()) return;
      if (out) return runEnd('strikes');
      if (!runLoadNext()) runEnd('done');
    }, hold);
  }, 150);
}
function runSkip(){ if (runLive() && puz && !puz.busy && !puz.done) runStrike(); }
function runEnd(reason){
  if (!run || run.state === 'over' || run.state === 'idle') return;
  clearInterval(run.tick); clearTimeout(run.cd);
  run.state = 'over'; run.reason = reason; run.endAt = performance.now(); run.total = run.t0 ? run.endAt - run.t0 : 0;
  gen++;
  if (puz) puz.busy = true;
  const key = runKey(runBoard(run.kind, run.mins, run.mate), run.mins, run.max), prev = runBestMap[key] || 0;
  run.prevBest = prev;
  if (xOn(run) && XRUNS[run.kind].own) XRUNS[run.kind].ended?.(run);   // keeps its own record
  else if (run.score > prev && run.score > 0){ runBestMap[key] = run.score; lsSet(RUN_BEST_KEY, runBestMap); run.newBest = true; }
  if (!run.battle){ if (run.newBest){ Snd.win(); Confetti.fire(1); } else if (reason !== 'quit') Snd.draw(); }
  if (run.battle) battleEnded();
  update();
  window.blProgress?.runEnd(run);
}

// ----- the panel: timer, score, strikes, results -----
const runUI = {};
function runUiInit(){
  for (const id of ['runCfg', 'runHud', 'runTime', 'runBarFill', 'runStrikeBox', 'runScore', 'runOppBox', 'runOpp', 'runOppLbl', 'runRes', 'battleBox', 'runBest', 'runBlurb', 'skipBtn'])
    runUI[id] = $(id);
}
function strikesText(n, max){ return '\u2715'.repeat(Math.min(n, max)) + '\u00B7'.repeat(Math.max(0, max - n)); }
function runHud(left){
  if (!run) return;
  if (left == null) left = run.state === 'live' ? run.dur - (performance.now() - run.t0) : run.dur;   // redraws between ticks must use the real time left
  runUI.runTime.textContent = runClockText(left);
  runUI.runBarFill.parentNode.hidden = left === Infinity;
  runUI.runBarFill.style.width = Math.max(0, Math.min(100, left / run.dur * 100)) + '%';
  runUI.runScore.textContent = String(run.score);
  const box = runUI.runStrikeBox, sk = run.strikes + '/' + run.max;
  if (box.dataset.s !== sk){
    box.dataset.s = sk; box.textContent = '';
    for (let i = 0; i < run.max; i++){
      const s = document.createElement('span'); s.className = i < run.strikes ? 'on' : ''; s.textContent = '\u2715'; box.appendChild(s);
    }
    box.setAttribute('aria-label', run.strikes + ' of ' + run.max + ' strikes');
  }
  xHud(left);
  if (run.battle){ runUI.runOppBox.hidden = false; runUI.runOpp.textContent = String(battle.opp.score); runUI.runOppLbl.textContent = cleanName(battle.oppName) || 'Opponent'; }
  const txt = runStatus(left);
  if (statusEl.textContent !== txt) statusEl.textContent = txt;
  $('drawerStatus').textContent = txt;
}
function runStatus(left){
  if (!run) return '';
  const K = RUN_KINDS[run.kind];
  if (run.state === 'idle' && xOn(run)) return xIdleText();
  if (run.state === 'idle') return run.kind === 'battle' ? battleIdleText() : K.name + '. Press Start when you are ready.';
  if (run.state === 'prep') return 'Getting puzzles ready\u2026';
  if (run.state === 'count') return run.n > 0 ? 'Get ready\u2026 ' + run.n : 'Go!';
  if (run.state === 'live'){
    const l = left != null ? left : run.dur - (performance.now() - run.t0);
    if (xOn(run)) return xStatus(l);
    return runClockText(l) + ' \u00B7 Score ' + run.score + (run.strikes ? ' \u00B7 ' + '\u2715'.repeat(run.strikes) : '') + (run.battle ? ' \u00B7 Opponent ' + battle.opp.score : '');
  }
  if (xOn(run)) return xOverText();
  const why = run.reason === 'time' ? 'Time is up!' : run.reason === 'strikes' ? 'Out of strikes.' : run.reason === 'done' ? 'You cleared every puzzle!' : 'Run ended.';
  if (run.battle) return run.result ? run.result.title : why + ' Waiting for your opponent\u2026';
  return why + ' Score ' + run.score + '.';
}
function runRender(){   // everything that depends on state, called from update()
  if (mode !== 'puz' || puzKind === 'classic' || !runUI.runCfg) return;
  const st = run ? run.state : 'idle';
  const battleKind = puzKind === 'battle';
  const isGuest = battleKind && battle.role === 'guest';
  runUI.runCfg.hidden = !(st === 'idle' || st === 'over');
  runMinsEl.disabled = runStrikesEl.disabled = isGuest;
  runUI.runHud.hidden = !(st === 'count' || st === 'live');
  runUI.battleBox.hidden = !(battleKind && (st === 'idle' || st === 'over'));
  runUI.runOppBox.hidden = !(run && run.battle && st !== 'idle');
  runUI.runBlurb.textContent = runBlurbText(runCfg(), RUN_KINDS[puzKind]);
  runUI.runBlurb.hidden = st !== 'idle';
  runUI.skipBtn.disabled = !(st === 'live' && puz && !puz.busy);
  runUI.skipBtn.textContent = 'Skip (counts as a strike)';
  if (st === 'live') runHud(); else if (st === 'count') runHud(run.dur);
  // button under the board
  let label = 'Start run', off = false;
  if (battleKind) { label = 'Start battle'; off = battle.role !== 'host' || !battle.ready; }
  if (st === 'prep' || st === 'count' || st === 'live'){ label = 'End run'; off = false; }
  else if (st === 'over'){ label = battleKind ? 'Rematch' : 'Play again'; off = battleKind && battle.role !== 'host'; }
  newBtn.textContent = label; newBtn.disabled = off;
  // results
  const res = runUI.runRes;
  res.hidden = st !== 'over';
  if (st === 'over') runRenderResult(res);
  const cfg = runCfg(), b = runBestMap[runKey(runBoard(puzKind, cfg.mins, cfg.mate), cfg.mins, cfg.strikes)] || 0;
  runUI.runBest.textContent = b ? 'Your best for ' + runCfgText(cfg) + ', ' + (cfg.strikes === 1 ? 'sudden death' : '3 strikes') + ': ' + b : '';
  xRender(st);
}
function runRenderResult(res){
  res.textContent = '';
  const add = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; res.appendChild(e); return e; };
  if (xOn(run)) return void xResult(add, res);
  const title = run.battle ? (run.result ? run.result.title : 'Waiting for your opponent\u2026')
    : run.reason === 'time' ? 'Time is up!' : run.reason === 'strikes' ? 'Out of strikes' : run.reason === 'done' ? 'Every puzzle cleared!' : 'Run ended';
  add('div', 'rrTitle', title);
  add('div', 'rrScore', String(run.score));
  add('div', 'rrLbl', run.score === 1 ? 'puzzle solved' : 'puzzles solved');
  if (run.battle && run.result) add('div', 'rrLine', (cleanName(battle.oppName) || 'Opponent') + ': ' + run.result.opp + (run.result.oppStrikes != null ? ' (' + run.result.oppStrikes + ' strike' + (run.result.oppStrikes === 1 ? '' : 's') + ')' : ''));
  const tries = run.score + run.miss;
  add('div', 'rrLine', 'Mistakes: ' + run.miss + (tries ? ' \u00B7 Accuracy ' + Math.round(run.score / tries * 100) + '%' : ''));
  if (run.battle && run.rateText) add('div', 'rrLine rrRate', run.rateText);
  if (run.newBest) add('div', 'rrGood', 'New personal best!');
  else if (run.prevBest) add('div', 'rrLine', 'Your best: ' + run.prevBest);
  xResult(add, res);
}

