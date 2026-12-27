// Reviewing with a friend: two people on the same analysis board. Moves, side lines, arrows and the computer's findings show on both sides.
//
// The two browsers talk directly (PeerJS, like online games). One made the review (host), the other opened its link or said yes after a game.
// Everything is a message with a kind: state = the whole board, go = new moves and the position to look at, del = a line was deleted,
// marks = arrows and circles, busy = my computer is checking the game, sum = a fingerprint, so that a difference heals itself, chat, bye.
// The host has the last word: the guest numbers what it sends, and ignores the host's positions until its own have been answered (ack).
// Nothing a friend sends is trusted: every value is checked before it reaches the board. Never during a Lichess game (js/lichess-lock.js).
(() => {
  'use strict';
  const { el, button } = window.blTools, ID = 'chessfile-r-', MOST = 3000;
  const uciOk = u => typeof u === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u), fin = (x, lo, hi) => typeof x === 'number' && isFinite(x) ? Math.max(lo, Math.min(hi, x)) : null;
  let R = null, applying = false, drawing = false;
  const live = () => !!R && !!R.conn && R.conn.open && R.ready, name = () => R && R.name || 'your friend', Name = () => { const n = name(); return n[0].toUpperCase() + n.slice(1); };
  const send = o => { try { if (R && R.conn && R.conn.open) R.conn.send(JSON.stringify(o)); } catch (e) {} };
  const quietly = f => { const was = applying; applying = true; try { return f(); } finally { applying = was; } };

  // ----- the board as a message, and back -----
  const path = n => { const p = []; for (; n.parent; n = n.parent) p.push(n.uci); return p.reverse(); };
  const ev = e => !e || typeof e !== 'object' ? null : e.win != null ? { win: fin(e.win, 0, 100), label: e.win > 50 ? '1-0' : '0-1' } : e.mate != null ? { cp: null, mate: Math.trunc(fin(e.mate, -500, 500)) || 0 } : fin(e.cp, -1e5, 1e5) == null ? null : { cp: fin(e.cp, -1e5, 1e5), mate: null };
  function pack() {
    const ids = new Map([[AN.root, 0]]), list = [], one = n => { const o = {}; for (const [k, v] of [['e', n.ev], ['b', n.best], ['v', n.pv], ['c', n.cls], ['k', n.kind], ['d', n.drop], ['l', n.left], ['s', n.spent]]) if (v != null) o[k] = v; return o; };
    const walk = n => { for (const k of n.kids) { ids.set(k, ids.size); list.push({ p: ids.get(n), u: k.uci, ...one(k) }); } for (const k of n.kids) walk(k); };
    walk(AN.root); for (const n of ids.keys()) n.co = true;
    return { t: 'state', e: R.epoch, start: toFen(AN.root.st), root: one(AN.root), nodes: list, at: path(AN.node), meta: AN.meta, tc: AN.tc || null, review: AN.review || null };
  }
  const text = (v, d) => typeof v === 'string' && v.trim() ? v.replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, 40) : d;
  function fill(n, d) {
    n.ev = n.term || ev(d.e); n.best = uciOk(d.b) ? d.b : null; n.pv = Array.isArray(d.v) ? d.v.filter(uciOk).slice(0, 12) : null;
    n.cls = ['inaccuracy', 'mistake', 'blunder'].includes(d.c) ? d.c : null; n.kind = Object.hasOwn(blReview.KINDS, d.k) ? d.k : null;
    n.drop = fin(d.d, 0, 100); n.left = fin(d.l, 0, 1e6); n.spent = fin(d.s, 0, 1e6);
  }
  function review(r, nodes) {   // the report. Numbers only, and only when every move has its verdict
    if (!r || typeof r !== 'object' || nodes.length < 2 || nodes.some((n, i) => !n.ev || i && (!n.kind || n.drop == null))) return null;
    const n = (x, lo, hi) => { const v = fin(x, lo, hi); return v == null ? NaN : v; }, at = x => Math.trunc(fin(x, 0, nodes.length - 1) || 0), two = (o, f) => ({ w: f(o && o.w), b: f(o && o.b) });
    const counts = { w: {}, b: {} }, moves = { w: 0, b: 0 }; for (const c of ['w', 'b']) for (const k in blReview.KINDS) counts[c][k] = 0;
    nodes.slice(1).forEach(x => { const c = x.parent.st.turn; counts[c][x.kind]++; moves[c]++; });
    const T = r.turn && typeof r.turn === 'object' ? r.turn : null;
    return { acc: two(r.acc, x => n(x, 0, 100)), cpl: two(r.cpl, x => n(x, 0, 1e4)), counts, moves, split: { mid: r.split && r.split.mid ? at(r.split.mid) : 0, end: r.split && r.split.end ? at(r.split.end) : 0 },
      parts: [0, 1, 2].map(i => r.parts && r.parts[i] ? two(r.parts[i], x => n(x, 0, 100)) : null), rating: two(r.rating, x => x && fin(x.r, 0, 4000) != null ? { r: Math.round(fin(x.r, 0, 4000)), top: !!x.top, bottom: !!x.bottom } : null),
      speed: String(r.speed || 'untimed').slice(0, 12), quick: !!r.quick, turn: T && at(T.i) > 0 && 'wb'.includes(T.side) && T.side ? { i: at(T.i), side: T.side, before: Math.round(fin(T.before, 0, 100) || 0), after: Math.round(fin(T.after, 0, 100) || 0) } : null };
  }
  const lineOf = () => mainline().slice(1).map(n => n.uci).join(' ');
  function unpack(d) {
    const start = normFen(String(d.start || '')); if (!start || !Array.isArray(d.nodes) || d.nodes.length > MOST) return false;
    const old = AN ? { hero: AN.hero, own: AN.own, line: lineOf(), start: toFen(AN.root.st), flipped } : null, m = d.meta || {};
    anaStart({ start: fromFen(start), flipped: old ? old.flipped : false, meta: { white: text(m.white, 'White'), black: text(m.black, 'Black'), result: ['1-0', '0-1', '1/2-1/2'].includes(m.result) ? m.result : '*' } });
    const got = [AN.root];
    for (const x of d.nodes) {
      const p = x && got[x.p], mv = p && uciOk(x.u) && genLegal(p.st).find(q => uci(q) === x.u); if (!mv) { got.push(null); continue; }
      const n = addChild(p, mv); if (n.term === undefined) n.term = termInfo(n.st); fill(n, x); got.push(n);
    }
    fill(AN.root, d.root || {}); for (const n of AN.byId.values()) n.co = true;
    if (d.tc && fin(d.tc.base, 0, 1e6) != null) AN.tc = { base: fin(d.tc.base, 0, 1e6), inc: fin(d.tc.inc, 0, 1e4) || 0, known: !!d.tc.known };
    AN.review = review(d.review, mainline());
    if (!AN.review) for (const n of AN.byId.values()) { n.kind = n.cls = null; }
    if (old && old.start === start && lineOf() === old.line) { AN.hero = old.hero; AN.own = old.own; if (AN.review && AN.own) blReview.save(mainline(), AN.review, AN.hero, AN.own, true); }   // it is your own game too: it counts in your stats
    anaGo(walkTo(d.at) || AN.root);
    return true;
  }
  function walkTo(p, make) {   // the position at the end of these moves. make: moves that are not there yet are added
    if (!Array.isArray(p) || p.length > 1000) return null;
    let n = AN.root;
    for (const u of p) {
      let k = n.kids.find(x => x.uci === u);
      if (!k && make && uciOk(u) && AN.byId.size < MOST) { const m = genLegal(n.st).find(x => uci(x) === u); if (m) { k = addChild(n, m); k.co = true; } }
      if (!k) return null; n = k;
    }
    return n;
  }
  function print() {   // a fingerprint of the moves and of where we are
    let h = 5381; const add = s => { for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; };
    const walk = n => { for (const k of n.kids) { add('(' + k.uci); walk(k); add(')'); } }; add(toFen(AN.root.st)); walk(AN.root); add('@' + path(AN.node).join()); add(AN.review ? 'r' : ''); return h;
  }

  // ----- sending what happens here -----
  const mine = o => { if (R.role === 'guest') { o.n = ++R.sent; } o.e = R.epoch; send(o); later(); };
  const share = () => live() && !applying && mode === 'ana' && !!AN;
  let sumTimer = 0;
  function later() { if (!R || R.role !== 'host') return; clearTimeout(sumTimer); sumTimer = setTimeout(() => { if (live() && mode === 'ana' && AN && !(AN.retry && AN.retry.active)) send({ t: 'sum', e: R.epoch, h: print() }); }, 1500); }
  function sendAll() { if (R.role === 'host') R.epoch++; mine(pack()); }
  function sendGo() {
    const fresh = [...AN.byId.values()].filter(n => !n.co && n.parent), ends = fresh.filter(n => !n.kids.some(k => !k.co)).map(path); for (const n of fresh) n.co = true;
    mine({ t: 'go', p: path(AN.node), x: ends });
  }
  const go0 = anaGo; anaGo = function (n) { theirs = { a: [], s: [] }; const r = go0.apply(this, arguments); drawTheirs(); if (share() && !(AN.retry && AN.retry.active)) sendGo(); return r; };
  const del0 = anaDelete; anaDelete = function () { const p = AN && AN.node.parent && share() ? path(AN.node) : null; const r = del0.apply(this, arguments); if (p) mine({ t: 'del', p }); return r; };
  const start0 = anaStart; anaStart = function () { const before = AN, r = quietly(() => start0.apply(this, arguments)); if (AN !== before && share()) { sendAll(); say(); } return r; };
  const review0 = startReview; startReview = function () { const r = review0.apply(this, arguments); if (share() && AN.reviewing) send({ t: 'busy', on: 1 }); return r; };
  const done0 = reviewDone; reviewDone = function () { const r = done0.apply(this, arguments); if (share()) { send({ t: 'busy' }); sendAll(); } return r; };
  const cancel0 = reviewCancel; reviewCancel = function () { const was = AN && AN.reviewing, r = cancel0.apply(this, arguments); if (was && share()) send({ t: 'busy' }); return r; };

  // ----- arrows and circles: your own are drawn as always, your friend's on a layer of their own -----
  let theirs = { a: [], s: [] }, last = '';
  const layer = marksEl.cloneNode(false); layer.id = 'marks2'; marksEl.after(layer);
  function drawTheirs() {
    drawArrowsTo(layer, theirs.a);
    for (const [i, color] of theirs.s) { const [x, y] = sqCenter(i), c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); for (const [k, v] of Object.entries({ cx: x, cy: y, r: 5.4, fill: 'none', stroke: color, 'stroke-width': 1, opacity: .85 })) c.setAttribute(k, v); layer.append(c); }
  }
  const marks0 = drawMarks; drawMarks = function () {
    marks0.apply(this, arguments); drawTheirs(); if (!share()) return;
    const o = { t: 'marks', a: marks.arrows.map(a => [a.from, a.to, a.color]), s: [...marks.squares] }, sig = JSON.stringify(o); if (sig === last) return; last = sig; send(o);
  };
  function setTheirs(d) {
    const sq = i => Number.isInteger(i) && i >= 0 && i < 64, col = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
    theirs = { a: (Array.isArray(d.a) ? d.a : []).slice(0, 60).filter(a => Array.isArray(a) && sq(a[0]) && sq(a[1]) && a[0] !== a[1] && col(a[2])).map(a => ({ from: a[0], to: a[1], color: a[2] })), s: (Array.isArray(d.s) ? d.s : []).slice(0, 64).filter(a => Array.isArray(a) && sq(a[0]) && col(a[1])) };
    drawTheirs();
  }
  // Draw: for a finger or a left button. The right button always draws
  boardEl.addEventListener('pointerdown', e => {
    if (!drawing || mode !== 'ana' || e.button) return; const i = sqAt(e); if (i === null) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (e.pointerId != null && boardEl.hasPointerCapture?.(e.pointerId)) boardEl.releasePointerCapture(e.pointerId); markStart = { i, color: markColor(e) };
  }, true);
  const setDraw = on => { drawing = on; document.body.classList.toggle('coDraw', on); };

  // ----- what arrives -----
  function hear(raw) {
    let d; try { d = typeof raw === 'string' && raw.length < 4e6 ? JSON.parse(raw) : null; } catch (e) {} if (!d || typeof d !== 'object' || !R) return;
    R.heard = Date.now();
    if (d.t === 'ka') return;
    if (d.t === 'bye') return stop(Name() + ' left the review. The board stays as it is.', true);
    if (d.t === 'full') return stop('Somebody else is already in that review.', true);
    if (d.t === 'hello') { R.name = cleanName(d.u); if (R.role === 'guest') { send({ t: 'hello', u: acctName() }); arrive(); } else arrive(); return; }
    if (!R.ready || mode !== 'ana' || !AN) { if (d.t === 'state' && R.role === 'guest') R.held = d; return; }
    if (d.t === 'chat') return Chat.receive(d);
    if (d.t === 'busy') { R.busy = !!d.on; say(); renderAna(); return; }
    if (d.t === 'marks') return setTheirs(d);
    if (d.t === 'ack') { R.done = Math.max(R.done, +d.n || 0); R.epoch = Math.max(R.epoch, +d.e || 0); return; }
    if (d.t === 'need') { if (R.role === 'host') sendAll(); return; }
    const host = R.role === 'host', waiting = !host && R.done < R.sent;
    if (d.t === 'sum') { if (!waiting && !(AN.retry && AN.retry.active) && d.e === R.epoch && d.h !== print() && R.asked !== d.h) { R.asked = d.h; send({ t: 'need' }); } return; }
    if (d.t === 'state') {
      if (!host) { if (waiting) return; R.epoch = +d.e || 0; }
      R.busy = false; const ok = quietly(() => unpack(d)); if (host) R.epoch++;
      if (host) send({ t: 'ack', n: +d.n || 0, e: R.epoch }); if (host && !ok) sendAll(); later(); say(); return;
    }
    if (d.t === 'go' && d.e === R.epoch) {
      quietly(() => {
        for (const p of (Array.isArray(d.x) ? d.x : []).slice(0, 200)) walkTo(p, true);
        const n = walkTo(d.p, true); if (!n) return;
        if (waiting || AN.retry && AN.retry.active || AN.judging) renderAna(); else if (n !== AN.node) { anaGo(n); if (n.san) Snd.forMove(n.san); } else renderAna();
      });
    }
    if (d.t === 'del' && d.e === R.epoch) quietly(() => { const n = walkTo(d.p); if (!n || !n.parent) return; let at = AN.node, inside = false; for (let k = at; k; k = k.parent) if (k === n) inside = true; go0(n); del0(); if (!inside && !waiting) anaGo(at); });
    if (host && d.n) { send({ t: 'ack', n: +d.n || 0, e: R.epoch }); later(); }
  }

  // ----- getting together -----
  const link = code => location.origin + location.pathname + '#review=' + code;
  const refuse = () => { if (window.blLock.on()) { window.blLock.say(); return true; } return false; };
  function fresh(role, code) { return { role, code, peer: null, conn: null, ready: false, name: '', epoch: 1, sent: 0, done: 0, busy: false, heard: 0, tries: 0, asked: null }; }
  function begin(role, code, then) {   // opens the line to the matchmaking service
    const me = R = fresh(role, code); say();
    const open = () => {
      if (R !== me) return; if (!PeerCtor) return stop('This browser could not start a shared review.', true);
      const peer = me.peer = role === 'host' ? new PeerCtor(ID + code) : new PeerCtor();
      peer.on('open', () => { if (R !== me) return; me.up = true; say(); if (then) { then(); then = null; } else if (role === 'guest' && !me.conn) dial(me); });
      peer.on('connection', c => { if (R !== me) return c.close(); if (me.conn && me.conn.open) { c.on('open', () => { c.send('{"t":"full"}'); setTimeout(() => c.close(), 400); }); return; } plug(me, c); });
      peer.on('disconnected', () => { if (R === me) try { peer.reconnect(); } catch (e) {} });
      peer.on('error', e => {
        if (R !== me) return;
        if (e.type === 'peer-unavailable') return me.ready ? again(me) : stop('That review is over, or the link is wrong.', true);
        if (!me.up) stop('Could not reach the matchmaking service. Check your internet connection and try again.', true);
      });
      if (role === 'guest') for (const ms of [7000, 14000]) setTimeout(() => { if (R === me && me.up && !me.ready && !(me.conn && me.conn.open)) dial(me); }, ms);   // a first try can get stuck
      if (role === 'guest') setTimeout(() => { if (R === me && !me.ready) stop('Could not connect to the review. Ask your friend for a new link.', true); }, 25000);
    };
    if (blLazy.wait('peer', open)) return; open();
  }
  const dial = me => { try { plug(me, me.peer.connect(ID + me.code, { reliable: true })); } catch (e) {} };
  function plug(me, c) {
    me.conn = c;
    const up = () => { if (R !== me || me.conn !== c) return; me.heard = Date.now(); me.tries = 0; if (me.role === 'host') send({ t: 'hello', u: acctName() }); say(); };
    if (c.open) up(); else c.on('open', up);
    c.on('data', x => { if (R === me && me.conn === c) hear(x); });
    c.on('close', () => { if (R === me && me.conn === c) lost(me); }); c.on('error', () => {});
  }
  function lost(me) {
    me.conn = null; me.busy = false; theirs = { a: [], s: [] }; drawTheirs(); Chat.sync();
    if (me.role === 'host') { say(); if (me.ready) toast(Name() + ' dropped off. The same link still works.', { ms: 5000 }); } else again(me);
  }
  function again(me) { if (me.tries++ > 12) return stop('The connection to the review was lost. The board stays as it is.', true); say(); setTimeout(() => { if (R === me && !(me.conn && me.conn.open)) { try { me.conn && me.conn.close(); } catch (e) {} dial(me); } }, 2500); }
  // Both sides know each other. Whoever is still in the finished game goes to the analysis board now
  function arrive() {
    const me = R, first = !me.ready, ready = () => {
      if (R !== me || mode !== 'ana' || !AN) return; me.ready = true; last = ''; closeDrawer();
      if (me.role === 'host') sendAll(); else { me.sent = me.done = 0; if (me.held) { const d = me.held; me.held = null; hear(JSON.stringify(d)); } }
      say(); Chat.sync(); if (first) toast('You and ' + name() + ' are looking at the same board now.', { ms: 4500 });
    };
    if (mode === 'ana' && AN && (me.role === 'host' || me.placed)) return ready();
    if (me.game && mode === 'net' && over) { goDlg.hidden = true; if (net) net.conn = null; analyzeCurrentGame().then(() => { me.placed = true; reviewCancel(); window.blGo('analysis'); ready(); }); return; }
    if (me.role === 'host') return stop('', false);   // the board is gone: a new game was started in the meantime
    me.placed = true; toBoard(ready);
  }
  function toBoard(then) {
    window.blGo('analysis'); if (mode === 'ana') return then();
    const t = setInterval(() => { if (mode === 'ana') { clearInterval(t); then(); } else if (cfmDlg.hidden) { clearInterval(t); stop('', false); } }, 80);   // a game in progress asks first
  }
  function stop(why, silent) {
    const me = R; if (!me) return; if (!silent) send({ t: 'bye' });
    R = null; clearTimeout(sumTimer); setDraw(false); theirs = { a: [], s: [] }; drawTheirs(); if (me.ready) Chat.clear(); Chat.sync(); say(); if (mode === 'ana' && AN) renderAna(); label();
    setTimeout(() => { try { me.conn && me.conn.close(); } catch (e) {} try { me.peer && me.peer.destroy(); } catch (e) {} }, 300);   // the goodbye has to get out first
    if (why) toast(why, { ms: 5000 });
  }
  function invite() {
    if (refuse()) return; if (R) return;
    if (!location.protocol.startsWith('http')) return toast('This works on the website, not from a file.');
    begin('host', makeCode());
  }
  function join(code) { if (refuse()) return; if (R) stop('', false); begin('guest', code.toUpperCase()); }

  // ----- right after an online game: ask the person you just played -----
  const canAsk = () => mode === 'net' && !!net && !!net.conn && net.conn.open && over && !alt.on && VAR === 'std' && log.length > 1 && !R;
  function ask() {
    if (!canAsk() || refuse()) return; const code = makeCode(), n = net;
    begin('host', code, () => { try { n.conn.send({ t: 'rvAsk', code }); } catch (e) {} toast('Asked ' + (cleanName(n.oppName) || 'your opponent') + ' to look at it together.'); });
    const me = R; me.game = true; label(); setTimeout(() => { if (R === me && !me.ready) stop('No answer. You can still analyze it on your own.', true); }, 45000);
  }
  let offer = null;
  const extras = netExtras; netExtras = function (d) {
    if (d.t === 'rvNo') { if (R && R.game && !R.ready) stop(oppN() + ' does not want to look at it. Fair enough.', true); return; }
    if (d.t !== 'rvAsk') return extras.apply(this, arguments);
    const code = String(d.code || ''), n = net, no = () => { offer = null; try { if (net === n && n.conn) n.conn.send({ t: 'rvNo' }); } catch (e) {} };
    if (!/^[A-Z2-9]{6}$/.test(code) || !over || alt.on || VAR !== 'std' || offer) return; if (window.blLock.on()) return no();
    if (R && R.game && !R.ready) stop('', true);   // both asked at once: the later question wins
    offer = toast(oppN() + ' wants to look at the game together.', { ms: 40000, actions: [{ label: 'Open the review', primary: true, fn: () => { offer = null; if (refuse()) return; if (mode !== 'net' || net !== n) return toast('That game is gone.'); begin('guest', code); R.game = true; label(); } }, { label: 'Not now', fn: no }] });
    setTimeout(() => { offer = null; }, 41000);
  };
  const askBtns = [button('Review together', ask, 'playBtn'), button('Review together', ask)]; askBtns[0].id = 'coAsk'; askBtns[1].id = 'coGo';
  $('anaBtn').after(askBtns[0]); $('goAnalyze').after(askBtns[1]);
  function label() { const wait = !!R && !!R.game && !R.ready && mode === 'net', on = canAsk() || wait; for (const b of askBtns) { b.hidden = !on; b.disabled = wait; b.textContent = wait ? 'Waiting\u2026' : 'Review together'; } }
  const card = showGameOver; showGameOver = function () { card.apply(this, arguments); label(); };

  // ----- the bar, and the parts of the page that change while you are together -----
  const bar = el('div'), words = el('span'), bCopy = button('Copy link', () => copyText(link(R.code), 'Link copied. Send it to your friend.')), bShare = button('Send', () => navigator.share({ title: 'Blunderland', text: 'Look at this game with me', url: link(R.code) }).catch(() => {})), bDraw = button('Draw', () => { setDraw(!drawing); say(); }), bEnd = button('Leave', () => stop('', false));
  bar.id = 'coBar'; words.setAttribute('role', 'status'); bar.append(words, bShare, bCopy, bDraw, bEnd); $('lbBar').before(bar);
  function say() {
    bar.hidden = !R || !!R.game && !R.ready; if (!R) { label(); return; }
    const on = live(), wait = R.role === 'host' && !on && R.up;
    const t = on ? (R.busy ? Name() + '\u2019s computer is checking the game\u2026' : 'Together with ' + name() + '.') : R.role === 'guest' ? (R.ready ? 'Reconnecting\u2026' : 'Opening the review\u2026') : !R.up ? 'Getting a link\u2026' : R.ready ? 'Waiting for ' + name() + ' to come back.' : 'Send your friend this link. It works while this page is open.';
    if (words.textContent !== t) words.textContent = t;
    bar.classList.toggle('live', on); bCopy.hidden = !wait; bShare.hidden = !wait || !navigator.share || !matchMedia('(pointer:coarse)').matches; bDraw.hidden = !on; bDraw.setAttribute('aria-pressed', String(drawing)); bEnd.textContent = on || R.ready ? 'Leave' : 'Cancel';
    label();
  }
  const put = () => { const b = $('lbBar'); if (b.previousElementSibling !== bar) b.before(bar); }; addEventListener('blmoved', () => setTimeout(put, 0));
  const draw0 = renderAna; renderAna = function () { draw0.apply(this, arguments); put(); $('coBtn').hidden = !!R || !!window.__acct?.watching(); if (R && R.busy) revBtn.disabled = true; };
  const box0 = renderReviewBox; renderReviewBox = function () { box0.apply(this, arguments); if (live() && !AN.reviewing) revBox.querySelector(':scope>button.primary')?.remove(); };   // practicing your mistakes is for one
  const update0 = update; update = function () { const r = update0.apply(this, arguments); if (R && R.ready && mode !== 'ana') stop('You left the shared review.', false); else if (R && !R.game && R.role === 'host' && mode !== 'ana') stop('', false); label(); return r; };
  $('coBtn').onclick = invite;

  // ----- talking -----
  const active = Chat.active, route = Chat.route, drawChat = Chat.render;
  Chat.active = function () { return mode === 'ana' ? live() && S.chat === 'full' : active.apply(this, arguments); };
  Chat.route = function (o) { return mode === 'ana' ? send(o) : route.apply(this, arguments); };
  Chat.render = function () { drawChat.apply(this, arguments); if (R && mode === 'ana') for (const w of chatEl.log.querySelectorAll('.chatMsg.them .who')) w.textContent = R.name || 'Friend'; };

  setInterval(() => {
    if (!R) return; if (window.blLock.on()) return stop('A Lichess game started, so the shared review is closed.', false);
    if (R.conn && R.conn.open) { send({ t: 'ka' }); if (R.heard && Date.now() - R.heard > 20000) { const c = R.conn; lost(R); try { c.close(); } catch (e) {} } }
  }, 4000);
  addEventListener('pagehide', () => { if (!R) return; if (R.role === 'host') send({ t: 'bye' }); else try { R.conn.close(); } catch (e) {} });   // a guest who reloads can open the link again

  // ----- a link: #review=CODE -----
  function fromLink() { const m = location.hash.match(/^#review=([A-Za-z0-9]{6})$/); if (!m) return false; history.replaceState(history.state, '', '#analysis'); join(m[1]); return true; }
  addEventListener('popstate', e => { if (/^#review=/.test(location.hash)) { e.stopImmediatePropagation(); fromLink(); } }, true);
  window.blTogether = { on: () => !!R && !R.game || live(), live };
  say(); fromLink();
})();
