// What achievements need to know beyond finished games: tournaments, and what the browser saves to the account.
// Everything in savedStats comes from the player's own browser and can be faked, so those achievements give no XP.
import { standings, puzzleTable } from './tour-rules.js';
import { bestRun } from './streak.js';

const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const list = v => (Array.isArray(v) ? v : []);
const num = v => (Number.isFinite(+v) ? +v : 0);
const count = (o, ok) => Object.entries(obj(o)).filter(([k, v]) => v && ok(v, k)).length;

export const SAVED = ['chessfile.puz', 'chessfile.puz.daily', 'chessfile.train', 'chessfile.modes', 'chessfile.bot', 'chessfile.reviews', 'chessfile.streak'];
export function savedStats(rows) {
  const kv = {};
  for (const r of rows) try { kv[r.k] = JSON.parse(r.v); } catch (e) {}
  const puz = obj(kv['chessfile.puz']), train = obj(kv['chessfile.train']), modes = obj(kv['chessfile.modes']);
  // blunders: b and k in each saved game, see blunders() in public/js/game-review.js. The quick check after a game counts here
  const games = list(kv['chessfile.reviews']).filter(x => x && Number.isInteger(x.b) && x.b >= 0 && x.b < 200), saw = c => games.filter(x => typeof x.k === 'string' && x.k.includes(c)).length;
  const reviews = list(kv['chessfile.reviews']).filter(x => x && x.full === 1);   // whole reviews, not the quick check after a game
  return {
    solved: num(puz.solved), streak: num(puz.best),
    daily: count(kv['chessfile.puz.daily'], () => true),
    ends: count(train.end, (v, k) => !k.startsWith('own-') && num(v.solved) > 0),   // the site's own endgames, not the ones a player added
    lines: count(train.opn, (v, k) => !k.startsWith('own/') && num(v.c) > 0),
    exams: count(train.test, v => v[0] === 1),
    rules: count(train.rules, () => true),
    plans: count(train.now, v => num(v[0]) > 0),
    speedrun: count(modes.speed, v => num(v.n) > 0),
    ontime: list(obj(modes.time).w).reduce((s, n) => s + num(n), 0),
    knight: num(obj(modes.knight).best), judge: num(obj(modes.win).best),
    granny: num(obj(obj(kv['chessfile.bot']).crowns).granny),
    crowns: count(obj(kv['chessfile.bot']).crowns, v => v === 1 || v === 2),
    reviews: reviews.length, accuracy: reviews.reduce((m, x) => Math.max(m, num(x.a)), 0),
    blunders: games.reduce((s, x) => s + x.b, 0), blunderMost: games.reduce((m, x) => Math.max(m, x.b), 0),
    blunderQueen: saw('q'), blunderEarly: saw('o'), blunderRow: saw('r'), blunderThrow: saw('t'), blunderBack: saw('a'), blunderWin: saw('w'), blunderNone: saw('n'),
    days: bestRun(kv['chessfile.streak'])
  };
}

// Finished tournaments and puzzle races, the newest 30. A place counts from four people who really played.
const CROWD = 4, REAL = new Set(['played', 'left', 'argued', 'link', 'set']);
export async function tourStats(db, uid, withHaunts) {
  const out = { tours: 0, tourWins: 0, tourLast: 0, hosted: 0 };
  // a tournament in which one of your own games was tampered with counts for nothing
  const clean = 'AND NOT EXISTS (SELECT 1 FROM haunts h JOIN tour_games x ON x.gid = h.gid WHERE x.tour_id = t.id AND (x.white_id = ?1 OR x.black_id = ?1))';
  const tours = (await withHaunts(clean, extra => db.prepare(`SELECT t.id, t.kind, t.owner FROM tours t WHERE t.status = 'done' AND t.kind IN ('round', 'arena', 'puzzle')
    AND (t.owner = ?1 OR t.id IN (SELECT tour_id FROM tour_players WHERE user_id = ?1)) ${extra} ORDER BY t.ended DESC LIMIT 30`).bind(uid).all())).results;
  if (!tours.length) return out;
  const some = tours.map(() => '?').join(), ids = tours.map(t => t.id);
  const races = tours.filter(t => t.kind === 'puzzle').map(t => t.id);
  const [ps, gs, ss] = await Promise.all([
    db.prepare(`SELECT tour_id, user_id, joined, gone FROM tour_players WHERE tour_id IN (${some})`).bind(...ids).all(),
    db.prepare(`SELECT tour_id, round, white_id, black_id, paired, res, how, ended FROM tour_games WHERE tour_id IN (${some}) AND res IS NOT NULL`).bind(...ids).all(),
    races.length ? db.prepare(`SELECT * FROM tour_solves WHERE tour_id IN (${races.map(() => '?').join()})`).bind(...races).all().catch(() => ({ results: [] })) : { results: [] }
  ]);
  for (const t of tours) {
    const players = ps.results.filter(p => p.tour_id === t.id), games = gs.results.filter(g => g.tour_id === t.id);
    const race = t.kind === 'puzzle' && puzzleTable(players, ss.results.filter(s => s.tour_id === t.id)).filter(r => r.n);   // who tried at least one puzzle
    const played = new Set(race ? race.map(r => r.uid) : games.filter(g => REAL.has(g.how)).flatMap(g => [g.white_id, g.black_id]));
    const crowd = played.size >= CROWD, me = players.find(p => p.user_id === uid);
    if (t.owner === uid && crowd) out.hosted++;
    if (!me || me.gone || !played.has(uid)) continue;
    out.tours++;
    if (!crowd) continue;
    const table = race || standings(t, players.filter(p => p.gone < 2 || played.has(p.user_id)), games).filter(r => played.has(r.uid)), mine = table.find(r => r.uid === uid);
    if (mine.place === 1) out.tourWins++; else if (mine.place === table[table.length - 1].place) out.tourLast++;
  }
  return out;
}
