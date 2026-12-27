const ALT = {checkers:'Checkers', fourp:'4-Player Chess'};
let alt = {on:false, gen:0};
function altStop(){ alt.on = false; alt.gen++; document.body.classList.remove('alt'); }
function altStart(kind, o = {}){
  alt = {on:true, gen:alt.gen + 1, kind, cpu:!o.net && mode === 'cpu', net:!!o.net, host:!!o.host, live:!!o.live, lobby:!!o.lobby, humans:o.humans || null, seat0:o.seat, hist:[], moves:[], sel:null, path:[], last:[], notes:[], busy:false, waiting:false};
  if (kind === 'checkers') drInit(); else fpInit();
  document.body.classList.add('alt'); tc = {min:0, inc:0};
  resetBoard(); over = false; busy = false;
  altRender(); altMovesUI(); altNext();
}
function altMovesUI(){
  movesEl.innerHTML = '';
  if (!alt.notes.length){ const p = document.createElement('p'); p.className = 'empty'; p.textContent = 'Moves will appear here.'; movesEl.appendChild(p); return; }
  const per = alt.kind === 'checkers' ? 2 : 4;
  for (let i = 0; i < alt.notes.length; i += per){
    const row = document.createElement('div'); row.className = 'row';
    if (per === 4){ row.style.gridTemplateColumns = '1.8em repeat(4,1fr)'; row.style.fontSize = '.8em'; }
    const n = document.createElement('span'); n.className = 'n'; n.textContent = (i / per + 1) + '.'; row.appendChild(n);
    for (let k = 0; k < per; k++){ const sp = document.createElement('span'); sp.className = 'm'; sp.textContent = alt.notes[i + k] || ''; if (per === 4) sp.style.color = FPCOL[k]; row.appendChild(sp); }
    movesEl.appendChild(row);
  }
  movesEl.scrollTop = movesEl.scrollHeight;
}
const altMine = () => { const st = alt.st; if (st.over || alt.waiting) return false; if (alt.net) return alt.live && st.turn === alt.human; return alt.cpu ? st.turn === alt.human : true; };
const altTurnText = () => {
  const st = alt.st, mine = st.turn === alt.human;
  if (alt.kind === 'checkers'){
    const nm = st.turn === 'w' ? 'White' : 'Black';
    return (alt.cpu ? (mine ? 'Your move' : 'Computer to move') : alt.net ? (mine ? 'Your move' : 'Opponent\u2019s move') : nm + ' to move') + '.' + (alt.path.length > 1 ? ' Keep jumping.' : '');
  }
  const n = FPN[st.turn], chk = fpKing(st.b, st.turn) >= 0 && fpAttacked(st.b, fpKing(st.b, st.turn), st.turn) ? ' Check!' : '';
  if ((alt.cpu || alt.net) && !st.alive[alt.human]) return 'You were eliminated. ' + n + ' is playing\u2026';
  const gone = alt.away ? [0, 1, 2, 3].filter(k => alt.away[k] > Date.now() && st.alive[k]) : [];
  if (alt.net && gone.length && !mine){
    const k = gone.includes(st.turn) ? st.turn : gone[0], left = Math.ceil((alt.away[k] - Date.now()) / 1000);
    return `${FPN[k]} disconnected. ${left} second${left === 1 ? '' : 's'} to come back.`;
  }
  if (alt.net) return (mine ? 'Your move (' + n + ').' : (alt.humans && alt.humans[st.turn] ? n + '\u2019s move.' : n + ' (bot) is thinking\u2026')) + chk;
  return (alt.cpu ? (mine ? 'Your move (' + n + ').' : n + ' is thinking\u2026') : n + ' to move.') + chk;
};
function altStatus(){
  const st = alt.st; statusEl.className = st.over ? 'over' : '';
  if (alt.net && !alt.live && !st.over){ statusEl.className = ''; statusEl.textContent = alt.lobby ? (alt.host ? 'Waiting for players. Start whenever you like.' : 'Connected. Waiting for the host to start.') : (netNote || 'Waiting for your friend to join.'); return; }
  statusEl.textContent = st.msg || altTurnText();
}
function altRender(){ if (alt.kind === 'checkers') drRender(); else fpRender(); }
function altAfter(){ if (alt.mute) return; window.blAlt?.(); alt.sel = null; alt.path = []; alt.waiting = false; altStatus(); altKeep(); altRender(); altMovesUI(); $('drawerStatus').textContent = statusEl.textContent; if (alt.net) saveNetGame(); altNext(); }
// a game in progress is saved after every move, and a finished one goes into the history
function altKeep(){
  const st = alt.st, four = alt.kind === 'fourp';
  if (!st.over){
    if (!alt.net && !alt.replay && alt.notes.length) lsSet(SAVE_GAME, {mode, alt:alt.kind, human:alt.human, level:levelSel.value, moves:alt.moves.slice(), t:Date.now()});
    return;
  }
  if (!alt.net && !alt.replay) lsDel(SAVE_GAME);
  if (alt.kept || alt.replay) return;
  alt.kept = true;
  if (alt.notes.length < (four ? 4 : 2)) return;
  const you = alt.cpu || alt.net, opp = alt.net ? (four ? 'Online, 4 players' : (net && cleanName(net.oppName)) || 'Online friend') : alt.cpu ? (four ? 'Three computers' : 'Computer') + ' (' + levelSel.selectedOptions[0].text + ')' : four ? 'Four players' : 'Two players';
  const won = (st.msg.match(/(\w+) wins/) || [])[1], res = four ? '*' : /^draw/i.test(st.msg) ? '1/2-1/2' : /you win/i.test(st.msg) ? (alt.human === 'w' ? '1-0' : '0-1') : won === 'White' ? '1-0' : won === 'Black' ? '0-1' : '*';
  const names = playerNames();
  keepGame({v:alt.kind, mode, you:you && !four ? alt.human : null, white:names[0], black:names[1], result:res, plies:alt.notes.length, tc:{min:0, inc:0}, opp, pgn:'',
    place:!four ? undefined : !you ? 0 : /^You (resigned|were away)/.test(st.msg) ? 4 : fpPlaces(st)[alt.human], seat:four ? alt.human : undefined, end:st.msg, moves:alt.partial ? null : alt.moves.slice()});
}
function altReplayMoves(list){   // play recorded moves without sound or drawing
  alt.gen++; alt.busy = true; alt.mute = true;
  for (const u of list){
    if (/^r[0-3]$/.test(u)){ fpResignSeat(+u[1]); continue; }
    const m = alt.st.moves.find(x => (alt.kind === 'checkers' ? x.path : x).join('-') === u);
    if (!m || alt.st.over) break;
    if (alt.kind === 'checkers') drPlay(m, true); else fpPlay(m, true);
  }
  alt.busy = false; alt.mute = false;
}
function altNext(){
  const st = alt.st, g = alt.gen;
  if (st.over || alt.busy) return;   // busy: a bot is already about to move
  let bot = alt.cpu && st.turn !== alt.human;
  if (alt.net) bot = alt.host && alt.kind === 'fourp' && alt.live && !!alt.humans && !alt.humans[st.turn];
  if (!bot) return;
  alt.busy = true;
  setTimeout(() => {
    if (g !== alt.gen) return;
    alt.busy = false;
    if (alt.kind === 'checkers') drPlay(drBot()); else fpPlay(fpBot());
  }, alt.kind === 'checkers' ? 400 : ((alt.cpu && !alt.st.alive[alt.human]) ? 40 : 280));
}
function altUndo(){
  if (!alt.hist.length) return;
  alt.gen++; alt.busy = false;
  const pop = () => { const h = alt.hist.pop(); alt.st = Object.assign({}, h); alt.last = h._last; alt.notes.length = h._n; alt.moves.length = h._n; };
  pop();
  if (alt.cpu) while (alt.hist.length && alt.st.turn !== alt.human) pop();
  alt.sel = null; alt.path = [];
  altAfter();
}
const altSnap = () => Object.assign({}, alt.st, {alive:alt.st.alive && alt.st.alive.slice(), score:alt.st.score && alt.st.score.slice(), _last:alt.last, _n:alt.notes.length});
{
  const bd = document.getElementById('altBoard');
  const cellAt = (x, y) => { const el = document.elementFromPoint(x, y), c = el && el.closest && el.closest('.ac'); return c && c.dataset.i ? +c.dataset.i : null; };
  bd.addEventListener('pointerdown', e => {
    if (!alt.on) return; const i = cellAt(e.clientX, e.clientY); if (i === null) return;
    alt.dragFrom = i; (alt.kind === 'checkers' ? drClick : fpClick)(i);
  });
  bd.addEventListener('pointerup', e => {
    if (!alt.on || alt.kind !== 'fourp') return;
    const f = alt.dragFrom; alt.dragFrom = null; const i = cellAt(e.clientX, e.clientY);
    if (f !== null && f !== undefined && i !== null && i !== f && alt.sel === f) fpClick(i);
  });
}


// ----- online play -----
function altSend(o){ try { if (net && net.conn && net.conn.open) net.conn.send(o); } catch (e) {} }
function altNetHostInit(kind){
  if (kind === 'checkers') altStart('checkers', {net:true, host:true});
  else altStart('fourp', {net:true, host:true, lobby:true, seat:0, humans:[true, false, false, false]});
}
function altNetGuestStart(d){
  clearTimeout(net.timer); netReady = true; netNote = '';
  tc = {min:0, inc:0}; setTCUI(tc); lockTC(true);
  net.altKind = d.alt;
  if (d.alt === 'checkers'){
    netHello(d);
    human = d.guest === 'b' ? 'b' : 'w';
    altStart('checkers', {net:true, live:true});
    setInfo(`Connected. You play ${colorName(human)}.`); toast('Connected. You play ' + colorName(human) + '.');
  } else {
    const seat = Math.max(1, Math.min(3, +d.seat || 1)); net.key = String(d.key || '');
    altStart('fourp', {net:true, lobby:true, seat, humans:[true, false, false, false]});
    setInfo(`Connected. You play ${FPN[seat]}. Waiting for the host to start.`); toast('Connected. You play ' + FPN[seat] + '.');
  }
}
function fpBroadcast(o){ altSend(o); }
const fpLink = mine => ({open:true, send:o => { mine.conns.forEach(c => { if (c && c.open) try { c.send(o); } catch (e) {} }); }, close:() => { mine.conns.forEach(c => { try { c && c.close(); } catch (e) {} }); }});
const whenOpen = (conn, fn) => { let done = false; const go = () => { if (!done){ done = true; fn(); } }; if (conn.open) go(); else conn.on('open', go); };
function fpHostConn(mine, conn){
  mine.conns = mine.conns || [null, null, null, null]; mine.keys = mine.keys || []; mine.rx = mine.rx || []; mine.wait = mine.wait || [];
  if (alt.live) return fpHostBack(mine, conn);
  const seat = [1, 2, 3].find(s => !mine.conns[s]);
  if (!seat){ whenOpen(conn, () => { conn.send({t:'full'}); setTimeout(() => conn.close(), 300); }); return; }
  if (!mine.conn) mine.conn = fpLink(mine);
  mine.keys[seat] = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16)).join('');   // proves who a returning player is
  fpSeatLink(mine, seat, conn);
  whenOpen(conn, () => {
    if (net !== mine) return;
    conn.send({t:'hello', alt:'fourp', seat, key:mine.keys[seat], tc:{min:0, inc:0}, v:vPack()});
    netReady = true; netNote = ''; alt.humans[seat] = true; fpLobbyUI(); update(); toast(FPN[seat] + ' joined.');
  });
}
function fpSeatLink(mine, seat, conn){
  mine.conns[seat] = conn; mine.rx[seat] = Date.now();
  conn.on('data', d => { if (mine.conns[seat] === conn){ mine.rx[seat] = Date.now(); fpHostData(seat, d); } });
  conn.on('close', () => fpSeatDrop(mine, seat, conn));
  conn.on('error', () => {});
}
function fpSeatDrop(mine, seat, conn){
  if (mine.conns[seat] !== conn) return;
  mine.conns[seat] = null; if (net !== mine) return;
  if (alt.live && !alt.st.over && alt.st.alive[seat] && alt.humans[seat]) return fpSeatWait(mine, seat, mine.rx[seat]);
  alt.humans[seat] = false;
  if (!alt.live) fpLobbyUI();
}
function fpAway(seat, secs){   // the status line counts down while a player is missing
  alt.away = alt.away || {}; alt.away[seat] = secs ? Date.now() + secs * 1000 : 0;
  altStatus(); $('drawerStatus').textContent = statusEl.textContent;
}
setInterval(() => { if (alt.on && alt.away && !alt.st.over && Object.values(alt.away).some(t => t > Date.now() - 1500)){ altStatus(); $('drawerStatus').textContent = statusEl.textContent; } }, 1000);
// a player dropped out: the game waits up to 30 seconds for them, then a bot plays on and they finish last
function fpSeatWait(mine, seat, since){
  clearInterval(mine.wait[seat]);
  const end = since + GRACE_SECONDS * 1000, left = () => Math.max(0, Math.ceil((end - Date.now()) / 1000));
  fpBroadcast({t:'seatwait', seat, secs:left()});
  toast(FPN[seat] + ' disconnected.', {ms:4000}); fpAway(seat, left());
  const tick = () => {
    if (net !== mine || !alt.on || alt.st.over || !alt.st.alive[seat]){ clearInterval(mine.wait[seat]); mine.wait[seat] = 0; return; }
    if (left()) return setInfo(`${FPN[seat]} disconnected. Waiting ${left()} seconds for them to come back.`);
    clearInterval(mine.wait[seat]); mine.wait[seat] = 0;
    fpBroadcast({t:'seatbot', seat}); fpSeatLeft(seat);
  };
  mine.wait[seat] = setInterval(tick, 1000); tick();
}
function fpSeatLeft(seat){
  alt.humans[seat] = false; fpAway(seat, 0);
  if (alt.st.alive[seat] && !alt.st.left.includes(seat)) alt.st.left = alt.st.left.concat(seat);
  setInfo(FPN[seat] + ' left the game. A bot takes over.'); toast(FPN[seat] + ' left. A bot takes over.', {ms:4000});
  altAfter();
}
const fpState = () => ({st:alt.st, notes:alt.notes, last:alt.last, humans:alt.humans, moves:alt.partial ? null : alt.moves});
function fpSetState(d){
  if (!d || !d.st || !Array.isArray(d.st.b) || d.st.b.length !== 196 || !Array.isArray(d.st.moves) || !Array.isArray(d.humans)) return false;
  alt.st = d.st; alt.notes = Array.isArray(d.notes) ? d.notes : []; alt.last = Array.isArray(d.last) ? d.last : []; alt.humans = d.humans; alt.hist = [];
  alt.partial = !Array.isArray(d.moves); alt.moves = alt.partial ? [] : d.moves.filter(u => typeof u === 'string').slice(0, 700);   // without the moves the game can't be replayed later
  return true;
}
// someone connects to a game that is already going: only a player who dropped out may, with the key they were given
function fpHostBack(mine, conn){
  let done = false;
  const refuse = t => { done = true; try { conn.send({t}); } catch (e) {} setTimeout(() => conn.close(), 300); };
  conn.on('data', d => {
    if (done || net !== mine || !d || d.t !== 'fpback') return;
    const seat = [1, 2, 3].find(s => s === d.seat);
    if (!seat || d.gid !== mine.gid || !mine.keys[seat] || d.key !== mine.keys[seat]) return refuse('full');
    if (alt.st.left.includes(seat)) return refuse('gone');
    done = true;
    const old = mine.conns[seat]; mine.conns[seat] = null; try { if (old) old.close(); } catch (e) {}
    clearInterval(mine.wait[seat]); mine.wait[seat] = 0;
    fpSeatLink(mine, seat, conn); alt.humans[seat] = true;
    conn.send(Object.assign({t:'fpstate', gid:mine.gid}, fpState()));
    fpBroadcast({t:'seatback', seat});
    if (!mine.wait.some(Boolean)) setInfo('Everyone is back. You play Red.');
    toast(FPN[seat] + ' is back.'); fpAway(seat, 0);
  });
  setTimeout(() => { if (!done) refuse('full'); }, 8000);
}
// the host is gone for good: the game can't go on without it, and it finishes last
function fpHostGone(n){
  netGraceEnd(n);
  const st = alt.st; alt.live = true; netNote = '';
  if (st.alive[0] && !st.left.includes(0)) st.left = st.left.concat(0);
  st.over = true; st.msg = 'Red was hosting and did not come back. The game is over.';
  altAfter();
}
function fpHostData(seat, d){
  if (!net || !d || typeof d !== 'object') return;
  if (d.t === 'chat'){ Chat.receive(d); (net.conns || []).forEach((c, i) => { if (c && i !== seat && c.open) try { c.send(d); } catch (e) {} }); return; }
  if (!alt.on || !alt.live) return;
  const st = alt.st;
  if (d.t === 'amove' && !st.over && st.turn === seat && alt.humans[seat] && Array.isArray(d.mv)){
    const mv = st.moves.find(x => x[0] === d.mv[0] && x[1] === d.mv[1]); if (mv) fpPlay(mv);
  } else if (d.t === 'aresign'){ fpResignSeat(seat); fpBroadcast({t:'aresign', seat}); }
  else if (d.t === 'rematch') toast(FPN[seat] + ' wants a rematch.', {ms:4000});
}
function fpLobbyUI(){
  if (!net || net.altKind !== 'fourp' || !alt.on || alt.live) return;
  showInvite(net.code);
  const box = document.createElement('div');
  box.textContent = 'Seats: ' + [0, 1, 2, 3].map(s => FPN[s] + (s === 0 ? ' (you)' : (alt.humans[s] ? ' \u2713' : ' \u2026'))).join(' \u00b7 ') + '. Empty seats are played by bots.';
  const b = document.createElement('button'); b.className = 'primary'; b.textContent = 'Start game'; b.onclick = fpHostStart;
  netInfo.append(box, b);
}
function fpHostStart(){
  if (!net || !alt.on || !alt.host || alt.kind !== 'fourp') return;
  const conns = net.conns || [], humans = [0, 1, 2, 3].map(s => s === 0 || !!(conns[s] && conns[s].open));
  net.base = net.base || net.code + Date.now().toString(36); net.n = (net.n || 0) + 1; net.gid = net.base + '.' + net.n; net.started = true;
  altStart('fourp', {net:true, host:true, live:true, seat:0, humans});
  (net.conns || []).forEach(c => { if (c && c.open) try { c.send({t:'fpstart', humans, gid:net.gid}); } catch (e) {} });
  setInfo('Game started. You play Red.'); setTimeout(netBeat, 300);
}
function fpResignSeat(seat){
  const st = alt.st; if (!st || st.over || !st.alive[seat]) return;
  alt.hist.push(altSnap()); alt.notes.push(FPN[seat] + ' resigns'); alt.moves.push('r' + seat);
  st.alive[seat] = false; st.outs = st.outs.concat(seat); st.b = st.b.map(p => p && p.o === seat ? Object.assign({}, p, {d:true}) : p);
  if (st.turn === seat) fpAdvance(st); else { st.moves = fpLegal(st.b, st.turn); fpEnd(st); }
  altAfter();
}
function altResign(){
  const st = alt.st; if (!alt.live && !alt.cpu || st.over) return;
  if (alt.cpu){
    alt.gen++; alt.busy = false; st.over = true;
    st.msg = 'You resigned. ' + (alt.kind === 'checkers' ? (alt.human === 'w' ? 'Black' : 'White') + ' wins.' : 'The computers win.');
    altAfter();
  } else if (alt.kind === 'checkers'){ altSend({t:'resign'}); st.over = true; st.msg = `You resigned. ${alt.human === 'w' ? 'Black' : 'White'} wins.`; altAfter(); }
  else if (alt.host){ fpResignSeat(alt.human); fpBroadcast({t:'aresign', seat:alt.human}); }
  else altSend({t:'aresign'});
}
function altFpRematch(){
  if (!alt.host){ altSend({t:'rematch'}); toast('Asked the host for a rematch.'); return; }
  if (!alt.st.over){ toast('The game is still running.'); return; }
  fpHostStart();
}
function altNetData(d){
  if (d.t === 'hello' && d.alt && net.role === 'guest'){ altNetGuestStart(d); return true; }
  if (!alt.on || !alt.net) return false;
  const st = alt.st;
  if (d.t === 'amove'){
    if (st.over) return true;
    if (alt.kind === 'checkers'){
      if (st.turn === alt.human || !d.mv || !Array.isArray(d.mv.path)) return true;
      const m = st.moves.find(x => x.path.length === d.mv.path.length && x.path.every((q, i) => q === d.mv.path[i]));
      if (m) drPlay(m, true);
    } else if (!alt.host && Array.isArray(d.mv)){
      const mv = st.moves.find(x => x[0] === d.mv[0] && x[1] === d.mv[1]); if (mv) fpPlay(mv, true);
    }
    return true;
  }
  if (d.t === 'fpstart' && alt.kind === 'fourp' && !alt.host && Array.isArray(d.humans)){
    const seat = alt.human; net.gid = /^[A-Za-z0-9.]{6,40}$/.test(String(d.gid || '')) ? String(d.gid) : ''; net.started = true; netInGame();
    altStart('fourp', {net:true, live:true, seat, humans:d.humans}); setTimeout(netBeat, 600);
    setInfo(`Game started. You play ${FPN[seat]}.`); return true;
  }
  if (alt.kind === 'fourp' && !alt.host){
    const seat = [0, 1, 2, 3].find(x => x === d.seat);
    if (d.t === 'fpstate'){
      if (d.gid !== net.gid || !fpSetState(d)) return true;
      netGraceEnd(net); netReady = true; netNote = ''; alt.live = true; setInfo(`Back in the game. You play ${FPN[alt.human]}.`);
      altAfter(); netBeat(); return true;
    }
    if (d.t === 'gone'){
      netGraceEnd(net); st.over = true; st.msg = `You were away for more than ${GRACE_SECONDS} seconds, so a bot took over and you finish last.`;
      net.gid = ''; altAfter(); return true;   // the players who stayed report this game
    }
    if (d.t === 'seatbot' && seat !== undefined){ fpSeatLeft(seat); return true; }
    if (d.t === 'seatwait' && seat !== undefined){ fpAway(seat, Math.min(GRACE_SECONDS, +d.secs || 0)); setInfo(`${FPN[seat]} disconnected. Waiting up to ${Math.min(GRACE_SECONDS, +d.secs || 0)} seconds for them to come back.`); return true; }
    if (d.t === 'seatback' && seat !== undefined){ fpAway(seat, 0); setInfo(seat === alt.human ? `Back in the game. You play ${FPN[seat]}.` : FPN[seat] + ' is back.'); return true; }
  }
  if (d.t === 'aresign' && alt.kind === 'fourp' && d.seat >= 0 && d.seat < 4){ fpResignSeat(d.seat); return true; }
  if (d.t === 'resign' && alt.kind === 'checkers'){
    if (!st.over){ st.over = true; st.msg = `${alt.human === 'w' ? 'Black' : 'White'} resigned. You win.`; altAfter(); }
    return true;
  }
  return false;
}

