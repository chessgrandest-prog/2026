/* FPS Chess: the settings page and the crosshair. game.js owns the values (cfg); this file only draws the controls.
   To add a setting: give it a default and a check in game.js (SET_DEF, cleanSet), then add one line to SECTIONS below. */
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

import { fillRules } from './rules.js';
import { drawnSvg, drawingBox, goodDrawing } from './drawn-xh.js';

/* ---------- crosshair ---------- */
export const XSHAPES = {ring:'Ring', cross:'Cross', tee:'T shape', box:'Corners', chev:'Arrow', none:'Dot only', qq:'??', draw:'Draw my own'};
export const XPRESETS = [   // the ready-made ones: at least one for every shape in XSHAPES, because this list is the only way to pick a shape. Each sets everything except the color
  {name:'Classic', o:{xk:'ring', xs:18, xg:0, xw:2, xd:3, xa:75}}, {name:'Speck', o:{xk:'none', xs:18, xg:0, xw:2, xd:5, xa:100}}, {name:'Needle', o:{xk:'cross', xs:22, xg:5, xw:2, xd:0, xa:100}},
  {name:'Sniper', o:{xk:'cross', xs:44, xg:9, xw:1, xd:2, xa:100}}, {name:'Anchor', o:{xk:'tee', xs:24, xg:6, xw:3, xd:3, xa:100}}, {name:'Bracket', o:{xk:'box', xs:26, xg:12, xw:2, xd:3, xa:100}},
  {name:'Rooftop', o:{xk:'chev', xs:20, xg:0, xw:3, xd:0, xa:100}}, {name:'Blunder', o:{xk:'qq', xs:22, xg:0, xw:2, xd:0, xa:100}}, {name:'Draw my own', o:{xk:'draw'}}
];
const XKEYS = ['xk', 'xs', 'xg', 'xw', 'xd', 'xa', 'xo', 'xc'], MINEKEY = 'chessfile.fpsxh', MOST = 12;   // the crosshairs a player saved: [{n: name, o: settings}]
const goodMine = m => m && typeof m.n === 'string' && m.o && Object.hasOwn(XSHAPES, m.o.xk) && ['xs', 'xg', 'xw', 'xd', 'xa'].every(k => Number.isFinite(m.o[k])) && typeof m.o.xo === 'boolean' && /^#[0-9a-f]{6}$/.test(m.o.xc) && (m.o.xk !== 'draw' || goodDrawing(m.o.xp));
const readMine = () => { try { return JSON.parse(localStorage.getItem(MINEKEY)).filter(goodMine).slice(0, MOST); } catch (e){ return []; } };
export function crosshair(c, hit){   // the picture itself, as SVG
  const S = 80, m = S / 2, r = c.xs / 2, g = Math.min(c.xg / 2, r - 1), w = c.xw, col = hit ? '#ff4d3d' : c.xc; let d = '', extra = '';
  if (c.xk === 'draw') return `<svg viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" aria-hidden="true" style="opacity:${hit ? 1 : c.xa / 100}">${drawnSvg(c.xp, S, c.xc, hit, c.xo)}</svg>`;
  if (c.xk === 'cross' || c.xk === 'tee') for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ if (c.xk === 'tee' && y < 0) continue; d += `M${m + x * Math.max(g, 0)} ${m + y * Math.max(g, 0)}L${m + x * r} ${m + y * r}`; }
  if (c.xk === 'chev') d = `M${m - r * .7} ${m + r * .8}L${m} ${m}L${m + r * .7} ${m + r * .8}`;
  if (c.xk === 'box') for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) d += `M${m + x * Math.max(g, 0)} ${m + y * r}L${m + x * r} ${m + y * r}L${m + x * r} ${m + y * Math.max(g, 0)}`;
  if (c.xk === 'ring') extra = o => { const q = r - w / 2, len = 2 * Math.PI * q, cut = Math.min(c.xg, len / 4 - 1); return `<circle cx="${m}" cy="${m}" r="${q}" ${cut > 0 ? `stroke-dasharray="${len / 4 - cut} ${cut}" stroke-dashoffset="${-cut / 2}"` : ''} ${o}/>`; };
  if (c.xk === 'qq') extra = o => `<text x="${m}" y="${m}" text-anchor="middle" dominant-baseline="central" font-family="Georgia,serif" font-weight="700" font-size="${c.xs * 1.15}" ${o}>??</text>`;
  const ink = (color, more) => (d ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w + more}" stroke-linecap="${more ? 'square' : 'butt'}" stroke-linejoin="miter"/>` : '')
    + (extra ? extra(c.xk === 'qq' ? `fill="${color}" stroke="${color}" stroke-width="${more}" stroke-linejoin="round"` : `fill="none" stroke="${color}" stroke-width="${w + more}"`) : '')
    + (c.xd ? `<circle cx="${m}" cy="${m}" r="${c.xd / 2 + more / 2}" fill="${color}"/>` : '');
  return `<svg viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" aria-hidden="true" style="opacity:${hit ? 1 : c.xa / 100}">${c.xo ? ink('#000', 2) : ''}${ink(col, 0)}</svg>`;
}

/* ---------- keys ---------- */
export const ACTIONS = {f:'Forward', b:'Back', l:'Left', r:'Right', jump:'Jump', ab:'Ability', rl:'Reload', ping:'Ping', chat:'Quick message', use:'Use', toss:'Throw', hand:'Giant hand', scope:'Scope', spray:'Spray', look:'Show off your gun'};
export const KEYS = {f:'KeyW', b:'KeyS', l:'KeyA', r:'KeyD', jump:'Space', ab:'KeyE', rl:'KeyR', ping:'KeyQ', chat:'KeyT', use:'KeyF', toss:'KeyG', hand:'KeyV', scope:'KeyC', spray:'KeyB', look:'KeyX'};
const TAKEN = /^(Escape|Bracket(Left|Right)|Digit[1-6]|Meta.*|Control.*|Alt.*|F\d+|Tab|Enter)$/;   // used by the game or the browser
export const goodKey = c => typeof c === 'string' && /^[A-Za-z0-9]{1,24}$/.test(c) && !TAKEN.test(c);
export function fullKeys(o){   // the saved keys, or the usual ones if they are damaged. Keys saved before something new came along get one for it that is still free
  if (!o || typeof o !== 'object') return {...KEYS}; const r = {}; for (const k in KEYS) if (o[k] !== undefined) r[k] = o[k]; if (r.toss === undefined && r.hand === 'KeyG') delete r.hand;   // G was the hand's before there was anything to throw
  for (const k of ['rl', 'ping', 'chat', 'use', 'toss', 'hand', 'scope', 'spray', 'look']) if (r[k] === undefined) r[k] = [KEYS[k], 'KeyF', 'KeyG', 'KeyV', 'KeyC', 'KeyX', 'KeyZ', 'KeyB', 'KeyH', 'KeyN', 'KeyY', 'KeyU', 'KeyJ', 'KeyK'].find(c => !Object.values(r).includes(c));
  const v = Object.keys(KEYS).map(k => r[k]); return v.every(goodKey) && new Set(v).size === v.length ? r : {...KEYS};
}
export const keyName = c => ({Space:'Space', ArrowUp:'\u2191', ArrowDown:'\u2193', ArrowLeft:'\u2190', ArrowRight:'\u2192', ShiftLeft:'Left Shift', ShiftRight:'Right Shift', Comma:',', Period:'.', Slash:'/', Semicolon:';', Quote:"'", Backquote:'`', Minus:'-', Equal:'=', Backslash:'\\', CapsLock:'Caps Lock'})[c] || c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');

/* ---------- the page ----------
   o: {cfg(), set(changes, typing), def, bots, arenas, boards, finishes, mouse, act:{done, range, view, sound}} */
export function settingsPage(host, o){
  const painters = [], paint = f => painters.push(f), C = o.cfg;
  const row = (label, note, ...kids) => { const r = el('div', 'sRow'); if (label) r.append(el('b', 'sName', label)); r.append(...kids); if (note) r.append(el('small', '', note)); return r; };
  let ids = 0;
  const slider = (k, label, min, max, step, show, note) => {
    const i = el('input'), out = el('output'), r = row('', note, i, out), l = el('label', 'sName', label); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.id = 'st' + ++ids; l.htmlFor = out.htmlFor = i.id; r.prepend(l);
    i.oninput = () => o.set(k === 'vol' ? {vol:+i.value, muted:false} : {[k]:+i.value}); if (k === 'vol') i.onchange = o.act.sound; paint(() => { i.value = C()[k]; out.textContent = show ? show(C()[k]) : C()[k]; }); return r;
  };
  const toggle = (k, label, note) => { const l = el('label', 'sChk'), i = el('input'), t = el('span', '', label); i.type = 'checkbox'; i.setAttribute('role', 'switch'); if (note) t.append(el('small', '', note)); l.append(t, i, el('i')); i.onchange = () => o.set({[k]:k === 'muted' ? !i.checked : i.checked}); paint(() => { i.checked = k === 'muted' ? !C().muted : C()[k]; }); return l; };
  const choice = (k, label, opts, note, cls = 'seg', draw, hide) => {   // hide(v): a choice that makes no sense right now
      // one of a few, as buttons. The arrow keys work too
    const g = el('div', cls); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', label);
    for (const v in opts){ const b = el('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.v = v; if (draw) b.append(draw(v)); b.append(el('span', '', opts[v])); b.onclick = () => o.set({[k]:v}); g.append(b); }
    g.onkeydown = e => { const d = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[e.code]; if (!d) return; e.preventDefault(); const a = [...g.children].filter(b => !b.hidden), n = a[(a.indexOf(document.activeElement) + d + a.length) % a.length]; n.click(); n.focus(); };
    paint(() => { for (const b of g.children){ if (hide) b.hidden = hide(b.dataset.v); const on = b.dataset.v === String(C()[k]); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; if (draw) b.replaceChild(draw(b.dataset.v), b.firstChild); } });
    return row(label, note, g);
  };
  const weapons = () => { const s = el('select'); s.setAttribute('aria-label', 'Weapons in chess duels'); fillRules(s); s.onchange = () => o.set({rule:s.value}); paint(() => { s.value = C().rule; }); return row('Weapons in chess duels', 'The same for both sides. Online, whoever creates the game decides. Everybody keeps the health and speed of their piece, and Random picks again for every duel. The other modes have their own choice.', s); };
  const colors = (pairs, when) => { const r = el('div', 'sCols'); for (const [k, label] of pairs){ const l = el('label', '', label), i = el('input'); i.type = 'color'; i.oninput = () => o.set({[k]:i.value}); l.prepend(i); r.append(l); paint(() => { i.value = C()[k]; }); } if (when) paint(() => { r.hidden = !when(C()); }); return r; };
  const button = (label, fn, cls) => { const b = el('button', cls, label); b.type = 'button'; b.onclick = fn; return b; };
  const names = t => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v.name]));
  const boardChip = v => { const b = o.boards[v], c = el('i', 'chip board'); c.style.setProperty('--a', b.own ? C().bl : b.light); c.style.setProperty('--b', b.own ? C().bd : b.dark); return c; };
  const pieceChip = v => { const b = v === 'set' ? o.sets[C().set].own : o.finishes[v], c = el('i', 'chip men' + (b.metal ? ' metal' : '')); c.style.setProperty('--a', b.own ? C().pw : b.w); c.style.setProperty('--b', b.own ? C().pb : b.b); return c; };

  const setPics = {}, setChip = v => { if (!setPics[v]){ const i = setPics[v] = el('img', 'chip'); i.loading = 'lazy'; i.alt = ''; i.width = 120; i.height = 72; i.src = 'fps/models/sets/' + v + '.webp'; } return setPics[v]; };
  const ownBoard = row('', '', button('Put them on their own board', () => o.set({board:o.sets[C().set].board}))); paint(() => { const b = o.sets[C().set].board; ownBoard.hidden = !b || C().board === b; });

  /* the crosshair, shown over something dark and something bright */
  const xhBox = el('div', 'xhBox'); for (let i = 0; i < 3; i++) xhBox.append(el('div')); paint(() => { for (const d of xhBox.children) d.innerHTML = crosshair(C()); });
  const pre = el('div', 'xhPre'), small = c => crosshair({...c, xs:Math.min(c.xs, 44), xp:c.xp && Math.min(c.xp[0], 2) + c.xp.slice(1)}), same = p => Object.keys(p).every(k => C()[k] === p[k]);
  let picked = null;   // the ready-made one that was clicked last: it stays lit while you adjust it
  const lit = () => { const m = mine.find(q => same(q.o)); if (m) return m; const p = picked && picked.n ? mine.find(q => q.n === picked.n) : picked; if (p && p.o.xk === C().xk) return p; return XPRESETS.find(p => same(p.o)) || XPRESETS.find(p => p.o.xk === C().xk); };
  const xhCard = p => { const d = el('div'), b = button('', () => { picked = p.mine || p; o.set(p.o); }), i = el('i'); b.append(i, el('span', '', p.name)); d.append(b); d.paint = () => { i.innerHTML = small({...C(), ...p.o}); b.setAttribute('aria-pressed', lit() === (p.mine || p)); }; return d; };
  for (const p of XPRESETS) pre.append(xhCard(p));
  /* the ones the player saved */
  let mine = readMine(), gone = null; const nameIn = el('input'), save = button('Save mine', keep), said = el('small'), unGone = button('Bring it back', () => { const m = gone; mine = readMine(); if (mine.length < MOST) mine.push(m); store(m.n + ' is back.'); }), saveRow = el('form', 'xhSave');
  nameIn.type = 'text'; nameIn.maxLength = 16; nameIn.setAttribute('aria-label', 'A name for your crosshair'); said.setAttribute('role', 'status'); saveRow.append(nameIn, save, said, unGone); saveRow.onsubmit = e => { e.preventDefault(); if (!save.disabled) keep(); };
  const freeName = () => { for (let i = 1; ; i++) if (!mine.some(m => m.n === 'Mine ' + i)) return 'Mine ' + i; };
  function store(text, was){ let ok = true; try { localStorage.setItem(MINEKEY, JSON.stringify(mine)); } catch (e){ ok = false; mine = readMine(); } gone = ok && was || null; said.textContent = ok ? text : 'Your browser has no room left to save it.'; mineCards(); repaint(); }
  function keep(){
    mine = readMine(); const n = nameIn.value.trim() || freeName(), i = mine.findIndex(m => m.n.toLowerCase() === n.toLowerCase()), m = {n, o:Object.fromEntries((C().xk === 'draw' ? [...XKEYS, 'xp'] : XKEYS).map(k => [k, C()[k]]))};
    if (i < 0 && mine.length >= MOST) return void (said.textContent = 'You have ' + MOST + ' already. Delete one first.');
    if (i < 0) mine.push(m); else mine[i] = m; nameIn.value = ''; store(i < 0 ? n + ' is in the list at the top.' : n + ' now looks like this.');
  }
  function mineCards(){ for (const d of [...pre.querySelectorAll('.mine')]) d.remove(); for (const m of mine){ const d = xhCard({name:m.n, o:m.o, mine:m}), x = button('\u00d7', () => { mine = readMine().filter(q => q.n !== m.n); store(m.n + ' is deleted.', m); nameIn.focus(); }, 'del'); d.classList.add('mine'); x.title = 'Delete ' + m.n; x.setAttribute('aria-label', x.title); d.append(x); pre.append(d); } }
  const tune = el('h4'); paint(() => { const p = lit(); tune.textContent = p.o.xk === 'draw' && !p.n ? 'Your drawing' : 'Adjust ' + (p.n || p.name); });
  mineCards(); paint(() => { for (const d of pre.children) d.paint(); const m = mine.find(q => same(q.o)); save.disabled = !!m || XPRESETS.some(p => p.o.xk !== 'draw' && same(p.o)) && !nameIn.value.trim() && C().xc === o.def.xc; save.textContent = m ? 'Saved' : 'Save mine'; save.title = m ? 'This one is in the list as ' + m.n : ''; nameIn.placeholder = freeName(); unGone.hidden = !gone; });
  nameIn.oninput = () => repaint();
  /* drawing one */
  const drawing = drawingBox(el, {get:() => C().xp, color:() => C().xc, set:xp => o.set({xp}), live:xp => { for (const d of xhBox.children) d.innerHTML = crosshair({...C(), xp}); }}); paint(drawing.paint);
  const only = (r, ...shapes) => { paint(() => { r.hidden = !shapes.includes(C().xk); }); return r; };   // a control that only some shapes use
  const SW = {'#ffffff':'White', '#5dff7a':'Green', '#4de8ff':'Cyan', '#ffe94d':'Yellow', '#ff7ae0':'Pink', '#ff5a4a':'Red'}, sw = el('div', 'sw'), own = el('input'); sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Crosshair color');
  for (const h in SW){ const b = button('', () => o.set({xc:h})); b.title = SW[h]; b.setAttribute('aria-label', SW[h]); b.style.setProperty('--sw', h); sw.append(b); paint(() => b.setAttribute('aria-pressed', C().xc === h)); }
  own.type = 'color'; own.title = 'Any other color'; own.setAttribute('aria-label', 'Any other color'); own.oninput = () => o.set({xc:own.value}); sw.append(own); paint(() => { own.value = C().xc; });

  /* the keys */
  let waiting = null; const keyBox = el('div', 'keys'), keyMsg = el('small', 'keyMsg'); keyMsg.setAttribute('role', 'status');
  const stopKey = t => { waiting = null; keyMsg.textContent = t || ''; repaint(); };
  for (const a in ACTIONS){ const r = el('div'), b = button('', () => { if (waiting === a) return stopKey(); waiting = a; keyMsg.textContent = 'Press a key for ' + ACTIONS[a].toLowerCase() + '. Esc cancels.'; repaint(); }); b.dataset.a = a; r.append(el('span', '', ACTIONS[a]), b); keyBox.append(r); paint(() => { b.textContent = waiting === a ? 'Press a key\u2026' : keyName(C().keys[a]); b.setAttribute('aria-label', ACTIONS[a] + ': ' + b.textContent); b.classList.toggle('wait', waiting === a); }); }
  addEventListener('keydown', e => {
    if (!waiting || host.hidden) return; e.preventDefault(); e.stopImmediatePropagation();
    if (e.code === 'Escape') return stopKey(); const a = waiting;
    if (!goodKey(e.code)) return void (keyMsg.textContent = keyName(e.code) + ' is taken by the game or your browser. Pick another.');
    const keys = {...C().keys}, was = Object.keys(keys).find(k => keys[k] === e.code); if (was && was !== a) keys[was] = keys[a]; keys[a] = e.code;   // a key that is in use swaps places
    stopKey(was && was !== a ? ACTIONS[was] + ' is now ' + keyName(keys[was]) + '.' : ''); o.set({keys});
  }, true);

  const sens = slider('sens', 'Mouse sensitivity', .1, 4, .01, v => v.toFixed(2), 'In a duel, press [ or ] to lower or raise it without pausing.');
  { const n = el('input'); n.type = 'number'; n.min = .1; n.max = 4; n.step = .05; n.setAttribute('aria-label', 'Mouse sensitivity, exact value'); sens.replaceChild(n, sens.querySelector('output'));
    n.oninput = () => { const v = parseFloat(n.value); if (v >= .1 && v <= 4) o.set({sens:v}); }; n.onchange = () => { n.value = C().sens.toFixed(2); }; paint(() => { if (document.activeElement !== n) n.value = C().sens.toFixed(2); }); }

  const SECTIONS = [
    {id:'table', icon:'\u265A', name:'Board and room', kids:() => [
      choice('bg', 'Around the board', {study:'The study', plain:'My background'}, 'My background is the moving one you picked on the main site.'),
      choice('board', 'Board', names(o.boards), '', 'chips', boardChip), colors([['bl', 'Light squares'], ['bd', 'Dark squares']], c => c.board === 'own'),
      choice('set', 'Piece shapes', names(o.sets), '', 'chips', setChip), ownBoard,
      choice('fin', 'Piece colors', names(o.finishes), 'Your enemies wear them in duels too. Online, only you see your choice.', 'chips', pieceChip, v => v === 'wood' && !!o.sets[C().set].own.grain), colors([['pw', 'White pieces'], ['pb', 'Black pieces']], c => c.fin === 'own'),
      toggle('letters', 'Letters and numbers on the edge'), toggle('trophies', 'Captured pieces stand next to the board', 'Only in the study.'), toggle('dots', 'Show where a piece can go'), toggle('lastmv', 'Mark the last move'),
      row('View', 'Drag to turn the board, scroll to zoom. Your view is remembered.', button('Reset the view', o.act.view))]},
    {id:'cross', icon:'\u2295', name:'Crosshair', mouse:true, kids:() => [xhBox, pre, tune,
      only(drawing.box, 'draw'), row('Color', '', sw), only(slider('xs', 'Size', 8, 64, 1, v => v + ' px'), 'ring', 'cross', 'tee', 'box', 'chev', 'qq'), only(slider('xg', 'Gap', 0, 40, 1, v => v + ' px'), 'ring', 'cross', 'tee', 'box'), only(slider('xw', 'Thickness', 1, 8, .5, v => v + ' px'), 'ring', 'cross', 'tee', 'box', 'chev'),
      only(slider('xd', 'Middle dot', 0, 12, 1, v => v ? v + ' px' : 'Off'), 'ring', 'cross', 'tee', 'box', 'chev', 'none', 'qq'), slider('xa', 'Strength', 20, 100, 5, v => v + '%'), toggle('xo', 'Black outline', 'Helps against bright walls.'), row('Keep it', 'It joins the list at the top. Use the name of a saved one to replace it.', saveRow)]},
    {id:'aim', icon:'\u2316', name:'Aim and keys', mouse:true, kids:() => [sens, toggle('invert', 'Invert up and down'), slider('fov', 'Field of view', 50, 100, 1, v => v + '\u00b0'), choice('zhold', 'Scope', {hold:'Hold', toggle:'Press once'}, 'The bishop\u2019s rifles have one. You walk slower while you look through it.'), choice('rclick', 'Right click with a rifle', {scope:'Scope', ability:'Dash'}, 'Both also have their own key below.'), slider('zs', 'Mouse speed in the scope', 30, 200, 5, v => v + '%', '100% follows your mouse sensitivity.'), row('Keys', '', keyBox), keyMsg, row('', 'In duels and matches, 1, 2, 3 and the mouse wheel change guns. Left click fires, and right click uses your ability too, except with a rifle that has a scope.', button('Back to the usual keys', () => o.set({keys:{...KEYS}})))]},
    {id:'duel', icon:'\u2694', name:'Duels', kids:() => [choice('bot', 'Bot difficulty', names(o.bots), 'Changes its chess and its aim. Online games are not affected.'), choice('arena', 'Arena', {any:'Surprise me', ...o.arenas}, 'Online the arena is always random, and the same for both of you.'), weapons(), toggle('marks', 'Hit markers and damage numbers'), toggle('killcam', 'Killcam after each duel'), choice('finw', 'Finishers', {end:'End of a match', all:'After every duel', off:'Never'}, 'In a game of chess, the end of the match is when a king falls. Pick yours in the Locker.'), toggle('chat', 'Pings and quick messages', 'What your team points at and says in team matches. Off means silence, in both directions.'), choice('typed', 'Typed chat', {all:'Everyone', team:'Only my team', off:'Off'}, 'Who you hear and talk to when you play real people. Enter opens it. In team matches that is for your team, and Shift+Enter for everyone, and the pause menu lets you mute somebody. If the main site\u2019s chat isn\u2019t set to full, this stays off too.'), toggle('shake', 'Gun sway and screen shake', 'Turn it off if it makes you queasy. Your aim is the same either way.'), toggle('voice', 'Announcer\u2019s voice', 'Uses a voice your computer already has. The words on the screen stay either way.'), toggle('sprays', 'Other people\u2019s sprays', 'The stickers they put on walls, also ones they made themselves. To hide just one person\u2019s, pause and press the button with their name.')]},
    {id:'show', icon:'\u263C', name:'Picture and sound', kids:() => [toggle('muted', 'Sound'), slider('vol', 'Volume', 0, 100, 5, v => C().muted ? 'Muted' : v + '%'), toggle('music', 'Music on the main screen', 'Quiet, and only there.'), slider('light', 'Light in the study', 60, 160, 5, v => v + '%'), choice('motion', 'Fire, rain and sparks', {auto:'Auto', on:'Moving', off:'Still'}, 'Auto stops them if your computer can\u2019t keep up.'), toggle('shadows', 'Shadows on the board'), ...(o.mouse ? [choice('home', 'Behind the main screen', {fight:'Bots fighting', still:'A still picture', board:'The chessboard'}, 'The fight turns into a still picture if your computer can\u2019t keep up.')] : []), choice('gfx', 'Picture quality', {auto:'Auto', sharp:'Always sharp', fast:'Always fast'}, 'Auto softens the picture only if your computer can\u2019t keep up.')]}
  ].filter(s => o.mouse || !s.mouse);

  const nav = el('nav'), body = el('div', 'sBody'), foot = el('div', 'sFoot'), title = el('h2', '', 'Settings'), pages = {}; title.id = 'setT'; nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', 'Settings');
  let now = SECTIONS[0].id;
  for (const s of SECTIONS){
    const b = button('', () => go(s.id)), p = el('section'); b.setAttribute('role', 'tab'); b.id = 'tab-' + s.id; const ic = el('i', '', s.icon + '\uFE0E'); ic.setAttribute('aria-hidden', 'true'); b.append(ic, el('span', '', s.name)); nav.append(b);
    p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', b.id); p.append(el('h3', '', s.name), ...s.kids()); body.append(p); pages[s.id] = [b, p];
  }
  nav.onkeydown = e => { const d = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[e.code]; if (!d) return; e.preventDefault(); const a = [...nav.children], n = a[(a.indexOf(document.activeElement) + d + a.length) % a.length]; n.click(); n.focus(); };
  function go(id){ now = id; waiting = null; keyMsg.textContent = ''; for (const k in pages){ const on = k === id; pages[k][0].setAttribute('aria-selected', on); pages[k][0].tabIndex = on ? 0 : -1; pages[k][1].hidden = !on; } body.scrollTop = 0; repaint(); }
  const range = button('Try it in practice', o.act.range), reset = button('Reset this page', () => {
    const keep = {table:['bg', 'board', 'bl', 'bd', 'fin', 'pw', 'pb', 'set', 'letters', 'trophies', 'dots', 'lastmv'], cross:XKEYS, aim:['sens', 'invert', 'fov', 'zhold', 'rclick', 'zs', 'keys'], duel:['bot', 'arena', 'rule', 'marks', 'killcam', 'finw', 'chat', 'typed', 'shake', 'voice', 'sprays'], show:['muted', 'vol', 'music', 'light', 'motion', 'shadows', 'home', 'gfx']}[now];
    o.set(Object.fromEntries(keep.map(k => [k, o.def[k]])));
  });
  foot.append(button('Done', o.act.done, 'go'), range, reset); const side = el('div', 'sSide'); side.append(title, nav); const main = el('div', 'sMain'); main.append(body, foot); const card = el('div', 'sPage'); card.append(side, main); host.append(card);
  function repaint(){ for (const f of painters) f(); range.hidden = !o.mouse || !o.canRange(); }
  go(now);
  return {paint:repaint, go, focus:() => pages[now][0].focus(), width:() => card.getBoundingClientRect().width};
}
