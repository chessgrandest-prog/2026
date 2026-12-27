// The numbers behind the game review: accuracy, average centipawn loss, the three parts of a game and the game rating.
// Only sums in here, no page and no engine. js/game-review.js does the rest.
//
// Accuracy, centipawn loss and the opening/middlegame/endgame split follow Lichess's published code (lila AccuracyPercent.scala and
// AccuracyCP.scala, scalachess Divider.scala), so the numbers mean the same thing here as they do there.
window.ReviewMath = (() => {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;

  // An evaluation (White's side) as centipawns between -1000 and 1000. A mate, on the board or coming, counts as 1000.
  const cpOf = ev => ev.win != null ? (ev.win > 50 ? 1000 : ev.win < 50 ? -1000 : 0) : ev.mate != null ? (ev.mate > 0 ? 1000 : -1000) : clamp(ev.cp, -1000, 1000);
  const winOf = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  const moveAcc = drop => drop <= 0 ? 100 : clamp(103.1668100711649 * Math.exp(-0.04354415386753951 * drop) - 3.166924740191411 + 1, 0, 100);

  // evs = one evaluation per position, first = who moves first ('w' or 'b')
  // Moves in tense parts of the game weigh more, and the harmonic mean makes a few terrible moves hurt. A plain average hides them.
  function accuracy(evs, first) {
    const win = evs.map(e => winOf(cpOf(e))), n = win.length, out = { w:NaN, b:NaN };
    if (n < 2) return out;
    const size = clamp(Math.floor((n - 1) / 10), 2, 8), windows = [];
    for (let i = 0; i < Math.min(size, n) - 2; i++) windows.push(win.slice(0, size));
    for (let i = 0; i + size <= n; i++) windows.push(win.slice(i, i + size));
    const weight = windows.map(w => { const m = mean(w); return clamp(Math.sqrt(mean(w.map(x => (x - m) ** 2))), 0.5, 12); });
    for (const c of ['w', 'b']) {
      let sum = 0, all = 0, inv = 0, k = 0;
      for (let i = first === c ? 0 : 1; i < n - 1; i += 2) {
        const drop = c === 'w' ? win[i] - win[i + 1] : win[i + 1] - win[i], a = moveAcc(drop);
        sum += a * weight[i]; all += weight[i]; inv += 1 / Math.max(1, a); k++;
      }
      if (k) out[c] = (sum / all + k / inv) / 2;
    }
    return out;
  }
  // average centipawn loss: how much of a pawn each move gave away, in hundredths
  function loss(evs, first) {
    const cp = evs.map(cpOf), out = { w:NaN, b:NaN };
    for (const c of ['w', 'b']) {
      const a = [];
      for (let i = first === c ? 0 : 1; i < cp.length - 1; i += 2) a.push(Math.max(0, (cp[i] - cp[i + 1]) * (c === 'w' ? 1 : -1)));
      if (a.length) out[c] = mean(a);
    }
    return out;
  }

  // ----- where the opening and the middlegame stop -----
  // boards = arrays of 64 squares from a8 to h1, capitals are White
  const MIX = (y, w, b) => {
    if (w === 0) return b === 1 ? 1 + y : b === 2 ? (y < 6 ? 2 + (6 - y) : 0) : b === 3 || b === 4 ? (y < 7 ? 3 + (7 - y) : 0) : 0;
    if (w === 1) return b === 0 ? 1 + (8 - y) : b === 1 ? 5 + Math.abs(4 - y) : b === 2 ? 4 + (7 - y) : b === 3 ? 5 + (7 - y) : 0;
    if (w === 2) return b === 0 ? (y > 2 ? 2 + (y - 2) : 0) : b === 1 ? 4 + (y - 1) : b === 2 ? 7 : 0;
    if (w === 3) return b === 0 ? (y > 1 ? 3 + (y - 1) : 0) : b === 1 ? 5 + (y - 1) : 0;
    return w === 4 && b === 0 && y > 1 ? 3 + (y - 1) : 0;
  };
  function split(boards) {   // {mid, end}: the first position of each, or null
    const white = p => p && p < 'a', black = p => p && p >= 'a';
    const pieces = b => b.reduce((n, p) => n + (p && !/[kp]/i.test(p) ? 1 : 0), 0);
    const sparse = b => b.slice(56).filter(white).length < 4 || b.slice(0, 8).filter(black).length < 4;
    const mixed = b => {
      let sum = 0;
      for (let r = 0; r < 7; r++) for (let f = 0; f < 7; f++) {   // r counts up from White's side
        let w = 0, k = 0;
        for (const q of [0, 1, -8, -7]) { const p = b[(7 - r) * 8 + f + q]; if (white(p)) w++; else if (black(p)) k++; }
        sum += MIX(r + 1, w, k);
      }
      return sum;
    };
    let mid = null, end = null;
    for (let i = 0; i < boards.length; i++) if (pieces(boards[i]) <= 10 || sparse(boards[i]) || mixed(boards[i]) > 150) { mid = i; break; }
    if (mid !== null) for (let i = 0; i < boards.length; i++) if (pieces(boards[i]) <= 6) { end = i; break; }
    if (end !== null && mid >= end) mid = null;
    return { mid, end };
  }
  const partOf = (d, i) => d.end !== null && i >= d.end ? 2 : d.mid !== null && i >= d.mid ? 1 : 0;
  function parts(evs, d, first) {   // accuracy in the opening, the middlegame and the endgame
    const other = first === 'w' ? 'b' : 'w', out = [null, null, null];
    for (let k = 0; k < 3; k++) {
      const idx = evs.map((e, i) => i).filter(i => partOf(d, i) === k || i + 1 < evs.length && partOf(d, i + 1) === k);
      if (idx.length > 1) out[k] = accuracy(idx.map(i => evs[i]), idx[0] % 2 ? other : first);
    }
    return out;
  }

  // ----- the game rating -----
  // Worked out from 43,000 analyzed games of real Lichess players (November 2026). A game is ranked against games of about the same
  // length and speed, and gets the rating with the same rank: cleaner than 90% of the games means a rating higher than 90% of the players.
  // It is a compliment, not a measurement: on games it had not seen, half the answers were within about 300 points of the real rating.
  // w: how much centipawn loss and the share of clean moves count. q: that score at the ranks in RANKS, for 10, 18, 30 and 50 moves. r: ratings.
  const LEN = [10, 18, 30, 50], MODEL = {
    bullet:{ w:[-155, -65], r:[700, 840, 1040, 1320, 1630, 1950, 2190, 2520, 2870],
      q:[[-255, -236, -180, -95, -31, 59, 105, 154, 175], [-219, -185, -143, -89, -33, 19, 71, 117, 139], [-201, -168, -126, -81, -34, 9, 48, 90, 120], [-186, -141, -110, -75, -33, 4, 38, 72, 113]] },
    blitz:{ w:[-326, -81], r:[630, 800, 1020, 1280, 1600, 1920, 2190, 2460, 2620],
      q:[[-551, -479, -369, -195, -41, 202, 297, 383, 425], [-441, -370, -272, -154, -48, 90, 209, 311, 374], [-406, -334, -249, -155, -53, 41, 140, 246, 327], [-339, -270, -191, -120, -33, 50, 132, 225, 313]] },
    rapid:{ w:[-327, -122], r:[600, 740, 950, 1180, 1470, 1750, 1980, 2200, 2380],
      q:[[-599, -532, -417, -222, -68, 135, 254, 326, 351], [-465, -399, -302, -177, -70, 48, 173, 261, 303], [-430, -358, -273, -179, -69, 29, 127, 221, 295], [-394, -315, -234, -150, -62, 20, 95, 189, 272]] }
  };
  function rating(speed, moves, cpLoss, clean) {   // clean = share of moves that gave away less than 2% winning chances. null = too short to say
    if (!(moves >= 8) || !isFinite(cpLoss)) return null;
    const M = MODEL[speed] || MODEL.rapid, s = M.w[0] * (Math.log(cpLoss + 8) - 4.2) + M.w[1] * (clean - 0.6) * 5;
    const n = clamp(moves, 10, 50); let i = 0; while (i < 2 && n >= LEN[i + 1]) i++;
    const f = Math.log(n / LEN[i]) / Math.log(LEN[i + 1] / LEN[i]), q = M.q[i].map((x, k) => x * (1 - f) + M.q[i + 1][k] * f), last = q.length - 1;
    let k = 0; while (k < last - 1 && s > q[k + 1]) k++;
    const r = M.r[k] + clamp((s - q[k]) / (q[k + 1] - q[k]), 0, 1) * (M.r[k + 1] - M.r[k]), mid = M.r[4];
    // a short game says less, so it stays closer to the middle
    return { r:Math.round((mid + (r - mid) * Math.sqrt(Math.min(moves, 30) / 30)) / 50) * 50, top:s >= q[last], bottom:s <= q[0] };
  }
  return { cpOf, winOf, moveAcc, accuracy, loss, split, partOf, parts, rating };
})();
