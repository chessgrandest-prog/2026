// ===== ENGINE START =====
const FILES = 'abcdefgh';
const VAL = {P:100,N:320,B:330,R:500,Q:900,K:0};
const PST = {
P:[0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
N:[-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
B:[-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
R:[0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
Q:[-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
K:[-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20]
};
const N_OFF=[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const K_OFF=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const B_DIR=[[-1,-1],[-1,1],[1,-1],[1,1]];
const R_DIR=[[-1,0],[1,0],[0,-1],[0,1]];
const colorOf = p => p < 'a' ? 'w' : 'b';
const sqName = i => FILES[i & 7] + (8 - (i >> 3));

function initial(){
  const b = Array(64).fill('');
  const back = 'rnbqkbnr';
  for (let c = 0; c < 8; c++){
    b[c] = back[c]; b[8 + c] = 'p'; b[48 + c] = 'P'; b[56 + c] = back[c].toUpperCase();
  }
  return {b, turn:'w', c:15, ep:-1, half:0, full:1};
}

function att(b, sq, by){
  const r = sq >> 3, c = sq & 7;
  const pr = by === 'w' ? r + 1 : r - 1;
  if (pr >= 0 && pr < 8) for (const dc of [-1, 1]){
    const cc = c + dc;
    if (cc >= 0 && cc < 8 && b[pr*8 + cc] === (by === 'w' ? 'P' : 'p')) return true;
  }
  const kn = by === 'w' ? 'N' : 'n', kg = by === 'w' ? 'K' : 'k';
  for (const [dr, dc] of N_OFF){
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr*8 + cc] === kn) return true;
  }
  for (const [dr, dc] of K_OFF){
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr*8 + cc] === kg) return true;
  }
  const bq = by === 'w' ? 'BQ' : 'bq', rq = by === 'w' ? 'RQ' : 'rq';
  for (const [dr, dc] of B_DIR){
    let rr = r + dr, cc = c + dc;
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8){
      const q = b[rr*8 + cc];
      if (q){ if (bq.includes(q)) return true; break; }
      rr += dr; cc += dc;
    }
  }
  for (const [dr, dc] of R_DIR){
    let rr = r + dr, cc = c + dc;
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8){
      const q = b[rr*8 + cc];
      if (q){ if (rq.includes(q)) return true; break; }
      rr += dr; cc += dc;
    }
  }
  return false;
}

function genPseudo(s, caps){
  const b = s.b, me = s.turn, opp = me === 'w' ? 'b' : 'w', out = [];
  for (let i = 0; i < 64; i++){
    const p = b[i];
    if (!p || colorOf(p) !== me) continue;
    const r = i >> 3, c = i & 7, t = p.toUpperCase();
    if (t === 'P'){
      const dir = me === 'w' ? -1 : 1, start = me === 'w' ? 6 : 1, last = me === 'w' ? 0 : 7;
      const r1 = r + dir;
      if (r1 < 0 || r1 > 7) continue;
      const f = r1*8 + c;
      if (!b[f]){
        if (r1 === last){ for (const pr of 'qrbn') out.push({from:i, to:f, piece:p, promo:pr}); }
        else if (!caps){
          out.push({from:i, to:f, piece:p});
          if (r === start && !b[f + dir*8]) out.push({from:i, to:f + dir*8, piece:p, dbl:true});
        }
      }
      for (const dc of [-1, 1]){
        const cc = c + dc;
        if (cc < 0 || cc > 7) continue;
        const to = r1*8 + cc, q = b[to];
        if (q && colorOf(q) !== me){
          if (r1 === last){ for (const pr of 'qrbn') out.push({from:i, to, piece:p, cap:q, promo:pr}); }
          else out.push({from:i, to, piece:p, cap:q});
        } else if (!q && to === s.ep){
          out.push({from:i, to, piece:p, cap: me === 'w' ? 'p' : 'P', ep:true});
        }
      }
    } else if (t === 'N' || t === 'K'){
      for (const [dr, dc] of (t === 'N' ? N_OFF : K_OFF)){
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
        const to = rr*8 + cc, q = b[to];
        if (!q){ if (!caps) out.push({from:i, to, piece:p}); }
        else if (colorOf(q) !== me) out.push({from:i, to, piece:p, cap:q});
      }
    } else {
      const dirs = t === 'B' ? B_DIR : t === 'R' ? R_DIR : B_DIR.concat(R_DIR);
      for (const [dr, dc] of dirs){
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8){
          const to = rr*8 + cc, q = b[to];
          if (!q){ if (!caps) out.push({from:i, to, piece:p}); }
          else { if (colorOf(q) !== me) out.push({from:i, to, piece:p, cap:q}); break; }
          rr += dr; cc += dc;
        }
      }
    }
  }
  if (!caps){
    if (me === 'w' && b[60] === 'K'){
      if ((s.c & 1) && !b[61] && !b[62] && b[63] === 'R' && !att(b,60,opp) && !att(b,61,opp) && !att(b,62,opp))
        out.push({from:60, to:62, piece:'K', castle:'K'});
      if ((s.c & 2) && !b[59] && !b[58] && !b[57] && b[56] === 'R' && !att(b,60,opp) && !att(b,59,opp) && !att(b,58,opp))
        out.push({from:60, to:58, piece:'K', castle:'Q'});
    }
    if (me === 'b' && b[4] === 'k'){
      if ((s.c & 4) && !b[5] && !b[6] && b[7] === 'r' && !att(b,4,opp) && !att(b,5,opp) && !att(b,6,opp))
        out.push({from:4, to:6, piece:'k', castle:'K'});
      if ((s.c & 8) && !b[3] && !b[2] && !b[1] && b[0] === 'r' && !att(b,4,opp) && !att(b,3,opp) && !att(b,2,opp))
        out.push({from:4, to:2, piece:'k', castle:'Q'});
    }
  }
  return out;
}

function makeMove0(s, m){
  const b = s.b.slice(), me = s.turn, piece = m.piece;
  b[m.from] = '';
  b[m.to] = m.promo ? (me === 'w' ? m.promo.toUpperCase() : m.promo) : piece;
  if (m.ep) b[(m.from >> 3)*8 + (m.to & 7)] = '';
  if (m.castle === 'K'){ b[m.to - 1] = b[m.to + 1]; b[m.to + 1] = ''; }
  else if (m.castle === 'Q'){ b[m.to + 1] = b[m.to - 2]; b[m.to - 2] = ''; }
  let c = s.c;
  if (piece === 'K') c &= ~3; else if (piece === 'k') c &= ~12;
  for (const sq of [m.from, m.to]){
    if (sq === 63) c &= ~1; else if (sq === 56) c &= ~2; else if (sq === 7) c &= ~4; else if (sq === 0) c &= ~8;
  }
  return {
    b, turn: me === 'w' ? 'b' : 'w', c,
    ep: m.dbl ? (m.from + m.to) / 2 : -1,
    half: (m.cap || piece.toUpperCase() === 'P') ? 0 : s.half + 1,
    full: s.full + (me === 'b' ? 1 : 0)
  };
}

const kingSq = (b, col) => b.indexOf(col === 'w' ? 'K' : 'k');
function inCheck0(s){ return att(s.b, kingSq(s.b, s.turn), s.turn === 'w' ? 'b' : 'w'); }

function genLegal0(s, caps){
  const opp = s.turn === 'w' ? 'b' : 'w';
  return genPseudo(s, caps).filter(m => {
    const ns = makeMove(s, m);
    return !att(ns.b, kingSq(ns.b, s.turn), opp);
  });
}

function toSAN0(s, m, legal){
  let t;
  if (m.castle) t = m.castle === 'K' ? 'O-O' : 'O-O-O';
  else {
    const pt = m.piece.toUpperCase();
    if (pt === 'P'){
      t = m.cap ? FILES[m.from & 7] + 'x' + sqName(m.to) : sqName(m.to);
      if (m.promo) t += '=' + m.promo.toUpperCase();
    } else {
      const others = legal.filter(o => o.piece === m.piece && o.to === m.to && o.from !== m.from);
      let dis = '';
      if (others.length){
        const sameFile = others.some(o => (o.from & 7) === (m.from & 7));
        const sameRank = others.some(o => (o.from >> 3) === (m.from >> 3));
        if (!sameFile) dis = FILES[m.from & 7];
        else if (!sameRank) dis = String(8 - (m.from >> 3));
        else dis = sqName(m.from);
      }
      t = pt + dis + (m.cap ? 'x' : '') + sqName(m.to);
    }
  }
  const ns = makeMove(s, m);
  if (inCheck(ns)) t += genLegal(ns).length ? '+' : '#';
  return t;
}

function insufficient(b){
  const ps = [];
  b.forEach((p, i) => { if (p && p.toUpperCase() !== 'K') ps.push([p.toUpperCase(), i]); });
  if (!ps.length) return true;
  if (ps.length === 1) return ps[0][0] === 'N' || ps[0][0] === 'B';
  if (ps.every(x => x[0] === 'B')){
    const col = ps.map(x => ((x[1] >> 3) + (x[1] & 7)) % 2);
    return col.every(v => v === col[0]);
  }
  return false;
}

const posKey0 = s => s.b.map(p => p || '.').join('') + s.turn + s.c + s.ep;

function fromFen(f){
  const [pl, t, cr, ep, hm, fm] = f.split(' ');
  const b = [];
  for (const ch of pl){
    if (ch === '/') continue;
    if (/\d/.test(ch)) for (let k = 0; k < +ch; k++) b.push(''); else b.push(ch);
  }
  let c = 0;
  if (cr.includes('K')) c |= 1; if (cr.includes('Q')) c |= 2; if (cr.includes('k')) c |= 4; if (cr.includes('q')) c |= 8;
  return {b, turn:t, c, ep: ep === '-' ? -1 : (8 - +ep[1])*8 + FILES.indexOf(ep[0]), half:+hm || 0, full:+fm || 1};
}
const uci0 = m => sqName(m.from) + sqName(m.to) + (m.promo || '');

// ----- search -----
const INF = 1e9, MATE = 100000;
const KING_EG = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];
function evaluate(s){
  let sc = 0, np = 0;
  const b = s.b;
  for (let i = 0; i < 64; i++){
    const p = b[i];
    if (p){ const t = p.toUpperCase(); if (t !== 'P' && t !== 'K') np += VAL[t]; }
  }
  const eg = np <= 2400;
  for (let i = 0; i < 64; i++){
    const p = b[i];
    if (!p) continue;
    const t = p.toUpperCase(), w = p < 'a';
    const idx = w ? i : (7 - (i >> 3))*8 + (i & 7);
    const v = VAL[t] + ((t === 'K' && eg) ? KING_EG[idx] : PST[t][idx]);
    sc += w ? v : -v;
  }
  return s.turn === 'w' ? sc : -sc;
}
function orderMoves(ms){
  for (const m of ms) m.o = (m.cap ? 10*VAL[m.cap.toUpperCase()] - VAL[m.piece.toUpperCase()]/10 : 0) + (m.promo ? 800 : 0);
  ms.sort((a, b) => b.o - a.o);
}
function quiesce(s, a, b, q){
  const stand = evaluate(s);
  if (q <= 0) return stand;
  if (stand >= b) return b;
  if (stand > a) a = stand;
  const caps = genLegal(s, true);
  orderMoves(caps);
  for (const m of caps){
    const sc = -quiesce(makeMove(s, m), -b, -a, q - 1);
    if (sc >= b) return b;
    if (sc > a) a = sc;
  }
  return a;
}
function negamax(s, d, a, b, ply, q){
  if (s.half >= 100) return 0;
  if (d <= 0) return quiesce(s, a, b, q);
  const moves = genLegal(s);
  if (!moves.length) return inCheck(s) ? -MATE + ply : 0;
  orderMoves(moves);
  for (const m of moves){
    const sc = -negamax(makeMove(s, m), d - 1, -b, -a, ply + 1, q);
    if (sc >= b) return b;
    if (sc > a) a = sc;
  }
  return a;
}
const LEVELS = [
  {depth:1, q:0, noise:150},
  {depth:3, q:3, noise:15},
  {depth:5, q:4, noise:0},
  {depth:5, q:4, noise:0},   // Master and Maximum fall back to this when Stockfish is not available
  {depth:5, q:4, noise:0}
];
function pickMove(s, lv){
  const moves = genLegal(s);
  for (let i = moves.length - 1; i > 0; i--){
    const j = Math.floor(Math.random() * (i + 1));
    [moves[i], moves[j]] = [moves[j], moves[i]];
  }
  orderMoves(moves);
  // always take mate in one
  for (const m of moves){
    const ns = makeMove(s, m);
    if (inCheck(ns) && !genLegal(ns).length) return m;
  }
  let best = moves[0], bestSc = -INF;
  for (const m of moves){
    const ns = makeMove(s, m);
    let sc;
    if (lv.noise) sc = -negamax(ns, lv.depth - 1, -INF, INF, 1, lv.q) + Math.random() * lv.noise;
    else sc = -negamax(ns, lv.depth - 1, -INF, -bestSc, 1, lv.q);
    if (sc > bestSc){ bestSc = sc; best = m; }
  }
  return best;
}

// ----- analysis engine (iterative deepening, transposition table, PVS, null move, LMR) -----
const MATE_T = MATE - 1000;
const PIDX = {P:0, N:1, B:2, R:3, Q:4, K:5, p:6, n:7, b:8, r:9, q:10, k:11};
const Z1 = new Int32Array(768), Z2 = new Int32Array(768);
const ZC1 = new Int32Array(16), ZC2 = new Int32Array(16), ZE1 = new Int32Array(8), ZE2 = new Int32Array(8);
let ZT1 = 0, ZT2 = 0;
(function(){
  let x = 0x2545F491 | 0;
  const r = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x | 0; };
  for (let i = 0; i < 768; i++){ Z1[i] = r(); Z2[i] = r(); }
  for (let i = 0; i < 16; i++){ ZC1[i] = r(); ZC2[i] = r(); }
  for (let i = 0; i < 8; i++){ ZE1[i] = r(); ZE2[i] = r(); }
  ZT1 = r(); ZT2 = r();
})();
let HK2 = 0;
function hashOf(s){
  let h1 = 0, h2 = 0;
  const b = s.b;
  for (let i = 0; i < 64; i++){
    const p = b[i];
    if (p){ const k = PIDX[p] * 64 + i; h1 ^= Z1[k]; h2 ^= Z2[k]; }
  }
  if (s.turn === 'b'){ h1 ^= ZT1; h2 ^= ZT2; }
  h1 ^= ZC1[s.c]; h2 ^= ZC2[s.c];
  if (s.ep >= 0){ h1 ^= ZE1[s.ep & 7]; h2 ^= ZE2[s.ep & 7]; }
  HK2 = h2;
  return h1;
}

const TTN = 1 << 19, TTM = TTN - 1;
const ttK1 = new Int32Array(TTN), ttK2 = new Int32Array(TTN), ttD = new Int8Array(TTN), ttF = new Int8Array(TTN);
const ttS = new Int32Array(TTN), ttM = new Int32Array(TTN);
const HIST = new Int32Array(4096), KILL = new Int32Array(256);
const SEARCH = {nodes:0, deadline:Infinity, canAbort:false, path:new Array(80).fill(0)};
const ABORT = {abort:true};
const PROMO_CODE = {q:1, r:2, b:3, n:4};
const mvCode = m => m.from | (m.to << 6) | ((PROMO_CODE[m.promo] || 0) << 12);

function ttStore(h1, h2, depth, flag, score, code, ply){
  const i = h1 & TTM;
  if (ttK1[i] === h1 && ttK2[i] === h2 && ttD[i] > depth + 2){ if (!ttM[i] && code) ttM[i] = code; return; }
  if (score > MATE_T) score += ply; else if (score < -MATE_T) score -= ply;
  ttK1[i] = h1; ttK2[i] = h2; ttD[i] = depth; ttF[i] = flag; ttS[i] = score; ttM[i] = code;
}
function hasPieces(b, color){
  const set = color === 'w' ? 'NBRQ' : 'nbrq';
  for (let i = 0; i < 64; i++) if (b[i] && set.indexOf(b[i]) >= 0) return true;
  return false;
}
function orderCaps(ms){
  for (const m of ms) m.o = (m.cap ? 10 * VAL[m.cap.toUpperCase()] - VAL[m.piece.toUpperCase()] / 10 : 0) + (m.promo ? 800 : 0);
  ms.sort((a, b) => b.o - a.o);
}

function aquies(s, alpha, beta, ply, qd){
  if ((++SEARCH.nodes & 2047) === 0 && SEARCH.canAbort && Date.now() > SEARCH.deadline) throw ABORT;
  const chk = inCheck(s);
  let best, stand = 0;
  if (chk) best = -INF;
  else {
    stand = best = evaluate(s);
    if (best >= beta) return best;
    if (best > alpha) alpha = best;
    if (qd <= 0) return best;
  }
  if (chk && qd <= -2) return evaluate(s);
  const moves = chk ? genLegal(s) : genLegal(s, true);
  if (chk && !moves.length) return -MATE + ply;
  orderCaps(moves);
  for (const m of moves){
    if (!chk && !m.promo && stand + VAL[m.cap.toUpperCase()] + 200 < alpha) continue;
    const sc = -aquies(makeMove(s, m), -beta, -alpha, ply + 1, qd - 1);
    if (sc > best){ best = sc; if (sc > alpha){ alpha = sc; if (alpha >= beta) break; } }
  }
  return best;
}

function asearch(s, depth, alpha, beta, ply, allowNull){
  if ((++SEARCH.nodes & 2047) === 0 && SEARCH.canAbort && Date.now() > SEARCH.deadline) throw ABORT;
  if (s.half >= 100) return 0;
  const h1 = hashOf(s), h2 = HK2;
  SEARCH.path[ply] = h1;
  for (let i = ply - 2; i >= 0; i -= 2) if (SEARCH.path[i] === h1) return 0;
  if (ply >= 60) return evaluate(s);
  const chk = inCheck(s);
  if (chk) depth++;
  if (depth <= 0) return aquies(s, alpha, beta, ply, 4);

  const idx = h1 & TTM;
  let ttMove = 0;
  if (ttK1[idx] === h1 && ttK2[idx] === h2){
    ttMove = ttM[idx];
    if (ttD[idx] >= depth){
      let sc = ttS[idx];
      if (sc > MATE_T) sc -= ply; else if (sc < -MATE_T) sc += ply;
      const f = ttF[idx];
      if (f === 1 || (f === 2 && sc >= beta) || (f === 3 && sc <= alpha)) return sc;
    }
  }
  if (allowNull && !chk && depth >= 3 && beta < MATE_T && hasPieces(s.b, s.turn)){
    const ns = {b:s.b, turn: s.turn === 'w' ? 'b' : 'w', c:s.c, ep:-1, half:s.half + 1, full:s.full};
    const sc = -asearch(ns, depth - 3, -beta, -beta + 1, ply + 1, false);
    if (sc >= beta) return beta;
  }
  const moves = genLegal(s);
  if (!moves.length) return chk ? -MATE + ply : 0;
  const k0 = KILL[ply * 2], k1 = KILL[ply * 2 + 1];
  for (const m of moves){
    const code = mvCode(m);
    m.code = code;
    if (code === ttMove) m.o = 1e8;
    else if (m.cap) m.o = 1e6 + 10 * VAL[m.cap.toUpperCase()] - VAL[m.piece.toUpperCase()] / 10;
    else if (m.promo) m.o = 9e5;
    else if (code === k0) m.o = 8e5;
    else if (code === k1) m.o = 7e5;
    else m.o = HIST[m.from * 64 + m.to];
  }
  moves.sort((a, b) => b.o - a.o);
  const a0 = alpha;
  let best = -INF, bestCode = 0;
  for (let i = 0; i < moves.length; i++){
    const m = moves[i], ns = makeMove(s, m);
    const quiet = !m.cap && !m.promo;
    let sc;
    if (i === 0) sc = -asearch(ns, depth - 1, -beta, -alpha, ply + 1, true);
    else {
      let d = depth - 1;
      if (depth >= 3 && i >= 3 && quiet && !chk) d -= (i >= 8 ? 2 : 1);
      sc = -asearch(ns, d, -alpha - 1, -alpha, ply + 1, true);
      if (sc > alpha && d < depth - 1) sc = -asearch(ns, depth - 1, -alpha - 1, -alpha, ply + 1, true);
      if (sc > alpha && sc < beta) sc = -asearch(ns, depth - 1, -beta, -alpha, ply + 1, true);
    }
    if (sc > best){ best = sc; bestCode = m.code; }
    if (sc > alpha) alpha = sc;
    if (alpha >= beta){
      if (quiet){
        if (KILL[ply * 2] !== m.code){ KILL[ply * 2 + 1] = KILL[ply * 2]; KILL[ply * 2] = m.code; }
        HIST[m.from * 64 + m.to] += depth * depth;
        if (HIST[m.from * 64 + m.to] > 5e5) for (let j = 0; j < 4096; j++) HIST[j] >>= 1;
      }
      break;
    }
  }
  ttStore(h1, h2, depth, best <= a0 ? 3 : best >= beta ? 2 : 1, best, bestCode, ply);
  return best;
}

function rootIter(s, depth, excluded, firstCode){
  const moves = genLegal(s).filter(m => !excluded.has(mvCode(m)));
  if (!moves.length) return null;
  for (const m of moves){
    const code = mvCode(m);
    m.o = code === firstCode ? 1e9 : m.cap ? 1e6 + 10 * VAL[m.cap.toUpperCase()] - VAL[m.piece.toUpperCase()] / 10 : m.promo ? 9e5 : HIST[m.from * 64 + m.to];
  }
  moves.sort((a, b) => b.o - a.o);
  SEARCH.path[0] = hashOf(s);
  let alpha = -INF, best = null, bestSc = -INF;
  for (let i = 0; i < moves.length; i++){
    const m = moves[i], ns = makeMove(s, m);
    let sc;
    if (i === 0) sc = -asearch(ns, depth - 1, -INF, -alpha, 1, true);
    else {
      sc = -asearch(ns, depth - 1, -alpha - 1, -alpha, 1, true);
      if (sc > alpha) sc = -asearch(ns, depth - 1, -INF, -alpha, 1, true);
    }
    if (sc > bestSc){ bestSc = sc; best = m; }
    if (sc > alpha) alpha = sc;
  }
  return {move:best, score:bestSc};
}

function extractPV(s, first, maxLen){
  const pv = [uci(first)];
  let st = makeMove(s, first);
  const seen = new Set();
  for (let i = 1; i < maxLen; i++){
    const h1 = hashOf(st), h2 = HK2;
    if (seen.has(h1)) break;
    seen.add(h1);
    const idx = h1 & TTM;
    if (ttK1[idx] !== h1 || ttK2[idx] !== h2 || !ttM[idx]) break;
    const code = ttM[idx];
    const m = genLegal(st).find(x => mvCode(x) === code);
    if (!m) break;
    pv.push(uci(m));
    st = makeMove(st, m);
  }
  return pv;
}

function analyzeIter(s, depth, multipv, prev){
  const excluded = new Set(), lines = [];
  for (let k = 0; k < multipv; k++){
    const r = rootIter(s, depth, excluded, prev[k] ? prev[k].code : 0);
    if (!r) break;
    const code = mvCode(r.move);
    excluded.add(code);
    lines.push({code, score:r.score, pv:extractPV(s, r.move, depth + 6)});
  }
  lines.sort((a, b) => b.score - a.score);
  return lines;
}

function infoLine(l){
  const sc = l.score;
  if (sc > MATE_T) return {cp:null, mate:Math.ceil((MATE - sc) / 2), pv:l.pv};
  if (sc < -MATE_T) return {cp:null, mate:-Math.ceil((MATE + sc) / 2), pv:l.pv};
  return {cp:sc, mate:null, pv:l.pv};
}

// Returns an object whose step() runs one more depth and returns an info object (or null when finished).
function makeAnalysis(fen, opts){
  const s = typeof fen === 'string' ? fromFen(fen) : fen;
  const t0 = Date.now();
  SEARCH.nodes = 0; SEARCH.deadline = t0 + opts.time; SEARCH.canAbort = false;
  KILL.fill(0);
  let d = 0, lines = [], finished = false;
  return {
    step(){
      if (finished) return null;
      d++;
      if (d > opts.depth){ finished = true; return null; }
      SEARCH.canAbort = d > 1;
      let res;
      try { res = analyzeIter(s, d, opts.multipv || 1, lines); }
      catch (e){ if (e !== ABORT) throw e; finished = true; return null; }
      if (!res.length){ finished = true; return null; }
      lines = res;
      const info = {depth:d, nodes:SEARCH.nodes, time:Date.now() - t0, lines:lines.map(infoLine)};
      if (Date.now() > SEARCH.deadline) finished = true;
      if (d >= 4 && Math.abs(lines[0].score) > MATE_T) finished = true;
      return info;
    }
  };
}

function toFen(s){
  const rows = [];
  for (let r = 0; r < 8; r++){
    let row = '', e = 0;
    for (let c = 0; c < 8; c++){
      const p = s.b[r * 8 + c];
      if (!p) e++; else { if (e){ row += e; e = 0; } row += p; }
    }
    if (e) row += e;
    rows.push(row);
  }
  let cr = '';
  if (s.c & 1) cr += 'K'; if (s.c & 2) cr += 'Q'; if (s.c & 4) cr += 'k'; if (s.c & 8) cr += 'q';
  return rows.join('/') + ' ' + s.turn + ' ' + (cr || '-') + ' ' + (s.ep >= 0 ? sqName(s.ep) : '-') + ' ' + s.half + ' ' + s.full;
}

// ===== VARIANTS (rules layer) =====
var VAR = 'std', VSEED = 1, V960 = '', vForce = null, vrT = null;
const VARS = {std:'Standard', c960:'Chess960', koth:'King of the Hill', three:'Three-check', anti:'Antichess', atomic:'Atomic', horde:'Horde', race:'Racing Kings', crazy:'Crazyhouse', fog:'Fog of War', dice:'Dice Chess'};
const vRng = a => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const dieAt = (seed, ply) => 'PNBRQK'[Math.floor(vRng(seed * 977 + ply * 131 + 7) * 6)];
function pos960(seed){
  let k = 0; const r = () => vRng(seed * 31 + (k++)), row = Array(8).fill('');
  const free = () => row.map((x, i) => x ? -1 : i).filter(i => i >= 0);
  const pl = (p, l) => { row[l[Math.floor(r() * l.length)]] = p; };
  pl('b', [0, 2, 4, 6]); pl('b', [1, 3, 5, 7]); pl('q', free()); pl('n', free()); pl('n', free());
  const f = free(); row[f[0]] = 'r'; row[f[1]] = 'k'; row[f[2]] = 'r';
  return row.join('');
}
function vExtra(s){
  if (VAR === 'three') s.k3 = [0, 0];
  if (VAR === 'crazy'){ s.pk = {w:'', b:''}; s.pm = []; }
  if (VAR === 'dice'){ s.rn = 0; diceRoll(s); diceSettle(s, -1); }
  return s;
}
function vInitial(){
  let s;
  if (VAR === 'c960'){
    const row = V960 || pos960(VSEED); V960 = row; s = initial();
    for (let c = 0; c < 8; c++){ s.b[c] = row[c]; s.b[56 + c] = row[c].toUpperCase(); }
    const q = row.indexOf('r'), k = row.lastIndexOf('r'); s.r9 = [56 + k, 56 + q, k, q];
  }
  else if (VAR === 'horde') s = fromFen('rnbqkbnr/pppppppp/8/1PP2PP1/PPPPPPPP/PPPPPPPP/PPPPPPPP/PPPPPPPP w kq - 0 1');
  else if (VAR === 'race') s = fromFen('8/8/8/8/8/8/krbnNBRK/qrbnNBRQ w - - 0 1');
  else s = initial();
  return vExtra(s);
}
const vAdj = (a, b) => a >= 0 && b >= 0 && Math.abs((a >> 3) - (b >> 3)) <= 1 && Math.abs((a & 7) - (b & 7)) <= 1;
function inCheck(s){
  if (VAR === 'std') return inCheck0(s);
  if (VAR === 'anti' || VAR === 'race' || VAR === 'fog' || VAR === 'dice') return false;
  const k = kingSq(s.b, s.turn); if (k < 0) return false;
  if (VAR === 'atomic' && vAdj(k, kingSq(s.b, s.turn === 'w' ? 'b' : 'w'))) return false;
  return att(s.b, k, s.turn === 'w' ? 'b' : 'w');
}
function castle960(s, out){
  const me = s.turn, w = me === 'w', row = w ? 7 : 0, kp = w ? 'K' : 'k', rp = w ? 'R' : 'r', b = s.b, op = w ? 'b' : 'w';
  const ki = b.findIndex((p, i) => p === kp && (i >> 3) === row); if (ki < 0) return;
  const kf = ki & 7;
  for (const side of ['K', 'Q']){
    if (!(s.c & (w ? (side === 'K' ? 1 : 2) : (side === 'K' ? 4 : 8)))) continue;
    let rf = -1;
    if (side === 'K'){ for (let f = 7; f > kf; f--) if (b[row*8 + f] === rp){ rf = f; break; } }
    else { for (let f = 0; f < kf; f++) if (b[row*8 + f] === rp){ rf = f; break; } }
    if (rf < 0) continue;
    const kd = side === 'K' ? 6 : 2, rd = side === 'K' ? 5 : 3;
    let ok = true;
    for (let f = Math.min(kf, kd, rf, rd); f <= Math.max(kf, kd, rf, rd); f++){ const q = b[row*8 + f]; if (q && f !== kf && f !== rf){ ok = false; break; } }
    if (!ok) continue;
    for (let f = Math.min(kf, kd); f <= Math.max(kf, kd); f++) if (att(b, row*8 + f, op)){ ok = false; break; }
    if (!ok) continue;
    const m = {from:ki, to:row*8 + kd, piece:kp, castle:side, rf:row*8 + rf};
    if (m.to !== ki) out.push(m);
    if (row*8 + rf !== m.to) out.push(Object.assign({}, m, {to:row*8 + rf}));
  }
}
function genLegal(s, caps){
  if (VAR === 'std') return genLegal0(s, caps);
  const me = s.turn, op = me === 'w' ? 'b' : 'w';
  let ms = genPseudo(s, caps);
  if (VAR === 'c960' || VAR === 'anti') ms = ms.filter(m => !m.castle);
  if (VAR === 'c960' && !caps) castle960(s, ms);
  if (VAR === 'horde' && me === 'w' && !caps) for (let i = 56; i < 64; i++) if (s.b[i] === 'P' && !s.b[i - 8] && !s.b[i - 16]) ms.push({from:i, to:i - 16, piece:'P', dbl:true});
  if (VAR === 'crazy' && !caps && s.pk[me]) for (const t of new Set(s.pk[me])) for (let i = 0; i < 64; i++){
    if (s.b[i] || (t === 'p' && ((i >> 3) === 0 || (i >> 3) === 7))) continue;
    ms.push({from:64 + 'pnbrq'.indexOf(t), to:i, piece:me === 'w' ? t.toUpperCase() : t, drop:t});
  }
  const safe = m => { const ns = makeMove(s, m), k = kingSq(ns.b, me); return k < 0 || !att(ns.b, k, op); };
  switch (VAR){
    case 'anti': {
      if (!caps){ const c = ms.filter(m => m.cap); if (c.length) ms = c; }
      return ms.concat(ms.filter(m => m.promo === 'q').map(m => Object.assign({}, m, {promo:'k'})));
    }
    case 'atomic':
      return ms.filter(m => !(m.cap && m.piece.toUpperCase() === 'K')).filter(m => {
        const ns = makeMove(s, m), mk = kingSq(ns.b, me), ok = kingSq(ns.b, op);
        if (mk < 0) return false; if (ok < 0 || vAdj(mk, ok)) return true;
        return !att(ns.b, mk, op);
      });
    case 'race':
      return ms.filter(m => { const ns = makeMove(s, m); return !att(ns.b, kingSq(ns.b, 'w'), 'b') && !att(ns.b, kingSq(ns.b, 'b'), 'w'); });
    case 'fog': return ms;
    case 'dice': { const ok = new Set(s.dl.filter(d => d.k === 0).map(d => d.t)); return ms.filter(m => ok.has(m.piece.toUpperCase())); }
    default: return ms.filter(safe);
  }
}
function makeMove(s, m){
  if (VAR === 'std') return makeMove0(s, m);
  const me = s.turn, op = me === 'w' ? 'b' : 'w'; let n;
  if (m.drop){
    const b = s.b.slice(); b[m.to] = me === 'w' ? m.drop.toUpperCase() : m.drop;
    n = {b, turn:op, c:s.c, ep:-1, half:s.half + 1, full:s.full + (me === 'b' ? 1 : 0)};
  } else if (m.castle && VAR === 'c960'){
    const b = s.b.slice(), row = (m.from >> 3) * 8;
    b[m.from] = ''; b[m.rf] = '';
    b[row + (m.castle === 'K' ? 6 : 2)] = m.piece; b[row + (m.castle === 'K' ? 5 : 3)] = me === 'w' ? 'R' : 'r';
    n = {b, turn:op, c:s.c, ep:-1, half:s.half + 1, full:s.full + (me === 'b' ? 1 : 0)};
  } else n = makeMove0(s, m);
  if (VAR === 'horde' && m.dbl && (m.from >> 3) === 7) n.ep = -1;
  for (const k of ['k3', 'pk', 'pm', 'r9']) if (s[k]) n[k] = s[k];
  if (VAR === 'c960'){
    let c = s.c; if (m.piece === 'K') c &= ~3; else if (m.piece === 'k') c &= ~12;
    s.r9.forEach((q, i) => { if (m.from === q || m.to === q) c &= ~(1 << i); });
    n.c = c;
  }
  if (VAR === 'atomic' && m.cap){
    const t = m.to, r = t >> 3, c = t & 7; n.b[t] = '';
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++){
      const rr = r + dr, cc = c + dc; if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
      const q = n.b[rr*8 + cc]; if (q && q.toUpperCase() !== 'P') n.b[rr*8 + cc] = '';
    }
  }
  if (VAR === 'three'){ const k = kingSq(n.b, op); if (k >= 0 && att(n.b, k, me)){ n.k3 = s.k3.slice(); n.k3[me === 'w' ? 0 : 1]++; } }
  if (VAR === 'crazy'){
    const pk = {w:s.pk.w, b:s.pk.b}; let pm = s.pm.slice();
    if (m.drop) pk[me] = pk[me].replace(m.drop, '');
    else {
      const was = pm.indexOf(m.from); if (was >= 0) pm.splice(was, 1);
      if (m.cap){ let t = m.cap.toLowerCase(); const ci = pm.indexOf(m.to); if (ci >= 0){ pm.splice(ci, 1); t = 'p'; } pk[me] += t; }
      if (m.promo || was >= 0) pm.push(m.to);
    }
    n.pk = pk; n.pm = pm;
  }
  if (VAR === 'dice'){
    const ep = n.ep, dl = s.dl.slice(), t = m.piece.toUpperCase(), k = dl.findIndex(d => d.k === 0 && d.t === t);
    dl[k] = {t, k:1}; n.dl = dl; n.rn = s.rn; n.turn = me; n.full = s.full; n.ep = -1; diceSettle(n, ep);
  }
  return n;
}
function diceRoll(n){ n.dl = [0, 1, 2].map(i => ({t:dieAt(VSEED, n.rn + i), k:0})); n.rn += 3; }
function diceSettle(n, ep){
  for (let g = 0; g < 30; g++){
    const types = new Set(genPseudo(n).map(m => m.piece.toUpperCase()));
    n.dl = n.dl.map(d => d.k === 0 && !types.has(d.t) ? {t:d.t, k:2} : d);
    if (n.dl.some(d => d.k === 0)) return n;
    const was = n.turn; n.turn = was === 'w' ? 'b' : 'w'; if (was === 'b') n.full++;
    n.ep = g === 0 ? ep : -1; diceRoll(n);
  }
  return n;
}
function vRes(s, legal){
  const wk = kingSq(s.b, 'w'), bk = kingSq(s.b, 'b'), R = (t, w) => ({t, w});
  const W = (t) => R(t + ' White wins.', 'w'), B = (t) => R(t + ' Black wins.', 'b');
  switch (VAR){
    case 'koth': { const c = i => i === 27 || i === 28 || i === 35 || i === 36; if (c(wk)) return W('King of the Hill.'); if (c(bk)) return B('King of the Hill.'); break; }
    case 'three': if (s.k3[0] >= 3) return W('Three checks.'); if (s.k3[1] >= 3) return B('Three checks.'); break;
    case 'atomic': case 'fog': case 'dice': { const v = VAR === 'atomic' ? 'King exploded.' : 'King captured.'; if (wk < 0) return B(v); if (bk < 0) return W(v); break; }
    case 'anti': if (!legal.length || !s.b.some(p => p && colorOf(p) === s.turn)) return s.turn === 'w' ? W('White has no moves left.') : B('Black has no moves left.'); break;
    case 'horde': if (!s.b.some(p => p && colorOf(p) === 'w')) return B('All White pieces are gone.'); break;
    case 'race': {
      const wr = wk >= 0 && (wk >> 3) === 0, br = bk >= 0 && (bk >> 3) === 0;
      if (wr && br) return R('Draw. Both kings reached the eighth rank.', 'd');
      if (br) return B('Black\u2019s king reached the eighth rank.');
      if (wr && (s.turn === 'w' || !legal.some(m => m.piece === 'k' && (m.to >> 3) === 0))) return W('White\u2019s king reached the eighth rank.');
      break;
    }
  }
  return null;
}
function vInsuf(s){ return (VAR === 'std' || VAR === 'c960') ? insufficient(s.b) : false; }
function toSAN(s, m, legal){
  if (m.drop){
    const t = (m.drop === 'p' ? '' : m.drop.toUpperCase()) + '@' + sqName(m.to), ns = makeMove(s, m);
    return t + (inCheck(ns) ? (genLegal(ns).length ? '+' : '#') : '');
  }
  return toSAN0(s, m, legal);
}
function uci(m){ return m.drop ? m.drop.toUpperCase() + '@' + sqName(m.to) : uci0(m); }
function posKey(s){ return posKey0(s) + (s.k3 ? s.k3.join('') : '') + (s.pk ? s.pk.w + '|' + s.pk.b + '|' + s.pm.join(',') : '') + (s.dl ? s.dl.map(d => d.t + d.k).join('') : ''); }
// ----- simple alpha-beta bot for variants -----
let vDL = 0;
function vEv(s){
  let sc = 0; const b = s.b;
  for (let i = 0; i < 64; i++){ const p = b[i]; if (!p) continue; const t = p.toUpperCase(); let v = t === 'K' ? (VAR === 'anti' ? 300 : 0) : ({P:100, N:300, B:320, R:500, Q:900})[t]; sc += colorOf(p) === 'w' ? v : -v; }
  const wk = kingSq(b, 'w'), bk = kingSq(b, 'b');
  if (VAR === 'race') sc += ((bk >> 3) - (7 - (wk >> 3)) + 0) * 0 + ((7 - (wk >> 3)) - (7 - (bk >> 3))) * 120;
  if (VAR === 'koth'){ const d = i => i < 0 ? 0 : Math.abs(2*(i >> 3) - 7) + Math.abs(2*(i & 7) - 7); sc += (d(bk) - d(wk)) * 15; }
  if (VAR === 'three') sc += (s.k3[0] - s.k3[1]) * 150;
  if (VAR === 'crazy'){ const pv = {p:90, n:280, b:300, r:470, q:850}; for (const c of s.pk.w) sc += pv[c]; for (const c of s.pk.b) sc -= pv[c]; }
  if (VAR === 'anti') sc = -sc;
  return s.turn === 'w' ? sc : -sc;
}
function vNeg(s, d, a, b, ply){
  if (performance.now() > vDL) throw 0;
  const ms = genLegal(s), r = vRes(s, ms);
  if (r) return r.w === 'd' ? 0 : (r.w === s.turn ? 1e5 - ply : -1e5 + ply);
  if (!ms.length) return inCheck(s) ? -1e5 + ply : 0;
  if (d <= 0) return vEv(s);
  ms.sort((x, y) => (y.cap ? 1 : 0) - (x.cap ? 1 : 0));
  let best = -1e9;
  for (const m of ms){ const c = makeMove(s, m), v = c.turn === s.turn ? vNeg(c, d - 1, a, b, ply + 1) : -vNeg(c, d - 1, -b, -a, ply + 1); if (v > best) best = v; if (v > a) a = v; if (a >= b) break; }
  return best;
}
function vPick(s, lv){
  const ms = genLegal(s), md = [1, 2, 2, 3, 4, 4, 4][lv] || 2, noise = [160, 40, 0, 0, 0, 0, 0][lv] || 0;
  let best = ms[Math.floor(Math.random() * ms.length)]; vDL = performance.now() + (lv >= 3 ? 1500 : 700);
  for (let d = 1; d <= md; d++){
    try {
      let bs = -1e9, bm = null;
      for (const m of ms){ const c = makeMove(s, m), v = (c.turn === s.turn ? 1 : -1) * vNeg(c, d - 1, -1e9, 1e9, 1) + (d === md ? Math.random() * noise : 0); if (v > bs){ bs = v; bm = m; } }
      best = bm; if (bs > 9e4) break;
    } catch (e) { break; }
  }
  return best;
}

// ===== ENGINE END =====
