// Bughouse on the screen: your board, your partner's board, and the bots of the room, which think in the browser of one of the players.
// js/party.js has the room and the connection, js/party-board.js the boards, js/bug-rules.js the rules. Seats: see accounts/party.js.
(() => {
  'use strict';
  const X = window.blPartyRooms, R = window.blBug, { el, button, row, name, send, now } = X;
  const boardOf = s => s >> 1, colorOf = s => s === 0 || s === 3 ? 'w' : 'b', at = (b, c) => [0, 1, 2, 3].find(s => boardOf(s) === b && colorOf(s) === c), MARK = '\uFE0E';
  const SAY = [['\u265F' + MARK, 'Get me a pawn', 'I need a pawn'], ['\u265E' + MARK, 'Get me a knight', 'I need a knight'], ['\u265D' + MARK, 'Get me a bishop', 'I need a bishop'], ['\u265C' + MARK, 'Get me a rook', 'I need a rook'], ['\u265B' + MARK, 'Get me a queen', 'I need a queen'],
    ['Wait', '', 'Wait, don\u2019t move yet'], ['Go!', '', 'Go, go, go!'], ['Trade', '', 'Trade everything you can'], ['Don\u2019t trade', '', 'Don\u2019t give them any pieces'], ['Sorry', '', 'Sorry. That was me']];
  let V = null, me = 0, pend = null, talk = 0, over = '', begun = '';   // me: the seat this page looks from. pend: a move that the server has not confirmed yet
  const pos = b => R.read(V.g.st[b]);

  // ----- the page -----
  const root = el('div', 'bgPage'), sides = [0, 1].map(k => {   // 0: your own board, 1: your partner's
    const B = window.blPartyBoard({ label: k ? 'Your partner\u2019s board' : 'Your board', move: u => play(u) }), bar = () => { const n = el('span', 'bgName'), c = el('span', 'bgClock'), p = el('span', 'bgHand'); return Object.assign(row('bgBar', n, p, c), { n, c, p }); };
    const top = bar(), low = bar(); return { B, top, low, box: row('bgSide' + (k ? ' two' : ''), top, B.el, low) };
  });
  const note = el('div', 'bgNote'), bubble = el('p', 'bgBubble'), says = row('bgSays'), acts = row('bgActs'), result = row('bgResult'); note.setAttribute('role', 'status'); bubble.setAttribute('role', 'status'); bubble.hidden = true; says.setAttribute('role', 'group'); says.setAttribute('aria-label', 'Tell your partner');
  SAY.forEach(([t, title, full], i) => { const b = button(i < 5 ? 'piece' : '', t, () => { send('say', { n: i }); b.disabled = true; setTimeout(() => { b.disabled = false; }, 1500); }); b.title = title || full; b.setAttribute('aria-label', title || full); says.append(b); });
  sides[1].box.append(bubble); root.append(sides[0].box, row('bgRight', sides[1].box, note, result, says, acts));

  function news(v, was) {
    V = v; if (!v.g) { stop(); return; }
    me = v.seat >= 0 ? v.seat : 0; const id = v.id + v.g.began;
    if (begun !== id) { begun = id; pend = null; over = v.state === 'over' ? id : ''; bubble.hidden = true; if (v.state === 'play') { try { Snd.go(); } catch (e) {} } }
    if (pend) { if (v.state !== 'play' || v.g.n[pend.b] > pend.n) pend = null; else apply(); }   // news from the other board can be older than the move just made
    else if (was && was.g && was.g.began === v.g.began) for (const b of [0, 1]) if (v.g.n[b] > was.g.n[b] && b === boardOf(me) && X.visible()) sound(b, was.g.st[b], v.g.last[b]);
    if (v.state === 'over' && over !== id) { over = id; finished(); }
    if (v.state === 'over') halt(); else think();
  }
  function sound(b, before, u) { try { const s = R.read(before), m = R.find(s, u), n = m && R.make(s, m); if (n) Snd.forMove((n.got ? 'Nx' : 'N') + 'e4' + (R.check(n) ? '+' : '')); } catch (e) {} }
  function finished() {
    const g = V.g, mine = V.seat >= 0; pend = null;
    if (mine) { const won = g.res.team === V.seat % 2; if (won) { Snd.win(); if (X.visible()) Confetti.fire(1); } else Snd.lose(); if (g.n[boardOf(V.seat)] >= 10 || g.res.why === 'mate') window.blStreakHit?.(); }
  }
  function apply() { const g = V.g, s = R.read(g.st[pend.b]), m = R.find(s, pend.u); if (!m) { pend = null; return; } const c = s.turn, t = now(); g.st[pend.b] = R.text(R.make(s, m)); g.clk[pend.b][c] -= Math.max(0, pend.t - g.since[pend.b]); g.since[pend.b] = Math.min(t, pend.t); g.last[pend.b] = pend.u; g.n[pend.b]++; }
  function play(u) {
    const b = boardOf(me); if (!V || V.state !== 'play' || V.seat < 0 || pend) return; if (now() < V.g.began) return;
    pend = { b, u, n: V.g.n[b], t: now() }; sound(b, V.g.st[b], u); const before = structuredClone(V.g); if (!send('move', { seat: me, move: u })) { pend = null; V.g = before; } else apply(); draw();
  }

  // ----- drawing -----
  const need = () => { const g = V.g, s = pos(boardOf(me)); return V.state === 'play' && V.seat >= 0 && s.turn === colorOf(me) && !R.legal(s).length; };
  function draw() {
    if (!V || !V.g) return; const g = V.g, mine = V.seat >= 0, live = V.state === 'play' && now() >= g.began;
    sides.forEach((x, k) => {
      const b = k ? 1 - boardOf(me) : boardOf(me), low = k ? me ^ 2 : me, c = colorOf(low), hi = at(b, c === 'w' ? 'b' : 'w'), s = pos(b);
      x.B.show({ s, last: g.last[b], n: g.n[b], me: mine && !k ? c : '', flip: c === 'b', live: live && !k && mine && !pend });
      for (const [bar, seat] of [[x.top, hi], [x.low, low]]) {
        const p = V.seats[seat] || {}, sub = p.sub ? ' (a bot, for now)' : '', role = !mine ? '' : seat === me ? 'you' : seat === (me ^ 2) ? 'partner' : '', sign = g.names[seat] + sub + role + (p.bot || p.sub || '');
        if (bar.dataset.s !== sign) { bar.dataset.s = sign; bar.n.replaceChildren(X.face(p.bot || p.sub ? p : { name: g.names[seat] }), row('', name(g.names[seat]), role || sub ? el('small', '', role + sub) : '')); }
        bar.b = b; bar.k = colorOf(seat); bar.classList.toggle('turn', V.state === 'play' && s.turn === bar.k); const h = x.B.pocket(bar.k); if (h.parentNode !== bar.p) bar.p.replaceChildren(h);
      }
    });
    clocks(); words();
  }
  function clocks() {
    if (!V || !V.g) return; const g = V.g, t = now();
    for (const x of sides) for (const bar of [x.top, x.low]) { const s = pos(bar.b), left = Math.max(0, g.clk[bar.b][bar.k] - (V.state === 'play' && s.turn === bar.k ? Math.max(0, t - g.since[bar.b]) : 0)), text = fmtClock(left); if (bar.c.textContent !== text) bar.c.textContent = text; bar.c.classList.toggle('low', left < 20000); }
  }
  let told = '';
  function words() {
    const g = V.g, t = now(), wait = Math.ceil((g.began - t) / 1000), mine = V.seat >= 0, team = V.seat % 2, last = V.state === 'over';
    const text = last ? '' : wait > 0 ? 'Starts in ' + wait : !mine ? 'You are watching.' : need() ? (R.check(pos(boardOf(me))) ? 'You are in check with no way out, except a piece from your partner. Beg.' : 'You have no move. Wait for a piece from your partner.') : pos(boardOf(me)).turn === colorOf(me) ? 'Your move.' : 'Waiting for ' + g.names[at(boardOf(me), colorOf(me) === 'w' ? 'b' : 'w')] + '.';
    if (note.textContent !== text) note.textContent = text; note.hidden = !text; note.classList.toggle('go', !last && mine && wait <= 0 && pos(boardOf(me)).turn === colorOf(me)); says.hidden = last || !mine;
    const sign = V.id + V.state + (g.res ? g.res.at : '') + V.seat + V.host + X.xp(); if (sign === told) return; told = sign;
    if (!last) { result.hidden = true; acts.replaceChildren(mine ? button('', 'Resign', async () => { if (await confirmDialog({ title: 'Resign?', text: 'Your partner loses too. They may have been winning.', ok: 'Resign', cancel: 'Play on', danger: true })) send('resign'); }) : '', button('', 'Leave', X.leave)); return; }
    const r = g.res, win = [r.team, r.team + 2].map(s => g.names[s]).join(' and '), who = r.team === 0 ? [1, 3] : [0, 2], fell = who.find(s => boardOf(s) === r.board), did = r.why === 'resign' ? r.by ?? fell : fell, loser = did === V.seat ? 'You' : g.names[did];
    const how = r.why === 'mate' ? loser + (did === V.seat ? ' were' : ' was') + ' checkmated on board ' + (r.board + 1) + '.' : r.why === 'time' ? loser + ' ran out of time on board ' + (r.board + 1) + '.' : loser + ' resigned.';
    const line = !mine ? '' : r.team === team ? (boardOf(V.seat) === r.board ? 'You did that. Well, mostly.' : 'Your partner carried you. Say thank you.') : fell === V.seat ? 'Your partner would like a word.' : 'Not your fault. Say it louder.';
    result.hidden = false; result.replaceChildren(el('h3', '', !mine ? win + ' win' : r.team === team ? 'Your team wins' : 'Your team loses'), el('p', '', how + (line ? ' ' + line : '')), ...(X.xp() ? [el('p', 'paXp', X.xp())] : [])); const again = button('primary', 'Again, colors swapped', () => send('again')); acts.replaceChildren(again, button('', 'Leave', X.leave)); if (X.visible() && mine) again.focus({ preventScroll: true });
  }
  function said(m) { if (!SAY[m.n] || !V || !V.g) return; bubble.textContent = '\u201C' + SAY[m.n][2] + '\u201D'; bubble.hidden = false; clearTimeout(talk); talk = setTimeout(() => { bubble.hidden = true; }, 6000); try { Snd.tick(); } catch (e) {} }

  // ----- the bots. Only the page the server picked gets V.drive -----
  const POWER = [[1, 330, 60], [2, 170, 150], [2, 70, 250], [3, 20, 400], [3, 0, 700]];   // by tier (js/bot-cast.js): how deep, how badly it judges, how long it thinks
  let brain = null, ask = 0; const plans = new Map(), waiting = new Map();   // seat -> { key, timer }
  const worker = () => { if (brain) return brain; brain = new Worker('js/bug-rules.js'); brain.onmessage = e => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); f?.(e.data.move); }; brain.onerror = () => { brain = null; waiting.clear(); plans.clear(); }; return brain; };
  function halt() { for (const p of plans.values()) clearTimeout(p.timer); plans.clear(); }
  function stop() { halt(); waiting.clear(); brain?.terminate(); brain = null; }
  function think() {
    const list = V.state === 'play' && V.drive || [];
    for (const [seat, p] of plans) if (!list.some(d => d.seat === seat)) { clearTimeout(p.timer); plans.delete(seat); }
    for (const d of list) {
      const b = boardOf(d.seat), s = pos(b), old = plans.get(d.seat), key = V.g.began + '|' + V.g.n[b]; if (s.turn !== colorOf(d.seat)) { if (old) { clearTimeout(old.timer); plans.delete(d.seat); } continue; }
      if (old && old.key === key && (!old.stuck || old.stuck === V.g.st[b])) { if (old.wait && !d.wait) { clearTimeout(old.timer); plans.delete(d.seat); } else continue; }
      const cast = window.blCast.by(d.bot), left = left1(b, s.turn), slow = Math.min(left / 30, (700 + Math.random() * 2600) * cast.tempo * (V.g.n[b] < 6 ? .6 : 1) * Math.min(1.5, .5 + V.min / 5)), sit = d.wait && left > 20000 ? d.wait - now() : 0;
      const plan = { key, wait: sit > 0, timer: setTimeout(run, Math.max(V.g.began - now(), 0) + Math.max(150, slow, sit), d.seat, key, cast) }; plans.set(d.seat, plan);
    }
  }
  const left1 = (b, c) => V.g.clk[b][c] - Math.max(0, now() - V.g.since[b]);
  function run(seat, key, cast) {
    const plan = plans.get(seat), b = boardOf(seat); if (!plan || plan.key !== key || V.state !== 'play') return;
    const text = V.g.st[b], [depth, noise, ms] = POWER[cast.tier], d = (V.drive || []).find(x => x.seat === seat), id = ++ask;
    waiting.set(id, u => { const p = plans.get(seat); if (p !== plan || V.state !== 'play') return; if (!u) { p.stuck = text; if (V.g.st[b] !== text) think(); return; } plan.sent = now(); send('move', { seat, move: u }); });
    worker().postMessage({ id, text, o: { depth, noise, ms: Math.min(ms, left1(b, colorOf(seat)) / 12), want: d && d.want } });
  }
  // a move that got lost on the way is thought about again
  setInterval(() => { if (V && V.state === 'play') for (const [seat, p] of plans) if (p.sent && now() - p.sent > 4000) { plans.delete(seat); think(); } }, 1000);
  setInterval(() => { if (V && V.g && V.kind === 'bug' && X.visible() && V.state === 'play') { const t = now(); if (V.g.began > t - 400 && V.g.began < t) draw(); clocks(); words(); } }, 100);

  X.add('bug', { el: root, news, said, stop() { stop(); V = null; }, draw(v) { if (!V) { V = v; me = v.seat >= 0 ? v.seat : 0; } draw(); }, refused(m) { if (m.do === 'move') { pend = null; halt(); } } });
})();
