import * as THREE from 'three';
/* FPS Chess arenas. The space station is built in game.js from model files. The three here (graveyard, rooftop, library)
   are made of simple shapes and pictures drawn in the browser, so they add nothing to download and need no credits.

   Every arena is turned by half a circle around the middle and still looks the same, so neither side starts with an advantage.
   Players collide with plain boxes. layout() places those boxes, and dress() makes what you see in their place, at the same size.

   To add an arena: write a function like graveyard() below and list it in THEMES. Online, both players work out the arena
   from the same number, so changing THEMES or a layout means both need the new version (see NETV in game.js). */

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const cache = {};
const once = (k, make) => cache[k] || (cache[k] = make());
function tex(key, w, h, draw, rx = 0, ry = 0){   // a picture drawn once. rx, ry: how often it repeats
  return once('t:' + key, () => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    if (rx){ t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
    return t;
  });
}
const mat = (color, o = {}) => once('m:' + color + JSON.stringify(o), () => new THREE.MeshLambertMaterial({color, ...o}));
const matMap = (key, map, o = {}) => once('mm:' + key, () => new THREE.MeshLambertMaterial({map, ...o}));
const glow = (color, o = {}) => once('g:' + color + JSON.stringify(o), () => new THREE.MeshBasicMaterial({color, ...o}));
const glowMap = (key, map, o = {}) => once('gm:' + key, () => new THREE.MeshBasicMaterial({map, ...o}));
function noise(seed){ return () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; }; }   // the same pictures every time

/* Joins still objects that share a material into one, because every separate object costs a slow laptop time in every frame */
export function bake(root){
  root.updateMatrixWorld(true);
  const by = new Map(), out = new THREE.Group();
  root.traverse(o => { if (o.isMesh && o.visible){ if (Array.isArray(o.material)) return out.add(o.clone()); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(o); } });
  for (const [m, list] of by){
    let n = 0, ni = 0;
    for (const o of list){ const g = o.geometry; if (!g.attributes.normal) g.computeVertexNormals(); n += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = new Uint32Array(ni), v = V3(), nm = new THREE.Matrix3();
    let k = 0, q = 0;
    for (const o of list){
      const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; nm.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < P.count; i++){
        v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).toArray(pos, (k + i) * 3);
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(nor, (k + i) * 3);
        if (U){ uv[(k + i) * 2] = U.getX(i); uv[(k + i) * 2 + 1] = U.getY(i); }
      }
      const c = g.index ? g.index.count : P.count; for (let i = 0; i < c; i++) idx[q++] = k + (g.index ? g.index.getX(i) : i);
      k += P.count;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    out.add(new THREE.Mesh(g, m));
  }
  return out;
}

/* ---------- small building blocks ---------- */
function put(g, geo, m, x, y, z, ry = 0, rx = 0, rz = 0){ const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); g.add(o); return o; }
const box = (g, m, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) => put(g, new THREE.BoxGeometry(w, h, d), m, x, y, z, ry, rx, rz);   // x, y, z is the middle
const cyl = (g, m, r1, r2, h, x, y, z, seg = 12) => put(g, new THREE.CylinderGeometry(r1, r2, h, seg), m, x, y, z);
const plane = (g, m, w, h, x, y, z, ry = 0, rx = 0) => put(g, new THREE.PlaneGeometry(w, h), m, x, y, z, ry, rx);
function tiled(geo, s){   // the picture repeats every s metres on a box or plane, whatever its size
  const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv;
  for (let i = 0; i < P.count; i++){ const nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i)); U.setXY(i, (nx > .5 ? P.getZ(i) : P.getX(i)) / s, (ny > .5 ? P.getZ(i) : P.getY(i)) / s); }
  return geo;
}
function cell(geo, i, n){   // use only square i of an n by n picture
  const U = geo.attributes.uv, cx = i % n, cy = n - 1 - Math.floor(i / n); for (let k = 0; k < U.count; k++) U.setXY(k, (cx + U.getX(k)) / n, (cy + U.getY(k)) / n); return geo;
}
function sky(key, stops, paint){
  const t = tex('sky' + key, 1024, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); for (const [p, c] of stops) g.addColorStop(p, c); x.fillStyle = g; x.fillRect(0, 0, w, h); if (paint) paint(x, w, h); });
  const m = new THREE.Mesh(once('skyG', () => new THREE.SphereGeometry(90, 24, 16)), once('skyM' + key, () => new THREE.MeshBasicMaterial({map:t, side:THREE.BackSide, fog:false, depthWrite:false})));
  m.renderOrder = -1; return m;
}
const words = (x, lines, cx, cy, size, gap, color, font = 'Georgia,serif', max = 1e4) => { x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'bold ' + size + 'px ' + font; lines.forEach((l, i) => x.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * gap, max)); };
const mirrored = (add, list) => { for (const [x, z, hx, hz, h, kind] of list){ add(x, z, hx, hz, h, kind); add(-x, -z, hx, hz, h, kind); } };

/* ---------- graveyard ---------- */
const GRAVES = [['RIP', 'f7'], ['HERE LIES', 'THE QUEEN', 'left en prise'], ['KNIGHT', 'on the rim', 'was dim'], ['EN PASSANT', 'nobody', 'told him'], ['HE CASTLED', 'into it'], ['FREE PAWN', 'it was', 'not free'], ['BISHOP', 'taken from', 'behind'], ['PREMOVED', 'his own', 'funeral'], ['ROOK', 'never left', 'the corner']];
const graveyard = {
  name:'Graveyard', range:['tomb', 'crypt'],
  setup(sc){
    sc.background = new THREE.Color(0x1b2a3a); sc.fog = new THREE.Fog(0x243848, 14, 58);
    sc.add(new THREE.HemisphereLight(0xb9d4f2, 0x35422f, 2.6));
    const m = new THREE.DirectionalLight(0xcfe2ff, 2.4); m.position.set(-9, 12, -6); sc.add(m);
    for (const s of [-1, 1]){ const l = new THREE.PointLight(0xffa04a, 14, 11); l.position.set(s * 11, 2.2, s * 11); sc.add(l); }
    sc.add(sky('grave', [[0, '#0b1424'], [.35, '#1c3049'], [.5, '#3b5a6e'], [.52, '#243848'], [1, '#1b2a2a']], (x, w, h) => {
      const r = noise(7); for (let i = 0; i < 260; i++){ x.fillStyle = 'rgba(230,240,255,' + (.2 + r() * .7) + ')'; x.fillRect(Math.floor(r() * w), Math.floor(r() * h * .42), 1, 1); }
      const mx = w * .3, my = h * .27, g = x.createRadialGradient(mx, my, 18, mx, my, 110); g.addColorStop(0, 'rgba(220,235,255,.55)'); g.addColorStop(1, 'rgba(220,235,255,0)'); x.fillStyle = g; x.fillRect(mx - 110, my - 110, 220, 220);
      x.fillStyle = '#eef4ff'; x.beginPath(); x.arc(mx, my, 24, 0, 7); x.fill(); x.fillStyle = '#cfdaea'; for (const [a, b, q] of [[-8, -6, 5], [7, 3, 7], [-4, 10, 4], [10, -10, 3]]){ x.beginPath(); x.arc(mx + a, my + b, q, 0, 7); x.fill(); }
    }));
  },
  shell(g, P){
    const grass = tex('grass', 256, 256, (x, w, h) => {
      for (let i = 0; i < 4; i++){ x.fillStyle = i % 3 ? '#4c6040' : '#3a4c36'; x.fillRect(i % 2 * 128, (i >> 1) * 128, 128, 128); }
      const r = noise(11); for (let i = 0; i < 2600; i++){ x.fillStyle = ['#5d7549', '#334330', '#6b7f55', '#2c3a2a'][Math.floor(r() * 4)]; x.globalAlpha = .55; x.fillRect(r() * w, r() * h, 1.5, 2 + r() * 5); }
    }, 1, 1), gm = matMap('grass', grass), stone = mat(0x8a9198), dark = mat(0x3c4348), iron = mat(0x20262b), bark = mat(0x3d3129);
    put(g, tiled(new THREE.BoxGeometry(110, .02, 110), 4), gm, 0, -.01, 0);
    // a real path from side to side
    const path = matMap('path', tex('path', 128, 128, (x) => { x.fillStyle = '#5c5a50'; x.fillRect(0, 0, 128, 128); const r = noise(5); for (let i = 0; i < 90; i++){ x.fillStyle = ['#787468', '#67645a', '#8a8578', '#4d4b43'][Math.floor(r() * 4)]; x.beginPath(); x.ellipse(r() * 128, r() * 128, 5 + r() * 8, 4 + r() * 5, r() * 3, 0, 7); x.fill(); } }, 1, 1));
    put(g, tiled(new THREE.BoxGeometry(2, .02, 24), 2), path, 0, .005, 0);
    const fence = once('fenceM', () => new THREE.MeshLambertMaterial({map:tex('fence', 128, 256, (x) => { x.fillStyle = '#2a3238'; for (const px of [16, 48, 80, 112]){ x.fillRect(px - 4, 34, 8, 222); x.beginPath(); x.moveTo(px, 2); x.lineTo(px + 10, 34); x.lineTo(px - 10, 34); x.fill(); } x.fillRect(0, 62, 128, 9); x.fillRect(0, 214, 128, 9); }, 1, 1), alphaTest:.5, side:THREE.DoubleSide}));
    for (const [x, z, ry] of [[0, -12.2, 0], [0, 12.2, 0], [-12.2, 0, Math.PI / 2], [12.2, 0, Math.PI / 2]]){ const p = new THREE.PlaneGeometry(24.4, 2.2), U = p.attributes.uv; for (let i = 0; i < U.count; i++) U.setX(i, U.getX(i) * 22); put(g, p, fence, x, 1.1, z, ry); }
    for (let i = -1; i <= 1; i++) for (const s of [-1, 1]) for (const [x, z] of [[i * 12.2, s * 12.2], [s * 12.2, i * 12.2]]){ if (i && z < 0 === x < 0 && Math.abs(x) === Math.abs(z) && s > 0) continue; box(g, stone, .7, 2.6, .7, x, 1.3, z); box(g, dark, .9, .16, .9, x, 2.66, z); }
    for (const s of [-1, 1]){ put(g, new THREE.SphereGeometry(.17, 8, 6), glow(0xffb45e), s * 11, 1.9, s * 11); box(g, iron, .1, 1.7, .1, s * 11, .85, s * 11); box(g, iron, .42, .06, .42, s * 11, 2.14, s * 11); box(g, iron, .42, .06, .42, s * 11, 1.68, s * 11); }
    const r = noise(23);   // graves and dead trees outside the fence, for company
    for (let i = 0; i < 34; i++){ const a = r() * 6.28, d = 15 + r() * 15; tomb(g, Math.cos(a) * d, Math.sin(a) * d, .5 + r() * .3, .16, 1 + r() * .8, r() * 3, -1); }
    for (let i = 0; i < 9; i++){ const a = i / 9 * 6.28 + r() * .4, d = 15.5 + r() * 9; tree(g, bark, Math.cos(a) * d, Math.sin(a) * d, 4.5 + r() * 3, r); }
    if (P.k) for (const s of [-1, 1]) put(g, P.k, stone, s * 5, 0, s * 13.6).scale.setScalar(4.2);   // two stone kings keep watch
  },
  layout(rnd, add){
    const j = () => (rnd() - .5) * 1.1;
    if (rnd() < .6) add(0, 0, 1.5, 1.2, 2.5, 'crypt'); else mirrored(add, [[1.6, 1.1, .75, .75, 2.4, 'statue']]);
    mirrored(add, [[-7.6 + j(), -1.6 + j(), .7, .2, 1.45, 'tomb'], [-4 + j(), -4.2 + j(), .75, .2, 1.6, 'tomb'], [3.4 + j(), -5.2 + j(), .7, .2, 1.45, 'tomb'], [8.2 + j(), -4.4 + j(), .5, .3, 2.2, 'cross'], [5.6 + j(), -1.4 + j(), .8, .22, 1.7, 'tomb'], [-.4 + j(), -5.4 + j() / 2, .75, .22, 1.35, 'tomb']]);
  },
  dress(g, kind, b, P, n){
    const stone = mat(0x99a1a8), dark = mat(0x4b5359);
    if (kind === 'tomb') return tomb(g, b.x, b.z, b.hx, b.hz, b.h, 0, n);
    if (kind === 'cross'){ box(g, stone, b.hx * 2, .35, b.hz * 2 + .2, b.x, .175, b.z); box(g, stone, .34, b.h - .3, .3, b.x, b.h / 2 + .15, b.z); box(g, stone, b.hx * 2, .34, .3, b.x, b.h * .68, b.z); return; }
    if (kind === 'statue'){ box(g, dark, b.hx * 2, .5, b.hz * 2, b.x, .25, b.z); box(g, stone, b.hx * 1.7, .2, b.hz * 1.7, b.x, .6, b.z); const q = P.q || P.k; if (q){ const o = put(g, q, stone, b.x, .7, b.z); q.computeBoundingBox(); const s = q.boundingBox.getSize(V3()); o.scale.set(b.hx * 1.8 / s.x, (b.h - .6) / s.y, b.hz * 1.8 / s.z); } else cyl(g, stone, .5, .7, b.h - .7, b.x, b.h / 2 + .35, b.z); return; }
    // crypt: walls, corner posts, a roof and a door on both sides
    const w = b.hx * 2, d = b.hz * 2; box(g, stone, w - .2, b.h - .3, d - .2, b.x, (b.h - .3) / 2, b.z); box(g, dark, w, .22, d, b.x, .11, b.z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, dark, .28, b.h - .3, .28, b.x + sx * (b.hx - .14), (b.h - .3) / 2, b.z + sz * (b.hz - .14));
    box(g, dark, w + .3, .2, d + .3, b.x, b.h - .2, b.z);
    const roof = new THREE.CylinderGeometry(.01, 1, .8, 4, 1); roof.rotateY(Math.PI / 4); put(g, roof, stone, b.x, b.h + .3, b.z).scale.set((b.hx + .1) * 1.42, 1, (b.hz + .1) * 1.42);
    for (const s of [-1, 1]){ box(g, mat(0x23282c), .8, 1.7, .06, b.x, 1, b.z + s * (b.hz - .08)); plane(g, matMap('cryptSign', tex('cryptSign', 256, 64, (x, W, H) => { x.fillStyle = '#7d868d'; x.fillRect(0, 0, W, H); words(x, ['BAD BISHOPS'], W / 2, H / 2 + 2, 34, 0, '#1d2226', 'Georgia,serif', 240); })), 1.5, .36, b.x, 2.05, b.z + s * (b.hz - .04), s > 0 ? 0 : Math.PI); }
  }
};
function tomb(g, x, z, hx, hz, h, ry, n, jokes = GRAVES, key = 'graves'){   // n: which joke. -1 = too far away to read. jokes: nine of them
  const m = mat(n % 2 ? 0x8b939a : 0x9aa19c), t = new THREE.Group(), r = hx * .92, body = h - r * .7;
  box(t, m, hx * 2, .18, hz * 2 + .16, 0, .09, 0); box(t, m, r * 2, body, hz * 1.7, 0, body / 2, 0);
  const top = new THREE.CylinderGeometry(r, r, hz * 1.7, 14, 1, false, Math.PI / 2, Math.PI); top.rotateX(Math.PI / 2); put(t, top, m, 0, body, 0).scale.y = .7;
  if (n >= 0){
    const w = matMap(key, tex(key, 768, 768, (c) => { jokes.forEach((l, i) => { const cx = i % 3 * 256 + 128, cy = Math.floor(i / 3) * 256 + 128; words(c, l, cx, cy, l[0].length < 5 ? 78 : 40, l[0].length < 5 ? 84 : 56, '#20262a', 'Georgia,serif', 236); }); }), {transparent:true, depthWrite:false});
    for (const s of [0, 1]){ const p = cell(new THREE.PlaneGeometry(r * 1.8, r * 1.8), n % 9, 3); put(t, p, w, 0, h * .56, (s ? -1 : 1) * (hz * .85 + .012), s ? Math.PI : 0); }
  }
  t.position.set(x, 0, z); t.rotation.y = ry; g.add(t);
}
function tree(g, m, x, z, h, r){
  const t = new THREE.Group(), limb = (px, py, pz, len, rad, ry, rz, n) => {
    const o = new THREE.Group(); o.position.set(px, py, pz); o.rotation.set(0, ry, rz, 'YXZ'); cyl(o, m, rad * .55, rad, len, 0, len / 2, 0, 5);
    if (n) for (let i = 0; i < 3; i++) o.add(limb(0, len * (.55 + i * .2), 0, len * (.6 - i * .08), rad * .5, i * 2.1 + r() * 1.5, .6 + r() * .5, n - 1));
    return o;
  };
  t.add(limb(0, 0, 0, h * .6, .28, r() * 6, .06, 2)); t.position.set(x, 0, z); g.add(t);
}

/* ---------- rooftop ---------- */
const rooftop = {
  name:'Rooftop', range:['ac', 'tank'],
  setup(sc){
    sc.background = new THREE.Color(0xe58a5a); sc.fog = new THREE.Fog(0xc9766a, 30, 100);
    sc.add(new THREE.HemisphereLight(0xffd9c4, 0x5a4a63, 2.6));
    const d = new THREE.DirectionalLight(0xffc890, 3); d.position.set(-12, 7, -9); sc.add(d);
    sc.add(sky('roof', [[0, '#2b2a5a'], [.25, '#6b3f7d'], [.4, '#d9687a'], [.5, '#ffb066'], [.56, '#c9766a'], [1, '#4a3350']], (x, w, h) => {
      const sx = w * .35, sy = h * .47, g = x.createRadialGradient(sx, sy, 10, sx, sy, 150); g.addColorStop(0, 'rgba(255,244,200,.95)'); g.addColorStop(.2, 'rgba(255,214,140,.6)'); g.addColorStop(1, 'rgba(255,200,120,0)'); x.fillStyle = g; x.fillRect(sx - 150, sy - 150, 300, 300);
      const r = noise(3); for (let i = 0; i < 16; i++){ x.fillStyle = 'rgba(255,205,180,.16)'; x.beginPath(); x.ellipse(r() * w, h * (.18 + r() * .24), 50 + r() * 90, 4 + r() * 7, 0, 0, 7); x.fill(); }
    }));
  },
  shell(g, P){
    const floor = tex('roofFloor', 256, 256, (x, w, h) => { for (let i = 0; i < 4; i++){ x.fillStyle = i % 3 ? '#8d8791' : '#77717d'; x.fillRect(i % 2 * 128, (i >> 1) * 128, 128, 128); } const r = noise(9); for (let i = 0; i < 1500; i++){ x.fillStyle = r() < .5 ? '#9d97a1' : '#645f6b'; x.globalAlpha = .5; x.fillRect(r() * w, r() * h, 2, 2); } x.globalAlpha = 1; x.strokeStyle = '#5e5965'; x.lineWidth = 3; x.strokeRect(0, 0, 128, 128); x.strokeRect(128, 128, 128, 128); x.strokeRect(0, 128, 128, 128); x.strokeRect(128, 0, 128, 128); }, 1, 1);
    put(g, tiled(new THREE.BoxGeometry(25, .4, 25), 4), matMap('roofFloor', floor), 0, -.2, 0);
    const pad = matMap('pad', tex('pad', 512, 512, (x) => { x.strokeStyle = '#ffd45e'; x.lineWidth = 18; x.beginPath(); x.arc(256, 256, 236, 0, 7); x.stroke(); words(x, ['\u265E\uFE0E'], 256, 280, 340, 0, '#f3ead8', 'serif'); }), {transparent:true, depthWrite:false});
    plane(g, pad, 7, 7, 0, .012, 0, 0, -Math.PI / 2);
    const wall = mat(0x9c6b5a), cap = mat(0xd8cabd), metal = mat(0x7d858f);
    for (const [x, z, w, d] of [[0, -12.3, 25, .5], [0, 12.3, 25, .5], [-12.3, 0, .5, 25], [12.3, 0, .5, 25]]){ box(g, wall, w, 1.1, d, x, .45, z); box(g, cap, w + .16, .12, d + .16, x, 1.05, z); }
    box(g, wall, 25, 40, 25, 0, -20.45, 0);
    // the city: towers with lit windows
    const win = glowMap('win', tex('win', 128, 256, (x) => { x.fillStyle = '#3d2f4c'; x.fillRect(0, 0, 128, 256); const r = noise(31); for (let i = 0; i < 8; i++) for (let j = 0; j < 16; j++){ x.fillStyle = r() < .42 ? ['#ffd98a', '#ffc36a', '#ffe9b8'][Math.floor(r() * 3)] : '#57466a'; x.fillRect(i * 16 + 4, j * 16 + 4, 8, 9); } }, 1, 1)), top = mat(0x4a3b58), r = noise(17);
    for (let i = 0; i < 46; i++){ const a = i / 46 * 6.283 + r() * .1, d = 24 + r() * 34, w = 5 + r() * 6, h = 22 + r() * (d > 38 ? 32 : 17), x = Math.cos(a) * d, z = Math.sin(a) * d, ry = r() * .5; put(g, tiled(new THREE.BoxGeometry(w, h, w), 8), win, x, h / 2 - 24, z, ry); box(g, top, w * 1.02, .5, w * 1.02, x, h - 23.8, z, ry); if (r() < .4) box(g, top, w * .4, 2, w * .4, x, h - 23, z, ry); if (r() < .3) box(g, top, .14, 5, .14, x, h - 21, z); }
    // two signs that are not helping
    const sign = (key, a, b, c) => glowMap(key, tex(key, 512, 256, (x, w, h) => { x.fillStyle = '#231a33'; x.fillRect(0, 0, w, h); x.strokeStyle = c; x.lineWidth = 10; x.strokeRect(12, 12, w - 24, h - 24); x.shadowColor = c; x.shadowBlur = 18; words(x, [a], w / 2, h * .4, 84, 0, c, 'Arial,sans-serif', 450); words(x, [b], w / 2, h * .73, 38, 0, '#fff', 'Arial,sans-serif', 450); }));
    for (const [s, m] of [[1, sign('sg1', 'MATE IN 1', 'you will not find it', '#ff6fae')], [-1, sign('sg2', 'HANG IN THERE', 'your rook already is', '#6fe3ff')]]){ plane(g, m, 9, 4.5, s * 5, 5.2, s * -15.5, s > 0 ? 0 : Math.PI); for (const q of [-3.5, 3.5]) box(g, metal, .25, 9, .25, s * 5 + q, 2, s * -15.7); }
    for (const s of [-1, 1]){ cyl(g, metal, .09, .09, 3, s * 11.4, 1.5, s * -11.4, 6); put(g, new THREE.SphereGeometry(.12, 8, 6), glow(0xff5a4a), s * 11.4, 3.05, s * -11.4); for (let i = 0; i < 4; i++) box(g, metal, .9 - i * .15, .04, .04, s * 11.4, 1.6 + i * .35, s * -11.4); }
  },
  layout(rnd, add){
    const j = () => (rnd() - .5) * 1.2, f = rnd() < .5 ? 1 : -1;
    if (rnd() < .5) add(0, 0, 1.4, 1.4, 2.5, 'stairs'); else mirrored(add, [[f * .6, 2.2, 1.2, .6, 1.5, 'ac']]);
    mirrored(add, [[f * -7.4 + j(), -3.6 + j(), 1.1, .7, 1.35, 'ac'], [f * 5.4 + j(), -3 + j(), .95, .95, 2.9, 'tank'], [f * -3 + j(), -5.3 + j() / 2, .9, .6, 1.3, 'ac'], [f * 8.6 + j(), -.8 + j(), .4, .4, 2, 'vent'], [f * 1.6 + j(), -5.2 + j() / 2, .4, .4, 1.7, 'vent']]);
  },
  dress(g, kind, b){
    const metal = mat(0xb4bac2), dark = mat(0x5a606b), brick = mat(0xa8604c);
    if (kind === 'ac'){
      box(g, metal, b.hx * 2 - .06, b.h - .15, b.hz * 2 - .06, b.x, b.h / 2, b.z); box(g, dark, b.hx * 2, .15, b.hz * 2, b.x, .075, b.z); box(g, dark, b.hx * 2, .08, b.hz * 2, b.x, b.h - .04, b.z);
      const fan = matMap('fan', tex('fan', 128, 128, (x) => { x.fillStyle = '#9aa1ab'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#2c3038'; x.beginPath(); x.arc(64, 64, 56, 0, 7); x.fill(); x.fillStyle = '#6b727d'; for (let i = 0; i < 5; i++){ x.save(); x.translate(64, 64); x.rotate(i * 1.2566); x.beginPath(); x.ellipse(28, 0, 25, 10, .4, 0, 7); x.fill(); x.restore(); } x.strokeStyle = '#c6ccd4'; x.lineWidth = 2; for (const q of [18, 32, 46, 56]){ x.beginPath(); x.arc(64, 64, q, 0, 7); x.stroke(); } }));
      const s = Math.min(b.h - .35, b.hx - .1); for (const f of [-1, 1]) for (const q of [-.5, .5]) plane(g, fan, s, s, b.x + q * b.hx, b.h / 2, b.z + f * (b.hz - .02), f > 0 ? 0 : Math.PI); return;
    }
    if (kind === 'tank'){ const wood = mat(0x9b6a48), r = b.hx; box(g, dark, r * 1.8, .7, r * 1.8, b.x, .35, b.z); cyl(g, wood, r * 1.06, r * 1.1, b.h - 1.2, b.x, .7 + (b.h - 1.2) / 2, b.z, 16); for (const y of [1, 1.6, 2.2]) cyl(g, dark, r * 1.12, r * 1.12, .07, b.x, y, b.z, 16); cyl(g, dark, .05, r * 1.2, .55, b.x, b.h - .22, b.z, 16); return; }
    if (kind === 'vent'){ const w = b.hx * 2; box(g, metal, w * .8, b.h - .4, w * .8, b.x, (b.h - .4) / 2, b.z); box(g, dark, w, .16, w, b.x, .08, b.z); for (let i = 0; i < 3; i++) box(g, dark, w * (1 - i * .12), .07, w * (1 - i * .12), b.x, b.h - .4 + i * .15, b.z); return; }
    // the stairs back down, which you may not take
    box(g, brick, b.hx * 2 - .1, b.h - .15, b.hz * 2 - .1, b.x, (b.h - .15) / 2, b.z); box(g, dark, b.hx * 2 + .2, .16, b.hz * 2 + .2, b.x, b.h - .08, b.z);
    const door = matMap('door', tex('door', 128, 256, (x) => { x.fillStyle = '#3f6b63'; x.fillRect(0, 0, 128, 256); x.strokeStyle = '#2b4b45'; x.lineWidth = 8; x.strokeRect(4, 4, 120, 252); x.fillStyle = '#f3ead8'; x.fillRect(14, 50, 100, 62); words(x, ['NO', 'RESIGNING'], 64, 82, 17, 24, '#a02b2b', 'Arial,sans-serif', 92); x.fillStyle = '#d6b25a'; x.beginPath(); x.arc(108, 150, 7, 0, 7); x.fill(); }));
    for (const f of [-1, 1]) plane(g, door, 1, 2, b.x, 1, b.z + f * (b.hz - .03), f > 0 ? 0 : Math.PI);
  }
};

/* ---------- library ---------- */
const books = () => tex('books', 512, 512, (x, w, h) => {
  x.fillStyle = '#2a1a10'; x.fillRect(0, 0, w, h); const r = noise(41), C = ['#8c2f2b', '#2f5d50', '#2e4a78', '#b98a3a', '#6b3f6e', '#4d5a2f', '#9a5a34', '#d9cba8', '#38393f', '#7a2242'];
  for (let s = 0; s < 4; s++){
    let px = 4; const base = (s + 1) * 128 - 12;
    while (px < w - 8){
      const bw = 9 + r() * 15, bh = 78 + r() * 32, c = C[Math.floor(r() * C.length)]; if (r() < .05){ px += 14 + r() * 16; continue; }
      x.fillStyle = c; x.fillRect(px, base - bh, bw, bh); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(px + bw - 2.5, base - bh, 2.5, bh); x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(px, base - bh, 2, bh);
      x.fillStyle = '#e8cf8a'; x.globalAlpha = .8; x.fillRect(px + 2, base - bh + 10, bw - 5, 3); x.fillRect(px + 2, base - 20, bw - 5, 3); if (r() < .5) x.fillRect(px + bw / 2 - 1.5, base - bh * .7, 3, bh * .35); x.globalAlpha = 1; px += bw + 1;
    }
    x.fillStyle = '#6b4427'; x.fillRect(0, base, w, 12); x.fillStyle = '#8a5a35'; x.fillRect(0, base, w, 3);
  }
}, 1, 1);
const library = {
  name:'Library', range:['desk', 'shelf'], quiet:true,   // quiet: somebody minds the noise
  setup(sc){
    sc.background = new THREE.Color(0x2a1c14); sc.fog = new THREE.Fog(0x2a1c14, 22, 60);
    sc.add(new THREE.HemisphereLight(0xffe6c4, 0x6a4a34, 2.5));
    const d = new THREE.DirectionalLight(0xfff0d8, 1.5); d.position.set(4, 12, 6); sc.add(d);
    for (const s of [-1, 1]){ const l = new THREE.PointLight(0xffc27a, 26, 17); l.position.set(s * 5, 4.2, s * 5); sc.add(l); }
  },
  shell(g){
    const wood = mat(0x7a4d2e), darkWood = mat(0x4f301c), brass = mat(0xc9a14a), bk = matMap('books', books());
    const planks = tex('planks', 256, 256, (x, w, h) => { const r = noise(13); for (let i = 0; i < 8; i++){ let y = -r() * 120; while (y < h){ const l = 90 + r() * 90; x.fillStyle = ['#8a5c39', '#7d5232', '#946441', '#744a2c'][Math.floor(r() * 4)]; x.fillRect(i * 32, y, 31, l - 1.5); y += l; } } x.globalAlpha = .12; x.fillStyle = '#2a170b'; for (let i = 0; i < 220; i++) x.fillRect(r() * w, r() * h, 1, 12 + r() * 40); }, 1, 1);
    put(g, tiled(new THREE.BoxGeometry(25, .1, 25), 4), matMap('planks', planks), 0, -.05, 0);
    const rug = matMap('rug', tex('rug', 512, 512, (x) => { x.fillStyle = '#5b1f27'; x.fillRect(0, 0, 512, 512); x.strokeStyle = '#d3a955'; x.lineWidth = 8; x.strokeRect(18, 18, 476, 476); x.lineWidth = 3; x.strokeRect(34, 34, 444, 444); for (let i = 0; i < 64; i++){ x.fillStyle = (i + (i >> 3)) % 2 ? '#7c2d34' : '#d8bd8c'; x.fillRect(56 + i % 8 * 50, 56 + (i >> 3) * 50, 50, 50); } }));
    plane(g, rug, 9, 9, 0, .01, 0, 0, -Math.PI / 2);
    for (const [x, z, ry] of [[0, -12.1, 0], [0, 12.1, Math.PI], [-12.1, 0, Math.PI / 2], [12.1, 0, -Math.PI / 2]]){
      const w = new THREE.Group(), p = new THREE.PlaneGeometry(24.2, 4.4), U = p.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 9.7, U.getY(i) * 1.75 + .25);
      put(w, p, bk, 0, 2.4, 0); box(w, wood, 24.2, .3, .3, 0, .15, .1); box(w, darkWood, 24.2, 1.7, .4, 0, 5.4, 0); box(w, brass, 24.2, .05, .46, 0, 4.6, .02);
      for (let i = -3; i <= 3; i++){ box(w, darkWood, .26, 4.7, .34, i * 4, 2.35, .06); box(w, brass, .3, .06, .38, i * 4, 4.5, .06); }
      w.position.set(x, 0, z); w.rotation.y = ry; g.add(w);
    }
    put(g, new THREE.BoxGeometry(25, .1, 25), mat(0x5a3d29), 0, 6.25, 0); for (let i = -2; i <= 2; i++){ box(g, darkWood, 25, .35, .35, 0, 6.05, i * 5); box(g, darkWood, .35, .35, 25, i * 5, 6.05, 0); }
    for (const s of [-1, 1]){ cyl(g, brass, .03, .03, 1.4, s * 5, 5.4, s * 5, 6); cyl(g, brass, .8, .8, .08, s * 5, 4.7, s * 5, 16); for (let i = 0; i < 6; i++) put(g, new THREE.SphereGeometry(.12, 8, 6), glow(0xffe2a8), s * 5 + Math.cos(i * 1.047) * .75, 4.86, s * 5 + Math.sin(i * 1.047) * .75); }
    const sign = (k, l, s) => matMap(k, tex(k, 512, 192, (x, w, h) => { x.fillStyle = '#f1e4c6'; x.fillRect(0, 0, w, h); x.strokeStyle = '#5b1f27'; x.lineWidth = 10; x.strokeRect(10, 10, w - 20, h - 20); words(x, [l], w / 2, h * .4, 64, 0, '#5b1f27', 'Georgia,serif', 450); words(x, [s], w / 2, h * .74, 32, 0, '#3a2a1e', 'Georgia,serif', 450); }));
    plane(g, sign('q1', 'QUIET PLEASE', 'use a suppressor'), 4, 1.5, 0, 5.4, -11.85); plane(g, sign('q2', 'NO SHOOTING', 'on weekdays'), 4, 1.5, 0, 5.4, 11.85, Math.PI);
    for (const s of [-1, 1]){ cyl(g, darkWood, .3, .4, .7, s * -11, .35, s * 11, 8); put(g, new THREE.SphereGeometry(.5, 16, 12), matMap('globe', tex('globe', 256, 128, (x) => { x.fillStyle = '#3f7896'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#b9a25e'; const r = noise(29); for (let i = 0; i < 16; i++){ x.beginPath(); x.ellipse(r() * 256, 20 + r() * 88, 12 + r() * 24, 7 + r() * 14, r() * 3, 0, 7); x.fill(); } })), s * -11, 1.25, s * 11); }
  },
  layout(rnd, add){
    const j = () => (rnd() - .5) * .9, f = rnd() < .5 ? 1 : -1;
    if (rnd() < .5){ add(0, 0, 1.6, .75, .95, 'desk'); mirrored(add, [[f * -5.8 + j(), -2.7 + j(), 2.5, .4, 2.6, 'shelf'], [f * 5.2 + j(), -4.6 + j(), 2, .4, 2.6, 'shelf'], [f * -.6 + j(), -5 + j(), .9, .4, 1.4, 'cards'], [f * 9 + j() / 2, -.6 + j(), .4, 1.3, 2.6, 'shelf']]); }
    else { add(0, 0, .4, 2.4, 2.6, 'shelf'); mirrored(add, [[f * -4.6 + j(), -1.8 + j(), .4, 2.2, 2.6, 'shelf'], [f * 8.4 + j(), -3 + j(), .4, 2, 2.6, 'shelf'], [f * 3.4 + j(), -4.8 + j(), 1.4, .7, .95, 'desk'], [f * -8.6 + j(), -5.4 + j() / 2, .9, .4, 1.4, 'cards']]); }
  },
  dress(g, kind, b, P, n){
    const wood = mat(0x8a5834), darkWood = mat(0x553420), brass = mat(0xc9a14a), w = b.hx * 2, d = b.hz * 2;
    if (kind === 'desk'){
      box(g, wood, w, .1, d, b.x, b.h - .05, b.z); box(g, darkWood, w - .2, b.h - .1, d - .3, b.x, (b.h - .1) / 2, b.z); for (const f of [-1, 1]) box(g, wood, .3, b.h - .1, d - .06, b.x + f * (b.hx - .2), (b.h - .1) / 2, b.z);
      const C = [0x8c2f2b, 0x2f5d50, 0x2e4a78]; for (let i = 0; i < 3; i++) box(g, mat(C[(i + n) % 3]), .42, .08, .3, b.x - b.hx * .5, b.h + .04 + i * .08, b.z + .05, i * .35);
      cyl(g, brass, .13, .15, .04, b.x + b.hx * .5, b.h + .02, b.z); cyl(g, brass, .02, .02, .34, b.x + b.hx * .5, b.h + .2, b.z, 6); put(g, new THREE.CylinderGeometry(.09, .2, .14, 12), glow(0x4fae7c), b.x + b.hx * .5, b.h + .42, b.z); return;
    }
    if (kind === 'cards'){
      box(g, darkWood, w, b.h, d, b.x, b.h / 2, b.z); box(g, wood, w + .08, .08, d + .08, b.x, b.h - .04, b.z);
      const dr = matMap('drawers', tex('drawers', 256, 256, (x) => { x.fillStyle = '#7a4d2e'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 24; i++){ const px = i % 4 * 64, py = Math.floor(i / 4) * 42.6; x.fillStyle = '#93613c'; x.fillRect(px + 4, py + 4, 56, 35); x.fillStyle = '#efe3c4'; x.fillRect(px + 17, py + 9, 30, 11); x.fillStyle = '#d6b25a'; x.fillRect(px + 26, py + 25, 12, 6); } }));
      for (const f of [-1, 1]) plane(g, dr, w - .08, b.h - .16, b.x, b.h / 2 - .02, b.z + f * (b.hz + .005), f > 0 ? 0 : Math.PI); return;
    }
    const ax = b.hx >= b.hz, len = ax ? w : d, th = ax ? d : w, s = new THREE.Group(), bk = matMap('books', books());   // a bookcase, full on both sides
    box(s, darkWood, len - .04, b.h - .02, th - .1, 0, b.h / 2, 0);
    for (const f of [-1, 1]){ const p = new THREE.PlaneGeometry(len - .16, b.h - .3), U = p.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * len / 2.5 + n * .37, U.getY(i)); put(s, p, bk, 0, b.h / 2 + .03, f * (th / 2 - .03), f > 0 ? 0 : Math.PI); box(s, wood, .1, b.h, th, f * (len / 2 - .05), b.h / 2, 0); }
    box(s, wood, len + .06, .12, th + .06, 0, b.h - .06, 0); box(s, wood, len + .04, .16, th + .04, 0, .08, 0);
    s.position.set(b.x, 0, b.z); if (!ax) s.rotation.y = Math.PI / 2; g.add(s);
  }
};

/* the space station's view: stars and somebody's planet */
export const spaceSky = () => sky('space', [[0, '#070b16'], [.5, '#121a2e'], [1, '#070b16']], (x, w, h) => {
  const r = noise(3); for (let i = 0; i < 420; i++){ x.fillStyle = 'rgba(225,235,255,' + (.25 + r() * .75) + ')'; x.fillRect(Math.floor(r() * w), Math.floor(r() * h * .6), 1, 1); }
  for (const [px, py, q, a, b] of [[w * .27, h * .33, 46, '#e08a5a', '#54264a'], [w * .74, h * .27, 22, '#8fd3e8', '#1f4a78']]){ const g = x.createLinearGradient(px - q, py - q, px + q, py + q); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.beginPath(); x.arc(px, py, q, 0, 7); x.fill(); }
});

export const THEMES = {graveyard, rooftop, library};
/* Fills a scene with a theme. P: the chess piece shapes by letter, addBox: from game.js, makes the box players collide with */
export function buildTheme(key, sc, rnd, addBox, P, range, t = THEMES[key]){   // t: the big maps bring their own
  const g = new THREE.Group(), made = []; t.setup(sc);
  const ready = 'kq'.split('').every(k => P[k]);
  let shell = cache['shell:' + key];
  if (!shell){ const s = new THREE.Group(); t.shell(s, P); shell = bake(s); if (ready) cache['shell:' + key] = shell; }   // without the piece shapes the statues are missing, so try again next time
  shell.userData.keep = true; sc.add(shell);
  const add = (x, z, hx, hz, h, kind) => { const b = addBox(x, z, hx, hz, h, 0x888888); b.mesh.visible = false; t.dress(g, kind, b, P, made.length); made.push(b); };
  if (range){ add(-7, 3, 1.1, .7, 1.1, t.range[0]); add(7, 3, .95, .95, 2.4, t.range[1]); } else t.layout(rnd, add);
  sc.add(bake(g));
  return t;
}
/* the same building blocks, for the room around the board (room.js) */
export { mirrored, sky, tex, mat, matMap, glow, glowMap, noise, put, box, cyl, plane, tiled, words, books, tomb, tree };
