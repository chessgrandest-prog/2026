import * as THREE from 'three';
import { $, V3, ARMS, DUEL_H, MAT, NAMES, PGEO, PH, calm, cfg, gunModel, gunOf, gunRow, keyName, level, makePiece, markPick, pieceRow, rank, setCfg, tellLook, xpFor } from './game.js';
import { TOSS } from './arms.js'; import { TINTS } from './paint-art.js'; import { model } from './throws.js'; import { BODY, wear } from './skins.js'; import { goods, nextUp } from './unlocks.js'; import { signIn } from './signin.js'; import { openTab } from './locker.js';
import { FINISH, PAINTS, PARTS, gunKey, gunShape, paintById, paintClock, stickerSpot } from './paint.js';
import { opened } from './rewards.js';
import { CHARMS, POPS, SHOTS, clearPops, flashMat, makeCharm, popInto, shotTrail, stepCharms, stepPops } from './trinkets.js';
import { GILD, NAME, art, bodyOf, cleanGun, keepArt, kills, mayGild, ownRig, tidyLook, tossOf } from './rigs.js';
import { logo, mine } from './sprays.js';
import { chunks, makeDebris } from './shatter.js';
import { paintOf, stickers } from './locker.js';
/* Blunderground: the Guns tab of the Locker, where you change how your guns look, and since then also the piece that holds them and what it throws (what: 'gun', 'body', 'toss'). rigs.js keeps the looks and takes them into the game.
   The gun on the left is the real one, drawn by a small renderer of its own that is made the first time somebody opens this. The little pictures of the
   paints and charms are taken with the same one, a few at a time. Nothing at the top level here may use game.js. */
const TABS = {paint:'Paint', art:'Sticker', more:'Extras', shots:'Shots and kills'};
const NAMED = ['Susan', 'Regret', 'Plan B', 'Tax Season', 'Bad Idea', 'Therapy', 'Zugzwang', 'The Last Word', 'Deborah', 'Oops', 'Good Game', 'Mild Concern', 'Grandma', 'Exhibit A', 'No Takebacks', 'Karen', 'Sorry', 'Book Move'];
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; }, btn = (x, f, c) => { const b = el('button', x, c); b.type = 'button'; b.onclick = f; return b; };
let of = 'p', tab = 'paint', part = 4, ready = false, own = '#3f7dff', kind = 's';   // of: the piece. part: 0 to 3, or 4 for the whole gun
let what = 'gun', view = 'turn', shown = 'all', hue = '', newFrom = 99, was = 'paint';   // view: how the left side shows it. shown, hue: which paints are in the list. newFrom: what opened after this level is marked as new
const VIEWS = {gun:{turn:'Turn it', hand:'In your hands', worn:'On your piece'}, body:{turn:'The piece', worn:'With the gun'}, toss:{turn:'Turn it', hand:'Throw it'}};
const HUES = {r:['Red', '#e0393e'], o:['Orange', '#ff8a2a'], y:['Yellow and gold', '#ffd23d'], g:['Green', '#45b85a'], b:['Blue', '#3f8bff'], p:['Purple', '#8a4be0'], k:['Pink', '#ff6fb8'], n:['Brown', '#8a5a34'], d:['Dark', '#23272f'], w:['White and silver', '#eef2f8'], m:['All of them', 'conic-gradient(#f44,#fc3,#4d6,#4bf,#c6f,#f44)']};

/* ---------- the look being changed ---------- */
const stats = () => ARMS[of][gunOf(of)], star = () => ({gun:'*', body:'@*', toss:'!*'})[what], key = () => what === 'gun' ? gunKey(of, stats()) : star()[0] + of, entry = () => cfg.look[key()] || cfg.look[star()] || {}, paints = () => entry().p || ['factory', 'factory', 'factory', 'factory'];
let toldT = 0;
function save(look){ setCfg({look:tidyLook(look)}); clearTimeout(toldT); toldT = setTimeout(tellLook, 700); build(); marks(); }
function change(o){ const e = {...entry(), ...o}; for (const k in e) if (!e[k]) delete e[k]; if (!cfg.look[key()] && !('n' in o)) delete e.n; save({...cfg.look, [key()]:e}); }
function everywhere(){
  const e = {...entry()}, look = {}, s = star(); delete e.n; for (const k in cfg.look) if ('@!'.includes(k[0]) ? k[0] !== s[0] : s !== '*') look[k] = cfg.look[k];   // the other two kinds stay as they are
  if (s !== '*'){ look[s] = e; save(look); draw(); return say(what === 'body' ? 'All six of them. Your army has a dress code now.' : 'Everything you throw looks like this now.'); }
  const gold = !!e.p && e.p.includes('aurum'), any = gold ? {...e, p:e.p.map(p => p === 'aurum' ? 'cffc83dc' : p)} : e; look['*'] = any; for (const k in PARTS){ const n = (cfg.look[k] || {}).n, own = gold && mayGild(k); if (n || own) look[k] = {...(own ? e : any), ...(n && {n})}; } save(look); say(gold ? 'Every gun looks like this now. The ones that didn\u2019t earn gold got yellow metal.' : 'Every gun looks like this now.');
}
const any = l => l[Math.floor(Math.random() * l.length)], free = l => l.filter(o => o.lv <= level() && opened(o));
function surprise(){
  if (what !== 'gun'){ const l = free(PAINTS), a = any(l).id, b = any(l).id; change({p:what === 'toss' ? [a, a, a, a] : Math.random() < .4 ? [a, a, a, a] : [a, b, a, a]}); return say(any(what === 'toss' ? ['They will see it coming. Good.', 'Prettier than what it does.', 'Wrapped like a present.'] : ['Your opponents will aim better at that. Enjoy.', 'It looks alive. It isn\u2019t. Not for long.', 'Somewhere a chess teacher just sat down.', 'Dignity was never your strong suit.'])); }
  const l = free(PAINTS), a = any(l).id, b = any(l).id, p = Math.random() < .3 ? [a, a, a, a] : [a, b, any(l).id, Math.random() < .5 ? b : a], e = {p, c:any(free(CHARMS)).id, t:any(free(SHOTS)).id, d:any(free(POPS)).id}; change(e); say(any(['Tasteful.', 'Well, it is certainly a choice.', 'Your enemies will be confused. Good.', 'A crime, but a colorful one.', 'Nobody asked, and yet here we are.']));
}
const say = t => { $('grSay').textContent = t; };

/* ---------- the gun on the left ---------- */
let R = null, sc = null, cam = null, gun = null, mesh = null, shape = null, yaw = 1.1, tilt = .22, held = false, touched = false, raf = 0, last = 0, dirty = true, W = 0, H = 0, fp = false;
const queue = [], pics = new Map(), trails = []; let pawn = null, stage = null, flash = null, kick = 0, back = 0;
function start(){
  if (R) return true; try { R = new THREE.WebGLRenderer({canvas:$('grC'), antialias:true, alpha:true, preserveDrawingBuffer:true}); } catch (e){ $('grC').hidden = true; return false; }
  sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x59657a, 2.2)); const l = new THREE.DirectionalLight(0xffffff, 2.2); l.position.set(-3, 4, 2); sc.add(l); cam = new THREE.PerspectiveCamera(20, 2, .02, 30); stage = {sc, debris:makeDebris(), flock:[]}; const c = $('grC');
  let at = null; c.onpointerdown = e => { if (fp) return void fire(); held = tab === 'art' && view === 'turn' && entry().s && spot(e) ? 'art' : 'turn'; touched = true; at = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); if (held === 'art') put(e); };
  c.onpointermove = e => { if (!held) return; if (held === 'art') return put(e); yaw += (e.clientX - at[0]) * .009; tilt = Math.max(-1.2, Math.min(1.2, tilt + (e.clientY - at[1]) * .007)); at = [e.clientX, e.clientY]; dirty = true; };
  c.onpointerup = c.onpointercancel = () => { if (held === 'art') change({s:moved}); held = false; }; return true;
}
function build(){   // the gun as it is now
  dirty = true; if (!R) return; if (gun){ gun.removeFromParent(); gun.traverse(o => { if (o.userData.st) for (const m of [o.material].flat()) m.dispose(); }); } const st = stats(); gun = new THREE.Group(); const g = what === 'body' ? piece(of, bodyOf(ownRig(), of), view === 'worn' && st) : what === 'toss' ? thing(of, tossOf(ownRig(), of), view === 'hand') : view === 'worn' ? piece(of, bodyOf(ownRig(), of), st) : gunModel(of, ownRig(), st); mesh = null; if (what === 'gun' && view === 'turn') g.traverse(o => { if (o.userData.st) mesh = o; });
  const b = new THREE.Box3().setFromObject(g); gun.add(g); gun.userData = {gun:st, mid:b.getCenter(V3()), size:b.getSize(V3())}; shape = null; if (what === 'gun') try { shape = gunShape(gunModel(of, 'factory', st), key()); } catch (e){} if (what === 'gun' && !shape) setTimeout(() => { if (open()) build(); }, 600); sc.add(gun); aim();
}
function aim(){   // where the gun and the camera are
  if (!gun) return; const u = gun.userData; fp = view === 'hand'; $('grX').hidden = !fp; for (const b of $('grV').children){ b.setAttribute('aria-pressed', b.dataset.v === view); } if (place) place.visible = fp; gun.rotation.set(0, 0, 0); if (flash) flash.removeFromParent(); $('grC').style.cursor = fp ? 'crosshair' : 'grab';
  if (!fp){ if (pawn) pawn.visible = false; gun.children[0].position.copy(u.mid).negate(); gun.position.set(0, 0, 0); cam.fov = 20; cam.position.set(0, 0, Math.max(1.35, u.size.y * 3.25, Math.hypot(u.size.z, u.size.x) * 1.12 / Math.min(1, W / H / 2) / .7)); cam.rotation.set(0, 0, 0); return cam.updateProjectionMatrix(); }
  gun.children[0].position.set(0, 0, 0); gun.position.set(.22, 1.4, -.45 - u.gun.g[2] / 2); cam.fov = cfg.fov; cam.position.set(0, 1.6, 0); cam.rotation.set(0, 0, 0); cam.updateProjectionMatrix();
  const id = entry().t || ''; flash = new THREE.Mesh(new THREE.PlaneGeometry(.26, .26), flashMat(id, true) || new THREE.MeshBasicMaterial({color:0xffd27a, transparent:true, opacity:.8, blending:THREE.AdditiveBlending, depthTest:false})); flash.position.set(0, 0, -u.gun.g[2] / 2 - .03); flash.renderOrder = 10; flash.visible = false; gun.add(flash);
  if (!pawn && PGEO.p){ pawn = new THREE.Group(); const m = new THREE.Mesh(PGEO.p, MAT.b); m.scale.setScalar(1.5 / PH.p); pawn.add(m); sc.add(pawn); } if (pawn){ pawn.position.set(0, 0, -5); pawn.visible = back <= 0; }
  if (!place){ place = new THREE.Group(); const c = el('canvas'), x = c.getContext('2d'); c.width = c.height = 128; for (let i = 0; i < 4; i++){ x.fillStyle = i % 3 ? '#56637a' : '#3a4557'; x.fillRect((i & 1) * 64, (i >> 1) * 64, 64, 64); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(15, 10); t.colorSpace = THREE.SRGBColorSpace; const f = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshLambertMaterial({map:t})), w = new THREE.Mesh(new THREE.PlaneGeometry(60, 3.4), new THREE.MeshLambertMaterial({color:0x2c3547})); f.rotation.x = -Math.PI / 2; w.position.set(0, 1.7, -10); place.add(f, w); sc.add(place); } place.visible = true;
}
let shots = 0, place = null;   // place: a bit of floor and a wall, so that a gun in your hands is somewhere
function piece(t, ids, st){   // the piece as the others see it. st: with this gun in its hand
  const g = new THREE.Group(), o = makePiece(t.toUpperCase()), h = DUEL_H[t]; o.scale.setScalar(h / PH[t]); wear(o, t, ids && ids.some(p => p !== 'factory') ? ids.slice(0, 3) : null, MAT.w); g.add(o); if (st){ const q = gunModel(t, ownRig(), st); q.position.set(.32, h * .5, -.25 - st.g[2] / 2); g.add(q); } return g;
}
function thing(t, id, held){ const g = new THREE.Group(), o = model(t, id); if (held) o.scale.setScalar(t === 'r' ? .2 : t === 'k' ? .6 : t === 'b' ? .9 : .6); g.add(o); return g; }
function lob(){   // throws it at the pawn over there. The real ones hurt more
  const n = TOSS[of].n || 1, hit = pawn && pawn.visible; for (let i = 0; i < n; i++){ const g = model(of, tossOf(ownRig(), of)), x = (i - (n - 1) / 2) * .35; g.position.set(.2, 1.45, -.7); sc.add(g); trails.push({l:g, thrown:true, ttl:.42, age:0, x, hit:hit && !i}); } gun.visible = false; setTimeout(() => { if (gun) gun.visible = true; dirty = true; }, 650);
}
function fire(){   // at the pawn over there
  if (!fp || !gun) return; dirty = true; if (what === 'toss') return void (gun.visible && lob()); kick = 1; flash.rotation.z = Math.random() * 6; const a = V3(.2, 1.42, -.6 - gun.userData.gun.g[2]), hit = pawn && pawn.visible, b = hit ? V3((Math.random() - .5) * .3, .8 + Math.random() * .5, -5) : V3(0, 1.4, -9.9), q = shotTrail(entry().t, a, b) || {l:new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({color:0xffd27a})), ttl:.08}; sc.add(q.l); trails.push(q);
  if (!hit || ++shots % 2) return; down();
}
function down(){   // the pawn goes to pieces, and is back in a moment
  const f = {pos:pawn.position.clone(), h:1.5, yaw:0, mat:MAT.b, body:pawn.children[0]}; pawn.visible = false; back = 1.9; if (popInto(what === 'gun' ? entry().d : '', f, false, stage)) return; const k = 1.5 / PH.p;
  for (const c of chunks(PGEO.p)){ const o = new THREE.Mesh(c.g, MAT.b); o.scale.setScalar(k); o.position.set(f.pos.x + c.c.x * k, c.c.y * k, f.pos.z + c.c.z * k); sc.add(o); stage.debris.add(o, V3((Math.random() - .5) * 4, 1 + Math.random() * 3, (Math.random() - .5) * 4), V3(Math.random() * 9, Math.random() * 9, 0), 1.6, c.r * k); }
}
function demo(){ shots = 1; back = 0; clearPops(stage && stage.flock); if (stage) stage.debris.clear(); if (pawn) pawn.visible = true; setTimeout(() => { if (open() && fp) fire(); }, 350); }
const open = () => !$('paint').hidden && !$('pgguns').hidden;
function frame(now){
  raf = 0; if (!open() || !R) return; raf = requestAnimationFrame(frame); if (now - last < 31) return; const dt = Math.min(.05, (now - last) / 1000); last = now; const c = $('grC'), w = c.clientWidth, h = c.clientHeight, z = Math.min(devicePixelRatio || 1, 2); if (!w || !h || !gun) return;
  if (w !== W || h !== H){ W = w; H = h; R.setPixelRatio(z); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); aim(); dirty = true; } const small = queue.some(q => q.c.isConnected); if (small) take(); const alive = !calm.matches || trails.length || stage.flock.length || stage.debris.size || back > 0 || kick > 0;
  if (!small && !dirty && !alive) return; dirty = false; if (!calm.matches) paintClock(now / 1000);
  if (fp){ kick = Math.max(0, kick - dt * 8); flash.visible = kick > .6; { const k = kick * kick * (.5 + stats().back * .5); gun.position.z = -.45 - gun.userData.gun.g[2] / 2 + k * .1; gun.rotation.x = k * .13; } if (back > 0 && (back -= dt) <= 0) aim(); } else { gun.rotation.order = 'XYZ'; gun.rotation.set(tilt, yaw + (touched || calm.matches ? 0 : Math.sin(now / 1900) * .42), 0); }
  for (const q of trails) if (q.thrown){ q.age += dt; const k = Math.min(1, q.age / .42); q.l.position.set(.2 * (1 - k) + q.x * k, 1.45 - .55 * k + Math.sin(k * Math.PI) * (TOSS[of].roll ? 0 : .35), -.7 - 4.3 * k); if (TOSS[of].roll) q.l.position.y = Math.max(.5, 1.45 - 3 * k); q.l.rotation.x -= dt * 11; }
  for (let i = trails.length - 1; i >= 0; i--) if ((trails[i].ttl -= dt) <= 0){ const q = trails[i]; sc.remove(q.l); if (!q.thrown) q.l.geometry.dispose(); trails.splice(i, 1); if (q.hit) down(); } stage.debris.step(dt, null, 12); stepPops(dt, stage.flock); stepCharms(dt, sc); R.render(sc, cam);
}
const PW = 170, PHT = 74;
function take(){   // a few of the little pictures, in a corner of the canvas
  const was = gun.visible, pl = place && place.visible, pv = pawn && pawn.visible, z = R.getPixelRatio(), c = new THREE.PerspectiveCamera(20, PW / PHT, .02, 10), t0 = performance.now(); gun.visible = false; if (pawn) pawn.visible = false; if (place) place.visible = false; for (const q of trails) q.l.visible = false; R.setScissorTest(true); R.setViewport(0, 0, PW * 1.5 / z, PHT * 1.5 / z); R.setScissor(0, 0, PW * 1.5 / z, PHT * 1.5 / z);
  while (queue.length && performance.now() - t0 < 14){
    const n = queue.findIndex(q => q.c.isConnected); if (n < 0) break; const [q] = queue.splice(n, 1); const g = new THREE.Group(), o = q.make(); if (!o) continue; const b = new THREE.Box3().setFromObject(o), s = b.getSize(V3()); o.position.sub(b.getCenter(V3())); g.add(o); g.rotation.set(.2, q.yaw ?? 1.15, 0, 'XYZ'); sc.add(g); c.position.z = q.far || Math.max(s.z * 1.24, s.y * 3.3) + .06; R.clear(); R.render(sc, c); sc.remove(g);
    try { q.c.getContext('2d').drawImage(R.domElement, 0, R.domElement.height - PHT * 1.5, PW * 1.5, PHT * 1.5, 0, 0, q.c.width, q.c.height); } catch (e){}
  }
  gun.visible = was; if (place) place.visible = pl; if (pawn) pawn.visible = pv; for (const q of trails) q.l.visible = true; R.setScissorTest(false); R.setViewport(0, 0, W, H);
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
  for (const o of list){ const b = btn(null, () => { pick(o.id); }); b.dataset.i = o.id; b.setAttribute('role', 'radio'); b.disabled = !!o.shut; if (o.pic) b.append(o.pic); b.append(el('b', o.name)); if (o.fresh) b.append(el('em', 'New')); if (o.shut || o.text) b.append(el('small', o.shut || o.text)); if (!o.shut && o.text) b.title = o.text; g.append(b); }
  g.now = now; g.onkeydown = e => { const d = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[e.code]; if (!d) return; e.preventDefault(); const l = [...g.children].filter(b => !b.disabled), n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; n.click(); const m = $('grP').querySelector('[data-g="' + label + '"] [data-i="' + n.dataset.i + '"]'); if (m) m.focus(); }; box.append(g); return g;
}
const shut = o => o.earn ? mayGild(key()) ? '' : kills(key()) + ' of ' + o.earn + ' kills with it' : o.lv > level() ? 'Level ' + o.lv : opened(o) ? '' : 'Ranked: ' + o.short, fresh = o => o.lv > newFrom && o.lv <= level();
function marks(){   // what is picked, and the lines about it
  for (const g of $('grP').querySelectorAll('.grG')){ const now = g.now(); let one = null; for (const b of g.children){ const on = b.dataset.i === now; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; if (on) one = b; } if (!one && g.children[0]) g.children[0].tabIndex = 0; }
  const e = entry(), n = what === 'gun' ? kills(key()) : 0, P = what === 'body' ? BODY : PARTS[key()] || []; $('grN').textContent = what === 'body' ? NAMES[of] : what === 'toss' ? TOSS[of].name : e.n || stats().gun;
  $('grK').textContent = what === 'body' ? 'Everybody gets to see it, except you.' : what === 'toss' ? 'The last thing they see.' : (n ? n.toLocaleString() + (n === 1 ? ' victim' : ' victims') : 'No victims yet') + (n < GILD ? '. ' + (GILD - n) + (n ? ' more' : '') + ' for solid gold' : ', so it may wear solid gold'); for (const b of $('grP').querySelectorAll('[data-part]')){ const i = +b.dataset.part; b.setAttribute('aria-checked', i === part); b.tabIndex = i === part ? 0 : -1; b.title = b.querySelector('b').textContent = i === 4 ? what === 'body' ? 'Whole piece' : 'Whole gun' : P[i]; b.querySelector('small').textContent = i === 4 ? '' : nameOf(paints()[i]); }
}
const nameOf = id => id[0] === 'c' && id.length === 8 ? FINISH[id[7]][0] : paintById(id).name;
const picked = () => { const p = paints(); return what === 'toss' ? p[0] : part < 4 ? p[part] : p.slice(0, what === 'body' ? 3 : 4).every(x => x === p[0]) ? p[0] : ''; }, brush = id => change({p:paints().map((x, i) => part === 4 || what === 'toss' || i === part ? id : x)});
function drawPaints(box){
  const row = el('div', null, 'grParts'); row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', what === 'body' ? 'Part of the piece' : 'Part of the gun'); const parts = what === 'toss' ? [] : what === 'body' ? [4, 0, 1, 2] : [4, 0, 1, 2, 3]; row.style.gridTemplateColumns = 'repeat(' + parts.length + ',minmax(0,1fr))'; for (const i of parts){ const b = btn(null, () => { part = i; const id = picked(); if (/^c[0-9a-f]{6}.$/.test(id)){ own = '#' + id.slice(1, 7); kind = id[7]; } draw(); $('grP').querySelector('[data-part="' + i + '"]').focus(); }); b.dataset.part = i; b.setAttribute('role', 'radio'); b.append(el('b'), el('small')); row.append(b); }
  row.onkeydown = e => { const d = {ArrowRight:1, ArrowLeft:-1}[e.code]; if (!d) return; e.preventDefault(); const l = [...row.children]; l[(l.indexOf(document.activeElement) + d + l.length) % l.length].click(); }; if (parts.length) box.append(row);
  const mix = el('div', null, 'grMix'), c = el('input'), s = el('select'); c.type = 'color'; c.value = own; c.setAttribute('aria-label', 'Your own color'); s.setAttribute('aria-label', 'Finish'); for (const k in FINISH) s.add(new Option(FINISH[k][0], k)); s.value = kind; const go = () => { own = c.value; kind = s.value; brush('c' + own.slice(1).toLowerCase() + kind); }; c.onchange = s.onchange = go; mix.append(el('b', 'Mix your own'), c, s, btn('Use it', go)); box.append(mix);
  const k = key(), t = of, st = stats(), w = what, take = id => w === 'body' ? piece(t, [id, id, id]) : w === 'toss' ? thing(t, id) : gunModel(t, id, st), all = PAINTS.filter(p => !p.earn || w === 'gun'), list = all.filter(p => (shown === 'all' || (shown === 'mine') === !shut(p)) && (!hue || TINTS[p.id].includes(hue) || (hue === 'y' && p.earn)));
  const sort = el('div', null, 'grF'), again = s => { draw(); $('grP').querySelector('[data-f="' + s + '"]').focus({preventScroll:true}); }; sort.setAttribute('role', 'group'); sort.setAttribute('aria-label', 'Which paints'); const count = {all:all.length, mine:all.filter(p => !shut(p)).length}; count.shut = count.all - count.mine;
  for (const [id, name] of [['all', 'All'], ['mine', 'Yours'], ['shut', 'Locked']]){ const b = btn(name + ' ' + count[id], () => { shown = id; again(id); }); b.dataset.f = id; b.setAttribute('aria-pressed', shown === id); sort.append(b); }
  for (const h in HUES){ const b = btn(null, () => { hue = hue === h ? '' : h; again('h' + h); }, 'hue'); b.dataset.f = 'h' + h; b.style.background = HUES[h][1]; b.title = HUES[h][0]; b.setAttribute('aria-label', HUES[h][0]); b.setAttribute('aria-pressed', hue === h); sort.append(b); } box.append(sort);
  cards(box, 'Paint', list.map(p => ({id:p.id, name:p.name, text:p.id !== 'factory' ? p.text : w === 'body' ? 'Wood. Honest, boring wood.' : w === 'toss' ? 'As it left the factory. Briefly.' : p.text, shut:shut(p), fresh:fresh(p), pic:picture((w === 'body' ? cfg.set : '') + k + p.id, () => take(p.id))})), picked, brush);
  if (!list.length) box.append(el('p', shown === 'shut' ? 'Nothing locked here. Look at you.' : 'You have nothing in that color yet.', 'note'));
  if (w === 'body'){ const l = el('label', null, 'ck'), c = el('input'); c.type = 'checkbox'; c.checked = cfg.skins; c.onchange = () => setCfg({skins:c.checked}); l.append(c, ' See other people\u2019s painted pieces'); box.append(l, el('p', 'With teams, only the head gets painted. With everybody against everybody, the base keeps its color. Somebody has to know who to shoot.', 'note')); }
  if (!rank.u) box.append(el('p', 'Half of these are free. Sign in to earn XP and unlock the rest.', 'note'));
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
  const l = el('label', null, 'ck'), k = el('input'); k.type = 'checkbox'; k.checked = !!entry().k; k.onchange = () => change({k:k.checked ? 1 : 0}); l.append(k, ' Kill counter, a little screen on the gun'); box.append(l, el('h3', 'Charm')); cards(box, 'Charm', CHARMS.map(c => ({id:c.id, name:c.name, shut:shut(c), fresh:fresh(c), pic:c.id ? picture('charm' + c.id, () => makeCharm(c.id), {yaw:1.2, far:.36}) : el('i', '\u2205')})), () => entry().c || '', id => change({c:id})).classList.add('mid'); box.append(el('p', 'Press ' + keyName(cfg.keys.look) + ' in a fight to show all of this off.', 'note'));
}
function drawShots(box){
  const dot = c => { const i = el('i', null, 'dot'); i.style.background = c; return i; }; box.append(el('h3', 'Your shots')); cards(box, 'Shots', SHOTS.map(o => ({id:o.id, name:o.name, shut:shut(o), fresh:fresh(o), pic:dot(o.id === 'rain' ? 'linear-gradient(90deg,#f44,#fc3,#4d6,#4bf,#c6f)' : o.id === 'party' ? 'linear-gradient(90deg,#ff4f6d 25%,#ffd23d 0 50%,#3dd6ff 0 75%,#6dff7a 0)' : o.c || '#ffd27a')})), () => entry().t || '', id => { change({t:id}); demo(); }).classList.add('txt');
  box.append(el('h3', 'What becomes of them')); cards(box, 'Kills', POPS.map(o => ({id:o.id, name:o.name, shut:shut(o), fresh:fresh(o)})), () => entry().d || '', id => { change({d:id}); demo(); }).classList.add('txt'); box.append(el('p', 'Click the picture to fire. That pawn volunteered.', 'note'));
}
/* ---------- the line at the top: what is next ---------- */
export function paintNext(){
  const b = $('lkNext'), l = nextUp(level()), n = l[0]; b.hidden = false; b.textContent = ''; b.disabled = !n; if (!n) return void b.append(el('span', 'You own everything with a level on it. Seek help.')); const to = xpFor(n.lv), from = xpFor(level()), xp = rank.u ? rank.xp : 0;
  b.append(el('span', 'Level ' + n.lv + ' opens ' + l.map(o => o.say).join(' and ') + (rank.u ? ', ' + Math.max(0, to - xp).toLocaleString() + ' XP to go.' : '. Sign in to earn XP.'))); const i = el('i'); i.style.setProperty('--v', Math.round(Math.max(0, Math.min(1, (xp - from) / (to - from))) * 100) + '%'); b.append(i); b.title = rank.u ? 'You are level ' + rank.level + '. Show me' : 'Sign in';
  b.onclick = () => { if (!rank.u) return signIn(); openTab('guns'); what = 'gun'; shown = 'all'; hue = ''; tab = n.tab; if (view === 'worn' || (tab === 'shots') !== (view === 'hand')) view = tab === 'shots' ? 'hand' : 'turn'; turnTo(); const c = $('grP').querySelector('[data-i="' + n.id + '"]'); if (c){ c.scrollIntoView({block:'center'}); c.classList.add('look'); setTimeout(() => c.classList.remove('look'), 1600); } };
}
function look(v){ view = v; if (tab === 'art' && v !== 'turn'){ tab = 'paint'; draw(); } touched = false; faced(); build(); }
function faced(){ const p = what === 'body' || view === 'worn'; yaw = p ? Math.PI - .55 : 1.1; tilt = p ? .1 : .22; }
function draw(){ const box = $('grP'), y = box.scrollTop; moved = null; busy++; box.textContent = ''; for (const b of $('grT').children){ const on = b.dataset.k === tab; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } $('grT').hidden = what !== 'gun'; $('grAll').textContent = {gun:'Put it on every gun', body:'Put it on every piece', toss:'Put it on everything you throw'}[what]; ({paint:drawPaints, art:drawArt, more:drawMore, shots:drawShots})[tab](box); marks(); box.scrollTop = y; was = tab; }
function turnTo(){
  if (what !== 'gun') tab = 'paint'; if (!VIEWS[what][view]) view = 'turn'; markPick('gunsMe', of); const row = $('gunsL'); gunRow(row, of, turnTo); row.setAttribute('aria-label', NAMES[of] + ': its guns, itself, and what it throws');
  for (const [w, name, text] of [['body', 'The ' + NAMES[of].toLowerCase(), 'Paint the piece itself.'], ['toss', TOSS[of].name, 'Paint what it throws.']]){ const b = btn(null, () => { what = w; part = 4; turnTo(); $('gunsL').querySelector('[data-w=' + w + ']').focus({preventScroll:true}); }, 'also'); b.dataset.w = w; b.setAttribute('role', 'radio'); b.append(el('b', name), el('small', text)); row.append(b); }
  if (what !== 'gun') for (const b of row.children){ const on = b.dataset.w === what; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } else for (const b of row.querySelectorAll('[data-w]')){ b.setAttribute('aria-checked', false); b.tabIndex = -1; }
  const v = $('grV'); v.textContent = ''; for (const k in VIEWS[what]){ const b = btn(VIEWS[what][k], () => look(k)); b.dataset.v = k; v.append(b); } touched = false; faced(); build(); draw(); say('');
}
export function openRoom(again){   // again: the level has just come in
  if (!again) newFrom = rank.u ? rank.seen : 99; paintNext(); if (!ready){ ready = true; $('gunsL').addEventListener('click', e => { const i = [...$('gunsL').children].findIndex(b => b.contains(e.target)); if (what === 'gun' || i < 0 || i >= ARMS[of].length) return; what = 'gun'; part = 4; if (i === gunOf(of)){ e.stopPropagation(); turnTo(); } }, true); pieceRow('gunsMe', 'pnbrqk', t => { of = t; turnTo(); }); for (const k in TABS){ const b = btn(TABS[k], () => { tab = k; $('grP').scrollTop = 0; const v = k === 'shots' ? 'hand' : k === 'art' || (was === 'shots' && view === 'hand') ? 'turn' : view; if (v !== view){ view = v; faced(); build(); } draw(); aim(); dirty = true; if (k === 'shots') demo(); }); b.dataset.k = k; b.setAttribute('role', 'radio'); $('grT').append(b); } $('grT').onkeydown = e => { const d = {ArrowRight:1, ArrowLeft:-1}[e.code]; if (!d) return; e.preventDefault(); const l = [...$('grT').children], n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; n.click(); n.focus(); }; $('grAll').onclick = everywhere; $('grAny').onclick = () => { surprise(); draw(); }; $('grNo').onclick = () => { save({...cfg.look, [key()]:{}}); draw(); say(what === 'body' ? 'Back to plain wood. Dignity restored.' : 'Back to plain. It looks relieved.'); }; }
  start(); if (again) { build(); return draw(); } turnTo(); wake();
}
export function wake(){ if (R && !raf && open()){ last = 0; raf = requestAnimationFrame(frame); } }   // also when somebody comes back to this tab
export function closeRoom(){ if (raf) cancelAnimationFrame(raf); raf = 0; for (const q of trails) sc.remove(q.l); trails.length = 0; if (stage){ clearPops(stage.flock); stage.debris.clear(); } }
