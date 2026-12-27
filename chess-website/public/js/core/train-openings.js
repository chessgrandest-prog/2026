// ----- opening trainer engine: the lines are in openings/library.json -----
let OPN_DATA = null, OPN_FAIL = false;
const trOpnClean = t => t.replace(/[!?]+$/, '');
function trOpnParse(pgn){   // the moves of one line, each with its note -> a chain of nodes
  const root = {n:[], c:''}; let at = root;
  for (const t of pgn.match(/\{[^}]*\}|\S+/g) || []){
    if (t[0] === '{') at.c = t.slice(1, -1);
    else { const n = {s:t, n:[], c:'', p:at}; at.n.push(n); at = n; }
  }
  return root;
}
let OPN_JOB = null;
function trOpnLoad(){   // fetched the first time it is needed, not with the page
  return OPN_JOB || (OPN_JOB = (async () => {
    OPN_FAIL = false;
    try {
      const res = await fetch('openings/library.json', {cache:'no-cache'}); if (!res.ok) throw new Error('HTTP ' + res.status);
      OPN_DATA = (await res.json()).flatMap(o => o.lines.map(l => ({key:'lib/' + o.id + '/' + l.id, r:o, title:l.title, fen:'', side:o.side, root:Object.assign(trOpnParse(l.pgn), {c:o.about}), eco:l.eco, book:l.book, guide:l.guide})));
      blOwn.merge();   // your own lines join them
    } catch (x) { console.warn('The openings did not load:', x); OPN_FAIL = true; OPN_JOB = null; }   // Start tries again
    if (mode === 'train' && TR.view === 'menu' && TR.game === 'opn'){ TR.rev++; update(); }
  })());
}
const trOpnOk = it => {
  if (it.ok === undefined){
    try { const st = it.fen ? fromFen(it.fen) : initial(), lg = genLegal(st); it.ok = it.root.n.some(k => sanMove(st, trOpnClean(k.s), lg)); } catch (x) { it.ok = false; }
  }
  return it.ok;
};
const trOpnAll = () => (OPN_DATA || []).filter(trOpnOk);
const trOpnGroupNames = () => [...new Set(trOpnAll().map(x => x.r.name))];
const trOpnGroup = () => trOpnGroupNames().includes(trSave.cfg.opnGroup) ? trSave.cfg.opnGroup : 'all';
const trOpnPool = () => trOpnGroup() === 'all' ? trOpnAll().filter(x => !x.r.odd || x.key === trSave.cfg.opnLine) :   // the dubious ones only when asked for
  trOpnAll().filter(x => x.r.name === trOpnGroup());
const trOpnLen = it => { let n = it.root, c = 0; while (n.n[0]){ n = n.n[0]; c++; } return Math.ceil(c / 2); };
function trOpnKids(node){   // playable children of a node (moves that are legal here)
  return node.n.filter(k => { if (k.u === undefined){ const m = sanMove(cur, trOpnClean(k.s), genLegal(cur)); k.u = m ? uci(m) : null; } return k.u; });
}
function trOpnPathText(path, it){
  const f = it.fen ? it.fen.split(' ') : [], blk = f[1] === 'b'; let n = +f[5] || 1;
  return path.map((t, i) => { const wh = (i % 2 === 0) !== blk, o = wh ? n + '. ' + t : (i === 0 ? n + '... ' : '') + t; if (!wh) n++; return o; }).join(' ');
}
function trOpnPick(skip){
  const all = trOpnPool().filter(x => x.key !== skip || trOpnPool().length < 2), want = trSave.cfg.opnLine, f = all.find(x => x.key === want);
  if (want !== 'random' && f) return f;
  if (!all.length) return null;
  const w = all.map(x => { const s = trSave.opn[x.key]; return 1 + (s ? 3 * s.m / Math.max(1, s.t) : 2); });
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < all.length; i++){ r -= w[i]; if (r <= 0) return all[i]; }
  return all[0];
}
function trOpnNextLine(){   // after finishing: the next chapter when one was picked, else another random line
  if (TR.O && TR.O.test) return TR.O.test.over ? blTest.start(TR.O.test.r) : undefined;
  const pool = trOpnPool(), k = TR.O ? TR.O.it.key : '', i = pool.findIndex(x => x.key === k);
  if (trSave.cfg.opnLine !== 'random' && pool.length > 1){ const nx = pool[(i + 1) % pool.length]; trSave.cfg.opnLine = nx.key; trStore(); return trOpnStart(false, nx); }
  trOpnStart(false, trOpnPick(k));
}
function trOpnStart(again, forced, test){   // test: js/opening-test.js
  if (again && !forced && TR.O && TR.O.test) return blTest.start(TR.O.test.r);
  const it = forced || (again && TR.O ? TR.O.it : trOpnPick());
  if (!it){
    if (OPN_DATA) return trSetStatus('There is no opening line to play here.', 'warn');
    trSetStatus('Loading the openings\u2026');
    const at = gen;
    trOpnLoad().then(() => {
      if (mode !== 'train' || TR.game !== 'opn' || gen !== at || TR.view !== 'menu') return;   // went somewhere else meanwhile
      if (OPN_DATA) trOpnStart(again, forced); else trSetStatus('Could not load the openings. Check your connection, then press Start again.', 'warn');
    });
    return;
  }
  trainStop(); over = false; busy = false;
  cur = it.fen ? fromFen(it.fen) : initial(); log = []; keys = [posKey(cur)]; lastMove = null; sel = null; premoves = []; animMove = null; clearMarks();
  legalMoves = genLegal(cur);
  const O = TR.O = {it, node:it.root, path:[], idx:0, side:it.side, miss:0, rowMiss:0, done:false, busy:false, learn:!test && trSave.cfg.opnMode === 'learn', note:it.root.c, test};
  TR.game = 'opn'; TR.view = 'opn'; TR.rev++;
  flipped = O.side === 'b';
  trSetStatus((O.side === 'w' ? 'You are White.' : 'You are Black.') + ' Play the book moves.');
  update(); trOpnNext();
}
function trOpnNext(){
  const O = TR.O; if (!O || O.done) return;
  if (!trOpnKids(O.node).length){ trOpnFinish(); return; }
  if (cur.turn === O.side){ if (O.test) blTest.known(O, trOpnKids(O.node)[0]); else if (O.learn) trOpnShow(); } else trOpnReply();
}
function trOpnShow(told){
  const O = TR.O; if (!O || O.done || cur.turn !== O.side || O.test && told !== true) return;   // no hints in a test, only the answer after a miss
  const k = trOpnKids(O.node)[0]; if (!k) return;
  const m = genLegal(cur).find(x => uci(x) === k.u);
  if (m){ TR.arrow = {from:m.from, to:m.to, color:'#4caf6a'}; render(); }
}
function trOpnElsewhere(m){   // another line of this opening that plays m here
  const O = TR.O;
  return trOpnAll().find(x => {
    if (x === O.it || x.r !== O.it.r) return false;
    let n = x.root;
    for (const t of O.path){ n = n.n[0]; if (!n || trOpnClean(n.s) !== trOpnClean(t)) return false; }
    const k = n.n[0], u = k && sanMove(cur, trOpnClean(k.s), genLegal(cur)); return !!u && uci(u) === uci(m);
  });
}
function trOpnStep(k, byOpp){
  const O = TR.O; O.node = k; O.idx++; O.path.push(k.s);
  if (!byOpp) O.note = k.c; else if (k.c) O.note = (O.note ? O.note + '\n' : '') + trOpnClean(k.s) + ': ' + k.c;   // the note about your move stays until your next one
  trSetStatus(byOpp ? 'They played ' + trOpnClean(k.s) + '. Your move.' : 'Good.'); TR.rev++; update(); trOpnNext();   // praise is for your moves only
}
function trOpnUser(m){
  const O = TR.O; if (!O || O.done || O.busy) return;
  const other = !trOpnKids(O.node).some(x => x.u === uci(m)) && trOpnElsewhere(m);
  if (other && O.test && !O.rowMiss) blTest.other(O, other);
  const k = trOpnKids(O.node).find(x => x.u === uci(m));
  if (other && !O.test){   // a good move, but not the line on the board: no mistake
    trFlash(m.to, 'trOk', 450); sel = null; TR.rev++; trSetStatus('Also a good move: that is \u201C' + other.title + '\u201D. This line goes another way.'); update();
    if (O.learn) trOpnShow();
    return;
  }
  if (!k){
    O.miss++; O.rowMiss++; Snd.lose(); trFlash(m.to, 'trBad', 450);
    TR.arrow = null; sel = null; TR.rev++;
    if (O.test){ blTest.miss(O, m); update(); return; }
    trSetStatus('Not a book move. Try again.', 'warn'); update();
    if (O.learn || O.rowMiss >= 2) trOpnShow();
    return;
  }
  if (O.test) blTest.good(O, k, posKey(cur));
  O.rowMiss = 0; trEndApply(m); trOpnStep(k);
}
function trOpnReply(){
  const O = TR.O; if (!O || O.done) return;
  const kids = trOpnKids(O.node);
  if (!kids.length){ trOpnFinish(); return; }
  const k = kids[0];
  const play = () => { trEndApply(genLegal(cur).find(x => uci(x) === k.u)); trOpnStep(k, true); };
  O.busy = true; const my = TR.seq;
  setTimeout(() => { if (my !== TR.seq || !TR.O || TR.O.done) return; O.busy = false; play(); }, 450);
}
function trOpnFinish(){
  const O = TR.O; if (!O) return;
  O.done = true; O.busy = false; TR.arrow = null; TR.rev++;
  const clean = !O.miss, k = O.it.key, p = trSave.opn[k] || {t:0, c:0, m:0};
  trSave.opn[k] = {t:p.t + 1, c:p.c + (clean ? 1 : 0), m:p.m + O.miss}; trStore();
  if (O.test) return blTest.lineDone(O);
  if (clean){ Snd.win(); Confetti.fire(1); } else Snd.draw();
  trSetStatus(clean ? 'Line complete with no mistakes!' : 'Line complete with ' + O.miss + (O.miss === 1 ? ' mistake.' : ' mistakes.'));
  update();
}
function trPanelOpn(w){
  const O = TR.O; if (!O) return;
  if (O.test) return blTest.panel(w, O);
  const it = O.it, head = E('p', 'trStat');
  head.append(E('b', null, it.r.name + ': ' + it.title), ' \u00B7 you play ' + (O.side === 'w' ? 'White' : 'Black'));
  w.appendChild(head);
  w.appendChild(E('p', 'trDesc', trOpnPathText(O.path, it) || 'Start position'));
  if ((O.learn || O.done) && O.note) w.appendChild(E('p', 'trDesc trNote', O.note));
  if (it.guide) w.appendChild(window.blGuide(it.guide));
  if (O.done){
    w.appendChild(E('p', 'trBig', O.miss ? O.miss + (O.miss === 1 ? ' miss' : ' misses') : 'Clean'));
    w.appendChild(E('div', 'trBtns')).append(trBtn('Again', () => trOpnStart(true), !!O.miss), trBtn('Next line', trOpnNextLine, !O.miss), trBtn('Play on from here', () => window.blPlay.against(O.side, {from:toFen(cur)})), trBtn('Menu', trToList));
  } else {
    w.appendChild(E('div', 'trBtns')).append(trBtn('Show move', trOpnShow), trBtn('Restart', () => trOpnStart(true)), trBtn('Menu', trToList));
  }
}

