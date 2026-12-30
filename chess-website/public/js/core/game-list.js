// ===== layout, popups, game history and saved games =====
const panelEl = $('panel'), drawerBtn = $('drawerBtn'), goDlg = $('goDlg'), histDlg = $('histDlg');
const GAMES_KEY = 'chessfile.games', KEEP_GAMES = 300, SAVE_GAME = 'chessfile.save';
let lastUI = {side:'w'}, offerOut = null, incoming = null;

// ----- focus mode, full screen, mobile drawer -----
function setFocus(on){
  focusOn = on;
  document.documentElement.classList.toggle('focus', on);
  syncLayout(); closeDrawer();
  if (on) toast('Focus mode. Press Z or Esc to bring everything back.', {ms:2600});
}
function toggleFullscreen(){
  const d = document;
  if (!d.fullscreenEnabled){ toast('Full screen is not available in this browser.'); return; }
  if (d.fullscreenElement) d.exitFullscreen();
  else d.documentElement.requestFullscreen().catch(() => toast('The browser blocked full screen.'));
}
function setDrawer(open){
  panelEl.classList.toggle('open', open);
  drawerBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
function closeDrawer(){ if (panelEl.classList.contains('open')) setDrawer(false); }
function flipBoard(){ flipped = !flipped; render(); if (mode === 'ana' && AN) renderEngine(); }
const anyModalOpen = () => [settingsEl, impDlg, promoEl, cfmDlg, goDlg, histDlg].some(d => !d.hidden);
drawerBtn.onclick = () => setDrawer(!panelEl.classList.contains('open'));
$('focusBtn').onclick = () => setFocus(!focusOn);
$('focusBtn2').onclick = () => { closeSettings(); setFocus(true); };
$('focusExit').onclick = () => setFocus(false);
$('fsBtn').hidden = !document.fullscreenEnabled;
$('fsBtn').onclick = toggleFullscreen;
window.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape'){
    if (cfmAbort){ cfmAbort(); return; }
    if (premoves.length && !anyModalOpen()){ premoves = []; sel = null; render(); return; }
    if (!goDlg.hidden){ goDlg.hidden = true; return; }
    if (!histDlg.hidden){ histDlg.hidden = true; return; }
    if (focusOn && !anyModalOpen()) setFocus(false);
    return;
  }
  const t = e.target;
  if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
  if (anyModalOpen()) return;
  if (e.key === 'z' || e.key === 'Z') setFocus(!focusOn);
  else if (e.key === 'f' || e.key === 'F') flipBoard();
});

// ----- guards: ask before throwing a game away -----
const inProgress = () => alt.on ? (!alt.st.over && (alt.net ? alt.live : alt.notes.length >= 2)) : ((mode === 'puz' && runBusyState()) || (!over && ((mode === 'cpu' || mode === 'two') ? log.length >= 2 : (mode === 'net' && netReady) || mode === 'li')));
function guard(proceed, revert, text){
  if (window.blLock.on()){ window.blLock.say(); return revert && revert(); }   // a Lichess game is going: there is no leaving it, only resigning
  if (!inProgress()) return proceed();
  confirmDialog({title:'Leave this game?', text:text || 'The game in progress will be lost.', ok:'Leave', cancel:'Keep playing', danger:true})
    .then(ok => ok ? proceed() : (revert && revert()));
}

// ----- names, PGN and history -----
const levelName = () => ['Casual', 'Club', 'Strong', 'Master', 'Maximum', 'Custom (' + bot.custom + ')', 'Adaptive (~' + bot.adaptive.elo + ')'][+levelSel.value] || 'Club';
const tcLabel = t => !t.min ? 'Unlimited' : `${t.min} min${t.inc ? ' + ' + t.inc + ' s' : ''}`;
function playerNames(){
  if (replaying && replaying.seq === gameSeq) return replaying.names;
  if (mode === 'cpu') return human === 'w' ? ['You', cpuName()] : [cpuName(), 'You'];
  if (mode === 'net'){
    const me = acctName() || 'You', op = (net && cleanName(net.oppName)) || 'Opponent';
    return human === 'w' ? [me, op] : [op, me];
  }
  if (mode === 'li') return [window.blLichess.nameOf('w', true), window.blLichess.nameOf('b', true)];
  return ['White', 'Black'];
}
const pgnDay = (t = Date.now()) => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate()); };   // the player's own day, not the one in London
function pgnString(meta, tokens, res){
  const d = pgnDay();
  const hdr = [['Event', 'Casual game'], ['Site', 'Blunderland'], ['Date', d], ['White', meta.white], ['Black', meta.black], ['Result', res]];
  if (meta.eco) hdr.push(['ECO', meta.eco]);
  if (meta.opening) hdr.push(['Opening', meta.opening]);
  if (meta.how) hdr.push(['Termination', meta.how]);
  if (VAR !== 'std') hdr.push(['Variant', VARS[VAR]]);
  if (meta.fen) hdr.push(['SetUp', '1'], ['FEN', meta.fen]);
  else if (VAR !== 'std' && log.length) hdr.push(['SetUp', '1'], ['FEN', toFen(log[0].prev)]);
  let out = hdr.map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`).join('\n') + '\n\n';
  let line = '';
  for (const t of tokens.concat([res])){
    if ((line + ' ' + t).trim().length > 80){ out += line + '\n'; line = t; } else line = (line + ' ' + t).trim();
  }
  return out + line + '\n';
}
// seconds left for the player who just moved, after each move. null = not known (moves from before the page was reloaded)
function moveClocks(){
  if (!ck) return null;
  const round = ms => Math.max(0, Math.round(ms / 100) / 10);
  return log.map((e, i) => { const n = log[i + 1], c = e.prev.turn; return n ? (n.past || !n.ck ? null : round(n.ck[c])) : round(ckRemain(c)); });
}
const clkTag = s => { const t = Math.round(s * 10), p = n => String(n).padStart(2, '0'); return `{[%clk ${Math.floor(t / 36000)}:${p(Math.floor(t / 600) % 60)}:${p(Math.floor(t / 10) % 60)}.${t % 10}]}`; };
// how a standard game ended, in the words of the Termination line of a PGN
function howEnded(){
  const t = termInfo(cur), s = result || (over ? statusEl.textContent : '');
  if (t) return t.win === 100 || t.win === 0 ? 'checkmate' : 'stalemate';
  return (/cannot checkmate/.test(s) ? 'timevsinsufficient' : /ran out of time/.test(s) ? 'time' : /resigned/.test(s) ? 'resignation' : /agreement/i.test(s) ? 'agreed'
    : /repe/i.test(s) ? 'repetition' : /50|fifty/i.test(s) ? '50move' : /enough pieces/.test(s) ? 'insufficient' : '');
}
function logPGN(names, res, full){   // full: with the clock times and how it ended, for the statistics
  const clk = full && moveClocks(), toks = [], G = window.__ghost && window.__ghost.tail();
  (G ? G.log : log).forEach((e, i) => {
    if (e.prev.turn === 'w') toks.push(e.prev.full + '.'); else if (i === 0) toks.push(e.prev.full + '...');
    toks.push(e.san);
    if (clk && !G && clk[i] != null) toks.push(clkTag(clk[i]));
  });
  const op = openingNow();
  return pgnString({white:names[0], black:names[1], fen:G ? G.fen : customStart || '', eco:op ? op.eco : '', opening:op ? op.name : '', how:full && howEnded()}, toks, res);
}
// ----- online games: each player reports the finished game; the server counts it once both agree -----
const REPORTS_KEY = 'chessfile.reports';   // not synced: finished games waiting to be sent from this browser
const acctName = () => { try { return (window.__acct && window.__acct.name()) || ''; } catch (e) { return ''; } };
const cleanName = v => /^[A-Za-z0-9_]{3,20}$/.test(String(v || '')) ? String(v) : '';
const oppN = battleGame => cleanName(battleGame ? battle.oppName : net && net.oppName) || 'Your opponent';
function classOfTC(t){   // same classes as the server uses
  if (!t || !t.min) return 'untimed';
  const x = t.min * 60 + t.inc * 40;
  return x < 180 ? 'bullet' : x < 480 ? 'blitz' : x < 1500 ? 'rapid' : 'classical';
}
// the ratings of both players, shown next to their names (the opponent's only if you are friends)
async function loadNetRatings(){
  if (!net || !window.__acct || !acctName()) return;
  const gid = net.gid, opp = cleanName(net.oppName);
  try {
    const rt = {me:(await window.__acct.api('/api/games?limit=1')).ratings || {}, opp:null};
    if (opp){ try { rt.opp = (await window.__acct.api('/api/profile/' + encodeURIComponent(opp))).ratings || {}; } catch (e) {} }
    if (!net || net.gid !== gid) return;
    net.rt = rt;
    if (mode === 'net') renderClocks();
  } catch (e) {}
}
// after a game: wait for both reports, then show the rating change through set(text, change)
async function trackRating(gid, current, set){
  set('Updating your rating\u2026', 0);
  for (let i = 0; i < 10; i++){
    await new Promise(r => setTimeout(r, i ? 2500 : 900));
    if (!current()) return;
    try {
      const g = ((await window.__acct.api('/api/games?limit=5')).games || []).find(x => x.gid === gid);
      if (g && g.status === 'disputed'){ set('The two results did not match, so this game was not rated.', 0); return; }
      if (g && g.status === 'final'){
        if (g.rated && g.before != null && g.after != null){
          const d = g.after - g.before;
          set((OL_NAMES[g.cls] || 'Rating') + ' rating: ' + g.before + ' \u2192 ' + g.after + ' (' + (d > 0 ? '+' : '') + d + ')', d);
          if (current() && g.kind === 'chess') loadNetRatings();
        } else set(OL_CASUAL[g.cls] ? 'Not rated: that was never going to be a fair fight.' : g.cls === 'untimed' ? 'Untimed games are not rated.' : g.kind === 'chess' && g.plies < 4 ? 'Too short to be rated.' : 'This game was not rated.', 0);
        return;
      }
    } catch (e) {}
  }
  if (current()) set('Your rating updates once your opponent\u2019s result arrives. It will show in Stats and history.', 0);
}
function setGoRate(gid, text, change){
  if (!net || net.gid !== gid) return;
  const el = $('goRate'); el.textContent = text; el.hidden = !text;
  el.className = 'goRate' + (change > 0 ? ' up' : change < 0 ? ' down' : '');
  if (alt.on && text){ setInfo(text); if (change) toast(text, {ms:6000}); }   // these games have no result window
}
// 4-player: everyone reports the final standings, and the server compares them
async function reportFour(){
  const gid = net && net.gid, st = alt.st;
  if (!gid || !acctName() || !window.__acct) return;
  const body = {four:true, gid, seat:alt.human, places:fpPlaces(st), plies:st.ply}, current = () => !!net && net.gid === gid;
  const did = 'You finished ' + placeName(body.places[alt.human]) + '. ';
  queueReport({gid, body});
  setGoRate(gid, did + 'Updating your rating\u2026', 0);
  for (let i = 0; i < 25; i++){
    try {
      const r = await window.__acct.api('/api/games/four/report', 'POST', body);
      if (r.status !== 'pending'){
        lsSet(REPORTS_KEY, lsGet(REPORTS_KEY, []).filter(x => x.gid !== gid));
        const d = r.after - r.before;
        setGoRate(gid, did + (r.rated ? OL_NAMES.v_fourp + ' rating: ' + r.before + ' \u2192 ' + r.after + ' (' + (d > 0 ? '+' : '') + d + ')'
          : r.status === 'disputed' ? 'The reported results did not match, so this game was not rated.'
          : 'Not rated: that takes at least two signed-in players and two full rounds.'), r.rated ? d : 0);
        return;
      }
    } catch (e) { if (e.status && e.status < 500) return; }
    await sleepMs(2500);
    if (!current()) return;   // the report stays queued
  }
  setGoRate(gid, did + 'Your rating updates once the other players\u2019 results arrive.', 0);
}
function queueReport(r){
  const q = lsGet(REPORTS_KEY, []).filter(x => Date.now() - x.t < 3 * 864e5 && x.gid !== r.gid);
  q.push({t:Date.now(), gid:r.gid, body:r.body});
  lsSet(REPORTS_KEY, q.slice(-30));
}
let flushingReports = false;
async function flushReports(){
  if (flushingReports || !acctName() || !window.__acct) return;
  flushingReports = true;
  try {
    for (const r of lsGet(REPORTS_KEY, [])){
      let done = true;
      try {
        const a = await window.__acct.api(r.body.four ? '/api/games/four/report' : '/api/games/report', 'POST', r.body);
        if (r.body.four && a.status === 'pending') continue;   // ask again later: a player who left never reports
      }
      catch (e) { done = !!e.status && e.status !== 401 && e.status < 500; if (!done) break; }   // keep it for later when offline or signed out
      lsSet(REPORTS_KEY, lsGet(REPORTS_KEY, []).filter(x => x.gid !== r.gid));
    }
  } finally { flushingReports = false; }
}
function reportOnline(res, plies, pgn){
  if (mode !== 'net' || !net || !net.gid || res === '*') return;
  if (net.casual) return setGoRate(net.gid, 'Casual game, so no rating was hurt.', 0);
  const variant = netVariant();
  const opp = cleanName(net.oppName), me = acctName();
  if (!opp || !me || opp.toLowerCase() === me.toLowerCase()) return;   // both players need to be signed in
  queueReport({gid:net.gid, body:{gid:net.gid, kind:'chess', color:human, result:res, opp, tc:{min:tc.min, inc:tc.inc}, plies, pgn:VAR !== 'std' || alt.on ? '' : pgn, variant}});
  flushReports();
  const gid = net.gid;
  trackRating(gid, () => !!net && net.gid === gid, (t, c) => setGoRate(gid, t, c));
}
setTimeout(flushReports, 4000); setInterval(flushReports, 30000);   // a 4-player result can stay open until a player who left has been gone long enough
function recordGame(){
  window.blProgress?.gameOver(mode, human, log, resultTag(), VAR === 'std' && !alt.on && !customStart);
  if (log.length >= 2 && VAR !== 'std' && !alt.on) reportOnline(resultTag(), log.length, '');
  if (log.length < 2) return;
  const names = playerNames(), res = resultTag();
  const rec = {
    mode,
    you:(mode === 'cpu' || mode === 'net') ? human : null, white:names[0], black:names[1], result:res, plies:log.length,
    tc:{min:tc.min, inc:tc.inc},
    opp: mode === 'cpu' ? (cpuName() === 'Computer' ? 'Computer (' + levelName() + ')' : cpuName()) : mode === 'net' ? ((net && cleanName(net.oppName)) || 'Online friend') : 'Two players',
    pgn:logPGN(names, res)
  };
  if (window.__ghost && window.__ghost.touched()) rec.hx = 1;   // earned nothing, and must not later either (js/progress.js)
  if (VAR !== 'std') return keepGame(Object.assign(rec, {v:VAR, vr:vPack(), end:statusEl.textContent,
    moves:window.__ghost && window.__ghost.touched() ? null : log.map(e => uci(e.move))}));   // a haunted board can't be played through again
  Object.assign(rec, {how:howEnded() || undefined, clk:moveClocks() || undefined});
  keepGame(rec);
  reportOnline(res, log.length, logPGN(names, res, true));
}
function keepGame(rec){   // the history on this device, synced with the account
  Object.assign(rec, {id:Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t:Date.now()});
  const all = [rec, ...lsGet(GAMES_KEY, [])].slice(0, KEEP_GAMES);
  while (all.length > 1 && JSON.stringify(all).length > 6e5) all.splice(-10);   // very long games: the account can't hold more
  lsSet(GAMES_KEY, all);
}
function onGameEnd(){
  goDone = true;
  if (mode === 'li'){ endFx(); window.blLichess.ended(); return; }   // no Blunderland rating, no XP
  lsDel(NETSAVE);
  const seq = gameSeq;
  recordGame();
  lsDel(SAVE_GAME);
  endFx(); botAfterGame();
  const card = () => {   // after the checkmate effect, not on top of it
    if (seq !== gameSeq || !over) return;
    blFx.left() ? setTimeout(card, 60) : showGameOver();
  };
  if (S.goCard) setTimeout(card, 500);
}
function showGameOver(){
  const res = resultTag(), you = (mode === 'cpu' || mode === 'net') ? human : null;
  let title;
  if (res === '1/2-1/2') title = 'Draw';
  else if (res === '*') title = 'Game over';
  else if (you) title = ((res === '1-0') === (you === 'w')) ? 'You won' : 'You lost';
  else title = res === '1-0' ? 'White wins' : 'Black wins';
  $('goTitle').textContent = title;
  $('goText').textContent = statusEl.textContent;
  $('goNew').hidden = mode === 'net';
  if (mode !== 'net') $('goRate').hidden = true;
  goDlg.hidden = false;
  $('goRematch').focus();
}
$('goRematch').onclick = () => {
  goDlg.hidden = true;
  if (mode === 'net') rematch();
  else { if (mode === 'cpu'){ human = human === 'w' ? 'b' : 'w'; sideSel.value = human; } pendingStart = customStart; newGame(); }
};
$('goAnalyze').onclick = () => { goDlg.hidden = true; analyzeCurrentGame(); };
$('goNew').onclick = () => { goDlg.hidden = true; newGame(); };
$('goClose').onclick = () => { goDlg.hidden = true; };
goDlg.addEventListener('click', e => { if (e.target === goDlg) goDlg.hidden = true; });

function copyText(text, okMsg){
  const fail = () => toast('Could not copy. Select the text and copy it yourself.');
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => toast(okMsg || 'Copied.'), fail);
  else fail();
}
function analyzeRecord(rec){
  histDlg.hidden = true;
  mode = 'ana'; modeSel.value = 'ana'; document.body.className = 'mode-ana';
  teardownNet(); puz = null; ck = null; newBtn.textContent = 'New game';
  const r = anaLoadText(rec.pgn);
  if (!r.ok || !AN){ toast('Could not open that game.'); return; }
  AN.hero = rec.you || null; flipped = rec.you === 'b';
  const own = rec.own || (rec.id && rec.you ? {t:rec.t, m:rec.mode} : null);
  if (own) AN.own = {...own, id:blReview.idOf(mainline(), AN.hero)};
  const tcRec = rec.tc && rec.tc.min ? rec.tc : null;
  if (rec.clk) blReview.setClocks(rec.clk, tcRec); else if (tcRec && AN.tc && !AN.tc.known) blReview.setClocks(blReview.fromPGN(rec.pgn).left, tcRec);
  update(); startReview();
}
// a variant game from the history, back on the real board, where the look-back buttons and the move list step through it
let replaying = null;
function replayRecord(rec){
  guard(() => {
    histDlg.hidden = true;
    vForce = ALT[rec.v] ? null : rec.vr; $('variant').value = rec.v; modeSel.value = 'two'; setTCUI({min:0, inc:0});
    pendingStart = null; newGame();
    if (alt.on){
      alt.replay = true; altReplayMoves(rec.moves);
      alt.st.over = true; alt.st.msg = rec.end || 'Game over.'; altAfter();
    } else {
      for (const u of rec.moves){ const m = legalMoves.find(x => uci(x) === u); if (!m) break; pushMove(m); }
      replaying = {seq:gameSeq, names:[rec.white, rec.black]};
      goDone = true; result = rec.end || 'Game over.'; flipped = rec.you === 'b'; animMove = null; gen++;
    }
    update();
    window.blShow?.(false); dispatchEvent(new Event('blreplay'));
  });
}
function renderHist(){
  const g = lsGet(GAMES_KEY, []);
  const list = $('histList'); list.innerHTML = '';
  if (!g.length){
    const e = document.createElement('div'); e.className = 'histEmpty';
    e.textContent = 'Finished games show up here so you can review them later.';
    list.appendChild(e); return;
  }
  for (const r of g){
    const row = document.createElement('div'); row.className = 'histRow';
    const left = document.createElement('div');
    const four = r.v === 'fourp', vName = r.v && (VARS[r.v] || ALT[r.v]);
    const t1 = document.createElement('div'); t1.textContent = four ? r.opp : `${r.white} vs ${r.black}`;
    const t2 = document.createElement('div'); t2.className = 'meta';
    t2.textContent = `${new Date(r.t).toLocaleDateString()} \u00B7 ${vName ? vName + ' \u00B7 ' : ''}${four ? '' : r.opp + ' \u00B7 '}${ALT[r.v] ? '' : tcLabel(r.tc || {min:0, inc:0}) + ' \u00B7 '}${four ? Math.ceil(r.plies / 4) + ' rounds' : Math.ceil(r.plies / 2) + ' moves'}`;
    left.append(t1, t2);
    const res = document.createElement('div'); res.className = 'res';
    if (four) res.textContent = r.place ? ['', '1st', '2nd', '3rd', '4th'][r.place] : 'Finished';
    else if (r.you && r.result !== '*'){
      const won = r.result !== '1/2-1/2' && (r.result === '1-0') === (r.you === 'w');
      res.textContent = r.result === '1/2-1/2' ? 'Draw' : won ? 'Won' : 'Lost';
      res.classList.add(r.result === '1/2-1/2' ? 'd' : won ? 'w' : 'l');
    } else res.textContent = r.result === '*' ? 'Unfinished' : r.result;
    const ra = document.createElement('div'); ra.className = 'ra';
    for (const [lab, act] of [...(!r.v ? [['Analyze', 'an']] : r.moves ? [['Replay', 'rp']] : []), ...(r.pgn ? [['Copy PGN', 'cp']] : []), ['Delete', 'del']]){
      const b = document.createElement('button'); b.textContent = lab; b.dataset.act = act; b.dataset.id = r.id; ra.appendChild(b);
    }
    row.append(left, res, ra); list.appendChild(row);
  }
}
