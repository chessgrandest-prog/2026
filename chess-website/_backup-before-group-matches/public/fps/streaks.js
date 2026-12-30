import * as THREE from 'three';
import { A, T, V3, clamp, player, sfx, ear, shook, redraw, PGEO, GEO, spark } from './game.js'; import { foeCol } from './colors.js';
/* FPS Chess: what a few kills in a row get you, and what it looks like. ffa.js counts the kills and works out the damage.
   SIGHT kills without dying: you see your enemies through the walls for a moment. SLAM kills: a giant hand, whenever you want it.
   After that it starts over. Kills by the hand don't count, or one hand would pay for the next. */
export const SIGHT = 3, SLAM = 5, SEE = 6;   // SEE: seconds
export const HAND = {warn:1.35, r:5, kill:2.8, dmg:170, edge:45};   // r: how far it hurts, kill: how close nothing survives, edge: damage at r
export const gift = n => n % SLAM === SIGHT ? 's' : n > 0 && n % SLAM === 0 ? 'h' : '';   // for the n-th kill in a row
export const handHurts = d => d > HAND.r ? 0 : d <= HAND.kill ? HAND.dmg : Math.round(HAND.edge + (HAND.dmg - HAND.edge) * .5 * (1 - (d - HAND.kill) / (HAND.r - HAND.kill)));

let ghostM = null;
export function xray(list, on){   // enemies, through everything. Costs one more drawing each, and only while it lasts
  for (const f of list) if (f.mesh){
    if (on) (ghostM = ghostM || new THREE.MeshBasicMaterial({transparent:true, opacity:.5, depthTest:false, depthWrite:false, fog:false})).color.set(foeCol());
    if (on && !f.ghost){ ghostM = ghostM || new THREE.MeshBasicMaterial({color:0xff4b3a, transparent:true, opacity:.5, depthTest:false, depthWrite:false, fog:false}); f.ghost = new THREE.Mesh(PGEO[f.t] || GEO[f.t], ghostM); f.ghost.scale.copy(f.body.scale); f.ghost.renderOrder = 7; f.mesh.add(f.ghost); }
    if (f.ghost) f.ghost.visible = on;
  }
}

/* ---------- the hand ---------- */
let made = null, shadeM = null, ringM = null;
export function handMesh(){   // a left hand, flat, palm down. Joined into two shapes: skin and sleeve
  if (made) return made; made = new THREE.Group(); const skin = new THREE.MeshLambertMaterial({color:0xe9b48c}), nail = new THREE.MeshLambertMaterial({color:0xf6dccb}), cloth = new THREE.MeshLambertMaterial({color:0x23365c}), cuff = new THREE.MeshLambertMaterial({color:0xf2f0e8});
  const put = (geo, m, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.scale.set(sx, sy, sz); made.add(o); return o; }, blob = new THREE.SphereGeometry(1, 18, 12);
  put(blob, skin, 0, .75, .3, 0, 2, .72, 2.2); for (const [x, z, l, a] of [[-1.5, -2.5, 1.35, .13], [-.52, -2.95, 1.6, .03], [.5, -2.85, 1.5, -.05], [1.42, -2.3, 1.15, -.17]]){ const c = put(new THREE.CapsuleGeometry(.45, l * 1.7, 6, 12), skin, x, .55, z); c.rotation.set(Math.PI / 2, 0, a, 'YXZ'); c.rotation.set(-Math.PI / 2, a, 0, 'YXZ'); put(blob, nail, x - Math.sin(a) * (l + .15), .92, z - Math.cos(a) * (l + .1), a, .26, .08, .34); }
  const th = put(new THREE.CapsuleGeometry(.52, 1.5, 6, 12), skin, 2.25, .6, -.1); th.rotation.set(-Math.PI / 2, -.75, 0, 'YXZ'); const arm = put(new THREE.CylinderGeometry(1.05, 1.3, 3, 18), skin, 0, 1.6, 3.4); arm.rotation.x = .95; const cu = put(new THREE.CylinderGeometry(1.5, 1.55, .7, 20), cuff, 0, 2.6, 4.9); cu.rotation.x = .95; const sl = put(new THREE.CylinderGeometry(1.65, 2.4, 14, 20), cloth, 0, 6.9, 10.9); sl.rotation.x = .95;
  made.traverse(o => { if (o.geometry) o.geometry.userData.keep = true; }); return made;
}
export function dropHand(m){   // m: {x, z, own: it is on your side, hit(): when it lands}
  const g = handMesh().clone(), at = V3(m.x, 0, m.z); shadeM = shadeM || new THREE.MeshBasicMaterial({color:0, transparent:true, opacity:.42, depthWrite:false}); ringM = ringM || [0xff4b3a, 0x58d6ff].map(color => new THREE.MeshBasicMaterial({color, transparent:true, opacity:.9, depthWrite:false, side:THREE.DoubleSide}));
  const shade = new THREE.Mesh(new THREE.CircleGeometry(HAND.r, 40), shadeM), ring = new THREE.Mesh(new THREE.RingGeometry(HAND.r - .22, HAND.r, 56), ringM[m.own ? 1 : 0]); for (const [o, y] of [[shade, .05], [ring, .07]]){ o.rotation.x = -Math.PI / 2; o.position.set(m.x, y, m.z); A.sc.add(o); }
  g.visible = false; g.position.copy(at); g.rotation.y = m.x > 0 === m.z > 0 ? .5 : -.5; if (m.z < 0) g.rotation.y += Math.PI; A.sc.add(g); (A.hands = A.hands || []).push({...m, g, shade, ring, t:-HAND.warn, down:false}); sfx.falling(ear(at)); redraw();
}
export function stepHands(dt){
  if (!A || !A.hands) return; for (let i = A.hands.length - 1; i >= 0; i--){
    const h = A.hands[i], k = clamp(1 + h.t / HAND.warn, 0, 1); h.t += dt; h.shade.scale.setScalar(.25 + k * .75); h.ring.visible = h.t < 0 && Math.sin(h.t * 26) > -.5; h.g.visible = h.t > -.28; h.g.position.y = h.t < 0 ? (-h.t / .28) ** 1.4 * 30 : h.t < .85 ? Math.abs(Math.sin(h.t * 11)) * Math.exp(-h.t * 9) * .7 : ((h.t - .85) * 1.7) ** 2 * 26;
    if (h.t >= 0 && !h.down){ h.down = true; const p = V3(h.x, 0, h.z), e = ear(p); sfx.slam(e); shook.v = Math.max(shook.v, clamp(1.5 - e.d / 20, .25, 1)); for (let n = 0; n < 12; n++){ const a = n / 12 * 6.283; spark(V3(h.x + Math.cos(a) * 3.4, .3, h.z + Math.sin(a) * 3.4), n % 2 ? 0xcabfa4 : 0x8a8172); } if (h.hit) h.hit(); }
    if (h.t > 1.7){ A.sc.remove(h.g, h.shade, h.ring); h.shade.geometry.dispose(); h.ring.geometry.dispose(); A.hands.splice(i, 1); } redraw();
  }
}
export const underHand = p => (A.hands || []).find(h => h.t < 0 && !h.own && Math.hypot(p.x - h.x, p.z - h.z) < HAND.r + .4);   // is one coming down here?
