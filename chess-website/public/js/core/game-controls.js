// ----- resume an unfinished game -----
function saveGame(){
  if ((mode !== 'cpu' && mode !== 'two') || over || !log.length) return;
  const G = window.__ghost && window.__ghost.tail();
  lsSet(SAVE_GAME, {mode, human, level:levelSel.value, kind:$('cpuKind').value, who:bot.who, took:!!window.blBots?.took, tc:{min:tc.min, inc:tc.inc}, moves:(G ? G.log : log).map(e => uci(e.move)), start:G ? G.fen : customStart || null, vr: VAR !== 'std' ? vPack() : null,
                    haunted:!!(window.__ghost && window.__ghost.touched()), ck: ck ? {w:ckRemain('w'), b:ckRemain('b')} : null, t:Date.now()});
}
function offerResume(sv){
  const four = sv.alt === 'fourp', name = sv.alt ? ALT[sv.alt] : sv.vr && VARS[sv.vr.v];
  const what = (name ? name + ', ' : '') + (four ? (sv.mode === 'cpu' ? 'you against three computers' : 'all on one screen') : sv.mode === 'cpu' ? `${sv.human === 'w' ? 'White' : 'Black'} against ${sv.kind === 'bot' && window.blCast?.by(sv.who)?.name || 'the computer'}` : 'a two-player game');
  const n = Math.ceil(sv.moves.length / (four ? 4 : 2)), unit = four ? 'round' : 'move';
  confirmDialog({title:'Resume your game?', text:`You have an unfinished game (${what}, ${n} ${unit}${n === 1 ? '' : 's'} in).`, ok:'Resume', cancel:'Discard'})
    .then(ok => { if (ok) resumeGame(sv); else lsDel(SAVE_GAME); });
}
function resumeGame(sv){
  modeSel.value = sv.mode; sideSel.value = sv.human === 'b' ? 'b' : 'w';
  if (sv.level != null) levelSel.value = sv.level;
  if (sv.alt){
    if (!ALT[sv.alt]) return;
    $('variant').value = sv.alt; pendingStart = null; newGame();
    alt.human = sv.human; altReplayMoves(sv.moves); altAfter(); update();
    toast('Game resumed.');
    return;
  }
  if (sv.who) window.blBots?.set(sv.who);
  if (sv.kind && sv.kind !== $('cpuKind').value && $('cpuKind').querySelector(`option[value="${sv.kind}"]`)){ $('cpuKind').value = sv.kind; $('cpuKind').dispatchEvent(new Event('change', {bubbles:true})); }
  setTCUI(sv.tc || {min:0, inc:0});
  pendingStart = typeof sv.start === 'string' && normFen(sv.start) ? normFen(sv.start) : null;
  vForce = sv.vr || null; if (sv.vr) $('variant').value = sv.vr.v;
  newGame();
  if (sv.took && window.blBots) window.blBots.took = true;
  if (sv.haunted && window.__ghost) window.__ghost.mark();
  for (const u of sv.moves){
    const m = legalMoves.find(x => uci(x) === u);
    if (!m) break;
    pushMove(m); log[log.length - 1].past = true;
  }
  gen++; animMove = null; premoves = [];
  if (ck && sv.ck){ ck.w = sv.ck.w; ck.b = sv.ck.b; }
  update();
  if (ck && log.length){ ck.side = cur.turn; ck.t = performance.now(); ck.grace = 0; }
  maybeComputer();
  saveGame();
  toast('Game resumed.');
}

// ----- online extras: draw offers and takeback requests -----
const netGate = () => mode === 'net' && netReady && net && net.conn && net.conn.open && !over && !result;
function incomingClose(sendNo){
  if (!incoming) return;
  incoming.toast.close();
  if (sendNo && net && net.conn && net.conn.open) net.conn.send({t: incoming.type === 'draw' ? 'drawNo' : 'tbNo'});
  incoming = null;
}
let offerTimer = 0;
function offerSent(type){   // one timer for the last offer, so that an old one cannot end a new one
  offerOut = type; clearTimeout(offerTimer);
  offerTimer = setTimeout(() => { if (offerOut === type) offerOut = null; }, 35000);   // the other player's card is gone after 30
}
function offerDraw(){
  if (offerOut && netGate()) toast('Your last question is still waiting for an answer.');
  if (!netGate() || offerOut) return;
  if (log.length < 2){ toast('Play a couple of moves first.'); return; }
  offerSent('draw'); net.conn.send({t:'draw'});
  toast('Draw offered. Waiting for your opponent.');
}
function askTakeback(){
  if (offerOut && netGate()) toast('Your last question is still waiting for an answer.');
  if (!netGate() || offerOut) return;
  if (!log.some(e => e.prev.turn === human)){ toast('You have not moved yet.'); return; }
  offerSent('tb'); net.conn.send({t:'tb', n:log.length});
  toast('Takeback requested.');
}
function undoPlies(k){
  if (log.length < k) return false;
  let snap = null;
  for (let j = 0; j < k; j++){ const e = log.pop(); cur = e.prev; lastMove = e.lastBefore; keys.pop(); snap = e.ck; }
  sel = null; premoves = []; clearMarks(); legalMoves = genLegal(cur);
  if (ck && snap){ ck.w = snap.w; ck.b = snap.b; ck.side = log.length ? cur.turn : null; ck.t = performance.now(); ck.grace = 0; }
  gen++; animMove = null;
  update();
  return true;
}
function applyTakeback(requester){
  if (!undoPlies(cur.turn === requester ? 2 : 1)) toast('Nothing to take back.');
}
function netExtras(d){
  const opp = human === 'w' ? 'b' : 'w';
  if (d.t === 'draw'){
    if (!netGate()) return;
    incomingClose(false);
    incoming = {type:'draw', toast: toast(oppN() + ' offers a draw.', {actions:[
      {label:'Accept', primary:true, fn:() => { incoming = null; if (!netGate()) return; result = 'Draw by agreement.'; net.conn.send({t:'drawAcc'}); update(); }},
      {label:'Decline', fn:() => { incoming = null; if (net && net.conn && net.conn.open) net.conn.send({t:'drawNo'}); }}]})};
  } else if (d.t === 'drawAcc'){
    if (offerOut === 'draw' && netGate()){ offerOut = null; result = 'Draw by agreement.'; update(); }
  } else if (d.t === 'drawNo'){
    if (offerOut === 'draw'){ offerOut = null; toast(oppN() + ' declined the draw.'); }
  } else if (d.t === 'tb'){
    if (!netGate() || d.n !== log.length) return;
    incomingClose(false);
    incoming = {type:'tb', toast: toast(oppN() + ' asks to take back a move.', {actions:[
      {label:'Allow', primary:true, fn:() => { incoming = null; if (!netGate() || d.n !== log.length) return; net.conn.send({t:'tbAcc', n:log.length}); applyTakeback(opp); }},
      {label:'Deny', fn:() => { incoming = null; if (net && net.conn && net.conn.open) net.conn.send({t:'tbNo'}); }}]})};
  } else if (d.t === 'tbAcc'){
    if (offerOut === 'tb' && netGate() && d.n === log.length){ offerOut = null; applyTakeback(human); toast('Takeback accepted.'); }
  } else if (d.t === 'tbNo'){
    if (offerOut === 'tb'){ offerOut = null; toast('Takeback declined.'); }
  }
}
$('drawBtn').onclick = offerDraw;
$('tbBtn').onclick = askTakeback;

// ----- mode tabs and the collapsible setup card -----
const PLAY_MODES = ['cpu', 'two', 'net'];
const oppSel = $('opp'), UI_KEY = 'chessfile.ui';
let lastPlay = 'cpu';
const ui = Object.assign({setupOpen:true}, lsGet(UI_KEY, {}));
function setupSummary(){
  if (mode === 'puz') return puzSummary();
  const parts = [{cpu:'Computer', two:'Two players', net:'Online'}[mode] || ''];
  if (mode === 'cpu') parts.push(window.blBots?.now() ? cpuName() : ($('cpuKind').value === 'sf' || $('variant').value !== 'std' && !customStart ? levelSel : $('cpuKind')).selectedOptions[0].text);
  if ($('variant').value !== 'std' && !(customStart && mode !== 'net')) parts.push(VARS[$('variant').value] || ALT[$('variant').value]);
  if (customStart && (mode === 'cpu' || mode === 'two')) parts.push(blDeals.on() ? blDeals.text() : 'Custom position');
  else if (blDeals.on()) parts.push(blDeals.text());
  if (tc.min) parts.push(tcLabel(tc));
  return parts.join(' \u00B7 ');
}
function syncModeUI(){
  applyKindClasses(); runRender(); Chat.sync(); Seg.sync();
  if (PLAY_MODES.includes(mode)) lastPlay = mode;
  const tab = PLAY_MODES.includes(mode) || mode === 'li' ? 'play' : mode;
  document.querySelectorAll('#modeTabs button').forEach(b => { const on = b.dataset.m === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
  if (PLAY_MODES.includes(mode)) oppSel.value = mode;
  $('setupTitle').textContent = mode === 'puz' ? 'Puzzle setup' : 'Game setup';
  $('setupSum').textContent = setupSummary();
  $('setupCard').classList.toggle('closed', !ui.setupOpen);
  $('setupToggle').setAttribute('aria-expanded', ui.setupOpen ? 'true' : 'false');
}
$('modeTabs').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const target = b.dataset.m === 'play' ? (mode === 'li' ? 'li' : lastPlay) : b.dataset.m;
  if (target === mode){ if (target === 'train'){ trPark(); if (trListed(TR.game)){ TR.game = 'find'; TR.rev++; trMenuBoard(); trSetStatus(trGame().name + '. Press Start.'); update(); } } return; }   // Train always leads to the list of drills
  modeSel.value = target; modeSel.dispatchEvent(new Event('change'));
});
oppSel.addEventListener('change', () => { modeSel.value = oppSel.value; modeSel.dispatchEvent(new Event('change')); });
$('setupToggle').onclick = () => { ui.setupOpen = !ui.setupOpen; lsSet(UI_KEY, ui); syncModeUI(); };
for (const el of [levelSel, sideSel, diffSel, tcSel, tcMin, tcInc]) el.addEventListener('change', () => setTimeout(syncModeUI, 0));

// ----- controls -----
newBtn.onclick = () => mode === 'net' ? rematch() : mode === 'puz' ? runButton() : guard(newGame, null, 'Start a new game? The current one will be lost.');
$('hintBtn').onclick = () => puzHint();   // these three are in files that load after this one
$('solveBtn').onclick = () => puzSolve();
diffSel.onchange = () => { puzStats.band = +diffSel.value; savePuz(); if (mode === 'puz' && puzKind === 'classic') nextPuzzle(); };
function tcChanged(){
  if (mode === 'cpu' || mode === 'two') guard(() => { pendingStart = customStart; newGame(); }, () => setTCUI(tc));
  else if (mode === 'net' && net && net.role === 'host' && !netReady){ tc = readTC(); resetBoard(); }
}
tcSel.onchange = () => { tcCustom.hidden = tcSel.value !== 'custom'; tcChanged(); };
tcMin.onchange = tcChanged; tcInc.onchange = tcChanged;
$('undoBtn').onclick = undo;
$('flipBtn').onclick = flipBoard;
$('resignBtn').onclick = () => confirmDialog({title:'Resign this game?', text: mode === 'cpu' ? 'The computer will be awarded the win. It will not gloat. Out loud.' : 'Your opponent will be awarded the win.', ok:'Resign', danger:true}).then(ok => { if (ok) resign(); });
modeSel.onchange = () => guard(newGame, () => { modeSel.value = mode; syncModeUI(); }, mode === 'net' ? 'Leaving will disconnect you from your opponent.' : undefined);
sideSel.onchange = () => { if (mode !== 'net') guard(() => { pendingStart = customStart; newGame(); }, () => { sideSel.value = lastUI.side; Seg.sync(); }); };
$('createBtn').onclick = () => createGame();
$('joinBtn').onclick = () => joinGame(codeIn.value);
codeIn.addEventListener('keydown', e => { if (e.key === 'Enter') joinGame(codeIn.value); });

