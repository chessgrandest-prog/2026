import { $, ARMS, GLYPH, HUMAN, A, NAMES, NO_MOUSE, clamp, duel, lsRead, lsWrite, mkFighter, mode, net, player, resolve, sees, sfx, startRange } from './game.js';
import { keyOf } from './rigs.js';
import { speech } from './moves.js';
/* Blunderground, Practice with a score: thirty seconds, targets that pop up out of the floor, and the best run of every gun kept in this browser.
   And the targets of free practice, which each have their own idea of being a target (HABITS).
   A run: duel.drill is this file's own state D. t counts up from minus three, so below zero it is still "3, 2, 1".
   Only the gun counts. No throwing, no shoving, no ability, no other gun: game.js asks drillKeys(). A run with powers from the mod menu is not kept (duel.odd).
   Nothing at the top level may use game.js. */
const KEY = 'chessfile.fpsdrill', LONG = 30, WIDE = .62, UP = .16;   // WIDE: how far to the side of where you look they appear (radians). UP: seconds to rise
const POINTS = {down:100, head:50, fast:50, row:10, most:100};   // row: for every one in a row, up to most
const lifeOf = t => 2.7 - 1.1 * clamp(t / LONG, 0, 1), slow = () => player.st.rate > .9, crowd = t => t < 8 || slow() ? 2 : 3;
/* What a target takes, whatever piece it is: a slow gun needs one hit from any distance, the others not quite half a second of them. Guns for up close get targets up close. A best is only ever compared with the same gun. */
const tough = st => st.pel > 1 ? st.dmg * st.pel * .4 : st.dmg * (st.far ? st.low : 1) * .97 * Math.max(1, Math.ceil(.42 / st.rate)), close = st => st.far > 0 && st.far <= 13;
let D = null, pick = 'p0';
const mk = (t, x) => { const e = document.createElement(t); if (x != null) e.textContent = x; return e; };

/* ---------- the best of every gun ---------- */
const all = () => { const o = lsRead(KEY, {}); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; };
export const drillBest = k => { const r = all()[k]; return r && r.s > 0 ? Math.round(r.s) : 0; };
export const drillTop = () => Object.keys(all()).reduce((a, k) => Math.max(a, drillBest(k)), 0);
const line = k => { const r = all()[k]; return r && Array.isArray(r.p) ? r.p : []; };   // the points after every second of the best run, to race against
const num = n => Math.round(n).toLocaleString('en-US');

/* ---------- a run ---------- */
export const drilling = () => !!D && !!duel && duel.drill === D && !D.over;
export const drillWaits = () => drilling() && D.t < 0;   // no shooting yet
export const drillKeys = () => !!(duel && duel.drill);   // only the gun
export function drillStart(){   // game.js made the room and the player
  D = duel.drill = {t:-3, was:4, s:0, row:0, top:0, gone:0, quick:0, p:[], next:0, key:keyOf(player), list:[...'pnbrqk'].map(t => { const f = mkFighter(HUMAN === 'w' ? t : t.toUpperCase(), false, 0, 0, Math.PI); f.max = f.hp = tough(player.st); f.down = 1; f.mesh.visible = false; return f; })};
  D.best = drillBest(D.key); D.line = line(D.key); $('duel').classList.add('drill'); $('drW').textContent = ''; show(); return D.list;
}
export function drillAgain(){ clear(); Object.assign(D, {t:-3, was:4, s:0, row:0, top:0, gone:0, quick:0, p:[], next:0, over:false, best:drillBest(D.key), line:line(D.key)}); Object.assign(duel, {shots:0, hits:0, heads:0, kills:0, odd:false}); player.ammo = player.st.mag; player.rl = player.spin = player.cd = 0; $('drW').textContent = ''; show(); }
export function drillBack(){ if (drilling() && D.t > 0){ clear(); D.hold = 3; D.was = 4; } }   // after a pause: a moment to find the mouse, and what stood there is gone. So a pause is no way to aim in peace
function clear(){ for (const f of D.list){ f.down = 1; f.mesh.visible = false; } }
const free = (x, z) => A.boxes.every(b => Math.abs(x - b.x) > b.hx + .65 || Math.abs(z - b.z) > b.hz + .65);
function put(f){
  const e = A.half - 1.2;
  for (let i = 0; i < 60; i++){
    const a = player.yaw + (Math.random() * 2 - 1) * WIDE * (1 + Math.max(0, i - 25) / 12), d = i < 40 ? close(player.st) ? 3 + Math.random() * 5 : 6 + Math.random() * 11 : 3 + Math.random() * 12, x = player.pos.x - Math.sin(a) * d, z = player.pos.z - Math.cos(a) * d;   // with your nose against a wall they come from anywhere
    if (Math.abs(x) > e || Math.abs(z) > e || !free(x, z) || D.list.some(o => o !== f && !o.down && Math.hypot(o.pos.x - x, o.pos.z - z) < 1.8)) continue;
    f.pos.set(x, 0, z); if (sees(player, f)) return true;
  }
  return false;
}
function pop(){
  const l = D.list.filter(f => f.down && f !== D.last); const f = l[Math.floor(Math.random() * l.length)]; if (!f || !put(f)) return; f.down = 0; f.hp = f.max; f.age = 0; f.life = lifeOf(D.t); f.pos.y = -f.h; f.mesh.visible = true; f.mesh.scale.y = 1; D.last = f; sfx.move();
}
export function drillStep(dt){   // true when the thirty seconds are over
  if (!drilling()) return false; for (const f of D.list) if (f.bub) f.bub.visible = false;
  if (D.t < 0 || D.hold > 0){   // 3, 2, 1
    if (D.hold > 0) D.hold -= dt; else D.t += dt; const n = Math.ceil(D.hold > 0 ? D.hold : -D.t); if (n !== D.was){ D.was = n; $('drN').textContent = n > 0 ? n : ''; if (n > 0) sfx.move(); else sfx.scope(); } if (D.hold <= 0) D.hold = 0; return false;
  }
  D.t += dt; const out = D.list.filter(f => !f.down);
  for (const f of out){
    f.age += dt; const low = f.age < UP ? 1 - f.age / UP : f.age > f.life ? (f.age - f.life) / UP : 0; f.pos.y = -f.h * low; f.mesh.position.copy(f.pos); f.mesh.rotation.y = Math.atan2(f.pos.x - player.pos.x, f.pos.z - player.pos.z);
    if (f.age > f.life + UP){ f.down = 1; f.mesh.visible = false; D.gone++; D.row = 0; say('Got away', 'bad'); show(); }
  }
  if ((D.next -= dt) <= 0 && out.length < crowd(D.t)){ pop(); D.next = .28 + Math.random() * .3 + (slow() ? .4 : 0); }
  while (D.p.length < Math.floor(D.t)){ D.p.push(D.s); show(); }
  if (D.t < LONG) return false; D.over = true; while (D.p.length < LONG) D.p.push(D.s); clear(); return true;
}
export function drillDown(f, head){   // one of them is down
  if (!drilling()) return; const t = Math.max(0, f.age - UP), fast = Math.round(POINTS.fast * clamp(1 - (t - .45) / 1.4, 0, 1)), row = Math.min(POINTS.most, D.row * POINTS.row), n = POINTS.down + (head ? POINTS.head : 0) + fast + row;
  D.row++; D.top = Math.max(D.top, D.row); D.s += n; D.quick += f.age; f.mesh.visible = false; D.next = Math.min(D.next, .2); say('+' + n + (head ? ' Headshot' : fast > 40 ? ' Quick' : ''), head ? 'head' : ''); show();
}
function say(t, c){ const w = $('drW'); w.textContent = t; w.className = c || ''; w.style.animation = 'none'; void w.offsetWidth; w.style.animation = ''; }
function show(){
  $('drS').textContent = num(D.s); const i = Math.min(LONG, D.p.length), was = i && D.line[i - 1], d = D.s - (was || 0);
  $('drB').textContent = (D.row > 1 ? D.row + ' in a row. ' : '') + (!D.best ? 'No score with this gun yet.' : D.s > D.best ? 'New best!' : i && D.line.length ? num(Math.abs(d)) + (d < 0 ? ' behind' : ' ahead of') + ' your best run' : 'Best ' + num(D.best)); $('drB').classList.toggle('good', !!D.best && (D.s > D.best || (i > 0 && d >= 0)));
}
export const drillLeft = () => D.t < 0 ? LONG : Math.max(0, Math.ceil(LONG - D.t));
export function drillEnd(){   // the words for the end, and the score is kept. Asked once
  const d = duel, aim = d.shots ? Math.round(100 * d.hits / d.shots) : 0, best = !d.odd && D.s > D.best, gun = player.st.gun.toLowerCase();
  if (best){ lsWrite(KEY, {...all(), [D.key]:{s:D.s, p:D.p}}); if (D.best) sfx.win(); }
  return {title:num(D.s) + ' points', text:(d.odd ? 'With powers on, so this one is not kept.' : best ? D.best ? 'Your best with the ' + gun + ', by ' + num(D.s - D.best) + '.' : 'That is the score to beat with the ' + gun + '.' : D.best ? 'Your best with the ' + gun + ' is ' + num(D.best) + '.' : 'Nothing worth writing down.')
    + '\n' + d.kills + ' down, ' + D.gone + ' got away. ' + aim + '% of your shots hit, ' + d.heads + (d.heads === 1 ? ' headshot.' : ' headshots.') + (d.kills ? '\n' + (D.quick / d.kills).toFixed(1) + ' seconds for each one, ' + D.top + ' in a row at most.' : '') + '\n\u201c' + verdict(aim, d) + '\u201d'};
}
const verdict = (aim, d) => !d.shots ? 'You brought a gun and an opinion. We only needed the gun.' : !d.kills ? 'Thirty seconds, and not one of them noticed you were here.' : aim < 25 ? 'The wall would like to press charges.' : D.gone > d.kills ? 'More of them got away than didn\u2019t. That is called being the target.' : aim > 85 ? 'Good. Now imagine they shoot back.' : D.s > D.best && D.best ? 'Better. Still not somebody I would hide behind.' : 'They were made of wood, and they still had a chance.';

/* ---------- choosing the gun ---------- */
export function openDrill(k){
  if (mode !== 'board' || net || NO_MOUSE) return; if (k) pick = k; $('prac').hidden = true; $('drl').hidden = false; paint(); $('drlGo').focus({preventScroll:true});
}
function paint(){
  const box = $('drlL'); box.textContent = '';
  for (const t of 'pnbrqk'){ const col = mk('div'); col.append(mk('i', GLYPH[t] + '\uFE0E'), mk('small', NAMES[t]));
    ARMS[t].forEach((st, g) => { const b = mk('button'), s = drillBest(st.id || t), id = t + g; b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', id === pick); b.tabIndex = id === pick ? 0 : -1; b.dataset.k = id; b.append(mk('b', st.gun), mk('small', s ? num(s) : 'No score yet')); b.classList.toggle('done', !!s); b.onclick = () => { pick = id; mark(); }; b.ondblclick = go; col.append(b); }); box.append(col); }
}
function mark(){ for (const b of $('drlL').querySelectorAll('button')){ const on = b.dataset.k === pick; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } }
function go(){ $('drl').hidden = true; startRange(false, {t:pick[0], g:+pick[1]}); }
export function closeDrill(){ $('drl').hidden = true; }
export function drillReady(){
  $('drlGo').onclick = go; $('drlNo').onclick = () => { closeDrill(); $('prac').hidden = false; $('pracGo').focus({preventScroll:true}); }; $('pracGo').onclick = () => openDrill();
  $('drlL').addEventListener('keydown', e => { const d = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[e.code]; if (!d) return; e.preventDefault(); const l = [...$('drlL').querySelectorAll('button')], n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; n.click(); n.focus(); });
}

/* ---------- free practice: what kind of target it is ---------- */
const MISS = ['You missed. Again. On purpose?', 'The wall has a family too.', 'I am standing still, you know.', 'My grandmother shoots better, and she is a bishop.', 'Was that aimed at somebody?', 'I felt a breeze.', 'Try the end with the hole in it.', 'You and geometry are not on speaking terms.', 'I have seen stalemates with more danger in them.', 'Close. If I were a barn.', 'Should I come closer?', 'Warning shots are for people who can also hit.'],
  HIT = ['Ow. Lucky.', 'Even a stopped clock.', 'I let you have that one.', 'Finally. I was getting old.', 'Fine. One.', 'Tell everybody. Nobody will believe you.'], DODGE = ['Too slow.', 'Diagonal, darling.', 'Read you like an opening.'], IDLE = ['Any time you like.', 'Is this the practice, or the ability?', 'You are allowed to shoot.', 'I have been checked by worse. No, actually I have not.'];
const any = l => { let i; do i = Math.floor(Math.random() * l.length); while (l.length > 1 && l.was === i); l.was = i; return l[i]; };
const side = f => { const x = f.pos.x - player.pos.x, z = f.pos.z - player.pos.z, d = Math.hypot(x, z) || 1; return [-z / d, x / d]; };   // sideways, as you see it
const aimed = f => { const x = f.pos.x - player.pos.x, z = f.pos.z - player.pos.z, d = Math.hypot(x, z), a = Math.atan2(-x, -z) - player.yaw; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * d < .75; };
const jumpAside = (f, v, s) => { const [x, z] = side(f), k = Math.random() < .5 ? 1 : -1, r = A.half - 2.2; const m = Math.abs(f.pos.x + x * k * 2) > r || Math.abs(f.pos.z + z * k * 2) > r ? -k : k; f.go = {x:x * m * v, z:z * m * v, t:s}; };
const HABITS = {   // f.w: seconds until its next idea. Everything here moves f.pos, targetsMove() keeps it out of the walls
  p(){},   // stands there. Somebody has to
  n(f, dt){ if (f.pos.y <= 0 && (f.w -= dt) <= 0){ f.w = .7 + Math.random() * 1.3; f.vy = 6.4; jumpAside(f, 3.2, .62); } },   // hops, in ways nobody asked for
  b(f, dt){ f.w -= dt; f.eye = aimed(f) ? (f.eye || 0) + dt : 0; if (f.w <= 0 && (f.eye > .38 || f.near)){ f.w = 1.5; f.eye = 0; jumpAside(f, 9, .24); if (Math.random() < .25) speech(f, any(DODGE), 1.4); } f.near = 0; },   // steps aside when you take your time
  r(f, dt){ const [x, z] = side(f); f.pos.x += x * f.dir * 1.5 * dt; f.pos.z += z * f.dir * 1.5 * dt; if ((f.w -= dt) <= 0){ f.w = 3 + Math.random() * 2; f.dir *= -1; } },
  q(f, dt){ const [x, z] = side(f); f.pos.x += x * f.dir * 4.4 * dt; f.pos.z += z * f.dir * 4.4 * dt; if ((f.w -= dt) <= 0){ f.w = .3 + Math.random() * .9; f.dir *= -1; } },
  k(f, dt){ if ((f.w -= dt) <= 0){ f.w = 14 + Math.random() * 8; speech(f, any(IDLE), 2.6); } }   // the one with opinions
};
export function targetMoves(f, dt){
  HABITS[f.t](f, dt); if (f.go){ f.pos.x += f.go.x * dt; f.pos.z += f.go.z * dt; if ((f.go.t -= dt) <= 0) f.go = null; }
  f.vy -= 20 * dt; f.pos.y = Math.max(0, f.pos.y + f.vy * dt); if (!f.pos.y) f.vy = 0; const e = A.half - 1.4, x = f.pos.x, z = f.pos.z; f.pos.x = clamp(x, -e, e); f.pos.z = clamp(z, -e, e); if (f.pos.x !== x || f.pos.z !== z) f.dir *= -1; resolve(f);
}
export function targetsHear(list, hit){   // you fired. hit: who was in the way
  const up = list.filter(f => !f.down), king = up.find(f => f.t === 'k'), bishop = up.find(f => f.t === 'b'); if (bishop && aimed(bishop)) bishop.near = 1;
  if (!king) return; if (hit.length){ king.miss = 0; if (hit.includes(king) && Math.random() < .4) tell(king, HIT); return; } king.miss = (king.miss || 0) + 1; const wait = player.st.rate < .2 ? 9 : 3; if (king.miss >= wait){ king.miss = 0; tell(king, MISS); }
}
function tell(f, l){ if (f.quiet > duel.shots) return; f.quiet = duel.shots + (player.st.rate < .2 ? 10 : 3); f.w = 15; speech(f, any(l), 2.6); }
