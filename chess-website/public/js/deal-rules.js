// The rules of odds games and "Build your army": what a head start is, what pieces cost, and which armies are allowed.
// The browser and the server (accounts/slow.js) both use this file, so it must not touch the page.
//
// An army is 24 letters: the back row from a to h, then the row in front of it, then the third row. KQRBNP, or . for an empty square.
(() => {
  'use strict';
  const COST = { Q: 9, R: 5, B: 3, N: 3, P: 1, K: 0 }, MOST = 16, POINTS = [20, 39, 60], NORMAL = 'RNBQKBNRPPPPPPPP........';
  const NAMES = { Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn', K: 'king' };
  // what somebody starts without, or gets on top: the squares are those of White
  const GIVE = {
    none: { name: 'Just more time', off: '' }, pawn: { name: 'A pawn up', off: 'f2' }, knight: { name: 'A knight up', off: 'b1' }, rook: { name: 'A rook up', off: 'a1' },
    queen: { name: 'A queen up', off: 'd1' }, both: { name: 'A queen and two rooks up', off: 'a1 d1 h1' }, extra: { name: 'A second queen', off: '', plus: 'd2' }
  };
  const CLOCK = [1, 2, 3, 5];
  const at = sq => (8 - sq[1]) * 8 + 'abcdefgh'.indexOf(sq[0]), other = c => c === 'w' ? 'b' : 'w';
  const cost = a => [...a].reduce((n, p) => n + (COST[p] || 0), 0), count = a => [...a].filter(p => p !== '.').length;

  // '' when this army may march, otherwise what is wrong with it, in words for the player
  function problem(a, points) {
    if (typeof a !== 'string' || !/^[KQRBNP.]{24}$/.test(a)) return 'That is not an army.';
    const k = a.indexOf('K');
    if (k < 0) return 'You need a king. Those are the rules, sadly.';
    if (a.lastIndexOf('K') !== k) return 'One king is enough.';
    if (k > 7) return 'The king stands on the back row.';
    if (/P/.test(a.slice(0, 8))) return 'Pawns can\u2019t stand on the back row.';
    if (/[QRBN]/.test(a.slice(16))) return 'Only pawns can stand on the third row.';
    if (count(a) > MOST) return MOST + ' pieces is the limit, king included.';
    if (cost(a) > points) return 'That costs ' + cost(a) + ' points and you have ' + points + '.';
    for (const f of [k - 1, k, k + 1]) if (f >= 0 && f < 8 && a[8 + f] === '.') return 'Your king needs a bodyguard on every square in front of him.';   // so nobody can be in check before the first move
    return '';
  }

  // the pieces on the board as the first part of a FEN
  const place = b => { let t = ''; for (let i = 0; i < 64; i++) t += (i && i % 8 === 0 ? '/' : '') + (b[i] || '1'); return t.replace(/1+/g, x => x.length); };
  const rights = b => (b[60] === 'K' ? (b[63] === 'R' ? 'K' : '') + (b[56] === 'R' ? 'Q' : '') : '') + (b[4] === 'k' ? (b[7] === 'r' ? 'k' : '') + (b[0] === 'r' ? 'q' : '') : '') || '-';
  function board(w, b) {
    const s = Array(64).fill('');
    for (let i = 0; i < 24; i++) { const r = i >> 3, f = i & 7; if (w[i] !== '.') s[(7 - r) * 8 + f] = w[i]; if (b[i] !== '.') s[r * 8 + f] = b[i].toLowerCase(); }
    return s;
  }
  const fen = (s, turn) => place(s) + ' ' + turn + ' ' + rights(s) + ' - 0 1';
  // White begins, unless that would be mate on the very first move. mates(fen): can the side to move mate at once?
  function armies(w, b, mates) {
    const s = board(w, b), f = fen(s, 'w');
    return mates(f) && !mates(fen(s, 'b')) ? fen(s, 'b') : f;
  }
  // weak: the color that gets the help
  function odds(give, weak) {
    const s = board(NORMAL, NORMAL), g = GIVE[give] || GIVE.none, seat = (sq, c) => c === 'w' ? at(sq) : at(sq[0] + (9 - sq[1]));
    for (const sq of g.off.split(' ').filter(Boolean)) s[seat(sq, other(weak))] = '';
    if (g.plus) s[seat(g.plus, weak)] = weak === 'w' ? 'Q' : 'q';
    return fen(s, 'w');
  }

  // an army nobody asked for: for the computer, and for the Surprise me button
  function random(points, rand = Math.random) {
    const a = Array(24).fill('.'), pick = l => l[Math.floor(rand() * l.length)], k = pick([4, 4, 4, 6, 6, 3, 1]);
    a[k] = 'K'; for (const f of [k - 1, k, k + 1]) if (f >= 0 && f < 8) a[8 + f] = 'P';
    let left = points - 3 + (k ? 0 : 1);
    while (left > 0) {
      const slots = MOST - count(a.join('')), back = [0, 1, 2, 3, 4, 5, 6, 7].filter(f => a[f] === '.'), front = [8, 9, 10, 11, 12, 13, 14, 15].filter(i => a[i] === '.'), third = [16, 17, 18, 19, 20, 21, 22, 23].filter(i => a[i] === '.');
      if (!slots) break;
      const each = left / slots, can = ['Q', 'R', 'B', 'N'].filter(p => COST[p] <= left && back.length + front.length), want = each < 1.6 && rand() < .6 ? [] : can.filter(p => COST[p] >= each * .9);
      const p = pick(want.length ? want : can.length && rand() < .35 ? can : ['P']);
      if (p === 'P') { const i = front.length ? pick(front) : third.length ? pick(third) : -1; if (i < 0) break; a[i] = 'P'; } else a[back.length ? pick(back) : pick(front)] = p;
      left -= COST[p];
    }
    // points that are left over make pawns into something better
    for (const [from, to] of [['P', 'Q'], ['P', 'R'], ['N', 'Q'], ['B', 'Q'], ['R', 'Q'], ['P', 'N'], ['N', 'R'], ['B', 'R']]) for (let i = 0; i < 16; i++) if (a[i] === from && COST[to] - COST[from] <= left) { a[i] = to; left -= COST[to] - COST[from]; }
    return a.join('');
  }

  globalThis.blDealRules = { COST, MOST, POINTS, NORMAL, NAMES, GIVE, CLOCK, problem, cost, count, armies, odds, random };
})();
