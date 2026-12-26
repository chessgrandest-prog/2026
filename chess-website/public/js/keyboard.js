// Playing without a mouse: Tab to the board, arrow keys and Enter to move, or type the move (Nf3, exd5, O-O, e8=Q, e2e4).
// Every square has a name for screen readers, and the moves are read out once the keyboard is in use.
(() => {
  'use strict';
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };
  const altBd = $('altBoard'), PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const talk = el('div'); talk.id = 'kbSay'; talk.setAttribute('role', 'status'); talk.setAttribute('aria-live', 'assertive'); document.body.appendChild(talk);
  let at = 52, on = false, used = false, heard = 0;   // at: the square under the cursor, on: the cursor is showing
  const say = t => { talk.textContent = ''; talk.textContent = t; };
  // the drills hide or ask about squares, so there a name would give the answer away
  const named = () => mode !== 'train' || TR.game === 'opn' || TR.game === 'end';

  // ----- names -----
  const lookingBack = () => (alt.on ? altBd : boardEl.parentElement).classList.contains('lbOld');
  const altSq = i => alt.kind === 'checkers' ? sqName(i) : 'abcdefghijklmn'[i % 14] + (14 - (i / 14 | 0));
  function pieceAt(i) {
    if (alt.on) {
      const p = alt.st.b[i]; if (!p) return '';
      return alt.kind === 'checkers' ? (p.toLowerCase() === 'w' ? 'white ' : 'black ') + (p === p.toUpperCase() ? 'king' : 'man') : (p.d ? 'dead ' : '') + FPN[p.o].toLowerCase() + ' ' + PIECE[p.t.toLowerCase()];
    }
    const p = cur.b[i]; return p ? (colorOf(p) === 'w' ? 'white ' : 'black ') + PIECE[p.toLowerCase()] : '';
  }
  const cell = i => (alt.on ? altBd : boardEl).querySelector('[data-i="' + i + '"]');
  function squareName(i, d) {
    const n = alt.on ? altSq(i) : sqName(i);
    return n + ', ' + (d && d.classList.contains('fog') ? 'hidden by fog' : pieceAt(i) || 'empty');
  }
  const canGo = d => !!d && ['dot', 'cap', 'tg', 'tgc'].some(c => d.classList.contains(c));
  function paint() {
    const box = alt.on ? altBd : boardEl, speak = named() && !lookingBack();
    for (const d of box.children) {
      const i = +d.dataset.i; if (!d.dataset.i) continue;
      d.id = (alt.on ? 'asq' : 'sq') + i; d.setAttribute('role', 'img');
      d.setAttribute('aria-label', speak ? squareName(i, d) : alt.on ? altSq(i) : sqName(i));
      d.classList.toggle('kcur', on && i === at);
    }
    if (on) box.setAttribute('aria-activedescendant', (alt.on ? 'asq' : 'sq') + at); else box.removeAttribute('aria-activedescendant');
  }
  const draw = render, dr = drRender, fp = fpRender;
  render = function () { draw(); paint(); };
  drRender = function () { dr(); paint(); };
  fpRender = function () { fp(); paint(); };

  // ----- the cursor -----
  const side = () => alt.on && alt.kind === 'fourp' ? 14 : 8;
  const turned = () => alt.on ? alt.kind === 'checkers' && (alt.cpu || alt.net) && alt.human === 'b' : flipped;
  function step(dx, dy) {
    const n = side(), k = turned() ? -1 : 1; let r = at / n | 0, c = at % n;
    do { r += dy * k; c += dx * k; if (r < 0 || c < 0 || r >= n || c >= n) return; } while (alt.on && alt.kind === 'fourp' && !fpOK(r, c));   // the corners are missing
    at = r * n + c; paint();
    const d = cell(at); if (named()) say(squareName(at, d) + (canGo(d) ? ', you can move here' : '') + (d.classList.contains('last') ? ', last move' : '')); else say(sqName(at));
  }
  function press() {
    used = true;
    if (lookingBack()) return say('You are looking at an earlier position. Go back to the game first.');
    if (alt.on) {
      if (!altMine()) return say('It is not your turn.');
      const was = statusEl.textContent, n = alt.notes.length; (alt.kind === 'checkers' ? drClick : fpClick)(at);
      if (alt.notes.length === n) say(altBd.querySelector('.tg,.tgc') ? 'Picked up ' + squareName(at) + '.' : 'Nothing to move there.');
      return;
    }
    if (mode === 'edit' || mode === 'train' && !trHuman()) return;
    if (busy || over || !humanTurn()) return say(over ? 'The game is over.' : 'It is not your turn.');
    clearMarks(); premoves = [];
    if (sel !== null) {
      const ms = legalMoves.filter(m => m.from === sel && m.to === at);
      if (ms.length) { attempt(ms); if (!promoEl.hidden) promoBtns.querySelector('button').focus(); return; }
    }
    const p = cur.b[at], was = sel === at;
    sel = !was && p && colorOf(p) === cur.turn ? at : null; render();
    if (sel === null) return say(was ? 'Put back.' : p ? 'That is not your piece.' : 'Empty square.');
    const to = legalMoves.filter(m => m.from === sel);
    say('Picked up ' + pieceAt(at) + '. ' + (to.length ? 'It can go to ' + [...new Set(to.map(m => sqName(m.to)))].join(', ') + '.' : 'It has no moves.'));
  }
  const DIR = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  addEventListener('keydown', e => {
    if (!on || e.target !== boardEl && e.target !== altBd || e.ctrlKey || e.metaKey || e.altKey || mode === 'edit') return;
    if (mode === 'train' && !named()) return;   // those drills have keys of their own
    if (DIR[e.key]) { used = true; step(...DIR[e.key]); }
    else if (e.key === 'Enter' || e.key === ' ') { press(); paint(); }
    else if (e.key === 'Escape' && sel !== null) { sel = null; render(); say('Put back.'); }
    else if (!alt.on && box.offsetParent && !e.shiftKey && /^[a-h1-8o]$/.test(e.key) || !alt.on && box.offsetParent && e.shiftKey && /^[KQRBNO]$/.test(e.key)) { input.value = e.key; input.focus(); }
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  // a click plays the move but leaves the arrow keys to the look-back buttons: the cursor is for people who came here by keyboard
  let pointer = false;
  addEventListener('pointerdown', e => { pointer = true; if (e.target !== input) input.blur(); if (on) { on = false; paint(); } }, true);
  addEventListener('keydown', e => { if (e.key === 'Tab' || e.key === 'Escape' || e.key === 'Enter') pointer = false; }, true);
  for (const b of [boardEl, altBd]) {
    b.addEventListener('focus', () => { if (pointer) return; on = true; if (at >= side() * side()) at = 52; paint(); });
    b.addEventListener('blur', () => { on = false; paint(); });
  }
  promoEl.addEventListener('click', () => { if (used && promoEl.hidden) boardEl.focus(); });

  // ----- typed moves -----
  const box = el('form'), input = el('input'); box.id = 'kbBox'; input.id = 'kbIn'; input.type = 'text'; input.placeholder = 'Type a move, like Nf3'; input.maxLength = 9;
  input.setAttribute('aria-label', 'Type a move, like Nf3'); for (const a of ['autocomplete', 'autocapitalize', 'autocorrect']) input.setAttribute(a, 'off'); input.spellcheck = false;
  box.append(input);
  const btns = document.querySelector('.btns'), home = () => mode === 'ana' ? $('anaBottom') : btns;
  const place = () => { if (box.parentElement !== home()) home().prepend(box); }, sync = syncModeUI;
  syncModeUI = function () { sync(); place(); }; place();
  const plain = s => s.replace(/[+#!?=\s]|e\.?p\.?$/g, '').replace(/0/g, 'O').replace(/^o-o(-o)?$/i, x => x.toUpperCase());
  function find(text) {
    const t = plain(text), list = legalMoves.map(m => [m, plain(toSAN(cur, m, legalMoves))]);
    const only = f => { const hit = list.filter(f); return hit.length === 1 ? hit[0][0] : null; };
    return only(x => x[1] === t) || legalMoves.find(m => uci(m) === t.toLowerCase()) || VAR === 'std' && sanMove(cur, t, legalMoves)
      || only(x => x[1].replace('x', '') === t.replace('x', '')) || only(x => x[1].replace('x', '').toLowerCase() === t.replace('x', '').toLowerCase());
  }
  box.addEventListener('submit', e => {
    e.preventDefault(); used = true;
    const t = input.value.trim(); if (!t) return;
    const why = lookingBack() ? 'You are looking at an earlier position. Go back to the game first.' : over ? 'This game is over.' : busy || !humanTurn() ? 'It is not your turn yet.' : '';
    const m = !why && find(t);
    if (!m) { input.classList.add('bad'); input.select(); const x = why || '\u201c' + t + '\u201d is not a legal move here.'; toast(x, { ms: 2500 }); say(x); return; }
    input.value = ''; input.classList.remove('bad'); premoves = []; sel = null; doMove(m);
  });
  input.addEventListener('input', () => input.classList.remove('bad'));
  input.addEventListener('keydown', e => { if (e.key === 'Escape') { input.value = ''; boardEl.focus(); } });

  // ----- read out what was played -----
  const spoken = s => /^O-O-O/.test(s) ? 'castles long' : /^O-O/.test(s) ? 'castles short'
    : s.replace(/^([KQRBN])/, (x, p) => PIECE[p.toLowerCase()] + ' ').replace('x', ' takes ').replace(/=([QRBNK])/, (x, p) => ' becomes ' + PIECE[p.toLowerCase()]).replace('@', ' dropped on ').replace('+', ', check').replace('#', ', checkmate').trim();
  const before = update;
  update = function () {
    before();
    const n = log ? log.length : 0;
    if (used && playMode() && !alt.on && n > heard && n - heard <= 2 && !(VAR === 'fog' && !over)) say((log[n - 1].prev.turn === 'w' ? 'White: ' : 'Black: ') + spoken(log[n - 1].san) + (over ? '. ' + statusEl.textContent : ''));
    heard = n;
  };
  if (cur) { if (alt.on) altRender(); else render(); }
})();
