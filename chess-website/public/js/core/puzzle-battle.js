// ----- Puzzle Battle: two people, same puzzles, over a direct connection -----
const peerIdB = code => 'chessfile-battle-' + code;
const battle = {peer:null, conn:null, role:null, code:'', ready:false, opp:{score:0, strikes:0, final:null}, info:'', cfgTimer:0};
const battleInfoEl = $('bInfo'), bCode = $('bCode');
function battleSetInfo(t){ battle.info = t || ''; battleInfoEl.textContent = battle.info; }
function battleIdleText(){
  if (battle.ready) return battle.role === 'host' ? 'Your opponent is here. Press Start battle.' : 'Connected. Waiting for the host to start\u2026';
  if (battle.role === 'host') return battle.info === 'Starting\u2026' ? 'Starting\u2026' : 'Waiting for your friend. Code: ' + battle.code;
  if (battle.role === 'guest') return battle.info || 'Connecting\u2026';
  return battle.info || 'Create a battle, or join a friend with their code.';
}
function battleLeave(){
  Chat.clear();
  clearTimeout(battle.cfgTimer);
  const old = battle.peer, conn = battle.conn;
  battle.peer = battle.conn = null; battle.role = null; battle.ready = false; battle.code = '';
  battle.opp = {score:0, strikes:0, final:null};
  try { conn && conn.close(); } catch (e) {}
  try { old && old.destroy(); } catch (e) {}
  if (battleInfoEl) battleInfoEl.textContent = '';
  battle.info = '';
}
function battleFail(text){
  const code = bCode.value;
  if (run && runBusyState() && run.battle){ clearInterval(run.tick); clearTimeout(run.cd); run = {id:++runSeq, state:'idle', kind:'battle'}; puz = null; gen++; }
  battleLeave(); bCode.value = code; battleSetInfo(text); update();
}
function battleInvite(code){
  battle.info = '';
  const text = location.protocol.startsWith('http') ? location.origin + location.pathname + '#battle=' + code : code;
  battleInfoEl.textContent = '';
  const c = document.createElement('span'); c.className = 'code'; c.textContent = code;
  const b = document.createElement('button'); b.textContent = location.protocol.startsWith('http') ? 'Copy link' : 'Copy code';
  b.onclick = () => (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => { b.textContent = 'Copied'; toast('Invite copied.'); }, () => { b.textContent = 'Select the code'; });
  const p = document.createElement('div'); p.textContent = 'Send this to your friend. They open Puzzles, choose Puzzle Battle, enter the code and press Join.';
  battleInfoEl.append(c, b, p);
}
function battleSend(o){ try { if (battle.conn && battle.conn.open) battle.conn.send(o); } catch (e) {} }
function battleCreate(){
  if (blLazy.wait('peer', () => { if (mode === 'puz' && puzKind === 'battle') battleCreate(); })) return battleSetInfo('Starting\u2026');
  if (!PeerCtor) return battleFail('Online play could not start in this browser.');
  if (runBusyState()) return;
  battleLeave(); runIdle(); 
  const code = makeCode();
  battleSetInfo('Starting\u2026');
  const peer = new PeerCtor(peerIdB(code));
  const mine = battle.peer = peer; battle.role = 'host'; battle.code = code;
  peer.on('open', () => { if (battle.peer !== mine) return; battleInvite(code); update(); });
  peer.on('connection', conn => {
    if (battle.peer !== mine) return;
    if (battle.conn){ conn.on('open', () => { conn.send({t:'full'}); setTimeout(() => conn.close(), 300); }); return; }
    battleAttach(conn);
  });
  peer.on('error', err => {
    if (battle.peer !== mine) return;
    if (err.type === 'unavailable-id') return battleCreate();
    battleFail('Could not reach the matchmaking service. Check your internet connection and try again.');
  });
  peer.on('disconnected', () => { if (battle.peer === mine && !battle.conn) try { peer.reconnect(); } catch (e) {} });
  update();
}
function battleJoin(raw){
  const code = (raw || '').trim().toUpperCase();
  if (code.length < 4){ battleSetInfo('Enter the code your friend gave you.'); return; }
  if (blLazy.wait('peer', () => { if (mode === 'puz' && puzKind === 'battle') battleJoin(raw); })) return battleSetInfo('Connecting\u2026');
  if (!PeerCtor) return battleFail('Online play could not start in this browser.');
  if (runBusyState()) return;
  battleLeave(); runIdle();
  bCode.value = code; battleSetInfo('Connecting\u2026');
  const peer = new PeerCtor();
  const mine = battle.peer = peer; battle.role = 'guest'; battle.code = code;
  peer.on('open', () => { if (battle.peer === mine) battleAttach(peer.connect(peerIdB(code), {reliable:true})); });
  peer.on('error', err => {
    if (battle.peer !== mine) return;
    battleFail(err.type === 'peer-unavailable' ? 'No battle found with that code. Check it and try again.' : 'Could not reach the matchmaking service. Check your internet connection and try again.');
  });
  const timer = setTimeout(() => { if (battle.peer === mine && !battle.ready) battleFail('Could not connect. Check the code and your connection.'); }, 20000);
  mine.__timer = timer;
  update();
}
function battleAttach(conn){
  const peer = battle.peer;
  battle.conn = conn;
  const ready = () => {
    if (battle.peer !== peer) return;
    clearTimeout(peer.__timer);
    battle.ready = true; battle.oppName = '';
    battleSend({t:'who', u:acctName()});
    battleSetInfo(battle.role === 'host' ? 'Connected.' : 'Connected to ' + battle.code + '.');
    if (battle.role === 'host'){ toast(oppN(true) + ' connected.'); battleSendCfg(); }
    update();
  };
  if (conn.open) ready(); else conn.on('open', ready);
  conn.on('data', battleData);
  conn.on('close', () => {
    if (battle.peer !== peer) return;
    battle.ready = false; battle.conn = null;
    toast(oppN(true) + ' left.', {ms:5000});
    if (run && run.battle && runBusyState()){ battle.opp.left = true; }
    else if (run && run.battle && run.state === 'over' && !run.result) battleFinish();
    battleSetInfo('Your opponent left. Create a new battle or join another.');
    update();
  });
  conn.on('error', () => {});
}
function battleSendCfg(){ const c = runCfg(); battleSend({t:'bCfg', mins:c.mins, strikes:c.strikes}); }
function validPuzzle(p){
  if (!p || typeof p.id !== 'string' || p.id.length > 12 || typeof p.fen !== 'string' || p.fen.length > 100 || !Array.isArray(p.moves) || p.moves.length < 2 || p.moves.length > 40) return null;
  if (!p.moves.every(m => typeof m === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))) return null;
  if (p.fen.split('/').length !== 8) return null;
  const q = {id:p.id, fen:p.fen, moves:p.moves.slice(), rating:clampNum(p.rating, 0, 4000), themes:[], remote:true};
  return puzLegal(q) ? q : null;
}
function battleData(d){
  if (!d || typeof d !== 'object') return;
  if (d.t === 'chat'){ Chat.receive(d); return; }
  if (d.t === 'who'){ battle.oppName = cleanName(d.u); return; }
  if (d.t === 'bCfg' && battle.role === 'guest'){
    const mins = clampNum(d.mins, 1, 10), st = +d.strikes === 1 ? 1 : 3;
    runMinsEl.value = String(mins); runStrikesEl.value = String(st); update();
  } else if (d.t === 'bStart' && battle.role === 'guest'){
    if (runBusyState()) return;
    const list = Array.isArray(d.puzzles) ? d.puzzles.slice(0, 120).map(validPuzzle).filter(Boolean) : [];
    if (list.length < 3) return battleFail('The host sent puzzles this browser could not use.');
    battle.gid = /^[A-Za-z0-9.]{6,40}$/.test(String(d.gid || '')) ? String(d.gid) : '';
    battle.opp = {score:0, strikes:0, final:null};
    const mins = clampNum(d.mins, 1, 10), strikes = +d.strikes === 1 ? 1 : 3;
    runMinsEl.value = String(mins); runStrikesEl.value = String(strikes);
    runStart(list, {kind:'battle', mins, strikes}, true).then(() => { if (run && run.battle && run.holdCount) battleSend({t:'bAck'}); });
  } else if (d.t === 'bAck' && battle.role === 'host'){
    if (!run || !run.battle || run.state !== 'count' || !run.awaitAck) return;
    run.awaitAck = false; clearTimeout(run.wait);
    battleSend({t:'bGo'});
    run.n = 3; runCountdownNow();
  } else if (d.t === 'bGo' && battle.role === 'guest'){
    if (run && run.battle && run.state === 'count' && run.holdCount){ run.holdCount = false; run.n = 3; runCountdownNow(); }
  } else if (d.t === 'bScore'){
    battle.opp.score = clampNum(d.score, 0, 999); battle.opp.strikes = clampNum(d.strikes, 0, 5);
    if (run && run.battle) { if (runLive()) runHud(); else update(); }
  } else if (d.t === 'bEnd'){
    battle.opp.score = clampNum(d.score, 0, 999); battle.opp.strikes = clampNum(d.strikes, 0, 5);
    battle.opp.final = {score:battle.opp.score, strikes:battle.opp.strikes, last:clampNum(d.last, 0, 3600000)};
    if (run && run.battle && run.state === 'over') battleFinish();
  } else if (d.t === 'full'){
    battleFail('That battle already has two players.');
  }
}
function runCountdownNow(){   // after the handshake both sides count down together
  clearTimeout(run.cd);
  const my = run.id;
  const step = () => {
    if (!run || run.id !== my || run.state !== 'count') return;
    if (run.n === 0) return runGo();
    update(); Snd.tick(); run.n--; run.cd = setTimeout(step, 750);
  };
  step();
}
async function battleStart(){
  if (battle.role !== 'host' || !battle.ready || runBusyState()) return;
  const cfg = runCfg(); cfg.kind = 'battle';
  runCfgSaved.battle = {mins:cfg.mins, strikes:cfg.strikes}; lsSet(RUN_CFG_KEY, runCfgSaved);
  battle.opp = {score:0, strikes:0, final:null};
  // build one shared, steadily harder list of puzzles
  const K = RUN_KINDS.battle;
  run = {id:++runSeq, state:'prep', kind:'battle', dur:cfg.mins * 60000, mins:cfg.mins, max:cfg.strikes, score:0, strikes:0, miss:0, solved:0, i:0, list:null, tick:0, cd:0, wait:0, battle:true};
  puz = null; update();
  const my = run.id;
  await Promise.all([runPrepare(my), puzLocalReady()]);
  if (!run || run.id !== my) return;
  const list = [];
  for (let i = 0; i < 80; i++){ const p = rushPick(Math.min(2800, K.base + i * K.step)); if (list.some(x => x.id === p.id)) continue; list.push(p); puzSeen.add(p.id); }
  run.list = list;
  battle.gid = (battle.code || 'BTL') + Date.now().toString(36);
  battleSend({t:'bStart', gid:battle.gid, mins:cfg.mins, strikes:cfg.strikes, puzzles:list.map(p => ({id:p.id, fen:p.fen, moves:p.moves, rating:p.rating}))});
  if (!runLoadNext()){ run.state = 'idle'; update(); return; }
  run.state = 'count'; run.n = 3; run.awaitAck = true; update();
  run.wait = setTimeout(() => { if (run && run.id === my && run.awaitAck) battleFail('Your opponent did not respond.'); }, 10000);
}
function battleScore(){ if (run && run.battle) battleSend({t:'bScore', score:run.score, strikes:run.strikes}); }
function battleEnded(){
  battleSend({t:'bEnd', score:run.score, strikes:run.strikes, last:Math.round((run.last || run.t0 || 0) - (run.t0 || 0))});
  clearTimeout(run.wait);
  if (battle.opp.final || !battle.ready || (battle.opp.left)) return battleFinish();
  const remaining = run.t0 ? Math.max(0, run.dur - (run.endAt - run.t0)) : 0;
  run.wait = setTimeout(() => { if (run && run.state === 'over' && !run.result) battleFinish(); }, remaining + 8000);
}
function reportBattle(title){   // only a finished round counts: the opponent must have sent their final score
  if (!battle.gid || !battle.opp.final || battle.opp.left) return;
  const opp = cleanName(battle.oppName), me = acctName();
  if (!opp || !me || opp.toLowerCase() === me.toLowerCase()) return;
  const host = battle.role === 'host', won = /^You win/.test(title), lost = /^You lose/.test(title);
  const result = won ? (host ? '1-0' : '0-1') : lost ? (host ? '0-1' : '1-0') : '1/2-1/2';   // the host counts as White
  queueReport({gid:battle.gid, body:{gid:battle.gid, kind:'battle', color:host ? 'w' : 'b', result, opp}});
  flushReports();
  const gid = battle.gid;
  trackRating(gid, () => battle.gid === gid && !!run, (t, c) => { run.rateText = t; update(); });
}
function battleFinish(){
  if (!run || !run.battle || run.result) return;
  clearTimeout(run.wait);
  const o = battle.opp.final || {score:battle.opp.score, strikes:battle.opp.strikes, last:0};
  const mine = {score:run.score, strikes:run.strikes, last:Math.round((run.last || run.t0 || 0) - (run.t0 || 0))};
  let title;
  if (mine.score !== o.score) title = mine.score > o.score ? 'You win!' : 'You lose';
  else if (mine.strikes !== o.strikes) title = mine.strikes < o.strikes ? 'You win on fewer mistakes!' : 'You lose on mistakes';
  else title = 'A tie!';
  if (!battle.opp.final && battle.opp.left) title += ' (opponent left early)';
  run.result = {title, opp:o.score, oppStrikes:o.strikes};
  reportBattle(title);
  if (/^You win/.test(title)){ Snd.win(); Confetti.fire(1); } else if (/^You lose/.test(title)) Snd.lose(); else Snd.draw();
  update();
}

// ----- wiring -----
function applyKindClasses(){
  const b = document.body;
  b.classList.toggle('lv-custom', mode === 'cpu' && levelSel.value === '5');
  b.classList.toggle('lv-adapt', mode === 'cpu' && levelSel.value === '6');
  if (!(mode === 'puz' && puzKind !== 'classic')) newBtn.disabled = false;
  if (mode === 'puz' && puzKind === 'classic') newBtn.textContent = 'Next puzzle';
  b.classList.toggle('run-active', mode === 'puz' && puzKind !== 'classic' && !!run && (run.state === 'prep' || run.state === 'count' || run.state === 'live'));
  const on = mode === 'puz' && puzKind !== 'classic';
  b.classList.toggle('kind-run', on);
  for (const k of ['rush', 'arm', 'battle', ...Object.keys(XRUNS)]) b.classList.toggle('kind-' + k, mode === 'puz' && puzKind === k);
}
function puzSummary(){
  if (puzKind === 'classic') return diffSel.options[diffSel.selectedIndex].text.replace(/ \(.*\)/, '') + (puzOpen ? ' \u00B7 ' + puzOpen.label : puzTheme() ? ' \u00B7 ' + themeLabel(puzTheme()) : '');
  if (xIs(puzKind)) return XRUNS[puzKind].name;
  const c = runCfg();
  return RUN_KINDS[puzKind].name.replace('Puzzle ', '').replace('Checkmate ', '') + ' \u00B7 ' + runCfgText(c);
}
kindSel.addEventListener('change', () => {
  const next = kindSel.value;
  const go = () => {
    puzKind = next; lsSet(RUN_KIND_KEY, next);
    if (mode === 'puz') puzEnter();
    setTimeout(syncModeUI, 0);
  };
  if (runBusyState() && mode === 'puz'){
    confirmDialog({title:'Leave this run?', text:'Your run in progress will end.', ok:'Leave', cancel:'Keep going', danger:true}).then(ok => { if (ok) go(); else kindSel.value = puzKind; });
  } else go();
});
runMinsEl.addEventListener('change', () => { if (run && (run.state === 'idle' || run.state === 'over')){ runCfgSaved[puzKind] = {mins:+runMinsEl.value, strikes:+runStrikesEl.value, mate:armMate()}; lsSet(RUN_CFG_KEY, runCfgSaved); if (battle.role === 'host') battleSendCfg(); update(); } });
runStrikesEl.addEventListener('change', () => { if (run && (run.state === 'idle' || run.state === 'over')){ runCfgSaved[puzKind] = {mins:+runMinsEl.value, strikes:+runStrikesEl.value, mate:armMate()}; lsSet(RUN_CFG_KEY, runCfgSaved); if (battle.role === 'host') battleSendCfg(); update(); } });
$('runMate').addEventListener('change', () => runMinsEl.dispatchEvent(new Event('change')));   // saved together with the time
$('skipBtn').onclick = runSkip;
$('bCreate').onclick = battleCreate;
$('bJoin').onclick = () => battleJoin(bCode.value);
bCode.addEventListener('keydown', e => { if (e.key === 'Enter') battleJoin(bCode.value); });
runUiInit();
{
  const saved = lsGet(RUN_KIND_KEY, 'classic');
  if (['classic', 'rush', 'arm', 'battle'].includes(saved) || xIs(saved)) puzKind = saved;
  kindSel.value = puzKind;
}

// ----- the adaptive bot also reacts to how the current game is going -----
let adaptOffset = 0, adaptLog = [];
const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function materialAdv(){   // pawns ahead from your side, positive when you are winning material
  const V = {P:1, N:3, B:3, R:5, Q:9};
  let d = 0;
  for (const p of cur.b) if (p && V[p.toUpperCase()]) d += (colorOf(p) === human ? 1 : -1) * V[p.toUpperCase()];
  return d;
}
async function adaptStep(){
  let adv = materialAdv();
  if (SF.ok()){
    try {
      const cp = await Promise.race([SF.evalCp(toFen(cur), 70), new Promise(r => setTimeout(() => r(null), 700))]);
      if (cp != null) adv = -cp / 100;   // the engine's score is from the side to move: the computer
    } catch (e) {}
  }
  adv = clampN(adv, -8, 8);
  adaptOffset = clampN(Math.round(adaptOffset * 0.9 + clampN(adv * 25, -60, 60)), -500, 500);
  adaptLog.push(adaptOffset);
  updateBotUI();
}
const adaptNow = () => clampN(bot.adaptive.elo + adaptOffset, 400, 3000);

