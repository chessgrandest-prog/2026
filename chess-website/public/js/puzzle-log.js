/* Remembers every puzzle attempt for the Stats and History tabs, and picks puzzles from one opening.
   Loaded before the main script, which calls puzLog() after each solve and miss, and puzOpenPick() for a chosen opening.

   Saved on this device, and synced with the account (private: no other player's page reads it):
     'chessfile.puz.log'  {a:[[id, minutes since 1970, 1 solved or 0 missed, puzzle rating, mode, themes, opening], ...], b:{id:[fen, moves]}}
        a holds the last LOG_MAX attempts, oldest first. Themes are two letters each, from LOG_THEMES. b holds the boards of the last LOG_BOARDS.
   Graveyard visits are not logged: seeing a puzzle for the second time would make the numbers look better than they are. */
const LOG_KEY = 'chessfile.puz.log', LOG_MAX = 2000, LOG_BOARDS = 60;
const LOG_KINDS = ['classic', 'rush', 'arm', 'surv', 'daily', 'battle', 'tour'];
// Only ever add to the end of this list: the saved letters are positions in it.
const LOG_THEMES = ('endgame middlegame opening mate mateIn1 mateIn2 mateIn3 mateIn4 fork kingsideAttack sacrifice advancedPawn defensiveMove pin rookEndgame discoveredAttack deflection quietMove attraction ' +
  'pawnEndgame hangingPiece backRankMate exposedKing promotion skewer queensideAttack bishopEndgame clearance queenEndgame intermezzo trappedPiece zugzwang knightEndgame attackingF2F7 queenRookEndgame ' +
  'capturingDefender doubleCheck smotheredMate interference xRayAttack hookMate enPassant arabianMate anastasiaMate killBoxMate dovetailMate bodenMate doubleBishopMate vukovicMate castling underPromotion ' +
  'discoveredCheck mateIn5 pillsburysMate operaMate epauletteMate cornerMate swallowstailMate').split(' ');
const logCode = i => (i < 36 ? '0' : '') + i.toString(36);
function logRead(){   // read fresh each time, because signing in can replace it
  const d = lsGet(LOG_KEY, null);
  return d && Array.isArray(d.a) && d.b && typeof d.b === 'object' ? {a:d.a.filter(x => Array.isArray(x) && x.length > 5), b:d.b} : {a:[], b:{}};
}
function logAttempts(){
  return logRead().a.map(([id, t, ok, rating, kind, th, open]) => ({id, at:t * 60000, ok:!!ok, rating:+rating || 0, kind:LOG_KINDS[kind] || 'classic',
    themes:(String(th).match(/../g) || []).map(x => LOG_THEMES[parseInt(x, 36)]).filter(Boolean), open:open || ''}));
}
function puzLog(p, ok){
  if (!p || !p.id || puzKind === 'grave') return;
  const d = logRead();
  d.a.push([p.id, Math.round(Date.now() / 60000), ok ? 1 : 0, p.rating, Math.max(0, LOG_KINDS.indexOf(puzKind)), p.themes.map(t => LOG_THEMES.indexOf(t)).filter(i => i >= 0).map(logCode).join(''), p.open || '']);
  d.b[p.id] = [p.fen, p.moves.join(' ')];
  d.a = d.a.slice(-LOG_MAX);
  const keep = new Set(d.a.slice(-LOG_BOARDS).map(x => x[0]));
  for (const id of Object.keys(d.b)) if (!keep.has(id)) delete d.b[id];
  lsSet(LOG_KEY, d);
}

// ----- puzzles from one opening: public/puzzles/openings, made by get-opening-puzzles.py -----
let puzOpen = null;   // {id, name, v: number of the variation or -1, label}, for Classic puzzles. Kept until a theme or "Mixed puzzles" is picked.
const openFiles = new Map();
function openGet(file, read){   // a failed download is tried again next time
  if (!openFiles.has(file)) openFiles.set(file, fetch('puzzles/openings/' + file).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return read(r); }).catch(e => { openFiles.delete(file); throw e; }));
  return openFiles.get(file);
}
const openIndex = () => openGet('index.json', r => r.json());
const openList = id => openGet(id + '.txt', async r => (await r.text()).split('\n').filter(Boolean).map(line => {
  const [pid, fen, moves, rating, themes, vars] = line.split('|');
  return {id:pid, fen, moves:moves.split(' '), rating:+rating, themes:themes.split(' '), remote:true, open:id, vars:(vars || '').split(' ').filter(Boolean).map(Number)};
}));
async function puzOpenPick(lo, hi){
  const o = puzOpen, all = (await openList(o.id)).filter(p => o.v < 0 || p.vars.includes(o.v)), mid = hi >= 9999 ? lo + 300 : (lo + hi) / 2;
  let left = all.filter(p => !puzSeen.has(p.id));
  if (!left.length){ all.forEach(p => puzSeen.delete(p.id)); left = all; }   // every one has been shown: start over
  const band = left.filter(p => p.rating >= lo && p.rating <= hi);
  return puzValid(band.length ? band : left.sort((a, b) => Math.abs(a.rating - mid) - Math.abs(b.rating - mid)).slice(0, 8));
}
function puzMixed(){   // back to puzzles of every kind
  puzOpen = null; themeSel.value = ''; themeSel.dispatchEvent(new Event('change', {bubbles:true}));
}
