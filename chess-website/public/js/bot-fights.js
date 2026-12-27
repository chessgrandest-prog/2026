// Bot fights: two bots play each other on the real board and you guess who wins. #fights is the page where you pick them.
// A fight is a game against the computer without you in it: blBots.fight holds both bots and human is null.
// Nothing about it is saved, sent or counted for you, except how often you guessed right (bot.fights).
(() => {
  'use strict';
  const { el, button, segment } = window.blPuzzlePage, html = document.documentElement, B = window.blBots, cast = window.blCast;
  const LONG = 300, SPEEDS = [['quick', 'Quick'], ['normal', 'Normal'], ['slow', 'Slow']];
  if (!SPEEDS.some(s => s[0] === bot.fightSpeed)) bot.fightSpeed = 'normal';
  const tally = () => bot.fights = { ok: 0, all: 0, ...(bot.fights && typeof bot.fights === 'object' ? bot.fights : {}) };
  const rand = l => l[Math.floor(Math.random() * l.length)];

  // ----- the page -----
  const root = el('div', 'pgPage'), wrap = el('div', 'pgWrap'), head = el('header', 'pgTitle'), words = el('div'), body = el('div', 'pgBody');
  root.id = 'pgFights'; root.hidden = true; root.append(wrap); wrap.append(head, body); document.body.append(root);
  words.append(el('h2', '', 'Bot fights'), el('p', '', 'Pick two, guess who wins, watch it happen. No bots are harmed. Emotionally, yes.'));
  head.append(words, button('pgBack', 'Back to Play', () => window.blGo('play')));
  const sel = { w: 'rocco', b: 'duchess', guess: '' }; let slot = 'w';
  function pickBot(id) { const o = slot === 'w' ? 'b' : 'w'; if (sel[o] === id) sel[o] = sel[slot]; sel[slot] = id; slot = o; sel.guess = ''; }
  function draw(focus) {
    const corner = c => { const b = cast.by(sel[c]), x = button('bfSide' + (slot === c ? ' on' : ''), undefined, () => { slot = c; draw('.bfSide:nth-of-type(' + (c === 'w' ? 1 : 2) + ')'); }), f = el('span'), t = el('span', 'bfWords'); f.innerHTML = cast.face(b.id);
      t.append(el('small', '', c === 'w' ? 'White' : 'Black'), el('b', '', b.name), el('span', '', b.level + '. ' + b.style + '.')); x.append(f, t); x.setAttribute('aria-pressed', slot === c); return x; };
    const ring = el('div', 'bfRing'); ring.append(corner('w'), el('span', 'bfVs', 'VS'), corner('b'));
    const grid = el('div', 'bfGrid'); for (const b of cast.list) { const x = button('bfPick' + (sel.w === b.id || sel.b === b.id ? ' on' : ''), undefined, () => { pickBot(b.id); draw('.bfPick[data-id=' + b.id + ']'); }); x.dataset.id = b.id; x.innerHTML = cast.face(b.id); x.append(el('b', '', b.name.replace(/^(The|Professor) /, ''))); x.title = b.name + ', ' + b.level.toLowerCase(); grid.append(x); }
    const mix = button('bfMix', 'Surprise me', () => { const a = rand(cast.list), i = cast.list.indexOf(a), l = cast.list.filter((b, j) => j !== i && Math.abs(i - j) < 4); [sel.w, sel.b] = [a.id, rand(l).id]; sel.guess = ''; draw('.bfMix'); });
    const bet = el('div', 'bfBet'), go = button('primary bfGo', sel.guess ? 'Start the fight' : 'Guess first, then they fight', () => start(sel.w, sel.b, sel.guess)); go.disabled = !sel.guess;
    bet.append(el('h3', '', 'Who wins?'), segment('Who wins', [['w', cast.by(sel.w).name], ['d', 'A draw'], ['b', cast.by(sel.b).name]], sel.guess, v => { sel.guess = v; draw('.bfGo'); }));
    const t = tally(), notes = [cast.by(sel.w), cast.by(sel.b)].filter(b => b.note).map(b => b.name + ': ' + b.note.toLowerCase()), foot = el('p', 'bfNote', [t.all ? 'You guessed ' + t.ok + ' of ' + t.all + ' right so far.' : '', ...notes].filter(Boolean).join(' '));
    body.replaceChildren(ring, el('p', 'bfHint', 'Now picking: ' + (slot === 'w' ? 'White' : 'Black')), grid, mix, bet, go, foot);
    if (focus) body.querySelector(focus)?.focus({ preventScroll: true });
  }
  window.blPages.fights = () => { closeDrawer(); draw(); root.hidden = false; html.classList.add('blpage'); };

  // ----- the fight -----
  let making = false;
  function start(w, b, guess) {
    if (window.blLock.on()) return window.blLock.say();
    const go = () => {
      window.blHomeStrip.hold();   // a game of your own waits on the Play page
      if (mode === 'train' && TR.view !== 'menu') trPark();
      goDlg.hidden = true; making = true; B.fight = { w: cast.by(w), b: cast.by(b), guess };
      const was = { tc: { ...tc }, side: sideSel.value };
      modeSel.value = 'cpu'; $('variant').value = 'std'; setTCUI({ min: 0, inc: 0 }); pendingStart = null; window.mimic = null; sideSel.value = 'w';
      try { newGame(); } finally { making = false; }
      setTCUI(was.tc); sideSel.value = was.side;   // your own setup stays what it was
      gen++; busy = false; human = null; flipped = false; html.classList.add('botFight'); syncModeUI(); update(); window.blGo('game'); info(); maybeComputer();
    };
    if (inProgress() && mode !== 'cpu' && mode !== 'two') guard(go); else go();
  }
  const fresh = newGame; newGame = function () { if (!making) { B.fight = null; html.classList.remove('botFight'); if (!human) human = 'w'; } return fresh.apply(this, arguments); };
  const f = () => B.fighting() ? B.fight : null;

  const card = el('div'); card.id = 'bfInfo'; $('botBox').append(card);
  function info() {
    const x = f(); card.hidden = !x; if (!x) return;
    const t = tally(); card.replaceChildren(el('p', '', 'Your guess: ' + (x.guess === 'd' ? 'a draw' : x[x.guess].name) + (t.all ? '. ' + t.ok + ' of ' + t.all + ' right so far.' : '.')),
      segment('Speed', SPEEDS, bot.fightSpeed, v => { bot.fightSpeed = v; saveBot(); info(); }));
  }

  // ----- a game without you: what the rest of the site must not do with it -----
  const wrapNot = (old, other) => function () { return f() ? other && other.apply(this, arguments) : old.apply(this, arguments); };
  saveGame = wrapNot(saveGame); premoveOK = wrapNot(premoveOK, () => false); undo = wrapNot(undo); resign = wrapNot(resign);
  playerNames = wrapNot(playerNames, () => [B.fight.w.name, B.fight.b.name]);
  nameOf = wrapNot(nameOf, c => B.fight[c].name + ' (' + colorName(c) + ')');
  humanTurn = wrapNot(humanTurn, () => false);
  const moved = doMove; doMove = function () {
    const r = moved.apply(this, arguments);
    if (f() && !over && log.length >= LONG) { gen++; busy = false; result = 'Draw. Both bots got bored.'; update(); }
    return r;
  };
  const over2 = onGameEnd; onGameEnd = wrapNot(over2, () => {
    goDone = true;
    const x = B.fight, res = resultTag(), who = res === '1-0' ? 'w' : res === '0-1' ? 'b' : 'd', t = tally(), seq = gameSeq;
    x.ok = who === x.guess; t.all++; if (x.ok) t.ok++; saveBot(); info(); window.blMatchScore.count();
    B.say(who === 'b' ? 'b' : 'w', who === 'd' ? 'draw' : 'win');
    if (x.ok) { Snd.win(); Confetti.fire(.8); } else Snd.draw();
    const text = (who === 'd' ? 'A draw' : x[who].name + ' won') + '. ' + (x.ok ? 'You called it.' : 'You did not see that coming.');
    setTimeout(() => {
      if (seq !== gameSeq || !f()) return;
      if (html.matches('.blhome,.blpage,.bltrain,.blsettings,.bllookup')) return toast('The bot fight is over. ' + text, { ms: 6000 });
      $('goTitle').textContent = who === 'd' ? 'Nobody won' : x[who].name + ' won'; $('goText').textContent = (x.ok ? rand(['You called it.', 'You were right. Enjoy the feeling.']) : rand(['You did not see that coming.', 'Your guess has been buried behind the shed.'])) + ' ' + statusEl.textContent;
      $('goRate').hidden = true; $('goSum').hidden = true; $('goNew').hidden = false; $('goNew').textContent = 'New fight'; goDlg.hidden = false; $('goRematch').focus(); window.blMatchScore.card();
    }, 900);
  });
  // the buttons mean something else after a fight
  for (const [id, fn] of [['goRematch', () => again()], ['goNew', () => { goDlg.hidden = true; window.blGo('fights'); }], ['newBtn', () => window.blGo('fights')]])
    $(id).addEventListener('click', e => { if (!f()) return; e.stopImmediatePropagation(); fn(); }, true);
  function again() { const x = B.fight; goDlg.hidden = true; sel.w = x.b.id; sel.b = x.w.id; sel.guess = ''; slot = 'w'; window.blGo('fights'); }   // the same two with the colors swapped, and a new guess
  const sync = syncModeUI; syncModeUI = function () { const r = sync.apply(this, arguments), x = f(); newBtn.textContent = x ? 'New fight' : newBtn.textContent === 'New fight' ? 'New game' : newBtn.textContent; if (!x) { html.classList.remove('botFight'); if ($('goNew').textContent === 'New fight') $('goNew').textContent = 'New game'; } info(); return r; };
  info();
  if (location.hash === '#fights') dispatchEvent(new PopStateEvent('popstate'));
})();
