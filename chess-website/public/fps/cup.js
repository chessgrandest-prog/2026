import * as THREE from 'three';
import { $, A, T, clamp, duel, player, mode, GLYPH, EXTRA, sfx, announcer, redraw, NAMES } from './game.js';
import { room, ME, all, say, feed, rows, num, sideColor, rise, down, clearBody, swapRow, finish, cupArena, options } from './ffa.js';
import { makeNav } from './nav.js'; import { stepThrows } from './throws.js'; import { hearAll } from './hearing.js'; import { xray } from './streaks.js';
import { line } from './announce.js'; import { named } from './badge.js'; import { watched, watchFrom } from './watch.js';
/* Blunderground, the Duel cup: a bracket for three to eight, everybody else a bot or a bye. One of the kinds of match in ffa.js, which still does the shooting, the seats and the messages.

   ONE ARENA, FOUR COPIES   All the pairs of a round fight at the same moment and in the same arena, but each pair in a copy of its own (LAYERS): its own walls of the
     rooks, its own things in the air, its own group in the scene. You see and hear the copy you are in, or the one you are watching, and nothing of the others.
     inLayer(n, f) runs f as if copy n was the only one. While that is not the copy on the screen A.dark is on, and then nothing sparks or makes a sound.
     Whatever puts something into the arena on behalf of a seat has to do it through forSeat(seat, f).
   THE HOST DECIDES   The state C goes to everybody after every change (t: 'cup'), whole, so whoever takes over as the host or comes back late knows all of it.

   C: {r: which round, st: 'show' (the bracket is on the screen) or 'play', t: seconds left of it, L: [[match, ...], ...] one list per round, nm: [[name, piece]] per seat as it was at the start, th, as: arena and its seed}
   match: {a, b: seats, or -1 for nobody, w: [duels won], win: -1, 0 or 1, ph: 'wait', 'pick' (between two duels), 'duel', 'after' (it is decided) or 'done', t: seconds left of that, n: how many duels so far, no: seconds somebody didn't show up, by: [who called a, who called b]}
   Nothing at the top level may use game.js. */
const SHOW = [8, 7, 9], PICK = 4.2, DUEL = 60, LATE = 15, AFTER = 3.4, NOSHOW = 20, EVEN = .04, MAXR = 3;   // SHOW: seconds the bracket is up: at first, between two rounds, before the final. LATE: the last seconds of a duel, when both see each other. NOSHOW: how long we wait for somebody. EVEN: a difference in health that is no difference
const FIRST = [0, 4, 2, 6, 1, 5, 3, 7], OPP = [[[-9.6, -9.6], [9.6, 9.6]], [[-9.6, 9.6], [9.6, -9.6]], [[0, -10], [0, 10]], [[-10, 0], [10, 0]]];
let C = null, D = null, now = -1, view = 0, mine = {n:0, hit:0}, held = false, told = {};
const seats = () => room().seats, host = () => !!room() && room().host;
export const cupOn = () => !!C && !!room() && !!room().M && !!room().M.K.cup;

/* ---------- the copies of the arena ---------- */
export function layers(seed){   // a new arena is up: four copies of it
  const a = A, base = [...a.boxes], real = a.addBox, whole = a.boxes, drop = function (...l){ for (const o of l) if (o.parent) THREE.Object3D.prototype.remove.call(o.parent, o); return this; }; a.sc.remove = drop; now = -1; view = 0; a.dark = false; a.cupSeed = seed;
  D = [0, 1, 2, 3].map(i => { const g = new THREE.Group(), q = {g, sc:a.sc, a, boxes:[...base], tossed:[]}; g.remove = drop; g.visible = i === 0; a.sc.add(g); q.nav = makeNav({half:a.half, get boxes(){ return q.boxes; }}); return q; });
  a.addBox = (...x) => { const b = real(...x), q = D[now < 0 ? view : now]; whole.splice(whole.indexOf(b), 1); q.boxes.push(b); q.g.add(b.mesh); return b; }; wear(view);
}
function wear(n){ const q = D[n]; A.boxes = q.boxes; A.tossed = q.tossed; A.nav = q.nav; }
export function inLayer(n, f){
  if (!D || !A || D[0].a !== A || n < 0 || n === now) return f(); const a = A, was = [now, a.boxes, a.tossed, a.nav, a.sc, a.dark]; now = n; wear(n); a.sc = D[n].g; a.dark = n !== view;
  try { return f(); } finally { [now, a.boxes, a.tossed, a.nav, a.sc, a.dark] = was; }
}
export const forSeat = (i, f) => { const n = C ? layerOf(i) : -1; return n < 0 ? f() : inLayer(n, f); };
function look(n){ if (!D || !A || D[0].a !== A || n < 0 || n === view) return; view = n; D.forEach((q, i) => { q.g.visible = i === n; }); wear(n); if (now < 0) A.dark = false; redraw(); }
function sweep(){ if (D && A && D[0].a === A) for (const q of D){ for (const t of q.tossed) A.sc.remove(t.g); q.tossed.length = 0; q.boxes = q.boxes.filter(b => !b.exp || (A.sc.remove(b.mesh), false)); } if (D && A) wear(view); }   // between two rounds nothing stays behind

/* ---------- who against whom ---------- */
const cur = () => C && C.L[C.r] || [], sideOf = (m, i) => m.a === i ? 0 : m.b === i ? 1 : -1, seatAt = (m, s) => s ? m.b : m.a;
const layerOf = i => i < 0 ? -1 : cur().findIndex(m => sideOf(m, i) >= 0), matchOf = i => i < 0 ? null : cur().find(m => sideOf(m, i) >= 0) || null;
const busy = m => !!m && m.ph !== 'done' && !m.bye, last = () => C.r === C.L.length - 1, goalOf = () => room().M.goal + (last() ? 1 : 0);   // the final takes one more
const title = r => ({1:'Final', 2:'Semi-finals', 3:'Quarter-finals'})[C.L.length - r] || 'Round ' + (r + 1);
export const cupIn = i => { const m = C && matchOf(i); return !!m && busy(m); };   // this seat still has something to do in this round
export const cupFoe = i => { const m = C && matchOf(i); return !m || m.ph !== 'duel' ? null : seats()[seatAt(m, 1 - sideOf(m, i))] || null; };
export const cupMay = (by, i) => { const m = matchOf(i); return !!m && m.ph === 'duel' && by !== i && sideOf(m, by) >= 0; };
export const sameLayer = i => now < 0 || layerOf(i) === now, inView = i => layerOf(i) === (now < 0 ? view : now), dueling = i => { const m = matchOf(i); return !!m && !m.bye && m.ph !== 'done'; };
export const cupSpot = i => { const m = matchOf(i), s = Math.max(0, m ? sideOf(m, i) : 0), l = OPP.filter(p => p.every(q => A.nav.free(q[0], q[1]))), p = (l.length ? l : OPP)[((m ? m.n : 0) + C.r + layerOf(i) + OPP.length) % (l.length || OPP.length)]; return p[s]; };
const nameOf = i => i < 0 ? '' : seats()[i] && !seats()[i].fresh ? seats()[i].name : C.nm[i] ? C.nm[i][0] : 'Nobody', pieceOf = i => seats()[i] ? seats()[i].own || seats()[i].t : C.nm[i] ? C.nm[i][1] : 'p';

/* ---------- the host ---------- */
const mix = l => l.map(x => [x, Math.random()]).sort((a, b) => a[1] - b[1]).map(x => x[0]), fresh = (a, b) => ({a, b, w:[0, 0], win:-1, ph:'wait', t:0, n:0, no:0, by:[0, 0]});
export function cupBegin(){   // the match starts: draw the bracket. People meet as late as possible, and where somebody has nobody to fight it is a bot if there is one
  const l = seats().map((s, i) => i).filter(i => seats()[i] && !seats()[i].fresh), order = [...mix(l.filter(i => !seats()[i].bot)), ...mix(l.filter(i => seats()[i].bot))], n = l.length > 4 ? 8 : 4, at = Array(n).fill(-1); (n === 8 ? FIRST : [0, 2, 1, 3]).forEach((p, k) => { if (k < order.length) at[p] = order[k]; });
  C = {r:0, st:'show', t:SHOW[0], L:[[]], nm:seats().map(s => s && [s.name, s.own || s.t]), th:A.theme, as:room().g.as || room().g.seed}; for (let k = 0; k < n; k += 2) C.L[0].push(met(at[k], at[k + 1])); for (let k = n / 4; k >= 1; k /= 2) C.L.push(Array.from({length:k}, () => fresh(-1, -1)));
  mine = {n:0, hit:0}; told = {}; send({k:'new'});
}
function met(a, b){ if (a < 0) [a, b] = [b, a]; const m = fresh(a, b); if (b < 0){ m.bye = 1; m.win = 0; m.ph = 'done'; } return m; }
const short = m => [m.a, m.b, m.w[0], m.w[1], m.win, 'wpdax'['wait pick duel after done'.split(' ').indexOf(m.ph)], Math.round(m.t * 10), m.n, m.bye ? 1 : 0, m.by[0], m.by[1]];
export const cupState = () => C && {r:C.r, st:C.st, l:Math.round(C.t * 10), L:C.L.map(q => q.map(short)), nm:C.nm, th:C.th, as:C.as};
function send(ev){ const m = {t:'cup', ...cupState(), ev}; all(m); happened(m.ev, true); }
function open(m){ m.ph = 'pick'; m.t = PICK; m.no = 0; }
const there = i => { const s = seats()[i]; return !!s && !s.fresh && s.in && !s.away; };
function step(m, j, dt){   // host: one match
  const R = room(), l = [m.a, m.b];
  if (m.ph === 'pick'){
    if (l.some(i => !seats()[i])) return through(m, j, seats()[m.a] ? 0 : 1, 'gone'); if ((m.t -= dt) > 0) return;
    if (!l.every(there)){ m.no += dt; if (m.no > NOSHOW) through(m, j, there(m.a) ? 0 : 1, 'gone'); return; }
    m.ph = 'duel'; m.t = quick() ? 30 : DUEL; m.n++; for (const i of l){ const s = seats()[i]; if (s.bot && m.n > 1 && s.dead && Math.random() < .5) s.t = 'pnbrqk'[Math.floor(Math.random() * 6)]; } send({k:'go', j}); for (const i of l) rise(i); return;
  }
  if (m.ph === 'duel'){
    m.t -= dt; const up = l.map(i => { const s = seats()[i]; return !!s && !s.dead && !!s.f && !s.away; }); if (!up[0] || !up[1]) return point(m, j, up[0] ? 0 : 1, 'left');
    if (m.t <= 0){ const h = l.map(i => seats()[i].f.hp / seats()[i].f.max), d = h[0] - h[1]; if (Math.abs(d) < EVEN && (m.even = (m.even || 0) + 1) < 3){ m.n--; open(m); for (const i of l){ seats()[i].dead = true; } return send({k:'even', j}); } point(m, j, Math.abs(d) < EVEN ? Math.random() < .5 ? 0 : 1 : d > 0 ? 0 : 1, Math.abs(d) < EVEN ? 'coin' : 'time'); }
    return;
  }
  if (m.ph === 'after' && (m.t -= dt) <= 0){ m.ph = 'done'; if (last()) return finish(); send({k:'done', j}); }
}
function point(m, j, s, how){   // host: side s won this duel. how: 'kill', or why otherwise
  m.w[s]++; m.even = 0; if (m.w[s] >= goalOf()){ m.win = s; m.ph = 'after'; m.t = last() ? 1.6 : AFTER; } else open(m); send({k:'won', j, s, how});
}
function through(m, j, s, how){ m.win = s; m.ph = 'after'; m.t = last() ? 1.6 : 2; send({k:'won', j, s, how}); }
export function cupKill(by, i){ const j = layerOf(i), m = cur()[j]; if (m && m.ph === 'duel' && !duel.over) point(m, j, sideOf(m, by), 'kill'); }   // host
const early = m => m.win < 0 && (!(m.w[0] + m.w[1]) || Math.max(...m.w) < goalOf() - 1);   // it is still a guess, until somebody is one duel away
const quick = () => !last() && !cur().some(m => busy(m) && [m.a, m.b].some(i => seats()[i] && !seats()[i].bot));   // only bots are left in this round
function skip(){   // host: nobody wants to watch bots for that long
  for (const m of cur()) if (busy(m)){ if (m.win < 0){ m.win = Math.random() < .5 ? 0 : 1; m.w[m.win] = goalOf(); } m.ph = 'done'; } if (last()) finish(); else send({k:'skip'});
}
const alone = () => !room().watch.length && !seats().some(s => s && s.c), maySkip = () => host() && alone() && !cupIn(room().me) && C.st === 'play';
export function called(i, m){   // host: seat i (or a watcher, w) says who wins match j. Not for whoever is in it
  const q = C && cur()[m.j | 0], s = m.s ? 1 : 0; if (!q || !busy(q) || q.win >= 0 || (i.seat >= 0 && sideOf(q, i.seat) >= 0)) return; const c = i.o.calls = i.o.calls && i.o.calls.C === C.L ? i.o.calls : {C:C.L}, k = C.r + ':' + (m.j | 0); if (c[k] !== undefined || !early(q)) return; c[k] = s; q.by[s]++; send({k:'call', j:m.j | 0});
}

/* ---------- everybody ---------- */
const PH = {w:'wait', p:'pick', d:'duel', a:'after', x:'done'};
export function cupGot(m, quiet){   // a guest: this is how things stand
  const seat = v => num(v, -1, 7) | 0; if (!Array.isArray(m.L) || !m.L.length || m.L.length > MAXR || !m.L.every(q => Array.isArray(q) && q.length && q.length <= 4)) return; const was = C;
  C = {r:num(m.r, 0, m.L.length - 1) | 0, st:m.st === 'play' ? 'play' : 'show', t:num(m.l, 0, 999) / 10, nm:(Array.isArray(m.nm) ? m.nm : []).slice(0, 8).map(x => Array.isArray(x) ? [String(x[0]).slice(0, 24), 'pnbrqk'.includes(x[1]) && String(x[1]).length === 1 ? x[1] : 'p'] : null), th:Object.hasOwn(EXTRA, m.th) ? m.th : A.theme, as:+m.as || 0,
    L:m.L.map(q => q.map(x => { x = Array.isArray(x) ? x : []; return {a:seat(x[0]), b:seat(x[1]), w:[num(x[2], 0, 9), num(x[3], 0, 9)], win:num(x[4], -1, 1), ph:PH[x[5]] || 'wait', t:num(x[6], 0, 999) / 10, n:num(x[7], 0, 99), no:0, bye:x[8] ? 1 : 0, by:[num(x[9], 0, 12), num(x[10], 0, 12)]}; }))};
  if (!was){ mine = {n:0, hit:0}; told = {}; } happened(m.ev || {k:quiet ? 'sync' : 'new'}, false);
}
function fallen(i){ const s = seats()[i]; if (!s) return; if (i === room().me){ if (s.f || !s.dead){ s.dead = true; clearBody(s); swapRow(true); $('ammo').style.visibility = 'hidden'; } } else { s.dead = true; clearBody(s); } }
function happened(ev, real){   // something changed: show it. real: on the host, where C has been changed already
  const R = room(), M = R.M, k = ev && ev.k, me = R.me, m = matchOf(me), j = ev && Number.isInteger(ev.j) && cur()[ev.j] ? ev.j : -1, q = j >= 0 ? cur()[j] : null; paint(); if (!M || !A || !duel || duel.over) return;
  if (k === 'new' || k === 'round' || k === 'sync'){
    if (k !== 'new' && (C.th !== A.theme || C.as !== A.cupSeed)) cupArena(C.th, C.as); if (k !== 'sync'){ seats().forEach((s, i) => fallen(i)); sweep(); watchFrom(); M.back = C.t + 1.2; }
    if (k !== 'sync'){ const t = line(last() ? 'The final' : k === 'new' ? 'Duel cup' : title(C.r)); announcer.speak(t, {soon:true}); sfx.fanfare(last() ? 5 : 2); if (last()) say('The final', nameOf(cur()[0].a) + ' against ' + nameOf(cur()[0].b) + '. First to ' + goalOf() + '.', C.t, 'big'); }
    M.killer = null; if (m && !m.bye && me >= 0) look(layerOf(me)); else look(Math.max(0, cur().findIndex(busy)));
  }
  if (q && k === 'go'){ const own = q === m; if (own || !cupIn(me) && view === j){ const p = q.w.indexOf(goalOf() - 1) >= 0 && last() ? 'Match point' : ''; if (own){ look(j); M.sayNext = ['Duel ' + q.n, p || 'Against ' + nameOf(seatAt(q, 1 - sideOf(q, me))) + '. ' + (last() ? 'This is the final.' : 'First to ' + goalOf() + '.')]; } else if (p) feed('Match point'); } }
  if (q && k === 'even') { [q.a, q.b].forEach(fallen); if (q === m) say('Dead even', 'That one does not count. Again.', 2.5); M.back = q.t; }
  if (q && k === 'won'){
    const s = ev.s ? 1 : 0, w = seatAt(q, s), l = seatAt(q, 1 - s), own = q === m, won = own && w === me, why = {time:'Time is up, and ' + nameOf(w) + ' has more health left', coin:'Dead even again, so a coin decided: ' + nameOf(w), left:nameOf(l) + ' left in the middle of it', gone:nameOf(l) + ' didn\u2019t show up'}[ev.how];
    if (ev.how !== 'kill'){ const o = seats()[l]; if (o && !o.dead && o.f){ forSeat(l, () => down(l)); } if (own && why) say(won ? 'Yours' : 'Theirs', why + '.', 3); else if (why) feed(why); }
    if (q.win >= 0 && !told[C.r + ':' + j]){ told[C.r + ':' + j] = 1; const call = mine[C.r + ':' + j]; if (call !== undefined){ mine.n++; if (call === s) mine.hit++; feed(call === s ? 'You called it: ' + nameOf(w) : 'You called ' + nameOf(l) + '. Awkward'); }
      if (!last()){ feed(nameOf(w) + ' goes through, ' + q.w[s] + ' to ' + q.w[1 - s]); if (own){ if (won){ const t = line('You are through'); sfx.fanfare(4); announcer.speak(t, {soon:true}); say(t, C.L.length - C.r === 2 ? 'Next stop: the final.' : 'One round closer.', 3, 'big'); } else M.sayOut = true; } } }
    if (own) M.back = q.win >= 0 ? 0 : q.t; if (own && q.win >= 0 && !won) swapRow(false);
  }
  if (k === 'done' || k === 'skip' || k === 'sync'){ const lost = m && m.ph === 'done' && !m.bye && !told['out' + C.r]; for (const x of cur()) if (x.ph === 'done') [x.a, x.b].forEach(i => { if (i >= 0) fallen(i); }); if (lost){ told['out' + C.r] = 1; swapRow(false); watchFrom(); const w = seatAt(m, m.win) === me; say(w ? 'You are through' : 'You are out', w ? 'Have a look at the others while they finish.' : 'Stay and laugh at whoever is next.', 3.5, w ? '' : 'bad'); } }
  rows();
}
export function cupStep(dt){   // every frame, before anybody moves
  if (!C || !A) return; const R = room(), M = R.M, me = R.me, m = matchOf(me);
  if (cupIn(me)) look(layerOf(me)); else { const w = watched(), n = w >= 0 ? layerOf(w) : -1; if (n >= 0) look(n); }
  if (R.host){
    if (C.st === 'show'){ if ((C.t -= dt) <= 0){ C.st = 'play'; for (const q of cur()) if (busy(q)){ open(q); q.t = 1.2; } send({k:'play'}); } }
    else { cur().forEach((q, j) => { if (busy(q) && !duel.over) step(q, j, dt); }); if (!duel.over && C.st === 'play' && !cur().some(busy)) next(); }
    if (duel.over || !C) return;
  } else { if (C.st === 'show') C.t = Math.max(0, C.t - dt); else for (const q of cur()) q.t = Math.max(0, q.t - dt); }
  for (let n = 0; n < 4; n++) if (n !== view && D && D[0].a === A) inLayer(n, () => { for (let i = A.boxes.length - 1; i >= 0; i--) if (A.boxes[i].exp && T > A.boxes[i].exp){ A.sc.remove(A.boxes[i].mesh); A.boxes.splice(i, 1); } stepThrows(dt); if (R.host && !duel.over) hearAll(dt); });
  if (duel.over || !C) return; const foe = !ME().dead && m && m.ph === 'duel' && cupFoe(me), late = !!foe && foe.f && m.t < LATE; if (late && !M.late){ say(Math.round(LATE) + ' seconds', 'You see each other now, wherever you hide.', 2); } if (late || M.late) xray(foe && foe.f ? [foe.f] : [], late); M.late = late;
  if (M.sayNext && !ME().dead){ const [a, b] = M.sayNext; M.sayNext = null; say(a, b, 1.6); sfx.fanfare(1); }
  const on = C.st === 'show' || held; if ($('cup').hidden === on){ $('cup').hidden = !on; if (on) paint(); } if (on && C.st === 'show'){ const t = 'Starts in ' + Math.max(1, Math.ceil(C.t)); if ($('cupN').textContent !== t) $('cupN').textContent = t; }
}
export function cupClose(){   // host: the match is over. Whoever is left without anybody to fight gets the cup
  const f = C && C.L[C.L.length - 1][0]; if (!f || f.win >= 0) return; const l = seats().map((s, i) => i).filter(i => seats()[i] && !seats()[i].fresh && !cur().some(m => m.win >= 0 && seatAt(m, 1 - m.win) === i) && matchOf(i)); if (l.length !== 1) return;
  if (sideOf(f, l[0]) < 0) f.a = l[0]; f.win = sideOf(f, l[0]); f.ph = 'done'; C.r = C.L.length - 1; send({k:'end'});
}
function next(){   // host: this round is over
  const won = cur().map(m => seatAt(m, m.win)); C.r++; won.forEach((w, k) => { const m = cur()[k >> 1]; if (k % 2) m.b = w; else m.a = w; }); C.st = 'show'; C.t = SHOW[last() ? 2 : 1]; for (const m of cur()) m.ph = 'wait';
  if (options().ar === 'any'){ const l = Object.keys(EXTRA).filter(k => k !== C.th && !(C.had || []).includes(k)); C.had = [...(C.had || []), C.th]; C.th = l[Math.floor(Math.random() * l.length)] || C.th; C.as = Math.floor(Math.random() * 1e9); Object.assign(room().g, {theme:C.th, as:C.as}); } send({k:'round'});
}
export const cupStop = () => { C = D = null; now = -1; view = 0; held = false; $('cup').hidden = true; $('cup').textContent = ''; };
export function cupLoad(m){ if (!m) return cupBegin(); cupGot(m, true); for (const q of cur()) if (q.ph === 'duel'){ q.n = Math.max(0, q.n - 1); open(q); } else if (q.ph === 'after') q.t = .5; rows(); }   // alone with bots, after a reload

/* ---------- on the screen ---------- */
const mins = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export function cupTitle(){
  if (!C) return ''; if (duel.over || C.st === 'show') return title(C.r); const me = room().me, own = cupIn(me), m = own ? matchOf(me) : cur()[view]; if (!m || m.bye) return title(C.r); const s = own ? sideOf(m, me) : 0, w = m.w[s] + ' \u2013 ' + m.w[1 - s];
  return w + '  \u00b7  ' + (m.ph === 'duel' ? mins(m.t) : m.ph === 'pick' ? m.t > 0 ? 'next in ' + Math.ceil(m.t) : 'waiting' : 'over');
}
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };
export function cupRows(ol){   // the pairs of this round, in the corner
  if (!C) return; ol.append(el('li', title(C.r), 'cupR')); for (const m of cur()) [m.a, m.b].forEach((i, s) => {
    if (i < 0){ if (m.bye) ol.lastChild.lastChild.textContent = 'bye'; return; } const li = el('li', null, (s ? 'two ' : '') + (i === room().me ? 'me ' : '') + (m.win >= 0 && m.win !== s ? 'off' : '')), n = el('span', nameOf(i)); li.style.setProperty('--k', sideColor(i)); if (seats()[i] && !seats()[i].bot) named(n, nameOf(i)); li.append(el('i', GLYPH[pieceOf(i)] + '\uFE0E'), n, el('b', m.w[s])); ol.append(li);
  });
}
export function bracket(){   // the whole thing, for the panel and for the results
  const box = el('div', null, 'cupB'); if (!C) return box; const me = room().me;
  C.L.forEach((l, r) => { const c = el('div', null, 'cupC' + (r === C.r ? ' on' : '')); c.append(el('h3', title(r))); const u = el('div');
    for (const m of l){ const d = el('div', null, 'cupM' + (m.win >= 0 ? ' over' : ''));
      [m.a, m.b].forEach((i, s) => { const p = el('p', null, (m.win === s ? 'won' : m.win >= 0 ? 'lost' : '') + (i >= 0 && i === me ? ' me' : '')); if (i < 0) p.append(el('span', r <= C.r ? 'Nobody' : '\u2026')); else { const g = el('i', GLYPH[pieceOf(i)] + '\uFE0E'), n = el('span', nameOf(i)); g.style.color = sideColor(i); g.setAttribute('aria-hidden', 'true'); if (seats()[i] && !seats()[i].bot) named(n, nameOf(i)); p.append(g, n, el('b', m.bye ? 'bye' : r <= C.r && m.ph !== 'wait' ? m.w[s] : '')); } d.append(p); }); u.append(d); }
    c.append(u); box.append(c); }); return box;
}
function paint(){ const p = $('cup'); if (!C || p.hidden && C.st !== 'show') return; p.replaceChildren(el('h2', C.st === 'show' ? last() ? 'The final' : title(C.r) : 'Duel cup'), bracket(), Object.assign(el('p'), {id:'cupN'})); }
addEventListener('keydown', e => { if (e.code !== 'Tab' || !cupOn() || mode !== 'duel' || duel.over || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; e.preventDefault(); held = true; }); addEventListener('keyup', e => { if (e.code === 'Tab') held = false; }); addEventListener('blur', () => { held = false; });   // hold Tab to see the bracket

/* ---------- whoever isn't fighting right now: the camera, and a bet without money ---------- */
export function cupPress(raw){ if (raw === 'KeyN' && C && maySkip()){ skip(); return true; } return false; }
export function cupCall(n){   // 1 or 2: who wins the match you are looking at
  if (!C || C.st !== 'play' || (n !== 1 && n !== 2)) return; const m = cur()[view], k = C.r + ':' + view, me = room().me; if (!busy(m) || m.win >= 0 || mine[k] !== undefined || !early(m)) return; mine[k] = n - 1; feed('You say it will be ' + nameOf(seatAt(m, n - 1))); sfx.ping(); const q = {t:'call', j:view, s:n - 1}; if (host()) called({seat:me, o:ME()}, q); else room().c.send(q);
}
export function cupTail(){   // the line at the bottom for whoever watches
  const m = C && cur()[view]; if (!m || C.st !== 'play' || m.bye) return ''; const k = C.r + ':' + view, bets = m.by[0] + m.by[1] ? ' Called: ' + nameOf(m.a) + ' ' + m.by[0] + ', ' + nameOf(m.b) + ' ' + m.by[1] + '.' : '';
  return (mine[k] === undefined && busy(m) && early(m) ? 'Who wins? 1: ' + nameOf(m.a) + ', 2: ' + nameOf(m.b) + '.' : '') + bets + (maySkip() ? ' N: skip this round.' : '') + ' Tab: the bracket.';
}
export const cupNext = (i, j) => layerOf(i) === layerOf(j), cupStay = i => { const m = matchOf(i); return !!m && busy(m); };   // the camera stays with a pair until it is decided

/* ---------- afterwards ---------- */
export function placeOf(i){ if (!C) return 9; const L = C.L.length; if (C.L[L - 1].some(m => m.win >= 0 && seatAt(m, m.win) === i)) return 0; for (let r = L - 1; r >= 0; r--) if (C.L[r].some(m => sideOf(m, i) >= 0)) return L - r - (C.L[r].some(m => m.win >= 0 && seatAt(m, m.win) === i) ? .5 : 0); return 9; }   // 0: the champion, 1: lost the final, 2: lost a semi-final...
export const placeText = i => { const p = placeOf(i); return p === 0 ? 'Champion' : p <= 1 ? 'Final' : p <= 2 ? 'Semi-final' : p <= 3 ? 'Quarter-final' : '\u2013'; };
export function duelsOf(i){ let w = 0, l = 0; if (C) for (const m of C.L.flat()){ const s = sideOf(m, i); if (s >= 0 && !m.bye){ w += m.w[s]; l += m.w[1 - s]; } } return [w, l]; }
export const cupEnd = () => mine.n ? ' You called ' + mine.hit + ' of ' + mine.n + ' winners.' : '';
export const cupHeat = () => { if (!C || C.st !== 'play') return .25; const m = cupIn(room().me) ? matchOf(room().me) : cur()[view]; return m ? clamp((last() ? .45 : .2) + .4 * Math.max(...m.w) / goalOf() + (m.ph === 'duel' && m.t < LATE ? .25 : 0), 0, 1) : .3; };
