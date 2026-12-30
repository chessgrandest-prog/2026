// The piece creator (#build): put your own pieces together from parts, like a character in a game. A lazy pack (js/lazy.js).
// The parts and how they become a picture: js/piece-parts.js. A built set is kept next to the drawn ones (js/drawn-pieces.js) and can be drawn on.
// Opened from Settings with window.blBuildOpen = a set's id, or 'new'.
(() => {
  'use strict';
  const { el, page, segment } = window.blPuzzlePage, D = blDrawn, L = blParts, html = document.documentElement;
  const button = (text, fn, cls) => { const b = el('button', cls || '', text); b.type = 'button'; b.onclick = fn; return b; };
  const NAME = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight', P: 'Pawn' }, LAST = 'blunderland.build';
  const SLOT = { body: 'Body', head: 'Head', top: 'On top', collar: 'Collar', mark: 'Pattern', hat: 'Hat', eyes: 'Funny eyes', mouth: 'Mouth', extra: 'Extras', cut: 'Cut', face: 'Nose', look: 'Eye', ears: 'Ears', mane: 'Mane', strands: 'Lines', chest: 'Chest', 'K.top': 'Cross', 'Q.body': 'Crown', 'Q.top': 'Tips', 'R.head': 'Walls', 'R.body': 'Tower', 'B.body': 'Neck' };
  const slotName = (p, s) => SLOT[p + '.' + s] || SLOT[s], SET = { start: 'Start from', colors: 'Colors', base: 'Base' };   // the tabs for the whole set
  const COLORS = ['Body', 'Trim', 'Outline', 'Details'], SHARED = [...L.DRESS, 'collar'];
  const CURSED = ['This one is cursed. No refunds.', 'The dice did this. Not me.', 'Science went too far.', 'Your opponents will never see this. Lucky them.', 'Something is wrong with this one. Several things.', 'It asked to be put back.'];

  const P = page('pgBuild', 'Build your pieces', 'Mix parts until it looks right, or very wrong. Only you see them.', 'Done', 'play');
  let set = null, piece = 'K', tab = 'start', past = [], next = [], cameFrom = false, away = false, showing = false, touched = false, dirty = false, late = 0, frame = 0;

  // ----- the parts of the page -----
  const body = P.body, left = el('div', 'pbLeft'), right = el('div', 'pbRight'); body.classList.add('pbGrid'); body.append(left, right);
  const stage = el('div', 'pbStage'), lineup = el('div', 'pbLine'), acts = el('div', 'pbActs'), strip = el('div', 'pbStrip'), nameRow = el('label', 'pbField'), nameIn = el('input'), more = el('div', 'pbActs');
  const one = button('', () => dice(false)), whole = button('Randomize all', () => dice(true)), undoB = button('Undo', undo), redoB = button('Redo', redo);
  const drawB = button('Draw on them', () => { away = true; window.blDrawOpen = set.id; window.blGo('draw'); }), copyB = button('Make a copy', copySet), delB = button('Delete this set', remove);
  const wear = button('', () => { if (S.pieces === set.id || !store()) return; S.pieces = set.id; applySettings(); drawHead(); toast('You are playing with ' + set.name + ' now.'); }, 'primary');
  stage.setAttribute('role', 'img'); strip.setAttribute('aria-hidden', 'true'); lineup.setAttribute('role', 'group'); lineup.setAttribute('aria-label', 'Which piece');
  nameIn.maxLength = 24; nameIn.autocomplete = 'off'; nameRow.append(el('span', '', 'Name'), nameIn); acts.append(one, whole, undoB, redoB); more.append(drawB, copyB, delB);
  left.append(stage, lineup, acts, nameRow, more, strip);
  { const h = el('div', 'pbHead'), d = P.head.querySelector('.pgBack'); d.before(h); h.append(wear, d); }
  for (const p of L.PIECES) { const b = button('', () => { piece = p; if (!(tab in SET) && !L.SLOTS[p].includes(tab)) tab = L.SLOTS[p][0]; draw(); }); b.dataset.p = p; b.setAttribute('aria-label', NAME[p]); b.title = NAME[p]; lineup.append(b); }
  const tabs = el('div', 'pbTabs'), mine = el('div', 'pbTabRow'), all = el('div', 'pbTabRow'), panel = el('div', 'pbPanel'); tabs.append(mine, all); right.append(tabs, panel);

  // ----- drawing them -----
  const art = (m, key) => 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(L.svg(m, key)) + '")';
  const pic = (m, key, cls) => { const s = el('span', 'pbPic ' + (cls || '')); s.style.backgroundImage = art(m, key); return s; };
  const real = key => pieceEl(key[0] === 'w' ? key[1] : key[1].toLowerCase(), set.id);   // with what was drawn on it. D.changed keeps these up to date
  const words = o => L.label(o);
  function draw() { drawStage(); drawTabs(); drawPanel(); drawHead(); }
  function drawStage() {
    stage.replaceChildren(...['w', 'b'].map(c => { const s = el('span', c === 'w' ? 'dk' : 'lt'); s.append(real(c + piece)); return s; })); stage.setAttribute('aria-label', 'Your ' + NAME[piece].toLowerCase() + ', white and black');
    for (const b of lineup.children) { b.setAttribute('aria-pressed', b.dataset.p === piece); b.replaceChildren(real('w' + b.dataset.p)); }
    strip.replaceChildren(...'rnbqkbnrppppppppPPPPPPPPRNBQKBNR'.split('').map((p, i) => { const s = el('span', (i >> 3) + i & 1 ? 'dk' : 'lt'); s.append(pieceEl(p, set.id)); return s; }));
    one.textContent = 'Randomize ' + NAME[piece].toLowerCase();
  }
  function drawHead() {
    const on = S.pieces === set.id; wear.textContent = on ? 'You are using these' : 'Use these pieces'; wear.disabled = on;
    undoB.disabled = !past.length; redoB.disabled = !next.length; delB.hidden = copyB.hidden = D.draft === set; if (document.activeElement !== nameIn) nameIn.value = set.name;
  }
  function drawTabs() {
    const t = (id, text) => { const b = button(text, () => { tab = id; drawTabs(); drawPanel(); }); b.setAttribute('aria-pressed', id === tab); b.dataset.tab = id; return b; };
    const row = (host, text, list) => { const w = el('div', 'pbWrap'); w.append(...list); host.replaceChildren(el('small', '', text), w); };
    row(mine, NAME[piece], L.SLOTS[piece].map(s => t(s, slotName(piece, s)))); row(all, 'All six', Object.keys(SET).map(s => t(s, SET[s])));
  }
  function grid(list, on, pick, look) {   // list: [id, name]
    const g = el('div', 'pbOpts');
    g.append(...list.map(o => { const b = button('', () => pick(o[0])), i = el('span', 'pbTwo'); b.dataset.id = o[0]; b.setAttribute('aria-pressed', o[0] === on); i.append(...look(o)); b.append(i, el('span', '', words(o))); return b; })); return g;
  }
  function mark(id) { for (const b of panel.querySelectorAll('.pbOpts button')) b.setAttribute('aria-pressed', b.dataset.id === id); }
  function slider(text, get, put, lo, hi, normal, unit) {
    const row = el('div', 'pbRow'), l = el('label'), i = el('input'), say = el('output'), back = button('Reset', () => { change(() => put(normal)); tell(); }); i.type = 'range'; i.min = lo; i.max = hi; i.step = unit === 'px' ? .2 : 1; let before = null;
    const tell = () => { const v = get(); i.value = v; say.textContent = unit === 'px' ? (v ? v.toFixed(1) : 'None') : v + unit; back.disabled = v === normal; }; back.setAttribute('aria-label', 'Reset ' + text.toLowerCase());
    i.oninput = () => { before ||= JSON.stringify(set.m); put(+i.value); live(); tell(); }; i.onchange = () => { if (before) { const b = before; before = null; commit(b); } };
    l.append(el('span', '', text), i); row.append(l, say, back); tell(); return row;
  }
  function drawPanel() {
    const top = panel.scrollTop, m = set.m, r = m[piece], kids = [];
    if (tab === 'start') {
      kids.push(el('p', 'pbSay', 'Pick a set to start from, then change whatever you like.'));
      const g = el('div', 'pbSets'); for (const [name, preset] of L.PRESETS) { const full = L.clean(preset), b = button('', () => { change(() => { set.m = L.copy(full); }); draw(); }), i = el('span', 'pbSix'); i.append(...['wK', 'wQ', 'wN', 'bB', 'bR', 'bP'].map(k => pic(full, k, k[0] === 'w' ? 'dk' : 'lt'))); b.append(i, el('span', '', name)); b.setAttribute('aria-pressed', same(full, m)); g.append(b); } kids.push(g);
    } else if (tab === 'colors') {
      const said = el('p', 'pbSay'), table = el('div', 'pbColors'), pals = el('div', 'pbPals'); table.append(el('span'), ...COLORS.map(c => el('small', '', c)));
      const alike = () => { const l = s => lumOf(hexRgb(m[s][0])), a = l('w'), b = l('b'); said.textContent = (Math.max(a, b) + .05) / (Math.min(a, b) + .05) < 1.6 ? 'Careful: the two sides look very alike. A bold way to lose track of your own queen.' : 'Trim is the base, collar and top. Details are the lines and patterns.'; };
      for (const s of 'wb') table.append(el('b', '', s === 'w' ? 'White' : 'Black'), ...COLORS.map((c, i) => { const n = el('input'); let before = null; n.type = 'color'; n.value = m[s][i]; n.setAttribute('aria-label', (s === 'w' ? 'White: ' : 'Black: ') + c.toLowerCase()); n.oninput = () => { before ||= JSON.stringify(set.m); m[s][i] = n.value; live(); alike(); }; n.onchange = () => { if (before) { const b = before; before = null; commit(b); drawPanel(); } }; return n; }));
      for (const [name, w, b] of L.PALETTES) { const x = button('', () => { change(() => { set.m.w = [...w]; set.m.b = [...b]; }); drawPanel(); }), i = el('i'); i.style.background = `linear-gradient(90deg,${w[0]} 25%,${w[1]} 25% 50%,${b[0]} 50% 75%,${b[1]} 75%)`; x.append(i, el('span', '', name)); x.setAttribute('aria-pressed', same([w, b], [m.w, m.b])); pals.append(x); }
      alike(); kids.push(pals, table, said, el('b', 'pbSub', 'Finish'), segment('Finish', L.FINISH, m.fin, v => { change(() => { set.m.fin = v; }); drawPanel(); }), slider('Outline', () => set.m.line, v => { set.m.line = v; }, 0, 8, 4.4, 'px'));
    } else {
      const forAll = tab === 'base', now = () => forAll ? set.m.base : set.m[piece][tab], look = o => { const t = L.copy(set.m); if (forAll) t.base = o[0]; else t[piece][tab] = o[0]; return forAll ? [pic(t, 'wR', 'dk'), pic(t, 'bN', 'lt')] : [pic(t, 'w' + piece, 'dk')]; };
      const g = grid(L.options(piece, tab), now(), id => { if (now() === id) return; change(() => { if (forAll) set.m.base = id; else set.m[piece][tab] = id; }); mark(id); }, look); if (forAll) g.classList.add('two'); kids.push(g);
      if (forAll) kids.push(el('p', 'pbSay', 'All six pieces stand on the same one.'));
      else {
        const box = el('div', 'pbSliders'), R = L.RANGE, s = (text, k, normal, unit) => box.append(slider(text, () => set.m[piece][k], v => { set.m[piece][k] = v; }, ...R[k], normal, unit));
        if (tab === 'hat') { s('Hat size', 'hs', 100, '%'); s('Hat tilt', 'ht', 0, '\u00b0'); } else { s('Height', 'h', 100, '%'); s('Width', 'w', 100, '%'); s(piece === 'K' ? 'Cross size' : piece === 'Q' ? 'Tip size' : 'Head size', 's', 100, '%'); }
        if (SHARED.includes(tab)) box.append(button('Same ' + slotName(piece, tab).toLowerCase() + ' on every piece', () => { const v = set.m[piece]; change(() => { for (const p of L.PIECES) { set.m[p][tab] = v[tab]; if (tab === 'hat') { set.m[p].hs = v.hs; set.m[p].ht = v.ht; } } }); }, 'pbAll')); kids.push(box);
      }
    }
    panel.replaceChildren(...kids); panel.scrollTop = top;
  }

  // ----- changing a set -----
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function live() {   // on the screen right away, at most once a frame
    set.mv = Math.max(Date.now(), (set.mv || 0) + 1); if (!frame) frame = requestAnimationFrame(() => { frame = 0; D.changed(set); });
  }
  function change(fn) { const before = JSON.stringify(set.m); fn(); if (JSON.stringify(set.m) !== before) { live(); commit(before); } }
  function commit(before) { past.push(before); if (past.length > 200) past.shift(); next = []; kept(); }
  const kept = () => { touched = true; store(); drawHead(); clearTimeout(late); late = setTimeout(refresh, 250); };
  function refresh() { if (!P.root.hidden && !(tab in SET && tab !== 'base')) drawThumbs(); }   // the little pictures show the change too
  function drawThumbs() { for (const b of panel.querySelectorAll('.pbOpts button')) { const t = L.copy(set.m), k = b.querySelectorAll('.pbPic'); if (tab === 'base') { t.base = b.dataset.id; k[0].style.backgroundImage = art(t, 'wR'); k[1].style.backgroundImage = art(t, 'bN'); } else { t[piece][tab] = b.dataset.id; k[0].style.backgroundImage = art(t, 'w' + piece); } } }
  let told = false;
  function store() {   // false: no room
    if (D.save(set, true)) { dirty = true; told = false; try { localStorage.setItem(LAST, set.id); } catch (e) {} return true; }
    if (!told) { told = true; toast(D.full() && D.draft === set ? D.MOST + ' sets is the limit. Delete one in Settings first, or this one is gone when you leave.' : 'There is no room left to save this. Delete a set you do not use.', { ms: 7000 }); } return false;
  }
  function go(from, to) { if (!from.length) return; to.push(JSON.stringify(set.m)); set.m = JSON.parse(from.pop()); live(); kept(); draw(); }
  function undo() { go(past, next); } function redo() { go(next, past); }
  function dice(every) {
    const cursed = Math.random() < .2, name = NAME[piece].toLowerCase(); change(() => { if (every) set.m = L.clean(L.randomSet(cursed)); else set.m = L.clean(L.dice(L.copy(set.m), piece, cursed)); }); draw();
    if (!S.calm && !matchMedia('(prefers-reduced-motion: reduce)').matches) for (const e of stage.querySelectorAll('.pc')) e.animate?.({ transform: cursed ? ['rotate(-14deg) scale(.8)', 'rotate(10deg) scale(1.08)', 'rotate(-5deg)', 'none'] : ['scale(.86)', 'scale(1.04)', 'none'] }, { duration: cursed ? 520 : 240, easing: 'ease-out' });
    note?.close?.(); note = cursed ? toast(CURSED[Math.floor(Math.random() * CURSED.length)], { ms: 5000, actions: [{ label: every ? 'Undo' : 'Undo the ' + name, fn: undo }] }) : null;
  }
  let note = null;
  nameIn.oninput = () => { set.name = nameIn.value.replace(/\s+/g, ' ').trim().slice(0, 24) || 'Nameless'; if (D.draft !== set) store(); };
  function copySet() {
    if (D.full()) return toast(D.MOST + ' sets is the limit. Delete one first.'); const s = D.make(L.copy(set.m)), n = set.name.slice(0, 19) + ' copy'; Object.assign(s, { name: n, two: set.two, p: structuredClone(set.p), ...(set.s && { s: structuredClone(set.s) }) }); if (!D.save(s, true)) return store(); dirty = touched = true; use(s); draw(); toast('You are changing the copy now. The first one stays as it was.');
  }
  function remove() {
    const s = set, at = D.all().indexOf(s), on = S.pieces === s.id; if (at < 0 || !D.remove(s.id)) return; dirty = touched = false; set = null;
    if (on) { S.pieces = s.base; applySettings(); } leave(); toast(s.name + ' is deleted.', { ms: 9000, actions: [{ label: 'Undo', fn: () => { if (!D.restore(s, at)) return; if (on) S.pieces = s.id; applySettings(); } }] });
  }
  addEventListener('keydown', e => {
    if (P.root.hidden || html.matches('.blsettings,.bllookup') || !(e.ctrlKey || e.metaKey) || e.altKey || e.target === nameIn || document.querySelector('.modal:not([hidden])')) return;
    const k = e.key.toLowerCase(); if (k !== 'z' && k !== 'y') return; e.preventDefault(); e.stopImmediatePropagation(); k === 'y' || e.shiftKey ? redo() : undo();
  }, true);

  // ----- coming and going -----
  function use(s) { if (s !== set) { set = s; set.m = L.clean(set.m); past = []; next = []; } }
  function sent() { if (dirty) { dirty = false; D.sent(); } }   // one trip to the account after a while, not one per click
  setInterval(sent, 20000); addEventListener('pagehide', sent); document.addEventListener('visibilitychange', () => { if (document.hidden) sent(); });
  function leave() { if (cameFrom) { cameFrom = false; history.back(); } else window.blBoard(); }
  P.head.querySelector('.pgBack').onclick = leave;
  addEventListener('hashchange', () => { if (!P.root.hidden && /^#settings/.test(location.hash)) { P.root.hidden = true; html.classList.remove('blpage'); window.blShow(true); renderSettings(); } });   // Back to Settings: nothing of this page may wait underneath
  new MutationObserver(() => {
    if (!P.root.hidden || !showing) return; showing = false; sent();   // every change of page hides this one again, also when it was not open
    if (touched && !away && set && D.all().includes(set) && S.pieces !== set.id) { const s = set; toast(s.name + ' is saved.', { ms: 7000, actions: [{ label: 'Use these pieces', fn: () => { S.pieces = s.id; applySettings(); } }] }); }
  }).observe(P.root, { attributes: true, attributeFilter: ['hidden'] });
  window.blPages.build = () => {
    let want = window.blBuildOpen; window.blBuildOpen = null; closeDrawer(); if (want) cameFrom = true; else if (!away) cameFrom = false; away = false;   // back from drawing: Done still goes to where all this started
    const known = id => { const s = D.get(id); return s?.m ? s : null; };
    if (!want) want = set && known(set.id) ? set.id : known(S.pieces) ? S.pieces : (() => { try { return localStorage.getItem(LAST); } catch (e) { return null; } })();
    if (want === 'new' && D.full()) toast(D.MOST + ' sets is the limit. Delete one you do not use, or nothing here is saved.', { ms: 7000 });
    const old = want !== 'new' && known(want); if (!old) { tab = 'start'; piece = 'K'; } use(old || D.make(L.clean(L.PRESETS[0][1])));
    if (P.root.hidden) P.root.scrollTop = 0; P.root.hidden = false; html.classList.add('blpage'); draw(); if (!showing) { showing = true; touched = false; }
  };
  if (/^#build$/.test(location.hash)) dispatchEvent(new PopStateEvent('popstate'));
})();
