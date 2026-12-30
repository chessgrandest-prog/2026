import * as THREE from 'three';
import { A, T, V3, clamp, duel, cast, mid, sees, phys, fire, lvOf, reload, useAbility, lsRead, lsWrite } from './game.js';
import { makeNav } from './nav.js';
import { botToss } from './throws.js';
import { canSwap, spare, swapTo } from './swap.js';
import { SHOVE, canShove, shove, slide, squash, taunt } from './moves.js';
/* Blunderground, how bots fight. botThink() moves one of them for one frame, in every mode; game.js, ffa.js, coop.js, survival.js and battle.js call it.

   What makes one good or bad is its lv (BOTS in game.js): spr, see, rate and strafe as ever, and
     lag, settle   it guesses where you are going. When you change direction the guess is wrong: by your speed times lag, and it takes settle seconds to get over it.
                   Standing still or running in a straight line is easy to hit, going back and forth is not. Without lag (Survival) it always knows
     wit           0 to 1: how often it uses the room. Behind something to reload, or when it is hurt, out for a shot and back in, and up on things on the big maps
   What makes one a character is its habit (HABITS): numbers that everything here is multiplied by.
   keeper is the bot that keeps up with you: how good it is moves up when you win and down when you lose, and stays in this browser.

   A bot only knows where you are while it sees or hears you. After that it goes to where you were, and only then it is told again.
   Nothing at the top level here may use game.js. */

/* ---------- characters. want: the distance it likes, hide: how often it takes cover, camp: seconds it waits for you there, toss, shove, taunt, hop: how often it does that, strafe, rush: goes for you while it reloads ---------- */
const PLAIN = {want:1, hide:1, camp:0, toss:1, shove:1, taunt:0, hop:0, strafe:1, rush:0, high:1, swap:0};
export const HABITS = {
  Gary:{camp:7, hide:1.7, want:1.3, strafe:.8, taunt:.3, tip:'Gary camps. Go around, or throw something in there.'},
  Bertha:{rush:1, want:.35, hide:.15, shove:2.2, tip:'Bertha rushes. Walk backwards and keep shooting.'},
  Vlad:{hide:1.7, want:.7, shove:1.6, swap:.6, tip:'Vlad hides until you reload. So don\u2019t, where Vlad can see it.'},
  Pip:{hop:1.1, strafe:1.2, hide:.7, tip:'Pip never stops jumping. Wait for the landing.'},
  Duchess:{want:1.45, taunt:1.6, high:2.5, shove:.4, tip:'Duchess likes to look down on people. Check the furniture.'},
  Rocco:{rush:.7, want:.3, shove:4, hide:.5, taunt:.4, tip:'Rocco shoves. Keep your distance.'},
  Olga:{want:1.6, camp:4, hide:1.3, strafe:.7, high:1.6, tip:'Olga stays far away. Get close, it ruins the evening.'},
  Kevin:{toss:5, want:.9, tip:'Kevin throws everything he owns.'},
  'Sir Loses':{hide:3, want:1.3, shove:.5, taunt:.8, tip:'Sir Loses runs when it hurts. Finish the job.'},
  Mildred:{camp:3, hide:1.4, strafe:.55, toss:1.6, tip:'Mildred crouches behind things. Aim lower.'},
  Blunderbuss:{swap:2.5, want:.6, toss:1.5, rush:.4, tip:'Blunderbuss changes guns all the time. That is when you shoot.'}
};

const lost = {}; export const tipOf = n => { if (!n || !HABITS[n]) return ''; lost[n] = (lost[n] || 0) + 1; return lost[n] > 1 ? '\n' + HABITS[n].tip : ''; };   // from the second time on that n got you
export const WHO = Object.keys(HABITS), habit = name => Object.hasOwn(HABITS, name) ? {...PLAIN, ...HABITS[name]} : PLAIN, habitOf = f => f.habit || PLAIN;

/* ---------- the one that keeps up with you ---------- */
const KEEP = 'chessfile.fpskeep', LOWEST = -.8, HIGHEST = 3.4;   // 0 is Easy, 1 Normal, 2 Hard, 3 Nightmare, and it goes a little past both ends
let skill = null, runs = 0;
const load = () => { if (skill !== null) return; const o = lsRead(KEEP, {}) || {}; skill = Number.isFinite(o.s) ? clamp(o.s, LOWEST, HIGHEST) : .7; runs = Number.isFinite(o.n) ? Math.max(0, o.n) : 0; };
export function kept(won, size = 1){   // you won or lost something against it. size: 1 for a duel, less for one kill in a match
  load(); const step = .34 * size * Math.max(.45, 1 - runs / 14); skill = clamp(skill + (won ? step : -step), LOWEST, HIGHEST); runs += size; lsWrite(KEEP, {s:Math.round(skill * 1000) / 1000, n:Math.round(runs * 10) / 10});
}
export function makeKeeper(B, levels){   // B: the four fixed ones, levels: their chess. Everything about it is worked out from skill, at the moment somebody asks
  const L = [B.easy, B.normal, B.hard, B.nightmare], mix = (k, log) => { load(); const i = clamp(Math.floor(skill), 0, 2), q = skill - i, a = L[i][k], b = L[i + 1][k]; return log ? a * Math.pow(b / a, q) : a + (b - a) * q; }, o = {name:'Keeps up with you', keeper:true};
  for (const [k, log] of [['spr', 1], ['see', 1], ['rate', 1], ['lag', 1], ['settle', 1], ['strafe', 0], ['wit', 0], ['elo', 0]]) Object.defineProperty(o, k, {enumerable:true, get:() => k === 'wit' ? clamp(mix(k), 0, 1) : k === 'elo' ? Math.round(clamp(mix(k), 700, 1900)) : mix(k, log)});
  Object.defineProperty(o, 'lv', {enumerable:true, get:() => { load(); return levels[clamp(Math.round(skill), 0, 3)]; }}); Object.defineProperty(o, 'like', {enumerable:true, get:() => { load(); return ['easy', 'normal', 'hard', 'nightmare'][clamp(Math.round(skill), 0, 3)]; }}); return o;   // like: which of the four it is closest to, for its chess
}
export function keeperNow(){ load(); const n = ['Easy', 'Normal', 'Hard', 'Nightmare'], s = Math.round(skill * 2) / 2; return s < 0 ? 'a little below Easy' : s > 3 ? 'above Nightmare' : s % 1 ? 'between ' + n[s - .5] + ' and ' + n[s + .5] : 'about ' + n[s]; }   // in words, for whoever picks it

/* ---------- aiming ---------- */
const share = r => r < .1 ? .2 : r < .2 ? .8 : r < .5 ? .95 : .45;   // how much of the wrong guess counts, by the seconds between two shots: a gun that fires slowly waits for the right moment, and a minigun walks its bullets onto you. Measured, so that every piece stays about as good as it was
const CAP = 1.1;   // metres its guess can be off by at most, however fast you are
const JUMP = 22;   // faster than this is not running, it is blinking
function follow(f, p, dt, lv){   // where it thinks p is going
  const a = f.ai; if (a.who !== p){ a.who = p; a.px = p.pos.x; a.py = p.pos.y; a.pz = p.pos.z; a.gx = a.gy = a.gz = a.ox = a.oy = a.oz = a.busy = 0; } if (dt <= 0) return;
  let x = (p.pos.x - a.px) / dt, y = (p.pos.y - a.py) / dt, z = (p.pos.z - a.pz) / dt; a.px = p.pos.x; a.py = p.pos.y; a.pz = p.pos.z; const v = Math.hypot(x, z); if (v > JUMP){ x *= JUMP / v; z *= JUMP / v; } y = clamp(y, -8, 8);
  const lag = (lv.lag || 0) * share(f.st.rate), k = 1 - Math.exp(-dt / (lv.settle || .3)); a.gx += (x - a.gx) * k; a.gy += (y - a.gy) * k; a.gz += (z - a.gz) * k; a.ox = (a.gx - x) * lag; a.oy = (a.gy - y) * lag * .6; a.oz = (a.gz - z) * lag; { const o = Math.hypot(a.ox, a.oz); if (o > CAP){ a.ox *= CAP / o; a.oz *= CAP / o; } }
  const dx = p.pos.x - f.pos.x, dz = p.pos.z - f.pos.z, d = Math.hypot(dx, dz) || 1; a.busy += (Math.min(1, Math.abs(x * dz - z * dx) / d / 6) - a.busy) * Math.min(1, dt * 5);   // busy: how much it is moving across
}
export const aimAt = (f, p) => { const a = f.ai, on = a.who === p; return V3(p.pos.x + (on ? a.ox : 0), p.pos.y + mid(p) + (on ? a.oy : 0), p.pos.z + (on ? a.oz : 0)); };
export const shaky = (f, lv) => lv.lag ? lv.spr * (.85 + 1.5 * (f.ai.busy || 0)) : lv.spr;   // the extra error of its aim: a little less against somebody who stands there
export const HEAR = 15; export const loud = f => { f.loudT = T + .35; };   // somebody made a noise

/* ---------- the room ---------- */
const D = new THREE.Vector3(), W = new THREE.Vector3(), O = new THREE.Vector3(), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), navOf = () => A.nav = A.nav || makeNav(A);
const open = (p, x, y, z) => { O.set(p.pos.x, p.pos.y + 1.35, p.pos.z); D.set(x - O.x, y - O.y, z - O.z); const d = D.length(); return cast(O, D.normalize(), []).wall > d - .12; };   // can p see this point?
function cover(f, p, far){   // the best place nearby that p can't see
  const nav = navOf(); let best = null, bs = far + 4;
  for (const b of A.boxes){
    if (b.h < .8 || flat(b, f.pos) > far + Math.max(b.hx, b.hz) || (b.exp && b.exp - T < 1.5)) continue; const x = b.x - p.pos.x, z = b.z - p.pos.z, l = Math.hypot(x, z); if (l < 1.5) continue; const ux = x / l, uz = z / l, t = Math.min(b.hx / Math.max(1e-3, Math.abs(ux)), b.hz / Math.max(1e-3, Math.abs(uz))) + .68, cx = b.x + ux * t, cz = b.z + uz * t, low = b.h < 1.5;
    if (!nav.free(cx, cz)) continue; const d = Math.hypot(cx - f.pos.x, cz - f.pos.z), s = d + (nav.clear(f.pos.x, f.pos.z, cx, cz) ? 0 : 3) + (Math.hypot(cx - p.pos.x, cz - p.pos.z) < 4.5 ? 6 : 0) + (low ? .6 : 0); if (s >= bs) continue;
    if (open(p, cx, low ? .5 : 1, cz) || (!low && open(p, cx, .4, cz))) continue; const w = b.hx * Math.abs(uz) + b.hz * Math.abs(ux) + .75; bs = s; best = {x:cx, z:cz, low, sx:-uz * w, sz:ux * w};
  }
  return best;
}
function out(c, p){   // where to step out from behind it
  if (c.low) return {x:c.x, z:c.z}; const nav = navOf(), s = Math.random() < .5 ? 1 : -1; for (const k of [s, -s]) for (const w of [1, 1.35]){ const x = c.x + c.sx * k * w, z = c.z + c.sz * k * w; if (nav.free(x, z) && open(p, x, .9, z)) return {x, z}; } return null;
}
function hide(f, p, dt, los, dist, lv, h){   // is it behind something, or should it be? Returns what to do, or null for: fight
  const ai = f.ai; let q = ai.hide; const full = Math.min(f.max, f.hp0 || f.max); if (f.hp > full * .6) ai.fled = false;
  if (!q){
    if (!los || dist < 3.2 || (ai.hideAt || 0) > T) return null; const hurt = f.hp < full * .42 && !ai.fled, dry = f.rl > .8 && !h.rush, slow = f.st.rate >= .5 && f.cd > .3 && f.ammo > 0 && ai.seen > lv.see; if (!hurt && !dry && !slow) return null;
    ai.hideAt = T + (slow && !hurt && !dry ? .5 : 1.4); if (Math.random() > lv.wit * h.hide * (hurt ? .9 : dry ? .75 : .35)) return null; const c = cover(f, p, hurt ? 8 : dry ? 6 : 2.6); if (!c) return null; if (hurt) ai.fled = true;
    q = ai.hide = {...c, t:hurt ? Math.max(f.rl, .9 + Math.random() * 1.3) : dry ? f.rl : Math.max(.2, f.cd - .1), end:T + 4.5}; if (flat(q, f.pos) > 2.6 && Math.random() < lv.wit){ navOf().dir(f.pos, q, W); slide(f, W); }
  }
  q.t -= dt; const d = flat(q, f.pos); if (T > q.end || (q.t <= 0 && f.rl <= 0) || (d < .5 && los && f.rl <= 0 && f.cd <= 0) || dist < 2.4){ ai.hide = null; ai.hideAt = T + (h.hide > 1 ? 2 : 3.2) + Math.random() * 2; ai.out = h.camp && !los ? null : out(q, p); ai.outT = 1.5; if (h.camp && !los && (ai.campAt || 0) < T) ai.camp = {x:q.x, z:q.z, low:q.low, t:h.camp * (.6 + Math.random() * .6)}; return null; }
  if (d > .3) navOf().dir(f.pos, q, W); else W.set(0, 0, 0); return {go:W, duck:q.low && d < 1.2, still:d <= .3};
}
function perch(f, p, dt, los, dist, lv, h){   // big maps only: up on something, to shoot from there
  const ai = f.ai; let q = ai.up2; if (!q){ if ((ai.upAt || 0) > T) return null; ai.upAt = T + 1.6 + Math.random() * 1.5; if (f.pos.y > .3 || dist < 6 || dist > 26 || Math.random() > lv.wit * .9 * h.high * (f.t === 'n' ? 1.7 : 1)) return null;
    const leap = f.st.ab === 'leap' && f.abT <= 0, top = leap ? 2.35 : .9; let bs = 7.5, best = null; for (const b of A.boxes){ if (b.h < .5 || b.h > top || Math.min(b.hx, b.hz) < .42 || b.exp) continue; const d = Math.max(0, Math.hypot(b.x - f.pos.x, b.z - f.pos.z) - Math.max(b.hx, b.hz)); if (d < bs && !A.boxes.some(o => o !== b && o.h > b.h && Math.abs(o.x - b.x) < o.hx + .4 && Math.abs(o.z - b.z) < o.hz + .4)){ bs = d; best = b; } } if (!best) return null; q = ai.up2 = {b:best, t:4, leap:best.h > .9}; }
  q.t -= dt; const b = q.b, x = b.x - f.pos.x, z = b.z - f.pos.z, ox = Math.abs(x) - b.hx, oz = Math.abs(z) - b.hz, atop = f.pos.y > b.h - .1 && ox < .1 && oz < .1, off = Math.max(ox, oz);
  if (atop && !q.on){ q.on = true; q.t = 5 + Math.random() * 4; } if (q.t <= 0 || !A.boxes.includes(b) || (q.on && !atop && f.pos.y < .2) || dist < 3 || (q.on && !los && (q.dry = (q.dry || 0) + dt) > 1.6)){ ai.up2 = null; ai.upAt = T + 6; return null; }
  const l = Math.hypot(x, z) || 1; if (atop){ const r = Math.min(b.hx, b.hz) - .3; W.set(0, 0, 0); if (Math.abs(x) > b.hx - .3 || Math.abs(z) > b.hz - .3) W.set(x / l, 0, z / l); else if (r > .5) W.set(-(p.pos.z - f.pos.z), 0, p.pos.x - f.pos.x).normalize().multiplyScalar(ai.s * .5); return {go:W, top:true}; }
  if (off > 1 && !navOf().clear(f.pos.x, f.pos.z, b.x - Math.sign(x) * (b.hx + .7), b.z - Math.sign(z) * (b.hz + .7))) navOf().dir(f.pos, {x:b.x - x / l * (Math.max(b.hx, b.hz) + .8), z:b.z - z / l * (Math.max(b.hx, b.hz) + .8)}, W); else W.set(x / l, 0, z / l);
  if (q.leap){ if (f.abT <= 0 && off > 1.1 && off < 2.6 && f.pos.y < .05){ f.yaw = Math.atan2(-x, -z); useAbility(f, W); } return {go:W, face:f.vy > 0}; } return {go:W, jump:off < .85};
}

/* ---------- one frame ---------- */
const STEP = .3, PATIENCE = 8, WISE = 10;   // STEP: seconds a bot that was stuck keeps walking after it comes around a corner, so it doesn't stand half behind it. PATIENCE: seconds without a proper look at you before it counts as stuck. WISE: how long it then walks smarter
function face(f, x, z, dt){ const y = Math.atan2(-x, -z), d = ((y - f.yaw + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; f.yaw += d * (dt > 0 ? 1 - Math.exp(-18 * dt) : 1); }   // quick, but not in no time: somebody may be looking through its eyes
export function botThink(f, p, dt, go){   // p: who it fights. go: where it has to be, whoever is in the way (capture the flag)
  f.duck = false; if (!p){ const w = V3(); if (go) navOf().dir(f.pos, go, w); if (w.lengthSq() > 0) f.yaw = Math.atan2(-w.x, -w.z); f.ai.seen = 0; if (f.ammo < f.st.mag * .5) reload(f); if (f.st.ab === 'sprint' && f.abT <= 0 && go) useAbility(f, w); return phys(f, dt, w, false); }
  const ai = f.ai, lv = lvOf(f), h = habitOf(f), wit = f.sort || f.st.reach || f.st.none || f.st.giant ? 0 : lv.wit || 0, to = V3(p.pos.x - f.pos.x, 0, p.pos.z - f.pos.z), dist = to.length(); to.normalize(); follow(f, p, dt, lv);
  const near = f.st.near ? Math.max(f.st.near, 2) : 99, want = Math.max(2.6, Math.min(f.st.want || (f.t === 'b' ? 15 : f.t === 'k' ? 4 : 8), near) * h.want);
  ai.t -= dt; if (ai.t <= 0){ ai.t = .7 + Math.random() * 1.1; ai.s = Math.random() < .5 ? -1 : 1; }
  const los = (!A.big || dist < 26) && sees(f, p), safe = !!(ai.hide || ai.camp || ai.up2); ai.dry = ai.seen > lv.see ? 0 : (ai.dry || 0) + (safe ? 0 : dt); ai.wise = ai.dry > PATIENCE ? WISE : (ai.wise || 0) - dt; const stuck = ai.wise > 0; if (los) ai.on = (ai.on || 0) + dt; else { if (stuck && ai.on > 0 && ai.on < 1.5) ai.s *= -1; ai.on = 0; }   // dry: how long it hasn't had a proper look at p, on: how long it has seen p in one go. Whoever is stuck behind something and walks out of sight right away was going the wrong way
  /* where it thinks you are */
  const k = ai.know = ai.know || V3().copy(p.pos); ai.lost = los ? 0 : (ai.lost || 0) + dt; if (los || !wit || stuck || (p.loudT > T && dist < HEAR) || ai.lost > 4 || flat(k, f.pos) < 1.2) k.copy(p.pos);
  if (f.tauntT > 0 && !los) return phys(f, dt, V3(), false);   // busy being unbearable
  const move = V3(-to.z, 0, to.x).multiplyScalar(lv.strafe * h.strafe * ai.s); let jump = false, hold = false;
  ai.up = !!f.st.climb && p.pos.y > .5 && p.pos.y > f.pos.y + (ai.up ? -.4 : .7);   // a zombie goes straight for you and up the wall
  const plan = wit && !go ? hide(f, p, dt, los, dist, lv, h) || (A.big ? perch(f, p, dt, los, dist, lv, h) : null) : null; if (go){ ai.hide = ai.camp = ai.up2 = null; }
  if (plan){ move.copy(plan.go); f.duck = !!plan.duck; jump = !!plan.jump; hold = !!plan.face; }
  else if (ai.up && dist < 9) move.copy(to);
  else if (ai.camp && !los && ai.camp.t > 0 && !go){ const c = ai.camp; c.t -= dt; if (c.t <= 0){ ai.camp = null; ai.campAt = T + 9; } if (flat(c, f.pos) > .5) navOf().dir(f.pos, c, move); else { move.set(0, 0, 0); f.duck = c.low; } }   // waiting for you
  else if (ai.out && !los && (ai.outT -= dt) > 0 && flat(ai.out, f.pos) > .25) navOf().dir(f.pos, ai.out, move);
  else if (!los){ navOf().dir(f.pos, k, move); (ai.way = ai.way || V3()).copy(move); } else if (stuck && ai.way && ai.on < STEP && !go && !f.st.reach) move.multiplyScalar(.3).add(ai.way);
  else move.addScaledVector(to, f.st.reach ? (dist > 1.2 ? 1.6 : 0) : f.rl > 0 ? (p.st.reach && dist < 9 ? -1.6 : h.rush ? .8 : -.6) : dist > want + 2 ? 1 : dist < want - 2 ? (p.st.reach ? -1.6 : h.rush ? .2 : -.7) : 0);   // it backs off while it reloads, and gets away from claws
  if (los){ if (!ai.up2) ai.out = null; if (ai.camp){ ai.camp.t = Math.min(ai.camp.t, 2.5); } }
  if (go && los){ const w = V3(); navOf().dir(f.pos, go, w); move.multiplyScalar(.45).addScaledVector(w, 1.2); } else if (go) navOf().dir(f.pos, go, move);
  if (!hold){ if (los || !wit) face(f, to.x, to.z, wit ? dt : 0); else if (ai.camp || (plan && plan.still)) face(f, k.x - f.pos.x, k.z - f.pos.z, dt); else if (move.lengthSq() > .01) face(f, move.x, move.z, dt); if (go && !los && move.lengthSq() > 0) face(f, move.x, move.z, 0); }
  ai.seen = los ? ai.seen + dt : stuck ? Math.max(0, ai.seen - dt * .8) : 0;
  if (los && ai.seen > lv.see){
    if (!f.st.reach || p.pos.distanceTo(f.pos) < f.st.reach + .4) fire(f, p);
    if (((f.rl > .9 && Math.random() < dt * 4) || (h.swap && f.cd <= 0 && Math.random() < dt * .16 * h.swap)) && canSwap(f)){ const g = spare(f); if (g >= 0) swapTo(f, g); }
    botToss(f, p, dt * h.toss, dist, lv.spr); if (wit && dist < SHOVE.reach - .1 && canShove(f) && Math.random() < dt * 2.4 * h.shove){ f.yaw = Math.atan2(-to.x, -to.z); shove(f); }
    if (h.hop && f.pos.y <= (f.fl || 0) + .01 && Math.random() < dt * h.hop) jump = true;
  } else if (!los && f.ammo < f.st.mag * .4) reload(f);
  if (f.abT <= 0 && !ai.up2){
    const a = f.st.ab;
    if ((a === 'sprint' && dist > 9) || (a === 'blink' && dist > 10 && !(plan && plan.still)) || (a === 'shield' && los && f.hp < f.max * .7) || (a === 'wall' && los && f.hp < f.max * .6)
      || ((a === 'leap' || a === 'dash') && (f.st.reach ? los && dist > 3.5 && dist < 10 && Math.random() < dt * 2 : Math.random() < dt * .6))) useAbility(f, move);
  }
  phys(f, dt, move.lengthSq() > 1e-6 ? (plan && plan.top) || move.lengthSq() < .3 ? move : move.normalize() : move, jump);
}
export function boast(f){ if (Math.random() < .3 * habitOf(f).taunt) setTimeout(() => { if (A && f.hp > 0 && !f.dead) taunt(f, 1 + Math.floor(Math.random() * 3)); }, 500); }   // after getting somebody. It costs them a moment, so not all of them do
