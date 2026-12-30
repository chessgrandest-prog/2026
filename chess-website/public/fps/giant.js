import * as THREE from 'three';
import { T, V3, player, sfx, ear, spark, shook, useAbility, redraw } from './game.js';
import { STATS } from './arms.js';
import { ringAt } from './gadgets.js';
/* Blunderground, Giant queen: one player is huge (tm 1), everybody else (tm 0) has to bring them down. ffa.js runs the match and counts the points in s.q.
   The queen gets a point for everybody she captures. When she falls, whoever hurt her most gets FELL points and is the next queen, and the last hit is worth one.
   Her numbers are in here: how much health depends on how many are after her. Nothing at the top level here may use game.js. */
export const FELL = 3, HEAL = 40, STOMP = {r:6.5, dmg:42, wait:5}, SAFE_Q = 2;   // HEAL: what a capture gives her back. SAFE_Q: seconds nobody can hurt a new queen
export const health = n => 170 + 135 * Math.max(1, n);   // n: how many are after her
const kept = {};
export const giantArms = hp => kept[hp] = kept[hp] || {...STATS.q, fix:true, giant:true, gun:'Royal rifle', hp, sp:5.5, dmg:8, rate:.13, mag:50, rl:2.2, spr:.024, near:18, far:34, low:.7, want:7, ab:'stomp', cd:STOMP.wait, size:2.1};
let before = '';
export function firstQueen(seats){   // never the same one twice in a row if there is anybody else
  const l = seats.filter(s => s && s.name !== before), s = (l.length ? l : seats)[Math.floor(Math.random() * (l.length || seats.length))]; for (const q of seats) q.tm = q === s ? 1 : 0; before = s.name; return s;
}
export function hurtMost(s, seats){   // who gets the crown: [seat, how much of it in percent]. s: the queen, s.by: damage by seat
  const l = Object.entries(s.by || {}).filter(([i]) => seats[i] && !seats[i].fresh && !seats[i].away && seats[i].in && seats[i] !== s).sort((a, b) => b[1] - a[1]), all = l.reduce((n, x) => n + x[1], 0); return l.length ? [+l[0][0], Math.round(100 * l[0][1] / all)] : null;
}
export const stompDmg = d => d < STOMP.r ? Math.round(STOMP.dmg * (1 - .55 * d / STOMP.r)) : 0;
export function stomped(f){   // what everybody sees and hears of it
  for (let i = 0; i < 3; i++) ringAt(f.pos, STOMP.r * (1 - i * .24), 0xffd23d, .55 + i * .12, .08 + i * .1); sfx.stomp(f.isPlayer ? null : ear(f.pos)); for (let i = 0; i < 6; i++){ const a = i / 6 * 6.283; spark(V3(f.pos.x + Math.cos(a) * 1.6, .3, f.pos.z + Math.sin(a) * 1.6), 0xb9ae92); }
  if (player){ const d = player.pos.distanceTo(f.pos); if (d < 16) shook.v = Math.max(shook.v, 1 - d / 18); } if (f.mesh) f.stompT = T; redraw();
}
export function botStomp(f, foes){   // a queen that is a bot does it when somebody comes too close
  if (f.abT > 0) return; const n = foes.filter(q => q.pos.y < 1.6 && Math.hypot(q.pos.x - f.pos.x, q.pos.z - f.pos.z) < STOMP.r * .7).length; if (n && Math.random() < .05 * n) useAbility(f);
}
let tm = null;   // a crown on the queen, so nobody has to ask who it is
export function regalia(f){
  if (!f.mesh) return; tm = tm || {gold:new THREE.MeshStandardMaterial({color:0xffc93a, metalness:.75, roughness:.28, emissive:0x8a5a00, emissiveIntensity:.55, side:THREE.DoubleSide}), band:Object.assign(new THREE.CylinderGeometry(.24, .2, .1, 20, 1, true), {userData:{keep:true}}), tip:Object.assign(new THREE.ConeGeometry(.06, .17, 8), {userData:{keep:true}})};
  const g = new THREE.Group(), add = (geo, x, y, z) => { const m = new THREE.Mesh(geo, tm.gold); m.position.set(x, y, z); m.userData.keep = true; g.add(m); }; add(tm.band, 0, 0, 0); for (let i = 0; i < 8; i++){ const a = i / 8 * 6.283; add(tm.tip, Math.cos(a) * .225, .12, Math.sin(a) * .225); } g.position.y = f.h * .97; g.userData.keep = true; f.mesh.add(g);
}
