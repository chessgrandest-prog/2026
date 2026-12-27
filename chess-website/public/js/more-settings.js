// The extra settings: their rows, "More options", sharing a setup, and what each one does.
// Names and allowed values are in js/more-settings-keys.js. They are saved in S with all the others.
(() => {
  'use strict';
  const $ = id => document.getElementById(id), html = document.documentElement;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const pane = id => settingsEl.querySelector('.setPane[data-pane="' + id + '"]');
  const group = (p, title) => [...pane(p).querySelectorAll('.sGrp')].find(g => g.querySelector('h3')?.textContent === title);

  // ----- rows -----
  const inputs = [];
  function row(key, label, hint, options) {
    const r = el('label', 'sRow'), txt = el('div', 'sTxt'), ctl = el('div', 'sCtl');
    txt.append(el('b', '', label)); if (hint) txt.append(el('small', '', hint));
    const i = el(options ? 'select' : 'input'); i.id = 'mo_' + key;
    if (options) for (const [v, t] of options) i.add(new Option(t, v)); else { i.type = 'checkbox'; i.className = 'sSw'; }
    i.onchange = () => { S[key] = options ? i.value : i.checked; applySettings(); };
    ctl.append(i); r.append(txt, ctl); r.dataset.key = key; inputs.push([i, key]);
    return r;
  }
  function newGroup(p, title, before, ...rows) {
    const g = el('div', 'sGrp'); g.append(el('h3', '', title), ...rows);
    before ? before.before(g) : pane(p).append(g);
    return g;
  }
  // the rarer rows of a group, folded away. Search still finds them.
  const folds = [];
  function fold(g, rows, keys) {
    rows = rows.filter(Boolean); if (!g || !rows.length) return;
    const b = el('button', 'sMoreBtn'), box = el('div', 'sMore'); b.type = 'button';
    box.id = 'sMore' + folds.length; b.setAttribute('aria-controls', box.id); b.setAttribute('aria-expanded', 'false');
    b.onclick = () => b.setAttribute('aria-expanded', g.classList.toggle('sOpen'));
    box.append(...rows); g.append(b, box);
    folds.push([b, keys || rows.map(r => r.dataset.key)]);
  }
  const old = id => $(id)?.closest('.sRow');

  const move = group('gameplay', 'Moving pieces'), games = group('gameplay', 'Games');
  move.append(row('askMove', 'Confirm each move online', 'Shows the move first and waits for your yes. Your clock keeps running. Normal-size boards only.'));
  fold(move, [old('optMarks'),
    row('showType', 'Box for typing moves', 'On computers.'), row('showTips', 'Tip under the buttons')], ['marks', 'showType', 'showTips']);
  games.append(row('botPause', 'Bots think like people', 'They stop and think when it is hard and answer quickly when it is easy.'),
    row('botTalk', 'Bots talk', 'The ones with a face comment on the game. Not always kindly.'),
    row('crowd', 'Hear from the crowd', 'People who watch your game can throw tomatoes and applause at it. You see them land, with a name on each.'),
    row('budget', 'Move budget', 'With a clock against the computer: shows how long each move may take, and says so when you overspend.'),
    row('hideFor', 'Blindfold', 'Hides pieces while you play. They come back when the game is over.', [['off', 'Off'], ['theirs', 'Hide their pieces'], ['all', 'Hide every piece']]),
    row('autoFlip', 'Turn the board after each move', 'For two players on one screen.'));
  fold(games, [row('askResign', 'Ask before resigning'), row('askLeave', 'Ask before leaving a game', 'Online games always ask.')]);
  newGroup('gameplay', 'Puzzles', games.nextSibling,
    row('puzNext', 'Next puzzle by itself', 'After you solve one in Classic.', [['0', 'Off'], ['1', 'After 1 second'], ['2', 'After 2 seconds'], ['4', 'After 4 seconds']]),
    row('puzRating', 'Show the rating while you solve', 'Off keeps it secret until the end.'),
    row('raceBest', 'Race your best run', 'In timed runs, a marker shows where your record run was at this second.'));

  const snd = group('sound', 'Sound');
  const which = newGroup('sound', 'Which sounds', null, row('sndMove', 'Moves and captures'), row('sndCheck', 'Check and checkmate'), row('sndEnd', 'Winning, losing and draws'), row('sndPuz', 'Puzzles, right and wrong'));
  which.id = 'sndWhich';
  if (navigator.vibrate && matchMedia('(pointer:coarse)').matches) snd.append(row('buzz', 'Vibrate when it is your move'));

  const size = group('layout', 'Board size'), focusG = group('layout', 'Focus mode');
  size.append(row('side', 'Moves and buttons', 'The other column takes the other side. For big windows.', [['right', 'Right of the board'], ['left', 'Left of the board']]));
  newGroup('layout', 'Clocks', focusG,
    row('clockSize', 'Clock size', '', [['normal', 'Normal'], ['large', 'Large'], ['huge', 'Huge']]),
    row('lowTime', 'Low time warning', 'The clock turns red and ticks once.', [['0', 'Off'], ['10', '10 seconds left'], ['20', '20 seconds left'], ['30', '30 seconds left']]),
    row('tenths', 'Tenths of a second', '', [['0', 'Never'], ['10', 'Under 10 seconds'], ['30', 'Under 30 seconds'], ['all', 'Always']]));
  const shown = newGroup('layout', 'On the screen', focusG, row('showCaps', 'Captured pieces'), row('showOpening', 'Name of the opening'), row('showRatings', 'Ratings in online games'),
    row('evalBar', 'Evaluation bar', 'In analysis.'), row('engArrows', 'Engine arrows', 'In analysis.'), row('revMarks', 'Move signs on the board', 'Brilliant, blunder and the rest, in a game review.'));
  fold(shown, ['showRatings', 'evalBar', 'engArrows', 'revMarks'].map(k => shown.querySelector('[data-key=' + k + ']')));
  newGroup('layout', 'The site', focusG,
    row('uiSize', 'Size of everything', 'Pages, menus and buttons, on computers and Chromebooks. The board has its own size above.', [['fit', 'Fit my screen'], ['80', 'Smaller'], ['90', 'A bit smaller'], ['100', 'Normal'], ['110', 'Bigger']]),
    row('startPage', 'Open the site on', '', [['home', 'Home'], ['play', 'Play'], ['puzzles', 'Puzzles'], ['train', 'Train'], ['analysis', 'Analysis']]),
    row('homeStrip', 'Pick up where you left off', 'Your unfinished game, the Daily Dozen and your puzzle rating on the home page.'),
    row('streak', 'Daily streak', 'The little flame with a number. Friends see yours too. Off hides it from everyone, and it keeps counting.'),
    row('weekPlan', 'Plan for this week', 'Three things to practice, on the Train page.'),
    row('menuBar', 'Menu bar on phones', 'Play, Puzzles, Train, Analysis and More at the bottom.'),
    row('pageFade', 'Fade between pages', 'A quick fade when you go to another page.'),
    row('calm', 'Keep the pages still', 'Buttons and menus stop sliding and glowing. Pieces have their own switch in Gameplay.'));

  // older rows few people touch
  fold(group('appearance', 'Text'), ['optLh', 'optLs', 'optBold', 'optItal', 'cText'].map(old), ['lineH', 'letterSp', 'fontBold', 'fontItal', 'textCol']);
  fold(group('effects', 'Highlights'), ['cHlCheck', 'cHlPre', 'optFxOutline'].map(old), ['hlCheck', 'hlPre', 'fxOutline']);
  fold(group('effects', 'Moving a piece'), ['optFxHover', 'optFxDrop'].map(old), ['fxHover', 'fxDrop']);

  // ----- effects: the rest of the rows, and buttons that play them on the sample board -----
  for (const [v, t] of blFx.MATES) $('optFxMate').add(new Option(t, v));
  $('fxTryMate').parentNode.before(row('fxSnd', 'Sounds for effects', 'Booms, zaps and aliens. Checkmate sounds have to be on too.'));
  old('optFxBurst').after(row('fxCapKind', 'What a capture looks like', '', [['sparks', 'Sparks'], ['broken', 'Falls to pieces'], ['smoke', 'Smoke'], ['coins', 'Coins']]));
  $('fxTry').before(row('fxPromo', 'Promotions', 'A beam of light for the new piece.'), row('fxBlunder', 'Blunders', 'In a game review, when you step to one. The square cracks under a big ??.'));
  const sample = settingsEl.querySelector('.pvBoard');   // the black king is on e8, a rook on e5, a knight on g5
  const tryIt = fn => {
    if (blFx.reduced()) return toast('Your device asks for less motion, so effects do not play here.', { ms: 5000 });
    if (!sample.offsetWidth) return;
    setTimeout(fn, 30);   // the sample board has been drawn again by then
  };
  const tryMate = () => tryIt(() => { if (S.fxMate !== 'off') blFx.mate(sample, 4); }), tryCap = () => tryIt(() => blFx.capture(sample, 28, 'R', look('fxBurstCol')));
  $('fxTryMate').onclick = tryMate; $('optFxMate').addEventListener('change', tryMate); $('mo_fxCapKind').addEventListener('change', tryCap);
  for (const [name, fn] of [['Try a capture', tryCap], ['Check', () => tryIt(() => blFx.check(sample, 4))], ['Promotion', () => tryIt(() => blFx.small('promo', sample, 19, look('fxDropCol')))], ['Blunder', () => tryIt(() => blFx.small('blunder', sample, 30))]]) {
    const b = el('button', 'small', name); b.type = 'button'; b.onclick = fn; $('fxTry').append(b);
  }

  // ----- take a setup to a friend -----
  const share = newGroup('account', 'Share your setup', group('account', 'Start over'));
  const line = el('div', 'sRow'), txt = el('div', 'sTxt'), ctl = el('div', 'sCtl moShare'), code = el('input'), copy = el('button', '', 'Copy mine'), use = el('button', '', 'Use this code');
  txt.append(el('b', '', 'Settings code'), el('small', '', 'Copy yours for a friend, or paste theirs. The background and Stealth are not in it.'));
  code.type = 'text'; code.placeholder = 'Paste a code'; code.setAttribute('aria-label', 'Settings code'); code.autocomplete = 'off'; code.spellcheck = false;
  copy.type = use.type = 'button'; ctl.append(copy, code, use); line.append(txt, ctl); share.append(line);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  copy.onclick = async () => {
    const o = {}; for (const k in DEFAULTS) if (!same(S[k], DEFAULTS[k])) o[k] = S[k];
    delete o.myTheme;   // your own themes have codes of their own
    if (blDrawn.is(o.pieces)) o.pieces = blDrawn.get(o.pieces)?.base || 'theme';   // and drawings are only for the one who drew them
    if (S.look) o.look = S.look;   // says which kind of save this is (themes)
    code.value = 'BL1.' + btoa(JSON.stringify(o)).replace(/=+$/, '');
    try { await navigator.clipboard.writeText(code.value); toast('Copied. Your friend pastes it in the same place.'); } catch (e) { code.select(); toast('Press Ctrl+C to copy the code.'); }
  };
  use.onclick = () => {
    let v = null; try { v = JSON.parse(atob(code.value.trim().replace(/^BL1\./, ''))); } catch (e) {}
    if (!/^\s*BL1\./.test(code.value) || !v || typeof v !== 'object' || Array.isArray(v)) return toast('That is not a settings code. Bold move, though.');
    const before = { ...S }, put = o => { Object.assign(S, DEFAULTS); lsSet(SAVE_KEY, o); loadSettings(); applySettings(); };
    put(v); code.value = '';
    toast('New setup is on.', { ms: 12000, actions: [{ label: 'Undo', fn: () => put(before) }] });
  };

  // ----- what they do -----
  const on = (name, yes) => html.classList.toggle(name, !!yes);
  function show() {
    for (const [i, k] of inputs) if (i.type === 'checkbox') i.checked = !!S[k]; else i.value = S[k];
    for (const [b, keys] of folds) { const n = keys.filter(k => !same(S[k], DEFAULTS[k])).length; b.textContent = 'More options' + (n ? ' (' + n + ' changed)' : ''); }
    $('sndWhich').hidden = !S.sound; $('fxTryMate').disabled = S.fxMate === 'off'; $('mo_fxSnd').closest('.sRow').hidden = !S.sound;
    on('noCaps', !S.showCaps); on('noOpening', !S.showOpening); on('noType', !S.showType); on('noTips', !S.showTips); on('noEval', !S.evalBar);
    on('swapSides', S.side === 'left'); on('calm', S.calm); html.dataset.clock = S.clockSize; fit();
  }
  // A low window, like a Chromebook's, gets everything a bit smaller, so more fits and the board gets the room. css/layout.css uses --z.
  const FULL = 720, LEAST = .82;   // from this height on nothing changes; smaller than this would be hard to read
  function fit() {
    const z = innerWidth < 961 ? 1 : S.uiSize === 'fit' ? Math.max(LEAST, Math.min(1, Math.round(innerHeight / FULL * 100) / 100)) : S.uiSize / 100;
    on('fit', z !== 1); on('low', innerWidth > 960 && innerHeight < FULL); html.style.setProperty('--z', z);
  }
  addEventListener('resize', fit);
  const apply = applySettings; applySettings = function () { apply(); show(); try { if (mode === 'ana' && AN) renderEngine(); else if (mode === 'puz') renderPuz(); } catch (e) {} };

  const leave = guard;
  guard = function (go, back, text) { !S.askLeave && mode !== 'net' ? go() : leave(go, back, text); };
  const resignAsk = $('resignBtn').onclick;
  $('resignBtn').onclick = e => S.askResign ? resignAsk(e) : resign();

  // confirm a move online: nothing is sent until yes
  let waiting = null;
  const drop = () => { if (waiting) { waiting.close(); waiting = null; } };
  const turn = () => {   // two players, one screen
    if (!S.autoFlip || mode !== 'two' || alt.on || over) return;
    const g = gen, n = log.length;
    setTimeout(() => { if (g === gen && n === log.length && mode === 'two' && !over && flipped !== (cur.turn === 'b')) flipBoard(); }, S.anim === 'off' ? 0 : 450);
  };
  const play = doMove;
  doMove = function (m, remote, forced, ms) {
    drop();
    if (S.askMove && (mode === 'net' && netReady || mode === 'li') && !remote && !forced && !premoveRun && !over && !alt.on && m) {
      const seq = gameSeq, n = log.length, san = toSAN(cur, m, legalMoves);
      sel = null; dropAt = null; noAnim = false; render();
      waiting = toast('Play ' + san + '?', { ms: 6e5, actions: [
        { label: 'Play it', primary: true, fn: () => { waiting = null; if (seq === gameSeq && n === log.length && !over && (netReady || mode === 'li')) play(m); } },
        { label: 'Think again', fn: () => { waiting = null; } }] });
      return;
    }
    const r = play(m, remote, forced, ms);
    if (S.buzz && playMode() && !over && (mode === 'net' || mode === 'li' ? remote : mode === 'cpu' && cur.turn === human)) try { navigator.vibrate(35); } catch (e) {}
    turn();
    return r;
  };
  const back = undo; undo = function () { back(); turn(); };
  $('undoBtn').onclick = () => undo();

  const solved = finishPuzzle;
  finishPuzzle = function (shown) {
    solved(shown);
    if (shown || S.puzNext === '0' || puzKind !== 'classic') return;
    const g = gen, p = puz;
    setTimeout(() => { if (g === gen && p === puz && mode === 'puz' && puzKind === 'classic' && settingsEl.hidden && !html.matches('.blhome,.blpage,.bllookup') && !document.querySelector('.modal:not([hidden]):not(.blInline)')) nextPuzzle(); }, S.puzNext * 1000);
  };
  const facts = renderPuz;
  renderPuz = function () {
    facts();
    if (S.puzRating || !puz || puz.done) return;
    const k = [...puzWrap.querySelectorAll('.k')].find(x => x.textContent.trim() === 'Puzzle rating');
    if (k && k.nextSibling) k.nextSibling.textContent = 'shown when you finish';
  };

  const names = nameOf;
  nameOf = function (c) { const t = names(c); return (mode === 'net' || mode === 'li') && !S.showRatings ? t.replace(/ \u00B7 \d+(?= \()/, '') : t; };
  const plain = fmtClock;
  fmtClock = function (ms) {
    ms = Math.max(0, ms);
    if (S.tenths === '10') return plain(ms);
    if (S.tenths === '0' || S.tenths === '30' && ms >= 30000) { const s = Math.ceil(ms / 1000); return s < 60 ? '0:' + String(s).padStart(2, '0') : plain(Math.max(ms, 10000)); }
    const d = Math.floor(ms / 100), s = Math.floor(d / 10), h = Math.floor(s / 3600);
    return (h ? h + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0') + '.' + d % 10;
  };
  const seen = {};   // who had more time than the limit in this game: the tick sounds once, on the way down
  const clocks = renderClocks;
  renderClocks = function () {
    clocks();
    const lim = S.lowTime * 1000;
    for (const e of [clockTop, clockBot]) {
      const c = e.dataset.c, t = ck ? ckRemain(c) : Infinity, low = t < lim;
      e.classList.toggle('low', low);
      const mine = mode === 'two' || c === human;
      if (ck && !low) seen[c] = gameSeq; else if (low && seen[c] === gameSeq) { seen[c] = 0; if (mine && !over && t > 0) Snd.tick(); }
    }
    const blind = playMode() && !alt.on && !over && !result ? S.hideFor : 'off';
    boardEl.dataset.blind = blind === 'theirs' ? (mode === 'two' ? 'off' : human === 'w' ? 'b' : 'w') : blind;
  };
  const arrows = drawArrows; drawArrows = function (list) { arrows(mode === 'ana' && !S.engArrows ? [] : list); };

  for (const [fns, key] of [[['move', 'capture', 'castle', 'promote'], 'sndMove'], [['check', 'mate'], 'sndCheck'], [['win', 'lose', 'draw'], 'sndEnd'], [['good', 'bad'], 'sndPuz']])
    for (const f of fns) { const real = Snd[f]; Snd[f] = function (...a) { if (S[key]) return real.apply(this, a); }; }

  show();
  try { if (cur) { render(); renderClocks(); } } catch (e) {}
  // the first page of a visit. A link to a page, an invitation or a reload goes where it always went.
  try {
    const first = !sessionStorage.getItem('blunderland.started'); sessionStorage.setItem('blunderland.started', '1');
    if (first && S.startPage !== 'home' && !location.hash && !location.search) window.blGo(S.startPage);
  } catch (e) {}
})();
