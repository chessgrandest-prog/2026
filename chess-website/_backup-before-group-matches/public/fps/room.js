import * as THREE from 'three';
import { bake, tex, mat, matMap, glow, noise, put, box, cyl, plane, tiled, words, books } from './arenas.js';
/* FPS Chess: the study around the chess board, and what the board and the pieces are made of.
   One square of the board is 1 unit, so the room is about 76 by 68 units. Nothing in the room can be clicked.
   Everything that never moves is joined into a few objects, so the room costs an ordinary laptop very little. */
const TABLE = .02, FLOOR = -14, ROOF = 32, RX = 38, RZ = 34;
const TIME = {value:0}, FLASH = {value:0};

/* ---------- fire and rain: two small pictures that move by themselves ---------- */
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const NOISE = 'float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }';
const fireM = () => new THREE.ShaderMaterial({uniforms:{t:TIME}, vertexShader:VERT, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, fragmentShader:`uniform float t; varying vec2 vUv; ${NOISE}
  void main(){ vec2 p = vUv; float s = n(vec2(p.x * 5., p.y * 3.2 - t * 1.9)) * .6 + n(vec2(p.x * 11. + 7., p.y * 6. - t * 3.1)) * .4;
    float w = 1. - pow(abs(p.x - .5) * 2., 4.), tongues = .5 + .5 * sin(p.x * 15. + sin(t * 1.3) * 1.5) * (.6 + .4 * sin(p.x * 31. - t * .9));
    float f = w * (.66 + .34 * tongues) * 1.16 - p.y * 1.32 + (s - .5) * .95; f *= smoothstep(0., .06, p.y) * smoothstep(1., .8, p.y);
    float a = smoothstep(.08, .42, f); vec3 c = mix(vec3(.9, .16, .02), vec3(1., .55, .1), smoothstep(.12, .5, f)); c = mix(c, vec3(1., .9, .55), smoothstep(.5, .95, f)); gl_FragColor = vec4(c * a, a); }`});
const rainM = (w, h) => new THREE.ShaderMaterial({uniforms:{t:TIME, z:FLASH}, vertexShader:VERT, fragmentShader:`uniform float t, z; varying vec2 vUv; ${NOISE}
  vec3 drops(vec2 u, float k){ vec2 g = vec2(6., 1.); vec2 q = u * k; float col = floor(q.x * 1.6); q.y += t * (.12 + .1 * h(vec2(col, k))) * 3. + h(vec2(col, 3.)) * 9.;   // each column runs down at its own speed
    vec2 id = vec2(col, floor(q.y * .45)), f = vec2(fract(q.x * 1.6) - .5, fract(q.y * .45)); float r = h(id); f.x += (r - .5) * .6 + sin(u.y * 9. + r * 6.) * .06;
    float head = smoothstep(.075, .03, length(vec2(f.x, (f.y - .2) * 1.5))), tail = smoothstep(.045, .0, abs(f.x)) * smoothstep(.2, .3, f.y) * smoothstep(1., .35, f.y); return vec3(f.x, head, tail) * step(.35, r); }
  void main(){ vec2 u = vUv * vec2(${(w / 9).toFixed(2)}, ${(h / 9).toFixed(2)}); vec3 a = drops(u, 2.3), b = drops(u + 4.7, 4.1); float wet = a.y + a.z * .55 + b.y * .7 + b.z * .35;
    vec2 p = vUv + vec2(a.x, 0.) * a.y * .25;   // what is outside, seen through the water
    vec3 c = mix(vec3(.018, .034, .062), vec3(.045, .085, .14), smoothstep(.1, 1., p.y));
    c = mix(c, vec3(.012, .02, .03), smoothstep(.02, -.02, p.y - .3 - .07 * n(vec2(p.x * 7., 1.)) - .1 * n(vec2(p.x * 21., 4.)) ));   // trees
    for (int i = 0; i < 5; i++){ float q = float(i); vec2 l = vec2(h(vec2(q, 1.)), .2 + .2 * h(vec2(q, 2.))); float d = length((p - l) * vec2(${(w / h).toFixed(2)}, 1.)); c += mix(vec3(1., .62, .25), vec3(.6, .8, 1.), step(.7, h(vec2(q, 5.)))) * smoothstep(.05, .015, d) * .34; }
    float fall = n(vec2(vUv.x * 90. + vUv.y * 9., vUv.y * 5. + t * 9.)); c += smoothstep(.78, 1., fall) * .05;
    c += wet * vec3(.13, .19, .26) + z * vec3(.45, .55, .75) * (.4 + .6 * vUv.y); gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
  }`});

/* ---------- pictures ---------- */
const grain = (key, base, dark, n = 260, w = 512, h = 512) => tex(key, w, h, x => {   // wood, along the x axis
  const r = noise(key.length * 77 + 5); x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++){ x.globalAlpha = .05 + r() * .13; x.strokeStyle = r() < .75 ? dark : '#fff1d8'; x.lineWidth = .6 + r() * 2.4; const y = r() * h, a = r() * 9, p = r() * 6; x.beginPath(); for (let q = 0; q <= w; q += w / 16) x.lineTo(q, y + Math.sin(q / w * 6.283 + p) * a); x.stroke(); }
  x.globalAlpha = 1;
}, 1, 1);
const blob = () => new THREE.MeshBasicMaterial({map:tex('blob', 128, 128, x => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(.55, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }), transparent:true, depthWrite:false});
const flat = -Math.PI / 2;

/* ---------- furniture ---------- */
const soft = (g, m, w, h, d, x, y, z, r = .5, rx = 0, rz = 0) => {   // a cushion: a box with round edges
  const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r; s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
  const q = new THREE.ExtrudeGeometry(s, {depth:Math.max(.01, d - r * 1.2), bevelEnabled:true, bevelThickness:r * .6, bevelSize:r * .35, bevelOffset:-r * .35, bevelSegments:3, curveSegments:5}); q.translate(0, 0, -Math.max(.01, d - r * 1.2) / 2);
  return put(g, q, m, x, y, z, 0, rx, rz);
};
function armchair(root, x, z, ry){
  const g = new THREE.Group(), hide = mat(0x5d3b2a), dark = mat(0x452a1d), leg = mat(0x2a1a10);
  soft(g, dark, 10, 4, 9, 0, 3.6, 0, .8); soft(g, hide, 7, 2, 8, 0, 6.2, .8, .8); soft(g, hide, 9.4, 11, 2.6, 0, 10, -4, 1.2, -.14);
  for (const s of [-1, 1]){ soft(g, hide, 2.2, 6.4, 9, s * 4.6, 5.4, .2, .9); for (const q of [-1, 1]) cyl(g, leg, .32, .22, 1.8, s * 3.9, .9, q * 3.4, 8); }
  for (let i = -1; i <= 1; i++) for (let j = 0; j < 3; j++) put(g, new THREE.SphereGeometry(.17, 6, 5), leg, i * 2.2, 8.6 + j * 2, -2.55 - j * .29);   // buttons
  g.position.set(x, FLOOR, z); g.rotation.y = ry; root.add(g);
}
function shelves(g, x0, x1, P){   // a wall of books, between x0 and x1 on the far wall
  const wood = mat(0x5a3821), dark = mat(0x2b1a10), w = x1 - x0, cx = (x0 + x1) / 2, z = -RZ, H = 40, n = 7, gap = (H - 2) / n;
  plane(g, dark, w, H, cx, FLOOR + H / 2, z + .15);
  for (let i = 0; i < n; i++){
    const p = new THREE.PlaneGeometry(w - .6, gap - .1), U = p.attributes.uv, row = (i * 3 + (x0 > 0 ? 1 : 0)) % 4;
    for (let k = 0; k < U.count; k++) U.setXY(k, U.getX(k) * w / 18 + i * .37 + (x0 > 0 ? .5 : 0), (row + .02 + U.getY(k) * .95) / 4);
    put(g, p, matMap('books', books()), cx, FLOOR + 1.6 + gap * (i + .5), z + 2.6);
  }
  for (let i = 0; i <= n; i++) box(g, wood, w, .45, 3.8, cx, FLOOR + 1.4 + gap * i, z + 1.9);
  for (let i = 0; i <= 2; i++) box(g, wood, .6, H, 4, x0 + w * i / 2, FLOOR + H / 2, z + 2);
  box(g, wood, w + 1, 1.2, 4.6, cx, FLOOR + H + .3, z + 2.1); box(g, wood, w, 1.4, 4.2, cx, FLOOR + .7, z + 2);
}
function windowAt(root, x, z, ry, w, h){
  const g = new THREE.Group(), wood = mat(0x4a2e1b), cloth = matMap('curtain', tex('curtain', 256, 64, c => { for (let i = 0; i < 256; i++){ const v = .55 + .45 * Math.sin(i / 256 * Math.PI * 14); c.fillStyle = 'rgb(' + Math.round(70 + v * 60) + ',' + Math.round(16 + v * 18) + ',' + Math.round(20 + v * 18) + ')'; c.fillRect(i, 0, 1, 64); } }));
  const y = FLOOR + 3 + h / 2, glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), rainM(w, h)); glass.position.set(0, y, .12);
  for (const s of [-1, 1]){ box(g, wood, .9, h + 1.8, 1, s * (w / 2 + .3), y, .3); box(g, wood, w + 1.6, .9, 1, 0, y + s * (h / 2 + .3), .3); }
  box(g, wood, w + 3, .5, 2.6, 0, y - h / 2 - .7, 1); for (let i = 1; i < 3; i++) box(g, wood, .35, h, .5, w * (i / 3 - .5), y, .3); for (let i = 1; i < 4; i++) box(g, wood, w, .3, .4, 0, y + h * (i / 4 - .5), .3);
  for (const s of [-1, 1]){ const p = new THREE.PlaneGeometry(5.4, h + 6, 10, 1), P = p.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(P.getX(i) * 4) * .35); p.computeVertexNormals(); put(g, p, cloth, s * (w / 2 + 2.4), y + .6, 1.7); }
  const rod = cyl(g, mat(0xb08a3e), .22, .22, w + 13, 0, y + h / 2 + 3.4, 1.9, 8); rod.rotation.z = Math.PI / 2;
  const all = new THREE.Group(); all.add(g, glass); all.position.set(x, 0, z); all.rotation.y = ry; root.add(all); return glass;
}
function picture(g, key, x, y, z, ry, w, h, draw){
  box(g, mat(0xa97f35), w + 1.2, h + 1.2, .5, x, y, z, ry); const m = matMap(key, tex(key, Math.round(256 * Math.min(1, w / h)), Math.round(256 * Math.min(1, h / w)), draw)), d = .28; plane(g, m, w, h, x + Math.sin(ry) * d, y, z + Math.cos(ry) * d, ry);
}
const portrait = (glyph, title) => (x, w, h) => { const g = x.createRadialGradient(w / 2, h * .42, 10, w / 2, h * .5, h * .7); g.addColorStop(0, '#6b5433'); g.addColorStop(1, '#1d140c'); x.fillStyle = g; x.fillRect(0, 0, w, h); words(x, [glyph + '\uFE0E'], w / 2, h * .45, h * .62, 0, '#0f0b08', 'serif'); words(x, [title], w / 2, h * .92, h * .062, 0, '#d9b56a', 'Georgia,serif', w * .92); };

/* ---------- the study ---------- */
export function buildRoom(pieces){
  const sc = new THREE.Scene(), g = new THREE.Group(), live = new THREE.Group(); sc.background = new THREE.Color(0x0b0806); sc.add(live);
  const wood = mat(0x5a3821), dark = mat(0x33200f), stone = matMap('stone', tex('stone', 512, 512, x => { const r = noise(61); x.fillStyle = '#3a342f'; x.fillRect(0, 0, 512, 512); for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++){ const px = i * 110 + j % 2 * 55 + 3, v = 88 + r() * 44; x.fillStyle = 'rgb(' + [v + 8, v, v - 9].map(Math.round) + ')'; x.beginPath(); x.roundRect(px, j * 64 + 3, 104, 58, 9); x.fill(); for (let k = 0; k < 26; k++){ x.fillStyle = r() < .5 ? 'rgba(0,0,0,.13)' : 'rgba(255,240,220,.09)'; x.fillRect(px + 4 + r() * 92, j * 64 + 6 + r() * 48, 2 + r() * 8, 1 + r() * 4); } } }, 1, 1));
  // floor, rug, walls, ceiling
  put(g, tiled(new THREE.BoxGeometry(RX * 2, .4, RZ * 2), 26), matMap('studyFloor', tex('studyFloor', 512, 512, x => { const r = noise(19); for (let i = 0; i < 8; i++){ let y = -r() * 300; while (y < 512){ const l = 190 + r() * 200; x.fillStyle = ['#5f3c22', '#573620', '#694427', '#4f311c'][Math.floor(r() * 4)]; x.fillRect(i * 64, y, 63, l - 2); x.globalAlpha = .1; x.fillStyle = '#1a0d05'; for (let k = 0; k < 14; k++) x.fillRect(i * 64 + r() * 62, y + r() * l * .6, 1.4, l * .35); x.globalAlpha = 1; y += l; } } }, 1, 1)), 0, FLOOR - .2, 0);
  plane(g, matMap('studyRug', tex('studyRug', 768, 512, (x, w, h) => {
    x.fillStyle = '#4d1a20'; x.fillRect(0, 0, w, h); const band = (d, c, t) => { x.strokeStyle = c; x.lineWidth = t; x.strokeRect(d, d, w - 2 * d, h - 2 * d); }; band(8, '#c49a52', 5); band(34, '#20283f', 34); band(56, '#c49a52', 4); band(64, '#7a2d2f', 6);
    for (let i = 0; i < 40; i++){ const top = i < 24, k = top ? i % 12 : i % 8, px = top ? 60 + k * 59 : i % 16 < 8 ? 34 : w - 34, py = top ? i < 12 ? 34 : h - 34 : 66 + k * 54; x.save(); x.translate(px, py); x.rotate(.785); x.fillStyle = '#c49a52'; x.fillRect(-7, -7, 14, 14); x.fillStyle = '#7a2d2f'; x.fillRect(-3.5, -3.5, 7, 7); x.restore(); }
    for (let i = 0; i < 6; i++){ x.save(); x.translate(w / 2, h / 2); x.scale(1.5, 1); x.rotate(.785); const s = 210 - i * 34; x.fillStyle = ['#20283f', '#c49a52', '#5e2126', '#20283f', '#c49a52', '#7a2d2f'][i]; x.fillRect(-s / 2, -s / 2, s, s); x.restore(); }
  })), 54, 40, 0, FLOOR + .03, 0, 0, flat);
  const paper = matMap('paper', tex('paperG', 128, 128, x => { x.fillStyle = '#24382f'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#2f493c'; for (const [a, b] of [[32, 32], [96, 96]]){ x.save(); x.translate(a, b); for (let i = 0; i < 4; i++){ x.rotate(Math.PI / 2); x.beginPath(); x.ellipse(0, -13, 6, 14, 0, 0, 7); x.fill(); } x.fillStyle = '#4a6a55'; x.beginPath(); x.arc(0, 0, 4, 0, 7); x.fill(); x.restore(); x.fillStyle = '#2f493c'; } }, 1, 1));
  for (const [x, z, ry, w] of [[0, -RZ, 0, RX * 2], [0, RZ, Math.PI, RX * 2], [-RX, 0, Math.PI / 2, RZ * 2], [RX, 0, -Math.PI / 2, RZ * 2]]){
    const s = new THREE.Group(), p = new THREE.PlaneGeometry(w, ROOF - FLOOR), U = p.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * w / 7, U.getY(i) * (ROOF - FLOOR) / 7);
    put(s, p, paper, 0, (ROOF + FLOOR) / 2, 0); box(s, wood, w, 12, .5, 0, FLOOR + 6, .1); box(s, dark, w, .7, 1, 0, FLOOR + 12.2, .3); box(s, dark, w, 1.6, .8, 0, FLOOR + .8, .3); box(s, dark, w, 1.6, 1, 0, ROOF - .8, .4);
    for (let i = 0; i < 12; i++) box(s, mat(0x664127), w / 12 - 1.4, 7.8, .3, w * ((i + .5) / 12 - .5), FLOOR + 6.4, .4);
    s.position.set(x, 0, z); s.rotation.y = ry; g.add(s);
  }
  box(g, mat(0x3b2a1d), RX * 2, .4, RZ * 2, 0, ROOF + .2, 0); for (let i = -2; i <= 2; i++) box(g, dark, RX * 2, 1.8, 2, 0, ROOF - .9, i * 14);
  // the fireplace
  const fz = -RZ + 5, ow = 14, oh = 14.5;
  for (const s of [-1, 1]) put(g, tiled(new THREE.BoxGeometry(5, oh, 5.6), 11), stone, s * (ow / 2 + 2.5), FLOOR + oh / 2, -RZ + 2.8);
  put(g, tiled(new THREE.BoxGeometry(ow + 10, 3.4, 5.6), 11), stone, 0, FLOOR + oh + 1.7, -RZ + 2.8); put(g, tiled(new THREE.BoxGeometry(ow + 7, 34, 4.4), 11), stone, 0, FLOOR + oh + 20, -RZ + 2.2);
  const soot = mat(0x1a1310); box(g, soot, ow, oh, .3, 0, FLOOR + oh / 2, -RZ + .6); box(g, mat(0x2a2320), ow + 11, .7, 9, 0, FLOOR + .35, -RZ + 6); box(g, wood, ow + 13, 1.2, 7.4, 0, FLOOR + oh + 4, -RZ + 3.6); box(g, dark, ow + 11.4, .7, 6.6, 0, FLOOR + oh + 3.1, -RZ + 3.4);
  const log = mat(0x2e1c10), end = mat(0x8a5a30); for (const [x, y, z, r, l] of [[-1.2, 1.7, 3, .12, 8], [1, 1.6, 4.2, -.16, 8], [0, 2.9, 3.5, .3, 7]]){ const o = cyl(g, log, .75, .8, l, x, FLOOR + y, -RZ + z, 9); o.rotation.set(0, r, Math.PI / 2, 'YXZ'); for (const s of [-1, 1]){ const e = put(g, new THREE.CircleGeometry(.66, 9), end, x + s * Math.cos(r) * (l / 2 + .02), FLOOR + y, -RZ + z - s * Math.sin(r) * (l / 2 + .02)); e.rotation.y = r + s * Math.PI / 2; } }
  for (let i = 0; i < 9; i++) put(g, new THREE.SphereGeometry(.35 + i % 3 * .12, 6, 5), glow(i % 2 ? 0xff6a1c : 0xc23a0c), -4 + i, FLOOR + 1, -RZ + 3.2 + i % 3 * .7);
  const top = FLOOR + oh + 4.6;   // on the mantelpiece
  cyl(g, mat(0x3a2415), 2, 2.2, .5, 0, top + .25, fz - 1.4, 20); { const c = cyl(g, mat(0x5e3a1f), 1.9, 1.9, 1.2, 0, top + 2.3, fz - 1.4, 24); c.rotation.x = Math.PI / 2; put(g, new THREE.CircleGeometry(1.6, 24), matMap('mclock', tex('mclock', 128, 128, x => { x.fillStyle = '#efe4c8'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#2a1a10'; for (let i = 0; i < 12; i++){ x.save(); x.translate(64, 64); x.rotate(i * Math.PI / 6); x.fillRect(-2, -56, 4, i % 3 ? 8 : 15); x.restore(); } x.lineCap = 'round'; x.strokeStyle = '#2a1a10'; x.lineWidth = 6; x.beginPath(); x.moveTo(64, 64); x.lineTo(56, 34); x.stroke(); x.lineWidth = 4; x.beginPath(); x.moveTo(64, 64); x.lineTo(60, 16); x.stroke(); })), 0, top + 2.3, fz - .78); }
  const wax = mat(0xe9dcc0), brass = mat(0xb08a3e), flames = [];
  for (const [x, h] of [[-8.6, 2.6], [-7.2, 1.7], [8.4, 2.2]]){ cyl(g, brass, .7, .8, .25, x, top + .12, fz - 1.4, 12); cyl(g, wax, .34, .38, h, x, top + .25 + h / 2, fz - 1.4, 10); flames.push([x, top + h + .72, fz - 1.4]); }
  if (pieces.n) put(g, pieces.n, mat(0x23211f), 5.4, top, fz - 1.4, -2.2).scale.setScalar(2.9); if (pieces.q) put(g, pieces.q, mat(0xe2d4b6), -4.6, top, fz - 1.4).scale.setScalar(2.4);
  picture(g, 'pt1', 0, 17, -RZ + 4.6, 0, 11, 14, portrait('\u265A', 'HE ALMOST CASTLED'));
  shelves(g, -RX, -11.9, pieces); shelves(g, 11.9, RX, pieces);
  // the other walls: windows, a door, more bad decisions in frames
  const glass = [windowAt(live, -RX + .4, -8, Math.PI / 2, 17, 25), windowAt(live, 0, RZ - .4, Math.PI, 22, 25)];
  picture(g, 'pt2', -RX + .6, 8, 19, Math.PI / 2, 9, 11, portrait('\u265D', 'SAW IT TOO LATE')); picture(g, 'pt3', 24, 8, RZ - .6, Math.PI, 9, 11, portrait('\u265C', 'NEVER LEFT THE CORNER')); picture(g, 'pt4', -24, 8, RZ - .6, Math.PI, 9, 11, portrait('\u265F', 'EMPLOYEE OF THE MONTH'));
  box(g, dark, .8, 30, 15, RX - .4, FLOOR + 15, 8); box(g, mat(0x6b4426), .6, 28, 13, RX - .8, FLOOR + 14, 8); for (const y of [7, 20]) for (const z of [-1, 1]) box(g, mat(0x5a3820), .3, y > 9 ? 13 : 9, 4.6, RX - 1.15, FLOOR + y, 8 + z * 3); put(g, new THREE.SphereGeometry(.6, 10, 8), brass, RX - 1.7, FLOOR + 13.4, 3);
  picture(g, 'pt5', RX - .6, 8, -14, -Math.PI / 2, 13, 9, (x, w, h) => { x.fillStyle = '#e4d6b4'; x.fillRect(0, 0, w, h); words(x, ['HOUSE RULES', 'Touch move.', 'Duel if captured.', 'No crying near the board.'], w / 2, h / 2, h * .1, h * .19, '#3a2415', 'Georgia,serif', w * .9); });
  // chairs by the fire, and the one across the table is always empty
  for (const s of [-1, 1]){ armchair(g, s * 19, -17, s * -.75); plane(g, blob(), 17, 16, s * 19, FLOOR + .05, -17, 0, flat); }
  // the table
  const top2 = grain('tableTop', '#6a4024', '#2c1608'), tm = matMap('tableTop', top2); tm.map.repeat.set(1, 1);
  const board = new THREE.Mesh(tiled(soft(new THREE.Group(), tm, 32, 1.1, 19, 0, 0, 0, .35).geometry, 14), new THREE.MeshStandardMaterial({map:top2, roughness:.42, metalness:0})); board.position.y = TABLE - .55; board.receiveShadow = true; live.add(board);
  box(g, dark, 28, 1.7, 15, 0, TABLE - 1.9, 0); for (const x of [-1, 1]) for (const z of [-1, 1]){ cyl(g, wood, .95, .6, 12, x * 13.2, FLOOR + 6, z * 6.8, 14); for (const y of [2.4, 9.6]) put(g, new THREE.TorusGeometry(.95, .3, 8, 16), wood, x * 13.2, FLOOR + y, z * 6.8, 0, Math.PI / 2); }
  plane(g, blob(), 46, 32, 0, FLOOR + .06, 0, 0, flat);
  // what lies on it: a mug, a score sheet that tells the truth, a clock that is nearly up
  const cast = new THREE.Group(), std = (c, r = .5, o = {}) => new THREE.MeshStandardMaterial({color:c, roughness:r, ...o});
  const mug = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.72, 0], [.78, .06], [.78, 1.6], [.74, 1.66], [.68, 1.6], [.68, .2]].map(p => new THREE.Vector2(...p)), 28), std(0x2f4f6b, .35)); mug.position.set(-11.6, TABLE, -4.4); const ear = new THREE.Mesh(new THREE.TorusGeometry(.42, .11, 8, 18), mug.material); ear.position.set(.95, .85, 0); mug.add(ear); const tea = new THREE.Mesh(new THREE.CircleGeometry(.69, 24), std(0x1c0f07, .12)); tea.rotation.x = flat; tea.position.y = 1.4; mug.add(tea); cast.add(mug);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.6), new THREE.MeshStandardMaterial({roughness:.9, map:tex('sheet', 256, 346, (x, w, h) => { x.fillStyle = '#efe6d0'; x.fillRect(0, 0, w, h); x.strokeStyle = '#b8a888'; x.lineWidth = 1; for (let i = 0; i < 12; i++){ x.beginPath(); x.moveTo(14, 66 + i * 22); x.lineTo(w - 14, 66 + i * 22); x.stroke(); } words(x, ['SCORE SHEET'], w / 2, 26, 20, 0, '#3a2a1a'); x.textAlign = 'left'; x.fillStyle = '#26395e'; x.font = 'italic 19px Georgia,serif'; ['1. e4   e5', '2. Qh5?!  Nc6', '3. Bc4   Nf6??', '4. shot in the face', '5. rook has a minigun', '6. why', ''].forEach((t, i) => x.fillText(t, 20, 76 + i * 22)); x.fillStyle = '#a3141c'; x.font = 'bold 60px Georgia,serif'; x.fillText('??', 160, 290); })})); sheet.rotation.set(flat, 0, .22); sheet.position.set(-11.4, TABLE + .012, 2.6); sheet.receiveShadow = true; live.add(sheet);
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 2.7, 10), std(0x15181d, .3)); pen.rotation.set(Math.PI / 2, 0, .5); pen.position.set(-9.1, TABLE + .1, 3.4); cast.add(pen);
  const ck = new THREE.Group(); ck.add(new THREE.Mesh(soft(new THREE.Group(), tm, 3.6, 1.5, 1.3, 0, 0, 0, .25).geometry, std(0x1d2024, .5))); ck.children[0].position.y = .75; const lcd = new THREE.Mesh(new THREE.PlaneGeometry(2.9, .8), new THREE.MeshBasicMaterial({map:tex('lcd', 256, 70, x => { x.fillStyle = '#93a58a'; x.fillRect(0, 0, 256, 70); words(x, ['0:01'], 62, 37, 46, 0, '#12180f', 'Consolas,monospace'); words(x, ['0:02'], 194, 37, 46, 0, '#12180f', 'Consolas,monospace'); }), color:0xb8b8b8})); lcd.position.set(0, .75, .71); ck.add(lcd); const bar = new THREE.Mesh(new THREE.BoxGeometry(3, .16, .5), std(0x4a4f57, .4)); bar.position.y = 1.6; bar.rotation.z = .07; ck.add(bar); ck.position.set(11.9, TABLE, -1.6); ck.rotation.y = -.95; cast.add(ck);
  cast.traverse(o => { o.castShadow = o.receiveShadow = true; }); live.add(cast);
  // light: a lamp over the table, the fire, and a little of the night outside
  const hemi = new THREE.HemisphereLight(0xffe2c4, 0x3a281c, .75), lamp = new THREE.SpotLight(0xffeed6, 3000, 0, .56, .75, 2), fire = new THREE.PointLight(0xff9450, 2500, 0, 2.4), night = new THREE.PointLight(0x7fa6dc, 160, 60, 1.8), fill = new THREE.DirectionalLight(0xffc890, .55);
  lamp.position.set(-5, 27, 7); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.camera.near = 14; lamp.shadow.camera.far = 40; lamp.shadow.bias = -.0006; lamp.shadow.normalBias = .02; lamp.shadow.radius = 5;
  fire.position.set(0, FLOOR + 8, -RZ + 10); night.position.set(-RX + 6, 0, -8); fill.position.set(0, 4, -10); live.add(hemi, lamp, lamp.target, fire, night, fill);
  const shade = new THREE.Group(); { const cord = cyl(shade, mat(0x14100c), .06, .06, 9, 0, 27.5, 0, 6), sg = new THREE.CylinderGeometry(1.6, 4.4, 2.8, 28, 1, true); put(shade, sg, new THREE.MeshLambertMaterial({color:0x1f4a38, side:THREE.DoubleSide, emissive:0x0c1f17}), 0, 22.4, 0); put(shade, new THREE.SphereGeometry(1, 14, 10), glow(0xfff0cf), 0, 21.6, 0); live.add(shade); }
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(ow - 1.4, oh + 1.5), fireM()); fl.position.set(0, FLOOR + oh / 2 + 1.6, -RZ + 4.4); live.add(fl); const fl2 = fl.clone(); fl2.scale.set(-.7, .72, 1); fl2.position.set(.8, FLOOR + 7.2, -RZ + 3); live.add(fl2);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(34, 26), new THREE.MeshBasicMaterial({map:tex('halo', 128, 128, x => { const q = x.createRadialGradient(64, 64, 2, 64, 64, 63); q.addColorStop(0, 'rgba(255,130,40,.5)'); q.addColorStop(.4, 'rgba(255,95,25,.16)'); q.addColorStop(1, 'rgba(255,80,20,0)'); x.fillStyle = q; x.fillRect(0, 0, 128, 128); }), transparent:true, depthWrite:false, blending:THREE.AdditiveBlending})); halo.position.set(0, FLOOR + 5, -RZ + 8.5); live.add(halo);
  const cf = new THREE.InstancedMesh(new THREE.SphereGeometry(.2, 8, 8).scale(1, 2.2, 1), glow(0xffd98a), flames.length), M = new THREE.Matrix4(); flames.forEach((p, i) => cf.setMatrixAt(i, M.makeTranslation(...p))); live.add(cf);
  // sparks from the fire
  const N = 26, pos = new Float32Array(N * 3), r = noise(83); for (let i = 0; i < N; i++) pos.set([(r() - .5) * 8, r(), r()], i * 3);
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); eg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, FLOOR, -RZ), 60);
  live.add(new THREE.Points(eg, new THREE.ShaderMaterial({uniforms:{t:TIME}, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, vertexShader:`uniform float t; varying float a; void main(){ float k = fract(position.y + t * (.1 + position.z * .12)); a = (1. - k) * step(.3, position.z); vec4 p = modelViewMatrix * vec4(position.x * (1. - k * .4) + sin(t * 2. + position.y * 40.) * .4, ${FLOOR}. + 1.5 + k * 10., ${-RZ}. + 3.5 + position.z * 2.5, 1.); gl_PointSize = 120. / -p.z; gl_Position = projectionMatrix * p; }`, fragmentShader:'varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(1., .55, .18, 1.) * smoothstep(.5, .1, d) * a; }'})));
  sc.add(bake(g));
  let flashAt = 14;
  return {sc, lamp, shade,
    light(k){ hemi.intensity = .75 * k; lamp.intensity = 3000 * (.55 + .45 * k); fill.intensity = .55 * k; night.intensity = 160 * k; this.k = k; this.step(TIME.value); }, k:1,
    step(t){   // everything that moves, from the clock alone
      TIME.value = t; fire.intensity = 2500 * (.4 + .6 * this.k) * (1 + .1 * Math.sin(t * 7.3) + .07 * Math.sin(t * 12.7 + 1) + .05 * Math.sin(t * 23.1)); halo.material.opacity = .85 + .15 * Math.sin(t * 6.1);
      if (t > flashAt + 1.2) flashAt = t + 16 + Math.random() * 26; const f = t - flashAt; FLASH.value = f > 0 && f < 1 ? Math.max(0, .55 * Math.exp(-f * 7) + (f > .22 ? .35 * Math.exp(-(f - .22) * 6) : 0)) : 0;   // far away, soft, and never more than one every 16 seconds
    }};
}

/* ---------- the board ---------- */
export const BOARDS = {   // light, dark, edge, letters. wood: a wooden board instead of a mat
  mat:{name:'Tournament mat', light:'#ece3cf', dark:'#3b4743', edge:'#ece3cf', ink:'#262d2b'},
  green:{name:'Club green', light:'#ece6d2', dark:'#3f6b4a', edge:'#ece6d2', ink:'#274330'},
  wood:{name:'Maple and walnut', light:'#d8b17c', dark:'#6b4024', edge:'#4a2a17', ink:'#e0bd8a', wood:true},
  blue:{name:'Night blue', light:'#dfe6ea', dark:'#3c5878', edge:'#22344a', ink:'#dfe6ea'},
  stripe:{name:'Striped ebony', light:'#e6c48c', dark:'#6b3a22', edge:'#2b1610', ink:'#e6c48c', wood:true, stripe:'#1a0c08'},
  framed:{name:'Old walnut', light:'#cda262', dark:'#5b3a26', edge:'#7a4a2a', ink:'#efcf98', line:'#2a150b', wood:true},
  rose:{name:'Rosewood and maple', light:'#e8bd80', dark:'#3a1716', edge:'#54271c', ink:'#e9bf8b', line:'#160707', wood:true},
  cafe:{name:'Caf\u00e9 table', light:'#e3b868', dark:'#7a4a2b', edge:'#96602f', ink:'#3d1f10', line:'#3a1a10', wood:true},
  own:{name:'Your colors', own:true}
};
const lum = h => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) / 255; };
export const HALF = 4.62;   // half of the board with its edge
export function boardPicture(c, b, letters, size){   // draws the whole board on a canvas
  c.width = c.height = size; const x = c.getContext('2d'), u = size / (HALF * 2), m = (HALF - 4) * u, r = noise(97);
  x.fillStyle = b.edge; x.fillRect(0, 0, size, size);
  const lines = (px, py, w, h, col, up) => { x.save(); x.beginPath(); x.rect(px, py, w, h); x.clip(); for (let i = 0; i < 26; i++){ x.globalAlpha = .05 + r() * .12; x.strokeStyle = r() < .7 ? col : '#ffe9c4'; x.lineWidth = size / 2048 * (1 + r() * 4); const q = r() * (up ? w : h), a = r() * 9 * size / 2048; x.beginPath(); for (let k = 0; k <= 1.01; k += .125){ const s = q + Math.sin(k * 5 + r() * .4 + i) * a; up ? x.lineTo(px + s, py + k * h) : x.lineTo(px + k * w, py + s); } x.stroke(); } x.restore(); };
  if (b.wood) for (let i = 0; i < 4; i++) i < 2 ? lines(0, i ? size - m : 0, size, m, '#1c0d05') : lines(i > 2 ? size - m : 0, 0, m, size, '#1c0d05', true);
  for (let i = 0; i < 64; i++){ const px = m + (i & 7) * u, py = m + (i >> 3) * u, li = ((i >> 3) + (i & 7)) % 2 === 0; x.fillStyle = li ? b.light : b.dark; x.fillRect(Math.floor(px), Math.floor(py), Math.ceil(u) + 1, Math.ceil(u) + 1); if (b.stripe && !li){ let q = r() * u * .1; while (q < u){ const h = u * (.03 + r() * .13), a = r() * 6; x.globalAlpha = .55 + r() * .4; x.fillStyle = b.stripe; x.save(); x.beginPath(); x.rect(px, py, u, u); x.clip(); x.beginPath(); for (let k = 0; k <= 8; k++) x.lineTo(px + k * u / 8, py + q + Math.sin(k * .5 + a) * u * .008); for (let k = 8; k >= 0; k--) x.lineTo(px + k * u / 8, py + q + h + Math.sin(k * .6 + a * 2) * u * .012); x.fill(); x.restore(); q += h + u * (.02 + r() * .09); } x.globalAlpha = 1; } if (b.wood) lines(px, py, u, u, li ? '#8a5a2c' : '#1f0f06'); }
  if (!b.wood){ x.globalAlpha = .035; for (let i = 0; i < 9000; i++){ x.fillStyle = r() < .5 ? '#000' : '#fff'; x.fillRect(r() * size, r() * size, 2, 2); } x.globalAlpha = 1; }   // vinyl is never quite even
  if (b.line){ x.strokeStyle = b.line; x.lineWidth = size / 700; for (const [p, q] of [[0, 0], [size, 0], [0, size], [size, size]]){ x.beginPath(); x.moveTo(p, q); x.lineTo(p ? size - m : m, q ? size - m : m); x.stroke(); } }   // the corners of a frame
  x.strokeStyle = b.line || (b.wood ? b.ink : b.dark); x.lineWidth = size / 2048 * (b.line ? 13 : b.wood ? 5 : 7); x.strokeRect(m, m, u * 8, u * 8);
  if (!letters) return c;
  x.fillStyle = b.ink; x.font = '700 ' + Math.round(u * .3) + 'px "Segoe UI",Inter,Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const put = (t, px, py, a) => { x.save(); x.translate(px, py); x.rotate(a); x.fillText(t, 0, size / 2048 * 6); x.restore(); };
  for (let i = 0; i < 8; i++){ const q = m + (i + .5) * u, f = 'abcdefgh'[i], n = String(8 - i); put(f, q, size - m / 2, 0); put(f, q, m / 2, Math.PI); put(n, m / 2, q, 0); put(n, size - m / 2, q, Math.PI); }
  return c;
}
export function makeBoard(aniso){
  const g = new THREE.Group(), cv = document.createElement('canvas'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshStandardMaterial({map:t, roughness:.72})); top.rotation.x = flat; top.position.y = .1; top.receiveShadow = true;
  const side = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 1, HALF * 2), new THREE.MeshStandardMaterial({roughness:.7})); side.castShadow = side.receiveShadow = true; g.add(top, side);
  g.userData.paint = (b, letters, size) => { boardPicture(cv, b, letters, size); t.dispose(); t.needsUpdate = true; top.material.roughness = b.wood ? .38 : .74; side.material.color.set(b.edge); g.userData.lift = b.wood ? .42 : .075; side.scale.y = g.userData.lift; side.position.y = .098 - g.userData.lift / 2; };
  return g;
}

/* ---------- what the pieces are made of ---------- */
const CLUB = {w:'#efe2c8', b:'#2c2e33', rough:.44};
export const FINISHES = {   // w, b: the colors of the two sides. No two of these should look alike, and one side is always clearly the lighter one
  set:{name:'As it was made'},   // the colors a set came with, see PIECES
  wood:{name:'Honey and walnut', w:'#d8a050', b:'#55301c', rough:.3, grain:.9},   // only offered for sets that are not made of wood
  metal:{name:'Gold and obsidian', w:'#eab545', b:'#2b2b36', rough:.22, metal:1},
  ice:{name:'Ice and midnight', w:'#c4e8fa', b:'#1b3f8f', rough:.14},
  red:{name:'Bone and blood', w:'#ebe3d0', b:'#981016', rough:.3},
  lava:{name:'Lava and coal', w:'#ff6a1c', b:'#27262b', rough:.34},
  slime:{name:'Slime and poison', w:'#a8e62e', b:'#5a1f96', rough:.2},
  candy:{name:'Bubblegum and teal', w:'#ff9cc6', b:'#0c6f70', rough:.26},
  jade:{name:'Jade and copper', w:'#86dcb0', b:'#9a4a20', rough:.24},
  own:{name:'Your colors', own:true, rough:.4}
};
/* The piece sets. file: in fps/models, made by pieces.py and sets.py. own: the colors a set was made in, board: the board it came with. Pictures for the settings page are in fps/models/sets */
export const PIECES = {
  club:{name:'Tournament', file:'set', own:CLUB},
  soviet:{name:'Soviet', file:'soviet', own:{w:'#c68640', b:'#17171b', rough:.24, grain:.8}, board:'stripe'},
  dubrovnik:{name:'Dubrovnik', file:'dubrovnik', own:{w:'#cc8a38', b:'#4a1812', rough:.28, grain:.8}, board:'framed'},
  antique:{name:'Antique', file:'antique', own:{w:'#cf8a4d', b:'#16161a', rough:.3, grain:1}, board:'rose'},
  cafe:{name:'Caf\u00e9', file:'cafe', own:{w:'#d9a955', b:'#15151a', rough:.26, grain:1}, board:'cafe'},
  old:{name:'The old ones', file:'pieces', own:CLUB}
};
export const finishOf = c => c.fin === 'set' ? PIECES[c.set].own : FINISHES[c.fin];
export const wooden = set => !!PIECES[set].own.grain;
export function finishNow(fin, set){   // the colors for a saved choice. The four wood colors became part of their sets, so those land on the nearest one that is left
  if (['soviet', 'dubrovnik', 'antique', 'cafe'].includes(fin)) fin = 'wood';
  return !Object.hasOwn(FINISHES, fin) || fin === 'wood' && wooden(set) ? 'set' : fin;
}
export function woody(m){   // gives a material wood grain that runs up the piece. m.userData.grain.value: how much, 0 is none
  const u = m.userData.grain = {value:0};
  m.onBeforeCompile = s => {
    s.uniforms.grain = u; s.vertexShader = 'varying vec3 vWood;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWood = position;');
    s.fragmentShader = 'varying vec3 vWood; uniform float grain;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (grain > 0.){ vec3 q = vWood; float a = sin(q.y * 2.3 + q.x * 3.) * .05, d = length(vec2(q.x + .55 + a, q.z * .8 - .2 + a * .6));   // rings around the middle of a tree, a little off the piece
        float ring = sin(d * 74. + sin(q.y * 4.) * .7), fine = sin(d * 310. + q.y * 5.); diffuseColor.rgb *= 1. + grain * (ring * .075 + fine * .03 + sin(d * 13. + q.y) * .05); }`);
  };
  return m;
}
