// The test of a whole opening: random lines, no hints, over when you have missed three moves or played every line.
// It runs in the opening trainer (js/core/train-openings.js). TR.O.test holds it, and the trainer asks blTest at the few places where a test differs.
//   { r: the opening, left: lines still to come, seen: lines played, right, tries: moves you had to find, lives, known: positions you already solved, missed: [{ it, k, say }] }
window.blTest = (() => {
  'use strict';
  const LIVES = 3, many = (n, w, p) => n + ' ' + (n === 1 ? w : p || w + 's');
  const best = id => (trSave.test || {})[id];
  const shuffle = l => { for (let i = l.length - 1; i > 0; i--) { const j = trRand(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l; };

  function start(r) {   // r: an opening, as in the library
    const lines = shuffle(trOpnAll().filter(x => x.r === r || x.r.id === r.id)); if (!lines.length) return;
    TR.game = 'opn'; next({ r, all: lines.length, left: lines, seen: 0, right: 0, tries: 0, lives: LIVES, known: new Set(), missed: [], over: false });
  }
  function next(T) {
    const it = T.left.shift(); T.seen++;
    trOpnStart(false, it, T);
    trSetStatus('Line ' + T.seen + ' of ' + T.all + '. You are ' + (it.side === 'w' ? 'White' : 'Black') + '.');
  }
  const here = k => posKey(cur) + k.u;
  // Your move. The ones you proved a minute ago are played for you, so a test is about new positions.
  function known(O, k) {
    if (!O.test.known.has(here(k))) return false;
    O.busy = true; const my = TR.seq;
    setTimeout(() => { if (my !== TR.seq || !TR.O || TR.O.done) return; O.busy = false; trEndApply(genLegal(cur).find(x => uci(x) === k.u)); trOpnStep(k); }, 260);
    return true;
  }
  function good(O, k, was) { const T = O.test; T.known.add(was + k.u); if (!O.rowMiss) { T.right++; T.tries++; } }
  function other(O, x) {   // you played another line of this opening. That is no mistake: the test goes on in that line
    let n = x.root; for (let i = 0; i < O.path.length; i++) n = n.n[0];
    O.it = x; O.node = n; O.test.left = O.test.left.filter(y => y !== x); return true;
  }
  function miss(O, m) {
    const T = O.test, k = trOpnKids(O.node)[0]; if (O.rowMiss > 1) { trSetStatus('The green arrow is not a trap. Play ' + trOpnClean(k.s) + '.', 'warn'); trOpnShow(true); return; }   // each move costs one life at most
    T.lives--; T.tries++; T.missed.push({ it: O.it, k, at: O.path.slice(), san: toSAN(cur, m, genLegal(cur)) });
    trOpnShow(true);
    if (T.lives) return trSetStatus('The book says ' + trOpnClean(k.s) + '. ' + (T.lives === 1 ? 'One life left.' : many(T.lives, 'life', 'lives') + ' left.') + ' Play it to go on.', 'warn');
    finish(O);
  }
  function lineDone(O) {   // the end of a line
    const T = O.test; if (!T.left.length) return finish(O);
    trSetStatus('Line done. Next one\u2026'); const my = TR.seq; setTimeout(() => { if (my === TR.seq && TR.O === O && mode === 'train') next(T); }, 900);
  }
  function finish(O) {
    const T = O.test, id = T.r.id, was = best(id); T.over = O.done = true; O.busy = false; TR.rev++;
    const score = [T.lives ? 1 : 0, T.right, T.lives]; T.isBest = !was || score[0] > was[0] || score[0] === was[0] && (T.right > was[1] || T.right === was[1] && T.lives > was[2]);
    if (T.isBest) { (trSave.test = trSave.test || {})[id] = score; } trStore();
    if (T.lives) { Snd.win(); Confetti.fire(1); } else Snd.lose();
    trSetStatus(T.lives ? 'You know the whole opening. ' + (T.lives === LIVES ? 'Not one miss. Show-off.' : many(LIVES - T.lives, 'miss', 'misses') + '.') : 'Three misses. The test is over after ' + many(T.right, 'right move') + '.', T.lives ? '' : 'warn');
    if (T.lives) TR.arrow = null; update();
  }
  const hearts = T => '\u2665'.repeat(T.lives) + '\u2661'.repeat(LIVES - T.lives);
  function panel(w, O) {
    const T = O.test, head = E('p', 'trStat'); head.append(E('b', null, 'Test: ' + T.r.name), ' \u00B7 you play ' + (O.side === 'w' ? 'White' : 'Black')); w.appendChild(head);
    const h = E('p', 'trBig otHearts', hearts(T)); h.setAttribute('role', 'img'); h.setAttribute('aria-label', many(T.lives, 'life', 'lives') + ' left'); w.appendChild(h);
    trStat(w, 'Right moves', T.right); trStat(w, 'Lines', T.seen + ' of ' + T.all);
    if (!T.over) {
      w.appendChild(E('p', 'trDesc', trOpnPathText(O.path, O.it) || 'Start position'));
      if (O.done) return;
      w.appendChild(E('div', 'trBtns')).append(trBtn('Start over', () => start(T.r)), trBtn('Give up', trToList)); return;
    }
    const b = best(T.r.id); w.appendChild(E('p', 'trDesc', T.isBest ? 'That is your best so far.' : 'Your best: ' + (b[0] ? 'the whole opening' : many(b[1], 'right move')) + '.'));
    w.appendChild(E('div', 'trBtns')).append(trBtn('Test again', () => start(T.r), true), trBtn('Menu', trToList));
    if (T.missed.length) {
      w.appendChild(E('h3', 'trName', 'What you missed'));
      for (const x of T.missed) {
        const k = x.at.length, n = Math.floor(k / 2) + 1 + (k % 2 ? '...' : '. '), d = E('div', 'otMiss');
        d.append(E('p', 'trDesc', 'You played ' + n + x.san + ', the book has ' + n + trOpnClean(x.k.s) + '.' + (x.k.c ? ' ' + x.k.c : '')), trBtn('Practise ' + x.it.title, () => { Object.assign(trSave.cfg, { opnGroup: x.it.r.name, opnLine: x.it.key }); trStore(); trOpnStart(false, x.it); }));
        w.appendChild(d);
      }
      const g = [...new Set(T.missed.map(x => x.it.guide).filter(Boolean))]; if (g.length && T.missed.some(x => x.k.c)) w.appendChild(window.blGuide(...g));
    }
  }
  return { start, known, good, other, miss, lineDone, finish, panel, hearts, best, here };
})();
