// The end of a game says more than who won: the opening, how accurate both sides were, the XP, and your worst move, one tap away
// from a second try. Also "Analyze this" for puzzles, which opens them on the analysis board.
(() => {
  'use strict';
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const button = (text, fn, cls) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const box = $('goSum');

  // ----- after a game against the computer or a person -----
  let now = null;   // the summary on the screen: {seq, nodes, rows}
  const alive = s => now === s && s.seq === gameSeq && !goDlg.hidden;
  function row(s, name) { const d = el('div', 'gsRow'), v = el('span', '', ''); d.append(el('b', '', name), v); box.appendChild(d); return s.rows[name] = v; }
  const look = (node, o) => new Promise(done => {
    let last = null;
    Eng.go(toFen(node.st), { ...o, multipv:1 }, info => { last = info; }, () => {
      if (last) { const l = last.lines[0]; node.ev = lineEv(l, node.st.turn); node.best = l.pv[0]; node.pv = l.pv.slice(0, 12); } else if (!node.ev) node.ev = { cp:0, mate:null };
      done();
    });
  });
  const them = () => mode !== 'cpu' ? 'opponent ' : cpuName() === 'Computer' ? 'computer ' : cpuName() + ' ';
  // the same steps as Computer analysis on Fast, without leaving the game
  async function check(s) {
    const q = REVIEW_Q.fast, n = s.nodes, out = s.rows.Accuracy;
    for (let i = 0; i < n.length; i++) {
      n[i].term = termInfo(n[i].st);
      if (n[i].term) n[i].ev = n[i].term; else await look(n[i], q);
      if (!alive(s)) return;
      out.textContent = 'Checking your moves\u2026 ' + Math.round(100 * (i + 1) / n.length) + '%';
    }
    for (let d; (d = doubtful(n, s)).node;) {
      out.textContent = 'Taking a second look at the suspicious ones\u2026';
      await look(d.node, { depth:q.depth + 6, time:q.time * 4 }); d.node.sure = s;
      if (!alive(s)) return;
    }
    s.review = gradeMoves(n, classOfTC(tc)); s.review.quick = true; blReview.save(n, s.review, human, { t:Date.now(), m:mode }, false, resultTag());
    const pc = c => isFinite(s.review.acc[c]) ? Math.round(s.review.acc[c]) + '%' : '\u2013', foe = human === 'w' ? 'b' : 'w';
    out.textContent = 'You ' + pc(human) + ', ' + them() + pc(foe);
    if (s.review.rating[human]) row(s, 'Played like').textContent = 'You ' + blReview.ratingText(s.review.rating[human]) + ', ' + them() + blReview.ratingText(s.review.rating[foe]) + ' (a rough guess)';
    const mine = n.slice(1).filter((x, i) => n[i].st.turn === human && x.drop >= 5), bad = mine.reduce((a, b) => !a || b.drop > a.drop ? b : a, null);
    const v = row(s, 'Worst move');
    if (!bad) { v.textContent = 'Nothing worth crying about. Suspicious.'; return; }
    const i = n.indexOf(bad), at = n[i - 1], why = blExplain({ ...bad, parent:at, mv:bad.move, hero:human });   // why it was bad, unless that gives the answer away
    v.append(Math.floor((i - 1 + s.first) / 2) + 1 + (at.st.turn === 'w' ? '. ' : '... '), el('strong', bad.cls, bad.san), ', ' + (bad.cls === 'inaccuracy' ? 'an ' : 'a ') + bad.cls + '. Your chances of winning went from ' + Math.round(povWin(at.ev, human)) + '% to ' + Math.round(povWin(bad.ev, human)) + '%.' + (why && !why.best ? ' ' + why.text : ''),
      button('Find a better move', () => replay(s, i), 'gsGo'));
  }
  function start() {
    if ((mode !== 'cpu' && mode !== 'net') || alt.on) return;
    const s = now = { seq:gameSeq, rows:{} }, plain = VAR === 'std' && !(window.__ghost && window.__ghost.touched());
    box.replaceChildren(); box.hidden = false;
    if (plain) { const o = openingNow(); if (o) row(s, 'Opening').textContent = o.name; }
    if (plain && log.length >= 6) row(s, 'Accuracy').textContent = 'Checking your moves\u2026';
    xp();
    if (!s.rows.Accuracy) { box.hidden = !box.firstChild; return; }
    s.first = (log[0].prev.full - 1) * 2 + (log[0].prev.turn === 'b' ? 1 : 0);
    s.nodes = log.map((e, i) => ({ st:e.prev, uci:i ? uci(log[i - 1].move) : '', san:i ? log[i - 1].san : '', move:i ? log[i - 1].move : null }));
    s.nodes.push({ st:cur, uci:uci(log[log.length - 1].move), san:log[log.length - 1].san, move:log[log.length - 1].move });
    check(s);
  }
  function xp() {
    const x = window.blXp;
    if (!now || now.seq !== gameSeq || !x || x.seq !== now.seq) return;
    (now.rows.XP || row(now, 'XP')).textContent = x.text; box.hidden = false;
  }
  addEventListener('blxp', xp);
  const card = showGameOver;
  showGameOver = function () { card(); box.hidden = true; now = null; start(); };
  // when the window closes, the engine is needed elsewhere or not at all
  new MutationObserver(() => { if (goDlg.hidden && now) { if (now.nodes && !now.review && now.seq === gameSeq) Eng.stop(); now = null; } }).observe(goDlg, { attributes:true, attributeFilter:['hidden'] });

  // go back to the position before the worst move, with the question already asked
  function replay(s, i) {
    const names = playerNames(), src = { moves:s.nodes.slice(1).map(n => n.move), start:s.nodes[0].st, flipped, hero:human, own:{ t:Date.now(), m:mode }, clk:moveClocks(), tc:ck ? { min:tc.min, inc:tc.inc } : null, meta:{ white:names[0], black:names[1], result:resultTag() } };
    goDlg.hidden = true;
    board(src);
    mainline().forEach((n, k) => { const { ev, best, pv, cls, kind, drop, term } = s.nodes[k]; Object.assign(n, { ev, best, pv, cls, kind, drop, term }); });
    AN.review = s.review;
    AN.retry = { list:[mainline()[i]], idx:0, active:true, solved:0, state:'ask', msg:'', warn:false, pos:null };
    flipped = human === 'b';
    retryShow();
  }
  function board(src) {
    const wasNet = mode === 'net';
    mode = 'ana'; modeSel.value = 'ana'; document.body.className = 'mode-ana';
    if (wasNet) teardownNet();
    puz = null; ck = null; newBtn.textContent = 'New game';
    anaStart(src);
  }

  // ----- puzzles on the analysis board -----
  // the solution is the main line, and the moves you tried are side lines
  window.blPuzAnalyze = (p, wrong) => {
    runStop();
    const start = fromFen(p.fen), moves = [];
    for (let st = start, i = 0; i < p.moves.length; i++) { const m = genLegal(st).find(x => uci(x) === p.moves[i]); if (!m) break; moves.push(m); st = makeMove(st, m); }
    const mine = start.turn === 'w' ? 'b' : 'w';
    board({ moves, start, flipped:mine === 'b', hero:mine, meta:mine === 'w' ? { white:'You', black:'Puzzle' } : { white:'Puzzle', black:'You' } });
    const line = mainline(), tried = [];
    for (const w of wrong) { const at = line[w.i], m = at && genLegal(at.st).find(x => uci(x) === w.u); if (m) tried.push(addChild(at, m)); }
    AN.puzzle = true; AN.tried = tried[0] || null;
    anaGo(tried.length ? tried[0].parent : line[1] || line[0]);
    AN.note = tried.length ? 'You played ' + tried[0].san + ' here.' : 'The solution is in the move list. Try your own ideas on the board.';
    update();
    closeDrawer();
  };
  const back = button('Back to puzzles', () => { modeSel.value = 'puz'; newGame(); }, 'primary'); back.id = 'puzBack';
  // your own wrong move, one tap away: the engine then shows how it gets punished
  const mine = button('See my move', () => anaGo(AN.node === AN.tried ? AN.tried.parent : AN.tried)); mine.id = 'puzMine';
  back.hidden = mine.hidden = true;   // the page may have been drawn already
  document.querySelector('#anaBottom .acts').prepend(back, mine);
  const draw = renderAna;
  renderAna = function () { draw(); back.hidden = !AN.puzzle; mine.hidden = !AN.tried; if (AN.tried) mine.textContent = AN.node === AN.tried ? 'Back to the puzzle' : 'See my move'; };

  // the puzzles you missed, at the end of a timed run
  const result = runRenderResult;
  runRenderResult = function (res) {
    result(res);
    if (run.battle || !run.lost) return;
    const seen = new Map(run.lost.map(x => [x.p.id, x])), d = el('div', 'gsLost');
    d.append(el('div', 'rrLine', seen.size === 1 ? 'See what went wrong:' : 'See what went wrong in the ' + seen.size + ' you missed:'));
    [...seen.values()].slice(-12).forEach((x, i) => { const b = button('Puzzle ' + (i + 1), () => window.blPuzAnalyze(x.p, x.wrong)); b.title = 'Rated ' + x.p.rating; d.append(b); });
    res.appendChild(d);
  };
})();
