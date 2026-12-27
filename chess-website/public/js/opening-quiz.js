// "Find your opening" (#find-opening): eight questions about how somebody plays chess, then a whole repertoire: White, against 1. e4, against 1. d4.
// How it chooses: every opening has six numbers (BOOK), every answer asks for some of those numbers (ASK), and the closest opening wins.
// Past games count too, if the player says so (it is asked at the end, from three games with an opening).
// The reasons on the result come from the same numbers, so they are always the real reasons.
(() => {
  'use strict';
  const { el, button, meter, board, page, show } = window.blPuzzlePage, R = window.blRules;
  const P = page('pgQuiz', 'Find your opening', 'Eight questions about how you play. You get an opening for White and two for Black, and the reasons why.', 'All openings', 'openings');

  // The six numbers, from 0 to 10.
  // wild: how sharp it gets. learn: how much there is to know. open: open lines (10) or a closed center (0).
  // king: how often you attack the king. give: how much material you offer. plan: how much every game looks alike.
  const LINES = ['wild', 'learn', 'open', 'king', 'give', 'plan'];
  // id: [slot, first move, the six numbers, the price you pay]
  const BOOK = {
    kia: ['w', 'any', [3, 2, 2, 6, 0, 10], 'You let Black have space at first, and the attack takes its time.'],
    italian: ['w', 'e', [4, 4, 6, 5, 1, 5], 'It is very common, so many players know how to answer it.'],
    scotch: ['w', 'e', [6, 4, 9, 5, 1, 4], 'You open the center early, so Black gets active pieces too.'],
    vienna: ['w', 'e', [6, 4, 6, 7, 4, 5], 'If Black knows the early ...d5, your attack loses most of its force.'],
    ruy: ['w', 'e', [4, 9, 4, 4, 0, 4], 'Black has many good answers, and you need something against each of them.'],
    kingsgambit: ['w', 'e', [10, 6, 9, 10, 8, 4], 'Your own king gets drafty. If the attack stops, you are simply a pawn down.'],
    danish: ['w', 'e', [9, 4, 10, 9, 9, 5], 'A calm Black gives a pawn back and is fine. It works best in fast games.'],
    ponziani: ['w', 'e', [6, 5, 7, 4, 3, 4], 'If Black knows the answer, your advantage from the first move is gone.'],
    urusov: ['w', 'e', [8, 6, 9, 8, 7, 4], 'Black can avoid it, so you also need a quiet plan B.'],
    london: ['w', 'd', [2, 2, 3, 4, 0, 10], 'It is so popular that many players have an answer ready.'],
    queensgambit: ['w', 'd', [4, 6, 5, 3, 1, 5], 'Black has several good defenses, so there is more than one plan to learn.'],
    colle: ['w', 'd', [3, 2, 4, 5, 0, 9], 'Your bishop on c1 stays at home until you get e4 in.'],
    stonewallw: ['w', 'd', [4, 2, 1, 8, 0, 10], 'You get a bad bishop and a hole on e4, for good.'],
    torre: ['w', 'd', [3, 3, 4, 5, 0, 8], 'Black gets an easy game too. You win by knowing the plans better.'],
    tromp: ['w', 'd', [5, 4, 5, 5, 1, 6], 'You often give up a bishop for a knight, and it only works after 1...Nf6.'],
    veresov: ['w', 'd', [6, 4, 6, 7, 2, 6], 'Your knight on c3 blocks your own c-pawn, so your plan depends on getting e4 in.'],
    english: ['w', 'x', [3, 8, 4, 2, 0, 5], 'The advantage comes slowly, and Black can choose from many setups.'],
    reti: ['w', 'x', [3, 6, 4, 2, 1, 5], 'You need to know a bit about several other openings, because it can turn into them.'],
    birds: ['w', 'x', [6, 4, 3, 7, 0, 8], 'Moving the f-pawn first weakens your king, and the From\u2019s Gambit goes right for it.'],
    larsen: ['w', 'x', [4, 3, 4, 4, 0, 8], 'Black gets a free hand in the center.'],
    fianchetto: ['w', 'x', [3, 3, 3, 2, 0, 8], 'It is slow, and Black gets a comfortable game too.'],
    polish: ['w', 'x', [6, 3, 6, 3, 2, 6], 'It is a bit loose. Against good play you have nothing special.'],
    vangeet: ['w', 'x', [6, 3, 6, 5, 1, 3], 'Black equalizes easily if they keep calm.'],
    caro: ['e', '', [2, 4, 4, 2, 0, 6], 'You wait a while before you get to attack anything.'],
    e5: ['e', '', [4, 5, 6, 4, 0, 4], 'White chooses what kind of game it becomes, so you need an answer to each of their tries.'],
    french: ['e', '', [5, 6, 2, 4, 0, 6], 'Your bishop on c8 sits behind its own pawns for a long time.'],
    sicilian: ['e', '', [8, 10, 7, 6, 1, 3], 'There is a mountain of theory, and White gets to attack you as well.'],
    dragon: ['e', '', [10, 9, 8, 10, 2, 6], 'Both kings get attacked. If White knows the lines better than you do, you lose quickly.'],
    scandinavian: ['e', '', [3, 2, 6, 3, 0, 8], 'Your queen comes out early, so White wins a little time by chasing it.'],
    pirc: ['e', '', [6, 5, 4, 5, 0, 7], 'White gets a big center, and you have to hit it before it rolls over you.'],
    modern: ['e', '', [6, 7, 3, 4, 0, 7], 'You get little space, and it takes experience to know when to hit back.'],
    nimdef: ['e', '', [6, 3, 5, 4, 0, 5], 'White gets more space, and your knight on c6 blocks your own c-pawn.'],
    qgd: ['d', '', [2, 4, 4, 2, 0, 7], 'Your bishop on c8 stays shut in for a while.'],
    slav: ['d', '', [3, 5, 4, 2, 0, 6], 'White usually has slightly more space, and wins take a while.'],
    kid: ['d', '', [7, 6, 2, 9, 1, 9], 'White breaks through on the queenside. If your attack is slow, you lose there.'],
    nimzo: ['d', '', [5, 8, 4, 3, 0, 4], 'You often give up the bishop pair, and White can avoid it with 3. Nf3.'],
    grunfeld: ['d', '', [8, 9, 8, 4, 1, 5], 'White gets a huge center. One slow move and it runs you over.'],
    dutch: ['d', '', [6, 4, 2, 8, 0, 7], 'Moving the f-pawn first leaves your own king a bit drafty.'],
    benko: ['d', '', [6, 5, 7, 2, 9, 9], 'You are a pawn down from the start, and the pressure has to be worth it.'],
    benoni: ['d', '', [9, 8, 6, 5, 2, 6], 'White has more space, and one bad trade leaves you squeezed.'],
    semislav: ['d', '', [7, 9, 5, 5, 1, 4], 'The sharp lines are long, and you do have to know them.']
  };
  const ODD = ['birds', 'larsen', 'polish', 'vangeet', 'danish', 'veresov', 'ponziani', 'urusov', 'nimdef', 'modern'];   // playable, but only first choice when it fits clearly better or when somebody asks for something unusual

  // An answer: words, what it asks for ({line: [number, how much it matters]}), how the result repeats it.
  const ASK = [
    { q: 'How much chess have you played?', o: [
      ['I am still learning', { learn: [3, 1] }, '', { level: 0 }],
      ['I know the basics and play now and then', { learn: [4, .4] }, '', { level: 1 }],
      ['I play a lot', {}, '', { level: 2 }]] },
    { q: 'How much do you want to learn for your opening?', o: [
      ['As little as possible. The same setup every game', { learn: [2, 2.2], plan: [9.5, 1.8] }, 'You want little to learn'],
      ['A few lines are fine', { learn: [4.5, 1.4] }, 'A few lines are fine with you'],
      ['I like studying. Give me a lot', { learn: [8.5, 1.6] }, 'You like studying']] },
    { q: 'Which position would you like to play as White?', side: 'w', o: [
      ['Open lines. Pieces everywhere, and it gets going fast', { open: [9, 1.7], wild: [7, .7] }, 'You picked the open position', { pic: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3 Bb4' }],
      ['A locked center. I bring my pieces around for an attack', { open: [2, 1.7], king: [7, .8] }, 'You picked the locked center', { pic: 'Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O Nbd2 c5 e4 Nc6 Re1 b5 e5 Nd7' }],
      ['A tidy setup. Everything is protected and nobody is in a hurry', { wild: [2, 1.7], open: [4, .7] }, 'You picked the tidy setup', { pic: 'd4 d5 Nf3 Nf6 Bf4 e6 e3 Bd6 Bg3 O-O Nbd2' }]] },
    { q: 'And as Black, after 1. e4?', side: 'b', o: [
      ['Take my share of the center and develop', { open: [6, 1.2], wild: [4, 1.2] }, 'You want your share of the center', { pic: 'e4 e5 Nf3 Nc6 Bc4 Bc5' , like: ['e5', 'scandinavian', 'nimdef', 'qgd', 'semislav', 'nimzo'] }],
      ['Build something solid that is hard to break', { wild: [2, 1.9], king: [2, .5] }, 'You want to be hard to break', { pic: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2', like: ['caro', 'french', 'qgd', 'slav', 'semislav'] }],
      ['Let White have the center, then hit back', { wild: [8, 1.6], king: [6, .4] }, 'You want to hit back', { pic: 'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7', like: ['pirc', 'modern', 'sicilian', 'dragon', 'kid', 'grunfeld', 'benoni', 'benko', 'dutch'] }]] },
    { q: 'Would you give up a pawn for an attack?', o: [
      ['Yes, gladly', { give: [8.5, 1.7], wild: [9, .8], king: [8.5, .6] }, 'You happily give up a pawn'],
      ['Only if I can see what I get for it', { give: [2, .6] }, ''],
      ['No. My pawns stay with me', { give: [0, 1.5], wild: [3, .5] }, 'You want to keep your pawns']] },
    { q: 'How do you win most of your games?', o: [
      ['I attack the king', { king: [9, 2], wild: [7, .5] }, 'You win by attacking the king'],
      ['I spot a tactic and win something', { open: [8, 1.2], wild: [7, 1] }, 'You win with tactics'],
      ['I improve my position until they crack', { wild: [3, 1.2], king: [3, .8] }, 'You win slowly'],
      ['I trade pieces and win the endgame', { wild: [2, 1.2], king: [1.5, 1.4] }, 'You win in the endgame']] },
    { q: 'What goes wrong when you lose?', o: [
      ['My king gets attacked', { wild: [2, 1.8] }, 'You lose when your king gets attacked'],
      ['I miss something in a messy position', { wild: [2, 1.3], open: [4, .6] }, 'You lose in messy positions'],
      ['I have no idea what to do after the opening', { plan: [9.5, 2.2] }, 'You run out of ideas after the opening'],
      ['I get squeezed and never do anything', { open: [8, 1], wild: [7, .9] }, 'You lose when you get squeezed']] },
    { q: 'How do you like to start as White?', side: 'w', o: [
      ['1. e4', {}, '', { first: 'e' }], ['1. d4', {}, '', { first: 'd' }],
      ['Something they do not see every day', {}, '', { first: 'x' }]] }
  ];

  // What the numbers of an opening mean in words: [up to here it counts as low, low, middle, from here it counts as high, high]
  const FACT = {
    wild: [3, 'This stays calm for a long time.', 'This has some fight in it, but no chaos.', 6, 'This gets sharp early.'],
    learn: [3, 'There is little to memorize here.', 'There is some theory here, but not a library of it.', 7, 'There is a lot to discover here, and it keeps paying off.'],
    open: [3, 'The center often stays closed here, so you have time for a plan.', 'The center can open or stay shut, and you have a say in it.', 6, 'Lines open up early here and your pieces get going.'],
    king: [3, 'This aims at a good position, not at a quick mate.', 'You can go for the king here, but you do not have to.', 6, 'Most plans here point at the other king.'],
    give: [1, 'You do not give any material away here.', 'You sometimes offer a pawn here, and you get something for it.', 6, 'You offer material early here and get open lines for it.'],
    plan: [5, 'Every game is a bit different.', 'The same ideas come back again and again.', 8, 'Here you get nearly the same plan every game.']
  };
  const fact = (line, n) => { const [low, a, b, high, c] = FACT[line]; return n <= low ? a : n >= high ? c : b; };
  // The same levels as in openings/library.json (Easy, Medium, Hard).
  const HARD = ['ruy', 'english', 'urusov', 'sicilian', 'dragon', 'modern', 'nimzo', 'grunfeld', 'benoni', 'semislav'], EASY = ['kia', 'italian', 'scotch', 'london', 'fianchetto', 'colle', 'stonewallw', 'torre', 'caro', 'e5', 'scandinavian', 'qgd'];
  const level = id => HARD.includes(id) ? 2 : EASY.includes(id) ? 0 : 1;

  // answers: for each question the number of the option, or -1 for "not sure".
  const chosen = answers => answers.map((a, q) => a >= 0 && ASK[q] ? { q, side: ASK[q].side, o: ASK[q].o[a], x: ASK[q].o[a][3] || {} } : null).filter(Boolean);
  const played = () => window.blWeek?.scores() || new Map(), ENOUGH = 3;   // opening id -> { n: games, p: points, text }
  function rank(slot, answers, games) {   // every opening for this slot, best first: [[id, points lost], ...]
    const mine = chosen(answers).filter(c => !c.side || (c.side === 'w') === (slot === 'w')), out = [];
    for (const [id, [s, first, n]] of Object.entries(BOOK)) {
      if (s !== slot) continue;
      let lost = 0;
      for (const c of mine) {
        for (const line in c.o[1]) { const [want, weight] = c.o[1][line]; lost += weight * ((n[LINES.indexOf(line)] - want) / 10) ** 2; }
        if (c.x.level !== undefined) lost += Math.max(0, level(id) - c.x.level) * (c.x.level ? .5 : .9);
        if (c.x.like) lost += c.x.like.includes(id) ? 0 : slot === 'e' ? 1.4 : .6;   // the position they picked comes from 1. e4, so it counts most there
        if (c.x.first) lost += first === c.x.first ? 0 : first === 'any' ? (c.x.first === 'd' ? .8 : 0) : 1.6;
      }
      if (ODD.includes(id) && answers[7] !== 2) lost += .3;
      const g = games?.get(id); if (g && g.n >= ENOUGH) lost -= (g.p / g.n - .5) * 3 * Math.min(g.n, 10) / 10;   // ten games are enough to be sure
      out.push([id, lost]);
    }
    const easy = id => level(id) + BOOK[id][2][1] / 100;   // a tie goes to the easier one
    return out.sort((a, b) => a[1] - b[1] || easy(a[0]) - easy(b[0]));
  }
  function reasons(id, answers) {   // the answers this opening really fits, strongest first
    const [slot, , n] = BOOK[id], out = [];
    for (const c of chosen(answers)) {
      if (!c.o[2] || c.side && (c.side === 'w') !== (slot === 'w')) continue;
      const pulls = Object.entries(c.o[1]).sort((a, b) => b[1][1] - a[1][1]), [line, [want, weight]] = pulls[0], has = n[LINES.indexOf(line)], off = Math.abs(has - want);
      if (fact(line, has) === fact(line, want)) out.push({ line, points: weight * (1 - off / 5), text: c.o[2] + '. ' + fact(line, has) });
    }
    const seen = new Set();   // one reason for each line
    return out.sort((a, b) => b.points - a.points).filter(r => !seen.has(r.line) && seen.add(r.line)).slice(0, 3).map(r => r.text);
  }
  const judge = (answers, games) => ['w', 'e', 'd'].map(s => rank(s, answers, games)[0][0]);
  window.blQuiz = { judge, rank, reasons, BOOK, ASK, level };

  const pic = (moves, flip) => board([...R.line(moves)].pop().st.b, flip);
  let given = [];
  const known = () => [...played()].filter(([id, g]) => BOOK[id] && g.n >= ENOUGH);
  async function answer(i) {
    given.push(i); if (given.length < ASK.length) return ask();
    if (!OPN_DATA) await trOpnLoad(); if (P.root.hidden || given.length !== ASK.length) return;   // the names in your games need the library
    if (known().length) askGames(); else finish(false);
  }
  function finish(games) { trSave.quiz = judge(given, games ? played() : null); trSave.quizAns = given.slice(0, ASK.length); trSave.quizGames = games; trStore(); result(true); }
  function askGames() {   // only when there is something to look at
    const box = el('div', 'qzAsk'), list = el('div', 'qzOptions'), foot = el('div', 'qzFoot'), h = el('h3', '', 'Should your past games count too?'), n = known().reduce((s, [, g]) => s + g.n, 0); h.tabIndex = -1;
    list.append(button('nwPlan', 'Yes, look at what already works for me', () => finish(true)), button('nwPlan', 'No, just my answers', () => finish(false)));
    foot.append(button('', 'Back', () => { given.pop(); ask(); }), el('span', 'pgCount', 'One last thing'));
    box.append(meter(1, 1), h, el('p', 'pgCount', n + ' of your games here started with an opening from this list.'), list, foot); P.body.replaceChildren(box); P.root.scrollTop = 0; h.focus({ preventScroll: true });
  }
  function ask() {
    const q = given.length, { q: text, o: options, side } = ASK[q], pics = options.some(o => o[3]?.pic), box = el('div', 'qzAsk' + (pics ? ' qzPics' : '')), list = el('div', 'qzOptions');
    const h = el('h3', '', text); h.tabIndex = -1;
    options.forEach(([words, , , x], i) => { const b = button('nwPlan', '', () => answer(i)); if (x?.pic) b.append(pic(x.pic, side === 'b')); b.append(el('span', '', words)); list.append(b); });
    const foot = el('div', 'qzFoot'), back = button('', 'Back', () => { given.pop(); ask(); }); back.disabled = !q;
    foot.append(back, el('span', 'pgCount', 'Question ' + (q + 1) + ' of ' + ASK.length), button('', 'Not sure', () => answer(-1)));
    box.append(meter(q, ASK.length), h, list, foot); P.body.replaceChildren(box); P.root.scrollTop = 0; if (q) h.focus({ preventScroll: true });
  }

  const HEAD = { w: 'White', e: 'Black, against 1.\u00A0e4', d: 'Black, against 1.\u00A0d4' };
  const open = id => { history.pushState({ opening: id }, '', '#openings'); window.blGo('openings', false); };
  const link = (id, name) => button('qzLink', name, () => open(id));
  function card(slot, id, answers, name, lib) {
    const x = lib(id), box = el('section', 'qzCard'), top = el('div', 'qzTop'), words = el('div');
    const at = [...R.line(x.lines[0].pgn.replace(/\{[^}]*\}/g, ' ').replace(/[!?]/g, '')).slice(0, 8)].pop().st;
    words.append(el('p', 'pgCount', HEAD[slot]), el('h3', '', x.name), el('p', 'pgCount', x.level + ', ' + x.lines.length + ' lines'));
    top.append(board(at.b, slot !== 'w'), words);
    const why = reasons(id, answers), list = el('ul', 'qzWhy'); for (const t of why) list.append(el('li', '', t));
    if (why.length < 2) list.append(el('li', '', x.about));
    const price = el('p', 'qzPrice'); price.append(el('b', '', 'The price: '), BOOK[id][3]);
    box.append(top, list, price);
    const games = trSave.quizGames ? played() : null, mine = games?.get(id), ranked = rank(slot, answers, games).filter(r => r[0] !== id);
    if (mine && mine.n >= ENOUGH) list.prepend(el('li', '', 'You already play it: ' + mine.text + ' out of ' + mine.n + ' points in your games here.'));
    const next = ranked[0][0], foot = el('div', 'qzNext');
    const also = el('p', ''); also.append('Also worth a look: ', link(next, name(next)));
    foot.append(button('primary', 'Learn it', () => open(id)), also); box.append(foot);
    return box;
  }
  async function result(fresh) {
    if (!OPN_DATA) { P.body.replaceChildren(el('p', 'pgEmpty', 'Setting up the boards\u2026')); await trOpnLoad(); if (P.root.hidden) return; }
    const lib = id => (OPN_DATA || []).find(x => x.r.id === id && !x.own)?.r, name = id => lib(id)?.name || id, ids = trSave.quiz, answers = trSave.quizAns;
    if (!ids.every(lib)) return P.body.replaceChildren(el('p', 'pgEmpty', 'The openings did not load. Check your connection.'), button('primary', 'Try again', () => result()));
    const wrap = el('div', 'qzCards'); ['w', 'e', 'd'].forEach((s, i) => wrap.append(card(s, ids[i], answers, name, lib)));
    const out = [wrap];
    if (BOOK[ids[0]][1] === 'e') {   // these need 1...e5, so say what to play when it does not come
      const p = el('p', 'qzRest'), sharp = answers[4] === 0 || answers[5] === 0; p.append('Not everybody answers 1. e4 with 1...e5. Against the Sicilian, try the ', link(sharp ? 'grandprix' : 'alapin', sharp ? 'Grand Prix Attack' : 'Alapin'), '. For the rest there is ', link('anti-e4', '1. e4 against everything else'), '.');
      out.push(p);
    }
    const acts = el('div', 'pgActs'); acts.append(button('', 'Change my answers', () => { given = []; ask(); })); out.push(acts);
    P.body.replaceChildren(...out); P.root.scrollTop = 0;
    if (fresh) Snd.win();
  }
  // Old results (two openings, from the first version of the quiz) don't count: those questions said nothing about chess.
  const done = () => Array.isArray(trSave.quiz) && trSave.quiz.length === 3 && Array.isArray(trSave.quizAns) && trSave.quizAns.length === ASK.length && trSave.quiz.every(id => BOOK[id]);
  window.blPages['find-opening'] = () => { given = []; if (done()) result(); else { ask(); if (!OPN_DATA) trOpnLoad(); } if (P.root.hidden) P.root.scrollTop = 0; show(P); };
})();
