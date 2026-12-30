import * as THREE from 'three';
import { A, T, V3, clamp, cfg, cam, duel, player, sfx, ear, cast, rivals, strike, spark, markHit, shook, keyName, gunMesh, redraw } from './game.js';
/* FPS Chess: things on the map that do something. game.js, ffa.js and this file import each other, so nothing at the top level here may use game.js.

   pads     jump pads, on every map. Step on one and you fly
   lines    ziplines: they start at a rope ladder and go both ways
   cans     cannons: climb up, aim with the mouse, fire. Whoever fires works out whom the ball hits, the others only see it fly

   Where they stand: the big maps have a list in bigmaps.js (gear, one half, the other half is the same turned around). The small
   arenas get two pads, on the first pair of free places in PLACES. Both players of an online duel work that out for themselves,
   so changing PLACES or a gear list means raising NETV in game.js.

   A fighter on a line has f.ride, one behind a cannon has f.man. Both are moved here instead of by phys() in game.js. */
const PLACES = [[7.6, 2], [7.6, -2], [4.6, 6.4], [4.6, -6.4], [9.6, 0], [2.6, 6.8], [2.6, -6.8], [10.2, 5.4], [10.2, -5.4]];
const PAD = {r:.85, v:10.5, wait:2.5}, HANG = 2.15, SPEED = 13, REACH = 1.7;   // wait: seconds before the same piece can use a pad again
export const CAN = {wait:2.4, v:30, g:12, far:4.2, dmg:92, turn:1.35, up:.55, down:-.45};   // far: how many metres from the ball it still hurts
const lam = (color, o) => new THREE.MeshLambertMaterial({color, ...o});
let M = null;
const mats = () => M || (M = {iron:lam(0x2b3038), rim:lam(0x4b5462), wood:lam(0x7a4a28), rope:lam(0xd9c79c), brass:lam(0xc99b45), glow:new THREE.MeshBasicMaterial({color:0x58d6ff}), arrow:new THREE.MeshBasicMaterial({color:0xeafaff}), ball:lam(0x14171c), fire:new THREE.MeshBasicMaterial({color:0xffb04a, transparent:true, opacity:.8, depthWrite:false}), smoke:new THREE.MeshBasicMaterial({color:0x8b8f98, transparent:true, opacity:.4, depthWrite:false})});
const mesh = (g, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };

/* ---------- building ---------- */
function padMesh(a, x, z, y = 0){
  const m = mats(), g = new THREE.Group(), top = g.top = new THREE.Group(); mesh(g, new THREE.CylinderGeometry(.95, 1.05, .1, 28), m.iron, 0, .05); mesh(top, new THREE.CylinderGeometry(.78, .82, .08, 28), m.rim, 0, .13);
  const ring = mesh(top, new THREE.RingGeometry(.62, .74, 32), m.glow, 0, .175); ring.rotation.x = -Math.PI / 2;
  for (const [z0, k] of [[.14, 1], [-.14, .72]]){ const s = new THREE.Shape(); s.moveTo(-.3 * k, 0); s.lineTo(0, .26 * k); s.lineTo(.3 * k, 0); s.lineTo(.3 * k, -.12 * k); s.lineTo(0, .13 * k); s.lineTo(-.3 * k, -.12 * k); const q = mesh(top, new THREE.ShapeGeometry(s), m.arrow, 0, .178, z0); q.rotation.x = -Math.PI / 2; }
  g.add(top); g.position.set(x, y, z); a.sc.add(g); return g;
}
function ladder(a, foot, x, y, z){   // from the floor at foot up to a point
  const m = mats(), g = new THREE.Group(), p = V3(foot[0], .02, foot[1]), q = V3(x, y, z), d = q.clone().sub(p), n = Math.round(d.length() / .42), side = V3(d.z, 0, -d.x); if (side.lengthSq() < .001) side.set(1, 0, 0); side.normalize().multiplyScalar(.27);
  const rod = (s, e, r, mat) => { const v = e.clone().sub(s), o = mesh(g, new THREE.CylinderGeometry(r, r, v.length(), 5), mat); o.position.copy(s).add(e).multiplyScalar(.5); o.quaternion.setFromUnitVectors(V3(0, 1, 0), v.normalize()); };
  for (const s of [-1, 1]) rod(p.clone().addScaledVector(side, s), q.clone().addScaledVector(side, s), .025, m.rope); for (let i = 1; i < n; i++){ const c = p.clone().lerp(q, i / n); rod(c.clone().add(side), c.clone().sub(side), .03, m.wood); }
  const r = mesh(g, new THREE.RingGeometry(.5, .6, 28), m.glow, foot[0], .03, foot[1]); r.rotation.x = -Math.PI / 2; a.sc.add(g);
}
function addLine(a, l){   // l: {a, b: where your feet are at both ends, fa, fb: the feet of the ladders}. Without ladders it goes one way, and you take hold of it by walking into it (obstacle.js)
  const m = mats(), g = new THREE.Group(), p = V3(...l.a), q = V3(...l.b), up = V3(0, HANG + .25, 0), s = p.clone().add(up), e = q.clone().add(up), d = e.clone().sub(s);
  const o = mesh(g, new THREE.CylinderGeometry(.03, .03, d.length(), 6), m.rope); o.position.copy(s).add(e).multiplyScalar(.5); o.quaternion.setFromUnitVectors(V3(0, 1, 0), d.clone().normalize());
  for (const [w, f] of [[p, l.fa], [q, l.fb]]){ mesh(g, new THREE.CylinderGeometry(.07, .09, HANG + .5, 8), m.iron, w.x, w.y + HANG / 2 + .2, w.z); mesh(g, new THREE.SphereGeometry(.13, 10, 8), m.brass, w.x, w.y + HANG + .5, w.z); if (f) ladder(a, f, w.x, w.y, w.z); }
  a.sc.add(g); a.lines.push({p, q, fa:l.fa, fb:l.fb, len:p.distanceTo(q)});
}
function addCannon(a, c){   // c: {at: where you stand, yaw: which way it points, foot: the foot of the ladder}
  const m = mats(), g = new THREE.Group(), t = new THREE.Group(), [x, y, z] = c.at, dx = -Math.sin(c.yaw), dz = -Math.cos(c.yaw);
  t.position.set(0, .62, 0); const b = mesh(t, new THREE.CylinderGeometry(.2, .3, 1.7, 16), m.iron, 0, 0, -.45); b.rotation.x = -Math.PI / 2; for (const k of [-1.24, -.5, .25]){ const r = mesh(t, new THREE.CylinderGeometry(.27 + (k + 1.24) * .05, .27 + (k + 1.24) * .05, .1, 16), m.brass, 0, 0, k); r.rotation.x = Math.PI / 2; } mesh(t, new THREE.SphereGeometry(.2, 12, 8), m.brass, 0, 0, .46);
  mesh(g, new THREE.BoxGeometry(.6, .3, 1.1), m.wood, 0, .28, 0); for (const s of [-1, 1]) for (const k of [-.36, .36]){ const w = mesh(g, new THREE.CylinderGeometry(.22, .22, .1, 14), m.wood, s * .38, .22, k); w.rotation.z = Math.PI / 2; } g.add(t);
  mesh(g, new THREE.BoxGeometry(1.7, .14, 3), m.wood, 0, -.07, .55); for (const s of [-1, 1]) for (const k of [-.7, 1.8]) mesh(g, new THREE.BoxGeometry(.14, .5, .14), m.wood, s * .7, -.35, k);   // a wooden floor on the battlements
  g.position.set(x + dx * 1.05, y, z + dz * 1.05); g.rotation.y = c.yaw; a.sc.add(g); ladder(a, c.foot, x, y, z); a.cans.push({at:V3(x, y, z), yaw:c.yaw, foot:c.foot, g, t, ready:0, kick:0});
}
const turned = ([x, z]) => [-x, -z], turned3 = ([x, y, z]) => [-x, y, -z];
export function equip(a, gear, free){   // gear: from a big map, nothing for a small arena. free(x, z): is there room?
  a.pads = []; a.lines = []; a.cans = []; a.balls = []; a.booms = []; a.sticks = [];
  if (free && !gear) for (const p of PLACES) if (free(p[0], p[1]) && free(-p[0], -p[1])){ gear = {pads:[[...p, PAD.v]]}; break; }
  if (gear && gear.lone){ for (const [x, z, v, y] of gear.pads) a.pads.push({x, z, v, y, wait:.6, g:padMesh(a, x, z, y), k:0}); for (const l of gear.lines) addLine(a, l); a.sc.traverse(o => { o.updateMatrixWorld(); }); return a; }   // an obstacle course: nothing is turned around, and the pads are up on the roofs
  if (!gear) return a; for (const [x, z, v] of gear.pads || []) for (const s of [1, -1]) a.pads.push({x:x * s, z:z * s, v, g:padMesh(a, x * s, z * s), k:0});
  for (const l of gear.lines || []){ addLine(a, l); addLine(a, {a:turned3(l.a), b:turned3(l.b), fa:turned(l.fa), fb:turned(l.fb)}); }
  for (const c of gear.cans || []){ addCannon(a, c); addCannon(a, {at:turned3(c.at), yaw:c.yaw + Math.PI, foot:turned(c.foot)}); }
  a.sc.traverse(o => { o.updateMatrixWorld(); }); return a;
}

/* ---------- pads and standing on things ---------- */
export function floorAt(f){   // big maps only: you can stand on top of things there
  if (!A.big) return 0; let y = 0; for (const b of duel && duel.mode && duel.mode.solid ? [...A.boxes, ...duel.mode.solid(f)] : A.boxes) if (b.h > y && f.pos.y >= b.h - .12 && Math.abs(f.pos.x - b.x) < b.hx + .15 && Math.abs(f.pos.z - b.z) < b.hz + .15) y = b.h; return y;
}
const heard = f => f.isPlayer ? null : ear(f.pos);
export function padStep(f){   // called from phys(), after somebody moved
  if (f.bite || (f.pos.y > .05 && !A.lone) || (f.padT || 0) > T || !A.pads) return; for (const p of A.pads) if (Math.abs(f.pos.y - (p.y || 0)) <= .05 && (f.pos.x - p.x) ** 2 + (f.pos.z - p.z) ** 2 < PAD.r * PAD.r){ f.vy = p.v; f.padT = T + (p.wait || PAD.wait); p.k = 1; sfx.boing(heard(f)); if (f.isPlayer && duel) duel.pads = (duel.pads || 0) + 1; return; }
}

/* ---------- lines and cannons ---------- */
const taken = (c, not) => crowd().some(f => f !== not && f.pos.distanceToSquared(c.at) < .5);
const crowd = () => duel && duel.mode && duel.mode.everyone ? duel.mode.everyone() : player ? [player] : [];
function reach(f){   // what f could use from here
  let best = null, bd = REACH; const see = (d, o) => { if (d < bd){ bd = d; best = o; } }, flat = (x, z) => Math.hypot(f.pos.x - x, f.pos.z - z), top = p => f.pos.y > 1 ? Math.hypot(flat(p.x, p.z), (f.pos.y - p.y) * .5) : 9;
  for (const l of A.lines) if (l.fa) for (const back of [0, 1]){ const w = back ? l.fb : l.fa; see(Math.min(f.pos.y < 1 ? flat(w[0], w[1]) : 9, top(back ? l.q : l.p)), {l, back}); }
  if (!f.st.fix && !(duel.mode && duel.mode.nocan)) for (const c of A.cans) see(Math.min(f.pos.y < 1 ? flat(c.foot[0], c.foot[1]) : 9, top(c.at)), {c}); return best;
}
export function use(f){   // the use key
  if (f.man) return climbDown(f); if (f.ride) return letGo(f); const u = reach(f); if (!u) return; if (u.c) man(f, u.c); else ride(f, u.l, u.back);
}
export function ride(f, l, back){ f.ride = {l, back, t:0, from:f.pos.clone(), in:0}; f.vy = 0; if (f.isPlayer) sfx.clank(); }
function letGo(f){ const r = f.ride, d = r.l.q.clone().sub(r.l.p).normalize().multiplyScalar(r.back ? -1 : 1); f.ride = null; f.lineT = T + 1; f.vy = 2; f.imp.set(d.x * 6, 0, d.z * 6); }
function man(f, c){
  if (taken(c, f)) return; f.man = c; f.manIn = 0; f.from = f.pos.clone(); f.vy = 0; f.imp.set(0, 0, 0); f.yaw = c.yaw; if (f.isPlayer){ f.pitch = .04; gunMesh.visible = false; sfx.clank(); }
}
export function climbDown(f){ const c = f.man; if (!c) return; f.man = null; f.pos.set(c.foot[0], f.isPlayer ? 1.2 : 0, c.foot[1]); if (f.isPlayer) gunMesh.visible = true; }
export function carried(f, dt, jump){   // phys() for somebody on a line or behind a cannon
  if (f.man){
    const c = f.man, off = ((f.yaw - c.yaw + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; f.yaw = c.yaw + clamp(off, -CAN.turn, CAN.turn); f.pitch = clamp(f.pitch, CAN.down, CAN.up); f.manIn = Math.min(1, f.manIn + dt * 5); f.pos.lerpVectors(f.from, c.at, f.manIn); f.pos.y += Math.sin(f.manIn * Math.PI) * .4; if (jump) climbDown(f); return;
  }
  const r = f.ride, l = r.l; if (jump && r.t > .06) return letGo(f); r.in = Math.min(1, r.in + dt * 5); if (r.in > .6) r.t += dt * SPEED / l.len; const k = r.back ? 1 - r.t : r.t, was = f.whizz || 0;
  f.pos.lerpVectors(l.p, l.q, clamp(k, 0, 1)); f.pos.y += .05; if (r.in < 1) f.pos.lerp(r.from, 1 - r.in); if (f.isPlayer && T > was){ f.whizz = T + .09; sfx.zip(); } if (r.t >= 1) letGo(f);
}
export function hint(){   // what the use key would do, or an empty line
  if (!A || !player || player.dead || !(A.lines.length + A.cans.length)) return ''; const k = keyName(cfg.keys.use); if (player.man) return 'Click fires. ' + k + ' climbs down'; if (player.ride) return k + ' lets go';
  const u = reach(player); return !u ? '' : u.l ? k + ' rides the zipline' : taken(u.c, player) ? 'Somebody is using the cannon' : k + ' climbs up to the cannon';
}

/* ---------- cannon balls ---------- */
export function fireCannon(f){
  const c = f.man; if (!c || f.manIn < 1 || c.ready > T || duel.over) return; c.ready = T + CAN.wait; c.kick = 1; const v = V3(0, 0, -1).applyEuler(new THREE.Euler(f.pitch, f.yaw, 0, 'YXZ')), p = c.at.clone().addScaledVector(v, 1.2); p.y += 1.15 + v.y * 1.2; v.multiplyScalar(CAN.v);
  if (f.isPlayer){ shook.v = .8; duel.fired = (duel.fired || 0) + 1; } ball(p, v, f); if (duel.mode && duel.mode.fx) duel.mode.fx(f, 'C', p, v);
}
export function ball(p, v, by){   // by: whoever fired it on this computer. Somebody else's ball is only for show
  const g = new THREE.Mesh(new THREE.SphereGeometry(.24, 12, 10), mats().ball); g.position.copy(p); A.sc.add(g); A.balls.push({g, v:v.clone(), by, t:0}); sfx.boom(by && by.isPlayer ? null : ear(p)); puffAt(p, .5, 'smoke'); redraw();
}
export function ringAt(p, r, col, ttl, y = .06){ const g = new THREE.Mesh(new THREE.RingGeometry(.94, 1, 64), new THREE.MeshBasicMaterial({color:col, transparent:true, opacity:.6, side:THREE.DoubleSide, depthWrite:false})); g.rotation.x = -Math.PI / 2; g.position.set(p.x, p.y + y, p.z); g.scale.setScalar(.2); A.sc.add(g); A.booms.push({g, r, ttl, max:ttl, ring:true}); }   // a circle that runs over the floor
function puffAt(p, r, m, ttl = .35){ const g = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mats()[m]); g.position.copy(p); g.scale.setScalar(.2); A.sc.add(g); A.booms.push({g, r, ttl, max:ttl}); }
const D = new THREE.Vector3(), BR = new THREE.Ray(), BH = new THREE.Vector3();
const land = (b, at) => blast(b.by, at, CAN, 'cannon');
export function blast(by, at, o, how){   // by: whoever caused it on this computer, or nobody when it is only for show. o: {far, dmg}
  const z = o.far / CAN.far;
  puffAt(at, 2.6 * z, 'fire', .26); puffAt(at, 3.6 * z, 'smoke', .55); for (let i = 0; i < 4; i++) spark(at, i % 2 ? 0xffb04a : 0x59606b); sfx.boom(ear(at)); const near = player ? player.pos.distanceTo(at) : 99; if (near < 14 && !A.dark) shook.v = Math.max(shook.v, 1 - near / 14);
  if (!by || duel.over) return; const from = V3(at.x, Math.max(at.y, .5) + .25, at.z); let hit = false;
  for (const f of rivals(by)){ D.set(f.pos.x, f.pos.y + f.h * .45, f.pos.z); const d = D.distanceTo(at); if (d > o.far) continue; D.sub(from); if (d > 1 && !cast(from, D.normalize(), [f]).hits.length) continue; const dm = Math.round(o.dmg * clamp(1.15 - d / o.far * .85, .3, 1) * (how === 'toss' && duel.mode && duel.mode.power ? duel.mode.power(by, f, false, how) : 1)), left = strike(by, f, dm, false, how); hit = true; if (by.isPlayer) markHit(f, dm, false, V3(f.pos.x, f.pos.y + 1, f.pos.z), left); }
  if (hit && by.isPlayer) duel.landed = (duel.landed || 0) + 1;
}
function stepBall(b, dt){   // true: it is gone
  b.t += dt; const o = b.g.position, l = b.v.length() * dt; BR.origin.copy(o); BR.direction.copy(b.v).normalize(); let d = l, hit = false; for (const q of A.boxes) if (BR.intersectBox(q.box, BH)){ const e = BH.distanceTo(o); if (e < d){ d = e; hit = true; } }
  if (b.by) for (const f of rivals(b.by)){ D.set(f.pos.x, f.pos.y + f.h * .45, f.pos.z); BR.closestPointToPoint(D, BH); const e = BH.distanceTo(o); if (e < d && BH.distanceTo(D) < .85){ d = e; hit = true; } }
  o.addScaledVector(BR.direction, d); b.v.y -= CAN.g * dt; const e = A.half + 1; if (o.y < .15){ o.y = .15; hit = true; } if (Math.abs(o.x) > e || Math.abs(o.z) > e || b.t > 6) hit = hit || 'out'; if (hit && hit !== 'out') land(b, o.clone()); return !!hit;
}
export const bang = (at, r) => blast(null, at, {far:r * 1.15, dmg:0});   // only the picture and the noise
export function stick(end, dir){   // a crossbow bolt that hit something stays there for a while
  const g = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .42, 5), mats().wood); g.position.copy(end).addScaledVector(dir, -.16); g.quaternion.setFromUnitVectors(D.set(0, 1, 0), dir); A.sc.add(g); A.sticks.push({g, t:T + 5}); if (A.sticks.length > 14) A.sc.remove(A.sticks.shift().g);
}
export const busy = () => A && (A.balls.length > 0 || A.booms.length > 0);
export function stepGadgets(dt){   // once per frame, in every mode
  if (!A || !A.pads) return;
  for (const p of A.pads) if (p.k > 0){ p.k = Math.max(0, p.k - dt * 2.4); p.g.top.position.y = Math.sin(p.k * Math.PI) * .38; redraw(); }
  for (const c of A.cans){ const who = crowd().find(f => !f.dead && f.pos.distanceToSquared(c.at) < .5), off = who ? clamp(((who.yaw - c.yaw + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI, -CAN.turn, CAN.turn) : 0; c.kick = Math.max(0, c.kick - dt * 3); c.g.rotation.y += (c.yaw + off - c.g.rotation.y) * Math.min(1, dt * 14); c.t.rotation.x = who && who.man ? who.pitch : 0; c.t.position.z = c.kick * .35; c.g.visible = true; }
  for (let i = A.balls.length - 1; i >= 0; i--) if (stepBall(A.balls[i], dt)){ A.sc.remove(A.balls[i].g); A.balls[i].g.geometry.dispose(); A.balls.splice(i, 1); }
  for (let i = A.booms.length - 1; i >= 0; i--){ const b = A.booms[i]; b.ttl -= dt; b.g.scale.setScalar(b.r * (1 - (b.ttl / b.max) ** 3 * .85)); if (b.ring) b.g.material.opacity = Math.max(0, .6 * b.ttl / b.max); if (b.ttl <= 0){ A.sc.remove(b.g); b.g.geometry.dispose(); A.booms.splice(i, 1); redraw(); } }
  while (A.sticks.length && A.sticks[0].t < T){ const g = A.sticks.shift().g; A.sc.remove(g); g.geometry.dispose(); }
}

/* ---------- bots ---------- */
export function botGadget(f, p, dt, go, move){   // true: this bot is busy with something here. p: who it is after, go: where it has to be, move(): phys without walking
  const ai = f.ai; if (f.man){ ai.manT -= dt; if (ai.manT <= 0 || !p){ climbDown(f); ai.gadT = T + 14; return false; } aim(f, p); if (f.man.ready <= T && (ai.aimT = (ai.aimT || 0) - dt) <= 0){ ai.aimT = .5 + Math.random() * .8; fireCannon(f); } move(); return true; }
  if (f.ride){ move(); return true; } if ((ai.gadT || 0) > T || !(A.lines.length + A.cans.length)) return false; ai.gadT = T + .6; const u = f.pos.y < 1 ? reach(f) : null; if (!u) return false;
  if (u.c){ if (p && Math.random() < .5 && !taken(u.c, f) && p.pos.distanceTo(f.pos) > 9){ man(f, u.c); ai.manT = 9 + Math.random() * 6; return true; } ai.gadT = T + 6; return false; }
  const to = go || (p && p.pos), end = u.back ? u.l.p : u.l.q; if (to && Math.random() < .6 && Math.hypot(end.x - to.x, end.z - to.z) + 7 < Math.hypot(f.pos.x - to.x, f.pos.z - to.z)){ ride(f, u.l, u.back); return true; } ai.gadT = T + 5; return false;
}
function aim(f, p){   // the flat one of the two arcs that end at p
  const c = f.man, x = p.pos.x - c.at.x, z = p.pos.z - c.at.z, d = Math.max(1, Math.hypot(x, z) - 1.2), y = p.pos.y + .4 - c.at.y - 1.15, v2 = CAN.v * CAN.v, q = v2 * v2 - CAN.g * (CAN.g * d * d + 2 * y * v2); f.yaw = Math.atan2(-x, -z); f.pitch = q > 0 ? Math.atan((v2 - Math.sqrt(q)) / (CAN.g * d)) : CAN.up;
}
