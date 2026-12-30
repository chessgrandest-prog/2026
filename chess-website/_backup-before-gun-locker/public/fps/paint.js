import * as THREE from 'three';
/* FPS Chess paint jobs: weapon colours that unlock with the player's level on the site (accounts/progress.js decides the level).
   They change how a gun looks and nothing else. To add one, add a line here: lv is the level it needs. */
const R = s => () => { s = s * 16807 % 2147483647; return s / 2147483647; };
const spots = (x, n, col, a, b, seed) => { const r = R(seed); for (let i = 0; i < n; i++){ x.fillStyle = col[Math.floor(r() * col.length)]; x.beginPath(); x.arc(r() * 128, r() * 128, a + r() * (b - a), 0, 7); x.fill(); } };
export const PAINTS = [
  {id:'factory', lv:1, name:'Factory Dull', text:'It shoots. What more do you want?'},
  {id:'gum', lv:2, name:'Bubblegum Blunder', text:'Pink, sticky, undignified.', color:'#ff7ac2', metal:.1, rough:.35},
  {id:'mint', lv:3, name:'Mint Condition', text:'Unlike your king.', color:'#7af0c2', metal:.15, rough:.35},
  {id:'check', lv:5, name:'Checkered Past', text:'We do not talk about move 12.', color:'#fff', metal:.1, rough:.45, draw(x){ x.fillStyle = '#f0e8d4'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#23252b'; for (let i = 0; i < 16; i++) if ((i + (i >> 2)) % 2) x.fillRect(i % 4 * 32, (i >> 2) * 32, 32, 32); }},
  {id:'regret', lv:7, name:'Queen\u2019s Regret', text:'That is not paint.', color:'#fff', metal:.2, rough:.3, draw(x){ x.fillStyle = '#e6dfd2'; x.fillRect(0, 0, 128, 128); spots(x, 16, ['#a3141c', '#7d0d14'], 5, 17, 71); spots(x, 60, ['#a3141c'], 1, 4, 13); }},
  {id:'ice', lv:10, name:'Cold Blooded', text:'Takes your rook. Feels nothing.', color:'#fff', metal:.35, rough:.18, glow:'#0c3350', draw(x){ x.fillStyle = '#9fdcff'; x.fillRect(0, 0, 128, 128); const r = R(19); for (let i = 0; i < 26; i++){ x.strokeStyle = r() < .5 ? '#eaf9ff' : '#4fa3dd'; x.lineWidth = 1 + r() * 4; x.beginPath(); x.moveTo(r() * 128, r() * 128); x.lineTo(r() * 128, r() * 128); x.stroke(); } }},
  {id:'toxic', lv:14, name:'Fork Survivor', text:'Glows in the dark. So do you now.', color:'#fff', metal:.1, rough:.4, glow:'#2f8a12', draw(x){ x.fillStyle = '#7dff3a'; x.fillRect(0, 0, 128, 128); spots(x, 26, ['#1d3a12', '#2c5a18'], 3, 13, 37); }},
  {id:'tiger', lv:19, name:'Certified Menace', text:'Endangered. Mostly other people.', color:'#fff', metal:.15, rough:.4, draw(x){ x.fillStyle = '#ff9326'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#1b1410'; for (let i = 0; i < 8; i++){ x.beginPath(); x.moveTo(i * 16, 0); x.quadraticCurveTo(i * 16 + 14, 40, i * 16 + 3, 78); x.quadraticCurveTo(i * 16 + 10, 40, i * 16 + 8, 0); x.fill(); x.beginPath(); x.moveTo(i * 16 + 8, 128); x.quadraticCurveTo(i * 16 - 2, 100, i * 16 + 12, 62); x.quadraticCurveTo(i * 16 + 6, 100, i * 16 + 15, 128); x.fill(); } }},
  {id:'goblin', lv:24, name:'Endgame Goblin', text:'Up a pawn. Insufferable about it.', color:'#fff', metal:.2, rough:.5, draw(x){ x.fillStyle = '#4f7a35'; x.fillRect(0, 0, 128, 128); spots(x, 14, ['#6b3f8f', '#85b04a', '#32502a'], 9, 20, 53); spots(x, 14, ['#d7ff6b'], 1.5, 3.5, 91); }},
  {id:'gold', lv:29, name:'Fool\u2019s Gold', text:'For people who sac the exchange and say it was sound.', color:'#ffc53d', metal:.75, rough:.22, glow:'#5a3500'},
  {id:'galaxy', lv:34, name:'Self-Appointed Galaxy', text:'The universe revolves around your bishop pair.', color:'#fff', metal:.3, rough:.25, glow:'#2a1450', draw(x){ const g = x.createLinearGradient(0, 0, 128, 128); g.addColorStop(0, '#1b1250'); g.addColorStop(.35, '#7a2fb0'); g.addColorStop(.65, '#2a56c8'); g.addColorStop(1, '#1b1250'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); spots(x, 70, ['#fff', '#ffd9ff', '#bfe6ff'], .5, 1.8, 7); }},
  {id:'nemesis', lv:40, name:'Stockfish\u2019s Nemesis', text:'Every colour at once. Evaluation: +M1.', color:'#ff5a5a', metal:.45, rough:.2, glow:'#400', cycle:true}
];
export const paintById = id => PAINTS.find(p => p.id === id) || PAINTS[0];
const mats = {}, geos = {}, LUM = c => c.r * .3 + c.g * .59 + c.b * .11;
function matOf(p){
  if (mats[p.id]) return mats[p.id];
  const m = new THREE.MeshStandardMaterial({color:p.color, metalness:p.metal, roughness:p.rough, vertexColors:true, side:THREE.DoubleSide});
  if (p.glow) m.emissive = new THREE.Color(p.glow);
  if (p.draw){ const c = document.createElement('canvas'); c.width = c.height = 128; p.draw(c.getContext('2d')); m.map = new THREE.CanvasTexture(c); m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = 4; }
  return mats[p.id] = m;
}
export function cyclePaint(t){ const m = mats.nemesis; if (m){ m.color.setHSL(t * .12 % 1, .95, .58); m.emissive.setHSL(t * .12 % 1, .9, .12); } }
// how dark each corner of the gun is in its own colours, so grips and barrels stay dark under the paint
function shades(o){
  const n = o.geometry.attributes.position.count, out = new Float32Array(n), m = o.material, U = o.geometry.attributes.uv;
  const img = m.map && m.map.image;
  if (img && U){
    try {
      const c = document.createElement('canvas'), w = c.width = img.width, h = c.height = img.height, x = c.getContext('2d', {willReadFrequently:true}); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, w, h).data, wrap = v => v - Math.floor(v);
      for (let i = 0; i < n; i++){ const k = (Math.min(h - 1, Math.floor(wrap(U.getY(i)) * h)) * w + Math.min(w - 1, Math.floor(wrap(U.getX(i)) * w))) * 4; out[i] = Math.min(1, .16 + (d[k] * .3 + d[k + 1] * .59 + d[k + 2] * .11) / 255 * 1.1); }
      return out;
    } catch (e){}
  }
  return out.fill(m.userData.plain ? 1 : m.name === 'Main' || m.name === 'White' ? 1 : Math.min(1, .1 + LUM(m.color) * 4));
}
/* The gun in one piece, painted. src: the gun as game.js would show it unpainted. key: which gun, so it is worked out once */
export function paintGun(src, key, p){
  let g = geos[key];
  if (!g){
    src.updateMatrixWorld(true);
    const pos = [], nor = [], uv = [], col = [], v = new THREE.Vector3(), q = new THREE.Vector3(), nm = new THREE.Matrix3();
    src.traverse(o => {
      if (!o.isMesh) return; const G = o.geometry, P = G.attributes.position, N = G.attributes.normal, s = shades(o); nm.getNormalMatrix(o.matrixWorld);
      const c = G.index ? G.index.count : P.count;
      for (let i = 0; i < c; i++){
        const k = G.index ? G.index.getX(i) : i; v.fromBufferAttribute(P, k).applyMatrix4(o.matrixWorld); q.fromBufferAttribute(N, k).applyMatrix3(nm).normalize();
        pos.push(v.x, v.y, v.z); nor.push(q.x, q.y, q.z); uv.push(v.z * 5, (Math.abs(q.y) > .75 ? v.x : v.y) * 5); col.push(s[k], s[k], s[k]);
      }
    });
    g = geos[key] = new THREE.BufferGeometry();
    for (const [n, a, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    g.userData.keep = true;
  }
  return new THREE.Mesh(g, matOf(p));
}
