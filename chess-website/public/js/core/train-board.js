// ----- hooks used by the main board code -----
function trHuman(){
  if (TR.game === 'move') return !!(TR.run && TR.run.state === 'live' && TR.run.mv);
  if (TR.game === 'end') return !!(TR.E && !TR.E.done && !TR.E.busy && cur.turn === TR.E.side);
  if (TR.game === 'opn') return !!(TR.O && !TR.O.done && !TR.O.busy && cur.turn === TR.O.side);
  return false;
}
function trainMove(m){
  if (TR.game === 'move') trMoveTry(m);
  else if (TR.game === 'end') trEndUser(m);
  else if (TR.game === 'opn') trOpnUser(m);
}
function trainPointer(e){   // returns true when the click was used here
  const sqEl = e.target.closest && e.target.closest('.sq');
  const i = sqEl ? +sqEl.dataset.i : null;
  const g = TR.game;
  if (g === 'mem'){
    if (!sqEl) return false;
    if (TR.mem && TR.mem.state === 'build' && (e.button === 0 || e.button === 2)){ e.preventDefault(); trMemPlace(i, e.button === 2); }
    return true;
  }
  if (g === 'end' || g === 'opn') return false;
  if (e.button === 2) return false;
  if (g === 'move') return !(TR.run && TR.run.state === 'live');
  const r = TR.run;
  if (r && r.state === 'live' && sqEl && (g === 'find' || g === 'tap')){ e.preventDefault(); trScore(i === r.target, i); }
  return true;
}

// ----- the HUD above the board -----
function trHudUpdate(left){
  trBigShow();
  const h = $('trHud'); if (!h) return;
  const show = mode === 'train' && TR.view !== 'menu';
  h.hidden = !show;
  if (!show) return;
  let main = '', note = '', t = '', s = '', frac = 1;
  if (TR.view === 'run' && TR.run){
    const r = TR.run, L = r.state === 'live' ? (left != null ? left : r.dur - (performance.now() - r.t0)) : r.dur;
    main = r.prompt; t = trFmt(L); s = String(r.score); frac = r.state === 'live' ? Math.max(0, Math.min(1, L / r.dur)) : 1;
    if (r.game === 'name' && r.state === 'live' && (TR.ans.f || TR.ans.r)) note = (TR.ans.f || '_') + (TR.ans.r || '_');
    if (r.miss) note = (note ? note + '  ' : '') + r.miss + ' miss' + (r.miss === 1 ? '' : 'es');
  } else if (TR.view === 'result' && TR.run && TR.run.res){
    main = 'Finished'; s = String(TR.run.res.score); t = '0:00'; frac = 0;
  } else if (TR.view === 'mem' && TR.mem){
    const M = TR.mem;
    if (M.state === 'look'){ main = 'Memorise'; if (M.look){ const L = left != null ? left : M.look - (performance.now() - M.t0); t = trFmt(L); frac = Math.max(0, Math.min(1, L / M.look)); } }
    else if (M.state === 'build'){ main = 'Rebuild it'; note = cur.b.filter(Boolean).length + ' placed'; s = String(M.n); }
    else { main = M.res.perfect ? 'Perfect!' : M.res.acc + '%'; note = M.res.ok + ' of ' + M.n + ' right'; }
    if (M.state !== 'look') frac = 0;
  } else if (TR.view === 'opn' && TR.O){
    const O = TR.O; main = O.it.r.name; t = 'Move ' + (Math.floor(O.idx / 2) + 1); frac = 0;
    if (O.test) note = blTest.hearts(O.test);
    else if (O.miss) note = O.miss + ' miss' + (O.miss === 1 ? '' : 'es');
  } else if (TR.view === 'end' && TR.E){
    const en = TR.E; main = trGoalText(en.pos); t = 'Move ' + (en.moves + (en.done && !(en.rev && en.rev.state === 'show') ? 0 : 1)); frac = 0;
  }
  $('trPrompt').textContent = main;
  $('trNote').textContent = note;
  $('trTime').textContent = t;
  $('trScore').textContent = s;
  $('trScore').hidden = !s;
  $('trBarFill').style.transform = 'scaleX(' + frac + ')';
}

// ----- panel and pad -----
function trSel(label, key, opts, onch, wide){
  const l = E('label', wide ? 'wide' : null); l.appendChild(E('span', null, label));
  const s = E('select'); s.setAttribute('aria-label', label);
  for (const o of opts){
    if (o.group){ const og = E('optgroup'); og.label = o.group; for (const [v, t] of o.items){ const op = E('option', null, t); op.value = String(v); og.appendChild(op); } s.appendChild(og); }
    else { const op = E('option', null, o[1]); op.value = String(o[0]); s.appendChild(op); }
  }
  s.value = String(trSave.cfg[key]);
  s.onchange = () => {
    const cur0 = TR_DEF[key];
    trSave.cfg[key] = typeof cur0 === 'number' ? +s.value : s.value;
    trStore(); trBodyClasses(); if (onch) onch(); trBestRefresh();
  };
  l.appendChild(s); return l;
}
function trBestText(){
  const g = TR.game, c = trSave.cfg;
  if (trTimed(g)){
    const b = trSave.best[g + ':' + c.time];
    return b ? 'Best ' + b.score + (b.fast ? ' \u00B7 fastest average ' + b.fast + ' ms' : '') + ' \u00B7 played ' + b.plays + (b.plays === 1 ? ' time' : ' times') : 'No score yet for ' + c.time + ' seconds.';
  }
  if (g === 'mem'){
    const m = trSave.mem[String(c.memN)];
    return m ? 'Best ' + m.best + '% \u00B7 perfect ' + m.perfect + ' of ' + m.plays + (m.streak > 1 ? ' \u00B7 streak ' + m.streak : '') : 'No positions yet at this size.';
  }
  if (g === 'opn'){ const all = trOpnAll(); if (!all.length) return OPN_FAIL ? 'The openings did not load. Press Start to try again.' : 'Loading the openings\u2026'; return all.filter(x => (trSave.opn[x.key] || {}).c).length + ' of ' + all.length + ' lines played with no mistakes.'; }
  const solved = TR_END.filter(p => (trSave.end[p.id] || {}).solved).length;
  return solved + ' of ' + TR_END.length + ' endgames solved.';
}
function trBestRefresh(){ if (TR.bestEl) TR.bestEl.textContent = trBestText(); }
function trBtn(label, fn, primary, id){
  const b = E('button', primary ? 'primary' : null, label); b.type = 'button'; if (id) b.id = id; b.onclick = fn; return b;
}
function trPanelMenu(w){
  if (TR.parked) w.appendChild(E('div', 'trBtns')).appendChild(trBtn('Continue ' + TR.parked.name, trResume));
  const cards = E('div', 'trGames');
  for (const g of TR_GAMES){
    const b = E('button', 'trCard' + (g.id === TR.game ? ' on' : '')); b.type = 'button';
    b.append(E('b', null, g.name), E('span', 'trCat', g.cat));
    b.onclick = () => { trPick(g.id); if (g.id === 'end' || g.id === 'opn') window.blGo(g.id === 'end' ? 'endgames' : 'openings'); };
    cards.appendChild(b);
  }
  w.appendChild(cards);
  w.appendChild(E('h3', 'trName', trGame().name));
  w.appendChild(E('p', 'trDesc', trGame().desc));
  const o = E('div', 'trOpts'); w.appendChild(o);
  const g = TR.game;
  if (trTimed(g)) o.appendChild(trSel('Time', 'time', [[30, '30 seconds'], [60, '1 minute'], [120, '2 minutes']]));
  if (g === 'find' || g === 'name') o.appendChild(trSel('Coordinates on the board', 'coords', [['hide', 'Hidden'], ['show', 'Shown']]));
  if (g === 'find' || g === 'color') o.appendChild(trSel('Big square name', 'big', [['on', 'On the board'], ['off', 'Only above it']]));
  if (g === 'find' || g === 'name' || g === 'color') o.appendChild(trSel('You play', 'side', [['w', 'White'], ['b', 'Black'], ['r', 'Random']]));
  if (g === 'move') o.appendChild(trSel('Piece', 'piece', [['any', 'Any piece'], ['N', 'Knight'], ['B', 'Bishop'], ['R', 'Rook'], ['Q', 'Queen'], ['K', 'King'], ['P', 'Pawn']]));
  if (g === 'mem'){
    o.appendChild(trSel('Pieces', 'memN', TR_MEM_N));
    o.appendChild(trSel('Study time', 'memLook', [[3, '3 seconds'], [5, '5 seconds'], [10, '10 seconds'], [20, '20 seconds'], [0, 'Until I press Ready']]));
    o.appendChild(trSel('Positions', 'memSrc', [['game', 'Like a real game'], ['random', 'Random pieces']], null, true));
  }
  const chosen = (label, text, button, page) => {   // the choosing happens on the Endgames and Openings pages
    trStat(o, label, text);
    o.appendChild(E('div', 'trBtns')).appendChild(trBtn(button, () => window.blGo(page)));
  };
  if (g === 'end'){
    const id = trSave.cfg.endId, lvl = id.split(':')[1];
    chosen('Position', (TR_END.find(p => p.id === id) || {name:lvl ? 'Random, ' + lvl.toLowerCase() : 'Random'}).name, 'All endgames', 'endgames');
  }
  if (g === 'opn'){
    if (!OPN_DATA && !OPN_FAIL) trOpnLoad();
    o.appendChild(trSel('Mode', 'opnMode', [['learn', 'Learn (guided)'], ['drill', 'Drill (from memory)']]));
    const line = trOpnGroup() === 'all' ? null : trOpnPool().find(x => x.key === trSave.cfg.opnLine);
    chosen('Opening', (trOpnGroup() === 'all' ? 'Any' : trOpnGroup()) + (line ? ', ' + line.title : ', random line'), 'All openings', 'openings');
  }
  TR.bestEl = E('p', 'trStat'); TR.bestEl.textContent = trBestText(); w.appendChild(TR.bestEl);
  w.appendChild(E('div', 'trBtns')).appendChild(trBtn('Start', trStart, true));
}
function trStat(w, label, value){ const p = E('p', 'trStat'); p.append(E('span', 'k', label + ' '), String(value)); w.appendChild(p); }
function trPanelRun(w){
  w.appendChild(E('p', 'trDesc', trGame().desc));
  w.appendChild(E('div', 'trBtns')).appendChild(trBtn('Stop', () => { trFinish(); }, false));
}
function trPanelResult(w){
  const r = TR.run && TR.run.res; if (!r) return;
  const big = E('p', 'trBig', String(r.score)); w.appendChild(big);
  w.appendChild(E('p', 'trDesc', r.isBest && r.score > 0 ? 'New best! The old one was ' + r.prev + '.' : 'Your best is ' + Math.max(r.prev, r.score) + '.'));
  trStat(w, 'Accuracy', r.acc + '% (' + r.score + ' right, ' + r.miss + ' wrong)');
  if (r.avg) trStat(w, 'Average time', r.avg + ' ms per answer');
  const bt = E('div', 'trBtns'); w.appendChild(bt);
  bt.append(trBtn('Play again', trTimedStart, true), trBtn('Menu', trToMenu));
}
function trPanelMem(w){
  const M = TR.mem; if (!M) return;
  if (M.state === 'look'){
    w.appendChild(E('p', 'trDesc', 'Look at where every piece stands. When the time is up the board is cleared.'));
    w.appendChild(E('div', 'trBtns')).append(trBtn('Ready', trMemBuild, true), trBtn('Menu', trToMenu));
  } else if (M.state === 'build'){
    w.appendChild(E('p', 'trDesc', 'Pick a piece in the tray under the board, then click squares to place it. Click a piece again, or right-click, to remove it.'));
    w.appendChild(E('div', 'trBtns')).append(trBtn('Check', trMemCheck, true), trBtn('Menu', trToMenu));
  } else {
    const r = M.res;
    w.appendChild(E('p', 'trBig', r.perfect ? 'Perfect' : r.acc + '%'));
    trStat(w, 'Right', r.ok + ' of ' + M.n);
    if (r.wrong) trStat(w, 'Wrong piece', r.wrong);
    if (r.miss) trStat(w, 'Missed', r.miss);
    if (r.extra) trStat(w, 'Extra', r.extra);
    w.appendChild(E('p', 'trDesc', 'Green is right, red is wrong or extra, an amber outline is a piece you left out.'));
    w.appendChild(E('div', 'trBtns')).append(trBtn(M.showOrig ? 'Show mine' : 'Show answer', trMemToggle), trBtn('Next position', trMemNew, true), trBtn('Menu', trToMenu));
  }
}
function trPanelEnd(w){
  const en = TR.E; if (!en) return;
  const p = en.pos;
  const head = E('p', 'trStat'); head.append(E('b', null, p.name), ' \u00B7 ' + p.lvl); w.appendChild(head);
  trStat(w, 'Goal', trGoalText(p) + (p.goal === 'draw' ? ' (for ' + (p.hold || 20) + ' moves)' : ''));
  trStat(w, 'You play', p.side === 'w' ? 'White' : 'Black');
  if (en.done){
    w.appendChild(E('p', 'trBig', en.res.ok ? 'Solved' : 'Not yet'));
    w.appendChild(E('p', 'trDesc', en.res.why));
    trRevInto(w);
    w.appendChild(E('p', 'trDesc', p.hint));
    if (en.rev && en.rev.state === 'show'){
      w.appendChild(E('div', 'trBtns')).append(trBtn('Try from here', trEndRetry, true), trBtn('Start over', () => trEndStart(p.id)), trBtn('Next position', trEndNext));
      w.appendChild(E('div', 'trBtns')).append(trBtn('Menu', trToList));
    } else w.appendChild(E('div', 'trBtns')).append(trBtn('Try again', () => trEndStart(p.id), !en.res.ok), trBtn('Next position', trEndNext, en.res.ok), trBtn('Menu', trToList));
  } else {
    const hb = trBtn(en.hint ? 'Hide idea' : 'Show idea', () => { en.hint = !en.hint; TR.rev++; trainPanel(); });
    w.appendChild(E('div', 'trBtns')).append(hb, trBtn('Engine move', trEndHint), trBtn('Take back', trEndTakeback));
    if (en.hint) w.appendChild(E('p', 'trDesc', p.hint));
    w.appendChild(E('div', 'trBtns')).append(trBtn('Restart', () => trEndStart(p.id)), trBtn('Menu', trToList));
  }
}
function trainPanel(force){
  const w = $('trainWrap'); if (!w) return;
  const sig = [TR.view, TR.game, TR.run ? TR.run.state : '', TR.mem ? TR.mem.state + (TR.mem.showOrig ? 1 : 0) : '', TR.E ? (TR.E.done ? 1 : 0) + ':' + (TR.E.hint ? 1 : 0) : '', TR.tool, TR.rev].join('|');
  if (!force && sig === TR.sig) return;
  TR.sig = sig; TR.bestEl = null;
  w.innerHTML = '';
  if (TR.view === 'menu') trPanelMenu(w);
  else if (TR.view === 'run') trPanelRun(w);
  else if (TR.view === 'result') trPanelResult(w);
  else if (TR.view === 'mem') trPanelMem(w);
  else if (TR.view === 'end') trPanelEnd(w);
  else if (TR.view === 'opn') trPanelOpn(w);
  trPadBuild();
}
function trPadMark(){
  const pad = $('trPad'); if (!pad) return;
  pad.querySelectorAll('[data-f]').forEach(b => b.classList.toggle('on', b.dataset.f === TR.ans.f));
  pad.querySelectorAll('[data-r]').forEach(b => b.classList.toggle('on', b.dataset.r === TR.ans.r));
}
function trPadBuild(){
  const pad = $('trPad'); if (!pad) return;
  pad.innerHTML = '';
  const row = cls => { const d = E('div', 'trRow' + (cls ? ' ' + cls : '')); pad.appendChild(d); return d; };
  if (TR.view === 'menu'){
    row().appendChild(trBtn('Start', trStart, true));
  } else if (TR.view === 'run' && TR.run && TR.run.game === 'name'){
    const a = row(), b = row();
    for (const f of 'abcdefgh'){ const x = trBtn(f, () => trAnswerName(f, null)); x.dataset.f = f; x.classList.add('trKey'); a.appendChild(x); }
    for (const n of '12345678'){ const x = trBtn(n, () => trAnswerName(null, n)); x.dataset.r = n; x.classList.add('trKey'); b.appendChild(x); }
  } else if (TR.view === 'run' && TR.run && TR.run.game === 'color'){
    const a = row();
    const l = trBtn('Light', () => trAnswerColor(true)), d = trBtn('Dark', () => trAnswerColor(false));
    l.classList.add('trKey', 'trLight'); d.classList.add('trKey', 'trDark'); a.append(l, d);
  } else if (TR.view === 'result'){
    row().append(trBtn('Play again', trTimedStart, true), trBtn('Menu', trToMenu));
  } else if (TR.view === 'mem' && TR.mem){
    const M = TR.mem;
    if (M.state === 'look') row().appendChild(trBtn('Ready', trMemBuild, true));
    else if (M.state === 'build'){
      const pal = (list, cls) => {
        const r = row('trPal'); 
        for (const ch of list){
          const bt = E('button', 'edP' + (TR.tool === ch ? ' on' : '')); bt.type = 'button'; bt.dataset.p = ch; bt.setAttribute('aria-label', (colorOf(ch) === 'w' ? 'White ' : 'Black ') + ({k:'king', q:'queen', r:'rook', b:'bishop', n:'knight', p:'pawn'})[ch.toLowerCase()]);
          bt.appendChild(pieceEl(ch));
          bt.onclick = () => { TR.tool = ch; trPalMark(); };
          r.appendChild(bt);
        }
      };
      pal('KQRBNP'.split('')); pal('kqrbnp'.split(''));
      const act = row();
      const er = trBtn('Erase', () => { TR.tool = 'erase'; trPalMark(); }); er.dataset.p = 'erase';
      act.append(er, trBtn('Clear', () => { cur.b.fill(''); render(); trHudUpdate(); }), trBtn('Check', trMemCheck, true));
    } else row().append(trBtn(M.showOrig ? 'Show mine' : 'Show answer', trMemToggle), trBtn('Next position', trMemNew, true), trBtn('Menu', trToMenu));
  }
  if (TR.view === 'end') trRevPad(pad);
  trPalMark(); trPadMark();
}
function trPalMark(){
  const pad = $('trPad'); if (!pad) return;
  pad.querySelectorAll('[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === TR.tool));
}
function trainUI(){
  trBodyClasses(); trainPanel(); trHudUpdate();
}

