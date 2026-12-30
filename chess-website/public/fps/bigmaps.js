import * as THREE from 'three';
import { mirrored, tex, mat, matMap, noise, put, box, cyl, plane, tiled, words, books, sky, glow, tomb, tree } from './arenas.js';
/* FPS Chess: maps for more than two. They work like the arenas in arenas.js, with a few extras:
     half    half the width of the floor
     flags   where the flags stand, from the blue side to the red side
     gear    jump pads [x, z, speed up], ziplines and cannons, see gadgets.js. Heights: the top of what they stand on. One half, the other half is the same turned around
     home    where each team appears      spots   where people appear in a free-for-all
   Turned by half a circle a map looks the same, so both teams have the same way to go. Changing a layout means raising NETV in game.js.
   To add a map: write it like board below and list it in BIGS. */
const PALE = {stone:0xd9cfb8, trim:0xb7a98a, deep:0x978a6e, team:0x3f86cf}, DARK = {stone:0x565c66, trim:0x3c414a, deep:0x2c3038, team:0xc9473a}, side = z => z < 0 ? PALE : DARK;
function teeth(g, m, x, z, len, y, alongX, w = .5){   // battlements
  const n = Math.max(2, Math.round(len / 1.1)), s = len / n; for (let i = 0; i < n; i += 1) if (i % 2 === 0 || n < 3) box(g, m, alongX ? s : w, .5, alongX ? w : s, x + (alongX ? -len / 2 + s * (i + .5) : 0), y + .25, z + (alongX ? 0 : -len / 2 + s * (i + .5)));
}
const wall = c => matMap('ashlar' + c, tex('ashlar' + c, 256, 256, (x) => {   // cut stone, two metres of it
  const r = noise(5), q = new THREE.Color(c), l = {}, tone = k => '#' + q.clone().multiplyScalar(k).getHexString(); q.getHSL(l); x.fillStyle = tone(.74); x.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 4; j++) for (let i = -1; i < 3; i++){ const a = i * 128 + (j % 2) * 64, b = j * 64; x.fillStyle = tone(.9 + (((i + 3) % 2 * 3 + j * 5) % 7) * .025); x.fillRect(a + 2, b + 2, 124, 60); for (let k = 0; k < 14; k++){ x.fillStyle = tone(.84 + r() * .24); x.globalAlpha = .35; x.fillRect(a + 4 + r() * 108, b + 4 + r() * 50, 4 + r() * 9, 2 + r() * 4); x.globalAlpha = 1; } }
}, 1, 1));
const bush = () => matMap('bush', tex('bush', 128, 128, (x) => { const r = noise(9); x.fillStyle = '#3f6c37'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 420; i++){ x.fillStyle = ['#4d8040', '#365f30', '#5d9150', '#2f552b'][i % 4]; x.beginPath(); x.ellipse(r() * 128, r() * 128, 2 + r() * 5, 2 + r() * 3, r() * 3, 0, 7); x.fill(); } }, 1, 1));
const slab = (g, m, w, h, d, x, y, z) => put(g, tiled(new THREE.BoxGeometry(w, h, d), 2), m, x, y, z);
const giant = (g, P, t, m, x, z, y, h, wide, ry = 0) => {   // a chess piece the size of a house
  const q = P[t]; if (!q) return cyl(g, m, wide * .55, wide * .8, h, x, y + h / 2, z); q.computeBoundingBox(); const s = q.boundingBox.getSize(new THREE.Vector3()); put(g, q, m, x, y, z, ry).scale.set(wide * 2 / Math.max(s.x, s.z), h / s.y, wide * 2 / Math.max(s.x, s.z));
};
const board = {
  name:'The Big Board', half:22,
  gear:{pads:[[12.4, -12.4, 13.6], [5, -5.3, 12]], lines:[{a:[-10.2, 4.4, -12.6], b:[-10.2, 4.4, 12.6], fa:[-10.2, -14.3], fb:[-10.2, 14.3]}], cans:[{at:[6.6, 3.5, -12.75], yaw:Math.PI, foot:[7.7, -14.2]}]},
  flags:[[0, -18.3], [17.4, -6.3], [0, 0], [-17.4, 6.3], [0, 18.3]],
  home:[[[-7, -19], [7, -19], [-4, -20], [4, -20], [-9.5, -16.5], [9.5, -16.5]], [[7, 19], [-7, 19], [4, 20], [-4, 20], [9.5, 16.5], [-9.5, 16.5]]],
  spots:[[-19.5, -19.5], [19.5, 19.5], [19.5, -19.5], [-19.5, 19.5], [0, -20], [0, 20], [-20, 0], [20, 0], [-10, -9.5], [10, 9.5], [11, -9], [-11, 9], [-4.5, -1], [4.5, 1]],
  setup(sc){
    sc.background = new THREE.Color(0x9fc6e6); sc.fog = new THREE.Fog(0xb9d6ea, 45, 150); sc.add(new THREE.HemisphereLight(0xf3f8ff, 0x7b8a62, 2.3));
    const d = new THREE.DirectionalLight(0xfff0d0, 2.7); d.position.set(-14, 18, 9); sc.add(d);
    sc.add(sky('board', [[0, '#3f86c9'], [.38, '#93c3e6'], [.5, '#dcebf3'], [.51, '#a9c493'], [1, '#7da06a']], (x, w, h) => {
      const r = noise(21); for (let i = 0; i < 26; i++){ const cx = r() * w, cy = h * (.12 + r() * .3), s = 14 + r() * 34; for (let k = 0; k < 9; k++){ const a = s * (.5 + r() * .6), b = cx + (r() - .5) * s * 3, c = cy + (r() - .5) * s * .4, q = x.createRadialGradient(0, 0, 0, 0, 0, a); q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(.5, 'rgba(255,255,255,.3)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.save(); x.translate(b, c); x.scale(1, .42); x.fillStyle = q; x.fillRect(-a, -a, a * 2, a * 2); x.restore(); } }
      for (let i = 0; i < 40; i++){ x.fillStyle = i % 2 ? '#8fb27c' : '#9bbd8b'; x.beginPath(); x.ellipse(r() * w, h * .515, 40 + r() * 70, 6 + r() * 15, 0, 0, 7); x.fill(); }
    }));
  },
  shell(g, P){
    const floor = matMap('bigBoard', tex('bigBoard', 1024, 1024, (x) => {
      const r = noise(27); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++){ const l = (i + j) % 2 === 0; x.fillStyle = l ? '#d6ccae' : '#5f7f5d'; x.fillRect(i * 128, j * 128, 128, 128); for (let k = 0; k < 130; k++){ x.globalAlpha = .28; x.fillStyle = l ? (r() < .5 ? '#c5b995' : '#e4dcc4') : (r() < .5 ? '#4f6f4e' : '#6f906b'); x.fillRect(i * 128 + r() * 126, j * 128 + r() * 126, 2 + r() * 4, 2 + r() * 3); } x.globalAlpha = 1; x.strokeStyle = '#00000026'; x.lineWidth = 2; x.strokeRect(i * 128 + 1, j * 128 + 1, 126, 126); }
      x.globalAlpha = .55; for (let i = 0; i < 8; i++){ words(x, ['abcdefgh'[i]], i * 128 + 112, 1008, 22, 0, i % 2 ? '#d6ccae' : '#5f7f5d'); words(x, [String(8 - i)], 14, i * 128 + 18, 22, 0, i % 2 ? '#d6ccae' : '#5f7f5d'); } x.globalAlpha = 1;
    }));
    plane(g, floor, 44, 44, 0, 0, 0, 0, -Math.PI / 2); plane(g, mat(0x86a872), 260, 260, 0, -.5, 0, 0, -Math.PI / 2);
    for (const s of [-1, 1]){
      const c = side(s), m = wall(c.stone), t = mat(c.trim);
      slab(g, m, 45.6, 3, .8, 0, 1.5, s * 22.4); teeth(g, t, 0, s * 22.4, 45, 3, true, .8); box(g, t, 45.6, .3, .95, 0, .15, s * 22.38);   // the wall behind each base, and half of the ones at the sides
      for (const e of [-1, 1]){ slab(g, m, .8, 3, 22.4, e * 22.4, 1.5, s * 11.2); teeth(g, t, e * 22.4, s * 11.2, 22, 3, false, .8); box(g, t, .95, .3, 22.4, e * 22.38, .15, s * 11.2);
        cyl(g, m, 2, 2.2, 7, e * 23, 3.5, s * 23, 14); cyl(g, t, 2.35, 2.1, .7, e * 23, 7.2, s * 23, 14); cyl(g, mat(c.team), .02, 2.5, 3.2, e * 23, 9.2, s * 23, 14); }
      cyl(g, t, 1.5, 1.7, .16, 0, .08, s * 18.3, 24); cyl(g, mat(c.team), 1.15, 1.15, .03, 0, .175, s * 18.3, 24);
      const flag = matMap('banner' + s, tex('banner' + s, 128, 256, (x) => { x.fillStyle = s < 0 ? '#3f86cf' : '#c9473a'; x.beginPath(); x.moveTo(0, 0); x.lineTo(128, 0); x.lineTo(128, 256); x.lineTo(64, 210); x.lineTo(0, 256); x.fill(); words(x, [(s < 0 ? '\u265A' : '\u265B') + '\uFE0E'], 64, 100, 104, 0, '#f6ecd2', 'serif'); }), {transparent:true, side:THREE.DoubleSide});
      for (const e of [-14, -7, 7, 14]) plane(g, flag, 1.3, 2.5, e, 1.55, s * 21.97, s < 0 ? 0 : Math.PI);
      for (const [t2, x, h] of [['r', -34, 19], ['n', -17, 15], ['q', 0, 24], ['b', 17, 18], ['k', 34, 26]]) giant(g, t2 === 'n' || t2 === 'k' ? P : P.low, t2, mat(c.stone), x, s * 46, -.5, h, h * .22, s < 0 ? Math.PI : 0);   // the real armies, watching
    }
    const r = noise(43), leaf = mat(0x5d8a4c), trunk = mat(0x6b4f36); for (let i = 0; i < 26; i++){ const e = r() < .5 ? -1 : 1, x = e * (28 + r() * 26), z = (r() - .5) * 60, h = 3 + r() * 3; cyl(g, trunk, .2, .3, h * .5, x, h * .25, z, 6); put(g, new THREE.IcosahedronGeometry(h * .42, 1), leaf, x, h * .75, z, r() * 3); }
  },
  layout(rnd, add){
    mirrored(add, [
      [-6.6, -12.6, 3.2, .5, 3, 'castle'], [6.6, -12.6, 3.2, .5, 3, 'castle'], [-3.2, -12.6, .85, .85, 4.4, 'tower'], [3.2, -12.6, .85, .85, 4.4, 'tower'], [-10.2, -12.6, .85, .85, 4.4, 'tower'], [10.2, -12.6, .85, .85, 4.4, 'tower'],   // the front of the castle: a gate, and a way around on both sides
      [0, -15.6, 1.5, .3, 1.15, 'low'], [-5.2, -16.4, .3, 1.4, 1.15, 'low'], [5.2, -16.4, .3, 1.4, 1.15, 'low'],
      [-7.6, -4.4, 1.05, 1.05, 3.6, 'n'], [8.4, -5.6, 1.1, 1.1, 3.2, 'r'], [-15.4, -7.4, .95, .95, 4, 'b'], [2.6, -7.6, .75, .75, 2.4, 'p'], [-2.8, -6.6, .75, .75, 2.4, 'p'], [15.6, -3.2, .75, .75, 2.4, 'p'],
      [-13, -1.4, 2.6, .6, 1.7, 'hedge'], [14.4, -9.4, 2.4, .6, 1.7, 'hedge'], [18, .8, .6, 2.2, 1.7, 'hedge'], [-18.6, -12.6, 1.4, .6, 1.7, 'hedge'], [4.6, -2.6, 1.4, .55, 1.1, 'fallen'], [-3.9, -2.2, 1.1, 1.1, 4.6, 'king']
    ]);
  },
  dress(g, kind, b, P){
    const c = side(b.z), m = mat(c.stone), t = mat(c.trim), w = wall(c.stone);
    if (kind === 'castle'){ slab(g, w, b.hx * 2, b.h, b.hz * 2, b.x, b.h / 2, b.z); teeth(g, t, b.x, b.z, b.hx * 2, b.h, true, b.hz * 2); box(g, t, b.hx * 2, .25, b.hz * 2 + .14, b.x, .125, b.z); for (const q of [-1.4, 1.4]) for (const f of [-1, 1]) box(g, mat(c.deep), .22, 1.1, .05, b.x + q, 1.75, b.z + f * b.hz); return; }
    if (kind === 'tower'){ cyl(g, m, b.hx, b.hx * 1.08, b.h, b.x, b.h / 2, b.z, 16); cyl(g, t, b.hx * 1.25, b.hx, .4, b.x, b.h + .1, b.z, 16); cyl(g, mat(c.team), .02, b.hx * 1.3, 1.6, b.x, b.h + 1.1, b.z, 16); return; }
    if (kind === 'low'){ slab(g, w, b.hx * 2, b.h - .1, b.hz * 2, b.x, (b.h - .1) / 2, b.z); box(g, t, b.hx * 2 + .1, .14, b.hz * 2 + .1, b.x, b.h - .07, b.z); return; }
    if (kind === 'hedge'){ slab(g, bush(), b.hx * 2, b.h, b.hz * 2, b.x, b.h / 2, b.z); const r = noise(Math.round(Math.abs(b.x * 91 + b.z * 37)) + 3), l = [bush(), mat(0x43703a)]; for (let i = 0; i < 26; i++){ const s = .22 + r() * .25; put(g, new THREE.IcosahedronGeometry(s, 0), l[i % 2], b.x + (r() - .5) * 2 * b.hx, .3 + r() * (b.h - .25), b.z + (r() < .5 ? -1 : 1) * b.hz * .96, r() * 3); } for (let i = 0; i < 12; i++) put(g, new THREE.IcosahedronGeometry(.3 + r() * .15, 0), l[i % 2], b.x + (r() - .5) * 2 * b.hx, b.h, b.z + (r() - .5) * 2 * b.hz, r() * 3); return; }
    if (kind === 'fallen'){ const q = P.p; if (!q) return void box(g, m, b.hx * 2, b.h, b.hz * 2, b.x, b.h / 2, b.z); q.computeBoundingBox(); const s = q.boundingBox.getSize(new THREE.Vector3()), k = b.hx * 2.1 / s.y; put(g, q, m, b.x - b.hx, b.h / 2, b.z, 0, 0, -Math.PI / 2).scale.set(b.h * 1.05 / s.x, k, b.h * 1.05 / s.x); return; }   // somebody lost here
    if (kind === 'king'){ box(g, mat(0x8d8570), b.hx * 2, .5, b.hz * 2, b.x, .25, b.z); box(g, mat(0xb9ae92), b.hx * 1.8, .25, b.hz * 1.8, b.x, .62, b.z); giant(g, P, 'k', mat(0xe0b24a), b.x, b.z, .74, b.h - .7, b.hx * .86); return; }
    giant(g, P, kind, m, b.x, b.z, 0, b.h, b.hx * 1.12, kind === 'n' ? (b.z < 0 ? Math.PI : 0) : 0);
  }
};

/* the desk in the study, seen by something three centimetres tall */
const JACKETS = [[0x2f5d8a, 0x27496d, 0x4a7d8c, 0x39557a, 0x5b7fa6], [0x8a2f2f, 0x6d2730, 0xa0522d, 0x7a3b39, 0xb0703c]], hue = (z, i) => JACKETS[z < 0 ? 0 : 1][i % 5];
const desk = {
  name:'The Desk', half:22,
  gear:{pads:[[0, -9.8, 14], [13.8, -13, 13]], lines:[{a:[10, 3.6, -10.6], b:[9.4, 2.8, 11.9], fa:[10, -9.1], fb:[9.4, 10.4]}]},
  flags:[[0, -18], [16.4, -2.6], [0, 0], [-16.4, 2.6], [0, 18]],
  home:[[[-6, -19], [6, -19], [-3.6, -20], [3.6, -20], [-10, -18.4], [10, -18.4]], [[6, 19], [-6, 19], [3.6, 20], [-3.6, 20], [10, 18.4], [-10, 18.4]]],
  spots:[[-20, -20], [20, 20], [20, -19.5], [-20, 19.5], [0, -20], [0, 20], [-20, .5], [20, -.5], [-9, -9.6], [9, 9.6], [12, -5.4], [-12, 5.4], [-4, 2.5], [4, -2.5]],
  setup(sc){ sc.background = new THREE.Color(0x120d0a); sc.fog = new THREE.Fog(0x1d140e, 50, 190); sc.add(new THREE.HemisphereLight(0xffe2b8, 0x5b4636, 2.1)); const d = new THREE.DirectionalLight(0xffd9a0, 2.3); d.position.set(12, 20, -7); sc.add(d); const e = new THREE.DirectionalLight(0x7f9fd8, .7); e.position.set(-10, 8, 12); sc.add(e); },
  shell(g, P){
    const wood = matMap('deskTop', tex('deskTop', 1024, 1024, (x) => {   // the wood, a mat for each team, and a chessboard in the middle
      const r = noise(61); for (let i = 0; i < 8; i++){ x.fillStyle = ['#7a4d2b', '#74482a', '#80532f', '#6f4527'][i % 4]; x.fillRect(0, i * 128, 1024, 128); for (let k = 0; k < 46; k++){ x.strokeStyle = r() < .5 ? '#5d381f55' : '#93643b55'; x.lineWidth = 1 + r() * 2; const y = i * 128 + r() * 128; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(340, y + r() * 14 - 7, 680, y + r() * 14 - 7, 1024, y); x.stroke(); } x.fillStyle = '#3c2413'; x.fillRect(0, i * 128, 1024, 2); }
      for (const [y, a, b] of [[18, '#28486b', '#a9c4de'], [770, '#6b2a28', '#e2b5a4']]){ x.fillStyle = a; x.fillRect(180, y, 664, 236); x.strokeStyle = b; x.lineWidth = 3; x.strokeRect(192, y + 12, 640, 212); }
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++){ x.fillStyle = (i + j) % 2 ? '#57765a' : '#d9cfb2'; x.fillRect(372 + i * 35, 372 + j * 35, 35, 35); } x.strokeStyle = '#2f1c10'; x.lineWidth = 12; x.strokeRect(366, 366, 292, 292);
      x.strokeStyle = '#4a2c1850'; x.lineWidth = 9; for (const [a, b] of [[300, 330], [724, 694]]){ x.beginPath(); x.arc(a, b, 38, 0, 7); x.stroke(); }   // somebody doesn't use coasters
    }));
    plane(g, wood, 44, 44, 0, 0, 0, 0, -Math.PI / 2); const rim = mat(0x4e2f1a), brass = mat(0xc99b45);
    for (const s of [-1, 1]){ box(g, rim, 46.4, 1.5, 1.2, 0, .3, s * 22.6); box(g, rim, 1.2, 1.5, 44, s * 22.6, .3, 0); box(g, brass, 46.5, .12, .3, 0, 1.08, s * 22.6); box(g, brass, .3, .12, 44, s * 22.6, 1.08, 0); for (const e of [-1, 1]) cyl(g, brass, .5, .6, .5, e * 22.6, 1.2, s * 22.6, 12); }
    // the room, a long way off
    const wallpaper = matMap('wallpaper', tex('wallpaper', 128, 128, (x) => { x.fillStyle = '#2c3a33'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#3a4b41'; x.lineWidth = 5; for (const [a, b] of [[0, 0], [128, 0], [64, 64], [0, 128], [128, 128]]){ x.beginPath(); x.arc(a, b, 30, 0, 7); x.stroke(); x.beginPath(); x.arc(a, b, 12, 0, 7); x.stroke(); } }, 1, 1)), shelf = matMap('farBooks', books()), dark = mat(0x3a2415);
    plane(g, mat(0x2a1b12), 190, 190, 0, -46, 0, 0, -Math.PI / 2); plane(g, mat(0x1c1511), 190, 190, 0, 62, 0, 0, Math.PI / 2);
    for (const [x, z, ry] of [[0, -92, 0], [0, 92, Math.PI], [-92, 0, Math.PI / 2], [92, 0, -Math.PI / 2]]) put(g, tiled(new THREE.PlaneGeometry(184, 108), 14), wallpaper, x, 8, z, ry);
    for (const s of [-1, 1]) for (let i = -2; i <= 2; i++){ const z = i * 33; box(g, dark, 9, 104, 2, s * 87, 6, z - 16.5); if (i === 2) box(g, dark, 9, 104, 2, s * 87, 6, z + 16.5); for (let j = 0; j < 4; j++){ box(g, dark, 9, 1.6, 33, s * 87, -30 + j * 23, z); plane(g, shelf, 31, 20, s * 84, -19 + j * 23, z, -s * Math.PI / 2); } }
    const glass = matMap('nightGlass', tex('nightGlass', 256, 256, (x) => { const q = x.createLinearGradient(0, 0, 0, 256), r = noise(77); q.addColorStop(0, '#0d1a33'); q.addColorStop(1, '#2b4166'); x.fillStyle = q; x.fillRect(0, 0, 256, 256); x.fillStyle = '#f2ecd2'; x.beginPath(); x.arc(178, 66, 24, 0, 7); x.fill(); x.fillStyle = '#1a2a48'; x.beginPath(); x.arc(168, 60, 21, 0, 7); x.fill(); for (let i = 0; i < 70; i++){ x.fillStyle = 'rgba(200,220,255,' + r() * .5 + ')'; x.fillRect(r() * 256, r() * 256, 1.5, 5 + r() * 15); } }), {emissive:0x8899bb, emissiveIntensity:.35});
    plane(g, glass, 62, 60, 0, 20, -91, 0); for (const x of [-32, 0, 32]) box(g, dark, 3, 64, 3, x, 20, -90); for (const y of [-11, 20, 51]) box(g, dark, 66, 3, 3, 0, y, -90);
    const fire = matMap('farFire', tex('farFire', 256, 128, (x) => { const r = noise(13); x.fillStyle = '#160a06'; x.fillRect(0, 0, 256, 128); for (let i = 0; i < 46; i++){ const a = 20 + r() * 216, h = 30 + r() * 80 * (1 - Math.abs(a - 128) / 150); x.fillStyle = ['#ff7a1c', '#ffb13b', '#e24a12', '#ffe08a'][i % 4]; x.globalAlpha = .55; x.beginPath(); x.moveTo(a - 11, 128); x.quadraticCurveTo(a - 5, 128 - h * .6, a, 128 - h); x.quadraticCurveTo(a + 7, 128 - h * .5, a + 11, 128); x.fill(); } x.globalAlpha = 1; }), {emissive:0xffffff, emissiveIntensity:.5, fog:false}); fire.emissiveMap = fire.map;
    const brick = mat(0x6a3a2b); plane(g, fire, 40, 34, 0, 10, 89, Math.PI); for (const s of [-1, 1]) box(g, brick, 12, 74, 8, s * 26, -8, 88); box(g, brick, 40, 40, 8, 0, -27, 88); box(g, brick, 64, 10, 8, 0, 32, 88); box(g, dark, 72, 3, 12, 0, 38.5, 87); box(g, brick, 40, 22, 6, 0, 51, 90);
    // a lamp the size of a crane, leaning over from the side
    const green = mat(0x2f6b4f), metal = mat(0xb08b45); cyl(g, metal, 4, 4.6, 1.2, 30, .4, 0, 24); cyl(g, metal, .6, .6, 30, 30, 15, 0, 10); const arm = cyl(g, metal, .5, .5, 21, 21.5, 33, 0, 10); arm.rotation.z = Math.PI / 2 - .35; const cap = put(g, new THREE.CylinderGeometry(2, 7.5, 6, 28, 1, true), Object.assign(green, {side:THREE.DoubleSide}), 12, 33, 0); cap.rotation.z = -.15; put(g, new THREE.SphereGeometry(2.2, 16, 12), mat(0xfff1c4, {emissive:0xffe6a0, emissiveIntensity:1}), 12.3, 31.5, 0);
  },
  layout(rnd, add){
    mirrored(add, [
      [0, -12.4, 3.4, 1, 4.2, 'stand'], [-9.4, -13.4, 3.2, 2.1, 2.8, 'stack'], [10, -13, 2.3, 3, 3.6, 'stack'], [-16.4, -16.6, 1.5, 1.5, 3.2, 'mug'], [17.6, -14.8, 1, 1, 4.4, 'q'],
      [5.2, -8, .9, .9, 1.8, 'die'], [-4.8, -7.4, .9, .9, 1.8, 'die'], [-12.6, -7.2, 3.6, .4, .85, 'pencil'], [15.6, -8.8, 1.1, 1.8, 1.4, 'eraser'], [-18.6, -9.6, 1.3, 1.9, 1.1, 'matches'],
      [9.4, -2.2, 2.3, .95, 3, 'clock'], [-3.8, -3.6, .95, .95, 3.4, 'n'], [-13.2, -3, .75, .75, 2.3, 'p']
    ]);
  },
  dress(g, kind, b, P){
    const w = b.hx * 2, d = b.hz * 2, paper = mat(0xe9dfc4), gold = mat(0xc99b45), r = noise(Math.round(Math.abs(b.x * 53 + b.z * 31)) + 7);
    if (kind === 'stack'){ const n = Math.round(b.h / .8), t = b.h / n; for (let i = 0; i < n; i++){ const c = mat(hue(b.z, i + Math.round(Math.abs(b.x)))), y = i * t, dx = i ? r() * .22 : 0, dz = i ? r() * .22 : 0, W = w - dx * 2, D = d - dz * 2; box(g, c, W, .09, D, b.x, y + .045, b.z); box(g, c, W, .09, D, b.x, y + t - .045, b.z); box(g, paper, W - .2, t - .18, D - .2, b.x, y + t / 2, b.z); box(g, c, W, t, .12, b.x, y + t / 2, b.z - Math.sign(b.z) * (D / 2 - .06)); for (const q of [-.36, .36]) box(g, gold, .1, t + .005, .125, b.x + q * W, y + t / 2, b.z - Math.sign(b.z) * (D / 2 - .06)); } return; }
    if (kind === 'stand'){ let x = -b.hx, i = 0; while (x < b.hx - .01){ let q = .62 + r() * .5; if (b.hx - x - q < .5) q = b.hx - x; const h = b.h * (i % 3 === 1 ? .86 : i % 2 ? .94 : 1), c = mat(hue(b.z, i + 1)); box(g, c, q - .03, h, d, b.x + x + q / 2, h / 2, b.z); box(g, paper, q - .16, .02, d - .3, b.x + x + q / 2, h + .005, b.z); for (const y of [.2, .78]) box(g, gold, q - .02, .09, d + .01, b.x + x + q / 2, h * y, b.z); x += q; i++; } return; }
    if (kind === 'mug'){ const c = mat(b.z < 0 ? 0x4d86bd : 0xc4574a); put(g, new THREE.CylinderGeometry(1.45, 1.3, b.h, 24, 1, true), Object.assign(c.clone(), {side:THREE.DoubleSide}), b.x, b.h / 2, b.z); cyl(g, mat(0x2b1710), 1.36, 1.36, .05, b.x, b.h - .5, b.z, 24); put(g, new THREE.TorusGeometry(.8, .2, 10, 20), c, b.x - Math.sign(b.x) * 1.5, b.h / 2, b.z); cyl(g, c, 1.3, 1.3, .1, b.x, .05, b.z, 24); return; }
    if (kind === 'die'){ box(g, mat(0xf1ead8), w, b.h, d, b.x, b.h / 2, b.z); const dot = mat(0x23262c), e = .012; for (const [q, y] of [[-.45, .45], [.45, 1.35], [0, .9]]) for (const s of [-1, 1]){ const a = cyl(g, dot, .15, .15, .02, b.x + q, y, b.z + s * (b.hz + e), 12); a.rotation.x = Math.PI / 2; } for (const [q, y] of [[-.45, .45], [.45, 1.35], [-.45, 1.35], [.45, .45]]) for (const s of [-1, 1]){ const a = cyl(g, dot, .15, .15, .02, b.x + s * (b.hx + e), y, b.z + q, 12); a.rotation.z = Math.PI / 2; } cyl(g, dot, .18, .18, .02, b.x, b.h + e, b.z, 12); return; }
    if (kind === 'pencil'){ const a = new THREE.CylinderGeometry(b.hz, b.hz, w * .76, 6); put(g, a, mat(b.z < 0 ? 0x3f7fc0 : 0xd2913a), b.x - w * .02, b.h / 2, b.z).rotation.z = Math.PI / 2; const tip = put(g, new THREE.CylinderGeometry(.06, b.hz, w * .12, 6), mat(0xe0c08a), b.x + w * .42, b.h / 2, b.z); tip.rotation.z = -Math.PI / 2; const end = cyl(g, mat(0xd98a8a), b.hz * .95, b.hz * .95, w * .1, b.x - w * .45, b.h / 2, b.z, 12); end.rotation.z = Math.PI / 2; return; }
    if (kind === 'eraser'){ box(g, mat(0xefe9e0), w, b.h, d, b.x, b.h / 2, b.z); box(g, mat(b.z < 0 ? 0x2f5d8a : 0x8a2f2f), w + .04, b.h + .04, d * .62, b.x, b.h / 2 + .01, b.z + .2); return; }
    if (kind === 'matches'){ box(g, mat(0xd9b45a), w, b.h, d, b.x, b.h / 2, b.z); box(g, mat(0x5a3324), .03, b.h * .7, d * .96, b.x + b.hx, b.h / 2, b.z); box(g, mat(0x5a3324), .03, b.h * .7, d * .96, b.x - b.hx, b.h / 2, b.z); const l = matMap('matchLabel', tex('matchLabel', 128, 192, (x) => { x.fillStyle = '#b23a2e'; x.fillRect(0, 0, 128, 192); x.strokeStyle = '#f3d68a'; x.lineWidth = 5; x.strokeRect(8, 8, 112, 176); words(x, ['GAMBIT', 'MATCHES'], 64, 62, 22, 26, '#f3d68a'); words(x, ['\u265E\uFE0E'], 64, 136, 62, 0, '#f3d68a', 'serif'); })); plane(g, l, w * .94, d * .94, b.x, b.h + .01, b.z, b.z < 0 ? Math.PI : 0, -Math.PI / 2); return; }
    if (kind === 'clock'){ box(g, mat(0x6b3f22), w, b.h * .86, d, b.x, b.h * .43, b.z); box(g, mat(0x4e2d17), w + .1, .2, d + .1, b.x, .1, b.z); const f = matMap('clockFace', tex('clockFace', 128, 128, (x) => { x.fillStyle = '#f3ecd8'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill(); x.strokeStyle = '#2a2320'; x.lineWidth = 4; for (let i = 0; i < 12; i++){ const a = i * Math.PI / 6; x.beginPath(); x.moveTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); x.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56); x.stroke(); } x.lineWidth = 6; x.beginPath(); x.moveTo(64, 64); x.lineTo(56, 18); x.stroke(); x.lineWidth = 8; x.beginPath(); x.moveTo(64, 64); x.lineTo(40, 44); x.stroke(); x.fillStyle = '#c0392b'; x.fillRect(58, 6, 5, 16); }), {transparent:true}); for (const e of [-1, 1]){ for (const s of [-1, 1]) put(g, new THREE.CircleGeometry(.86, 28), f, b.x + e * 1.1, b.h * .45, b.z + s * (b.hz + .02), s > 0 ? 0 : Math.PI); cyl(g, gold, .22, .22, .36, b.x + e * 1.1, b.h * .86 + (e > 0 ? .1 : .2), b.z, 12); } return; }
    giant(g, P, kind, mat(b.z < 0 ? 0xe7dcc0 : 0x2f3238), b.x, b.z, 0, b.h, b.hx * 1.12, kind === 'n' && b.z < 0 ? Math.PI : 0);
  }
};

/* where the pieces go once they have been taken */
const HERE = [['HERE LIES', 'A PAWN', 'it was for tempo'], ['POISONED', 'PAWN', 'told you'], ['HUNG IN ONE', 'mate was', 'in two'], ['ROOK LIFT', 'the cable', 'snapped'], ['THE EXCHANGE', 'sacrificed', 'for nothing'], ['TRAPPED ON A2', 'worth it?', 'no'], ['MOUSE SLIP', 'it was not'], ['LOST ON TIME', 'up a queen'], ['RESIGNED', 'in a drawn', 'position']];
const lying = (g, P, t, m, x, z, r, long, ry, lean = 0) => {   // a big piece that fell over. long: from foot to head
  const q = P[t]; if (!q) return box(g, m, long, r * 1.6, r * 1.6, x, r * .8, z, ry); q.computeBoundingBox(); const s = q.boundingBox.getSize(new THREE.Vector3()), k = r * 2 / Math.max(s.x, s.z), a = new THREE.Group(), o = put(a, q, m, -long / 2, 0, 0, 0, 0, -Math.PI / 2 + lean); o.scale.set(k, long / s.y, k); a.position.set(x, r * .96, z); a.rotation.y = ry; g.add(a);
};
const bone = {
  name:'The Boneyard', half:22,
  gear:{pads:[[7.4, -9.3, 13], [-14.6, -8.6, 13]], lines:[{a:[14.6, 3, -12.3], b:[15.6, 3, 13.3], fa:[14.6, -11], fb:[15.6, 12]}]},
  flags:[[0, -18.2], [15.8, -7.2], [0, 0], [-15.8, 7.2], [0, 18.2]],
  home:[[[-6.4, -19.6], [6.4, -19.6], [-3.6, -20.4], [3.6, -20.4], [-9.6, -18.6], [9.6, -18.6]], [[6.4, 19.6], [-6.4, 19.6], [3.6, 20.4], [-3.6, 20.4], [9.6, 18.6], [-9.6, 18.6]]],
  spots:[[-20, -20], [20, 20], [20, -20], [-20, 20], [0, -20], [0, 20], [-20.4, -1], [20.4, 1], [-12.4, -6.4], [12.4, 6.4], [9.4, -6.2], [-9.4, 6.2], [-1.6, -7.4], [1.6, 7.4]],
  setup(sc){
    sc.background = new THREE.Color(0x1d2f45); sc.fog = new THREE.Fog(0x2b4256, 26, 88); sc.add(new THREE.HemisphereLight(0xc4dcf6, 0x44543c, 2.7));
    const m = new THREE.DirectionalLight(0xd6e6ff, 2.5); m.position.set(-14, 17, 10); sc.add(m);
    sc.add(sky('bone', [[0, '#0a1322'], [.3, '#182b47'], [.47, '#42637a'], [.5, '#4d6f80'], [.52, '#2b4256'], [1, '#1c2b2c']], (x, w, h) => {
      const r = noise(17); for (let i = 0; i < 380; i++){ x.fillStyle = 'rgba(230,240,255,' + (.2 + r() * .75) + ')'; x.fillRect(Math.floor(r() * w), Math.floor(r() * h * .43), 1, 1); }
      const mx = w * .62, my = h * .27, g = x.createRadialGradient(mx, my, 24, mx, my, 150); g.addColorStop(0, 'rgba(225,238,255,.6)'); g.addColorStop(1, 'rgba(225,238,255,0)'); x.fillStyle = g; x.fillRect(mx - 150, my - 150, 300, 300); x.fillStyle = '#f1f5ff'; x.beginPath(); x.arc(mx, my, 32, 0, 7); x.fill(); words(x, ['\u265F\uFE0E'], mx, my + 2, 40, 0, '#d3deee', 'serif');   // the man in the moon got promoted
      for (let i = 0; i < 15; i++){ x.fillStyle = 'rgba(150,180,205,.13)'; x.beginPath(); x.ellipse(r() * w, h * (.3 + r() * .17), 60 + r() * 120, 4 + r() * 8, 0, 0, 7); x.fill(); }
    }));
  },
  shell(g, P){
    const floor = matMap('boneFloor', tex('boneFloor', 1024, 1024, (x) => {   // grass, gravel paths to every flag, and fresh earth
      const r = noise(33), S = 1024 / 44, at = v => (v + 22) * S; x.fillStyle = '#485c40'; x.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 64; i++){ x.fillStyle = (i + (i >> 3)) % 2 ? '#4f6546' : '#3f5239'; x.globalAlpha = .75; x.fillRect(i % 8 * 128, (i >> 3) * 128, 128, 128); }
      for (let i = 0; i < 9000; i++){ x.fillStyle = ['#5e764b', '#34452f', '#6d8157', '#2d3b2a'][i % 4]; x.globalAlpha = .5; x.fillRect(r() * 1024, r() * 1024, 1.5, 2 + r() * 5); } x.globalAlpha = 1; x.lineCap = x.lineJoin = 'round';
      for (const [w, c] of [[62, '#3a3a33'], [52, '#6a675c']]) for (const l of [[[0, -22], [0, 22]], [[0, -11], [15.8, -7.2], [15.8, 4], [0, 11]], [[0, 11], [-15.8, 7.2], [-15.8, -4], [0, -11]]]){ x.strokeStyle = c; x.lineWidth = w; x.beginPath(); l.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](at(a), at(b))); x.stroke(); }
      for (let i = 0; i < 5200; i++){ const a = r() * 1024, b = r() * 1024; x.fillStyle = ['#8a8577', '#55534a', '#7b776a'][i % 3]; x.globalAlpha = .32; x.beginPath(); x.arc(a, b, 1 + r() * 1.6, 0, 7); x.fill(); } x.globalAlpha = 1;
    }));
    plane(g, floor, 44, 44, 0, 0, 0, 0, -Math.PI / 2); plane(g, mat(0x3f5239), 230, 230, 0, -.06, 0, 0, -Math.PI / 2);
    const fence = matMap('boneFence', tex('boneFence', 128, 256, (x) => { x.fillStyle = '#232b32'; for (const px of [16, 48, 80, 112]){ x.fillRect(px - 5, 34, 10, 222); x.beginPath(); x.arc(px, 18, 9, 0, 7); x.fill(); x.fillRect(px - 9, 28, 18, 7); } x.fillRect(0, 66, 128, 10); x.fillRect(0, 214, 128, 10); }, 1, 1), {alphaTest:.5, side:THREE.DoubleSide});   // the spikes are pawns
    for (const [x, z, ry] of [[0, -22.3, 0], [0, 22.3, 0], [-22.3, 0, Math.PI / 2], [22.3, 0, Math.PI / 2]]){ const p = new THREE.PlaneGeometry(44.6, 2.6), U = p.attributes.uv; for (let i = 0; i < U.count; i++) U.setX(i, U.getX(i) * 36); put(g, p, fence, x, 1.3, z, ry); }
    cyl(g, mat(0x8d949b), 3.6, 3.75, .05, 0, .025, 0, 36); cyl(g, mat(0x6c747c), 2.6, 2.6, .02, 0, .06, 0, 36);
    const r = noise(51), bark = mat(0x3b3029), lamp = glow(0xffc070), iron = mat(0x20272d);
    for (const s of [-1, 1]){
      const c = side(s), st = mat(c.stone), tr = mat(c.trim), dp = mat(c.deep), W = wall(c.stone), z = s * 31;   // a chapel for each side
      slab(g, W, 17, 9, 11, 0, 4.5, z); const roof = put(g, new THREE.CylinderGeometry(.02, 1, 6, 4, 1).rotateY(Math.PI / 4), tr, 0, 12, z); roof.scale.set(13, 1, 8.8); slab(g, W, 4.4, 15, 4.4, 0, 7.5, s * 25.6); const top = put(g, new THREE.CylinderGeometry(.02, 1, 6.5, 4, 1).rotateY(Math.PI / 4), mat(c.team), 0, 18.2, s * 25.6); top.scale.set(3.5, 1, 3.5);
      giant(g, P.low || P, s < 0 ? 'k' : 'q', st, 0, s * 25.6, 21, 3.4, .7); const glass = matMap('boneGlass' + s, tex('boneGlass' + s, 128, 256, (x) => { const q = noise(s + 60), l = s < 0 ? ['#7fc4ff', '#ffe9a8', '#4d8fd9', '#cfe9ff'] : ['#ff9a6b', '#ffe08a', '#d9483a', '#ffc3a0']; x.beginPath(); x.moveTo(6, 256); x.lineTo(6, 84); x.quadraticCurveTo(10, 24, 64, 4); x.quadraticCurveTo(118, 24, 122, 84); x.lineTo(122, 256); x.closePath(); x.save(); x.clip(); for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++){ x.fillStyle = l[Math.floor(q() * 4)]; x.fillRect(i * 32 + 1, j * 32 + 1, 30, 30); } words(x, [(s < 0 ? '\u265A' : '\u265B') + '\uFE0E'], 64, 140, 118, 0, '#1b2230', 'serif'); x.restore(); x.lineWidth = 6; x.strokeStyle = '#1b2230'; x.stroke(); }), {transparent:true, emissive:0xffffff, emissiveIntensity:.75}); glass.emissiveMap = glass.map;
      plane(g, glass, 2.4, 4.8, 0, 8.4, s * 23.38, s < 0 ? 0 : Math.PI); for (const e of [-6.2, 6.2]) plane(g, glass, 2, 4, e, 4.7, s * 25.48, s < 0 ? 0 : Math.PI); box(g, dp, 2.3, 3.8, .1, 0, 1.9, s * 23.36); for (const e of [-1, 1]){ box(g, tr, 1, 10, 1.2, e * 8.6, 5, s * 25.4); box(g, tr, .45, 4.4, .4, e * 1.4, 2.2, s * 23.3); }
      cyl(g, tr, 1.6, 1.75, .12, 0, .06, s * 18.2, 24); cyl(g, mat(c.team), 1.25, 1.25, .03, 0, .135, s * 18.2, 24);
      for (const [x, q] of [[-4.6, 14.9], [4.6, 14.9], [-3.6, 4.6], [21.2, 12], [-21.2, 12]]){ box(g, iron, .1, 2.6, .1, x * s, 1.3, s * q); box(g, iron, .44, .07, .44, x * s, 2.95, s * q); box(g, iron, .44, .07, .44, x * s, 2.42, s * q); put(g, new THREE.SphereGeometry(.18, 8, 6), lamp, x * s, 2.68, s * q); }
      for (const [t, x, d, h, a] of [['r', -36, 14, 13, .16], ['b', -30, 33, 17, -.12], ['n', 33, 27, 14, .1], ['q', 38, 9, 18, -.2]]){ const o = new THREE.Group(); giant(o, t === 'n' ? P : P.low || P, t, st, 0, 0, -2.4, h, h * .24, s < 0 ? Math.PI : 0); o.rotation.z = a; o.position.set(x * s, 0, s * d); g.add(o); }   // too big to bury properly
    }
    for (let i = 0; i < 64; i++){ const a = r() * 6.283, d = 26 + r() * 22, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 10 && Math.abs(z) > 22) continue; tomb(g, x, z, .5 + r() * .5, .18, 1 + r() * 1.1, r() * 3, -1); } for (let i = 0; i < 12; i++){ const a = (i + .5) / 12 * 6.283 + r() * .2, d = 27 + r() * 13; if (Math.abs(Math.cos(a) * d) > 12) tree(g, bark, Math.cos(a) * d, Math.sin(a) * d, 6 + r() * 4, r); }
  },
  layout(rnd, add){
    mirrored(add, [
      [-7.4, -13.4, 2.9, .55, 3.4, 'ruin'], [7.4, -13.4, 2.9, .55, 3.4, 'ruin'], [-2.7, -13.4, .6, .6, 4.6, 'pillar'], [2.7, -13.4, .6, .6, 4.6, 'pillar'], [-3.1, -16.5, .55, 1.25, .95, 'coffin'], [4.7, -16.6, 1.25, .55, .95, 'coffin'],
      [-15.6, -14.6, 2.1, 1.7, 3, 'crypt'], [14.6, -14, 1.7, 2.1, 3, 'crypt'], [-20, -8.8, .5, .5, 6, 'tree'],
      [-11.4, -9.4, .85, .26, 1.75, 'tomb'], [-8.4, -9, .8, .26, 1.6, 'tomb'], [-5.4, -9.4, .85, .26, 1.8, 'tomb'], [4.8, -9.8, .8, .26, 1.65, 'tomb'], [11.6, -4, .85, .26, 1.75, 'tomb'], [19.8, -4.2, .8, .26, 1.7, 'tomb'], [19.4, -11.4, .7, .35, 2.3, 'cross'],
      [7.6, -5.4, 2.6, 1.05, 1.95, 'r'], [-10.4, -4.4, 3, .95, 1.75, 'q'], [2.7, -6.2, .95, .95, 3.7, 'n'], [-17.4, -3.4, .9, .9, 3.9, 'b'],
      [-4.4, -4.4, 1.5, .85, 1.25, 'mound'], [11.2, -9.6, 1.25, 1.1, 1.45, 'heap'], [5.4, -1.4, .45, .45, 2.3, 'pillar']
    ]);
  },
  dress(g, kind, b, P, n){
    const c = side(b.z), st = mat(c.stone), tr = mat(c.trim), dp = mat(c.deep), w = b.hx * 2, d = b.hz * 2, s = b.z < 0 ? -1 : 1, r = noise(Math.round(Math.abs(b.x * 71 + b.z * 29)) + 11), low = P.low || P;
    if (kind === 'tomb') return tomb(g, b.x, b.z, b.hx, b.hz, b.h, 0, n, HERE, 'taken');
    if (kind === 'cross'){ box(g, tr, w, .35, d + .2, b.x, .175, b.z); box(g, st, .36, b.h - .3, .32, b.x, b.h / 2 + .15, b.z); box(g, st, w, .36, .32, b.x, b.h * .68, b.z); return; }
    if (kind === 'ruin'){ const W = wall(c.stone), k = 5; for (let i = 0; i < k; i++){ const h = b.h * [1, .92, 1.1, .8, .96][(i + (b.x < 0 ? 2 : 0)) % k]; slab(g, W, w / k, h, d, b.x - b.hx + w / k * (i + .5), h / 2, b.z); } box(g, tr, w, .3, d + .16, b.x, .15, b.z); for (const e of [-1.5, 1.5]) for (const f of [-1, 1]){ box(g, dp, .62, 1.5, .04, b.x + e, 1.65, b.z + f * b.hz); cyl(g, dp, .31, .31, .04, b.x + e, 2.4, b.z + f * b.hz, 16).rotation.x = Math.PI / 2; } return; }
    if (kind === 'pillar'){ const broken = b.h < 3; box(g, tr, w, .4, d, b.x, .2, b.z); cyl(g, st, b.hx * .72, b.hx * .84, b.h - (broken ? .4 : .8), b.x, .4 + (b.h - (broken ? .4 : .8)) / 2, b.z, 12); if (!broken){ box(g, tr, w, .3, d, b.x, b.h - .25, b.z); put(g, new THREE.SphereGeometry(b.hx * .6, 12, 8), mat(c.team), b.x, b.h + .22, b.z); } return; }
    if (kind === 'coffin'){ const L = w > d; box(g, mat(0x5b3a24), L ? w : w * .92, b.h - .15, L ? d * .92 : d, b.x, (b.h - .15) / 2, b.z); box(g, mat(0x74492c), w + .06, .15, d + .06, b.x, b.h - .1, b.z); const q = low.p; if (q){ q.computeBoundingBox(); const z = q.boundingBox.getSize(new THREE.Vector3()), o = put(g, q, mat(0xd3a84a), b.x, b.h + .06, b.z, L ? Math.PI / 2 : 0, -Math.PI / 2 * s); o.scale.set(.6 / z.x, 1.3 / z.y, .1 / z.z); if (L) o.position.x -= .65 * s; else o.position.z += .65 * s; } return; }
    if (kind === 'crypt'){
      const W = wall(c.stone); slab(g, W, w - .24, b.h - .3, d - .24, b.x, (b.h - .3) / 2, b.z); box(g, tr, w, .26, d, b.x, .13, b.z); for (const e of [-1, 1]) for (const f of [-1, 1]) box(g, tr, .34, b.h - .3, .34, b.x + e * (b.hx - .17), (b.h - .3) / 2, b.z + f * (b.hz - .17)); box(g, tr, w + .3, .22, d + .3, b.x, b.h - .2, b.z);
      const f = put(g, new THREE.CylinderGeometry(.01, 1, 1.1, 4, 1).rotateY(Math.PI / 4), dp, b.x, b.h + .45, b.z); f.scale.set((b.hx + .1) * 1.42, 1, (b.hz + .1) * 1.42); const sign = matMap('taken' + s, tex('taken' + s, 256, 64, (x, X, Y) => { x.fillStyle = s < 0 ? '#c4b797' : '#444a54'; x.fillRect(0, 0, X, Y); words(x, [s < 0 ? 'BAD TRADES' : 'HANGING PIECES'], X / 2, Y / 2 + 2, 30, 0, s < 0 ? '#2a251b' : '#e2e6ec', 'Georgia,serif', 236); }));
      for (const e of [-1, 1]){ box(g, mat(0x1d2227), .95, 1.8, .06, b.x, 1.02, b.z + e * (b.hz - .1)); plane(g, sign, 1.7, .42, b.x, 2.2, b.z + e * (b.hz - .1), e > 0 ? 0 : Math.PI); } return;
    }
    if (kind === 'tree'){ tree(g, mat(0x3b3029), b.x, b.z, b.h * 1.25, r); return; }
    if (kind === 'mound'){   // a fresh one, still open for the next in line
      const e = mat(0x5a4632), f = mat(0x4a3928); for (let i = 0; i < 9; i++) put(g, new THREE.IcosahedronGeometry(.62 + r() * .2, 1), i % 2 ? e : f, b.x + (r() - .5) * (w - 1.1), .12 + r() * (b.h - .72), b.z + (r() - .5) * (d - 1), r() * 3).scale.y = .8;
      box(g, mat(0x7a5a38), .07, 1.7, .07, b.x + .5, b.h + .35, b.z, 0, 0, .18); box(g, mat(0x9aa4ae), .34, .42, .06, b.x + .66, b.h - .52, b.z, 0, 0, .18); plane(g, mat(0x1c1510), 2.6, 1.3, b.x, .012, b.z - s * (b.hz + .85), 0, -Math.PI / 2); return;
    }
    if (kind === 'heap'){ const q = low.p, m = [st, mat(b.z < 0 ? 0xb9ad90 : 0x474c56)]; if (!q) return void box(g, st, w, b.h, d, b.x, b.h / 2, b.z); q.computeBoundingBox(); const z = q.boundingBox.getSize(new THREE.Vector3()); for (let i = 0; i < 26; i++){ const l = i < 13 ? 0 : i < 21 ? 1 : 2, k = 1 - l * .32, o = put(g, q, m[i % 2], b.x + (r() - .5) * w * .72 * k, .2 + l * .42, b.z + (r() - .5) * d * .72 * k, r() * 6.283, 0, i % 5 ? 1.2 + r() * .7 : .3); o.scale.setScalar(.82 / z.y); } return; }   // the rank and file
    if (kind === 'r' || kind === 'q') return void lying(g, P, kind, st, b.x, b.z, b.hz * .95, w, s < 0 ? 0 : Math.PI);
    box(g, dp, w, .5, d, b.x, .25, b.z); box(g, tr, w * .86, .2, d * .86, b.x, .6, b.z); giant(g, P, kind, st, b.x, b.z, .7, b.h - .7, b.hx * .92, kind === 'n' && s < 0 ? Math.PI : 0);
  }
};
export const BIGS = {board, desk, bone};
/* also for the obstacle run (courses.js) */
export { giant, wall as stone };
