// ----- interface themes -----
// the themes themselves are in js/themes.js, their special touches in css/themes.css
function hslOf(hex){
  const n = parseInt(hex.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d){
    s = d / (1 - Math.abs(2 * l - 1));
    h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return [Math.round(h), s * 100, l * 100];
}
let themeMemo = [];
function themeNow(){
  const c = themeColors(), key = S.theme + c + (S.pageOwn ? S.pageCol + S.panelCol : '');
  if (themeMemo[0] !== key) themeMemo = [key, S.pageOwn ? ownPage(themeOf(S.theme, ...c), S.pageCol, S.panelCol) : themeOf(S.theme, ...c)];
  return themeMemo[1];
}
function applyTheme(){
  const t = themeNow(), root = document.documentElement;
  for (const k in t.colors) root.style.setProperty('--' + k, t.colors[k]);
  root.style.colorScheme = t.scheme;
  root.dataset.theme = S.theme; root.dataset.scheme = t.scheme; root.toggleAttribute('data-glass', !!t.glass); root.toggleAttribute('data-ownpage', S.pageOwn);
  window.blTint = t.tint || {};   // the background effects read their colors here
  root.style.setProperty('--brand', t.brand || (t.scheme === 'light' ? '#d2322b' : '#ff6b6b'));
  if (window.blBackground) blBackground.theme(t.fx);
  document.querySelector('meta[name="theme-color"]').content = t.colors.bg;
  try { applyAccent(); } catch (e) {}   // defined further down while the page is starting
  try { applyType(); } catch (e) {}
}
const HEX = /^#[0-9a-f]{6}$/i;
function saveSettings(){ lsSet(SAVE_KEY, S); }
const HL_KEYS = ['hlLast', 'hlSel', 'hlCheck', 'hlPre', 'fxMine', 'fxOpp', 'hintCol', 'fxHint', 'fxCap', 'fxAuraCol', 'fxHoverOk', 'fxHoverNo', 'fxDropCol', 'fxDropCap', 'fxBurstCol', 'fxKing'];
function loadSettings(){
  let v = lsGet(SAVE_KEY, {});
  if (!v || typeof v !== 'object') return;
  Object.assign(S, MORE_SETTINGS.clean(v));
  v = Object.assign({}, v);
  if (v.look !== 2){   // saved before themes had their own everything: what was never changed now follows the theme, what was picked stays
    const t = THEMES[v.theme] || THEMES.frost, same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
    if (!v.board || v.board === 'slate' || (v.board === 'custom' && t.board && same(v.light, t.board[0]) && same(v.dark, t.board[1]))) v.board = 'theme';
    if (!v.pieces || v.pieces === 'cburnett') v.pieces = 'theme';
    if (!v.texture || v.texture === 'none') v.texture = 'theme';
    if (!v.font || v.font === 'default') v.font = 'theme';
    if (!v.accent || v.accent === 'amber' || v.accent === 'sky') v.accent = 'theme';
    const match = [t.hl || t.accent, t.accent];
    v.hlTheme = HL_KEYS.every(k => !HEX.test(v[k]) || same(v[k], DEFAULTS[k]) || match.some(c => same(c, v[k])));
  }
  if (typeof v.hlTheme === 'boolean') S.hlTheme = v.hlTheme;
  if (v.board === 'theme' || v.board === 'custom' || BOARD_THEMES.some(t => t[0] === v.board)) S.board = v.board;
  for (const k of ['light', 'dark', 'hlLast', 'hlSel', 'hlCheck', 'hlPre', 'fxMine', 'fxOpp', 'fxBurstCol', 'fxKing', 'accentHex', 'pieceW', 'pieceB', 'pieceWL', 'pieceBL', 'hintCol', 'fxHint', 'fxCap', 'fxAuraCol', 'fxHoverOk', 'fxHoverNo', 'fxDropCol', 'fxDropCap', 'light2', 'dark2', 'pieceW2', 'pieceB2', 'pageCol', 'panelCol']) if (HEX.test(v[k])) S[k] = v[k];
  if (['off', 'square', 'board'].includes(v.boardGrad)) S.boardGrad = v.boardGrad;
  for (const k of ['boardDir', 'pieceDir']) if (['down', 'side', 'diag', 'round'].includes(v[k])) S[k] = v[k];
  if (PIECE_CHOICES.some(c => c[0] === v.pieces) || isRemotePiece(v.pieces) || (typeof v.pieces === 'string' && PIECE_ID.test(v.pieces))) S.pieces = v.pieces;   // a set that is not known yet is kept, and shown as Standard until it loads
  for (const k of ['coords', 'hints', 'focusClocks', 'focusDim', 'drawer', 'autoQueen', 'premove', 'marks', 'goCard', 'sound', 'confetti', 'pieceTint', 'pieceGrad', 'pageOwn', 'fxBurst', 'fxCheckFx', 'fxGlow', 'fxAura', 'fxHover', 'fxDrop', 'fxOutline']) if (typeof v[k] === 'boolean') S[k] = v[k];
  if (HEX.test(v.fxAura)){ S.fxAura = true; if (!HEX.test(v.fxAuraCol)) S.fxAuraCol = v.fxAura; }   // the switch and its color used to share one key
  if (Number.isFinite(+v.volume)) S.volume = Math.min(100, Math.max(0, Math.round(+v.volume)));
  if (['theme', 'none', 'wood', 'marble', 'paper', 'linen', 'brushed', 'granite', 'leather', 'slate', 'cloud'].includes(v.texture)) S.texture = v.texture;
  if (Number.isFinite(+v.texInt)) S.texInt = Math.min(100, Math.max(10, +v.texInt));
  if (['classic', 'wooden', 'arcade', 'crystal'].includes(v.soundPack)) S.soundPack = v.soundPack;
  if (['off', 'shake', 'shatter', 'zoom'].includes(v.fxMate)) S.fxMate = v.fxMate;
  if (['full', 'quick', 'off'].includes(v.chat)) S.chat = v.chat;
  if (['modern', 'classic'].includes(v.ui)) S.ui = v.ui;
  if (['theme', 'amber', 'sky', 'mint', 'rose', 'violet', 'custom'].includes(v.accent)) S.accent = v.accent;
  if (['off', 'fast', 'normal', 'slow'].includes(v.anim)) S.anim = v.anim;
  if (['dots', 'ring', 'tint'].includes(v.hintStyle)) S.hintStyle = v.hintStyle;
  if (['both', 'click', 'drag'].includes(v.input)) S.input = v.input;
  if (typeof v.theme === 'string' && Object.hasOwn(THEMES, v.theme)) S.theme = v.theme;
  if (typeof v.myTheme === 'string') S.myTheme = v.myTheme.slice(0, 20);   // one of the player's own (js/my-themes.js)
  if (v.textCol === '' || HEX.test(v.textCol)) S.textCol = v.textCol;
  if (typeof v.font === 'string' && FONTS[v.font]) S.font = v.font;
  if (Number.isFinite(+v.fontSize)) S.fontSize = Math.min(130, Math.max(80, Math.round(+v.fontSize)));
  if (typeof v.fontBold === 'boolean') S.fontBold = v.fontBold;
  if (typeof v.fontItal === 'boolean') S.fontItal = v.fontItal;
  if (Number.isFinite(+v.lineH)) S.lineH = +v.lineH === 0 ? 0 : Math.min(200, Math.max(100, Math.round(+v.lineH)));
  if (Number.isFinite(+v.letterSp)) S.letterSp = Math.min(12, Math.max(-2, Math.round(+v.letterSp)));
  if (Number.isFinite(+v.boardSize)) S.boardSize = Math.min(150, Math.max(50, Math.round(+v.boardSize)));
}
const boardGradOn = () => S.board === 'custom' && S.boardGrad !== 'off';   // gradients belong to the player's own square colors
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
function applySettings(){
  applyTheme();
  const root = document.documentElement, [l, d] = themeColors();
  root.style.setProperty('--light', l); root.style.setProperty('--dark', d);
  if (boardGradOn()){ root.dataset.bgrad = S.boardGrad; root.style.setProperty('--lightG', gradOf(S.boardDir, l, S.light2)); root.style.setProperty('--darkG', gradOf(S.boardDir, d, S.dark2)); }
  else { delete root.dataset.bgrad; root.style.removeProperty('--lightG'); root.style.removeProperty('--darkG'); }
  const tx = textureNow();
  root.style.setProperty('--tex', TEX_URL[tx] || 'none'); root.dataset.tex = TEX_URL[tx] ? tx : 'none'; root.style.setProperty('--texop', (TEX_OP[tx] || .9) * (S.texInt / 100));
  root.style.setProperty('--bscale', S.boardSize / 100);
  root.style.setProperty('--hl-last', rgba(look('hlLast'), .5)); root.style.setProperty('--hl-sel', rgba(look('hlSel'), .8));
  root.style.setProperty('--hl-check', rgba(look('hlCheck'), 1)); root.style.setProperty('--hl-check2', rgba(look('hlCheck'), .8));
  root.style.setProperty('--hl-check0', rgba(look('hlCheck'), 0));
  root.style.setProperty('--hl-pre', rgba(look('hlPre'), .55)); root.style.setProperty('--hl-pre-solid', look('hlPre'));
  root.style.setProperty('--fx-mine', look('fxMine')); root.style.setProperty('--fx-opp', look('fxOpp'));
  root.style.setProperty('--hint-col', look('hintCol')); root.style.setProperty('--fx-king', look('fxKing'));
  const tone = !S.pieceTint && S.pieces === 'theme' && themeNow().tone;
  PieceColors.update(tone ? {pieceTint:true, pieceW:tone[0], pieceWL:tone[1], pieceB:tone[2], pieceBL:tone[3]} : S);
  root.style.setProperty('--fx-hint', look('fxHint')); root.style.setProperty('--fx-hint-g', rgba(look('fxHint'), .75));
  root.style.setProperty('--fx-cap', look('fxCap')); root.style.setProperty('--fx-cap-g', rgba(look('fxCap'), .85));
  root.style.setProperty('--fx-aura', look('fxAuraCol')); root.style.setProperty('--fx-hover-ok', look('fxHoverOk')); root.style.setProperty('--fx-hover-no', look('fxHoverNo'));
  root.classList.toggle('nodrawer', !S.drawer); root.classList.toggle('dim', S.focusDim);
  boardEl.classList.toggle('nocoords', !S.coords);
  boardEl.classList.toggle('noanim', S.anim === 'off');
  boardEl.classList.toggle('fx-glow', !!S.fxGlow); boardEl.classList.toggle('fx-check', !!S.fxCheckFx); boardEl.classList.toggle('fx-outline', !!S.fxOutline);
  for (const h of ['dots', 'ring', 'tint']) boardEl.classList.toggle('hs-' + h, S.hintStyle === h);
  saveSettings();
  try { Chat.sync(); Seg.sync(); } catch (e) {}   // not defined yet while the page is still starting
  if (cur){ render(); syncLayout(); }
  renderSettings();
}
function renderSettings(){
  const bt = $('boardThemes'); bt.innerHTML = '';
  for (const t of [['theme', "Theme's", ...(S.board === 'theme' ? themeColors() : THEMES[S.theme].board || themeColors())], ...BOARD_THEMES]){
    const b = document.createElement('button');
    b.className = 'sw' + (S.board === t[0] ? ' on' : '');
    b.setAttribute('aria-label', t[1] + ' board');
    const sw = document.createElement('span'); sw.className = 'swc';
    sw.style.background = `linear-gradient(135deg, ${t[2]} 50%, ${t[3]} 50%)`;
    const nm = document.createElement('span'); nm.textContent = t[1];
    b.append(sw, nm);
    b.onclick = () => { S.board = t[0]; S.boardGrad = 'off'; S.light = t[2]; S.dark = t[3]; applySettings(); };
    bt.appendChild(b);
  }
  const pg = $('pieceSets'); pg.innerHTML = '';
  for (const [id, name] of [['theme', "Theme's"], ...PIECE_CHOICES]){
    const b = document.createElement('button');
    b.className = 'pt' + (S.pieces === id ? ' on' : '');
    b.setAttribute('aria-label', name + ' pieces');
    const prev = document.createElement('span'); prev.className = 'ptPrev';
    const a = document.createElement('span'); a.className = 'ptSq l'; a.appendChild(pieceEl('N', id === 'theme' ? themeNow().pieces : id));
    const c = document.createElement('span'); c.className = 'ptSq d'; c.appendChild(pieceEl('q', id === 'theme' ? themeNow().pieces : id));
    prev.append(a, c);
    const nm = document.createElement('span'); nm.textContent = name;
    b.append(prev, nm);
    b.onclick = () => { S.pieces = id; applySettings(); };
    pg.appendChild(b);
  }
  updatePieceCredit();
  renderAccents();
  drawThemeCards($('themeCards'), window.blMyThemes?.on() ? '' : S.theme, ...themeColors(), id => { if (!window.blMyThemes?.site(id)){ if (S.board === 'theme') [S.light, S.dark] = themeColors(); S.theme = id; applySettings(); } $('themeCards').querySelector('[data-id=' + id + ']').focus({preventScroll:true}); });
  { const mine = !!window.blMyThemes?.on(), own = lookOwn(); $('themeAll').hidden = mine || !own.length;
    $('themeAllNote').textContent = mine ? 'One of your own is on. It stays saved below when you pick another.' : own.length ? 'You picked your own ' + own.join(', ').replace(/, ([^,]*)$/, ' and $1') + ', so themes leave that alone.' : 'Board, pieces, fonts, colors and background. Change any part and it stays yours.'; }
  if (document.activeElement !== cLight) cLight.value = themeColors()[0];
  if (document.activeElement !== cDark) cDark.value = themeColors()[1];
  for (const [id, key, t] of BIND){ const el = $(id); if (t === 'c') el.checked = !!S[key]; else el.value = S[key]; }
  for (const [id, key] of HL_INPUTS) if (document.activeElement !== $(id)) $(id).value = look(key);
  for (const [id, key] of [...COLOR_INPUTS, ...SECOND_INPUTS]) if (document.activeElement !== $(id)) $(id).value = S[key];
  inkCheck();
  try { syncFontPick(); } catch (e) {}
  $('optFs').value = S.fontSize; $('fsV').textContent = S.fontSize + '%';
  $('optLh').value = S.lineH || 140; $('lhV').textContent = S.lineH ? (S.lineH / 100).toFixed(2) : 'Default';
  $('optLs').value = S.letterSp; $('lsV').textContent = S.letterSp ? (S.letterSp / 100).toFixed(2) + 'em' : 'Default';
  if (document.activeElement !== $('cText')){ const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim(); $('cText').value = HEX.test(S.textCol) ? S.textCol : HEX.test(ink) ? ink : '#ebe8e0'; }
  if (document.activeElement !== $('optSize')) $('optSize').value = S.boardSize;
  $('sizeVal').textContent = S.boardSize + '%';
  $('optVol').value = S.volume; $('volVal').textContent = S.volume + '%';
  $('optTexInt').value = S.texInt; $('texIntV').textContent = S.texInt + '%';
  if (window.blSettings) blSettings.sync();
}
// openSettings and closeSettings are in js/settings-page.js
window.addEventListener('keydown', e => { if (e.key === 'Escape') promoEl.hidden = true; });
cLight.addEventListener('input', () => { S.board = 'custom'; S.light = cLight.value; S.dark = cDark.value; applySettings(); });
cDark.addEventListener('input', () => { S.board = 'custom'; S.light = cLight.value; S.dark = cDark.value; applySettings(); });
$('optTex').prepend(new Option("The theme's", 'theme'));
for (const id in THEMES) $('optTheme').add(new Option(THEMES[id].name, id));
const BIND = [['optTheme', 'theme', 'v'], ['optAnim', 'anim', 'v'], ['optInput', 'input', 'v'], ['optHint', 'hintStyle', 'v'], ['optAutoQ', 'autoQueen', 'c'],
  ['optPre', 'premove', 'c'], ['optMarks', 'marks', 'c'], ['optGo', 'goCard', 'c'], ['optSound', 'sound', 'c'], ['optConfetti', 'confetti', 'c'], ['optTex', 'texture', 'v'], ['optChat', 'chat', 'v'], ['optUi', 'ui', 'v'], ['optClk', 'focusClocks', 'c'],
  ['optDim', 'focusDim', 'c'], ['optDrawer', 'drawer', 'c'], ['optCoords', 'coords', 'c'], ['optHints', 'hints', 'c'],
  ['optPack', 'soundPack', 'v'], ['optFxBurst', 'fxBurst', 'c'], ['optFxCheck', 'fxCheckFx', 'c'], ['optFxMate', 'fxMate', 'v'], ['optPieceTint', 'pieceTint', 'c'], ['optPieceGrad', 'pieceGrad', 'c'], ['optPieceDir', 'pieceDir', 'v'], ['optBGrad', 'boardGrad', 'v'], ['optBDir', 'boardDir', 'v'], ['optPage', 'pageOwn', 'c'], ['optFxGlow', 'fxGlow', 'c'], ['optFxAura', 'fxAura', 'c'], ['optFxHover', 'fxHover', 'c'], ['optFxDrop', 'fxDrop', 'c'], ['optFxOutline', 'fxOutline', 'c'], ['optFont', 'font', 'v'], ['optBold', 'fontBold', 'c'], ['optItal', 'fontItal', 'c']];
const HL_INPUTS = [['cHlLast', 'hlLast'], ['cHlSel', 'hlSel'], ['cHlCheck', 'hlCheck'], ['cHlPre', 'hlPre'], ['cFxMine', 'fxMine'], ['cFxOpp', 'fxOpp'], ['cHintCol', 'hintCol'], ['cFxHint', 'fxHint'], ['cFxCap', 'fxCap'], ['cFxAura', 'fxAuraCol'], ['cFxHoverOk', 'fxHoverOk'], ['cFxHoverNo', 'fxHoverNo'], ['cFxDropCol', 'fxDropCol'], ['cFxDropCap', 'fxDropCap'], ['cFxBurstCol', 'fxBurstCol'], ['cFxKing', 'fxKing']];
for (const [id, key, t] of BIND){
  const el = $(id);
  el.onchange = () => { S[key] = t === 'c' ? el.checked : el.value; applySettings(); };
}
for (const [id, key] of HL_INPUTS) $(id).addEventListener('input', e => { Object.assign(S, lookKeys(), {hlTheme:false, [key]:e.target.value}); applySettings(); });
const COLOR_INPUTS = [['cPieceW', 'pieceW'], ['cPieceWL', 'pieceWL'], ['cPieceB', 'pieceB'], ['cPieceBL', 'pieceBL'], ['cAccent', 'accentHex']];
for (const [id, key] of COLOR_INPUTS) $(id).addEventListener('input', e => { S[key] = e.target.value; if (key === 'accentHex') S.accent = 'custom'; else S.pieceTint = true; applySettings(); });
// gradients and page colors: switching one on starts from the look of the moment, unless colors were picked before
const SECOND_INPUTS = [['cLight2', 'light2'], ['cDark2', 'dark2'], ['cPieceW2', 'pieceW2'], ['cPieceB2', 'pieceB2'], ['cPage', 'pageCol'], ['cPanel', 'panelCol']];
for (const [id, key] of SECOND_INPUTS) $(id).addEventListener('input', e => { S[key] = e.target.value; applySettings(); });
const unpicked = (...keys) => keys.every(k => S[k] === DEFAULTS[k]);
$('optBGrad').onchange = e => {
  S.boardGrad = e.target.value;
  if (S.boardGrad !== 'off'){
    [S.light, S.dark] = themeColors(); S.board = 'custom';
    if (unpicked('light2', 'dark2')) [S.light2, S.dark2] = [S.light, S.dark].map(c => fadeTo(c, themeNow().accent));
  }
  applySettings();
};
$('optPieceGrad').onchange = e => {
  S.pieceGrad = e.target.checked;
  if (S.pieceGrad && unpicked('pieceW2', 'pieceB2')) [S.pieceW2, S.pieceB2] = [S.pieceW, S.pieceB].map(c => fadeTo(c, themeNow().accent));
  applySettings();
};
$('optPage').onchange = e => {
  if (e.target.checked && unpicked('pageCol', 'panelCol')){ const c = themeNow().colors; S.pageCol = c.bg; S.panelCol = c.panel; }
  S.pageOwn = e.target.checked; applySettings();
};
function inkCheck(){   // says so when the text is hard to read on the page or the panels
  const c = themeNow().colors, ink = HEX.test(S.textCol) ? S.textCol : c.ink, bad = [['the page', c.bg], ['the panels', c.panel]].filter(x => contrastOf(hexRgb(ink), hexRgb(x[1])) < 4.5).map(x => x[0]);
  $('inkWarn').hidden = !bad.length;
  if (bad.length) $('inkWarnT').textContent = 'Text is hard to read on ' + bad.join(' and ') + '.';
}
$('inkFix').onclick = () => {   // the page color stays. The text color goes first, and the panels move closer to the page only when that is not enough
  const old = {textCol:S.textCol, panelCol:S.panelCol}; S.textCol = '';
  const c = themeNow().colors;
  if (S.pageOwn && Math.min(contrastOf(hexRgb(c.ink), hexRgb(c.bg)), contrastOf(hexRgb(c.ink), hexRgb(c.panel))) < 4.5) S.panelCol = mixHex(S.pageCol, inkFor(S.pageCol) === '#17191d' ? '#ffffff' : '#000000', .25);
  applySettings();
  toast('Readable again.', {ms:8000, actions:[{label:'Undo', fn:() => { Object.assign(S, old); applySettings(); }}]});
};
$('cText').addEventListener('input', e => { S.textCol = e.target.value; applySettings(); });
$('textReset').onclick = () => { S.textCol = ''; applySettings(); toast('Text color reset.'); };
$('optFs').addEventListener('input', e => { S.fontSize = +e.target.value; applySettings(); });
$('optLh').addEventListener('input', e => { S.lineH = +e.target.value; applySettings(); });
$('optLs').addEventListener('input', e => { S.letterSp = +e.target.value; applySettings(); });
$('textResetAll').onclick = () => { for (const k of ['textCol', 'font', 'fontSize', 'fontBold', 'fontItal', 'lineH', 'letterSp']) S[k] = DEFAULTS[k]; applySettings(); toast('Text settings reset.'); };
// font picker: every choice is drawn in its own font so you can see it before picking
(() => {
  const sel = $('optFont'), btn = $('fontBtn'), list = $('fontList'), cur = $('fontBtnName');
  const SAMPLE = 'Your move. 1. e4 e5 2. Nf3';
  const stack = k => FONTS[k].f || FONTS[k].p;
  FONT_GROUPS.forEach((g, gi) => {
    const keys = Object.keys(FONTS).filter(k => FONTS[k].grp === gi);
    if (!keys.length) return;
    const h = document.createElement('div'); h.className = 'fpGroup'; h.textContent = g; list.appendChild(h);
    for (const k of keys){
      const o = document.createElement('option'); o.value = k; o.textContent = FONTS[k].n; sel.appendChild(o);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'fontOpt'; b.dataset.k = k; b.setAttribute('role', 'option');
      const n = document.createElement('b'), t = document.createElement('i');
      n.textContent = FONTS[k].n; t.textContent = SAMPLE; n.style.fontFamily = t.style.fontFamily = stack(k);
      b.append(n, t);
      b.onclick = () => { sel.value = k; sel.dispatchEvent(new Event('change', {bubbles:true})); close(); };
      list.appendChild(b);
    }
  });
  function close(){ list.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
  btn.onclick = () => {
    if (list.hidden){ loadWebFonts(Object.keys(FONTS)); list.hidden = false; btn.setAttribute('aria-expanded', 'true'); const on = list.querySelector('.on'); if (on) on.scrollIntoView({block:'nearest'}); }
    else close();
  };
  window.syncFontPick = () => {
    const k = FONTS[S.font] ? S.font : 'theme';
    sel.value = k; cur.textContent = FONTS[k].n + (k === 'theme' ? ' (' + (FONTS[themeNow().font] || FONTS.default).n + ')' : ''); cur.style.fontFamily = stack(k);
    for (const b of list.querySelectorAll('.fontOpt')){ const on = b.dataset.k === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); }
  };
  syncFontPick();
})();
function lookOwn(){   // the parts of the look the player picked themselves
  const own = [];
  if (S.board !== 'theme') own.push('board');
  if (S.texture !== 'theme') own.push('board texture');
  if (S.pieces !== 'theme') own.push('pieces');
  if (S.pieceTint) own.push('piece colors');
  if (S.font !== 'theme') own.push('font');
  if (S.accent !== 'theme') own.push('accent color');
  if (S.textCol) own.push('text color');
  if (S.pageOwn) own.push('page colors');
  if (!S.hlTheme) own.push('highlight colors');
  if (window.blBackground && blBackground.get() !== 'theme') own.push('background');
  return own;
}
$('themeAll').onclick = () => {   // let the theme decide everything again
  const old = JSON.parse(JSON.stringify(S)), fx = window.blBackground ? blBackground.get() : '';
  Object.assign(S, {board:'theme', boardGrad:'off', texture:'theme', pieces:'theme', pieceTint:false, pageOwn:false, font:'theme', accent:'theme', textCol:'', hlTheme:true, myTheme:''});
  if (fx) blBackground.set('theme');
  applySettings();
  toast('Everything is ' + themeNow().name + ' now.', {ms:8000, actions:[{label:'Undo', fn:() => { Object.assign(S, old); if (fx) blBackground.set(fx); applySettings(); }}]});
};
$('pieceReset').onclick = () => { S.pieceTint = false; for (const k of ['pieceW', 'pieceWL', 'pieceB', 'pieceBL', 'pieceGrad', 'pieceW2', 'pieceB2', 'pieceDir']) S[k] = DEFAULTS[k]; applySettings(); toast('Piece colors reset.'); };
$('optSize').addEventListener('input', e => { S.boardSize = +e.target.value; applySettings(); });
$('hlReset').onclick = () => { for (const [, key] of HL_INPUTS) S[key] = DEFAULTS[key]; S.hlTheme = true; applySettings(); toast('Highlight colors follow the theme again.'); };
$('setReset').onclick = () => confirmDialog({title:'Reset all settings?', text:'Board colors, pieces, layout and gameplay options go back to their defaults.', ok:'Reset', danger:true})
  .then(ok => { if (ok){ Object.assign(S, DEFAULTS); applySettings(); toast('Settings reset.'); } });
loadSettings();

