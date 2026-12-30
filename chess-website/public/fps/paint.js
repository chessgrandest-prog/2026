import * as THREE from 'three';
import { PAINTS, N, fill } from './paint-art.js';
/* Blunderground paint jobs: the pictures of paint-art.js on the guns. Every gun has four parts, and each can have a paint of its own.
   A color somebody mixed is a paint too: 'c' + six hex digits + one of the letters in FINISH. Nothing at the top level here may use game.js. */
export { PAINTS };
export const FINISH = {m:['Matte', {metal:0, rough:.85}], s:['Shiny', {metal:.05, rough:.14}], c:['Metal', {metal:1, rough:.2}], g:['Glowing', {metal:0, rough:.5, glow:.9}]};
const OWN = /^c([0-9a-f]{6})([mscg])$/, byId = new Map(PAINTS.map(p => [p.id, p])), FOE = {id:'foe', color:'#59626f', metal:.35, rough:.5};   // FOE: the guns of the many. One color, so each is drawn in one go
export function paintById(id){
  if (byId.has(id)) return byId.get(id); if (id === 'foe') return FOE; const m = typeof id === 'string' && OWN.exec(id);
  return m ? {id, lv:1, name:'Your own color', color:'#' + m[1], ...FINISH[m[2]][1]} : PAINTS[0];
}
export const isPaint = id => byId.has(id) || (typeof id === 'string' && OWN.test(id));

/* ---------- materials ---------- */
const tex = {}; let white = null;
const blank = () => { if (!white){ white = new THREE.DataTexture(new Uint8Array(4), 1, 1); white.needsUpdate = true; } return white; };
function picture(p, k){   // drawn once, when somebody first wears it. k: draw or lit
  const id = p.id + k; if (tex[id]) return tex[id]; const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', {willReadFrequently:true}); if (k === 'lit') fill(x, '#000'); p[k](x);
  const t = tex[id] = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = p.fit ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (p.fit) t.channel = 1; else t.repeat.setScalar(p.k); return t;
}
/* The same picture on a piece: around it a whole number of times, or there would be a seam at the back. flat: from the nearest side, for the knight */
const wraps = {};
function wrapped(p, k, flat){
  const id = p.id + k + (flat ? 1 : 0); if (wraps[id]) return wraps[id]; const t = wraps[id] = picture(p, k).clone(), v = p.k * (p.big || .55);
  if (p.fit){ t.channel = 1; if (p.turn){ t.center.set(.5, .5); t.rotation = -Math.PI / 2; } } else t.repeat.set(flat ? v : Math.max(2, Math.round(v * 1.5)), v); t.needsUpdate = true; return t;
}
const skins = new Map(), bits = new Map();
export function skinMat(id, flat){   // shared by every piece that wears it
  const p = paintById(id), k = id + (flat ? 1 : 0); let m = skins.get(k); if (m) return m; if (skins.size > 160) for (const [n, o] of skins) if (OWN.test(n.slice(0, 8))){ skins.delete(n); o.dispose(); break; }
  m = material(p); if (p.draw) m.map = wrapped(p, 'draw', flat); if (p.lit) m.emissiveMap = wrapped(p, 'lit', flat); m.side = THREE.FrontSide; if (p.flip && !p.draw) m.userData.tone = p.tone; skins.set(k, m); return m;
}
export function toneOf(id){   // the color it is on average
  const p = paintById(id); if (p.tone || !p.draw) return p.tone || p.color || '#33373e'; const c = document.createElement('canvas'), x = c.getContext('2d', {willReadFrequently:true}); c.width = c.height = 8; x.drawImage(picture(p, 'draw').image, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data, s = [0, 0, 0]; for (let i = 0; i < 256; i++) if (i % 4 < 3) s[i % 4] += d[i] / 64;
  return p.tone = '#' + s.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
}
export function bitMat(id){ let m = bits.get(id); if (!m){ if (bits.size > 80){ const [k, o] = bits.entries().next().value; bits.delete(k); o.dispose(); } const p = paintById(id); m = new THREE.MeshStandardMaterial({color:toneOf(id), vertexColors:true, metalness:(p.metal ?? .3) * .4, roughness:p.rough ?? .5}); if (p.glow) m.emissive.set(toneOf(id)).multiplyScalar(.35); bits.set(id, m); } return m; }   // for broken bits, which have no place for a picture
const clock = {value:0};   // one for all of them
/* The usual material with a few things added: light from a photo studio that isn't there, so that metal has something to shine with (the arenas
   have no reflections), colors that depend on the angle, the gun's own colors for the factory paint, and the sticker, put on from both sides. */
const HEAD = `uniform float uFlip,uOwn,uSpin,uGlint,uT,uSt;uniform vec4 uSp;uniform sampler2D uSm;varying vec3 gP,gN,gO;
vec3 hueOf(float h){return clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.);}
vec4 stickerAt(){vec2 q=vec2(-sign(gN.x)*(gP.z-uSp.x),gP.y-uSp.y);float s=sin(uSp.w),c=cos(uSp.w);q=vec2(c*q.x+s*q.y,c*q.y-s*q.x)/uSp.z+.5;vec4 t=texture2D(uSm,q);vec2 e=step(vec2(0.),q)*step(q,vec2(1.));t.a*=e.x*e.y*uSt*step(.35,abs(gN.x));return t;}
vec3 studio(vec3 r,float ro){float w=.04+ro*.5;vec3 c=mix(vec3(.09,.085,.08),vec3(.72,.78,.86),smoothstep(-.25,.9,r.y));float a=atan(r.x,r.z);c+=vec3(2.2,2.1,1.95)*(1.-smoothstep(.13,.13+w,abs(r.y-.62)))*(.45+.55*sin(a*2.+.6))*(1.-ro);c+=vec3(1.1,1.3,1.6)*(1.-smoothstep(.22,.22+w,abs(a-1.9)))*(1.-ro)*smoothstep(-.6,.1,r.y);return c;}
`;
function material(p, st){   // st: the sticker's own numbers, or nothing
  const m = new THREE.MeshStandardMaterial({color:p.color || '#fff', metalness:p.metal ?? .3, roughness:p.rough ?? .5, vertexColors:true, side:THREE.DoubleSide});
  if (p.draw) m.map = picture(p, 'draw'); if (p.lit){ m.emissiveMap = picture(p, 'lit'); m.emissive.set('#fff'); m.emissiveIntensity = p.glow; } else if (p.glow){ m.emissive.set(p.color); m.emissiveIntensity = p.glow; }
  const u = {uFlip:{value:p.flip || 0}, uOwn:{value:p.id === 'factory' ? 1 : 0}, uSpin:{value:p.spin || 0}, uGlint:{value:p.glint || 0}, uT:clock, uSt:{value:0}, uSp:{value:new THREE.Vector4(0, 0, 1, 0)}, uSm:{value:blank()}, ...st};
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); const put = (from, to) => { s.fragmentShader = s.fragmentShader.replace(from, to); };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 own;varying vec3 gP,gN,gO;').replace('#include <begin_vertex>', '#include <begin_vertex>\ngP=position;gN=normal;gO=own;');
    put('#include <common>', '#include <common>\n' + HEAD);
    put('#include <color_fragment>', `if(uOwn>.5)diffuseColor.rgb=gO;else{
#include <color_fragment>
}
if(uFlip>0.)diffuseColor.rgb*=mix(vec3(1.),.12+.95*hueOf(abs(dot(normalize(vNormal),normalize(vViewPosition)))*1.15+gP.z*.55+gP.y*.7+.55),uFlip);if(uSpin>0.)diffuseColor.rgb*=.15+.95*hueOf(uT*.09+gP.z*.9);vec4 gS=stickerAt();diffuseColor.rgb=mix(diffuseColor.rgb,gS.rgb,gS.a);`);
    put('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.4,gS.a);'); put('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,0.,gS.a);');
    put('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(uSpin>0.)totalEmissiveRadiance*=hueOf(uT*.09+gP.z*.9+.12);if(uGlint>0.){float gq=fract((gP.z*.9+gP.y*.7)*.8-uT*.32);totalEmissiveRadiance+=vec3(1.,.8,.38)*(smoothstep(.0,.03,gq)*(1.-smoothstep(.03,.075,gq)))*uGlint;}totalEmissiveRadiance=mix(totalEmissiveRadiance,gS.rgb*.1,gS.a);');
    put('#include <opaque_fragment>', `{vec3 gE=normalize(vViewPosition);vec3 gR=inverseTransformDirection(reflect(-gE,normal),viewMatrix);vec3 f0=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);float fr=pow(1.-saturate(dot(normal,gE)),5.)*(1.-roughnessFactor)*.6;outgoingLight+=studio(gR,roughnessFactor)*(f0+(1.-f0)*fr)*min(vec3(1.2),.18+irradiance*.32);}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'gunpaint'; return m;
}
const mats = new Map(), MANY = 160;
function matOf(p){   // shared by everybody who wears it
  let m = mats.get(p.id); if (m) return m; if (mats.size > MANY) for (const [k, o] of mats) if (!byId.has(k)){ mats.delete(k); o.dispose(); break; }   // the oldest of the mixed colors goes
  mats.set(p.id, m = material(p)); return m;
}
export function paintClock(t){   // once a picture
  clock.value = t; for (const p of PAINTS) if (p.move) for (const k of ['draw', 'lit']){ for (const x of [tex[p.id + k], wraps[p.id + k + 0], wraps[p.id + k + 1]]) if (x) x.offset.set(-p.move[0] * t % 1, p.move[1] * t % 1); }
}

/* ---------- the four parts of every gun ---------- */
/* Which part something belongs to: 0 the body, 1 the barrel, 2 what you hold it by, 3 the rest. So a look made for one gun fits every other.
   c is one connected bit of the gun: its middle x y z, its box lo and hi (metres, the front is -z), n triangles, and what: the color it was made with */
const wood = c => c.what === '7a4a28', steel = c => c.what === '5b636e', dark = c => c.what === '23272e';
const GUNS = {
  p:[['Body', 'Muzzle', 'Grip', 'Handle and sight'], c => c.hi[2] < -.15 ? 1 : c.hi[1] < -.02 && c.lo[2] > .06 ? 2 : c.lo[1] > .1 || c.n < 24 ? 3 : 0],
  rev:[['Frame', 'Barrel', 'Grip', 'Cylinder'], c => wood(c) ? 2 : (c.lo[2] > .02 && c.hi[2] < .115) || c.lo[2] > .11 ? 3 : c.hi[2] < .045 ? 1 : 0],
  blun:[['Barrel', 'Horn', 'Stock', 'Lock'], c => wood(c) ? 2 : c.hi[2] < -.09 ? 1 : steel(c) ? 3 : 0],
  n:[['Shell', 'Barrels and rail', 'Grip', 'Stock'], c => c.lo[2] > .09 && c.lo[1] > -.03 ? 3 : c.hi[2] < -.2 || c.lo[1] > .095 || (c.hi[1] < .05 && c.hi[2] < 0) ? 1 : c.hi[1] < .11 && c.z > -.03 && c.lo[2] > -.11 && c.lo[1] < -.02 ? 2 : 0],
  xbow:[['Body', 'Bow', 'Grip and butt', 'Bolt'], c => wood(c) ? (c.lo[1] > .02 ? 3 : c.lo[2] > .08 ? 2 : 0) : (steel(c) && c.hi[2] > -.28) || (dark(c) && Math.abs(c.x) > .05) ? 1 : 3],
  sawn:[['Receiver', 'Barrels', 'Stock', 'Front grip'], c => wood(c) ? (c.z > .1 ? 2 : 3) : c.z > .06 ? 0 : 1],
  b:[['Body', 'Barrel', 'Grip and stock', 'Scope and magazine'], c => /scope|mag/.test(c.name) ? 3 : c.hi[2] < -.17 ? 1 : c.lo[2] > .12 ? 2 : 0],
  mark:[['Receiver', 'Barrel', 'Woodwork', 'Scope'], c => wood(c) ? 2 : c.lo[2] < -.3 ? 1 : c.lo[1] > .02 && c.hi[2] < .19 ? 3 : 0],
  r:[['Body', 'Front', 'Handles', 'Sights and bolts'], c => c.n === 152 ? 1 : c.n === 68 || c.n === 32 ? 2 : c.n < 40 ? 3 : 0],
  rail:[['Body', 'Rails', 'Grip', 'Coils and core'], c => c.lo[1] < -.14 ? 2 : steel(c) ? 1 : c.what === '8fe3ff' || (dark(c) && c.hi[2] < .1) ? 3 : 0],
  q:[['Shell', 'Barrels and front', 'Grip', 'Stock'], c => c.lo[2] > .2 ? 3 : c.hi[2] < -.37 || (c.hi[1] < 0 && c.hi[2] < -.1) ? 1 : c.lo[1] < -.045 && c.lo[2] > -.06 ? 2 : 0],
  beam:[['Shell', 'Barrel', 'Grip and butt', 'Sight and stripe'], c => c.hi[2] < -.03 ? 1 : c.lo[1] < -.14 || c.lo[2] > .27 ? 2 : c.lo[2] > -.05 ? 3 : 0],
  k:[['Body', 'Front', 'Pump', 'Sights and bolts'], c => c.name === 'Group' ? 2 : c.n === 152 ? 1 : c.n < 40 ? 3 : 0],
  hand:[['Frame', 'Barrel', 'Grip', 'Crown and hammer'], c => c.what === 'f0ead8' ? 2 : c.n === 8 || dark(c) ? 3 : c.hi[2] < .1 ? 1 : 0]
};
export const PARTS = Object.fromEntries(Object.entries(GUNS).map(([k, v]) => [k, v[0]])), gunKey = (t, st) => (st && (st.id || st.from)) || t;
function readColors(o){   // the colors a mesh has by itself, one for each corner
  const n = o.geometry.attributes.position.count, out = new Float32Array(n * 3), m = o.material, U = o.geometry.attributes.uv, img = m.map && m.map.image, c = new THREE.Color();
  if (img && U) try {
    const k = document.createElement('canvas'), w = k.width = img.width, h = k.height = img.height, x = k.getContext('2d', {willReadFrequently:true}); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, w, h).data, wrap = v => v - Math.floor(v);
    for (let i = 0; i < n; i++){ const q = (Math.min(h - 1, Math.floor(wrap(U.getY(i)) * h)) * w + Math.min(w - 1, Math.floor(wrap(U.getX(i)) * w))) * 4; c.setRGB(d[q] / 255, d[q + 1] / 255, d[q + 2] / 255, THREE.SRGBColorSpace).toArray(out, i * 3); } return out;
  } catch (e){}
  for (let i = 0; i < n; i++) m.color.toArray(out, i * 3); return out;
}
const FINE = {mark:1.8, beam:1.5, xbow:1.7, rev:1.5, sawn:1.5, b:1.3, rail:1.2, hand:1.3, blun:1.2, r:.8, k:.8, '!p':2.2, '!n':1.8, '!b':2, '!r':.6, '!q':1.8, '!k':1.4};   // thin guns get a smaller pattern, or nobody could tell what it is
const shapes = {}, lum = t => t.c[0] * .3 + t.c[1] * .59 + t.c[2] * .11;
export function gunShape(src, key){   // the gun in one piece, sorted by part. Worked out once for every gun: {g: shape, lo, hi, body: its box, parts}
  if (shapes[key]) return shapes[key]; src.updateMatrixWorld(true);
  const fine = FINE[key] || 1, all = [], v = new THREE.Vector3(), q = new THREE.Vector3(), nm = new THREE.Matrix3(), rule = GUNS[key] ? GUNS[key][1] : () => 0, lo = [9, 9, 9], hi = [-9, -9, -9], body = [9, 9, 9, -9, -9, -9];
  src.traverse(o => {
    if (!o.isMesh) return; const G = o.geometry, P = G.attributes.position, S = G.attributes.normal, col = readColors(o), n = G.index ? G.index.count : P.count, list = [], up = [], seen = new Map(), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i + 2 < n; i += 3){
      const t = {p:[], n:[], c:[], part:0}, id = list.length; list.push(t); up.push(id);
      for (let j = 0; j < 3; j++){ const k = G.index ? G.index.getX(i + j) : i + j; v.fromBufferAttribute(P, k).applyMatrix4(o.matrixWorld); q.fromBufferAttribute(S, k).applyMatrix3(nm).normalize(); t.p.push(v.x, v.y, v.z); t.n.push(q.x, q.y, q.z); t.c.push(col[k * 3], col[k * 3 + 1], col[k * 3 + 2]); const h = [v.x, v.y, v.z].map(a => Math.round(a * 5e3)).join(); if (seen.has(h)) up[find(id)] = find(seen.get(h)); else seen.set(h, id); }
    }
    const bits = new Map(); list.forEach((t, i) => { const r = find(i); let c = bits.get(r); if (!c) bits.set(r, c = {lo:[9, 9, 9], hi:[-9, -9, -9], n:0, name:o.name, what:o.material.color.getHexString(), l:[]}); c.n++; c.l.push(t); for (let j = 0; j < 9; j++){ const a = j % 3; c.lo[a] = Math.min(c.lo[a], t.p[j]); c.hi[a] = Math.max(c.hi[a], t.p[j]); } });
    for (const c of bits.values()){ [c.x, c.y, c.z] = c.lo.map((a, i) => (a + c.hi[i]) / 2); const part = rule(c); for (const t of c.l) t.part = part; all.push(...c.l); for (let a = 0; a < 3; a++){ lo[a] = Math.min(lo[a], c.lo[a]); hi[a] = Math.max(hi[a], c.hi[a]); if (!part){ body[a] = Math.min(body[a], c.lo[a]); body[a + 3] = Math.max(body[a + 3], c.hi[a]); } } }
  });
  all.sort((a, b) => a.part - b.part); const max = all.reduce((m, t) => Math.max(m, lum(t)), .02), pos = [], nor = [], uv = [], uv1 = [], col = [], own = [], g = new THREE.BufferGeometry(), a = v, b = q, parts = [0, 1, 2, 3].filter(i => all.some(t => t.part === i));
  for (const p of parts) g.addGroup(all.findIndex(t => t.part === p) * 3, all.filter(t => t.part === p).length * 3, p);
  for (const t of all){   // a picture is put on from the side the triangle faces most, so it is never smeared, and can be read on both sides of the gun
    const [p, n] = [t.p, t.n]; a.set(p[3] - p[0], p[4] - p[1], p[5] - p[2]); b.set(p[6] - p[0], p[7] - p[1], p[8] - p[2]); a.cross(b); if (a.x * n[0] + a.y * n[1] + a.z * n[2] < 0) a.negate();
    const ax = Math.abs(a.x), ay = Math.abs(a.y), az = Math.abs(a.z), s = .66 + .34 * Math.sqrt(lum(t) / max);   // s: what was dark on the gun stays a little darker
    for (let j = 0; j < 9; j += 3){ const x = p[j], y = p[j + 1], z = p[j + 2]; const [u, w] = ax >= ay && ax >= az ? [a.x > 0 ? -z : z, y] : ay >= az ? [z, x] : [a.z > 0 ? x : -x, y]; uv.push(u * fine, w * fine); uv1.push((z - lo[2]) / (hi[2] - lo[2]), (y - lo[1]) / (hi[1] - lo[1])); col.push(s, s, s); }
    pos.push(...p); nor.push(...n); own.push(...t.c);
  }
  for (const [n, l, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['uv1', uv1, 2], ['color', col, 3], ['own', own, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(l, k));
  g.computeBoundingSphere(); g.userData.keep = true; return shapes[key] = {g, lo, hi, body:body[0] < 9 ? body : [...lo, ...hi], parts};
}
/* The painted gun. src: the gun as game.js would show it unpainted. key: which gun it is. ids: one paint, or one for each part.
   sticker: {tex, x, y, z, r}: the picture, where it is (0 to 1 along the gun and up), how big (metres), and how far it is turned (radians) */
export function paintGun(src, key, ids, sticker){
  const s = gunShape(src, key), l = (Array.isArray(ids) ? ids : [ids, ids, ids, ids]).map(paintById), same = l.every(p => p.id === l[0].id); if (!sticker) return new THREE.Mesh(s.g, same ? matOf(l[0]) : l.map(matOf));
  const u = {uSt:sticker.on || {value:1}, uSm:{value:sticker.tex}, uSp:{value:stickerSpot(s, sticker)}}, made = {}, of = p => made[p.id] || (made[p.id] = material(p, u)), o = new THREE.Mesh(s.g, same ? of(l[0]) : l.map(of)); o.userData.st = u; return o;
}
export const stickerSpot = (s, k) => new THREE.Vector4(s.lo[2] + (s.hi[2] - s.lo[2]) * k.x, s.lo[1] + (s.hi[1] - s.lo[1]) * k.y, k.z, k.r);
