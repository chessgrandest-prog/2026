import * as THREE from 'three';
import { $, V3, clamp, A, T, player, bot, duel, net, cfg, cam, sfx, redraw, keyName, lsRead, lsWrite } from './game.js';
import { room, all } from './ffa.js';
import { muted } from './chat.js'; import { stickered, watch } from './rigs.js';
import { toast } from './record.js';
/* FPS Chess sprays: a sticker on the nearest wall or floor. Picked in the Locker (locker.js), kept in this browser as a small picture.

   Everybody in the match sees them, also the ones players made themselves. So whatever comes from somebody else is not trusted:
   it has to be a real WebP or PNG of at most BYTES and SIDE, it is drawn again on a canvas here before anything else uses it, one picture
   per person and match, EACH sprays per person, and not faster than one every WAIT seconds. Whoever doesn't want to see them turns them all off
   (cfg.sprays), or hides one person (the pause menu). Muting somebody in the chat hides their sprays too, and all of this goes for the stickers on their guns (rigs.js). They are never told.

   Two messages: spi: the picture, once, right before the first spray   spr: where: p a point, n the direction the wall faces, y where the player was looking.
   In a group match the host checks them and passes them on with the seat (i), and keeps them for whoever comes in later.
   Everybody cuts the sticker to fit their own copy of the arena, so one that isn't on a wall can't be seen at all. */
export const SIDE = 256, BYTES = 40000, EACH = 3, WAIT = 3, MINE = 'chessfile.fpsspray', NOPE = 'chessfile.fpsnospray';
const REACH = 3.8, BIG = 1.35, PX = 192;

/* ---------- pictures ---------- */
export const logo = (n = PX) => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = n; x.scale(n / 100, n / 100); x.fillStyle = '#0b1424'; x.strokeStyle = '#ff6b6b'; x.lineWidth = 5; x.beginPath(); x.roundRect(5, 5, 90, 90, 18); x.fill(); x.stroke(); x.fillStyle = '#ff6b6b'; x.font = '800 62px Bahnschrift,"Segoe UI",system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('??', 50, 54); return c; };
export function fit(src, w, h){   // any picture onto our square, small enough to send. Returns a data: address, or '' if it won't get small enough
  for (const n of [PX, 144, 96]){
    const c = document.createElement('canvas'), k = Math.min(n / w, n / h); c.width = c.height = n; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, (n - w * k) / 2, (n - h * k) / 2, w * k, h * k);
    for (const q of [.9, .75, .55]){ const u = c.toDataURL('image/webp', q); if (u.length * .75 < BYTES * .8) return u; if (!u.startsWith('data:image/webp')) break; }
  }
  return '';
}
export const bytesOf = u => { const s = atob(u.slice(u.indexOf(',') + 1)), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
export const mine = () => { const o = lsRead(MINE, null); return o && typeof o.u === 'string' && /^data:image\/(webp|png);base64,[\w+/=]+$/.test(o.u) && o.u.length < BYTES * 1.4 ? o : null; };
export function sizeOf(b){   // [width, height, type] of a WebP or PNG that stands still, read from its first bytes. Null for anything else
  if (!(b instanceof Uint8Array) || b.length < 30 || b.length > BYTES) return null; const at = (o, t) => [...t].every((c, i) => b[o + i] === c.charCodeAt(0)), v = new DataView(b.buffer, b.byteOffset, b.length);
  if (at(1, 'PNG\r\n\x1a\n') && b[0] === 0x89 && at(12, 'IHDR')) return [v.getUint32(16), v.getUint32(20), 'image/png'];
  if (!at(0, 'RIFF') || !at(8, 'WEBP')) return null; const t = 'image/webp';
  if (at(12, 'VP8X')) return b[20] & 2 ? null : [(b[24] | b[25] << 8 | b[26] << 16) + 1, (b[27] | b[28] << 8 | b[29] << 16) + 1, t];
  if (at(12, 'VP8L')) return [(b[21] | (b[22] & 63) << 8) + 1, (b[22] >> 6 | b[23] << 2 | (b[24] & 15) << 10) + 1, t]; if (at(12, 'VP8 ')) return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff, t]; return null;
}
export const raw = b => b instanceof Uint8Array ? b : b instanceof ArrayBuffer ? new Uint8Array(b) : ArrayBuffer.isView(b) ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength) : null;
export async function read(b){   // somebody's picture as a texture, or null
  const s = sizeOf(b); if (!s || !(s[0] > 0 && s[1] > 0 && s[0] <= SIDE && s[1] <= SIDE)) return null;
  try { const im = await createImageBitmap(new Blob([b], {type:s[2]})); if (im.width > SIDE || im.height > SIDE) return null; const c = document.createElement('canvas'), k = PX / Math.max(im.width, im.height), w = im.width * k, h = im.height * k; c.width = c.height = PX; c.getContext('2d').drawImage(im, (PX - w) / 2, (PX - h) / 2, w, h); im.close(); return paper(c); } catch (e){ return null; }
}
function paper(c){ const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshLambertMaterial({map:t, emissive:0xffffff, emissiveMap:t, emissiveIntensity:.3, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-4, polygonOffsetUnits:-4}); }

/* ---------- on the wall ---------- */
let S = null;   // the arena we are in, its solid things, and what every seat has sprayed
export function noteWalls(a){   // the arena as it was built, before anybody runs around in it
  stopSprays(); const l = []; a.sc.updateMatrixWorld(true); a.sc.traverse(o => { if (!o.isMesh || !o.visible || !o.geometry || !o.geometry.attributes.position) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (m.isShaderMaterial || m.isMeshBasicMaterial || m.blending === THREE.AdditiveBlending || m.side === THREE.BackSide || (m.transparent && m.opacity < .5)) return; l.push(o); });
  S = {a, l, by:{}, t:-99, sent:false};
}
export function stopSprays(){ if (!S) return; for (const i in S.by) dropSprays(+i); S = null; list(); }
const seat = i => S.by[i] || (S.by[i] = {pic:null, bytes:null, put:[], at:-99, seen:[]});
export function dropSprays(i){ const s = S && S.by[i]; if (!s) return; delete S.by[i]; for (const m of s.put){ S.a.sc.remove(m); m.geometry.dispose(); } if (s.pic) s.pic.then(m => { if (m){ m.map.dispose(); m.dispose(); } }); redraw(); }   // somebody else sits there now
const ray = new THREE.Raycaster(), N = new THREE.Matrix4();
function find(){   // what the player looks at: [point, direction it faces]
  ray.set(cam.getWorldPosition(V3()), cam.getWorldDirection(V3())); ray.far = REACH; const h = ray.intersectObjects(S.l, false).find(q => q.face); if (!h) return null;
  if (A.boxes.some(b => b.exp && ray.ray.intersectBox(b.box, V3()) && ray.ray.origin.distanceTo(ray.ray.intersectBox(b.box, V3())) < h.distance)) return null;   // a wall somebody just put up. It's gone again in a moment
  const n = h.face.normal.clone(); if (h.object.isInstancedMesh){ h.object.getMatrixAt(h.instanceId, N); n.transformDirection(N); } n.transformDirection(h.object.matrixWorld); if (n.dot(ray.ray.direction) > 0) n.negate(); return [h.point, n];
}
function cut(p, n, yaw){   // the part of the arena under the sticker, as a mesh of its own. Null if there is nothing
  const up = Math.abs(n.y) > .7 ? V3(-Math.sin(yaw), 0, -Math.cos(yaw)) : V3(0, 1, 0), x = up.clone().cross(n).normalize(), y = n.clone().cross(x).normalize(), M = new THREE.Matrix4().makeBasis(x, y, n).setPosition(p), I = M.clone().invert(), h = BIG / 2, deep = .3, box = new THREE.Box3(V3(-h, -h, -deep), V3(h, h, deep)), w = box.clone().applyMatrix4(M), pos = [], uv = [], nor = [];
  const a = V3(), b = V3(), c = V3(), e = V3(), f = V3(), L = new THREE.Matrix4(), B = new THREE.Box3(), cutBy = (l, ax, s, lim) => { const o = []; for (let i = 0; i < l.length; i++){ const q = l[i], r = l[(i + 1) % l.length], dq = q[ax] * s - lim, dr = r[ax] * s - lim; if (dq <= 0) o.push(q); if (dq <= 0 !== dr <= 0) o.push(q.clone().lerp(r, dq / (dq - dr))); } return o; };
  const one = (g, mat) => {
    if (!g.boundingBox) g.computeBoundingBox(); if (!B.copy(g.boundingBox).applyMatrix4(mat).intersectsBox(w)) return; L.multiplyMatrices(I, mat); const P = g.attributes.position, ix = g.index, m = ix ? ix.count : P.count, flip = mat.determinant() < 0;
    for (let i = 0; i + 2 < m && pos.length < 60000; i += 3){
      const g3 = k => ix ? ix.getX(i + k) : i + k; a.fromBufferAttribute(P, g3(0)).applyMatrix4(L); b.fromBufferAttribute(P, g3(flip ? 2 : 1)).applyMatrix4(L); c.fromBufferAttribute(P, g3(flip ? 1 : 2)).applyMatrix4(L);
      if (Math.min(a.x, b.x, c.x) > h || Math.max(a.x, b.x, c.x) < -h || Math.min(a.y, b.y, c.y) > h || Math.max(a.y, b.y, c.y) < -h || Math.min(a.z, b.z, c.z) > deep || Math.max(a.z, b.z, c.z) < -deep) continue;
      e.subVectors(b, a).cross(f.subVectors(c, a)).normalize(); if (!(e.z > .45)) continue; let l = [a.clone(), b.clone(), c.clone()]; for (const [ax, lim] of [['x', h], ['y', h], ['z', deep]]) for (const s of [1, -1]) l = l.length ? cutBy(l, ax, s, lim) : l;
      const fn = e.clone().transformDirection(M); for (let k = 1; k + 1 < l.length; k++) for (const q of [l[0], l[k], l[k + 1]]){ uv.push(q.x / BIG + .5, q.y / BIG + .5); const v = q.clone(); v.z += .012; v.applyMatrix4(M); pos.push(v.x, v.y, v.z); nor.push(fn.x, fn.y, fn.z); }
    }
  };
  for (const o of S.l){ if (!o.isInstancedMesh){ one(o.geometry, o.matrixWorld); continue; } const T4 = new THREE.Matrix4(); for (let i = 0; i < o.count; i++){ o.getMatrixAt(i, T4); T4.premultiply(o.matrixWorld); one(o.geometry, T4); } }
  if (!pos.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
function put(i, m, quiet){   // seat i has sprayed. True when it can be seen
  const s = seat(i), a = S.a; if (!s.pic) s.pic = Promise.resolve(paper(logo()));   // nobody has to pick one
  return s.pic.then(mat => {
    if (!mat || !S || S.a !== a || S.by[i] !== s) return false; const g = cut(V3(...m.p), V3(...m.n), m.y); if (!g) return false; const q = new THREE.Mesh(g, mat); q.renderOrder = 2; q.userData.spray = m; q.visible = !hidden(i); S.a.sc.add(q); s.put.push(q);
    while (s.put.length > EACH){ const o = s.put.shift(); S.a.sc.remove(o); o.geometry.dispose(); } if (!quiet && q.visible) hiss(i === me() ? null : V3(...m.p)); redraw(); list(); return true;
  });
}
const hiss = p => { const d = p ? cam.position.distanceTo(p) : 0, v = .3 / (1 + d * .35); if (v < .02) return; for (let i = 0; i < 4; i++) sfx.raw.puff(.13, v * (i ? 1 : .6), 5200 + i * 300, 'bandpass', i * .09, 0, .8); };

/* ---------- who is who. Alone and in a duel you are seat 0, and the other one is seat 1 ---------- */
const crowd = () => { const r = room(); return r && r.M ? r : null; }, me = () => { const r = crowd(); return r ? r.me : 0; };
const nameOf = i => { const r = crowd(); return r ? r.seats[i] && !r.seats[i].bot ? r.seats[i].name : '' : i === 1 && net ? net.opp || 'Your opponent' : ''; };
const guest = n => /^(guest|your (opponent|friend))\b/i.test(n);   // these names are given out again and again
const saved = () => { const l = lsRead(NOPE, []); return Array.isArray(l) ? l.filter(x => typeof x === 'string') : []; }; let brief = new Set();   // brief: only until the page is closed
export const hiddenNames = saved, unhide = n => { brief.delete(n); lsWrite(NOPE, saved().filter(x => x !== n)); tick(); };
const no = i => { const n = nameOf(i).toLowerCase(); return !!n && (brief.has(n) || saved().includes(n)); };
export const hidden = i => i !== me() && (!cfg.sprays || no(i) || !!muted(i));
function hide(i, on){ const n = nameOf(i).toLowerCase(); if (!n) return; if (!on) return unhide(n); if (guest(n)) brief.add(n); else lsWrite(NOPE, [...saved().filter(x => x !== n), n].slice(-100)); tick(); }
let shown = '';
function list(){   // the buttons in the pause menu: everybody here who has sprayed something, or who is hidden
  const box = $('ovSpr'), r = crowd(), l = !S ? [] : (r ? r.seats.map((_, i) => i) : net ? [1] : []).filter(i => i !== me() && nameOf(i) && (no(i) || (cfg.sprays && ((S.by[i] && S.by[i].put.length) || stickered(i))))), k = JSON.stringify(l.map(i => [i, nameOf(i), no(i)])); if (k === shown) return; shown = k; box.textContent = '';
  for (const i of l){ const b = document.createElement('button'), off = no(i); b.type = 'button'; b.textContent = (off ? 'Show ' : 'Hide ') + nameOf(i) + '\u2019s sprays'; b.onclick = () => { hide(i, !off); $('ovB').focus(); }; box.append(b); }
}
function tick(){ watch(); if (S){ let ch = false; for (const i in S.by) for (const m of S.by[i].put){ const v = !hidden(+i); if (m.visible !== v){ m.visible = v; ch = true; } } if (ch) redraw(); } list(); }
setInterval(tick, 400);

/* ---------- messages ---------- */
const nums = (l, m) => Array.isArray(l) && l.length === 3 && l.every(v => typeof v === 'number' && Math.abs(v) <= m);
function tidy(m){   // from somebody else's computer. Null for nonsense
  if (!nums(m.p, A.half + 3) || !nums(m.n, 1.01)) return null; const n = V3(...m.n); if (Math.abs(n.length() - 1) > .05) return null; return {p:m.p.slice(), n:n.normalize().toArray(), y:typeof m.y === 'number' && isFinite(m.y) ? m.y % 6.2832 : 0};
}
function picture(i, b){ const s = seat(i); b = raw(b); if (s.pic) return false; s.pic = b && sizeOf(b) ? read(b) : Promise.resolve(null); s.bytes = b; return true; }   // the first one counts
const near = (f, p) => f && Math.hypot(f.pos.x - p[0], f.pos.y - p[1], f.pos.z - p[2]) < REACH + 4;   // people run on while a message is under way
const often = s => { const now = performance.now() / 1000; if (now - s.at < WAIT * .7) return true; s.at = now; return false; };
export function spray(){   // the key
  if (!S || S.a !== A || !player || player.dead || duel.over) return; const now = performance.now() / 1000; if (now - S.t < WAIT) return; const hit = find();
  if (!hit){ if (now - (S.told || -99) > 6){ S.told = now; toast('Get closer to a wall or look at the floor to spray.'); } return; } S.t = now;
  const r3 = v => v.toArray().map(k => Math.round(k * 1000) / 1000), m = {p:r3(hit[0]), n:r3(hit[1]), y:Math.round(player.yaw * 100) / 100}, i = me(), own = mine(), b = own ? bytesOf(own.u) : null, first = !S.sent, s = seat(i); if (first && b) picture(i, b); S.sent = true;
  if (!own && !lsRead(MINE + 'tip', 0)){ lsWrite(MINE + 'tip', 1); toast('Pick your own spray in the Locker, or make one.'); }
  put(i, m); const r = crowd(), out = x => { if (!r) return net && net.v >= 13 ? net.send(x) : 0; if (r.host) all({...x, i}); else r.c.send(x); }; if (first && b && s.bytes) out({t:'spi', b}); out({t:'spr', ...m});
}
export function sprayHost(i, s, m){   // host of a group match: seat i sent one of the two
  if (!S || S.a !== A || duel.over) return; if (m.t === 'spi') return void picture(i, m.b); const q = seat(i); m = tidy(m); if (!m || s.dead || !near(s.f, m.p) || often(q)) return; const a = A;
  put(i, m).then(ok => { if (!ok || A !== a || S.by[i] !== q) return; if (q.bytes && !q.told){ q.told = true; all({t:'spi', i, b:q.bytes}, s); } all({t:'spr', i, ...m}, s); });
}
export function sprayGuest(m){ if (!S || S.a !== A || !Number.isInteger(m.i) || m.i < 0 || m.i > 7 || m.i === me()) return; if (m.t === 'spi') return void picture(m.i, m.b); m = {i:m.i, m:tidy(m)}; if (m.m) put(m.i, m.m, T < 1); }   // from the host
export function sprayDuel(m){ if (!S || S.a !== A || !bot || duel.over) return; if (m.t === 'spi') return void picture(1, m.b); const q = seat(1); m = tidy(m); if (m && near(bot, m.p) && !often(q)) put(1, m); }   // straight from the other player
export function sprayCatchUp(send, not){   // host: for somebody who comes in later
  if (!S) return; for (const i in S.by){ const s = S.by[i]; if (+i === not || !s.put.length) continue; if (s.bytes) send({t:'spi', i:+i, b:s.bytes}); for (const q of s.put) send({t:'spr', i:+i, ...q.userData.spray}); }
}
export const sprayHint = () => keyName(cfg.keys.spray);
