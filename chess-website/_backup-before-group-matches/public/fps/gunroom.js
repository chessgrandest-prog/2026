import * as THREE from 'three';
import { $, V3, ARMS, MAT, PGEO, PH, calm, cfg, gunModel, gunOf, gunRow, keyName, level, markPick, pieceRow, rank, setCfg, tellLook, xpFor } from './game.js';
import { FINISH, PAINTS, PARTS, gunKey, gunShape, paintById, paintClock, stickerSpot } from './paint.js';
import { CHARMS, POPS, SHOTS, clearPops, flashMat, makeCharm, popInto, shotTrail, stepCharms, stepPops } from './trinkets.js';
import { NAME, art, cleanGun, keepArt, kills, ownRig, tidyLook } from './rigs.js';
import { logo, mine } from './sprays.js';
import { chunks, makeDebris } from './shatter.js';
import { paintOf, stickers } from './locker.js';
/* Blunderground: the Guns tab of the Locker, where you change how your guns look. rigs.js keeps the looks and takes them into the game.
   The gun on the left is the real one, drawn by a small renderer of its own that is made the first time somebody opens this. The little pictures of the
   paints and charms are taken with the same one, a few at a time. Nothing at the top level here may use game.js. */
const TABS = {paint:'Paint', art:'Sticker', more:'Extras', shots:'Shots and kills'};
const NAMED = ['Susan', 'Regret', 'Plan B', 'Tax Season', 'Bad Idea', 'Therapy', 'Zugzwang', 'The Last Word', 'Deborah', 'Oops', 'Good Game', 'Mild Concern', 'Grandma', 'Exhibit A', 'No Takebacks', 'Karen', 'Sorry', 'Book Move'];
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; }, btn = (x, f, c) => { const b = el('button', x, c); b.type = 'button'; b.onclick = f; return b; };
let of = 'p', tab = 'paint', part = 4, ready = false, own = '#3f7dff', kind = 's';   // of: the piece. part: 0 to 3, or 4 for the whole gun

/* ---------- the look being changed ---------- */
const stats = () => ARMS[of][gunOf(of)], key = () => gunKey(of, stats()), entry = () => cfg.look[key()] || cfg.look['*'] || {}, paints = () => entry().p || ['factory', 'factory', 'factory', 'factory'];
let toldT = 0;
function save(look){ setCfg({look:tidyLook(look)}); clearTimeout(toldT); toldT = setTimeout(tellLook, 700); build(); marks(); }
function change(o){ const e = {...entry(), ...o}; for (const k in e) if (!e[k]) delete e[k]; if (!cfg.look[key()] && !('n' in o)) delete e.n; save({...cfg.look, [key()]:e}); }
function everywhere(){ const e = {...entry()}, look = {}; delete e.n; look['*'] = e; for (const k in cfg.look) if (cfg.look[k].n) look[k] = {...e, n:cfg.look[k].n}; save(look); say('Every gun looks like this now.'); }
const any = l => l[Math.floor(Math.random() * l.length)], free = l => l.filter(o => o.lv <= level());
function surprise(){
  const l = free(PAINTS), a = any(l).id, b = any(l).id, p = Math.random() < .3 ? [a, a, a, a] : [a, b, any(l).id, Math.random() < .5 ? b : a], e = {p, c:any(free(CHARMS)).id, t:any(free(SHOTS)).id, d:any(free(POPS)).id}; change(e); say(any(['Tasteful.', 'Well, it is certainly a choice.', 'Your enemies will be confused. Good.', 'A crime, but a colorful one.', 'Nobody asked, and yet here we are.']));
}
const say = t => { $('grSay').textContent = t; };

/* ---------- the gun on the left ---------- */
let R = null, sc = null, cam = null, gun = null, mesh = null, shape = null, yaw = 1.1, tilt = .22, held = false, touched = false, raf = 0, last = 0, dirty = true, W = 0, H = 0, fp = false;
const queue = [], pics = new Map(), trails = []; let pawn = null, stage = null, flash = null, kick = 0, back = 0;
function start(){
  if (R) return true; try { R = new THREE.WebGLRenderer({canvas:$('grC'), antialias:true, alpha:true, preserveDrawingBuffer:true}); } catch (e){ $('grC').hidden = true; return false; }
  sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x59657a, 2.2)); const l = new THREE.DirectionalLight(0xffffff, 2.2); l.position.set(-3, 4, 2); sc.add(l); cam = new THREE.PerspectiveCamera(20, 2, .02, 30); stage = {sc, debris:makeDebris(), flock:[]}; const c = $('grC');
  let at = null; c.onpointerdown = e => { if (fp) return void fire(); held = tab === 'art' && entry().s && spot(e) ? 'art' : 'turn'; touched = true; at = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); if (held === 'art') put(e); };
  c.onpointermove = e => { if (!held) return; if (held === 'art') return put(e); yaw += (e.clientX - at[0]) * .009; tilt = Math.max(-1.2, Math.min(1.2, tilt + (e.clientY - at[1]) * .007)); at = [e.clientX, e.clientY]; dirty = true; };
  c.onpointerup = c.onpointercancel = () => { if (held === 'art') change({s:moved}); held = false; }; return true;
}
function build(){   // the gun as it is now
  dirty = true; if (!R) return; if (gun){ gun.removeFromParent(); gun.traverse(o => { if (o.userData.st) for (const m of [o.material].flat()) m.dispose(); }); } const st = stats(); gun = new THREE.Group(); const g = gunModel(of, ownRig(), st); mesh = null; g.traverse(o => { if (o.userData.st) mesh = o; });
  const b = new THREE.Box3().setFromObject(g); gun.add(g); gun.userData = {gun:st, mid:b.getCenter(V3()), size:b.getSize(V3())}; shape = null; try { shape = gunShape(gunModel(of, 'factory', st), key()); } catch (e){} if (!shape) setTimeout(() => { if (open()) build(); }, 600); sc.add(gun); aim();
}
function aim(){   // where the gun and the camera are
  if (!gun) return; const u = gun.userData; fp = tab === 'shots'; gun.rotation.set(0, 0, 0); if (flash) flash.removeFromParent(); $('grC').style.cursor = fp ? 'crosshair' : 'grab';
  if (!fp){ if (pawn) pawn.visible = false; gun.children[0].position.copy(u.mid).negate(); gun.position.set(0, 0, 0); cam.fov = 20; cam.position.set(0, 0, Math.max(1.35, Math.hypot(u.size.z, u.size.x) * 1.12 / Math.min(1, W / H / 2) / .7)); cam.rotation.set(0, 0, 0); return cam.updateProjectionMatrix(); }
  gun.children[0].position.set(0, 0, 0); gun.position.set(.22, 1.4, -.45 - u.gun.g[2] / 2); cam.fov = 55; cam.position.set(0, 1.6, 0); cam.rotation.set(-.12, 0, 0); cam.updateProjectionMatrix();
  const id = entry().t || ''; flash = new THREE.Mesh(new THREE.PlaneGeometry(.26, .26), flashMat(id, true) || new THREE.MeshBasicMaterial({color:0xffd27a, transparent:true, opacity:.8, blending:THREE.AdditiveBlending, depthTest:false})); flash.position.set(0, 0, -u.gun.g[2] / 2 - .03); flash.renderOrder = 10; flash.visible = false; gun.add(flash);
  if (!pawn && PGEO.p){ pawn = new THREE.Group(); const m = new THREE.Mesh(PGEO.p, MAT.b); m.scale.setScalar(1.5 / PH.p); pawn.add(m); sc.add(pawn); } if (pawn){ pawn.position.set(-.35, 0, -4.4); pawn.visible = back <= 0; }
}
let shots = 0;
function fire(){   // at the pawn over there
  if (!fp || !gun) return; dirty = true; kick = 1; flash.rotation.z = Math.random() * 6; const a = V3(.2, 1.42, -.6 - gun.userData.gun.g[2]), hit = pawn && pawn.visible, b = hit ? V3(-.35 + (Math.random() - .5) * .3, .7 + Math.random() * .5, -4.4) : V3(-.35, 1, -9), q = shotTrail(entry().t, a, b) || {l:new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({color:0xffd27a})), ttl:.08}; sc.add(q.l); trails.push(q);
  if (!hit || ++shots % 2) return; const f = {pos:pawn.position.clone(), h:1.5, yaw:0, mat:MAT.b, body:pawn.children[0]}; pawn.visible = false; back = 1.9; if (popInto(entry().d, f, false, stage)) return; const k = 1.5 / PH.p;
  for (const c of chunks(PGEO.p)){ const o = new THREE.Mesh(c.g, MAT.b); o.scale.setScalar(k); o.position.set(f.pos.x + c.c.x * k, c.c.y * k, f.pos.z + c.c.z * k); sc.add(o); stage.debris.add(o, V3((Math.random() - .5) * 4, 1 + Math.random() * 3, (Math.random() - .5) * 4), V3(Math.random() * 9, Math.random() * 9, 0), 1.6, c.r * k); }
}
function demo(){ shots = 1; back = 0; clearPops(stage && stage.flock); if (stage) stage.debris.clear(); if (pawn) pawn.visible = true; setTimeout(() => { if (open() && tab === 'shots') fire(); }, 350); }
const open = () => !$('paint').hidden && !$('pgguns').hidden;
function frame(now){
  raf = 0; if (!open() || !R) return; raf = requestAnimationFrame(frame); if (now - last < 31) return; const dt = Math.min(.05, (now - last) / 1000); last = now; const c = $('grC'), w = c.clientWidth, h = c.clientHeight, z = Math.min(devicePixelRatio || 1, 2); if (!w || !h || !gun) return;
  if (w !== W || h !== H){ W = w; H = h; R.setPixelRatio(z); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); aim(); dirty = true; } const small = queue.some(q => q.c.isConnected); if (small) take(); const alive = !calm.matches || trails.length || stage.flock.length || stage.debris.size || back > 0 || kick > 0;
  if (!small && !dirty && !alive) return; dirty = false; if (!calm.matches) paintClock(now / 1000);
  if (fp){ kick = Math.max(0, kick - dt * 8); flash.visible = kick > .6; gun.position.z = -.45 - gun.userData.gun.g[2] / 2 + kick * kick * .07; gun.rotation.x = kick * kick * .1; if (back > 0 && (back -= dt) <= 0) aim(); } else { gun.rotation.order = 'XYZ'; gun.rotation.set(tilt, yaw + (touched || calm.matches ? 0 : Math.sin(now / 1900) * .42), 0); }
  for (let i = trails.length - 1; i >= 0; i--) if ((trails[i].ttl -= dt) <= 0){ sc.remove(trails[i].l); trails[i].l.geometry.dispose(); trails.splice(i, 1); } stage.debris.step(dt, null, 12); stepPops(dt, stage.flock); stepCharms(dt, sc); R.render(sc, cam);
}
const PW = 170, PHT = 74;
function take(){   // a few of the little pictures, in a corner of the canvas
  const was = gun.visible, pv = pawn && pawn.visible, z = R.getPixelRatio(), c = new THREE.PerspectiveCamera(20, PW / PHT, .02, 10), t0 = performance.now(); gun.visible = false; if (pawn) pawn.visible = false; for (const q of trails) q.l.visible = false; R.setScissorTest(true); R.setViewport(0, 0, PW * 1.5 / z, PHT * 1.5 / z); R.setScissor(0, 0, PW * 1.5 / z, PHT * 1.5 / z);
  while (queue.length && performance.now() - t0 < 14){
    const n = queue.findIndex(q => q.c.isConnected); if (n < 0) break; const [q] = queue.splice(n, 1); const g = new THREE.Group(), o = q.make(); if (!o) continue; const b = new THREE.Box3().setFromObject(o), s = b.getSize(V3()); o.position.sub(b.getCenter(V3())); g.add(o); g.rotation.set(.2, q.yaw ?? 1.15, 0, 'XYZ'); sc.add(g); c.position.z = q.far || Math.max(s.z * 1.24, s.y * 3.3) + .06; R.clear(); R.render(sc, c); sc.remove(g);
    try { q.c.getContext('2d').drawImage(R.domElement, 0, R.domElement.height - PHT * 1.5, PW * 1.5, PHT * 1.5, 0, 0, q.c.width, q.c.height); } catch (e){}
  }
  gun.visible = was; if (pawn) pawn.visible = pv; for (const q of trails) q.l.visible = true; R.setScissorTest(false); R.setViewport(0, 0, W, H);
}
function picture(id, make, o){ let c = pics.get(id); if (!c){ c = el('canvas'); c.width = PW * 1.5; c.height = PHT * 1.5; pics.set(id, c); if (R) queue.push({c, make, ...o}); } return c; }

/* ---------- stickers: by hand or with the sliders ---------- */
let moved = null; const rayC = new THREE.Raycaster();
function spot(e){ if (!mesh || !shape) return null; const r = $('grC').getBoundingClientRect(); rayC.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); gun.updateMatrixWorld(true); const h = rayC.intersectObject(mesh, false)[0]; return h ? mesh.worldToLocal(h.point) : null; }
function put(e){ const p = spot(e); if (!p) return; const s = shape; move({x:(p.z - s.lo[2]) / (s.hi[2] - s.lo[2]), y:(p.y - s.lo[1]) / (s.hi[1] - s.lo[1])}); }
function move(o){ moved = {...(held || moved ? moved || entry().s : entry().s), ...o}; if (mesh && shape) mesh.userData.st.uSp.value.copy(stickerSpot(shape, moved)); dirty = true; for (const i of $('grP').querySelectorAll('[data-s]')) i.value = i.dataset.s === 'r' ? moved.r * 180 / Math.PI : moved[i.dataset.s] * 100; }
function shrink(src, w, h){ for (const n of [128, 96, 64]){ const c = el('canvas'), k = Math.min(n / w, n / h), x = c.getContext('2d'); c.width = c.height = n; x.imageSmoothingQuality = 'high'; x.drawImage(src, (n - w * k) / 2, (n - h * k) / 2, w * k, h * k); for (const q of [.88, .7, .5]){ const u = c.toDataURL('image/webp', q); if (u.length < 16000 || (!u.startsWith('data:image/webp') && u.length < 40000)) return u; if (!u.startsWith('data:image/webp')) break; } } return ''; }
function stick(u){   // u: a data: address, 'logo', or nothing
  if (!u){ change({s:null}); return draw(); } const id = u === 'logo' ? u : keepArt(u), was = entry().s, box = shape && shape.body, tall = shape ? shape.hi[1] - shape.lo[1] : .15, long = shape ? shape.hi[2] - shape.lo[2] : .6; let s = was ? {...was, u:id} : null;
  if (!s){ const z = Math.min(.3, Math.max(.035, (box ? box[4] - box[1] : .1) * .85)); s = {u:id, x:box ? ((box[2] + box[5]) / 2 - shape.lo[2]) / long : .5, y:box ? ((box[1] + box[4]) / 2 - shape.lo[1]) / tall : .5, z, r:0}; } change({s}); draw();
}
async function upload(f){
  if (!f) return; if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type) || f.size > 2e7) return say('That has to be a picture: PNG, JPG, WebP or GIF, up to 20 MB.'); try { const im = await createImageBitmap(f), u = shrink(im, im.width, im.height); im.close(); if (!u) return say('That picture is too detailed. Try a simpler one.'); stick(u); say(''); } catch (e){ say('Your browser can\u2019t open that picture.'); }
}

/* ---------- the choices on the right ---------- */
function cards(box, label, list, now, pick){   // pictures to pick one from: {id, name, text, pic, shut}
  const g = el('div', null, 'grG'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', label); g.dataset.g = label;
  for (const o of list){ const b = btn(null, () => { pick(o.id); }); b.dataset.i = o.id; b.setAttribute('role', 'radio'); b.disabled = !!o.shut; if (o.pic) b.append(o.pic); b.append(el('b', o.name)); if (o.shut || o.text) b.append(el('small', o.shut || o.text)); if (!o.shut && o.text) b.title = o.text; g.append(b); }
  g.now = now; g.onkeydown = e => { const d = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[e.code]; if (!d) return; e.preventDefault(); const l = [...g.children].filter(b => !b.disabled), n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; n.click(); const m = $('grP').querySelector('[data-g="' + label + '"] [data-i="' + n.dataset.i + '"]'); if (m) m.focus(); }; box.append(g); return g;
}
const shut = o => o.lv > level() ? 'Level ' + o.lv : '';
function marks(){   // what is picked, and the lines about it
  for (const g of $('grP').querySelectorAll('.grG')){ const now = g.now(); let one = null; for (const b of g.children){ const on = b.dataset.i === now; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; if (on) one = b; } if (!one && g.children[0]) g.children[0].tabIndex = 0; }
  const e = entry(), n = kills(key()), P = PARTS[key()] || []; $('grN').textContent = e.n || stats().gun; $('grK').textContent = n ? n.toLocaleString() + (n === 1 ? ' victim' : ' victims') : 'No victims yet'; for (const b of $('grP').querySelectorAll('[data-part]')){ const i = +b.dataset.part; b.setAttribute('aria-checked', i === part); b.tabIndex = i === part ? 0 : -1; b.title = b.querySelector('b').textContent = i === 4 ? 'Whole gun' : P[i]; b.querySelector('small').textContent = i === 4 ? '' : nameOf(paints()[i]); }
}
const nameOf = id => id[0] === 'c' && id.length === 8 ? FINISH[id[7]][0] : paintById(id).name;
const picked = () => { const p = paints(); return part < 4 ? p[part] : p.every(x => x === p[0]) ? p[0] : ''; }, brush = id => change({p:paints().map((x, i) => part === 4 || i === part ? id : x)});
function drawPaints(box){
  const row = el('div', null, 'grParts'); row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'Part of the gun'); for (const i of [4, 0, 1, 2, 3]){ const b = btn(null, () => { part = i; const id = picked(); if (/^c[0-9a-f]{6}.$/.test(id)){ own = '#' + id.slice(1, 7); kind = id[7]; } draw(); $('grP').querySelector('[data-part="' + i + '"]').focus(); }); b.dataset.part = i; b.setAttribute('role', 'radio'); b.append(el('b'), el('small')); row.append(b); }
  row.onkeydown = e => { const d = {ArrowRight:1, ArrowLeft:-1}[e.code]; if (!d) return; e.preventDefault(); const l = [...row.children]; l[(l.indexOf(document.activeElement) + d + 5) % 5].click(); }; box.append(row);
  const mix = el('div', null, 'grMix'), c = el('input'), s = el('select'); c.type = 'color'; c.value = own; c.setAttribute('aria-label', 'Your own color'); s.setAttribute('aria-label', 'Finish'); for (const k in FINISH) s.add(new Option(FINISH[k][0], k)); s.value = kind; const go = () => { own = c.value; kind = s.value; brush('c' + own.slice(1).toLowerCase() + kind); }; c.onchange = s.onchange = go; mix.append(el('b', 'Mix your own'), c, s, btn('Use it', go)); box.append(mix);
  const k = key(), t = of, st = stats(); cards(box, 'Paint', PAINTS.map(p => ({id:p.id, name:p.name, text:p.text, shut:shut(p), pic:picture(k + p.id, () => gunModel(t, p.id, st))})), picked, brush); const next = PAINTS.find(p => p.lv > level());
  box.append(el('p', !rank.u ? 'Half of these are free. Sign in on the main site to earn XP and unlock the rest.' : next ? 'You are level ' + rank.level + '. ' + next.name + ' unlocks at level ' + next.lv + ', ' + Math.max(0, xpFor(next.lv) - rank.xp).toLocaleString() + ' XP from here.' : 'You own every paint there is. Seek help.', 'note'));
}
let busy = 0;
async function drawArt(box){
  const n = ++busy, s = entry().s, on = el('div', null, 'grSl'); box.append(el('p', 'A picture on both sides of the gun. Drag it on the gun, or use the sliders. Everybody in the match sees it, unless they hide your sprays.'));
  if (s) for (const [k, name, a, b, v] of [['z', 'Size', 2, 40, s.z * 100], ['r', 'Turn', -180, 180, s.r * 180 / Math.PI], ['x', 'Along the gun', 0, 100, s.x * 100], ['y', 'Up and down', 0, 100, s.y * 100]]){ const l = el('label', name), i = el('input'); i.type = 'range'; i.min = a; i.max = b; i.value = v; i.step = k === 'z' ? .5 : 1; i.dataset.s = k; i.oninput = () => move({[k]:k === 'r' ? i.value * Math.PI / 180 : i.value / 100}); i.onchange = () => { change({s:moved}); moved = null; }; l.append(i); on.append(l); } box.append(on);
  const img = u => { const i = el('img'); i.src = u; i.alt = ''; return i; }, me = mine(), have = art(), all = [{id:'', name:'No sticker', pic:el('i', '\u2205')}, {id:'logo', name:'The ??', pic:logo(96)}], used = s && have[s.u] && {id:s.u, name:'On it now', pic:img(have[s.u])}, how = {}; if (used) all.push(used); if (me) all.push({id:'spray', name:'Your spray', pic:img(me.u)}); how.spray = async () => { const i = new Image(); i.src = me.u; await i.decode(); return shrink(i, i.width, i.height); };
  const hold = el('div'); box.append(hold); const f = el('input'); f.type = 'file'; f.accept = 'image/png,image/jpeg,image/webp,image/gif'; f.hidden = true; f.onchange = () => upload(f.files[0]); box.append(btn('Use a picture', () => f.click()), f);
  const show = () => { hold.textContent = ''; const g = cards(hold, 'Sticker', all, () => entry().s ? entry().s.u : '', async id => { if (id === '' || id === 'logo') return stick(id); if (!how[id]) return; try { const u = await how[id](); if (u) stick(u); else say('That one is too detailed for a gun.'); } catch (e){} }); g.classList.add('sq'); marks(); }; show();
  const d = await stickers(); if (n !== busy || !d || tab !== 'art') return; const o = d.stickers.all(); await d.ready(o.map(q => ['s', d.stickers.title(q)])); if (n !== busy || tab !== 'art') return; const one = (k, name) => { try { all.push({id:'s:' + k, name, pic:paintOf(d, k, 96)}); how['s:' + k] = () => shrink(paintOf(d, k, 256), 256, 256); } catch (e){} }; for (const q of o) one(d.stickers.title(q), q.name); for (const k in d.STICKERS) if (k !== 'logo') one(k, d.STICKERS[k][0]); show();
}
function drawMore(box){
  box.append(el('h3', 'Name')); const w = el('div', null, 'grMix'), i = el('input'), set = () => { const n = cleanGun(i.value); i.value = n; if (n !== (entry().n || '')) change({n}); }; i.type = 'text'; i.maxLength = NAME; i.value = (cfg.look[key()] || {}).n || ''; i.placeholder = stats().gun; i.setAttribute('aria-label', 'Name of this gun'); i.onchange = set; i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter'){ e.preventDefault(); set(); } }; w.append(i, btn('Name it for me', () => { i.value = any(NAMED.filter(n => n !== i.value)); set(); })); box.append(w, el('p', 'Everybody gets to read who, or what, deleted them. Whoever muted you doesn\u2019t.', 'note'));
  const l = el('label', null, 'ck'), k = el('input'); k.type = 'checkbox'; k.checked = !!entry().k; k.onchange = () => change({k:k.checked ? 1 : 0}); l.append(k, ' Kill counter, a little screen on the gun'); box.append(l, el('h3', 'Charm')); cards(box, 'Charm', CHARMS.map(c => ({id:c.id, name:c.name, shut:shut(c), pic:c.id ? picture('charm' + c.id, () => makeCharm(c.id), {yaw:1.2, far:.36}) : el('i', '\u2205')})), () => entry().c || '', id => change({c:id})).classList.add('mid'); box.append(el('p', 'Press ' + keyName(cfg.keys.look) + ' in a fight to show all of this off.', 'note'));
}
function drawShots(box){
  const dot = c => { const i = el('i', null, 'dot'); i.style.background = c; return i; }; box.append(el('h3', 'Your shots')); cards(box, 'Shots', SHOTS.map(o => ({id:o.id, name:o.name, shut:shut(o), pic:dot(o.id === 'rain' ? 'linear-gradient(90deg,#f44,#fc3,#4d6,#4bf,#c6f)' : o.id === 'party' ? 'linear-gradient(90deg,#ff4f6d 25%,#ffd23d 0 50%,#3dd6ff 0 75%,#6dff7a 0)' : o.c || '#ffd27a')})), () => entry().t || '', id => { change({t:id}); demo(); }).classList.add('txt');
  box.append(el('h3', 'What becomes of them')); cards(box, 'Kills', POPS.map(o => ({id:o.id, name:o.name, shut:shut(o)})), () => entry().d || '', id => { change({d:id}); demo(); }).classList.add('txt'); box.append(el('p', 'Click the picture to fire. That pawn volunteered.', 'note'));
}
function draw(){ const box = $('grP'), y = box.scrollTop; moved = null; busy++; box.textContent = ''; for (const b of $('grT').children){ const on = b.dataset.k === tab; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } ({paint:drawPaints, art:drawArt, more:drawMore, shots:drawShots})[tab](box); marks(); box.scrollTop = y; }
function turnTo(){ markPick('gunsMe', of); gunRow($('gunsL'), of, turnTo); touched = false; yaw = 1.1; tilt = .22; build(); draw(); say(''); }
export function openRoom(again){   // again: the level has just come in
  if (!ready){ ready = true; pieceRow('gunsMe', 'pnbrqk', t => { of = t; turnTo(); }); for (const k in TABS){ const b = btn(TABS[k], () => { tab = k; $('grP').scrollTop = 0; draw(); aim(); dirty = true; if (k === 'shots') demo(); }); b.dataset.k = k; b.setAttribute('role', 'radio'); $('grT').append(b); } $('grT').onkeydown = e => { const d = {ArrowRight:1, ArrowLeft:-1}[e.code]; if (!d) return; e.preventDefault(); const l = [...$('grT').children], n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; n.click(); n.focus(); }; $('grAll').onclick = everywhere; $('grAny').onclick = () => { surprise(); draw(); }; $('grNo').onclick = () => { save({...cfg.look, [key()]:{}}); draw(); say('Back to plain. It looks relieved.'); }; }
  start(); if (again) { build(); return draw(); } turnTo(); wake();
}
export function wake(){ if (R && !raf && open()){ last = 0; raf = requestAnimationFrame(frame); } }   // also when somebody comes back to this tab
export function closeRoom(){ if (raf) cancelAnimationFrame(raf); raf = 0; for (const q of trails) sc.remove(q.l); trails.length = 0; if (stage){ clearPops(stage.flock); stage.debris.clear(); } }
