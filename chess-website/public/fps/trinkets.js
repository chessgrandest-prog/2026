import * as THREE from 'three';
import { bake } from './arenas.js';
import { A, V3, calm, debris, redraw, spark } from './game.js';
/* Blunderground: the small things on a gun and what comes out of it. Charms, the kill counter, shots, and what becomes of whoever is hit.
   lv is the level on the site something needs, 1 is free for everybody. All of it is for the look only. rigs.js decides who has what.
   Nothing at the top level here may use game.js. */
const std = (color, metalness = .1, roughness = .4, o) => new THREE.MeshStandardMaterial({color, metalness, roughness, ...o}), lazy = f => { let v; return () => v || (v = f()); };
const add = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
const ball = (r, w = 14) => new THREE.SphereGeometry(r, w, Math.round(w * .7)), box = (...a) => new THREE.BoxGeometry(...a), rod = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n), lathe = l => new THREE.LatheGeometry(l.map(p => new THREE.Vector2(...p)), 18);
const M = {gold:lazy(() => std(0xffc23d, .55, .3, {emissive:0x4a2c00})), red:lazy(() => std(0xe23b3b)), black:lazy(() => std(0x1b1e25)), white:lazy(() => std(0xf6f1e6)), yellow:lazy(() => std(0xffd21f)), orange:lazy(() => std(0xff7a1c)), green:lazy(() => std(0x3f9a45)), steel:lazy(() => std(0x9aa4b2, .6, .3)), pink:lazy(() => std(0xff86bd)), dough:lazy(() => std(0xd99a52, 0, .7)), glow:lazy(() => std(0xe9f6ff, 0, .5, {emissive:0x7fbfe8, emissiveIntensity:.7, transparent:true, opacity:.82})), bat:lazy(() => new THREE.MeshLambertMaterial({color:0x2b2136, side:THREE.DoubleSide})), corn:lazy(() => std(0xfff3cf, 0, .8)), wood:lazy(() => std(0x7a4a28, 0, .6))};

/* ---------- charms ---------- */
const PAWN = [[0, 0], [.014, 0], [.014, .004], [.008, .008], [.005, .02], [.009, .023], [.0045, .026], [.0085, .031], [.0095, .036], [.0065, .043], [0, .045]], KING = [[0, 0], [.016, 0], [.016, .005], [.009, .01], [.0065, .032], [.012, .037], [.0085, .04], [.0125, .052], [.006, .055], [0, .056]];
const CH = {   // built upwards from 0, and hung up by the top (h)
  king:g => { add(g, lathe(KING), M.gold()); add(g, box(.004, .014, .004), M.gold(), 0, .062); add(g, box(.011, .004, .004), M.gold(), 0, .063); return .069; },
  duck:g => { add(g, ball(.018), M.yellow(), 0, .015, .003).scale.set(.85, .75, 1.15); add(g, ball(.0125), M.yellow(), 0, .034, -.01); add(g, ball(.005, 8), M.orange(), 0, .033, -.023).scale.set(1.3, .5, 1); for (const s of [-1, 1]) add(g, ball(.0022, 6), M.black(), s * .0085, .038, -.0185); add(g, new THREE.ConeGeometry(.006, .012, 8), M.yellow(), 0, .022, .024, .9); return .046; },
  blunder:g => { const q = c => { for (const s of [-1, 1]){ const x = s * .0095; add(g, new THREE.TorusGeometry(.0065, .0024, 8, 14, Math.PI * 1.35), c, x, .032, 0, 0, 0, -.75); add(g, box(.0045, .009, .0045), c, x, .0225); add(g, ball(.0032, 8), c, x, .0135); } }; add(g, box(.044, .044, .006), M.black(), 0, .026); add(g, box(.047, .047, .003), M.red(), 0, .026); q(M.red()); return .05; },
  die:g => { add(g, box(.032, .032, .032), M.red(), 0, .016); const p = (x, y, z) => add(g, ball(.0034, 8), M.white(), x, y, z), e = .0158; for (const s of [-1, 1]){ for (const a of [-.009, 0, .009]) for (const b of [-.009, .009]) p(s * e, .016 + a, b); p(0, .016, s * e); p(.009, .025, s * e); p(-.009, .007, s * e); } p(0, .0318, 0); return .034; },
  donut:g => { add(g, new THREE.TorusGeometry(.015, .0085, 10, 20), M.dough(), 0, .023); add(g, new THREE.TorusGeometry(.015, .0088, 10, 20), M.pink(), 0, .0235, -.0025).scale.set(1, 1, .85); add(g, new THREE.TorusGeometry(.015, .0088, 10, 20), M.pink(), 0, .0235, .0025).scale.set(1, 1, .85); const c = [M.yellow(), M.white(), M.green(), M.red()]; for (let i = 0; i < 12; i++){ const a = i * .524, r = .015 + (i % 3 - 1) * .004; for (const s of [-1, 1]) add(g, box(.0045, .0014, .0014), c[i % 4], Math.cos(a) * r, .0235 + Math.sin(a) * r, s * .0098, 0, 0, i * 1.7); } return .047; },
  tomato:g => { add(g, ball(.019, 16), M.red(), 0, .018).scale.set(1.08, .9, 1.08); for (let i = 0; i < 5; i++) add(g, new THREE.ConeGeometry(.0035, .014, 5), M.green(), Math.cos(i * 1.257) * .006, .0345, Math.sin(i * 1.257) * .006, Math.sin(i * 1.257) * 1.2, 0, -Math.cos(i * 1.257) * 1.2); add(g, rod(.0016, .002, .009, 6), M.green(), 0, .038); return .042; },
  clock:g => { add(g, box(.05, .026, .014), M.wood(), 0, .013); for (const s of [-1, 1]){ add(g, rod(.0095, .0095, .0155, 18), M.white(), s * .012, .014, 0, Math.PI / 2); for (const z of [-1, 1]){ add(g, box(.0014, .0075, .0008), M.black(), s * .012, .0172, z * .0082); add(g, box(.0055, .0014, .0008), M.black(), s * .012 + .0025, .014, z * .0082); } add(g, rod(.003, .003, .004, 8), M.gold(), s * .012, .027 + (s > 0 ? .001 : -.001)); } return .03; },
  ghost:g => { add(g, lathe([[.0155, 0], [.0165, .008], [.0165, .022], [.014, .032], [.008, .039], [0, .0415]]), M.glow()); for (let i = 0; i < 6; i++) add(g, ball(.0055, 8), M.glow(), Math.cos(i * 1.047) * .0115, .001, Math.sin(i * 1.047) * .0115); for (const z of [-1, 1]) for (const s of [-1, 1]) add(g, ball(.0028, 8), M.black(), s * .0055, .025, z * .0152).scale.y = 1.5; return .043; },
  skull:g => { add(g, ball(.0165), M.white(), 0, .025).scale.set(1, .95, 1.08); add(g, box(.017, .013, .02), M.white(), 0, .0095, -.003); for (const s of [-1, 1]) add(g, ball(.0052, 10), M.black(), s * .0066, .023, -.0145); add(g, ball(.0022, 6), M.black(), 0, .0165, -.0165); for (const x of [-.005, 0, .005]) add(g, box(.0011, .008, .002), M.black(), x, .008, -.0135); return .042; },
  // the ranks: a shield with the picture of badge.js on both sides
  rk1:g => plate(g, 0xb07840, (q, z) => { q(box(.026, .0022, .003), 0, .04, z); for (const [x, y] of [[0, .032], [-.0085, .021], [.0085, .021]]) q(ball(.0052, 12), x, y, z); }),
  rk2:g => plate(g, 0x8296ab, (q, z) => { const b = q(rod(.0042, .0062, .027), .001, .031, z); b.rotation.z = -1.05; q(rod(.0068, .0068, .003, 16), -.004, .021, z * 1.12, Math.PI / 2); q(ball(.0027, 8), .0145, .042, z); }),
  rk3:g => plate(g, 0x3f7fe0, (q, z) => { q(new THREE.TorusGeometry(.0092, .0017, 8, 22), 0, .028, z); for (const [x, y, w, h] of [[0, .0385, .0024, .01], [0, .0175, .0024, .01], [-.0105, .028, .01, .0024], [.0105, .028, .01, .0024]]) q(box(w, h, .003), x, y, z); }),
  rk4:g => plate(g, 0x8450d8, (q, z) => { q(rod(.0014, .0014, .034, 8), .001, .027, z).rotation.z = -.42; const a = new THREE.TorusGeometry(.0125, .0024, 8, 16, 1.9); q(a, -.0005, .0295, z).rotation.z = .75; }),
  rk5:g => plate(g, 0xc52a36, skullOn),
  rkwin:g => { const h = plate(g, 0xffc23d, skullOn); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) add(g, ball(.0042, 8), M.gold(), s * (.0235 - Math.max(0, i - 2) * .0022), .008 + i * .0072, 0).scale.set(.6, 1.15, .6); return h; }
};
function plate(g, c, pic){ const s = new THREE.Shape(); s.moveTo(0, .05); s.lineTo(.021, .0445); s.lineTo(.021, .026); s.quadraticCurveTo(.02, .009, 0, .001); s.quadraticCurveTo(-.02, .009, -.021, .026); s.lineTo(-.021, .0445); s.closePath(); add(g, new THREE.ExtrudeGeometry(s, {depth:.005, bevelEnabled:true, bevelSize:.0016, bevelThickness:.0016, bevelSegments:2, curveSegments:8}), std(c, .35, .35), 0, 0, -.0025); for (const z of [-1, 1]){ const f = new THREE.Group(); g.add(f); if (z < 0) f.rotation.y = Math.PI; pic((o, x, y, w, rx = 0) => add(f, o, M.white(), x, y, w, rx), .0045); } return .052; }
function skullOn(q, z){ q(ball(.0092, 14), 0, .0255, z).scale.z = .5; q(box(.0095, .008, .004), 0, .0165, z); for (const s of [-1, 1]){ const e = q(ball(.0027, 8), s * .0037, .025, z + .0036); e.material = M.black(); } for (const x of [-.0068, 0, .0068]){ const k = q(new THREE.ConeGeometry(.0034, .0085, 4), x, .0395, z); k.material = M.gold(); } q(box(.0185, .0032, .004), 0, .0355, z).material = M.gold(); }
export const CHARMS = [{id:'', lv:1, name:'Nothing'}, {id:'blunder', lv:1, name:'The ??'}, {id:'duck', lv:1, name:'Rubber duck'}, {id:'king', lv:1, name:'Tiny king'}, {id:'die', lv:1, name:'Fuzzy die'}, {id:'donut', lv:1, name:'Donut'}, {id:'tomato', lv:1, name:'Tomato'}, {id:'clock', lv:3, name:'Chess clock'}, {id:'ghost', lv:7, name:'Ghost'}, {id:'skull', lv:13, name:'Skull'},
  ...['Pawn Shop', 'Loose Cannon', 'Hitman', 'Grim Reaper', 'Grandmurderer'].map((name, i) => ({id:'rk' + (i + 1), lv:1, name:name.replace('dm', 'd\u00ADm'), by:'re', n:i + 1, how:i < 4 ? 'End a season as ' + name + ' or better' : 'End a season as ' + name, short:'end a season here'})),   // see rewards.js
  {id:'rkwin', lv:1, name:'Season winner', by:'rn', n:1, how:'Win a season', short:'win a season'}];
const made = {}, CORD = .034, dangling = new Set(), DOWN = new THREE.Vector3(0, -1, 0), BIG = 1.25;
export function makeCharm(id){   // hangs from its own middle point
  if (!CH[id]) return null; if (!made[id]){ const g = new THREE.Group(), q = new THREE.Group(), h = CH[id](q); q.position.y = -CORD - h; if (['blunder', 'clock', 'donut'].includes(id) || id.startsWith('rk')) q.rotation.y = -Math.PI / 2;   // the flat ones show their face to the side
    g.add(q); add(g, rod(.0012, .0012, CORD, 5), M.steel(), 0, -CORD / 2); add(g, new THREE.TorusGeometry(.004, .0011, 6, 12), M.steel(), 0, -CORD - .001); made[id] = bake(g); made[id].traverse(o => { if (o.geometry) o.geometry.userData.keep = true; }); }
  const g = made[id].clone(true); g.scale.setScalar(BIG); g.userData.sw = {d:DOWN.clone(), v:V3(), p:null, w:V3()}; dangling.add(g); return g;
}
const Q = new THREE.Quaternion(), W = new THREE.Vector3(), U = new THREE.Vector3();
export function stepCharms(dt, sc = A && A.sc){   // they always want to hang straight down, whatever the gun does
  dt = Math.min(dt, .05); if (dt > 0) for (const g of dangling){
    let r = g; while (r.parent) r = r.parent; if (!r.isScene){ if ((g.userData.gone = (g.userData.gone || 0) + 1) > 90) dangling.delete(g); continue; } g.userData.gone = 0; if (r !== sc) continue; const s = g.userData.sw; g.parent.getWorldQuaternion(Q).invert(); g.parent.localToWorld(W.copy(g.position));
    if (s.p){ U.copy(W).sub(s.p).divideScalar(dt); if (U.lengthSq() < 900){ s.v.addScaledVector(W.copy(U).sub(s.w).applyQuaternion(Q), -.9 * Math.min(1, dt * 25)); s.w.copy(U); } s.p.copy(g.parent.localToWorld(W.copy(g.position))); } else s.p = W.clone();
    U.copy(DOWN).applyQuaternion(Q); s.v.addScaledVector(U.sub(s.d), 95 * dt).multiplyScalar(Math.exp(-3.2 * dt)); if (s.v.length() > 9) s.v.setLength(9); s.d.addScaledVector(s.v, dt); s.d.x = Math.min(s.d.x, .12); s.d.normalize(); g.quaternion.setFromUnitVectors(DOWN, s.d);
  }
}

/* ---------- the kill counter ---------- */
export function counterPic(){ const c = document.createElement('canvas'); c.width = 128; c.height = 64; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
export function counterSays(t, n){
  const x = t.image.getContext('2d'); if (t.userData.n === n) return; t.userData.n = n; x.fillStyle = '#0a0d0c'; x.fillRect(0, 0, 128, 64); x.textAlign = 'right'; x.textBaseline = 'middle'; const s = String(Math.min(99999, n)), px = s.length > 4 ? 36 : 46; x.font = `700 ${px}px Consolas,"DejaVu Sans Mono",monospace`; x.fillStyle = '#ff7a2e1c'; x.fillText('8'.repeat(Math.max(4, s.length)), 120, 35); x.shadowColor = '#ff6a1a'; x.shadowBlur = 10; x.fillStyle = '#ffa34d'; x.fillText(s, 120, 35); x.shadowBlur = 0; t.needsUpdate = true;
}
const CASE = lazy(() => box(.058, .034, .012)), FACE = lazy(() => new THREE.PlaneGeometry(.05, .025));
export function makeCounter(t){ const g = new THREE.Group(); add(g, CASE(), M.black()); add(g, FACE(), new THREE.MeshBasicMaterial({map:t, toneMapped:false}), 0, 0, .0064); g.children.forEach(o => { o.geometry.userData.keep = true; }); return g; }

/* ---------- shots: what flies through the air and the flash at the end of the gun ---------- */
export const SHOTS = [{id:'', lv:1, name:'Usual'}, {id:'gold', lv:1, name:'Gold bullets', c:'#ffcf3d'}, {id:'green', lv:1, name:'Green laser', c:'#39ff6a'}, {id:'party', lv:1, name:'Confetti', c:'#ff6fd0'}, {id:'bubble', lv:1, name:'Bubbles', c:'#9fe4ff'}, {id:'heart', lv:4, name:'Hearts', c:'#ff5a8a'}, {id:'bolt', lv:9, name:'Lightning', c:'#a9c4ff'}, {id:'rain', lv:17, name:'Rainbow', c:'#ffffff'}];
const shotOf = id => SHOTS.find(s => s.id === id && id), PARTY = ['#ff4f6d', '#ffd23d', '#3dd6ff', '#6dff7a', '#c77dff', '#ff9a3d'].map(c => new THREE.Color(c));
const paper = (f, n = 64) => { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const T = {bubble:lazy(() => paper(x => { x.strokeStyle = '#d8f5ff'; x.lineWidth = 5; x.beginPath(); x.arc(32, 32, 26, 0, 7); x.stroke(); x.fillStyle = '#ffffff30'; x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(23, 22, 6, 0, 7); x.fill(); })), heart:lazy(() => paper(x => { x.fillStyle = '#ff4a80'; x.beginPath(); x.moveTo(32, 58); x.bezierCurveTo(-6, 32, 6, 4, 32, 18); x.bezierCurveTo(58, 4, 70, 32, 32, 58); x.fill(); }))};
const PM = {party:lazy(() => new THREE.PointsMaterial({size:.075, vertexColors:true})), bubble:lazy(() => new THREE.PointsMaterial({size:.13, map:T.bubble(), transparent:true, depthWrite:false})), heart:lazy(() => new THREE.PointsMaterial({size:.13, map:T.heart(), transparent:true, depthWrite:false, alphaTest:.1}))};
const beams = {}, beamOf = (c, add) => beams[c + add] || (beams[c + add] = new THREE.MeshBasicMaterial({color:c, transparent:true, opacity:.9, depthWrite:false, ...(add && {blending:THREE.AdditiveBlending})})), RAIN = lazy(() => new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide})), LINE = lazy(() => new THREE.LineBasicMaterial({color:0xd6e2ff}));
export function shotTrail(id, a, b){   // from a to b: {l: the thing, ttl: how long it can be seen}, or null for the usual line
  const s = shotOf(id); if (!s) return null; const d = b.clone().sub(a), len = Math.max(.01, d.length()), pts = () => { const n = Math.min(30, 4 + Math.floor(len * 1.7)), p = [], c = []; for (let i = 0; i < n; i++){ const k = (i + Math.random()) / n, q = .02 + k * .1; p.push(a.x + d.x * k + (Math.random() - .5) * q, a.y + d.y * k + (Math.random() - .5) * q, a.z + d.z * k + (Math.random() - .5) * q); PARTY[Math.floor(Math.random() * 6)].toArray(c, i * 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
  if (PM[id]) return {l:new THREE.Points(pts(), PM[id]()), ttl:.22};
  if (id === 'bolt'){ const n = Math.min(26, 5 + Math.floor(len * 1.5)), l = []; for (let i = 0; i <= n; i++){ const p = a.clone().addScaledVector(d, i / n); if (i && i < n) p.add(V3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(.32)); if (i) l.push(l[l.length - 1].clone(), p); else l.push(p, p); } const g = new THREE.BufferGeometry().setFromPoints(l); return {l:new THREE.LineSegments(g, LINE()), ttl:.12}; }
  const w = id === 'rain' ? .034 : .016, g = new THREE.BoxGeometry(w, w, len, 1, 1, id === 'rain' ? 12 : 1); if (id === 'rain'){ const P = g.attributes.position, c = [], k = new THREE.Color(); for (let i = 0; i < P.count; i++) k.setHSL((P.getZ(i) / len + .5) * Math.max(1, len / 6) % 1, 1, .55).toArray(c, i * 3); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
  const m = new THREE.Mesh(g, id === 'rain' ? RAIN() : beamOf(s.c, id === 'green')); m.position.copy(a).addScaledVector(d, .5); m.lookAt(b); return {l:m, ttl:id === 'green' ? .11 : .09};
}
const flashes = {};
export function flashMat(id, front){   // the material of the flash, or null for the usual one. front: the one on your own gun
  const s = shotOf(id); if (!s) return null; const k = id + !!front; if (flashes[k]) return flashes[k]; const t = PM[id] ? T[id] : null;
  const map = t ? t() : paper(x => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, '#fff'); g.addColorStop(.35, s.c); g.addColorStop(1, s.c + '00'); x.fillStyle = g; x.beginPath(); for (let i = 0; i < 18; i++){ const a = i / 18 * 6.283, r = i % 2 ? 11 : 24 + i * 7 % 8; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } x.fill(); });
  return flashes[k] = new THREE.MeshBasicMaterial({map, transparent:true, depthWrite:false, side:THREE.DoubleSide, depthTest:!front, ...(!t && {blending:THREE.AdditiveBlending})});
}

/* ---------- what becomes of whoever you beat ---------- */
export const POPS = [{id:'', lv:1, name:'Falls to pieces'}, {id:'coins', lv:1, name:'Coins'}, {id:'pawns', lv:1, name:'Tiny pawns'}, {id:'party', lv:1, name:'Confetti'}, {id:'corn', lv:2, name:'Popcorn'}, {id:'bats', lv:6, name:'Bats'}, {id:'ghost', lv:11, name:'Their ghost'}];
const keep = f => lazy(() => { const g = f(); g.userData.keep = true; return g; }), G = {coin:keep(() => rod(.075, .075, .016, 16)), pawn:keep(() => { const g = lathe(PAWN); g.scale(5.2, 5.2, 5.2); g.translate(0, -.11, 0); return g; }), bit:keep(() => new THREE.PlaneGeometry(.075, .045)), corn:keep(() => new THREE.IcosahedronGeometry(.062, 0)), wing:keep(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.05, .13, .03, -.06, .08, 0, .05, .13, .03, -.06, .25, -.02, -.01, .08, 0, .05, 0, 0, -.05, .08, 0, .05, 0, 0, .06], 3)); g.computeVertexNormals(); return g; }), body:keep(() => { const g = ball(.04, 8); g.scale(.8, .8, 1.4); return g; })};
const paperMat = PARTY.map(c => lazy(() => new THREE.MeshLambertMaterial({color:c, side:THREE.DoubleSide}))), rnd = v => (Math.random() - .5) * v;
const flock = [];   // what doesn't simply fall
export function popInto(id, f, soft, at0){   // at0: another place than the arena, {sc, debris, flock}. f: who. False: there is no such thing, so let them break as usual
  const {sc, debris:loose, flock:list} = at0 || {sc:A && A.sc, debris, flock}, n = {coins:20, pawns:14, party:34, corn:24}[id], few = list.length > 40 || loose.size > 40 ? .5 : 1, at = () => V3(f.pos.x + rnd(.45), f.pos.y + .15 + Math.random() * f.h * .9, f.pos.z + rnd(.45)), u = soft ? .8 : 1;
  if (n) for (let i = 0; i < n * few; i++){
    const m = id === 'coins' ? new THREE.Mesh(G.coin(), M.gold()) : id === 'pawns' ? new THREE.Mesh(G.pawn(), f.mat || (i % 2 ? M.black() : M.white())) : id === 'corn' ? new THREE.Mesh(G.corn(), M.corn()) : new THREE.Mesh(G.bit(), paperMat[i % 6]());
    m.position.copy(at()); m.rotation.set(Math.random() * 6, Math.random() * 6, 0); if (id === 'corn') m.scale.set(1, .7 + Math.random() * .5, .8 + Math.random() * .4); sc.add(m); const v = V3(rnd(5) * u, (2.4 + Math.random() * 3.4) * u, rnd(5) * u);
    if (id === 'party') list.push({m, v, t:0, life:2 + Math.random(), kind:'bit', w:Math.random() * 6}); else loose.add(m, v, V3(rnd(16), rnd(16), rnd(16)), (soft ? 9 : 1.9) + Math.random() * .7, id === 'coins' ? .02 : .06);
  }
  else if (id === 'bats') for (let i = 0; i < 11 * few; i++){ const g = new THREE.Group(), a = new THREE.Mesh(G.wing(), M.bat()), b = new THREE.Mesh(G.wing(), M.bat()); b.scale.x = -1; g.add(new THREE.Mesh(G.body(), M.bat()), a, b); g.position.copy(at()); g.scale.setScalar(.8 + Math.random() * .7); sc.add(g); const t = Math.random() * 6.283; list.push({m:g, a, b, v:V3(Math.cos(t) * (2 + Math.random() * 2), 1 + Math.random() * 1.6, Math.sin(t) * (2 + Math.random() * 2)), t:0, life:2.2 + Math.random(), kind:'bat', w:Math.random() * 6}); }
  else if (id === 'ghost' && f.body){ const g = f.body.clone(true), m = M.glow().clone(); m.opacity = .6; g.traverse(o => { if (o.isMesh){ o.material = m; o.castShadow = false; } }); g.position.copy(f.pos); g.rotation.y = f.yaw; sc.add(g); list.push({m:g, mat:m, v:V3(0, 1.1, 0), t:0, life:2.6, kind:'ghost', w:0, y:f.yaw}); if (!at0) spark(V3(f.pos.x, f.pos.y + 1, f.pos.z), 0xe9f6ff); }
  else return false;
  redraw(); return true;
}
export const popping = () => flock.length > 0;
export function stepPops(dt, list = flock){
  for (let i = list.length - 1; i >= 0; i--){
    const q = list[i], p = q.m.position; q.t += dt; if (q.t > q.life || !q.m.parent){ q.m.removeFromParent(); if (q.mat) q.mat.dispose(); list.splice(i, 1); continue; } const end = Math.min(1, (q.life - q.t) * 3);
    if (q.kind === 'bit'){ q.v.y = Math.max(-1.1, q.v.y - 9 * dt); q.v.x *= Math.exp(-1.6 * dt); q.v.z *= Math.exp(-1.6 * dt); if (p.y > .03){ p.addScaledVector(q.v, dt); p.x += Math.sin(q.t * 5 + q.w) * .5 * dt; q.m.rotation.x += 7 * dt; q.m.rotation.z += 4 * dt; } else { p.y = .02; q.m.rotation.set(-Math.PI / 2, 0, q.w); } q.m.scale.setScalar(Math.max(.001, end)); }
    else if (q.kind === 'bat'){ q.v.y += (1.4 + Math.sin(q.t * 7 + q.w) * 3 - q.v.y) * dt * 3; q.v.x += Math.sin(q.t * 4 + q.w) * 6 * dt; q.v.z += Math.cos(q.t * 3 + q.w) * 6 * dt; p.addScaledVector(q.v, dt); q.m.rotation.y = Math.atan2(-q.v.x, -q.v.z); const k = Math.sin(q.t * 26 + q.w) * .9; q.a.rotation.z = k; q.b.rotation.z = -k; if (end < 1) q.m.scale.setScalar(Math.max(.001, end)); }
    else { p.y += q.v.y * dt; q.m.rotation.y = q.y + (calm.matches ? 0 : Math.sin(q.t * 2.4) * .5); q.mat.opacity = .6 * end * Math.min(1, q.t * 5); }
  }
}
export function clearPops(list = flock){ for (const q of list){ q.m.removeFromParent(); if (q.mat) q.mat.dispose(); } list.length = 0; }
