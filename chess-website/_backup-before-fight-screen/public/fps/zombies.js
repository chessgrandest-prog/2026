import * as THREE from 'three';
import { BOTS, sfx, ear, announcer } from './game.js';
/* FPS Chess, Infection: a zombie pawn or two, and everyone they get joins them. ffa.js runs the match, the numbers of a zombie are in arms.js (ZOMBIE).
   In here: tm 0 is still standing, tm 1 is a zombie. The host decides who starts, who is bitten and when it is over. */
export const TWO = 6, WAKE = 6, SLEEP = 20, SMELL = 60;   // TWO: from this many players on there are two at the start. WAKE: seconds before they get up. SLEEP: whoever hasn't pressed Fight by then is one of them. SMELL: seconds before the end when they see everybody
export const GREEN = '#8fc25a', ALIVE = '#6fb7f0';
let before = [];
export function firstZombies(seats){   // turns one or two seats into zombies, and never the same ones twice in a row if there is anybody else
  const l = seats.filter(s => s); for (const s of l) s.tm = 0; const n = l.length >= TWO ? 2 : 1, order = l.map(s => [s, Math.random() + (before.includes(s.name) ? 1 : 0)]).sort((a, b) => a[1] - b[1]).slice(0, n).map(x => x[0]);
  for (const s of order) s.tm = 1; before = order.map(s => s.name); return order;
}
export const side = (seats, t) => seats.filter(s => s && !s.fresh && s.tm === t);
export const smells = (seats, left) => left <= SMELL || side(seats, 0).length <= 2;   // hiding doesn't last forever
export const biter = lv => ({...BOTS[lv], spr:.02, see:.12, rate:1, strafe:lv === 'easy' ? .2 : .45});   // how well a bot bites
let armG = null, armM = null;
export function zombieArms(f){   // two arms, straight ahead, as is traditional
  armG = armG || Object.assign(new THREE.CapsuleGeometry(.07, .5, 4, 8), {userData:{keep:true}}); armM = armM || new THREE.MeshStandardMaterial({color:GREEN, roughness:.7});
  for (const s of [-1, 1]){ const a = new THREE.Mesh(armG, armM); a.position.set(s * .2, f.h * .6, -.42); a.rotation.x = -Math.PI / 2 + .12 * s; f.mesh.add(a); }
}
export const groan = f => sfx.groan(f && !f.isPlayer ? ear(f.pos) : null);
export const lastOne = () => announcer.speak('Last one standing', {soon:true});
export const clock = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
