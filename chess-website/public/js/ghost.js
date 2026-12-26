// Haunted boards: pieces that appear or vanish, clocks that jump, and visual pranks, as every player's page shows them.
// The server decides who may haunt a game (accounts/admin.js) and marks the game unrated before anything is sent.
//
// Online moves go straight between the two browsers, so both have to change the board at the same point in the game.
// The player whose turn it is applies the change and says so on the same direct line the moves use. The other player
// then checks with the server that the change is real before applying it, so nobody can haunt queens onto their own side.
(() => {
  'use strict';
  const $ = id => document.getElementById(id), root = document.documentElement;
  const OFF = 'blunderland.nopranks';
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
  const pieceName = p => (colorOf(p) === 'w' ? 'white ' : 'black ') + NAME[p.toLowerCase()];

  // ----- changes to the game itself -----
  let seq = -1, groups = [], done = new Set(), waiting = [], told = false, timer = 0;
  // everything is forgotten when a new game starts on this page
  function fresh() { if (seq !== gameSeq) { seq = gameSeq; groups = []; done = new Set(); waiting = []; told = false; } }
  const playing = () => (mode === 'net' || mode === 'cpu' || mode === 'two') && !alt.on && !!cur && !over && !result;
  // a rated game only accepts a change that the server filed under that same game. Another tab's online game is not this tab's business
  const rightGame = op => mode !== 'net' ? !op.gid : !!net && (op.gid === net.gid || !op.gid && !netKnown(net));
  // changes that a takeback has undone no longer count
  const live = () => { fresh(); groups = groups.filter(g => g.st === cur || log.some(e => e.prev === g.st)); return groups; };

  // the position after a change, or null when it does not fit
  function changed(op) {
    if (VAR !== 'std') return null;
    const b = cur.b.slice(), old = b[op.sq], other = cur.turn === 'w' ? 'b' : 'w';
    if (op.do === 'add') { if (old) return null; b[op.sq] = op.p; }
    else { if (!old || old.toUpperCase() === 'K') return null; b[op.sq] = ''; }
    let c = cur.c; if (op.sq === 63) c &= ~1; else if (op.sq === 56) c &= ~2; else if (op.sq === 7) c &= ~4; else if (op.sq === 0) c &= ~8;
    const st = { ...cur, b, c, ep: -1, half: 0 };
    if (att(b, kingSq(b, other), cur.turn)) return null;                 // the side that is not to move would stand in check
    return genLegal(st).length && !insufficient(b) ? st : null;          // never ends the game
  }
  function setPosition(st, op) {
    const g = live(), last = g[g.length - 1];
    if (last && last.st === cur) { last.st = st; last.ops.push(op); } else g.push({ n: log.length, st, ops: [op] });
    cur = st; keys[keys.length - 1] = posKey(cur); legalMoves = genLegal(cur); sel = null; premoves = []; drag = null; animMove = null;
  }
  function apply(op) {
    fresh(); done.add(op.id);
    let text;
    if (op.do === 'clock') {
      if (!ck) return;
      const left = ckRemain(op.side), want = Math.min(180 * 60000, Math.max(5000, left + op.sec * 1000));   // always leaves 5 seconds
      ck[op.side] += want - left;
      text = colorName(op.side) + '\u2019s clock ' + (want > left ? 'gained' : 'lost') + ' some time.';
    } else {
      const was = cur.b[op.sq], st = changed(op);
      if (!st) return;
      setPosition(st, op);
      text = op.do === 'add' ? 'A ' + pieceName(op.p) + ' appeared on ' + sqName(op.sq) + '.' : 'The ' + pieceName(was) + ' on ' + sqName(op.sq) + ' vanished.';
    }
    if (!told) { told = true; text += ' This board seems to be haunted' + (mode === 'net' ? ', so the game will not be rated or give XP.' : '.'); }
    toast('\u{1F47B} ' + text, { ms: 6000 });
    try { Snd.tone(620, .5, { to: 180, v: .3 }); } catch (e) {}
    clearMarks(); update();
    if (mode === 'net') saveNetGame(); else saveGame();
  }

  // apply what is waiting as soon as it is this page's turn to move
  function pump() {
    fresh();
    if (!playing()) waiting = [];
    while (waiting.length && playing() && !busy && (mode === 'two' || cur.turn === human)) {
      if (mode === 'net' && !(netReady && net.conn && net.conn.open)) break;
      const op = waiting.shift();
      if (done.has(op.id) || !rightGame(op)) continue;
      if (mode === 'net') net.conn.send({ t: 'haunt', id: op.id, n: log.length });
      apply(op);
    }
    if (!waiting.length) { clearInterval(timer); timer = 0; }
  }
  function add(op) {
    fresh();
    if (!playing() || done.has(op.id) || !rightGame(op)) return;
    waiting.push(op); if (!timer) timer = setInterval(pump, 150); pump();
  }

  async function lookup(id) {
    if (!/^[0-9a-f]{32}$/.test(String(id))) return null;
    for (let i = 0; i < 3; i++) {
      try { const r = await fetch('/api/haunt?id=' + id); if (r.ok) return (await r.json()).op; if (r.status < 500) return null; } catch (e) {}
      await sleepMs(400);
    }
    return null;
  }
  const groupsIn = v => (Array.isArray(v) ? v : []).slice(0, 200).map(g => ({ n: +g.n, ids: (Array.isArray(g.ids) ? g.ids : []).slice(0, 200) }));

  // Every message from the other player passes here first. While a change is being checked, later messages wait their turn.
  let held = null, passed = new WeakSet(), restore = [];
  function gate(d, next) {
    if (passed.has(d)) return false;
    if (held) { held.push([d, next]); return true; }
    if (alt.on || d.t !== 'haunt' && !(d.t === 'sync' && Array.isArray(d.haunt) && d.haunt.length)) return false;
    const my = net; held = [];
    (async () => {
      fresh();
      if (d.t === 'haunt') {
        const op = done.has(d.id) ? null : await lookup(d.id);
        if (net === my && op && playing() && rightGame(op) && cur.turn !== human && d.n === log.length && !done.has(op.id)) apply(op);
      } else {   // coming back after a lost connection: learn about changes this side missed
        const have = new Set(live().flatMap(g => g.ops.map(o => o.id))), out = [];
        for (const g of groupsIn(d.haunt)) {
          const ops = [];
          for (const id of g.ids) if (!have.has(id)) { const op = await lookup(id); if (op && net === my && rightGame(op)) ops.push(op); }
          if (ops.length) out.push({ n: g.n, ops });
        }
        restore = out;
      }
    })().catch(() => {}).then(() => {
      const q = held; held = null; passed.add(d);
      if (net !== my) return;
      if (d.t === 'sync') next(d);
      for (const [m, f] of q) f(m);   // a message that has to wait again lines up again, in order
    });
    return true;
  }
  // while recorded moves are replayed: put the changes back where they happened
  function replay() {
    if (alt.on || !restore.length) return;
    fresh();
    for (const g of restore) if (g.n === log.length && !g.used) {
      g.used = true;
      for (const op of g.ops) { done.add(op.id); const st = op.do === 'clock' ? null : changed(op); if (st) setPosition(st, op); }
    }
  }

  // ----- visual pranks: only looks, over in seconds -----
  const seconds = n => n * 1000;
  const FX = {
    flip:    { name: 'Upside down', what: 'The world turned upside down', ms: seconds(15) },
    wobble:  { name: 'Jelly', what: 'The board turned into jelly', ms: seconds(12), move: true },
    tiny:    { name: 'Tiny board', what: 'Everything shrank. Squint harder', ms: seconds(15) },
    disco:   { name: 'Disco', what: 'A disco opened on the board', ms: seconds(15), move: true },
    float:   { name: 'No gravity', what: 'Gravity stopped working', ms: seconds(15), move: true },
    ducks:   { name: 'Ducks', what: 'The army was replaced with ducks', ms: seconds(20) },
    blunder: { name: 'Giant ??', what: 'Something has reviewed your life choices', ms: seconds(4) },
    party:   { name: 'Confetti party', what: 'Somebody threw you a party', ms: seconds(5) }
  };
  const st = document.createElement('style');
  st.textContent = `
.boardWrap{transition:transform .7s cubic-bezier(.3,1.5,.5,1)}
html[data-prank="flip"] .boardWrap{transform:rotate(180deg)}
html[data-prank="tiny"] .boardWrap{transform:scale(.3)}
html[data-prank="wobble"] .boardWrap{animation:ghWobble 1.1s ease-in-out infinite}
html[data-prank="disco"] .boardWrap{animation:ghDisco 5s linear infinite}
html[data-prank="float"] #board .pc{animation:ghFloat 2.6s ease-in-out infinite}
html[data-prank="float"] #board .sq:nth-child(3n) .pc{animation-delay:-.9s}
html[data-prank="float"] #board .sq:nth-child(3n+1) .pc{animation-delay:-1.7s}
html[data-prank="ducks"] #board .pc{font-size:0!important;background-image:none!important}
html[data-prank="ducks"] #board .pc>*{opacity:0!important}
html[data-prank="ducks"] #board .pc::after{content:"\\1F986";position:absolute;inset:0;display:grid;place-items:center;font:calc(var(--bd)/12)/1 system-ui,sans-serif;opacity:1}
html[data-prank="ducks"] #board .pc:is(.b,[data-c="b"])::after{filter:brightness(.55)}
@keyframes ghWobble{0%,100%{transform:skew(0)}20%{transform:skew(4deg,2deg) scale(1.02,.97)}45%{transform:skew(-4deg,-1deg) scale(.97,1.02)}70%{transform:skew(2deg,-2deg) scale(1.01,.99)}}
@keyframes ghDisco{to{filter:hue-rotate(360deg)}}
@keyframes ghFloat{0%,100%{transform:translateY(0) rotate(-6deg)}50%{transform:translateY(-26%) rotate(8deg)}}
#ghStamp{position:fixed;inset:0;z-index:290;display:grid;place-items:center;pointer-events:none;font:900 min(60vw,60vh)/1 system-ui,sans-serif;color:#f0605d;text-shadow:0 12px 50px #000a;animation:ghStamp .45s cubic-bezier(.2,1.6,.4,1) both}
@keyframes ghStamp{from{transform:scale(3) rotate(-25deg);opacity:0}to{transform:rotate(-10deg);opacity:.9}}
@media (prefers-reduced-motion:reduce){#ghStamp{animation:none;transform:rotate(-10deg)}.boardWrap{transition:none}}`;
  document.head.appendChild(st);

  let on = null;
  function stop() {
    if (!on) return;
    clearTimeout(on.timer); if (on.note) on.note.close(); if (on.stamp) on.stamp.remove();
    delete root.dataset.prank; on = null;
  }
  function prank(fx, quiet) {
    if (!Object.prototype.hasOwnProperty.call(FX, fx)) return;
    try { if (!quiet && +localStorage.getItem(OFF) > Date.now()) return; } catch (e) {}
    const f = FX[fx]; if (f.move && calm()) return;
    stop(); on = {};
    if (fx === 'party') {
      try { Snd.win(); for (let i = 0; i < 4; i++) setTimeout(() => Confetti.fire(1.2), i * 700); } catch (e) {}
    } else if (fx === 'blunder') {
      const s = document.createElement('div'); s.id = 'ghStamp'; s.setAttribute('aria-hidden', 'true'); s.textContent = '??';
      document.body.appendChild(s); on.stamp = s; try { Snd.lose(); } catch (e) {}
    } else root.dataset.prank = fx;
    on.timer = setTimeout(stop, f.ms);
    if (quiet) return;
    fresh();
    const unrated = playing() && mode === 'net' && !told; if (unrated) told = true;
    on.note = toast('\u{1F47B} ' + f.what + '.' + (unrated ? ' This board seems to be haunted, so the game will not be rated or give XP.' : ''), { ms: Math.max(f.ms, 6000), actions: [
      { label: 'Make it stop', primary: true, fn: stop },
      { label: 'Not for a week', fn: () => { try { localStorage.setItem(OFF, String(Date.now() + 7 * 864e5)); } catch (e) {} stop(); toast('No visual pranks for a week. Coward.'); } }
    ]});
  }

  // ----- the panel button, for the account that has one -----
  let who = null, admin = false;
  const crown = (cls, text) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ownBtn ' + cls; b.textContent = text; b.title = 'Owner panel'; b.setAttribute('aria-label', 'Owner panel'); b.onclick = () => window.__ownerPanel && window.__ownerPanel(); return b; };
  function setAdmin(v) {
    admin = v;
    document.querySelectorAll('.ownBtn').forEach(b => b.remove());
    if (window.__ownerOff) window.__ownerOff(!v);
    if (!v) return;
    if (!window.__ownerPanel && !$('ownJs')) { const s = document.createElement('script'); s.id = 'ownJs'; s.src = 'js/admin.js'; document.head.appendChild(s); }
    if ($('acctBtn')) $('acctBtn').after(crown('iconBtn', '\u{1F451}'));
    const pr = document.querySelector('#blTop [data-page="profile"]'); if (pr) pr.before(crown('', '\u{1F451} Owner'));
  }

  window.__ghost = {
    FX, playing, gate, replay,
    fits: op => !!changed(op),
    preview: fx => prank(fx, true),
    // was this game changed? Such a game earns no XP or achievements. mark() is for a saved game that is opened again
    touched: () => { fresh(); return told || live().length > 0; },
    mark: () => { fresh(); told = true; },
    // for saving the game and for a player who reconnects
    saved: () => live().map(g => ({ n: g.n, ops: g.ops })),
    ids: () => live().map(g => ({ n: g.n, ids: g.ops.map(o => o.id) })),
    restore: v => { restore = Array.isArray(v) ? v.map(g => ({ n: g.n, ops: g.ops })) : []; },
    // a haunted game cannot be written as one list of moves, so it is recorded from the last change on. null when nothing changed
    tail() { const g = live().at(-1); return g ? { fen: toFen(g.st), start: g.st, log: log.slice(g.n) } : null; },
    // called whenever the signed-in player may have changed. The button is only a shortcut: the server checks every request.
    sync(user) {
      if (user === who) return;
      who = user; if (admin) setAdmin(false);
      if (user) fetch('/api/me', { credentials: 'same-origin' }).then(r => r.json()).then(m => { if (who === user) setAdmin(!!m.admin && m.user === user); }).catch(() => { if (who === user) who = null; });
    },
    message(m) {
      if (m.t === 'say') toast('\u{1F4E3} ' + String(m.from || 'Blunderland').slice(0, 24) + ': ' + String(m.text || '').slice(0, 200), { ms: 15000 });
      else if (m.op && m.op.do === 'fx') prank(String(m.op.fx));
      else if (m.op) add(m.op);
    }
  };
})();
