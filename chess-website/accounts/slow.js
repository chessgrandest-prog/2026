// Take-your-time games: friends play with a day or more per move, and never have to be online together.
// Unlike the live games, these live on the server: it knows every move, checks it, and says when a game is over.
// They are always casual. There is no timer: whoever looks first at a game whose time ran out settles it.
import '../public/js/deal-rules.js';
import { fromFen, toFen, makeMove, genLegal, inCheck, toSAN, posKey, insufficient, uci, mates } from './chess-rules.js';
import { gameFinished } from './progress.js';

const D = globalThis.blDealRules, DAY = 864e5, DAYS = new Set([1, 2, 3, 7]), GAMES = new Set(['std', 'odds', 'army']);
const MOST_GAMES = 20, MOST_ASKED = 3, ASK_DAYS = 14, MAX_PLY = 600, ID = /^[a-z2-9]{10}$/, LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const no = (error, status = 400) => json({ error }, status);
const noTable = e => /no such table: slow_games/.test(String(e && e.message));
const random = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => LETTERS[x % LETTERS.length]).join('');
const changed = r => !!r.meta && r.meta.changes === 1;
const optsOf = g => { try { return JSON.parse(g.opts) || {}; } catch (e) { return {}; } };
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const COLUMNS = `SELECT s.*, f.display AS fname, t.display AS tname FROM slow_games s LEFT JOIN users f ON f.id = s.from_id LEFT JOIN users t ON t.id = s.to_id`;

async function tell(env, to, msg) {   // a nudge over the live connection: the page then asks for the news itself
  if (!env.HUB) return;
  try { await env.HUB.get(env.HUB.idFromName('hub')).fetch('https://hub/admin/send', { method: 'POST', body: JSON.stringify({ to: [to], msg: { t: 'slow', ...msg } }) }); } catch (e) {}
}

// ----- the end of a game -----
// moves and position are what the ending is about: when somebody moved in the meantime, nothing happens and false comes back
async function finish(env, g, res, how, now) {
  const got = await env.DB.prepare("UPDATE slow_games SET status = 'done', res = ?, how = ?, ended = ?, draw_by = NULL WHERE id = ? AND status = 'on' AND ply = ?").bind(res, how, now, g.id, g.ply).run();
  if (!changed(got)) return false;
  const sans = g.sans ? g.sans.split(' ') : [], white = g.white_id === g.from_id ? g.fname : g.tname, black = g.white_id === g.from_id ? g.tname : g.fname;
  let n = +g.start.split(' ')[5] || 1, text = '', turn = g.start.split(' ')[1];
  sans.forEach((s, i) => { text += turn === 'w' ? n + '. ' : i ? '' : n + '... '; text += s + ' '; if (turn === 'b') n++; turn = turn === 'w' ? 'b' : 'w'; });
  const tag = (k, v) => `[${k} "${v}"]\n`, date = new Date(g.created).toISOString().slice(0, 10).replace(/-/g, '.');
  const pgn = tag('Event', 'Blunderland take-your-time game') + tag('Date', date) + tag('White', white || 'Deleted player') + tag('Black', black || 'Deleted player') + tag('Result', res) +
    (g.start === START ? '' : tag('SetUp', 1) + tag('FEN', g.start)) + '\n' + text + res;
  await env.DB.prepare("INSERT OR IGNORE INTO games (gid, kind, cls, white_id, black_id, w_res, b_res, pgn, tc_min, tc_inc, plies, created, status, rated) VALUES (?, 'chess', 'v_slow', ?, ?, ?, ?, ?, 0, 0, ?, ?, 'final', 0)")
    .bind('slow' + g.id, g.white_id, g.black_id, res, res, pgn.slice(0, 20000), g.ply, now).run();
  await gameFinished(env.DB, [g.white_id, g.black_id], now);
  return true;
}
const callOff = async (env, g, now) => changed(await env.DB.prepare("UPDATE slow_games SET status = 'off', ended = ? WHERE id = ? AND status = ? AND ply = ?").bind(now, g.id, g.status, g.ply).run());

// Time ran out? A game in which not both have moved was never really a game.
async function overdue(env, g, now) {
  if (g.status !== 'on' || now <= g.deadline) return false;
  if (g.ply < 2) return callOff(env, g, now);
  const white = g.turn_id === g.white_id, winner = g.fen.split(' ')[0].replace(white ? /[^a-z]/g : /[^A-Z]/g, '');
  return finish(env, g, winner.length < 2 ? '1/2-1/2' : white ? '0-1' : '1-0', 'time', now);   // a lonely king can't win, not even on time
}
const one = (db, id) => db.prepare(COLUMNS + ' WHERE s.id = ?').bind(id).first();

// ----- what a player gets to see -----
function view(g, me, full) {
  const mine = g.from_id === me, opts = optsOf(g), out = {
    id: g.id, status: g.status, opp: (mine ? g.tname : g.fname) || 'Deleted player', mine, days: g.days, game: g.game, created: g.created, moved: g.moved
  };
  if (g.game === 'odds') { out.give = opts.give; out.helped = (opts.help === 'from') === mine; }   // helped: this player gets the head start
  if (g.game === 'army') out.points = opts.points;
  if (g.status === 'asked') { out.color = g.side === 'r' ? 'r' : (g.side === 'w') === mine ? 'w' : 'b'; out.until = g.created + ASK_DAYS * DAY; return out; }
  if (!g.start) return out;
  Object.assign(out, { color: g.white_id === me ? 'w' : 'b', fen: g.fen, last: g.moves.slice(-5).trim(), ply: g.ply, turn: g.status === 'on' && g.turn_id === me, deadline: g.deadline });
  if (g.draw_by) out.draw = g.draw_by === me ? 'mine' : 'theirs';
  if (g.status === 'done') Object.assign(out, { res: g.res, how: g.how, ended: g.ended, gid: 'slow' + g.id });
  if (full) Object.assign(out, { start: g.start, moves: g.moves, sans: g.sans });
  return out;
}

async function list(env, me, now) {
  const db = env.DB;
  await db.prepare("DELETE FROM slow_games WHERE (from_id = ?1 OR to_id = ?1) AND (status = 'asked' AND created < ?2 OR status = 'off' AND created < ?3)").bind(me, now - ASK_DAYS * DAY, now - 30 * DAY).run();
  const read = async () => (await db.prepare(COLUMNS + " WHERE (s.from_id = ?1 OR s.to_id = ?1) AND s.status IN ('asked', 'on') ORDER BY s.moved DESC").bind(me).all()).results;
  let open = await read(), late = false;
  for (const g of open) if (await overdue(env, g, now)) { late = true; await tell(env, g.from_id === me ? g.to_id : g.from_id, { id: g.id, what: 'end' }); }
  if (late) open = await read();
  const done = (await db.prepare(COLUMNS + " WHERE (s.from_id = ?1 OR s.to_id = ?1) AND s.status = 'done' ORDER BY s.ended DESC LIMIT 12").bind(me).all()).results;
  return json({ now, games: open.map(g => view(g, me)), done: done.map(g => view(g, me)) });
}

// ----- asking a friend -----
async function create(env, user, b, now) {
  const db = env.DB, name = String(b.to || '').trim().toLowerCase(), side = ['w', 'b', 'r'].includes(b.side) ? b.side : 'r', game = b.game || 'std';
  if (!DAYS.has(b.days) || !GAMES.has(game)) return no('Bad request.');
  const to = /^[a-z0-9_]{3,20}$/.test(name) && await db.prepare('SELECT u.id, u.display FROM users u JOIN friends f ON f.friend_id = u.id WHERE u.username = ? AND f.user_id = ?').bind(name, user.id).first();
  if (!to || to.id === user.id) return no('You can only play these games with friends.', 404);
  const opts = {}; let army = null;
  if (game === 'odds') {
    if (!Object.hasOwn(D.GIVE, b.give) || b.give === 'none') return no('Bad request.');
    opts.give = b.give; opts.help = b.help === 'me' ? 'from' : 'to';
  }
  if (game === 'army') {
    if (!D.POINTS.includes(b.points)) return no('Bad request.');
    const wrong = D.problem(b.army, b.points); if (wrong) return no(wrong);
    opts.points = b.points; army = b.army;
  }
  const count = await db.prepare(`SELECT SUM(from_id = ?1 OR to_id = ?1) AS me, SUM(from_id = ?2 OR to_id = ?2) AS them, SUM(from_id = ?1 AND to_id = ?2 AND status = 'asked') AS asked
    FROM slow_games WHERE status IN ('asked', 'on') AND (from_id IN (?1, ?2) OR to_id IN (?1, ?2))`).bind(user.id, to.id).first();
  if (count.me >= MOST_GAMES) return no(`${MOST_GAMES} games at once is the limit. Finish one first.`, 409);
  if (count.them >= MOST_GAMES) return no(`${to.display} has their hands full: ${MOST_GAMES} games at once is the limit.`, 409);
  if (count.asked >= MOST_ASKED) return no(`${to.display} still has ${MOST_ASKED} challenges from you to answer.`, 409);
  const id = random(10);
  await db.prepare("INSERT INTO slow_games (id, from_id, to_id, side, days, game, opts, army, status, created, moved) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'asked', ?, ?)")
    .bind(id, user.id, to.id, side, b.days, game, JSON.stringify(opts), army, now, now).run();
  await tell(env, to.id, { id, what: 'ask', from: user.display });
  return json({ id });
}

async function accept(env, user, g, b, now) {
  const opts = optsOf(g), side = g.side === 'r' ? (crypto.getRandomValues(new Uint8Array(1))[0] & 1 ? 'w' : 'b') : g.side, white = side === 'w' ? g.from_id : g.to_id, black = side === 'w' ? g.to_id : g.from_id;
  let start = START;
  if (g.game === 'odds') start = D.odds(opts.give, (opts.help === 'from') === (side === 'w') ? 'w' : 'b');
  if (g.game === 'army') {
    const wrong = D.problem(b.army, opts.points); if (wrong) return no(wrong);
    start = side === 'w' ? D.armies(g.army, b.army, mates) : D.armies(b.army, g.army, mates);
  }
  const first = start.split(' ')[1] === 'w' ? white : black;
  const got = await env.DB.prepare("UPDATE slow_games SET status = 'on', white_id = ?, black_id = ?, start = ?, fen = ?, turn_id = ?, deadline = ?, moved = ? WHERE id = ? AND status = 'asked'")
    .bind(white, black, start, start, first, now + g.days * DAY, now, g.id).run();
  if (!changed(got)) return no('This challenge is gone.', 409);
  await tell(env, g.from_id, { id: g.id, what: 'start', from: user.display });
  return null;
}

// ----- playing -----
async function move(env, user, g, b, now) {
  if (g.turn_id !== user.id) return no('It is not your move.', 409);
  if (b.ply !== g.ply) return no('The game has moved on. Have another look.', 409);   // a page that slept through a move
  let s = fromFen(g.start); const seen = {}, note = () => { const k = posKey(s); return seen[k] = (seen[k] || 0) + 1; };
  note();
  for (const m of g.moves ? g.moves.split(' ') : []) { s = makeMove(s, known(s, m)); note(); }
  const legal = genLegal(s), m = legal.find(x => uci(x) === b.move); if (!m) return no('That move is not allowed.');
  const san = toSAN(s, m, legal); s = makeMove(s, m);
  const times = note(), left = genLegal(s).length, opp = user.id === g.white_id ? g.black_id : g.white_id;
  const next = { ...g, moves: (g.moves + ' ' + b.move).trim(), sans: (g.sans + ' ' + san).trim(), ply: g.ply + 1, fen: toFen(s) };
  const got = await env.DB.prepare(`UPDATE slow_games SET moves = ?, sans = ?, ply = ?, fen = ?, turn_id = ?, deadline = ?, moved = ?, draw_by = CASE WHEN draw_by = ? THEN draw_by END WHERE id = ? AND status = 'on' AND ply = ?`)
    .bind(next.moves, next.sans, next.ply, next.fen, opp, now + g.days * DAY, now, user.id, g.id, g.ply).run();
  if (!changed(got)) return no('The game has moved on. Have another look.', 409);
  const win = user.id === g.white_id ? '1-0' : '0-1', half = '1/2-1/2';
  const end = !left ? inCheck(s) ? [win, 'mate'] : [half, 'stalemate'] : insufficient(s.b) ? [half, 'material'] : times >= 3 ? [half, 'repetition'] : s.half >= 100 || next.ply >= MAX_PLY ? [half, 'fifty'] : null;
  if (end) await finish(env, next, end[0], end[1], now);
  await tell(env, opp, { id: g.id, what: end ? 'end' : 'move', from: user.display, san });
  return null;
}
// a move that was checked when it was played, so there is no need to look for all legal ones again
const square = t => (8 - t[1]) * 8 + 'abcdefgh'.indexOf(t[0]);
function known(s, m) {
  const from = square(m), to = square(m.slice(2)), piece = s.b[from], pawn = piece === 'P' || piece === 'p', x = { from, to, piece };
  if (s.b[to]) x.cap = s.b[to];
  if (m[4]) x.promo = m[4];
  if (pawn && !x.cap && (from & 7) !== (to & 7)) { x.ep = true; x.cap = piece === 'P' ? 'p' : 'P'; }
  if (pawn && Math.abs(from - to) === 16) x.dbl = true;
  if ((piece === 'K' || piece === 'k') && Math.abs(from - to) === 2) x.castle = to > from ? 'K' : 'Q';
  return x;
}

async function act(env, user, id, what, b, now) {
  const g = await one(env.DB, id), me = user.id;
  if (!g || g.from_id !== me && g.to_id !== me) return no('That game does not exist.', 404);
  const opp = g.from_id === me ? g.to_id : g.from_id, gone = () => no('This challenge is gone.', 409);
  let bad = null;
  if (await overdue(env, g, now)) { await tell(env, opp, { id, what: 'end' }); return no('Too late: the time for this move ran out.', 409); }
  if (what === 'accept' || what === 'decline') {
    if (g.status !== 'asked' || g.to_id !== me || g.created < now - ASK_DAYS * DAY) return gone();
    if (what === 'accept') bad = await accept(env, user, g, b, now);
    else if (await callOff(env, g, now)) await tell(env, opp, { id, what: 'no', from: user.display }); else return gone();
  } else if (what === 'withdraw') {
    if (g.status !== 'asked' || g.from_id !== me || !await callOff(env, g, now)) return gone();
    await tell(env, opp, { id, what: 'off' });
  } else {
    if (g.status !== 'on') return no('This game is over.', 409);
    if (what === 'move') bad = await move(env, user, g, b, now);
    else if (what === 'resign') {   // before both have moved there is nothing to lose
      const ok = g.ply < 2 ? await callOff(env, g, now) : await finish(env, g, me === g.white_id ? '0-1' : '1-0', 'resign', now);
      if (!ok) return no('The game has moved on. Have another look.', 409);
      await tell(env, opp, { id, what: 'end', from: user.display });
    } else if (what === 'draw') {
      if (g.draw_by && g.draw_by !== me) { if (await finish(env, g, '1/2-1/2', 'agreed', now)) await tell(env, opp, { id, what: 'end', from: user.display }); }
      else if (g.ply >= 2 && !g.draw_by && changed(await env.DB.prepare("UPDATE slow_games SET draw_by = ? WHERE id = ? AND status = 'on' AND draw_by IS NULL AND ply = ?").bind(me, id, g.ply).run())) await tell(env, opp, { id, what: 'draw', from: user.display });
    } else return null;
  }
  return bad || json({ now, game: view(await one(env.DB, id), me, true) });
}

// called when an account is deleted: running games are won by the other player, without going into the history
export async function slowForget(db, uid, now) {
  try {
    await db.batch([
      db.prepare("DELETE FROM slow_games WHERE (from_id = ?1 OR to_id = ?1) AND status IN ('asked', 'off')").bind(uid),
      db.prepare("UPDATE slow_games SET status = 'done', how = 'gone', ended = ?2, draw_by = NULL, res = CASE WHEN white_id = ?1 THEN '0-1' ELSE '1-0' END WHERE (from_id = ?1 OR to_id = ?1) AND status = 'on'").bind(uid, now)
    ]);
  } catch (e) { if (!noTable(e)) throw e; }
}

// returns a Response for /api/slow..., or null when the path isn't ours
export async function handleSlow(req, env, user, path, body, now) {
  try {
    const [, , , id, what] = path.split('/'), get = req.method === 'GET', post = req.method === 'POST';
    if (!id) return get ? await list(env, user.id, now) : post ? await create(env, user, await body(req) || {}, now) : null;
    if (!ID.test(id)) return no('That game does not exist.', 404);
    if (post && what) return await act(env, user, id, what, await body(req) || {}, now);
    if (!get || what) return null;
    let g = await one(env.DB, id);
    if (!g || g.from_id !== user.id && g.to_id !== user.id) return no('That game does not exist.', 404);
    if (await overdue(env, g, now)) g = await one(env.DB, id);
    return json({ now, game: view(g, user.id, true) });
  } catch (e) { if (noTable(e)) return no('Take-your-time games are not switched on yet: accounts/slow.sql still has to be run on the database.', 503); throw e; }
}
