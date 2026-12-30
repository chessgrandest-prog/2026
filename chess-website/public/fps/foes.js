import * as THREE from 'three';
import { A, T, V3, clamp, NAMES, STATS, DUEL_H, HUMAN, MAT, mkFighter, phys, botThink, sees, cast, spark, sfx, ear, setBoss, $, redraw } from './game.js';
import { ring, lane, lob, flashLine } from './marks.js';
/* Blunderground, Survival: everything that comes at you. survival.js (alone) and coop.js (with friends) both use this file.

   A run has a plan, makePlan(): which boss comes when, and which waves have a twist. With the same random numbers it is the same plan, see daily.js.
   Everything in here that hurts somebody or makes a decision runs on one computer only: yours when you are alone, the host's with friends. It acts through W, the world:
     W.list      the enemies                         W.wave, W.twist   the wave, and its twist or ''
     W.up()      the players who are standing        W.bite(p, dmg, f)   enemy f hurts player p
     W.add(sort, [x, z], o)   one more enemy         W.tell(m)         shows something to the others as well, see show()
   accounts/fps.js checks scores with the numbers of waveOf() and the points in SORTS: change them there too.
   To add a kind of pawn: a line in SORTS, a place in waveOf(), and what it does in act(). To add a twist: a line in TWISTS.
   Nothing at the top level here may use game.js. */
export const PROMOTE = 32, WARN = 7;   // a pawn left alone for PROMOTE seconds becomes a queen. It glows for the last WARN
export const BOSS = ['n', 'r', 'b', 'q', 'k'];
// st: weapon numbers on top of the usual ones, lv: how well it shoots, bite: the damage of a headbutt, pts: points
export const SORTS = {
  rush:{t:'p', color:0xb8473c, st:{hp:28, sp:3.9}, bite:7, pts:100},
  gun:{t:'p', color:0, st:{hp:34, sp:3.2, dmg:4, rate:1.2, mag:8, rl:2.2}, lv:{spr:.06, see:.7, rate:1, strafe:.5}, pts:120},
  twin:{t:'p', color:0x6d5a8c, st:{hp:80, sp:2.9}, bite:12, pts:180, tall:true},
  shield:{t:'p', color:0x4d7fb3, st:{hp:42, sp:3.4}, bite:9, pts:170, plate:true},
  lob:{t:'p', color:0x5f8f3c, st:{hp:32, sp:3.3}, pts:180, lob:true},
  shy:{t:'p', color:0xdfe8f5, st:{hp:30, sp:5.2}, bite:9, pts:180, shy:true},
  page:{t:'p', color:0xd9a836, st:{hp:34, sp:3.6}, bite:6, pts:0, extra:true},   // the king's guards. extra: they don't count, not as points and not as kills
  queen:{t:'q', color:0xd9a836, st:{hp:110, sp:5, dmg:4, rate:.16}, lv:{spr:.05, see:.5, rate:1, strafe:.7}, pts:450}
};
const BOSSES = {n:{hp:300, dmg:5, sp:5.2}, r:{hp:480, dmg:3.5, sp:3.4}, b:{hp:320, dmg:22, rate:1.9, sp:4.4}, q:{hp:430, dmg:4.6, sp:5}, k:{hp:470, dmg:3.6, sp:3.8}};
export const NEW = {3:['shield', 'New: shield pawns', 'Shoot the head, it sticks out. Or go around.'], 6:['lob', 'New: pawns with grenades', 'Get out of the red circle.'], 8:['shy', 'New: shy pawns', 'You only see them when they move.']};   // the first wave with each of them
const WHO = {rush:'A pawn', gun:'A pawn with a gun', twin:'Two pawns in a trench coat', shield:'A shield pawn', lob:'A pawn with grenades', shy:'A shy pawn', page:'One of the king\u2019s guards', queen:'A pawn you let promote'};
export const nameOf = f => f.sort === 'boss' ? 'The promoted ' + NAMES[f.t].toLowerCase() : WHO[f.sort] || 'Something';
export const LEARN = {n:'When it crouches, get off the ring. Or jump.', r:'It charges in a straight line. Let it hit a wall.', b:'It burns the diagonals. Stand on neither.', q:'Crowns fall where you stand. So don\u2019t stand.', k:'Nothing hurts it while its guards are alive.'};

/* ---------- twists: a wave that is different ---------- */
export const TWISTS = {
  dark:{name:'Lights out', text:'Watch for the eyes.'},
  tiny:{name:'Everybody is tiny', text:'Half the size, half the health, twice the hurry.'},
  heads:{name:'Only headshots count', text:'Everything else barely tickles. Throwing things still works.', gun:true},
  moon:{name:'No gravity', text:'Well, not much of it.'},
  run:{name:'Stampede', text:'No guns, no plan, all legs.'},
  fat:{name:'Big boned', text:'Slow, huge, impossible to miss.'},
  fuse:{name:'Short fuses', text:'They blow up when they die. Keep your distance.'},
  shy:{name:'Did you hear that?', text:'All of them are shy. They are still coming.'},
  butter:{name:'Butterfingers', text:'Your gun changes whenever it feels like it.', swap:true}
};
export const TWIST_PTS = 300;   // for a wave with a twist
export const twistOk = k => Object.hasOwn(TWISTS, k) ? k : '';
const shuffled = (l, rnd) => { l = [...l]; for (let i = l.length - 1; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
export function makePlan(rnd, o = {}){   // o: {gun: they shoot, swap: they can change guns}. Every boss comes once before one comes again, never twice in a row, and the same goes for twists
  const ok = Object.keys(TWISTS).filter(k => (!TWISTS[k].gun || o.gun) && (!TWISTS[k].swap || o.swap)), bag = l => { const all = []; return n => { while (all.length <= n){ const q = shuffled(l, rnd); if (all.length && q[0] === all[all.length - 1]) q.push(q.shift()); all.push(...q); } return all[n]; }; }, b = bag(BOSS), t = bag(ok); b(39); t(99);   // drawn at the start, so that nothing that happens later can change them
  const twist = w => w >= 4 && w % 3 === 1 && w % 5 ? t([...Array(w).keys()].filter(v => v >= 4 && v % 3 === 1 && v % 5).length % 100) : '';
  return {boss:w => w % 5 ? '' : b((w / 5 - 1) % 40), twist};
}
export function waveOf(w, more = 1, rnd = Math.random, tw = ''){   // how many of what. more: for more than one player
  const q = [], n = Math.round(Math.min(36, Math.round(4 + w * 1.7)) * more);
  for (let i = 0; i < n; i++){
    const r = rnd(), s = rnd(); let k = w >= 4 && r < Math.min(.22, .05 * (w - 2)) ? 'twin' : r > 1 - Math.min(.42, w * .055) ? 'gun' : 'rush';
    if (k === 'rush'){ if (w >= 3 && s < Math.min(.26, .06 + .02 * w)) k = 'shield'; else if (w >= 6 && s > 1 - Math.min(.2, .04 + .012 * w)) k = 'lob'; else if (w >= 8 && s > .42 && s < .42 + Math.min(.2, .02 * w - .06)) k = 'shy'; }
    q.push(tw === 'run' ? 'rush' : tw === 'shy' ? 'shy' : tw === 'heads' && k === 'shield' ? 'rush' : k);
  }
  if (NEW[w]) for (const at of [1, Math.floor(n * .6)]) q[at] = NEW[w][0];   // the first time there are always at least two
  if (w % 5 === 0) q.splice(Math.floor(n / 3), 0, 'boss'); return q;
}
export const crowdOf = n => (A && A.big ? 11 : 8) + 2 * Math.max(0, n - 1);   // how many are on the floor at once for n players, which is also what a slow laptop can draw
export function spotNear(up){   // where the next one comes in. up: the pieces of the players. Not right next to them, and out of sight if possible
  const nav = A.nav, c = up.length ? up[Math.floor(Math.random() * up.length)].pos : {x:0, z:0}, e = A.half - 1; let b = null, bs = -1;
  for (let i = 0; i < 16; i++){
    let x, z; if (A.big){ const a = Math.random() * 6.283, r = 12 + Math.random() * 8; x = clamp(c.x + Math.cos(a) * r, -e, e); z = clamp(c.z + Math.sin(a) * r, -e, e); } else { const a = Math.random() * 22 - 11, s = Math.random() < .5 ? -11 : 11; [x, z] = Math.random() < .5 ? [a, s] : [s, a]; }
    if (!nav.free(x, z)) continue; let d = 14, seen = false; for (const p of up){ d = Math.min(d, Math.hypot(x - p.pos.x, z - p.pos.z)); seen = seen || nav.clear(x, z, p.pos.x, p.pos.z); } const v = d + (seen ? 0 : 5) + Math.random() * 3; if (d > 6 && v > bs){ bs = v; b = [x, z]; }
  }
  if (b) return b; for (let i = 0; i < 80; i++){ const x = (Math.random() * 2 - 1) * e, z = (Math.random() * 2 - 1) * e; if (nav.free(x, z) && Math.hypot(x - c.x, z - c.z) > 5) return [x, z]; } return [c.x > 0 ? -e : e, c.z > 0 ? -e : e];
}

/* ---------- making one ---------- */
const mats = {};
function matOf(c, glow){ const k = c + (glow ? 'g' : ''); if (!c && !glow) return null; if (!mats[k]){ const m = mats[k] = MAT[HUMAN === 'w' ? 'b' : 'w'].clone(); if (c) m.color.set(c); m.roughness = .5; m.metalness = 0; if (glow) m.emissive = new THREE.Color(0xb07410); } return mats[k]; }
let plateG = null, plateM = null, eyeG = null, eyeM = null;
function plate(h){   // a shield, in front of the body and below the head
  if (!plateG){ plateG = new THREE.CylinderGeometry(.62, .56, 1, 14, 1, true, Math.PI - .95, 1.9); plateG.userData.keep = true; plateM = new THREE.MeshLambertMaterial({color:0x9db7d6, side:THREE.DoubleSide}); }
  const o = new THREE.Mesh(plateG, plateM); o.scale.y = h * .62; o.position.y = h * .33; o.userData.gun = true; return o;
}
function eyes(h){   // two lights in the dark
  if (!eyeG){ eyeG = new THREE.SphereGeometry(.05, 6, 5); eyeG.userData.keep = true; eyeM = new THREE.MeshBasicMaterial({color:0xff4a30, fog:false}); } const g = new THREE.Group(); for (const s of [-.11, .11]){ const o = new THREE.Mesh(eyeG, eyeM); o.position.set(s, h * .8, -.27); o.userData.gun = true; g.add(o); } return g;
}
const hurts = w => Math.min(2.2, 1 + .035 * (w - 1)) + .06 * Math.max(0, w - 18);   // how much harder everything hits in wave w
export function makeFoe(sort, w, x, z, o = {}){   // one enemy of wave w. o: {more: a tougher boss for more players, boss: which one, tw: the twist of this wave}
  const bt = BOSS.includes(o.boss) ? o.boss : 'n', tw = o.tw || '', S = sort === 'boss' ? {t:bt, color:0xd9a836, st:null, pts:1500 + w * 100, lv:{spr:.045, see:.45, rate:1.1, strafe:.8}} : SORTS[sort], big = sort === 'boss';
  const late = Math.max(0, w - 11), up = 1 + .055 * (w - 1) + .014 * late * late, st = {...STATS[S.t], ...(big ? BOSSES[S.t] : S.st)}; st.hp = Math.round(st.hp * (big ? (.85 + (w - 5) * .1 + .018 * late * late) * (o.more || 1) : up)); st.dmg *= hurts(w);   // late: upgrades multiply, so after a while the enemies have to as well st.sp *= Math.min(1.3, 1 + .012 * (w - 1));
  const size = big ? 1 : tw === 'tiny' ? .55 : tw === 'fat' ? 1.45 : 1; if (!big){ if (tw === 'tiny'){ st.hp = Math.round(st.hp * .5); st.sp *= 1.3; } else if (tw === 'fat'){ st.hp = Math.round(st.hp * 1.7); st.sp *= .8; } else if (tw === 'run'){ st.sp *= 1.35; } }
  const ch = HUMAN === 'w' ? S.t : S.t.toUpperCase(), h = DUEL_H[S.t] * (big ? 1.35 : 1), mat = S.shy ? matOf(S.color).clone() : matOf(S.color); if (S.shy) mat.transparent = true;
  const f = mkFighter(ch, false, x, z, 0, S.bite || S.lob ? 'none' : 'foe', {st, mat, lv:S.lv, h, sort, S, born:T, bite:S.bite ? S.bite * hurts(w) : 0, biteT:0, hop:Math.random() * 3, wave:w, size, see:1, next:1.5 + Math.random() * 2});
  if (S.tall){ const top = f.body.clone(); top.position.y = h * .82; f.mesh.add(top); f.balls = [[h * 1.6, .32, true], [h * 1.2, .5, false], [h * .45, .55, false]]; }
  if (S.plate){ f.plate = plate(h); f.mesh.add(f.plate); } if (tw === 'dark') f.mesh.add(eyes(S.tall ? h * 2.02 : h));
  if (big){ setBoss(f); f.balls = [[h * .8, .4, true], [h * .45, .7, false]]; f.bt = bt; f.next = 4; $('eName').textContent = 'Promoted ' + NAMES[S.t].toLowerCase(); }
  if (size !== 1){ f.balls = (f.balls || [[h * .8, .3, true], [h * .45, .55, false]]).map(([y, r, head]) => [y * size, r * size * (size < 1 ? 1.15 : 1), head]); f.mesh.scale.setScalar(size); f.h = h * size; }
  f.mesh.position.set(x, 0, z); f.mesh.visible = true; spark(V3(x, 1, z), 0xffe0a0); return f;
}
export function warn(f){ if (f.warned) return; f.warned = true; const m = matOf(f.S.color || 0x8a6a2a, true); f.mesh.traverse(o => { if (o.isMesh && !o.userData.gun && o !== f.mf) o.material = m; }); }   // it starts to glow

/* ---------- what a hit is worth ---------- */
export function soak(f, by, head, how, tw){   // the part of a hit that gets through to enemy f
  if (!f || !f.sort) return 1; if (f.ward) return 0; let k = f.weak > T ? 2 : 1; if (how) return k;
  if (tw === 'heads' && !head && f.sort !== 'boss') k *= .1;
  if (f.plate && !head && by){ const x = by.pos.x - f.pos.x, z = by.pos.z - f.pos.z, l = Math.hypot(x, z) || 1; if ((-Math.sin(f.yaw) * x - Math.cos(f.yaw) * z) / l > .2){ k *= .1; if (!(f.rang > T)){ f.rang = T + .09; sfx.clang(ear(f.pos), 1.6); } } } return k;
}

/* ---------- moving ---------- */
const D = new THREE.Vector3(), E = new THREE.Vector3();
export function hop(f, dt, go){   // go: how fast it walks, 0 to 1
  f.hop += dt * 9; f.lunge = Math.max(0, (f.lunge || 0) - dt); f.mesh.position.y = f.pos.y + Math.abs(Math.sin(f.hop)) * .16 * Math.min(1, go * 2); f.mesh.rotation.x = f.lunge > 0 ? -Math.sin(f.lunge / .25 * Math.PI) * .7 : -.1; f.mesh.rotation.z = Math.sin(f.hop) * .07;
}
export function walk(f, p, list, dt, bite, keep = 0){   // hop over to p and headbutt it. list: all of them. bite(p, f). keep: stay this far away instead
  A.nav.dir(f.pos, p.pos, D); const d = Math.hypot(p.pos.x - f.pos.x, p.pos.z - f.pos.z); f.biteT -= dt; const near = 1.15 * (f.size > 1 ? 1.3 : 1);
  if (A.big){ f.st.climb = 4; f.ai.up = p.pos.y > .5 && p.pos.y > f.pos.y + (f.ai.up ? -.3 : .5) && d < 9; if (f.ai.up) D.set(p.pos.x - f.pos.x, 0, p.pos.z - f.pos.z).normalize(); f.sprintT = d > 17 ? .1 : 0; }   // on the big maps nothing you can stand on is safe, and nobody gets left behind
  if (keep){ if (d < keep - 2) D.multiplyScalar(-1); else if (d < keep + 1.5 && sees(f, p)) D.set(-D.z, 0, D.x).multiplyScalar(f.ai.s * .6); }
  for (const o of list) if (o !== f){ E.set(f.pos.x - o.pos.x, 0, f.pos.z - o.pos.z); const q = E.length(); if (q < near && q > .001) D.addScaledVector(E, (near - q) / q * 1.3); }   // they don't stand inside each other
  if (d < near && !keep && !f.ai.up) D.set(0, 0, 0);
  if (bite && f.bite && d < 1.6 * (f.size > 1 ? 1.25 : 1) && f.biteT <= 0 && p.pos.y - f.pos.y < f.h * (f.sort === 'twin' ? 1.8 : .9) + (f.size < 1 ? .5 : 0)){ f.biteT = 1; f.lunge = .25; bite(p, f); }
  if (D.lengthSq() > 1) D.normalize(); f.yaw = Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z); phys(f, dt, D, false); hop(f, dt, D.length());
}
export function look(f, dt){   // on every screen, every frame: the shy ones fade when they stand still
  if (!f.S.shy || f.warned) return; const w = f.was = f.was || f.pos.clone(), v = dt > 0 ? Math.hypot(f.pos.x - w.x, f.pos.z - w.z) / dt : 0; w.copy(f.pos); if (f.hp < (f.hpWas ?? f.hp)) f.shown = T + .7; f.hpWas = f.hp;
  f.see = clamp(f.see + (v > .8 || f.shown > T ? dt * 6 : -dt * 3.5), 0, 1); f.mat.opacity = .035 + .965 * f.see; f.mat.depthWrite = f.see > .5;
}

/* ---------- one frame of one enemy, on the computer that decides ---------- */
export function act(W, f, p, dt){   // p: who it is after
  if (f.stone > T){ phys(f, dt, V3(), false); if (f.bite) hop(f, dt, 0); return; }
  if (f.bt && trick(W, f, p, dt)) return;
  if (f.S.shy){ if ((f.next -= dt) <= 0){ f.wait = !f.wait; f.next = f.wait ? 1.1 + Math.random() * .6 : 1.5 + Math.random(); } const d = f.pos.distanceTo(p.pos); if (f.wait && d > 2){ f.biteT -= dt; phys(f, dt, V3(), false); f.mesh.position.copy(f.pos); return; } }
  if (f.S.lob){ walk(f, p, W.list, dt, null, 9); f.next -= dt; if (f.next <= 0 && f.pos.distanceTo(p.pos) < 15){ f.next = 3.4 + Math.random() * 1.6; throwAt(W, f, p); } return; }
  if (f.bite) walk(f, p, W.list, dt, (q, e) => W.bite(q, e.bite, e)); else botThink(f, p, dt);
}
const ahead = (p, s, f) => { const g = f.lead = f.lead || {}, e = A.half - .8, x = g.p === p ? (p.pos.x - g.x) / Math.max(.05, T - g.t) : 0, z = g.p === p ? (p.pos.z - g.z) / Math.max(.05, T - g.t) : 0, v = Math.hypot(x, z), k = v > 6 ? 6 / v : 1; return [clamp(p.pos.x + x * k * s, -e, e), clamp(p.pos.z + z * k * s, -e, e)]; };   // where p will be in s seconds, if it keeps walking
const note = (p, f) => { const g = f.lead = f.lead || {}; if (g.p !== p || T - g.t > .3) Object.assign(g, {p, x:p.pos.x, z:p.pos.z, t:T}); };
const r1 = v => Math.round(v * 100) / 100;
export function show(m){   // draws what W.tell() sent. Also called on the computers of the others, with numbers that ffa.js has checked. dn: seconds until it happens
  switch (m.k){
    case 'ring': ring(m.x, m.z, m.r, m.s, m.c); break; case 'lane': lane(m.x, m.z, m.u, m.v, m.w, m.s, m.c); break;
    case 'lob': ring(m.x, m.z, m.r, m.s); lob(m.a, m.b, m.x, m.z, m.s, m.c); if (!m.c) sfx.toss(ear(V3(m.a, 1, m.b))); break;
    case 'boom': boom(m.x, m.z, m.r, m.c); break; case 'beam': flashLine(m.x, m.z, m.u, m.v, m.c); if (m.c === 0xffd27a) sfx.zip(); break;
  }
  redraw();
}
let blow = null; export const setBlow = f => { blow = f; };   // puff and bang, from gadgets.js
const boom = (x, z, r, c) => { if (blow) blow(x, z, r, c); };
export const tell = (W, m) => { show(m); W.tell(m); };
const later = (W, s, f) => W.soon.push({at:T + s, f}); export function stepSoon(W){ for (let i = W.soon.length - 1; i >= 0; i--) if (T >= W.soon[i].at){ const q = W.soon.splice(i, 1)[0]; q.f(); if (W.over()) return; } }   // things that happen in a moment
const inRing = (W, x, z, r, y, hit) => { for (const p of W.up()) if (Math.hypot(p.pos.x - x, p.pos.z - z) < r && p.pos.y < y) hit(p); };
const shoveOff = (W, p, x, z, k) => { if (p.net) return W.tell({k:'push', i:W.seat(p), x:r1(x), z:r1(z), s:k}); pushed(p, x, z, k); };
export const pushed = (p, x, z, k) => { const a = p.pos.x - x || .1, b = p.pos.z - z, l = Math.hypot(a, b) || 1; p.imp.x += a / l * k; p.imp.z += b / l * k; };
export function burst(W, f){   // short fuses: it blows up a moment after it died, whoever is standing there
  const x = r1(f.pos.x), z = r1(f.pos.z), y = f.pos.y; if (f.sort === 'boss') return; tell(W, {k:'ring', x, z, r:2.4, s:.7}); later(W, .7, () => { tell(W, {k:'boom', x, z, r:2.4}); inRing(W, x, z, 2.4, y + 1.6, q => W.bite(q, 12 * Math.min(2, 1 + .03 * W.wave), f)); for (const e of [...W.list]) if (!e.dead && Math.hypot(e.pos.x - x, e.pos.z - z) < 2.4) W.hit(e, 22 * (1 + .045 * W.wave), null, false, 'perk'); });
}
function throwAt(W, f, p){
  const s = 1.3, r = 2.3, [x, z] = ahead(p, .8, f), dmg = 15 * f.st.dmg / STATS.p.dmg, y = p.pos.y; f.lunge = .25; tell(W, {k:'lob', a:r1(f.pos.x), b:r1(f.pos.z), x:r1(x), z:r1(z), r, s});
  later(W, s, () => { tell(W, {k:'boom', x:r1(x), z:r1(z), r}); inRing(W, x, z, r, y + 1.6, q => W.bite(q, dmg, f)); });
}

/* ---------- the tricks of the bosses. Every one of them can be seen coming ---------- */
function trick(W, f, p, dt){   // true: it is busy with it, and does nothing else
  note(p, f); const q = f.tr, hard = .85 * hurts(f.wave) / hurts(5), warnS = s => Math.max(s * .7, s - .012 * (f.wave - 5)), again = s => { f.tr = null; f.next = Math.max(3, s - .06 * (f.wave - 5)); };
  if (f.bt === 'k'){ const n = W.list.filter(e => e.sort === 'page' && !e.dead).length; if (f.ward){ f.shieldT = .3; if (!n || T > f.wardT){ f.ward = false; f.shieldT = 0; f.next = 11; f.weak = T + 3; W.say('The king is alone', 'Now.'); } } }
  if (!q){
    if ((f.next -= dt) > 0 || f.pos.y > .5) return false; const d = f.pos.distanceTo(p.pos);
    if (f.bt === 'n'){ if (d > 13 || d < 2) return false; const s = warnS(1.25), [x, z] = ahead(p, .7, f), [gx, gz] = landing(x, z); f.tr = {t:0, s, x0:f.pos.x, z0:f.pos.z, x:gx, z:gz}; tell(W, {k:'ring', x:r1(gx), z:r1(gz), r:3.1, s}); return true; }
    if (f.bt === 'r'){ if (d > 16 || d < 2 || !sees(f, p)) return false; const x = (p.pos.x - f.pos.x) / d, z = (p.pos.z - f.pos.z) / d, w = cast(V3(f.pos.x, .6, f.pos.z), V3(x, 0, z), []).wall, e = A.half - .6, end = Math.min(w, 20, Math.abs(x) > .01 ? (Math.sign(x) * e - f.pos.x) / x : 99, Math.abs(z) > .01 ? (Math.sign(z) * e - f.pos.z) / z : 99), s = warnS(.95); f.tr = {t:0, s, x, z, left:end, had:[]}; f.yaw = Math.atan2(-x, -z); tell(W, {k:'lane', x:r1(f.pos.x), z:r1(f.pos.z), u:r1(f.pos.x + x * end), v:r1(f.pos.z + z * end), w:1.2, s}); return true; }
    if (f.bt === 'b'){ if (d > 22) return false; const s = warnS(1.25), [x, z] = ahead(p, .35, f), l = []; for (const m of [1, -1]){ const e = A.half - .3, a = Math.max(-e, m > 0 ? -e - z + x : z + x - e), b = Math.min(e, m > 0 ? e - z + x : z + x + e); l.push([a, z + m * (a - x), b, z + m * (b - x)].map(r1)); } for (const [a, b, c, e] of l) tell(W, {k:'lane', x:a, z:b, u:c, v:e, w:.8, s, c:0xc77dff});
      later(W, s, () => { for (const [a, b, c, e] of l) tell(W, {k:'beam', x:a, z:b, u:c, v:e, c:0xc77dff}); for (const q of W.up()) if (l.some(([a, b, c, e]) => Math.abs((c - a) * (b - q.pos.z) - (a - q.pos.x) * (e - b)) / Math.hypot(c - a, e - b) < .85)) W.bite(q, 24 * hard, f); }); again(6.5); return false; }
    if (f.bt === 'q'){ if (d > 22) return false; for (let i = 0; i < 5; i++) later(W, .02 + i * .5, () => { if (f.dead) return; const l = W.up(); if (!l.length) return; const t = l.includes(p) ? p : l[0], [x, z] = i % 2 ? ahead(t, .7, f) : [t.pos.x, t.pos.z], s = warnS(1.05), y = t.pos.y; tell(W, {k:'lob', a:r1(x), b:r1(z), x:r1(x), z:r1(z), r:2, s, c:1}); later(W, s, () => { tell(W, {k:'boom', x:r1(x), z:r1(z), r:2, c:1}); inRing(W, x, z, 2, y + 1.6, q => W.bite(q, 19 * hard, f)); }); }); again(8); return false; }
    if (f.bt === 'k'){ if (f.ward) return false; f.ward = true; f.wardT = T + 16; f.shieldT = .3; f.next = 99; const n = Math.min(6, 3 + Math.floor(f.wave / 10)); for (let i = 0; i < n; i++){ const a = i / n * 6.283, x = f.pos.x + Math.cos(a) * 1.9, z = f.pos.z + Math.sin(a) * 1.9; W.add('page', A.nav.free(x, z) ? [x, z] : [f.pos.x, f.pos.z]); } W.say('Long live the king', 'Get rid of his guards first.'); return false; }
    return false;
  }
  q.t += dt; f.cd = Math.max(f.cd, .2);
  if (f.bt === 'n'){
    const k = q.t / q.s, j = clamp((k - .35) / .65, 0, 1); f.yaw = Math.atan2(q.x0 - q.x, q.z0 - q.z); f.duck = k < .35; phys(f, dt, V3(), false); f.pos.x = q.x0 + (q.x - q.x0) * j; f.pos.z = q.z0 + (q.z - q.z0) * j; f.pos.y = Math.sin(j * Math.PI) * 3.4; f.vy = 0; f.mesh.position.copy(f.pos);
    if (k >= 1){ f.pos.y = 0; f.duck = false; tell(W, {k:'boom', x:r1(q.x), z:r1(q.z), r:3.1, c:2}); inRing(W, q.x, q.z, 3.1, .75, p => { shoveOff(W, p, q.x, q.z, 9); W.bite(p, 26 * hard, f); }); again(6); } return true;
  }
  if (f.bt === 'r'){
    if (q.t < q.s){ phys(f, dt, V3(), false); f.mesh.position.x += (Math.random() - .5) * .07; return true; }
    if (q.rest !== undefined){ phys(f, dt, V3(), false); if ((q.rest -= dt) <= 0) again(5.5); return true; }
    const go = Math.min(q.left, 18 * dt), x = f.pos.x, z = f.pos.z; f.pos.x += q.x * go; f.pos.z += q.z * go; phys(f, dt, V3(), false); q.left -= go; for (const t of W.up()) if (!q.had.includes(t) && Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z) < 1.45 && t.pos.y < 1.5){ q.had.push(t); shoveOff(W, t, f.pos.x - q.x, f.pos.z - q.z, 13); W.bite(t, 30 * hard, f); if (W.over()) return true; }
    if (q.left <= .55 || Math.hypot(f.pos.x - x, f.pos.z - z) < go * .4){ q.rest = q.had.length ? .5 : 2.6; tell(W, {k:'boom', x:r1(f.pos.x), z:r1(f.pos.z), r:1.6, c:2}); if (!q.had.length){ f.weak = T + 2.6; W.say('It hit the wall', 'Twice the damage while it sees stars.'); } } return true;
  }
  f.tr = null; return false;
}
function landing(x, z){ if (A.nav.free(x, z)) return [x, z]; for (let r = .6; r < 5; r += .6) for (let a = 0; a < 8; a++){ const u = x + Math.cos(a * .785) * r, v = z + Math.sin(a * .785) * r; if (A.nav.free(u, v)) return [u, v]; } return [x, z]; }

/* ---------- twists that change the room: on every screen ---------- */
let dim = null;
export function twistOn(k){   // '' puts everything back
  if (dim && dim.A === A){ for (const [l, v] of dim.lights) l.intensity = v; A.sc.background = dim.bg; if (dim.fog && A.sc.fog){ A.sc.fog.color.copy(dim.fog.color); A.sc.fog.near = dim.fog.near; A.sc.fog.far = dim.fog.far; } for (const o of dim.sky) o.visible = true; dim.made && (A.sc.fog = null); }
  dim = null; if (A) A.moon = 0; if (k !== 'dark' || !A) return; const lights = [], sky = []; A.sc.traverse(o => { if (o.isLight){ lights.push([o, o.intensity]); o.intensity *= o.isHemisphereLight ? .2 : .1; } else if (o.isMesh && o.material && o.material.isMeshBasicMaterial && o.geometry.boundingSphere !== undefined && size(o) > 60){ sky.push(o); o.visible = false; } });
  const f = A.sc.fog; dim = {A, lights, sky, bg:A.sc.background, fog:f && {color:f.color.clone(), near:f.near, far:f.far}, made:!f}; A.sc.background = new THREE.Color(0x05070b); if (!f) A.sc.fog = new THREE.Fog(0x05070b, 2, 14); else { f.color.set(0x05070b); f.near = 2; f.far = A.big ? 19 : 14; }
}
const size = o => { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); return o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z); };
