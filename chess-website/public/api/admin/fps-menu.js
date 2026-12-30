import * as THREE from 'three';
import { $, A, T, V3, clamp, NAMES, GLYPH, player, duel, mode, paused, net, cam, climb, shook, cfg, setCfg, cast, rivals, phys, spark, redraw, lockPointer, showOv, lsRead, lsWrite, PGEO, GEO, keyName, gunMesh, letGo, api, NO_MOUSE } from '../../fps/game.js';
import { KEYS, goodKey } from '../../fps/settings.js';
import { room, ME } from '../../fps/ffa.js';
import { MOD, SPELLS, matchId, markOdd, grant, spell, enchant, powers } from '../../fps/mods.js';
/* FPS Chess, the owner's mod menu ("Engine assistance"). The server only gives this file to an admin (accounts/admin.js), and it is
   loaded by modsReady() in fps/mods.js, which also explains how the other players' computers know that it is allowed.

   C       what is switched on. Everything starts switched off after a reload, so no match is spoilt by accident
   PLAIN   the few that change nothing about the fight. Anything else makes the match count for nothing, see permit()
   To add one: a default in C, a line in TABS, and the place where it does something: pre() before the player moves, move() instead of
   phys(), aim() for a shot, see() for the drawing on top. */
const KEY = 'chessfile.fpsmods', MOST = 12;
const C = {
  aim:false, when:'fire', str:60, fov:30, part:'head', vis:true, silent:false, legit:false, trig:false, wait:60, calm:false, tight:false, thru:false,
  fly:false, clip:false, speed:1, jump:1, air:false, goTo:false,
  box:false, name:false, hp:false, dist:false, gun:false, line:false, glow:false, radar:false, ring:false, seen:'#ff5a4a', hid:'#b184ec', ringC:'#ffffff', night:0, noGun:false,
  god:false, ammo:false, noCd:false, rapid:1, dmg:1, one:false, back:false, hand:false
};
const DEF = {...C}, PLAIN = ['when', 'str', 'fov', 'part', 'vis', 'legit', 'wait', 'seen', 'hid', 'ring', 'ringC', 'night', 'noGun'], SWITCHES = Object.keys(DEF).filter(k => typeof DEF[k] === 'boolean' && !['vis', 'legit'].includes(k)), PLAY = Object.keys(DEF).filter(k => !PLAIN.includes(k));
const read = v => { const r = {}; if (v && typeof v === 'object') for (const k in DEF) if (typeof v[k] === typeof DEF[k] && (typeof v[k] !== 'number' || Number.isFinite(v[k])) && (typeof v[k] !== 'string' || /^#[0-9a-f]{6}$/i.test(v[k]) || ['fire', 'hold', 'always', 'head', 'body'].includes(v[k]))) r[k] = v[k]; return r; };
const saved = (() => { const o = lsRead(KEY, {}), b = o.binds && typeof o.binds === 'object' ? o.binds : {}; return {key:goodKey(o.key) ? o.key : 'Backquote', binds:Object.fromEntries(Object.entries(b).filter(([k, c]) => goodKey(c))), sets:(Array.isArray(o.sets) ? o.sets : []).filter(s => s && typeof s.n === 'string').slice(0, MOST), x:+o.x || 0, y:+o.y || 0, tab:o.tab || 'aim'}; })();
const keep = () => lsWrite(KEY, saved);
const isOn = k => typeof DEF[k] === 'boolean' ? C[k] : C[k] !== DEF[k], anyOn = () => PLAY.some(isOn);

/* ---------- permission: nothing that matters works before the server has filed the match ---------- */
let P = {};   // the pass: {gid, on: what it belongs to, id, ok, again: when to ask again, why}
const live = () => !!duel && !duel.over && mode === 'duel', online = () => !!(net || (room() && room().code));
function permit(){
  if (!live()) return false; if (duel.range){ markOdd(); return true; } if (!online()){ markOdd(); return true; } const gid = matchId(), on = net || room().c || room(); if (!gid) return false;
  if (P.gid !== gid || P.on !== on) P = {gid, on, again:0}; if (P.ok){ show(); return true; } if (P.busy || Date.now() < P.again) return false; const p = P; p.busy = true;
  api('/api/admin/fps', 'POST', {gid}).then(r => { p.id = r.id; p.ok = true; p.why = ''; }, e => { p.why = e.message || 'No answer'; p.again = Date.now() + 4000; }).then(() => { p.busy = false; status(); }); return false;
}
const wants = () => ({god:C.god, back:C.back, hand:C.hand});
function show(){   // tell whoever has to know. Again after every change, and for every new match
  const R = room(), w = JSON.stringify([wants(), R ? R.me : 0]), at = R ? R.M : duel; if (P.told === w && P.at === at) return; P.told = w; P.at = at;
  if (R && R.host) grant(R.seats[R.me], P.id, wants()); else { markOdd(P.id); post({}); }
}
const post = m => { const R = room(), c = R ? R.c : net; m = {t:'mod', id:P.id, p:wants(), ...m}; try { c.send(m); } catch (e){} };

/* ---------- your own piece ---------- */
let wrapped = null, on = false;   // on: the powers work right now
const times = {speed:['sp', (v, m) => v * m], rapid:['rate', (v, m) => v / m]};
function wrap(f){   // its numbers, with the menu in between. The original stays as it is, because everybody with that gun shares it
  if (f.st === wrapped) return; const b = f.st, w = Object.create(b), via = (k, get, set) => Object.defineProperty(w, k, {get, set:set || (v => { b[k] = v; })});
  via('sp', () => on ? b.sp * C.speed : b.sp); via('rate', () => on ? b.rate / C.rapid : b.rate); via('spin', () => on && C.rapid > 1 ? 0 : b.spin); via('dmg', () => !on ? b.dmg : C.one ? 6000 : b.dmg * C.dmg); via('spr', () => on && (C.tight || (C.silent && C.aim)) ? 0 : b.spr);
  via('up', () => on && C.calm ? 0 : b.up); via('side', () => on && C.calm ? 0 : b.side); via('back', () => on && C.calm ? .2 : b.back); f.st = wrapped = w;
}
const held = {}, clear = (o, d, f) => cast(o, d, [f]).hits.length > 0;
const spotOf = f => { const [h, b] = f.balls || [[f.h * .8], [f.h * .45]]; return V3(f.pos.x, f.pos.y + (C.part === 'head' ? h[0] : (b || h)[0]), f.pos.z); }, eyeOf = f => V3(f.pos.x, f.pos.y + 1.6, f.pos.z);
const lookOf = f => V3(0, 0, -1).applyEuler(new THREE.Euler(clamp(f.pitch + climb.p, -1.5, 1.5), f.yaw + climb.y, 0, 'YXZ'));
let mark = null, since = 0, slip = {x:0, y:0, t:0}, trigT = 0;
function pick(f){   // who the aimbot goes for: the nearest to the crosshair
  const o = eyeOf(f), d = lookOf(f), wide = (C.legit ? Math.min(C.fov, 24) : C.fov) * Math.PI / 360; let best = null, ba = wide;
  for (const r of rivals(f)){ if (!r || r.dead || r.down || r.hp <= 0 || r.safeT > 0) continue; const v = spotOf(r).sub(o), n = v.length(); v.multiplyScalar(1 / n); const a = d.angleTo(v) * (r === mark ? .7 : 1); if (a < ba && (!(C.vis || C.legit) || clear(o, v, r))){ ba = a; best = {f:r, v}; } } return best;
}
const pulling = () => C.when === 'always' || (C.when === 'hold' ? held[saved.binds.hold || 'KeyX'] : held.fire);
const own = MOD.own = {
  open:false,
  pre(f, dt){   // before the player moves
    f.god = f.thru = f.trig = false; on = anyOn() && permit(); if (!on && f.st !== wrapped) return; wrap(f); if (!on || paused) return;
    f.god = C.god; f.thru = C.thru; if (C.ammo){ f.ammo = f.st.mag; f.rl = 0; } if (C.noCd) f.abT = 0; if (C.calm){ climb.p = climb.y = 0; shook.v = 0; }
    const R = room(); if (R && C.hand && R.seats[R.me]) R.seats[R.me].hand = 1;
    if (C.trig){ const h = cast(eyeOf(f), lookOf(f), rivals(f), f.thru).hits[0]; trigT = h && !(h.f.safeT > 0) ? trigT + dt : 0; f.trig = trigT * 1000 > (C.legit ? Math.max(120, C.wait) : C.wait); }
    if (!C.aim || f.man || (C.silent && !C.legit) || !pulling()) return void (mark = null); const p = pick(f); if (!p) return void (mark = null); if (mark !== p.f){ mark = p.f; since = 0; slip.t = 0; } since += dt;
    let k = C.str >= 100 ? 1 : 1 - Math.exp(-dt * (1.5 + (C.str / 100) ** 2 * 45)), yaw = Math.atan2(-p.v.x, -p.v.z), pitch = Math.asin(clamp(p.v.y, -1, 1));
    if (C.legit){   // a person needs a moment to notice, turns at a normal speed and is sometimes just next to it
      if (since < .22) return; if ((slip.t -= dt) <= 0){ const bad = Math.random() < .3 ? .055 : .014; slip = {x:(Math.random() - .5) * 2 * bad, y:(Math.random() - .5) * 2 * bad, t:.25 + Math.random() * .4}; } yaw += slip.x; pitch += slip.y; k = Math.min(k, 1 - Math.exp(-dt * 9)); }
    const turn = ((yaw - f.yaw - climb.y + Math.PI) % 6.283185 + 6.283185) % 6.283185 - Math.PI; f.yaw += turn * k; f.pitch = clamp(f.pitch + (pitch - f.pitch - climb.p) * k, -1.4, 1.4);
  },
  uses:k => on && C.fly && k === down(),   // this key flies down right now, so it does nothing else
  move(f, dt, d, jump){   // instead of phys(), when flying and the like. True when it did the moving
    if (!on || f.ride || f.man || !(C.fly || C.clip || C.air || C.jump > 1)) return false; const x = f.pos.x, y = f.pos.y, z = f.pos.z, v = f.st.sp * (f.sprintT > 0 ? 1.8 : 1) * dt;
    if (C.fly){ f.padT = T + 1; const up = paused ? 0 : (held[cfg.keys.jump] ? 1 : 0) - (held[down()] ? 1 : 0); f.vy = 0; phys(f, dt, d, false); f.pos.y = clamp(y + up * Math.max(v, 5 * dt), C.clip ? 0 : f.fl || 0, 11); f.vy = 0; if (f.mesh) f.mesh.position.y = f.pos.y; }
    else { const fresh = jump && !held.was; if (jump && (y <= (f.fl || 0) + .001 || (C.air && fresh))) f.vy = 6.2 * Math.sqrt(C.jump); held.was = jump; phys(f, dt, d, false); }
    if (C.clip){ const e = A.half - .5; f.pos.x = clamp(x + d.x * v + f.imp.x * dt, -e, e); f.pos.z = clamp(z + d.z * v + f.imp.z * dt, -e, e); } return true;
  },
  aim(o, base){
    if (on && C.aim && C.legit && Math.random() < .22){ const v = base.clone(), m = .05 + Math.random() * .04, w = Math.random() * 6.28; v.x += Math.cos(w) * m; v.y += Math.sin(w) * m * .5; v.z += Math.sin(w) * m; return v.normalize(); }   // the occasional human error
    if (!on || !C.aim || !C.silent || C.legit) return null; const p = pick(player); return p && p.v;   // the shot goes there, your view stays where it is
  }
};
const down = () => { const used = [...Object.entries(cfg.keys), ...Object.entries(cfg.keys2 || {})].filter(([a]) => a !== 'shove').map(x => x[1]); return ['KeyC', 'KeyZ', 'KeyX', 'KeyV', 'KeyB', 'PageDown'].find(k => !used.includes(k)) || 'KeyZ'; };   // the first of these that does nothing else. Shoving waits while you fly, see uses()
function jumpTo(){   // to whatever you are looking at
  const f = player; if (!live() || !f || f.dead) return; if (!permit()) return flash('Asking the server first. Press it again.'); const o = eyeOf(f), d = lookOf(f), wall = cast(o, d, []).wall, l = Math.min(wall - .7, d.y < -.001 ? -o.y / d.y : 60), e = A.half - .6, p = o.addScaledVector(d, Math.max(0, l));
  spark(V3(f.pos.x, 1, f.pos.z), 0x8fd0ff); f.ride = f.man = null; if (gunMesh) gunMesh.visible = true; f.pos.set(clamp(p.x, -e, e), clamp(p.y, 0, 11), clamp(p.z, -e, e)); f.vy = 0; f.imp.set(0, 0, 0); spark(V3(f.pos.x, f.pos.y + 1, f.pos.z), 0x8fd0ff);
}

/* ---------- the drawing on top ---------- */
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };
const css = el('style'); css.textContent = `
#modC{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}#modS{position:fixed;left:50%;bottom:2px;transform:translateX(-50%);z-index:3;font-size:12px;color:#d5c4ff;text-shadow:0 1px 2px #000,0 0 4px #000;pointer-events:none;white-space:nowrap}
#mod{position:fixed;z-index:20;width:min(620px,96vw);height:min(500px,94vh);display:flex;flex-direction:column;background:#0e0f14f5;border:1px solid #2c2e3a;border-top:2px solid #a06bff;border-radius:6px;box-shadow:0 18px 60px #000b;font-size:14px;line-height:1.3;color:#dcdde6}
#mod[hidden],#mod [hidden],#modS[hidden],#modB[hidden]{display:none!important}#mod header{display:flex;align-items:center;gap:10px;padding:8px 8px 8px 14px;cursor:move;user-select:none;touch-action:none}#mod header b{flex:1;font-size:15px}#mod header small{color:#9a9cad}
#mod button{background:#1b1d27;border:1px solid #34374a;border-radius:4px;color:inherit;padding:5px 11px;transition:none}#mod button:hover{border-color:#a06bff;box-shadow:none}#mod :is(button,input,select):focus-visible{outline:2px solid #c9a9ff;outline-offset:1px}
#modT{display:flex;gap:4px;padding:0 14px 8px;border-bottom:1px solid #2c2e3a}#modT button{flex:1;padding:7px 4px}#modT [aria-selected=true]{background:#3a2766;border-color:#a06bff;color:#fff;font-weight:600}
#modP{flex:1;overflow:auto;padding:12px 14px 0;scrollbar-color:#3f4256 transparent}#modP section{border:1px solid #2c2e3a;border-radius:4px;padding:8px 12px 10px;margin:0 0 12px;break-inside:avoid}#modP h3{margin:0 0 6px;font-size:13px;color:#b99bff;font-weight:600}#modQ{columns:2;column-gap:12px}#modP .all{column-span:all}
.mR{display:flex;align-items:center;gap:8px;min-height:30px}.mR label{flex:1;display:flex;align-items:center;gap:9px;cursor:pointer;min-width:0}.mR input[type=checkbox]{appearance:none;width:15px;height:15px;margin:0;flex:none;border:1px solid #565a72;border-radius:3px;background:#1b1d27;cursor:pointer}.mR input[type=checkbox]:checked{background:#a06bff;border-color:#cdb1ff;box-shadow:inset 0 0 0 2px #1b1d27}
#mod .mK{padding:1px 6px;font-size:12px;color:#8d90a6;min-width:30px}#mod .mK.set{color:#fff;border-color:#a06bff}#mod .mK.wait{background:#3a2766;color:#fff}.mR input[type=color]{width:30px;height:20px;padding:1px;border:1px solid #34374a;border-radius:3px;background:#1b1d27;cursor:pointer}
.mS{display:grid;grid-template-columns:1fr auto;gap:0 8px;margin:5px 0 7px}.mS input{grid-column:1/-1;width:100%;margin:3px 0 0;accent-color:#a06bff;cursor:pointer}.mS output{color:#b9bbcb;font-variant-numeric:tabular-nums}
.mR select,.mR input[type=text]{font:inherit;color:inherit;background:#1b1d27;border:1px solid #34374a;border-radius:4px;padding:4px 7px;min-width:0}.mR input[type=text]{flex:1}#mod p{margin:4px 0 6px;color:#a2a5b8;font-size:13px}
.mG{display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:6px}.mG button{text-align:left;padding:7px 9px;min-width:0;overflow:hidden;text-overflow:ellipsis}#mod .mG button[aria-pressed=true]{background:#3a2766;border-color:#a06bff}#modF{padding:7px 14px;border-top:1px solid #2c2e3a;font-size:13px;color:#a2a5b8;min-height:33px}#modF.odd{color:#ffc46b}
@media (max-width:560px){#modQ{columns:1}}`; document.head.append(css);
const over = el('canvas'); over.id = 'modC'; over.setAttribute('aria-hidden', 'true'); $('duel').after(over); const chip = el('div'); chip.id = 'modS'; chip.hidden = true; document.body.append(chip);
const g = over.getContext('2d'), v3 = new THREE.Vector3(), glows = {}; let dirty = false, spin = 0;
function at(x, y, z){ v3.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); if (v3.z > -.1) return null; v3.applyMatrix4(cam.projectionMatrix); return [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight]; }
const nameOf = f => { const R = room(), s = R && f.seat != null && R.seats[f.seat]; return s ? s.name : net && net.opp ? net.opp : NAMES[f.t]; };
function glow(f, c, show){   // a colored copy that walls don't hide
  if (f.glow && f.glow.parent !== f.mesh) f.glow = null; if (!f.glow){ if (!show || !f.mesh || !f.body) return; f.glow = new THREE.Mesh(PGEO[f.t] || GEO[f.t]); f.glow.scale.copy(f.body.scale); f.glow.renderOrder = 7; f.mesh.add(f.glow); }
  f.glow.visible = show; if (show) f.glow.material = glows[c] = glows[c] || new THREE.MeshBasicMaterial({color:c, transparent:true, opacity:.5, depthTest:false, depthWrite:false, fog:false});
}
let lit = [];
function see(){
  requestAnimationFrame(see); if (NO_MOUSE) return; if (++spin % 20 === 0) status(); const fight = live() && A && player, away = fight && player.dead;   // away: watching, or waiting to come back
  if (away) on = anyOn() && permit(); const looks = fight && on, ring = fight && C.ring && C.aim, draws = looks && ['box', 'name', 'hp', 'dist', 'gun', 'line', 'radar'].some(k => C[k]);
  $('c').style.filter = fight && C.night ? 'brightness(' + (1 - C.night * .0085) + ') saturate(' + (1 - C.night * .004) + ')' : ''; if (fight && gunMesh && !player.man) gunMesh.visible = !C.noGun && !player.dead;
  for (const f of lit) if (!looks || !C.glow || f.dead) glow(f, C.hid, false); lit = [];
  if (!ring && !draws && !(looks && C.glow)){ if (dirty) g.clearRect(0, 0, over.width, over.height); dirty = false; return; }
  if (over.width !== innerWidth || over.height !== innerHeight){ over.width = innerWidth; over.height = innerHeight; } g.clearRect(0, 0, over.width, over.height); dirty = true; const w = innerWidth, h = innerHeight;
  if (ring){ const r = Math.tan((C.legit ? Math.min(C.fov, 24) : C.fov) * Math.PI / 360) / Math.tan(cam.fov * Math.PI / 360) * h / 2; if (r > 0 && r < w){ g.strokeStyle = C.ringC; g.globalAlpha = .6; g.lineWidth = 1.5; g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.stroke(); g.globalAlpha = 1; } }
  if (!looks) return; const eye = away ? cam.position.clone() : eyeOf(player), list = rivals(player).filter(f => f && !f.dead && !f.down && f.hp > 0); g.textAlign = 'center'; g.font = '600 13px Bahnschrift,"Segoe UI",system-ui,sans-serif'; g.lineJoin = 'round';
  for (const f of list){
    const mid = V3(f.pos.x, f.pos.y + f.h * .5, f.pos.z), d = mid.clone().sub(eye), far = d.length(), col = clear(eye, d.normalize(), f) ? C.seen : C.hid; if (C.glow){ glow(f, col, true); lit.push(f); } if (!draws) continue;
    const a = at(f.pos.x, f.pos.y + f.h * 1.08, f.pos.z), b = at(f.pos.x, f.pos.y, f.pos.z); if (!a || !b) continue; const tall = Math.max(8, b[1] - a[1]), wide = tall * .46, x = (a[0] + b[0]) / 2 - wide / 2, y = a[1];
    if (C.box) for (const [c, l] of [['#000a', 3.5], [col, 1.6]]){ g.strokeStyle = c; g.lineWidth = l; g.strokeRect(x, y, wide, tall); }
    if (C.hp){ const q = clamp(f.hp / f.max, 0, 1); g.fillStyle = '#000a'; g.fillRect(x - 8, y - 1, 5, tall + 2); g.fillStyle = 'hsl(' + q * 120 + ' 80% 55%)'; g.fillRect(x - 7, y + tall * (1 - q), 3, tall * q); }
    if (C.line){ g.strokeStyle = col; g.lineWidth = 1.2; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(b[0], b[1]); g.stroke(); }
    const put = (t, ty) => { g.lineWidth = 3; g.strokeStyle = '#000c'; g.strokeText(t, x + wide / 2, ty); g.fillStyle = '#fff'; g.fillText(t, x + wide / 2, ty); }; if (C.name) put(nameOf(f), y - 6); const under = [C.gun && f.st.gun, C.dist && Math.round(far) + ' m'].filter(Boolean).join(', '); if (under) put(under, y + tall + 15);
  }
  if (C.radar){ const R = 74, cx = 14 + R, cy = 250 + R, k = R / 30, s = Math.sin(player.yaw), c = Math.cos(player.yaw); g.fillStyle = '#0e0f14c0'; g.strokeStyle = '#a06bff'; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(cx, cy - 6); g.lineTo(cx - 4, cy + 4); g.lineTo(cx + 4, cy + 4); g.fill();
    for (const f of list){ const dx = f.pos.x - eye.x, dz = f.pos.z - eye.z; let x = (dx * c - dz * s) * k, y = (dx * s + dz * c) * k; const l = Math.hypot(x, y); if (l > R - 6){ x *= (R - 6) / l; y *= (R - 6) / l; } g.fillStyle = C.seen; g.beginPath(); g.arc(cx + x, cy + y, 4, 0, 7); g.fill(); } }
}

/* ---------- pranks ---------- */
const CAST = [   // needs: who it takes. all: works on the whole match, bots: only where there are bots to do it
  ['legs', 'Tiny legs'], ['giant', 'Giant'], ['fluff', 'Confetti gun'], ['flip', 'Upside down'], ['back', 'Reversed keys'], ['zoom', 'Stuck zoom'], ['wide', 'Fish eyes'], ['launch', 'Launch'], ['turn', 'Turn around'], ['empty', 'Empty their gun'], ['freeze', 'Freeze'],
  ['hand', 'Giant hand'], ['warp', 'Swap two players'], ['moon', 'Moon gravity'], ['cult', 'Bots worship you'], ['hunt', 'Bots hunt them']
];
let chosen = new Set();   // seats, or fighters where there are no seats
function victims(){ if (!live() || !player) return []; const R = room(); if (R) return R.seats.map((s, i) => [i, s]).filter(([i, s]) => s && !s.fresh && i !== R.me).map(([i, s]) => ({k:i, n:s.name + (s.bot ? ' (bot)' : ''), foe:!(R.M.K.teams || R.M.K.sides) || s.tm !== ME().tm, off:s.dead})); return rivals(player).slice(0, 12).map((f, i) => ({k:f, n:net ? net.opp || 'Your opponent' : NAMES[f.t] + (duel.solo || f.isPlayer ? '' : ' ' + (i + 1)), foe:true})); }
function magic(k){
  if (!live()) return flash('Start a match first.'); if (!permit()) return flash(P.why ? 'The server said: ' + P.why : 'Asking the server. Try again in a second.'); const R = room(), l = victims(); let to = l.filter(v => chosen.has(v.k)).map(v => v.k); if (l.length === 1) to = [l[0].k];
  if (['cult', 'hunt', 'hand'].includes(k) && !R) return flash('That one needs a free-for-all or a team match.'); if ((k === 'cult' || k === 'hand') && R.me < 0) return flash('You need a seat in the match for that one.'); if (k === 'hand' && R.M.K.coop) return flash('Not on your own team.'); if (k === 'hunt' && !R.M.K.coop && !R.seats.some(s => s && s.bot)) return flash('There are no bots in this match.'); if (k === 'cult' && !R.seats.some(s => s && s.bot)) return flash('There are no bots to worship you. Sad.');
  if (k === 'moon' || k === 'cult') to = []; else if (k === 'warp'){ if (to.length === 1 && !(R && R.me < 0)) to.push(R ? R.me : player); if (to.length !== 2) return flash('Pick two players, or one to swap with you.'); } else if (!to.length) return flash('Pick somebody first.'); if (k === 'hunt') to = to.slice(0, 1);
  if (R) R.host ? spell(R.me, k, to) : post({do:k, to}); else if (k === 'moon'){ A.moon = T + SPELLS.moon.s; if (net) post({do:k}); }
  else if (k === 'warp'){ const f = to.find(x => x !== player), a = [player.pos.x, player.pos.y, player.pos.z], b = [f.pos.x, f.pos.y, f.pos.z]; enchant(player, 'warp', b); enchant(f, 'warp', a); if (net) post({do:k, at:a}); }
  else { for (const f of to) enchant(f, k); if (net) post({do:k}); } const n = CAST.find(c => c[0] === k)[1]; flash(n + '. ' + ['Nobody saw that.', 'You monster.', 'They had it coming.', 'Totally normal chess.'][Math.floor(Math.random() * 4)]);
}

/* ---------- the window ---------- */
const TABS = {
  aim:['Aim', [
    ['Aimbot', [['aim', 'Aimbot'], ['when', 'Pulls', {fire:'While you shoot', hold:'While you hold a key', always:'All the time'}], ['str', 'Strength', 1, 100, 1, v => v + '%'], ['fov', 'How far from the crosshair', 4, 360, 2, v => v + '\u00b0'], ['part', 'Aims at', {head:'The head', body:'The body'}], ['vis', 'Only people you can see'], ['silent', 'Silent: your view stays still']]],
    ['Look legit', [['legit', 'Look legit'], 'Slower, notices people a bit late, and sometimes misses. Turns off silent aim.', ['ring', 'Show the circle', '', 'ringC']]],
    ['Auto-fire', [['trig', 'Shoot when the crosshair is on somebody'], ['wait', 'After', 0, 400, 10, v => v + ' ms']]],
    ['Bullets', [['calm', 'No recoil or shaking'], ['tight', 'No spread'], ['thru', 'Through walls'], ['rapid', 'Fire rate', 1, 6, .5, v => v + 'x'], ['dmg', 'Damage', 1, 10, .5, v => v + 'x'], ['one', 'One hit is enough']]]]],
  move:['Move', [
    ['Flying', [['fly', 'Fly'], () => keyName(cfg.keys.jump) + ' goes up, ' + keyName(down()) + ' goes down.', ['clip', 'Walk through walls']]],
    ['Legs', [['speed', 'Speed', 1, 5, .25, v => v + 'x'], ['jump', 'Jump height', 1, 8, .5, v => v + 'x'], ['air', 'Jump again in the air']]],
    ['Teleport', [['goTo', 'Go to where you look', 'press']]]]],
  see:['See', [
    ['Enemies', [['box', 'Boxes'], ['name', 'Names'], ['hp', 'Health'], ['dist', 'Distance'], ['gun', 'Gun'], ['line', 'Lines to them'], ['radar', 'Radar']]],
    ['Through walls', [['glow', 'Glow through walls'], ['seen', 'In sight', '#'], ['hid', 'Behind a wall', '#']]],
    ['Your screen', [['night', 'Night mode', 0, 80, 5, v => v ? v + '%' : 'Off'], ['noGun', 'Hide your gun'], 'These two change nothing about the fight, so the match still counts.']]]],
  you:['Player', [
    ['Staying alive', [['god', 'God mode'], ['back', 'Come back at once'], 'Coming back at once works in free-for-all and team matches.']],
    ['No limits', [['ammo', 'Endless ammo'], ['noCd', 'No ability cooldown'], ['hand', 'Endless giant hands'], () => keyName(cfg.keys.hand) + ' drops one where you look, in free-for-all and team matches.']]]],
  troll:['Troll', null], sets:['Saved', null]
};
let win, page, foot, tabs = {}, built = false, waiting = null, note = '', noteT = 0, usual = null, listWas = '';
const btn = (x, f, c) => { const b = el('button', x, c); b.type = 'button'; b.onclick = f; return b; };
const flash = t => { note = t; noteT = Date.now() + 3500; status(); if (!own.open) { chip.textContent = t; chip.hidden = false; } };
function keyBtn(id, what, base){   // which key does this. base: it has to have one
  const code = () => id === 'menu' ? saved.key : saved.binds[id] || base, b = btn('', () => { waiting = waiting && waiting.id === id ? null : {id, what, b}; paintKeys(); }, 'mK'); b.dataset.k = id; b.paint = () => { const c = code(), w = waiting && waiting.id === id; b.textContent = w ? 'Press' : c ? keyName(c) : 'key'; b.classList.toggle('set', !!c && !w); b.classList.toggle('wait', !!w); b.setAttribute('aria-label', what + ', key: ' + (w ? 'press one now' : c ? keyName(c) : 'none')); b.title = 'Click, then press a key. Delete removes it.'; }; b.paint(); return b;
}
const paintKeys = () => { for (const b of win.querySelectorAll('.mK')) b.paint(); };
function setKey(code){
  const {id, what} = waiting; if (code === 'Escape'){ waiting = null; return paintKeys(); } if (code === 'Delete' || code === 'Backspace'){ if (id !== 'menu') delete saved.binds[id]; waiting = null; keep(); return paintKeys(); }
  const game = Object.keys(KEYS).find(k => cfg.keys[k] === code); if (!goodKey(code) || game || code === down()) return flash(keyName(code) + ' is taken by the game. Pick another.');
  const other = id !== 'menu' && code === saved.key ? 'menu' : Object.keys(saved.binds).find(k => k !== id && saved.binds[k] === code); if (other === 'menu' || (id === 'menu' && other)) return flash(keyName(code) + ' is in use in this menu already.'); if (other) delete saved.binds[other];
  if (id === 'menu') saved.key = code; else saved.binds[id] = code; waiting = null; keep(); paintKeys(); flash(what + ': ' + keyName(code) + '.');
}
function set(k, v){ C[k] = v; status(); redraw(); }
function line(d){
  if (typeof d !== 'object') return el('p', typeof d === 'function' ? d() : d); const [k, name, a, b, step, say] = d, r = el('div', null, 'mR');
  if (a === 'press'){ r.append(el('label', name), keyBtn(k, name)); return r; }
  if (a === '#'){ const l = el('label', name), i = el('input'); i.type = 'color'; i.value = C[k]; i.oninput = () => set(k, i.value); l.append(i); i.style.marginLeft = 'auto'; r.append(l); return r; }
  if (a && typeof a === 'object'){ const l = el('label', name), s = el('select'); s.style.marginLeft = 'auto'; for (const q in a) s.add(new Option(a[q], q)); s.value = C[k]; const h = k === 'when' ? keyBtn('hold', 'Aimbot, hold', 'KeyX') : null; s.onchange = () => { set(k, s.value); if (h) h.hidden = s.value !== 'hold'; }; l.append(s); r.append(l); if (h){ h.hidden = C[k] !== 'hold'; r.append(h); } return r; }
  if (typeof a === 'number'){ const s = el('label', null, 'mS'), o = el('output'), i = el('input'); i.type = 'range'; i.min = a; i.max = b; i.step = step; i.value = C[k]; i.dataset.c = k; const p = () => { o.textContent = say(+i.value); i.setAttribute('aria-valuetext', o.textContent); }; i.oninput = () => { set(k, +i.value); p(); }; p(); s.append(el('span', name), o, i); return s; }
  const l = el('label'), i = el('input'); i.type = 'checkbox'; i.checked = C[k]; i.dataset.c = k; i.onchange = () => set(k, i.checked); l.append(i, el('span', name)); r.append(l); if (b){ const c = el('input'); c.type = 'color'; c.value = C[b]; c.setAttribute('aria-label', name + ', color'); c.oninput = () => set(b, c.value); r.append(c); } if (SWITCHES.includes(k)) r.append(keyBtn(k, name)); return r;
}
const box = (t, c) => { const s = el('section', null, c); s.append(el('h3', t)); return s; };
function draw(){
  page.textContent = ''; for (const k in tabs){ const sel = k === saved.tab; tabs[k].setAttribute('aria-selected', sel); tabs[k].tabIndex = sel ? 0 : -1; } page.parentNode.setAttribute('aria-labelledby', 'modT-' + saved.tab); listWas = '';
  const secs = TABS[saved.tab][1]; if (secs) for (const [t, rows] of secs){ const s = box(t); for (const d of rows) s.append(line(d)); page.append(s); } else if (saved.tab === 'troll') troll(); else sets(); status();
}
function troll(){
  const who = box('Who', 'all'), l = el('div', null, 'mG'); l.id = 'modW'; who.append(l); page.append(who); const s = box('What', 'all'), b = el('div', null, 'mG'); for (const [k, n] of CAST){ const q = btn(n, () => magic(k)); q.append(''); b.append(q); }
  s.append(b, el('p', 'Everything stops by itself, 20 seconds at most. They see a ghost, never your name.')); page.append(s); people();
}
function people(){   // the list on the troll page. Only made again when somebody came, left or died
  const l = $('modW'); if (!l) return; const v = victims(), ks = v.map(x => x.k); for (const k of chosen) if (!ks.includes(k)) chosen.delete(k); const now = v.map(x => x.n + (x.off ? '-' : '') + chosen.has(x.k)).join('|') + live(); if (now === listWas) return; listWas = now; const had = l.contains(document.activeElement) ? [...l.children].indexOf(document.activeElement) : -1; l.textContent = '';
  if (!v.length) return void l.append(el('p', live() ? 'Nobody here yet.' : 'Start a match first. Then everybody in it shows up here.')); const some = (t, f) => { const l2 = v.filter(f).map(x => x.k), on = l2.length > 0 && l2.every(k => chosen.has(k)) && l2.length === chosen.size, b = btn(t, () => { chosen = new Set(on ? [] : l2); people(); }); b.setAttribute('aria-pressed', on); l.append(b); };
  for (const x of v){ const b = btn(x.n + (x.off ? ', dead' : ''), () => { chosen.has(x.k) ? chosen.delete(x.k) : chosen.add(x.k); people(); }); b.setAttribute('aria-pressed', chosen.has(x.k)); l.append(b); } if (v.length > 1){ some('Everybody', () => true); if (v.some(x => !x.foe)) some('All enemies', x => x.foe); } if (had >= 0 && l.children[had]) l.children[had].focus();
}
const READY = [['Tournament hall', {legit:true, aim:true, str:45, fov:16, ring:false, box:false}], ['X-ray', {glow:true, name:true, hp:true, radar:true}], ['Stockfish mode', {aim:true, str:100, fov:360, vis:false, silent:true, trig:true, wait:0, tight:true, calm:true, ammo:true, rapid:3, god:true, box:true, hp:true, glow:true}], ['Ghost', {fly:true, clip:true, god:true, speed:2, glow:true}]];
const apply = o => { Object.assign(C, DEF, read(o)); status(); };
function sets(){
  const r = box('Ready-made'), g1 = el('div', null, 'mG'); for (const [n, o] of READY) g1.append(btn(n, () => { apply(o); flash(n + ' is on.'); })); r.append(g1); page.append(r);
  const k = box('Keys'), m = el('div', null, 'mR'), p = el('div', null, 'mR'); m.append(el('label', 'Open this menu'), keyBtn('menu', 'Open this menu')); p.append(el('label', 'Panic: everything off'), keyBtn('panic', 'Everything off')); k.append(m, p); page.append(k);
  const s = box('Your own', 'all'), f = el('div', null, 'mR'), i = el('input'); i.type = 'text'; i.maxLength = 24; i.placeholder = 'Name'; i.setAttribute('aria-label', 'Name for what is on now'); const save = () => { const n = i.value.trim() || 'Setup ' + (saved.sets.length + 1), old = saved.sets.findIndex(x => x.n.toLowerCase() === n.toLowerCase()); if (old < 0 && saved.sets.length >= MOST) return flash('Twelve is the most. Remove one first.'); const o = {n, c:{...C}}; if (old < 0) saved.sets.push(o); else saved.sets[old] = o; keep(); draw(); flash(n + ' saved.'); };
  i.onkeydown = e => { if (e.key === 'Enter') save(); }; f.append(i, btn('Save what is on now', save)); s.append(f); if (!saved.sets.length) s.append(el('p', 'Nothing saved yet.'));
  saved.sets.forEach((x, n) => { const q = el('div', null, 'mR'); q.append(el('label', x.n), btn('Load', () => { apply(x.c); flash(x.n + ' is on.'); }), btn('Remove', () => { saved.sets.splice(n, 1); keep(); draw(); })); s.append(q); }); page.append(s);
}
function status(){   // the line at the bottom of the window, and the one at the bottom of the screen
  const n = SWITCHES.filter(k => C[k] && !PLAIN.includes(k)).length + ['speed', 'jump', 'rapid', 'dmg'].filter(k => C[k] > 1).length, fight = live() && !duel.range, bad = fight && online() && anyOn() && !P.ok, t = bad ? (P.why ? 'Nothing works yet. The server said: ' + P.why : 'Asking the server\u2026') : fight ? duel.odd ? 'Haunted: this match counts for nothing, for anybody.' : 'This match still counts. Switch something on and it does not.' : duel && duel.range && live() ? 'Practice never counts, so go wild.' : n ? 'Your next match will not count.' : 'Everything is off.';
  if (Date.now() > noteT) note = ''; if (built){ foot.textContent = note || t; foot.className = !note && fight && duel.odd ? 'odd' : ''; if (own.open && saved.tab === 'troll') people(); if (own.open) for (const i of page.querySelectorAll('[data-c]')){ const c = C[i.dataset.c]; if (i.type === 'checkbox'){ if (i.checked !== c) i.checked = c; } else if (+i.value !== c){ i.value = c; i.oninput(); } } }
  const c = own.open || !fight ? '' : note || (bad ? t : n ? n + (n === 1 ? ' mod on' : ' mods on') : ''); chip.hidden = !c; if (chip.textContent !== c) chip.textContent = c;
}
function build(){
  built = true; win = el('div'); win.id = 'mod'; win.hidden = true; win.setAttribute('role', 'dialog'); win.setAttribute('aria-labelledby', 'modH'); const h = el('header'), t = el('b', 'Engine assistance'), nav = el('div'); t.id = 'modH'; nav.id = 'modT'; nav.setAttribute('role', 'tablist'); page = el('div'); page.id = 'modQ'; const roll = el('div'); roll.id = 'modP'; roll.setAttribute('role', 'tabpanel'); roll.append(page); foot = el('div'); foot.id = 'modF'; foot.setAttribute('role', 'status');
  h.append(t, btn('All off', () => { apply({}); flash('Everything is off.'); }), btn('Close', () => toggle(false)));
  for (const k in TABS){ const b = tabs[k] = btn(TABS[k][0], () => { saved.tab = k; waiting = null; keep(); draw(); }); b.id = 'modT-' + k; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'modP'); nav.append(b); } if (!TABS[saved.tab]) saved.tab = 'aim';
  nav.onkeydown = e => { const d = {ArrowRight:1, ArrowLeft:-1}[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const l = Object.values(tabs), n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; n.click(); n.focus(); };
  win.append(h, nav, roll, foot); document.body.append(win); let drag = null; const place = (x, y) => { saved.x = clamp(x, 0, Math.max(0, innerWidth - win.offsetWidth)); saved.y = clamp(y, 0, Math.max(0, innerHeight - win.offsetHeight)); win.style.left = saved.x + 'px'; win.style.top = saved.y + 'px'; }; win.place = place;
  h.onpointerdown = e => { if (e.target.closest('button')) return; drag = [e.clientX - saved.x, e.clientY - saved.y]; h.setPointerCapture(e.pointerId); }; h.onpointermove = e => { if (drag) place(e.clientX - drag[0], e.clientY - drag[1]); }; h.onpointerup = h.onpointercancel = () => { if (drag){ drag = null; keep(); } }; addEventListener('resize', () => { if (own.open) place(saved.x, saved.y); });
  win.addEventListener('keydown', e => { const x = e.target; if (x.matches('input[type=text]') || (x.matches('input,button,select') && ['Space', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.code))) e.stopPropagation(); });   // the rest still moves your piece
}
function toggle(v = !own.open){
  if (v === own.open || (v && NO_MOUSE)) return; if (!built) build(); own.open = v; win.hidden = !v; waiting = null;
  if (v){ letGo(); held.fire = false; usual = document.activeElement; const again = document.pointerLockElement; if (again) document.exitPointerLock(); draw(); win.place(saved.x || innerWidth - win.offsetWidth - 24, saved.y || Math.max(8, (innerHeight - win.offsetHeight) / 2)); tabs[saved.tab].focus({preventScroll:true}); }
  else { document.activeElement && document.activeElement.blur(); if (live() && !paused) lockPointer(); else if (usual && usual.isConnected) usual.focus(); status(); }
}
const typing = e => e.target instanceof Element && e.target.matches('input[type=text],input:not([type]),input[type=number],textarea,[contenteditable]');
addEventListener('keydown', e => {
  const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); }; if (waiting){ stop(); return e.repeat ? undefined : setKey(e.code); } if (typing(e) && !(own.open && e.code === 'Escape')) return; held[e.code] = true; if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('set').hidden) return;   // the settings page listens for keys too
  if (e.code === saved.key){ stop(); return toggle(); } if (e.code === 'Escape' && own.open){ stop(); return toggle(false); } const k = Object.keys(saved.binds).find(k => saved.binds[k] === e.code); if (!k || (!live() && k !== 'panic')) return;
  if (k === 'hold') return; stop(); if (k === 'panic'){ apply({}); flash('Everything is off.'); } else if (k === 'goTo') jumpTo(); else if (SWITCHES.includes(k)){ set(k, !C[k]); }
}, true);
addEventListener('keyup', e => { held[e.code] = false; }, true); addEventListener('blur', () => { for (const k in held) held[k] = false; });
addEventListener('mousedown', e => { if (e.button === 0 && document.pointerLockElement) held.fire = true; if (own.open && e.target === $('c') && live()){ e.stopImmediatePropagation(); toggle(false); } }, true); addEventListener('mouseup', e => { if (e.button === 0) held.fire = false; }, true);
const open = btn('Mods', () => toggle(true)); open.id = 'modB'; $('setBtn').before(open); const again = btn('Mods', () => toggle(true)); $('ovS').after(' ', again); if (NO_MOUSE) open.hidden = again.hidden = true;
see();
