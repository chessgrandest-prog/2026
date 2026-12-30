// ===== board editor =====
const ED = {tool:'move', sel:null, paint:null, last:-1, drag:null, pdrag:null, err:'', palKey:''};
const ED_NAMES = {k:'king', q:'queen', r:'rook', b:'bishop', n:'knight', p:'pawn'};
const edFen = $('edFen'), edMsg = $('edMsg');

function edSanitize(){   // drop castling rights that the pieces on the board can no longer support
  const b = cur.b;
  if (b[60] !== 'K') cur.c &= ~3; else { if (b[63] !== 'R') cur.c &= ~1; if (b[56] !== 'R') cur.c &= ~2; }
  if (b[4] !== 'k') cur.c &= ~12; else { if (b[7] !== 'r') cur.c &= ~4; if (b[0] !== 'r') cur.c &= ~8; }
}
function edCanCastle(bit){
  const b = cur.b;
  return bit === 1 ? b[60] === 'K' && b[63] === 'R'
       : bit === 2 ? b[60] === 'K' && b[56] === 'R'
       : bit === 4 ? b[4] === 'k' && b[7] === 'r'
       : b[4] === 'k' && b[0] === 'r';
}
function edCheck(){   // returns a message when the position cannot be played or analyzed
  const b = cur.b, count = ch => b.filter(p => p === ch).length;
  if (count('K') !== 1 || count('k') !== 1) return 'Each side needs exactly one king.';
  for (let i = 0; i < 64; i++) if ((b[i] === 'P' || b[i] === 'p') && (i < 8 || i > 55)) return 'Pawns cannot stand on the first or last rank.';
  const wk = b.indexOf('K'), bk = b.indexOf('k');
  if (Math.abs((wk >> 3) - (bk >> 3)) <= 1 && Math.abs((wk & 7) - (bk & 7)) <= 1) return 'The two kings cannot touch.';
  const other = cur.turn === 'w' ? 'b' : 'w';
  if (att(b, kingSq(b, other), cur.turn)) return (other === 'w' ? 'White' : 'Black') + ' is in check, but it is ' + (cur.turn === 'w' ? 'White' : 'Black') + ' to move. Change the side to move.';
  return '';
}
function edChanged(){
  edSanitize();
  cur.ep = -1;
  ED.err = edCheck();
  legalMoves = []; log = []; keys = []; lastMove = null; over = false;
  update();
}
function edSyncUI(){
  const pal = $('edPal'), key = piecesNow() + '|' + ED.tool;
  if (ED.palKey !== key){
    ED.palKey = key; pal.textContent = '';
    for (const row of ['KQRBNP', 'kqrbnp']){
      const r = E('div', 'edPR');
      for (const ch of row){
        const bt = E('button', 'edP' + (ED.tool === ch ? ' on' : ''));
        bt.type = 'button'; bt.dataset.p = ch;
        bt.setAttribute('aria-label', (ch < 'a' ? 'White ' : 'Black ') + ED_NAMES[ch.toLowerCase()]);
        bt.setAttribute('aria-pressed', ED.tool === ch ? 'true' : 'false');
        bt.appendChild(pieceEl(ch)); r.appendChild(bt);
      }
      pal.appendChild(r);
    }
  }
  $('edMove').classList.toggle('on', ED.tool === 'move');
  $('edErase').classList.toggle('on', ED.tool === 'erase');
  $('edTurn').value = cur.turn;
  for (const [id, bit] of [['edK', 1], ['edQ', 2], ['edk', 4], ['edq', 8]]){
    const cb = $(id); cb.checked = !!(cur.c & bit); cb.disabled = !edCanCastle(bit);
  }
  if (document.activeElement !== edFen) edFen.value = toFen(cur);
  $('edAnalyze').disabled = $('edPlayCpu').disabled = $('edPlay2').disabled = $('edEnd').disabled = !!ED.err;
}
function edMsgSet(text, bad){ edMsg.textContent = text || ''; edMsg.classList.toggle('bad', !!bad); }

function editStart(fen){
  Eng.stop(); ckStop(); ck = null; puz = null; AN = null;
  gen++; busy = false; result = null; goDone = false; gameSeq++;
  premoves = []; clearMarks(); drag = null;
  const f = fen ? normFen(fen) : null;
  cur = fromFen(f || toFen(initial()));
  cur.ep = -1; cur.half = 0;
  ED.tool = 'move'; ED.sel = null; ED.paint = null; ED.drag = null; ED.pdrag = null; ED.palKey = '';
  sel = null; edMsgSet('');
  edChanged();
}
function edSet(i, p){
  if (cur.b[i] === p) return;
  cur.b[i] = p; edMsgSet(''); edChanged();
}
function edLoadFen(text, fromTyping){
  const f = normFen(text.replace(/\s+/g, ' '));
  if (!f){ if (!fromTyping) edMsgSet('That FEN is not a valid position.', true); return false; }
  const keepFull = cur.full;
  cur = fromFen(f); cur.ep = -1; cur.half = 0; cur.full = cur.full || keepFull || 1;
  ED.sel = null; sel = null; edMsgSet('');
  edChanged();
  return true;
}

// ----- board input -----
function edGhostEl(piece, size){
  const g = document.createElement('div');
  g.className = 'ghost'; g.style.width = g.style.height = size + 'px';
  const pe = pieceEl(piece); pe.style.fontSize = (size * .8) + 'px';
  g.appendChild(pe); document.body.appendChild(g);
  return g;
}
function edGhostMove(g, e){ g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px'; }
function edDown(e){
  clearMarks();
  const i = sqAt(e);
  if (i === null) return;
  e.preventDefault();
  if (e.button === 2){ edSet(i, ''); return; }
  if (e.button > 0) return;
  const t = ED.tool;
  if (t === 'move'){
    const p = cur.b[i];
    if (ED.sel !== null && ED.sel !== i && cur.b[ED.sel] && !p){   // tap a piece, then tap where it should go
      cur.b[i] = cur.b[ED.sel]; cur.b[ED.sel] = '';
      ED.sel = null; sel = null; edMsgSet(''); edChanged();
      return;
    }
    if (p){
      const was = ED.sel === i;
      ED.sel = i; sel = i; render();
      const size = boardEl.getBoundingClientRect().width / 8;
      const el = boardEl.querySelector('.sq[data-i="' + i + '"]');
      ED.drag = {from:i, piece:p, ghost:edGhostEl(p, size), moved:false, x:e.clientX, y:e.clientY, was, el};
      edGhostMove(ED.drag.ghost, e);
    } else { ED.sel = null; sel = null; render(); }
    return;
  }
  const same = t !== 'erase' && cur.b[i] === t;
  ED.paint = (t === 'erase' || same) ? '' : t;
  ED.last = i;
  edSet(i, ED.paint);
}
window.addEventListener('pointermove', e => {
  if (mode !== 'edit') return;
  if ((e.buttons & 2) && (ED.drag || ED.pdrag || ED.paint !== null)){ edRelease(e, true); return; }
  const d = ED.drag;
  if (d){
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5){ d.moved = true; if (d.el) d.el.classList.add('dragging'); }
    edGhostMove(d.ghost, e);
  }
  const pd = ED.pdrag;
  if (pd){
    if (!pd.moved && Math.hypot(e.clientX - pd.x, e.clientY - pd.y) > 5){
      pd.moved = true; pd.ghost = edGhostEl(pd.piece, boardEl.getBoundingClientRect().width / 8);
    }
    if (pd.ghost) edGhostMove(pd.ghost, e);
  }
  if (ED.paint !== null){
    const j = sqAt(e);
    if (j !== null && j !== ED.last){ ED.last = j; edSet(j, ED.paint); }
  }
});
function edRelease(e, cancel){
  ED.paint = null; ED.last = -1;
  const d = ED.drag; ED.drag = null;
  if (d){
    d.ghost.remove();
    if (d.moved && !cancel){
      const to = sqAt(e);
      if (to === null){ cur.b[d.from] = ''; ED.sel = null; sel = null; edMsgSet(''); edChanged(); }   // dropped off the board
      else if (to !== d.from){ cur.b[to] = d.piece; cur.b[d.from] = ''; ED.sel = null; sel = null; edMsgSet(''); edChanged(); }
      else render();
    } else {
      if (d.was && !d.moved){ ED.sel = null; sel = null; }
      render();
    }
  }
  const pd = ED.pdrag; ED.pdrag = null;
  if (pd){
    if (pd.ghost) pd.ghost.remove();
    if (pd.moved && !cancel){ const to = sqAt(e); if (to !== null) edSet(to, pd.piece); }
  }
}
window.addEventListener('pointerup', e => { if (mode === 'edit') edRelease(e, e.button !== 0); });
window.addEventListener('pointercancel', e => { if (mode === 'edit') edRelease(e, true); });

// ----- panel controls -----
$('edPal').addEventListener('pointerdown', e => {
  const bt = e.target.closest('.edP');
  if (!bt || e.button > 0) return;
  ED.tool = bt.dataset.p; ED.sel = null; sel = null;
  ED.pdrag = {piece:bt.dataset.p, x:e.clientX, y:e.clientY, moved:false, ghost:null};
  render();
});
$('edPal').addEventListener('click', e => {   // keyboard activation
  const bt = e.target.closest('.edP');
  if (bt && e.detail === 0){ ED.tool = bt.dataset.p; render(); }
});
$('edMove').onclick = () => { ED.tool = 'move'; render(); };
$('edErase').onclick = () => { ED.tool = 'erase'; ED.sel = null; sel = null; render(); };
$('edStart').onclick = () => { cur = initial(); cur.half = 0; ED.sel = null; sel = null; edMsgSet(''); edChanged(); };
$('edClear').onclick = () => { cur.b = new Array(64).fill(''); cur.c = 0; ED.sel = null; sel = null; edMsgSet(''); edChanged(); };
$('edTurn').onchange = e => { cur.turn = e.target.value; edMsgSet(''); edChanged(); };
for (const [id, bit] of [['edK', 1], ['edQ', 2], ['edk', 4], ['edq', 8]]){
  $(id).onchange = e => { cur.c = e.target.checked ? (cur.c | bit) : (cur.c & ~bit); edChanged(); };
}
edFen.addEventListener('input', () => { edLoadFen(edFen.value, true); });
edFen.addEventListener('change', () => { edLoadFen(edFen.value, false); });
edFen.addEventListener('blur', () => { edFen.value = toFen(cur); });
edFen.addEventListener('keydown', e => { if (e.key === 'Enter'){ if (edLoadFen(edFen.value, false)) edFen.blur(); } });
$('edCopy').onclick = () => {
  if (ED.err){ edMsgSet(ED.err, true); return; }
  copyText(toFen(cur), 'FEN copied.');
};
// ===== play from a position made in the editor =====
function edPlay(m){
  if (ED.err) return;
  const f = normFen(toFen(cur));
  if (!f){ edMsgSet('That position is not valid.', true); return; }
  pendingStart = f;
  modeSel.value = m; newGame();
  toast('Playing from your position.');
}
$('edPlayCpu').onclick = () => edPlay('cpu');
$('edPlay2').onclick = () => edPlay('two');
$('edAnalyze').onclick = () => {
  if (ED.err){ edMsgSet(ED.err, true); return; }
  const f = normFen(toFen(cur));
  if (!f){ edMsgSet('That position is not valid.', true); return; }
  mode = 'ana'; modeSel.value = 'ana'; document.body.className = 'mode-ana';
  newBtn.textContent = 'New game';
  anaStart({start:fromFen(f), flipped});
  if (location.hash === '#editor') history.replaceState(null, '', '#analysis');
};
$('edBtn').onclick = async () => {   // the editor takes the position on the board along, but not the moves
  if (mainline().length > 4 && !(await confirmDialog({title:'Edit this position?', text:'The editor takes the position along, but not the moves. Save the game first if you want to keep them.', ok:'Edit it', cancel:'Stay here'}))) return;
  window.blGo('editor');
};

