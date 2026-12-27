// ----- 4-player chess (14x14, corners cut; Red bottom, Blue left, Yellow top, Green right) -----
const FPN = ['Red', 'Blue', 'Yellow', 'Green'], FPCOL = ['#e24a4a', '#4a7be2', '#e8c21a', '#3fb35a'];
const FPF = [[-1,0],[0,1],[1,0],[0,-1]], FPVAL = {P:1, N:3, B:5, R:5, Q:9, K:0};
const FP_N = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]], FP_D8 = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
const fpOK = (r, c) => r >= 0 && r < 14 && c >= 0 && c < 14 && !((r < 3 || r > 10) && (c < 3 || c > 10));
function fpInit(){
  const b = Array(196).fill(null), back = 'RNBQKBNR';
  for (let o = 0; o < 4; o++) for (let k = 0; k < 8; k++) for (const [t, r0] of [[back[k], 13], ['P', 12]]){
    let r = r0, c = 3 + k; for (let x = 0; x < o; x++){ const nr = c; c = 13 - r; r = nr; }
    b[r*14 + c] = {t, o, d:false};
  }
  alt.human = alt.seat0 !== undefined ? alt.seat0 : 0;   // Red, at the bottom, moves first
  alt.st = {b, turn:0, alive:[true, true, true, true], score:[0, 0, 0, 0], ply:0, over:false, msg:'', outs:[], left:[]};
  alt.st.moves = fpLegal(b, 0);
}
const fpKing = (B, o) => B.findIndex(p => p && p.t === 'K' && p.o === o && !p.d);
function fpPseudo(B, o){
  const out = [];
  for (let i = 0; i < 196; i++){
    const p = B[i]; if (!p || p.o !== o || p.d) continue;
    const r = (i / 14) | 0, c = i % 14;
    const add = (rr, cc) => {
      if (!fpOK(rr, cc)) return false;
      const q = B[rr*14 + cc];
      if (!q){ out.push([i, rr*14 + cc]); return true; }
      if (q.o !== o && !(q.t === 'K' && !q.d)) out.push([i, rr*14 + cc]);
      return false;
    };
    if (p.t === 'P'){
      const [f0, f1] = FPF[o], r1 = r + f0, c1 = c + f1;
      if (fpOK(r1, c1) && !B[r1*14 + c1]){
        out.push([i, r1*14 + c1]);
        const st = (o === 0 && r === 12) || (o === 1 && c === 1) || (o === 2 && r === 1) || (o === 3 && c === 12);
        if (st && fpOK(r1 + f0, c1 + f1) && !B[(r1 + f0)*14 + c1 + f1]) out.push([i, (r1 + f0)*14 + c1 + f1]);
      }
      for (const s of [1, -1]){
        const rr = r1 + s*f1, cc = c1 + s*f0; if (!fpOK(rr, cc)) continue;
        const q = B[rr*14 + cc]; if (q && q.o !== o && !(q.t === 'K' && !q.d)) out.push([i, rr*14 + cc]);
      }
    } else if (p.t === 'N'){ for (const [a, b2] of FP_N) add(r + a, c + b2); }
    else if (p.t === 'K'){
      for (const [a, b2] of FP_D8) add(r + a, c + b2);
      if (!p.mv){
        const [f0, f1] = FPF[o];
        for (const sg of [1, -1]){
          const ur = f1*sg, uc = f0*sg; let rr = r + ur, cc = c + uc, n = 1;
          while (fpOK(rr, cc) && !B[rr*14 + cc]){ rr += ur; cc += uc; n++; }
          const rk = fpOK(rr, cc) ? B[rr*14 + cc] : null;
          if (rk && rk.t === 'R' && rk.o === o && !rk.d && !rk.mv && n >= 3){
            const m1 = (r + ur)*14 + c + uc, m2 = (r + 2*ur)*14 + c + 2*uc;
            if (!fpAttacked(B, i, o) && !fpAttacked(B, m1, o)) out.push([i, m2]);
          }
        }
      }
    }
    else {
      const ds = p.t === 'R' ? FP_D8.slice(0, 4) : p.t === 'B' ? FP_D8.slice(4) : FP_D8;
      for (const [a, b2] of ds){ let rr = r + a, cc = c + b2; while (add(rr, cc)){ rr += a; cc += b2; } }
    }
  }
  return out;
}
function fpApply(B, [a, z], o){
  const nb = B.slice(), p = nb[a], r = (z / 14) | 0, c = z % 14, ar = (a / 14) | 0, ac = a % 14; nb[a] = null;
  const promo = p.t === 'P' && ((o === 0 && r === 6) || (o === 1 && c === 7) || (o === 2 && r === 7) || (o === 3 && c === 6));
  nb[z] = promo ? {t:'Q', o, d:false} : ((p.t === 'K' || p.t === 'R') && !p.mv ? Object.assign({}, p, {mv:true}) : p);
  if (p.t === 'K' && Math.abs(r - ar) + Math.abs(c - ac) === 2 && (r === ar || c === ac)){
    const sr = Math.sign(r - ar), sc = Math.sign(c - ac); let rr = r + sr, cc = c + sc;
    while (fpOK(rr, cc) && !nb[rr*14 + cc]){ rr += sr; cc += sc; }
    const rk = fpOK(rr, cc) ? nb[rr*14 + cc] : null;
    if (rk && rk.t === 'R'){ nb[rr*14 + cc] = null; nb[(r - sr)*14 + c - sc] = Object.assign({}, rk, {mv:true}); }
  }
  return nb;
}
function fpAttacked(B, sq, me){
  const r = (sq / 14) | 0, c = sq % 14;
  for (let k = 0; k < 8; k++){
    const [a, b2] = FP_D8[k], diag = k > 3; let rr = r + a, cc = c + b2, n = 1;
    while (fpOK(rr, cc)){
      const q = B[rr*14 + cc];
      if (q){ if (!q.d && q.o !== me && (q.t === 'Q' || (diag ? q.t === 'B' : q.t === 'R') || (n === 1 && q.t === 'K'))) return true; break; }
      rr += a; cc += b2; n++;
    }
  }
  for (const [a, b2] of FP_N){ const rr = r + a, cc = c + b2; if (fpOK(rr, cc)){ const q = B[rr*14 + cc]; if (q && !q.d && q.o !== me && q.t === 'N') return true; } }
  for (let o2 = 0; o2 < 4; o2++){
    if (o2 === me) continue; const [f0, f1] = FPF[o2];
    for (const s of [1, -1]){ const rr = r - f0 - s*f1, cc = c - f1 - s*f0; if (fpOK(rr, cc)){ const q = B[rr*14 + cc]; if (q && q.t === 'P' && q.o === o2 && !q.d) return true; } }
  }
  return false;
}
function fpLegal(B, o){
  return fpPseudo(B, o).filter(mv => { const nb = fpApply(B, mv, o), k = fpKing(nb, o); return k >= 0 && !fpAttacked(nb, k, o); });
}
function fpAdvance(st){
  for (;;){
    let nx = (st.turn + 1) % 4; while (!st.alive[nx]) nx = (nx + 1) % 4;
    st.turn = nx;
    const ms = fpLegal(st.b, nx);
    if (ms.length){ st.moves = ms; break; }
    const k = fpKing(st.b, nx), mate = k >= 0 && fpAttacked(st.b, k, nx);
    st.alive[nx] = false; st.outs = st.outs.concat(nx); st.b = st.b.map(p => p && p.o === nx ? Object.assign({}, p, {d:true}) : p);
    if (mate) st.score[st.last] += 20;
    if (st.alive.filter(Boolean).length <= 1) break;
  }
  fpEnd(st);
}
function fpEnd(st){
  const live = st.alive.map((a, i) => a ? i : -1).filter(i => i >= 0);
  if (live.length <= 1){ st.over = true; st.msg = live.length ? `${FPN[live[0]]} wins with ${st.score[live[0]]} points.` : 'Draw.'; }
  else if (st.ply >= 600){
    st.over = true; const top = Math.max(...live.map(i => st.score[i])), w = live.filter(i => st.score[i] === top);
    st.msg = w.length === 1 ? `Move limit reached. ${FPN[w[0]]} wins on points (${top}).` : 'Move limit reached. Draw on points.';
  }
}
// final standings, one place per seat: leaving is worst, then the order players were knocked out, then points at the move limit
function fpPlaces(st){
  const key = [0, 1, 2, 3].map(i => st.left.includes(i) ? st.left.indexOf(i) : st.outs.includes(i) ? 10 + st.outs.indexOf(i) : 100 + (st.ply >= 600 ? st.score[i] : 0));
  return key.map(k => 1 + key.filter(x => x > k).length);
}
function fpPlay(mv, remote){
  const st = alt.st, o = st.turn; alt.hist.push(altSnap());
  const cap = st.b[mv[1]]; if (cap && !cap.d) st.score[o] += FPVAL[cap.t];
  const fn = i => 'abcdefghijklmn'[i % 14] + (14 - ((i / 14) | 0));
  alt.notes.push(fn(mv[0]) + (cap ? 'x' : '-') + fn(mv[1]));
  st.b = fpApply(st.b, mv, o); alt.last = [mv[0], mv[1]]; st.last = o; st.ply++;
  st.lastMv = (st.lastMv || [null, null, null, null]).slice(); st.lastMv[o] = [mv[0], mv[1]];
  fpAdvance(st); alt.moves.push(mv[0] + '-' + mv[1]);
  if (alt.net && alt.host && !remote) altSend({t:'amove', mv:[mv[0], mv[1]]});
  if (!alt.mute) try { const k = fpKing(st.b, st.turn); Snd.forMove((cap ? 'Nx' : 'N') + 'e4' + (st.over ? '#' : (k >= 0 && fpAttacked(st.b, k, st.turn) ? '+' : ''))); } catch (e) {}
  altAfter();
}
function fpAtk(B, sq, pred){
  const out = [], r = (sq / 14) | 0, c = sq % 14;
  for (let k = 0; k < 8; k++){
    const [a, b2] = FP_D8[k], diag = k > 3; let rr = r + a, cc = c + b2, n = 1;
    while (fpOK(rr, cc)){
      const q = B[rr*14 + cc];
      if (q){ if (!q.d && pred(q) && (q.t === 'Q' || (diag ? q.t === 'B' : q.t === 'R') || (n === 1 && q.t === 'K'))) out.push(q.t); break; }
      rr += a; cc += b2; n++;
    }
  }
  for (const [a, b2] of FP_N){ const rr = r + a, cc = c + b2; if (fpOK(rr, cc)){ const q = B[rr*14 + cc]; if (q && !q.d && q.t === 'N' && pred(q)) out.push('N'); } }
  for (let o2 = 0; o2 < 4; o2++){
    const [f0, f1] = FPF[o2];
    for (const s of [1, -1]){ const rr = r - f0 - s*f1, cc = c - f1 - s*f0; if (fpOK(rr, cc)){ const q = B[rr*14 + cc]; if (q && q.t === 'P' && q.o === o2 && !q.d && pred(q)) out.push('P'); } }
  }
  return out;
}
const fpV = t => t === 'K' ? 100 : FPVAL[t];
function fpBot(){
  const st = alt.st, o = st.turn, lv = +levelSel.value, noise = [14, 6, 2, 1, 0.3, 0, 0][lv] || 0, dw = [0.2, 0.6, 1, 1, 1, 1, 1][lv] ?? 1;
  const foes = q => !q.d && q.o !== o, mine = q => !q.d && q.o === o;
  const exch = (nb, i, x, byPred, ownPred) => {   // material the side owning x would lose if the other side captured on i
    const att = fpAtk(nb, i, byPred); if (!att.length) return 0;
    const mn = Math.min(...att.map(fpV)), def = fpAtk(nb, i, ownPred).length, v = fpV(x.t);
    return def ? (mn >= v ? 0 : v - mn) : v;
  };
  let best = st.moves[0], bs = -1e9;
  for (const mv of st.moves){
    const [a, z] = mv, p = st.b[a], q = st.b[z], nb = fpApply(st.b, mv, o);
    let s = 0;
    if (q && !q.d) s += fpV(q.t) * 10;
    if (nb[z].t !== p.t) s += 80;
    let worst = 0, sum = 0, thr = 0;
    for (let i = 0; i < 196; i++){
      const x = nb[i]; if (!x || x.d || x.t === 'K') continue;
      if (x.o === o){ const l = exch(nb, i, x, foes, mine); worst = Math.max(worst, l); sum += l; }
      else { const own = y => !y.d && y.o === x.o; thr = Math.max(thr, exch(nb, i, x, mine, own)); }
    }
    s -= dw * (worst * 9 + (sum - worst) * 2); s += thr * 2.5;
    const r = (z / 14) | 0, c = z % 14, home = p.t !== 'P' && ((o === 0 && (a / 14 | 0) === 13) || (o === 2 && (a / 14 | 0) === 0) || (o === 1 && a % 14 === 0) || (o === 3 && a % 14 === 13));
    s -= (Math.abs(r - 6.5) + Math.abs(c - 6.5)) * (p.t === 'K' ? -0.4 : 0.5);
    if (home && (p.t === 'N' || p.t === 'B')) s += 7;
    if (p.t === 'P') s += 1.5;
    if (p.t === 'K'){ const dr = Math.abs(((z / 14) | 0) - ((a / 14) | 0)), dc = Math.abs(z % 14 - a % 14); s += (dr + dc === 2 && (dr === 0 || dc === 0)) ? 9 : -7; }
    if (p.t === 'Q' && st.ply < 24) s -= 5;
    const lm = st.lastMv && st.lastMv[o]; if (lm && lm[0] === z && lm[1] === a) s -= 10;
    for (let e = 0; e < 4; e++){
      if (e === o || !st.alive[e]) continue;
      const k = fpKing(nb, e);
      if (k >= 0 && fpAttacked(nb, k, e)){ s += 6; if (!fpLegal(nb, e).length) s += 300; }
    }
    s += Math.random() * noise * 3;
    if (s > bs){ bs = s; best = mv; }
  }
  return best;
}
function fpSubmit(mv){
  if (alt.net && !alt.host){ altSend({t:'amove', mv:[mv[0], mv[1]]}); alt.sel = null; alt.waiting = true; fpRender(); return; }
  fpPlay(mv);
}
function fpClick(i){
  const st = alt.st; if (st.over || alt.busy || !altMine()) return;
  if (alt.sel !== null){ const mv = st.moves.find(m => m[0] === alt.sel && m[1] === i); if (mv) return fpSubmit(mv); }
  const p = st.b[i];
  alt.sel = p && !p.d && p.o === st.turn && st.moves.some(m => m[0] === i) && alt.sel !== i ? i : null;
  fpRender();
}
function fpRender(){
  const el = $('altBoard'); el.className = 'fp'; el.innerHTML = '';
  const st = alt.st, tg = new Set(), hot = new Set();
  if (alt.sel !== null) for (const mv of st.moves) if (mv[0] === alt.sel) tg.add(mv[1]);
  for (let e = 0; e < 4; e++) if (st.alive[e]){ const k = fpKing(st.b, e); if (k >= 0 && fpAttacked(st.b, k, e)) hot.add(k); }
  el.style.boxShadow = st.over ? '' : '0 0 0 4px ' + FPCOL[st.turn];
  const rot = (alt.cpu || alt.net) ? alt.human : 0;
  for (let vr = 0; vr < 14; vr++) for (let vc = 0; vc < 14; vc++){
    let r = vr, c = vc; for (let x = 0; x < rot; x++){ const nr = c; c = 13 - r; r = nr; }
    const d = document.createElement('div');
    if (!fpOK(r, c)){ el.appendChild(d); continue; }
    const i = r*14 + c, p = st.b[i];
    d.className = 'ac ' + ((r + c) % 2 ? 'dk' : 'lt') + (alt.last.includes(i) ? ' last' : '') + (alt.sel === i ? ' sel' : '') + (hot.has(i) ? ' chk' : '') + (tg.has(i) ? (p ? ' tgc' : ' tg') : '');
    d.dataset.i = i;
    if (p){ const s = document.createElement('span'); s.className = 'fpp'; s.textContent = GLYPH[p.t]; s.style.color = p.d ? '#7d838c' : FPCOL[p.o]; d.appendChild(s); }
    el.appendChild(d);
  }
  const info = $('altInfo'); info.textContent = '';
  FPN.forEach((n, k) => { const s = document.createElement('span'); s.textContent = n + ' ' + st.score[k] + (st.alive[k] ? '' : ' \u2715'); s.style.cssText = 'color:' + FPCOL[k] + ';margin:0 7px;font-weight:700;' + (k === st.turn && !st.over ? 'text-decoration:underline;' : '') + (st.alive[k] ? '' : 'opacity:.45;'); info.appendChild(s); });
}
