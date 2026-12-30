// The Puzzles, Endgames and Openings pages. They lie over the board like the Variants page and leave a running game alone
// until something is picked. go() in index.html opens them: #puzzles, #endgames, #openings. The boards behind them are #puzzle and #drill.
(() => {
  'use strict';
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };
  const button = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const many = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
  const set = (id, v) => { const e = $(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
  const html = document.documentElement, home = () => ({ puz: 'puzzle', train: 'drill', ana: 'analysis', edit: 'editor' })[mode] || 'game';

  // ----- shared parts -----
  function page(id, title, line, back, to) {   // back, to: a way back of its own, when that is not the board
    const root = el('div', 'pgPage'), wrap = el('div', 'pgWrap'), head = el('header', 'pgTitle'), words = el('div'), body = el('div', 'pgBody');
    root.id = id; root.hidden = true; root.append(wrap); wrap.append(head, body);
    words.append(el('h2', '', title), el('p', '', line));
    head.append(words, button('pgBack', back || 'Back to the board', () => to ? window.blGo(to) : window.blBoard()));
    document.body.append(root);
    return { root, head, body, to };
  }
  const show = p => { closeDrawer(); if (!p.to) p.head.querySelector('.pgBack').textContent = window.blBoard.text(); p.root.hidden = false; html.classList.add('blpage'); };
  // Goes to the board in the wanted mode, then runs the pick. A game in progress asks first; "Keep playing" puts the address back.
  function enter(where, want, then) {
    window.blGo(where);
    if (mode === want) return then();
    const t = setInterval(() => {
      if (mode === want) { clearInterval(t); then(); }
      else if (cfmDlg.hidden) { clearInterval(t); history.replaceState(null, '', '#' + home()); window.blGo(home(), false); }
    }, 60);
  }
  function board(b, flip) {   // a small still board, with the player's own pieces and colours
    const box = el('div', 'pgBoard'); box.setAttribute('aria-hidden', 'true');
    b.forEach((p, i) => {
      if (!p) return;
      const at = flip ? 63 - i : i, s = el('span'); s.style.left = (at & 7) * 12.5 + '%'; s.style.top = (at >> 3) * 12.5 + '%';
      s.append(pieceEl(p)); box.append(s);
    });
    return box;
  }
  function meter(done, all) {
    const m = el('div', 'pgMeter'), i = el('i'); i.style.width = (all ? 100 * done / all : 0) + '%'; m.append(i); m.setAttribute('aria-hidden', 'true'); return m;
  }
  function segment(label, options, value, pick) {   // two or three buttons, one of them pressed
    const s = el('div', 'pgSeg'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', label);
    for (const [v, text] of options) { const b = button('', text, () => pick(v)); b.setAttribute('aria-pressed', v === value); s.append(b); }
    return s;
  }
  // Searching: every word typed has to start a word of the text, in any order. Accents, hyphens and a plural s do not matter, and Saemisch finds Sämisch.
  const plain = t => t.normalize('NFD').replace(/[\u0300-\u036f'\u2019]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function finds(q, text) {
    const words = plain(q).split(' ').filter(w => w && !['vs', 'v', 'and', 'against', 'with', 'the'].includes(w)), t = plain(text + ' ' + text.replace(/[\u00e4\u00f6\u00fc]/g, c => ({ '\u00e4': 'ae', '\u00f6': 'oe', '\u00fc': 'ue' })[c])), all = t.split(' ');
    return words.every(w => all.some(a => a.startsWith(w) || w.length > 3 && w.endsWith('s') && a === w.slice(0, -1))) || words.length === 1 && words[0].length > 4 && t.replace(/ /g, '').includes(words[0]);
  }
  function searchBox(label, value, type) {
    const f = el('input', 'pgFind'); f.type = 'search'; f.placeholder = label; f.setAttribute('aria-label', label); f.value = value; f.oninput = () => type(f.value); return f;
  }
  const resume = games => TR.parked && games === TR.parked.game ? button('pgCont', 'Continue ' + TR.parked.name, () => { window.blGo('drill'); trResume(); }) : '';

  // ----- Puzzles -----
  const P = page('pgPuzzles', 'Puzzles', 'Find the move. It is always there, unlike in your own games.');
  const CARDS = [   // kind, name, words, small board (see mini in index.html)
    ['classic', 'Classic', 'One puzzle at a time, no clock. This is the one that moves your rating.', [['Q', 0, 3, 2, 1], ['p', 2, 1, 2, 1, 'eaten'], ['k', 3, 0]]],
    ['rush', 'Puzzle Rush', 'As many as you can before the clock or your third mistake.', [['\u23F1', 1.5, .2], ['N', 0, 3, 1, 1], ['r', 3, 2]]],
    ['arm', 'Checkmate Armageddon', 'Nothing but checkmates, in one, two or three moves.', [['R', 0, 3, 0, 0], ['k', 3, 0], ['#', 2, 2, 2, 2, 'show']]],
    ['surv', 'Borrowed Time', 'Solving buys seconds, mistakes cost them. The clock always wins.', [['+4', .3, 2.4, .3, .6], ['\u221210', 2, .6, 2, 2.4]]],
    ['grave', 'Puzzle Graveyard', 'Every puzzle you got wrong comes back for you.', [['\u2020', 1.5, 1.2], ['p', 0, 3, 0, 3, 'show'], ['n', 3, 3, 3, 3, 'show']]],
    ['battle', 'Puzzle Battle', 'Race a friend through the same puzzles.', [['N', 0, 3, 0, 0], ['n', 3, 3, 3, 1]]],
    ['royale', 'Puzzle Royale', 'Up to ten players, one puzzle at a time. The slowest is out.', [['N', 0, 0], ['B', 1.5, 0], ['R', 3, 0, 3, 0, 'eaten'], ['p', 0, 3, 0, 1], ['p', 1.5, 3, 1.5, 1], ['p', 3, 3]]],
    ['themes', 'Puzzle themes', 'Pick one thing you are bad at. Forks, pins, back rank, all of it.', [['N', 1, 3, 2, 1], ['q', 3, 0], ['r', 1, 0]]],
    ['winning', 'Who is winning?', 'A position, five seconds, one guess.', [['K', 0, 3], ['?', 1.5, 1.2], ['k', 3, 0]]],   // js/modes.js. By opening and Your stats are tabs, so they have no card
    ['knight-paths', 'Knight paths', 'The shortest route to the star, against the clock.', [['N', 0, 3, 1, 1], ['\u2605', 3, 0]]]
  ];
  let digging = false;
  $('puzKind').addEventListener('change', () => { if (!digging) graveOnly = null; }, true);
  function dig(theme) {   // the graveyard, for one theme or for everything
    digging = true; graveOnly = theme ? { name: themeLabel(theme), theme } : null;
    if (mode === 'puz') window.blGo('puzzle');
    set('puzKind', 'grave'); digging = false;
    if (mode !== 'puz') enter('puzzle', 'puz', () => {});
  }
  function practice(theme) {
    if ($('puzKind').value !== 'classic') openPuzzles('classic'); else if (mode === 'puz') window.blGo('puzzle');
    set('theme', theme);
    if (mode !== 'puz') enter('puzzle', 'puz', () => {});
  }
  function openPuzzles(kind) {
    if (kind === 'themes' || kind === 'royale' || kind.startsWith('puzzle-') || PAGED[kind]) return window.blGo(kind);
    if (mode === 'puz') {
      window.blGo('puzzle');
      if (kind !== puzKind) set('puzKind', kind);
      else if (run && run.state === 'over' && kind !== 'battle') puzEnter();
      return;
    }
    if (kind !== puzKind) set('puzKind', kind);   // before the board opens, so it does not load a puzzle of the old kind first
    enter('puzzle', 'puz', () => {});
  }
  const PAGED = { winning: 'win', 'knight-paths': 'knight' };   // modes with a page of their own, and where their score is kept
  function bestOf(kind) {
    if (PAGED[kind]) { const s = window.blRace.part(PAGED[kind]).best; return s ? 'Your best: ' + s : 'Not played yet'; }
    if (kind === 'classic') return 'Your rating: ' + puzStats.rating;
    if (xIs(kind)) return XRUNS[kind].best();
    if (kind !== 'rush' && kind !== 'arm') return '';
    const top = Object.entries(runBestMap).filter(([k]) => (kind === 'rush' ? /^rush(Endless)?\|/ : /^arm[23]?\|/).test(k)).sort((a, b) => b[1] - a[1])[0];
    if (!top) return 'Not played yet';
    const [name, mins] = top[0].split('|'), mate = /^arm[23]/.test(name) ? ', mate in ' + name[3] : '';
    return 'Your best: ' + top[1] + ' (' + (mins === '0' ? 'endless' : mins + ' min') + mate + ')';
  }
  // Play, Stats, History and By opening. Each has its own address, so the browser's Back button works. js/puzzle-stats.js draws the last three.
  const tabs = el('div', 'pgTabs'); tabs.setAttribute('role', 'tablist'); P.body.before(tabs);
  for (const [name, text] of [['puzzles', 'Play'], ['puzzle-stats', 'Stats'], ['puzzle-history', 'History'], ['puzzle-openings', 'By opening']]) {
    const b = button('', text, () => window.blGo(name)); b.dataset.p = name; b.setAttribute('role', 'tab'); tabs.append(b);
  }
  function puzzleTab(name, draw) {
    for (const b of tabs.children) { const on = b.dataset.p === name; b.setAttribute('aria-selected', on); }
    draw(P.body);
  }
  function drawPuzzles() {
    const top = el('div', 'pgStats'), stat = (label, value, note) => { const s = el('div', 'pgStat'); s.append(el('span', '', label), el('b', '', value), el('small', '', note)); top.append(s); };
    stat('Rating', puzStats.rating, puzStats.solved ? many(puzStats.solved, 'puzzle') + ' solved' : 'Everybody starts somewhere');
    stat('Streak', puzStats.streak, puzStats.best ? 'Best: ' + puzStats.best : 'Solve one with no mistakes to start');
    const d = dailyLog()[dayName(new Date())], n = dailyStreak(), daily = el('div', 'pgStat pgDaily');
    daily.append(el('span', '', 'Daily Dozen'), el('b', '', d ? xClock(d.ms) : 'Today is open'),
      el('small', '', (d ? (d.miss ? many(d.miss, 'mistake') : 'No mistakes') + '. New ones at midnight.' : 'The same twelve puzzles for everybody.') + (n ? ' ' + many(n, 'day') + ' in a row.' : '')),
      button(d ? '' : 'primary', d ? 'Play again' : 'Play today\u2019s twelve', () => openPuzzles('daily')));
    top.append(daily);
    const grid = el('div', 'pgCards');
    for (const [kind, name, words, art] of CARDS) {
      const b = button('pgCard', undefined, () => openPuzzles(kind)), t = el('div'), best = bestOf(kind);
      t.append(el('strong', '', name), el('span', '', words)); if (best) t.append(el('em', '', best));
      b.append(window.blMini(art), t); window.blMiniPlay(b); grid.append(b);
    }
    const on = mode === 'puz' && runBusyState();
    P.body.replaceChildren(...(on ? [button('pgCont', 'Back to your run. The clock did not stop.', () => window.blGo('puzzle'))] : []), top, grid);
  }

  // ----- Endgames -----
  const E2 = page('pgEndgames', 'Endgames', 'Few pieces, no excuses. Every position was checked, so the result is the real theory.');
  let filter = 'all', endFind = '';
  const PIECES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
  const endText = p => [p.name, p.grp, p.lvl, goal(p), p.goal === 'draw' ? '' : 'win', p.side === 'w' ? 'White' : 'Black', ...new Set(p.fen.split(' ')[0].toLowerCase().replace(/[^a-z]/g, ''))].map(x => PIECES[x] || x).join(' ');
  const goal = p => p.goal === 'draw' ? 'Hold the draw' : p.goal === 'mate' ? 'Checkmate' : 'Promote a pawn', solved = p => !!(trSave.end[p.id] || {}).solved;
  function playEndgame(id) {
    Object.assign(trSave.cfg, { game: 'end', endId: id }); trStore();
    enter('drill', 'train', () => trEndStart(id));
  }
  function drawEndgames() {
    const done = TR_END.filter(solved).length, bar = el('div', 'pgTools pgOpnTools'), box = el('div');
    bar.append(searchBox('Find an endgame: a name, a piece or a difficulty', endFind, v => { endFind = v; box.replaceChildren(...endCards()); }), button('primary', 'Surprise me', () => playEndgame('random')), button('', 'Set up your own', () => blEnds.make()), segment('Show', [['all', 'All'], ['open', 'Not solved yet']], filter, v => { filter = v; drawEndgames(); }),
      el('span', 'pgCount', done + ' of ' + TR_END.length + ' solved'), meter(done, TR_END.length));
    box.append(...endCards()); E2.body.replaceChildren(resume('end'), againstClock(), bar, box);
  }
  function againstClock() {   // two modes with a page of their own (js/modes.js, js/on-time.js)
    const row = el('div', 'pgClock'), S2 = window.blRace.part('speed'), t = window.blRace.part('time'), n = Object.keys(S2).length, won = (t.w || []).reduce((a, b) => a + b, 0);
    for (const [to, name, words, note, art] of [
      ['speedrun', 'Endgame speedrun', 'Mate a lone king as fast as you can.', n ? many(n, 'course') + ' finished' : 'No times yet', [['R', 0, 3, 0, 1], ['k', 2, 1], ['\u23F1', 2.4, 2.4]]],
      ['on-time', 'Win on time', 'You are lost. Make the bot run out of time first.', won ? 'Flagged it ' + (won === 1 ? 'once' : won + ' times') : 'Not tried yet', [['K', 0, 3], ['q', 2, 1, 1, 2], ['\u23F1', 2.4, 0]]]]) {
      const b = button('pgCard', undefined, () => window.blGo(to)), d = el('div'); d.append(el('strong', '', name), el('span', '', words), el('em', '', note)); b.append(window.blMini(art), d); window.blMiniPlay(b); row.append(b);
    }
    const sec = el('section', 'pgSec'); sec.append(row); return sec;
  }
  function endCards() {
    const parts = [], own = blEnds.list();
    for (const lvl of own.length ? ['Yours', ...TR_LEVELS] : TR_LEVELS) {
      const all = lvl === 'Yours' ? own : TR_END.filter(p => p.lvl === lvl), list = all.filter(p => (filter !== 'open' || !solved(p)) && finds(endFind, endText(p)));
      if (!list.length) continue;
      const sec = el('section', 'pgSec'), head = el('div', 'pgSecHead'), grid = el('div', 'pgBigs');
      head.append(el('h3', '', lvl === 'Yours' ? 'Your own' : lvl), el('span', 'pgCount', all.filter(solved).length + ' of ' + all.length), lvl === 'Yours' ? '' : button('', 'Random ' + lvl.toLowerCase(), () => playEndgame('random:' + lvl)));
      for (const p of list) {
        const b = button('pgBig' + (solved(p) ? ' done' : ''), undefined, () => playEndgame(p.id)), t = el('div'), s = trSave.end[p.id];
        t.append(el('strong', '', p.name), el('span', '', goal(p) + ' as ' + (p.side === 'w' ? 'White' : 'Black')),
          el('em', '', solved(p) ? '\u2713 Solved in ' + many(s.best, 'move') : s && s.tries ? many(s.tries, 'try').replace('trys', 'tries') + ', not solved yet' : p.own && !p.sure ? 'The goal is the engine\u2019s opinion, not proof' : ''));
        b.append(board(fromFen(p.fen).b, p.side === 'b'), t);
        if (!p.own) { grid.append(b); continue; }
        const box = el('div', 'pgOwn'), del = button('pgDel', 'Delete', async () => { if (await confirmDialog({ title: 'Delete this endgame?', text: p.name, ok: 'Delete', cancel: 'Keep it', danger: true })) { blEnds.remove(p.id); drawEndgames(); } });
        del.setAttribute('aria-label', 'Delete ' + p.name); box.append(b, del); grid.append(box);
      }
      sec.append(head, grid); parts.push(sec);
    }
    if (!parts.length) parts.push(el('p', 'pgEmpty', plain(endFind) ? 'No endgame like that here' + (filter === 'open' ? ', or you solved it already. Press All to see those too.' : '. Try a piece, such as rook.') : 'You solved all of them. Go outside, or press All and do it again.'));
    return parts;
  }

  // ----- Openings -----
  const O = page('pgOpenings', 'Openings', 'Learn the book moves, so you can be lost on move 12 instead of move 4.');
  let level = 'all', color = 'all', asking = 0, opnFind = '';
  const SIDES = [['own', 'Your own'], ['w1', 'As White: 1. e4'], ['w2', 'As White: 1. d4'], ['w3', 'As White: other first moves'], ['e', 'As Black against 1. e4'], ['d', 'As Black against 1. d4'], ['t', 'Traps'], ['odd', 'Dubious, but funny']];
  const part = o => o.odd ? 'odd' : o.slot !== 'w' ? o.slot : { e4: 'w1', d4: 'w2' }[o.lines[0].pgn.split(' ')[0]] || 'w3';   // the section an opening is listed in. o.odd holds the honest warning.
  // the same opening on the Puzzles page: the file in puzzles/openings, and a variation where the opening is only a part of it
  const TACTICS = { kia: ['Kings_Indian_Attack'], caro: ['Caro-Kann_Defense'], italian: ['Italian_Game'], scotch: ['Scotch_Game'], vienna: ['Vienna_Game'], ruy: ['Ruy_Lopez'], kingsgambit: ['Kings_Gambit_Accepted'],
    alapin: ['Sicilian_Defense', 'Alapin Variation'], london: ['London_System'], queensgambit: ['Queens_Gambit_Declined'], english: ['English_Opening'], french: ['French_Defense'], sicilian: ['Sicilian_Defense'],
    dragon: ['Sicilian_Defense', 'Dragon Variation'], scandinavian: ['Scandinavian_Defense'], pirc: ['Pirc_Defense'], qgd: ['Queens_Gambit_Declined'], slav: ['Slav_Defense'], kid: ['Kings_Indian_Defense'],
    nimzo: ['Nimzo-Indian_Defense'], grunfeld: ['Grunfeld_Defense'], dutch: ['Dutch_Defense'] };
  function after(x, plies) {   // the board after that many moves of a line
    let st = initial(), n = x.root;
    for (let k = 0; k < plies && (n = n.n[0]); k++) st = makeMove(st, sanMove(st, trOpnClean(n.s), genLegal(st)));
    return st.b;
  }
  const pictures = new Map();
  function picture(o, list) {   // the position most lines pass through; for traps, the end of the first one
    if (o.own || !pictures.has(o.id)) {   // your own lines change
      if (!o.own && list.some(x => !x.own)) list = list.filter(x => !x.own);
      let at = list.map(x => x.root), k = 0;
      if (o.slot === 't') k = 99;
      else for (; k < 10; k++) {
        const by = new Map();
        for (const n of at) if (n.n[0]) { const s = trOpnClean(n.n[0].s); by.set(s, (by.get(s) || []).concat(n.n[0])); }
        const best = [...by.values()].sort((a, b) => b.length - a.length)[0];
        if (!best || k > 1 && best.length < at.length * .55) break;
        at = best;
      }
      let first = list[0]; if (at[0] && k < 99) { let r = at[0]; while (r.p) r = r.p; first = list.find(x => x.root === r); }
      pictures.set(o.id, after(first, k));
    }
    return pictures.get(o.id);
  }
  function playOpening(name, key) {
    Object.assign(trSave.cfg, { game: 'opn', opnGroup: name, opnLine: key }); trStore();
    enter('drill', 'train', () => { TR.game = 'opn'; trOpnStart(false, trOpnPick()); });
  }
  const clean = x => !!(trSave.opn[x.key] || {}).c;
  const how = () => segment('How to practise', [['learn', 'Learn, with hints'], ['drill', 'Drill, from memory']], trSave.cfg.opnMode, v => { trSave.cfg.opnMode = v; trStore(); drawOpenings(); });
  function visit(id) {   // one opening. It has its own step in the browser's history, so Back returns to the list
    history.pushState(id ? { opening: id } : null, '', '#openings'); drawOpenings(); O.root.scrollTop = 0;
  }
  // Typed moves, such as "1. e4 c6", "3. f3" or "Bf4": the lines that play them. Without a number they are looked for from the first move, then anywhere.
  const SAN = /^([kqrbn]?[a-h]?[1-8]?[a-h][1-8](=?[qrbn])?|o-o(-o)?)$/, bare = t => t.toLowerCase().replace(/0/g, 'o').replace(/[x+#!?]/g, '');
  const sans = x => { if (!x.sans) { x.sans = []; let n = x.root; while ((n = n.n[0])) x.sans.push(bare(n.s)); } return x.sans; };
  function byMoves(q, all) {
    const num = q.trim().match(/^(\d+)\s*(\.\.\.|\u2026|\.)/), want = q.replace(/\d+\s*(\.+|\u2026)/g, ' ').trim().split(/\s+/).map(bare).filter(Boolean), last = want.length - 1;
    if (last < 0 || !want.every((w, i) => SAN.test(w) || i === last && (num || i) && /^[a-hkqrno1-8=-]+$/.test(w))) return null;
    const at = (x, k) => want.every((w, i) => { const m = sans(x)[k + i]; return m && (i === last ? m.startsWith(w) : m === w); });
    if (num) return all.filter(x => at(x, 2 * num[1] - 2 + (num[2] === '.' ? 0 : 1)));
    const first = all.filter(x => at(x, 0)); return first.length ? first : all.filter(x => sans(x).some((m, k) => at(x, k)));
  }
  const PLANS = ['alapin', 'anti-e4', 'benko', 'benoni', 'caro', 'colle', 'dragon', 'dutch', 'e5', 'english', 'french', 'grandprix', 'grunfeld', 'italian', 'kia', 'kid', 'kingsgambit', 'larsen', 'london', 'nimzo', 'pirc', 'qgd', 'queensgambit', 'ruy', 'scotch', 'semislav', 'sicilian', 'slav', 'stonewallw'];   // the openings with a position in openings/plans.json
  const opnText = o => [o.name, o.id, o.level, o.side === 'w' ? 'White' : 'Black', o.slot === 't' ? 'traps' : '', o.odd ? 'dubious funny joke gambits' : ''].join(' ');
  function search(q, all, groups) {   // whole openings, and single lines of the others
    const moves = byMoves(q, all);
    if (moves && moves.length) { const whole = groups.filter(o => all.every(x => x.r !== o || moves.includes(x))); return { whole, lines: moves.filter(x => !whole.includes(x.r)) }; }
    const whole = groups.filter(o => finds(q, opnText(o)));
    return { whole, lines: all.filter(x => !whole.includes(x.r) && finds(q, [opnText(x.r), x.title, x.eco, x.book].join(' '))) };
  }
  function lineButton(x, opening) {
    const s = trSave.opn[x.key], b = button('pgLine' + (clean(x) ? ' done' : ''), undefined, () => playOpening(x.r.name, x.key)), t = el('span', '', (opening ? x.r.name + ': ' : '') + x.title);
    if (x.book) t.append(el('small', '', x.eco + ' ' + x.book));
    b.append(t, el('small', '', clean(x) ? '\u2713 clean' : s && s.t ? many(s.m, 'miss').replace('misss', 'misses') : many(trOpnLen(x), 'move'))); return b;
  }
  function drawOpenings() {
    const all = trOpnAll();
    if (!all.length) {
      if (OPN_FAIL && !OPN_JOB) return O.body.replaceChildren(el('p', 'pgEmpty', 'The openings did not load. Check your connection.'), button('primary', 'Try again', load));
      return O.body.replaceChildren(el('p', 'pgEmpty', 'Loading the openings\u2026'));
    }
    const groups = [...new Set(all.map(x => x.r))], one = location.hash === '#openings' && groups.find(o => o.id === history.state?.opening);
    if (one) return drawOne(one, all.filter(x => x.r === one));
    const bar = el('div', 'pgTools pgOpnTools'), done = all.filter(clean).length, box = el('div');
    bar.append(searchBox('Find an opening, a line or moves, like 1. e4 c6', opnFind, v => { opnFind = v; box.replaceChildren(...opnCards(all, groups)); }), button('primary', 'Surprise me', () => playOpening('all', 'random')), how(),
      segment('Difficulty', ['All', ...TR_LEVELS].map(l => [l === 'All' ? 'all' : l, l]).filter(([l]) => l === 'all' || groups.some(o => o.level === l)), level, v => { level = v; drawOpenings(); }),
      segment('Your color', [['all', 'Both colors'], ['w', 'White'], ['b', 'Black']], color, v => { color = v; drawOpenings(); }),
      button('pgQuiet', 'Add your own line', () => blOwn.edit()), button('pgQuiet', 'What now?', () => window.blGo('what-now')), button('pgQuiet', 'Find your opening', () => window.blGo('find-opening')),   // js/line-editor.js, js/what-now.js, js/opening-quiz.js
      el('span', 'pgCount', done + ' of ' + all.length + ' lines clean'), meter(done, all.length));
    box.append(...opnCards(all, groups)); O.body.replaceChildren(resume('opn'), bar, box, credit());
  }
  function opnCards(all, groups) {
    const fits = o => (level === 'all' || o.level === level) && (color === 'all' || o.side === color), hit = plain(opnFind) ? search(opnFind, all, groups) : { whole: groups, lines: [] }, lines = hit.lines.filter(x => fits(x.r)), parts = [];
    for (const [slot, title] of SIDES) {
      const shown = hit.whole.filter(o => part(o) === slot && fits(o)); if (!shown.length) continue;
      const sec = el('section', 'pgSec'), head = el('div', 'pgSecHead'), grid = el('div', 'pgBigs'); head.append(el('h3', '', title), el('span', 'pgCount', many(shown.length, 'opening')));
      for (const o of shown) {
        const list = all.filter(x => x.r === o), ok = list.filter(clean).length, b = button('pgBig', undefined, () => visit(o.id)), t = el('div');
        t.append(el('strong', '', o.name), el('span', '', o.about), el('em', '', o.level + ', ' + many(list.length, 'line') + (ok ? ', ' + ok + ' clean' : '')), meter(ok, list.length));
        b.append(board(picture(o, list), o.side === 'b'), t); grid.append(b);
      }
      sec.append(head, grid); parts.push(sec);
    }
    if (lines.length) {
      const sec = el('section', 'pgSec'), head = el('div', 'pgSecHead'), grid = el('div', 'pgLines'); head.append(el('h3', '', 'Lines'), el('span', 'pgCount', many(lines.length, 'line') + (lines.length > 30 ? ', here are the first 30' : '')));
      grid.append(...lines.slice(0, 30).map(x => lineButton(x, true))); sec.append(head, grid); parts.push(sec);
    }
    if (!plain(opnFind) && parts.length > 2) {   // a row of buttons that jump to a section, because the list is long
      const jump = el('nav', 'pgJump'); jump.setAttribute('aria-label', 'Jump to');
      for (const sec of [...parts]) jump.append(button('', sec.querySelector('h3').textContent, () => sec.scrollIntoView({ block: 'start' })));
      parts.unshift(jump);
    }
    if (!parts.length) parts.push(el('p', 'pgEmpty', 'Nothing like that here' + (level === 'all' && color === 'all' ? '. Maybe you invented it.' : ' with these filters. Try All and Both colors.')));
    return parts;
  }
  function credit() {
    const p = el('p', 'pgCredit', 'Explanations adapted from the opening guides by Anton Shuravin, '), a = el('a', '', 'ChessDoctrine');
    a.href = 'https://chessdoctrine.com/chess-openings/'; a.target = '_blank'; a.rel = 'noopener';
    p.append(a, ', with permission. Moves without a note are not explained there. Opening names: the Lichess opening list. Lines checked with Stockfish.'); return p;
  }
  // The credit under explanations that come from ChessDoctrine: one link for each guide used (guide in openings/library.json).
  window.blGuide = (...urls) => {
    const p = el('p', 'pgCredit', 'Explanations adapted from Anton Shuravin, ChessDoctrine, with permission. '), name = u => u.split('/').filter(Boolean).pop().replace(/-/g, ' ').replace(/^./, c => c.toUpperCase());
    p.append(urls.length > 1 ? 'Full guides: ' : '');
    urls.forEach((u, i) => {
      const a = el('a', '', urls.length > 1 ? name(u) : 'Read the full guide');
      a.href = u; a.target = '_blank'; a.rel = 'noopener'; p.append(i ? ', ' : '', a);
    });
    return p;
  };
  function drawOne(o, list) {
    const wrap = el('div', 'pgOne'), left = el('div', 'pgOneBoard'), right = el('div', 'pgOneText'), black = o.side === 'b', acts = el('div', 'pgActs'), lines = el('div', 'pgLines');
    const show = b => left.replaceChildren(board(b, black)), start = () => picture(o, list), ok = list.filter(clean).length; show(start());
    const other = black ? 'w' : 'b', drill = { kind: 'drill', id: o.id }, tac = TACTICS[o.id], game = (side, book) => window.blPlay.against(side, { book });
    acts.append(button('primary', 'Practise the lines', () => playOpening(o.name, 'random')), button('', 'Test the whole opening', () => enter('drill', 'train', () => blTest.start(o))), button('', 'Play it against the computer', () => game(o.side, drill)), button('', 'Let the computer play it', () => game(other, drill)));
    if (tac) acts.append(button('', 'Puzzles from this opening', () => window.blPuzzlePage.byOpening(...tac)));
    if (PLANS.includes(o.id)) acts.append(button('', 'What now? The plan after it', () => { history.pushState({ opening: o.id }, '', '#what-now'); window.blGo('what-now', false); }));
    for (const x of list) {
      const b = lineButton(x);
      b.onmouseenter = b.onfocus = () => show(after(x, 99)); b.onmouseleave = b.onblur = () => show(start());
      if (!x.own) { lines.append(b); continue; }
      const row = el('div', 'pgLineOwn'), ed = button('', 'Edit', () => blOwn.edit({ line: x.own })); ed.setAttribute('aria-label', 'Edit ' + x.title); row.append(b, ed); lines.append(row);
    }
    lines.append(button('pgLine pgAdd', '+ Add your own line', () => blOwn.edit({ opening: o.id })));
    const top = blTest.best(o.id);
    right.append(el('h3', '', o.name), el('p', '', o.about), o.odd ? el('p', 'pgWarn', 'Honest warning: ' + o.odd) : '', el('p', 'pgCount', o.level + '. You are ' + (black ? 'Black' : 'White') + '. ' + ok + ' of ' + many(list.length, 'line') + ' clean.' + (top ? ' Test: ' + (top[0] ? 'passed' + (top[2] === 3 ? ' without a miss' : '') : 'best ' + many(top[1], 'right move')) + '.' : '')), meter(ok, list.length), acts, how(), lines);
    const guides = [...new Set(list.map(x => x.guide).filter(Boolean))];
    if (guides.length) right.append(window.blGuide(...guides));
    wrap.append(left, right);
    O.body.replaceChildren(button('pgAllOpn', 'All openings', () => visit('')), TR.parked && TR.parked.O && TR.parked.O.it.r === o ? resume('opn') : '', wrap);
  }
  function load() {
    const mine = ++asking; trOpnLoad().then(() => { if (mine === asking && !O.root.hidden) drawOpenings(); }); drawOpenings();
  }

  // ----- called by go() -----
  const parkDrill = () => { if (mode === 'train' && TR.view !== 'menu') trPark(); };   // the same as the Train page: Continue brings it back
  const PAGES = { puzzles: [P, () => puzzleTab('puzzles', drawPuzzles)], endgames: [E2, () => { parkDrill(); drawEndgames(); }], openings: [O, () => { parkDrill(); if (OPN_DATA) drawOpenings(); else load(); }] };
  window.blPages = {};
  window.blPuzzlePage = { el, button, many, segment, meter, board, enter, dig, practice, openPuzzles, page, show, playOpening, playEndgame, add: (name, draw) => { window.blPages[name] = () => { puzzleTab(name, draw); P.root.scrollTop = 0; show(P); }; if (location.hash === '#' + name) dispatchEvent(new PopStateEvent('popstate')); } };
  for (const [name, [p, draw]] of Object.entries(PAGES)) window.blPages[name] = () => { draw(); if (p.root.hidden) p.root.scrollTop = 0; show(p); };

  // the panel's way to the Puzzles page, for phones and the classic style, where there is no top menu
  $('puzKind').closest('label').after(button('puzOpt wide pgAll', 'All puzzle modes', () => window.blGo('puzzles')));

  if (window.blPages[location.hash.slice(1)]) dispatchEvent(new PopStateEvent('popstate'));   // a reload, or a link straight to one of them
})();
