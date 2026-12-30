import * as THREE from 'three';
import { T, cfg, duel, level, lsRead, lsWrite, net, player, redraw } from './game.js';
import { PARTS, gunKey, gunShape, isPaint, paintById, paintGun } from './paint.js';
import { CHARMS, POPS, SHOTS, counterPic, counterSays, makeCharm, makeCounter } from './trinkets.js';
import { bytesOf, hidden, logo, raw, read, sizeOf } from './sprays.js';
import { clean, hears } from './chat.js'; import { opened } from './rewards.js'; import { gunKill, gunKills, tally as numbers, toast } from './record.js';
import { all, room } from './ffa.js';
/* Blunderground: how everybody's guns look. paint.js has the paints, trinkets.js the charms, shots and kill effects, gunroom.js the page in the Locker.

   A look (cfg.look) is {gun: entry}, with '*' for every gun that has none of its own. An entry, everything in it optional:
     p: four paints, one for each part    s: a sticker, {u: which picture, x, y: where (0 to 1), z: how big, r: how far it is turned}
     Three more kinds of names are in there, with only p: '@p' to '@k' are the pieces themselves (base, body, head), '!p' to '!k' what they throw (one paint), and
     '@*' and '!*' are for all of them. An older version doesn't know these and leaves them out.
     c: a charm    k: the kill counter is on    n: the gun's name    t: its shots    d: what becomes of whoever it beats
   and, only on its way to somebody else, '#': {gun: how many it got}, for the counters.
   A rig is a look in use: {look, pics: the pictures of its stickers, on: 0 when they are hidden, nums: the counters}. Your own is ownRig(). A rig can
   stand wherever game.js wants a paint; 'factory', 'foe' and 'none' are the ones without a look.

   Whatever comes from somebody else goes through tidyLook, which only keeps what it knows. Sticker pictures take the same way as sprays: sizeOf() and
   read() in sprays.js, and whoever hides somebody's sprays, or mutes them, doesn't see their gun stickers either. Don't make a way around that.
   Gun names are text from other people, so they follow the rules of the chat (hears() in chat.js).

   Messages: in a duel the look is p in 'ready' and 'paint', in a group match w in 'pk' and 'lk', which the host passes on with the seat (i).
   gpi: a picture, {k: its name in the look, b: the file}. Always after the look that uses it, and nobody keeps one that no gun uses.
   insp: somebody shows off their gun. None of it changes a fight, so it needs no new NETV. Nothing at the top level here may use game.js. */
export const NAME = 16, ART = 'chessfile.fpsgunart', PX = 128, SHOW = 2.7;   // SHOW: seconds of showing off
const TS = [...'pnbrqk'], BODIES = ['@*', ...TS.map(t => '@' + t)], TOSSES = ['!*', ...TS.map(t => '!' + t)];
const PIC = /^[a-z0-9]{1,10}$/, KEYS = ['*', ...Object.keys(PARTS)], n01 = (v, a = 0, b = 1) => typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : null, has = (l, id) => !!id && l.some(o => o.id === id);
export const cleanGun = t => clean(t).replace(/[@#<>]/g, '').slice(0, NAME).trim();
function tidyEntry(o){
  if (!o || typeof o !== 'object') return null; const r = {}; if (Array.isArray(o.p)){ const p = [0, 1, 2, 3].map(i => isPaint(o.p[i]) ? o.p[i] : 'factory'); if (p.some(x => x !== 'factory')) r.p = p; }
  const s = o.s; if (s && typeof s === 'object' && typeof s.u === 'string' && PIC.test(s.u)) r.s = {u:s.u, x:n01(s.x) ?? .5, y:n01(s.y) ?? .5, z:n01(s.z, .02, .4) ?? .1, r:n01(s.r, -3.15, 3.15) ?? 0};
  if (has(CHARMS, o.c)) r.c = o.c; if (o.k) r.k = 1; if (has(SHOTS, o.t)) r.t = o.t; if (has(POPS, o.d)) r.d = o.d; if (typeof o.n === 'string'){ const n = cleanGun(o.n); if (n) r.n = n; } return r;
}
export function tidyLook(o){   // from this browser or from somebody else's. An older version only sends the name of one paint
  if (typeof o === 'string') return isPaint(o) && o !== 'factory' ? {'*':{p:[o, o, o, o]}} : {}; const r = {}; if (!o || typeof o !== 'object') return r;
  for (const k of KEYS) if (Object.hasOwn(o, k)){ const e = tidyEntry(o[k]); if (e){ if (k === '*') delete e.n; r[k] = e; } }
  for (const k of [...BODIES, ...TOSSES]) if (Object.hasOwn(o, k)){ const e = tidyEntry(o[k]); if (e) r[k] = e.p ? {p:k[0] === '!' ? [e.p[0], e.p[0], e.p[0], e.p[0]] : [e.p[0], e.p[1], e.p[2], e.p[2]]} : {}; }
  for (const k in r) if (!Object.hasOwn(PARTS, k) && r[k].p) r[k].p = r[k].p.map(p => paintById(p).earn ? 'factory' : p);   // gold is for one gun at a time
  if (o['#'] && typeof o['#'] === 'object'){ const c = {}; for (const k in PARTS) if (Object.hasOwn(o['#'], k)) c[k] = Math.floor(n01(o['#'][k], 0, 99999) || 0); r['#'] = c; } return r;
}
const lvOk = (l, id) => { const o = l.find(q => q.id === id); return !!o && o.lv <= level() && opened(o); };
export const paintOk = (id, k) => { const p = paintById(id); return p.earn ? mayGild(k) : p.lv <= level(); }, trinketOk = lvOk;
export const GILD = 100, mayGild = k => Object.hasOwn(PARTS, k) && kills(k) >= GILD;   // k: which gun. Kills with powers from the mod menu were never counted
const GOLD = 'aurum'; let gilt = '', giltAt = -1e9; const gilded = () => { const n = performance.now(); if (n - giltAt > 1500){ giltAt = n; gilt = Object.keys(PARTS).filter(mayGild).join(); } return gilt; };
function allowed(look){   // what this account may wear. What it can't stays in the settings, for when it can
  const r = {}; for (const k in look){ const e = r[k] = {...look[k]}; if (e.p) e.p = e.p.map(p => paintOk(p, k) ? p : 'factory'); if (e.c && !lvOk(CHARMS, e.c)) delete e.c; if (e.t && !lvOk(SHOTS, e.t)) delete e.t; if (e.d && !lvOk(POPS, e.d)) delete e.d; } return r;
}
export const bodyOf = (rig, t) => { const e = rig && rig.look && (rig.look['@' + t] || rig.look['@*']); return e && e.p || null; }, tossOf = (rig, t) => { const e = rig && rig.look && (rig.look['!' + t] || rig.look['!*']); return e && e.p ? e.p[0] : 'factory'; };
export const entryOf = (rig, key) => (rig && rig.look && (rig.look[key] || rig.look['*'])) || null;

/* ---------- sticker pictures ---------- */
export const art = () => { const o = lsRead(ART, {}), r = {}; if (o && typeof o === 'object') for (const k in o) if (PIC.test(k) && typeof o[k] === 'string' && /^data:image\/(webp|png);base64,[\w+/=]+$/.test(o[k]) && o[k].length < 54000) r[k] = o[k]; return r; };
export function keepArt(u){   // a picture for a gun, as a data: address. Returns its name. Those that no gun uses any more go
  let h = 5381; for (let i = 0; i < u.length; i++) h = (h * 33 ^ u.charCodeAt(i)) >>> 0; const id = 'p' + h.toString(36), was = art(), used = new Set([id, ...Object.values(cfg.look).map(e => e.s && e.s.u)]), o = {[id]:u}; for (const k in was) if (used.has(k)) o[k] = was[k]; lsWrite(ART, o); return id;
}
function picOf(rig, id){   // the texture is there at once, and the picture gets drawn on it as soon as it has arrived
  let p = rig.pics[id]; if (!p){ const c = document.createElement('canvas'); c.width = c.height = PX; p = rig.pics[id] = {c, t:new THREE.CanvasTexture(c), b:null, busy:false}; p.t.colorSpace = THREE.SRGBColorSpace; p.t.anisotropy = 4; if (id === 'logo') ink(p, logo(PX)); }
  if (rig.own && !p.busy && id !== 'logo'){ const u = art()[id]; if (u){ p.busy = true; const im = new Image(); im.onload = () => ink(p, im); im.src = u; } } return p;
}
function ink(p, im){ const x = p.c.getContext('2d'); x.clearRect(0, 0, PX, PX); x.drawImage(im, 0, 0, PX, PX); p.t.needsUpdate = true; redraw(); }
const usedBy = look => new Set(KEYS.map(k => look[k] && look[k].s && look[k].s.u).filter(u => u && u !== 'logo'));

/* ---------- rigs ---------- */
const others = new Set(); let mine = null, mineIs = '';
const fresh = own => ({look:{}, pics:{}, on:{value:1}, nums:{}, own, n:0, idle:0});
export function ownRig(){ mine = mine || fresh(true); let k = level() + '.' + (numbers().re || 0) + (numbers().rn || 0) + JSON.stringify(cfg.look); if (k.includes(GOLD)) k += gilded(); if (k !== mineIs){ mineIs = k; mine.look = allowed(cfg.look); drop(mine); } return mine; }
function drop(rig, everything){ const u = everything ? new Set() : usedBy(rig.look).add('logo'); for (const k in rig.pics) if (!u.has(k)){ rig.pics[k].t.dispose(); delete rig.pics[k]; } if (everything) for (const k in rig.nums) rig.nums[k].dispose(); }
export function gotLook(rig, o){   // somebody else's. Returns their rig
  if (!rig){ rig = fresh(false); others.add(rig); } if (++rig.n > 60) return rig; rig.look = tidyLook(o); drop(rig); for (const k in rig.nums) counterSays(rig.nums[k], countOf(rig, k)); rig.on.value = 1; watch(); return rig;
}
export async function gotPic(rig, k, b){   // true when it is a picture that one of their guns uses
  b = raw(b); if (!rig || rig.own || typeof k !== 'string' || !usedBy(rig.look).has(k) || !b || !sizeOf(b)) return false; const p = picOf(rig, k); if (p.busy) return false; p.busy = true;
  const m = await read(b); if (!m) return false; if (rig.pics[k] === p){ ink(p, m.map.image); p.b = b; } m.map.dispose(); m.dispose(); return rig.pics[k] === p;
}
const seatOf = rig => { const r = room(); return r ? r.seats.findIndex(s => s && s.rig === rig) : net && net.rig === rig ? 1 : -1; };
export const rigAt = i => { const r = room(); return r ? r.seats[i] && r.seats[i].rig : i === 1 && net ? net.rig : null; };
export const stickered = i => { const g = rigAt(i); return !!g && typeof g === 'object' && KEYS.some(k => g.look[k] && g.look[k].s); };
export function watch(){   // now and then. Sticker pictures of people whose sprays are hidden are hidden too
  for (const g of others){ g.n = Math.max(0, g.n - .3); const i = seatOf(g); if (i < 0){ if (++g.idle > 40 && !duel){ drop(g, true); others.delete(g); } continue; } g.idle = 0; const v = hidden(i) ? 0 : 1; if (g.on.value !== v){ g.on.value = v; redraw(); } }
}

/* ---------- telling the others ---------- */
export function myLook(){   // your look, as it goes out
  const o = {...ownRig().look}, c = {}; let any = false; for (const k in PARTS) if ((entryOf(mine, k) || {}).k){ c[k] = kills(k); any = true; } if (any) o['#'] = c; return o;
}
const told = new WeakMap();
export function sendPics(c, send){   // after the look: the pictures the other end of c doesn't have yet
  const u = usedBy(ownRig().look), was = told.get(c) || new Set(), a = art(); told.set(c, u); for (const k of u) if (!was.has(k) && a[k]) send({t:'gpi', k, b:bytesOf(a[k])});
}
export function passOn(i, rig, send){   // host of a group match: everything about seat i
  if (!rig || !rig.look) return; send({t:'lk', i, w:rig.own ? myLook() : rig.look}); const a = rig.own ? art() : null; for (const k of usedBy(rig.look)){ const b = a ? a[k] && bytesOf(a[k]) : rig.pics[k] && rig.pics[k].b; if (b) send({t:'gpi', i, k, b}); }
}
export function lookGuest(m, s, i, on){   // host: seat i sent a look or a picture. on: a match is running, so the others want to know
  if (m.t === 'gpi') return void gotPic(s.rig, m.k, m.b).then(ok => { if (ok && on()) all({t:'gpi', i:i(), k:m.k, b:raw(m.b)}, s); }); s.rig = gotLook(s.rig, m.w); if (on()) all({t:'lk', i:i(), w:s.rig.look}, s);
}

/* ---------- on the gun ---------- */
export function buildGun(src, key, rig){   // src: the bare gun. The painted one with everything on it, or src itself
  const e = entryOf(rig, key), g = new THREE.Group(), plain = !e || !e.p, st = e && e.s; const sh = e && (e.p || e.s || e.c || e.k) ? gunShape(src, key) : null;
  g.add(plain && !st ? src : paintGun(src, key, plain ? 'factory' : e.p, st && {tex:picOf(rig, st.u).t, on:rig.on, x:st.x, y:st.y, z:st.z, r:st.r})); if (!sh) return g; const b = sh.body, L = b[5] - b[2];
  if (e.c){ const c = makeCharm(e.c); if (c){ c.position.set(b[0] - .012, b[1] + (b[4] - b[1]) * .4, b[2] + L * .45); g.add(c); } }
  if (e.k){ const t = rig.nums[key] || (rig.nums[key] = counterPic()); counterSays(t, countOf(rig, key)); const c = makeCounter(t); c.position.set(b[0] - .004, b[4] + .004, b[5] - Math.min(.05, L * .2)); c.rotation.set(-.35, -.42, 0, 'YXZ'); g.add(c); }
  return g;
}
export const keyOf = f => gunKey(f.t, f.st), rigOf = f => !f ? null : f.isPlayer ? ownRig() : typeof f.paint === 'object' ? f.paint : null;
export const shotsOf = f => (entryOf(rigOf(f), keyOf(f)) || {}).t || '', popOf = f => f ? (entryOf(rigOf(f), keyOf(f)) || {}).d || '' : '';
export function gunName(f, i){ const n = f && f.st && (entryOf(rigOf(f), keyOf(f)) || {}).n || ''; return n && (f.isPlayer || hears(i)) ? n : ''; }   // i: whose it is

/* ---------- counting ---------- */
export const kills = k => gunKills(k);   // record.js keeps them
const countOf = (rig, k) => rig.own ? kills(k) : (rig.look['#'] || {})[k] || 0;
export function counted(f){   // f got somebody with the gun in its hands
  const rig = rigOf(f), k = f && f.st && keyOf(f); if (!rig || !Object.hasOwn(PARTS, k) || duel.range) return; if (rig.own){ if (duel.odd) return; gunKill(k); giltAt = -1e9; const n = kills(k); if (n === GILD) toast('A hundred kills with this gun. Solid gold is open for it in the Locker.'); else if (n === GILD / 2) toast('Fifty kills with this gun. Fifty more and it can be solid gold.'); } else if (rig.look['#']) rig.look['#'][k] = Math.min(99999, countOf(rig, k) + 1); if (rig.nums[k]) counterSays(rig.nums[k], countOf(rig, k));
}

/* ---------- showing off ---------- */
const ease = v => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); }; let last = -9;
export function showOff(){   // the key
  const now = performance.now() / 1000, f = player; if (!f || f.dead || duel.over || f.rl > 0 || f.scoped || f.man || f.st.none || f.st.reach || T < (f.upT || 0) || now - last < SHOW + .2) return; last = now; f.insp = T; if (duel.mode){ if (duel.mode.tell) duel.mode.tell({t:'insp'}); } else if (net) net.send({t:'insp'});
}
export function shownOff(f){ if (f && !f.dead && !(T - f.insp < SHOW)) f.insp = T; }   // somebody else's
export const enough = f => { if (f) f.insp = -99; };
export function twirl(f){   // how far along, as [how much it is held up, turned about y, rolled]. Null: not now
  const t = T - (f.insp ?? -99); if (!(t >= 0 && t < SHOW)) return null; const up = ease(t / .3) * ease((SHOW - t) / .3); return [up, ease(t / .45) * 1.25 - ease((t - 1.05) / .5) * 2.5 + ease((t - 2.1) / .5) * 1.25, ease((t - 1.95) / .7) * Math.PI * 2];
}
