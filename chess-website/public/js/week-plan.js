// "A plan for this week" on the Train page: three things to practice, picked from your own puzzles, games and endgames. New on Monday.
// trSave.week = { w: the Monday it began, t: when, tasks: [{ slot, kind, id, name, why, goal, base }], not: [what you swapped away] }
// The puzzles are fresh ones of a theme you are weak in, never your own old mistakes (Ryan's rule). The switch is S.weekPlan.
window.blWeek = (() => {
  'use strict';
  const { el, button, many, meter, practice, playEndgame } = window.blPuzzlePage, train = document.getElementById('blTrain');
  const box = el('section', 'wkPlan'); box.setAttribute('aria-label', 'Your plan for this week'); box.hidden = true; train.insertBefore(box, train.lastElementChild);
  const monday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; };
  const pct = (a, b) => Math.round(100 * a / b), half = n => n % 1 === .5;
  const page = (hash, state) => { if (!state) return window.blGo(hash); history.pushState(state, '', '#' + hash); window.blGo(hash, false); };

  // ----- how far along a task is, and what its button does -----
  const cleanOf = id => Object.entries(trSave.opn).reduce((s, [k, v]) => s + (k.startsWith('lib/' + id + '/') ? v.c || 0 : 0), 0), solvedOf = id => (trSave.end[id] || {}).solved || 0;
  const plays = g => Object.entries(trSave.best).reduce((s, [k, v]) => s + (k.startsWith(g + ':') ? v.plays || 0 : 0), 0), plans = () => Object.values(trSave.now || {}).reduce((s, x) => s + (x[0] || 0), 0);
  const KINDS = {
    theme: { now: (x, W) => logAttempts().filter(p => p.at >= W.t && p.ok && p.themes.includes(x.id)).length, go: x => practice(x.id) },
    opening: { now: x => cleanOf(x.id), go: x => page('openings', { opening: x.id }) },
    ending: { now: x => solvedOf(x.id), go: x => playEndgame(x.id) },
    rules: { now: () => Object.keys(trSave.rules || {}).length, go: () => page('rules') },
    quiz: { now: () => found() ? 1 : 0, go: () => page('find-opening') },
    plans: { now: plans, go: () => page('what-now') },
    squares: { now: () => plays('find'), go: () => { window.blGo('drill'); trPick('find'); } },
    daily: { now: (x, W) => Object.keys(dailyLog()).filter(d => new Date(d + 'T12:00') >= new Date(W.t0)).length, go: () => window.blPuzzlePage.openPuzzles('daily') }
  };
  const start = x => ['theme', 'daily'].includes(x.kind) ? 0 : KINDS[x.kind].now(x);   // those two count by date

  // ----- what to suggest -----
  const found = () => Array.isArray(trSave.quiz) && trSave.quiz.length === 3;   // shorter results are from the first quiz, which said nothing about chess
  const task = (slot, kind, id, name, why, goal) => ({ slot, kind, id, name, why, goal });
  function puzzles() {   // themes, worst first
    const all = logAttempts().filter(x => x.at > Date.now() - 90 * 864e5), out = [], w = window.blPuzzlePage.weakest(all);
    for (const x of w.list) out.push(task('Puzzles', 'theme', x.theme, themeLabel(x.theme), 'You solve ' + x.pct + '% of these, and ' + w.pct + '% of all puzzles.', 10));
    if (!puzStats.attempts && !all.length) out.push(task('Puzzles', 'theme', 'mateIn1', themeLabel('mateIn1'), 'You have not solved a puzzle yet. These are the friendliest.', 10));
    else for (const t of ['fork', 'pin', 'mateIn2', 'hangingPiece']) if (!all.some(x => x.themes.includes(t))) out.push(task('Puzzles', 'theme', t, themeLabel(t), 'You have not met any of these lately.', 10));
    out.push(task('Puzzles', 'daily', '', 'Daily Dozen, three times', 'Twelve puzzles, the same for everybody.', 3));
    return out;
  }
  const AS_WHITE = [[/sicilian/, 'alapin'], [/caro-kann|french|pirc|scandinavian|modern|alekhine|petrov/, 'anti-e4']];
  const scoreText = p => (Math.floor(p) || !half(p) ? Math.floor(p) : '') + (half(p) ? '\u00BD' : '');
  const shelf = () => [...new Map((OPN_DATA || []).filter(x => !x.own && !x.r.odd && x.r.slot !== 't').map(x => [x.r.id, x.r])).values()].sort((a, b) => b.name.length - a.name.length);
  function byOpening() {   // your own games: opening in the library -> { n: games, p: points }. The quiz uses it too
    const by = new Map(), lib = shelf(), plain = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), games = lsGet(GAMES_KEY, []);
    for (const g of Array.isArray(games) ? games : []) {
      const name = g && (g.you === 'w' || g.you === 'b') && !g.v && String(g.pgn).match(/\[Opening "([^"]*)"\]/), me = name && plain(name[1]); if (!me) continue;
      const home = lib.find(r => r.side === g.you && me.includes(plain(r.name))) || g.you === 'w' && lib.find(r => r.id === (AS_WHITE.find(x => x[0].test(me)) || [])[1]); if (!home) continue;
      const s = by.get(home) || { n: 0, p: 0 }; s.n++; s.p += g.result === '1/2-1/2' ? .5 : g.result === (g.you === 'w' ? '1-0' : '0-1') ? 1 : 0; by.set(home, s);
    }
    return by;
  }
  const scores = () => new Map([...byOpening()].map(([r, s]) => [r.id, { ...s, text: scoreText(s.p) }]));
  function openings() {   // from your games when there are at least three, then from the lines you miss
    const out = [], by = byOpening(), lib = shelf();
    for (const [r, s] of [...by].filter(([, s]) => s.n >= 3 && s.p / s.n < .6).sort((a, b) => a[1].p / a[1].n - b[1].p / b[1].n)) {
      out.push(task('Opening', 'opening', r.id, r.name, 'You scored ' + scoreText(s.p) + ' out of ' + s.n + ' with it.', 3));
    }
    const miss = lib.map(r => { let t = 0, m = 0; for (const k in trSave.opn) if (k.startsWith('lib/' + r.id + '/')) { t += trSave.opn[k].t || 0; m += trSave.opn[k].m || 0; } return { r, t, m }; }).filter(x => x.m && !out.some(o => o.id === x.r.id)).sort((a, b) => b.m / b.t - a.m / a.t);
    for (const { r, t, m } of miss) out.push(task('Opening', 'opening', r.id, r.name, many(m, 'miss').replace('misss', 'misses') + ' in ' + many(t, 'line') + ' so far.', 3));
    if (!found()) out.push(task('Opening', 'quiz', '', 'Find your opening', 'Eight questions about how you play, and openings that fit.', 1));
    else for (const id of trSave.quiz) { const r = lib.find(x => x.id === id); if (r && !out.some(o => o.id === id)) out.push(task('Opening', 'opening', id, r.name, 'The quiz gave you this one.', 3)); }
    out.push(task('Opening', 'plans', '', 'What now?', plans() ? 'Finding the plan after the opening.' : 'You have never tried it.', 5));
    return out;
  }
  function endings() {
    const s = p => trSave.end[p.id] || {}, open = TR_END.filter(p => !solvedOf(p.id)), tried = open.filter(p => s(p).tries).sort((a, b) => s(b).tries - s(a).tries), out = [];
    for (const p of tried) out.push(task('Endgame', 'ending', p.id, p.name, 'You tried it ' + (s(p).tries === 1 ? 'once' : s(p).tries + ' times') + ' and never solved it.', 1));
    for (const p of open.filter(p => !s(p).tries).slice(0, 4)) out.push(task('Endgame', 'ending', p.id, p.name, 'You have never tried this one.', 1));
    if (!out.length) { const p = TR_END[TR_END.length - 1]; out.push(task('Endgame', 'ending', p.id, p.name, 'You solved everything. Show me again.', 1)); }
    out.push(task('Vision', 'squares', '', 'Find the square, three rounds', plays('find') ? 'Your best is ' + Math.max(...Object.entries(trSave.best).filter(([k]) => k.startsWith('find:')).map(([, v]) => v.score || 0)) + '.' : 'You have never played it.', 3));
    return out;
  }
  const fresh = () => !(trSave.rules && Object.keys(trSave.rules).length > 5) && puzStats.attempts < 10 && (lsGet(GAMES_KEY, []) || []).length < 3 && !Object.keys(trSave.opn).length;
  const pools = () => [puzzles(), fresh() ? [task('Rules', 'rules', '', 'Learn the rules', 'You are new here. Do the first five tiny lessons.', 5), ...openings()] : openings(), endings()];
  const key = x => x.kind + ':' + x.id;
  const begin = x => ({ ...x, base: start(x) });

  function make() {
    const m = monday(), W = { w: dayName(m), t0: +m, t: Date.now(), tasks: [], not: [] };
    for (const list of pools()) W.tasks.push(begin(list[0]));
    trSave.week = W; trStore(); return W;
  }
  function swap(i) {
    const W = trSave.week; W.not.push(key(W.tasks[i]));
    const list = pools()[i], used = W.tasks.map(key), next = list.find(x => !W.not.includes(key(x)) && !used.includes(key(x))) || (W.not = [key(W.tasks[i])], list.find(x => !used.includes(key(x))));   // been through all of them: start again
    if (next) W.tasks[i] = begin(next); trStore(); draw(); box.querySelectorAll('.wkSwap')[i]?.focus();
  }

  // ----- the three cards -----
  let loading = false;
  function draw() {
    box.hidden = !S.weekPlan; if (!S.weekPlan || train.hidden) return;
    let W = trSave.week;
    if (!W || !Array.isArray(W.tasks) || W.tasks.length !== 3 || !W.tasks.every(x => x && KINDS[x.kind]) || W.w !== dayName(monday())) {
      if (!OPN_DATA && !OPN_FAIL) { box.replaceChildren(); if (!loading) { loading = true; trOpnLoad().then(() => { loading = false; draw(); }); } return; }   // the opening task needs their names
      W = make();
    }
    const far = W.tasks.map(x => Math.max(0, Math.min(x.goal, KINDS[x.kind].now(x, W) - (x.base || 0)))), all = far.every((n, i) => n >= W.tasks[i].goal);
    const head = el('div', 'wkHead'); head.append(el('h3', '', all ? 'Your week is done. Go outside.' : 'Your plan for this week'), el('span', '', 'A new one every Monday'));
    const row = el('div', 'wkRow');
    W.tasks.forEach((x, i) => {
      const ok = far[i] >= x.goal, c = el('div', 'wkCard' + (ok ? ' done' : '')), t = el('div', 'wkText'), acts = el('div', 'wkActs');
      const count = el('span', 'wkCount'); count.append(meter(far[i], x.goal), el('small', '', ok ? '\u2713 Done' : far[i] + ' of ' + x.goal));
      t.append(el('small', '', x.slot), el('b', '', x.name), el('span', '', x.why), count);
      const go = button('primary', far[i] ? 'Go on' : 'Go', () => KINDS[x.kind].go(x)); go.setAttribute('aria-label', (far[i] ? 'Go on: ' : 'Go: ') + x.name);
      if (!ok) { const s = button('wkSwap', 'Swap', () => swap(i)); s.title = 'Something else instead'; s.setAttribute('aria-label', 'Something else instead of ' + x.name); acts.append(s, go); }
      c.append(t, acts); row.append(c);
    });
    box.replaceChildren(head, row);
  }
  new MutationObserver(draw).observe(train, { attributes: true, attributeFilter: ['hidden'] });
  const apply = applySettings; applySettings = function () { apply.apply(this, arguments); draw(); };
  draw();
  return { draw, make, pools, scores };
})();
