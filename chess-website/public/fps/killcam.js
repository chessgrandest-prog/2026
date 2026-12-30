/* FPS Chess killcam: remembers the last moments of a duel and plays them back slowly from the side.
   It only stores numbers. game.js moves the fighters and draws the shots. */
export const LEAD = .9, TAIL = .6, RATE = .42;   // seconds of the duel shown before and after the end, and how fast. (.9 + .6) / .42 is about three and a half seconds
const N = 128, F = 12;                             // moments kept, and numbers per moment: time, both fighters' x y z yaw shield (plus how low they are, times 100), spare
export function makeRecorder(){
  const buf = new Float32Array(N * F); let n = 0, last = -1, shots = [];
  return {
    reset(){ n = 0; last = -1; shots = []; },
    get size(){ return Math.min(n, N); },
    add(T, a, b){   // at most 60 a second
      if (n && T - last < .0155) return; last = T;
      const o = n++ % N * F;
      buf[o] = T; buf[o + 1] = a.pos.x; buf[o + 2] = a.pos.y; buf[o + 3] = a.pos.z; buf[o + 4] = a.yaw; buf[o + 5] = (a.shieldT > 0 ? 1 : 0) + Math.round((a.low || 0) * 50) * 2;
      buf[o + 6] = b.pos.x; buf[o + 7] = b.pos.y; buf[o + 8] = b.pos.z; buf[o + 9] = b.yaw; buf[o + 10] = (b.shieldT > 0 || (b.net && b.net.sh) ? 1 : 0) + Math.round((b.low || 0) * 50) * 2;
    },
    shot(s){ shots.push(s); if (shots.length > 160) shots.splice(0, 80); },   // {T, mine, k:which gun, from, ends:[[x, y, z, hit]]}
    shotsFrom(t){ return shots.filter(s => s.T >= t); },
    start(){ const c = Math.min(n, N); return c ? buf[(n - c) % N * F] : 0; },
    at(t){   // both fighters at time t, in between two saved moments where needed
      const c = Math.min(n, N); let i = n - c; while (i < n - 1 && buf[(i + 1) % N * F] <= t) i++;
      const a = i % N * F, b = Math.min(i + 1, n - 1) % N * F, d = buf[b] - buf[a], k = d > 0 ? Math.max(0, Math.min(1, (t - buf[a]) / d)) : 0;
      const l = j => buf[a + j] + (buf[b + j] - buf[a + j]) * k;
      const w = j => { let q = (buf[b + j] - buf[a + j]) % (Math.PI * 2); if (q > Math.PI) q -= Math.PI * 2; if (q < -Math.PI) q += Math.PI * 2; return buf[a + j] + q * k; };
      return [{x:l(1), y:l(2), z:l(3), yaw:w(4), sh:buf[a + 5]}, {x:l(6), y:l(7), z:l(8), yaw:w(9), sh:buf[a + 10]}];
    }
  };
}
/* Where to put the camera: a spot around the loser with a clear view of both, seen from the side if possible.
   clear(x, y, z, tx, ty, tz): nothing in the way? */
export function pickView(loser, winner, clear){
  const base = Math.atan2(winner.x - loser.x, winner.z - loser.z); let best = null;
  for (const dist of [4.6, 3.4, 2.4]) for (let i = 0; i < 24; i++){
    const off = i * Math.PI / 12, a = base + off, x = loser.x + Math.sin(a) * dist, z = loser.z + Math.cos(a) * dist, y = 1.9;
    if (Math.abs(x) > 11.2 || Math.abs(z) > 11.2 || !clear(x, y, z, loser.x, loser.y + 1, loser.z)) continue;
    const side = Math.abs(Math.abs(off > Math.PI ? off - 2 * Math.PI : off) - 2.3);   // best from behind the loser and to one side, so the shooter is in the picture
    const s = side + (clear(x, y, z, winner.x, winner.y + 1.2, winner.z) ? 0 : 1.5) + (4.6 - dist) * .4;
    if (!best || s < best.s) best = {s, a, dist, y};
  }
  return best || {a:base + 2.3, dist:2.2, y:3.2};   // boxed in: look from above
}
