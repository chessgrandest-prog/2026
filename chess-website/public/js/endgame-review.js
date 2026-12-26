// After a failed endgame: find the move that threw it away, go back to it, and show what would have worked.
// The answer comes from the Lichess endgame tablebase (only the position is sent). Without it, the site's own engine decides.
const TR_TB = 'https://tablebase.lichess.ovh/standard?fen=';

// Is this position, with the player to move, still good enough for the goal? moves: the good moves in UCI form, best first (null if unknown).
async function trRevLook(s, goal){
  const f = toFen(s).split(' '), fen = f.slice(0, 4).join(' ') + ' 0 1';
  if (s.b.filter(Boolean).length <= 7){
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch(TR_TB + encodeURIComponent(fen), {signal:ctl.signal, credentials:'omit', referrerPolicy:'no-referrer'});
      const d = r.ok ? await r.json() : null; clearTimeout(to);
      const mine = c => goal === 'draw' ? !/loss$/.test(c) || c === 'blessed-loss' : /win$/.test(c) && c !== 'cursed-win';
      const theirs = c => goal === 'draw' ? !/win$/.test(c) || c === 'cursed-win' : /loss$/.test(c) && c !== 'blessed-loss';   // after my move it is the computer's turn
      if (d && d.category && d.category !== 'unknown') return {ok:mine(d.category), moves:d.moves.filter(m => theirs(m.category)).map(m => m.uci), all:d.moves};
    } catch (e) {}
  }
  let score = 0;
  const u = await trBest(fen, 600, v => { score = v; });
  return {ok:goal === 'draw' ? score > -400 : score >= 60, moves:u ? [u] : null, all:null};
}

async function trEndReview(en){
  const rv = en.rev = {state:'look', arrows:[]}, live = () => TR.E === en && en.rev === rv && mode === 'train';
  const goal = en.pos.goal, t0 = performance.now(), mine = [];
  log.forEach((e, j) => { if (e.prev.turn === en.side) mine.push(j); });
  const hist = log.slice(), sanOf = (s, u) => { const L = genLegal(s), m = L.find(x => uci(x) === u); return m ? toSAN(s, m, L) : u; };
  try {
    // The start is good and the end is not, so halving the gap always lands on a move that turned one into the other.
    let lo = 0, hi = mine.length, at = null;
    while (hi - lo > 1){
      const mid = (lo + hi) >> 1, r = await trRevLook(hist[mine[mid]].prev, goal);
      if (!live()) return;
      if (r.ok){ lo = mid; at = r; } else hi = mid;
    }
    if (!at) at = await trRevLook(hist[mine[lo]].prev, goal);
    if (!live()) return;
    const last = lo === mine.length - 1, foe = en.side === 'w' ? 'Black' : 'White';
    if (last && /fifty/.test(en.res.why)){
      rv.state = 'slow'; rv.text = ['You never threw the win away. You were just too slow: fifty moves went by with no capture and no pawn move.'];
      TR.rev++; update(); return;
    }
    const j = mine[lo], e = hist[j], bad = uci(e.move), good = (at.moves || []).filter(u => u !== bad), names = good.slice(0, 3).map(u => sanOf(e.prev, u));
    const hit = at.all && at.all.find(m => m.uci === bad), n = 'Move ' + (lo + 1) + ', ' + e.san + ',';
    const mate = hit && hit.dtm ? ' (mate in ' + Math.ceil(Math.abs(hit.dtm) / 2) + ' with best play)' : '';
    const text = [];
    if (last && /repetition/.test(en.res.why)) text.push('You were still winning, but ' + e.san + ' led to the same position for the third time, and that is a draw.');
    else if (last && /Stalemate/.test(en.res.why) && log.length === j + 1) text.push('You were winning, but ' + e.san + ' leaves the king with no legal move and not in check. That is stalemate, so a draw.');
    else if (goal === 'draw') text.push('Before it, the game was a draw. After it, ' + foe + ' wins' + mate + '.');
    else text.push('Before it, you were winning. After it, ' + (hit && /win$/.test(hit.category) && hit.category !== 'cursed-win' ? foe + ' wins' + mate + '.' : 'the win is gone.'));
    const did = goal === 'draw' ? 'held the draw' : 'kept the win', would = goal === 'draw' ? 'have held the draw' : 'have kept the win';
    if (names.length && !at.all) text.push(names[0] + ' was the better move.');
    else if (good.length === 1) text.push('Only ' + names[0] + ' ' + did + '.');
    else if (good.length > 3) text.push(names[0] + ' was best. ' + (good.length - 1) + ' other moves would also ' + would + '.');
    else if (good.length) text.push(names.slice(0, -1).join(', ') + ' or ' + names[names.length - 1] + ' would ' + would + '.');
    const next = hist.slice(j + 1, j + 6).map(x => x.san);
    if (next.length) text.push('What happened next: ' + next.join(' ') + (hist.length > j + 6 ? ' \u2026' : ''));
    await new Promise(r => setTimeout(r, Math.max(0, 1500 - (performance.now() - t0))));   // time to see how it ended
    if (!live()) return;
    undoPlies(log.length - j);
    en.moves = lo; en.from = lo;
    rv.state = 'show'; rv.text = text; rv.head = n + ' was the mistake';
    rv.arrows = [{from:e.move.from, to:e.move.to, color:'#d9534f'}];
    if (good.length) rv.arrows.push({from:uciSq(good[0], 0), to:uciSq(good[0], 2), color:'#4caf6a'});
    TR.rev++; trSetStatus(rv.head + '.', 'warn'); update();
  } catch (err) { if (live()){ rv.state = 'none'; TR.rev++; update(); } }
}
function trEndRetry(){   // play on from the position before the mistake
  const en = TR.E; if (!en || !en.done || !en.rev || en.rev.state !== 'show') return;
  en.done = false; en.res = null; en.rev = null; en.busy = false; en.score = 0; TR.rev++;
  trSetStatus(trGoalText(en.pos) + '.'); update();
}
function trRevInto(w){   // the explanation, for the side panel and (on phones) under the board
  const rv = TR.E && TR.E.rev; if (!rv) return;
  if (rv.state === 'look') w.appendChild(E('p', 'trDesc', 'Finding the move that went wrong\u2026'));
  if (rv.head) w.appendChild(E('p', 'trStat trRevHead', rv.head));
  for (const t of rv.text || []) w.appendChild(E('p', 'trDesc', t));
  if (rv.state === 'show') w.appendChild(E('p', 'trDesc', 'Red is your move, green is the better one.'));
}
function trRevPad(pad){
  if (!TR.E || !TR.E.done || !TR.E.rev) return;
  const d = E('div', 'trRevPad'); pad.appendChild(d); trRevInto(d);   // the buttons come from the panel's first row, which phones also show under the board
}
