// Looking back through the moves, at any time: during a game (look only) and on the analysis board (look and branch off).
//
// In a game nothing here touches the real game. render() and its helpers draw whatever is in cur, log, lastMove and so on,
// so while the player looks back those are swapped for the older position, the board is drawn, and they are put back before
// anything else can run. The clocks, the connection, premoves, saving and spectators only ever see the real game.
// On the analysis board every position is a real node (AN.node), so the buttons just walk the tree.
(() => {
  'use strict';
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };
  const html = document.documentElement;

  // ----- the bar -----
  const bar = el('div'), nav = el('div', 'lbNav'), msg = el('div', 'lbMsg'), txt = el('span');
  bar.id = 'lbBar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Look back through the moves');
  const button = (label, path, fn) => {
    const b = el('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label);
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>'; b.onclick = fn; nav.appendChild(b); return b;
  };
  const bFirst = button('First position', 'M6 5v14M18 5l-8 7 8 7', () => go('first'));
  const bPrev = button('Back one move', 'M15 5l-7 7 7 7', () => go('prev'));
  const bNext = button('Forward one move', 'M9 5l7 7-7 7', () => go('next'));
  const bLast = button('Latest position', 'M18 5v14M6 5l8 7-8 7', () => go('last'));
  const bLive = el('button', 'primary', 'Back to the game'); bLive.type = 'button'; bLive.onclick = () => toLive();
  const bTry = el('button', '', 'Try moves from here'); bTry.type = 'button'; bTry.onclick = explore;
  txt.setAttribute('role', 'status'); msg.append(txt, bTry, bLive); bar.append(nav, msg);

  // beside the board the bar sits above the move list. On small screens and in focus mode it goes under the board,
  // because the move list is in the drawer, further down the page, or hidden.
  const small = matchMedia('(max-width:960px)'), stage = document.querySelector('.stage');
  function place() {
    if (small.matches || html.classList.contains('focus')) { if (stage.lastElementChild !== bar) stage.appendChild(bar); }
    else if (movesEl.previousElementSibling !== bar) movesEl.before(bar);
  }
  small.addEventListener('change', place);
  addEventListener('blmoved', () => { place(); reveal(); });   // the panel's parts were just put in again, which scrolls the move list to the top
  new MutationObserver(place).observe(html, { attributes: true, attributeFilter: ['class'] });
  place();

  function reveal() {   // scroll the move list to the move on the board
    const t = movesEl.querySelector('.m.now,.mv.now'); if (!t) return false;
    const r = t.getBoundingClientRect(), b = movesEl.getBoundingClientRect(), k = b.height / movesEl.offsetHeight || 1;   // k: the column can be drawn smaller
    if (r.bottom > b.bottom) movesEl.scrollTop += (r.bottom - b.bottom) / k + 6; else if (r.top < b.top) movesEl.scrollTop -= (b.top - r.top) / k + 6;
    return true;
  }

  // ----- where the player is looking -----
  // A place in the game is the number of moves played so far. null means the real, current position.
  let view = null, seen = 0, seq = -1, slide = null, liveNode = null, liveNews = 0;
  const inGame = () => playMode();
  const now = () => alt.on ? alt.notes.length : log.length;
  const ended = () => alt.on ? !!alt.st && alt.st.over : over;
  const foggy = () => VAR === 'fog' && !alt.on && !ended();
  // 4-player games keep no older positions from before a reconnect, so the places to stop at come from what is there
  const stops = () => alt.on ? [...alt.hist.map(h => h._n), now()] : null;
  function near(dir) {
    const at = view === null ? now() : view;
    if (!alt.on) return dir < 0 ? Math.max(0, at - 1) : Math.min(now(), at + 1);
    const s = stops().filter(n => dir < 0 ? n < at : n > at);
    return s.length ? (dir < 0 ? Math.max(...s) : Math.min(...s)) : at;
  }
  const first = () => alt.on ? Math.min(...stops()) : 0;

  // forget the old position when the game changed, ended, or was taken back to before it
  function check() {
    if (seq !== gameSeq) { seq = gameSeq; view = null; liveNode = null; liveNews = 0; }
    if (view !== null && (!inGame() || view >= now() || ended() && !endSeen)) view = null;
    endSeen = inGame() && ended();
    seen = view === null ? now() : Math.min(seen, now());
  }
  let endSeen = false;

  function show(n) {
    if (!inGame() || drag || !promoEl.hidden) return;
    check();
    const from = view === null ? now() : view;
    n = Math.max(first(), Math.min(now(), n));
    if (alt.on && !stops().includes(n)) { toast('That position was not kept when the game reconnected.'); return; }
    if (n === from) return;
    clearMarks();
    view = n === now() ? null : n;
    if (alt.on) { altRender(); altMovesUI(); }
    else {
      const e = Math.abs(n - from) === 1 && S.anim !== 'off' && !foggy() ? log[Math.min(n, from)] : null, m = e && e.move;
      slide = !m || m.drop ? null : n > from
        ? { from: m.from, to: m.castle && m.rf !== undefined ? (m.from >> 3) * 8 + (m.castle === 'K' ? 6 : 2) : m.to, cap: m.cap, ep: m.ep, castle: m.castle, rf: m.rf }
        : m.castle ? null : { from: m.to, to: m.from };
      if (view === null) { animMove = slide; slide = null; }
      render(); renderMoves(); renderClocks();
    }
    if (!reveal() && view !== null) movesEl.scrollTop = 0;
  }
  function toLive() {
    if (mode === 'ana') { const t = watched(); if (t) anaGo(t); return; }
    show(now());
  }
  function go(where) {
    if (mode === 'ana') { if (AN) $({ first: 'nFirst', prev: 'nPrev', next: 'nNext', last: 'nLast' }[where]).click(); return; }
    if (inGame()) show(where === 'first' ? first() : where === 'last' ? now() : near(where === 'prev' ? -1 : 1));
  }
  // after the game, carry on from the position on the board. Unlike Analyze, this does not start a computer analysis.
  function explore() {
    if (!inGame() || !over || alt.on || VAR !== 'std') return;
    const G = window.__ghost && window.__ghost.tail(), n = Math.max(0, (view === null ? now() : view) - (G ? log.length - G.log.length : 0));
    analyzeCurrentGame().then(() => { if (mode !== 'ana' || !AN) return; reviewCancel(); anaGo(mainline()[n] || AN.root); });
  }

  // ----- drawing an older position -----
  const drawBoard = render, drawMoves = renderMoves, material = materialInfo, burst = fxAfterMove, drawCheckers = drRender, drawFour = fpRender, drawAltMoves = altMovesUI;
  render = function () {
    check();
    if (view === null || alt.on) { drawBoard(); paint(); return; }
    const keep = { cur, log, lastMove, legalMoves, premoves, sel, busy, mode, human, vBoom, vDiceRn }, status = statusEl.textContent;
    try {
      const e = log[view];
      cur = e.prev; lastMove = e.lastBefore; log = log.slice(0, view);
      legalMoves = []; premoves = []; sel = null; busy = true; animMove = slide;
      vBoom = lastMove ? log.length + '|' + lastMove.to : vBoom; vDiceRn = cur.rn;   // no second explosion, no rolling dice
      // on a shared screen the fog belongs to whoever is to move now, not to whoever was to move back then
      if (foggy() && mode === 'two') { mode = 'cpu'; human = keep.cur.turn; }
      drawBoard();
    } finally {
      ({ cur, log, lastMove, legalMoves, premoves, sel, busy, mode, human, vBoom, vDiceRn } = keep); slide = null; animMove = null;
    }
    if (statusEl.textContent !== status) statusEl.textContent = status;   // the status line stays about the real game
    boardEl.querySelectorAll('.sq.mine').forEach(d => d.classList.remove('mine'));
    document.querySelectorAll('.vpk button').forEach(b => { b.disabled = true; });
    paint();
  };
  materialInfo = function () {
    if (view === null || alt.on || !log[view]) return material();
    const keep = cur; cur = log[view].prev;
    try { return material(); } finally { cur = keep; }
  };
  fxAfterMove = function (...a) { if (view === null) burst(...a); };   // effects belong to a move that is not on the screen
  const drawAlt = draw => function () {
    check();
    const h = view === null ? null : alt.hist.find(x => x._n === view);
    if (!h) { draw(); paint(); return; }
    const { st, last, sel: s, path } = alt;
    try { Object.assign(alt, { st: h, last: h._last, sel: null, path: [] }); draw(); } finally { Object.assign(alt, { st, last, sel: s, path }); }
    paint();
  };
  drRender = drawAlt(drawCheckers); fpRender = drawAlt(drawFour);

  // the move list: click a move to see it, and mark the one on the board
  const markMove = draw => function () {
    const top = movesEl.scrollTop; draw(); check();
    if (!inGame()) return;
    const at = view === null ? now() : view;
    [...movesEl.querySelectorAll('.m')].forEach((m, i) => m.classList.toggle('now', i === at - 1));
    if (view !== null) movesEl.scrollTop = top;
  };
  renderMoves = markMove(drawMoves); altMovesUI = markMove(drawAltMoves);
  movesEl.addEventListener('click', e => {
    if (!inGame() || !e.target.closest) return;
    const m = e.target.closest('.m'); if (m && m.textContent) show([...movesEl.querySelectorAll('.m')].indexOf(m) + 1);
  });

  // ----- what the bar says -----
  const watched = () => { try { return mode === 'ana' && window.__acct.watchedNode() || null; } catch (e) { return null; } };
  function moveName(n) {
    if (!n) return 'the start';
    if (alt.on && alt.kind === 'fourp') return 'round ' + (Math.floor((n - 1) / 4) + 1) + ', ' + alt.notes[n - 1];
    return Math.floor((n - 1) / 2) + 1 + (n % 2 ? '. ' : '... ') + (alt.on ? alt.notes[n - 1] : log[n - 1].san);
  }
  const haunted = n => !alt.on && !!window.__ghost && window.__ghost.saved().some(g => g.n === n);
  function paint() {
    const ana = mode === 'ana' && !!AN, on = ana || inGame();
    bar.hidden = !on; if (!on) return;
    let text = '', away = false, news = false, back = false, fwd = false;
    if (ana) {
      const t = watched(), n = AN.node;
      back = !!n.parent; fwd = !!n.kids.length;
      if (t !== liveNode) { liveNews = t && liveNode && n !== t ? liveNews + 1 : 0; liveNode = t; }
      if (t && n === t) liveNews = 0;
      away = !!t && n !== t; news = away && liveNews > 0;
      text = news ? (liveNews === 1 ? 'New move: ' + t.san : liveNews + ' new moves. Latest: ' + t.san)
        : fwd ? 'Move a piece to try a different line.' : back ? 'Step back at any point and try something else.' : 'Play moves for both sides.';
      bLive.textContent = 'Back to live';
    } else {
      const at = view === null ? now() : view, fresh = now() - seen;
      back = at > first(); fwd = view !== null; away = fwd; news = away && fresh > 0;
      if (news) text = foggy() ? (fresh === 1 ? 'A new move was played.' : fresh + ' new moves were played.')
        : fresh === 1 ? 'New move: ' + moveName(now()) : fresh + ' new moves. Latest: ' + moveName(now());
      else if (away) text = foggy() ? 'Looking ' + (now() - at) + (now() - at === 1 ? ' move' : ' moves') + ' back.' : at ? 'Looking at ' + moveName(at) + (haunted(at) ? ' \u{1F47B}' : '') : 'Looking at the start.';
      else text = back ? (small.matches ? 'Step back to see earlier positions.' : 'Click a move or use the arrow keys to look back.') : '';
      bLive.textContent = 'Back to the game';
    }
    bFirst.disabled = bPrev.disabled = !back; bNext.disabled = bLast.disabled = !fwd;
    bLive.hidden = !away || !ana && ended(); bTry.hidden = ana || !over || alt.on || VAR !== 'std' || !log.length;
    bar.classList.toggle('away', away); bar.classList.toggle('news', news); boardEl.parentElement.classList.toggle('lbOld', away && !ana); $('altBoard').classList.toggle('lbOld', away && !ana);
    if (txt.textContent !== text) txt.textContent = text;
  }

  // ----- clicks and keys -----
  // a click on an old position never plays a move, and never places a ghost piece. Arrows and circles still work.
  function nudge() { bar.classList.remove('nudge'); void bar.offsetWidth; bar.classList.add('nudge'); }
  addEventListener('pointerdown', e => {
    if (view === null || !e.target.closest) return;
    if (e.target.closest('#undoBtn')) { toLive(); return; }   // Undo changes the real position, so show it
    if (!e.target.closest('#board,#altBoard')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.button === 2 && !alt.on) { const keep = premoves; premoves = []; try { markDown(e); } finally { premoves = keep; } }
    else if (e.button === 0) { clearMarks(); nudge(); }
  }, true);
  const busyPage = () => ['blhome', 'blpage', 'bltrain', 'blsettings'].some(c => html.classList.contains(c)) || !settingsEl.hidden || !!document.querySelector('.modal:not([hidden])') || !promoEl.hidden;
  const KEYS = { ArrowLeft: 'prev', ArrowRight: 'next', ArrowUp: 'first', Home: 'first', ArrowDown: 'last', End: 'last' };
  addEventListener('keydown', e => {
    if (!inGame() || !KEYS[e.key] || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.defaultPrevented || busyPage()) return;
    if (e.target && e.target.closest && e.target.closest('input,textarea,select,[contenteditable="true"]')) return;
    if (!now()) return;
    e.preventDefault(); go(KEYS[e.key]);
  });
  if (cur) { if (alt.on) altRender(); else { render(); renderMoves(); } }
})();
