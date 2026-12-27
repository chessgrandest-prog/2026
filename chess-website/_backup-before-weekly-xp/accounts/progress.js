// Achievements, XP, rank titles and leaderboards.
// XP has three parts, because the server can check some things better than others:
//   online_xp  worked out from finished online games, which both players had to agree on
//   ach_xp     from achievements the server can check
//   solo_xp    puzzles, timed runs and computer games. The browser reports these, so they are capped per day.
import { isClass } from './games.js';
import { haunted } from './admin.js';

export const SOLO_CAP = 200;          // most solo XP in one day (UTC)
export const SAME_OPP = 5;            // games against one opponent that give XP in one day
const BOARD_GAMES = 5;                // rated games needed to be on a rating leaderboard
const BOARD_SIZE = 50;
const DAY = 864e5;
const MIN_MS_PER_PUZZLE = 1000;       // a run that solved puzzles faster than this is not believed
const RUN_KINDS = new Set(['rush', 'arm', 'arm2', 'arm3', 'surv']);   // arm2 and arm3 = Armageddon with mate in 2 or 3, surv = Borrowed Time
const RUN_MINS = [0, 1, 2, 3, 5];     // 0 = no time limit, Puzzle Rush only
// Borrowed Time (kept as 1 minute, 3 strikes) lasts as long as the solves pay for: SURV in public/js/puzzle-extra.js. The most a score can buy, in ms:
export function survMost(score) {
  let ms = 60e3 + score * 4e3;
  for (let k = 0; k < Math.floor(score / 5); k++) ms += Math.min(12e3, 6e3 + k * 2e3);
  return ms;
}

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
// the rest of the site keeps working if progress.sql has not been run yet
const orElse = async (fn, fallback) => {
  try { return await fn(); } catch (e) { if (/no such table/i.test(String(e && e.message))) return fallback; throw e; }
};
// run a query with a condition on one of the owner account's tables, or without it if admin.sql has not been run yet
const withTable = async (table, condition, run) => {
  try { return await run(condition); } catch (e) { if (new RegExp('no such table: (main\\.)?' + table, 'i').test(String(e && e.message))) return run(''); throw e; }
};

// ----- levels and rank titles -----
const TITLES = [
  [1, 'Professional Blunderer'], [3, 'Queen Donor'], [6, 'Hope Chess Enthusiast'], [10, 'Accidental Tactician'],
  [14, 'Fork Survivor'], [19, 'Certified Menace'], [24, 'Endgame Goblin'], [29, 'Clock Assassin'],
  [34, 'Self-Appointed Grandmaster'], [40, 'Stockfish\u2019s Nemesis']
];
export const xpForLevel = n => 50 * n * (n - 1);   // level 2 at 100 XP, 3 at 300, 10 at 4500, 40 at 78000
export function rankOf(xp) {
  let level = Math.floor((1 + Math.sqrt(1 + 4 * Math.max(0, xp) / 50)) / 2);
  const i = TITLES.findLastIndex(t => t[0] <= level), next = TITLES[i + 1];
  return { xp, level, title: TITLES[i][1], from: xpForLevel(level), to: xpForLevel(level + 1),
    next: next ? { level: next[0], title: next[1] } : null };
}

// ----- achievements -----
// s = everything the server knows about the player (see statsOf). No test = the browser reports it, so it gives no XP.
const A = (id, group, name, text, xp, test) => ({ id, group, name, text, xp, test });
export const ACHIEVEMENTS = [
  A('online1', 'Online', 'Contact With the Enemy', 'Finish an online game.', 25, s => s.n >= 1),
  A('win1', 'Online', 'Even a Broken Clock', 'Win an online game.', 50, s => s.w >= 1),
  A('win10', 'Online', 'Suspiciously Competent', 'Win 10 online games.', 100, s => s.w >= 10),
  A('win50', 'Online', 'Local Menace', 'Win 50 online games.', 250, s => s.w >= 50),
  A('win100', 'Online', 'Friendship Ender', 'Win 100 online games.', 500, s => s.w >= 100),
  A('lose10', 'Online', 'Professional Victim', 'Lose 10 online games.', 25, s => s.l >= 10),
  A('lose50', 'Online', 'Emotional Support Opponent', 'Lose 50 online games.', 50, s => s.l >= 50),
  A('draw1', 'Online', 'We Both Lost', 'Draw an online game.', 25, s => s.d >= 1),
  A('quick', 'Online', 'Blink and You\u2019re Mated', 'Win an online chess game in 10 moves or fewer.', 100, s => s.quick >= 1),
  A('giant', 'Online', 'David, but Petty', 'Beat someone rated at least 200 points above you.', 150, s => s.gap >= 200),
  A('fled', 'Online', 'They Fled', 'Win because your opponent left.', 25, s => s.fled >= 1),
  A('flee', 'Online', 'The Alt+F4 Gambit', 'Lose a game by leaving it. We saw that.', 0, s => s.flee >= 1),
  A('variants5', 'Online', 'Rules Are Suggestions', 'Finish online games in 5 different variants.', 100, s => s.variants >= 5),
  A('fps1', 'Online', 'Excessive Force', 'Win a game of FPS Chess online.', 50, s => s.fps >= 1),
  A('battle1', 'Online', 'Brain Go Brrr', 'Win a Puzzle Battle.', 50, s => s.battle >= 1),
  A('four1', 'Online', 'Last Idiot Standing', 'Finish first in an online 4-player game.', 75, s => s.four >= 1),
  A('r1400', 'Online', 'Above Average, Allegedly', 'Reach a 1400 rating after 10 or more rated games.', 150, s => s.rating >= 1400),
  A('r1600', 'Online', 'Insufferable at Parties', 'Reach a 1600 rating after 10 or more rated games.', 300, s => s.rating >= 1600),
  A('r1800', 'Online', 'Touch Grass Immediately', 'Reach an 1800 rating after 10 or more rated games.', 500, s => s.rating >= 1800),
  A('rush10', 'Puzzles', 'Caffeinated', 'Score 10 in a timed Puzzle Rush.', 50, s => s.rush >= 10),
  A('rush20', 'Puzzles', 'Overclocked', 'Score 20 in a timed Puzzle Rush.', 100, s => s.rush >= 20),
  A('rush30', 'Puzzles', 'Please Blink', 'Score 30 in a timed Puzzle Rush.', 200, s => s.rush >= 30),
  A('arm20', 'Puzzles', 'King Collector', 'Score 20 in Checkmate Armageddon.', 100, s => s.arm >= 20),
  // these come from the puzzle stats the browser saves to the account, so they give no XP
  A('puz10', 'Puzzles', 'Tactically Awake', 'Solve 10 puzzles.', 0, s => s.solved >= 10),
  A('puz100', 'Puzzles', 'Tactics Goblin', 'Solve 100 puzzles.', 0, s => s.solved >= 100),
  A('puz1000', 'Puzzles', 'Seek Help', 'Solve 1000 puzzles.', 0, s => s.solved >= 1000),
  A('streak10', 'Puzzles', 'Briefly a Genius', 'Solve 10 puzzles in a row.', 0, s => s.streak >= 10),
  A('holyhell', 'Feats', 'Holy Hell', 'Capture en passant.', 0),
  A('underpromo', 'Feats', 'Power Move, Zero Thought', 'Promote a pawn to something other than a queen.', 0),
  A('pawnmate', 'Feats', 'Peasant Revolt', 'Give checkmate with a pawn.', 0),
  A('knightmate', 'Feats', 'Horse Crime', 'Give checkmate with a knight.', 0),
  A('fools', 'Feats', 'Speedrun, Wrong Category', 'Get checkmated within 10 moves.', 0),
  A('stalemate', 'Feats', 'Snatching Nothing From Victory', 'End a game in stalemate.', 0),
  A('maxbot', 'Feats', 'Pulled the Plug', 'Beat the computer on Maximum.', 0)
];
const BY_ID = new Map(ACHIEVEMENTS.map(a => [a.id, a]));

// Finished online games of one player. Very short games don't count, except battles, which have no moves.
// Games the owner account tampered with don't count either (see haunted() in admin.js).
const NOT_HAUNTED = 'AND NOT EXISTS (SELECT 1 FROM haunts WHERE haunts.gid = games.gid)';
const gamesSql = extra => `WITH mine AS (
  SELECT kind, cls, created, plies, reason, rated,
    CASE WHEN white_id = ?1 THEN black_id ELSE white_id END AS opp,
    CASE WHEN w_res = '1/2-1/2' THEN 'd' WHEN (w_res = '1-0') = (white_id = ?1) THEN 'w' ELSE 'l' END AS o,
    CASE WHEN white_id = ?1 THEN b_before - w_before ELSE w_before - b_before END AS gap
  FROM games WHERE status = 'final' AND (white_id = ?1 OR black_id = ?1) AND (kind = 'battle' OR plies >= CASE kind WHEN 'fps' THEN 4 ELSE 10 END) ${extra}
), g AS (SELECT *, ROW_NUMBER() OVER (PARTITION BY opp, created / ${DAY} ORDER BY created) AS nth FROM mine)
SELECT COUNT(*) AS n, SUM(o = 'w') AS w, SUM(o = 'd') AS d, SUM(o = 'l') AS l,
  SUM(CASE WHEN nth > ${SAME_OPP} THEN 0 WHEN o = 'w' THEN 50 WHEN o = 'd' THEN 30 WHEN reason = 'abandoned' THEN 0 ELSE 20 END) AS xp,
  SUM(o = 'w' AND kind = 'chess' AND cls NOT LIKE 'v\\_%' ESCAPE '\\' AND plies <= 20 AND reason IS NULL) AS quick,
  MAX(CASE WHEN o = 'w' AND rated = 1 THEN gap END) AS gap,
  SUM(o = 'w' AND reason = 'abandoned') AS fled, SUM(o = 'l' AND reason = 'abandoned') AS flee,
  COUNT(DISTINCT CASE WHEN cls LIKE 'v\\_%' ESCAPE '\\' THEN cls END) AS variants,
  SUM(o = 'w' AND kind = 'fps') AS fps, SUM(o = 'w' AND kind = 'battle') AS battle
FROM g`;
const FOUR = `WITH f AS (SELECT place, ROW_NUMBER() OVER (PARTITION BY created / ${DAY} ORDER BY created) AS nth FROM fp_seats WHERE user_id = ?1 AND rated = 1)
SELECT COUNT(*) AS n, SUM(place = 1) AS w, SUM(CASE WHEN nth > ${SAME_OPP} THEN 0 WHEN place = 1 THEN 60 WHEN place = 2 THEN 40 ELSE 20 END) AS xp FROM f`;

async function statsOf(db, uid) {
  const [g, f, rt, runs, puz] = await Promise.all([
    withTable('haunts', NOT_HAUNTED, extra => db.prepare(gamesSql(extra)).bind(uid).first()),
    orElse(() => db.prepare(FOUR).bind(uid).first(), {}),
    db.prepare('SELECT MAX(rating) AS r FROM ratings WHERE user_id = ? AND n >= 10').bind(uid).first(),
    db.prepare('SELECT kind, MAX(score) AS s FROM run_best WHERE user_id = ? AND mins > 0 GROUP BY kind').bind(uid).all(),
    db.prepare("SELECT v FROM kv WHERE user_id = ? AND k = 'chessfile.puz'").bind(uid).first()
  ]);
  const best = Object.fromEntries(runs.results.map(r => [r.kind, r.s]));
  let p = {}; try { p = JSON.parse(puz.v) || {}; } catch (e) {}
  return { ...g, n: g.n + (f.n || 0), w: (g.w || 0) + (f.w || 0), l: (g.l || 0) + (f.n || 0) - (f.w || 0), four: f.w || 0,
    variants: g.variants + (f.n ? 1 : 0), xp: (g.xp || 0) + (f.xp || 0), rating: rt.r || 0,
    rush: best.rush || 0, arm: best.arm || 0, solved: +p.solved || 0, streak: +p.best || 0 };
}

const totalOf = p => (p ? p.online_xp + p.ach_xp + p.solo_xp : 0);
const rowOf = (db, uid) => db.prepare('SELECT * FROM progress WHERE user_id = ?').bind(uid).first();

// bring a player's XP and achievements up to date. Running it again changes nothing.
async function refresh(db, uid, now) {
  const s = await statsOf(db, uid);
  const have = new Set((await db.prepare('SELECT id FROM achievements WHERE user_id = ?').bind(uid).all()).results.map(r => r.id));
  const add = ACHIEVEMENTS.filter(a => a.test && !have.has(a.id) && a.test(s));
  if (add.length) await db.batch(add.map(a => db.prepare('INSERT OR IGNORE INTO achievements (user_id, id, at) VALUES (?, ?, ?)').bind(uid, a.id, now)));
  let ach = 0; for (const id of [...have, ...add.map(a => a.id)]) ach += BY_ID.has(id) ? BY_ID.get(id).xp : 0;
  await db.prepare('INSERT INTO progress (user_id, online_xp, ach_xp) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET online_xp = MAX(online_xp, excluded.online_xp), ach_xp = excluded.ach_xp')
    .bind(uid, s.xp, ach).run();
}

// called when an online game becomes final. A problem here must never stop the game from counting.
export async function gameFinished(db, uids, now) {
  for (const uid of uids) if (uid > 0) { try { await refresh(db, uid, now); } catch (e) {} }
}

// level and title for a profile, or null
export const progressOf = (db, uid) => orElse(async () => {
  const [p, a] = await Promise.all([rowOf(db, uid), db.prepare('SELECT COUNT(*) AS c FROM achievements WHERE user_id = ?').bind(uid).first()]);
  return { ...rankOf(totalOf(p)), done: a.c, of: ACHIEVEMENTS.length };
}, null);

// called when a player deletes their account
export const progressForget = (db, uid) => orElse(() => db.batch(['progress', 'achievements', 'run_open', 'run_best']
  .map(t => db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(uid))), null);

// add solo XP, never past the daily cap. One statement, so two requests at once can't both take the last points
async function addSolo(db, uid, amount, now) {
  const day = Math.floor(now / DAY), before = await rowOf(db, uid);
  await db.prepare(`INSERT INTO progress (user_id, solo_xp, solo_day, solo_today) VALUES (?1, MIN(?2, ${SOLO_CAP}), ?3, MIN(?2, ${SOLO_CAP}))
    ON CONFLICT(user_id) DO UPDATE SET
      solo_xp = solo_xp + MIN(?2, ${SOLO_CAP} - CASE WHEN solo_day = ?3 THEN solo_today ELSE 0 END),
      solo_today = MIN(${SOLO_CAP}, ?2 + CASE WHEN solo_day = ?3 THEN solo_today ELSE 0 END),
      solo_day = ?3`).bind(uid, amount, day).run();
  const after = await rowOf(db, uid);
  return { gained: after.solo_xp - (before ? before.solo_xp : 0), today: after.solo_today, cap: SOLO_CAP, ...rankOf(totalOf(after)) };
}

async function overview(db, user, now) {
  await refresh(db, user.id, now);
  const [p, got] = await Promise.all([rowOf(db, user.id), db.prepare('SELECT id, at FROM achievements WHERE user_id = ?').bind(user.id).all()]);
  const at = Object.fromEntries(got.results.map(r => [r.id, r.at]));
  return json({ ...rankOf(totalOf(p)), board: !!p.board, today: p.solo_day === Math.floor(now / DAY) ? p.solo_today : 0, cap: SOLO_CAP,
    titles: TITLES.map(([level, title]) => ({ level, title })),
    achievements: ACHIEVEMENTS.map(a => ({ id: a.id, group: a.group, name: a.name, text: a.text, xp: a.xp, at: at[a.id] || null })) });
}

// ----- timed runs: the server keeps the start time, so a score needs a run that really took that long -----
async function runStart(db, uid, b, now) {
  const kind = String(b.kind || ''), mins = +b.mins, strikes = +b.strikes;
  if (!RUN_KINDS.has(kind) || !RUN_MINS.includes(mins) || (!mins && kind !== 'rush') || ![1, 3].includes(strikes) || (kind === 'surv' && (mins !== 1 || strikes !== 3))) return json({ error: 'This kind of run has no leaderboard.' }, 400);
  const id = crypto.randomUUID();
  await db.prepare('INSERT INTO run_open (user_id, id, kind, mins, strikes, started) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET id = excluded.id, kind = excluded.kind, mins = excluded.mins, strikes = excluded.strikes, started = excluded.started')
    .bind(uid, id, kind, mins, strikes, now).run();
  return json({ ok: true, id });
}
async function runEnd(db, uid, b, now) {
  const r = await db.prepare('SELECT * FROM run_open WHERE user_id = ? AND id = ?').bind(uid, String(b.id || '')).first();
  if (!r) return json({ error: 'That run is not open.' }, 409);
  const gone = await db.prepare('DELETE FROM run_open WHERE user_id = ? AND id = ?').bind(uid, r.id).run();   // each run counts once
  if (gone.meta.changes !== 1) return json({ error: 'That run is not open.' }, 409);
  const score = b.score, took = now - r.started;
  const late = took > (r.kind === 'surv' ? survMost(Math.max(0, +score || 0)) + 30e3 : r.mins ? r.mins * 60e3 + 30e3 : DAY);
  if (!Number.isInteger(score) || score < 0 || late || score * MIN_MS_PER_PUZZLE > took) return json({ error: 'That score could not be checked, so it was not saved.' }, 400);
  if (score) await db.prepare('INSERT INTO run_best (user_id, kind, mins, strikes, score, at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, kind, mins, strikes) DO UPDATE SET score = excluded.score, at = excluded.at WHERE excluded.score > run_best.score')
    .bind(uid, r.kind, r.mins, r.strikes, score, now).run();
  return json({ ok: true, ...(await addSolo(db, uid, r.kind === 'surv' ? 0 : score * 2, now)) });   // Borrowed Time already paid for every puzzle
}

// ----- leaderboards -----
async function board(db, user, url) {
  const q = k => String(url.searchParams.get(k) || ''), type = q('type'), me = user.id;
  let from, args;
  if (type === 'xp') { from = 'SELECT user_id, online_xp + ach_xp + solo_xp AS v FROM progress WHERE online_xp + ach_xp + solo_xp > 0'; args = []; }
  else if (type === 'rating' && isClass(q('cls'))) { from = `SELECT user_id, rating AS v FROM ratings WHERE cls = ? AND n >= ${BOARD_GAMES}`; args = [q('cls')]; }
  else if (type === 'run' && RUN_KINDS.has(q('kind'))) { from = 'SELECT user_id, score AS v FROM run_best WHERE kind = ? AND mins = ? AND strikes = ?'; args = [q('kind'), +q('mins') || 0, +q('strikes') || 3]; }
  else return json({ error: 'No such leaderboard.' }, 400);
  // friends already see each other's numbers. Everyone else is listed only if they chose to be.
  const who = q('scope') === 'friends'
    ? 'b.user_id = ? OR b.user_id IN (SELECT friend_id FROM friends WHERE user_id = ?)'
    : '(p.board = 1 OR b.user_id = ?) AND b.user_id NOT IN (SELECT blocked_id FROM blocks WHERE user_id = ? UNION SELECT user_id FROM blocks WHERE blocked_id = ?)';
  const real = 'AND b.user_id NOT IN (SELECT user_id FROM test_players)';   // the owner's test accounts are never listed
  const rows = (await withTable('test_players', real, extra => db.prepare(`SELECT * FROM (SELECT u.id, u.display AS name, b.v, RANK() OVER (ORDER BY b.v DESC) AS place, COALESCE(p.online_xp + p.ach_xp + p.solo_xp, 0) AS xp
      FROM (${from}) b JOIN users u ON u.id = b.user_id LEFT JOIN progress p ON p.user_id = b.user_id WHERE (${who}) ${extra})
    WHERE place <= ${BOARD_SIZE} OR id = ? ORDER BY place, name LIMIT ${BOARD_SIZE * 2}`)
    .bind(...args, ...(q('scope') === 'friends' ? [me, me] : [me, me, me]), me).all())).results;
  const mine = await rowOf(db, me);
  return json({ on: !!(mine && mine.board), need: BOARD_GAMES, rows: rows.map(r => {
    const k = rankOf(r.xp);
    return { place: r.place, name: r.name, value: r.v, level: k.level, title: k.title, me: r.id === me };
  }) });
}

// returns a Response for /api/progress... and /api/leaderboard, or null when the path isn't ours
export async function handleProgress(req, env, user, path, url, body, now) {
  const db = env.DB;
  return orElse(async () => {
    if (path === '/api/progress' && req.method === 'GET') return overview(db, user, now);
    if (path === '/api/leaderboard' && req.method === 'GET') return board(db, user, url);
    if (req.method !== 'POST') return null;
    const b = await body(req);
    if (!b) return json({ error: 'Bad request.' }, 400);
    if (path === '/api/progress/run/start') return runStart(db, user.id, b, now);
    if (path === '/api/progress/run/end') return runEnd(db, user.id, b, now);
    if (path === '/api/progress/solo') {
      const amount = b.kind === 'puzzle' ? 5 : b.kind === 'bot' ? (b.won ? 15 : 5) : 0;
      return amount ? json({ ok: true, ...(await addSolo(db, user.id, amount, now)) }) : json({ error: 'Bad request.' }, 400);
    }
    if (path === '/api/progress/feat') {   // seen by the browser only, so these never give XP
      if (b.gid && await haunted(db, String(b.gid))) return json({ ok: true });   // a haunted game earns nothing
      const ids = (Array.isArray(b.ids) ? b.ids : []).filter(id => BY_ID.has(id) && !BY_ID.get(id).test).slice(0, 10);
      if (ids.length) await db.batch(ids.map(id => db.prepare('INSERT OR IGNORE INTO achievements (user_id, id, at) VALUES (?, ?, ?)').bind(user.id, id, now)));
      return json({ ok: true });
    }
    if (path === '/api/progress/board') {
      await db.prepare('INSERT INTO progress (user_id, board) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET board = excluded.board').bind(user.id, b.on === true ? 1 : 0).run();
      return json({ ok: true, on: b.on === true });
    }
    return null;
  }, json({ error: 'Achievements and leaderboards are not set up on the server yet.' }, 503));
}
