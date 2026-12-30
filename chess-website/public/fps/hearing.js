import { $, A, bot, cam, cast, cfg, clamp, duel, player, rivals, sfx, V3, ear } from './game.js';
import { floorAt } from './gadgets.js';
import { loud } from './brain.js';
/* Blunderground, what you hear of the others: steps, landings and reloads, from the right side, duller behind a wall. Crouching makes no noise.
   Bots hear you the same way: f.loudT in brain.js. With cfg.seen the sounds are also marks around the crosshair, for whoever plays without sound.
   Nothing at the top level here may use game.js. */
const STRIDE = 2.05, FAR = 19, SOFT = 1.6, WAIT = 45, MOST = 5;   // STRIDE: metres between two steps. SOFT: slower than this nobody hears you. WAIT: milliseconds between two steps of anybody. MOST: how many of them make a noise at once
const HEAVY = {p:.85, n:1, b:.95, r:1.5, q:1, k:1.4}; let last = 0;
function others(){   // everybody but you
  const l = duel.mode ? [...new Set([...(duel.mode.everyone ? duel.mode.everyone() : []), ...rivals(player)])] : duel.range ? [] : [bot]; return l.filter(f => f && f !== player && !f.dead && f.hp > 0);
}
const wall = p => { const o = cam.position, d = V3(p.x - o.x, p.y + 1 - o.y, p.z - o.z), l = d.length(); return cast(o, d.normalize(), []).wall < l - .4; };
export function spotOf(p){ const e = ear(p); e.dull = wall(p) ? .5 : 1; return e; }   // where a sound comes from, and whether something is in between
export function hearAll(dt){   // every frame of a fight
  if (dt <= 0 || !A || !player) return; const foes = rivals(player), l = others().map(f => [f, Math.hypot(f.pos.x - cam.position.x, f.pos.z - cam.position.z)]).sort((a, b) => a[1] - b[1]);
  l.forEach(([f, far], i) => {
    const h = f.walk = f.walk || {x:f.pos.x, z:f.pos.z, y:f.pos.y, d:0, top:0, r:0}, moved = Math.hypot(f.pos.x - h.x, f.pos.z - h.z), mine = far < FAR && i < MOST, k = foes.includes(f) ? 1 : .35; h.x = f.pos.x; h.z = f.pos.z;
    const air = f.pos.y - floorAt(f) > .08; if (air) h.top = Math.max(h.top, f.pos.y); else if (h.top){ if (h.top - f.pos.y > .7 && mine){ sfx.land(spotOf(f.pos), k); show(f, k); } if (h.top - f.pos.y > .7) loud(f); h.top = 0; }
    if (!air && moved < 1.5 && moved / dt > SOFT && !((f.low || 0) > .5) && !f.ride && !f.man){ h.d += moved; if (h.d > STRIDE){ h.d %= STRIDE; loud(f); const now = performance.now(); if (mine && now - last > WAIT){ last = now; sfx.step((HEAVY[f.t] || 1) * k * (f.bite ? .55 : 1), spotOf(f.pos)); show(f, k); } } }
    const rl = f.rl > 0 || !!(f.net && f.net.rl); if (!rl) h.r = 0; else if (!f.st.none && !f.st.reach){ h.r = Math.max(h.r, 1e-4) + dt / (f.st.rl || 1.5); const n = [.12, .58, .86].filter(q => h.r >= q).length; if (n > (h.part || 0) && far < 14 && i < MOST){ sfx.reload(f.t, n - 1, spotOf(f.pos), k); if (n === 1) show(f, k, 'r'); } h.part = n; } if (!rl) h.part = 0;
  });
}

/* ---------- for whoever plays without sound: a mark around the crosshair, on the side the noise came from ---------- */
const marks = []; let box = null;
export function show(f, k = 1, what = ''){   // what: r is a reload, s a shot
  if (!cfg.seen || A.dark || k < 1 || !player || player.dead) return; box = box || $('heard'); let m = marks.find(q => q.f === f && q.what === what); if (!m){ const e = document.createElement('i'); e.className = what; e.append(document.createElement('b')); box.append(e); m = {f, e, what}; marks.push(m); } m.t = .7; m.p = f.pos.clone();
}
export function stepShown(dt){
  if (!marks.length) return; for (let i = marks.length - 1; i >= 0; i--){ const m = marks[i]; m.t -= dt; if (m.t <= 0 || !player || player.dead || duel.over){ m.e.remove(); marks.splice(i, 1); continue; } const a = Math.atan2(m.p.x - player.pos.x, m.p.z - player.pos.z) - player.yaw, d = Math.hypot(m.p.x - player.pos.x, m.p.z - player.pos.z); m.e.style.transform = 'rotate(' + (Math.PI - a) + 'rad)'; m.e.style.opacity = clamp(m.t * 2.5, 0, 1) * clamp(1.15 - d / 24, .25, 1); }
}
export const dropShown = () => { for (const m of marks) m.e.remove(); marks.length = 0; };
