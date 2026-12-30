import * as THREE from 'three';
import { $, A, T, V3, BOTS, PGEO, GEO, cam, cast, cfg, clamp, duel, fire, gunMesh, keyName, phys, player, seeded, sees, sfx, spark, useAbility, redraw } from './game.js';
import { STATS } from './arms.js'; import { BIGS } from './bigmaps.js'; import { bake } from './arenas.js'; import { botThink } from './brain.js';
/* Blunderground, Hide and Seek: hiders (tm 0) are furniture, hunters (tm 1) have a gun and lose health when they shoot real furniture. ffa.js runs the match.

   Extra pieces of real furniture stand around, in places that come from the seed of the match, so everybody has the same ones. A hider looks exactly
   like one of those, has the same box, stands in the same kind of place and is turned by quarters like all of them.
   A hider is s.f with f.prop: {k: which look, turn: quarters, hx, hz, h, box, g}. Which look is s.job, 0 to 9: five things in two colors.
   Bullets hit the box (cast in game.js) and everybody can stand on it or bump into it (solid), or hunters could find out by walking.

   WHAT MUST NOT GIVE A HIDER AWAY: the name over the head, the crosshair that turns red, pings, the small map, the bubble after appearing. Whoever adds something
   that shows enemies has to leave out everybody with f.prop.
   Bots don't cheat either: a hunter only knows what it saw move, what it hit and what it heard cough. See hunt().
   Nothing at the top level here may use game.js. */
export const HIDE = 25, HURRY = 45, FINE = .5, MERCY = 3, COUGH = [17, 26], KINDS = 5;   // HIDE: seconds to find a place. HURRY: this long before the end everybody coughs twice as often. FINE: how much of its damage a wasted shot does to the hunter. MERCY: seconds after a hit in which misses are free
export const HIDER = {...STATS.p, fix:true, none:true, gun:'Nothing at all', hp:85, sp:5.8, ab:'sprint', cd:11, dmg:1, rate:1, rl:1, pel:1, mag:1, spr:.02, up:0, side:0, g:[.01, .01, .01]};
/* n: half its width, half its depth and its height the way bigmaps.js draws it, z: how much smaller it is here */
const LOOKS = {
  desk:[{name:'Die', kind:'die', n:[.9, .9, 1.8], z:.62}, {name:'Eraser', kind:'eraser', n:[1.1, 1.8, 1.4], z:.52}, {name:'Matchbox', kind:'matches', n:[1.3, 1.9, 1.1], z:.5}, {name:'Pencil', kind:'pencil', n:[2.3, .4, .85], z:.6}, {name:'Dead pawn', kind:'dead', n:[.85, .36, .72], z:1}],
  board:[{name:'Dead pawn', kind:'dead', n:[.85, .36, .72], z:1}, {name:'Stone pawn', kind:'p', n:[.75, .75, 2.4], z:.62}, {name:'Hedge', kind:'hedge', n:[1.4, .6, 1.7], z:.62}, {name:'Low wall', kind:'low', n:[1.5, .3, 1.15], z:.76}, {name:'Little rook', kind:'r', n:[1.1, 1.1, 3.2], z:.46}]
};
export const PLACES = Object.keys(LOOKS), looks = () => LOOKS[A.theme] || LOOKS.desk, lookOf = k => looks()[(k | 0) % KINDS], anyLook = () => Math.floor(Math.random() * KINDS * 2), nameOf = k => lookOf(k).name.toLowerCase();
const quarter = Math.PI / 2, size = (k, turn) => { const L = lookOf(k), [a, b, h] = L.n.map(v => v * L.z); return turn % 2 ? {hx:b, hz:a, h} : {hx:a, hz:b, h}; };

/* ---------- what it looks like ---------- */
const made = {};
function model(k){   // drawn once, by the map itself
  const key = A.theme + k; if (!made[key]){
    const L = lookOf(k), g = new THREE.Group(), z = k >= KINDS ? 1e-6 : -1e-6, b = {x:0, z, hx:L.n[0], hz:L.n[1], h:L.n[2]}, stone = new THREE.MeshLambertMaterial({color:A.theme === 'desk' ? (z < 0 ? 0xe7dcc0 : 0x3a3d44) : z < 0 ? 0xd9cfb8 : 0x565c66});
    if (L.kind === 'dead'){ const q = PGEO.p || GEO.p, m = new THREE.Mesh(q, stone); q.computeBoundingBox(); const s = q.boundingBox.getSize(V3()), y = b.hx * 2 / s.y, w = b.h / Math.max(s.x, s.z); m.scale.set(w, y, w); m.rotation.z = -quarter; m.position.set(-b.hx - q.boundingBox.min.y * y, b.h / 2, 0); g.add(m); } else BIGS[A.theme].dress(g, L.kind, b, {...PGEO, low:GEO}, 0);
    g.scale.setScalar(L.z); const o = bake(g); o.traverse(q => { q.userData.keep = true; if (q.geometry) q.geometry.userData.keep = true; }); if (L.kind !== 'dead' && L.kind !== 'p' && L.kind !== 'r' || PGEO.p) made[key] = o; else return o;
  } return made[key].clone(true);
}

/* ---------- where things stand: the real ones and the bots use the same rule, so a place alone never tells ---------- */
function place(rnd, k, taken, alone){   // {x, z, turn} or null. taken: what already stands there
  const nav = A.nav, big = A.boxes.filter(b => !b.small && !b.exp && b.h > 1), e = A.half - 1.6;
  for (let n = 0; n < 60; n++){
    const turn = Math.floor(rnd() * 4), s = size(k, turn), r = Math.max(s.hx, s.hz); let x, z, dx = 0, dz = 0;
    if (rnd() < .62 && big.length){ const b = big[Math.floor(rnd() * big.length)], v = Math.floor(rnd() * 4), side = rnd() * 2 - 1; dx = [1, -1, 0, 0][v]; dz = [0, 0, 1, -1][v]; x = b.x + (dx ? dx * (b.hx + s.hx + .12) : side * b.hx * .9); z = b.z + (dz ? dz * (b.hz + s.hz + .12) : side * b.hz * .9); }
    else { x = (rnd() * 2 - 1) * e; z = (rnd() * 2 - 1) * e; }
    if (Math.abs(x) > e || Math.abs(z) > e || A.boxes.some(b => !b.exp && Math.abs(b.x - x) < b.hx + s.hx + .04 && Math.abs(b.z - z) < b.hz + s.hz + .04)) continue;
    if (dx || dz ? !nav.free(x + dx * (r + 1.1), z + dz * (r + 1.1), .95) : !nav.free(x, z, r + 1)) continue;   // there is always a way around it
    if (taken.some(q => Math.hypot(q.x - x, q.z - z) < (q.r || .9) + r + (alone ? .25 : .9)) || clutter().some(q => Math.hypot(q[0] - x, q[1] - z) < r + 1.35)) continue; return {x, z, turn, r};
  } return null;
}
const clutter = () => [...A.pads.map(p => [p.x, p.z]), ...A.lines.flatMap(l => [l.fa, l.fb]), ...A.cans.map(c => c.foot), ...A.big.spots.slice(0, 8)];
export const decoys = () => A.decoys || [];
export function furnish(seed, many = 34){   // the real furniture. Everybody does this with the same seed, right after the arena is there
  const rnd = seeded(seed ^ 0x3c6ef3), l = A.decoys = []; for (let i = 0; i < many; i++){ const k = Math.floor(rnd() * KINDS * 2), p = place(rnd, k, l); if (p) l.push({...p, k, ...size(k, p.turn)}); }
  for (const p of l){ const b = p.b = A.addBox(p.x, p.z, p.hx, p.hz, p.h, 0x888888); b.small = true; b.mesh.visible = false; const g = model(p.k); g.position.set(p.x, 0, p.z); g.rotation.y = p.turn * quarter; A.sc.add(g); }
}

/* ---------- being furniture ---------- */
export function wear(f, k){   // f looks like k from now on
  if (f.prop) f.prop.g.parent && f.prop.g.parent.remove(f.prop.g); const turn = f.prop ? f.prop.turn : Math.round(f.yaw / quarter) & 3, g = model(k); f.prop = {k, turn, g, box:new THREE.Box3(), ...size(k, turn)}; f.h = f.prop.h;
  if (f.mesh){ for (const o of f.mesh.children) o.visible = o === f.tag; f.mesh.add(g); } else A.sc.add(g); follow(f); redraw();
}
export function turn(f, by = 1){ const p = f.prop; if (!p) return; p.turn = (p.turn + by + 4) % 4; Object.assign(p, size(p.k, p.turn)); follow(f); }
function follow(f){   // the thing goes where the player goes
  const p = f.prop; if (f.net){ const t = Math.round(f.net.yaw / quarter) & 3; if (t !== p.turn){ p.turn = t; Object.assign(p, size(p.k, t)); } }
  const y = p.turn * quarter; if (f.mesh){ f.mesh.rotation.set(0, y, 0); if (f.gun) f.gun.visible = false; f.mf.visible = false; } else { p.g.position.copy(f.pos); p.g.rotation.y = y; } f.bub.visible = false;
  p.box.min.set(f.pos.x - p.hx, f.pos.y, f.pos.z - p.hz); p.box.max.set(f.pos.x + p.hx, f.pos.y + p.h, f.pos.z + p.hz);
}
export const facing = f => f.prop ? f.prop.turn * quarter : f.yaw;   // which way it is turned, for the others. Where a hider looks is nobody's business
export function strip(f){ if (f && f.prop && !f.mesh && f.prop.g.parent) f.prop.g.parent.remove(f.prop.g); }   // it is gone
export function stepProps(seats, dt){   // every frame, after everybody moved
  for (const s of seats) if (s && s.f && s.f.prop && !s.dead){ const f = s.f, w = f.stood = f.stood || {x:f.pos.x, y:f.pos.y, z:f.pos.z, v:0}; follow(f); if (dt > 0){ const v = Math.hypot(f.pos.x - w.x, f.pos.y - w.y, f.pos.z - w.z) / dt; w.v += (v - w.v) * Math.min(1, dt * 8); w.x = f.pos.x; w.y = f.pos.y; w.z = f.pos.z; } }
}
export function solid(seats, f){   // who is in the way of f. Only what stands still, so nobody gets carried around
  const l = []; for (const s of seats) if (s && s.f && s.f !== f && s.f.prop && !s.dead && !(s.f.stood && s.f.stood.v > .8)){ const p = s.f.prop; if (s.f.pos.y < .1) l.push({x:s.f.pos.x, z:s.f.pos.z, hx:p.hx, hz:p.hz, h:p.h}); } return l;
}
const at = new THREE.Vector3(), dir = new THREE.Vector3();
export function hideCam(f){   // from behind and above, or you would never know what you look like
  if (gunMesh) gunMesh.visible = false; at.set(f.pos.x, f.pos.y + Math.max(.8, f.prop.h * .8), f.pos.z); const fx = -Math.sin(f.yaw), fz = -Math.cos(f.yaw); let far = 0, up = 0;
  for (const u of [.42, 1.1, 2.6]){ way.set(0, u, 1).normalize().applyEuler(cam.rotation); if (way.y < .05) way.y = .05; way.normalize(); const d = Math.min(3.6, Math.max(.5, cast(at, way, []).wall - .3)); if (d > far + .4){ far = d; up = u; dir.copy(way); } if (far > 1.9) break; }   // with your back to a wall it looks down from higher up
  cam.position.copy(at).addScaledVector(dir, far); cam.position.y = Math.max(.35, cam.position.y); if (up > .5) cam.lookAt(at.x + fx * .9, at.y - .3, at.z + fz * .9);
}

/* ---------- on the screen ---------- */
let was = '';
export function hideHud(f, left){   // f: you, when you are hiding. left: seconds until they open their eyes
  const box = $('props'), n = Math.ceil(left), k = f && f.prop ? f.prop.k + '|' + (n > 0 ? n : 0) + '|' + cfg.keys.rl + cfg.keys.ab + A.theme : ''; if (k === was) return; was = k; box.hidden = !k; box.textContent = ''; if (!k) return;
  const line = (key, text, cls) => { const d = document.createElement('div'), b = document.createElement('kbd'); b.textContent = key; d.append(b, text); d.className = cls || ''; box.append(d); }; if (n > 0) box.append(Object.assign(document.createElement('p'), {textContent:'They open their eyes in ' + n}));
  looks().forEach((l, i) => line(i + 1, l.name, i === f.prop.k % KINDS ? 'on' : '')); line(keyName(cfg.keys.rl), 'Turn', 'more'); line(keyName(cfg.keys.ab), 'Run for it', 'more');
}
export function blindfold(n){ const b = $('blind'), t = n > 0 ? String(Math.ceil(n)) : ''; if (b.dataset.n === t) return; b.dataset.n = t; b.hidden = !t; if (t) b.querySelector('b').textContent = t; }
export const hideOff = () => { was = ''; $('props').hidden = true; $('props').textContent = ''; $('blind').hidden = true; $('blind').dataset.n = ''; };

/* ---------- the price of a wrong guess. The host works it out from where the shots ended ---------- */
export function wasted(ends){   // how many of them went into real furniture
  let n = 0; for (const [x, y, z] of ends) if (A.boxes.some(b => !b.exp && Math.abs(x - b.x) < b.hx + .09 && Math.abs(z - b.z) < b.hz + .09 && y > -.05 && y < b.h + .09)) n++; return n;
}
let before = [];
export function firstHunters(seats){   // one, or two from five players on, and never the same ones twice in a row if there is anybody else
  const n = seats.length > 4 ? 2 : 1, l = seats.map(s => [s, Math.random() + (before.includes(s.name) ? 1 : 0)]).sort((a, b) => a[1] - b[1]).slice(0, n).map(x => x[0]); for (const s of l){ s.tm = 1; s.q = 1; } before = l.map(s => s.name); return l;   // q: started as a hunter
}
export const nextCough = left => (COUGH[0] + Math.random() * (COUGH[1] - COUGH[0])) * (left < HURRY ? .5 : 1);

/* ---------- bots that hide: walk to a place, turn into something, and keep their nerve ---------- */
const STILL = new THREE.Vector3(), way = new THREE.Vector3(), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const level = lv => ({easy:.2, normal:.36, hard:.52, nightmare:.72})[BOTS[lv].like || lv] || .36;   // the chance that a hunter thinks there is something wrong with a hider it stares at
export function lurk(f, hunters, change, dt){   // change(k): become something else
  const h = f.ai.hid = f.ai.hid || {hp:f.hp, bored:18 + Math.random() * 30, t:0}, eyes = hunters.filter(q => flat(q.pos, f.pos) < 26 && sees(q, f)), near = hunters.reduce((n, q) => Math.min(n, flat(q.pos, f.pos)), 99);
  h.t += dt; if (f.hp < h.hp - .5){ h.hp = f.hp; h.run = true; h.to = null; f.ai.scared = 3; } if (f.ai.scared > 0) f.ai.scared -= dt;
  if (near < 2.6 && eyes.length && !h.run && h.there && Math.random() < dt * .07){ h.run = true; h.to = null; }   // nerves
  h.bored -= dt; if (h.bored <= 0){ h.bored = 24 + Math.random() * 40; if (near > 15 && !eyes.length) h.to = null; }
  if (!h.to){ const taken = [...decoys(), ...(h.others || [])]; let b = null, bs = -1e9; for (let i = 0; i < (h.run ? 7 : 2); i++){ const p = place(Math.random, f.prop.k, taken, true); if (!p) continue; const s = hunters.reduce((n, q) => Math.min(n, flat(q.pos, p)), 30) * (h.run ? 1 : .15) - flat(f.pos, p) * (h.run ? .7 : .25) + Math.random() * 7; if (s > bs){ bs = s; b = p; } } h.to = b; h.there = false; h.walk = 0; if (!b) return phys(f, dt, STILL, false); }
  if (h.there){ if (h.run && !eyes.length) h.run = false; return phys(f, dt, STILL, false); }
  h.walk += dt; const d = flat(f.pos, h.to); if (d < .16 || h.walk > 16){ h.there = true; h.run = false; f.yaw = h.to.turn * quarter; turn(f, h.to.turn - f.prop.turn); return phys(f, dt, STILL, false); }
  if (h.run && !h.swapped && !eyes.length){ h.swapped = true; change(anyLook()); } if (!h.run) h.swapped = false; if (h.run && f.abT <= 0) useAbility(f);
  if (d < .9) way.set(h.to.x - f.pos.x, 0, h.to.z - f.pos.z).normalize().multiplyScalar(Math.min(1, d * 3)); else A.nav.dir(f.pos, h.to, way); f.yaw = Math.atan2(-way.x, -way.z); phys(f, dt, way, h.walk > 5 && Math.random() < dt * .5);
}

/* ---------- bots that hunt. They know nothing they could not have seen, hit or heard ---------- */
export function hear(f, p){ if (flat(f.pos, p) < 24) (f.ai.nose = f.ai.nose || {gone:[]}).call = {x:p.x + (Math.random() - .5) * 5, z:p.z + (Math.random() - .5) * 5, t:T + 11}; }   // somebody coughed over there
export function hunt(f, hiders, others, lv, dt){   // hiders: [{f}], others: the other hunters
  const n = f.ai.nose = f.ai.nose || {gone:[]}; n.call = n.call || null; let b = null, bd = 99; const L = BOTS[lv], fx = -Math.sin(f.yaw), fz = -Math.cos(f.yaw);
  for (const s of hiders){ const q = s.f, d = flat(q.pos, f.pos), hit = (q.foundT || -9) > T, moves = q.stood && q.stood.v > 1.1; if (d > (hit ? 30 : 19) || !(hit || moves)) continue; const front = ((q.pos.x - f.pos.x) * fx + (q.pos.z - f.pos.z) * fz) / (d || 1); if (front < .2 && d > 4 && !hit) continue; if (d < bd && sees(f, q)){ bd = d; b = s; } }
  if (b){ if (n.prey !== b.f){ n.see = (n.see || 0) + dt; if (n.see > L.see + .25){ n.prey = b.f; n.see = 0; } } if (n.prey === b.f) n.until = T + 2.2; } else n.see = Math.max(0, (n.see || 0) - dt);
  if (n.prey){ const q = n.prey, ok = hiders.some(s => s.f === q) && n.until > T; if (ok){ n.mark = null; return botThink(f, q, dt); } if (hiders.some(s => s.f === q)) n.call = {x:q.pos.x + (Math.random() - .5) * 6, z:q.pos.z + (Math.random() - .5) * 6, t:T + 14}; n.prey = null; }   // lost it: somewhere around here
  if (n.call && n.call.t < T) n.call = null; n.gone = n.gone.filter(g => g.t > T);
  if (!n.mark || (n.time -= dt) <= 0){ if (n.mark) n.gone.push({x:n.mark.x, z:n.mark.z, t:T + 30}); let bs = 1e9; n.mark = null; n.time = 13; n.stare = 0; n.shots = 0;
    for (const m of [...decoys().map(d => ({x:d.x, z:d.z, h:d.h, r:Math.max(d.hx, d.hz)})), ...hiders.filter(s => !(s.f.stood && s.f.stood.v > .6)).map(s => ({x:s.f.pos.x, z:s.f.pos.z, y:s.f.pos.y, h:s.f.prop.h, r:Math.max(s.f.prop.hx, s.f.prop.hz), f:s.f}))]){ if (n.gone.some(g => Math.hypot(g.x - m.x, g.z - m.z) < .7)) continue; const s = flat(m, f.pos) + Math.random() * 9 + (others.some(o => o.ai.nose && o.ai.nose.mark && flat(o.ai.nose.mark, m) < 3) ? 12 : 0) + (n.call ? flat(n.call, m) * 1.8 : 0); if (s < bs){ bs = s; n.mark = m; } } if (!n.mark){ n.gone.length = 0; return phys(f, dt, STILL, false); } }
  const m = n.mark, d = flat(m, f.pos), y = (m.y || 0) + m.h * .5, eye = V3(f.pos.x, f.pos.y + 1.2, f.pos.z), ray = V3(m.x, y, m.z).sub(eye), long = ray.length(), clear = d < Math.max(5, n.far || 6) && cast(eye, ray.normalize(), []).wall > long - m.r - .35;
  if (!clear){ A.nav.dir(f.pos, m, way); look(f, way.x, way.z, dt); if (f.st.ab === 'sprint' && f.abT <= 0 && d > 12) useAbility(f, way); if (f.ammo < f.st.mag * .5 && f.rl <= 0 && d > 8) f.rl = f.st.rl; return phys(f, dt, way.clone(), false); }
  n.stare += dt; look(f, m.x - f.pos.x, m.z - f.pos.z, dt); way.set(-(m.z - f.pos.z), 0, m.x - f.pos.x).normalize().multiplyScalar(.35 * Math.sin(T * 1.7 + f.seat)); phys(f, dt, way.clone(), false);
  if (n.sure === undefined || n.of !== m){ n.of = m; n.wait = .7 + Math.random() * 1.1; n.far = 4.5 + Math.random() * 4; const k = level(lv), warm = n.call && flat(n.call, m) < 4 ? .22 : 0; n.sure = Math.random() < (m.f ? k + warm : f.hp < f.max * .4 ? .02 : .13 + warm * .5); }   // the one moment where it makes a difference what this really is: does something look wrong?
  if (n.stare < n.wait) return; if (!n.sure){ n.time = 0; return; }
  if (n.stare > n.wait + 2.6 || n.shots > (f.st.rate < .2 ? 5 : 1)){ n.time = 0; return; } const c = f.cd; fire(f, {pos:V3(m.x, y - .9, m.z), low:0, st:STATS.p}); if (f.cd > c) n.shots++;
}
function look(f, x, z, dt){ const y = Math.atan2(-x, -z), d = ((y - f.yaw + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; f.yaw += d * (1 - Math.exp(-9 * dt)); }
export function found(f){ if (f.prop) f.foundT = T + MERCY; spark(V3(f.pos.x, f.pos.y + f.h * .6, f.pos.z), 0xff5a4a); }
export const cough = (f, mine, ear) => { sfx.cough(mine ? null : ear); }, busted = () => duel && player && player.prop;
export const clampLook = (v, n = KINDS * 2) => clamp(Number.isInteger(v) ? v : 0, 0, n - 1);
