import * as THREE from 'three';
import { A, T, V3, clamp, player, duel, net, cam, reload, redraw, sfx, phys, botThink, myName, api } from './game.js';
import { room, slam } from './ffa.js';
import { floorAt, climbDown, CAN } from './gadgets.js';
import { TOSS } from './arms.js'; import { SHOVE, shoveDmg } from './moves.js';
import { canToss, pause } from './swap.js';
import { toast } from './record.js';
/* FPS Chess, what every player's page needs to know about the owner's mod menu. The menu itself is not here: the server only hands
   it to the owner (public/api/admin/fps-menu.js, see handleAdmin in accounts/admin.js).

   PASS   Before a power does anything online, the server files the match as haunted and gives the owner's page a pass: a random id
          that belongs to that one match. Every other computer looks the id up (/api/haunt) before it believes anything. So a player
          who edits their own page gets nowhere, and a match with powers can never pay XP or change a rating.
   odd    duel.odd: powers were used, so this match counts for nothing, for anybody.
   GUARD  Without a pass, the others move no faster and hit no harder than their piece and gun can. Generous, because of slow connections.
   SPELLS The pranks. They end by themselves, on a death or with the match, and touch nothing but the game.

   Messages: mod (to the host, or to the other one in a duel): {id, p: powers, do: a spell, to: seats}   odd and spell (from the host): {id, ...}
   The same circle as the other files: nothing at the top level may use game.js. */
export const MOD = {own:null, game:false};   // own: the menu, for whoever has one. game: this chess game against the bot had powers in it
const HEX = /^[0-9a-f]{32}$/, seen = new Map(), num = (v, a, b) => { v = +v; return isFinite(v) ? clamp(v, a, b) : 0; };

/* ---------- passes ---------- */
export function matchId(){   // what the server calls the match that is going on, or '' when it is only on this computer
  const R = room(); if (R) return R.M && R.code ? 'match-' + R.M.seed + '-' + R.code.toUpperCase() : ''; if (!net || !duel) return ''; return net.gid || (duel.friend ? 'duel-' + duel.seed : '');
}
export function check(id){   // which match this pass is for, or ''
  if (!HEX.test(id)) return Promise.resolve(''); if (seen.has(id)) return seen.get(id); if (seen.size > 60) return Promise.resolve('');
  const p = (async () => { for (let i = 0; i < 4; i++){ try { const r = await fetch('/api/haunt?id=' + id); if (r.ok){ const o = (await r.json()).op; return o && o.do === 'fps' && typeof o.gid === 'string' ? o.gid : ''; } if (r.status < 500) return ''; } catch (e){} await new Promise(f => setTimeout(f, 500)); } seen.delete(id); return ''; })(); seen.set(id, p); return p;
}
export const powers = s => { const R = room(); return s && s.pw && R && s.pw.M === R.M ? s.pw : null; };   // what the player in this seat is allowed, in this match
export function markOdd(id){ if (!duel) return; if (duel.range) return void (duel.odd = true); duel.odd = true; if (duel.m && !net) MOD.game = true; const R = room(); if (id && R && R.M) R.M.pass = id; }
const all = (m, not) => { const R = room(); if (R && R.host) for (const s of [...R.seats, ...R.watch]) if (s && s.c && !s.fresh && s !== not) try { s.c.send(m); } catch (e){} };
export function grant(s, id, p){   // host: this seat has a pass
  const R = room(), first = R.M.pass !== id; (R.M.ids = R.M.ids || new Map()).set(id, s.c || s); s.pw = {...(powers(s) || {M:R.M, id}), ...p}; markOdd(id); if (first) all({t:'odd', id}, s);
}
export async function asked(i, s, m){   // host: a guest shows a pass. i: -1 for somebody who only watches
  const R = room(), M = R && R.M, d = duel; if (!M || typeof m.id !== 'string' || (!powers(s) && (s.tries = (s.tries || 0) + 1) > 40)) return; const gid = await check(m.id);
  if (!gid || room() !== R || R.M !== M || duel !== d || d.over || !(i < 0 ? R.watch.includes(s) : R.seats[i] === s) || gid !== matchId()) return; if (M.ids && M.ids.has(m.id) && M.ids.get(m.id) !== (s.c || s)) return;   // a pass is for one seat: the others know its number too
  const p = m.p && typeof m.p === 'object' ? {god:!!m.p.god, back:!!m.p.back, hand:!!m.p.hand} : {}; grant(s, m.id, p); if (m.do) spell(i, m.do, m.to);
}
export async function told(m){   // guest: the host says this match is haunted, or that somebody cast something
  const R = room(), M = R && R.M, gid = await check(m.id); if (!M || !gid || room() !== R || R.M !== M || !duel || gid !== matchId()) return; markOdd(m.id);
  if (m.t === 'spell' && !duel.over && Object.hasOwn(SPELLS, m.k)) land(m.k, Array.isArray(m.to) ? m.to : [], m.at);
}
export async function facing(m, f){   // a duel: the other one shows a pass. f: their piece
  const d = duel, gid = d && await check(m.id); if (!gid || duel !== d || gid !== matchId()) return; f.ok = true; markOdd(m.id); if (d.over || !m.do || !Object.hasOwn(SPELLS, m.do)) return;
  if (m.do === 'moon') moon(); else enchant(player, m.do, m.at);
}

/* ---------- the guard ---------- */
const lines = p => (A.lines || []).some(l => { const d = l.q.clone().sub(l.p), k = clamp(p.clone().sub(l.p).dot(d) / d.lengthSq(), 0, 1); return l.p.clone().addScaledVector(d, k).distanceTo(p) < 3.5; }) || (A.cans || []).some(c => c.at.distanceTo(p) < 3);
export function steady(f, ok){   // f.net.pos is where another computer says f is. Puts it back when that can't be
  const p = f.net.pos, now = performance.now(), g = f.way = f.way || {p:f.pos.clone(), a:12, t:now, air:0}, dt = Math.min(8, (now - g.t) / 1000); g.t = now;
  if (ok || now < (f.looseT || 0)){ g.p.copy(p); g.a = 12; g.air = 0; return; }
  const hung = lines(p) || lines(g.p), fast = hung ? 15 : f.st.sp * (f.st.ab === 'sprint' || f.away ? 1.8 : 1) * 1.15 + 1.5, far = Math.hypot(p.x - g.p.x, p.z - g.p.z); g.a = Math.min(12, g.a) + fast * dt;   // 12 metres of credit cover every ability, and nobody pays for a connection that stood still
  if (far > g.a) p.copy(g.p); else { g.a -= far; g.p.copy(p); }
  const fl = floorAt({pos:p}); g.air = p.y - fl > .4 && !hung && !(f.st.climb && A.boxes.some(b => Math.abs(p.x - b.x) < b.hx + .8 && Math.abs(p.z - b.z) < b.hz + .8 && p.y < b.h + .5)) && !(A.moon > T) ? g.air + dt : 0; if (g.air > 3.6) p.y = fl;
}
export function hits(f, m, ok){   // the damage another computer says f did, as far as that is possible
  if (!f || !f.st) return 0; const d = num(m.d, 0, 9999); if (ok) return d; if (f.fluff > T) return 0; const now = performance.now(), st = f.st;
  if (m.w === 1){ const c = f.shells = (f.shells || []).filter(t => now - t < CAN.wait * 900); if (c.length > 8) return 0; c.push(now); return Math.min(d, CAN.dmg); }
  if (m.w === 2){   // something it threw: one throw at a time, and nobody gets more from it than it can do. The first hit starts the count, because the news of the throw may come later
    const often = st.often || 1, plus = (st.toss || 1) * (st.mx || 1), o = plus !== 1 || often !== 1 ? {...TOSS[f.t], dmg:TOSS[f.t].dmg * plus, cd:TOSS[f.t].cd / often} : TOSS[f.t], p = f.threw; if (!canToss(f)) return 0; if (st.none){ const top = o.dmg * st.dmg * (o.n || (o.hops ? o.hops + 1 : 1)), id = '#' + (m.i ?? m.e ?? ''), all = f.arm = f.arm || {}, b = all[id] = all[id] || {a:top * 2, t:now}; b.a = Math.min(top * 2, b.a + top / pause(f) * 1.15 * (now - b.t) / 1000); b.t = now; const v = Math.min(d, o.dmg * st.dmg + .01, b.a); b.a -= v; return v; } const c = p && now - p.t < (o.life + 2) * 1000 && p.k > 0 ? p : now - (p ? p.t : -1e9) > (o.cd - o.life - 2) * 1000 ? (f.threw = {t:now, k:30}) : null; if (!c) return 0; c.k--; const on = '#' + (m.i ?? m.e ?? ''), v = Math.min(d, o.dmg), had = c[on] || 0; if (had >= o.dmg * (o.n || (o.hops ? o.hops + 1 : 1))) return 0; c[on] = had + v; return v;
  }
  if (m.w === 3){ if (now - (f.shovedT || -1e9) < SHOVE.wait * 850){ if ((f.shoveN = (f.shoveN || 0) + 1) > 2) return 0; } else { f.shovedT = now; f.shoveN = 0; } return st.reach ? 0 : Math.min(d, shoveDmg(f)); }   // three at once, if they stand in line
  if (m.w === 4){ const top = st.own || 0, g = f.ownP = f.ownP || {a:0, t:0}; if (!top) return 0; g.a = Math.min(top * 14, g.a + top * 14 * (now - g.t) / 900); g.t = now; const v = Math.min(d, top, g.a); g.a -= v; return v; }   // Survival with friends: landing on heads and such, see own() in perks.js
  if (st.none) return 0; const one = st.dmg * (st.hs || 1.5) * Math.min(60, st.mx || 1), burst = one * st.pel * (1 + (st.pierce || 0)), rate = burst / st.rate, most = burst + rate * .6, g = f.pace = f.pace || {a:most, t:now}; g.a = Math.min(most, g.a) + rate * 1.15 * Math.min(8, (now - g.t) / 1000); g.t = now;
  const v = Math.min(d, one + .01); if (g.a < v) return 0; g.a -= v; return v;
}
export function owed(f, d){ (f.took = f.took || []).push([performance.now(), d]); }   // a duel: what we did to f, who keeps their own health
export function health(f, hp){   // and what is left of it at most: even behind a shield almost half goes through
  hp = num(hp, -9999, f.max); if (f.ok || !f.took) return hp; const now = performance.now(); return Math.min(hp, f.max - .38 * f.took.reduce((n, [t, d]) => now - t > 2500 ? n + d : n, 0));
}

/* ---------- pranks. s: seconds. me: what the victim reads. screen: only touches what they see, so it respects "no pranks for a week" ---------- */
export const SPELLS = {
  legs:{s:12, me:'Your legs have been downsized'}, giant:{s:15, me:'You are enormous. Easier to hit, too'}, launch:{me:'Gravity has let you go'}, turn:{me:'Look behind you'},
  empty:{me:'Butterfingers. Your bullets are gone'}, freeze:{s:2.5, me:'Touch-move rule: you touched it, now stand there'}, back:{s:10, me:'Your keys have swapped sides'}, fluff:{s:12, me:'Your gun shoots confetti now'},
  flip:{s:12, me:'The world is upside down', screen:true}, zoom:{s:10, me:'You suddenly see far too well', screen:true}, wide:{s:10, me:'You suddenly see far too much', screen:true},
  warp:{me:'You have been moved. J\u2019adoube'}, moon:{s:20, room:true, me:'Somebody turned the gravity down'}, cult:{s:15, room:true}, hunt:{s:20}, hand:{}
};
const quiet = () => { try { return +localStorage.getItem('blunderland.nopranks') > Date.now(); } catch (e){ return false; } };
let marked = new Set(), bits = [], screen = {}, was = null, watching = false;
export function enchant(f, k, at){   // k happens to f. Somebody on another computer only changes in looks here
  const S = SPELLS[k]; if (!f || !A || !S) return; const mine = f === player, here = mine || !f.net, until = T + (S.s || 0); f.looseT = performance.now() + 2500; marked.add(f);
  if (here && ['launch', 'warp', 'freeze'].includes(k)){ if (f.man) climbDown(f); f.ride = null; }
  if (k === 'legs' || k === 'giant' || k === 'fluff' || k === 'back') f[k] = until; else if (k === 'freeze') f.stone = until;
  else if (here && k === 'launch'){ f.vy = 17; f.pos.y += .1; sfx.boing(null); } else if (here && k === 'turn') f.yaw += Math.PI; else if (here && k === 'empty'){ f.ammo = 0; f.rl = 0; reload(f); }
  else if (here && k === 'warp' && Array.isArray(at)){ const e = A.half - .6; f.pos.set(num(at[0], -e, e), num(at[1], 0, 11), num(at[2], -e, e)); f.vy = 0; f.imp.set(0, 0, 0); if (f.way) f.way.p.copy(f.pos); }
  if (mine){ if (S.screen){ if (quiet()) return; const T1 = performance.now() + S.s * 1000; if (k === 'flip') screen.flip = T1; else { screen.zoom = T1; MOD.fov = k === 'zoom' ? 24 : 118; } watch(); } if (S.me && !MOD.own) toast('\u{1F47B} ' + S.me + '.'); } redraw();
}
const moon = () => { A.moon = T + SPELLS.moon.s; if (!MOD.own) toast('\u{1F47B} ' + SPELLS.moon.me + '.'); };
function land(k, to, at){ const R = room(); if (k === 'moon') return moon(); to.slice(0, 8).forEach((i, n) => { const s = R.seats[i]; if (s && s.f && !s.dead) enchant(s.f, k, Array.isArray(at) ? at[n] : null); }); }
export function spell(by, k, to){   // host: seat by casts k
  const R = room(), M = R && R.M; if (!M || !duel || duel.over || !Object.hasOwn(SPELLS, k)) return; const l = [...new Set(Array.isArray(to) ? to : [])].filter(i => R.seats[i] && R.seats[i].f && !R.seats[i].dead).slice(0, 8), send = (k, l, at) => { all({t:'spell', id:M.pass, k, to:l, at}); land(k, l, at); };
  if ((k === 'cult' || k === 'hand') && !R.seats[by]) return; if (k === 'cult') M.cult = {i:by, t:T + SPELLS.cult.s}; else if (k === 'hunt'){ if (l.length) M.hunt = {i:l[0], t:T + SPELLS.hunt.s}; } else if (k === 'hand'){ for (const i of l){ R.seats[by].hand = 1; slam(by, R.seats[i].f.pos, true); } }
  else if (k === 'warp'){ if (l.length === 2){ const [a, b] = l.map(i => R.seats[i].f.pos).map(p => [p.x, p.y, p.z].map(v => Math.round(v * 100) / 100)); send('warp', l, [b, a]); } } else if (k === 'moon' || l.length) send(k, l);
}
export const hunted = s => { const M = room().M, h = M.hunt; if (!h || h.t < T) return null; const q = room().seats[h.i]; return q && q !== s && q.f && !q.dead && !((M.K.teams || M.K.sides) && q.tm === s.tm) ? q.f : null; };
export function kneel(s, dt){   // host: a bot that has found religion. True when it has no time for anything else
  const c = room().M.cult, q = c && c.t > T && room().seats[c.i], f = s.f; if (!q || q === s || q.dead || !q.f) return false; const p = q.f.pos, d = Math.hypot(p.x - f.pos.x, p.z - f.pos.z);
  if (d > 3.4) botThink(f, null, dt, p); else { f.yaw = Math.atan2(f.pos.x - p.x, f.pos.z - p.z); phys(f, dt, V3(), false); } f.mesh.rotation.x = d > 3.4 ? 0 : -.35 - Math.sin(T * 3 + (f.seat || 0)) * .3; if (c.t - T < .1) f.mesh.rotation.x = 0; return true;
}
export function bent(f, dir){ if (f.stone > T){ f.imp.set(0, 0, 0); return V3(); } return f.back > T ? dir.clone().negate() : dir; }   // where f goes when it wants to go to dir

/* ---------- looks ---------- */
const COL = [0xff5a4a, 0xffd23d, 0x5dff7a, 0x4de8ff, 0xff7ae0];
function puff(p, v, n = 16){ for (let i = 0; i < n; i++){ const m = makeBit(COL[i % 5]); m.position.copy(p); m.rotation.set(Math.random() * 6, Math.random() * 6, 0); A.sc.add(m); bits.push({m, v:v.clone().multiplyScalar(3 + Math.random() * 4).add(V3((Math.random() - .5) * 3, 1 + Math.random() * 2, (Math.random() - .5) * 3)), t:1.1 + Math.random() * .5}); } while (bits.length > 220) A.sc.remove(bits.shift().m); }
let geo = null; const mat = {};
function makeBit(c){ geo = geo || Object.assign(new THREE.PlaneGeometry(.07, .05), {userData:{keep:true}}); return new THREE.Mesh(geo, mat[c] = mat[c] || new THREE.MeshBasicMaterial({color:c, side:THREE.DoubleSide})); }
export function stepMods(dt){   // every frame of a fight
  if (was !== A){ was = A; bits = []; for (const f of marked) if (f !== player) marked.delete(f); }
  for (const f of marked){
    const legs = f.legs > T, big = f.giant > T, fluff = f.fluff > T, k = big ? 1.8 : 1, z = f.size || 1, h = legs ? .55 : 1, look = k + '|' + h;
    if (f.look !== look){ if (f.balls0 === undefined) f.balls0 = f.balls || null; f.look = look; if (f.mesh) f.mesh.scale.set(k * z, k * h * z, k * z); f.balls = k === 1 && h === 1 ? f.balls0 || undefined : (f.balls0 || [[f.h * .8, .3, true], [f.h * .45, .55, false]]).map(([y, r, q]) => [y * k * h, r * k, q]); }
    if (fluff){ const shot = f === player ? f.ammo < (f.had ?? 99) : f.mfT > (f.had2 ?? 0); if (shot){ const d = f === player ? cam.getWorldDirection(V3()) : V3(-Math.sin(f.yaw), 0, -Math.cos(f.yaw)); puff(f === player ? cam.localToWorld(V3(.2, -.16, -.9)) : V3(f.pos.x, f.pos.y + f.h * .5, f.pos.z).addScaledVector(d, .9), d); } f.had = f.ammo; f.had2 = f.mfT; }
    if (!legs && !big && !fluff && !(f.stone > T) && !(f.back > T)) marked.delete(f);
  }
  for (let i = bits.length - 1; i >= 0; i--){ const b = bits[i]; b.t -= dt; b.v.multiplyScalar(Math.exp(-2.2 * dt)); b.v.y -= 3.4 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += dt * 9; if (b.t <= 0){ A.sc.remove(b.m); bits.splice(i, 1); } }
}
function watch(){   // the screen goes back to normal on time, whatever happens to the match
  if (watching) return; watching = true; const c = document.getElementById('c'), go = () => { const now = performance.now(), on = A && duel && !duel.over, flip = on && screen.flip > now, zoom = on && screen.zoom > now; c.style.rotate = flip ? '180deg' : ''; if (!zoom) MOD.fov = 0; if (flip || zoom) requestAnimationFrame(go); else { watching = false; screen = {}; redraw(); } }; go();
}

/* ---------- the menu, if the server hands one out ---------- */
export async function modsReady(){ if (!myName()) return; try { if ((await api('/api/me')).admin) await import('../api/admin/fps-menu.js'); } catch (e){ console.warn('mod menu', e.message); } }
