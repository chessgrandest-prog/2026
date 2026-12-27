// ----- checkers (English draughts: forced captures, multi-jumps, flying kings off) -----
const DR_ALL = [[-1,-1],[-1,1],[1,-1],[1,1]];
function drInit(){
  const b = Array(64).fill('');
  for (let i = 0; i < 64; i++){ const r = i >> 3, c = i & 7; if ((r + c) % 2 === 1){ if (r < 3) b[i] = 'b'; else if (r > 4) b[i] = 'w'; } }
  alt.human = human; alt.st = {b, turn:'w', quiet:0, over:false, msg:''};
  alt.st.moves = drMoves(b, 'w');
}
function drMoves(b, side){
  const jumps = [], steps = [], men = side === 'w' ? [[-1,-1],[-1,1]] : [[1,-1],[1,1]], crown = side === 'w' ? 0 : 7;
  for (let i = 0; i < 64; i++){
    const p = b[i]; if (!p || p.toLowerCase() !== side) continue;
    const king = p === p.toUpperCase();
    const dfs = (sq, path, caps, k) => {
      let any = false; const r = sq >> 3, c = sq & 7;
      for (const [dr, dc] of (k ? DR_ALL : men)){
        const lr = r + 2*dr, lc = c + 2*dc; if (lr < 0 || lr > 7 || lc < 0 || lc > 7) continue;
        const mid = (r + dr)*8 + c + dc, land = lr*8 + lc, q = b[mid];
        if (q && q.toLowerCase() !== side && !caps.includes(mid) && (!b[land] || land === i)){
          any = true;
          if (!k && lr === crown) jumps.push({path:[...path, land], caps:[...caps, mid]});
          else dfs(land, [...path, land], [...caps, mid], k);
        }
      }
      if (!any && path.length > 1) jumps.push({path, caps});
    };
    dfs(i, [i], [], king);
    for (const [dr, dc] of (king ? DR_ALL : men)){ const r = (i >> 3) + dr, c = (i & 7) + dc; if (r >= 0 && r < 8 && c >= 0 && c < 8 && !b[r*8 + c]) steps.push({path:[i, r*8 + c], caps:[]}); }
  }
  return jumps.length ? jumps : steps;
}
function drApply(b, m){
  const nb = b.slice(), from = m.path[0], to = m.path[m.path.length - 1]; let p = nb[from];
  nb[from] = ''; for (const c of m.caps) nb[c] = '';
  if (p === p.toLowerCase() && (to >> 3) === (p === 'w' ? 0 : 7)) p = p.toUpperCase();
  nb[to] = p; return nb;
}
function drEval(b, side){
  let s = 0;
  for (let i = 0; i < 64; i++){
    const p = b[i]; if (!p) continue;
    const k = p === p.toUpperCase(), w = p.toLowerCase() === 'w', r = i >> 3, c = i & 7;
    let v = k ? 170 : 100 + (w ? 7 - r : r) * 4;
    if (!k && (w ? r === 7 : r === 0)) v += 8;
    if (k) v += 6 - Math.abs(r - 3.5) - Math.abs(c - 3.5);
    s += w ? v : -v;
  }
  return side === 'w' ? s : -s;
}
function drSearch(b, side, d, a, bt, ply){
  if (performance.now() > alt.dl) throw 0;
  const ms = drMoves(b, side);
  if (!ms.length) return -1e5 + ply;
  if (d <= 0) return drEval(b, side);
  let best = -1e9;
  for (const m of ms){ const v = -drSearch(drApply(b, m), side === 'w' ? 'b' : 'w', d - 1, -bt, -a, ply + 1); if (v > best) best = v; if (v > a) a = v; if (a >= bt) break; }
  return best;
}
function drBot(){
  const st = alt.st, ms = st.moves, lv = +levelSel.value, md = [2,3,4,5,6,6,6][lv] || 4, noise = [60,20,0,0,0,0,0][lv] || 0;
  if (ms.length === 1) return ms[0];
  let best = ms[Math.floor(Math.random() * ms.length)]; alt.dl = performance.now() + 1200;
  for (let d = 1; d <= md; d++){
    try {
      let bs = -1e9, bm = null;
      for (const m of ms){ const v = -drSearch(drApply(st.b, m), st.turn === 'w' ? 'b' : 'w', d - 1, -1e9, 1e9, 1) + (d === md ? Math.random() * noise : 0); if (v > bs){ bs = v; bm = m; } }
      best = bm; if (bs > 9e4) break;
    } catch (e) { break; }
  }
  return best;
}
function drPlay(m, remote){
  const st = alt.st; alt.hist.push(altSnap());
  alt.moves.push(m.path.join('-'));
  const from = m.path[0], p = st.b[from];
  st.quiet = (m.caps.length || p === p.toLowerCase()) ? 0 : st.quiet + 1;
  alt.notes.push(m.path.map(sqName).join(m.caps.length ? 'x' : '-'));
  if (!alt.quiet && !alt.mute) try { Snd.forMove(m.caps.length ? 'Nxe4' : 'Ne4'); } catch (e) {}
  st.b = drApply(st.b, m); st.turn = st.turn === 'w' ? 'b' : 'w'; st.moves = drMoves(st.b, st.turn);
  alt.last = [from, m.path[m.path.length - 1]];
  const loser = st.turn === 'w' ? 'White' : 'Black', winner = st.turn === 'w' ? 'Black' : 'White';
  if (!st.moves.length){ st.over = true; st.msg = `${winner} wins. ${loser} has no moves left.`; }
  else if (st.quiet >= 80){ st.over = true; st.msg = 'Draw. No captures or crownings for 40 moves each.'; }
  if (alt.net && !remote) altSend({t:'amove', mv:{path:m.path}});
  altAfter();
}
function drClick(i){
  const st = alt.st; if (st.over || alt.busy || !altMine()) return;
  const n = alt.path.length, cands = st.moves.filter(m => alt.path.every((q, k) => m.path[k] === q));
  if (n){
    const nx = cands.filter(m => m.path[n] === i);
    if (nx.length){
      alt.path.push(i);
      const done = nx.find(m => m.path.length === alt.path.length);
      if (done) return drPlay(done);
      return altAfterSoft();
    }
    if (n > 1) return;   // mid-jump: the capture has to be finished
  }
  alt.path = st.b[i] && st.b[i].toLowerCase() === st.turn && st.moves.some(m => m.path[0] === i) && !(n === 1 && alt.path[0] === i) ? [i] : [];
  altAfterSoft();
}
function altAfterSoft(){ altStatus(); altRender(); }
function drRender(){
  const el = $('altBoard'); el.className = 'ck'; el.innerHTML = ''; el.style.boxShadow = '';   // 4-player colours the edge
  const st = alt.st, flip = (alt.cpu || alt.net) && alt.human === 'b', n = alt.path.length, tg = new Set();
  if (n) for (const m of st.moves) if (alt.path.every((q, k) => m.path[k] === q) && m.path[n] !== undefined) tg.add(m.path[n]);
  let w = 0, b = 0;
  for (let vr = 0; vr < 8; vr++) for (let vc = 0; vc < 8; vc++){
    const r = flip ? 7 - vr : vr, c = flip ? 7 - vc : vc, i = r*8 + c, p = st.b[i], d = document.createElement('div');
    d.className = 'ac ' + ((r + c) % 2 ? 'dk' : 'lt') + (alt.last.includes(i) ? ' last' : '') + (alt.path.includes(i) ? ' sel' : '') + (tg.has(i) ? ' tg' : '');
    d.dataset.i = i;
    if (p){
      const s = document.createElement('span'); s.className = 'cp ' + p.toLowerCase(); if (p === p.toUpperCase()) s.textContent = '\u265B';
      d.appendChild(s); if (p.toLowerCase() === 'w') w++; else b++;
    }
    el.appendChild(d);
  }
  $('altInfo').textContent = `White ${w} \u00b7 Black ${b}`;
}

