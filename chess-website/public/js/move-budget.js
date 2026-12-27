// Move budget: in a game against the computer with a clock, your name bar shows how long this move may take, and says so when you overspend.
// The switch is S.budget, on the Play page and in Settings. It never runs against people: there it would be help from outside.
(() => {
  'use strict';
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };
  const on = () => S.budget && mode === 'cpu' && !!ck && !alt.on && !!human && !window.blBots?.fighting() && !window.blOnTime?.on();
  let spent = [], told = -1;   // spent: [plies played before the move, ms used, ms allowed, the move in words]

  // What is left, spread over the moves still to come (40 in a game, never fewer than 15 to go), plus most of the extra seconds per move.
  const allowed = (left, moves, inc) => Math.min(left * .5, left / Math.max(15, 40 - moves) + inc * .8);
  const myMoves = () => log.filter(e => e.prev.turn === human).length;
  const words = ms => ms < 9950 ? (ms / 1000).toFixed(1) + ' s' : Math.round(ms / 1000) + ' s';

  const pill = el('span', 'mbPill'); pill.hidden = true;
  function show() {
    const live = on() && !over && ck.side === human; pill.hidden = !live; if (!live) return;
    const bar = clockTop.dataset.c === human ? clockTop : clockBot, tm = bar.querySelector('.tm'); if (pill.nextElementSibling !== tm) tm.before(pill);
    const cap = allowed(ck[human], myMoves(), ck.inc), used = ck[human] - ckRemain(human), left = cap - used, text = left >= 0 ? 'Budget ' + Math.ceil(left / 1000) + ' s' : Math.ceil(-left / 1000) + ' s over';
    if (pill.textContent !== text) pill.textContent = text;
    pill.classList.toggle('over', left < 0); pill.style.setProperty('--used', Math.min(100, 100 * used / cap) + '%');
    if (left < 0 && told !== log.length) { told = log.length; Snd.tick(); }   // one tick, once a move
  }
  const clocks = renderClocks; renderClocks = function () { const r = clocks.apply(this, arguments); if (cur) show(); return r; };
  const moved = ckMoved; ckMoved = function (mover) {
    if (on() && mover === human && ck.side === mover) spent.push([log.length, performance.now() - ck.t, allowed(ck[mover], myMoves() - (log.length && log[log.length - 1].prev.turn === human ? 1 : 0), ck.inc)]);
    return moved.apply(this, arguments);
  };
  const fresh = newGame; newGame = function () { spent = []; told = -1; return fresh.apply(this, arguments); };

  // ----- on the card after the game -----
  const line = el('div', 'mbSum'); line.hidden = true; $('goText').after(line);
  const card = showGameOver; showGameOver = function () {
    const r = card.apply(this, arguments), seen = new Map(); line.hidden = true;
    if (!on()) return r;
    for (const x of spent) if (x[0] <= log.length) seen.set(x[0], x);   // a move taken back and played again counts once
    const list = [...seen.values()], bad = list.filter(x => x[1] > x[2]), worst = bad.sort((a, b) => b[1] - b[2] - a[1] + a[2])[0]; if (list.length < 5) return r;
    line.hidden = false;
    if (!worst) { line.textContent = 'Move budget: never over. Your clock would like to thank you.'; return r; }
    const e = log[worst[0] - 1], first = e && e.prev;
    line.textContent = 'Move budget: over on ' + bad.length + ' of ' + list.length + ' moves. Worst: ' + (first ? first.full + (first.turn === 'w' ? '. ' : '... ') + e.san + ', ' : '') + words(worst[1]) + ' with ' + words(worst[2]) + ' to spend.';
    return r;
  };
  window.blBudget = { allowed, on, spent: () => spent };
})();
