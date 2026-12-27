// The rules of normal chess for the server. A copy of the first part of public/js/core/engine.js, which cannot be imported here
// because it is a plain script. accounts/slow.test.mjs plays random games on both and fails when they differ.
const FILES = 'abcdefgh';
const N_OFF=[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const K_OFF=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const B_DIR=[[-1,-1],[-1,1],[1,-1],[1,1]];
const R_DIR=[[-1,0],[1,0],[0,-1],[0,1]];
export const colorOf = p => p < 'a' ? 'w' : 'b';
const sqName = i => FILES[i & 7] + (8 - (i >> 3));
export function initial(){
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

export function makeMove(s, m){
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
export function inCheck(s){ return att(s.b, kingSq(s.b, s.turn), s.turn === 'w' ? 'b' : 'w'); }

export function genLegal(s, caps){
  const opp = s.turn === 'w' ? 'b' : 'w';
  return genPseudo(s, caps).filter(m => {
    const ns = makeMove(s, m);
    return !att(ns.b, kingSq(ns.b, s.turn), opp);
  });
}

export function toSAN(s, m, legal){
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

export function insufficient(b){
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

export const posKey = s => s.b.map(p => p || '.').join('') + s.turn + s.c + s.ep;

export function fromFen(f){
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
export const uci = m => sqName(m.from) + sqName(m.to) + (m.promo || '');

// ----- search -----
const INF = 1e9, MATE = 100000;
export function toFen(s){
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
export const mates = fen => { const s = fromFen(fen); return genLegal(s).some(m => { const n = makeMove(s, m); return inCheck(n) && !genLegal(n).length; }); };
