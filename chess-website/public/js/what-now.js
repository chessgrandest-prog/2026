// "What now?" (#what-now): a position right after the opening, and four plans. One is right. The positions are in openings/plans.json.
// Every plan was checked with Stockfish, and the right ones follow the opening guides by Anton Shuravin (guide, the last part of the address).
(() => {
  'use strict';
  const { el, button, many, segment, page, show } = window.blPuzzlePage, R = window.blRules;
  const P = page('pgNow', 'What now?', 'The opening is over and nobody told you what to do next. Pick the best plan, not the best move.', 'All openings', 'openings');
  const GUIDE = 'https://chessdoctrine.com/chess-openings/';
  let DATA = null, failed = false, color = 'all', only = '', cur1 = null, streak = 0, asked = 0;
  const stat = id => ((trSave.now || {})[id]) || null;   // [times right, times wrong]
  const names = new Map();   // opening id -> name, from the library
  const name = x => names.get(x.op[0]) || '';

  async function load() {
    failed = false;
    try {
      const [r] = await Promise.all([fetch('openings/plans.json', { cache: 'no-cache' }), OPN_DATA || trOpnLoad()]);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      DATA = await r.json(); for (const x of OPN_DATA || []) if (!x.own) names.set(x.r.id, x.r.name);
    } catch (e) { console.warn('The plans did not load:', e); failed = true; }
    if (!P.root.hidden) draw();
  }
  const pool = () => DATA.filter(x => (color === 'all' || x.side === color) && (!only || x.op.includes(only)));
  function choose() {   // new ones first, then the ones you got wrong, and never the same one twice in a row
    const all = pool(), list = all.length > 1 ? all.filter(x => x !== cur1) : all;
    const w = x => { const s = stat(x.id); return !s ? 100 : s[1] > s[0] ? 8 : 1; }, top = Math.max(...list.map(w)), best = list.filter(x => w(x) === top);
    return best[Math.floor(Math.random() * best.length)];
  }

  function draw() {
    if (failed) return P.body.replaceChildren(el('p', 'pgEmpty', 'The positions did not load. Check your connection.'), button('primary', 'Try again', () => { load(); draw(); }));
    if (!DATA) return P.body.replaceChildren(el('p', 'pgEmpty', 'Loading\u2026'));
    only = history.state?.opening || ''; if (only && !pool().length) color = 'all'; if (only && !pool().length) only = '';
    if (!cur1 || !pool().includes(cur1)) cur1 = choose();
    ask(cur1);
  }
  const from = '#openings';
  function ask(x) {
    const wrap = el('div', 'pgOne'), left = el('div', 'pgOneBoard'), right = el('div', 'pgOneText ruText'), path = R.line(x.moves), st = path[path.length - 1].st, black = x.side === 'b', list = el('div', 'nwPlans'), out = el('div', 'nwOut');
    const B = window.blTry({ flip: black, label: 'The position' }); left.append(B.el); B.set(st); const last = path[path.length - 1].m; B.marks([[last.from, 'was'], [last.to, 'was']]);
    out.setAttribute('role', 'status'); asked++;
    const mix = x.o.map((o, i) => ({ san: o[0], text: o[1], why: o[2], ok: !i })).sort(() => Math.random() - .5);
    for (const o of mix) { const b = button('nwPlan', undefined, () => answer(o)); b.append(el('span', '', o.text)); b.onmouseenter = b.onfocus = () => { if (!busy) arrow(o); }; b.onmouseleave = b.onblur = () => { if (!busy && !told) B.arrows([]); }; o.b = b; list.append(b); }
    const done = DATA.filter(y => stat(y.id)?.[0]).length;
    const head = el('div', 'nwHead'); head.append(el('h3', '', 'You are ' + (black ? 'Black' : 'White') + '. What is the plan?'));
    right.append(head, list, out);
    const bar = el('div', 'pgTools pgOpnTools nwTools');
    if (only) bar.append(button('', 'Only ' + names.get(only) + ' \u2715', () => { history.replaceState(null, '', '#what-now'); cur1 = null; draw(); }));
    bar.append(segment('Your color', [['all', 'Both colors'], ['w', 'White'], ['b', 'Black']], color, v => { color = v; if (!pool().length) { history.replaceState(null, '', '#what-now'); only = ''; } if (!pool().includes(cur1)) cur1 = null; draw(); }),
      el('span', 'pgCount', done + ' of ' + DATA.length + ' found' + (streak > 1 ? ', ' + streak + ' right in a row' : '')));
    P.body.replaceChildren(bar, wrap); wrap.append(left, right);

    let busy = false, told = false;
    const arrow = o => { const m = R.find(st, o.san); B.arrows([{ from: m.from, to: m.to, bad: told && !o.ok }]); };
    function answer(o) {
      if (told) return;
      told = true; const right = mix.find(y => y.ok), s = stat(x.id) || [0, 0];
      (trSave.now = trSave.now || {})[x.id] = [s[0] + (o.ok ? 1 : 0), s[1] + (o.ok ? 0 : 1)]; trStore();
      streak = o.ok ? streak + 1 : 0; if (o.ok) Snd.good(); else Snd.bad();
      if (o.ok && streak % 5 === 0) window.StreakCore?.hit(), applySettings();   // five in a row count as today's drill
      for (const y of mix) { y.b.disabled = true; y.b.classList.toggle('yes', y.ok); y.b.classList.toggle('no', y === o && !o.ok); }
      arrow(o);
      const why = el('p', 'nwWhy', x.why), acts = el('div', 'pgActs'), show1 = button('', 'Show me', () => watch(right)), next = button('primary', 'Next position', () => { cur1 = choose(); draw(); P.root.scrollTop = 0; });
      out.replaceChildren(el('p', 'ruNote ' + (o.ok ? 'yes' : 'no'), o.ok ? ['Right.', 'Exactly.', 'That is the plan.'][asked % 3] : 'Not that one. ' + o.why), why, acts, source(x));
      acts.append(next, show1);
      const open = OPN_DATA?.find(y => y.r.id === x.op[0] && !y.own); if (open) acts.append(button('', 'Learn: ' + open.r.name, () => { history.pushState({ opening: x.op[0] }, '', from); window.blGo('openings', false); }));
      next.focus({ preventScroll: true }); acts.scrollIntoView({ block: 'nearest' });
    }
    async function watch(o) {   // plays the plan on the board, both sides
      if (busy) return; busy = true; B.set(st); const my = asked;
      for (const { m } of R.line(x.show, st)) {
        await new Promise(r => setTimeout(r, 520)); if (my !== asked || P.root.hidden) return;
        await B.play(m);
      }
      await new Promise(r => setTimeout(r, 1500)); if (my !== asked) return;
      busy = false; if (told) { B.set(st); arrow(o); }
    }
  }
  function source(x) {   // where the plan comes from, on every single position
    const p = el('p', 'pgCredit', 'Plan adapted from the ' + (x.guide.split('/')[1] === 'gambit' ? (x.guide[0] === 'k' ? 'King\u2019s Gambit' : 'Queen\u2019s Gambit') : 'opening') + ' guide by Anton Shuravin, '), a = el('a', '', 'ChessDoctrine');
    a.href = GUIDE + x.guide + '/'; a.target = '_blank'; a.rel = 'noopener';
    p.append(a, ', with permission. All four plans were checked with Stockfish, and the comments on the wrong ones are ours.'); return p;
  }
  window.blPages['what-now'] = () => { if (DATA) draw(); else { load(); draw(); } if (P.root.hidden) P.root.scrollTop = 0; show(P); };
})();
