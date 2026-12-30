import * as THREE from 'three';
import { $, A, T, K, V3, NAMES, GLYPH, HUMAN, NO_MOUSE, PGEO, GEO, STATS, api, cam, cfg, cleanName, duel, player, gunMesh, mode, net, sfx, shook, keyName, lockPointer, lsRead, lsWrite, markPick, mkFighter, myName, pieceRow, playerUpdate, redraw, enterMode, become, modeOver, leaveMode, showOv, openModes, spark, seeded } from './game.js';
import { PACE, courseOf, lookOf } from './courses.js'; import { RUNS, RUN_MOST } from './courselist.js'; import { HOUSE } from './ghosts.js';
import { played } from './menu.js'; import { note, toast } from './record.js'; import { signBtn } from './signin.js'; import { dayNow, dayEnds } from './daily.js'; import { ride } from './gadgets.js'; import { endCard } from './survival.js';
/* Blunderground, the obstacle run: over the roofs against the clock, next to the ghost of your best run. courses.js builds the courses, courselist.js has their names and medals.
   Everybody runs as fast as everybody else here (PACE), so the piece only decides which trick you have (TRICKS).
   The clock starts with your first step, and everything that moves starts with it. So the same run is the same every time, and the ghost has met the same towers you do.
   Falling puts you back at the last checkpoint and the clock goes on. A run with powers of the mod menu (duel.odd) is worth nothing, like everywhere.
   Best times and their ghosts stay in this browser: chessfile.fpsrun {t: piece, k: course, g: which ghost, top: {course: {piece: {ms, s: [ms at every checkpoint], g: the ghost}}}, day: which day the course 'day' was}.
   Signed in, a best time also goes to accounts/fps.js, for the board. Nothing at the top level here may use game.js. */
const KEY = 'chessfile.fpsrun', HZ = 12, LOW = 1.3, BOB = .62;   // HZ: how often a ghost is written down. LOW: whoever is lower than this fell off. BOB: the size of what swings
export const TRICKS = {p:{ab:'sprint', cd:6, say:'Sprint: a second and a half of pure panic.'}, n:{ab:'leap', cd:5, say:'Leap: skips a roof. Sometimes on purpose.'}, b:{ab:'dash', cd:4, say:'Dash: in the air too, in any direction. Even the wrong one.'},
  r:{ab:'step', cd:7, say:'Step: puts a tower in front of you for five seconds. Rooks bring their own floor.'}, q:{ab:'blink', cd:5, say:'Blink: six metres without the inconvenience of being there.'}, k:{ab:'decree', cd:8, say:'Decree: for one second, gravity does not apply to kings. Nor does anything that swings.'}};
const FELL = {roofs:['The street says hello.', 'Gravity: 1. You: 0.', 'That was a balcony. Was.', 'Somebody\u2019s car alarm is going off.', 'You found the shortcut. It goes down.'],
  towers:['The moat is there for a reason. You are the reason.', 'Splash. En passant.', 'The fish wave.', 'You castled out of the castle.', 'Pieces off the board don\u2019t come back. Except you, apparently.'],
  books:['Decaf would have been worse.', 'You are now a stain.', 'Chapter eleven: the fall.', 'Two sugars, one idiot.', 'The plot had a hole.']};
export const fmt = ms => { const c = Math.floor(ms / 10), m = Math.floor(c / 6000), s = (c % 6000 / 100).toFixed(2); return m ? m + ':' + s.padStart(5, '0') : s; };
const gap = ms => (ms < 0 ? '\u2212' : '+') + fmt(Math.abs(ms)), MEDAL = {gold:'Gold', silver:'Silver', bronze:'Bronze'}, medalOf = (k, ms) => Object.keys(MEDAL).find(m => RUNS[k][m] && ms <= RUNS[k][m]) || '';
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };

/* ---------- a ghost is a string: seven characters for every moment. Two for each of x, y and z, one for the direction ---------- */
const A0 = 35, N = 91, UNIT = .016, OFF = 64;   // from # on, without the backslash (that is the last one, so there is one less). UNIT: metres
const chr = v => String.fromCharCode(A0 + v + (v >= 57 ? 1 : 0)), num = (s, i) => { const v = s.charCodeAt(i) - A0; return v > 57 ? v - 1 : v; }, two = v => { v = Math.max(0, Math.min(N * N - 1, Math.round((v + OFF) / UNIT))); return chr(Math.floor(v / N)) + chr(v % N); };
export const pack = l => l.map(([x, y, z, a]) => two(x) + two(y) + two(z) + chr(Math.floor(((a / 6.28319 % 1) + 1) % 1 * N) % N)).join('');
const at2 = (s, i) => (num(s, i) * N + num(s, i + 1)) * UNIT - OFF;
export function ghostAt(s, sec, out){   // where it was then, or null when it is already there
  const f = sec * HZ, i = Math.floor(f), n = Math.floor(s.length / 7), k = f - i; if (i >= n - 1) return null; const a = i * 7, b = a + 7, p = [at2(s, a), at2(s, a + 2), at2(s, a + 4)], q = [at2(s, b), at2(s, b + 2), at2(s, b + 4)], far = Math.hypot(p[0] - q[0], p[2] - q[2]) > 2.5;   // it fell, and went back
  for (let j = 0; j < 3; j++) p[j] += far ? 0 : (q[j] - p[j]) * k; let y0 = num(s, a + 6), d = num(s, b + 6) - y0; if (d > N / 2) d -= N; if (d < -N / 2) d += N; out.set(...p); return (y0 + d * k + .5) / N * 6.28319;
}

/* ---------- best times ---------- */
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, okT = v => typeof v === 'string' && v.length === 1 && 'pnbrqk'.includes(v) ? v : 'n';
function load(){ const o = obj(lsRead(KEY, {})), top = obj(o.top), day = dayNow(); if (o.day !== day) delete top.day; return {t:okT(o.t), k:Object.hasOwn(RUNS, o.k) ? o.k : 'roofs', g:['best', 'own', 'house', 'off'].includes(o.g) ? o.g : 'best', top, day}; }
const recOf = (o, k, t) => { const r = obj(obj(o.top)[k])[t]; return r && r.ms > 0 && r.ms < RUN_MOST ? r : null; }, bestOf = (o, k) => [...'pnbrqk'].map(t => ({t, r:recOf(o, k, t)})).filter(x => x.r).sort((a, b) => a.r.ms - b.r.ms);
export function runBest(){ const o = load(), b = bestOf(o, 'roofs')[0], n = Object.keys(RUNS).filter(k => k !== 'day' && bestOf(o, k)[0] && medalOf(k, bestOf(o, k)[0].r.ms) === 'gold').length; return n ? n + (n === 1 ? ' gold medal' : ' gold medals') : b ? RUNS.roofs.name + ' in ' + fmt(b.r.ms) : ''; }
function ghostFor(o, k, t){   // {s: the string, t: the piece, ms, sp: its times at the checkpoints, who}
  if (o.g === 'off') return null; const h = HOUSE[k], b = bestOf(o, k)[0], own = o.g === 'own' ? recOf(o, k, t) : null, mine = o.g === 'house' ? null : own ? {t, r:own} : o.g === 'own' ? null : b; if (mine && typeof mine.r.g === 'string') return {s:mine.r.g, t:mine.t, ms:mine.r.ms, sp:mine.r.s || [], who:'your best'};
  return h ? {s:h.g, t:h.t, ms:h.ms, sp:h.s, who:'the caretaker'} : null;   // nobody runs this course as often as whoever has to clean it
}

/* ---------- the panel ---------- */
let S = null, built = false, asked = 0, when = 'all';
const key = k => 'run:' + k + (k === 'day' ? ':' + dayNow() : ''), title = k => k === 'day' ? courseOf(key(k), seeded).name : RUNS[k].name;
const keep = () => lsWrite(KEY, S);
export function againRun(){ if (mode !== 'board' || net || NO_MOUSE) return; S = load(); begin(); }
export function openRun(k){
  if (mode !== 'board' || net || NO_MOUSE) return; S = load(); if (k && Object.hasOwn(RUNS, k)) S.k = k;
  if (!built){ built = true; pieceRow('runMe', 'pnbrqk', t => { S.t = t; keep(); draw(); });
    for (const c in RUNS){ const b = el('button'); b.type = 'button'; b.dataset.k = c; b.setAttribute('role', 'radio'); b.onclick = () => { S.k = c; keep(); draw(); board(); }; $('runK').append(b); }
    $('runK').onkeydown = e => { const d = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[e.key]; if (!d) return; e.preventDefault(); const l = [...$('runK').children], n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; n.click(); n.focus(); };
    $('runG').onchange = e => { S.g = e.target.value; keep(); }; $('runGo').onclick = begin; $('runNo').onclick = () => { $('run').hidden = true; openModes(); }; }
  draw(); board(); $('run').hidden = false; $('runGo').focus({preventScroll:true});
}
function draw(){
  for (const b of $('runK').children){ const k = b.dataset.k, on = k === S.k, r = bestOf(S, k)[0], m = r && medalOf(k, r.r.ms); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; b.replaceChildren(el('b', title(k)), el('small', r ? (m ? MEDAL[m] + ', ' : '') + fmt(r.r.ms) : k === 'day' ? 'New today' : 'No time yet')); b.className = m || ''; }
  const R = RUNS[S.k], l = bestOf(S, S.k), left = Math.max(1, Math.round((dayEnds() - Date.now()) / 36e5)); $('runP').textContent = S.k === 'day' ? 'Today only, the same for everybody. A new one in ' + left + (left === 1 ? ' hour.' : ' hours.') : R.text; markPick('runMe', S.t); $('runMeT').textContent = TRICKS[S.t].say; $('runG').value = S.g;
  $('runMd').textContent = R.gold ? Object.keys(MEDAL).map(m => MEDAL[m] + ' ' + fmt(R[m])).join(', ') : 'No medals here. Only regret.'; const box = $('runTop'); box.textContent = ''; if (!l.length) box.append(el('li', 'No time yet. The caretaker\u2019s ghost shows you the way.', 'none')); if (!l.length && S.k === 'day') box.lastChild.textContent = 'No time yet. Somebody has to be first.';
  for (const {t, r} of l.slice(0, 6)){ const i = el('li'); i.append(el('i', GLYPH[t] + '\uFE0E'), el('b', fmt(r.ms)), el('span', NAMES[t] + (medalOf(S.k, r.ms) ? ', ' + MEDAL[medalOf(S.k, r.ms)].toLowerCase() : ''))); box.append(i); }
}
const boardName = k => k === 'day' ? 'runday' : 'run' + RUNS[k].id + (when === 'week' ? 'w' : '');
async function board(){   // the fastest of everybody who wants to be seen
  const box = $('runB'), n = ++asked, k = S.k; box.textContent = ''; if (!myName()) return void box.append(el('p', 'Sign in and your times go on the board, next to other people\u2019s.', 'note'), signBtn());
  const list = el('ol', null, 'recL'); list.append(el('li', 'Looking\u2026')); if (k !== 'day'){ const s = el('div', null, 'seg'); for (const [w, x] of [['all', 'All time'], ['week', 'This week']]){ const b = el('button', x); b.type = 'button'; b.setAttribute('aria-pressed', w === when); b.onclick = () => { when = w; board(); }; s.append(b); } box.append(s); } box.append(list);
  let r; try { r = await api('/api/leaderboard?type=fps&when=' + boardName(k) + '&scope=all'); } catch (e){ if (n === asked) list.replaceChildren(el('li', e.message)); return; } if (n !== asked) return; list.textContent = '';
  const rows = r.rows.filter(x => x.value > 0), top = rows.filter(x => x.place <= 5), me = rows.find(x => x.me); if (me && !top.includes(me)) top.push(me); if (!top.length) list.append(el('li', 'Nobody yet. The first one is the fastest.'));
  for (const x of top){ const li = el('li', null, x.me ? 'me' : ''), s = el('span'); s.append(el('b', cleanName(x.name) + (x.me ? ' (you)' : ''))); li.append(el('i', x.place), s, el('small', NAMES[x.piece] || ''), el('strong', fmt(RUN_MOST - x.value))); list.append(li); }
  const b = el('button', r.on ? 'Hide me' : 'Let everybody see me'); b.type = 'button'; b.onclick = async () => { b.disabled = true; try { await api('/api/progress/board', 'POST', {on:!r.on}); } catch (e){ toast(e.message); } if (n === asked) board(); }; const f = el('div', null, 'recF'); f.append(el('span', r.on ? 'Everybody can see your times.' : 'Only you and your friends see yours.', 'note'), b); box.append(f);
}

/* ---------- the server only believes a time that fits between two of its own clocks ---------- */
let open = null;   // {k, day, id: a promise}
function ask(){ if (!myName()) return void (open = null); const day = dayNow(), o = open = {k:S.k, day, who:myName(), id:api('/api/progress/fps/run/start', 'POST', {course:S.k, piece:S.t}).then(r => r.id, () => null)}; return o; }
async function tell(k, t, ms){ const o = open && open.k === k && open.who === myName() ? open : null, id = o && await o.id; if (!id) return; try { const r = await api('/api/progress/fps/run/end', 'POST', {id, piece:t, ms:Math.round(ms)}); if (r.record) toast('Your best time is on the board'); } catch (e){ if (e.status === 400) toast(e.message); if (open === o) open = null; } }

/* ---------- a run ---------- */
let R = null, sayT = 0;
const say = (big, small = '', secs = 1.6) => { $('sayT').textContent = big; $('sayS').textContent = small; $('say').hidden = false; sayT = secs; };
const turn = d => -d * Math.PI / 2;
function begin(){
  $('run').hidden = true; played('run'); const {k, t} = S, theme = key(k); if (!open || open.k !== k || open.who !== myName() || open.day !== dayNow()) ask();
  enterMode(run, {seed:1, theme, w:'all'}); const c = A.big.course, st = {...STATS[t], sp:PACE, ab:TRICKS[t].ab, cd:TRICKS[t].cd, none:true, run:true}; become(t, 0, 0, 0, {st, make:() => st}); $('duel').classList.add('running');
  R = {k, t, c, day:dayNow(), g:ghostFor(S, k, t), look:A.big.look, parts:[], rides:[], hams:[], sky:A.sc.children.find(o => o.renderOrder === -1)}; scenery(); if (R.g) R.f = spirit(R.g.t);
  reset(); lockPointer(); say(title(k), 'The clock starts with your first step. ' + keyName(cfg.keys.rl) + ' starts over.', 4);
}
function reset(){   // back to the start, with everything where it was
  Object.assign(R, {on:false, t0:0, sec:0, at:0, sp:[], falls:0, tape:[], next:0, hop:0, float:0, edge:0, missed:0, over:false, floor:0}); for (const b of A.boxes) if (b.exp) b.exp = 1e-6; put(0); for (const s of R.parts) s.mat.opacity = s.i ? s.end ? .3 : .22 : 0; world(0); if (R.f) R.f.mesh.visible = false; if (sayT > 0) $('say').hidden = true;
}
function put(i){   // stand at checkpoint i
  const s = R.c.saves[i], b = i ? s : R.c.boxes[0]; player.pos.set(i ? s.x : b.sx, s.h, i ? s.z : b.sz); player.yaw = turn(s.d); player.pitch = -.06; player.vy = 0; player.imp.set(0, 0, 0); player.ride = null; player.slideT = player.sprintT = player.shieldT = 0; player.padT = player.lineT = 0; R.float = 0; if (!R.on) player.abT = 0; R.floor = s.h; cam.position.set(player.pos.x, player.pos.y + 1.6, player.pos.z);
}
function spirit(t){   // whoever you race against: you can see through it
  const m = new THREE.MeshBasicMaterial({color:0xbfe6ff, transparent:true, opacity:.4, depthWrite:false}), f = mkFighter(HUMAN === 'w' ? t.toUpperCase() : t, false, 0, 0, 0, 'none', {mat:m}); f.bub.visible = false; f.see = m; return f;
}
function scenery(){   // everything that moves, and the lights at the checkpoints
  const sc = A.sc, L = lookOf(R.look), lam = c => new THREE.MeshLambertMaterial({color:c}), body = lam(L.ride), iron = lam(0x2b3038), rope = lam(0xd9c79c), red = new THREE.MeshBasicMaterial({color:0xff6a4d}), edge = new THREE.MeshBasicMaterial({color:L.edge}), add = (g, geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  for (const q of R.c.rides){   // a rook that nobody told to stop
    const g = new THREE.Group(), p = (PGEO.r || GEO.r).clone(); p.computeBoundingBox(); const s = p.boundingBox.getSize(V3()), o = add(g, p, body, 0, 0, 0); o.scale.set(q.hx * 1.7 / s.x, (q.h - .24) / s.y, q.hz * 1.7 / s.z); add(g, new THREE.BoxGeometry(q.hx * 2, .26, q.hz * 2), body, 0, q.h - .13, 0); for (const e of [-1, 1]){ add(g, new THREE.BoxGeometry(q.hx * 2, .03, .09), edge, 0, q.h + .008, e * (q.hz - .045)); add(g, new THREE.BoxGeometry(.09, .03, q.hz * 2), edge, e * (q.hx - .045), q.h + .008, 0); }
    const b = A.addBox(q.x, q.z, q.hx, q.hz, q.h, 0x888888); b.mesh.visible = false; sc.add(g); R.rides.push({q, b, g});
  }
  for (const q of R.c.hams){ const g = new THREE.Group(), a = new THREE.Group(), y = q.h + q.len + .95, [u, v] = q.ax; for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(.24, y + .3, .24), iron, u * s * 4.6, (y + .3) / 2, v * s * 4.6); add(g, new THREE.BoxGeometry(u ? 9.4 : .3, .3, v ? 9.4 : .3), iron, 0, y + .2, 0); g.position.set(q.x, 0, q.z);
    a.position.y = y; add(a, new THREE.CylinderGeometry(.05, .05, q.len, 6), rope, 0, -q.len / 2, 0); add(a, new THREE.SphereGeometry(BOB, 18, 14), iron, 0, -q.len, 0); add(a, new THREE.TorusGeometry(BOB, .07, 8, 24), red, 0, -q.len, 0).rotation.x = Math.PI / 2; g.add(a); sc.add(g); R.hams.push({q, a, p:V3(), t:0}); }
  R.c.saves.forEach((s, i) => { if (!i) return; const end = i === R.c.saves.length - 1, m = new THREE.MeshBasicMaterial({color:end ? 0xffcf5a : 0x58d6ff, transparent:true, opacity:.22, depthWrite:false, side:THREE.DoubleSide, fog:false}); const o = add(sc, new THREE.CylinderGeometry(1.3, 1.3, 26, 24, 1, true), m, s.x, s.h + 13, s.z); o.renderOrder = 3; R.parts.push({i, end, mat:m});
    if (end){ const p = (PGEO.k || GEO.k).clone(); p.computeBoundingBox(); const k = 1.5 / p.boundingBox.max.y; R.king = add(sc, p, new THREE.MeshStandardMaterial({color:0xffcf5a, metalness:.6, roughness:.3, emissive:0x6a4a00}), s.x, s.h + .5, s.z); R.king.scale.setScalar(k); } });
}
const TAU = Math.PI * 2;
export const rideAt = (q, t) => q.amp * Math.sin(TAU * t / q.per + q.ph), swingAt = (q, t) => 1.05 * Math.sin(TAU * t / q.per + q.ph);
function world(t){   // where everything is, t seconds after the start
  for (const r of R.rides){ const {q, b} = r, d = rideAt(q, t), x = q.x + q.ax[0] * d, z = q.z + q.ax[1] * d, on = player && !player.ride && Math.abs(player.pos.y - q.h) < .06 && player.vy <= 0 && Math.abs(player.pos.x - b.x) < q.hx + .15 && Math.abs(player.pos.z - b.z) < q.hz + .15; if (on && R.on){ player.pos.x += x - b.x; player.pos.z += z - b.z; }
    b.x = x; b.z = z; b.box.min.set(x - q.hx, 0, z - q.hz); b.box.max.set(x + q.hx, q.h, z + q.hz); r.g.position.set(x, 0, z); }
  for (const h of R.hams){ const {q, a} = h, w = swingAt(q, t); if (q.ax[0]) a.rotation.z = w * q.ax[0]; else a.rotation.x = -w * q.ax[1]; const s = Math.sin(w) * q.len; h.p.set(q.x + q.ax[0] * s, q.h + q.len + .95 - Math.cos(w) * q.len, q.z + q.ax[1] * s); }
}
function swingHits(){   // it does not stop for you
  if (player.shieldT > 0 || R.float > 0) return; for (const h of R.hams){ const p = player.pos, dx = p.x - h.p.x, dz = p.z - h.p.z, dy = p.y + .75 - h.p.y; if (h.t > R.sec || dx * dx + dz * dz + dy * dy > (BOB + .55) ** 2) continue; h.t = R.sec + .8; const q = h.q, v = Math.cos(TAU * R.sec / q.per + q.ph) < 0 ? -1 : 1; player.imp.set(q.ax[0] * v * 15, 0, q.ax[1] * v * 15); player.vy = 4.5; player.slideT = 0; shook.v = 1; sfx.thud(null); spark(h.p, 0xffb04a); }
}
function fell(){
  R.falls++; sfx.falling({d:6, pan:0}); shook.v = .6; const l = FELL[R.look]; let i = Math.floor(Math.random() * l.length); if (i === R.joke) i = (i + 1) % l.length; R.joke = i; put(R.at); say(l[i], R.falls === 5 ? 'Five times. The roofs are the high parts.' : '', 1.5);
}
function reach(){   // checkpoints, in the right order
  const p = player.pos; for (let i = R.at + 1; i < R.c.saves.length; i++){ const s = R.c.saves[i]; if (Math.abs(p.x - s.x) > s.hx + .2 || Math.abs(p.z - s.z) > s.hz + .2 || p.y < s.h - .1 || p.y > s.h + 2.5) continue;
    if (i > R.at + 1){ if (T > R.missed){ R.missed = T + 3; say('You skipped a checkpoint', 'Look for the blue light. It misses you.', 2.4); } return; }
    R.at = i; const ms = R.sec * 1000; R.sp.push(Math.round(ms)); if (i === R.c.saves.length - 1) return done(ms); sfx.perk(); for (const q of R.parts) if (q.i === i) q.mat.opacity = .05; const g = R.g && R.g.sp[i - 1]; say('Checkpoint ' + i + ' of ' + (R.c.saves.length - 2), g ? gap(ms - g) + ' against ' + R.g.who : '', 1.8); return; }
}
function small(dt){
  if (R.on){ R.sec += dt; world(R.sec); if (R.float > 0){ R.float -= dt; player.vy = Math.max(player.vy, 20 * dt); } }
  if (!player.ride && R.on && !(player.lineT > T)) for (const l of A.lines) if (Math.hypot(player.pos.x - l.p.x, player.pos.z - l.p.z) < .95 && Math.abs(player.pos.y - l.p.y) < 1.4){ ride(player, l, 0); break; }
  if (R.edge > 0 && (R.edge -= dt) > 0 && K[cfg.keys.jump] && player.vy <= 0 && player.pos.y < R.floor){ player.vy = 6.2; player.pos.y = R.floor; R.edge = 0; }   // a tenth of a second late still counts as a jump
  playerUpdate(player, dt); gunMesh.visible = false; if (player.pos.y === player.fl){ R.floor = player.pos.y; R.edge = .1; } else if (player.vy > 0) R.edge = 0; if (!R.on) return;
  swingHits(); while (R.next <= R.sec){ R.tape.push([player.pos.x, player.pos.y, player.pos.z, player.yaw]); R.next += 1 / HZ; } if (player.pos.y < LOW) fell(); reach();
}
const run = {
  get leaveText(){ return duel.over ? 'Main screen' : 'Give up'; }, live:() => false, pauseText:() => 'The clock is waiting. The ghost is pretending to tie its shoes.', pauseAlt:() => ({text:'Start over', fn:() => { again(); }}),
  title:() => R ? fmt(R.sec * 1000) : '', rivals:() => [], strike:(f, t) => t.hp, heat:() => R && R.on ? .55 : .1, key(){},
  press(code, shift, raw){ if (code === cfg.keys.rl){ again(); return true; } return code === cfg.keys.toss || code === cfg.keys.shove || code === cfg.keys.use; },
  trick(f, fwd){   // the two abilities that only exist here
    if (f.st.ab === 'decree'){ R.float = 1.1; f.vy = Math.max(0, f.vy); say('Decree', 'Gravity is suspended.', 1); return; }
    const h = f.pos.y > R.floor - .3 ? R.floor : Math.max(2, f.pos.y - .2), b = A.addBox(f.pos.x + fwd.x * 3.3, f.pos.z + fwd.z * 3.3, 1.3, 1.3, h, 0x8a7f6a); b.exp = T + 5; sfx.thud(null);
  },
  update(dt){
    if (!R || R.over) return; const go = [cfg.keys.f, cfg.keys.b, cfg.keys.l, cfg.keys.r, cfg.keys.jump, cfg.keys.ab].some(c => K[c]); if (!R.on && go){ R.on = true; R.tape = []; R.next = 0; if (sayT > .5) sayT = .5; }
    for (let n = Math.ceil(dt * 90), i = 0; i < n; i++){ small(dt / n); if (R.over) return; }   // in small steps, so a slow computer jumps exactly as far as a fast one
    if (R.sky) R.sky.position.set(cam.position.x, 0, cam.position.z); if (R.king) R.king.rotation.y += dt * 1.5; if (sayT > 0 && (sayT -= dt) <= 0) $('say').hidden = true; haunt(); hud(); redraw();
  },
  leave(){ leaveMode(); }, stop(){ $('say').hidden = true; $('scoreT').textContent = $('scoreS').textContent = ''; $('duel').classList.remove('running'); R = null; }
};
const P = new THREE.Vector3();
function haunt(){
  const f = R.f; if (!f) return; const yaw = R.on ? ghostAt(R.g.s, R.sec, P) : null; f.mesh.visible = yaw !== null; if (yaw === null) return; f.pos.copy(P); f.mesh.position.copy(P); f.mesh.rotation.y = yaw; f.bub.visible = false; const d = P.distanceTo(cam.position); f.see.opacity = Math.max(0, Math.min(.42, (d - 1.6) * .3));
}
function hud(){ const n = R.c.saves.length - 2, a = R.at + '/' + n; if (R.shown === a) return; R.shown = a; $('scoreT').textContent = R.at + ' / ' + n; $('scoreS').textContent = R.g ? (R.g.who === 'your best' ? 'Best ' : 'Caretaker ') + fmt(R.g.ms) : 'No time yet'; }
function again(){ if (duel.odd || R.k === 'day' && R.day !== dayNow()) return begin(); reset(); R.shown = ''; if (mode === 'duel') lockPointer(); }
function done(ms){
  const r = R, odd = duel.odd, d = duel, was = bestOf(S, r.k)[0], own = recOf(S, r.k, r.t), late = r.k === 'day' && r.day !== dayNow(), better = !odd && !late && (!own || ms < own.ms), first = better && (!was || ms < was.r.ms), gave = medalOf(r.k, ms), had = was ? medalOf(r.k, was.r.ms) : ''; r.over = true; r.tape.push([player.pos.x, player.pos.y, player.pos.z, player.yaw]);
  if (better){ S.top[r.k] = {...obj(S.top[r.k]), [r.t]:{ms:Math.round(ms), s:r.sp, g:pack(r.tape)}}; keep(); } if (first) tell(r.k, r.t, ms); if (!odd) note('run', {n:1, w:1, t:r.sec}, {}, null, true);
  modeOver(true); $('say').hidden = true; if (gunMesh) gunMesh.visible = false;
  setTimeout(() => { if (duel !== d) return; const up = gave && gave !== had && first, lines = odd ? 'With powers on, so this one is not kept.' : late ? 'It is tomorrow already, so this course is gone.' : first ? was ? fmt(was.r.ms - ms) + ' seconds off your best. That is the new ghost.' : 'That is the time to beat. The ghost is taking notes.' : own && !better ? fmt(ms - own.ms) + ' seconds behind your best' + (own === was.r ? '.' : ' with the ' + NAMES[r.t].toLowerCase() + '.') : 'Your best with the ' + NAMES[r.t].toLowerCase() + '.', nxt = ['gold', 'silver', 'bronze'].filter(m => RUNS[r.k][m] && RUNS[r.k][m] < ms).pop();
    showOv(up ? MEDAL[gave] + ', ' + fmt(ms) : fmt(ms) + ' seconds', lines + (nxt ? '\n' + fmt(ms - RUNS[r.k][nxt]) + ' seconds from ' + MEDAL[nxt].toLowerCase() + '.' : '') + (r.falls ? '' : '\nNot a single fall. Suspicious.'), 'Again', begin, {text:'Another course', fn:() => { const k = r.k; leaveMode(); openRun(k); }});
    endCard({tiles:[[MEDAL[gave] || '\u2013', 'medal'], [r.falls, r.falls === 1 ? 'fall' : 'falls'], [r.g && r.g.sp.length === r.sp.length ? gap(ms - r.g.ms) : '\u2013', r.g ? 'against ' + r.g.who : 'no ghost'], [first || !was ? fmt(Math.min(ms, was ? was.r.ms : ms)) : fmt(was.r.ms), 'your best']], taken:{}}); }, 900);
}
