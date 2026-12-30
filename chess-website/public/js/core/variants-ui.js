const VAR_HELP = {std:'', c960:'Shuffled back rank. Castle with the king and either rook.', koth:'Walk your king onto one of the four middle squares to win.', three:'Give check three times to win.', anti:'Captures are forced. Lose all your pieces, or get stuck, to win.', atomic:'Captures explode: the capturing piece and every non-pawn piece next to it disappear. Blow up the enemy king to win.', horde:'White has a horde of pawns. Black wins by capturing them all; White wins by checkmate.', race:'Checks are not allowed. The first king to reach the eighth rank wins.', crazy:'Captured pieces go to your pocket. Drop one on any empty square instead of moving.', fog:'You only see the squares your pieces can reach. Capture the king to win.', dice:'Roll three dice each turn and play those pieces in any order. A roll with no possible move is skipped. Capture the king to win.', checkers:'English draughts. Captures are forced and kings move both ways.', fourp:'Four players on a 14x14 board. Checkmate or stalemate eliminates a player. Last one standing wins.'};
(function(){
  const sel = document.getElementById('variant'), help = document.getElementById('varHelp');
  const show = () => { if (help) help.textContent = VAR_HELP[sel.value] || ''; };
  try { const v = localStorage.getItem('chessfile.variant'); if (v && sel.querySelector('option[value="' + v + '"]')) sel.value = v; } catch (e) {}
  let last = sel.value; show();
  sel.addEventListener('change', () => {
    show(); try { localStorage.setItem('chessfile.variant', sel.value); } catch (e) {}
    if (mode === 'cpu' || mode === 'two') guard(() => { pendingStart = customStart; newGame(); last = sel.value; }, () => { sel.value = last; show(); try { localStorage.setItem('chessfile.variant', last); } catch (e) {} syncModeUI(); });
    else last = sel.value;
  });
})();
function vSetFromUI(force){
  if (vForce){ VAR = vForce.v; VSEED = vForce.sd; V960 = vForce.r || ''; vForce = null; return; }
  VAR = force || $('variant').value; if (!VARS[VAR]) VAR = 'std'; VSEED = 1 + Math.floor(Math.random() * 1e6); V960 = '';
}
function vPack(){ return {v:VAR, sd:VSEED, r:V960}; }
function vApply(p){
  if (p && VARS[p.v]){ VAR = p.v; VSEED = +p.sd || 1; V960 = typeof p.r === 'string' ? p.r : ''; } else VAR = 'std';
  $('variant').value = VAR;
}
function vBump(){ VSEED++; V960 = ''; }
let vDiceRn = -1;
function vDiceUI(){
  const el = $('diceBar'); if (!el) return;
  const on = VAR === 'dice' && PLAY_MODES.includes(mode) && cur.dl;
  el.hidden = !on; if (!on) return;
  el.innerHTML = '';
  const w = cur.turn === 'w', fresh = cur.rn !== vDiceRn; vDiceRn = cur.rn;
  const lbl = document.createElement('span'); lbl.className = 'lbl';
  lbl.textContent = mode === 'cpu' ? (cur.turn === human ? 'Your rolls' : 'Computer\u2019s rolls') : (w ? 'White' : 'Black') + ' rolls';
  el.appendChild(lbl);
  cur.dl.forEach((d, i) => {
    const e = document.createElement('span');
    e.className = 'die ' + (w ? 'dw' : 'db') + ' k' + d.k + (fresh && d.k === 0 ? ' roll' : '');
    e.style.animationDelay = (i * 90) + 'ms';
    e.title = {P:'Pawn', N:'Knight', B:'Bishop', R:'Rook', Q:'Queen', K:'King'}[d.t] + (d.k === 1 ? ' (used)' : d.k === 2 ? ' (no move, skipped)' : '');
    e.appendChild(pieceEl(w ? d.t : d.t.toLowerCase()));
    el.appendChild(e);
  });
}
function vPocketUI(){
  vDiceUI();
  const on = VAR === 'crazy' && PLAY_MODES.includes(mode) && cur.pk;
  for (const [id, col] of [['pkBot', flipped ? 'b' : 'w'], ['pkTop', flipped ? 'w' : 'b']]){
    const el = $(id); if (!el) continue;
    el.hidden = !on; if (!on) continue;
    el.innerHTML = '';
    const str = cur.pk[col];
    for (const t of 'qrbnp'){
      const n = [...str].filter(x => x === t).length; if (!n) continue;
      const idx = 64 + 'pnbrq'.indexOf(t), bt = document.createElement('button');
      bt.type = 'button'; bt.setAttribute('aria-label', 'Drop ' + t);
      if (sel === idx && col === cur.turn) bt.className = 'on';
      bt.appendChild(pieceEl(col === 'w' ? t.toUpperCase() : t));
      if (n > 1){ const c = document.createElement('b'); c.textContent = '\u00d7' + n; bt.appendChild(c); }
      bt.onclick = () => { if (busy || over || !humanTurn() || col !== cur.turn) return; sel = sel === idx ? null : idx; render(); };
      el.appendChild(bt);
    }
    if (!el.firstChild){ const e = document.createElement('span'); e.className = 'em'; e.textContent = 'Pocket: empty'; el.appendChild(e); }
  }
}
let vBoom = '';
function vAfter(){
  if (VAR === 'std' || !PLAY_MODES.includes(mode)) return;
  if (VAR === 'koth') for (const i of [27, 28, 35, 36]){ const d = boardEl.querySelector('.sq[data-i="' + i + '"]'); if (d) d.classList.add('hill'); }
  if (VAR === 'race') for (let i = 0; i < 8; i++){ const d = boardEl.querySelector('.sq[data-i="' + i + '"]'); if (d) d.classList.add('goal'); }
  if (VAR === 'atomic' && log.length && lastMove && vBoom !== log.length + '|' + lastMove.to){
    vBoom = log.length + '|' + lastMove.to;
    if (/x/.test(log[log.length - 1].san)){
      const r = lastMove.to >> 3, c = lastMove.to & 7;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++){ const rr = r + dr, cc = c + dc; if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue; const d = boardEl.querySelector('.sq[data-i="' + (rr*8 + cc) + '"]'); if (d) d.classList.add('boom'); }
    }
  }
  document.body.classList.toggle('fogon', VAR === 'fog' && !over);
  if (!over){
    let x = '';
    if (VAR === 'dice') x = cur.dl.filter(d => d.k === 0).length + ' of 3 moves left';
    if (VAR === 'anti' && legalMoves.some(m => m.cap)) x = 'Capture is mandatory';
    if (VAR === 'three') x = 'Checks: White ' + cur.k3[0] + ', Black ' + cur.k3[1];
    if (x) statusEl.textContent = statusEl.textContent.replace(/ \u2022 .*$/, '') + ' \u2022 ' + x;
  }
  if (VAR === 'fog' && !over){
    const P = mode === 'two' ? cur.turn : human, vis = new Set();
    cur.b.forEach((p, i) => { if (p && colorOf(p) === P) vis.add(i); });
    genPseudo(Object.assign({}, cur, {turn:P})).forEach(m => vis.add(m.to));
    boardEl.querySelectorAll('.sq').forEach(d => {
      if (vis.has(+d.dataset.i)) return;
      d.classList.add('fog'); d.classList.remove('last', 'lmine', 'lopp', 'incheck');
      const f = d.firstElementChild; if (f && !f.classList.contains('co')) f.remove();
    });
  }
}
