// Puzzle Royale on the screen. The server keeps the solution to itself until a round is over: it is told every move and answers with the reply.
(() => {
  'use strict';
  const X = window.blPartyRooms, R = window.blBug, { el, button, row, name, send, now, many } = X;
  const secs = ms => (ms / 1000).toFixed(1) + ' s', nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  let V = null, pend = null, over = '', key = '', shown = null, step = 0, beep = 0;   // pend: { round, i, u }. shown: how many moves of the line are on the board
  const B = window.blPartyBoard({ label: 'Puzzle', move: u => go(u) });
  const root = el('div', 'ryPage'), big = el('h3', 'ryBig'), say = el('p', 'rySay'), bar = el('div', 'pgMeter ryBar'), fill = el('i'), xp = el('p', 'paXp'), field = el('div', 'ryField'), acts = row('bgActs'), cover = el('div', 'ryCover'), stage = row('ryStage', B.el, cover); bar.append(fill); bar.setAttribute('aria-hidden', 'true'); say.setAttribute('role', 'status');
  root.append(stage, row('ryRight', big, bar, say, xp, field, acts));
  const alive = id => V.g.alive.includes(id), me = () => V.you, who = id => V.g.all.find(p => p.id === id)?.name || '', inIt = () => V.g.all.some(p => p.id === me());
  const list = l => l.map((id, i) => (i ? i === l.length - 1 ? ' and ' : ', ' : '') + (id === me() ? 'you' : who(id))).join(''), cap = t => t[0].toUpperCase() + t.slice(1);

  function news(v, was) {
    V = v; if (!v.g) { pend = null; key = ''; return; }
    const g = v.g, k = v.id + '|' + g.round + '|' + g.stage; if (pend && (pend.round !== g.round || g.stage !== 'solve' || (g.puz && g.puz.line.length > pend.i) || g.solved[me()] || g.miss[me()] > pend.miss)) { if (g.stage === 'solve' && g.miss[me()] > pend.miss) { Snd.bad(); wrong(); } else if (g.solved[me()]) Snd.good(); pend = null; }
    if (k !== key) {
      const first = !key; key = k; clearTimeout(step);
      if (g.stage === 'ready') { shown = null; beep = 0; if (g.round === 1 && !first) Snd.tick(); }
      if (g.stage === 'solve') { shown = null; Snd.go(); }
      if (g.stage === 'told') { if (g.fell.includes(me())) Snd.lose(); answer(); }
    }
    const id = v.id + g.all.length + g.round + g.stage; if (v.state === 'over' && over !== id && was && was.state === 'play') { over = id; if (alive(me())) { Snd.win(); if (X.visible()) Confetti.fire(1); } if (inIt()) window.blStreakHit?.(); }
  }
  let red = null; function wrong() { red = pend && R.at(pend.u.slice(2)); }
  function answer() {   // the rest of the solution, move by move
    const p = V.g.puz, n = shown || 1; if (!p) return; shown = V.g.solved[me()] ? p.line.length : Math.min(n, p.line.length);
    const more = () => { if (!V || !V.g || V.g.stage !== 'told' || shown >= p.line.length) return; shown++; draw(); step = setTimeout(more, 750); }; step = setTimeout(more, 900);
  }
  function position(n) { let s = R.read(V.g.puz.fen); for (const u of V.g.puz.line.slice(0, n)) { const m = R.find(s, u); if (!m) break; s = R.make(s, m); } return s; }
  function go(u) { const g = V.g; if (pend || g.stage !== 'solve' || now() < g.lock) return; pend = { round: g.round, i: g.puz.line.length, u, miss: g.miss[me()] || 0 }; if (!send('try', { round: g.round, move: u })) pend = null; else Snd.move(); draw(); setTimeout(p => { if (pend === p) { pend = null; draw(); } }, 5000, pend); }

  function draw() {
    if (!V || !V.g) return; const g = V.g, can = g.stage === 'solve' && alive(me()) && !g.solved[me()], frozen = can && now() < g.lock;
    if (g.puz) {
      const total = g.puz.line.length, n = g.stage === 'told' && shown != null ? shown : total; if (g.stage !== 'told') shown = n; let s = position(n), last = g.puz.line[n - 1], turn = R.read(g.puz.fen).turn === 'w' ? 'b' : 'w', count = n;
      if (pend && pend.i === n) { const m = R.find(s, pend.u); if (m) { s = R.make(s, m); last = pend.u; count = n + 1; } }
      B.show({ s, last, n: g.round * 100 + count, me: can ? turn : '', flip: turn === 'b', live: can && !frozen && !pend });
      if (red != null) { B.no(red); red = null; }
    } else B.show({ s: R.read('8/8/8/8/8/8/8/8 w - - 0 1'), last: '', n: 0, me: '', flip: false, live: false });
    words(); players(); buttons();
  }
  const canThrow = () => inIt() && !alive(me());
  let was = '';
  function words() {
    if (!V || !V.g) return; const g = V.g, left = Math.max(0, g.until - now()), over = V.state === 'over', lock = g.lock - now(), playing = alive(me()), done = g.solved[me()] != null; let a = '', b = '', c = '';
    if (over) { const w = g.alive; a = w.length === 1 ? (w[0] === me() ? 'You survived' : who(w[0]) + ' wins') : w.length ? 'Nobody blinked first' : 'Nobody wins'; const mine = g.out.find(o => o.id === me()); b = w.length > 1 ? cap(list(w)) + ' share it, because nobody solved a thing for three rounds.' : w[0] === me() ? 'Everybody else was slower. Tell them. Often.' : mine ? 'You came ' + nth(mine.place) + ' of ' + g.size + '. ' + (mine.place === 2 ? 'So close. Which is another word for no.' : mine.place === g.size ? 'First one out. The chair was still warm.' : 'Respectable. Forgettable.') + (w.length === 1 ? ' The winner is still in tomato range.' : '') : ''; const e = X.xp(); if (xp.textContent !== e) xp.textContent = e; }
    else if (g.stage === 'ready') { const s = Math.ceil(left / 1000); a = 'Round ' + g.round; b = many(g.alive.length, 'player') + ' left. ' + (g.alive.length === 2 ? 'The final. First to solve wins.' : 'The slowest one goes.'); c = String(Math.min(3, Math.max(1, s))); if (s !== beep && s <= 3) { beep = s; if (X.visible()) Snd.tick(); } }
    else if (g.stage === 'solve') { a = !playing ? 'You are out' : done ? 'Solved in ' + secs(g.solved[me()]) : R.read(g.puz.fen).turn === 'w' ? 'Black to move' : 'White to move'; b = !playing ? 'Watch the others suffer.' + (canThrow() ? ' Press a survivor to throw a tomato.' : '') : done ? 'Safe, as long as somebody is slower.' : lock > 0 ? 'Wrong. Frozen for ' + Math.ceil(lock / 1000) + '.' : 'Find the best move. ' + (g.puz.n > 2 && g.puz.line.length > 1 ? 'Keep going, there is more.' : ''); if (lock > 0 && playing && !done) c = String(Math.ceil(lock / 1000)); }
    else { const f = g.fell; a = !f.length ? 'Nobody is out' : f.includes(me()) ? 'You are out' : f.length === 1 ? who(f[0]) + ' is out' : many(f.length, 'player') + ' out'; const why = g.out.find(o => f.includes(o.id))?.why; b = !f.length ? 'Nobody solved it. How comforting.' : why === 'left' ? 'Left the room. Coward.' : why === 'time' ? 'Time ran out on ' + list(f) + '.' : f.includes(me()) ? 'Slowest of the bunch. It happens to the best, and also to you.' : 'Too slow. Here is the answer.'; }
    if (big.textContent !== a) big.textContent = a; if (say.textContent !== b) say.textContent = b; say.hidden = !b; xp.hidden = !over || !X.xp(); if (cover.textContent !== c) cover.textContent = c; cover.classList.toggle('on', !!c); cover.classList.toggle('ice', g.stage === 'solve');
    const f = over ? 0 : g.stage === 'solve' ? left / g.solve : g.stage === 'ready' ? 1 : 0; fill.style.width = 100 * f + '%'; bar.classList.toggle('low', g.stage === 'solve' && left < 10000); bar.style.visibility = g.stage === 'told' ? 'hidden' : ''; bar.hidden = over;
    const st = frozenNow(); if (st !== was) { was = st; if (g.stage === 'solve') draw(); }
  }
  const frozenNow = () => V && V.g && V.g.lock > now() ? '1' : '';
  let sign = '';
  function players() {
    const g = V.g, over = V.state === 'over', s = JSON.stringify([g.all, g.out, g.alive, g.solved, g.miss, g.stage, V.people.map(p => [p.uid, p.away]), over, canThrow()]); if (s === sign) return; sign = s; const had = field.contains(document.activeElement) ? document.activeElement.dataset.id : '';
    const rank = p => alive(p.id) ? g.solved[p.id] ?? 1e8 : 1e9 + g.out.find(o => o.id === p.id).place; field.classList.toggle('over', over);
    field.replaceChildren(...[...g.all].sort((a, b) => over ? rankOver(a) - rankOver(b) : rank(a) - rank(b)).map(p => {
      const out = g.out.find(o => o.id === p.id), done = g.solved[p.id], fell = g.fell.includes(p.id), bot = typeof p.id === 'string', person = V.people.find(x => x.uid === p.id), miss = g.miss[p.id] || 0;
      const text = over ? (out ? nth(out.place) : '\uD83D\uDC51 1st') : out ? (fell && g.stage === 'told' ? 'Out' : 'Out in round ' + out.round) : done != null ? '\u2713 ' + secs(done) : g.stage === 'solve' ? (miss ? many(miss, 'mistake') : person && person.away ? 'gone?' : 'thinking') : g.stage === 'told' ? 'not solved' : 'ready';
      const card = row('ryOne' + (p.id === me() ? ' you' : '') + (out && !over ? ' out' : '') + (fell && !over ? ' fell' : '') + (done != null && !out ? ' done' : ''), X.face(bot ? { bot: p.id, mood: out && !over ? 'sad' : done != null || over && !out ? 'happy' : 'calm' } : { name: p.name }), row('', name(p.name), el('small', '', text))); if (!canThrow() || out) { card.dataset.id = p.id; return card; }
      const b = button(card.className + ' ryAim', undefined, () => throwAt(p.id)); b.append(...card.childNodes, el('i', '', '\uD83C\uDF45')); b.lastChild.setAttribute('aria-hidden', 'true'); b.setAttribute('aria-label', 'Throw a tomato at ' + p.name + ', ' + text); b.dataset.id = p.id; return b;
    }));
    if (had) [...field.children].find(x => x.dataset.id === had)?.focus({ preventScroll: true });
  }
  let thrown = 0;
  function throwAt(id) { const t = Date.now(); if (t - thrown < 750) return; thrown = t; send('toss', { to: id }); }
  function tossed(m) {   // on the card of whoever it was meant for, and at the edge of the board for that player
    if (!V || !V.g || !X.visible() || !S.crowd && m.to === me()) return; const by = cleanName(m.by) || 'Somebody', on = [...field.children].find(x => x.dataset.id === String(m.to));
    if (on) window.blCrowd.fly(0, on, by, true); if (m.to === me()) window.blCrowd.fly(0, B.el, by, true);
  }
  const rankOver = p => alive(p.id) ? 1 : V.g.out.find(o => o.id === p.id).place;
  let bsign = '';
  function buttons() { const s = V.id + V.state + V.host; if (s === bsign) return; bsign = s; const again = button('primary', 'Play again', () => send('again')); acts.replaceChildren(...(V.state === 'over' ? [again] : []), button('', 'Leave', X.leave)); if (V.state === 'over' && X.visible()) again.focus({ preventScroll: true }); }
  setInterval(() => { if (V && V.g && X.visible()) words(); }, 100);

  X.add('royale', { el: root, news, tossed, stop() { clearTimeout(step); V = null; key = ''; }, draw(v) { if (!V) { V = v; } draw(); }, refused(m) { if (m.do === 'try') { pend = null; draw(); } } });
  X.begin();
})();
