// ----- game source, import and export -----
function resultTag(){
  const t = VAR !== 'std' ? null : termInfo(cur);
  if (t) return t.win === 100 ? '1-0' : t.win === 0 ? '0-1' : '1/2-1/2';
  const s = result || (over ? statusEl.textContent : '');   // variant endings only live in the status line
  let m = s.match(/(White|Black) wins/);
  if (m) return m[1] === 'White' ? '1-0' : '0-1';
  m = s.match(/(White|Black) (resigned|ran out of time)/);
  if (m) return m[1] === 'White' ? '0-1' : '1-0';
  if (/\bdraw\b/i.test(s)) return '1/2-1/2';
  return '*';
}
async function analyzeCurrentGame(){
  if (!log.length) return;
  if (VAR !== 'std'){ toast('Analysis is only available for standard chess.'); return; }
  if (mode === 'net' && netReady && !over){
    const ok = await confirmDialog({title:'Leave this online game?', text:'Analyzing disconnects you from your opponent.', ok:'Leave and analyze', cancel:'Stay', danger:true});
    if (!ok) return;
  }
  const names = playerNames(), G = window.__ghost && window.__ghost.tail();
  const src = {moves:(G ? G.log : log).map(e => e.move), start:G ? G.start : customBase || initial(), flipped, hero:(mode === 'cpu' || mode === 'net' || mode === 'li') ? human : null,
               own:over && !G && !customStart && (mode === 'cpu' && human || mode === 'net' || mode === 'li') ? {t:Date.now(), m:mode} : null,
               clk:G ? null : moveClocks(), tc:ck ? {min:tc.min, inc:tc.inc} : null, meta:{white:names[0], black:names[1], result:resultTag()}};
  mode = 'ana'; modeSel.value = 'ana';
  document.body.className = 'mode-ana';
  teardownNet(); puz = null; ck = null;
  newBtn.textContent = 'New game';
  anaStart(src);
  startReview();
}
const normSan = t => {
  t = t.replace(/[+#!?]/g, '').replace(/=/g, '');
  if (/^[oO0]-[oO0](-[oO0])?$/.test(t)) t = t.toUpperCase().replace(/0/g, 'O');
  return t;
};
function parsePGN(text){
  const headers = {};
  let body = text.replace(/\r/g, '').replace(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]\s*$/gm, (m, k, v) => { headers[k] = v; return ''; });
  body = body.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
  let out = '', depth = 0;
  for (const ch of body){ if (ch === '(') depth++; else if (ch === ')') depth = Math.max(0, depth - 1); else if (!depth) out += ch; }
  out = out.replace(/\$\d+/g, ' ').replace(/\d+\.(\.\.)?/g, ' ');
  const tokens = out.split(/\s+/).filter(t => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
  return {headers, tokens};
}
function normFen(f){
  const parts = f.trim().split(/\s+/);
  if (parts.length < 2) return null;
  const rows = parts[0].split('/');
  if (rows.length !== 8) return null;
  for (const r of rows){
    let n = 0;
    for (const ch of r){ if (/[1-8]/.test(ch)) n += +ch; else if (/[pnbrqkPNBRQK]/.test(ch)) n++; else return null; }
    if (n !== 8) return null;
  }
  if (!/^[wb]$/.test(parts[1])) return null;
  const def = ['', '', '-', '-', '0', '1'];
  while (parts.length < 6) parts.push(def[parts.length]);
  const fen = parts.slice(0, 6).join(' ');
  const s = fromFen(fen);
  if (s.b.filter(p => p === 'K').length !== 1 || s.b.filter(p => p === 'k').length !== 1) return null;
  const other = s.turn === 'w' ? 'b' : 'w';
  if (att(s.b, kingSq(s.b, other), s.turn)) return null;
  return fen;
}
function anaLoadText(text){
  text = text.trim();
  if (!text) return {ok:false, msg:'Paste a PGN or a FEN first.'};
  if (!/\[/.test(text) && /^([^\s\/]+\/){7}[^\s\/]+\s+[wb]\b/.test(text)){
    const fen = normFen(text.replace(/\s+/g, ' '));
    if (!fen) return {ok:false, msg:'That FEN is not a valid position.'};
    anaStart({start:fromFen(fen)});
    return {ok:true};
  }
  const {headers, tokens} = parsePGN(text);
  let st = initial();
  if (headers.FEN){
    const fen = normFen(headers.FEN);
    if (!fen) return {ok:false, msg:'The FEN in this PGN is not valid.'};
    st = fromFen(fen);
  }
  const start = st, moves = [];
  let warn = '';
  for (const tok of tokens){
    const legal = genLegal(st), want = normSan(tok);
    const m = legal.find(x => normSan(toSAN(st, x, legal)) === want);
    if (!m){ warn = `Loaded ${moves.length} moves, then stopped at \u201C${tok}\u201D, which is not legal there.`; break; }
    moves.push(m); st = makeMove(st, m);
  }
  if (!moves.length && !Object.keys(headers).length) return {ok:false, msg:'Could not find any moves in that text.'};
  const {left, tc:tcIn} = blReview.fromPGN(text);
  anaStart({start, moves, clk:left.slice(0, moves.length), tc:tcIn, meta:{white:headers.White || 'White', black:headers.Black || 'Black', result:headers.Result || '*'}});
  if (warn){ AN.note = warn; update(); }
  return {ok:true, msg:warn};
}
function toPGN(){
  const nodes = mainline(), m = AN.meta;
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
  const res = m.result && m.result !== '*' ? m.result : (termInfo(nodes[nodes.length - 1].st) ? ({100:'1-0', 0:'0-1'}[termInfo(nodes[nodes.length - 1].st).win] || '1/2-1/2') : '*');
  const hdr = [['Event', 'Casual game'], ['Site', 'chess.html'], ['Date', d], ['White', m.white], ['Black', m.black], ['Result', res]];
  const opn = openingFromNode(nodes[nodes.length - 1]);
  if (opn){ if (opn.eco) hdr.push(['ECO', opn.eco]); hdr.push(['Opening', opn.name]); }
  if (toFen(AN.root.st) !== toFen(initial())) hdr.push(['SetUp', '1'], ['FEN', toFen(AN.root.st)]);
  if (AN.tc && AN.tc.known) hdr.push(['TimeControl', Math.round(AN.tc.base) + (AN.tc.inc ? '+' + AN.tc.inc : '')]);
  let out = hdr.map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`).join('\n') + '\n\n';
  const toks = [];
  nodes.slice(1).forEach((n, i) => {
    if (n.parent.st.turn === 'w') toks.push(n.parent.st.full + '.');
    else if (i === 0) toks.push(n.parent.st.full + '...');
    toks.push(n.san);
    if (n.left != null) toks.push(clkTag(n.left));
  });
  toks.push(res);
  let line = '';
  for (const t of toks){ if ((line + ' ' + t).trim().length > 80){ out += line + '\n'; line = t; } else line = (line + ' ' + t).trim(); }
  return out + line + '\n';
}
function openImport(){
  pgnText.value = AN && AN.root.kids.length ? blPgn() : '';   // js/review-tools.js: with the review, if that is ticked
  impMsg.textContent = '';
  impDlg.hidden = false;
}
function closeImport(){ impDlg.hidden = true; }

// ----- wiring -----
movesEl.addEventListener('click', e => {
  if (mode !== 'ana' || !AN) return;
  const t = e.target.closest ? e.target.closest('.mv') : null;
  if (t){ const n = AN.byId.get(+t.dataset.id); if (n) anaGo(n); }
});
engLines.addEventListener('click', e => {
  const t = e.target.closest ? e.target.closest('.pvm') : null;
  if (!t || !AN || !AN.info) return;
  const l = AN.info.lines[+t.dataset.l];
  if (l) anaPlayUcis(AN.node, l.pv.slice(0, +t.dataset.j + 1));
});
engToggle.onclick = () => {
  if (!AN) return;
  AN.engineOn = !AN.engineOn; AN.info = null;
  if (!AN.engineOn && !AN.reviewing && !AN.judging) Eng.stop();
  renderAna(); anaSchedule();
};
mpvSel.onchange = () => { if (!AN) return; AN.mpv = +mpvSel.value; AN.info = null; renderEngine(); anaSchedule(); };
$('nFirst').onclick = () => AN && anaGo(AN.root);
$('nPrev').onclick = () => AN && AN.node.parent && anaGo(AN.node.parent);
$('nNext').onclick = () => AN && AN.node.kids.length && anaGo(AN.node.kids[0]);
$('nLast').onclick = () => { if (!AN) return; let n = AN.node; while (n.kids.length) n = n.kids[0]; if (n !== AN.node) anaGo(n); };
$('nFlip').onclick = () => flipBoard();
$('delBtn').onclick = () => AN && anaDelete();
$('boardResetBtn').onclick = () => anaStart(null);
revBtn.onclick = startReview;
$('impBtn').onclick = openImport;
$('impClose').onclick = closeImport;
impDlg.addEventListener('click', e => { if (e.target === impDlg) closeImport(); });
$('impLoad').onclick = () => {
  const r = anaLoadText(pgnText.value);
  if (r.ok){ closeImport(); } else impMsg.textContent = r.msg;
};
$('impCopy').onclick = () => {
  if (!AN || !AN.root.kids.length){ impMsg.textContent = 'There are no moves to copy yet.'; return; }
  const t = blPgn();
  pgnText.value = t;
  const fallback = () => { pgnText.focus(); pgnText.select(); impMsg.textContent = 'Press Ctrl+C (or Cmd+C) to copy the selected text.'; };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => { impMsg.textContent = 'Copied.'; toast('PGN copied.'); }, fallback);
  else fallback();
};
$('anaBtn').onclick = analyzeCurrentGame;
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeImport();
  if (mode !== 'ana' || !AN) return;
  if (!settingsEl.hidden || !impDlg.hidden || !promoEl.hidden) return;
  const t = e.target;
  if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
  if (e.key === 'ArrowLeft'){ e.preventDefault(); $('nPrev').click(); }
  else if (e.key === 'ArrowRight'){ e.preventDefault(); $('nNext').click(); }
  else if (e.key === 'ArrowUp' || e.key === 'Home'){ e.preventDefault(); $('nFirst').click(); }
  else if (e.key === 'ArrowDown' || e.key === 'End'){ e.preventDefault(); $('nLast').click(); }
});

