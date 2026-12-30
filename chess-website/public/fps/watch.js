import * as THREE from 'three';
import { $, clamp, NAMES, GLYPH, A, player, cfg, cam, cast, keyName, K } from './game.js';
import { room, sideColor } from './ffa.js'; import { cupOn, cupNext, cupStay } from './cup.js';
/* FPS Chess: the camera of somebody who isn't playing: a watcher, or a player in Survival with friends who waits for the end of the wave.
   It stays behind one player and turns with them until you move the mouse, or it flies wherever you like. Nothing in here sends anything. */
const BACK = 4.2, CALM = 1.4, STAY = 1.1, SPEED = 9;   // CALM: seconds without the mouse before it turns with the player again. STAY: how long it looks at somebody who just died
let i = -1, fly = false, still = 9, gone = 0, yaw = 0, pitch = 0, was = '';
const at = new THREE.Vector3(), dir = new THREE.Vector3(), up = seat => seat && !seat.dead && seat.f;
export function watchFrom(){ i = -1; fly = false; still = 9; gone = STAY; pitch = -.22; if (player){ player.yaw = yaw = 0; player.pitch = pitch; } }   // a new match, or you just went down
export function watchNext(d = 1){ const l = room().seats; for (let n = 1; n <= l.length; n++){ const j = ((i + d * n) % l.length + l.length) % l.length; if (up(l[j])){ i = j; still = 9; gone = 0; player.yaw = yaw = l[j].f.yaw; player.pitch = pitch = -.22; fly = false; return true; } } return false; }
function pairNext(){ const l = room().seats, j = l.findIndex((s, j) => up(s) && cupNext(i, j)); if (j < 0) return false; i = j; gone = 0; return true; }   // the Duel cup: the camera stays with this pair
export const watchKey = code => { if (code !== 'Space') return false; fly = !fly; if (!fly) still = 0; return true; };
export function watchStep(dt, tail){   // tail: what else the line at the bottom should say
  let s = room().seats[i]; if (!fly && !up(s) && (gone += dt) > STAY) (cupOn() && i >= 0 && cupStay(i) ? pairNext() : watchNext(1)) && (s = room().seats[i]);
  still = player.yaw !== yaw || player.pitch !== pitch ? 0 : still + dt;
  if (fly){
    const k = cfg.keys, f = (K[k.f] ? 1 : 0) - (K[k.b] ? 1 : 0), r = (K[k.r] ? 1 : 0) - (K[k.l] ? 1 : 0), c = Math.cos(player.pitch), e = A.half + 6;
    at.set(-Math.sin(player.yaw) * c * f + Math.cos(player.yaw) * r, Math.sin(player.pitch) * f, -Math.cos(player.yaw) * c * f - Math.sin(player.yaw) * r).multiplyScalar(SPEED * dt); cam.position.add(at); cam.position.set(clamp(cam.position.x, -e, e), clamp(cam.position.y, .3, A.half), clamp(cam.position.z, -e, e));
  } else if (s && s.f){
    if (still > CALM){ const q = Math.min(1, dt * 3), d = ((s.f.yaw - player.yaw + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; player.yaw += d * q; player.pitch += (-.22 - player.pitch) * q; }
    const c = Math.cos(player.pitch); at.set(s.f.pos.x, s.f.pos.y + s.f.h * .8, s.f.pos.z); dir.set(Math.sin(player.yaw) * c, -Math.sin(player.pitch), Math.cos(player.yaw) * c); const far = Math.min(BACK, Math.max(.4, cast(at, dir, []).wall - .3)); at.addScaledVector(dir, far); at.y = Math.max(.3, at.y); cam.position.lerp(at, 1 - Math.exp(-16 * dt));
  }
  yaw = player.yaw; pitch = player.pitch; cam.rotation.set(pitch, yaw, 0, 'YXZ');
  const who = fly ? 'Flying' : up(s) ? GLYPH[s.t] + '\uFE0E ' + s.name + ', ' + NAMES[s.t].toLowerCase() + (s.f.hp > 0 ? ', ' + Math.ceil(s.f.hp) + ' health' : '') : 'Nobody to look at', t = who + '|' + tail + '|' + fly; if (t === was && $('watchT').textContent) return; was = t;
  const b = document.createElement('b'); b.textContent = who; if (!fly && s) b.style.color = sideColor(i); $('watchT').replaceChildren(b, 'Click: next player. Space: ' + (fly ? 'back to a player' : 'fly around, ' + keyName(cfg.keys.f) + ' goes forward') + '.' + (tail ? ' ' + tail : ''));
}
export const watched = () => fly ? -1 : i;   // whose seat the camera is behind
export function watchOff(){ $('watchT').textContent = was = ''; }
