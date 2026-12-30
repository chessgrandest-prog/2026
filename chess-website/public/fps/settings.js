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
export function crosshair(c, hit, open = 0){   // the picture itself, as SVG. hit: the color to show instead of its own, open: how many pixels its parts are pushed outwards
  const S = 80, m = S / 2, r = c.xs / 2 + open, g = Math.min(c.xg / 2, c.xs / 2 - 1) + open, w = c.xw, col = hit || c.xc, big = open && (c.xk === 'draw' || c.xk === 'qq') ? `;transform:scale(${1 + open / 45})` : ''; let d = '', extra = '';
  if (c.xk === 'draw') return `<svg viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" aria-hidden="true" style="opacity:${hit ? 1 : c.xa / 100}${big}">${drawnSvg(c.xp, S, c.xc, hit, c.xo)}</svg>`;
  if (c.xk === 'cross' || c.xk === 'tee') for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ if (c.xk === 'tee' && y < 0) continue; d += `M${m + x * Math.max(g, 0)} ${m + y * Math.max(g, 0)}L${m + x * r} ${m + y * r}`; }
  if (c.xk === 'chev') { const q = c.xs / 2; d = `M${m - q * .7} ${m + open + q * .8}L${m} ${m + open}L${m + q * .7} ${m + open + q * .8}`; }
  if (c.xk === 'box') for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) d += `M${m + x * Math.max(g, 0)} ${m + y * r}L${m + x * r} ${m + y * r}L${m + x * r} ${m + y * Math.max(g, 0)}`;
  if (c.xk === 'ring') extra = o => { const q = r - w / 2, len = 2 * Math.PI * q, cut = Math.min(c.xg * q / (q - open), len / 4 - 1); return `<circle cx="${m}" cy="${m}" r="${q}" ${cut > 0 ? `stroke-dasharray="${len / 4 - cut} ${cut}" stroke-dashoffset="${-cut / 2}"` : ''} ${o}/>`; };
  if (c.xk === 'qq') extra = o => `<text x="${m}" y="${m}" text-anchor="middle" dominant-baseline="central" font-family="Georgia,serif" font-weight="700" font-size="${c.xs * 1.15}" ${o}>??</text>`;
  const ink = (color, more) => (d ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w + more}" stroke-linecap="${more ? 'square' : 'butt'}" stroke-linejoin="miter"/>` : '')
    + (extra ? extra(c.xk === 'qq' ? `fill="${color}" stroke="${color}" stroke-width="${more}" stroke-linejoin="round"` : `fill="none" stroke="${color}" stroke-width="${w + more}"`) : '')
    + (c.xd ? `<circle cx="${m}" cy="${m}" r="${c.xd / 2 + more / 2}" fill="${color}"/>` : '');
  return `<svg viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" aria-hidden="true" style="opacity:${hit ? 1 : c.xa / 100}${big}">${c.xo ? ink('#000', 2) : ''}${ink(col, 0)}</svg>`;
}

/* ---------- keys ---------- */
export const ACTIONS = {f:'Forward', b:'Back', l:'Left', r:'Right', jump:'Jump', ab:'Ability', rl:'Reload', ping:'Ping', chat:'Quick message', use:'Use', toss:'Throw', hand:'Giant hand', scope:'Scope', spray:'Spray', look:'Show off your gun', duck:'Crouch and slide', shove:'Shove', taunt:'Taunt'};
export const KEYS = {f:'KeyW', b:'KeyS', l:'KeyA', r:'KeyD', jump:'Space', ab:'KeyE', rl:'KeyR', ping:'KeyQ', chat:'KeyT', use:'KeyF', toss:'KeyG', hand:'KeyV', scope:'KeyC', spray:'KeyB', look:'KeyX', duck:'ShiftLeft', shove:'KeyZ', taunt:'KeyH'};
const TAKEN = /^(Escape|Bracket(Left|Right)|Digit[1-6]|Meta.*|F\d+|Enter)$/;   // used by the game or the browser
export const MOUSE = {1:'MouseMiddle', 3:'MouseBack', 4:'MouseForward'};   // the buttons of a mouse that can be a key
export const goodKey = c => typeof c === 'string' && /^[A-Za-z0-9]{1,24}$/.test(c) && !TAKEN.test(c);
export function fullKeys(o){   // the saved keys, or the usual ones if they are damaged. Keys saved before something new came along get one for it that is still free
  if (!o || typeof o !== 'object') return {...KEYS}; const r = {}; for (const k in KEYS) if (o[k] !== undefined) r[k] = o[k]; if (r.toss === undefined && r.hand === 'KeyG') delete r.hand;   // G was the hand's before there was anything to throw
  for (const k of ['rl', 'ping', 'chat', 'use', 'toss', 'hand', 'scope', 'spray', 'look', 'duck', 'shove', 'taunt']) if (r[k] === undefined) r[k] = [KEYS[k], 'KeyF', 'KeyG', 'KeyV', 'KeyC', 'KeyX', 'KeyZ', 'KeyB', 'KeyH', 'KeyN', 'KeyY', 'KeyU', 'KeyJ', 'KeyK', 'KeyL', 'KeyP', 'KeyI', 'KeyO', 'KeyM', 'CapsLock', 'ControlLeft', 'Comma', 'Period'].find(c => !Object.values(r).includes(c));
  const v = Object.keys(KEYS).map(k => r[k]); return v.every(goodKey) && new Set(v).size === v.length ? r : {...KEYS};
}
export function moreKeys(o, keys){   // the second keys: only for real actions, and never one that already does something
  const r = {}, used = new Set(Object.values(keys)); if (o && typeof o === 'object') for (const a in ACTIONS) if (goodKey(o[a]) && !used.has(o[a])){ r[a] = o[a]; used.add(o[a]); } return r;
}
export const keyName = c => ({Space:'Space', ArrowUp:'\u2191', ArrowDown:'\u2193', ArrowLeft:'\u2190', ArrowRight:'\u2192', ShiftLeft:'Left Shift', ShiftRight:'Right Shift', Comma:',', Period:'.', Slash:'/', Semicolon:';', Quote:"'", Backquote:'`', Minus:'-', Equal:'=', Backslash:'\\', CapsLock:'Caps Lock', ControlLeft:'Left Ctrl', ControlRight:'Right Ctrl', AltLeft:'Left Alt', AltRight:'Right Alt', MouseMiddle:'Middle click', MouseBack:'Mouse back', MouseForward:'Mouse forward'})[c] || c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');

/* ---------- the same aim as in another game ----------
   How many degrees one step of the mouse turns you at sensitivity 1. Checked against two converters (miniwebtool.com and recharge.com) in December 2026; Minecraft has a curve instead.
   For anything that isn't here there is the distance: how far you move the mouse for a full turn. */
const TURN = .0022 * 180 / Math.PI;   // ours, LOOK in game.js
const GAMES = {
  val:{name:'Valorant', f:v => v * .07, eg:.4}, cs:{name:'Counter-Strike, Apex Legends', f:v => v * .022, eg:1.5}, fort:{name:'Fortnite (in %)', f:v => v * .005555, eg:8}, ow:{name:'Overwatch, Call of Duty', f:v => v * .0066, eg:5},
  r6:{name:'Rainbow Six Siege', f:v => v * .00573, eg:10}, mc:{name:'Minecraft Java (in %)', f:v => (v / 200 * .6 + .2) ** 3 * 1.2, eg:100}, cm:{name:'Any other game', eg:30}
};
export const sameAim = (game, v, dpi) => { const d = game === 'cm' ? 360 / (v / 2.54 * dpi) : GAMES[game].f(v); return d / TURN; };

/* ---------- the page ----------
   o: {cfg(), set(changes, typing), def, bots, arenas, boards, finishes, mouse, act:{done, range, view, sound}} */
export function settingsPage(host, o){
  const painters = [], paint = f => painters.push(f), C = o.cfg;
  const row = (label, note, ...kids) => { const r = el('div', 'sRow'); if (label) r.append(el('b', 'sName', label)); r.append(...kids); if (note) r.append(el('small', '', note)); return r; };
  let ids = 0;
  const slider = (k, label, min, max, step, show, note) => {
    const i = el('input'), out = el('output'), r = row('', note, i, out), l = el('label', 'sName', label); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.id = 'st' + ++ids; l.htmlFor = out.htmlFor = i.id; r.prepend(l);
    i.oninput = () => o.set(/^v[olgambs]+$/.test(k) ? {[k]:+i.value, muted:false} : {[k]:+i.value}); const try_ = {vol:o.act.sound, vg:o.act.gun, va:o.act.voice}[k]; if (try_) i.onchange = try_; paint(() => { i.value = C()[k]; out.textContent = show ? show(C()[k]) : C()[k]; }); return r;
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

  const palChip = v => { const p = o.pals[v], c = el('i', 'chip pal'); for (const k of ['a', 'b', 'e']){ const d = el('i'); d.style.background = v === 'own' ? C()['c' + k] : p[k]; c.append(d); } return c; }, part = v => C().muted ? 'Muted' : v ? v + '%' : 'Off';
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

  /* the keys: two for everything. The second one may be empty */
  let waiting = null; const keyBox = el('div', 'keys'), keyMsg = el('small', 'keyMsg'); keyMsg.setAttribute('role', 'status');   // waiting: [action, 'keys' or 'keys2']
  const stopKey = t => { waiting = null; keyMsg.textContent = t || ''; repaint(); }, isWaiting = (a, set) => !!waiting && waiting[0] === a && waiting[1] === set;
  keyBox.append(el('b', '', ''), el('b', '', 'Key'), el('b', '', 'Second key'));
  for (const a in ACTIONS){ keyBox.append(el('span', '', ACTIONS[a])); for (const set of ['keys', 'keys2']){ const b = button('', () => { if (isWaiting(a, set)) return stopKey(); waiting = [a, set]; keyMsg.textContent = 'Press a key or an extra mouse button for ' + ACTIONS[a].toLowerCase() + '. Esc cancels' + (set === 'keys2' && C().keys2[a] ? ', Backspace takes the second key away.' : '.'); repaint(); }); b.dataset.a = a; b.dataset.set = set; keyBox.append(b);
    paint(() => { const c = C()[set][a]; b.textContent = isWaiting(a, set) ? 'Press a key\u2026' : c ? keyName(c) : '\u2013'; b.setAttribute('aria-label', ACTIONS[a] + (set === 'keys2' ? ', second key: ' : ': ') + (isWaiting(a, set) ? b.textContent : c ? keyName(c) : 'none')); b.classList.toggle('wait', isWaiting(a, set)); b.classList.toggle('none', !c); }); } }
  const CARE = c => /^Control/.test(c) ? 'Careful with Ctrl: held together with W it closes the tab, and with T it opens a new one. No game in a browser can stop that, but this one asks before it closes, and in full screen (Fight screen page) both are safe.' : '';
  function bind(c){
    const [a, set] = waiting; if (!goodKey(c)) return void (keyMsg.textContent = keyName(c) + ' is taken by the game or your browser. Pick another.');
    const all = {keys:{...C().keys}, keys2:{...C().keys2}}, mine = all[set][a]; let text = '';
    for (const s of ['keys', 'keys2']) for (const k in all[s]) if (all[s][k] === c && !(k === a && s === set)){ if (mine) all[s][k] = mine; else if (s === 'keys2') delete all[s][k]; else return void (keyMsg.textContent = keyName(c) + ' is already the key for ' + ACTIONS[k].toLowerCase() + '. Change that one first.'); text = mine ? ACTIONS[k] + ' is now ' + keyName(mine) + '.' : ACTIONS[k] + ' has no second key any more.'; }   // a key that is in use swaps places
    all[set][a] = c; stopKey([text, CARE(c)].filter(Boolean).join(' ')); o.set(all);
  }
  addEventListener('keydown', e => {
    if (!waiting || host.hidden) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
    if (e.code === 'Escape') return stopKey(); if (e.code === 'Backspace' && waiting[1] === 'keys2'){ const k = {...C().keys2}; delete k[waiting[0]]; stopKey(); return o.set({keys2:k}); } bind(e.code);
  }, true);
  for (const ev of ['mousedown', 'mouseup']) addEventListener(ev, e => { if (!MOUSE[e.button] || host.hidden) return; e.preventDefault(); if (waiting && ev === 'mousedown') bind(MOUSE[e.button]); }, true);   // going back a page is not what you meant

  const sens = slider('sens', 'Mouse sensitivity', .05, 4, .01, v => v.toFixed(2), 'In a duel, press [ or ] to lower or raise it without pausing.'), nice = v => String(+v.toFixed(v < 1 ? 3 : 2));
  { const n = el('input'); n.type = 'number'; n.min = .01; n.max = 8; n.step = .01; n.setAttribute('aria-label', 'Mouse sensitivity, exact value'); sens.replaceChild(n, sens.querySelector('output'));
    n.oninput = () => { const v = parseFloat(n.value); if (v >= .01 && v <= 8) o.set({sens:v}); }; n.onchange = () => { n.value = nice(C().sens); }; paint(() => { if (document.activeElement !== n) n.value = nice(C().sens); }); }
  /* the number from another game */
  const bring = () => {
    const g = el('select'), v = el('input'), dpi = el('input'), dl = el('label', 'bDpi', 'Mouse DPI '), use = button('Use it', () => { const s = calc(); if (s){ o.set({sens:s}); out.textContent = 'Done. The same movement of your mouse now turns you just as far.'; } }), out = el('small', 'bSay'), box = el('div', 'bring'); out.setAttribute('role', 'status');
    for (const k in GAMES) g.append(new Option(GAMES[k].name, k)); g.setAttribute('aria-label', 'The other game'); v.type = dpi.type = 'number'; v.min = 0; v.step = 'any'; dpi.min = 50; dpi.value = 800; dl.append(dpi);
    const calc = () => { const s = sameAim(g.value, parseFloat(v.value), parseFloat(dpi.value)); return s > 0 && isFinite(s) ? Math.min(8, Math.max(.01, Math.round(s * 1000) / 1000)) : 0; };
    const show = () => { const cm = g.value === 'cm', s = calc(); dl.hidden = !cm; v.placeholder = cm ? 'cm, e.g. 30' : 'e.g. ' + GAMES[g.value].eg; v.setAttribute('aria-label', cm ? 'Centimeters your mouse moves for a full turn' : 'Your sensitivity there'); use.disabled = !s; out.textContent = s ? 'That is ' + nice(s) + ' here.' : cm ? 'Measure how many centimeters your mouse moves for one full turn in that game.' : 'Type the number you have there.'; };
    g.onchange = v.oninput = dpi.oninput = show; show(); box.append(g, v, dl, use, out); return row('Bring your sensitivity', '', box);
  };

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
      only(slider('xd', 'Middle dot', 0, 12, 1, v => v ? v + ' px' : 'Off'), 'ring', 'cross', 'tee', 'box', 'chev', 'none', 'qq'), slider('xa', 'Strength', 20, 100, 5, v => v + '%'), toggle('xo', 'Black outline', 'Helps against bright walls.'), toggle('xr', 'Opens up while you shoot', 'As far as the shots of your gun spread.'), toggle('xe', 'Changes color over an enemy', 'To the color of enemies, on the page Fight screen.'), row('Keep it', 'It joins the list at the top. Use the name of a saved one to replace it.', saveRow)]},
    {id:'aim', icon:'\u2316', name:'Aim and keys', mouse:true, kids:() => [sens, bring(), toggle('invert', 'Invert up and down'), slider('fov', 'Field of view', 50, 100, 1, v => v + '\u00b0'), choice('zhold', 'Scope', {hold:'Hold', toggle:'Press once'}, 'The bishop\u2019s rifles have one. You walk slower while you look through it.'), choice('rclick', 'Right click with a rifle', {scope:'Scope', ability:'Dash'}, 'Both also have their own key below.'), slider('zs', 'Mouse speed in the scope', 30, 200, 5, v => v + '%', '100% follows your mouse sensitivity.'), choice('chold', 'Crouch', {hold:'Hold', toggle:'Press once'}, 'Nobody hears you and you aim a little better, but you are slow. Press it while you run to slide. If Windows asks about Sticky Keys when you tap Shift five times, say no and turn that shortcut off, or pick another key below.'), row('Keys', '', keyBox), keyMsg, row('', 'In duels and matches, 1, 2, 3 and the mouse wheel change guns. Left click fires, and right click uses your ability too, except with a rifle that has a scope.', button('Back to the usual keys', () => o.set({keys:{...KEYS}, keys2:{...o.def.keys2}})))]},
    {id:'hud', icon:'\u25A3', name:'Fight screen', mouse:true, kids:() => [slider('hud', 'Size of everything on the screen', 70, 150, 5, v => v + '%', 'It grows with your window by itself. This is on top of that.'),
      choice('pal', 'Colors of teams and enemies', names(o.pals), 'Red-green and Blue-yellow are for people who can\u2019t tell those two apart. Teams are called what they look like on your screen, so a friend may call yours something else. In a match, some of it changes when the next one starts.', 'chips', palChip), colors([['ca', 'First team'], ['cb', 'Second team'], ['ce', 'Enemies']], c => c.pal === 'own'),
      toggle('marks', 'Hit markers and damage numbers'), toggle('sway', 'Gun sway', 'The gun moves along when you walk and turn.'), toggle('shake', 'Screen shake', 'When you are hit, and when you land. Your aim is the same either way.'), toggle('seen', 'Show footsteps on the screen', 'Marks around the crosshair for steps, landings and reloads you could hear. For playing without sound.'), toggle('map', 'Small map in the corner', 'On the three big maps, with the flags and your own team on it. Never an enemy.'), toggle('perf', 'Show frame rate and ping', 'In the corner, during fights. Ping is only there online.'), toggle('full', 'Full screen during fights', 'Esc brings your browser back.')]},
    {id:'duel', icon:'\u2694', name:'Duels', kids:() => [choice('bot', 'Bot difficulty', names(o.bots), 'Changes its chess and its aim. The last one gets better when you win and worse when you lose, until you win about half. Online games are not affected.'), choice('arena', 'Arena', {any:'Surprise me', ...o.arenas}, 'In chess, whoever attacks picks the place, and this is what is picked at first. Online it starts out random.'), weapons(), toggle('killcam', 'Killcam', 'After each duel, and while you wait to come back in a match with more people. Click to skip it.'), choice('finw', 'Finishers', {end:'End of a match', all:'After every duel', off:'Never'}, 'In a game of chess, the end of the match is when a king falls. Pick yours in the Locker.'), toggle('chat', 'Pings and quick messages', 'What your team points at and says in team matches. Off means silence, in both directions.'), choice('typed', 'Typed chat', {all:'Everyone', team:'Only my team', off:'Off'}, 'Who you hear and talk to when you play real people. Enter opens it. In team matches that is for your team, and Shift+Enter for everyone, and the pause menu lets you mute somebody. If the main site\u2019s chat isn\u2019t set to full, this stays off too.'), toggle('badge', 'Show your rank to others', 'The ranked badge next to your name in rooms, chat and the kill feed. Only people you play with see it, and only while you have a rank.'), toggle('skins', 'Other people\u2019s painted pieces', 'Off: everybody is plain black or white again, or the color of their team.'), toggle('sprays', 'Other people\u2019s sprays', 'The stickers they put on walls, also ones they made themselves. To hide just one person\u2019s, pause and press the button with their name.')]},
    {id:'show', icon:'\u263C', name:'Picture and sound', kids:() => [toggle('muted', 'Sound'), slider('vol', 'Everything', 0, 100, 5, v => C().muted ? 'Muted' : v + '%'), slider('vg', 'Guns and effects', 0, 100, 5, part), slider('va', 'Announcer', 0, 100, 5, part), toggle('voice', 'The announcer says it out loud', 'With a voice your computer already has. The words on the screen stay either way.'), slider('vm', 'Music', 0, 100, 5, part), toggle('music', 'Music on the main screen', 'Quiet, and only there.'), slider('light', 'Light in the study', 60, 160, 5, v => v + '%'), choice('motion', 'Fire, rain and sparks', {auto:'Auto', on:'Moving', off:'Still'}, 'Auto stops them if your computer can\u2019t keep up.'), toggle('shadows', 'Shadows on the board'), ...(o.mouse ? [choice('home', 'Behind the main screen', {fight:'Bots fighting', still:'A still picture', board:'The chessboard'}, 'The fight turns into a still picture if your computer can\u2019t keep up.')] : []), choice('gfx', 'Picture quality', {auto:'Auto', sharp:'Always sharp', fast:'Always fast'}, 'Auto softens the picture only if your computer can\u2019t keep up.')]}
  ].filter(s => o.mouse || !s.mouse);

  const nav = el('nav'), body = el('div', 'sBody'), foot = el('div', 'sFoot'), title = el('h2', '', 'Settings'), pages = {}; title.id = 'setT'; nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', 'Settings');
  let now = SECTIONS[0].id;
  for (const s of SECTIONS){
    const b = button('', () => go(s.id)), p = el('section'); b.setAttribute('role', 'tab'); b.id = 'tab-' + s.id; const ic = el('i', '', s.icon + '\uFE0E'); ic.setAttribute('aria-hidden', 'true'); b.append(ic, el('span', '', s.name)); nav.append(b);
    p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', b.id); p.append(el('h3', '', s.name), ...s.kids()); body.append(p); pages[s.id] = [b, p];
  }
  nav.onkeydown = e => { const d = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[e.code]; if (!d) return; e.preventDefault(); const a = [...nav.children], n = a[(a.indexOf(document.activeElement) + d + a.length) % a.length]; n.click(); n.focus(); };
  function go(id){ now = id; waiting = null; keyMsg.textContent = ''; for (const k in pages){ const on = k === id; pages[k][0].setAttribute('aria-selected', on); pages[k][0].tabIndex = on ? 0 : -1; pages[k][1].hidden = !on; } body.scrollTop = 0; repaint(); if (!host.hidden) o.go(id); }
  const range = button('Try it in practice', o.act.range), reset = button('Reset this page', () => {
    const keep = {table:['bg', 'board', 'bl', 'bd', 'fin', 'pw', 'pb', 'set', 'letters', 'trophies', 'dots', 'lastmv'], cross:[...XKEYS, 'xr', 'xe'], aim:['sens', 'invert', 'fov', 'zhold', 'chold', 'rclick', 'zs', 'keys', 'keys2'], hud:['hud', 'pal', 'ca', 'cb', 'ce', 'marks', 'seen', 'sway', 'shake', 'map', 'perf', 'full'], duel:['bot', 'arena', 'rule', 'killcam', 'finw', 'chat', 'typed', 'badge', 'sprays', 'skins'], show:['muted', 'vol', 'vg', 'vs', 'vb', 'va', 'voice', 'vm', 'music', 'fmusic', 'light', 'motion', 'shadows', 'home', 'gfx']}[now];
    o.set(Object.fromEntries(keep.map(k => [k, o.def[k]])));
  });
  foot.append(button('Done', o.act.done, 'go'), range, reset); const side = el('div', 'sSide'); side.append(title, nav); const main = el('div', 'sMain'); main.append(body, foot); const card = el('div', 'sPage'); card.append(side, main); host.append(card);
  function repaint(){ for (const f of painters) f(); range.hidden = !o.mouse || !o.canRange(); }
  go(now);
  return {paint:repaint, go, now:() => now, focus:() => pages[now][0].focus(), width:() => card.getBoundingClientRect().width};
}
