// "Find your opening" (#find-opening): six silly questions, one real suggestion. Every answer moves you along five lines, and the opening
// that points the same way wins. Every opening in FITS can come out (checked over all 4096 ways to answer).
(() => {
  'use strict';
  const { el, button, meter, board, page, show } = window.blPuzzlePage;
  const P = page('pgQuiz', 'Find your opening', 'Six silly questions, one real suggestion. The science is terrible, the openings are good.', 'All openings', 'openings');
  // the five lines: attack, safety, laziness (the same moves every game), weirdness, patience
  const ASK = [
    ['Your phone is at 4%. What do you do?', [
      ['Start a two-hour film', [3, -2, 0, 1, -1]], ['I carry three chargers', [-2, 3, 0, -1, 1]], ['It has been at 4% since 2019', [0, 0, 1, 3, 0]], ['Switch to battery saver and wait', [-1, 1, 1, 0, 3]]]],
    ['Pick a pet.', [
      ['A dragon. What could go wrong', [3, -2, -1, 0, 0]], ['A cat. It runs itself', [0, 0, 3, 0, 1]], ['A goose with a knife', [1, -1, 0, 3, -1]], ['A tortoise. It will bury me', [-1, 2, 0, 0, 3]]]],
    ['Somebody takes your seat on the bus.', [
      ['I sit on them', [3, -1, 0, 1, -1]], ['I stand near them, breathing', [0, 0, 0, 3, 2]], ['Fine. I will get it back in twenty minutes', [-1, 1, -1, 0, 3]], ['I always sit in the same other seat', [-1, 2, 3, 0, 0]]]],
    ['How do you cook?', [
      ['With fire, near my eyebrows', [3, -2, 0, 0, -1]], ['I follow the recipe to the gram', [-1, 3, -2, -1, 1]], ['One dish. Every day', [0, 1, 3, 0, 0]], ['Pickles on everything', [0, -1, 0, 3, 0]]]],
    ['A horror film character hears a noise in the cellar. You would', [
      ['Go down there and be the noise', [3, -1, 0, 1, -1]], ['Lock the door and stay in bed', [-2, 3, 1, 0, 0]], ['Move in with the ghost', [0, 0, 0, 3, 1]], ['Read the house\u2019s history first', [-1, 0, -3, 0, 3]]]],
    ['How should your next win look?', [
      ['Mate by move 20, sirens in the distance', [3, -2, 0, 0, -2]], ['Nothing happens for 50 moves, then they resign', [-2, 1, 0, 0, 3]], ['With moves I already knew', [0, 1, 3, 0, 0]], ['They have to ask what that opening was', [0, -1, 0, 3, 0]]]]
  ];
  // opening: [which color, the five lines, why it fits]
  const FITS = {
    kingsgambit: ['w', [3, -3, -1, 1, -1], 'You give up a pawn on move two and some of your king\u2019s safety with it. You will not regret it until about move nine.'],
    grandprix: ['w', [3, -1, 2, 0, -1], 'One plan: queen to h4, pawn to f5, and somebody gets mated. Usually them.'],
    scotch: ['w', [2, 0, 0, 0, 0], 'Open the center at once and get your pieces out. Honest, direct, slightly rude.'],
    london: ['w', [-1, 2, 3, 0, 1], 'The same moves against nearly everything. Your opponents will sigh. That is part of the fun.'],
    kia: ['w', [1, 1, 3, 0, 1], 'A setup, not a memory test. Get the same position every game, then walk toward their king.'],
    ruy: ['w', [-1, 1, -3, -1, 3], 'Five hundred years of theory about slowly making somebody uncomfortable.'],
    queensgambit: ['w', [-1, 2, -1, -1, 2], 'It is not even a real gambit. You get a big center and a long, polite squeeze.'],
    larsen: ['w', [0, 0, 1, 3, 0], 'You start with b3. They start thinking. You are already ahead on the clock.'],
    tromp: ['w', [2, 0, 1, 3, 0], 'A bishop on move two, before anybody has said hello. Perfectly sound, deeply annoying.'],
    english: ['w', [-1, 1, -1, 1, 3], 'You go around the center instead of through it, and you have all day.'],
    dragon: ['e', [3, -2, -1, 0, 0], 'Both kings get attacked at once and the slower one dies.'],
    caro: ['e', [-1, 3, 1, 0, 2], 'It is very hard to beat and it never looks scared.'],
    french: ['e', [0, 1, 0, 0, 2], 'You let them come, then you take their center apart brick by brick.'],
    scandinavian: ['e', [0, 0, 3, 1, 0], 'You decide the opening on move one, and there is very little to learn.'],
    nimdef: ['e', [1, -1, 0, 3, 0], 'A knight to c6 on move one. They have not prepared for it, because nobody does.'],
    e5: ['e', [1, 1, 0, -1, 0], 'The old way. Your pieces come out fast and to good squares.']
  };
  const len = v => Math.hypot(...v), like = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0) / (len(a) * len(b) || 1);
  function judge(answers) {   // six numbers from 0 to 3 -> [the white opening, the black one]
    const you = [0, 0, 0, 0, 0]; answers.forEach((a, q) => ASK[q][1][a][1].forEach((x, i) => { you[i] += x - ASK[q][1].reduce((s, o) => s + o[1][i], 0) / 4; }));   // against the average answer, or one line would win too often
    const mid = [0, 1, 2, 3, 4].map(i => Object.values(FITS).reduce((s, f) => s + f[1][i], 0) / Object.keys(FITS).length);
    const best = side => Object.entries(FITS).filter(([, f]) => f[0] === side).map(([id, f]) => [id, like(you, f[1].map((x, i) => x - mid[i]))]).sort((a, b) => b[1] - a[1])[0][0];
    return [best('w'), best('e')];
  }
  window.blQuiz = { judge, FITS, ASK };

  let given = [];
  function ask() {
    const q = given.length, [text, options] = ASK[q], box = el('div', 'qzAsk'), list = el('div', 'qzOptions');
    const h = el('h3', '', text); h.tabIndex = -1;
    options.forEach(([words], i) => list.append(button('nwPlan', words, () => { given.push(i); if (given.length < ASK.length) ask(); else { trSave.quiz = judge(given); trStore(); result(true); } })));
    const foot = el('div', 'qzFoot'); foot.append(el('span', 'pgCount', 'Question ' + (q + 1) + ' of ' + ASK.length)); if (q) foot.append(button('', 'Back', () => { given.pop(); ask(); }));
    box.append(meter(q, ASK.length), h, list, foot); P.body.replaceChildren(box); if (q) h.focus({ preventScroll: true });
  }
  async function result(fresh) {
    if (!OPN_DATA) { P.body.replaceChildren(el('p', 'pgEmpty', 'Consulting the stars\u2026')); await trOpnLoad(); if (P.root.hidden) return; }
    const [white, black] = trSave.quiz, get = id => (OPN_DATA || []).find(x => x.r.id === id && !x.own);
    const x = get(white), y = get(black); if (!x || !y) return P.body.replaceChildren(el('p', 'pgEmpty', 'The openings did not load. Check your connection.'), button('primary', 'Try again', () => result()));
    const st = [...window.blRules.line(x.r.lines[0].pgn.replace(/\{[^}]*\}/g, ' ').replace(/[!?]/g, '')).slice(0, 8)].pop().st;
    const wrap = el('div', 'pgOne'), left = el('div', 'pgOneBoard'), right = el('div', 'pgOneText'), acts = el('div', 'pgActs'), open = id => { history.pushState({ opening: id }, '', '#openings'); window.blGo('openings', false); };
    left.append(board(st.b, false)); acts.append(button('primary', 'Learn it', () => open(white)), button('', 'Take the quiz again', () => { given = []; ask(); }));
    const also = el('p', 'qzAlso'); also.append('And when you are Black, against 1. e4: ', button('qzLink', y.r.name, () => open(black)), '. ' + FITS[black][2]);
    right.append(el('p', 'pgCount', 'Your opening is the'), el('h3', '', x.r.name), el('p', '', FITS[white][2]), el('p', 'pgCount', x.r.level + ', ' + x.r.lines.length + ' lines to practise.'), acts, also);
    wrap.append(left, right); P.body.replaceChildren(wrap);
    if (fresh) { Snd.win(); Confetti.fire(1); }
  }
  window.blPages['find-opening'] = () => { given = []; const ok = Array.isArray(trSave.quiz) && FITS[trSave.quiz[0]] && FITS[trSave.quiz[1]]; if (ok) result(); else ask(); if (P.root.hidden) P.root.scrollTop = 0; show(P); };
})();
