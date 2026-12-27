// The Stats, History and By opening tabs of the Puzzles page. The attempts come from js/puzzle-log.js, the page from js/pages.js.
(() => {
  'use strict';
  const { el, button, many, segment, meter, board, enter, dig, practice, openPuzzles, add } = window.blPuzzlePage;
  const DAY = 864e5, ENOUGH = 5;   // a theme says something from this many puzzles on
  let days = 30;

  // ----- the numbers -----
  // Level: the rating at which these results would be normal. Average puzzle rating, plus 400 if you solved them all, minus 400 if you missed them all.
  function sum(list) {
    const n = list.length, ok = list.filter(x => x.ok).length;
    return { n, ok, pct: n ? Math.round(100 * ok / n) : 0, level: n ? Math.round(list.reduce((a, x) => a + x.rating, 0) / n + 800 * (ok / n - .5)) : 0 };
  }
  const usable = new Set([...themeSel.options].map(o => o.value).filter(v => v && !['crushing', 'advantage', 'equality'].includes(v)));   // themes that say something and can be practised
  function byTheme(list, all) {
    const by = new Map();
    for (const x of list) for (const t of x.themes) if (usable.has(t)) by.set(t, (by.get(t) || []).concat(x));
    return [...by].map(([theme, l]) => { const s = sum(l); return { theme, ...s, pull: (s.level * s.n + all.level * 8) / (s.n + 8) }; });   // pull: a handful of puzzles should not crown a best or a worst
  }

  // for the plan of the week (js/week-plan.js): the themes these results are clearly weaker in, worst first
  window.blPuzzlePage.weakest = list => { const all = sum(list); return { pct: all.pct, list: byTheme(list, all).filter(x => x.n >= ENOUGH && x.pull < all.level - 5 && x.ok < x.n && x.pct < all.pct).sort((a, b) => a.pull - b.pull) }; };

  // ----- the radar -----
  const S = (tag, at, text) => { const x = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in at) x.setAttribute(k, at[k]); if (text !== undefined) x.textContent = text; return x; };
  function radar(list, all) {
    const n = list.length, vals = list.map(x => x.level).concat(all.level), lo = Math.floor((Math.min(...vals) - 60) / 100) * 100, hi = Math.max(lo + 200, Math.ceil(Math.max(...vals) / 100) * 100);
    const R = 120, at = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n, r = R * (v - lo) / (hi - lo); return [r * Math.cos(a), r * Math.sin(a)]; };
    const ring = v => list.map((x, i) => at(i, v).map(c => c.toFixed(1)).join()).join(' ');
    const svg = S('svg', { viewBox: '-235 -170 470 345', class: 'pgRadar', role: 'img', 'aria-label': 'Your level by theme. ' + list.map(x => themeLabel(x.theme) + ' ' + x.level).join(', ') });
    const step = Math.ceil((hi - lo) / 400) * 100;
    for (let v = lo + step; v <= hi; v += step) svg.append(S('polygon', { points: ring(v), class: 'grid' }));
    list.forEach((x, i) => { const [a, b] = at(i, hi); svg.append(S('line', { x1: 0, y1: 0, x2: a, y2: b, class: 'grid' })); });
    svg.append(S('polygon', { points: ring(all.level), class: 'avg' }), S('polygon', { points: list.map((x, i) => at(i, x.level).join()).join(' '), class: 'you' }));
    list.forEach((x, i) => {
      const [a, b] = at(i, x.level), [c, d] = at(i, hi), side = Math.abs(c) < 12 ? 'middle' : c > 0 ? 'start' : 'end';
      const t = S('text', { x: c * 1.08, y: d * 1.08 + (Math.abs(c) < 12 ? (d < 0 ? -14 : 12) : 0), 'text-anchor': side });
      t.append(S('tspan', {}, themeLabel(x.theme)), S('tspan', { x: c * 1.08, dy: '1.15em', class: 'num' }, x.level));
      const hit = S('g', {}); hit.append(S('title', {}, themeLabel(x.theme) + ': level ' + x.level + ', ' + x.ok + ' of ' + x.n + ' solved'), S('circle', { cx: a, cy: b, r: 14, class: 'hit' }), S('circle', { cx: a, cy: b, r: 4.5, class: 'dot' }));
      svg.append(t, hit);
    });
    return svg;
  }

  // ----- Stats -----
  const digUp = (theme, words) => { const n = graveQueue(theme).length; return n ? button('', words ? words + ' ' + n : 'Dig up ' + n, () => dig(theme)) : ''; };
  function row(x) {
    const r = el('div', 'pgTheme'), t = el('div', 'pgThemeText'), nums = el('div', 'pgThemeNum'), acts = el('div', 'pgActs');
    t.append(el('strong', '', themeLabel(x.theme)), el('span', '', THEME_INFO[x.theme] || ''));
    nums.append(el('b', '', x.pct + '% solved'), meter(x.ok, x.n), el('small', '', x.ok + ' of ' + x.n + ', level ' + x.level));
    acts.append(button('', 'Practice', () => practice(x.theme)), digUp(x.theme));
    r.append(t, nums, acts); return r;
  }
  function section(title, words, list) {
    const s = el('section', 'pgSec'), h = el('div', 'pgSecHead'); h.append(el('h3', '', title), el('span', 'pgCount', words)); s.append(h, ...list.map(row)); return s;
  }
  function drawStats(body) {
    const every = logAttempts(), list = every.filter(x => !days || x.at > Date.now() - days * DAY), all = sum(list), bar = el('div', 'pgTools');
    if (!every.length) {
      const e = el('div', 'pgBlank');
      e.append(el('h3', '', 'Nothing to judge yet'), el('p', '', 'Stats count from the first puzzle you play after this page arrived. Earlier puzzles were never written down one by one, so your crimes before that are forgotten. Your rating and streak carry on.'),
        button('primary', 'Play a puzzle', () => openPuzzles('classic')));
      return body.replaceChildren(e);
    }
    bar.append(segment('Time range', [[7, '7 days'], [30, '30 days'], [90, '90 days'], [0, 'All']], days, v => { days = v; drawStats(body); }),
      el('span', 'pgCount pgWide', 'Only you can see this.' + (every.length >= LOG_MAX ? ' The last ' + LOG_MAX.toLocaleString() + ' puzzles are kept.' : '')));
    if (!list.length) return body.replaceChildren(bar, el('p', 'pgEmpty', 'No puzzles in this time. Your pieces are getting cold.'));
    const top = el('div', 'pgStats pgFour'), stat = (label, value, note, extra) => { const s = el('div', 'pgStat'); s.append(el('span', '', label), el('b', '', value), ...(extra ? [extra] : []), el('small', '', note)); top.append(s); return s; };
    const perDay = new Set(list.map(x => dayName(new Date(x.at)))).size;
    stat('Played', all.n, 'on ' + many(perDay, 'day'));
    stat('Solved', all.pct + '%', all.ok + ' solved, ' + (all.n - all.ok) + ' missed', meter(all.ok, all.n));
    stat('Level', all.level, all.n < 20 ? 'Rough, until about 20 puzzles' : 'How strong you played').title = 'The rating at which these results would be normal';
    const due = graveQueueAll(), g = stat('Graveyard', due, due ? 'missed, waiting for a rematch' : graves().length ? 'All resting for now' : 'Nobody buried. Suspicious.');
    if (due) g.append(button('', 'Dig them up', () => dig()));

    const themes = byTheme(list, all).filter(x => x.n >= ENOUGH).sort((a, b) => a.pull - b.pull), parts = [];
    const weak = themes.filter(x => x.pull < all.level - 5 && x.ok < x.n).slice(0, 5), strong = themes.filter(x => x.pull > all.level + 5 && !weak.includes(x)).reverse().slice(0, 5);
    const shape = themes.slice().sort((a, b) => b.n - a.n).slice(0, 8).sort((a, b) => LOG_THEMES.indexOf(a.theme) - LOG_THEMES.indexOf(b.theme)), pair = el('div', 'pgPair');
    if (shape.length >= 4) {
      const f = el('figure', 'pgFig'); f.append(el('figcaption', '', 'Your level in the themes you meet most'), radar(shape, all), el('small', '', 'The dashed line is your overall level, ' + all.level + '.')); pair.append(f);
    }
    if (weak.length) {
      const x = weak[0], c = el('div', 'pgNemesis'), acts = el('div', 'pgActs');
      acts.append(button('primary', 'Practice it', () => practice(x.theme)), digUp(x.theme, 'Dig up'));
      c.append(el('span', '', 'Your nemesis'), el('strong', '', themeLabel(x.theme)), el('p', '', 'It beat you ' + (x.n - x.ok === 1 ? 'once' : x.n - x.ok + ' times') + ' in ' + many(x.n, 'puzzle') + ', about ' + Math.max(1, Math.round(all.level - x.level)) + ' points below your usual level. ' + (THEME_INFO[x.theme] || '')), acts);
      pair.append(c);
    }
    if (pair.childElementCount) parts.push(pair);
    if (weak.length) parts.push(section('Weak spots', 'worst first', weak));
    if (strong.length) parts.push(section('Strong spots', 'best first', strong));
    if (!themes.length) parts.push(el('p', 'pgEmpty', 'A theme shows up here once you have met it ' + ENOUGH + ' times. About 20 puzzles should do it.'));
    const rest = themes.filter(x => !weak.includes(x) && !strong.includes(x));
    if (rest.length) { const d = el('details', 'pgRest'); d.append(el('summary', '', 'All other themes (' + rest.length + ')'), ...rest.sort((a, b) => b.n - a.n).map(row)); parts.push(d); }
    body.replaceChildren(bar, top, ...parts);
  }
  const graveQueueAll = () => gravesDue().length;

  // ----- History -----
  const KIND = { classic: 'Classic', ...Object.fromEntries(Object.entries(RUN_KINDS).map(([k, v]) => [k, v.name])) };
  function dayWord(ms) {
    const d = dayName(new Date(ms)); if (d === dayName(new Date())) return 'Today';
    const y = new Date(); y.setDate(y.getDate() - 1); if (d === dayName(y)) return 'Yesterday';
    return new Date(ms).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  }
  let only = 'all';
  function drawHistory(body) {
    const boards = logRead().b, list = logAttempts().reverse().filter(x => boards[x.id]).filter(x => only === 'all' || !x.ok), bar = el('div', 'pgTools'), parts = [];
    bar.append(segment('Show', [['all', 'All'], ['miss', 'Missed']], only, v => { only = v; drawHistory(body); }), el('span', 'pgCount pgWide', 'The last ' + LOG_BOARDS + ' puzzles. Press one to look at it again.'));
    let grid = null, last = '';
    for (const x of list) {
      const group = dayWord(x.at) + ' ' + x.kind;
      if (group !== last) {
        last = group; grid = el('div', 'pgHist'); const s = el('section', 'pgSec'), h = el('div', 'pgSecHead'); h.append(el('h3', '', KIND[x.kind]), el('span', 'pgCount', dayWord(x.at))); s.append(h, grid); parts.push(s);
      }
      const [fen, line] = boards[x.id], p = { id: x.id, fen, moves: line.split(' '), rating: x.rating, themes: x.themes };
      let st = fromFen(fen); const m = genLegal(st).find(y => uci(y) === p.moves[0]); if (m) st = makeMove(st, m);
      const b = button('pgPast ' + (x.ok ? 'ok' : 'no'), undefined, () => enter('analysis', 'ana', () => window.blPuzAnalyze(p, [])));
      b.setAttribute('aria-label', (x.ok ? 'Solved' : 'Missed') + ', rated ' + x.rating + '. Look at it on the analysis board');
      const cap = el('span'); cap.append(el('b', '', x.ok ? '\u2713 Solved' : '\u2717 Missed'), ' ' + x.rating);
      b.append(board(st.b, st.turn === 'b'), cap); grid.append(b);
    }
    if (!parts.length) parts.push(el('p', 'pgEmpty', only === 'miss' && Object.keys(boards).length ? 'No misses lately. Try harder puzzles.' : 'Your puzzles will show up here as you play them. It counts from this update on.'));
    body.replaceChildren(bar, ...parts);
  }

  // ----- By opening -----
  function playOpen(f, v) {
    themeSel.value = ''; lsSet(THEME_KEY, '');
    puzOpen = { id: f.id, name: f.name, v, label: v < 0 ? f.name : f.name + ', ' + f.vars[v] };
    const start = () => { if (puzKind !== 'classic') { puzKind = 'classic'; kindSel.value = 'classic'; lsSet(RUN_KIND_KEY, 'classic'); } puzEnter(); syncModeUI(); };
    if (mode === 'puz') {
      window.blGo('puzzle');
      return runBusyState() ? confirmDialog({ title: 'Leave this run?', text: 'Your run in progress will end.', ok: 'Leave', cancel: 'Keep going', danger: true }).then(ok => { if (ok) start(); else puzOpen = null; }) : start();
    }
    if (puzKind !== 'classic') openKind();
    enter('puzzle', 'puz', () => {});
  }
  const openKind = () => { kindSel.value = 'classic'; kindSel.dispatchEvent(new Event('change', { bubbles: true })); };
  async function drawOpen(body) {
    let list; body.replaceChildren(el('p', 'pgEmpty', 'Loading the openings\u2026'));
    try { list = await openIndex(); } catch (e) {
      if (location.hash === '#puzzle-openings') body.replaceChildren(el('p', 'pgEmpty', 'The list of openings did not load. Check your connection.'), button('primary', 'Try again', () => drawOpen(body)));
      return;
    }
    if (location.hash !== '#puzzle-openings') return;   // another tab by now
    const by = new Map(); for (const x of logAttempts()) if (x.open) by.set(x.open, (by.get(x.open) || []).concat(x));
    const bar = el('div', 'pgTools'), find = el('input', 'pgFind'), box = el('div', 'pgFams'), none = el('p', 'pgEmpty', 'No opening by that name here. Maybe you invented it.');
    find.type = 'search'; find.placeholder = 'Find an opening'; find.setAttribute('aria-label', 'Find an opening'); none.hidden = true;
    bar.append(find, el('span', 'pgCount pgWide', list.length + ' openings, most common first'));
    for (const f of list) {
      const s = el('section', 'pgFam'), h = el('div', 'pgFamHead'), mine = by.get(f.id), vars = el('div', 'pgVars'), main = button('pgFamName', f.name, () => playOpen(f, -1));
      h.append(main, el('small', '', mine ? 'You solved ' + sum(mine).ok + ' of ' + mine.length : many(f.n, 'puzzle')));
      f.vars.forEach((v, i) => vars.append(button('', v, () => playOpen(f, i)))); s.append(h); if (f.vars.length) s.append(vars); box.append(s);
    }
    find.oninput = () => {
      const q = find.value.trim().toLowerCase().replace(/'/g, ''), has = t => t.toLowerCase().replace(/'/g, '').includes(q); let any = false;
      list.forEach((f, k) => { const s = box.children[k], fam = has(f.name); let hit = fam; s.querySelectorAll('.pgVars button').forEach((b, i) => { const v = has(f.vars[i]); b.hidden = !fam && !v; hit = hit || v; }); s.hidden = !hit; any = any || hit; });
      none.hidden = any;
    };
    body.replaceChildren(bar, box, none);
  }

  // from the Openings page: an opening, or one variation of it
  window.blPuzzlePage.byOpening = async (id, name) => {
    try { const f = (await openIndex()).find(x => x.id === id); playOpen(f, name ? f.vars.indexOf(name) : -1); } catch (e) { toast('Those puzzles did not load. Check your connection.'); }
  };
  add('puzzle-stats', drawStats); add('puzzle-history', drawHistory); add('puzzle-openings', drawOpen);
})();
