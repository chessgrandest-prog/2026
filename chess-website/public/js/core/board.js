
// ----- UI -----
const GLYPH = {K:'\u265A\uFE0E', Q:'\u265B\uFE0E', R:'\u265C\uFE0E', B:'\u265D\uFE0E', N:'\u265E\uFE0E', P:'\u265F\uFE0E'};
const NAMES = {q:'Queen', r:'Rook', b:'Bishop', n:'Knight'};
const $ = id => document.getElementById(id);
const boardEl = $('board'), statusEl = $('status'), movesEl = $('moves');
const modeSel = $('mode'), sideSel = $('side'), levelSel = $('level'), diffSel = $('diff');
const promoEl = $('promo'), promoBtns = $('promoBtns');

let cur, log, keys, lastMove, sel, legalMoves, flipped = false;
let mode = 'cpu', human = 'w', over = false, busy = false, gen = 0, drag = null;
const DEFAULTS = {board:'theme', light:'#e1e4da', dark:'#6d8298', pieces:'theme', coords:true, hints:true,
  boardSize:100, focusClocks:true, focusDim:true, drawer:true,
  anim:'normal', hintStyle:'dots', autoQueen:false, input:'both', premove:true, marks:true, goCard:true, sound:true, volume:60, confetti:true, texture:'theme', chat:'full', ui:'modern', accent:'theme',
  hlLast:'#e3a83b', hlSel:'#e3a83b', hlCheck:'#d9534f', hlPre:'#4a90d9', theme:'frost', myTheme:'',
  boardGrad:'off', light2:'#e1e4da', dark2:'#6d8298', boardDir:'down', pieceGrad:false, pieceW2:'#ffffff', pieceB2:'#000000', pieceDir:'down', pageOwn:false, pageCol:'#121315', panelCol:'#1b1d20',
  soundPack:'classic', fxBurst:false, fxCheckFx:false, fxBurstCol:'#ff7a45', fxKing:'#ff4d4d',
  fxGlow:false, fxAura:true, fxHover:false, fxDrop:false, fxOutline:false, fxMine:'#3ecf8e', fxOpp:'#ff9f43',
  accentHex:'#e3a83b', pieceTint:false, pieceW:'#ffffff', pieceB:'#000000', pieceWL:'#000000', pieceBL:'#ffffff', texInt:100,
  textCol:'', font:'theme', hlTheme:true, look:2, fontSize:100, fontBold:false, fontItal:false, lineH:0, letterSp:0, hintCol:'#1d2128', fxHint:'#6fe3ff', fxCap:'#ff4d4d', fxAuraCol:'#e3a83b', fxHoverOk:'#e3a83b', fxHoverNo:'#8a919b', fxDropCol:'#e3a83b', fxDropCap:'#ff4d4d'};
// n = name, f = CSS stack (null = the site's own), g = Google Fonts family query (loaded only when needed), grp = group in the picker
const FONT_GROUPS = ['Built in', 'Clean', 'Serif', 'Monospace', 'Display and fun'];
const FONTS = {
  theme:{n:"The theme's font", f:null, p:'inherit', grp:0},
  default:{n:'Default', f:null, p:'Inter,"Segoe UI",system-ui,sans-serif', grp:0},
  system:{n:'System sans', f:'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif', grp:0},
  humanist:{n:'Humanist sans', f:'"Segoe UI","Gill Sans","Gill Sans MT",Candara,Optima,Calibri,"Trebuchet MS",sans-serif', grp:0},
  book:{n:'Book serif', f:'"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif', grp:0},
  georgia:{n:'Georgia', f:'Georgia,"Times New Roman",serif', grp:0},
  rounded:{n:'Rounded', f:'ui-rounded,"SF Pro Rounded","Hiragino Maru Gothic ProN",Quicksand,Nunito,"Varela Round","Trebuchet MS",sans-serif', grp:0},
  inter:{n:'Inter', f:'Inter,system-ui,sans-serif', g:'Inter:wght@400;500;600;700;800', grp:1},
  plex:{n:'IBM Plex Sans', f:'"IBM Plex Sans",system-ui,sans-serif', g:'IBM+Plex+Sans:wght@400;500;600;700', grp:1},
  atkinson:{n:'Atkinson Hyperlegible', f:'"Atkinson Hyperlegible",system-ui,sans-serif', g:'Atkinson+Hyperlegible:wght@400;700', grp:1},
  twentieth:{n:'Twentieth Century', f:'"Twentieth Century","Tw Cen MT","Century Gothic",Futura,"Josefin Sans",sans-serif', g:'Josefin+Sans:wght@400;600;700', grp:1},
  lora:{n:'Lora', f:'Lora,Georgia,serif', g:'Lora:wght@400;500;600;700', grp:2},
  gloock:{n:'Gloock', f:'Gloock,Georgia,serif', g:'Gloock', grp:2},
  gulzar:{n:'Gulzar', f:'Gulzar,Georgia,serif', g:'Gulzar', grp:2},
  mono:{n:'Monospace', f:'ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace', grp:3},
  jetbrains:{n:'JetBrains Mono', f:'"JetBrains Mono",ui-monospace,Menlo,Consolas,monospace', g:'JetBrains+Mono:wght@400;600;700', grp:3},
  rubikdirt:{n:'Rubik Dirt', f:'"Rubik Dirt",system-ui,sans-serif', g:'Rubik+Dirt', grp:4},
  fredericka:{n:'Fredericka the Great', f:'"Fredericka the Great",Georgia,serif', g:'Fredericka+the+Great', grp:4},
  poorstory:{n:'Poor Story', f:'"Poor Story",system-ui,cursive', g:'Poor+Story', grp:4},
  bagel:{n:'Bagel Fat One', f:'"Bagel Fat One",system-ui,sans-serif', g:'Bagel+Fat+One', grp:4},
  spirax:{n:'Spirax', f:'Spirax,Georgia,serif', g:'Spirax', grp:4},
  blackhan:{n:'Black Han Sans', f:'"Black Han Sans",system-ui,sans-serif', g:'Black+Han+Sans', grp:4},
  rampart:{n:'Rampart One', f:'"Rampart One",system-ui,sans-serif', g:'Rampart+One', grp:4},
  gluten:{n:'Gluten', f:'Gluten,system-ui,sans-serif', g:'Gluten:wght@400;700', grp:4},
  mochiy:{n:'Mochiy Pop One', f:'"Mochiy Pop One",system-ui,sans-serif', g:'Mochiy+Pop+One', grp:4}
};
const _gLoaded = new Set();
function loadWebFonts(keys){   // one stylesheet request covers every family asked for; the font files themselves only download when used
  const q = [];
  for (const k of keys){ const f = FONTS[k]; if (f && f.g && !_gLoaded.has(f.g)){ _gLoaded.add(f.g); q.push('family=' + f.g); } }
  if (!q.length) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?' + q.join('&') + '&display=swap'; document.head.appendChild(l);
}
function applyType(){   // the chosen text color, font and spacing override whatever the theme set
  const root = document.documentElement, st = root.style;
  if (/^#[0-9a-f]{6}$/i.test(S.textCol)){
    st.setProperty('--ink', S.textCol);
    st.setProperty('--muted', 'color-mix(in srgb,' + S.textCol + ' 62%,var(--bg))');
  }
  const key = S.font === 'theme' ? themeNow().font : S.font, f = FONTS[key];
  if (f && f.f){
    loadWebFonts([key]);
    for (const k of ['--font', '--serif', '--ui']) st.setProperty(k, f.f);
    root.dataset.fontset = '1';
  } else { for (const k of ['--font', '--serif', '--ui']) st.removeProperty(k); delete root.dataset.fontset; }
  st.setProperty('--fscale', S.fontSize / 100);
  st.setProperty('--lh', S.lineH ? S.lineH / 100 : 'normal');
  st.setProperty('--ls', (S.letterSp / 100) + 'em');
  root.toggleAttribute('data-fs', S.fontSize !== 100);
  root.toggleAttribute('data-bold', !!S.fontBold);
  root.toggleAttribute('data-it', !!S.fontItal);
  root.toggleAttribute('data-lh', S.lineH > 0);
  root.toggleAttribute('data-ls', S.letterSp !== 0);
}
Object.assign(DEFAULTS, MORE_SETTINGS.defaults);   // js/more-settings-keys.js
let S = Object.assign({}, DEFAULTS);
let premoves = [], noAnim = false, animMove = null, goDone = false, gameSeq = 0, booting = true, focusOn = false;
let quietMove = false, dropAt = null;   // quietMove: no sound for the next move. dropAt: where a dragged piece was let go, so it can settle into its square
let customStart = null, customBase = null, pendingStart = null;   // a position made in the editor that the game starts from
let net = null, netReady = false, result = null, wantRe = false, oppRe = false, netNote = '';
const newBtn = $('newBtn'), netInfo = $('netInfo'), codeIn = $('codeIn');

// ----- storage, toasts and confirm dialogs -----
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); try { window.__acctTouch && window.__acctTouch(k); } catch (e) {} return true; } catch (e) { return false; } };
const lsDel = k => { try { localStorage.removeItem(k); try { window.__acctTouch && window.__acctTouch(k); } catch (e) {} } catch (e) {} };
const toastsEl = $('toasts');
function toast(text, o){
  o = o || {};
  const t = document.createElement('div'); t.className = 'toast';
  const msg = document.createElement('span'); msg.textContent = text; t.appendChild(msg);
  let timer = 0;
  const api = { close(){ clearTimeout(timer); if (t.parentNode) t.parentNode.removeChild(t); } };
  if (o.actions && o.actions.length){
    const box = document.createElement('div'); box.className = 'tb';
    for (const a of o.actions){
      const b = document.createElement('button'); b.textContent = a.label;
      if (a.primary) b.className = 'primary';
      b.onclick = () => { api.close(); if (a.fn) a.fn(); };
      box.appendChild(b);
    }
    t.appendChild(box);
  }
  toastsEl.appendChild(t);
  while (toastsEl.children.length > 4) toastsEl.removeChild(toastsEl.firstChild);
  timer = setTimeout(api.close, o.ms || (o.actions ? 30000 : 3200));
  return api;
}
const cfmDlg = $('cfmDlg'), cfmOk = $('cfmOk'), cfmCancel = $('cfmCancel');
let cfmAbort = null;
function confirmDialog(o){
  return new Promise(res => {
    $('cfmTitle').textContent = o.title; $('cfmText').textContent = o.text || '';
    cfmOk.textContent = o.ok || 'OK'; cfmCancel.textContent = o.cancel || 'Cancel';
    cfmOk.classList.toggle('danger', !!o.danger); cfmOk.classList.toggle('primary', !o.danger);
    const done = v => { cfmDlg.hidden = true; cfmAbort = null; cfmOk.onclick = cfmCancel.onclick = cfmDlg.onclick = null; res(v); };
    cfmAbort = () => done(false);
    cfmOk.onclick = () => done(true); cfmCancel.onclick = () => done(false);
    cfmDlg.onclick = e => { if (e.target === cfmDlg) done(false); };
    cfmDlg.hidden = false; cfmOk.focus();
  });
}


function humanTurn(){
  if (mode === 'edit') return false;
  if (mode === 'two') return true;
  if (mode === 'net') return netReady && !result && cur.turn === human;
  if (mode === 'puz') return !!puz && !puz.done && !puz.busy && cur.turn === puz.solver;
  if (mode === 'train') return trHuman();
  if (mode === 'ana') return !!AN && !AN.judging;
  return cur.turn === human;
}
let pickSide = () => sideSel.value === 'r' ? (Math.random() < .5 ? 'w' : 'b') : sideSel.value;

function resetBoard(){
  gen++; busy = false; result = null; ckInit();
  gameSeq++; goDone = false; premoves = []; clearMarks();
  cur = customStart ? fromFen(customStart) : vInitial(); log = []; keys = [posKey(cur)]; lastMove = null; sel = null;
  flipped = (mode === 'cpu' || mode === 'net') && human === 'b';
  legalMoves = genLegal(cur);
  update();
}

function newGame(){
  mode = modeSel.value;
  customStart = (mode === 'cpu' || mode === 'two') ? pendingStart : null;
  customBase = customStart ? fromFen(customStart) : null;
  pendingStart = null;
  if (mode === 'cpu' || mode === 'two' || mode === 'net') vSetFromUI(customStart ? 'std' : null); else VAR = 'std';
  adaptOffset = 0; adaptLog = [];
  document.body.className = 'mode-' + mode; altStop();
  teardownNet(); puz = null; if (mode !== 'train') trainStop();
  Eng.stop(); if (AN) clearTimeout(AN.timer); AN = null;
  human = pickSide(); tc = readTC();
  lastUI = {side:sideSel.value};
  if (!booting) lsDel(SAVE_GAME);
  premoves = []; clearMarks(); gameSeq++;
  newBtn.textContent = mode === 'net' ? 'Rematch' : mode === 'puz' ? 'Next puzzle' : 'New game';
  if (mode !== 'puz') runStop();
  if ((mode === 'cpu' || mode === 'two') && !customStart && ALT[$('variant').value]) return altStart($('variant').value);
  if (mode === 'puz'){ puzEnter(); return; }
  if (mode === 'train'){ trainEnter(); return; }
  if (mode === 'ana'){ anaStart(null); return; }
  if (mode === 'edit'){ editStart(cur ? toFen(cur) : null); return; }
  resetBoard();
  maybeComputer();
}

function computeStatus(){
  if (alt.on){ altStatus(); return; }
  if (mode === 'ana' && AN){ over = false; anaStatus(); return; }
  if (mode === 'edit'){
    over = false; statusEl.className = ED.err ? 'warn' : '';
    statusEl.textContent = ED.err || ('Board editor. ' + (cur.turn === 'w' ? 'White' : 'Black') + ' to move.');
    return;
  }
  if (mode === 'train'){ over = false; statusEl.className = TR.cls || ''; statusEl.textContent = TR.msg || 'Train'; return; }
  if (mode === 'puz' && puzKind !== 'classic' && run){ over = false; statusEl.className = puz && puz.cls ? puz.cls : ''; statusEl.textContent = runStatus(); return; }
  if (mode === 'puz' && puzLoading){ over = false; statusEl.className = ''; statusEl.textContent = puzLoadMsg; return; }
  if (mode === 'puz' && puz){ over = puz.done; statusEl.className = puz.cls; statusEl.textContent = puz.msg; return; }
  const side = cur.turn === 'w' ? 'White' : 'Black';
  const other = cur.turn === 'w' ? 'Black' : 'White';
  const chk = inCheck(cur);
  if (mode === 'li'){   // Lichess decides when a game is over: it does not end a repetition by itself, for one
    over = !!result; statusEl.className = over ? 'over' : chk ? 'warn' : '';
    statusEl.textContent = result || (!legalMoves.length ? 'Waiting for Lichess\u2026' : (cur.turn === human ? 'Your move' : 'Opponent\u2019s move') + (chk ? `. ${side} is in check.` : '.'));
    return;
  }
  over = true; statusEl.className = 'over';
  if (result){
    statusEl.textContent = result;
  } else if (VAR !== 'std' && (vrT = vRes(cur, legalMoves))){
    statusEl.textContent = vrT.t;
  } else if (!legalMoves.length){
    statusEl.textContent = chk ? `Checkmate. ${other} wins.` : 'Stalemate. The game is a draw.';
  } else if (vInsuf(cur)){
    statusEl.textContent = 'Draw. Neither side has enough pieces to mate.';
  } else if (cur.half >= 100){
    statusEl.textContent = 'Draw by the fifty-move rule.';
  } else if (keys.filter(k => k === keys[keys.length - 1]).length >= 3){
    statusEl.textContent = 'Draw by threefold repetition.';
  } else {
    over = false;
    statusEl.className = chk ? 'warn' : '';
    if (mode === 'net' && !netReady){
      statusEl.className = '';
      statusEl.textContent = netNote || 'Create a game, or join with a friend\u2019s code.';
      return;
    }
    let who = side;
    if (mode === 'cpu') who = cur.turn === human ? 'Your move' : cpuName() + ' to move';
    else if (mode === 'net') who = cur.turn === human ? 'Your move' : 'Opponent\u2019s move';
    else who = side + ' to move';
    statusEl.textContent = chk ? `${who}. ${side} is in check.` : who + '.';
  }
}

const ANIM_MS = {off:0, fast:110, normal:200, slow:360};
const pmSel = () => { if (sel === null || mode === 'edit') return false; const b = premoves.length ? virtualBoard() : cur.b; return !!b[sel] && colorOf(b[sel]) !== cur.turn; };

function runAnim(am){
  const ms = ANIM_MS[S.anim];
  if (!ms) return;
  const sqw = boardEl.getBoundingClientRect().width / 8;
  const pos = i => { let c = i & 7, r = i >> 3; if (flipped){ c = 7 - c; r = 7 - r; } return [c, r]; };
  const slide = (from, to, drop) => {
    const el = boardEl.querySelector(`.sq[data-i="${to}"] .pc`);
    if (!el) return;
    let dx, dy;
    if (drop){   // a dragged piece glides from where it was let go
      const r = el.getBoundingClientRect();
      dx = drop.x - (r.left + r.width / 2); dy = drop.y - (r.top + r.height / 2);
    } else {
      const [c0, r0] = pos(from), [c1, r1] = pos(to);
      dx = (c0 - c1) * sqw; dy = (r0 - r1) * sqw;
    }
    el.style.transition = 'none';
    el.style.transform = `translate(${dx}px,${dy}px)`;
    el.style.zIndex = '6';
    void el.offsetWidth;
    el.style.transition = `transform ${ms}ms ease-out`;
    el.style.transform = 'translate(0,0)';
    setTimeout(() => { el.style.transition = ''; el.style.transform = ''; el.style.zIndex = ''; }, ms + 40);
  };
  slide(am.from, am.to, am.drop);
  if (am.castle){ const k = am.castle === 'K'; if (am.rf !== undefined) slide(am.rf, (am.from >> 3) * 8 + (k ? 5 : 3)); else slide(k ? am.to + 1 : am.to - 2, k ? am.to - 1 : am.to + 1); }
  if (am.cap){
    const sq = am.ep ? (am.from >> 3) * 8 + (am.to & 7) : am.to;
    const host = boardEl.querySelector(`.sq[data-i="${sq}"]`);
    if (host){
      const g = pieceEl(am.cap);
      g.classList.add('fadeGhost'); g.style.setProperty('--ms', ms + 'ms');
      host.appendChild(g);
      setTimeout(() => { if (g.parentNode) g.parentNode.removeChild(g); }, ms + 40);
    }
  }
}

function render(){
  vPocketUI();
  boardEl.innerHTML = '';
  // holding a piece while the other side moves (a premove drag): once it is your turn it is a normal selection again
  if (drag && sel === null && mode !== 'edit' && cur.b[drag.from] && colorOf(cur.b[drag.from]) === cur.turn) sel = drag.from;
  const targets = new Map();
  const pm = pmSel();
  if (sel !== null){
    if (pm){ for (const m of premoveTargets(sel)) targets.set(m.to, m); }
    else for (const m of legalMoves) if (m.from === sel) targets.set(m.to, m);
  }
  const hs = new Set();
  if (mode === 'puz' && puz && !puz.done && puz.hint){
    const u = puz.p.moves[puz.idx];
    hs.add(uciSq(u, 0)); if (puz.hint > 1) hs.add(uciSq(u, 2));
  }
  const chkSq = mode !== 'edit' && mode !== 'train' && (!over || legalMoves.length === 0) && inCheck(cur) ? kingSq(cur.b, cur.turn) : -1;
  const vb = premoves.length ? virtualBoard() : cur.b, pmSet = new Set();
  for (const q of premoves){ pmSet.add(q.from); pmSet.add(q.to); }
  const canMove = !busy && !over && humanTurn(), prem = !canMove && premoveOK();
  let fxMine = null, fxOpp = null;
  if (S.fxOutline && mode !== 'edit' && mode !== 'train' && lastMove){
    const pv = log.length && log[log.length - 1].move === lastMove ? log[log.length - 1].lastBefore : null;
    const lastBy = cur.turn === 'w' ? 'b' : 'w', me = (mode === 'puz' && puz) ? puz.solver : human;
    const pair = m => m ? new Set([m.from, m.to]) : null;
    if (lastBy === me){ fxMine = pair(lastMove); fxOpp = pair(pv); } else { fxOpp = pair(lastMove); fxMine = pair(pv); }
  }
  for (let vr = 0; vr < 8; vr++) for (let vc = 0; vc < 8; vc++){
    const r = flipped ? 7 - vr : vr, c = flipped ? 7 - vc : vc, i = r*8 + c;
    const d = document.createElement('div');
    d.className = 'sq ' + ((r + c) % 2 === 0 ? 'lt' : 'dk');
    d.dataset.i = i;
    if (lastMove && (i === lastMove.from || i === lastMove.to)) d.classList.add('last');
    if (fxMine && fxMine.has(i)) d.classList.add('lmine');
    if (fxOpp && fxOpp.has(i)) d.classList.add('lopp');
    if (pmSet.has(i)) d.classList.add('pre');
    if (hs.has(i)) d.classList.add('hint');
    if (sel === i) d.classList.add('sel');
    if (i === chkSq) d.classList.add('incheck');
    const p = vb[i];
    if (S.hints && targets.has(i)) d.classList.add(pm ? 'pdot' : (cur.b[i] || targets.get(i).ep ? 'cap' : 'dot'));
    if (p){
      const pe = pieceEl(p);
      if (vb !== cur.b && p !== cur.b[i]) pe.classList.add('pghost');
      d.appendChild(pe);
      if ((canMove && colorOf(p) === cur.turn) || (prem && colorOf(p) === human)) d.classList.add('mine');
    }
    if (vc === 0){ const o = document.createElement('span'); o.className = 'co r'; o.textContent = 8 - r; d.appendChild(o); }
    if (vr === 7){ const o = document.createElement('span'); o.className = 'co f'; o.textContent = FILES[c]; d.appendChild(o); }
    boardEl.appendChild(d);
  }
  if (animMove){ const am = animMove; animMove = null; runAnim(am); }
  drawMarks();
  blReview.badge();
  vAfter();
  if (drag && drag.moved){   // the board was rebuilt while a piece is being dragged: keep its square dimmed
    const dEl = boardEl.querySelector('.sq[data-i="' + drag.from + '"]');
    if (dEl){ drag.el = dEl; dEl.classList.add('dragging'); }
    if (S.fxHover && drag.hov != null){ const h = drag.hov; drag.hov = undefined; fxHoverSet(h); }
  }
  if (mode === 'edit') edSyncUI();
  if (mode === 'train') trainDecorate();
}

function renderMoves(){
  if (alt.on){ altMovesUI(); return; }
  movesEl.innerHTML = '';
  if (!log.length){
    const p = document.createElement('p'); p.className = 'empty'; p.textContent = 'Moves will appear here.';
    movesEl.appendChild(p); return;
  }
  for (let i = 0; i < log.length; i += 2){
    const row = document.createElement('div'); row.className = 'row';
    const n = document.createElement('span'); n.className = 'n'; n.textContent = (i / 2 + 1) + '.';
    row.appendChild(n);
    for (const k of [i, i + 1]){
      const sp = document.createElement('span');
      sp.className = 'm' + (k === log.length - 1 ? ' now' : '');
      sp.textContent = log[k] ? log[k].san : '';
      row.appendChild(sp);
    }
    movesEl.appendChild(row);
  }
  movesEl.scrollTop = movesEl.scrollHeight;
}

const playMode = () => mode === 'cpu' || mode === 'two' || mode === 'net' || mode === 'li';
function syncLayout(){
  document.documentElement.classList.toggle('fclk', focusOn && S.focusClocks && !!ck);
}
function update(){
  computeStatus();
  if (over) ckStop();
  $('undoBtn').disabled = !!ck;
  $('undoBtn').title = ck ? 'Undo is off in timed games' : 'Undo';
  render();
  if (mode === 'ana' && AN) renderAna();
  else {
    movesEl.classList.remove('ana');
    renderMoves();
    if (arrowsEl.firstChild && mode !== 'train') drawArrows([]);
  }
  renderClocks();
  if (mode === 'puz') renderPuz();
  if (mode === 'train') trainUI();
  $('anaBtn').disabled = !log.length || VAR !== 'std' || mode === 'li' && !over;
  $('anaBtn').classList.toggle('primary', over && log.length > 0);
  const live = mode === 'net' && netReady && !over && !alt.on;
  $('drawBtn').disabled = $('tbBtn').disabled = !live;
  $('drawerStatus').textContent = statusEl.textContent || 'Chess';
  syncLayout(); syncModeUI(); renderOpening();
  if (over && premoves.length) premoves = [];
  if (over && !goDone && playMode() && log.length >= 1) onGameEnd();
}

function pushMove(m){
  const snap = ck ? {w:ckRemain('w'), b:ckRemain('b')} : null;
  const san = toSAN(cur, m, legalMoves);
  log.push({prev:cur, move:m, san, lastBefore:lastMove, ck:snap});
  cur = makeMove(cur, m);
  keys.push(posKey(cur));
  lastMove = m; sel = null;
  legalMoves = genLegal(cur);
}

function doMove(m, remote, forced, remoteMs){
  if (mode === 'puz' && !forced) return puzTry(m);
  if (mode === 'train') return trainMove(m);
  if (mode === 'ana') return anaPlay(m);
  const mover = cur.turn;
  if (ck && !remote && mode !== 'li' && ck.side === mover && ckRemain(mover) <= 0){
    if (mode === 'net' && net && net.conn && net.conn.open) net.conn.send({t:'flag'});
    return flagFall(mover);
  }
  const n = log.length, quiet = quietMove;
  quietMove = false;
  pushMove(m);
  if (!quiet) Snd.forMove(log[log.length - 1].san);
  animMove = (noAnim || S.anim === 'off' || m.drop) ? null : {from:m.from, to:(m.castle && m.rf !== undefined) ? (m.from >> 3) * 8 + (m.castle === 'K' ? 6 : 2) : m.to, cap:m.cap, ep:m.ep, castle:m.castle, rf:m.rf, drop:dropAt};
  noAnim = false; dropAt = null;
  clearMarks();
  if (!remote || (incoming && incoming.type === 'tb')) incomingClose(!remote);   // a draw offer stays on the table until you answer it or move, as over a real board
  if (remote || offerOut === 'tb') offerOut = null;
  if (mover === human && !premoveRun) premoves = [];
  ckMoved(mover, remote, remoteMs);
  if (mode === 'net' && !remote && net && net.conn && net.conn.open)
    net.conn.send({t:'move', n, from:m.from, to:m.to, promo:m.promo || '', ms: ck ? Math.round(ck[mover]) : 0});
  if (mode === 'li' && !remote) window.blLichess.moved(m);
  update();
  if (!quiet) fxAfterMove(m);
  maybeComputer();
  if (mode === 'cpu' || mode === 'two') saveGame(); else if (mode === 'net') saveNetGame();
  setTimeout(tryPremove, 30);
}

// How long a person would plausibly spend on this move: a share of the clock (or a nominal budget when untimed),
// scaled by how hard the position looks, then randomised. Used while "Bots think like people" is on.
function botHard(m){   // under 1: the move jumps out at you. Over 1: many moves look alike, or the right one looks wrong at first
  if (VAR !== 'std' || legalMoves.length < 2) return 1;
  const s = legalMoves.map(x => -quiesce(makeMove(cur, x), -INF, INF, 2)), order = s.slice().sort((a, b) => b - a), mine = s[legalMoves.indexOf(m)];
  if (mine === order[0] && order[0] - order[1] >= 150) return .4;
  if (order[0] - mine >= 90) return 1.7;
  return .75 + Math.min(.6, order.filter(x => order[0] - x <= 30).length / 14);
}
function botThinkMs(m, tempo = 1){   // tempo: how slowly this bot thinks
  const plies = log.length, n = Math.max(1, legalMoves.length);
  const left = ck ? ckRemain(cur.turn) : Infinity, inc = ck ? ck.inc : 0;
  const base = ck ? Math.max(500, left / 32 + inc * .7) : 2400;
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / .5;
  let f = Math.min(1.7, Math.max(.45, Math.pow(n / 30, .55))) * tempo;
  const again = lastMove && lastMove.cap && m.to === lastMove.to;
  if (n > 1 && !again) f *= botHard(m);
  if (legalMoves.filter(x => x.cap).length >= 3) f *= 1.2;   // lots of tactics to look at
  if (inCheck(cur)) f *= .8;
  if (plies < 16) f *= .3 + .7 * plies / 16;                 // opening moves come quickly
  if (again) f *= .35;                                       // taking back what was just taken
  if (m.castle) f *= .6;
  if (m.promo) f *= .7;
  if (n === 1) f = .12;                                      // only move
  f *= Math.exp(.3 * gauss());
  if (n > 15 && plies >= 16 && Math.random() < .06) f *= 1.8;   // the occasional long think
  let ms = Math.min(Math.max(n === 1 ? 250 : 350, base * f), ck ? 30000 : 12000);
  if (ck){
    ms = Math.min(ms, left * .2);
    if (left < 3000) ms = Math.min(ms, 120 + Math.random() * 180);
    else if (left < 10000) ms = Math.min(ms, left * .04 + 150);
  }
  return ms;
}
function maybeComputer(adapted, noBook){
  if (mode !== 'cpu' || over || cur.turn === human) return;
  busy = true;
  statusEl.className = ''; statusEl.textContent = cpuName() + ' is thinking\u2026';
  if (!noBook && VAR === 'std' && !window.mimic && window.blBook?.on()){   // the opening it was told to play; without a book move it thinks for itself
    const g = gen;
    window.blBook.move(cur, legalMoves).then(m => { if (g !== gen) return; if (m) setTimeout(() => { if (g !== gen || over) return; busy = false; doMove(m); }, S.botPause ? botThinkMs(m) : ck ? 120 : 350); else maybeComputer(adapted, true); });
    return;
  }
  const face = window.blBots?.now();
  if (face && VAR === 'std'){   // a bot with a face picks its moves in js/bots.js
    const g = gen, t = performance.now();
    window.blBots.move(face).then(m => {
      if (g !== gen || over) return;
      setTimeout(() => { if (g !== gen || over) return; busy = false; doMove(m); }, window.blBots.pause(face, m) - (performance.now() - t));
    });
    return;
  }
  if (levelSel.value === '6' && !adapted && VAR === 'std' && $('cpuKind').value === 'sf'){
    const g = gen, again = () => { if (g === gen) maybeComputer(true, noBook); };
    adaptStep().then(again, again);
    return;
  }
  if (!window.mimic && VAR === 'std' && !window.playMaia && $('cpuKind').value === 'maia'){   // Maia is on the way (js/lazy.js)
    const g = gen;
    if (blLazy.wait('copycat', () => { if (g === gen) maybeComputer(adapted, true); })) return;
  }
  const my = gen, spec = botSpec(), t0 = performance.now();
  const deliver = m => {
    if (!S.botPause && !(VAR === 'std' && (window.mimic || $('cpuKind').value === 'maia'))){ busy = false; doMove(m); return; }
    const ms = window.mimic && VAR === 'std' && window.mimicMs ? window.mimicMs(m) : null;
    const wait = (ms ?? botThinkMs(m, face ? face.tempo : 1)) - (performance.now() - t0);
    if (wait < 40){ busy = false; doMove(m); return; }
    setTimeout(() => { if (my !== gen || over) return; busy = false; doMove(m); }, wait);
  };
  const builtin = () => setTimeout(() => {
    if (my !== gen) return;
    let lv = spec.lv;
    if (ck){
      const left = ckRemain(cur.turn);
      if (left < 4000) lv = {depth:1, q:0, noise:30};
      else if (left < 15000 && lv.depth > 2) lv = {depth:2, q:2, noise:10};
    }
    const m = VAR !== 'std' ? vPick(cur, face ? face.tier : +levelSel.value) : pickMove(cur, lv);
    deliver(m);
  }, 60);
  const sl = spec.sf;
  if (!window.mimic && VAR === 'std' && window.playMaia && $('cpuKind').value === 'maia') return void window.playMaia(cur, legalMoves).then(m => { if (my !== gen) return; if (m) deliver(m); else builtin(); });
  if (!window.mimic && VAR === 'std' && window.Engines && Engines.on()) return void Engines.move().then(m => { if (my !== gen) return; if (m) deliver(m); else builtin(); });
  if (window.mimic && VAR === 'std') return void window.mimic(cur, legalMoves).then(m => { if (my !== gen) return; if (m) deliver(m); else builtin(); });
  if (!sl || SF.state === 'failed' || VAR !== 'std') return builtin();
  const fen = toFen(cur);
  SF.waitReady(4000).then(ready => {
    if (my !== gen) return;
    if (!ready) return builtin();
    let ms = sl.ms;
    if (ck) ms = Math.max(60, Math.min(ms, ckRemain(cur.turn) / 25));
    SF.best(fen, {elo:sl.elo, time:ms}).then(u => {
      if (my !== gen) return;
      const m = legalMoves.find(x => uci(x) === u);
      if (!m) return builtin();
      deliver(m);
    }, () => { if (my === gen) builtin(); });
  });
}

function undo(){
  if (alt.on) return altUndo();
  if (busy || !log.length || mode === 'net' || mode === 'li' || mode === 'puz' || ck) return;
  gen++; premoves = []; clearMarks();
  const pop = () => { const e = log.pop(); cur = e.prev; lastMove = e.lastBefore; keys.pop(); };
  if (result){ result = null; if (mode === 'cpu' && cur.turn === human){ sel = null; update(); return; } }   // taking back a resignation takes back no move
  pop();
  while (mode === 'cpu' && cur.turn !== human && log.length) pop();
  sel = null; legalMoves = genLegal(cur);
  update();
  maybeComputer();
}

function attempt(ms){
  if (ms.length === 1) return doMove(ms[0]);
  if (S.autoQueen && mode !== 'puz' && !(mode === 'train' && TR.E && TR.E.pos.pick)){
    const q = ms.find(m => m.promo === 'q');
    if (q) return doMove(q);
  }
  promoBtns.innerHTML = '';
  for (const pr of (VAR === 'anti' ? 'qrbnk' : 'qrbn')){
    const btn = document.createElement('button');
    btn.className = 'pbtn'; btn.setAttribute('aria-label', NAMES[pr] || 'King');
    btn.appendChild(pieceEl(cur.turn === 'w' ? pr.toUpperCase() : pr));
    btn.onclick = () => { promoEl.hidden = true; doMove(ms.find(m => m.promo === pr)); };
    promoBtns.appendChild(btn);
  }
  promoEl.hidden = false;
}
promoEl.addEventListener('click', e => { if (e.target === promoEl){ promoEl.hidden = true; sel = null; render(); } });

