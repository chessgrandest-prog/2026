import * as THREE from 'three';
/* FPS Chess: pieces that break. A shape is cut once into a dozen chunks (every triangle goes to the nearest of a few points), and
   each chunk gets an inside and edges, so it looks like a thick shard and not like paper. The chunks are remembered with the shape. */
const DEPTH = .34;   // how thick a shard is: this part of the way to the middle of the piece
export function chunks(geo, n = 14){
  const kept = n === 14 ? 'chunks' : 'chunks' + n; if (geo.userData[kept]) return geo.userData[kept];
  const P = geo.attributes.position, C = geo.attributes.color, I = geo.index, tris = (I ? I.count : P.count) / 3, at = i => I ? I.getX(i) : i;
  const mid = new Float32Array(tris * 3); for (let t = 0; t < tris; t++) for (let k = 0; k < 3; k++){ const v = at(t * 3 + k); mid[t * 3] += P.getX(v) / 3; mid[t * 3 + 1] += P.getY(v) / 3; mid[t * 3 + 2] += P.getZ(v) / 3; }
  let s = 7; const rnd = () => { s = s * 16807 % 2147483647; return s / 2147483647; }, seeds = [];   // the same cracks every time
  for (let i = 0; i < n; i++){ let best = 0, far = -1; for (let q = 0; q < 24; q++){ const t = Math.floor(rnd() * tris) * 3; let d = 9; for (const o of seeds) d = Math.min(d, Math.hypot(mid[t] - o[0], mid[t + 1] - o[1], mid[t + 2] - o[2])); if (d > far){ far = d; best = t; } } seeds.push([mid[best], mid[best + 1], mid[best + 2]]); }
  const lists = seeds.map(() => []); for (let t = 0; t < tris; t++){ let b = 0, bd = 1e9; seeds.forEach((o, i) => { const d = (mid[t * 3] - o[0]) ** 2 + (mid[t * 3 + 1] - o[1]) ** 2 + (mid[t * 3 + 2] - o[2]) ** 2; if (d < bd){ bd = d; b = i; } }); lists[b].push(t); }
  const key = v => Math.round(P.getX(v) * 2e3) + ',' + Math.round(P.getY(v) * 2e3) + ',' + Math.round(P.getZ(v) * 2e3), out = [];
  for (const list of lists){
    if (!list.length) continue; const pos = [], col = [], edge = new Map(), c = [0, 0, 0];
    const outer = v => [P.getX(v), P.getY(v), P.getZ(v)], inner = v => [P.getX(v) * (1 - DEPTH), P.getY(v), P.getZ(v) * (1 - DEPTH)], shade = v => C ? C.getX(v) : 1;
    const tri = (a, b, d, sa, sb, sd) => { pos.push(...a, ...b, ...d); for (const q of [sa, sb, sd]) col.push(q, q, q); };
    for (const t of list){
      const v = [at(t * 3), at(t * 3 + 1), at(t * 3 + 2)]; tri(...v.map(outer), ...v.map(shade)); tri(inner(v[2]), inner(v[1]), inner(v[0]), .5, .5, .5);
      for (let k = 0; k < 3; k++){ const a = v[k], b = v[(k + 1) % 3], ka = key(a), kb = key(b); if (ka === kb) continue; if (edge.has(kb + '|' + ka)) edge.delete(kb + '|' + ka); else edge.set(ka + '|' + kb, [a, b]); }
    }
    for (const [a, b] of edge.values()){ tri(outer(b), outer(a), inner(a), .6, .6, .5); tri(outer(b), inner(a), inner(b), .6, .5, .5); }   // the broken edges
    for (let i = 0; i < pos.length; i++) c[i % 3] += pos[i] / (pos.length / 3); for (let i = 0; i < pos.length; i++) pos[i] -= c[i % 3];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); g.userData.keep = true;
    out.push({g, c:new THREE.Vector3(...c), r:Math.min(.16, g.boundingSphere.radius * .4)});
  }
  return geo.userData[kept] = out;
}
/* Everything loose: shards, and the shells a gun throws out. They fall, bounce a little, lie still and shrink away */
export function makeDebris(){
  const list = [];
  const drop = i => { list[i].m.removeFromParent(); list.splice(i, 1); };
  return {
    get size(){ return list.length; },
    add(m, v, spin, ttl, r){ if (list.length > 72) drop(0); list.push({m, v, spin, ttl, r, k:m.scale.x}); },
    clear(){ while (list.length) drop(list.length - 1); },
    step(dt, floor, half = 12){   // half: half the width of the arena. floor(): something hit the ground
      const e = half - .2; for (let i = list.length - 1; i >= 0; i--){
        const q = list[i], p = q.m.position; q.ttl -= dt; if (q.ttl <= 0){ drop(i); continue; }
        q.v.y -= 15 * dt; p.addScaledVector(q.v, dt); q.m.rotation.x += q.spin.x * dt; q.m.rotation.y += q.spin.y * dt; q.m.rotation.z += q.spin.z * dt;
        if (p.y < q.r){ p.y = q.r; if (q.v.y < -1.2){ if (floor && !q.rang){ q.rang = true; floor(q); } q.v.y *= -.36; } else q.v.y = 0; q.v.x *= .62; q.v.z *= .62; q.spin.multiplyScalar(.55); }
        if (Math.abs(p.x) > e){ p.x = Math.sign(p.x) * e; q.v.x *= -.4; } if (Math.abs(p.z) > e){ p.z = Math.sign(p.z) * e; q.v.z *= -.4; }
        if (q.ttl < .35) q.m.scale.setScalar(Math.max(.001, q.k * q.ttl / .35));
      }
    }
  };
}
