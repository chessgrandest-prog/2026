// The rules of Bughouse, and a bot that plays it. One file for three places: the page (js/bughouse.js), the server (accounts/party.js)
// and a worker of its own, so that a thinking bot never makes the board stutter. It uses nothing else of the site.
//
//   blBug.start()            a new board              blBug.read(text), blBug.text(s)   to and from one line of text (also reads a FEN)
//   blBug.legal(s)           moves: { from, to, promo, drop }, squares 0 (a8) to 63 (h1)
//   blBug.find(s, 'e2e4')    the move with that name, or null. 'N@f3' puts a knight on f3
//   blBug.make(s, m)         the position after it. .got is the captured piece as it goes to the partner ('n'), or ''
//   blBug.check(s), blBug.mated(s)
//
// pk holds the pieces a player can put on the board, always in small letters. pm holds the squares of promoted pawns: captured, they are pawns again.
// Mate counts only when no piece in the world could block the check, because the partner may still send one. Without a move and not in check
// a player simply waits. There are no draws: the clocks end every game.
(() => {
  'use strict';
  const FILES = 'abcdefgh', KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]], ST = [[-1, 0], [1, 0], [0, -1], [0, 1]], DI = [[-1, -1], [-1, 1], [1, -1], [1, 1]], ALL = [...ST, ...DI];
  const white = p => p < 'a', side = p => white(p) ? 'w' : 'b', other = c => c === 'w' ? 'b' : 'w', name = i => FILES[i & 7] + (8 - (i >> 3)), at = s => (8 - +s[1]) * 8 + FILES.indexOf(s[0]), dress = (t, c) => c === 'w' ? t.toUpperCase() : t;
  const PIECES = 'pnbrq';

  function read(text) {
    const [rows, turn, castle, ep, , , w = '', b = '', pm = ''] = text.split(' '), out = [];
    for (const c of rows.replace(/\//g, '')) if (c > '0' && c < '9') for (let i = 0; i < +c; i++) out.push(''); else out.push(c);
    const bag = x => x.replace(/[^pnbrq]/g, '');
    return { b: out, turn: turn === 'b' ? 'b' : 'w', c: [...'KQkq'].reduce((n, k, i) => n | (castle && castle.includes(k) ? 1 << i : 0), 0), ep: ep && ep !== '-' ? at(ep) : -1, pk: { w: bag(w), b: bag(b) }, pm: (pm.match(/[a-h][1-8]/g) || []).map(at) };
  }
  function text(s) {
    let rows = ''; for (let r = 0; r < 8; r++) { let e = 0; for (let c = 0; c < 8; c++) { const p = s.b[r * 8 + c]; if (!p) { e++; continue; } if (e) rows += e; e = 0; rows += p; } if (e) rows += e; if (r < 7) rows += '/'; }
    return [rows, s.turn, [...'KQkq'].filter((k, i) => s.c & 1 << i).join('') || '-', s.ep >= 0 ? name(s.ep) : '-', 0, 1, s.pk.w || '-', s.pk.b || '-', s.pm.map(name).join('') || '-'].join(' ');
  }
  const start = () => read('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');

  function hit(b, sq, by) {   // is this square attacked by that color?
    const r = sq >> 3, c = sq & 7, on = (y, x) => y >= 0 && y < 8 && x >= 0 && x < 8 ? b[y * 8 + x] : '', is = t => dress(t, by), pr = by === 'w' ? r + 1 : r - 1;
    if (on(pr, c - 1) === is('p') || on(pr, c + 1) === is('p')) return true;
    for (const [y, x] of KN) if (on(r + y, c + x) === is('n')) return true;
    for (const [y, x] of ALL) if (on(r + y, c + x) === is('k')) return true;
    for (const [dirs, t] of [[ST, 'r'], [DI, 'b']]) for (const [y, x] of dirs) for (let rr = r + y, cc = c + x; rr >= 0 && rr < 8 && cc >= 0 && cc < 8; rr += y, cc += x) {
      const q = b[rr * 8 + cc]; if (!q) continue; if (q === is(t) || q === is('q')) return true; break;
    }
    return false;
  }
  const king = (b, c) => b.indexOf(dress('k', c)), check = s => { const k = king(s.b, s.turn); return k >= 0 && hit(s.b, k, other(s.turn)); };

  function moves(s) {   // by the way the pieces move. A king may still be left in check
    const out = [], me = s.turn, b = s.b, up = me === 'w' ? -8 : 8, home = me === 'w' ? 6 : 1, last = me === 'w' ? 0 : 7;
    const pawn = (from, to) => { if (to >> 3 === last) for (const promo of 'qrbn') out.push({ from, to, promo }); else out.push({ from, to }); };
    for (let i = 0; i < 64; i++) {
      const p = b[i]; if (!p || side(p) !== me) continue;
      const r = i >> 3, c = i & 7, t = p.toLowerCase();
      if (t === 'p') {
        const one = i + up; if (one < 0 || one > 63) continue;
        if (!b[one]) { pawn(i, one); if (r === home && !b[one + up]) out.push({ from: i, to: one + up }); }
        for (const d of [-1, 1]) { if (c + d < 0 || c + d > 7) continue; const to = one + d; if (b[to] ? side(b[to]) !== me : to === s.ep) pawn(i, to); }
        continue;
      }
      const far = t !== 'n' && t !== 'k';
      for (const [y, x] of t === 'n' ? KN : t === 'r' ? ST : t === 'b' ? DI : ALL) for (let rr = r + y, cc = c + x; rr >= 0 && rr < 8 && cc >= 0 && cc < 8; rr += y, cc += x) {
        const q = b[rr * 8 + cc]; if (!q || side(q) !== me) out.push({ from: i, to: rr * 8 + cc }); if (q || !far) break;
      }
      if (t === 'k' && i === (me === 'w' ? 60 : 4) && !hit(b, i, other(me))) for (const [bit, rook, way, clear] of [[me === 'w' ? 1 : 4, i + 3, 1, [1, 2]], [me === 'w' ? 2 : 8, i - 4, -1, [1, 2, 3]]])
        if (s.c & bit && b[rook] === dress('r', me) && clear.every(n => !b[i + way * n]) && !hit(b, i + way, other(me))) out.push({ from: i, to: i + 2 * way });
    }
    for (const drop of new Set(s.pk[me])) for (let to = 0; to < 64; to++) if (!b[to] && !(drop === 'p' && (to < 8 || to > 55))) out.push({ drop, to });
    return out;
  }
  const RIGHTS = { 60: 3, 4: 12, 63: 1, 56: 2, 7: 4, 0: 8 };
  function make(s, m) {
    const me = s.turn, b = s.b.slice(), n = { b, turn: other(me), c: s.c, ep: -1, pk: { ...s.pk }, pm: s.pm, got: '' };
    if (m.drop) { b[m.to] = dress(m.drop, me); n.pk[me] = n.pk[me].replace(m.drop, ''); return n; }
    const p = b[m.from], t = p.toLowerCase(); let cap = b[m.to]; b[m.from] = ''; b[m.to] = m.promo ? dress(m.promo, me) : p;
    if (t === 'p') { if (m.to === s.ep && !cap) { const x = m.to + (me === 'w' ? 8 : -8); cap = b[x]; b[x] = ''; } if (Math.abs(m.to - m.from) === 16) n.ep = (m.to + m.from) / 2; }
    if (t === 'k' && Math.abs(m.to - m.from) === 2) { const kingside = m.to > m.from; b[kingside ? m.to + 1 : m.to - 2] = ''; b[kingside ? m.to - 1 : m.to + 1] = dress('r', me); }
    n.c &= ~((RIGHTS[m.from] || 0) | (RIGHTS[m.to] || 0));
    if (cap) n.got = s.pm.includes(m.to) ? 'p' : cap.toLowerCase();
    if (m.promo || s.pm.length) { const was = s.pm.includes(m.from); n.pm = s.pm.filter(q => q !== m.from && q !== m.to); if (was || m.promo) n.pm.push(m.to); }
    return n;
  }
  const safe = (s, m) => { const n = make(s, m), k = king(n.b, s.turn); return k < 0 || !hit(n.b, k, n.turn); };
  const legal = s => moves(s).filter(m => safe(s, m)), uci = m => m.drop ? m.drop.toUpperCase() + '@' + name(m.to) : name(m.from) + name(m.to) + (m.promo || '');
  const find = (s, u) => moves(s).find(m => uci(m) === u && safe(s, m)) || null;
  // could a piece that is not here yet still help? A queen can stand on every empty square, so she speaks for all of them
  const hope = s => s.b.some((p, to) => !p && safe(s, { drop: 'q', to }));
  const mated = s => check(s) && !hope(s) && !moves(s).some(m => safe(s, m));

  // ----- the bot -----
  // o: { ms: time to think, depth, noise: how badly it judges, want: a piece its partner asked for }
  const WORTH = { p: 100, n: 300, b: 310, r: 430, q: 850, k: 0 }, HAND = { p: 110, n: 330, b: 320, r: 440, q: 900 };
  function judge(s, want) {   // for the side to move
    let v = 0; const b = s.b, k = { w: king(b, 'w'), b: king(b, 'b') };
    for (let i = 0; i < 64; i++) {
      const p = b[i]; if (!p) continue; const c = side(p), t = p.toLowerCase(), r = i >> 3, f = i & 7, foe = k[other(c)]; let x = WORTH[t];
      if (t === 'p') x += (c === 'w' ? 6 - r : r - 1) * 4 + (f > 1 && f < 6 ? 6 : 0);
      else if (t === 'n' || t === 'b') x += 14 - 4 * Math.max(Math.abs(3.5 - r), Math.abs(3.5 - f)) - (r === (c === 'w' ? 7 : 0) ? 18 : 0);
      if (t !== 'k' && foe >= 0) { const d = Math.max(Math.abs((foe >> 3) - r), Math.abs((foe & 7) - f)); if (d < 4) x += (4 - d) * (t === 'p' ? 6 : 11); }   // near the enemy king is where things happen
      if (t === 'k') { let open = 0; for (const [y, z] of ALL) { const rr = r + y, cc = f + z; if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && !b[rr * 8 + cc]) open++; } x -= open * 9 * (1 + s.pk[other(c)].length * .35); if (f === 6 || f === 1 || f === 2) x += 22; }
      v += c === 'w' ? x : -x;
    }
    for (const t of s.pk.w) v += HAND[t]; for (const t of s.pk.b) v -= HAND[t];
    return s.turn === 'w' ? v : -v;
  }
  function think(s, o = {}) {
    const ends = Date.now() + (o.ms || 300), STOP = {}, noise = o.noise || 0; let n = 0;
    const near = (a, b) => Math.max(Math.abs((a >> 3) - (b >> 3)), Math.abs((a & 7) - (b & 7)));
    const gain = (st, m) => { if (m.drop) return 0; const q = st.pm.includes(m.to) ? 'p' : st.b[m.to].toLowerCase(); return (q ? WORTH[q] + 50 : 0) + (m.promo === 'q' ? 700 : 0) + (q && q === o.want ? 160 : 0); };
    const list = (st, deep) => { const foe = king(st.b, other(st.turn)), own = king(st.b, st.turn), all = moves(st); return (deep ? all.filter(m => !m.drop || near(m.to, foe) < 3 || near(m.to, own) < 2) : all).map(m => ({ m, g: gain(st, m) * 10 - (m.drop || gain(st, m) === 0 ? 0 : WORTH[st.b[m.from].toLowerCase()]) + (m.drop && near(m.to, foe) < 3 ? 40 : 0) })).sort((x, y) => y.g - x.g); };
    function quiet(st, a, b, left) {   // captures until it calms down. What is captured is gone from here, and the partner is happy about it
      if (!(++n & 127) && Date.now() > ends) throw STOP;
      let v = judge(st); if (v >= b || !left) return v; if (v > a) a = v;
      for (const { m } of list(st, true)) { const g = gain(st, m); if (!g) continue; if (v + g + 120 < a) continue; if (!safe(st, m)) continue; const x = -quiet(make(st, m), -b, -a, left - 1); if (x > v) v = x; if (x > a) a = x; if (a >= b) break; }
      return v;
    }
    function dig(st, d, a, b, ply) {
      if (!(++n & 127) && Date.now() > ends) throw STOP;
      if (d <= 0) return quiet(st, a, b, 4);
      let best = -1e6; const chk = check(st);
      for (const { m } of list(st, true)) { if (!safe(st, m)) continue; const v = -dig(make(st, m), d - 1, -b, -a, ply + 1); if (v > best) best = v; if (v > a) a = v; if (a >= b) break; }
      return best > -1e6 ? best : chk ? (hope(st) ? -3000 : -90000) + ply : judge(st) - 300;
    }
    const root = list(s).filter(x => safe(s, x.m)); if (!root.length) return null;
    for (const x of root) x.r = (Math.random() + Math.random() - 1) * noise;
    let best = root[0].m;
    for (let d = 1; d <= (o.depth || 3); d++) {
      try {
        let top = -1e7, pick = null;
        for (const x of root) { const v = -dig(make(s, x.m), d - 1, -1e7, noise ? 1e7 : -top, 1) + x.r; x.v = v; if (v > top) { top = v; pick = x.m; } }
        best = pick; root.sort((x, y) => y.v - x.v); if (top > 80000) break;
      } catch (e) { if (e !== STOP) throw e; break; }
    }
    return uci(best);
  }

  globalThis.blBug = { read, text, start, legal, moves, find, make, check, mated, uci, king, at, name, think, PIECES };
  if (typeof document === 'undefined' && typeof importScripts === 'function') onmessage = e => { const { id, text: t, o } = e.data; postMessage({ id, move: think(read(t), o) }); };
})();
