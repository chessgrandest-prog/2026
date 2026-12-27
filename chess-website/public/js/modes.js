// Three small games with a page of their own: Who is winning? (#winning), Knight paths (#knight-paths) and the endgame speedrun
// (#speedrun). They have their own little board, so a game or a puzzle on the real board stays as it is. A lazy pack (js/lazy.js).
// Scores are in 'chessfile.modes' (js/race.js): win: {best, right, seen}, knight: {best}, speed: {<course>: {ms, moves, splits, n}}.
(() => {
  'use strict';
  const { el, button, segment } = window.blPuzzlePage, { part, keep } = window.blRace, html = document.documentElement;
  const rand = l => l[Math.floor(Math.random() * l.length)], many = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
  const other = c => c === 'w' ? 'b' : 'w', NAME = { w: 'White', b: 'Black' };
  const legal = genLegal0, play = makeMove0, check = inCheck0;   // the plain rules, also when a variant waits on the real board
  const secs = ms => { const t = Math.floor(ms / 100), m = Math.floor(t / 600), s = Math.floor(t % 600 / 10); return m + ':' + String(s).padStart(2, '0') + '.' + t % 10; };

  // ----- a page, and what all three share -----
  function page(id, hash, title, line, back, backTo) {
    const root = el('div', 'pgPage mdPage'), wrap = el('div', 'pgWrap'), head = el('header', 'pgTitle'), words = el('div'), body = el('div', 'mdGrid'), left = el('div', 'mdLeft'), side = el('div', 'mdSide');
    root.id = id; root.hidden = true; words.append(el('h2', '', title), el('p', '', line)); head.append(words, button('pgBack', back, () => window.blGo(backTo)));
    body.append(left, side); wrap.append(head, body); root.append(wrap); document.body.append(root);
    const p = { root, left, side, open() {}, close() {}, key() {} };
    window.blPages[hash] = () => { closeDrawer(); root.hidden = false; root.scrollTop = 0; html.classList.add('blpage'); p.open(); };
    new MutationObserver(() => { if (root.hidden) p.close(); }).observe(root, { attributes: true, attributeFilter: ['hidden'] });
    return p;
  }
  const shown = p => !p.root.hidden && !html.matches('.blsettings,.bllookup') && !document.querySelector('.modal:not([hidden])');
  // a clock that calls back ten times a second, and stops by itself
  function ticker(fn) { let t = 0; return { start() { clearInterval(t); t = setInterval(fn, 100); }, stop() { clearInterval(t); t = 0; }, get on() { return !!t; } }; }
  const later = () => { let t = 0; return { set(fn, ms) { clearTimeout(t); t = setTimeout(fn, ms); }, stop() { clearTimeout(t); } }; };
  function big(value, label) { const d = el('div', 'mdBig'), b = el('b', '', value); d.append(b, el('span', '', label)); d.num = b; return d; }
  function bar() { const m = el('div', 'pgMeter mdBar'), i = el('i'); m.append(i); m.setAttribute('aria-hidden', 'true'); m.set = f => { i.style.width = Math.max(0, Math.min(1, f)) * 100 + '%'; m.classList.toggle('low', f < .25); }; return m; }
  const counts = () => window.blStreakHit?.();   // one real thing a day (js/streak.js)

  // ----- the little board. o: { press(square), move(from, to), can(square) } -----
  function small(o) {
    const box = el('div', 'pgBoard mdBoard'), marks = el('div', 'mdMarks'), men = el('div', 'mdMen'); box.append(marks, men); box.tabIndex = 0; box.setAttribute('role', 'application');
    let flip = false, drag = null, cursor = -1;
    const at = i => flip ? 63 - i : i, put = (x, i) => { x.style.left = (at(i) & 7) * 12.5 + '%'; x.style.top = (at(i) >> 3) * 12.5 + '%'; return x; };
    const B = {
      box, cells: null,
      draw(cells, f = flip) { flip = f; B.cells = cells; drag = null; men.replaceChildren(...cells.flatMap((p, i) => { if (!p) return []; const s = put(el('span'), i); s.dataset.i = i; s.append(pieceEl(p)); return [s]; })); say(); },
      mark(list) { marks.replaceChildren(...list.map(([i, cls, text]) => put(el('i', cls, text), i))); if (cursor >= 0) marks.append(put(el('i', 'cursor'), cursor)); B.list = list; },
      list: [], name(t) { box.dataset.t = t; say(); }
    };
    const say = () => box.setAttribute('aria-label', (box.dataset.t || 'Board') + (cursor >= 0 ? '. ' + sqName(cursor) + (B.cells && B.cells[cursor] ? ', ' + NAME[colorOf(B.cells[cursor])] + ' ' + { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }[B.cells[cursor].toLowerCase()] : '') : ''));
    const spot = e => { const r = box.getBoundingClientRect(), c = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8); return c < 0 || y < 0 || c > 7 || y > 7 ? -1 : at(y * 8 + c); };
    box.addEventListener('pointerdown', e => {
      if (e.button) return; const i = spot(e); if (i < 0) return;
      e.preventDefault(); box.focus({ preventScroll: true }); if (cursor >= 0) { cursor = -1; B.mark(B.list); }
      o.press(i);
      if (o.can?.(i)) { const s = men.querySelector('[data-i="' + i + '"]'); if (s) { drag = { i, s, x: e.clientX, y: e.clientY, on: false }; box.setPointerCapture(e.pointerId); } }
    });
    box.addEventListener('pointermove', e => {
      if (!drag || !drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
      const r = box.getBoundingClientRect(); drag.on = true; drag.s.classList.add('drag');
      drag.s.style.left = (e.clientX - r.left) / r.width * 100 - 6.25 + '%'; drag.s.style.top = (e.clientY - r.top) / r.height * 100 - 6.25 + '%';
    });
    const drop = e => { const d = drag; drag = null; if (!d || !d.on) return; d.s.classList.remove('drag'); put(d.s, d.i); const i = e.type === 'pointerup' ? spot(e) : -1; if (i >= 0 && i !== d.i) o.move(d.i, i); };
    box.addEventListener('pointerup', drop); box.addEventListener('pointercancel', drop);
    box.addEventListener('keydown', e => {   // arrows and Enter
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key];
      if (step) { const v = cursor < 0 ? 27 : at(cursor), n = v + step; if (n >= 0 && n < 64 && (Math.abs(step) === 8 || n >> 3 === v >> 3)) cursor = at(n); }
      else if ((e.key === 'Enter' || e.key === ' ') && cursor >= 0) o.press(cursor); else return;
      e.preventDefault(); e.stopPropagation(); B.mark(B.list); say();
    });
    return B;
  }

  // ===== Who is winning? A position, five seconds, one guess. Three mistakes end the run =====
  // puzzles/positions.json: win = three lists, easy to nasty, of "position|hundredths of a pawn for White|best move". From the Lichess evaluation database (CC0), depth 30 or more.
  const W = page('pgWinning', 'winning', 'Who is winning?', 'A position, five seconds, one guess. Counting pieces works, until it doesn\u2019t.', 'Back to Puzzles', 'puzzles');
  {
    const LOOK = 5000, LIVES = 3, ANSWERS = [['w', 'White'], ['e', 'About equal'], ['b', 'Black']], wait = later(), clock = ticker(tick);
    const B = small({ press() {} }); B.box.classList.add('still'); B.box.tabIndex = -1; W.left.append(B.box);
    let list = null, r = null;
    const kind = cp => Math.abs(cp) < 100 ? 'e' : cp > 0 ? 'w' : 'b';
    const level = n => n < 4 ? 0 : n < 10 ? rand([0, 1, 1]) : n < 18 ? rand([1, 2]) : rand([1, 2, 2]);
    const worth = (b, c) => b.reduce((t, p) => t + (p && colorOf(p) === c && p.toUpperCase() !== 'K' ? PVAL[p.toLowerCase()] : 0), 0);
    function why(st, cp) {   // only what can be counted on the board
      const d = worth(st.b, 'w') - worth(st.b, 'b'), k = kind(cp), lead = d ? NAME[d > 0 ? 'w' : 'b'] + ' has ' + many(Math.abs(d), 'point') + ' more in pieces' : 'The pieces are level';
      if (k === 'e') return d ? lead + ', and it is worth nothing here.' : lead + ', and so is the game.';
      if (!d) return lead + '. It is all about where they stand.';
      return (d > 0) === (k === 'w') ? lead + '.' : lead + ' and is still losing.';
    }
    function idle() {
      clock.stop(); wait.stop(); r = null; const s = part('win'), go = button('primary mdGo', 'Start', start);
      B.name('Example position'); B.draw(fromFen('r1b2rk1/pp1nqppp/2p1p3/3n4/2BP4/2N1PN2/PP3PPP/2RQ1RK1 w - -').b, false); B.mark([]);
      W.side.replaceChildren(el('p', 'mdSay', 'Say who stands better: White, Black, or nobody. You get five seconds each, and three mistakes. It starts with positions you can count and ends with ones you have to feel.'),
        el('p', 'mdBest', s.best ? 'Your best: ' + s.best + '. Right in total: ' + s.right + '.' : ''), go);
    }
    async function start() {
      if (!list) { W.side.querySelector('.mdGo').disabled = true; try { list = await positions(); } catch (e) { toast('The positions did not load. Check your connection.', { ms: 4000 }); if (!W.root.hidden) idle(); return; } if (W.root.hidden) return; }
      r = { score: 0, miss: 0, used: new Set(), state: '' }; next();
    }
    function next() {
      wait.stop(); if (!r) return;
      const seen = new Set(part('win').seen || []), from = list.win[level(r.score)], fresh = from.filter(x => !r.used.has(x) && !seen.has(id(x))), x = rand(fresh.length ? fresh : from.filter(y => !r.used.has(y)));
      r.used.add(x); const [fen, cp, best] = x.split('|'); r.st = fromFen(fen); r.cp = +cp; r.best = best; r.state = 'look'; r.t0 = performance.now();
      B.name(NAME[r.st.turn] + ' to move'); B.draw(r.st.b); B.mark([]); r.x = x;
      r.clock = bar(); r.keys = el('div', 'mdAnswers');
      ANSWERS.forEach(([k, t], i) => { const b = button('', undefined, () => answer(k)); b.append(el('span', '', t), el('kbd', '', i + 1)); b.dataset.k = k; r.keys.append(b); });
      r.say = el('p', 'mdSay', NAME[r.st.turn] + ' to move. Who is winning?'); r.say.setAttribute('aria-live', 'polite');
      W.side.replaceChildren(head(), r.clock, r.keys, r.say); clock.start(); tick();
    }
    const id = x => { let h = 0; for (const c of x) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return h >>> 8; };
    const head = () => { const d = el('div', 'mdHead'), x = el('div', 'mdLives'); x.setAttribute('role', 'img'); x.setAttribute('aria-label', r.miss + ' of ' + LIVES + ' mistakes'); for (let i = 0; i < LIVES; i++) x.append(el('span', i < r.miss ? 'on' : '', '\u2715')); d.append(big(r.score, 'right'), x); return d; };
    function tick() { if (!r || r.state !== 'look') return clock.stop(); const left = LOOK - (performance.now() - r.t0); r.clock.set(left / LOOK); if (left <= 0) answer(''); }
    function answer(k) {
      if (!r || r.state !== 'look') return;
      clock.stop(); r.state = 'told'; const right = kind(r.cp), ok = k === right, st = r.st;
      if (ok) { r.score++; Snd.good(); } else { r.miss++; Snd.bad(); }
      const s = part('win'); keep('win', { right: (s.right || 0) + (ok ? 1 : 0), best: Math.max(s.best || 0, r.score), seen: [...(s.seen || []), id(r.x)].slice(-400) }); if (r.score > (s.best || 0) && s.best) r.record = true;
      if (r.score === 10 && ok) counts();
      for (const b of r.keys.children) { b.disabled = true; b.classList.toggle('good', b.dataset.k === right); b.classList.toggle('bad', b.dataset.k === k && !ok); }
      const m = legal(st).find(x => uci0(x) === r.best); if (m) B.mark([[m.from, 'last'], [m.to, 'last']]);
      const p = Math.abs(r.cp / 100).toFixed(1), verdict = right === 'e' ? 'About equal' : NAME[right] + ' is winning, by about ' + p + ' pawns';
      r.say.replaceChildren(el('b', '', (ok ? 'Right. ' : k ? 'No. ' : 'Too slow. ') + verdict + '.'), ' ' + why(st, r.cp) + (m ? ' The best move is ' + san0(st, m) + '.' : ''));
      const out = r.miss >= LIVES; W.side.replaceChild(head(), W.side.firstChild);
      const go = button('primary mdGo', out ? 'See the result' : 'Next', () => out ? done() : next()); r.clock.replaceWith(go); go.focus({ preventScroll: true });
      if (ok) wait.set(next, 2600);   // a mistake stays until you have looked at it
    }
    function done() {
      const x = r, s = part('win'); wait.stop(); r = { state: 'over' }; const title = x.score < 5 ? 'The coin would have done better' : x.score < 12 ? 'Not bad at all' : x.score < 25 ? 'You can smell a winning position' : 'Are you an evaluation bar?';
      if (x.record) { Snd.win(); Confetti.fire(1); }
      W.side.replaceChildren(el('h3', 'mdTitle', title), big(x.score, 'right before the third mistake'), el('p', 'mdBest', x.record ? 'New personal best!' : 'Your best: ' + s.best), button('primary mdGo', 'Play again', start)); W.side.lastChild.focus({ preventScroll: true });
    }
    W.open = idle; W.close = () => { clock.stop(); wait.stop(); r = null; };
    W.key = e => { const k = { 1: 'w', 2: 'e', 3: 'b' }[e.key]; if (k && r && r.state === 'look') { answer(k); return true; } if (/^n$/i.test(e.key)) { const b = W.side.querySelector('.mdGo'); if (b) { b.click(); return true; } } };
  }
  let asked = null;
  const positions = () => asked || (asked = fetch('puzzles/positions.json').then(x => { if (!x.ok) throw new Error(x.status); return x.json(); }).catch(e => { asked = null; throw e; }));
  function san0(st, m) { return toSAN0(st, m, legal(st)); }

  // ===== Knight paths: the shortest route from one square to another, sixty seconds =====
  const K = page('pgKnight', 'knight-paths', 'Knight paths', 'The shortest route, against the clock. Horses do not do straight lines.', 'Back to Puzzles', 'puzzles');
  {
    const TIME = 60000, COST = 5000, wait = later(), clock = ticker(tick), track = window.blRace.track(), JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
    const near = i => JUMPS.map(([x, y]) => [(i & 7) + x, (i >> 3) + y]).filter(([x, y]) => x >= 0 && y >= 0 && x < 8 && y < 8).map(([x, y]) => y * 8 + x);
    const B = small({ press: tap, move: (a, b) => tap(b), can: i => !!r && r.state === 'live' && i === r.at }); K.left.append(B.box); let r = null;
    function far(to, walls) { const d = Array(64).fill(99), q = [to]; d[to] = 0; while (q.length) { const i = q.shift(); for (const n of near(i)) if (d[n] > 98 && !walls.has(n)) { d[n] = d[i] + 1; q.push(n); } } return d; }
    function make(n) {   // farther, and with more pawns in the way, as the score goes up
      const want = n < 3 ? [2] : n < 7 ? [2, 3] : n < 14 ? [3] : [3, 4], pawns = n < 6 ? 0 : n < 12 ? 6 : n < 20 ? 11 : 16;
      for (;;) {
        const from = Math.floor(Math.random() * 64), to = Math.floor(Math.random() * 64), walls = new Set(); if (from === to) continue;
        while (walls.size < pawns) { const w = 8 + Math.floor(Math.random() * 48); if (w !== from && w !== to) walls.add(w); }
        const d = far(to, walls); if (want.includes(d[from])) return { from, to, walls, d, need: d[from] };
      }
    }
    function idle() {
      clock.stop(); wait.stop(); r = null; const s = part('knight'); B.name('Example: a knight on g1, a star on e5');
      const cells = Array(64).fill(''); cells[62] = 'N'; B.draw(cells, false); B.mark([[28, 'goal', '\u2605']]);
      K.side.replaceChildren(el('p', 'mdSay', 'Take the knight to the star in as few moves as possible. Press the squares it jumps to. You have a minute, and a detour costs five seconds. Later on, pawns get in the way: the knight can jump over them but not land on them.'),
        el('p', 'mdBest', s.best ? 'Your best: ' + s.best : ''), button('primary mdGo', 'Start', start));
    }
    function start() {
      r = { score: 0, miss: 0, lost: 0, state: 'live', race: window.blRace.start('knight'), t0: performance.now() };
      r.time = el('div', 'mdTime'); r.bar = bar(); r.num = big(0, 'routes'); r.say = el('p', 'mdSay'); r.say.setAttribute('aria-live', 'polite'); const h = el('div', 'mdHead'); h.append(r.time, r.num);
      K.side.replaceChildren(h, r.bar, track.root, r.say, button('mdStop', 'Stop', () => finish())); Snd.go(); next(); clock.start(); tick();
    }
    const gone = () => performance.now() - r.t0;
    function next() { if (!r || r.state === 'over') return; Object.assign(r, make(r.score), { used: 0, path: [], state: 'live' }); r.at = r.from; draw(); r.say.replaceChildren(el('b', '', many(r.need, 'move')), ' to the star.'); }
    function draw(extra = []) { const c = Array(64).fill(''); for (const w of r.walls) c[w] = 'P'; c[r.at] = 'N'; B.name('Knight on ' + sqName(r.at) + ', star on ' + sqName(r.to)); B.draw(c); B.mark([...r.path.map(i => [i, 'last']), ...(r.at === r.to ? [] : [[r.to, 'goal', '\u2605']]), ...extra]); }
    function tap(i) {
      if (!r || r.state !== 'live' || i === r.at) return;
      if (!near(r.at).includes(i) || r.walls.has(i)) { B.mark([...B.list, [i, 'no']]); return; }   // not a knight move: nothing lost but time
      r.path.push(r.at); r.at = i; r.used++;
      if (i === r.to) { r.score++; r.race.point(gone()); r.num.num.textContent = r.score; Snd.good(); r.state = 'pause'; draw(); if (r.score === 10) counts(); return wait.set(next, 160); }
      if (r.used + r.d[i] > r.need) {   // too long already: show one shortest route
        r.miss++; r.lost += COST; Snd.bad(); r.state = 'pause'; const way = []; for (let q = r.from; q !== r.to;) { q = near(q).find(n => !r.walls.has(n) && r.d[n] === r.d[q] - 1); way.push(q); }
        r.at = r.from; r.path = []; draw(way.slice(0, -1).map((q, k) => [q, 'way', String(k + 1)])); r.say.replaceChildren(el('b', '', 'A detour. \u22125 seconds.'), ' This was one way: ' + way.map(sqName).join(', ') + '.'); return wait.set(next, 1500);
      }
      Snd.move(); draw();
    }
    function tick() { if (!r || r.state === 'over') return clock.stop(); const left = TIME - gone() - r.lost; r.time.textContent = mmss(left); r.bar.set(left / TIME); track.show(r.race, gone()); if (left <= 0) finish(); }
    function finish() {
      clock.stop(); wait.stop(); const x = r, s = part('knight'), best = s.best || 0, record = x.score > best; r = { ...x, state: 'over' }; x.race.done(); if (record) keep('knight', { best: x.score });
      if (record && best) { Snd.win(); Confetti.fire(1); } else Snd.draw();
      K.side.replaceChildren(el('h3', 'mdTitle', x.score < 6 ? 'The horse is confused' : x.score < 15 ? 'A decent gallop' : 'Fork season is open'), big(x.score, x.score === 1 ? 'route' : 'routes'), el('p', 'mdSay', many(x.miss, 'detour') + '.'),
        el('p', 'mdBest', record ? best ? 'New personal best! It was ' + best + '.' : 'Your first score. Now beat it.' : 'Your best: ' + best), button('primary mdGo', 'Play again', start)); K.side.lastChild.focus({ preventScroll: true });
    }
    K.open = idle; K.close = () => { clock.stop(); wait.stop(); r = null; };
    K.key = e => { if (/^n$/i.test(e.key)) { const b = K.side.querySelector('.mdGo'); if (b) { b.click(); return true; } } };
  }

  // ===== The endgame speedrun: mate a lone king, against your own clock. The clock runs on your turns only, so a slow computer costs nothing =====
  const R = page('pgSpeed', 'speedrun', 'Endgame speedrun', 'Checkmate a lone king as fast as you can. It will not help you.', 'Back to Endgames', 'endgames');
  {
    const COURSES = { rook: ['King and rook', ['R'], 'The classic. Everybody says it is easy.'], queen: ['King and queen', ['Q'], 'Fast, and one careless move from stalemate.'], rooks: ['Two rooks', ['RR'], 'The lawnmower.'], full: ['The full set', ['RR', 'Q', 'R'], 'Two rooks, then the queen, then the rook. One clock.'] };
    const MIN = 100, clock = ticker(tick), wait = later(); let pick = 'rook', r = null;
    const B = small({ press, move: (a, b) => { r && (r.sel = a); press(b); }, can: i => !!r && !r.done && !!r.st.b[i] && colorOf(r.st.b[i]) === 'w' }); R.left.append(B.box);

    // --- how the lone king defends. For one rook or one queen: every position worked out backwards from mate, in a blink ---
    const T = {}, kings = Array.from({ length: 64 }, (_, i) => { const o = []; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) { const a = (i & 7) + x, b = (i >> 3) + y; if ((x || y) && a >= 0 && b >= 0 && a < 8 && b < 8) o.push(b * 8 + a); } return o; });
    const DIRS = { R: [[1, 0], [-1, 0], [0, 1], [0, -1]], Q: [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] };
    function* slide(t, i, a, b) { for (const [x, y] of DIRS[t]) for (let c = (i & 7) + x, q = (i >> 3) + y; c >= 0 && q >= 0 && c < 8 && q < 8; c += x, q += y) { const n = q * 8 + c; if (n === a || n === b) break; yield n; } }
    const hits = (t, from, to, wk) => { const x = (to & 7) - (from & 7), y = (to >> 3) - (from >> 3); if (from === to || (x && y && (t === 'R' || Math.abs(x) !== Math.abs(y)))) return false; const a = Math.sign(x), b = Math.sign(y); for (let n = from + a + b * 8; n !== to; n += a + b * 8) if (n === wk) return false; return true; };
    function table(t) {   // moves to mate with the lone king to move, 255 = it gets away. Index: white king, black king, piece
      if (T[t]) return T[t];
      const key = (wk, bk, p) => wk << 12 | bk << 6 | p, black = new Uint8Array(1 << 18).fill(255), white = new Uint8Array(1 << 18).fill(255), touch = (a, b) => a === b || kings[a].includes(b);
      const flee = (wk, bk, p) => kings[bk].filter(n => !kings[wk].includes(n) && n !== wk && (n === p || !hits(t, p, n, wk)));
      let now = []; for (let wk = 0; wk < 64; wk++) for (let bk = 0; bk < 64; bk++) if (!touch(wk, bk)) for (let p = 0; p < 64; p++) if (p !== wk && p !== bk && hits(t, p, bk, wk) && !flee(wk, bk, p).length) { black[key(wk, bk, p)] = 0; now.push([wk, bk, p]); }
      for (let n = 1; now.length; n++) {
        const after = [];
        for (const [wk, bk, p] of now) {
          const add = (w, q) => { const k = key(w, bk, q); if (white[k] === 255 && !hits(t, q, bk, w)) { white[k] = n; after.push([w, bk, q]); } };
          for (const w of kings[wk]) if (w !== p && w !== bk && !kings[w].includes(bk)) add(w, p);
          for (const q of slide(t, p, wk, bk)) add(wk, q);
        }
        now = [];
        for (const [wk, bk, p] of after) for (const b of kings[bk]) {
          if (b === wk || b === p || kings[wk].includes(b) || black[key(wk, b, p)] !== 255) continue;
          const f = flee(wk, b, p); if (f.length && f.every(x => x !== p && white[key(wk, x, p)] <= n)) { black[key(wk, b, p)] = n; now.push([wk, b, p]); }
        }
      }
      return T[t] = { black, white, key };
    }
    const find = (st, ch) => st.b.indexOf(ch);
    function room(st) {   // squares the lone king can still walk to: how far the box is closed
      const b = st.b, k = b.indexOf('k'), seen = new Set([k]), q = [k], open = b.slice(); open[k] = ''; while (q.length) for (const n of kings[q.pop()]) if (!seen.has(n) && !att(open, n, 'w')) { seen.add(n); q.push(n); } return seen.size;
    }
    function reply(st) {
      const ms = legal(st), eat = ms.find(m => m.cap); if (eat) return eat;
      const men = st.b.filter(p => p === 'R' || p === 'Q'); let best = [], top = -1;
      if (men.length === 1) { const t = table(men[0]); for (const m of ms) { const v = t.white[t.key(find(st, 'K'), m.to, find(st, men[0]))]; if (v > top) { top = v; best = []; } if (v === top) best.push(m); } return rand(best); }
      for (const m of ms) {   // two rooks: the most room left after the best answer
        const s = play(st, m); let v = 999; for (const a of legal(s)) { const n = play(s, a); if (check(n) && !legal(n).length) { v = 0; break; } v = Math.min(v, legal(n).some(x => x.cap) ? 60 : room(n)); }
        v += Math.random() * .5; if (v > top) { top = v; best = [m]; }
      }
      return best[0];
    }
    function setup(men) {   // the lone king in the middle, always about equally far from mate
      const mid = [18, 19, 20, 21, 26, 27, 28, 29, 34, 35, 36, 37, 42, 43, 44, 45];
      for (;;) {
        const b = Array(64).fill(''), k = rand(mid), used = [k]; b[k] = 'k'; for (const p of ['K', ...men]) { let i; do i = p === 'K' ? 56 + Math.floor(Math.random() * 8) : 48 + Math.floor(Math.random() * 16); while (used.includes(i)); used.push(i); b[i] = p; }
        const st = fromFen('8/8/8/8/8/8/8/8 w - - 0 1'); st.b = b; const no = { ...st, turn: 'b' }; if (check(no) || legal(st).length < 5) continue;
        if (men.length > 1) return { st, par: 0 };
        const t = table(men), par = t.white[t.key(find(st, 'K'), k, find(st, men))]; if (men === 'R' ? par >= 13 && par <= 15 : par >= 8 && par <= 9) return { st, par };
      }
    }
    const spent = () => r.ms + (r.turn ? Math.max(performance.now() - r.turn, 0) : 0);

    function idle() {
      clock.stop(); wait.stop(); r = null; const list = el('div', 'mdCourses');
      for (const [k, [name, , text]] of Object.entries(COURSES)) { const s = part('speed')[k], b = button(k === pick ? 'on' : '', undefined, () => { pick = k; idle(); }), t = el('div'); b.setAttribute('aria-pressed', k === pick); t.append(el('strong', '', name), el('span', '', text)); b.append(t, el('em', '', s && s.ms ? secs(s.ms) : 'No time yet')); list.append(b); }
      const b = Array(64).fill(''); b[28] = 'k'; b[60] = 'K'; ({ rook: ['R', 56], queen: ['Q', 59], rooks: ['R', 56, 63], full: ['R', 56, 63] })[pick].forEach((x, i, a) => { if (i) b[x] = a[0]; }); B.name('Start position'); B.draw(b, false); B.mark([]);
      R.side.replaceChildren(list, button('primary mdGo', 'Get ready', start), el('p', 'mdSay', 'The clock starts with your first move and stops while the king runs. You can enter your next move before it has answered. Stalemate, or losing a piece, starts that position again and the clock keeps what you used.'));
    }
    function start() {
      const men = COURSES[pick][1]; r = { course: pick, men, k: 0, ms: 0, moves: 0, par: 0, splits: [], turn: 0, done: false, falls: 0, best: part('speed')[pick] || null };
      r.time = el('div', 'mdTime', secs(0)); r.info = el('p', 'mdSay'); r.info.setAttribute('aria-live', 'polite'); r.goal = el('p', 'mdBest', r.best ? 'Your best: ' + secs(r.best.ms) + ' in ' + r.best.moves + ' moves' : 'No time to beat yet'); r.stages = el('div', 'mdStages');
      R.side.replaceChildren(r.time, r.goal, r.stages, r.info, button('mdStop', 'Start over', start), button('mdStop', 'Stop', idle)); stage();
    }
    const label = m => ({ RR: 'Two rooks', Q: 'Queen', R: 'Rook' })[m];
    function stages() { r.stages.replaceChildren(...(r.men.length < 2 ? [] : r.men.map((m, i) => { const d = el('div', i === r.k ? 'on' : ''), t = r.splits[i], b = r.best && r.best.splits[i]; d.append(el('span', '', label(m)), el('b', '', t ? secs(t) + (b ? ' (' + (t <= b ? '\u2212' : '+') + (Math.abs(t - b) / 1000).toFixed(1) + ')' : '') : '')); return d; }))); }
    function stage(again) {
      if (!again) { const x = setup(r.men[r.k]); r.from = x.st; r.par += x.par; }
      r.st = r.from; r.sel = -1; r.pre = null; r.last = []; r.n = 0; r.wait = false; r.turn = r.ms || r.moves ? performance.now() : 0; stages(); show();
      if (!again) r.info.textContent = r.moves ? 'Next one. The clock is running.' : 'You are White. Go when you are ready.'; clock.start();
    }
    function show() {
      const st = r.st, m = r.last.map(i => [i, 'last']); if (r.sel >= 0) { m.push([r.sel, 'sel']); if (!r.wait) for (const x of legal(st)) if (x.from === r.sel) m.push([x.to, st.b[x.to] ? 'hit' : 'dot']); } if (r.pre) m.push([r.pre[0], 'pre'], [r.pre[1], 'pre']); if (check(st)) m.push([find(st, 'k'), 'chk']);
      B.name(label(r.men[r.k]) + (r.wait ? '. The king is moving' : '. Your move')); B.draw(st.b); B.mark(m);
    }
    function press(i) {
      if (!r || r.done || r.hold) return; const own = r.st.b[i] && colorOf(r.st.b[i]) === 'w';
      if (r.sel < 0) { if (own) { r.sel = i; r.pre = null; show(); } else if (r.pre) { r.pre = null; show(); } return; }
      if (i === r.sel) { r.sel = -1; return show(); }
      if (r.wait) { r.pre = [r.sel, i]; r.sel = -1; return show(); }   // a move entered early
      const m = legal(r.st).find(x => x.from === r.sel && x.to === i); if (m) return go(m, false);
      r.sel = own ? i : -1; show();
    }
    function go(m, early) {
      r.ms += r.turn ? Math.max(early ? MIN : 0, performance.now() - r.turn) : 0; r.turn = 0; r.moves++; r.n++; r.sel = -1; r.pre = null; r.st = play(r.st, m); r.last = [m.from, m.to]; const ms = legal(r.st), chk = check(r.st);
      if (!ms.length && chk) { show(); return won(); }
      r.wait = true; show(); if (!ms.length) return fall('Stalemate. The king thanks you.');
      chk ? Snd.check() : Snd.move();
      wait.set(() => {
        const a = reply(r.st); r.st = play(r.st, a); r.last = [a.from, a.to];
        if (a.cap) { show(); return fall('It ate your ' + { R: 'rook', Q: 'queen' }[a.cap.toUpperCase()] + '.'); }
        if (r.n >= 50) { show(); return fall('Fifty moves. That is a draw.'); }
        r.wait = false; r.turn = performance.now();
        if (r.pre) { const p = r.pre, x = legal(r.st).find(y => y.from === p[0] && y.to === p[1]); r.pre = null; if (x) return go(x, true); }
        show();
      }, 130);
    }
    function fall(text) { r.falls++; r.hold = true; Snd.bad(); r.info.replaceChildren(el('b', '', text), ' Same position again.'); wait.set(() => { r.hold = false; stage(true); }, 1100); }
    function won() {
      r.splits.push(Math.round(r.ms)); r.wait = false; Snd.good();
      if (++r.k < r.men.length) { stages(); r.hold = true; r.info.textContent = 'Checkmate. Next one coming.'; return wait.set(() => { r.hold = false; stage(); }, 700); }
      r.done = true; clock.stop(); const old = r.best, ms = Math.round(r.ms), record = !old || ms < old.ms; counts();
      keep('speed', { [r.course]: { ...(record ? { ms, moves: r.moves, splits: r.splits } : old), n: (old && old.n || 0) + 1 } });
      if (record) { Snd.win(); Confetti.fire(1); }
      const out = [el('h3', 'mdTitle', record ? old ? 'New personal best!' : 'First time on the board' : 'Checkmate'), el('div', 'mdTime', secs(ms)), el('p', 'mdSay', many(r.moves, 'move') + (r.par ? r.men.length < 2 ? '. Perfect play needed ' + r.par + '.' : '.' : '.') + (r.falls ? ' You let the king off ' + (r.falls === 1 ? 'once' : r.falls + ' times') + '. It noticed.' : ''))];
      if (r.men.length > 1) { r.k = -1; stages(); out.push(r.stages); }
      out.push(el('p', 'mdBest', record ? old ? 'Faster by ' + ((old.ms - ms) / 1000).toFixed(1) + ' seconds.' : 'Now there is a time to beat.' : 'Your best: ' + secs(old.ms) + '. This was ' + ((ms - old.ms) / 1000).toFixed(1) + ' seconds slower.'), button('primary mdGo', 'Again', start), button('mdStop', 'All courses', idle)); R.side.replaceChildren(...out); R.side.querySelector('.mdGo').focus({ preventScroll: true });
    }
    function tick() { if (!r || r.done) return clock.stop(); r.time.textContent = secs(spent()); r.time.classList.toggle('late', !!r.best && spent() > r.best.ms); }
    R.open = idle; R.close = () => { clock.stop(); wait.stop(); r = null; };
    R.key = e => { if (/^[nr]$/i.test(e.key)) { const b = R.side.querySelector('.mdGo'); if (b) b.click(); else start(); return true; } };
    window.blSpeed = { table, setup, reply, state: () => r };   // for tests
  }

  const letters = () => { try { return localStorage.getItem('blunderland.keysoff') !== '1'; } catch (e) { return true; } };   // the switch in the list of keys
  addEventListener('keydown', e => {   // before js/keys.js, whose letters belong to the board behind the page
    const p = [W, K, R].find(shown); if (!p || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.shiftKey) return;
    if ((/\d/.test(e.key) || letters()) && p.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); } else if (e.key.length === 1 && e.key !== ' ' && !/^[m?]$/i.test(e.key)) e.stopImmediatePropagation();
  }, true);
  window.blModes = { positions, rand };
})();
