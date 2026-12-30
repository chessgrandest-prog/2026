import * as THREE from 'three';
import { BOTS, sfx, ear, announcer } from './game.js'; import { zomCol } from './colors.js'; import { JOBS } from './arms.js'; import { ringAt } from './gadgets.js';
/* FPS Chess, Infection: a zombie pawn or two, and everyone they get joins them. ffa.js runs the match, the numbers of a zombie are in arms.js (ZOMBIE).
   In here: tm 0 is still standing, tm 1 is a zombie. The host decides who starts, who is bitten and when it is over. */
export const TWO = 6, WAKE = 6, SLEEP = 20, SMELL = 60;   // TWO: from this many players on there are two at the start. WAKE: seconds before they get up. SLEEP: whoever hasn't pressed Fight by then is one of them. SMELL: seconds before the end when they see everybody
let before = [];
export function firstZombies(seats){   // turns one or two seats into zombies, and never the same ones twice in a row if there is anybody else
  const l = seats.filter(s => s); for (const s of l) s.tm = 0; const n = l.length >= TWO ? 2 : 1, order = l.map(s => [s, Math.random() + (before.includes(s.name) ? 1 : 0)]).sort((a, b) => a[1] - b[1]).slice(0, n).map(x => x[0]);
  for (const s of order) s.tm = 1; before = order.map(s => s.name); return order;
}
export const side = (seats, t) => seats.filter(s => s && !s.fresh && s.tm === t);
export const smells = (seats, left) => left <= SMELL || side(seats, 0).length <= 2;   // hiding doesn't last forever
export const biter = lv => ({...BOTS[lv], spr:.02, see:.12, rate:1, strafe:lv === 'easy' ? .2 : .45});   // how well a bot bites
let armG = null, armM = null, faceG = null, faceM = null;
export function zombieArms(f){   // two arms, straight ahead, as is traditional
  armG = armG || Object.assign(new THREE.CapsuleGeometry(.07, .5, 4, 8), {userData:{keep:true}}); armM = armM || new THREE.MeshStandardMaterial({roughness:.7}); armM.color.set(zomCol());
  for (const s of [-1, 1]){ const a = new THREE.Mesh(armG, armM); a.position.set(s * .2, f.h * .6, -.42); a.rotation.x = -Math.PI / 2 + .12 * s; f.mesh.add(a); if (f.st.size > 1.2) a.scale.set(1.5, 1, 1.5); }
  faceG = faceG || Object.assign(new THREE.SphereGeometry(1, 12, 10), {userData:{keep:true}}); faceM = faceM || new THREE.MeshBasicMaterial({color:0x16210c}); const y = f.h * .8, put = (x, dy, z, a, b, c, r = 0) => { const m = new THREE.Mesh(faceG, faceM); m.position.set(x, y + dy, z); m.scale.set(a, b, c); m.rotation.z = r; f.mesh.add(m); };
  if (f.st.ab === 'scream'){ put(0, -.045, -.185, .06, .095, .05); for (const s of [-1, 1]) put(s * .08, .085, -.17, .026, .034, .03); }   // a mouth that never closes
  else if (f.st.size > 1.2) for (const s of [-1, 1]){ put(s * .08, .04, -.185, .024, .024, .03); put(s * .085, .095, -.17, .07, .016, .04, s * .45); }   // not in the mood
}
export const groan = f => sfx.groan(f && !f.isPlayer ? ear(f.pos) : null);
export const lastOne = () => announcer.speak('Last one standing', {soon:true});
export const clock = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------- jobs: the walker everybody knows, a runner, a brute and a screamer. Numbers in arms.js (JOBS), the keys and the scream itself in ffa.js ---------- */
export const SCREAM = {r:18, s:4};   // r: how far it reaches, s: seconds the zombies see everybody who was near
export const anyJob = () => { const v = Math.random(); return v < .4 ? 0 : v < .65 ? 1 : v < .83 ? 2 : 3; };   // for bots
export const jobText = j => 'You are a ' + JOBS[j || 0].name.toLowerCase() + '. Press 1 to 4 for another kind.';
export function grow(f){   // its size: what you see of it, and what bullets hit
  const k = f.st.size || 1; if (k === 1) return; f.size = k; f.balls = [[f.h * .8 * k, .3 * k, true], [f.h * .45 * k, .55 * k, false]]; if (f.mesh) f.mesh.scale.setScalar(k);
}
export function shriek(f, mine){ sfx.scream(mine ? null : ear(f.pos)); for (let i = 0; i < 3; i++) ringAt(f.pos, SCREAM.r * (1 - i * .22), zomCol(), .9 + i * .35, .5 + i * .5); }
