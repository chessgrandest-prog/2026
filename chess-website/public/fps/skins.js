import * as THREE from 'three';
import { DUEL_H, MAT, PGEO, PH, cfg, duel } from './game.js';
import { bitMat, paintById, skinMat } from './paint.js';
import { bodyOf, rigOf } from './rigs.js';
import { room } from './ffa.js';
/* Blunderground: paint on the pieces themselves. A piece has three parts, base, body and head, and each can have a paint of its own.
   The shapes come without a place for a picture, so skinShape() cuts every piece at two heights and works out where the picture goes: around a
   piece that is round, from the nearest side on the knight. Worked out once for every shape, and only for pieces that somebody painted.

   Who may look like what: in a match with sides the base and the body keep the color of the team, and in every other match for more than two the base keeps
   the color of the player, so nobody loses track of who is who. Pawns and zombies of the game itself are never painted. "Other people's painted pieces" in the Locker
   (cfg.skins) turns the rest off. f.skin: three paints for a bot, which has no look of its own. Nothing at the top level here may use game.js. */
export const BODY = ['Base', 'Body', 'Head'];
const CUTS = {p:[.24, .6], n:[.24, .62], b:[.2, .6], r:[.24, .66], q:[.18, .68], k:[.17, .66]};   // where the base ends and the head begins, from 0 to 1
const kept = new WeakMap();
export function skinShape(t){   // {g: the shape in three groups, flat: the picture comes from the nearest side}
  const src = PGEO[t]; if (!src) return null; if (kept.has(src)) return kept.get(src); const P = src.attributes.position, N = src.attributes.normal, C = src.attributes.color, I = src.index, H = PH[t], S = DUEL_H[t] / H, flat = t === 'n', at = CUTS[t].map(v => v * H), out = [[], [], []];
  const cut = (poly, y, up) => { const r = []; for (let i = 0; i < poly.length; i++){ const a = poly[i], b = poly[(i + 1) % poly.length], ia = up ? a[1] >= y : a[1] <= y, ib = up ? b[1] >= y : b[1] <= y; if (ia) r.push(a); if (ia !== ib){ const k = (y - a[1]) / (b[1] - a[1]); r.push(a.map((v, j) => v + (b[j] - v) * k)); } } return r; };   // what is left of it above or below y
  for (let i = 0, n = I ? I.count : P.count; i + 2 < n; i += 3){
    const tri = [0, 1, 2].map(j => { const k = I ? I.getX(i + j) : i + j; return [P.getX(k), P.getY(k), P.getZ(k), N.getX(k), N.getY(k), N.getZ(k), ...(C ? [C.getX(k), C.getY(k), C.getZ(k)] : [1, 1, 1])]; }), ys = tri.map(v => v[1]), lo = Math.min(...ys), hi = Math.max(...ys);
    [0, 1, 2].forEach(p => { const a = p ? at[p - 1] : -9, b = p < 2 ? at[p] : 99; if (hi < a || lo >= b || (hi === a && lo < a)) return; let q = tri; if (lo < a) q = cut(q, a, true); if (hi > b) q = cut(q, b, false); for (let j = 1; j + 1 < q.length; j++) out[p].push(q[0], q[j], q[j + 1]); });
  }
  const all = out.flat(), pos = [], nor = [], col = [], uv = [], uv1 = [], g = new THREE.BufferGeometry(), far = all.reduce((m, v) => Math.max(m, Math.hypot(v[0], v[2])), 0), A = new THREE.Vector3(), B = new THREE.Vector3();
  let from = 0; out.forEach((l, p) => { g.addGroup(from, l.length, p); from += l.length; });
  for (let i = 0; i < all.length; i += 3){
    const v = all.slice(i, i + 3); let ang = v.map(q => Math.hypot(q[0], q[2]) < far * .02 ? null : Math.atan2(q[0], q[2]) / (Math.PI * 2) + .5); const some = ang.filter(a => a !== null); if (some.length && Math.max(...some) - Math.min(...some) > .5) ang = ang.map(a => a !== null && a < .5 ? a + 1 : a); const set = ang.filter(a => a !== null), mid = set.length ? set.reduce((a, b) => a + b, 0) / set.length : 0; ang = ang.map(a => a ?? mid);
    A.set(v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]); B.set(v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]); A.cross(B); const x = Math.abs(A.x), y = Math.abs(A.y), z = Math.abs(A.z);
    v.forEach((q, j) => { pos.push(q[0], q[1], q[2]); nor.push(q[3], q[4], q[5]); col.push(q[6], q[7], q[8]); const r = Math.hypot(q[0], q[2]);
      if (flat){ const [a, b] = x >= y && x >= z ? [A.x > 0 ? -q[2] : q[2], q[1]] : y >= z ? [q[0], -q[2]] : [A.z > 0 ? q[0] : -q[0], q[1]]; uv.push(a * S, b * S); } else uv.push(ang[j], (q[1] - r * .7) * S);   // - r: the flat rings of a piece get a picture too, instead of a smear
      uv1.push(flat ? q[2] / far / 2 + .5 : 1 - Math.abs(2 * (ang[j] % 1) - 1), q[1] / H); });
  }
  for (const [k, l, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2], ['uv1', uv1, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(l, n)); g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.keep = true;
  const r = {g, flat}; kept.set(src, r); return r;
}
/* which three paints f wears right now, or null. The parts that have to keep their own color come back as 'factory' */
export function skinOf(f){
  if (!f || !PGEO[f.t] || f.sort || f.st && f.st.reach) return null; const rig = rigOf(f), own = !!rig && rig.own, p = rig ? own || cfg.skins ? bodyOf(rig, f.t) : null : f.skin || null; if (!p) return null;
  const R = duel && duel.mode && room(), K = R && R.M && R.M.K, r = [0, 1, 2].map(i => p[i] || 'factory'); if (K){ r[0] = 'factory'; if (K.teams || K.sides) r[1] = 'factory'; } return r.some(x => x !== 'factory') ? r : null;
}
export function wear(pc, t, ids, base){   // pc: what makePiece() made. ids: three paints, or null for none. base: its usual material
  const o = pc && pc.children[0]; if (!o || !o.isMesh || (!ids && !o.userData.skin)) return; const s = ids && skinShape(t);
  if (!s){ o.userData.skin = null; o.geometry = PGEO[t]; o.material = base; return; } o.userData.skin = ids; o.geometry = s.g; o.material = ids.map(id => id === 'factory' ? base : skinMat(id, s.flat));
}
export const plainOf = f => f.mat || MAT[f.ch === f.t ? 'b' : 'w'];
export const dressSkin = f => wear(f.body, f.t, skinOf(f), plainOf(f));
export function bitsOf(f){   // what its pieces are made of when it breaks: y, from 0 to 1, gives a material
  const s = skinOf(f), m = plainOf(f), c = CUTS[f.t]; return !s ? () => m : y => { const id = s[y < c[0] ? 0 : y < c[1] ? 1 : 2]; return id === 'factory' ? m : bitMat(id); };
}
export const someSkin = list => { const p = () => list[Math.floor(Math.random() * list.length)], a = p(), b = p(); return Math.random() < .5 ? [a, a, a] : [a, b, a]; };   // for a bot
export const paintName = id => paintById(id).name;
