// ----- clocks -----
let tc = {min:0, inc:0}, ck = null;
const clockTop = $('clockTop'), clockBot = $('clockBot');
const tcSel = $('tc'), tcMin = $('tcMin'), tcInc = $('tcInc'), tcCustom = $('tcCustom');

function readTC(){
  if (tcSel.value === 'custom'){
    const m = Math.min(180, Math.max(0, parseFloat(tcMin.value) || 0));
    const i = Math.min(60, Math.max(0, Math.round(parseFloat(tcInc.value) || 0)));
    return m < 0.1 ? {min:0, inc:0} : {min:m, inc:i};
  }
  const [m, i] = tcSel.value.split('|').map(Number);
  return {min:m, inc:i};
}
function setTCUI(t){
  const v = t.min + '|' + t.inc;
  if ([...tcSel.options].some(o => o.value === v)){ tcSel.value = v; tcCustom.hidden = true; }
  else { tcSel.value = 'custom'; tcMin.value = t.min; tcInc.value = t.inc; tcCustom.hidden = false; }
}
function lockTC(on){ tcSel.disabled = tcMin.disabled = tcInc.disabled = on; }

const PVAL = {p:1, n:3, b:3, r:5, q:9};
function materialInfo(){
  const base = (mode === 'ana' && AN) ? AN.root.st : (customBase || initial());
  const count = (b, col) => {
    const o = {p:0, n:0, b:0, r:0, q:0};
    for (const ch of b) if (ch && colorOf(ch) === col && ch.toLowerCase() !== 'k') o[ch.toLowerCase()]++;
    return o;
  };
  const res = {};
  for (const col of ['w', 'b']){
    const b0 = count(base.b, col), c1 = count(cur.b, col);
    let promos = 0;
    for (const t of 'nbrq') promos += Math.max(0, c1[t] - b0[t]);
    const lost = [];
    for (const t of 'qrbnp'){
      let n = Math.max(0, b0[t] - c1[t]);
      if (t === 'p') n = Math.max(0, b0.p - c1.p - promos);
      for (let i = 0; i < n; i++) lost.push(t);
    }
    res[col] = {lost, mat: Object.keys(c1).reduce((a, t) => a + c1[t] * PVAL[t], 0)};
  }
  return res;
}
function capsFor(el, c, info){
  const opp = c === 'w' ? 'b' : 'w';
  const lost = info[opp].lost, adv = info[c].mat - info[opp].mat;
  const cap = el.querySelector('.cap');
  const sig = c + '|' + piecesNow() + '|' + lost.join('') + '|' + adv;
  if (cap.dataset.sig === sig) return;
  cap.dataset.sig = sig;
  cap.innerHTML = '';
  const groups = {};
  for (const t of lost) (groups[t] = groups[t] || []).push(t);
  for (const t of 'qrbnp') if (groups[t]){
    const g = document.createElement('span'); g.className = 'grp';
    for (const x of groups[t]){ const pe = pieceEl(opp === 'w' ? x.toUpperCase() : x); pe.classList.add(opp === 'b' ? 'bk' : 'wk'); g.appendChild(pe); }
    cap.appendChild(g);
  }
  if (adv > 0){ const a = document.createElement('span'); a.className = 'adv'; a.textContent = '+' + adv; cap.appendChild(a); }
}
function ckInit(){
  if (mode === 'puz' || !tc.min){ ck = null; return; }
  const ms = tc.min * 60000;
  ck = {w:ms, b:ms, inc:tc.inc * 1000, side:null, t:0, grace:0};
}
function ckRemain(c){
  if (!ck) return Infinity;
  let v = ck[c];
  if (ck.side === c) v -= performance.now() - ck.t;
  return Math.max(0, v);
}
function ckStop(){
  if (ck && ck.side){ ck[ck.side] = ckRemain(ck.side); ck.side = null; }
}
function ckMoved(mover, remote, remoteMs){
  if (!ck) return;
  const now = performance.now();
  const before = ck[mover];
  if (ck.side === mover) ck[mover] = Math.max(0, before - (now - ck.t)) + (VAR === 'dice' && cur.turn === mover ? 0 : ck.inc);
  if (remote && Number.isFinite(remoteMs)) ck[mover] = Math.max(0, Math.min(remoteMs, before + ck.inc));
  ck.side = legalMoves.length ? cur.turn : null;
  ck.t = now; ck.grace = 0;
}
function hasMatingMaterial(c){
  const ps = [];
  cur.b.forEach(p => { if (p && colorOf(p) === c && p.toUpperCase() !== 'K') ps.push(p.toUpperCase()); });
  if (!ps.length) return false;
  if (ps.length === 1 && (ps[0] === 'N' || ps[0] === 'B')) return false;
  return true;
}
function flagFall(side){
  if (over || result) return;
  gen++; busy = false;
  if (ck){ ck[side] = 0; ck.side = null; }
  const opp = side === 'w' ? 'b' : 'w';
  result = (VAR !== 'std' && VAR !== 'c960') || hasMatingMaterial(opp)
    ? `${colorName(side)} ran out of time. ${colorName(opp)} wins.`
    : `${colorName(side)} ran out of time, but ${colorName(opp)} cannot checkmate. Draw.`;
  sel = null;
  update();
}
function fmtClock(ms){
  ms = Math.max(0, ms);
  if (ms < 10000) return '0:0' + (Math.floor(ms / 100) / 10).toFixed(1);
  const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
}
const cpuName = () => { const b = window.blBots?.now(); if (b) return b.name; const c = VAR === 'std' && window.Copycat && Copycat.active(); return c && c.name ? c.name + ' bot' : 'Computer'; };   // a copied player goes by their name
function nameOf(c){
  if (mode === 'ana' && AN){
    let t = AN.meta[c === 'w' ? 'white' : 'black'] || colorName(c);
    if (AN.review && isFinite(AN.review.acc[c])) t += ' (' + Math.round(AN.review.acc[c]) + '%)';
    return t;
  }
  if (replaying && replaying.seq === gameSeq) { const n = replaying.names[c === 'w' ? 0 : 1]; return n === colorName(c) ? n : n + ` (${colorName(c)})`; }
  if (mode === 'cpu') return (c === human ? 'You' : cpuName()) + ` (${colorName(c)})`;
  if (mode === 'net'){
    const mine = c === human;
    const nm = mine ? (acctName() || 'You') : (cleanName(net && net.oppName) || 'Opponent');
    const rt = net && net.rt && net.rt[mine ? 'me' : 'opp'], key = VAR !== 'std' ? 'v_' + VAR : classOfTC(tc), r = rt ? (rt[key] ? rt[key].r : 1200) : null;
    return nm + (r != null ? ' \u00B7 ' + r : '') + ` (${colorName(c)})`;
  }
  if (mode === 'li') return window.blLichess.nameOf(c) + ` (${colorName(c)})`;
  return colorName(c);
}
function renderClocks(){
  if (!cur) return;
  const topC = flipped ? 'w' : 'b', botC = flipped ? 'b' : 'w';
  const info = (mode !== 'puz' && mode !== 'edit') ? materialInfo() : null;
  for (const [el, c] of [[clockTop, topC], [clockBot, botC]]){
    const nm = el.querySelector('.nm'), tm = el.querySelector('.tm');
    el.dataset.c = c;
    const name = nameOf(c);
    if (nm.textContent !== name) nm.textContent = name;
    const t = ck ? fmtClock(ckRemain(c)) : mode === 'ana' ? (window.blWatchClock && window.blWatchClock(c)) || blReview.clockAt(c) : '';   // the clocks of a game you are watching, or of the game you go through
    if (tm.textContent !== t) tm.textContent = t;
    if (mode !== 'puz' && mode !== 'edit') capsFor(el, c, info);
    el.classList.toggle('turn', !over && mode !== 'puz' && cur.turn === c);
    el.classList.toggle('run', !!ck && ck.side === c);
    el.classList.toggle('low', !!ck && ckRemain(c) < 10000);
  }
}
function ckTick(){
  if (ck && ck.side && !over && mode !== 'li'){   // on Lichess, their clock counts
    const side = ck.side;
    if (ckRemain(side) <= 0){
      if (mode === 'net'){
        if (side === human){
          if (net && net.conn && net.conn.open) net.conn.send({t:'flag'});
          flagFall(side);
        } else if (!ck.grace) ck.grace = performance.now();
        else if (performance.now() - ck.grace > 3000) flagFall(side);
      } else flagFall(side);
    }
  }
  renderClocks();
}
setInterval(ckTick, 100);

