// ----- endgames -----
function trEndRandom(id){   // 'random', or 'random:Easy' for one level: unsolved ones first, and never the same one twice in a row
  const lvl = String(id).split(':')[1], last = TR.E && TR.E.pos;
  const pool = TR_END.filter(p => (!lvl || p.lvl === lvl) && p !== last), open = pool.filter(p => !(trSave.end[p.id] || {}).solved);
  const from = open.length ? open : pool;
  return from[trRand(from.length)];
}
function trEndStart(id){
  const pos = TR_END.find(p => p.id === id) || blEnds.find(id) || trEndRandom(id);
  trainStop(); over = false; busy = false;
  cur = fromFen(pos.fen); log = []; keys = [posKey(cur)]; lastMove = null; sel = null; premoves = []; animMove = null; clearMarks();
  legalMoves = genLegal(cur);
  const en = TR.E = {pos, side:pos.side, moves:0, done:false, res:null, busy:false, hint:false, eng:0, score:0, m0:trCount(pos.side), o0:trCount(pos.side === 'w' ? 'b' : 'w')};
  TR.game = 'end'; TR.view = 'end'; TR.rev++;
  flipped = pos.side === 'b';
  trSetStatus(trGoalText(pos) + '. You play ' + (pos.side === 'w' ? 'White' : 'Black') + '.');
  update();
  if (cur.turn !== pos.side) trEndReply();   // your own endgames can begin with the other side
  return en;
}
function trEndApply(m){
  pushMove(m);
  Snd.forMove(log[log.length - 1].san);
  animMove = (noAnim || S.anim === 'off') ? null : {from:m.from, to:m.to, cap:m.cap, ep:m.ep, castle:m.castle, drop:dropAt};
  noAnim = false; dropAt = null;
  clearMarks(); TR.arrow = null; sel = null;
  update();
  fxAfterMove(m);
}
function trEndUser(m){
  const en = TR.E; if (!en || en.done || en.busy) return;
  trEndApply(m); en.moves++;
  if (trEndCheck()) return;
  trEndReply();
}
function trEndReply(){
  const en = TR.E; if (!en || en.done) return;
  en.busy = true; trSetStatus('Computer is thinking\u2026'); update();
  const my = TR.seq, t0 = performance.now();
  (en.pos.own ? blEnds.reply : trBest)(toFen(cur), 450, v => { en.score = v; }).then(u => {
    setTimeout(() => {
      if (my !== TR.seq || !TR.E || TR.E.done) return;
      let m = u ? legalMoves.find(x => uci(x) === u) : null;
      if (!m) m = pickMove(cur, {depth:3, q:2, noise:0});
      en.busy = false;
      trEndApply(m);
      if (!trEndCheck()){ const slip = trEndSlip(en); trSetStatus(slip || trGoalText(en.pos) + '.', slip ? 'warn' : ''); update(); }
    }, Math.max(0, 380 - (performance.now() - t0)));
  });
}
function trEndSlip(en){   // en.score is the computer's own view, in centipawns, of the position it just answered
  if (en.pos.goal === 'draw') return en.score >= 400 ? 'The computer thinks it is winning now. Take back your last move, or fight on.' : '';
  return en.score >= -60 ? 'That may have thrown the win away. Take back your last move, or play on.' : '';
}
function trEndCheck(){
  const en = TR.E, P = en.pos, me = en.side, opp = me === 'w' ? 'b' : 'w';
  let res = null;
  if (!legalMoves.length){
    if (inCheck(cur)) res = cur.turn === me ? {k:'lose', why:'You were checkmated.'} : {k:'win', why:'Checkmate!'};
    else res = {k:'draw', why:'Stalemate.'};
  } else if (insufficient(cur.b)) res = {k:'draw', why:'Neither side can mate any more.'};
  else if (cur.half >= 100) res = {k:'draw', why:'The fifty-move rule ends the game.'};
  else if (keys.filter(k => k === keys[keys.length - 1]).length >= 3) res = {k:'draw', why:'Threefold repetition.'};
  else {
    const mine = trCount(me), theirs = trCount(opp);
    if (P.goal === 'promote'){
      if (cur.turn === me && mine.X > en.m0.X && theirs.X <= en.o0.X) res = {k:'win', why:'You promoted and the new piece survived. The rest is technique.'};
      else if (cur.turn === me && mine.P === 0 && mine.X - theirs.X > en.m0.X - en.o0.X) res = {k:'win', why:'The computer had to give up a piece to stop your pawn. The rest is technique.'};
      else if (cur.turn === opp && mine.P === 0 && mine.X - theirs.X <= en.m0.X - en.o0.X) res = {k:'lose', why:'You lost your pawn.'};
    } else if (P.goal === 'draw'){
      if (!P.own && cur.turn === opp && theirs.X - en.o0.X > mine.X - en.m0.X) res = {k:'lose', why:'The pawn promoted and could not be stopped.'};
      else if (cur.turn === opp && en.moves - (en.from || 0) >= (P.hold || 20) && en.score < 500) res = {k:'win', why:'You held the draw for ' + en.moves + ' moves.'};
    }
  }
  if (!res) return false;
  const ok = P.goal === 'draw' ? res.k !== 'lose' : res.k === 'win';
  en.done = true; en.res = {ok, why:res.why}; TR.rev++;
  const prev = trSave.end[P.id] || {tries:0, solved:0};
  trSave.end[P.id] = {tries:prev.tries + 1, solved:prev.solved + (ok ? 1 : 0), best:ok ? Math.min(prev.best || 999, en.moves) : prev.best};
  trStore();
  if (ok){ Snd.win(); Confetti.fire(1); } else Snd.lose();
  trSetStatus((ok ? 'Solved. ' : 'Not this time. ') + res.why, ok ? '' : 'warn');
  update();
  if (!ok) trEndReview(en);
  return true;
}
function trEndHint(){
  const en = TR.E; if (!en || en.done || en.busy) return;
  en.eng++;
  trBest(toFen(cur), 600).then(u => {
    if (!TR.E || TR.E !== en || en.done || !u) return;
    TR.arrow = {from:uciSq(u, 0), to:uciSq(u, 2), color:'#4caf6a'};
    render();
  });
}
function trEndTakeback(){
  const en = TR.E; if (!en || en.done || en.busy || log.length < 2) return;
  if (undoPlies(2)){ en.moves = Math.max(0, en.moves - 1); TR.arrow = null; trSetStatus(trGoalText(en.pos) + '.'); update(); }
}
function trEndNext(){
  if (TR.E && TR.E.pos.own){ const n = blEnds.after(TR.E.pos); if (!n) return trToList(); trSave.cfg.endId = n.id; trStore(); return trEndStart(n.id); }
  const id = trSave.cfg.endId;
  if (id.startsWith('random') || !TR.E){ trEndStart(id); return; }
  const k = TR_END.findIndex(p => p.id === TR.E.pos.id);
  trSave.cfg.endId = TR_END[(k + 1) % TR_END.length].id; trStore();
  trEndStart(trSave.cfg.endId);
}


