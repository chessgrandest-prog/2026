// Watching the top game of a tournament on its page, live. Moves come over the live connection (accounts/hub.js), so nothing is asked again
// and again. A game is shown only while both of its players allow watching. js/tournaments.js decides where the panel goes.
window.blTourWatch = (() => {
  'use strict';
  const { el, button } = window.blPuzzlePage;
  let id = '', order = [], me = '', visible = false, plain = true;   // the tournament on the screen, and its games from most to least interesting
  let now = null;    // the game being shown: { m: the last message, t: when it came, over }
  let none = '', asked = 0, again = 0, passed = [];   // passed: games the watcher already skipped
  const live = o => window.__acct.live(o), big = () => window.__acct.tourWatched(), friend = () => window.__acct.watching() && !big();

  // ----- the panel -----
  const root = el('section', 'toWatch'), title = el('h3', '', 'Top game'), dot = el('span', 'toLive', 'LIVE'), board = el('div', 'pgBoard'), say = el('p', 'pgCount'), acts = el('div', 'toWatchActs');
  const bar = () => { const d = el('div', 'toBar'), n = el('span', 'toName'), c = el('span', 'toTick'); d.append(n, c); return Object.assign(d, { n, c }); };
  const top = bar(), low = bar(), head = el('div', 'toWatchHead'), stage = el('div', 'toStage');
  const bigger = button('', 'Big board', () => { if (now) { const k = now.m.game.clk; window.__acct.watchTour({ ...now.m, game: { ...now.m.game, clk: k && { ...k, ago: (k.ago || 0) + performance.now() - now.t } } }); } });
  const next = button('', 'Next game', () => { if (now) passed = [...passed.filter(n => n !== now.m.game.white), now.m.game.white]; ask(true); });
  const swap = button('', 'Watch this instead', () => { window.__acct.stopWatching(); ask(true); });
  head.append(title, dot); acts.append(bigger, next, swap); stage.append(top, board, low); root.append(head, stage, say, window.blCrowd.buttons(), acts); board.setAttribute('role', 'img');
  const throws = root.querySelector('.crThrow');

  function cells(fen) { const out = []; for (const c of fen.replace(/\//g, '')) if (/\d/.test(c)) for (let i = 0; i < +c; i++) out.push(''); else out.push(c); return out.length === 64 ? out : null; }
  const sq = s => (8 - +s[1]) * 8 + s.charCodeAt(0) - 97, put = (x, i) => { x.style.left = (i & 7) * 12.5 + '%'; x.style.top = (i >> 3) * 12.5 + '%'; return x; };
  let shown = '';
  function draw() {
    const g = now && now.m.game, on = !!g && !friend(); stage.hidden = throws.hidden = dot.hidden = !on; dot.classList.toggle('off', !!now?.over); dot.textContent = now?.over ? 'OVER' : 'LIVE';
    bigger.hidden = !on || !plain; next.hidden = !on || !now.m.more && !now.over; swap.hidden = !friend(); acts.hidden = bigger.hidden && next.hidden && swap.hidden;
    say.textContent = friend() ? 'You are already watching ' + window.__acct.watching() + '.' : !on ? none || 'Looking for a game\u2026' : now.over ? now.over : ''; say.hidden = !say.textContent;
    if (!on) return;
    top.n.textContent = g.black; low.n.textContent = g.white; clocks();
    const last = g.ucis.at(-1) || '', sign = g.fen + last; if (sign === shown) return; shown = sign;
    const c = cells(g.fen); if (!c) return;
    const marks = [last.slice(0, 2), last.slice(2, 4)].filter(s => /^[a-h][1-8]$/.test(s)).map(s => put(el('i', 'toLast'), sq(s)));
    board.replaceChildren(...marks, ...c.flatMap((p, i) => { if (!p) return []; const s = put(el('span'), i); s.append(pieceEl(p)); return [s]; }));
    board.setAttribute('aria-label', g.white + ' against ' + g.black + ', ' + (last ? 'after ' + g.ucis.length + ' half moves' : 'no moves yet'));
  }
  function clocks() {
    const k = now && now.m.game.clk; for (const [b, c] of [[low, 'w'], [top, 'b']]) {
      const t = !k ? '' : fmtClock(Math.max(0, k[c] - (!now.over && k.side === c ? (k.ago || 0) + performance.now() - now.t : 0))); if (b.c.textContent !== t) b.c.textContent = t;
      b.classList.toggle('turn', !!k && !now.over && k.side === c);
    }
  }

  // ----- asking -----
  const wanted = () => !!id && visible && order.length > 0 && !friend();
  function ask(quick) {
    if (!wanted() || !quick && Date.now() - asked < 3000) return;
    asked = Date.now(); again = Infinity; const first = order.filter(n => !passed.includes(n));
    if (!live({ t: 'tour_watch', id, order: [...first, ...passed.filter(n => order.includes(n))] })) again = Date.now() + 3000;
  }
  function stop() { if (now || none) { now = null; none = ''; shown = ''; if (!big() && !friend()) live({ t: 'unwatch' }); } }

  // Called whenever the page is drawn. Gives the panel, or null when there is nothing to watch in this tournament
  function panel(t) {
    me = acctName(); if (t.status !== 'on' || t.kind === 'puzzle' || t.variant === 'fog' || !me) return null;
    if (id !== t.id) { stop(); id = t.id; passed = []; }
    plain = t.variant === 'std'; const place = new Map(t.table.map(r => [r.name, r.place])), score = g => { const a = [place.get(g.white) || 99, place.get(g.black) || 99].sort((x, y) => x - y); return a[0] * 100 + a[1]; };
    const list = t.games.filter(g => g.live && g.white !== me && g.black !== me).sort((a, b) => score(a) - score(b)).map(g => g.white), news = list.join() !== order.join(); order = list;
    passed = passed.filter(n => order.includes(n)); if (!order.length && !now) return null;
    if (news && !now && order.length) again = Math.min(again, Date.now() + 1500);
    draw(); return root;
  }
  // every second from js/tournaments.js. on: the page of a tournament is on the screen
  function tick(on) {
    if (visible !== on) { visible = on; if (!on) { stop(); id = ''; } else again = 0; }
    if (!on || !id) return;
    if (now && !friend()) clocks();
    if (Date.now() >= again) ask(); if (friend() !== !swap.hidden) draw();
  }
  // news from the server: m.t is 'game', 'game_gone' or 'tour_none'. The big board handles its own
  function heard(m) {
    if ((m.tour || m.id) !== id || !visible) return;
    if (m.t === 'game') {
      const same = now && now.m.name === m.name && now.m.game.id === m.game.id; now = { m: { ...m, more: m.more ?? (same && now.m.more) }, t: performance.now(), over: m.game.over ? m.game.res || 'Game over' : '' }; none = '';
      if (now.over) again = Math.min(again, Date.now() + 9000);   // a moment for the final position, and for the tomatoes
      else again = Infinity;
    } else if (m.t === 'game_gone') { if (now && !now.over) now.over = 'This game is no longer shown.'; again = Math.min(again, Date.now() + 4000); }
    else { now = null; shown = ''; none = m.closed ? 'The players keep this one private. Must be embarrassing.' : 'No game to show right now. The next one appears here by itself.'; again = Date.now() + 20000; }
    draw();
  }
  return { panel, tick, heard, link() { if (visible && id || big()) { asked = 0; if (big() && !visible) live({ t: 'tour_watch', id: big(), order: now ? [now.m.game.white] : [] }); else ask(true); } } };
})();
