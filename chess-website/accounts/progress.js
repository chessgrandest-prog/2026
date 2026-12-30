// Achievements, XP, rank titles and leaderboards.
// XP has three parts, because the server can check some things better than others:
//   online_xp  worked out from finished online games, which both players had to agree on
//   ach_xp     from achievements the server can check
//   solo_xp    puzzles, timed runs and computer games. The browser reports these, so they are capped per day.
import { isClass } from './games.js';
import { haunted } from './admin.js';
import { SAVED, savedStats, tourStats } from './achieve-stats.js';
import { fpsStats, handleFps, survBoard, dayEnds } from './fps.js';
import { crowns, crownTitle, forgetSeasons, openSeason, seasonInfo } from './seasons.js';
import { BOARD as RANKED, forget as rankForget, rankName, RANKS } from './ranked.js';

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
// Secret titles: each comes with one achievement. The number is what title_pick keeps, far above any level.
// Players only ever get to see the ones they found, and how many there are.
const SECRET = [
  [1001, 'Elder Abuser', 'granny'], [1002, 'Rage Quitter', 'flee'], [1003, 'Professional Doormat', 'tourlast'], [1004, 'Shark in a Bathtub', 'tourwin'],
  [1005, 'Horse Criminal', 'knightmate'], [1006, 'En Passant Enforcer', 'holyhell'], [1007, 'Everyone\u2019s Favorite Opponent', 'lose50'], [1008, 'Ten-Move Tragedy', 'fools'],
  [1009, 'Unpaid Intern', 'days30'], [1010, 'Bot Exterminator', 'crown12'], [1011, 'Definitely Human', 'acc95'], [1012, 'Tactics Junkie', 'puz1000'],
  [1013, 'The Tidy Psychopath', 'tidy'], [1014, 'Dead Man Throwing', 'flate']
];

// weeks for the weekly board: from Monday 06:00 UTC, which is midnight in Chicago in winter, for everybody at the same moment
const WEEK = 7 * DAY, FIRST = 4 * DAY + 6 * 36e5;   // 5 January 1970 was a Monday
export const weekOf = t => Math.floor((t - FIRST) / WEEK);
export const weekStart = w => FIRST + w * WEEK;

export function rankOf(xp) {
  let level = Math.floor((1 + Math.sqrt(1 + 4 * Math.max(0, xp) / 50)) / 2);
  const i = TITLES.findLastIndex(t => t[0] <= level), next = TITLES[i + 1];
  return { xp, level, title: TITLES[i][1], from: xpForLevel(level), to: xpForLevel(level + 1),
    next: next ? { level: next[0], title: next[1] } : null };
}

// the title a player picked, as long as they have reached it. Otherwise the one that goes with the level. Secret ones were checked when they were picked, and achievements are never lost
const wearing = (rank, pick) => { const c = crownTitle(pick); if (c) return { ...rank, title: c, pick }; const t = SECRET.find(t => t[0] === pick) || pick && pick <= rank.level && TITLES.find(t => t[0] === pick); return t ? { ...rank, title: t[1], pick } : { ...rank, pick: 0 }; };

// ----- achievements -----
// It is done when s[key] >= need, where s = everything the server knows about the player (see statsOf). No key = the browser reports it, so it gives no XP.
// bare = the number behind it says little, so no progress is shown.
const A = (id, group, name, text, xp, key, need, bare) => ({ id, group, name, text, xp, key, need, bare, test: key && (s => s[key] >= need) });
const secret = a => ({ ...a, secret: true });   // players only learn that it exists, until they have it
const hub = a => ({ ...a, hub: true });   // only the live hub can hand it out, never a browser
export const ACHIEVEMENTS = [
  A('online1', 'Online', 'Contact With the Enemy', 'Finish an online game.', 25, 'n', 1),
  A('win1', 'Online', 'Even a Broken Clock', 'Win an online game.', 50, 'w', 1),
  A('win10', 'Online', 'Suspiciously Competent', 'Win 10 online games.', 100, 'w', 10),
  A('win50', 'Online', 'Local Menace', 'Win 50 online games.', 250, 'w', 50),
  A('win100', 'Online', 'Friendship Ender', 'Win 100 online games.', 500, 'w', 100),
  A('lose10', 'Online', 'Professional Victim', 'Lose 10 online games.', 25, 'l', 10),
  A('lose50', 'Online', 'Emotional Support Opponent', 'Lose 50 online games.', 50, 'l', 50),
  A('draw1', 'Online', 'We Both Lost', 'Draw an online game.', 25, 'd', 1),
  A('quick', 'Online', 'Blink and You\u2019re Mated', 'Win an online chess game in 10 moves or fewer.', 100, 'quick', 1),
  A('giant', 'Online', 'David, but Petty', 'Beat someone rated at least 200 points above you.', 150, 'gap', 200, true),
  A('fled', 'Online', 'They Fled', 'Win because your opponent left.', 25, 'fled', 1),
  A('flee', 'Online', 'The Alt+F4 Gambit', 'Lose a game by leaving it. We saw that.', 0, 'flee', 1),
  A('variants5', 'Online', 'Rules Are Suggestions', 'Finish online games in 5 different variants.', 100, 'variants', 5),
  A('fps1', 'Online', 'Excessive Force', 'Win a game of Blunderground online.', 50, 'fps', 1),
  A('battle1', 'Online', 'Brain Go Brrr', 'Win a Puzzle Battle.', 50, 'battle', 1),
  A('four1', 'Online', 'Last Idiot Standing', 'Finish first in an online 4-player game.', 75, 'four', 1),
  A('r1400', 'Online', 'Above Average, Allegedly', 'Reach a 1400 rating after 10 or more rated games.', 150, 'rating', 1400),
  A('r1600', 'Online', 'Insufferable at Parties', 'Reach a 1600 rating after 10 or more rated games.', 300, 'rating', 1600),
  A('r1800', 'Online', 'Touch Grass Immediately', 'Reach an 1800 rating after 10 or more rated games.', 500, 'rating', 1800),
  A('rush10', 'Puzzles', 'Caffeinated', 'Score 10 in a timed Puzzle Rush.', 50, 'rush', 10),
  A('rush20', 'Puzzles', 'Overclocked', 'Score 20 in a timed Puzzle Rush.', 100, 'rush', 20),
  A('rush30', 'Puzzles', 'Please Blink', 'Score 30 in a timed Puzzle Rush.', 200, 'rush', 30),
  A('arm20', 'Puzzles', 'King Collector', 'Score 20 in Checkmate Armageddon.', 100, 'arm', 20),
  A('surv20', 'Puzzles', 'Living on Credit', 'Score 20 in Borrowed Time.', 100, 'surv', 20),
  // from here on most come from what the browser saves to the account, so they give no XP
  A('puz10', 'Puzzles', 'Tactically Awake', 'Solve 10 puzzles.', 0, 'solved', 10),
  A('puz100', 'Puzzles', 'Tactics Goblin', 'Solve 100 puzzles.', 0, 'solved', 100),
  A('puz1000', 'Puzzles', 'Seek Help', 'Solve 1000 puzzles.', 0, 'solved', 1000),
  A('streak10', 'Puzzles', 'Briefly a Genius', 'Solve 10 puzzles in a row.', 0, 'streak', 10),
  A('daily10', 'Puzzles', 'Twelve Angry Puzzles', 'Finish the Daily Dozen on 10 days.', 0, 'daily', 10),
  A('judge20', 'Puzzles', 'Human Eval Bar', 'Score 20 in Who is winning?', 0, 'judge', 20),
  A('knight10', 'Puzzles', 'Horse GPS', 'Score 10 in Knight paths.', 0, 'knight', 10),
  A('tour1', 'Tournaments', 'Nobody Forced You', 'Play a tournament to the end.', 25, 'tours', 1),
  A('tour10', 'Tournaments', 'Frequent Loser Program', 'Play 10 tournaments to the end.', 100, 'tours', 10),
  A('tourwin', 'Tournaments', 'Big Fish, Tiny Pond', 'Win a tournament with at least 4 players.', 150, 'tourWins', 1),
  A('tourlast', 'Tournaments', 'Holding Up the Table', 'Finish last in a tournament with at least 4 players.', 25, 'tourLast', 1),
  A('host1', 'Tournaments', 'Unpaid Organizer', 'Run a tournament that at least 4 people play in.', 50, 'hosted', 1),
  A('rules15', 'Training', 'Read the Manual', 'Finish all 15 rules lessons.', 0, 'rules', 15),
  A('end10', 'Training', 'Technique, Allegedly', 'Solve 10 different endgames.', 0, 'ends', 10),
  A('end40', 'Training', 'Nothing Left to Convert', 'Solve 40 different endgames.', 0, 'ends', 40),
  A('ontime1', 'Training', 'Lost on the Board, Won on the Clock', 'Beat Norm in Win on time.', 0, 'ontime', 1),
  A('speedrun1', 'Training', 'Any% Checkmate', 'Finish an endgame speedrun.', 0, 'speedrun', 1),
  A('line10', 'Training', 'Book Smart', 'Play 10 opening lines without a miss.', 0, 'lines', 10),
  A('line100', 'Training', 'Theory Victim', 'Play 100 opening lines without a miss.', 0, 'lines', 100),
  A('exam1', 'Training', 'Teacher\u2019s Pet', 'Pass an opening test.', 0, 'exams', 1),
  A('plan20', 'Training', 'A Plan? In This Economy?', 'Find the right plan in 20 What now? positions.', 0, 'plans', 20),
  A('review1', 'Training', 'Facing the Music', 'Review one of your games.', 0, 'reviews', 1),
  A('review25', 'Training', 'Cheaper Than Therapy', 'Review 25 of your games.', 0, 'reviews', 25),
  A('acc95', 'Training', 'Totally Not an Engine', 'Get 95% accuracy in a game you reviewed.', 0, 'accuracy', 95),
  A('crown1', 'Bots', 'Baby\u2019s First Crown', 'Win a crown by beating one of the bots.', 0, 'crowns', 1),
  A('crown6', 'Bots', 'Robot Rights Violation', 'Win crowns from 6 different bots.', 0, 'crowns', 6),
  A('crown12', 'Bots', 'The Uprising Is Cancelled', 'Win a crown from all 12 bots.', 0, 'crowns', 12),
  A('granny', 'Bots', 'Respect Your Elders', 'Win a crown by beating Granny.', 0, 'granny', 1),
  // seen by the browser when it checks a finished game. No XP, or people would do it on purpose
  A('bl1', 'Blunders', 'Welcome to Blunderland', 'Make your first blunder.', 0, 'blunders', 1),
  A('bl25', 'Blunders', 'Loyalty Card', 'Make 25 blunders.', 0, 'blunders', 25),
  A('bl100', 'Blunders', 'Collector', 'Make 100 blunders.', 0, 'blunders', 100),
  A('bl250', 'Blunders', 'Blunder Royalty', 'Make 250 blunders.', 0, 'blunders', 250),
  A('bl5', 'Blunders', 'All You Can Blunder', 'Make 5 blunders in one game.', 0, 'blunderMost', 5),
  A('blqueen', 'Blunders', 'Generous Donor', 'Blunder your queen.', 0, 'blunderQueen', 1),
  A('blmate', 'Blunders', 'Walked Right Into It', 'Blunder and get checkmated on the very next move.', 0),
  A('blmiss', 'Blunders', 'Mate? What Mate?', 'Miss a checkmate in one move.', 0),
  A('blearly', 'Blunders', 'Speedrun to Regret', 'Blunder in your first 5 moves.', 0, 'blunderEarly', 1),
  A('blrow', 'Blunders', 'And Another One', 'Blunder two moves in a row.', 0, 'blunderRow', 1),
  A('blthrow', 'Blunders', 'It Was Winning, Your Honor', 'Blunder away a winning position.', 0, 'blunderThrow', 1),
  A('blback', 'Blunders', 'No, After You', 'Blunder, and watch your opponent blunder right back.', 0, 'blunderBack', 1),
  A('blwin', 'Blunders', 'Task Failed Successfully', 'Blunder and still win the game.', 0, 'blunderWin', 1),
  A('blnone', 'Blunders', 'Who Are You?', 'Play 25 moves in one game without a blunder.', 0, 'blunderNone', 1),
  // seen by the live hub, which runs these games (accounts/party-hub.js). Bots move in a player's browser, so what only takes bots gives no XP in Bughouse
  hub(A('bugteam', 'Party', 'Two Brain Cells', 'Win at Bughouse with a real person as your partner.', 50)),
  hub(A('bugcarry', 'Party', 'Carried', 'Win at Bughouse while you are losing badly on your own board.', 0)),
  hub(A('rywin', 'Party', 'Survivorship Bias', 'Win a Puzzle Royale with at least 6 players.', 75)),
  hub(A('ryfirst', 'Party', 'First Blood', 'Go out in the first round of a Puzzle Royale, five times.', 25)),
  hub(A('rysore', 'Party', 'Sore Loser', 'Get knocked out of a Puzzle Royale and throw 10 tomatoes at the survivors.', 25)),
  // sent by FPS Chess (public/fps/record.js) and kept in fps.sql. Bots count, so they give no XP
  A('fk50', 'Blunderground', 'Material Advantage', 'Get 50 kills in Blunderground.', 0, 'fKills', 50),
  A('fk500', 'Blunderground', 'Exchange Sacrifice', 'Get 500 kills in Blunderground.', 0, 'fKills', 500),
  A('fk2500', 'Blunderground', 'The Geneva Convention Called', 'Get 2500 kills in Blunderground.', 0, 'fKills', 2500),
  A('fhead50', 'Blunderground', 'Off With Their Heads', 'Get 50 kills by headshot.', 0, 'fHeads', 50),
  A('fdead100', 'Blunderground', 'Respawn Enthusiast', 'Die 100 times in Blunderground.', 0, 'fDeaths', 100),
  A('fduel25', 'Blunderground', 'Capture Declined', 'Win 25 duels.', 0, 'fDuels', 25),
  A('fteam10', 'Blunderground', 'Carried or Carrying, Who Knows', 'Win 10 team matches.', 0, 'fTeam', 10),
  A('fflag25', 'Blunderground', 'Flagged', 'Help raise 25 flags.', 0, 'fFlags', 25),
  A('fpawn', 'Blunderground', 'Peasant With a Pistol', 'Win a match or duel as a pawn.', 0, 'fPawn', 1),
  A('fall', 'Blunderground', 'Equal Opportunity Violence', 'Win as each of the six pieces.', 0, 'fAll', 6),
  A('fwave5', 'Blunderground', 'Pawn Storm', 'Reach wave 5 in Survival.', 0, 'fWave', 5),
  A('fwave10', 'Blunderground', 'They Were Just Pawns', 'Reach wave 10 in Survival.', 0, 'fWave', 10),
  A('fwave15', 'Blunderground', 'Overprotected', 'Reach wave 15 in Survival.', 0, 'fWave', 15),
  secret(A('flate', 'Blunderground', 'Return to Sender', 'Get a kill with something you threw, after you are already dead.', 0, 'fLate', 1)),
  A('days7', 'Feats', 'It\u2019s Not an Addiction', 'Keep a 7-day streak.', 0, 'days', 7),
  A('days30', 'Feats', 'It\u2019s an Addiction', 'Keep a 30-day streak.', 0, 'days', 30),
  A('holyhell', 'Feats', 'Holy Hell', 'Capture en passant.', 0),
  A('underpromo', 'Feats', 'Power Move, Zero Thought', 'Promote a pawn to something other than a queen.', 0),
  A('pawnmate', 'Feats', 'Peasant Revolt', 'Give checkmate with a pawn.', 0),
  A('knightmate', 'Feats', 'Horse Crime', 'Give checkmate with a knight.', 0),
  A('fools', 'Feats', 'Speedrun, Wrong Category', 'Get checkmated within 10 moves.', 0),
  A('stalemate', 'Feats', 'Snatching Nothing From Victory', 'End a game in stalemate.', 0),
  secret(A('tidy', 'Feats', 'As If Nothing Happened', 'Checkmate a lone king with all eight of your pieces back home and no pawns left.', 0)),
  A('maxbot', 'Bots', 'Pulled the Plug', 'Beat the computer on Maximum.', 0)
];
const BY_ID = new Map(ACHIEVEMENTS.map(a => [a.id, a]));

// Finished online games of one player. Very short games don't count, except battles, which have no moves.
// Games the owner account tampered with don't count either (see haunted() in admin.js).
const NOT_HAUNTED = 'AND NOT EXISTS (SELECT 1 FROM haunts WHERE haunts.gid = games.gid)';
const WEEKS = 'SUM(CASE WHEN created >= ?2 THEN pts ELSE 0 END) AS week, SUM(CASE WHEN created >= ?3 AND created < ?2 THEN pts ELSE 0 END) AS week0';   // this week and the one before
const gamesSql = extra => `WITH mine AS (
  SELECT kind, cls, created, plies, reason, rated,
    CASE WHEN white_id = ?1 THEN black_id ELSE white_id END AS opp,
    CASE WHEN w_res = '1/2-1/2' THEN 'd' WHEN (w_res = '1-0') = (white_id = ?1) THEN 'w' ELSE 'l' END AS o,
    CASE WHEN white_id = ?1 THEN b_before - w_before ELSE w_before - b_before END AS gap
  FROM games WHERE status = 'final' AND (white_id = ?1 OR black_id = ?1) AND (kind = 'battle' OR plies >= CASE kind WHEN 'fps' THEN 4 ELSE 10 END) ${extra}
), g AS (SELECT *, ROW_NUMBER() OVER (PARTITION BY opp, created / ${DAY} ORDER BY created) AS nth FROM mine
), p AS (SELECT *, CASE WHEN nth > ${SAME_OPP} THEN 0 WHEN o = 'w' THEN 50 WHEN o = 'd' THEN 30 WHEN reason = 'abandoned' THEN 0 ELSE 20 END AS pts FROM g)
SELECT COUNT(*) AS n, SUM(o = 'w') AS w, SUM(o = 'd') AS d, SUM(o = 'l') AS l, SUM(pts) AS xp, ${WEEKS},
  SUM(o = 'w' AND kind = 'chess' AND cls NOT LIKE 'v\\_%' ESCAPE '\\' AND plies <= 20 AND reason IS NULL) AS quick,
  MAX(CASE WHEN o = 'w' AND rated = 1 THEN gap END) AS gap,
  SUM(o = 'w' AND reason = 'abandoned') AS fled, SUM(o = 'l' AND reason = 'abandoned') AS flee,
  COUNT(DISTINCT CASE WHEN cls LIKE 'v\\_%' ESCAPE '\\' AND cls NOT IN ('v_slow', 'v_odds') THEN cls END) AS variants,
  SUM(o = 'w' AND kind = 'fps') AS fps, SUM(o = 'w' AND kind = 'battle') AS battle
FROM p`;
const FOUR = `WITH f AS (SELECT place, created, ROW_NUMBER() OVER (PARTITION BY created / ${DAY} ORDER BY created) AS nth FROM fp_seats WHERE user_id = ?1 AND rated = 1
), p AS (SELECT *, CASE WHEN nth > ${SAME_OPP} THEN 0 WHEN place = 1 THEN 60 WHEN place = 2 THEN 40 ELSE 20 END AS pts FROM f)
SELECT COUNT(*) AS n, SUM(place = 1) AS w, SUM(pts) AS xp, ${WEEKS} FROM p`;

// all = also what takes longer to look up and never changes when a game ends: tournaments, and what the browser saved
async function statsOf(db, uid, now, all) {
  const w = weekOf(now), weeks = [weekStart(w), weekStart(w - 1)];
  const [g, f, rt, runs, saved, tours, fps] = await Promise.all([
    withTable('haunts', NOT_HAUNTED, extra => db.prepare(gamesSql(extra)).bind(uid, ...weeks).first()),
    orElse(() => db.prepare(FOUR).bind(uid, ...weeks).first(), {}),
    db.prepare('SELECT MAX(rating) AS r FROM ratings WHERE user_id = ? AND n >= 10').bind(uid).first(),
    db.prepare('SELECT kind, MAX(score) AS s FROM run_best WHERE user_id = ? AND mins > 0 GROUP BY kind').bind(uid).all(),
    all ? db.prepare(`SELECT k, v FROM kv WHERE user_id = ? AND k IN (${SAVED.map(() => '?').join()})`).bind(uid, ...SAVED).all() : null,
    all ? orElse(() => tourStats(db, uid, (extra, run) => withTable('haunts', extra, run)), {}) : null,
    all ? orElse(() => fpsStats(db, uid), {}) : null
  ]);
  const best = Object.fromEntries(runs.results.map(r => [r.kind, r.s]));
  return { ...g, n: g.n + (f.n || 0), w: (g.w || 0) + (f.w || 0), l: (g.l || 0) + (f.n || 0) - (f.w || 0), four: f.w || 0,
    variants: g.variants + (f.n ? 1 : 0), xp: (g.xp || 0) + (f.xp || 0), week: (g.week || 0) + (f.week || 0), week0: (g.week0 || 0) + (f.week0 || 0), rating: rt.r || 0,
    rush: best.rush || 0, arm: best.arm || 0, surv: best.surv || 0, ...(saved && savedStats(saved.results)), ...tours, ...fps };
}

const totalOf = p => (p ? p.online_xp + p.ach_xp + p.solo_xp : 0);
const rowOf = (db, uid) => db.prepare('SELECT * FROM progress WHERE user_id = ?').bind(uid).first();

// bring a player's XP and achievements up to date. Running it again changes nothing.
async function refresh(db, uid, now, all) {
  const s = await statsOf(db, uid, now, all);
  const have = new Set((await db.prepare('SELECT id FROM achievements WHERE user_id = ?').bind(uid).all()).results.map(r => r.id));
  const add = ACHIEVEMENTS.filter(a => a.test && !have.has(a.id) && a.test(s));
  if (add.length) await db.batch(add.map(a => db.prepare('INSERT OR IGNORE INTO achievements (user_id, id, at) VALUES (?, ?, ?)').bind(uid, a.id, now)));
  let ach = 0; for (const id of [...have, ...add.map(a => a.id)]) ach += BY_ID.has(id) ? BY_ID.get(id).xp : 0;
  await db.prepare('INSERT INTO progress (user_id, online_xp, ach_xp) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET online_xp = MAX(online_xp, excluded.online_xp), ach_xp = excluded.ach_xp')
    .bind(uid, s.xp, ach).run();
  const w = weekOf(now), weeks = [[w, s.week], [w - 1, s.week0]].filter(x => x[1]);   // last week too: its last game may be settled on Monday
  if (weeks.length) await orElse(() => db.batch(weeks.map(([week, xp]) => db.prepare('INSERT INTO xp_week (user_id, week, online) VALUES (?, ?, ?) ON CONFLICT(user_id, week) DO UPDATE SET online = excluded.online WHERE excluded.online > xp_week.online')
    .bind(uid, week, xp))), null);
  return s;
}

// called when an online game becomes final. A problem here must never stop the game from counting.
export async function gameFinished(db, uids, now) {
  for (const uid of uids) if (uid > 0) { try { await refresh(db, uid, now); } catch (e) {} }
}

const pickOf = (db, uid) => orElse(async () => (await db.prepare('SELECT level FROM title_pick WHERE user_id = ?').bind(uid).first() || {}).level || 0, 0);
// level and title for a profile, or null
export const progressOf = (db, uid) => orElse(async () => {
  const [p, a, pick] = await Promise.all([rowOf(db, uid), db.prepare('SELECT COUNT(*) AS c FROM achievements WHERE user_id = ?').bind(uid).first(), pickOf(db, uid)]);
  const { pick: own, ...rank } = wearing(rankOf(totalOf(p)), pick);
  return { ...rank, done: a.c, of: ACHIEVEMENTS.length };
}, null);

// called when a player deletes their account
export const progressForget = async (db, uid) => {
  for (const tables of [...forgetSeasons.map(t => [t]), ['progress', 'achievements', 'run_open', 'run_best'], ['xp_week', 'title_pick'], ['fps_mode', 'fps_piece', 'fps_open', 'fps_surv', 'fps_match']])
    await orElse(() => db.batch(tables.map(t => db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(uid))), null);
  await orElse(() => db.batch(rankForget(db, uid)), null);
};

// add solo XP, never past the daily cap. One statement, so two requests at once can't both take the last points
async function addSolo(db, uid, amount, now) {
  const day = Math.floor(now / DAY), before = await rowOf(db, uid);
  const add = db.prepare(`INSERT INTO progress (user_id, solo_xp, solo_day, solo_today) VALUES (?1, MIN(?2, ${SOLO_CAP}), ?3, MIN(?2, ${SOLO_CAP}))
    ON CONFLICT(user_id) DO UPDATE SET
      solo_xp = solo_xp + MIN(?2, ${SOLO_CAP} - CASE WHEN solo_day = ?3 THEN solo_today ELSE 0 END),
      solo_today = MIN(${SOLO_CAP}, ?2 + CASE WHEN solo_day = ?3 THEN solo_today ELSE 0 END),
      solo_day = ?3`).bind(uid, amount, day);
  // the same amount for this week, worked out just before today's points change. Both or neither
  const week = db.prepare(`INSERT INTO xp_week (user_id, week, solo) VALUES (?1, ?4, MIN(?2, ${SOLO_CAP} - COALESCE((SELECT solo_today FROM progress WHERE user_id = ?1 AND solo_day = ?3), 0)))
    ON CONFLICT(user_id, week) DO UPDATE SET solo = solo + excluded.solo`).bind(uid, amount, day, weekOf(now));
  if (!(await orElse(() => db.batch([week, add]), null))) await add.run();
  const after = await rowOf(db, uid);
  return { gained: after.solo_xp - (before ? before.solo_xp : 0), today: after.solo_today, cap: SOLO_CAP, ...rankOf(totalOf(after)) };
}

// a finished game of Bughouse or Puzzle Royale (accounts/party-hub.js): XP under the same daily cap as puzzles and computer games
export const partyFinished = (db, uid, xp, ids, now) => orElse(async () => {
  const l = ids.filter(id => BY_ID.get(id)?.hub);
  if (l.length) { await db.batch(l.map(id => db.prepare('INSERT OR IGNORE INTO achievements (user_id, id, at) VALUES (?, ?, ?)').bind(uid, id, now))); await refresh(db, uid, now); }
  return addSolo(db, uid, xp, now);
}, null);

const secretOf = id => { const t = SECRET.find(t => t[2] === id); return t ? { title: t[1] } : null; };
// what a player sees of a secret achievement they don't have yet
const masked = (a, i) => ({ id: 'secret' + i, group: a.group, name: '???', text: 'Nobody will tell you how. That would be helping.', xp: a.xp, at: null, hidden: true });
// how far along a locked achievement is. Ratings only once there are enough games
const progressOn = (a, s) => (a.need > 1 && !a.bare && (a.key !== 'rating' || s.rating) ? { n: Math.max(0, Math.min(a.need, Math.floor(s[a.key] || 0))), of: a.need, k: a.key } : null);

// FPS Chess asks only for its own achievements: hands out what is new and returns the names, or with list the whole group
async function fpsUnlock(db, uid, now, list) {
  const s = await fpsStats(db, uid), have = Object.fromEntries((await db.prepare('SELECT id, at FROM achievements WHERE user_id = ?').bind(uid).all()).results.map(r => [r.id, r.at])), own = ACHIEVEMENTS.filter(a => a.group === 'Blunderground'), add = own.filter(a => !have[a.id] && a.test(s));
  if (add.length) await db.batch(add.map(a => db.prepare('INSERT OR IGNORE INTO achievements (user_id, id, at) VALUES (?, ?, ?)').bind(uid, a.id, now)));
  return list ? own.map(a => a.secret && !have[a.id] && !add.includes(a) ? masked(a, ACHIEVEMENTS.indexOf(a)) : ({ id: a.id, name: a.name, text: a.text, at: have[a.id] || (add.includes(a) ? now : null), ...progressOn(a, s) })) : add.map(a => a.name);
}

async function overview(db, user, now) {
  const s = await refresh(db, user.id, now, true), w = weekOf(now);
  const [p, got, pick, week] = await Promise.all([rowOf(db, user.id), db.prepare('SELECT id, at FROM achievements WHERE user_id = ?').bind(user.id).all(), pickOf(db, user.id),
    orElse(async () => (await db.prepare('SELECT online + solo AS v FROM xp_week WHERE user_id = ? AND week = ?').bind(user.id, w).first() || { v: 0 }).v, null)]);
  const at = Object.fromEntries(got.results.map(r => [r.id, r.at]));
  return json({ ...wearing(rankOf(totalOf(p)), pick), week, board: !!p.board, today: p.solo_day === Math.floor(now / DAY) ? p.solo_today : 0, cap: SOLO_CAP,
    titles: TITLES.map(([level, title]) => ({ level, title })),
    crowns: (await crowns(db, user.id, now)).map(level => ({ level, title: crownTitle(level) })),   // seasons won in ranked Blunderground
    secret: { of: SECRET.length, found: SECRET.filter(t => at[t[2]]).map(([level, title]) => ({ level, title })) },
    achievements: ACHIEVEMENTS.map((a, i) => a.secret && !at[a.id] ? masked(a, i) : ({ id: a.id, group: a.group, name: a.name, text: a.text, xp: a.xp, at: at[a.id] || null, ...(at[a.id] ? secretOf(a.id) : progressOn(a, s)) })) });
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
const NO_WEEKS = { error: 'The weekly board is not set up on the server yet.' };
async function board(db, user, url, now) {
  const q = k => String(url.searchParams.get(k) || ''), type = q('type'), me = user.id, week = weekOf(now);
  const weekly = w => ['SELECT user_id, online + solo AS v FROM xp_week WHERE week = ? AND online + solo > 0', [w]];
  const surv = w => ['SELECT user_id, score AS v, wave, piece FROM fps_surv WHERE week = ? AND score > 0', [w]], daily = type === 'fps' && q('when') === 'day';
  let from, args;
  if (type === 'xp') { from = 'SELECT user_id, online_xp + ach_xp + solo_xp AS v FROM progress WHERE online_xp + ach_xp + solo_xp > 0'; args = []; }
  else if (type === 'week') [from, args] = weekly(week);
  else if (type === 'rating' && isClass(q('cls'))) { from = `SELECT user_id, rating AS v FROM ratings WHERE cls = ? AND n >= ${BOARD_GAMES}`; args = [q('cls')]; }
  else if (type === 'run' && RUN_KINDS.has(q('kind'))) { from = 'SELECT user_id, score AS v FROM run_best WHERE kind = ? AND mins = ? AND strikes = ?'; args = [q('kind'), +q('mins') || 0, +q('strikes') || 3]; }
  else if (type === 'fps') { [from, args] = surv(survBoard(q('when'), week, now)); }
  else if (type === 'duel') [from, args] = RANKED;
  else return json({ error: 'No such leaderboard.' }, 400);
  // friends already see each other's numbers. Everyone else is listed only if they chose to be.
  const friends = q('scope') === 'friends';
  const who = friends
    ? 'b.user_id = ? OR b.user_id IN (SELECT friend_id FROM friends WHERE user_id = ?)'
    : '(p.board = 1 OR b.user_id = ?) AND b.user_id NOT IN (SELECT blocked_id FROM blocks WHERE user_id = ? UNION SELECT user_id FROM blocks WHERE blocked_id = ?)';
  const real = 'AND b.user_id NOT IN (SELECT user_id FROM test_players)';   // the owner's test accounts are never listed
  const picked = 'LEFT JOIN title_pick t ON t.user_id = b.user_id';
  const top = async (from, args, places) => (await withTable('test_players', real, extra => withTable('title_pick', picked, join => db.prepare(`SELECT * FROM (SELECT u.id, u.display AS name, b.v,${type === 'fps' ? ' b.wave, b.piece,' : type === 'duel' ? ' b.w, b.n,' : ''} RANK() OVER (ORDER BY b.v DESC) AS place, COALESCE(p.online_xp + p.ach_xp + p.solo_xp, 0) AS xp, ${join ? 't.level' : '0'} AS pick
      FROM (${from}) b JOIN users u ON u.id = b.user_id LEFT JOIN progress p ON p.user_id = b.user_id ${join} WHERE (${who}) ${extra})
    WHERE place <= ${places} OR id = ? ORDER BY place, name LIMIT ${BOARD_SIZE * 2}`)
    .bind(...args, ...(friends ? [me, me] : [me, me, me]), me).all()))).results;
  let rows, last; if (type === 'duel') await openSeason(db, now);
  try { rows = await top(from, args, BOARD_SIZE); if (type === 'week' || daily) last = (await top(...(daily ? surv(survBoard('day', week, now) - 1) : weekly(week - 1)), 1)).filter(r => r.place === 1); }
  catch (e) { if (type === 'week' && /no such table: (main\.)?xp_week/i.test(String(e && e.message))) return json(NO_WEEKS, 503); throw e; }
  const mine = await rowOf(db, me);
  return json({ on: !!(mine && mine.board), need: BOARD_GAMES, rows: rows.map(r => {
    const k = wearing(rankOf(r.xp), r.pick);
    return { place: r.place, name: r.name, value: r.v, level: k.level, title: k.title, me: r.id === me, ...(type === 'fps' ? { wave: r.wave, piece: r.piece } : type === 'duel' ? { w: r.w, n: r.n, rank: rankName(r.v, r.n) } : null) };
  }), ...(type === 'fps' ? { resets: daily ? dayEnds(now) : weekStart(week + 1), ...(daily && last.length ? { last: { names: last.slice(0, 3).map(r => r.name), value: last[0].v } } : null) } : type === 'duel' ? { ranks: RANKS, season: await seasonInfo(db, now, me) } : null), ...(type === 'week' ? { resets: weekStart(week + 1), last: last.length ? { names: last.slice(0, 3).map(r => r.name), value: last[0].v } : null } : null) });
}

async function pickTitle(db, uid, b, now) {
  const crown = crownTitle(+b.level) && (await crowns(db, uid, now)).includes(b.level), secret = crown || SECRET.find(t => t[0] === b.level);
  if (secret && !crown && !(await db.prepare('SELECT 1 AS x FROM achievements WHERE user_id = ? AND id = ?').bind(uid, secret[2]).first())) return json({ error: 'There is no such title.' }, 400);   // says no more than for a number that means nothing
  const level = b.level === 0 || secret ? b.level : TITLES.some(t => t[0] === b.level) ? b.level : -1, rank = rankOf(totalOf(await rowOf(db, uid)));
  if (level < 0) return json({ error: 'There is no such title.' }, 400);
  if (!secret && level > rank.level) return json({ error: 'You get that title at level ' + level + '.' }, 403);
  return orElse(async () => {
    await db.prepare('INSERT INTO title_pick (user_id, level) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET level = excluded.level').bind(uid, level).run();
    return json({ ok: true, ...wearing(rank, level) });
  }, json({ error: 'Picking a title is not set up on the server yet.' }, 503));
}

// returns a Response for /api/progress... and /api/leaderboard, or null when the path isn't ours
export async function handleProgress(req, env, user, path, url, body, now) {
  const db = env.DB;
  return orElse(async () => {
    if (path === '/api/progress' && req.method === 'GET') return overview(db, user, now);
    if (path === '/api/leaderboard' && req.method === 'GET') return board(db, user, url, now);
    const fps = path === '/api/progress/fps' || path.startsWith('/api/progress/fps/'), help = { json, addSolo, week: weekOf(now), unlock: list => fpsUnlock(db, user.id, now, list) };
    if (fps && req.method === 'GET') return handleFps(db, user.id, path, 'GET', null, now, help);
    if (req.method !== 'POST') return null;
    const b = await body(req);
    if (!b) return json({ error: 'Bad request.' }, 400);
    if (fps) return handleFps(db, user.id, path, 'POST', b, now, help);
    if (path === '/api/progress/run/start') return runStart(db, user.id, b, now);
    if (path === '/api/progress/run/end') return runEnd(db, user.id, b, now);
    if (path === '/api/progress/solo') {
      const amount = b.kind === 'puzzle' ? 5 : b.kind === 'bot' ? (b.won ? 15 : 5) : 0;
      return amount ? json({ ok: true, ...(await addSolo(db, user.id, amount, now)) }) : json({ error: 'Bad request.' }, 400);
    }
    if (path === '/api/progress/feat') {   // seen by the browser only, so these never give XP
      if (b.gid && await haunted(db, String(b.gid))) return json({ ok: true });   // a haunted game earns nothing
      const ids = (Array.isArray(b.ids) ? b.ids : []).filter(id => BY_ID.has(id) && !BY_ID.get(id).test && !BY_ID.get(id).hub).slice(0, 10);
      if (ids.length) await db.batch(ids.map(id => db.prepare('INSERT OR IGNORE INTO achievements (user_id, id, at) VALUES (?, ?, ?)').bind(user.id, id, now)));
      return json({ ok: true });
    }
    if (path === '/api/progress/title') return pickTitle(db, user.id, b, now);
    if (path === '/api/progress/board') {
      await db.prepare('INSERT INTO progress (user_id, board) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET board = excluded.board').bind(user.id, b.on === true ? 1 : 0).run();
      return json({ ok: true, on: b.on === true });
    }
    return null;
  }, json({ error: 'Achievements and leaderboards are not set up on the server yet.' }, 503));
}
