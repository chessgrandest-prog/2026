/* FPS Chess: finding the way around an arena. The floor is a grid of squares; from the goal the distance spreads out over every
   free one, and whoever is looking for it walks downhill. Used by bots that can't see you, and by everything in Survival. */
const FAT = .55;   // FAT: half the width of a piece, and a little
export function makeNav(A){
  const HALF = A.half || 12, N = Math.round(HALF / .375), C = HALF * 2 / N, EDGE = HALF - .4;
  let sig = '', block = new Uint8Array(N * N), fields = new Map();
  const cell = v => Math.max(0, Math.min(N - 1, Math.floor((v + HALF) / C))), mid = i => i * C - HALF + C / 2;
  const free = (x, z, fat = FAT) => Math.abs(x) < EDGE && Math.abs(z) < EDGE && !A.boxes.some(b => Math.abs(x - b.x) < b.hx + fat && Math.abs(z - b.z) < b.hz + fat);
  function fresh(){   // a rook's wall comes and goes
    const s = A.boxes.length + ':' + A.boxes.filter(b => b.exp).map(b => b.exp).join(); if (s === sig) return; sig = s; fields.clear();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) block[j * N + i] = free(mid(i), mid(j)) ? 0 : 1;
  }
  function clear(ax, az, bx, bz){   // can you walk straight there?
    const dx = bx - ax, dz = bz - az;
    for (const b of A.boxes){
      let t0 = 0, t1 = 1, ok = true;
      for (const [p, d, c, h] of [[ax, dx, b.x, b.hx + FAT - .08], [az, dz, b.z, b.hz + FAT - .08]]){
        if (Math.abs(d) < 1e-6){ if (Math.abs(p - c) >= h) ok = false; continue; }
        let q = (c - h - p) / d, r = (c + h - p) / d; if (q > r) [q, r] = [r, q]; t0 = Math.max(t0, q); t1 = Math.min(t1, r);
      }
      if (ok && t0 < t1) return false;
    }
    return true;
  }
  function field(goal){
    let f = fields.get(goal); if (f) return f; if (fields.size > 24) fields.clear();
    f = new Uint16Array(N * N).fill(65535); f[goal] = 0; const q = [goal];
    for (let h = 0; h < q.length; h++){
      const c = q[h], i = c % N, j = c / N | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const a = i + di, b = j + dj, k = b * N + a; if (a < 0 || b < 0 || a >= N || b >= N || block[k] || f[k] < 65535) continue; f[k] = f[c] + 1; q.push(k); }
    }
    fields.set(goal, f); return f;
  }
  return {
    free, clear,
    dir(from, to, out){   // out: which way to walk, one metre long
      fresh(); let tx = to.x, tz = to.z;
      if (!clear(from.x, from.z, tx, tz)){
        const f = field(cell(to.z) * N + cell(to.x)), i = cell(from.x), j = cell(from.z); let best = 65535;
        for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++){ const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= N || b >= N) continue; const k = b * N + a; if (f[k] < best && (Math.abs(di) < 2 && Math.abs(dj) < 2 || clear(from.x, from.z, mid(a), mid(b)))){ best = f[k]; tx = mid(a); tz = mid(b); } }
      }
      out.set(tx - from.x, 0, tz - from.z); const l = out.length(); return l > 1e-4 ? out.multiplyScalar(1 / l) : out;
    }
  };
}
