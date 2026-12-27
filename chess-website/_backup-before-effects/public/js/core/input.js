// ----- input: click to move, drag, premoves and right-click marks -----
const marksEl = $('marks');
let marks = {arrows:[], squares:new Map()}, markStart = null;

function sqCenter(i){
  let c = i & 7, r = i >> 3;
  if (flipped){ c = 7 - c; r = 7 - r; }
  return [(c + .5) * 12.5, (r + .5) * 12.5];
}
function drawArrowsTo(svg, list, keep){
  if (!keep) while (svg.firstChild) svg.removeChild(svg.firstChild);
  const NS = 'http://www.w3.org/2000/svg';
  for (const a of list){
    const [x1, y1] = sqCenter(a.from), [x2, y2] = sqCenter(a.to);
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    const tx = x2 - ux * 4.2, ty = y2 - uy * 4.2;
    const g = document.createElementNS(NS, 'g');
    const ln = document.createElementNS(NS, 'line');
    ln.setAttribute('x1', x1 + ux * 2.2); ln.setAttribute('y1', y1 + uy * 2.2);
    ln.setAttribute('x2', tx); ln.setAttribute('y2', ty);
    ln.setAttribute('stroke-width', '1.7'); ln.setAttribute('stroke-linecap', 'round');
    const hd = document.createElementNS(NS, 'polygon');
    hd.setAttribute('points', `${x2 - ux * .6},${y2 - uy * .6} ${tx - uy * 2.3},${ty + ux * 2.3} ${tx + uy * 2.3},${ty - ux * 2.3}`);
    if (a.color){
      g.setAttribute('opacity', '.8');
      ln.setAttribute('stroke', a.color); hd.setAttribute('fill', a.color);
    } else {
      g.setAttribute('class', 'arw arw' + Math.min(a.cls, 2));
      g.setAttribute('opacity', a.cls === 0 ? '.85' : '.55');
    }
    g.append(ln, hd);
    svg.appendChild(g);
  }
}
function drawMarks(){
  while (marksEl.firstChild) marksEl.removeChild(marksEl.firstChild);
  const NS = 'http://www.w3.org/2000/svg';
  for (const [sq, color] of marks.squares){
    const [x, y] = sqCenter(sq);
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 5.4);
    c.setAttribute('fill', 'none'); c.setAttribute('stroke', color); c.setAttribute('stroke-width', '1'); c.setAttribute('opacity', '.85');
    marksEl.appendChild(c);
  }
  drawArrowsTo(marksEl, marks.arrows, true);
}
function clearMarks(){
  if (marks.arrows.length || marks.squares.size){ marks = {arrows:[], squares:new Map()}; drawMarks(); }
}
function sqAt(e){
  let t = null;
  try { t = document.elementFromPoint ? document.elementFromPoint(e.clientX, e.clientY) : null; } catch (err) {}
  t = t || e.target;
  const q = t && t.closest ? t.closest('.sq') : null;
  return q && boardEl.contains(q) ? +q.dataset.i : null;
}
const markColor = e => e.shiftKey ? '#d9534f' : (e.ctrlKey || e.metaKey) ? '#4a90d9' : e.altKey ? '#e3a83b' : '#3ba55d';
function markDown(e){
  if (!S.marks) return;
  const i = sqAt(e);
  if (i === null) return;
  e.preventDefault();
  markStart = {i, color:markColor(e)};
  if (premoves.length){ premoves = []; sel = null; render(); }
}
function markUp(e){
  if (!markStart) return;
  const st = markStart; markStart = null;
  const i = sqAt(e);
  if (i === null) return;
  if (i === st.i){
    if (marks.squares.get(i) === st.color) marks.squares.delete(i); else marks.squares.set(i, st.color);
  } else {
    const k = marks.arrows.findIndex(a => a.from === st.i && a.to === i);
    if (k >= 0){
      const same = marks.arrows[k].color === st.color;
      marks.arrows.splice(k, 1);
      if (!same) marks.arrows.push({from:st.i, to:i, color:st.color});
    } else marks.arrows.push({from:st.i, to:i, color:st.color});
  }
  drawMarks();
}

// premoves: queue several moves while it is not your turn (computer and online games)
let premoveRun = false;
function virtualBoard(){
  const b = cur.b.slice();
  for (const pm of premoves){
    const p = b[pm.from];
    if (!p) continue;
    const dest = pm.promo ? (human === 'w' ? pm.promo.toUpperCase() : pm.promo) : p;
    if (p.toUpperCase() === 'K' && Math.abs(pm.to - pm.from) === 2){
      const k = pm.to > pm.from, rf = k ? pm.to + 1 : pm.to - 2, rt = k ? pm.to - 1 : pm.to + 1;
      b[rt] = b[rf]; b[rf] = '';
    }
    const side = (pm.from >> 3) * 8 + (pm.to & 7);
    if (p.toUpperCase() === 'P' && (pm.from & 7) !== (pm.to & 7) && !b[pm.to] && b[side] && b[side].toUpperCase() === 'P' && colorOf(b[side]) !== human) b[side] = '';
    b[pm.to] = dest; b[pm.from] = '';
  }
  return b;
}
function premoveOK(){
  return VAR === 'std' && S.premove && !over && !result && (mode === 'cpu' || (mode === 'net' && netReady) || mode === 'li') && cur.turn !== human;
}
// A premove only has to be possible by the way the piece moves. It may land on a square that holds one of
// your own pieces (about to be captured, so you can recapture) or on an empty square a pawn could capture on.
// Whether it is really legal is checked when it is played.
function premoveTargets(from){
  const vb = premoves.length ? virtualBoard() : cur.b;
  const p = vb[from];
  if (!p || colorOf(p) !== human) return [];
  const t = p.toUpperCase(), r = from >> 3, c = from & 7, out = [];
  const add = (rr, cc, promo) => { if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) out.push({from, to:rr * 8 + cc, promo:promo || ''}); };
  const slide = dirs => { for (const [dr, dc] of dirs) for (let k = 1; k < 8; k++) add(r + dr * k, c + dc * k); };
  const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]], BISH = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  if (t === 'N'){ for (const [dr, dc] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) add(r + dr, c + dc); }
  else if (t === 'K'){
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) add(r + dr, c + dc);
    if (from === (human === 'w' ? 60 : 4)){
      const [ks, qs] = human === 'w' ? [1, 2] : [4, 8];
      if (cur.c & ks) add(r, c + 2);
      if (cur.c & qs) add(r, c - 2);
    }
  }
  else if (t === 'R') slide(ROOK);
  else if (t === 'B') slide(BISH);
  else if (t === 'Q') slide(ROOK.concat(BISH));
  else {
    const dir = human === 'w' ? -1 : 1, start = human === 'w' ? 6 : 1, last = human === 'w' ? 0 : 7;
    const pr = r + dir === last ? 'q' : '';
    if (r + dir >= 0 && r + dir < 8 && !vb[(r + dir) * 8 + c]){
      add(r + dir, c, pr);
      if (r === start && !vb[(r + 2 * dir) * 8 + c]) add(r + 2 * dir, c);
    }
    add(r + dir, c - 1, pr); add(r + dir, c + 1, pr);
  }
  return out;
}
function setPremove(from, to){
  const m = premoveTargets(from).find(x => x.to === to);
  if (!m || premoves.length >= 8) return;
  premoves.push({from, to, promo: m.promo ? 'q' : ''});
  sel = null; render();
}
function premoveDown(e, i){
  if (!premoveOK()) return;
  e.preventDefault();
  if (sel !== null && pmSel() && S.input !== 'drag' && premoveTargets(sel).some(m => m.to === i)){ setPremove(sel, i); return; }
  const vb = premoves.length ? virtualBoard() : cur.b, p = vb[i];
  if (p && colorOf(p) === human){
    const was = sel === i;
    sel = i; render();
    if (S.input === 'click'){ if (was){ sel = null; render(); } return; }
    startDrag(e, i, was, true);
  } else {
    if (sel === null) premoves = [];
    sel = null; render();
  }
}
function tryPremove(){
  if (!premoves.length || over || !humanTurn()) return;
  const pm = premoves.shift();
  const m = legalMoves.find(x => x.from === pm.from && x.to === pm.to && (x.promo || '') === pm.promo);
  if (m){ premoveRun = true; try { doMove(m); } finally { premoveRun = false; } }
  else { premoves = []; render(); }
}

boardEl.addEventListener('contextmenu', e => e.preventDefault());
boardEl.addEventListener('pointerdown', e => {
  if (mode === 'edit') return edDown(e);
  if (mode === 'train' && trainPointer(e)) return;
  if (e.button === 2){ if (drag){ endDrag(e, true); return; } return markDown(e); }
  if (e.button > 0) return;
  if (markStart){ markStart = null; return; }   // already drawing an arrow with the right button
  noAnim = false; dropAt = null;
  clearMarks();
  closeDrawer();
  const sqEl = e.target.closest('.sq');
  if (!sqEl) return;
  const i = +sqEl.dataset.i;
  if (busy || over || !humanTurn()) return premoveDown(e, i);
  e.preventDefault();
  premoves = [];
  if (sel !== null && (S.input !== 'drag' || sel >= 64)){
    const ms = legalMoves.filter(m => m.from === sel && m.to === i);
    if (ms.length){ if (S.fxDrop && sel < 64) fxRelease(sel, i, ms[0]); return attempt(ms); }
  }
  const p = cur.b[i];
  if (p && colorOf(p) === cur.turn){
    const was = sel === i;
    sel = i; render();
    if (S.input === 'click'){ if (was){ sel = null; render(); } return; }
    startDrag(e, i, was, false);
  } else { sel = null; render(); }
});
function startDrag(e, i, was, pre){
  const el = boardEl.querySelector(`.sq[data-i="${i}"]`);
  const pc = el && el.querySelector('.pc');
  if (!pc) return;
  const size = boardEl.getBoundingClientRect().width / 8;
  const g = document.createElement('div');
  g.className = 'ghost'; g.style.width = g.style.height = size + 'px';
  const clone = pc.cloneNode(true);
  clone.style.fontSize = (size * .8) + 'px';
  g.appendChild(clone);
  document.body.appendChild(g);
  drag = {from:i, ghost:g, moved:false, x:e.clientX, y:e.clientY, was, el, pre, hov:null};
  moveGhost(e);
}
function moveGhost(e){ drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px'; }
function fxHoverSet(i){
  if (!drag || drag.hov === i) return;
  const old = boardEl.querySelector('.sq.fxHover'); if (old) old.classList.remove('fxHover', 'ok');
  drag.hov = i;
  if (i == null) return;
  const el = boardEl.querySelector('.sq[data-i="' + i + '"]');
  if (!el) return;
  el.classList.add('fxHover');
  if (legalMoves.some(m => m.from === drag.from && m.to === i) || (drag.pre && premoveTargets(drag.from).some(m => m.to === i))) el.classList.add('ok');
}
const fxReduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
function fxCtr(i){
  const r = boardEl.getBoundingClientRect(), sz = r.width / 8, rr = i >> 3, cc = i & 7, vr = flipped ? 7 - rr : rr, vc = flipped ? 7 - cc : cc;
  return {x:r.left + (vc + .5) * sz, y:r.top + (vr + .5) * sz, sz, r, vr, vc};
}
function fxSpawn(cls, col, st, ms){
  const d = document.createElement('div'); d.className = cls; d.style.setProperty('--fxc', col); Object.assign(d.style, st);
  document.body.appendChild(d); setTimeout(() => d.remove(), ms || 900); return d;
}
function fxRingAt(i, col, k){
  const c = fxCtr(i), w = c.sz * .6 * (k || 1) + 'px';
  fxSpawn('fxRing', col, {left:c.x + 'px', top:c.y + 'px', width:w, height:w}, 900);
}
function fxBurstAt(i, col, n){
  const c = fxCtr(i);
  for (let k = 0; k < n; k++){
    const a = (k / n) * Math.PI * 2 + Math.random() * .5, dist = c.sz * (.5 + Math.random() * .7), ps = c.sz * (.07 + Math.random() * .08);
    fxSpawn('fxPart', col, {left:c.x + 'px', top:c.y + 'px', '--ps':ps + 'px', '--dx':Math.cos(a) * dist + 'px', '--dy':Math.sin(a) * dist + 'px', '--rot':(Math.random() * 360 - 180) + 'deg'}, 800);
  }
  fxRingAt(i, col, .9);
}
function fxMateFx(king){
  const mode = S.fxMate;
  if (mode === 'shake'){
    boardEl.animate([{transform:'translate(0,0)'}, {transform:'translate(-5px,2px)'}, {transform:'translate(4px,-3px)'}, {transform:'translate(-3px,2px)'}, {transform:'translate(2px,-1px)'}, {transform:'translate(0,0)'}], {duration:450, easing:'ease-out'});
  } else if (mode === 'zoom'){
    const c = fxCtr(king);
    boardEl.style.transformOrigin = ((c.vc + .5) / 8 * 100) + '% ' + ((c.vr + .5) / 8 * 100) + '%';
    const an = boardEl.animate([{transform:'scale(1)'}, {transform:'scale(1.1)', offset:.3}, {transform:'scale(1.1)', offset:.75}, {transform:'scale(1)'}], {duration:2000, easing:'ease-in-out'});
    an.onfinish = an.oncancel = () => { boardEl.style.transformOrigin = ''; };
    fxRingAt(king, look('fxKing'), 3);
  } else if (mode === 'shatter'){
    const c = fxCtr(king);
    boardEl.querySelectorAll('.sq').forEach(el => {
      const i = +el.dataset.i, ci = fxCtr(i), dx = ci.x - c.x, dy = ci.y - c.y, dist = Math.hypot(dx, dy) / c.sz || 0, u = dist ? [dx / (dist * c.sz), dy / (dist * c.sz)] : [0, 0], off = 14 / (1 + dist * .35), rot = (Math.random() * 8 - 4);
      el.animate([{transform:'translate(0,0) rotate(0)'}, {transform:'translate(' + u[0] * off + 'px,' + u[1] * off + 'px) rotate(' + rot + 'deg)', offset:.3}, {transform:'translate(0,0) rotate(0)'}], {duration:1000, delay:dist * 45, easing:'ease-out'});
    });
    const sz = c.r.width, svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 ' + sz + ' ' + sz);
    Object.assign(svg.style, {position:'fixed', left:c.r.left + 'px', top:c.r.top + 'px', width:sz + 'px', height:sz + 'px', zIndex:69, pointerEvents:'none', overflow:'hidden', filter:'drop-shadow(0 0 4px ' + look('fxKing') + ')'});
    const cx = c.x - c.r.left, cy = c.y - c.r.top;
    for (let k = 0; k < 10; k++){
      let a = (k / 10) * Math.PI * 2 + Math.random() * .4, x = cx, y = cy, d = 'M' + x + ' ' + y;
      const segs = 6 + Math.floor(Math.random() * 3), step = sz * .1;
      for (let j = 0; j < segs; j++){ a += (Math.random() - .5) * .7; x += Math.cos(a) * step; y += Math.sin(a) * step; d += 'L' + x.toFixed(1) + ' ' + y.toFixed(1); }
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d); path.setAttribute('fill', 'none'); path.setAttribute('stroke', '#fff'); path.setAttribute('stroke-width', Math.max(2, sz * .006)); path.setAttribute('stroke-linecap', 'round');
      svg.appendChild(path);
      const L = path.getTotalLength();
      path.style.strokeDasharray = L;
      path.animate([{strokeDashoffset:L}, {strokeDashoffset:0}], {duration:420, easing:'ease-out', fill:'forwards'});
    }
    document.body.appendChild(svg);
    svg.animate([{opacity:1}, {opacity:1, offset:.6}, {opacity:0}], {duration:1700, fill:'forwards'});
    setTimeout(() => svg.remove(), 1800);
    fxBurstAt(king, look('fxKing'), 14);
  }
}
function fxAfterMove(m){
  if (fxReduced()) return;
  const san = (log[log.length - 1] && log[log.length - 1].san) || '', mate = /#/.test(san), chk = /\+/.test(san);
  const king = (mate || chk) ? cur.b.findIndex(p => p && p.toUpperCase() === 'K' && colorOf(p) === cur.turn) : -1;
  const capSq = (m.cap || m.ep) ? (m.ep ? ((m.from & ~7) | (m.to & 7)) : m.to) : -1;
  setTimeout(() => {
    try {
      if (S.fxBurst && capSq >= 0) fxBurstAt(capSq, look('fxBurstCol'), 11);
      if (king >= 0 && S.fxCheckFx){
        const el = boardEl.querySelector('.sq[data-i="' + king + '"] .pc');
        if (el){ el.classList.add('kshake'); setTimeout(() => el.classList.remove('kshake'), 650); }
        fxRingAt(king, look('fxKing'), 1.4);
      }
      if (mate && S.fxMate !== 'off' && king >= 0) fxMateFx(king);
    } catch (e) {}
  }, S.anim === 'off' ? 0 : 160);
}
function fxRelease(from, to, m){
  try {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = boardEl.getBoundingClientRect(), sz = r.width / 8;
    const ctr = i => { const rr = i >> 3, cc = i & 7, vr = flipped ? 7 - rr : rr, vc = flipped ? 7 - cc : cc; return [r.left + (vc + .5) * sz, r.top + (vr + .5) * sz]; };
    const [x1, y1] = ctr(from), [x2, y2] = ctr(to);
    const col = (m && (m.cap || m.ep)) ? look('fxDropCap') : look('fxDropCol');
    const made = [];
    const add = (cls, st) => { const d = document.createElement('div'); d.className = cls; d.style.setProperty('--fxc', col); Object.assign(d.style, st); document.body.appendChild(d); made.push(d); };
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len > 4) add('fxDash', {left:x1 + 'px', top:y1 + 'px', width:len + 'px', transform:'rotate(' + Math.atan2(y2 - y1, x2 - x1) + 'rad)'});
    add('fxRing', {left:x2 + 'px', top:y2 + 'px', width:sz * .6 + 'px', height:sz * .6 + 'px'});
    add('fxRing', {left:x2 + 'px', top:y2 + 'px', width:sz * .6 + 'px', height:sz * .6 + 'px', animationDelay:'.09s'});
    setTimeout(() => made.forEach(d => d.remove()), 900);
  } catch (err) {}
}
window.addEventListener('pointermove', e => {
  if (!drag) return;
  if (e.buttons & 2){ markStart = null; endDrag(e, true); return; }   // the right button was pressed while holding a piece: cancel the drag
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5){
    drag.moved = true; drag.el.classList.add('dragging');
  }
  moveGhost(e);
  if (drag.moved){
    if (S.fxAura) drag.ghost.classList.add('aura');
    if (S.fxHover) fxHoverSet(sqAt(e));
  }
});
function endDrag(e, cancel){
  if (!drag) return;
  const d = drag; drag = null; d.ghost.remove();
  { const hv = boardEl.querySelector('.sq.fxHover'); if (hv) hv.classList.remove('fxHover', 'ok'); }
  if (d.moved && !cancel){
    const to = sqAt(e);
    if (to !== null){
      if (d.pre && (busy || over || !humanTurn())){   // still your opponent's turn: queue it as a premove
        if (premoveTargets(d.from).some(m => m.to === to)) return setPremove(d.from, to);
      } else {   // your own turn, or your opponent moved while you were holding the piece: it is a normal move now
        const ms = legalMoves.filter(m => m.from === d.from && m.to === to);
        if (ms.length){ premoves = []; dropAt = {x:e.clientX, y:e.clientY}; if (S.fxDrop) fxRelease(d.from, to, ms[0]); return attempt(ms); }
      }
    }
  } else if (!d.moved && d.was) sel = null;
  render();
}
window.addEventListener('pointerup', e => {
  if (drag){ markStart = null; endDrag(e, e.button !== 0); return; }   // whichever button is released last ends the drag
  if (markStart) markUp(e);
});
window.addEventListener('blur', () => { markStart = null; endDrag(null, true); if (typeof edRelease === 'function' && mode === 'edit') edRelease(null, true); });
window.addEventListener('pointercancel', e => { markStart = null; endDrag(e, true); });

