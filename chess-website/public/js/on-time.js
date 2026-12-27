// Win on time: a lost position on the real board, against a bot with very little time and bad nerves. Make it think until its flag falls.
// The page is #on-time. blOnTime.on() while such a game is on the board. Results: 'chessfile.modes', time: {w: [wins per level], n: [games per level]}.
// Nothing of it is saved as an unfinished game, and there are no takebacks. Part of the lazy pack with js/modes.js.
(() => {
  'use strict';
  const { el, button, board } = window.blPuzzlePage, { part, keep } = window.blRace, html = document.documentElement, rand = window.blModes.rand;
  const LEVELS = [   // you: your clock, bot: its clock, in seconds. elo: how well it plays while it panics
    ['Worse', 'You are a bit lost. It has 25 seconds, you have a minute.', 60, 25, 1500],
    ['Lost', 'You are properly lost. It has 20 seconds, you have 45.', 45, 20, 1700],
    ['Hopeless', 'Resigning would be normal here. It has 15 seconds, you have 40.', 40, 15, 1900]
  ];
  let game = null, making = false;
  const on = () => mode === 'cpu' && !!game && !alt.on, nervous = () => window.blCast.by('norm');
  const tally = () => { const t = part('time'), row = k => LEVELS.map((_, i) => Array.isArray(t[k]) && t[k][i] || 0); return { w: row('w'), n: row('n') }; };

  // ----- the page -----
  const root = el('div', 'pgPage'), wrap = el('div', 'pgWrap'), head = el('header', 'pgTitle'), words = el('div'), body = el('div', 'pgBigs mdLost');
  root.id = 'pgOnTime'; root.hidden = true; wrap.append(head, el('p', 'mdSay', 'Checks, captures and threats make it think. Quiet moves give it time to breathe. Your own clock starts with your first move, and there are no takebacks. If all you have left is a king, running it out of time is only a draw.'), body); root.append(wrap); document.body.append(root);
  words.append(el('h2', '', 'Win on time'), el('p', '', 'You are losing. So is its clock. Play dirty.')); head.append(words, button('pgBack', 'Back to Endgames', () => window.blGo('endgames')));
  window.blPages['on-time'] = async () => {
    closeDrawer(); root.hidden = false; root.scrollTop = 0; html.classList.add('blpage'); body.replaceChildren(el('p', 'pgEmpty', 'Loading\u2026'));
    let P; try { P = await window.blModes.positions(); } catch (e) { return body.replaceChildren(el('p', 'pgEmpty', 'The positions did not load. Check your connection.')); }
    const t = tally(); body.replaceChildren(...LEVELS.map(([name, text], i) => {
      const fen = rand(P.lost[i]), b = button('pgBig', undefined, () => start(i, fen)), d = el('div');
      d.append(el('strong', '', name), el('span', '', text), el('em', '', t.n[i] ? 'Flagged it ' + t.w[i] + ' of ' + t.n[i] + ' times' : 'Not tried yet')); b.append(board(fromFen(fen).b, fen.split(' ')[1] === 'b'), d); return b;
    }));
  };

  // ----- the game -----
  function start(level, fen) {
    if (window.blLock.on()) return window.blLock.say();
    const go = () => {
      window.blHomeStrip.hold();   // a game of your own waits on the Play page
      if (mode === 'train' && TR.view !== 'menu') trPark();
      goDlg.hidden = true; const was = { tc: { ...tc }, side: sideSel.value, variant: $('variant').value }, side = fen.split(' ')[1];
      window.mimic = null; modeSel.value = 'cpu'; $('variant').value = 'std'; setTCUI({ min: 1, inc: 0 }); sideSel.value = side; pendingStart = fen + ' 0 1'; making = true; game = { level, side };
      try { newGame(); } finally { making = false; }
      setTCUI(was.tc); sideSel.value = was.side;   // your own setup stays what it was
      ck[side] = LEVELS[level][2] * 1000; ck[side === 'w' ? 'b' : 'w'] = LEVELS[level][3] * 1000; flipped = side === 'b';
      syncModeUI(); update(); renderClocks(); window.blGo('game');
      toast('You are ' + (side === 'w' ? 'White' : 'Black') + ', and lost. Make it think.', { ms: 3500 });
    };
    if (inProgress() && mode !== 'cpu' && mode !== 'two') guard(go); else go();
  }
  const again = async () => { const l = game.level, P = await window.blModes.positions(); start(l, rand(P.lost[l])); };
  const fresh = newGame; newGame = function () { if (!making) game = null; return fresh.apply(this, arguments); };

  // How long it thinks, in ms: only about what you just did to it
  function panic(st, legal, last) {
    const r = Math.random; let ms = 220 + r() * 330;
    if (inCheck(st)) ms += 700 + r() * 900;
    if (last && last.cap) ms += 450 + r() * 700;
    if (last && !last.cap) {   // did the piece you moved attack something worth more, or something nobody guards?
      const you = st.turn === 'w' ? 'b' : 'w', val = p => p.toUpperCase() === 'K' ? 0 : PVAL[p.toLowerCase()], now = { ...st, turn: you };
      if (genPseudo(now, true).some(m => m.from === last.to && m.cap && (val(m.cap) > val(st.b[last.to]) || val(m.cap) > 1 && !att(st.b, m.to, st.turn)))) ms += 500 + r() * 800;
    }
    if (legal.length > 38) ms += 150;
    return legal.length === 1 ? Math.min(ms, 350) : ms;
  }
  async function choose(left) {
    const L = LEVELS[game.level];
    if (Math.random() < (left < 5000 ? .3 : .08)) return pickMove(cur, { depth: 1, q: 1, noise: 90 });   // hands faster than head
    if (await SF.waitReady(1500)) { const u = await SF.best(toFen(cur), { elo: L[4], time: Math.min(150, left / 20) }).catch(() => null), m = legalMoves.find(x => uci(x) === u); if (m) return m; }
    return pickMove(cur, { depth: 2, q: 2, noise: 20 });
  }
  const computer = maybeComputer; maybeComputer = function () {
    if (!on() || over || cur.turn === human) return computer.apply(this, arguments);
    busy = true; statusEl.className = ''; statusEl.textContent = cpuName() + ' is sweating\u2026';
    const g = gen, t = performance.now(), left = ckRemain(cur.turn), ms = panic(cur, legalMoves, log.length ? log[log.length - 1].move : null) * (left < 4000 ? .65 : 1);
    choose(left).then(m => setTimeout(() => { if (g !== gen || over) return; busy = false; doMove(m); }, ms - (performance.now() - t)));
  };

  // ----- what the rest of the site does differently -----
  const { now, of } = window.blBots;
  window.blBots.now = () => on() ? nervous() : now(); window.blBots.of = c => on() ? c !== human ? nervous() : null : of(c);
  const not = (f, other) => function () { return on() ? other && other() : f.apply(this, arguments); };
  saveGame = not(saveGame); botAfterGame = not(botAfterGame); undo = not(undo, () => toast('No takebacks. It would use the time to calm down.'));
  const ended = onGameEnd; onGameEnd = function () {
    if (on() && !game.done) { game.done = true; const t = tally(), won = resultTag() === (human === 'w' ? '1-0' : '0-1'); t.n[game.level]++; if (won) t.w[game.level]++; keep('time', t); }
    return ended.apply(this, arguments);
  };
  const card = showGameOver; showGameOver = function () {
    const r = card.apply(this, arguments), mine = on(); $('goRematch').textContent = mine ? 'Another one' : 'Rematch'; if (!mine) { if ($('goNew').textContent === 'All levels') $('goNew').textContent = 'New game'; return r; }
    const res = resultTag(), foe = human === 'w' ? 'b' : 'w', flag = /ran out of time/.test(statusEl.textContent), won = res === (human === 'w' ? '1-0' : '0-1');
    $('goNew').textContent = 'All levels'; $('goNew').hidden = false;
    $('goTitle').textContent = won ? flag ? 'Flagged it!' : 'You just won. Normally.' : res === '1/2-1/2' ? 'A draw, from there?' : ckRemain(human) <= 0 ? 'You flagged. Ironic.' : 'It got you';
    $('goText').textContent = won ? flag ? 'Completely lost, and it does not matter. Its flag fell.' : 'From a lost position. It will not talk about this.' : statusEl.textContent + (ckRemain(human) > 0 && res !== '1/2-1/2' ? ' It had ' + (ckRemain(foe) / 1000).toFixed(1) + ' seconds left.' : '');
    return r;
  };
  for (const [id, fn] of [['goRematch', again], ['goNew', () => window.blGo('on-time')], ['newBtn', () => { const go = () => window.blGo('on-time'); if (over) go(); else guard(go); }]])
    $(id).addEventListener('click', e => { if (!on()) return; e.stopImmediatePropagation(); goDlg.hidden = true; fn(); }, true);
  window.blOnTime = { on, start, panic, LEVELS };
  if (/^#(winning|knight-paths|speedrun|on-time)$/.test(location.hash)) dispatchEvent(new PopStateEvent('popstate'));   // the pack was loaded for one of these pages
})();
