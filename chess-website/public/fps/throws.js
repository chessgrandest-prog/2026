import * as THREE from 'three';
import { A, T, V3, clamp, duel, net, sfx, ear, rivals, strike, spark, markHit, redraw } from './game.js';
import { blast } from './gadgets.js';
import { TOSS } from './arms.js';
import { canToss, pause, SWAP } from './swap.js';
import { bake } from './arenas.js'; import { paintGun } from './paint.js'; import { rigOf, tossOf } from './rigs.js';
/* FPS Chess: what every piece throws. The numbers are TOSS in arms.js.
   Whoever throws works out whom it hits. The others get the start and the speed, and let a copy fly that hurts nobody (real: false).
   Nothing at the top level here may use game.js. */
const lam = (color, o) => new THREE.MeshLambertMaterial({color, ...o});
let M = null; const mats = () => M || (M = {green:lam(0x4f7a3a), steel:lam(0xb9c4d2), dark:lam(0x2b3038), wood:lam(0x5a3420), gold:lam(0xe0ac3c, {emissive:0x4a3208}), pink:lam(0xff4f9a, {emissive:0xa01850}), stone:lam(0x8d8a84, {flatShading:true}), red:new THREE.MeshBasicMaterial({color:0xff4030})});
const add = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
const MAKE = {   // everything points to -z and lies around the middle
  p(g, m){ add(g, new THREE.SphereGeometry(.1, 12, 10), m.green, 0, -.02); add(g, new THREE.CylinderGeometry(.075, .115, .05, 12), m.green, 0, -.11); add(g, new THREE.CylinderGeometry(.07, .07, .025, 12), m.dark, 0, .07); add(g, new THREE.SphereGeometry(.052, 10, 8), m.green, 0, .12); add(g, new THREE.TorusGeometry(.035, .008, 5, 12), m.steel, .06, .1); add(g, new THREE.SphereGeometry(.022, 8, 6), m.red, 0, .175); },   // a pawn, but in a bad mood
  n(g, m){ add(g, new THREE.TorusGeometry(.13, .03, 6, 18, Math.PI * 1.45), m.steel, 0, 0, 0, Math.PI / 2, -Math.PI * .225); for (let i = 0; i < 6; i++){ const a = i / 5 * Math.PI * 1.3 - Math.PI * .15; add(g, new THREE.SphereGeometry(.011, 5, 4), m.dark, Math.cos(a) * .13, .03, Math.sin(a) * .13); } },
  b(g, m){ add(g, new THREE.BoxGeometry(.008, .042, .19), m.steel, 0, 0, -.09); add(g, new THREE.ConeGeometry(.021, .07, 4), m.steel, 0, 0, -.22, -Math.PI / 2).scale.x = .3; add(g, new THREE.BoxGeometry(.022, .07, .018), m.gold, 0, 0, .01); add(g, new THREE.CylinderGeometry(.013, .013, .1, 7), m.wood, 0, 0, .06, Math.PI / 2); add(g, new THREE.SphereGeometry(.018, 7, 5), m.gold, 0, 0, .12); },
  r(g, m){ const s = new THREE.IcosahedronGeometry(TOSS.r.r, 1), p = s.attributes.position, v = V3(); for (let i = 0; i < p.count; i++){ v.fromBufferAttribute(p, i); const k = 1 + Math.sin(v.x * 9.1 + v.y * 5.3) * Math.cos(v.z * 7.7 - v.y * 3.1) * .09; p.setXYZ(i, v.x * k, v.y * k, v.z * k); } s.computeVertexNormals(); add(g, s, m.stone); },
  q(g, m){ add(g, new THREE.CylinderGeometry(.13, .11, .08, 16, 1, true), m.gold).material.side = THREE.DoubleSide; add(g, new THREE.CylinderGeometry(.11, .11, .02, 16), m.dark, 0, -.035); for (let i = 0; i < 8; i++){ const a = i / 8 * Math.PI * 2, x = Math.cos(a) * .125, z = Math.sin(a) * .125; add(g, new THREE.ConeGeometry(.03, .09, 5), m.gold, x, .08, z); add(g, new THREE.SphereGeometry(.016, 6, 5), m.pink, x, .13, z); } add(g, new THREE.SphereGeometry(.035, 8, 6), m.red, 0, .02); },
  k(g, m){ add(g, new THREE.CylinderGeometry(.018, .022, .62, 8), m.gold, 0, 0, .05, Math.PI / 2); add(g, new THREE.SphereGeometry(.065, 12, 10), m.pink, 0, 0, -.3); add(g, new THREE.TorusGeometry(.065, .012, 6, 14), m.gold, 0, 0, -.3); add(g, new THREE.BoxGeometry(.02, .11, .02), m.gold, 0, 0, -.41); add(g, new THREE.BoxGeometry(.075, .02, .02), m.gold, 0, .01, -.41); add(g, new THREE.SphereGeometry(.032, 8, 6), m.gold, 0, 0, .37); }
};
const made = {};
export function model(t, id){   // the same shapes every time, joined by color. id: a paint from the Locker
  if (!made[t]){ const g = new THREE.Group(); MAKE[t](g, mats()); made[t] = bake(g); made[t].traverse(o => { if (o.geometry) o.geometry.userData.keep = true; }); } const g = new THREE.Group(); g.add(id && id !== 'factory' ? paintGun(made[t], '!' + t, id) : made[t].clone(true)); return g;
}

/* ---------- throwing ---------- */
const TILT = (d, a) => d.clone().applyAxisAngle(V3(0, 1, 0), a);
export function toss(f, dir){   // dir: where a bot throws. The player throws where they look, a little higher
  if (!canToss(f) || f.tossT > 0 || f.hp <= 0 || f.dead || f.man || duel.over) return false; const o = TOSS[f.t]; f.tossT = pause(f); f.cd = Math.max(f.cd, .3); f.upT = T + SWAP; if (f.safeT > 0) f.safeT = 0;
  const d = dir || V3(0, 0, -1).applyEuler(new THREE.Euler(clamp(f.pitch + o.up, -1.5, 1.5), f.yaw, 0, 'YXZ')), p = V3(f.pos.x, f.pos.y + (f.isPlayer ? 1.5 : 1.2), f.pos.z).addScaledVector(d, .3), v = d.clone().multiplyScalar(o.v);
  if (f.isPlayer) duel.fired = (duel.fired || 0) + 1; fly(f, p, v, true); if (duel.mode){ if (duel.mode.fx) duel.mode.fx(f, 'T', p, v); } else if (net) net.send({t:'toss', p:p.toArray(), v:v.toArray()}); return true;
}
export function fly(f, p, v, real){   // real: this computer decides whom it hits
  const more = (f.st.none ? f.st.dmg : 1) * (f.st.toss || 1), o = more !== 1 ? {...TOSS[f.t], dmg:TOSS[f.t].dmg * more} : TOSS[f.t], l = A.tossed = A.tossed || [], n = o.n || 1, look = tossOf(rigOf(f), f.t); sfx.toss(f.isPlayer ? null : ear(p));
  for (let i = 0; i < n; i++){ const g = model(f.t, look); g.position.copy(p); A.sc.add(g); l.push({o, t:f.t, by:f, g, p:p.clone(), v:n > 1 ? TILT(v, (i - (n - 1) / 2) * o.fan) : v.clone(), real, age:0, hops:0, had:[], turn:Math.random() * 6}); } while (l.length > 40) A.sc.remove(l.shift().g); redraw();
}
export const throwsBusy = () => !!A && !!A.tossed && A.tossed.length > 0;
const RAY = new THREE.Ray(), BX = new THREE.Box3(), H = new THREE.Vector3(), N = new THREE.Vector3(), S0 = new THREE.Vector3(), S1 = new THREE.Vector3(), D = new THREE.Vector3();
function pushOut(b, p){   // p is inside this box: out through the nearest side
  const l = [[b.max.x - p.x, 1, 0, 0], [p.x - b.min.x, -1, 0, 0], [b.max.z - p.z, 0, 0, 1], [p.z - b.min.z, 0, 0, -1], [b.max.y - p.y, 0, 1, 0]].sort((x, y) => x[0] - y[0])[0]; N.set(l[1], l[2], l[3]); p.addScaledVector(N, l[0] + .001);
}
function wallHit(p, d, len, r){   // the first thing in the way: how far it is, and N points away from it
  let best = len, hit = false; RAY.origin.copy(p); RAY.direction.copy(d); const e = A.half - r;
  for (const b of A.boxes){ BX.copy(b.box).expandByScalar(r); if (!RAY.intersectBox(BX, H)) continue; const k = H.distanceTo(p); if (k < best){ best = k; hit = true; const x = Math.abs(H.x - BX.min.x) < 1e-4 ? -1 : Math.abs(H.x - BX.max.x) < 1e-4 ? 1 : 0, z = Math.abs(H.z - BX.min.z) < 1e-4 ? -1 : Math.abs(H.z - BX.max.z) < 1e-4 ? 1 : 0; N.set(x, x ? 0 : z ? 0 : 1, x ? 0 : z); } }
  if (d.y < 0){ const k = Math.max(0, (p.y - r) / -d.y); if (k < best){ best = k; hit = true; N.set(0, 1, 0); } }
  for (const a of ['x', 'z']) if (Math.abs(p[a] + d[a] * best) > e){ const k = Math.max(0, (e - Math.abs(p[a])) / Math.abs(d[a])); if (k < best){ best = k; hit = true; N.set(0, 0, 0); N[a] = -Math.sign(p[a] + d[a] * len); } }
  return hit ? best : -1;
}
function bodyHit(q, d, len){   // the first enemy on this piece of the way
  let who = null, best = len; RAY.origin.copy(q.p); RAY.direction.copy(d);
  for (const f of rivals(q.by)){ if (q.had.includes(f)) continue; const rr = .45 + q.o.r; S0.set(f.pos.x, f.pos.y + .25, f.pos.z); S1.set(f.pos.x, f.pos.y + f.h - .1, f.pos.z); if (RAY.distanceSqToSegment(S0, S1, H) > rr * rr) continue; const k = H.distanceTo(q.p); if (k <= best){ best = k; who = f; } }
  return who && {f:who, k:best};
}
function touch(q, f, at){   // it hit somebody
  q.had.push(f); spark(at, 0xff5a4a); sfx.thunk(ear(at)); if (!q.real || duel.over) return; const dm = q.o.dmg * (duel.mode && duel.mode.power ? duel.mode.power(q.by, f, false, 'toss') : 1), left = strike(q.by, f, dm, false, 'toss'); if (q.by.isPlayer){ markHit(f, dm, false, at.clone(), left); if (!q.sure){ q.sure = true; duel.landed = (duel.landed || 0) + 1; } }
}
function step(q, dt){   // true: it is gone
  const o = q.o; q.age += dt; if (q.age > o.life) return o.far ? burst(q) : true;
  if (q.on){ q.p.set(q.on.pos.x + q.off.x, q.on.pos.y + q.off.y, q.on.pos.z + q.off.z); if (q.on.hp <= 0) q.on = null; }   // stuck to a piece
  if (q.still || q.on) return beep(q, dt);
  if (!q.free){ q.free = true; for (const b of A.boxes){ BX.copy(b.box).expandByScalar(o.r); if (BX.containsPoint(q.p)) pushOut(BX, q.p); } }
  q.v.y -= o.g * dt; let left = q.v.length() * dt;
  for (let i = 0; i < 3 && left > 1e-4; i++){
    D.copy(q.v).normalize(); const w = wallHit(q.p, D, left, o.r), go = w < 0 ? left : w, b = o.fuse && !o.stick ? null : bodyHit(q, D, go);
    if (b){ q.p.addScaledVector(D, b.k); const f = b.f;
      if (o.stick && o.far){ q.on = f; q.off = V3(q.p.x - f.pos.x, clamp(q.p.y - f.pos.y, .3, f.h), q.p.z - f.pos.z); q.age = 0; q.lit = true; sfx.thunk(ear(q.p)); return false; }
      touch(q, f, q.p); if (duel.over) return true; if (o.through){ q.p.addScaledVector(D, .01); left -= b.k; continue; } if (++q.hops > o.hops) return true;
      N.set(q.p.x - f.pos.x, 0, q.p.z - f.pos.z).normalize(); q.v.addScaledVector(N, -2 * Math.min(0, q.v.dot(N))).multiplyScalar(o.keep); return false; }
    q.p.addScaledVector(D, Math.max(0, go - .001)); left -= go; if (w < 0) break; const into = q.v.dot(N);
    if (o.stick){ q.still = true; q.age = o.far ? 0 : o.life - 2.5; q.lit = !!o.far; sfx.thunk(ear(q.p)); spark(q.p, 0xffd27a); return false; }
    if (o.roll && N.y){ q.v.y = into < -3 ? -into * .25 : 0; if (into < -3) sfx.thunk(ear(q.p)); }   // a boulder does not bounce, it lands
    else { q.v.addScaledVector(N, -2 * into).multiplyScalar(N.y && o.fuse ? o.keep * .9 : o.keep); if (into < -1.5){ sfx.clang(ear(q.p), o.roll ? .4 : o.fuse ? 1.4 : 1); if (!o.fuse && !o.roll){ q.had.length = 0; if (++q.hops > o.hops) return true; } else if (o.roll) spark(q.p, 0x9a968e); } if (Math.abs(q.v.y) < .8 && N.y) q.v.y = 0; }
  }
  if (o.roll){ q.v.x *= 1 - o.slow * dt; q.v.z *= 1 - o.slow * dt; if (Math.hypot(q.v.x, q.v.z) < 1.5) return true; if ((q.rum = (q.rum || 0) - dt) <= 0){ q.rum = .16; sfx.rumble(ear(q.p)); } }
  return o.fuse ? beep(q, dt) : false;
}
function beep(q, dt){   // a fuse is burning
  const o = q.o; if (!o.fuse || (o.stick && !q.lit)) return false; if (q.age > o.fuse) return burst(q); if ((q.bT = (q.bT || 0) - dt) <= 0){ q.bT = .08 + (o.fuse - q.age) * .16; sfx.tick(ear(q.p)); q.puff = .1; } q.puff -= dt; return false;
}
function burst(q){ blast(q.real ? q.by : null, q.p.clone(), q.o, 'toss'); return true; }
export function stepThrows(dt){   // once per frame, in every mode
  if (!throwsBusy()) return; const l = A.tossed;
  for (let i = l.length - 1; i >= 0; i--){
    const q = l[i], o = q.o; if (step(q, dt)){ if (!o.far) spark(q.p, 0xb9c4d2); A.sc.remove(q.g); l.splice(i, 1); if (!A) return; continue; }
    q.g.position.copy(q.p); if (q.still || q.on){ if (o.far) q.g.scale.setScalar(q.puff > 0 ? 1.25 : 1); continue; }
    if (q.t === 'b') q.g.lookAt(H.copy(q.p).sub(q.v)); else if (o.roll){ const s = Math.hypot(q.v.x, q.v.z); if (s > .1) q.g.rotateOnWorldAxis(H.set(q.v.z / s, 0, -q.v.x / s), s * dt / o.r); } else { q.turn += dt * 13; q.g.rotation.set(q.t === 'n' ? .2 : q.turn, q.t === 'p' ? 1 : q.turn * (q.t === 'n' ? 1.4 : 0), 0); }
  }
}

/* ---------- bots ---------- */
const GLOAT = {   // what a bot has to say after getting somebody with it
  p:['Pawns go boom. Write that down.', 'That one was for every pawn you ever hung.', 'You had 1.3 seconds. What were you doing?', 'Small piece. Big hole.'],
  n:['Horseshoes are lucky. For me.', 'I wasn\u2019t even using that one.', 'It bounced. You didn\u2019t.', 'Get shod.'],
  b:['Straight to the point. Three of them.', 'I only cut diagonally. You were in the way.', 'Bless you. And goodbye.', 'Hold still. Oh, you are.'],
  r:['You could have walked to the left.', 'It was a rock. It was slow. It was enough.', 'Flat is a good look on you.', 'Rook and roll.'],
  q:['Heavy is the head. Heavier now.', 'It suited you, for about a second.', 'You are welcome to keep the pieces.', 'Bow next time. It goes over your head.'],
  k:['I don\u2019t move much. I don\u2019t need to.', 'I dub thee dead.', 'Beaten by a stick. A fancy stick.', 'It bounced five times. You could have left.']
};
export const gloat = (t, n) => GLOAT[t][n % GLOAT[t].length];   // n: any number, so that every screen shows the same line
export function botToss(f, p, dt, dist, spr){   // it sees p. Now and then it throws something
  if (f.tossT > 0 || !canToss(f) || dist < (f.st.none ? 1.2 : 3) || dist > (TOSS[f.t].roll ? 11 : 16) || p.safeT > 0 || Math.random() > dt * (f.st.none ? 5 : .8)) return; const o = TOSS[f.t], x = p.pos.x - f.pos.x, z = p.pos.z - f.pos.z, far = Math.max(1, dist * (o.fuse && !o.stick ? .75 : 1) - .3), y = p.pos.y + (o.fuse && !o.stick ? 0 : .7) - f.pos.y - 1.2, v2 = o.v * o.v, q = v2 * v2 - o.g * (o.g * far * far + 2 * y * v2);
  if (q < 0 && !o.roll) return; const e = () => (Math.random() - .5) * (spr * 2 + .03), up = (o.roll ? -.05 : Math.atan((v2 - Math.sqrt(q)) / (o.g * far))) + e(), yaw = Math.atan2(-x, -z) + e(); toss(f, V3(0, 0, -1).applyEuler(new THREE.Euler(up, yaw, 0, 'YXZ')));
}
