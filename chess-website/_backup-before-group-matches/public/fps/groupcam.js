import * as THREE from 'three';
import { $, A, T, V3, cfg, cam, player, duel, clamp, ear, sfx, spark, tracer, redraw, gunModel, ownLook } from './game.js';
import { shotsOf, rigOf } from './rigs.js';
import { squash, eyeOf } from './moves.js';
/* Blunderground, the killcam in group matches: while you wait to come back you see your last moments through the eyes of whoever got you.
   Only numbers are remembered (where everybody was, and the shots), for KEEP seconds. While it runs the others are drawn where they were,
   and put back by the next frame of the match, which never stops. ffa.js calls camRec, camShot, camFrom, camStep, camDraw and camOff. */
const KEEP = 4.5, GAP = 1 / 31, WAIT = .3, RATE = .86, EXTRA = .22;   // WAIT: seconds after your death before it starts. EXTRA: how much of what came after it you still see
let log = [], shots = [], last = 0, kc = null;
export const replaying = () => !!kc && kc.on;
export function camRec(seats){   // every frame: where everybody is
  if (!cfg.killcam) return; if (T < last) log = [], shots = [], last = 0; if (T - last < GAP) return; last = T; log.push({T, s:seats.map(s => s && s.f && !s.dead ? [s.f, s.f.pos.x, s.f.pos.y, s.f.pos.z, s.f.yaw, s.f.low || 0, s.f.shieldT > 0 || (s.f.net && s.f.net.sh) ? 1 : 0] : null)});
  while (log.length && log[0].T < T - KEEP) log.shift(); while (shots.length && shots[0].T < T - KEEP) shots.shift();
}
export function camShot(f, a, ends){ if (cfg.killcam && shots.length < 400) shots.push({T, f, a, ends}); }
export function camFrom(seat, me, wait, text){   // you just died. seat: who did it, wait: seconds until you are back
  camOff(); const f = log.length && log[log.length - 1].s[seat], long = Math.min(3, wait - WAIT - .1); if (!cfg.killcam || !f || long < 1.2) return; const end = T + EXTRA; kc = {seat, me, at:T, t:end - long * RATE, end, by:f[0], f:player, text, on:false, shown:[], flash:0};
}
function begin(){
  const k = kc, g = gunModel(k.by.t, rigOf(k.by) || k.by.paint || 'factory', k.by.st); k.on = true; k.t = Math.max(k.t, log.length ? log[0].T : 0); k.shots = shots.filter(s => s.T >= k.t && s.T <= k.end); for (const o of cam.children) o.visible = false; g.position.set(.22, -.2, -.45 - k.by.st.g[2] / 2); if (!k.by.st.none && !k.by.st.reach) cam.add(g); k.gun = g;
  const m = k.me3 = new THREE.Group(); m.add(ownLook(k.f)); m.traverse(o => { o.userData.keep = true; }); A.sc.add(m); $('duel').classList.add('gkc'); $('gkcT').textContent = k.text;
}
function where(t, i, f){   // seat i at time t, as long as it was the same life
  let n = log.length - 1; while (n > 0 && log[n].T > t) n--; const a = log[n] && log[n].s[i], b = log[Math.min(n + 1, log.length - 1)].s[i]; if (!a || (f && a[0] !== f)) return null; if (!b || b[0] !== a[0]) return a; const d = log[Math.min(n + 1, log.length - 1)].T - log[n].T, q = d > 0 ? clamp((t - log[n].T) / d, 0, 1) : 0;
  const w = ((b[4] - a[4] + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI, l = j => a[j] + (b[j] - a[j]) * q; return [a[0], l(1), l(2), l(3), a[4] + w * q, l(5), a[6]];
}
const dir = new THREE.Vector3(), eye = {low:0};
export function camStep(dt){   // every frame you are dead. True: it has the camera
  const k = kc; if (!k) return false; if (!k.on){ if (T - k.at < WAIT) return false; begin(); } k.t += dt * RATE; if (k.t > k.end){ camOff(); return false; }
  const p = where(k.t, k.seat, k.by), v = where(k.t, k.me, k.f) || k.was; if (!p || !v){ camOff(); return false; } k.was = v; eye.low = p[5]; cam.position.set(p[1], p[2] + eyeOf(eye), p[3]);
  dir.set(v[1] - p[1], v[2] + .95 - cam.position.y, v[3] - p[3]); const y = p[4], pitch = Math.atan2(dir.y, Math.hypot(dir.x, dir.z) || 1); k.pitch = k.pitch === undefined ? pitch : k.pitch + (clamp(pitch, -1.2, 1.2) - k.pitch) * Math.min(1, dt * 9); cam.rotation.set(k.pitch, y, 0, 'YXZ'); k.gun.visible = true; k.flash = Math.max(0, k.flash - dt * 9); k.gun.position.z = -.45 - k.by.st.g[2] / 2 + k.flash * .07;
  while (k.shots.length && k.shots[0].T <= k.t){ const s = k.shots.shift(), own = s.f === k.by, at = s.a; k.flash = own ? 1 : k.flash; k.play = true; sfx.shot(s.f.st.snd || s.f.t, own, own ? null : ear(at)); for (const e of s.ends) tracer(own ? cam.localToWorld(V3(.2, -.16, -.8)) : at, e, s.f.st.col || 0xff8a7a, shotsOf(s.f)); k.play = false; }
  redraw(); return true;
}
export const camLive = () => !kc || !kc.on || !!kc.play;   // may something be drawn or heard right now? Not what happens in the match meanwhile
export function camDraw(seats){   // after everybody was moved: draw them where they were
  const k = kc; if (!k || !k.on) return; seats.forEach((s, i) => { if (!s || !s.f || s.f === k.f || !s.f.mesh || s.dead) return; const p = i === k.seat ? null : where(k.t, i, s.f), m = s.f.mesh; k.shown.push(s.f); m.visible = !!p; s.f.bub.visible = !!p && !!p[6]; if (p){ m.position.set(p[1], p[2], p[3]); m.rotation.set(0, p[4], 0); s.f.bub.position.set(p[1], p[2] + .95, p[3]); } });
  const v = k.was, m = k.me3; if (v){ m.visible = k.t < k.end - EXTRA; if (!m.visible && !k.burst){ k.burst = k.play = true; for (let i = 0; i < 4; i++) spark(V3(v[1], v[2] + .5 + i * .3, v[3]), 0xff5a4a); k.play = false; } m.position.set(v[1], v[2], v[3]); m.rotation.y = v[4]; m.scale.y = squash({low:v[5]}); }
}
export function camOff(){   // back to the match
  const k = kc; kc = null; if (!k || !k.on) return; cam.remove(k.gun); if (A) A.sc.remove(k.me3); for (const f of k.shown) if (f.mesh && !f.dead && f.hp > 0) f.mesh.visible = true; $('duel').classList.remove('gkc'); cam.position.set(k.was ? k.was[1] : 0, 1.6, k.was ? k.was[3] : 0); redraw();
}
export const camSkip = () => { if (!kc || !kc.on || T - kc.at < WAIT + .4) return false; camOff(); return true; };
export const camDrop = () => { camOff(); log = []; shots = []; last = 0; };
