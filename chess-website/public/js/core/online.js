// ----- online play (peer to peer through PeerJS) -----
let PeerCtor = null;   // js/peerjs.js comes a moment after the page (js/lazy.js)
const peerReady = () => { PeerCtor = window.Peer || (window.peerjs && window.peerjs.Peer) || null; };
peerReady(); document.addEventListener('bl:pack', peerReady);
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from({length:6}, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
const peerId = code => 'chessfile-' + code;
const colorName = c => c === 'w' ? 'White' : 'Black';

function setInfo(text){ netInfo.textContent = text || ''; }

function teardownNet(){
  Chat.clear();
  lsDel(NETSAVE);
  if (net){
    const old = net; net = null;
    netGraceEnd(old);
    if (old.building){ old.building = null; blDeals.stop(); }
    try { old.conn && old.conn.close(); } catch (e) {}
    try { old.peer.destroy(); } catch (e) {}
  }
  netReady = false; wantRe = oppRe = false; netNote = '';
  lockTC(false);
  setInfo('');
}

function netFail(text){
  const keepCode = codeIn.value;
  teardownNet();
  codeIn.value = keepCode;
  setInfo(text);
  update();
}

function inviteText(code){
  return location.protocol.startsWith('http') ? `${location.origin}${location.pathname}#join=${code}` : code;
}

function showInvite(code){
  netInfo.textContent = '';
  const c = document.createElement('span'); c.className = 'code'; c.textContent = code;
  const b = document.createElement('button'); b.textContent = location.protocol.startsWith('http') ? 'Copy link' : 'Copy code';
  b.onclick = () => {
    const t = inviteText(code);
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(
      () => { b.textContent = 'Copied'; toast('Invite copied.'); }, () => { b.textContent = 'Select the code'; });
  };
  const p = document.createElement('div');
  p.textContent = net && net.altKind === 'fourp' ? 'Send this to up to three friends. They open the link, or go to Play, pick \u201cA friend online\u201d and type the code.' : 'Send this to your friend. They open the link, or go to Play, pick \u201cA friend online\u201d and type the code.';
  netInfo.append(c, b, p);
}

function createGame(o){   // o: a game made by js/match.js or js/tournaments.js, with its code, color and whether it is casual. A tournament game also has its id
  o = o && o.code ? o : null;
  if (blLazy.wait('peer', () => { if (mode === 'net') createGame(o); })) return setInfo('Starting\u2026');
  if (!PeerCtor) return netFail('Online play could not start in this browser.');
  teardownNet();
  customStart = customBase = null;
  const code = o ? o.code : makeCode();
  human = o ? o.color : pickSide(); tc = readTC();
  vSetFromUI();
  const altKind = ALT[$('variant').value] ? $('variant').value : null;
  if (altKind){ tc = {min:0, inc:0}; altNetHostInit(altKind); } else resetBoard();
  setInfo('Starting\u2026');
  const peer = new PeerCtor(peerId(code));
  const mine = net = {peer, conn:null, role:'host', code};
  mine.altKind = altKind; mine.casual = !!o && o.casual; mine.tour = o && o.gid;
  if (!o && !altKind && VAR === 'std') mine.deal = blDeals.hosting();   // a head start, or armies (js/deals.js)
  peer.on('open', () => {
    if (net !== mine) return;
    netNote = o ? 'Your opponent is on the way.' : 'Waiting for your friend to join.';
    if (o){ setInfo(netNote); o.up(); } else showInvite(code);
    fpLobbyUI(); update();
  });
  peer.on('connection', conn => {
    if (net !== mine) return;
    if (mine.altKind === 'fourp') return fpHostConn(mine, conn);
    netHostIncoming(mine, conn);
  });
  peer.on('error', err => {
    if (net !== mine || mine.started) return;
    if (err.type === 'unavailable-id' && !o) return createGame();
    netFail('Could not reach the matchmaking service. Check your internet connection and try again.');
  });
  peer.on('disconnected', () => { if (net === mine && (!mine.conn || mine.started)) try { peer.reconnect(); } catch (e) {} });
}

function joinGame(raw, casual){
  const code = (raw || '').trim().toUpperCase();
  if (code.length < 4){ setInfo('Enter the code your friend gave you.'); return; }
  if (blLazy.wait('peer', () => { if (mode === 'net') joinGame(raw, casual); })) return setInfo('Connecting\u2026');
  if (!PeerCtor) return netFail('Online play could not start in this browser.');
  teardownNet(); customStart = customBase = null;
  codeIn.value = code;
  netNote = 'Connecting\u2026'; setInfo('Connecting\u2026'); update();
  const peer = new PeerCtor();
  const mine = net = {peer, conn:null, role:'guest', code, casual:casual === true};
  peer.on('open', () => { if (net === mine && !mine.started) attach(peer.connect(peerId(code), {reliable:true})); });
  peer.on('disconnected', () => { if (net === mine && mine.started) try { peer.reconnect(); } catch (e) {} });
  peer.on('error', err => {
    if (net !== mine || mine.started) return;
    netFail(err.type === 'peer-unavailable'
      ? 'No game found with that code. Check it and try again.'
      : 'Could not reach the matchmaking service. Check your internet connection and try again.');
  });
  const timer = setTimeout(() => { if (net === mine && !netReady) netFail('Could not connect. Check the code and your connection.'); }, 20000);
  mine.timer = timer;
}

function attach(conn){
  const mine = net;
  mine.conn = conn;
  const ready = () => {
    if (net !== mine) return;
    clearTimeout(mine.timer);
    mine.lastRx = Date.now();
    if (mine.started){ mine.syncing = true; netSendSync(mine); return; }   // coming back to a game that is already going
    if (mine.role === 'host'){
      mine.started = true;
      netReady = true; netNote = '';
      mine.base = mine.tour || mine.code + Date.now().toString(36); mine.n = 1; mine.gid = mine.base;   // both players use this id to report the game
      conn.send(Object.assign({t:'hello', guest: human === 'w' ? 'b' : 'w', tc, v:vPack(), gid:mine.base, u:acctName()}, mine.altKind ? {alt:mine.altKind} : mine.deal ? {deal:blDeals.wire(mine.deal)} : {}));
      if (mine.altKind && alt.on){ alt.live = true; altStatus(); altRender(); }
      lockTC(true); toast(oppN() + ' connected.');
      setInfo(`Connected. You play ${colorName(human)}.`);
      if (mine.deal) blDeals.begin(mine);
      update();
    }
  };
  if (conn.open) ready(); else conn.on('open', ready);
  conn.on('data', onNetData);
  conn.on('close', () => {
    if (net !== mine || mine.conn !== conn) return;
    if (netCanGrace(mine)) return netGraceStart(mine);
    netReady = false; wantRe = oppRe = false; ckStop(); lockTC(false); mine.building = null; blDeals.stop();
    if (alt.on && alt.net) alt.live = false;
    netNote = 'Your opponent disconnected.';
    toast(oppN() + ' disconnected.', {ms:5000}); incomingClose(false); offerOut = null;
    setInfo('Disconnected. Create a new game or join another.');
    update();
  });
  conn.on('error', () => {});
}

// once the game is on, the invite in the address has done its job: opening it again must lead back to this game, not to a new one
function netInGame(){ if (/^#join=/.test(location.hash)) history.replaceState(history.state, '', '#game'); }
// the guest learns the game id and the host's name, and says who it is
function netHello(d){
  net.base = /^[A-Za-z0-9]{6,30}$/.test(String(d.gid || '')) ? String(d.gid) : ''; net.n = 1; net.gid = net.base; net.started = true;
  net.oppName = cleanName(d.u); netInGame();
  try { net.conn.send({t:'who', u:acctName()}); } catch (e) {}
  loadNetRatings(); setTimeout(netBeat, 600);
}
function onNetData(d){
  if (!net || !d || typeof d !== 'object') return;
  net.lastRx = Date.now();
  if (d.t === 'ka') return;
  if (window.__ghost && window.__ghost.gate(d, onNetData)) return;   // haunted boards: a change is checked before anything after it
  if (d.t === 'sync'){ netSyncIn(d); return; }
  if (d.t === 'chat'){ Chat.receive(d); return; }
  if (altNetData(d)) return;
  if (d.t === 'deal'){ blDeals.heard(d); return; }
  if (d.t === 'who'){ if (net.role === 'host'){ net.oppName = cleanName(d.u); loadNetRatings(); setTimeout(netBeat, 300); } return; }
  if (d.t === 'hello' && net.role === 'guest'){
    clearTimeout(net.timer);
    netHello(d);
    human = d.guest === 'b' ? 'b' : 'w';
    const t = d.tc || {};
    tc = {min: Math.min(180, Math.max(0, +t.min || 0)), inc: Math.min(60, Math.max(0, +t.inc || 0))};
    setTCUI(tc); lockTC(true);
    vApply(d.v);
    netReady = true; netNote = '';
    resetBoard();
    setInfo(`Connected. You play ${colorName(human)}.`);
    toast('Connected. You play ' + colorName(human) + '.');
    if ((net.deal = blDeals.clean(d.deal))) blDeals.begin(net);
  } else if (d.t === 'full'){
    if (net.started) return;   // we are coming back to our own game: keep trying
    netFail('That game is already full or has already started.');
  } else if (d.t === 'move'){
    if (!netReady || result || cur.turn === human || d.n !== log.length) return;
    const m = legalMoves.find(x => x.from === d.from && x.to === d.to && (x.promo || '') === (d.promo || ''));
    if (m) doMove(m, true, false, d.ms);
  } else if (d.t === 'resign'){
    if (!netReady || over) return;
    result = `${colorName(human === 'w' ? 'b' : 'w')} resigned. You win.`;
    update();
  } else if (d.t === 'flag'){
    if (!netReady || over) return;
    flagFall(human === 'w' ? 'b' : 'w');
  } else if (d.t === 'rematch'){
    if (!netOver()) return;   // a rematch can't replace a game that is still being played
    oppRe = true;
    if (wantRe) startRematch();
    else {
      setInfo('Your opponent wants a rematch. Press Rematch to accept.');
      toast(oppN() + ' wants a rematch.', {actions:[{label:'Accept', primary:true, fn:rematch}]});
    }
  } else netExtras(d);
}

