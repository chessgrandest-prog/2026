// The end of a tournament: three steps, some confetti, and what people will be talking about. js/tournaments.js shows it once it is over.
window.blPodium = (() => {
  'use strict';
  const { el } = window.blPuzzlePage, MEDAL = ['\uD83E\uDD47', '\uD83E\uDD48', '\uD83E\uDD49'];
  const seen = new Set();   // one party per tournament and visit
  const person = n => el('b', 'toName', n);
  function fact(icon, title, ...text) { const d = el('div', 'toFact'), w = el('div'), p = el('p'); p.append(...text); w.append(el('strong', '', title), p); d.append(el('i', '', icon), w); return d; }
  const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'), many = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
  function facts(t) {
    const f = t.facts || {}, out = [];
    if (f.upset) out.push(fact('\uD83D\uDCA5', 'Biggest upset', person(f.upset.a), ' beat ', person(f.upset.b), f.upset.places ? ', and finished ' + nth(f.upset.places[0]) + ' to their ' + nth(f.upset.places[1]) + '.' : ', who is rated ' + f.upset.gap + ' points higher.'));
    if (f.longest) out.push(fact('\uD83D\uDC22', 'Longest game', person(f.longest.a), f.longest.draw ? ' and ' : ' beat ', person(f.longest.b), f.longest.draw ? ' needed ' + many(f.longest.moves, 'move') + ' to agree on nothing.' : ' after ' + many(f.longest.moves, 'move') + '.'));
    if (f.quickest) out.push(fact('\u26A1', 'Quickest win', person(f.quickest.a), ' needed ' + many(f.quickest.moves, 'move') + ' against ', person(f.quickest.b), '.'));
    if (t.kind === 'puzzle') {
      if (f.streak) out.push(fact('\uD83D\uDD25', 'Longest streak', person(f.streak.a), ' solved ' + f.streak.n + ' in a row.'));
      if (f.sure) out.push(fact('\uD83C\uDFAF', 'Safest hands', person(f.sure.a), ' got ' + f.sure.pc + '% right.'));
      if (f.wild) out.push(fact('\uD83C\uDFB2', 'Boldest guesser', person(f.wild.a), ' was wrong ' + many(f.wild.n, 'time') + '. Never in doubt.'));
    } else if (f.streak) out.push(fact('\uD83D\uDD25', 'Longest streak', person(f.streak.a), ' won ' + f.streak.n + ' in a row.'));
    return out;
  }
  // rows: the players who took part, best first. points: how to write a score. words: a line for whoever is looking. more: the Rematch button
  return (t, rows, points, words, more) => {
    const root = el('section', 'toEnd'), steps = el('div', 'toSteps'), three = rows.slice(0, 3); root.setAttribute('aria-label', 'Final standings');
    for (const i of [1, 0, 2]) {   // second, first, third
      const p = three[i]; if (!p) continue; const d = el('div', 'toStep p' + p.place + (p.you ? ' you' : '')), block = el('div', 'toBlock');
      const face = window.__acct.avatar(p.name, t.facts?.pics?.[p.name] || 0); face.classList.add('big');
      block.append(el('b', '', String(p.place)), el('span', '', points(p))); d.append(el('i', 'toMedal', MEDAL[p.place - 1] || ''), face, person(p.name), block); d.style.order = [1, 0, 2].indexOf(i); steps.append(d);
    }
    const f = facts(t), list = el('div', 'toFacts'); list.append(...f); root.append(steps, el('p', 'toWords', words)); if (f.length) root.append(list); if (more) root.append(more);
    if (!seen.has(t.id)) { seen.add(t.id); if (Date.now() - t.ended < 600000 && three.some(p => p.you)) { root.classList.add('fresh'); setTimeout(() => { if (root.isConnected) { Snd.win(); Confetti.fire(1.2); } }, 500); } }
    return root;
  };
})();
