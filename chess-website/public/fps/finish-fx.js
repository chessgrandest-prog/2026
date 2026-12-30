import * as THREE from 'three';
import { chunks } from './shatter.js';
/* FPS Chess, what the finishers (finishers.js) are made of: a stage with its own copies of the two pieces, a material that can be
   cut, burnt, dissolved and stretched, and particles.
   Everything here is a function of the time since the start (stage.t), nothing remembers the frame before. So slow motion, skipping and a picture of any moment come for free. */
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
export const ss = (a, b, t) => { const k = cl((t - a) / (b - a)); return k * k * (3 - 2 * k); };          // slowly in, slowly out
export const lin = (a, b, t) => cl((t - a) / (b - a)), fast = (a, b, t) => 1 - (1 - lin(a, b, t)) ** 3, late = (a, b, t) => lin(a, b, t) ** 3;
export const hump = (a, b, c, d, t) => ss(a, b, t) * (1 - ss(c, d, t));                                      // up between a and b, down between c and d
export const dice = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rgb = c => new THREE.Color(c);

/* ---------- the pieces' material ----------
   cuts: planes in the shape's own coordinates, [x, y, z, d]: everything beyond one is gone, and the inside glows in cutC.
   dis: how far it has crumbled away, along dir. heat: glowing from within. char: burnt black. pull: sucked towards hole. rim: light around the edges. */
const NOISE = `float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
export function stageMat(from, shard){
  const m = new THREE.MeshStandardMaterial({vertexColors:true, color:from.userData && from.userData.tone || (from.color ? from.color.clone() : 0xffffff), roughness:from.roughness ?? .6, metalness:(from.metalness ?? 0) * (from.map || from.userData && from.userData.tone ? .35 : 1), map:from.map || null, emissiveMap:from.emissiveMap || null, emissive:from.emissiveMap ? 0xffffff : 0, emissiveIntensity:from.emissiveMap ? from.emissiveIntensity : 1, side:THREE.DoubleSide}), v = value => ({value});
  const u = m.userData.u = {rim:v(0), rimC:v(rgb('#ffffff')), cutN:v(0), cut:v([0, 1, 2, 3].map(() => new THREE.Vector4())), cutC:v(rgb('#ff7a2a')), dis:v(-9), disW:v(.35), dir:v(V(0, 1, 0)), disC:v(rgb('#ff8a2a')), heat:v(0), heatC:v(rgb('#ff5a1a')), char:v(0), pull:v(0), hole:v(V()), top:v(1), squash:v(0),
    st:v(0), blast:v(V(0, .5, 0)), pow:v(3), push:v(V()), grav:v(9), sink:v(0)};
  m.userData.from = from; if (shard) m.defines = {...m.defines, SHARD:''};
  m.customProgramCacheKey = () => 'finisher' + (shard ? 1 : 0);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = `varying vec3 vL; uniform float pull, top, st, pow, grav, sink, squash; uniform vec3 hole, blast, push;
#ifdef SHARD
  attribute vec3 aC; attribute vec4 aR;
  mat3 spin(vec3 a, float r){ a = normalize(a); float c = cos(r), s = sin(r), o = 1. - c; return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }
  mat3 turnOf(out vec3 at){   // where this shard is now: thrown, falling, and then lying still
    vec3 d = normalize(aC - blast + (aR.xyz - .5) * .3), v = d * pow * (.45 + aR.w * .9) + push * (.6 + aR.x * .8); float fl = .03, h = max(aC.y - fl, 0.), tl = (v.y + sqrt(v.y * v.y + 2. * grav * h)) / grav, t = min(st, tl);
    at = aC + v * t - vec3(0., .5 * grav * t * t, 0.); at.xz += v.xz * .16 * (1. - exp(-5. * max(0., st - tl))); at.y = max(at.y, fl) - sink;
    return spin(aR.xyz - .5, (3. + aR.w * 11.) * t);
  }
#endif
` + s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
#ifdef SHARD
  vec3 at; mat3 turn = turnOf(at); objectNormal = turn * objectNormal;
#endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
  vL = position;
#ifdef SHARD
  vL = position + aC; transformed = turn * position + at;
#endif
  if (squash > 0.){ transformed.y *= 1. - squash; transformed.xz *= 1. + squash * .75; }
  if (pull > 0.){ float k = clamp(pull * 2.4 - (1. - clamp(vL.y / top, 0., 1.)) * 1.4, 0., 1.), a = k * k * 5.; k = k * k * (3. - 2. * k); vec2 q = transformed.xz; transformed.xz = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)); transformed = mix(transformed, hole, k); }`);
    s.fragmentShader = `varying vec3 vL; uniform float rim, cutN, dis, disW, heat, char; uniform vec3 rimC, cutC, disC, heatC, dir; uniform vec4 cut[4];
${NOISE}
` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  for (int i = 0; i < 4; i++) if (float(i) < cutN && dot(vL, cut[i].xyz) > cut[i].w) discard;
  float left = 9.; if (dis > -8.){ left = dot(vL, dir) + (n3(vL * 9.) * .6 + n3(vL * 24.) * .4 - .5) * disW - dis; if (left < 0.) discard; }
  diffuseColor.rgb *= 1. - char * .96;`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  if (!gl_FrontFacing && cutN > 0.){ diffuseColor.rgb = vec3(0.); totalEmissiveRadiance = cutC * 1.3; }
  else { totalEmissiveRadiance += rimC * rim * pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.6) + heatC * heat * (.18 + 2.6 * pow(1. - abs(2. * n3(vL * 6.) - 1.), 5.) + .5 * n3(vL * 17.)); }
  if (left < .05) totalEmissiveRadiance += disC * (1. - left / .05) * 2.2;`);
  };
  return m;
}
/* a piece as one cloud of shards: a single drawing, however many there are */
export function shardMesh(geo, mat, n, seed = 5, tint){   // tint: the color at a height, for a painted piece
  const list = chunks(geo, n), R = dice(seed); let c = 0; for (const q of list) c += q.g.attributes.position.count;
  const pos = new Float32Array(c * 3), nor = new Float32Array(c * 3), col = new Float32Array(c * 3), aC = new Float32Array(c * 3), aR = new Float32Array(c * 4); let o = 0;
  for (const q of list){ const a = q.g.attributes, m = a.position.count, r = [R(), R(), R(), R()]; pos.set(a.position.array, o * 3); nor.set(a.normal.array, o * 3); col.set(a.color.array, o * 3); if (tint){ const t = tint(q.c.y).toArray(); for (let i = o * 3; i < (o + m) * 3; i++) col[i] *= t[i % 3]; } for (let i = o; i < o + m; i++){ q.c.toArray(aC, i * 3); aR.set(r, i * 4); } o += m; }
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['aC', aC, 3], ['aR', aR, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, s));
  const x = new THREE.Mesh(g, mat); x.frustumCulled = false; return x;
}
/* n points on a shape */
export function onShape(geo, n, R){ const P = geo.attributes.position, out = []; for (let i = 0; i < n; i++){ const j = Math.floor(R() * P.count); out.push(V(P.getX(j), P.getY(j), P.getZ(j))); } return out; }

/* ---------- pictures for flat things ---------- */
const pics = {};
export function pic(key, w, h, draw){ if (pics[key]) return pics[key]; const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = pics[key] = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const round = (key, stops) => pic(key, 256, 256, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (const [p, c] of stops) g.addColorStop(p, c); x.fillStyle = g; x.fillRect(0, 0, w, w); });
export const GLOW = () => round('glow', [[0, '#fff'], [.18, '#ffffffb0'], [.45, '#ffffff3a'], [1, '#ffffff00']]);
export const RING = () => round('ring', [[0, '#fff0'], [.7, '#fff0'], [.86, '#ffffff60'], [.93, '#fff'], [.97, '#ffffff50'], [1, '#fff0']]);
export const BEAM = () => pic('beam', 64, 4, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); for (const [p, c] of [[0, '#fff0'], [.32, '#ffffff30'], [.46, '#fff'], [.54, '#fff'], [.68, '#ffffff30'], [1, '#fff0']]) g.addColorStop(p, c); x.fillStyle = g; x.fillRect(0, 0, w, h); });
export const SLASH = () => pic('slash', 256, 32, (x, w, h) => { const im = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++){ const u = Math.abs(i / (w - 1) * 2 - 1), v = Math.abs(j / (h - 1) * 2 - 1), r = Math.max(0, 1 - u ** 1.6), a = r <= 0 ? 0 : Math.max(0, 1 - v / (r * .9)) ** 2; const o = (j * w + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = a * 255; } x.putImageData(im, 0, 0); });
export const SCORCH = () => round('scorch', [[0, '#000'], [.35, '#0c0705e0'], [.7, '#14100c70'], [1, '#14100c00']]);
export const CRACKS = glow => pic('cracks' + (glow ? 1 : 0), 512, 512, (x, w) => {   // jagged lines from the middle outwards. glow: only their inside
  const R = dice(11); x.translate(w / 2, w / 2); x.lineCap = 'round'; x.lineJoin = 'round'; const lines = [];
  const go = (a, r, d, wd) => { let px = Math.cos(a) * r, py = Math.sin(a) * r; while (r < w * .47 && wd > .4){ const q = a + (R() - .5) * .7, st = 9 + R() * 17; r += st; a += (R() - .5) * .22; const nx = Math.cos(a) * r + (R() - .5) * 9, ny = Math.sin(a) * r + (R() - .5) * 9; lines.push([px, py, nx, ny, wd]); px = nx; py = ny; wd *= .9; if (d && R() < .24) go(a + (R() < .5 ? -1 : 1) * (.18 + R() * .3), r, d - 1, wd * .7); } };
  for (let i = 0; i < 13; i++) go(i / 13 * 6.283 + R() * .3, 14, 2, 9 + R() * 5);
  for (const [k, c] of glow ? [[2.6, '#ffffff22'], [1.3, '#ffffff66'], [.5, '#fff']] : [[1.35, '#00000099'], [1, '#050302']]) for (const [a, b, c1, d, wd] of lines){ x.strokeStyle = c; x.lineWidth = wd * k; x.beginPath(); x.moveTo(a, b); x.lineTo(c1, d); x.stroke(); }
});
export const PIT = () => pic('pit', 512, 512, (x, w) => {   // a hole in the floor with a torn edge, and fire far down
  const R = dice(4), path = (r, j) => { x.beginPath(); for (let i = 0; i <= 44; i++){ const a = i / 44 * 6.283, q = r + (i % 2 ? j : -j) * (.4 + ((i % 44) * 7919 % 13) / 13); x.lineTo(w / 2 + Math.cos(a) * q, w / 2 + Math.sin(a) * q); } x.closePath(); };
  path(w * .47, 11); x.fillStyle = '#0a0302'; x.fill(); x.save(); x.clip(); const g = x.createRadialGradient(w / 2, w / 2, w * .04, w / 2, w / 2, w * .46); for (const [p, c] of [[0, '#ffdf9a'], [.12, '#ff8a2a'], [.4, '#c42a0a'], [.7, '#4a0a04'], [.88, '#140302'], [1, '#050101']]) g.addColorStop(p, c); x.fillStyle = g; x.fillRect(0, 0, w, w);
  for (let i = 0; i < 40; i++){ const a = R() * 6.283, r = w * (.2 + R() * .25); x.fillStyle = '#0a0302aa'; x.beginPath(); x.moveTo(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r); x.lineTo(w / 2 + Math.cos(a - .08) * w * .48, w / 2 + Math.sin(a - .08) * w * .48); x.lineTo(w / 2 + Math.cos(a + .08) * w * .48, w / 2 + Math.sin(a + .08) * w * .48); x.fill(); } x.restore();
});

/* ---------- particles: one drawing for all of them ----------
   add({p, v, at, life, size:[from, to], c, a, g, drag, streak, solid}): thrown from p with speed v at second `at`. solid: covers what is behind it (smoke, dust), otherwise it is light.
   whirl:[r0, r1, angle, speed, y0, y1]: around the stage's mid instead */
const PV = `attribute vec3 aP, aV, aC; attribute vec4 aT, aS, aK; uniform float t; uniform vec3 mid; varying vec2 vU; varying vec4 vC; varying float vS;
vec3 f(float q){ if (aK.x > .5){ float k = q / aT.y, r = mix(aP.x, aV.x, k * k), a = aP.y + aV.y * q * (1. + k); return mid + vec3(cos(a) * r, mix(aP.z, aV.z, k * k), sin(a) * r); }
  float d = aS.w; vec3 p = aP + aV * (d > 0. ? (1. - exp(-d * q)) / d : q); p.y -= .5 * aT.z * q * q; p.y = max(p.y, .03); return p; }
void main(){ float q = t - aT.x, k = q / aT.y; vU = position.xy * 2.; if (q < 0. || k > 1.){ gl_Position = vec4(2., 2., 2., 1.); return; }
  vec4 a = modelViewMatrix * vec4(f(q), 1.); float s = mix(aS.x, aS.y, 1. - (1. - k) * (1. - k)); vec2 o = position.xy * s;
  if (aS.z > 0.){ vec4 b = modelViewMatrix * vec4(f(max(0., q - aS.z)), 1.); vec2 d = a.xy - b.xy; float l = length(d); vec2 n = l > 1e-4 ? d / l : vec2(0., 1.); a = mix(b, a, position.y + .5); o = vec2(-n.y, n.x) * position.x * s + n * position.y * s; }
  a.xy += o; gl_Position = projectionMatrix * a; vS = aT.w; float fade = min(1., q / (aT.y * aK.y + .001)) * (1. - smoothstep(aK.z, 1., k)); vC = vec4(aC, aK.w * fade); }`;
const PF = `varying vec2 vU; varying vec4 vC; varying float vS; void main(){ float r = length(vU); if (r > 1.) discard; float a = vS > .5 ? smoothstep(1., .15, r) : exp(-r * r * 4.5) * (1. - r); a *= vC.a; gl_FragColor = vec4(vC.rgb * a, vS > .5 ? a : 0.); }`;
export function makeParticles(root, mid){
  const list = []; let mesh = null; const u = {t:{value:0}, mid:{value:mid}};
  return {
    add(o){ list.push(o); }, u,
    build(){
      if (!list.length) return; const n = list.length, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.instanceCount = n; const A = {aP:3, aV:3, aC:3, aT:4, aS:4, aK:4}, B = {}; for (const k in A) B[k] = new Float32Array(n * A[k]);
      const col = {}; list.forEach((o, i) => { const w = o.whirl, c = col[o.c] || (col[o.c] = (x => [x >> 16 & 255, x >> 8 & 255, x & 255].map(v => v / 255))(parseInt(o.c.slice(1), 16))), z = o.size || [.1, .1];
        B.aP.set(w ? [w[0], w[2], w[4]] : [o.p.x, o.p.y, o.p.z], i * 3); B.aV.set(w ? [w[1], w[3], w[5]] : o.v ? [o.v.x, o.v.y, o.v.z] : [0, 0, 0], i * 3); B.aC.set(c, i * 3);
        B.aT.set([o.at || 0, o.life || 1, o.g || 0, o.solid ? 1 : 0], i * 4); B.aS.set([z[0], z[1], o.streak || 0, o.drag || 0], i * 4); B.aK.set([w ? 1 : 0, o.in ?? .08, o.hold ?? .25, o.a ?? 1], i * 4); });
      for (const k in A) g.setAttribute(k, new THREE.InstancedBufferAttribute(B[k], A[k]));
      mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({uniforms:u, vertexShader:PV, fragmentShader:PF, transparent:true, depthWrite:false, premultipliedAlpha:true, blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcAlphaFactor, side:THREE.DoubleSide})); mesh.frustumCulled = false; mesh.renderOrder = 8; root.add(mesh);
    }
  };
}

/* ---------- flat and simple things ---------- */
const PLANE = new THREE.PlaneGeometry(1, 1); PLANE.userData.keep = true;
export const lightMat = (map, c = '#ffffff', o = {}) => new THREE.MeshBasicMaterial({map, color:c, transparent:true, opacity:0, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide, fog:false, ...o});
export function floorCard(root, map, c, y = .03, o){ const m = new THREE.Mesh(PLANE, lightMat(map, c, {polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2, ...o})); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 4; root.add(m); return m; }
export function glowCard(root, c, map = GLOW()){ const m = new THREE.Sprite(new THREE.SpriteMaterial({map, color:c, transparent:true, opacity:0, depthWrite:false, blending:THREE.AdditiveBlending, fog:false})); m.renderOrder = 7; root.add(m); return m; }
export function beam(root, c, w = .1){   // two crossed strips of light between two points: place(a, b)
  const g = new THREE.Group(), m = lightMat(BEAM(), c); for (const r of [0, Math.PI / 2]){ const p = new THREE.Mesh(PLANE, m); p.rotation.y = r; g.add(p); } g.children.forEach(p => { p.renderOrder = 7; }); root.add(g);
  g.mat = m; g.wide = w; g.place = (a, b, k = 1) => { const d = V().subVectors(b, a), l = d.length() || .001; g.position.copy(a).addScaledVector(d, .5); g.quaternion.setFromUnitVectors(V(0, 1, 0), d.divideScalar(l)); g.scale.set(g.wide * k, l, g.wide * k); }; return g;
}
export function boltPoints(a, b, R, n = 14, w = .9){ const out = [a.clone()]; for (let i = 1; i < n; i++){ const k = i / n, p = V().lerpVectors(a, b, k), q = w * Math.sin(Math.PI * Math.min(1, k * 1.15)) ** .5; out.push(p.add(V((R() - .5) * q, (R() - .5) * .4, (R() - .5) * q))); } out.push(b.clone()); return out; }
export function boltMesh(root, lines, c){   // lines: [points, width]. One shape for a whole flash of lightning
  const pos = [], uv = [], put = (a, b, w) => { const d = V().subVectors(b, a).normalize(), up = Math.abs(d.y) > .95 ? V(1, 0, 0) : V(0, 1, 0), s = V().crossVectors(d, up).normalize(), s2 = V().crossVectors(d, s); for (const e of [s, s2]){ const q = [a.clone().addScaledVector(e, -w), a.clone().addScaledVector(e, w), b.clone().addScaledVector(e, w), b.clone().addScaledVector(e, -w)], t = [[0, 0], [1, 0], [1, 1], [0, 1]]; for (const i of [0, 1, 2, 0, 2, 3]){ pos.push(...q[i].toArray()); uv.push(...t[i]); } } };
  for (const [l, w] of lines) for (let i = 1; i < l.length; i++) put(l[i - 1], l[i], w); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const m = new THREE.Mesh(g, lightMat(BEAM(), c)); m.renderOrder = 7; m.frustumCulled = false; root.add(m); return m;
}
/* everything further than a few metres away goes dark: far walls of see-through black balls. dark(how much) */
const BALL = new THREE.SphereGeometry(1, 32, 20); BALL.userData.keep = true;
const DV = 'varying vec3 n, w; void main(){ vec4 q = modelViewMatrix * vec4(position, 1.); w = q.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * q; }', DF = 'uniform float a; varying vec3 n, w; void main(){ gl_FragColor = vec4(0., 0., 0., a * smoothstep(0., .55, abs(dot(normalize(n), normalize(w))))); }';   // softer towards their outline, so nobody sees a ball
export function makeDark(root){
  const l = [4.6, 6, 8, 11, 16].map(r => { const m = new THREE.Mesh(BALL, new THREE.ShaderMaterial({uniforms:{a:{value:0}}, vertexShader:DV, fragmentShader:DF, transparent:true, side:THREE.BackSide, depthWrite:false})); m.scale.setScalar(r); m.renderOrder = 2; root.add(m); return m; });
  return k => { for (const m of l){ m.visible = k > .01; m.material.uniforms.a.value = 1 - (1 - Math.min(.98, k)) ** .5; } };
}
export { BALL };
