import * as THREE from 'three';
import { A, T, player } from './game.js';
/* Blunderground: whoever is ahead wears a crown that everybody can see, and taking them down is worth two kills. ffa.js counts, this file only draws it.
   The crown hides behind walls like the piece itself, so it never tells where somebody is. */
export const BOUNTY = 2, FROM = 3;   // BOUNTY: what the leader is worth. FROM: with fewer kills than this nobody is a leader yet
export function leader(seats){   // the seat that is ahead of everybody else, or -1
  let b = -1, top = FROM - 1, twice = false; seats.forEach((s, i) => { if (!s || s.fresh) return; if (s.k > top){ top = s.k; b = i; twice = false; } else if (s.k === top) twice = true; }); return twice ? -1 : b;
}
let g = null, on = null;
function build(){
  g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({color:0xffc93a, metalness:.75, roughness:.28, emissive:0x8a5a00, emissiveIntensity:.55, side:THREE.DoubleSide}), red = new THREE.MeshStandardMaterial({color:0xd8344a, roughness:.3, emissive:0x5a0010});
  const add = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); g.add(o); return o; }; add(new THREE.CylinderGeometry(.19, .17, .1, 20, 1, true), m, 0, .05, 0);
  for (let i = 0; i < 6; i++){ const w = i / 6 * Math.PI * 2, x = Math.cos(w) * .185, z = Math.sin(w) * .185; add(new THREE.ConeGeometry(.055, .15, 8), m, x, .16, z); add(new THREE.SphereGeometry(.024, 8, 6), i % 2 ? m : red, x, .245, z); }
  g.traverse(o => { o.userData.keep = true; if (o.geometry) o.geometry.userData.keep = true; });
}
export function crownOn(f){   // f: who wears it, or null. Every frame
  const to = f && f !== player && f.mesh && !f.dead && f.hp > 0 ? f : null; if (to !== on || (to && g && g.parent !== to.mesh)){ if (g && g.parent) g.parent.remove(g); if (on && on.tag) on.tag.center.set(.5, .5); on = to; if (to){ if (!g) build(); to.mesh.add(g); } }
  if (on && A){ if (on.tag) on.tag.center.set(.5, -.45);   // the name makes room
    g.position.y = on.h * (1 - (on.low || 0) * .3) + .02 + Math.sin(T * 2.4) * .015; g.rotation.y = T * .9; }
}
export const crownOff = () => { if (g && g.parent) g.parent.remove(g); on = null; };
