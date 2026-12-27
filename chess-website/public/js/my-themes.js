// Your own themes: save the whole look under a name, switch with one click, and send one to a friend as a code.
// They sit under the site's themes in Settings. Synced with the account: chessfile.themes, a list of
// {id, name, t (when it was last saved), look (the settings in LOOK), bg (the background)}. S.myTheme is the id of the one in use.
// The background is kept per device, so BG_KEY notes which saved theme it was set for: another device then follows along.
(() => {
  'use strict';
  const KEY = 'chessfile.themes', BG_KEY = 'blunderland.mythemebg', MOST = 30, NAME = 24, { dialog, el, button } = window.blTools;
  const PIECE_COLS = ['pieceW', 'pieceWL', 'pieceB', 'pieceBL'];
  const B_GRAD = ['boardGrad', 'light2', 'dark2', 'boardDir'], P_GRAD = ['pieceW2', 'pieceB2', 'pieceDir'], PAGE = ['pageCol', 'panelCol'], dir = x => ['down', 'side', 'diag', 'round'].includes(x);
  const LOOK = ['theme', 'board', 'light', 'dark', 'texture', 'texInt', 'pieces', 'pieceTint', ...PIECE_COLS, 'accent', 'accentHex', 'font', 'fontBold', 'fontItal', 'textCol', 'hlTheme', ...HL_KEYS, ...B_GRAD, 'pieceGrad', ...P_GRAD, 'pageOwn', ...PAGE];
  const BG = { type: 'theme', amount: 40, speed: 35, size: 40, glow: 60, dim: 45, blur: 0 }, FX = [...document.querySelectorAll('#blBgSet [data-k=type] option')].map(o => o.value);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // ----- what a look is -----
  // Only known and allowed values, always in the same order. What has no effect goes back to normal, so two looks that look the same are the same.
  function cleanLook(v) {
    v = v && typeof v === 'object' ? v : {};
    const o = {}, ok = {
      theme: x => typeof x === 'string' && Object.hasOwn(THEMES, x), board: x => x === 'theme' || x === 'custom' || BOARD_THEMES.some(t => t[0] === x),
      texture: x => x === 'theme' || TEXTURES.some(t => t[0] === x), texInt: x => Number.isFinite(x) && x >= 10 && x <= 100, pieces: x => typeof x === 'string' && (x === 'theme' || PIECE_CHOICES.some(c => c[0] === x) || isRemotePiece(x) || PIECE_ID.test(x)),
      accent: x => x === 'theme' || x === 'custom' || typeof x === 'string' && Object.hasOwn(ACCENTS, x), font: x => typeof x === 'string' && Object.hasOwn(FONTS, x), textCol: x => x === '' || HEX.test(x),
      boardGrad: x => ['off', 'square', 'board'].includes(x), boardDir: dir, pieceDir: dir
    };
    for (const k of LOOK) o[k] = (ok[k] ? ok[k](v[k]) : typeof DEFAULTS[k] === 'boolean' ? typeof v[k] === 'boolean' : typeof v[k] === 'string' && HEX.test(v[k])) ? v[k] : DEFAULTS[k];
    const normal = keys => { for (const k of keys) o[k] = DEFAULTS[k]; };
    if (!(o.board === 'custom' || o.board === 'theme' && o.theme === 'match')) normal(['light', 'dark']);
    if (o.accent !== 'custom') normal(['accentHex']);
    if (o.board !== 'custom' || o.boardGrad === 'off') normal(B_GRAD);
    if (!o.pieceTint) normal([...PIECE_COLS, 'pieceGrad']);
    if (!o.pieceGrad) normal(P_GRAD);
    if (!o.pageOwn) normal(PAGE);
    if (o.hlTheme) normal(HL_KEYS.filter(k => k !== 'hintCol'));   // the hint color does not follow the theme
    if (o.texture === 'none') normal(['texInt']);
    return o;
  }
  function cleanBg(v) {
    const o = { ...BG }; if (!v || typeof v !== 'object') return o;
    if (FX.includes(v.type)) o.type = v.type;
    if (o.type === 'none') return o;
    for (const k of o.type === 'custom' ? ['dim', 'blur'] : ['amount', 'speed', 'size', 'glow']) if (Number.isFinite(v[k])) o[k] = Math.min(100, Math.max(0, v[k]));
    return o;
  }
  const cleanName = n => String(n == null ? '' : n).replace(/\s+/g, ' ').trim().slice(0, NAME);
  const now = () => ({ look: cleanLook(S), bg: cleanBg(blBackground.all()) });
  const all = () => { const a = lsGet(KEY, []); return Array.isArray(a) ? a.filter(x => x && typeof x.id === 'string').map(x => ({ id: x.id, name: cleanName(x.name) || 'Nameless', t: +x.t || 0, look: cleanLook(x.look), bg: cleanBg(x.bg) })) : []; };
  const current = () => S.myTheme ? all().find(x => x.id === S.myTheme) || null : null;
  const matches = (x, n = now()) => same(x.look, n.look) && same(x.bg, n.bg);
  function put(list) { if (lsSet(KEY, list)) return true; toast('Could not save: this browser is out of space.'); return false; }
  const mark = x => { try { x ? localStorage.setItem(BG_KEY, x.id + ':' + x.t) : localStorage.removeItem(BG_KEY); } catch (e) {} };

  // ----- switching -----
  function wear(x) {   // x: a saved theme, or a look without an id
    Object.assign(S, x.look, { myTheme: x.id || '' }); blBackground.put(x.bg); mark(x.id ? x : null); applySettings();
  }
  const unsaved = () => { const c = current(); return c ? !matches(c) : lookOwn().length > 0; };
  let note = null;   // the last switch's message: the next one takes its place
  function change(x, words, after) {   // with a way back when something that was not saved would be gone
    const before = { ...now(), id: S.myTheme, t: current()?.t }, lost = unsaved();
    wear(x); note?.close();
    note = lost || after ? toast(words + (lost ? ' Your last look was not saved.' : ''), { ms: 9000, actions: [{ label: 'Undo', fn: () => { after?.(); wear(before); } }] }) : toast(words);
  }
  function pick(id) {
    const x = all().find(y => y.id === id); if (!x || S.myTheme === id && matches(x)) return;
    change(x, x.name + ' is on.' + (x.bg.type === 'custom' && !hasPicture() ? ' Its background picture is on another device.' : ''));
  }
  const hasPicture = () => { try { return !!localStorage.getItem('blunderland.bgimg'); } catch (e) { return false; } };
  // One of the site's themes was picked while a saved one is on: nothing can be lost, so the site's theme takes over completely
  function site(id) {
    const c = current(); if (!c || !matches(c)) return false;
    wear({ look: cleanLook({ theme: id }), bg: { ...BG } }); return true;
  }

  // ----- saving -----
  const full = list => { if (list.length < MOST) return false; toast(MOST + ' themes is the limit. Delete one you have outgrown.', { ms: 5000 }); return true; };
  const freeName = (want, list) => { let n = want; for (let i = 2; list.some(x => x.name === n); i++) n = want.slice(0, NAME - 3) + ' ' + i; return n; };
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const dlg = dialog('mtDlg', 'Save this look');
  function form(title, value, okText, done, ...extra) {
    const f = el('form'), l = el('label', 'rtField', 'Name'), i = el('input'), row = el('div', 'dlgBtns'), ok = button(okText, null, 'primary');
    i.maxLength = NAME; i.value = value; i.autocomplete = 'off'; ok.type = 'submit'; l.append(i); row.append(ok, ...extra); f.append(l, row);
    f.onsubmit = e => { e.preventDefault(); const n = cleanName(i.value); if (!n) return i.focus(); if (done(n) !== false) dlg.shut(); };
    dlg.title.textContent = title; dlg.root.firstChild.setAttribute('aria-label', title); dlg.body.replaceChildren(f); dlg.open(); i.focus(); i.select();
    return f;
  }
  function saveNew() {
    const list = all(); if (full(list)) return;
    const f = form('Save this look', freeName('My ' + THEMES[S.theme].name, list), 'Save', name => {
      const x = { id: newId(), name, t: Date.now(), ...now() }, l = all();
      if (!put([...l, x])) return false;
      S.myTheme = x.id; mark(x); applySettings(); toast(name + ' is saved.');
    });
    f.prepend(el('p', 'rtSay', 'Colors, board, pieces, font and background, all under one name.'));
  }
  function saveOver() {
    const c = current(); if (!c) return;
    const x = { ...c, t: Date.now(), ...now() };
    if (!put(all().map(y => y.id === c.id ? x : y))) return;
    mark(x); draw(); toast(c.name + ' is up to date.', { ms: 6000, actions: [{ label: 'Undo', fn: () => { put(all().map(y => y.id === c.id ? c : y)); if (S.myTheme === c.id) mark(c); draw(); } }] });
  }
  function edit(id) {
    const x = all().find(y => y.id === id); if (!x) return;
    form('Edit theme', x.name, 'Done', name => { if (name !== x.name && !put(all().map(y => y.id === id ? { ...y, name } : y))) return false; draw(); },
      button('Copy code', () => share(x)),
      button('Delete', () => {
        const list = all(), at = list.findIndex(y => y.id === id), on = S.myTheme === id; if (at < 0 || !put(list.filter(y => y.id !== id))) return;
        if (on) { S.myTheme = ''; mark(null); saveSettings(); }
        dlg.shut(); draw(); $('mtNew').focus({ preventScroll: true });
        toast(x.name + ' is deleted.' + (on ? ' You are still wearing it.' : ''), { ms: 9000, actions: [{ label: 'Undo', fn: () => { const l = all(); l.splice(at, 0, x); if (!put(l)) return; if (on && !S.myTheme) { S.myTheme = id; mark(x); saveSettings(); } draw(); } }] });
      }, 'danger'));
  }

  // ----- codes -----
  const PRE = 'BLT1.';
  async function share(x) {
    const l = {}, b = {}, picture = x.bg.type === 'custom', bg = picture ? BG : x.bg;   // the picture itself stays on this device
    for (const k of LOOK) if (k === 'theme' || x.look[k] !== DEFAULTS[k]) l[k] = x.look[k];
    if (blDrawn.is(l.pieces)) l.pieces = blDrawn.get(l.pieces)?.base || 'theme';   // drawings are only for the one who drew them
    for (const k in BG) if (bg[k] !== BG[k]) b[k] = bg[k];
    const text = PRE + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ n: x.name, l, b })))).replace(/=+$/, '');
    const also = picture ? ' Your background picture is not in it.' : '';
    try { await navigator.clipboard.writeText(text); toast('Code copied. Your friend pastes it in Settings, under their own themes.' + also, { ms: 5000 }); }
    catch (e) { dlg.shut(); code.value = text; code.focus(); code.select(); toast('The code is in the box. Copy it from there.' + also, { ms: 5000 }); }
  }
  function add() {
    const text = code.value.replace(/\s+/g, ''); let v = null;
    if (/^BL1\./.test(text)) return toast('That is a settings code. It goes under Account, in Share your setup.', { ms: 5000 });
    if (text.startsWith(PRE)) try { v = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.slice(PRE.length)), c => c.charCodeAt(0)))); } catch (e) {}
    if (!v || typeof v !== 'object' || !v.l) return toast('That is not a theme code. Nice try, though.');
    const look = cleanLook(v.l), bg = cleanBg(v.b), list = all(), have = list.find(x => matches(x, { look, bg }));
    if (have) { code.value = ''; S.myTheme === have.id && matches(have) ? toast('You already have that one. You are wearing it.') : pick(have.id); return; }
    if (full(list)) return;
    const x = { id: newId(), name: freeName(cleanName(v.n) || 'Mystery theme', list), t: Date.now(), look, bg };
    if (!put([...list, x])) return;
    code.value = ''; change(x, x.name + ' is yours now, and it is on.', () => put(all().filter(y => y.id !== x.id)));
  }

  // ----- in Settings, under the site's themes -----
  const block = el('div', 'sBlock'), cards = el('div', 'thGrid'), bar = el('div', 'sRow'), said = el('div', 'sTxt'), acts = el('div', 'sCtl mtActs'), row = el('div', 'sRow'), txt = el('div', 'sTxt'), ctl = el('div', 'sCtl moShare'), code = el('input');
  block.dataset.find = 'theme custom save switch own your themes'; cards.id = 'myThemes'; cards.setAttribute('role', 'group'); cards.setAttribute('aria-label', 'Your themes');
  block.append(el('b', 'mtHead', 'Your themes'), cards); bar.id = 'mtBar'; bar.append(said, acts);
  acts.append(button('Go back', () => { const c = current(); if (c) change(c, c.name + ' is back to how you saved it.'); }), button('Save as new', saveNew), button('Save changes', saveOver, 'primary'));
  txt.append(el('b', '', 'Got a theme code?'), el('small', '', 'To share one of yours, press Edit on it and copy its code.'));
  code.type = 'text'; code.id = 'mtCode'; code.placeholder = 'Paste a code'; code.setAttribute('aria-label', 'Theme code'); code.autocomplete = 'off'; code.spellcheck = false;
  code.onkeydown = e => { if (e.key === 'Enter') add(); };
  ctl.append(code, button('Add theme', add)); row.append(txt, ctl);
  $('themeCards').closest('.sBlock').after(block, bar, row);

  function preview(x) {   // the card's colors, worked out the way themeColors and applyAccent do for the look in use
    const l = x.look, named = BOARD_THEMES.find(t => t[0] === l.board), board = named ? [named[2], named[3]] : l.board === 'theme' && l.theme !== 'match' ? THEMES[l.theme].board : [l.light, l.dark];
    const site = themeOf(l.theme, ...board), t = l.pageOwn ? ownPage(site, l.pageCol, l.panelCol) : site;
    return { ...t, board, accent: l.accent === 'custom' ? l.accentHex : ACCENTS[l.accent] ? ACCENTS[l.accent][1] : t.accent, colors: l.textCol ? { ...t.colors, ink: l.textCol } : t.colors };
  }
  let shown = '';
  function draw() {
    const list = all(), c = list.find(x => x.id === S.myTheme), off = c && !matches(c), key = JSON.stringify([list, S.myTheme]);
    bar.hidden = !off;
    if (off) said.replaceChildren(el('b', '', 'You changed ' + c.name), el('small', '', 'Not saved yet.'));
    if (key !== shown) {
      const had = cards.contains(document.activeElement) && document.activeElement.dataset.id;
      shown = key;
      cards.replaceChildren(...list.map(x => {
        const w = el('div', 'mtCard'), b = themeCard(x.id, x.name, 'From ' + THEMES[x.look.theme].name, preview(x), x.id === S.myTheme), e = button('Edit', () => edit(x.id), 'mtEdit');
        if (x.look.boardGrad !== 'off') { const m = b.querySelector('.thB'), l = x.look; m.classList.add('grad'); m.style.cssText = '--g1:' + gradOf(l.boardDir, l.light, l.light2) + ';--g2:' + gradOf(l.boardDir, l.dark, l.dark2) + ';--gt:' + (l.boardGrad === 'board' ? '100%' : '25%'); }
        b.onclick = () => pick(x.id); e.setAttribute('aria-label', 'Edit ' + x.name); w.append(b, e); return w;
      }));
      const n = button('', saveNew, 'mtNew'); n.id = 'mtNew'; n.append(el('i', '', '+'), el('b', '', 'Save this look'), el('small', '', list.length ? 'As it is right now.' : 'Change anything you like, then keep it.')); n.firstChild.setAttribute('aria-hidden', 'true'); cards.append(n);
      if (had) cards.querySelector('[data-id="' + had + '"]')?.focus({ preventScroll: true });
    }
  }
  const render = renderSettings; renderSettings = function () { render(); draw(); };
  $('setBgHost').addEventListener('input', () => setTimeout(renderSettings), true);   // the background saves itself, outside of S

  window.blMyThemes = { site, on: () => { const c = current(); return !!c && matches(c); } };

  // the theme was picked or changed on another device: its background comes along
  let noted = ''; try { noted = localStorage.getItem(BG_KEY) || ''; } catch (e) {}
  const c = current(), old = !S.myTheme && noted && all().find(x => noted === x.id + ':' + x.t);
  if (c && noted !== c.id + ':' + c.t) { if (same(c.look, cleanLook(S))) { blBackground.put(c.bg); mark(c); } }
  else if (old) { if (same(cleanBg(blBackground.all()), old.bg)) blBackground.put(BG); mark(null); }
  renderSettings();
})();
