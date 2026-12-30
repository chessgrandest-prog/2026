import * as THREE from 'three';
import { A, T, redraw } from './game.js';
/* Blunderground: signs on the floor that say what is about to happen there, and things that fly to them. Only pictures, nothing here hurts anybody.
   ring(x, z, radius, seconds)   lane(from, to, width, seconds)   lob(from, to, seconds): a grenade, or a crown from the ceiling   flashLine(from, to): a beam
   They belong to the arena (A.marks) and go with it. Nothing at the top level here may use game.js. */
const M = {}, mat = (c, o) => M[c + ':' + o] || (M[c + ':' + o] = new THREE.MeshBasicMaterial({color:c, transparent:true, opacity:o, depthWrite:false, side:THREE.DoubleSide, fog:false})), keep = g => { g.userData.keep = true; return g; };
let G = null; const geo = () => G || (G = {edge:keep(new THREE.RingGeometry(.93, 1, 48)), full:keep(new THREE.CircleGeometry(1, 40)), flat:keep(new THREE.PlaneGeometry(1, 1)), ball:keep(new THREE.SphereGeometry(.17, 10, 8)), crown:keep(new THREE.CylinderGeometry(.42, .34, .34, 9, 1, true)), beam:keep(new THREE.BoxGeometry(1, 1, 1))});
const all = () => A.marks = A.marks || [], RED = 0xff4b3a;
const put = (o, x, y, z) => { o.position.set(x, y, z); o.renderOrder = 3; A.sc.add(o); return o; }, flat = (g, m, x, z, y) => { const o = put(new THREE.Mesh(g, m), x, y, z); o.rotation.x = -Math.PI / 2; return o; };
const add = (l, s, step) => { const q = all(); q.push({l, end:T + s, at:T, s, step}); while (q.length > 60) drop(q.shift()); redraw(); }, drop = q => { for (const o of q.l) A.sc.remove(o); };
export function ring(x, z, r, s, c = RED){ const g = geo(), a = flat(g.edge, mat(c, .9), x, z, .05), b = flat(g.full, mat(c, .3), x, z, .04); a.scale.setScalar(r); b.scale.setScalar(.01); add([a, b], s, k => b.scale.setScalar(Math.max(.01, r * k))); }   // it fills up, and full means now
export function lane(x, z, u, v, w, s, c = RED){
  const g = geo(), l = Math.hypot(u - x, v - z) || .1, a = Math.atan2(u - x, v - z), back = flat(g.flat, mat(c, .22), (x + u) / 2, (z + v) / 2, .04), go = flat(g.flat, mat(c, .4), x, z, .05); for (const o of [back, go]) o.rotation.z = a; back.scale.set(w * 2, l, 1); go.scale.set(.01, l, 1); go.position.copy(back.position).setY(.05); add([back, go], s, k => { go.scale.x = Math.max(.01, w * 2 * k); });
}
export function lob(x, z, u, v, s, crown){ const g = geo(), o = put(new THREE.Mesh(crown ? g.crown : g.ball, crown ? mat(0xffc83a, 1) : mat(0x2c3a22, 1)), x, 1.2, z); add([o], s, k => { o.position.set(x + (u - x) * k, crown ? 9 - 8.7 * k * k : 1.2 * (1 - k) + Math.sin(k * Math.PI) * 4, z + (v - z) * k); o.rotation.set(crown ? 0 : k * 11, k * 9, 0); }); }
export function flashLine(x, z, u, v, c = RED){ const o = put(new THREE.Mesh(geo().beam, mat(c, .75)), (x + u) / 2, .9, (z + v) / 2), l = Math.hypot(u - x, v - z); o.rotation.y = Math.atan2(u - x, v - z); o.scale.set(.5, 1.6, l); add([o], .24, k => o.scale.set(.5 * (1 - k), 1.6 * (1 - k * .6), l)); }
export function stepMarks(){ if (!A || !A.marks || !A.marks.length) return; for (let i = A.marks.length - 1; i >= 0; i--){ const q = A.marks[i]; if (T >= q.end){ drop(q); A.marks.splice(i, 1); } else q.step(Math.min(1, (T - q.at) / q.s)); } redraw(); }
export const clearMarks = () => { if (A && A.marks){ A.marks.forEach(drop); A.marks = []; } };
