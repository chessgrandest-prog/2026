// ----- leaving and coming back: 30 seconds to return, then the game counts as a loss -----
const NETSAVE = 'chessfile.netsave';   // this browser's unfinished online game (not synced between devices)
const GRACE_SECONDS = 30;
const sleepMs = ms => new Promise(r => setTimeout(r, ms));
const netOver = () => alt.on ? alt.st.over : over;
const netVariant = () => alt.on ? alt.kind : VAR !== 'std' ? VAR : blDeals.kind();
const isFour = () => alt.on && alt.kind === 'fourp';
const netKnown = n => !n.casual && !!cleanName(n.oppName) && !!acctName() && !!window.__acct;   // the server decides who left, so both players need an account
const netCanGrace = n => mode === 'net' && !!n && n === net && !netOver() && !!n.gid && !!n.started && !n.building &&
  (!isFour() || (n.role === 'guest' && (alt.live || !!n.grace)));
const netMoves = () => alt.on ? alt.moves.slice() : log.map(e => uci(e.move));
function netReplay(list){   // play recorded moves onto the board without animation, sound or sending them
  alt.quiet = true;
  for (const u of list){
    if (window.__ghost) window.__ghost.replay();
    if (alt.on){
      const m = alt.st.moves.find(x => x.path.join('-') === u);
      if (!m || alt.st.over) break;
      drPlay(m, true);
    } else {
      const m = legalMoves.find(x => uci(x) === u);
      if (!m) break;
      pushMove(m); log[log.length - 1].past = true;
    }
  }
  if (window.__ghost) window.__ghost.replay();
  alt.quiet = false;
}
function netFinish(text){   // end the game on this side with a given result
  if (alt.on){ alt.live = true; alt.st.over = true; alt.st.msg = text; altAfter(); }
  else { result = text; update(); }
}
function saveNetGame(){
  if (mode !== 'net' || !net || !net.gid || !net.started || net.building || netOver()) return;
  const base = {role:net.role, code:net.code, base:net.base, n:net.n, gid:net.gid, casual:!!net.casual, t:Date.now()};
  if (isFour()) lsSet(NETSAVE, Object.assign(base, {alt:'fourp', moves:[], seat:alt.human, key:net.key, keys:net.keys, state:fpState()}));
  else lsSet(NETSAVE, Object.assign(base, {alt:alt.on ? alt.kind : null, opp:cleanName(net.oppName), human, tc:{min:tc.min, inc:tc.inc}, vr:vPack(),
                  haunt:window.__ghost ? window.__ghost.saved() : [], moves:netMoves(), ck: ck ? {w:Math.round(ckRemain('w')), b:Math.round(ckRemain('b'))} : null}, blDeals.saved()));
}
// every few seconds the open page tells the server it is still there; the server uses this to decide who really left
async function netBeat(){
  if (mode !== 'net' || !net || !net.gid || !net.started || net.building || netOver()) return;
  if (isFour()){
    saveNetGame();
    if (acctName() && window.__acct) beatOut('/api/games/four/beat', {gid:net.gid, seat:alt.human});
    return;
  }
  saveNetGame();
  if (!netKnown(net)) return;
  beatPlies = netMoves().length;
  beatOut('/api/games/beat', {gid:net.gid, kind:'chess', variant:netVariant(), color:human, opp:cleanName(net.oppName), tc:{min:tc.min, inc:tc.inc}, plies:beatPlies});
}
// The check-in goes over the live connection, which costs next to nothing. The hub answers every one of them (accounts/hub.js).
// When no answer comes, the same thing goes out as an ordinary request, until the live connection answers again.
let beatPlies = 0, beatWait = 0, beatSlow = false;
function beatOut(path, b){
  const ask = () => window.__acct.api(path, 'POST', b).then(r => beatBack(r, b.gid)).catch(() => {});
  if (!window.__acct.live({t:'beat', b})){ clearTimeout(beatWait); beatWait = 0; ask(); return; }
  if (beatSlow) ask();
  else if (!beatWait) beatWait = setTimeout(() => { beatWait = 0; beatSlow = true; ask(); }, 4000);
}
function beatHeard(m){   // from the live connection
  clearTimeout(beatWait); beatWait = 0; beatSlow = false;
  if (m.code === 200) beatBack(m, m.gid);
}
function beatBack(r, gid){
  if (net && net.gid === gid && r.status === 'final' && r.reason === 'abandoned' && !netOver() && r.outcome === 'loss') netLeftTooLong();
}
setInterval(netBeat, 8000);
// the server compares how many moves both pages saw, and from 4 and 10 moves on a game counts for more: say so at once
setInterval(() => {
  if (mode !== 'net' || !net || !net.started || isFour() || netOver()) return;
  const n = netMoves().length;
  if ([4, 10].some(k => n >= k && beatPlies < k)) netBeat();
}, 1000);
addEventListener('pagehide', saveNetGame);   // the 30 seconds start when you leave, not at the last check-in
document.addEventListener('visibilitychange', () => { if (!document.hidden) netBeat(); });
// a keepalive over the direct connection, so a vanished opponent is noticed within about 15 seconds
setInterval(() => {
  if (!net || mode !== 'net' || !netReady || !net.conn || netOver()) return;
  if (isFour() && net.role === 'host') (net.conns || []).forEach((c, i) => { if (c && Date.now() - net.rx[i] > 15000){ try { c.close(); } catch (e) {} fpSeatDrop(net, i, c); } });
  try { if (net.conn.open) net.conn.send({t:'ka'}); } catch (e) {}
  if (net.lastRx && Date.now() - net.lastRx > 15000 && netCanGrace(net)){
    const old = net.conn; try { old.close(); } catch (e) {}
    netGraceStart(net);
  }
}, 5000);

function netLeftTooLong(){   // the other player already claimed the game while we were away
  if (netOver()) return;
  if (net) net.abandoned = false;
  netGraceEnd(net);
  netFinish(`You left the game. ${colorName(human === 'w' ? 'b' : 'w')} wins.`);
  toast('You were away for more than ' + GRACE_SECONDS + ' seconds, so the game counts as a loss.', {ms:6000});
}
function netGraceEnd(n){
  if (!n || !n.grace) return;
  clearInterval(n.grace.tick); clearInterval(n.grace.redial);
  n.grace = null; n.claiming = false; n.resuming = false;
  statusEl.setAttribute('aria-live', 'polite');
}
// what the large status line says while the players are not connected
function netSay(text){
  netNote = text;
  if (alt.on) altStatus(); else computeStatus();
  $('drawerStatus').textContent = statusEl.textContent;
}
function netGraceStart(n, since){
  if (!n || n.grace) return;
  since = since || n.lastRx || Date.now();
  n.conn = null; netReady = false; wantRe = oppRe = false; ckStop(); incomingClose(false); offerOut = null; lockTC(true);
  const g = n.grace = {since, deadline:since + GRACE_SECONDS * 1000, denied:0, stillThere:false, start:Date.now()};
  const who = isFour() ? 'Red (the host)' : oppN();
  if (alt.on) alt.live = false;
  const tick = () => {
    if (net !== n || n.grace !== g) return;
    if (n.peer && n.peer.open) n.sawServer = Date.now();
    const left = Math.max(0, Math.ceil((g.deadline - Date.now()) / 1000));
    const secs = `${left} second${left === 1 ? '' : 's'}`;
    setInfo(left > 0
      ? (n.resuming ? `Reconnecting to your game with ${who}. ${secs} left.` : `${who} disconnected. Waiting ${secs} for them to come back.`)
      : g.stillThere ? `${who} is still on the page, but you two can\u2019t reach each other yet. Trying to reconnect. You can also resign to end the game.`
      : `${who} did not come back. Checking the result\u2026`);
    netSay(left > 0
      ? (n.resuming ? `Getting you back into your game. ${secs} left.` : `${who} disconnected. ${secs} to come back.`)
      : g.stillThere ? `Can\u2019t reach ${who === 'Your opponent' ? 'your opponent' : who} yet. Still trying.`
      : `${who} did not come back.`);
    statusEl.setAttribute('aria-live', 'off');   // said once, not every second
    if (!(n.conn && n.conn.open) && Date.now() - (g.renewedAt || g.start) > 12000) netRenewPeer(n);
    if (n.conn && n.conn.open && Date.now() - (g.lastSync || 0) > 2000){ g.lastSync = Date.now(); netSendSync(n); }   // the link is up but nothing has been agreed yet: say it again
    if (!left) netGraceClaim(n);
  };
  g.tick = setInterval(tick, 1000); tick();
  if (n.role === 'guest'){ g.redial = setInterval(() => netRedial(n), 2000); netRedial(n); }
  update();
}
async function netGraceClaim(n){
  if (isFour()) return fpHostGone(n);
  if (n.claiming) return;
  if (!netKnown(n)){   // someone is not signed in: no rating is at stake, so the game simply ends here
    const online = navigator.onLine !== false && Date.now() - (n.sawServer || 0) < 15000;   // or was it this side that lost its connection?
    n.abandoned = online; netGraceEnd(n); lockTC(false);
    setInfo(online ? oppN() + ' left the game and did not come back.' : 'The connection was lost. Create a new game or join another.');
    netFinish(online ? `${oppN()} left the game. ${colorName(human)} wins.` : 'The connection was lost, so this game has no result.');
    return;
  }
  n.claiming = true;
  for (let i = 0; i < 40; i++){
    if (net !== n || !n.grace || netOver()) break;
    try {
      const names = playerNames(), res = human === 'w' ? '1-0' : '0-1';
      const r = await window.__acct.api('/api/games/claim', 'POST', {gid:n.gid, plies:netMoves().length, pgn:alt.on || VAR !== 'std' ? '' : logPGN(names, res, true)});
      if (net !== n || !n.grace) break;
      if (r.ok){
        n.abandoned = true; netGraceEnd(n); setInfo(oppN() + ' left the game and did not come back.');
        netFinish(`${oppN()} left the game. ${colorName(human)} wins.`);
        return;
      }
      if (n.grace && ++n.grace.denied >= 2) n.grace.stillThere = true;   // the server says they are still checking in
      await sleepMs(Math.max(1, +r.wait || 2) * 1000 + 300);
    } catch (e) {
      if (e.status === 409 || e.status === 404 || e.full) break;   // the game already has a result, or is not known to the server
      await sleepMs(3000);
    }
  }
  n.claiming = false;
  if (net === n && n.grace && !netOver()){ setInfo(`${oppN()} is not connected. You can start a new game or wait for them.`); netSay(oppN() + ' is not connected.'); }
}
function netRedial(n){
  if (net !== n || !n.grace || n.role !== 'guest') return;
  const peer = n.peer;
  if (!peer || peer.destroyed) return netGuestPeer(n);
  if (!peer.open){ if (peer.disconnected) try { peer.reconnect(); } catch (e) {} return; }
  if (n.conn){
    if (n.conn.open) return;
    if (Date.now() - (n.dialAt || 0) < 10000) return;   // opening a connection takes a few seconds: let the attempt finish
    try { n.conn.close(); } catch (e) {}
    n.conn = null;
  }
  n.dialAt = Date.now();
  try { attach(peer.connect(peerId(n.code), {reliable:true})); } catch (e) {}
}
// a device that slept or lost its network can be left with a dead link to the matchmaking service that still looks
// open, so after a while without success the connection is rebuilt from scratch
function netRenewPeer(n){
  if (net !== n || !n.grace) return;
  n.grace.renewedAt = Date.now();
  const old = n.peer; n.peer = null; n.conn = null;
  try { if (old) old.destroy(); } catch (e) {}
  if (n.role === 'host') netResumeHost(n); else netGuestPeer(n);
}
function netGuestPeer(n){
  if (net !== n || !PeerCtor) return;
  let peer;
  try { peer = n.peer = new PeerCtor(); } catch (e) { return; }
  peer.on('open', () => { if (net === n && n.peer === peer) netRedial(n); });
  peer.on('error', () => {});
  peer.on('disconnected', () => { if (net === n && n.peer === peer) try { peer.reconnect(); } catch (e) {} });
}
// a tab that wakes up (or a network that comes back) is the likeliest moment for the old links to be dead
function netWake(){
  if (!net || !net.started) return;
  if (net.grace){ if (!(net.conn && net.conn.open)) netRenewPeer(net); return; }
  setTimeout(() => {
    if (net && netReady && net.conn && net.lastRx && Date.now() - net.lastRx > 8000 && netCanGrace(net)){
      const old = net.conn; try { old.close(); } catch (e) {}
      netGraceStart(net);
    }
  }, 2500);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) netWake(); });
window.addEventListener('online', netWake);
function netSendSync(n){
  if (isFour()){ try { n.conn.send({t:'fpback', gid:n.gid, seat:alt.human, key:n.key}); } catch (e) {} return; }
  const abandoned = netOver() && n.abandoned;
  try { n.conn.send({t:'sync', gid:n.gid, u:acctName(), haunt:window.__ghost && !alt.on ? window.__ghost.ids() : [], moves:netMoves(), ck: ck ? {w:Math.round(ckRemain('w')), b:Math.round(ckRemain('b'))} : null, over:!!abandoned, why:abandoned ? 'abandoned' : ''}); } catch (e) {}
}
function netSyncIn(d){
  if (window.__ghost && window.__ghost.gate(d, netSyncIn)) return;
  const n = net;
  if (!n || d.gid !== n.gid || isFour()) return;
  if (!cleanName(n.oppName)) n.oppName = cleanName(d.u);
  if (d.over && d.why === 'abandoned' && !netOver()){ n.syncing = false; netLeftTooLong(); return; }
  if (!n.syncing && !n.grace) return;   // already resumed; a message that arrives before our own side finished opening still counts
  const here = netMoves(), there = (Array.isArray(d.moves) ? d.moves : []).filter(u => typeof u === 'string').slice(0, 800);
  for (let i = 0; i < Math.min(here.length, there.length); i++)
    if (here[i] !== there[i]){ toast('Could not resume: the two game records do not match.'); return; }
  if (alt.on) alt.live = true;
  netReplay(there.slice(here.length));
  if (there.length > here.length && ck && d.ck){ ck.w = Math.max(0, +d.ck.w || 0); ck.b = Math.max(0, +d.ck.b || 0); }
  n.syncing = false; netGraceEnd(n);
  netReady = true; netNote = ''; lockTC(true);
  setInfo(`Back in the game. You play ${colorName(human)}.`);
  if (alt.on) altAfter(); else update();
  if (!over && ck && log.length){ ck.side = cur.turn; ck.t = performance.now(); ck.grace = 0; }
  toast('Back in the game.');
  saveNetGame(); netBeat();
}
// someone connects to the host. Normally that is only allowed when nobody is connected yet. But when a game is
// already going, the other player may be coming back while the host still believes the old (dead) connection is up:
// then the newcomer is let in once it proves it knows the game (its first message names this game)
function netHostIncoming(mine, conn){
  if (net !== mine) return;
  if (!mine.conn){ attach(conn); return; }
  if (!mine.started || !mine.gid){
    conn.on('open', () => { conn.send({t:'full'}); setTimeout(() => conn.close(), 300); });
    return;
  }
  let adopted = false;
  conn.on('data', d => {
    if (adopted || net !== mine || !d || d.t !== 'sync' || d.gid !== mine.gid) return;
    adopted = true;
    const old = mine.conn; mine.conn = null;
    try { if (old) old.close(); } catch (e) {}
    attach(conn);
    mine.syncing = true;
    netSyncIn(d);
  });
  setTimeout(() => { if (!adopted) try { conn.close(); } catch (e) {} }, 10000);
}
// reopening the page within the time limit: rebuild the board and reconnect to the same game
function resumeNet(sv){
  if (blLazy.wait('peer', () => resumeNet(sv)) || !PeerCtor) return;
  teardownNet();
  const four = sv.alt === 'fourp', host = sv.role === 'host', back = {};
  if (sv.alt){
    $('variant').value = sv.alt; human = sv.human === 'b' ? 'b' : 'w'; setTCUI({min:0, inc:0});
    altStart(sv.alt, {net:true, host, live:false, seat:sv.seat, humans:four ? [true, false, false, false] : null});
    if (four && !fpSetState(sv.state)){ altStop(); lsDel(NETSAVE); return; }
  } else {
    vForce = sv.vr && VARS[sv.vr.v] ? sv.vr : {v:'std', sd:1}; $('variant').value = vForce.v;
    human = sv.human === 'b' ? 'b' : 'w';
    tc = {min:Math.max(0, +sv.tc.min || 0), inc:Math.max(0, +sv.tc.inc || 0)};
    setTCUI(tc);
    vSetFromUI(); customStart = customBase = null; blDeals.restore(sv, back); resetBoard();
  }
  if (window.__ghost) window.__ghost.restore(sv.haunt);
  if (!four) netReplay(sv.moves);
  gen++; animMove = null; premoves = [];
  if (ck && sv.ck){ ck.w = sv.ck.w; ck.b = sv.ck.b; ck.side = null; }
  const mine = net = {peer:null, conn:null, role:host ? 'host' : 'guest', code:sv.code, base:sv.base, n:sv.n, gid:sv.gid, oppName:sv.opp, altKind:sv.alt || null, casual:!!sv.casual, started:true, resuming:true, lastRx:Date.now(), ...back};
  update();
  if (four && host){   // the host runs the game: open the room again and wait for everyone who was still playing
    Object.assign(mine, {conns:[null, null, null, null], keys:sv.keys || [], rx:[], wait:[], resuming:false}); mine.conn = fpLink(mine);
    netReady = true; netNote = ''; alt.live = true; lockTC(true); setInfo('Back in the game. You play Red.');
    [1, 2, 3].forEach(s => { if (alt.humans[s] && alt.st.alive[s]) fpSeatWait(mine, s, Date.now()); });
    altAfter();
  } else { mine.key = sv.key; netGraceStart(mine, Date.now()); }
  if (host) netResumeHost(mine);
  else netGuestPeer(mine);
  setTimeout(netBeat, 800); setTimeout(netBeat, 3000);
  toast(four ? 'Reconnecting to your 4-player game\u2026' : 'Reconnecting to your game' + (sv.opp ? ' with ' + sv.opp : '') + '\u2026');
}
function netResumeHost(mine){
  if (net !== mine) return;
  let peer;
  try { peer = new PeerCtor(peerId(mine.code)); } catch (e) { return; }
  mine.peer = peer;
  peer.on('connection', conn => {
    if (net !== mine || mine.peer !== peer) return;
    if (mine.altKind === 'fourp') return fpHostConn(mine, conn);
    netHostIncoming(mine, conn);
  });
  peer.on('error', err => {
    if (net !== mine || mine.peer !== peer) return;
    if (err.type === 'unavailable-id'){ mine.sawServer = Date.now(); try { peer.destroy(); } catch (e) {} mine.peer = null; setTimeout(() => netResumeHost(mine), 2000); }   // the old id is still held for a moment
  });
  peer.on('disconnected', () => { if (net === mine && mine.peer === peer) try { peer.reconnect(); } catch (e) {} });
}
// the page was reopened too late: say what happened if the server confirms the other player claimed the game
async function checkLeftGame(sv){
  if (sv.alt === 'fourp'){ toast('You were away for more than ' + GRACE_SECONDS + ' seconds, so your 4-player game went on without you.', {ms:8000}); return; }
  try {
    if (!sv.opp || !acctName() || !window.__acct){ toast('You were away for more than ' + GRACE_SECONDS + ' seconds, so your online game ended.', {ms:8000}); return; }
    const g = ((await window.__acct.api('/api/games?limit=5')).games || []).find(x => x.gid === sv.gid);
    if (g && g.status === 'final' && g.reason === 'abandoned' && g.outcome === 'loss')
      toast('You were away for more than ' + GRACE_SECONDS + ' seconds, so your game against ' + sv.opp + ' counted as a loss.', {ms:8000});
  } catch (e) {}
}

function resign(){
  if (alt.on && (alt.net || alt.cpu)) return altResign();
  if (mode === 'cpu'){
    if (over) return;
    gen++; busy = false; premoves = [];   // the computer may be thinking
    result = `You resigned. ${colorName(human === 'w' ? 'b' : 'w')} wins.`;
    update();
    return;
  }
  if (mode !== 'net' || !netReady || over || !net.conn) return;
  net.conn.send({t:'resign'});
  result = `You resigned. ${colorName(human === 'w' ? 'b' : 'w')} wins.`;
  update();
}

function rematch(){
  if (alt.on && alt.net && alt.kind === 'fourp') return altFpRematch();
  if (mode !== 'net' || !netReady || !net.conn) return;
  if (!netOver()){ toast('Finish this game first. You can resign if you want to stop.'); return; }
  wantRe = true;
  net.conn.send({t:'rematch'});
  if (oppRe) startRematch();
  else setInfo('Rematch requested. Waiting for your opponent.');
}

function startRematch(){
  wantRe = oppRe = false;
  human = human === 'w' ? 'b' : 'w';
  if (net){ net.n = (net.n || 1) + 1; net.gid = net.base ? net.base + '.' + net.n : ''; $('goRate').hidden = true; loadNetRatings(); setTimeout(netBeat, 300); }
  if (alt.on && alt.net && alt.kind === 'checkers'){ altStart('checkers', {net:true, host:alt.host, live:true}); setInfo(`New game. You play ${colorName(human)}.`); return; }
  vBump();
  if (net && net.deal){ setInfo(`New game. You play ${colorName(human)}.`); return blDeals.begin(net); }
  resetBoard();
  setInfo(`New game. You play ${colorName(human)}.`);
}

