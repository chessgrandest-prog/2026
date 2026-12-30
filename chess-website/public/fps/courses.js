import * as THREE from 'three';
import { sky, tex, mat, matMap, glow, noise, put, box, cyl, plane, tiled, words } from './arenas.js';
import { giant, stone } from './bigmaps.js'; import { RUNS } from './courselist.js';
/* Blunderground, the courses of the obstacle run (obstacle.js is the game around them).
   A course is a list of parts. lay() puts them behind each other, every part starts where the last one ended, and turn(1) or turn(-1) goes around a corner.
     ['hops', n, gap]     roofs with holes in between        ['zig', n]            the same, left and right
     ['steps', n]         up, one jump at a time             ['pad', up]           a jump pad to something higher
     ['pogo', n]          one pad after the other            ['zip', far, down]    a zipline
     ['beam', far]        a very narrow one                  ['ride', far]         a tower that goes back and forth and takes you along
     ['cross', n]         towers that slide across           ['ham', n]            something heavy swings over the roof
     ['turn', 1 or -1]    ['save']                           ['end']
   A piece runs 6.3 metres a second here (PACE), whichever it is, so a normal jump covers about four. The robot of tests/run.cjs runs every course with every piece, and the courses of the next hundred days: ask it after changing a number.
   The course of the day follows from the number of the day. Changing dayList() or a part changes it for everybody, in the middle of the day. */
export const PACE = 6.3;
const DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export function lay(list){
  const o = {boxes:[], pads:[], lines:[], rides:[], hams:[], saves:[], way:[]}; let x = 0, z = 0, h = 7, d = 0, last = null;
  const at = (f, s = 0) => { const [a, b] = DIR[d], [p, q] = DIR[(d + 1) % 4]; return [x + a * f + p * s, z + b * f + q * s]; }, way = (f, s, more) => { const [a, b] = at(f, s); o.way.push({x:a, z:b, h, ...more}); };
  const roof = (len, wide, gap = 0, up = 0, side = 0, kind = 'roof', deep = .9) => {   // deep: how far in the robot wants to land
    h += up; const [a, b] = at(gap + len / 2, side), odd = d % 2; last = {x:a, z:b, hx:(odd ? len : wide) / 2, hz:(odd ? wide : len) / 2, h, kind, d}; o.boxes.push(last); way(gap + Math.min(deep, len / 2), side); if (len > 2.4) way(gap + len - .45, side); [x, z] = at(gap + len); return last;
  };
  const save = b => o.saves.push({x:b.x, z:b.z, hx:b.hx, hz:b.hz, h, d}), PART = {
    start(){ const b = roof(6.5, 5, 0, 0, 0, 'start'); o.way.length = 0; way(-.45, 0); save(b); [b.sx, b.sz] = at(-4.6); },
    hops(n = 3, g = 2.5, l = 3.2, w = 3){ for (let i = 0; i < n; i++) roof(l, w, g, [0, .5, -.4][(i + n) % 3]); },
    zig(n = 4, s = 1.7){ for (let i = 0; i < n; i++) roof(2.4, 2.2, 1.6, 0, i % 2 ? s : -s); roof(3, 3, 1.6); },
    steps(n = 4){ for (let i = 0; i < n; i++) roof(1.9, 3, .5, .75, 0, 'roof', .8); },
    pad(up = 2.1){ roof(4, 3.4, 2.2, 0, 0, 'pad'); const [a, b] = at(-1.1); o.pads.push([a, b, up > 2.4 ? 13.6 : 10.5, h]); o.way.splice(-1, 1, {x:a, z:b, h, pad:1}); roof(5, 3.6, up > 2.4 ? 2.6 : 2.1, up, 0, 'roof', 1.3); },
    pogo(n = 3){ for (let i = 0; i < n; i++){ roof(2.6, 2.6, i ? 4.2 : 2.2, 0, 0, 'pad', 1.3); const [a, b] = at(-1.3); o.pads.push([a, b, 10.5, h]); o.way.splice(-2, 2, {x:a, z:b, h, pad:1}); } roof(5, 3.4, 4, 0, 0, 'roof', 1.6); },
    zip(far = 18, down = 2){ roof(4, 3.4, 2, 0, 0, 'zip'); const [a, b] = at(-.7), y = h; o.way.splice(-1, 1, {x:a, z:b, h, zip:1}); roof(6.5, 3.8, far, -down, 0, 'roof', 1.2); const [e, f] = at(-5.3); o.lines.push({a:[a, y, b], b:[e, h, f]}); o.way[o.way.length - 2].off = 1; },
    beam(far = 8){ roof(far, .8, 1.4, 0, 0, 'beam', .8); roof(3, 3, 1.4); },
    ride(far = 9){ const [a, b] = at(far / 2), k = DIR[d]; o.rides.push({x:a, z:b, h, hx:1.45, hz:1.45, ax:k, amp:(far - 4.3) / 2, per:3.4 + far * .16, ph:-Math.PI / 2}); o.way.push({x:a, z:b, h, ride:o.rides.length - 1, k}); roof(4, 3.4, far); },
    cross(n = 2){ for (let i = 0; i < n; i++){ const [a, b] = at(1.9 + 1.45), k = DIR[(d + 1) % 4]; o.rides.push({x:a, z:b, h, hx:1.45, hz:1.45, ax:k, amp:2.7, per:4.2, ph:i * 1.9}); o.way.push({x:a, z:b, h, ride:o.rides.length - 1, k}); [x, z] = at(1.9 + 2.9); } roof(4, 3.4, 1.9); },
    ham(n = 2){ roof(2.4 + n * 3.4, 2.6, 2.2, 0, 0, 'ham'); const l = 2.4 + n * 3.4, pts = []; for (let i = 0; i < n; i++){ const [a, b] = at(-l + 2.9 + i * 3.4); o.hams.push({x:a, z:b, h, ax:DIR[(d + 1) % 4], len:5.2, per:2.6 + (i % 2) * .3, ph:i * 1.4}); const [e, f] = at(-l + 1.5 + i * 3.4); pts.push({x:e, z:f, h, ham:o.hams.length - 1}); } o.way.splice(-1, 0, ...pts); },
    turn(t = 1){ const b = roof(4.6, 4.6, 2.2, 0, 0, 'turn'); x = b.x; z = b.z; d = (d + t + 4) % 4; b.d = d; const [a, c] = at(2.3 - .45); o.way[o.way.length - 1] = {x:b.x, z:b.z, h}; o.way.push({x:a, z:c, h}); [x, z] = at(2.3); },
    save(){ save(roof(4.4, 4.4, 2.2, 0, 0, 'save')); },
    end(){ const b = roof(6, 5, 2.2, 0, 0, 'end'); save(b); o.way.splice(-1, 1); }
  };
  PART.start(); for (const [k, ...a] of list) PART[k](...a);
  const l = [...o.boxes, ...o.rides.map(r => ({x:r.x, z:r.z, hx:r.hx + Math.abs(r.ax[0]) * r.amp, hz:r.hz + Math.abs(r.ax[1]) * r.amp}))], lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (const b of l){ lo[0] = Math.min(lo[0], b.x - b.hx); hi[0] = Math.max(hi[0], b.x + b.hx); lo[1] = Math.min(lo[1], b.z - b.hz); hi[1] = Math.max(hi[1], b.z + b.hz); }
  const cx = (lo[0] + hi[0]) / 2, cz = (lo[1] + hi[1]) / 2; o.half = Math.ceil(Math.max(hi[0] - lo[0], hi[1] - lo[1]) / 2) + 7;
  for (const b of [...o.boxes, ...o.rides, ...o.hams, ...o.saves, ...o.way]){ b.x -= cx; b.z -= cz; if (b.sx !== undefined){ b.sx -= cx; b.sz -= cz; } } for (const p of o.pads){ p[0] -= cx; p[1] -= cz; } for (const n of o.lines) for (const p of [n.a, n.b]){ p[0] -= cx; p[2] -= cz; }
  return o;
}

/* ---------- the courses ---------- */
const LISTS = {
  roofs:['roofs', [['hops', 3], ['steps', 3], ['turn', 1], ['hops', 2], ['turn', 1], ['zip', 17, 2], ['save'], ['zig', 4], ['turn', -1], ['hops', 1], ['turn', -1], ['pad'], ['beam', 6], ['save'], ['ride', 8.5], ['zip', 14, 1.5], ['end']]],
  towers:['towers', [['hops', 2], ['ride', 9], ['ham', 2], ['turn', -1], ['pad'], ['turn', -1], ['save'], ['cross', 2], ['steps', 3], ['zip', 20, 3], ['turn', 1], ['hops', 2, 2.8], ['turn', 1], ['save'], ['ham', 3], ['ride', 10], ['pad', 3.5], ['zip', 18, 3], ['end']]],
  books:['books', [['pogo', 3], ['beam', 9], ['turn', 1], ['hops', 2, 3], ['turn', 1], ['save'], ['ham', 3], ['zig', 5, 1.9], ['zip', 18, 2], ['turn', -1], ['pad', 3.5], ['turn', -1], ['save'], ['cross', 3], ['pogo', 2], ['beam', 7], ['turn', 1], ['steps', 3], ['turn', 1], ['save'], ['ride', 10], ['ham', 2], ['zip', 22, 3], ['end']]]
};
const POOL = [() => ['hops', 3], r => ['hops', 2, 2.5 + r() * .5], r => ['zig', 3 + Math.floor(r() * 3), 1.6 + r() * .3], r => ['beam', 6 + r() * 3], () => ['pad', 2.1], r => ['pogo', 2 + Math.floor(r() * 2)], r => ['zip', 13 + r() * 7, 1.5 + r()], r => ['ride', 8 + r() * 2], r => ['cross', 1 + Math.floor(r() * 2)], r => ['ham', 1 + Math.floor(r() * 2)], () => ['steps', 3]];
export function dayList(rnd){   // three stretches side by side, with something different in every one of them
  const bag = [...POOL], next = () => (bag.length ? bag.splice(Math.floor(rnd() * bag.length), 1)[0] : POOL[Math.floor(rnd() * POOL.length)])(rnd), l = [], s = rnd() < .5 ? 1 : -1;
  for (let i = 0; i < 3; i++){ if (i) l.push(['turn', i % 2 ? s : -s], ['hops', 2], ['turn', i % 2 ? s : -s], ['save']); l.push(next(), next(), next()); } l.push(['end']); return l;
}
const NOUNS = ['blunder', 'bad idea', 'shortcut', 'fire escape', 'long way down', 'appointment', 'leap of faith', 'insurance claim', 'evacuation', 'last resort', 'touch-move', 'free fall'], WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const dayName = day => WEEK[(day + 4) % 7] + '\u2019s ' + NOUNS[(day * 5 + Math.floor(day / 7)) % NOUNS.length];   // day 0 was a Thursday
/* key: 'run:roofs', or 'run:day:20451' for the course of that day. rng: a maker of random numbers. What it gives back can be used like one of the big maps */
const made = {};
export function courseOf(key, rng){
  if (made[key]) return made[key]; const [, k, n] = String(key).split(':'); let look, list, name; if (k === 'day'){ const r = rng(+n * 6151 + 29); look = Object.keys(LOOKS)[+n % 3]; list = dayList(r); name = dayName(+n); } else if (Object.hasOwn(LISTS, k)) [look, list] = LISTS[k]; else return null;
  const c = lay(list), L = LOOKS[look]; name = name || RUNS[k].name;
  return made[key] = {name, look, course:c, half:c.half, setup:L.setup, shell:L.shell, gear:{lone:true, pads:c.pads, lines:c.lines}, layout(rnd, add){ for (const b of c.boxes) add(b.x, b.z, b.hx, b.hz, b.h, b.kind); }, dress(g, kind, b, P, i){ L.dress(g, kind, b, P, i); marks(g, c.boxes[i], L); }};
}
export const lookOf = k => LOOKS[k];

/* ---------- what is painted on top of a roof ---------- */
const arrow = (key, col) => matMap('runArrow' + key, tex('runArrow' + key, 128, 128, x => { x.clearRect(0, 0, 128, 128); x.fillStyle = col; for (const y of [18, 66]){ x.beginPath(); x.moveTo(64, y); x.lineTo(116, y + 38); x.lineTo(116, y + 56); x.lineTo(64, y + 20); x.lineTo(12, y + 56); x.lineTo(12, y + 38); x.fill(); } }), {transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2});
const check = () => matMap('runCheck', tex('runCheck', 128, 128, x => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++){ x.fillStyle = (i + j) % 2 ? '#14181f' : '#f4f1e6'; x.fillRect(i * 32, j * 32, 32, 32); } }, 1, 1));
function marks(g, b, L){
  const y = b.h + .012, w = b.hx * 2, l = b.hz * 2, e = glow(b.kind === 'save' ? 0x58d6ff : b.kind === 'end' || b.kind === 'start' ? 0xffcf5a : L.edge), t = .09;   // a bright edge: this is where the roof stops
  for (const s of [-1, 1]){ box(g, e, w, .03, t, b.x, y - .005, b.z + s * (b.hz - t / 2)); box(g, e, t, .03, l, b.x + s * (b.hx - t / 2), y - .005, b.z); }
  const turn = -b.d * Math.PI / 2, [fx, fz] = DIR[b.d];
  if (b.kind === 'start' || b.kind === 'end'){ const m = put(g, tiled(new THREE.PlaneGeometry(4.4, 1.1), 2.2), check(), b.x + (b.kind === 'start' ? fx * 1.6 : -fx * 1.2), y + .004, b.z + (b.kind === 'start' ? fz * 1.6 : -fz * 1.2), turn, -Math.PI / 2); m.renderOrder = 1; }
  else if (Math.min(b.hx, b.hz) > .9 && b.kind !== 'pad' && b.kind !== 'zip') put(g, new THREE.PlaneGeometry(1.1, 1.1), arrow(L.key, L.arrow), b.x, y + .003, b.z, turn, -Math.PI / 2);
}

/* ---------- three places to fall off ---------- */
const far = (g, m, n, r0, r1, seed, make) => { const r = noise(seed); for (let i = 0; i < n; i++){ const a = i / n * 6.283 + r() * .3, d = r0 + r() * (r1 - r0); make(Math.cos(a) * d, Math.sin(a) * d, r, a); } };
const bricks = (k, c1, c2, c3) => matMap('runWall' + k, tex('runWall' + k, 256, 256, x => {   // windows, some of them lit
  const r = noise(k * 7 + 3); x.fillStyle = c1; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 700; i++){ x.fillStyle = r() < .5 ? c2 : c1; x.globalAlpha = .5; x.fillRect(Math.floor(r() * 32) * 8, Math.floor(r() * 64) * 4, 7, 3); } x.globalAlpha = 1;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++){ const a = 26 + i * 128, b = 24 + j * 128; x.fillStyle = c3; x.fillRect(a - 6, b - 6, 88, 92); x.fillStyle = (i + j + k) % 3 ? '#1c2536' : '#ffd98a'; x.fillRect(a, b, 76, 80); x.fillStyle = c3; x.fillRect(a + 35, b, 5, 80); x.fillRect(a, b + 36, 76, 5); }
}, 1, 1));
const LOOKS = {
  roofs:{   // a town at sunset
    key:'roofs', edge:0xffe08a, arrow:'#ffe9b0', ride:0xc9a14a, low:'the street',
    setup(sc){
      sc.background = new THREE.Color(0x2b2747); sc.fog = new THREE.Fog(0x4a3a5e, 40, 135); sc.add(new THREE.HemisphereLight(0xffd9c2, 0x3a3358, 2.2)); const d = new THREE.DirectionalLight(0xffb27a, 2.3); d.position.set(-14, 9, -8); sc.add(d);
      sc.add(sky('runTown', [[0, '#1c1f45'], [.25, '#51406f'], [.4, '#c0666a'], [.49, '#ffb26b'], [.51, '#5a4560'], [1, '#2b2747']], (x, w, h) => { const r = noise(17); for (let i = 0; i < 90; i++){ x.fillStyle = 'rgba(255,240,220,' + r() * .7 + ')'; x.fillRect(r() * w, r() * h * .25, 1.5, 1.5); } x.fillStyle = '#fff0c0'; x.beginPath(); x.arc(w * .4, h * .465, 17, 0, 7); x.fill(); for (let i = 0; i < 16; i++){ x.fillStyle = 'rgba(255,190,150,.16)'; x.beginPath(); x.ellipse(r() * w, h * (.28 + r() * .15), 60 + r() * 90, 3 + r() * 5, 0, 0, 7); x.fill(); } }));
    },
    shell(g){
      const road = matMap('runRoad', tex('runRoad', 256, 256, x => { x.fillStyle = '#2b2d38'; x.fillRect(0, 0, 256, 256); const r = noise(3); for (let i = 0; i < 700; i++){ x.fillStyle = r() < .5 ? '#343744' : '#24262f'; x.fillRect(r() * 256, r() * 256, 3, 2); } x.fillStyle = '#d9c26a'; for (let i = 0; i < 4; i++) x.fillRect(124, i * 64 + 12, 8, 36); x.fillStyle = '#575b6b'; x.fillRect(0, 0, 14, 256); x.fillRect(242, 0, 14, 256); }, 1, 1)); plane(g, road, 240, 240, 0, 0, 0, 0, -Math.PI / 2); g.children[0].geometry = tiled(new THREE.PlaneGeometry(240, 240), 11);
      const lamp = glow(0xffd98a), iron = mat(0x1d2029), c = [0xb5443c, 0x3f7fae, 0xd9a441, 0x6b8f5a]; const r = noise(41);
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++){ const x = i * 11 + 5.5, z = j * 11 + 3; if ((i + j) % 2 === 0){ cyl(g, iron, .07, .1, 3, x, 1.5, z, 6); put(g, new THREE.SphereGeometry(.24, 8, 6), lamp, x, 3.1, z); } else { const m = mat(c[(i + j * 3 + 40) % 4]), q = x - 5.5 + 1.8, w = z + r() * 4; box(g, m, 1.5, .55, 3, q, .5, w); box(g, mat(0x202635), 1.3, .45, 1.5, q, .98, w + .1); box(g, lamp, 1.2, .14, .05, q, .55, w - 1.51); box(g, glow(0xff4a3a), 1.2, .12, .05, q, .55, w + 1.51); } }
      far(g, null, 46, 74, 88, 9, (x, z, r2) => { const w = 7 + r2() * 7, h = 9 + r2() * 22; put(g, tiled(new THREE.BoxGeometry(w, h, w), 3.4), bricks(Math.floor(r2() * 3), ...WALLS[Math.floor(r2() * 3)]), x, h / 2, z, r2()); });
    },
    dress(g, kind, b, P, i){
      const m = bricks(i % 3, ...WALLS[i % 3]), w = b.hx * 2, d = b.hz * 2, top = mat([0x7a6f86, 0x86746f, 0x6f7a86][i % 3]); if (kind === 'beam'){ box(g, mat(0x9a6b3f), w, .22, d, b.x, b.h - .11, b.z); for (const s of [-.42, 0, .42]) box(g, mat(0x3a3f4a), w > d ? .14 : .1, b.h - .2, w > d ? .1 : .14, b.x + (w > d ? s * w : 0), (b.h - .2) / 2, b.z + (w > d ? 0 : s * d)); return; }
      put(g, tiled(new THREE.BoxGeometry(w - .16, b.h - .2, d - .16), 2.6), m, b.x, (b.h - .2) / 2, b.z); box(g, top, w, .22, d, b.x, b.h - .11, b.z); box(g, mat(0x4d4658), w + .06, .16, d + .06, b.x, b.h - .34, b.z);
    }
  },
  towers:{   // stone towers in a moat
    key:'towers', edge:0xf4efe0, arrow:'#fff6dc', ride:0xd9cfb8, low:'the moat',
    setup(sc){
      sc.background = new THREE.Color(0x9fc6e6); sc.fog = new THREE.Fog(0xb9d6ea, 45, 140); sc.add(new THREE.HemisphereLight(0xf3f8ff, 0x6f8a92, 2.3)); const d = new THREE.DirectionalLight(0xfff0d0, 2.6); d.position.set(-12, 18, 9); sc.add(d);
      sc.add(sky('runMoat', [[0, '#3f86c9'], [.36, '#93c3e6'], [.49, '#e4eff3'], [.51, '#8fb6c4'], [1, '#4d8296']], (x, w, h) => { const r = noise(33); for (let i = 0; i < 20; i++){ const cx = r() * w, cy = h * (.14 + r() * .27); for (let k = 0; k < 8; k++){ x.fillStyle = 'rgba(255,255,255,.2)'; x.beginPath(); x.ellipse(cx + (r() - .5) * 90, cy + (r() - .5) * 12, 16 + r() * 30, 6 + r() * 9, 0, 0, 7); x.fill(); } } }));
    },
    shell(g, P){
      const water = matMap('runWater', tex('runWater', 256, 256, x => { x.fillStyle = '#2f6f86'; x.fillRect(0, 0, 256, 256); const r = noise(8); for (let i = 0; i < 110; i++){ x.strokeStyle = r() < .5 ? '#4d92a855' : '#24586c66'; x.lineWidth = 2 + r() * 2; const a = r() * 256, b = r() * 256; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + 14, b - 6, a + 28, b); x.stroke(); } }, 1, 1)); put(g, tiled(new THREE.PlaneGeometry(260, 260), 9), water, 0, 0, 0, 0, -Math.PI / 2);
      const grass = mat(0x7da267), rock = mat(0x8d9099); far(g, null, 30, 80, 92, 5, (x, z, r) => { put(g, new THREE.IcosahedronGeometry(9 + r() * 6, 1), r() < .4 ? rock : grass, x, -3, z, r() * 3).scale.y = .6; });
      const W = stone(0xc9bda2); ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'].forEach((t, i) => { const a = i / 8 * 6.283 + .2, x = Math.cos(a) * 74, z = Math.sin(a) * 74; giant(g, t === 'n' || t === 'k' ? P : P.low || P, t, W, x, z, 0, 17 + (i * 5) % 9, 4.4, -a + Math.PI / 2); });
    },
    dress(g, kind, b, P, i){
      const W = stone([0xcabd9f, 0xb9b3a6, 0xbfae93][i % 3]), t = mat(0x8f8369), w = b.hx * 2, d = b.hz * 2; if (kind === 'beam'){ box(g, mat(0x7a5230), w, .2, d, b.x, b.h - .1, b.z); for (const s of [-.42, 0, .42]) box(g, t, w > d ? .3 : .24, b.h - .2, w > d ? .24 : .3, b.x + (w > d ? s * w : 0), (b.h - .2) / 2, b.z + (w > d ? 0 : s * d)); return; }
      put(g, tiled(new THREE.BoxGeometry(w - .2, b.h, d - .2), 2), W, b.x, b.h / 2 - .02, b.z); box(g, t, w, .3, d, b.x, b.h - .15, b.z); box(g, t, w + .16, .5, d + .16, b.x, .2, b.z);
      const long = w > d; for (const s of [-1, 1]) for (const q of [-.5, 0, .5]) if (!((long ? w : d) < 3 && q)) box(g, mat(0x4d473b), long ? .16 : .04, .9, long ? .04 : .16, b.x + (long ? q * w * .6 : s * (b.hx - .09)), b.h - 1.7, b.z + (long ? s * (b.hz - .09) : q * d * .6));
    }
  },
  books:{   // stacks of books, and the coffee went over
    key:'books', edge:0xffe7b0, arrow:'#ffe3a0', ride:0x8a2f2f, low:'the coffee',
    setup(sc){ sc.background = new THREE.Color(0x1a110b); sc.fog = new THREE.Fog(0x2a1a10, 45, 150); sc.add(new THREE.HemisphereLight(0xffe2b8, 0x5b4030, 2.3)); const d = new THREE.DirectionalLight(0xffd9a0, 2.4); d.position.set(12, 20, -7); sc.add(d); const e = new THREE.DirectionalLight(0x7f9fd8, .6); e.position.set(-10, 8, 12); sc.add(e); },
    shell(g, P){
      const cof = matMap('runCoffee', tex('runCoffee', 256, 256, x => { x.fillStyle = '#3b1f10'; x.fillRect(0, 0, 256, 256); const r = noise(6); for (let i = 0; i < 60; i++){ x.strokeStyle = r() < .6 ? '#5c351c88' : '#c79a6a55'; x.lineWidth = 2 + r() * 3; const a = r() * 256, b = r() * 256; x.beginPath(); x.arc(a, b, 5 + r() * 14, r() * 6, r() * 6); x.stroke(); } }, 1, 1)); put(g, tiled(new THREE.PlaneGeometry(260, 260), 12), cof, 0, 0, 0, 0, -Math.PI / 2);
      const wood = mat(0x4b2c18), paper = mat(0xe9dfc4), cols = BOOKS.flat(); for (const s of [0, 1, 2, 3]){ const a = s * Math.PI / 2, u = [Math.cos(a), Math.sin(a)], v = [-u[1], u[0]], r = noise(50 + s); for (const y of [0, 17, 34]) box(g, wood, s % 2 ? 164 : 5, 1.6, s % 2 ? 5 : 164, u[0] * 81, y, u[1] * 81);
        for (const y of [.8, 17.8]) for (let q = -79; q < 79;){ const w = 2.6 + r() * 3.2, h = 9 + r() * 6; if (r() > .08){ const x = u[0] * 81 + v[0] * (q + w / 2), z = u[1] * 81 + v[1] * (q + w / 2), m = mat(cols[Math.floor(r() * cols.length)]); box(g, m, s % 2 ? w - .15 : 4, h, s % 2 ? 4 : w - .15, x, y + h / 2, z); box(g, mat(0xc99b45), s % 2 ? w - .1 : 4.05, .5, s % 2 ? 4.05 : w - .1, x, y + h * .78, z); } q += w; } }
      const mug = mat(0x4d86bd); put(g, new THREE.CylinderGeometry(7, 6.4, 15, 28, 1, true), Object.assign(mug.clone(), {side:THREE.DoubleSide}), -70, 6, -68, .4, 0, 1.25); put(g, new THREE.TorusGeometry(4, 1, 10, 20), mug, -70, 12.5, -64);   // who did this
      if (P.k) for (const [t, x, z] of [['q', 70, -68], ['n', 70, 70], ['k', -70, 70]]) giant(g, t === 'n' || t === 'k' ? P : P.low || P, t, mat(t === 'n' ? 0x2b2119 : 0xe6d3ae), x, z, 0, 16, 4);
    },
    dress(g, kind, b, P, i){
      const w = b.hx * 2, d = b.hz * 2; if (kind === 'beam'){ const long = w > d, len = long ? w : d, a = new THREE.CylinderGeometry(.4, .4, len * .86, 6), m = put(g, a, mat(0xd2913a), b.x, b.h - .36, b.z, long ? 0 : Math.PI / 2, 0, Math.PI / 2); m.rotation.set(0, long ? 0 : Math.PI / 2, Math.PI / 2, 'YXZ'); const f = long ? [1, 0] : [0, 1]; for (const s of [-1, 1]){ const e = put(g, new THREE.CylinderGeometry(s > 0 ? .05 : .4, .4, len * .07, 6), mat(s > 0 ? 0xe0c08a : 0xd98a8a), b.x + f[0] * s * len * .465, b.h - .36, b.z + f[1] * s * len * .465); e.rotation.set(0, long ? 0 : -Math.PI / 2, s > 0 ? -Math.PI / 2 : Math.PI / 2, 'YXZ'); cyl(g, mat(0xf1ead8), .3, .3, b.h - .75, b.x + f[0] * s * len * .3, (b.h - .75) / 2, b.z + f[1] * s * len * .3, 10); } box(g, mat(0xe3a651), long ? w : .5, .03, long ? .5 : d, b.x, b.h - .015, b.z); return; }
      const n = Math.max(3, Math.round(b.h / .95)), t = b.h / n, r = noise(i * 37 + 5), paper = mat(0xe9dfc4), gold = mat(0xc99b45); for (let q = 0; q < n; q++){ const c = mat(BOOKS[i % 2][(q + i) % 5]), y = q * t, topmost = q === n - 1, k = topmost ? 0 : r() * .22, W = w - k, D = d - k; box(g, c, W, .1, D, b.x, y + .05, b.z); box(g, c, W, .1, D, b.x, y + t - .05, b.z); box(g, paper, W - .2, t - .2, D - .2, b.x, y + t / 2, b.z); const s = q % 2 ? 1 : -1; box(g, c, W, t, .13, b.x, y + t / 2, b.z + s * (D / 2 - .065)); for (const e of [-.36, .36]) box(g, gold, .1, t + .004, .14, b.x + e * W, y + t / 2, b.z + s * (D / 2 - .065)); }
    }
  }
};
const WALLS = [['#7a4a44', '#8a5650', '#d8c3a8'], ['#5f6478', '#6c7288', '#c7ccd9'], ['#8a6f55', '#977c61', '#e3d2b4']], BOOKS = [[0x2f5d8a, 0x27496d, 0x4a7d8c, 0x39557a, 0x5b7fa6], [0x8a2f2f, 0x6d2730, 0xa0522d, 0x7a3b39, 0xb0703c]];
