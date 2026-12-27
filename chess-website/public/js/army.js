// Build your army: the board where points turn into pieces. What is allowed is in js/deal-rules.js.
//   blArmy.open({ points, color, title, note, ok, cancel, stay, fresh })   gives a promise for the army (24 letters), or null when the player goes back.
//   stay: Escape does not close it. fresh: do not begin with the last army that was built here
//   blArmy.say(text)   news for whoever is building, such as "Bert is ready"      blArmy.close()   shuts it, the promise gives null
(() => {
  'use strict';
  const D = window.blDealRules, { el, button } = window.blPuzzlePage, KEY = 'chessfile.army', html = document.documentElement;
  const ORDER = ['Q', 'R', 'B', 'N', 'P', 'K'], name = p => D.NAMES[p];
  const READY = {
    20: [['Rook and roll', '...RKR...PPPPPP...PPPP..'], ['The knight club', '.NNNKNN...PPPPP.........'], ['Small but normal', '.N.QK...PPPPPPPP........']],
    39: [['A normal army', D.NORMAL], ['Three queens and panic', '..QQKQ..PPPPPPPP..PPPP..'], ['Nine pawns and a dream', 'NNQ.KQNNPPPPPPPP....P...'], ['The cavalry', 'NNNNKNNNNNNPPPNN........']],
    60: [['Six queens, no regrets', 'QQQ.KQQQ.PPPPPP.........'], ['Twelve rooks, no ideas', 'RRRRKRRR..RRRRR.........'], ['Five queens and friends', 'RQQQKQQ.PPPPPPPP...P....']]
  };
  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const root = el('div', 'pgPage'); root.id = 'blArmy'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'arTitle'); document.body.append(root);
  let o = null, done = null, army = [], hand = 'Q', words = '', bad = false, news = '', behind = null;

  const cost = () => D.cost(army.join('')), left = () => o.points - cost();
  const fits = (p, i) => p === 'K' ? i < 8 : p === 'P' ? i > 7 : i < 16;
  function finish(value) {
    if (!done) return; const f = done; done = null; root.hidden = true; html.classList.remove('blarmy'); if (behind && behind.isConnected) behind.focus({ preventScroll: true }); f(value);
  }
  function put(i) {   // a square was pressed
    const was = army[i], k = army.indexOf('K'); words = ''; bad = false;
    const no = t => { words = t; bad = true; };
    if (hand === 'K') { if (i > 7) no('The king stands on the back row. He insists.'); else if (i !== k) { if (was !== '.') army[k] = was; else army[k] = '.'; army[i] = 'K'; } }
    else if (was === 'K') no('That is the king. Pick him below to move him.');
    else if (was === hand) army[i] = '.';
    else if (!fits(hand, i)) no(hand === 'P' ? 'Pawns can\u2019t stand on the back row.' : 'Only pawns can stand on the third row.');
    else if (was === '.' && D.count(army.join('')) >= D.MOST) no(D.MOST + ' pieces is the limit. Swap one for something better.');
    else if (D.COST[hand] - D.COST[was === '.' ? 'K' : was] > left()) no('A ' + name(hand) + ' costs ' + D.COST[hand] + '. You are ' + (D.COST[hand] - D.COST[was === '.' ? 'K' : was] - left()) + ' short.');
    else army[i] = hand;
    draw();
  }
  const load = a => { army = [...a]; words = ''; bad = false; draw(); };
  const piece = p => pieceEl(o.color === 'b' ? p.toLowerCase() : p);

  function draw() {
    const key = root.contains(document.activeElement) ? document.activeElement.dataset.k : '', wrap = el('div', 'arWrap'), a = army.join(''), wrong = D.problem(a, o.points), k = a.indexOf('K'), flip = o.color === 'b';
    const head = el('header', 'arHead'), t = el('h2', '', o.title || 'Build your army'), pts = el('div', 'arPts'); t.id = 'arTitle';
    pts.append(el('b', '', String(left())), ' of ' + o.points + ' points left'); pts.setAttribute('role', 'status'); head.append(t, pts); wrap.append(head);
    if (o.note || news) wrap.append(el('p', 'arNote' + (news ? ' news' : ''), news || o.note));

    const board = el('div', 'arBoard lbBoard'); board.setAttribute('role', 'group'); board.setAttribute('aria-label', 'Your three rows');
    for (let row = 2; row >= 0; row--) for (let c = 0; c < 8; c++) {
      const f = flip ? 7 - c : c, i = row * 8 + f, p = army[i], b = button('lbSq ' + ((row + f) % 2 ? 'lt' : 'dk') + (p === '.' && !fits(hand, i) ? ' off' : '') + (p === '.' && row === 1 && Math.abs(f - k) < 2 ? ' need' : ''), undefined, () => put(i));
      b.dataset.k = 's' + i; b.setAttribute('aria-label', 'abcdefgh'[f] + (flip ? 8 - row : row + 1) + ', ' + (p === '.' ? 'empty' : name(p))); if (p !== '.') b.append(piece(p)); board.append(b);
    }
    const shop = el('div', 'arShop'); shop.setAttribute('role', 'group'); shop.setAttribute('aria-label', 'Pieces');
    for (const p of ORDER) {
      const b = button('arBuy', undefined, () => { hand = p; words = ''; bad = false; draw(); }), n = army.filter(x => x === p).length;
      b.dataset.k = 'p' + p; b.setAttribute('aria-pressed', hand === p); b.append(piece(p), el('b', '', p === 'K' ? 'Move' : String(D.COST[p]))); if (n && p !== 'K') b.append(el('small', '', '\u00D7' + n));
      b.setAttribute('aria-label', p === 'K' ? 'Move the king' : name(p) + ', ' + D.COST[p] + (p === 'P' ? ' point' : ' points') + (n ? ', you have ' + n : '')); if (p !== 'K' && D.COST[p] > left()) b.classList.add('dear'); shop.append(b);
    }
    const say = el('p', 'arSay' + (bad || wrong ? ' bad' : ''), words || wrong || (left() ? 'Ready to march, with ' + left() + (left() === 1 ? ' point' : ' points') + ' still in the wallet.' : 'Ready to march. Not a point wasted.')); say.setAttribute('role', 'status');
    const presets = el('div', 'arPresets'), quick = (text, fn) => { const b = button('', text, fn); b.dataset.k = 'r' + text; presets.append(b); };
    for (const [text, x] of READY[o.points]) quick(text, () => load(x));
    quick('\uD83C\uDFB2 Surprise me', () => load(D.random(o.points))); quick('Start over', () => load('....K......PPP..........'));
    const go = button('primary', o.ok || 'To battle', () => { const all = saved(); all[o.points] = a; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {} finish(a); }); go.disabled = !!wrong; go.dataset.k = 'go';
    const back = button('', o.cancel || 'Back', () => finish(null)); back.dataset.k = 'back';
    const acts = el('div', 'pgActs'); acts.append(go, back);
    wrap.append(board, shop, say, presets, acts); root.replaceChildren(wrap);
    if (key) root.querySelector('[data-k="' + key + '"]')?.focus({ preventScroll: true });
  }
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); return o.stay ? undefined : finish(null); }
    const p = e.key.toUpperCase(); if (e.key.length === 1 && ORDER.includes(p) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.stopPropagation(); hand = p; words = ''; bad = false; return draw(); }
    if (e.key === 'Tab') {   // the game behind this is not reachable while somebody builds
      const all = [...root.querySelectorAll('button:not(:disabled)')], first = all[0], last = all.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      return;
    }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key], sq = [...root.querySelectorAll('.lbSq')], at = sq.indexOf(document.activeElement);
    if (step && at >= 0) { e.preventDefault(); const n = at + step; if (n >= 0 && n < 24 && (Math.abs(step) > 1 || n >> 3 === at >> 3)) sq[n].focus(); }
    if (!e.ctrlKey && !e.metaKey) e.stopPropagation();   // the keys of the game sleep
  });

  window.blArmy = {
    open(opts) {
      if (done) finish(null);
      o = { color: 'w', ...opts }; behind = document.activeElement; news = ''; hand = 'Q'; words = ''; bad = false;
      const last = o.fresh ? '' : saved()[o.points]; army = [...(D.problem(last, o.points) ? READY[o.points][0][1] : last)];
      root.hidden = false; root.scrollTop = 0; html.classList.add('blarmy'); draw(); root.querySelector('[data-k="pQ"]').focus({ preventScroll: true });
      return new Promise(ok => { done = ok; });
    },
    say(text) { news = text; if (done) draw(); },
    close: () => finish(null), READY
  };
})();
