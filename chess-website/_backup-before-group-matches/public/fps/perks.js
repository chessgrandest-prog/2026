import * as THREE from 'three';
import { $, A, T, V3, K, cfg, clamp, paused, player, duel, sfx, ear, sees, spark, tracer, breakUp, makePiece, redraw } from './game.js';
import { grow, canSwap, canToss, swapTo } from './swap.js'; import { ARMS } from './arms.js';
import { makeFoe, walk } from './foes.js'; import { ring } from './marks.js';
/* Blunderground, Survival: the upgrades. survival.js (alone) and coop.js (with friends) both use them.

   An upgrade is a line in PERKS:
     go(st, p)   st are the numbers of the gun, p is the piece. It runs again for every gun and after every respawn (swap.js), so it only sets numbers. Everything else looks at those numbers
     max         how often you can take it     r: 0 usual, 1 rare, 2 absurd (from wave 4)     when(p, o): only then. o: {coop}
   What the numbers do:
     boost()     how much more a shot does. On the computer of whoever shoots. More than st.mx times the usual damage is not believed online (hits() in mods.js)
     onHit(), onKill(), onWound(), step()   on the computer that decides: yours when alone, the host's with friends. They act through W, see foes.js, and
        W.hit(f, dmg, by, head, how)   hurts an enemy. how: 'perk' for everything in here, so that one upgrade doesn't set off the next forever
     own()       only for your own piece, on your own computer: jumping in the air, landing on heads, bullets that cost nothing. It hurts through W.own(f, dmg), at most st.own at a time
     pets()      what circles around somebody, on every screen
   Nothing at the top level here may use game.js. */
const gun = p => !p || !p.st.none, more = (p, k, n) => { p[k] = (p[k] || 0) + n; }, own = (st, n) => { st.own = Math.max(st.own || 0, n); }, mx = (st, k) => { st.mx = (st.mx || 1) * k; };
export const PERKS = [
  {id:'dmg', name:'Sharper arguments', text:'15% more damage', max:6, go:st => { st.dmg *= 1.15; }},
  {id:'mag', name:'Deeper pockets', text:'40% more shots before a reload', max:4, when:gun, go:(st, p) => { st.mag = Math.ceil(st.mag * 1.4); p.ammo = st.mag; p.rl = 0; }},
  {id:'rl', name:'Fast hands', text:'Reload 25% faster, or get the next throw sooner', max:4, go:st => { st.rl *= .75; }},
  {id:'rate', name:'Time trouble', text:'Shoot 12% faster', max:4, go:st => { st.rate *= .88; }},
  {id:'hp', name:'Weighted base', text:'25 more health, for good', max:6, go:(st, p) => { p.max += 25; p.hp += 25; }},
  {id:'heal', name:'Fresh varnish', text:'Back to full health right now', max:99, when:p => p.hp < p.max * .6, go:(st, p) => { p.hp = p.max; }},
  {id:'sp', name:'Tempo', text:'Move 10% faster', max:3, go:st => { st.sp *= 1.1; }},
  {id:'cd', name:'Initiative', text:'Your ability is ready 25% sooner', max:3, go:st => { st.cd *= .75; }},
  {id:'hs', name:'Discovered check', text:'Headshots hurt a third more', max:3, when:gun, go:st => { st.hs = (st.hs || 1.5) + .5; }},
  {id:'vamp', name:'En prise', text:'Every kill gives back 4 health', max:3, go:(st, p) => { more(p, 'vamp', 4); }},
  {id:'pierce', name:'Skewer', text:'Bullets go through one more enemy', max:2, when:gun, go:st => { st.pierce = (st.pierce || 0) + 1; }},
  {id:'fork', name:'Fork', text:'A kill also hits the nearest enemy for 30', max:3, go:(st, p) => { more(p, 'fork', 30); }},
  // things that burn, jump and explode
  {id:'boom', name:'Chain reaction', text:'Enemies explode when they die, and hurt the rest', max:3, r:1, go:(st, p) => { more(p, 'boom', 26); }},
  {id:'burn', name:'Burning bridges', text:'Whatever you hit burns for 3 seconds', max:3, go:(st, p) => { more(p, 'burn', 7); }},
  {id:'ice', name:'Zugzwang', text:'Whatever you hit can barely move for a moment', max:2, go:(st, p) => { more(p, 'ice', .8); }},
  {id:'zap', name:'Battery', text:'Every sixth hit sends lightning into three others', max:3, r:1, go:(st, p) => { more(p, 'zap', 26); }},
  {id:'spill', name:'Overkill', text:'Damage a dead enemy didn\u2019t need goes to the next one', max:1, r:1, go:(st, p) => { p.spill = 1; }},
  {id:'hole', name:'Weak square', text:'Every fifth kill leaves a hole that swallows whatever is near', max:2, r:2, go:(st, p) => { more(p, 'hole', 1); }},
  {id:'turn', name:'Turncoat', text:'Some of the dead get up and fight for you', max:3, r:2, go:(st, p) => { more(p, 'turn', .12); }},
  {id:'mine', name:'Passed pawns', text:'You leave small pawns behind that explode', max:3, r:1, go:(st, p) => { more(p, 'mine', 1); }},
  // how you shoot
  {id:'split', name:'Two for one', text:'Every shot fires one more bullet, each a bit weaker', max:3, r:1, when:gun, go:st => { if (st.pel < 4){ st.pel++; st.dmg *= .74; } else st.pel += 3; st.spr += .01; }},
  {id:'swin', name:'Swindle', text:'One shot in ten hurts three times as much', max:3, when:gun, go:(st, p) => { more(p, 'swin', .1); st.mx = Math.max(st.mx || 1, 1) * (st.swin ? 1 : 3); st.swin = 1; }},
  {id:'prep', name:'Opening preparation', text:'The first hit on somebody unhurt does double', max:2, go:(st, p) => { more(p, 'prep', 1); mx(st, 2); }},
  {id:'exec', name:'Resign already', text:'Anybody nearly dead simply dies', max:2, go:(st, p) => { more(p, 'exec', .13); }},
  {id:'mom', name:'Momentum', text:'Quick kills in a row make you hit harder, up to 40%', max:2, go:(st, p) => { more(p, 'mom', .05); mx(st, 1.4); }},
  {id:'last', name:'The last word', text:'The last bullet before a reload does triple', max:2, when:p => gun(p) && p.st.mag > 3, go:(st, p) => { more(p, 'last', 2); mx(st, 3); }},
  {id:'free', name:'Free moves', text:'One bullet in five costs nothing', max:3, when:gun, go:(st, p) => { more(p, 'free', .2); }},
  {id:'mat', name:'Winning material', text:'A kill puts a fifth of your bullets back', max:3, when:gun, go:(st, p) => { more(p, 'mat', .2); }},
  {id:'home', name:'Engine assistance', text:'Your bullets bend towards enemies. Nobody has to know', max:2, r:2, when:gun, go:(st, p) => { more(p, 'home', .05); }},
  {id:'egos', name:'Swollen egos', text:'Their heads count as a lot bigger', max:2, when:gun, go:(st, p) => { more(p, 'egos', .4); }},
  {id:'slay', name:'Minority attack', text:'40% more damage to bosses and queens', max:2, go:(st, p) => { more(p, 'slay', .4); mx(st, 1.4); }},
  {id:'toss', name:'The arsenal', text:'Throw twice as often, and it hurts half as much again', max:2, when:p => canToss(p) && !p.st.none, go:st => { st.toss = (st.toss || 1) * 1.5; st.often = (st.often || 1) * 2; }},
  // staying alive
  {id:'life', name:'Takeback', text:'The next time you die, you don\u2019t', max:2, r:1, go:(st, p) => { more(p, 'life', 1); }},
  {id:'regen', name:'Endgame patience', text:'Heal a little whenever nobody has hit you for a while', max:3, go:(st, p) => { more(p, 'regen', 2); }},
  {id:'dodge', name:'Prophylaxis', text:'One hit in seven simply misses you', max:3, go:(st, p) => { more(p, 'dodge', .14); }},
  {id:'thorn', name:'Poisoned pawn', text:'Whoever hits you gets it back, with interest', max:3, go:(st, p) => { more(p, 'thorn', 22); }},
  {id:'fort', name:'Fortress', text:'Crouching halves the damage you take', max:1, go:(st, p) => { p.fort = .5; }},
  {id:'stale', name:'Stalemate', text:'When you are nearly dead everybody freezes for 4 seconds. Once a wave', max:1, r:1, go:(st, p) => { p.stale = 4; }},
  {id:'decoy', name:'Decoy', text:'Now and then a copy of you appears. They fall for it, then it blows up', max:2, r:2, go:(st, p) => { more(p, 'decoy', 1); }},
  // friends
  {id:'orbit', name:'Bodyguards', text:'A small pawn circles around you and hits what it touches', max:4, r:1, go:(st, p) => { more(p, 'orbit', 1); }},
  {id:'drone', name:'Rook lift', text:'A flying rook over your shoulder shoots for you', max:3, r:2, go:(st, p) => { more(p, 'drone', 1); }},
  // moving
  {id:'air', name:'Knight envy', text:'Jump once more in the air', max:2, go:(st, p) => { more(p, 'air', 1); }},
  {id:'light', name:'Light pieces', text:'Jump higher and come down slowly', max:1, go:(st, p) => { p.light = 1; }},
  {id:'stomp', name:'Heavy pieces', text:'Land on somebody to flatten them', max:2, r:1, go:(st, p) => { more(p, 'stomp', 70); own(st, p.stomp || 70); st.own = Math.max(st.own, 140); }},
  {id:'pass', name:'En passant', text:'Run past somebody and it hurts them', max:3, go:(st, p) => { more(p, 'pass', 16); own(st, 48); }},
  {id:'blitz', name:'Attack on the move', text:'25% more damage while you move', max:2, go:(st, p) => { more(p, 'blitz', .25); mx(st, 1.25); }},
  {id:'away', name:'Getaway', text:'A kill makes you run for a second', max:1, go:(st, p) => { p.away = 1; }},
  {id:'tempo', name:'Gaining a tempo', text:'A kill gets your ability and your throw back a second sooner', max:3, go:(st, p) => { more(p, 'tempo', 1); }},
  {id:'entr', name:'Loud entrance', text:'Using your ability hurts everybody around you', max:3, go:(st, p) => { more(p, 'entr', 26); own(st, 78); }},
  {id:'clear', name:'Clearance', text:'A reload hurts everybody around you', max:3, when:p => gun(p) && p.st.mag > 1, go:(st, p) => { more(p, 'clear', 14); own(st, 42); }},
  // bad ideas
  {id:'glass', name:'Gambit', text:'55% more damage, and 40% less health', max:2, r:1, go:(st, p) => { st.dmg *= 1.55; p.max = Math.max(1, Math.round(p.max * .6)); p.hp = Math.min(p.hp, p.max); }},
  {id:'heavy', name:'Extra weight', text:'80 more health and a shove that breaks things, but 12% slower', max:2, r:1, go:(st, p) => { p.max += 80; p.hp += 80; st.sp *= .88; more(p, 'heavy', 45); }},
  {id:'blind', name:'Blindfold chess', text:'50% more damage. No crosshair', max:1, r:2, when:gun, go:(st, p) => { st.dmg *= 1.5; p.blind = 1; }},
  {id:'low', name:'Desperado', text:'The less health you have, the harder you hit. Up to 70%', max:2, go:(st, p) => { more(p, 'desp', .7); mx(st, 1.7); }},
  // around the board
  {id:'cand', name:'Candidate moves', text:'Four upgrades to choose from, every time', max:1, r:1, go:(st, p) => { p.cand = 1; }},
  {id:'again', name:'Second thoughts', text:'One more reroll after every wave', max:2, go:(st, p) => { more(p, 'again', 1); }},
  {id:'adj', name:'Adjournment', text:'Pawns take 10 seconds longer to promote', max:2, go:(st, p) => { more(p, 'adj', 10); }},
  {id:'dice', name:'Let the dice decide', text:'Two random upgrades, right now. No refunds', max:99, r:1, dice:2, go:() => {}}
];
const BY = Object.fromEntries(PERKS.map(p => [p.id, p])); export const perk = id => Object.hasOwn(BY, id) ? BY[id] : null;
export const RARE = ['', 'Rare', 'Absurd'], ODDS = [10, 6, 0];
const may = (p, taken, f) => (taken[p.id] || 0) < p.max && (!p.when || p.when(f));
export function drawPerks(taken, f, w, rnd = Math.random, not = []){   // the cards after wave w. The order comes from rnd alone, so with the same numbers everybody gets the same ones, as far as they may take them. not: the ones that were just turned down
  const odds = [ODDS[0], ODDS[1], w < 4 ? 0 : w < 10 ? 3 : 5], l = PERKS.map(p => [Math.pow(rnd(), 1 / (odds[p.r || 0] || 1e-9)), p]).sort((a, b) => b[0] - a[0]).map(x => x[1]), o = []; let good = l.filter(p => may(p, taken, f) && !not.includes(p) && odds[p.r || 0]);
  for (const p of good) if (o.length < (f.cand ? 4 : 3)) o.push(p); return o;
}
export function rollDice(taken, f, rnd = Math.random){ const t = {...taken}, o = []; for (let i = 0; i < 2; i++){ const l = PERKS.filter(p => p.id !== 'dice' && p.id !== 'heal' && may(p, t, f)); if (!l.length) break; const p = l[Math.floor(rnd() * l.length)]; t[p.id] = (t[p.id] || 0) + 1; o.push(p); } return o; }
export const rerolls = f => 1 + (f.again || 0), slower = l => Math.max(0, ...l.map(f => f && f.adj || 0));   // slower: how many seconds longer a pawn needs to promote

/* ---------- the cards ---------- */
export function showPerks(o, left, foot){   // left: how many rerolls, foot: the line under them
  const box = $('perks'); box.textContent = ''; const card = (key, name, text, cls, tag) => { const c = document.createElement('div'), k = document.createElement('kbd'), b = document.createElement('b'), s = document.createElement('span'); k.textContent = key; b.textContent = name; s.textContent = text; if (tag){ const e = document.createElement('em'); e.textContent = tag; b.append(e); } c.append(k, b, s); c.className = cls; return c; };
  o.forEach((p, i) => box.append(card(i + 1, p.name, p.text, 'r' + (p.r || 0), RARE[p.r || 0]))); const f = document.createElement('p'); if (left > 0){ const k = document.createElement('kbd'); k.textContent = o.length + 1; f.append(k, left === 1 ? 'Three others' : 'Three others (' + left + ')'); if (o.length > 3) f.lastChild.textContent = f.lastChild.textContent.replace('Three', 'Four'); } const s = document.createElement('span'); s.id = 'perksT'; s.textContent = foot || ''; f.append(s); box.append(f); box.hidden = false;
}
export function hidePerks(){ $('perks').hidden = true; }
export function listPerks(taken){   // what somebody has, for the end of a run
  const box = document.createElement('ul'); box.className = 'pkL'; for (const p of PERKS) if (taken[p.id] && p.id !== 'dice'){ const e = document.createElement('li'); e.textContent = p.name + (taken[p.id] > 1 ? ' \u00d7' + taken[p.id] : ''); e.title = p.text; e.className = 'r' + (p.r || 0); box.append(e); } return box;
}

/* ---------- how much more a shot does ---------- */
export function boost(f, t, head, combo = 0){   // f shoots at t
  let k = 1; const v = f.net ? f.net.v || 0 : f.speed || 0; if (f.blitz && v > 1.5) k *= 1 + f.blitz; if (f.desp) k *= 1 + f.desp * (1 - clamp(f.hp / f.max, 0, 1)); if (f.prep && t.hp >= t.max) k *= 1 + f.prep;
  if (f.mom) k *= 1 + Math.min(.4, f.mom * combo); if (f.swin && Math.random() < f.swin) k *= 3; if (f.last && f.ammo <= 0 && !f.st.none) k *= 1 + f.last; if (f.slay && (t.sort === 'boss' || t.sort === 'queen')) k *= 1 + f.slay; return k;
}

/* ---------- on the computer that decides ---------- */
const strong = W => 1 + .045 * Math.max(0, W.wave - 1), near = (W, at, r, not) => W.list.filter(e => !e.dead && e !== not && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) < r), closest = (l, at) => l.reduce((a, b) => !a || at.distanceToSquared(b.pos) < at.distanceToSquared(a.pos) ? b : a, null);
const chest = f => V3(f.pos.x, f.pos.y + f.h * .5, f.pos.z), r1 = v => Math.round(v * 100) / 100;
const tell = (W, m) => { showPerk(m); W.tell(m); }, zapLine = (W, a, b, c) => tell(W, {k:'zap', a:[a.x, a.y, a.z].map(r1), b:[b.x, b.y, b.z].map(r1), c});
export function onHit(W, p, f, dmg, how){   // p did dmg to f, which may be dead by now
  if (!p || how === 'perk') return;
  if (!f.dead && p.burn){ f.burnT = 3; f.burnD = p.burn * strong(W); f.burnBy = p; } if (!f.dead && p.ice) f.legs = Math.max(f.legs || 0, T + (f.sort === 'boss' ? .4 : 1) * (.4 + p.ice));
  if (p.zap && !(p.pellT > T)){ p.pellT = T + .02; if ((p.zapN = (p.zapN || 0) + 1) % 6 === 0){ let from = chest(f); for (const e of near(W, f.pos, 8, f).sort((a, b) => a.pos.distanceToSquared(f.pos) - b.pos.distanceToSquared(f.pos)).slice(0, 3)){ const to = chest(e); zapLine(W, from, to, 0x8fd0ff); W.hit(e, p.zap * strong(W), p, false, 'perk'); from = to; if (W.over()) return; } } }
  if (!f.dead && p.exec && f.hp < f.max * (f.sort === 'boss' ? .04 : p.exec)) W.hit(f, f.hp + 1, p, false, 'perk');
}
export function onKill(W, p, f, over){   // f is down, p did it. over: the damage it didn't need
  if (!p) return; const at = f.pos.clone(), k = strong(W);
  if (p.vamp && !p.dead) p.hp = Math.min(p.max, p.hp + p.vamp);
  if (p.fork){ const n = closest(near(W, at, 6), at); if (n){ zapLine(W, V3(at.x, 1, at.z), chest(n), 0x8fd0ff); W.hit(n, p.fork * k, p, false, 'perk'); } }
  if (p.spill && over > 1){ const n = closest(near(W, at, 7), at); if (n){ zapLine(W, V3(at.x, 1, at.z), chest(n), 0xff8a5a); W.hit(n, over, p, false, 'perk'); } }
  if (W.over()) return;
  if (p.boom) W.soon.push({at:T + .09, f:() => { tell(W, {k:'bang', x:r1(at.x), z:r1(at.z), r:2.6}); for (const e of near(W, at, 3)) W.hit(e, p.boom * k, p, false, 'perk'); }});
  if (f.extra || f.S.extra) return; p.felled = (p.felled || 0) + 1;
  if (p.hole && p.felled % Math.max(2, 7 - 2 * p.hole) === 0){ tell(W, {k:'hole', x:r1(at.x), z:r1(at.z), s:2.4}); W.holes.push({x:at.x, z:at.z, end:T + 2.4, by:p}); }
  if (p.turn && f.t === 'p' && Math.random() < p.turn && (A.pals || []).length < 4) tell(W, {k:'pal', x:r1(at.x), z:r1(at.z), s:14, w:W.wave, i:W.seat(p)});
}
export function onWound(W, p, dmg, f){   // enemy f hurts p. Returns the damage that is left
  if (p.dodge && Math.random() < Math.min(.5, p.dodge)){ spark(chest(p), 0xdfe8f5); return 0; } if (p.fort && (p.low || 0) > .5) dmg *= p.fort; p.hurtAt = T; if (p.thorn && f && !f.dead && f.sort) W.soon.push({at:T, f:() => { if (!f.dead) W.hit(f, p.thorn * strong(W), p, false, 'perk'); }}); return dmg;
}
export function saved(W, p){   // p has no health left. True: it does after all
  if (!p.life) return false; p.life--; p.hp = Math.ceil(p.max * .5); p.godT = T + 1.5; tell(W, {k:'life', x:r1(p.pos.x), z:r1(p.pos.z)}); for (const e of near(W, p.pos, 6)){ const x = e.pos.x - p.pos.x || .1, z = e.pos.z - p.pos.z, l = Math.hypot(x, z) || 1, k = e.sort === 'boss' ? 5 : 15; e.imp.x += x / l * k; e.imp.z += z / l * k; } W.spent(p, 'life'); return true;
}
export const safe = p => p.godT > T;
export function step(W, l, dt){   // every frame. l: the players who are standing
  const on = W.on(), k = strong(W);
  for (const f of [...W.list]) if (f.burnT > 0 && !f.dead){ f.burnT -= dt; if ((f.burnN = (f.burnN || 0) - dt) <= 0){ f.burnN = .33; spark(V3(f.pos.x, f.pos.y + f.h * .6, f.pos.z), 0xff8a2a); W.hit(f, f.burnD * .33, f.burnBy, false, 'perk'); if (W.over()) return; } }
  for (let i = W.holes.length - 1; i >= 0; i--){ const h = W.holes[i]; for (const e of near(W, h, 6)){ const x = h.x - e.pos.x, z = h.z - e.pos.z, d = Math.hypot(x, z) || 1; if (d > .4){ const v = (e.sort === 'boss' ? 14 : 48) * dt; e.imp.x += x / d * v; e.imp.z += z / d * v; } } if (T > h.end){ W.holes.splice(i, 1); tell(W, {k:'bang', x:r1(h.x), z:r1(h.z), r:3}); for (const e of near(W, h, 2.8)) W.hit(e, 45 * k, h.by, false, 'perk'); if (W.over()) return; } }
  for (let i = W.lures.length - 1; i >= 0; i--){ const q = W.lures[i]; if (T > q.end){ W.lures.splice(i, 1); tell(W, {k:'bang', x:r1(q.pos.x), z:r1(q.pos.z), r:3.4}); for (const e of near(W, q.pos, 3.6)) W.hit(e, 50 * k * q.n, q.by, false, 'perk'); if (W.over()) return; } }
  for (let i = W.mines.length - 1; i >= 0; i--){ const q = W.mines[i], hot = T > q.end || near(W, q, 1.3).length; if (hot){ W.mines.splice(i, 1); tell(W, {k:'pop', n:q.id, x:r1(q.x), z:r1(q.z), r:2.2}); for (const e of near(W, q, 2.4)) W.hit(e, 40 * k, q.by, false, 'perk'); if (W.over()) return; } }
  for (const p of l){
    if (p.regen && on && p.hp < p.max && T - (p.hurtAt || -9) > 4) p.hp = Math.min(p.max, p.hp + p.regen * dt);
    if (p.stale && on && p.stalled !== W.wave && p.hp < p.max * .3){ p.stalled = W.wave; for (const e of W.list) e.stone = T + (e.sort === 'boss' ? 1.5 : p.stale); tell(W, {k:'stale'}); W.say('Stalemate', 'Nobody moves. You do.'); }
    if (!on) continue;
    if (p.orbit){ const a = T * 2.6; for (let n = 0; n < p.orbit; n++){ const b = a + n / p.orbit * 6.283, x = p.pos.x + Math.cos(b) * 1.8, z = p.pos.z + Math.sin(b) * 1.8; for (const e of near(W, {x, z}, .85)) if (Math.abs(e.pos.y - p.pos.y) < 1.6 && !((e.orbT || 0) > T)){ e.orbT = T + .45; spark(chest(e), 0xffd27a); W.hit(e, 13 * k, p, false, 'perk'); if (W.over()) return; } } }
    if (p.drone && (p.droneT = (p.droneT || 1) - dt) <= 0){ p.droneT = 1.15 / p.drone; const e = closest(W.list.filter(q => !q.dead && q.see > .3 && q.pos.distanceTo(p.pos) < 17 && sees(p, q)), p.pos); if (e){ zapLine(W, over(p), chest(e), 0xffd27a); W.hit(e, 15 * k, p, false, 'perk'); if (W.over()) return; } }
    if (p.mine && (p.mineT = (p.mineT || 2) - dt) <= 0 && W.mines.filter(q => q.by === p).length < 2 + 2 * p.mine && p.pos.y < .3 && A.nav.free(p.pos.x, p.pos.z, .2)){ p.mineT = 6 / p.mine; const m = {x:r1(p.pos.x), z:r1(p.pos.z), id:++W.ids2, end:T + 30, by:p}; W.mines.push(m); tell(W, {k:'mine', x:m.x, z:m.z, n:m.id}); }
    if (p.decoy && (p.decT = (p.decT ?? 5) - dt) <= 0 && near(W, p.pos, 13).length){ p.decT = 22 - 5 * p.decoy; const m = {k:'copy', x:r1(p.pos.x), z:r1(p.pos.z), s:5, i:W.seat(p), y:r1(p.yaw)}; tell(W, m); W.lures.push({pos:V3(p.pos.x, 0, p.pos.z), end:T + 5, by:p, n:p.decoy, lure:true, h:p.h, hp:1, max:1, low:0, st:{}, t:p.t, vy:0}); W.say('Decoy', 'They are busy with your copy.'); }
  }
}
export const lured = (W, f) => { let b = null, bs = 15; for (const q of W.lures){ const d = q.pos.distanceTo(f.pos); if (d < bs){ bs = d; b = q; } } return b; };
export const newWorld = o => Object.assign(o, {soon:[], holes:[], lures:[], mines:[], ids2:0});
const over = p => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); return V3(p.pos.x + c * 1.15 - s * 1.5, p.pos.y + 1.95 + Math.sin(T * 2.3) * .08, p.pos.z - s * 1.15 - c * 1.5); };   // where the flying rook hangs

/* ---------- only your own piece, on your own computer ---------- */
let was = {}, jumpDown = false;
export const freshOwn = () => { was = {}; jumpDown = false; $('duel').classList.remove('blind'); };
export function own1(W, p, dt, walked){   // before it moves
  const j = !paused && !!K[cfg.keys.jump], ground = p.pos.y <= (p.fl || 0) + .001; if (ground) p.airs = p.air || 0; else if (j && !jumpDown && p.airs > 0 && !p.ride && !p.man){ p.airs--; p.vy = 6.6; sfx.boing(null); }
  if (p.light && !(A.moon > T) && !ground && !p.ride && !p.man) p.vy += (p.vy > 0 ? 7 : 12) * dt; jumpDown = j; was.vy = p.vy; was.x = p.pos.x; was.z = p.pos.z; was.ab = p.abT; was.ammo = p.ammo; was.rl = p.rl; was.g = p.g;
}
export function own2(W, p, dt){   // after it moved
  if (dt <= 0 || p.dead) return; const v = Math.hypot(p.pos.x - was.x, p.pos.z - was.z) / dt; p.speed = (p.speed || 0) + (Math.min(v, 14) - (p.speed || 0)) * Math.min(1, dt * 12); $('duel').classList.toggle('blind', !!p.blind);
  for (const e of W.list) e.ego = 1 + (p.egos || 0);
  if (p.free && was.g === p.g && p.ammo < was.ammo) for (let i = was.ammo - p.ammo; i > 0; i--) if (Math.random() < p.free){ p.ammo = Math.min(p.st.mag, p.ammo + 1); if (p.rl > 0 && was.rl <= 0) p.rl = 0; }
  if (p.stomp && was.vy < -2.5 && !((p.stompT || 0) > T)) for (const e of W.list) if (!e.dead && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 1 && p.pos.y > e.pos.y + .2 && p.pos.y < e.pos.y + e.h + .25){ p.vy = 6.5; p.stompT = T + .22; sfx.thud(null); W.own(e, Math.min(140, p.stomp)); break; }
  if (p.pass && v > 3) for (const e of [...W.list]) if (!e.dead && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 1.9 && Math.abs(e.pos.y - p.pos.y) < 1.2 && !((e.passT || 0) > T)){ e.passT = T + 1; spark(chest(e), 0x8fd0ff); W.own(e, p.pass); }
  if (p.entr && p.abT > was.ab + .5) around(W, p, p.entr, 4.6); if (p.clear && was.rl > 0 && p.rl <= 0 && was.g === p.g && p.ammo > was.ammo) around(W, p, p.clear, 4);
}
function around(W, p, dmg, r){ ring(p.pos.x, p.pos.z, r, .22, 0x8fd0ff); for (const e of [...W.list]) if (!e.dead && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < r){ spark(chest(e), 0x8fd0ff); W.own(e, dmg); } }
export function ownKill(p){   // you got one
  if (!p || p.dead) return; if (p.tempo){ p.abT -= p.tempo; p.tossT -= p.tempo; } if (p.mat && !p.st.none && p.rl <= 0) p.ammo = Math.min(p.st.mag, p.ammo + Math.max(1, Math.round(p.st.mag * p.mat))); if (p.away) p.sprintT = Math.max(p.sprintT, 1);
}
export function bend(p, o, d, list){   // the bullet goes to whoever is close enough to the crosshair. o: the eye, d: where it looks
  if (!p.home) return d; let b = null, bs = p.home; for (const e of list){ if (e.dead || e.see < .3) continue; const h = e.balls ? e.balls[0][0] : e.h * .8, y = e.balls ? e.balls[e.balls.length - 1][0] : e.h * .45; for (const q of [h, y]){ const v = V3(e.pos.x, e.pos.y + q, e.pos.z).sub(o), a = v.angleTo(d); if (a < bs && sees(p, e)){ bs = a; b = v; } } } return b ? b.normalize() : d;
}
let butT = 0; export function butter(p, dt, on){ if (!on || !canSwap(p) || p.dead) return void (butT = 5); if ((butT -= dt) > 0) return; butT = 5 + Math.random() * 3; const l = ARMS[p.t].map((_, g) => g).filter(g => g !== p.g); swapTo(p, l[Math.floor(Math.random() * l.length)]); }

/* ---------- pictures, on every screen ---------- */
let holeM = null, small = null; const looks = o => { o.traverse(q => { q.userData.keep = true; if (q.geometry) q.geometry.userData.keep = true; }); return o; }, own3 = c => c === c.toLowerCase();
const minis = (t, white, s) => { const o = looks(makePiece(white ? t.toUpperCase() : t)); o.scale.multiplyScalar(s); return o; };
export function showPerk(m){   // true: it was one of these
  if (!A) return true; const at = m.x === undefined ? null : V3(m.x, .6, m.z), l = A.show = A.show || [];
  switch (m.k){
    case 'zap': tracer(V3(...m.a), V3(...m.b), m.c); spark(V3(...m.b), m.c); break;
    case 'bang': W0.blow(m.x, m.z, m.r); break;
    case 'pop': { const i = l.findIndex(q => q.mine === m.n); if (i >= 0){ A.sc.remove(l[i].o); l.splice(i, 1); } W0.blow(m.x, m.z, m.r); break; }
    case 'hole': { holeM = holeM || new THREE.MeshBasicMaterial({color:0x08060f, fog:false}); const o = new THREE.Group(), a = new THREE.Mesh(new THREE.SphereGeometry(.55, 16, 12), holeM); o.add(a); o.position.copy(at); A.sc.add(o); l.push({o, end:T + m.s, step:(q, k) => { q.o.scale.setScalar(.4 + k * 1.1 + Math.sin(T * 20) * .06); }, s:m.s}); ring(m.x, m.z, 4, m.s, 0x9a6bff); sfx.falling(ear(at)); break; }
    case 'mine': { const o = minis('p', W0.white(), .42); o.position.set(m.x, 0, m.z); A.sc.add(o); l.push({o, mine:m.n, end:T + 31, s:31, step:q => { q.o.rotation.y = T * 2; }}); break; }
    case 'copy': { const f = W0.of(m.i), o = minis(f ? f.t : 'p', W0.white(), 1.35); o.position.set(m.x, 0, m.z); o.rotation.y = m.y || 0; A.sc.add(o); spark(at, 0x8fd0ff); l.push({o, end:T + m.s, s:m.s, step:(q, k) => { q.o.rotation.z = Math.sin(T * 13) * .06 * (1 + 3 * k); }}); break; }
    case 'pal': { const f = makeFoe('rush', Math.max(1, m.w | 0), m.x, m.z); W0.paint(f); f.mate = true; (A.pals = A.pals || []).push({f, end:T + m.s, i:m.i, t:0}); spark(at, 0x8fd0ff); break; }
    case 'life': { ring(m.x, m.z, 6, .5, 0xffd27a); sfx.fanfare(3); for (let i = 0; i < 4; i++) spark(at, 0xffd27a); break; }
    case 'stale': { sfx.alarm(); break; }
    default: return false;
  }
  redraw(); return true;
}
let W0 = null; export const setWorld = w => { W0 = w; };   // w: {white(): do the players have the white pieces, of(i): the piece of seat i, blow(x, z, r), paint(f), and the rest of W}
export function pets(l, dt){   // l: every player who is standing
  if (!A) return; const box = A.pets = A.pets || new Map(), seen = new Set();
  for (const p of l){
    const n = p.orbit || 0, d = p.drone || 0; if (!n && !d) continue; seen.add(p); let g = box.get(p); if (!g || g.n !== n || g.d !== d){ if (g) g.l.concat(g.r || []).forEach(o => A.sc.remove(o)); g = {n, d, l:[], r:null}; for (let i = 0; i < n; i++){ const o = minis('p', W0.white(), .38); A.sc.add(o); g.l.push(o); } if (d){ g.r = minis('r', W0.white(), .3); A.sc.add(g.r); } box.set(p, g); }
    g.l.forEach((o, i) => { const b = T * 2.6 + i / n * 6.283; o.position.set(p.pos.x + Math.cos(b) * 1.8, p.pos.y + .35 + Math.sin(T * 5 + i) * .1, p.pos.z + Math.sin(b) * 1.8); o.rotation.y = -b; }); if (g.r){ g.r.position.copy(over(p)); g.r.rotation.y = p.yaw; }
  }
  for (const [p, g] of box) if (!seen.has(p)){ g.l.concat(g.r || []).forEach(o => A.sc.remove(o)); box.delete(p); }
  const s = A.show || []; for (let i = s.length - 1; i >= 0; i--){ const q = s[i]; if (T > q.end){ A.sc.remove(q.o); s.splice(i, 1); } else q.step(q, 1 - (q.end - T) / q.s); }
  const m = A.pals || []; for (let i = m.length - 1; i >= 0; i--){ const q = m[i], f = q.f, e = closest(W0.list.filter(x => !x.dead && x.see > .3), f.pos), by = W0.of(q.i); if (T > q.end){ breakUp(f, false); A.sc.remove(f.mesh, f.bub); m.splice(i, 1); continue; }
    if (e) walk(f, e, m.map(x => x.f), dt, () => { spark(chest(e), 0xffd27a); if (W0.real) W0.hit(e, 24 * strong(W0), by, false, 'perk'); }); else { f.biteT -= dt; walk(f, by || player, m.map(x => x.f), dt, null, 2.4); } if (!A) return; }
}
export { grow };
