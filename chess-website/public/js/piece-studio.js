// Draw your own pieces (#draw): on an empty square or on top of a normal piece. A lazy pack (js/lazy.js).
// What a drawing is and how it gets on the boards: js/drawn-pieces.js. Opened from Settings with window.blDrawOpen = a set's id, or 'new'.
(() => {
  'use strict';
  const { el, page, segment } = window.blPuzzlePage, D = blDrawn, html = document.documentElement;
  const button = (text, fn, cls) => { const b = el('button', cls || '', text); b.type = 'button'; b.onclick = fn; return b; };
  const NAME = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight', P: 'Pawn' }, SIDE = { w: 'White', b: 'Black' }, LAST = 'blunderland.draw';
  const PALETTE = ['#15181d', '#5d6675', '#b9c0ca', '#ffffff', '#6b4226', '#c98a4b', '#f3cfa2', '#f7a8c4', '#d3303c', '#f5822a', '#ffd23e', '#6cc24a', '#1f7a4d', '#4fc1e9', '#2f5fd0', '#8a4fd0'];
  const TOOLS = {   // name, hint, icon
    p: ['Pen', '', '<path d="M4 20l1-4L16.500 4.500l3 3L8 19z"/>'],
    l: ['Line', '', '<path d="M5 19L19 5"/>'],
    f: ['Fill', '', '<path d="M11 4l8 8-7 7a2 2 0 0 1-3 0l-5-5a2 2 0 0 1 0-3zM4.500 12.500H18M20.500 15s1.500 2.200 1.500 3.300a1.500 1.500 0 0 1-3 0c0-1.100 1.500-3.300 1.500-3.300z"/>'],
    s: ['Stickers', '', '<circle cx="12" cy="12" r="8.500"/><path d="M8 14q4 4 8 0M9 9.500v.1M15 9.500v.1"/>'],
    e: ['Eraser', '', '<path d="M8 20l-4.500-4.500a1.500 1.500 0 0 1 0-2L13 4l7 7-9 9zM8.500 8.500l7 7M11 20h9"/>'],
    c: ['Pick a color', '', '<path d="M13 6l5 5M4 20l1-4 8-8 3 3-8 8zM15 5l2-2a1.800 1.800 0 0 1 4 4l-2 2z"/>']
  };
  const P = page('pgDraw', 'Draw your pieces', 'Only you see them. No art teacher will be informed.', 'Done', 'play');
  const now = { tool: 'p', color: '#15181d', size: { p: 36, l: 36, e: 70, s: 340 }, sticker: 'eyes', reach: 40, turn: 0, mirror: false, dark: false };
  let set = null, key = 'wN', paper = null, redo = {}, turn = 0, stroke = null, dirty = false, cameFrom = false, late = 0, piece = null, showing = false, touched = false;
  // touched: something was drawn since the page opened. piece: while a sticker is being made, the set that waits. set is then a stand-in: {stk: the sticker, p: {wN: its steps}}

  // ----- the parts of the page -----
  const body = P.body, tools = el('div', 'psTools'), mid = el('div', 'psMid'), side = el('div', 'psSide'); body.classList.add('psGrid'); body.append(tools, mid, side);
  const kinds = el('div', 'psKinds'), opts = el('div', 'psOpts'); tools.append(kinds, opts);
  for (const t in TOOLS) {
    const b = button('', () => { now.tool = t; drawTools(); }); b.dataset.t = t;
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + TOOLS[t][2] + '</svg>'; b.append(el('span', '', TOOLS[t][0])); kinds.append(b);
  }
  const sizeRow = el('label', 'psRow'), sizeIn = el('input'); sizeIn.type = 'range'; sizeRow.append(el('span', '', 'Size'), sizeIn);
  sizeIn.oninput = () => { now.size[now.tool] = +sizeIn.value; ring.style.width = ring.style.height = now.size[now.tool] / 10 + '%'; };
  const slider = (name, min, max, put) => { const row = el('label', 'psRow'), i = el('input'); i.type = 'range'; i.min = min; i.max = max; i.oninput = () => put(+i.value); row.append(el('span', '', name), i); return [row, i]; };
  const [reachRow, reachIn] = slider('Fill spread', 6, 200, v => { now.reach = v; }), [turnRow, turnIn] = slider('Turn', -180, 180, v => { now.turn = Math.abs(v) < 6 ? 0 : v; }), reachSay = el('small', 'psSay', 'Low: only the color you click. High: similar colors too.');
  const colors = el('div', 'psColors'), own = el('input'); own.type = 'color'; own.setAttribute('aria-label', 'Any color'); own.title = 'Any color'; own.oninput = () => { now.color = own.value; if (now.tool === 'e' || now.tool === 's' || now.tool === 'c') now.tool = 'p'; drawTools(); };
  const COLOR_NAMES = ['Black', 'Gray', 'Light gray', 'White', 'Brown', 'Tan', 'Cream', 'Pink', 'Red', 'Orange', 'Yellow', 'Light green', 'Green', 'Light blue', 'Blue', 'Purple'];
  PALETTE.forEach((c, i) => { const b = button('', () => { now.color = c; if (now.tool === 'e' || now.tool === 's' || now.tool === 'c') now.tool = 'p'; drawTools(); }); b.dataset.c = c; b.style.background = c; b.setAttribute('aria-label', COLOR_NAMES[i]); b.title = COLOR_NAMES[i]; colors.append(b); }); colors.append(own);
  const stickers = el('div', 'psStickers');
  const yours = el('div', 'psYours'); stickers.append(yours);   // see drawMine
  const GROUPS = { Eyes: ['eyes', 'angry', 'sleepy', 'dead', 'love', 'cyclops', 'shades', 'nerd', 'monocle', 'patch', 'tears'], Faces: ['smile', 'fangs', 'tongue', 'tache', 'beard', 'clown', 'blush', 'scar', 'plaster'],
    Hats: ['crown', 'party', 'tophat', 'cowboy', 'wizard', 'chef', 'horns', 'halo', 'cat', 'bunny', 'phones', 'arrow', 'fire'], Extras: ['logo', 'marks', 'bow', 'knife', 'sword', 'wings', 'heart', 'star', 'bolt', 'flower', 'skull', 'grave', 'ghost'] };
  for (const [g, list] of Object.entries(GROUPS)) for (const n of list) {
    if (n === list[0]) stickers.append(el('small', '', g));
    const b = button('', () => { now.sticker = n; drawTools(); }), c = el('canvas'); c.width = c.height = 88; const x = c.getContext('2d'); x.scale(.8, .8); D.sticker(x, n, 55, 55, 100); b.dataset.s = n; b.append(c); b.title = D.STICKERS[n][0]; b.setAttribute('aria-label', D.STICKERS[n][0]); stickers.append(b);
  }
  const mineRow = el('div', 'psActs'), editS = button('Edit', () => openSticker(D.stickers.of(now.sticker))), delS = button('Delete', dropSticker); editS.setAttribute('aria-label', 'Edit this sticker'); delS.setAttribute('aria-label', 'Delete this sticker'); mineRow.append(editS, delS);
  const mirror = el('label', 'psRow psCheck'), mirrorIn = el('input'); mirrorIn.type = 'checkbox'; mirrorIn.onchange = () => { now.mirror = mirrorIn.checked; mid.classList.toggle('mirror', now.mirror); }; mirror.append(mirrorIn, el('span', '', 'Mirror left and right'));
  opts.append(sizeRow, turnRow, reachRow, reachSay, colors, stickers, mineRow, mirror);

  const sq = el('div', 'psSquare'), guide = el('div', 'psGuide'), cv = el('canvas'), ring = el('i', 'psRing'), wait = el('p', 'psWait', 'Loading\u2026'), view = cv.getContext('2d');
  cv.width = cv.height = D.SIZE; cv.setAttribute('role', 'img'); sq.append(guide, cv, ring, wait);
  const undoB = button('Undo', undo), redoB = button('Redo', again), clearB = button('Start over', clear), squareB = button('Dark square', () => { now.dark = !now.dark; look(); }), acts = el('div', 'psActs'); acts.append(undoB, redoB, clearB, squareB); mid.append(sq, acts);

  const pieces = el('div', 'psPieces'), colorsBox = el('div', 'psBox'), startBox = el('div', 'psBox'), strip = el('div', 'psStrip'), more = el('div', 'psMore'), nameIn = el('input'), baseSel = el('select');
  const nameRow = el('label', 'psField'), baseRow = el('label', 'psField'); nameIn.maxLength = 24; nameIn.autocomplete = 'off'; nameRow.append(el('span', '', 'Name'), nameIn); baseRow.append(el('span', '', 'Normal pieces'), baseSel);
  const wear = button('', () => { if (S.pieces === set.id) return; S.pieces = set.id; applySettings(); drawSide(); toast('You are playing with ' + set.name + ' now.'); }, 'primary'), copyB = button('Copy from white', copyWhite), funB = button('Surprise me', surprise), delB = button('Delete this set', remove), partsB = button('Change the parts', () => { sent(); window.blBuildOpen = set.id; window.blGo('build'); });
  strip.setAttribute('aria-hidden', 'true'); more.append(funB, copyB, partsB, delB);
  const picBox = el('div', 'psBox'), picB = button('Use a picture', () => fileIn.click()), cutB = button('Cut out the background', cutOut), fileIn = el('input'), picActs = el('div', 'psMore'); fileIn.type = 'file'; fileIn.accept = 'image/*'; fileIn.hidden = true; fileIn.onchange = () => { const f = fileIn.files[0]; fileIn.value = ''; if (f) usePicture(f); };
  picActs.append(picB, cutB, fileIn); picBox.append(picActs, el('small', '', 'Draw it yourself, or start from a picture and draw on top. You can also drop or paste one. Only you see it.'));
  side.append(picBox, pieces, colorsBox, startBox, baseRow, strip, nameRow, more);
  { const h = el('div', 'psHead'), d = P.head.querySelector('.pgBack'); d.before(h); h.append(wear, d); }

  // ----- drawing them -----
  const usesColor = t => 'plfc'.includes(t);
  function drawTools() {
    for (const b of kinds.children) b.setAttribute('aria-pressed', b.dataset.t === now.tool);
    const sized = now.tool in now.size; sizeRow.hidden = !sized; reachRow.hidden = reachSay.hidden = now.tool !== 'f'; reachIn.value = now.reach; turnRow.hidden = now.tool !== 's'; turnIn.value = now.turn; mineRow.hidden = now.tool !== 's' || !!piece || !D.stickers.of(now.sticker); yours.hidden = !!piece; colors.hidden = !usesColor(now.tool) && now.tool !== 'e'; stickers.hidden = now.tool !== 's'; mirror.hidden = now.tool === 'c';
    if (sized) { [sizeIn.min, sizeIn.max] = now.tool === 's' ? [100, 900] : [8, 220]; sizeIn.value = now.size[now.tool]; ring.style.width = ring.style.height = now.size[now.tool] / 10 + '%'; }
    for (const b of colors.children) if (b.dataset.c) b.setAttribute('aria-pressed', usesColor(now.tool) && b.dataset.c === now.color); own.value = now.color; own.classList.toggle('on', usesColor(now.tool) && !PALETTE.includes(now.color));
    for (const b of stickers.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.s === now.sticker);
    sq.dataset.tool = now.tool;
  }
  function drawMine() {
    const add = button('+', () => openSticker()); add.className = 'psAdd'; add.title = 'Make your own sticker'; add.setAttribute('aria-label', 'Make your own sticker');
    D.ready(D.stickers.all().flatMap(s => s.o)).then(() => { for (const b of yours.querySelectorAll('[data-s]')) { const x = b.firstChild.getContext('2d'); x.clearRect(0, 0, 88, 88); D.sticker(x, b.dataset.s, 44, 44, 80); } });
    yours.replaceChildren(el('small', '', 'Yours'), ...D.stickers.all().map(s => {
      const n = D.stickers.title(s), b = button('', () => { now.sticker = n; drawTools(); }), c = el('canvas'); c.width = c.height = 88; b.dataset.s = n; b.append(c); b.title = s.name; b.setAttribute('aria-label', s.name + ', made by you'); return b;
    }), add);
  }
  const cur = () => set.p[key], ops = () => cur()?.o || [];
  function look() {   // what is around the drawing
    sq.classList.toggle('dark', now.dark); squareB.textContent = now.dark ? 'Light square' : 'Dark square';
    guide.style.backgroundImage = D.plan(set, key).blank && !piece ? D.plain(set, key) : 'none'; const n = ops().length;
    undoB.disabled = !n; redoB.disabled = !redo[key]?.length; cutB.disabled = !ops().some(o => o[0] === 'i'); clearB.disabled = !n;
    cv.setAttribute('aria-label', piece ? set.name + ', your sticker' : SIDE[key[0]] + ' ' + NAME[key[1]].toLowerCase() + ', your drawing');
  }
  function drawSide() {
    for (const e of [pieces, colorsBox, startBox, baseRow, strip, more, wear]) e.hidden = !!piece; picBox.hidden = !piece; if (!piece) { baseRow.hidden = partsB.hidden = !!set.m; partsB.hidden = !set.m; }
    P.head.querySelector('h2').textContent = piece ? 'Make a sticker' : 'Draw your pieces'; P.head.querySelector('p').textContent = piece ? 'Then stick it on as many pieces as you like.' : 'Only you see them. No art teacher will be informed.'; P.head.querySelector('.pgBack').textContent = piece ? 'Save sticker' : 'Done';
    if (piece) { if (document.activeElement !== nameIn) nameIn.value = set.name; return; }
    pieces.replaceChildren(...(set.two ? D.KEYS.filter(k => k[0] === 'w').concat(D.KEYS.filter(k => k[0] === 'b')) : D.KEYS.filter(k => k[0] === 'w')).map(k => {
      const b = button('', () => pick(k)), l = set.two ? [k] : [k, 'b' + k[1]]; b.setAttribute('aria-pressed', k === key); b.setAttribute('aria-label', (set.two ? SIDE[k[0]] + ' ' : '') + NAME[k[1]].toLowerCase() + (D.drawn(set, k) ? ', drawn' : '')); b.title = NAME[k[1]];
      b.append(...l.map(x => pieceEl(x[0] === 'w' ? x[1] : x[1].toLowerCase(), set.id))); b.classList.toggle('done', D.drawn(set, k)); return b;
    })); pieces.classList.toggle('two', !!set.two);
    colorsBox.replaceChildren(segment('Colors', [[false, 'Draw once'], [true, 'Draw both colors']], !!set.two, two), el('small', '', set.two ? 'White and black are drawn apart.' : 'Black copies white, with the colors swapped.'));
    startBox.replaceChildren(segment('Start from', [[false, 'On the piece'], [true, 'Empty square']], D.plan(set, key).blank, blank));
    if (!baseSel.options.length || !baseSel.dataset.n || +baseSel.dataset.n !== PIECE_CHOICES.length) { baseSel.replaceChildren(...PIECE_CHOICES.filter(c => c[0] !== 'glyph').map(c => new Option(c[1], c[0]))); baseSel.dataset.n = PIECE_CHOICES.length; }
    if (![...baseSel.options].some(o => o.value === set.base)) baseSel.add(new Option(set.base, set.base)); baseSel.value = set.base;
    strip.replaceChildren(...'rnbqkbnrppppppppPPPPPPPPRNBQKBNR'.split('').map((p, i) => { const s = el('span', (i >> 3) + i & 1 ? 'dk' : 'lt'); s.append(pieceEl(p, set.id)); return s; }));
    if (document.activeElement !== nameIn) nameIn.value = set.name;
    const on = S.pieces === set.id, any = D.count(set) > 0; wear.textContent = on ? 'You are using these' : 'Use these pieces'; wear.disabled = on || !any; copyB.hidden = !(set.two && key[0] === 'b'); copyB.disabled = !D.drawn(set, 'w' + key[1]); delB.hidden = D.draft === set;
  }
  function paint(op) {   // op: the step that is being made right now
    view.setTransform(1, 0, 0, 1, 0, 0); view.clearRect(0, 0, D.SIZE, D.SIZE); if (!paper) return; view.drawImage(paper.x.canvas, 0, 0);
    if (op) { view.setTransform(D.SIZE / 1000, 0, 0, D.SIZE / 1000, 0, 0); D.step(view, op); }
  }
  async function pick(k) {
    key = k; paper = null; stroke = null; const my = ++turn; paint(); look(); drawSide(); wait.textContent = ''; setTimeout(() => { if (my === turn && !paper) wait.textContent = 'Loading\u2026'; }, 300);
    try { const p = await D.painter(set, k); if (my !== turn) return; const P2 = D.plan(set, k); p.again(P2.o, P2.k); paper = p; wait.textContent = ''; paint(); }
    catch (e) { if (my === turn) wait.textContent = 'This piece did not load. Check your connection.'; }
  }

  // ----- changing a drawing -----
  const stamp = p => { p.v = Math.max(Date.now(), (p.v || 0) + 1); };
  function store() {   // false: no room
    if (piece) { return JSON.stringify(set.p.wN.o).length < 6e4; }   // kept by keepSticker
    if (D.count(set) || D.draft !== set) { if (!D.save(set, true)) return false; dirty = touched = true; try { localStorage.setItem(LAST, set.id); } catch (e) {} }
    clearTimeout(late); const k = key; late = setTimeout(() => { D.changed(set, k); drawSide(); }, 160); return true;
  }
  const noRoom = () => toast(piece ? 'That is a lot of drawing for one sticker. Save it and make another.' : D.full() && D.draft === set ? D.MOST + ' sets is the limit. Delete one first.' : 'There is no room left for more drawing. Start another set, or erase less and plan more.', { ms: 6000 });
  function commit(op) {
    const p = set.p[key] || (set.p[key] = { o: [] }); p.o.push(op); stamp(p); const old = redo[key]; redo[key] = [];
    if (!store()) { p.o.pop(); redo[key] = old; noRoom(); paint(); return look(); }
    paper.add(op); paint(); look();
  }
  function replay() { const p = D.plan(set, key); paper?.again(p.o, p.k); paint(); look(); }
  function undo() { const p = cur(); if (stroke || !p?.o.length) return; (redo[key] ||= []).push([p.o.pop(), p.k]); if (p.k > p.o.length) p.k = p.o.length; stamp(p); store(); replay(); }
  function again() { const r = redo[key]?.pop(); if (stroke || !r) return; const p = cur(); p.o.push(r[0]); if (r[1]) p.k = Math.min(r[1], p.o.length); stamp(p); if (!store()) { p.o.pop(); noRoom(); } replay(); }
  const snap = () => { const s = set, was = JSON.stringify([s.p, s.two, s.base]); return () => { if (s.stk && set !== s) return; [s.p, s.two, s.base] = JSON.parse(was); for (const k in s.p) stamp(s.p[k]); redo = {}; if (set !== s) { D.save(s, true); D.changed(s); return; } if (!set.two && key[0] === 'b') key = 'w' + key[1]; whole(); }; };
  function whole() { store(); if (!piece) D.changed(set); pick(key); }   // more than one step changed
  const back = (text, fn) => toast(text, { ms: 8000, actions: [{ label: 'Undo', fn }] });
  function clear() { if (!cur()?.o.length) return; const u = snap(); cur().o = []; delete cur().k; stamp(cur()); redo[key] = []; whole(); back('Wiped clean.', u); }
  function two(on) {
    if (!!set.two === on) return; set.two = on;
    if (on) for (const k of D.KEYS) if (k[0] === 'b') { const w = set.p['w' + k[1]], b = set.p[k]; if (w && (!b || (b.k || 0) === b.o.length)) copy(k); }   // black starts as what it looked like. Black pieces with drawing of their own stay
    for (const k in set.p) stamp(set.p[k]); if (!on) key = 'w' + key[1]; redo = {}; whole();
  }
  function copy(k) { const w = set.p['w' + k[1]]; set.p[k] = { o: structuredClone(w.o), k: w.o.length, v: set.p[k]?.v }; if (w.blank) set.p[k].blank = true; stamp(set.p[k]); }
  function copyWhite() { const u = snap(); copy(key); redo[key] = []; whole(); back('Copied from the white ' + NAME[key[1]].toLowerCase() + '.', u); }
  function blank(on) { const p = set.p[key] || (set.p[key] = { o: [] }); if (!!p.blank === on) return; p.blank = on; stamp(p); whole(); }
  baseSel.onchange = () => { set.base = baseSel.value; whole(); };
  nameIn.oninput = () => { set.name = nameIn.value.replace(/\s+/g, ' ').trim().slice(0, 24) || 'Nameless'; if (D.draft !== set) store(); };
  function surprise() {   // a face or a hat for every piece that has nothing yet
    const u = snap(), r = l => l[Math.floor(Math.random() * l.length)], sides = set.two ? 'wb' : 'w'; let n = 0;
    for (const k of D.KEYS) if (sides.includes(k[0]) && !D.drawn(set, k)) {
      const p = set.p[k] || (set.p[k] = { o: [] }); p.blank = false; n++; stamp(p);
      p.o.push(['s', r(['eyes', 'eyes', 'angry', 'shades', 'dead', 'sleepy', 'love', 'cyclops', 'nerd']), 500, 470, 330]); if (Math.random() < .75) p.o.push(['s', r(['smile', 'fangs', 'tache', 'tongue', 'beard', 'bow']), 500, 680, 280]); if (Math.random() < .5) p.o.push(['s', r(['party', 'horns', 'crown', 'fire', 'tophat', 'cowboy', 'wizard', 'chef', 'halo', 'cat', 'bunny']), 500, 170, 280]);
    }
    if (!n) return toast('Every piece has a drawing already. Leave the poor things alone.'); redo = {}; if (D.full() && D.draft === set) { u(); return noRoom(); } whole(); back('Dressed up ' + n + (n === 1 ? ' piece.' : ' pieces.') + ' They did not ask for this.', u);
  }
  function remove() {
    const s = set, at = D.all().indexOf(s), on = S.pieces === s.id; if (at < 0 || !D.remove(s.id)) return; dirty = false;
    if (on) { S.pieces = s.base; applySettings(); } leave(); toast(s.name + ' is deleted.', { ms: 9000, actions: [{ label: 'Undo', fn: () => { if (!D.restore(s, at)) return; if (on) S.pieces = s.id; applySettings(); } }] });
  }

  // ----- making a sticker: the same page, on an empty square, while the pieces wait -----
  function openSticker(s) {
    if (piece || !s && D.stickers.full()) return s || piece ? undefined : toast(D.stickers.MOST + ' stickers is the limit. Delete one you are tired of.');
    s = s || D.stickers.make(); piece = { set, key, redo, tool: now.tool, sticker: now.sticker }; set = { stk: s, id: 'sticker', name: s.name, base: 'cburnett', two: false, p: { wN: { o: structuredClone(s.o), blank: true } } }; redo = {}; now.tool = 'p'; if (D.stickers.is(now.sticker)) now.sticker = 'eyes';
    P.root.scrollTop = 0; drawTools(); pick('wN');
  }
  function keepSticker() {   // true when it is saved, or when there is nothing to save
    const s = set.stk, o = set.p.wN.o; if (!o.length || s.v && s.name === set.name && JSON.stringify(o) === JSON.stringify(s.o)) return true;
    const kept = D.stickers.save({ ...s, name: set.name, o }); if (kept) set.stk = kept; return !!kept;
  }
  function endSticker(leaving) {
    const s = set, ok = keepSticker(); if (!ok) { toast('There is no room for this sticker. Delete one you do not use.', { ms: 6000 }); if (!leaving) return; }
    const w = piece, had = s.p.wN.o.length > 0 && ok; piece = null; set = w.set; redo = w.redo; now.tool = 's'; now.sticker = had ? D.stickers.title(s.stk) : D.STICKERS[w.sticker] || D.stickers.of(w.sticker) ? w.sticker : 'eyes'; key = w.key;
    if (leaving) return; drawMine(); drawTools(); pick(key); if (had) { yours.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' }); toast(s.stk.name + ' is ready. Click the piece to stick it on.'); }
  }
  // An uploaded picture is made small before it is kept: a sticker is never shown large, and every one travels with the account.
  function shrink(im, w, h) {
    for (const most of [320, 256, 200, 150, 110]) {
      const k = Math.min(1, most / Math.max(w, h)), c = el('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data; let solid = true; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { solid = false; break; }
      for (const q of [.88, .75]) { let u = c.toDataURL('image/webp', q); if (!u.startsWith('data:image/webp') && solid) u = c.toDataURL('image/jpeg', q); if (u.length < 32000) return u; }   // Safari can't make webp
    }
    return null;
  }
  const loaded = src => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src; });
  async function usePicture(file) {
    const s = set, src = URL.createObjectURL(file);
    try {
      const im = await loaded(src), u = shrink(im, im.width || 320, im.height || 320); if (!u) throw new Error('too big'); const op = ['i', u]; await D.ready([op]);
      if (!piece || set !== s || !paper) return; commit(op); if (set.p.wN.o.includes(op) && s.name === s.stk.name && !s.stk.v) { const n = file.name.replace(/\.\w+$/, '').replace(/[-_\s]+/g, ' ').trim().slice(0, 24); if (n && n !== 'image') { s.name = n; drawSide(); } }
    } catch (e) { toast('That picture could not be opened. Try a PNG or JPG.', { ms: 6000 }); } finally { URL.revokeObjectURL(src); }
  }
  async function cutOut() {   // the color in the corners goes away, up to where something else starts
    const s = set, at = ops().findLastIndex(o => o[0] === 'i'); if (at < 0) return; const was = ops()[at], N = D.SIZE, im = await loaded(was[1]), k = N / Math.max(im.width, im.height), w = Math.round(im.width * k), h = Math.round(im.height * k), x = D.sheet(); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, h);
    const p = x.getImageData(0, 0, N, N), d = p.data, gone = new Uint8Array(N * N); let full = 0, cut = 0;
    for (const [a, b] of [[3, 3], [w - 4, 3], [3, h - 4], [w - 4, h - 4]]) { const i = b * N + a; if (a < 0 || b < 0 || gone[i] || d[i * 4 + 3] < 30) continue; const { mine } = D.area(d, i, 60); for (let j = 0; j < mine.length; j++) if (mine[j]) gone[j] = 1; }
    for (let i = 0; i < gone.length; i++) if (d[i * 4 + 3] > 30) { full++; if (gone[i]) cut++; }
    if (cut < full * .01) return toast('There is no plain background to cut out here. The eraser can do the rest.'); if (cut > full * .97) return toast('That would cut out the whole picture. Bold, but no.');
    for (let i = 0; i < gone.length; i++) { const c = i % N; if (gone[i]) d[i * 4 + 3] = 0; else if (c && gone[i - 1] || c < N - 1 && gone[i + 1] || gone[i - N] || gone[i + N]) d[i * 4 + 3] *= .4; }
    x.putImageData(p, 0, 0); const c = el('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(x.canvas, 0, 0); const u = shrink(c, w, h); if (!u) return noRoom(); const op = ['i', u]; await D.ready([op]);
    if (set !== s || ops()[at] !== was) return; const back1 = snap(); ops()[at] = op; redo[key] = []; if (!store()) { ops()[at] = was; return noRoom(); } replay(); back('Background gone.', back1);
  }
  const pictureIn = t => piece && !P.root.hidden && [...t?.files || []].find(f => f.type.startsWith('image/'));
  sq.addEventListener('dragover', e => { if (piece) e.preventDefault(); }); sq.addEventListener('drop', e => { if (!piece) return; e.preventDefault(); const f = pictureIn(e.dataTransfer); if (f) usePicture(f); });
  addEventListener('paste', e => { const f = pictureIn(e.clipboardData); if (f) { e.preventDefault(); usePicture(f); } });
  function dropSticker() {
    const s = D.stickers.of(now.sticker), at = D.stickers.all().indexOf(s); if (!s || !D.stickers.remove(s.id)) return; now.sticker = 'eyes'; drawMine(); drawTools();
    back(s.name + ' is deleted. Pieces that have it keep it.', () => { if (D.stickers.restore(s, at)) { drawMine(); drawTools(); } });
  }

  // ----- the pointer -----
  const spot = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 1000, (e.clientY - r.top) / r.height * 1000]; };
  const thin = (pts, far = 1.6) => {   // the same line with fewer points
    if (pts.length < 3) return pts; const [a, b] = [pts[0], pts[pts.length - 1]], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); let at = 0, most = far;
    for (let i = 1; i < pts.length - 1; i++) { const d = len ? Math.abs(dy * (pts[i][0] - a[0]) - dx * (pts[i][1] - a[1])) / len : Math.hypot(pts[i][0] - a[0], pts[i][1] - a[1]); if (d > most) { most = d; at = i; } }
    return at ? [...thin(pts.slice(0, at + 1), far).slice(0, -1), ...thin(pts.slice(at), far)] : [a, b];
  };
  const r0 = v => Math.round(v), m = () => now.mirror ? 1 : 0;
  const made = pts => now.tool === 's' ? ['s', now.sticker, r0(pts.at(-1)[0]), r0(pts.at(-1)[1]), now.size.s, m(), now.turn] : now.tool === 'e' ? ['e', now.size.e, D.pack(pts), m()] : ['p', now.color, now.size[now.tool], D.pack(now.tool === 'l' ? [pts[0], pts.at(-1)] : pts), m()];
  function hover(e) {
    const [x, y] = spot(e); ring.style.left = x / 10 + '%'; ring.style.top = y / 10 + '%';
    if (now.tool === 's' && !stroke && paper && e.pointerType === 'mouse') { paint(); view.setTransform(D.SIZE / 1000, 0, 0, D.SIZE / 1000, 0, 0); view.globalAlpha = .55; D.step(view, made([[x, y]])); view.globalAlpha = 1; }
  }
  cv.addEventListener('pointerdown', e => {
    if (e.button || stroke || !paper) return; e.preventDefault(); if (document.activeElement === nameIn) nameIn.blur(); hover(e); const p = spot(e);
    if (now.tool === 'f') { if (p.every(v => v >= 0 && v < 1000)) commit(['f', now.color, r0(p[0]), r0(p[1]), m(), now.reach]); return; }
    if (now.tool === 'c') { const d = paper.x.getImageData(Math.floor(p[0] * D.SIZE / 1000), Math.floor(p[1] * D.SIZE / 1000), 1, 1).data; if (d[3] < 30) return toast('Nothing there to pick from.'); now.color = '#' + [...d].slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''); now.tool = 'p'; return drawTools(); }
    cv.setPointerCapture(e.pointerId); stroke = { id: e.pointerId, pts: [p] }; paint(made(stroke.pts));
  });
  cv.addEventListener('pointermove', e => {
    hover(e); if (!stroke || e.pointerId !== stroke.id) return;
    const l = e.getCoalescedEvents?.() || []; for (const c of l.length ? l : [e]) { const p = spot(c), q = stroke.pts.at(-1); if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 3) stroke.pts.push(p); }
    paint(made(stroke.pts));
  });
  const up = e => { if (!stroke || e.pointerId !== stroke.id) return; const s = stroke; stroke = null; if (e.type === 'pointercancel' || !paper) return paint(); commit(made('pe'.includes(now.tool) ? thin(s.pts) : s.pts)); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { if (!stroke) paint(); });
  addEventListener('keydown', e => {
    if (P.root.hidden || html.matches('.blsettings,.bllookup') || !(e.ctrlKey || e.metaKey) || e.altKey || e.target === nameIn || document.querySelector('.modal:not([hidden])')) return;
    const k = e.key.toLowerCase(); if (k !== 'z' && k !== 'y') return; e.preventDefault(); e.stopImmediatePropagation(); k === 'y' || e.shiftKey ? again() : undo();
  }, true);

  // ----- coming and going -----
  function sent() { if (piece) keepSticker(); if (!dirty) return; dirty = false; D.sent(); }   // one trip to the account after a while, not one per line
  setInterval(() => { if (!piece) sent(); }, 20000); addEventListener('pagehide', sent); document.addEventListener('visibilitychange', () => { if (document.hidden) sent(); });
  function leave() { if (piece) return endSticker(); if (cameFrom) { cameFrom = false; history.back(); } else window.blBoard(); }
  P.head.querySelector('.pgBack').onclick = leave;
  addEventListener('hashchange', () => { if (!P.root.hidden && /^#settings/.test(location.hash)) { P.root.hidden = true; html.classList.remove('blpage'); window.blShow(true); renderSettings(); } });   // Back to Settings: nothing of this page may wait underneath
  new MutationObserver(() => {
    if (!P.root.hidden || !showing) return; showing = false; stroke = null; if (piece) endSticker(true); sent();   // every change of page hides this one again, also when it was not open
    if (touched && set && D.all().includes(set) && S.pieces !== set.id && D.count(set)) { const s = set; toast(s.name + ' is saved.', { ms: 7000, actions: [{ label: 'Use these pieces', fn: () => { S.pieces = s.id; applySettings(); } }] }); }
  }).observe(P.root, { attributes: true, attributeFilter: ['hidden'] });
  window.blPages.draw = () => {
    let want = window.blDrawOpen; cameFrom = !!want; window.blDrawOpen = null; closeDrawer(); if (piece) endSticker(true); drawMine(); piecesNeed().then(() => { if (set && !piece) drawSide(); });
    if (!want) { try { want = localStorage.getItem(LAST); } catch (e) {} if (D.is(S.pieces)) want = S.pieces; if (set && (D.draft === set || D.all().includes(set))) want = set.id; }
    if (want === 'new' && D.full()) { want = D.all().at(-1).id; noRoom(); }
    const s = want !== 'new' && D.get(want) || D.make(); if (s !== set) { set = s; redo = {}; key = D.KEYS.find(k => k[0] === 'w' && D.drawn(set, k)) || 'wN'; }
    if (P.root.hidden) P.root.scrollTop = 0; P.root.hidden = false; html.classList.add('blpage'); drawTools(); pick(key);
    if (!showing) { showing = true; touched = false; }
  };
  if (/^#draw$/.test(location.hash)) dispatchEvent(new PopStateEvent('popstate'));
})();
