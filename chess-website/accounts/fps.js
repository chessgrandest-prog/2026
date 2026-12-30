// FPS Chess on the account: numbers, the Survival boards, and XP for beating real people.
// The page in public/fps/record.js sends everything here. The numbers come from the player's own browser and can be faked, so
// they are only shown to that player, and their achievements give no XP. What other people see is checked as far as possible:
//   Survival   the server keeps the start time, and a score has to fit the wave, the kills and the time it really took
//   XP         only when a winner and a loser, two different accounts, report the same match
import { haunted } from './admin.js';
import { myRank } from './ranked.js';
import { ALL, ALL_PAY, PAY, jobsOf } from '../public/fps/joblist.js';
import { RUNS, RUN_MOST } from '../public/fps/courselist.js';
import { noTable } from './seasons.js';
const COLS = ['n', 'w', 'k', 'd', 'h', 's', 'l', 'f', 't'], MOST = { n: 500, w: 500, k: 5000, d: 5000, h: 5000, s: 2e5, l: 2e5, f: 2000, t: 86400 };   // the most one message may add
const LATE = 'late';   // not a kind of match: kills by something thrown before its owner died. They are in the numbers of the real match too
export const FPS_MODES = ['surv', 'ffa', 'team', 'flags', 'one', 'zom', 'promo', 'giant', 'hide', 'coop', 'duel', 'solo', 'chess', 'rank', 'run', 'cup', LATE];   // rank: ranked duels, chess: the captures in a game of chess, run: the obstacle run (won means finished), cup: the Duel cup
const PIECES = 'pnbrqk'.split('');
const GUNS = ['p', 'rev', 'blun', 'n', 'xbow', 'sawn', 'b', 'mark', 'r', 'rail', 'q', 'beam', 'k', 'hand'], GUN = 'g:';   // kills with every gun, for the solid gold paint. They are rows of fps_piece too, 'g:rev' and so on, with only k. The same names as in public/fps/arms.js
export const WIN_XP = { m: 30, d: 10 }, PAID_WINS = 5;   // m: a match, d: a duel with a friend. PAID_WINS: how many a day give XP
const DAY = 864e5, GAP = 6e4, TOGETHER = 9e5;            // GAP: between two wins that pay. TOGETHER: both reports have to come within this

const int = (v, most) => (Number.isFinite(+v) ? Math.max(0, Math.min(most, Math.floor(+v))) : 0);
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

// ----- Survival: what is possible. The same numbers as waveOf() and SORTS in public/fps/foes.js, and next() and cleared() in survival.js -----
const crowd = w => Math.min(36, Math.round(4 + w * 1.7)) + (w % 5 === 0 ? 1 : 0);
const odd = w => w >= 4 && w % 3 === 1 && w % 5 > 0;   // a wave with a twist, worth 300 more
export function survivalOk(score, wave, kills, ms, rules = 1) {   // rules: 2 since the new pawns, twists and upgrades. In them the last wave may be over as well, because the run of the day is sent after every wave
  if (![score, wave, kills].every(Number.isInteger) || score < 0 || kills < 0 || wave < 1 || wave > 300) return false;
  let secs = 0, most = 0, least = 0, bodies = 0;
  for (let w = 1; w <= wave; w++) {
    const n = crowd(w), done = w < wave;
    most += 3 * (n * 500 + (w % 5 === 0 ? 1550 + w * 100 : 0)) + (done || rules > 1 ? 200 * w + 500 + (rules > 1 && odd(w) ? 300 : 0) : 0); bodies += n * 3;
    if (done) { secs += (n - 1) * Math.max(.4, 1.6 - w * .08) + 3; least += n; }   // they come in one at a time, and there is a break after every wave
  }
  return score <= most && kills >= least && kills <= bodies && ms >= secs * 950;
}

// ----- Survival: the boards -----
// They all live in fps_surv, told apart by the number in the column week. Runs from before the new rules keep 0 (all time) and the plain week number.
// New ones: small arenas and big maps each have their own block, 'all time' first and the weeks after it. The run of the day has one number per day, kept for two days.
export const NEW_RULES = 1e6, BIG_MAPS = 2e6, DAILY = 3e6, SHIFT = 216e5;   // SHIFT: the day starts at midnight in Chicago (winter time), for everybody. The same in public/fps/daily.js
export const fpsDay = now => Math.floor((now - SHIFT) / DAY), dayEnds = now => (fpsDay(now) + 1) * DAY + SHIFT;
// The obstacle run has its boards in there too: 4e6, and 1e5 for every course. The score is an hour minus the time, so that more is better everywhere. For the course of the day the rest of the number is the day.
export const RUN_BOARDS = 4e6, runBoard = (id, rest) => RUN_BOARDS + id * 1e5 + rest;
const runWhen = (when, week, now) => { const m = /^run(\d)(w?)$/.exec(when); return when === 'runday' ? runBoard(RUNS.day.id, fpsDay(now)) : m && Object.values(RUNS).some(r => r.id === +m[1] && r !== RUNS.day) ? runBoard(+m[1], m[2] ? week : 0) : null; };
export const survBoard = (when, week, now) => runWhen(when, week, now) ?? ({ all: NEW_RULES, week: NEW_RULES + week, bigall: BIG_MAPS, bigweek: BIG_MAPS + week, old: 0, day: DAILY + fpsDay(now) })[when] ?? NEW_RULES + week;
const KIND = { '2s': NEW_RULES, '2b': BIG_MAPS };   // the start of a run's id says which rules and arenas it is for. Without one it comes from a page that was still open from before

// ----- numbers -----
// What achievements look at. Only called when somebody opens a page that shows them
export async function fpsStats(db, uid) {
  const [m, p, s] = await Promise.all([db.prepare('SELECT * FROM fps_mode WHERE user_id = ?').bind(uid).all(), db.prepare('SELECT * FROM fps_piece WHERE user_id = ?').bind(uid).all(),
    db.prepare('SELECT MAX(wave) AS w FROM fps_surv WHERE user_id = ?').bind(uid).first()]);
  const sum = (k, list = m.results.filter(r => r.mode !== LATE)) => list.reduce((n, r) => n + r[k], 0), of = (...modes) => m.results.filter(r => modes.includes(r.mode));
  return { fLate: sum('k', of(LATE)), fKills: sum('k'), fHeads: sum('h'), fDeaths: sum('d'), fFlags: sum('f'), fTeam: sum('w', of('team', 'flags')), fDuels: sum('w', of('duel', 'solo', 'chess', 'rank')),
    fWave: Math.max((s && s.w) || 0, ...of('surv').map(r => r.b)), fPawn: sum('w', p.results.filter(r => r.piece === 'p')), fAll: p.results.filter(r => r.w > 0).length };
}
const plus = (db, table, key, uid, name, cols, v) => db.prepare(`INSERT INTO ${table} (user_id, ${key}, ${cols.join()}) VALUES (?, ?, ${cols.map(() => '?').join()})
  ON CONFLICT(user_id, ${key}) DO UPDATE SET ${cols.map(c => (c === 'b' ? 'b = MAX(b, excluded.b)' : `${c} = ${c} + excluded.${c}`)).join()}`).bind(uid, name, ...cols.map(c => v[c]));
async function add(db, uid, b) {
  const st = [];
  for (const m of FPS_MODES) { const v = obj(obj(b.modes)[m]), o = Object.fromEntries(COLS.map(c => [c, int(v[c], MOST[c])])); o.w = Math.min(o.w, o.n); o.l = Math.min(o.l, o.s); o.h = Math.min(o.h, o.k); o.b = m === 'surv' || m === 'coop' ? int(v.b, 300) : 0; if (o.n || o.k) st.push(plus(db, 'fps_mode', 'mode', uid, m, [...COLS, 'b'], o)); }
  for (const p of PIECES) { const v = obj(obj(b.pieces)[p]), o = Object.fromEntries(['n', 'w', 'k', 'd'].map(c => [c, int(v[c], MOST[c])])); o.w = Math.min(o.w, o.n); if (o.n || o.k || o.d) st.push(plus(db, 'fps_piece', 'piece', uid, p, ['n', 'w', 'k', 'd'], o)); }
  for (const g of GUNS) { const k = int(obj(b.guns)[g], MOST.k); if (k) st.push(plus(db, 'fps_piece', 'piece', uid, GUN + g, ['k'], { k })); }
  if (st.length) await db.batch(st);
}

// ----- wins against real people -----
async function match(db, uid, b, now, addSolo) {
  const mid = String(b.mid || ''); if (!/^[md][A-Za-z0-9-]{4,40}$/.test(mid) || typeof b.won !== 'boolean') return null;
  if (await haunted(db, mid)) return null;   // somebody used the mod menu: worth nothing, for either side
  await db.batch([db.prepare('DELETE FROM fps_match WHERE at < ?').bind(now - 2 * DAY),
    db.prepare('INSERT OR IGNORE INTO fps_match (mid, user_id, won, at) VALUES (?, ?, ?, ?)').bind(mid, uid, b.won ? 1 : 0, now)]);
  const all = (await db.prepare('SELECT * FROM fps_match WHERE mid = ? AND at > ?').bind(mid, now - TOGETHER).all()).results;
  if (!all.some(r => !r.won) || !all.some(r => r.won)) return { waiting: b.won };   // nobody from the other side yet
  let mine = null;
  for (const r of all.filter(r => r.won && !r.paid)) {   // the limit is part of the statement, so two reports at once can't get past it
    const day = Math.floor(now / DAY) * DAY;
    const got = await db.prepare(`UPDATE fps_match SET paid = ?1 WHERE mid = ?2 AND user_id = ?3 AND paid = 0
      AND (SELECT COUNT(*) FROM fps_match WHERE user_id = ?3 AND paid >= ?4) < ${PAID_WINS} AND NOT EXISTS (SELECT 1 FROM fps_match WHERE user_id = ?3 AND paid > ?5)`).bind(now, mid, r.user_id, day, now - GAP).run();
    const p = got.meta.changes === 1 ? await addSolo(db, r.user_id, WIN_XP[mid[0]], now) : { gained: 0 };
    if (r.user_id === uid) mine = p;
  }
  return mine || {};
}

// ----- three jobs a day -----
// The same three for everybody (public/fps/joblist.js). The page counts, so like every solo XP this can be faked, and like every solo XP it falls under
// the daily limit. What the server makes sure of: only today's jobs (and yesterday's, for whoever was cut off at midnight), and each of them once.
const doneOn = async (db, uid, day) => (await db.prepare('SELECT job FROM fps_jobs WHERE user_id = ? AND day = ?').bind(uid, day).all()).results.map(r => r.job);
const jobsLeft = (day, done) => ({ day, done: done.filter(j => j !== ALL), all: done.includes(ALL), ends: (day + 1) * DAY + SHIFT });
async function jobDone(db, uid, b, now, addSolo, json) {
  const today = fpsDay(now), day = b.day === today - 1 ? b.day : today, l = jobsOf(day).map(j => j.id); if (b.day !== day || !l.includes(b.job)) return json({ error: 'That job is not on the list today.' }, 400);
  const put = async job => (await db.prepare('INSERT INTO fps_jobs (user_id, day, job, at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, day, job) DO NOTHING').bind(uid, day, job, now).run()).meta.changes === 1;
  let pay = await put(b.job) ? PAY : 0; const done = await doneOn(db, uid, day); if (l.every(j => done.includes(j)) && !done.includes(ALL) && await put(ALL)) { pay += ALL_PAY; done.push(ALL); }
  const xp = pay ? await addSolo(db, uid, pay, now) : null; if (pay) await db.prepare('DELETE FROM fps_jobs WHERE day < ?').bind(today - 7).run();
  return json({ ok: true, gained: xp ? xp.gained : 0, ...jobsLeft(day, done) });
}

// ----- requests -----
export async function handleFps(db, uid, path, method, b, now, { json, addSolo, unlock, week }) {
  if (path === '/api/progress/fps/rank' && method === 'GET') { try { return json(await myRank(db, uid, now)); } catch (e) { if (/no such table: (main\.)?fps_rank/i.test(String(e && e.message))) return json({ error: 'Ranked is not set up on the server yet.' }, 503); throw e; } }
  if (path === '/api/progress/fps/jobs' && method === 'GET' || path === '/api/progress/fps/job' && method === 'POST') {
    try { return method === 'POST' ? await jobDone(db, uid, b, now, addSolo, json) : json(jobsLeft(fpsDay(now), await doneOn(db, uid, fpsDay(now)))); }
    catch (e) { if (noTable(e)) return json({ error: 'The jobs are not set up on the server yet.' }, 503); throw e; }
  }
  if (path === '/api/progress/fps' && method === 'GET') {
    const [m, p, s, x] = await Promise.all([db.prepare('SELECT * FROM fps_mode WHERE user_id = ?').bind(uid).all(), db.prepare('SELECT * FROM fps_piece WHERE user_id = ?').bind(uid).all(),
      db.prepare('SELECT week, score, wave, kills, piece FROM fps_surv WHERE user_id = ? AND week IN (?, ?)').bind(uid, NEW_RULES, NEW_RULES + week).all(),
      db.prepare('SELECT COUNT(*) AS c FROM fps_match WHERE user_id = ? AND paid >= ?').bind(uid, Math.floor(now / DAY) * DAY).first()]);
    const cut = (rows, key) => Object.fromEntries(rows.map(({ user_id, [key]: k, ...r }) => [k, r]));
    return json({ modes: cut(m.results.filter(r => r.mode !== LATE), 'mode'), pieces: cut(p.results.filter(r => !r.piece.startsWith(GUN)), 'piece'), guns: Object.fromEntries(p.results.filter(r => r.piece.startsWith(GUN)).map(r => [r.piece.slice(GUN.length), r.k])), best: s.results.find(r => r.week === NEW_RULES) || null, week: s.results.find(r => r.week !== NEW_RULES) || null, paid: x.c, pays: PAID_WINS, xp: WIN_XP.m, achievements: await unlock(true) });
  }
  if (path === '/api/progress/fps/day' && method === 'GET') { const r = await db.prepare('SELECT score, wave FROM fps_surv WHERE user_id = ? AND week = ?').bind(uid, DAILY + fpsDay(now)).first(); return json({ day: fpsDay(now), used: !!r, score: r ? r.score : 0, wave: r ? r.wave : 0, ends: dayEnds(now) }); }
  if (method !== 'POST') return null;
  const open = id => db.prepare('INSERT INTO fps_open (user_id, id, piece, started) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET id = excluded.id, piece = excluded.piece, started = excluded.started').bind(uid, id, b.piece, now).run();
  if (path === '/api/progress/fps/day/start') {   // one try a day: the row is there from the start, with nothing in it, and only one can be made
    if (!PIECES.includes(b.piece)) return json({ error: 'Bad request.' }, 400);
    const day = fpsDay(now), got = await db.prepare('INSERT INTO fps_surv (user_id, week, score, wave, kills, piece, at) VALUES (?, ?, 0, 0, 0, ?, ?) ON CONFLICT(user_id, week) DO NOTHING').bind(uid, DAILY + day, b.piece, now).run();
    if (got.meta.changes !== 1) return json({ error: 'You already had your try today.' }, 409);
    const id = 'd' + day + '.' + crypto.randomUUID(); await open(id); await db.prepare('DELETE FROM fps_surv WHERE week >= ? AND week < ?').bind(DAILY, DAILY + day - 1).run();   // yesterday stays, for the winner
    return json({ ok: true, id, day });
  }
  if (path === '/api/progress/fps/day/score') {   // after every wave, and at the end
    const id = String(b.id || ''), day = +(/^d(\d+)\./.exec(id) || [])[1], r = day && await db.prepare('SELECT * FROM fps_open WHERE user_id = ? AND id = ?').bind(uid, id).first(); if (!r) return json({ error: 'That run is not open.' }, 409);
    if (now - r.started > DAY || !survivalOk(b.score, b.wave, b.kills, now - r.started, 2)) return json({ error: 'That score could not be checked, so it is not on the board.' }, 400);
    await db.prepare('UPDATE fps_surv SET score = ?1, wave = ?2, kills = ?3, at = ?4 WHERE user_id = ?5 AND week = ?6 AND score < ?1').bind(b.score, b.wave, b.kills, now, uid, DAILY + day).run();
    if (b.done === true) await db.prepare('DELETE FROM fps_open WHERE user_id = ? AND id = ?').bind(uid, id).run();
    return json({ ok: true, ...(b.done === true && { fresh: await unlock() }) });
  }
  if (path === '/api/progress/fps/start') {
    if (!PIECES.includes(b.piece)) return json({ error: 'Bad request.' }, 400);
    const id = (b.rules === 2 ? (b.big === true ? '2b.' : '2s.') : '') + crypto.randomUUID(); await open(id);
    return json({ ok: true, id });
  }
  if (path === '/api/progress/fps/end') {
    const first = KIND[String(b.id || '').split('.')[0]] || 0, r = /^[do]/.test(String(b.id || '')) && String(b.id).includes('.') ? null : await db.prepare('SELECT * FROM fps_open WHERE user_id = ? AND id = ?').bind(uid, String(b.id || '')).first();
    const gone = r && await db.prepare('DELETE FROM fps_open WHERE user_id = ? AND id = ?').bind(uid, r.id).run();   // each run counts once
    if (!r || gone.meta.changes !== 1) return json({ error: 'That run is not open.' }, 409);
    if (now - r.started > DAY || !survivalOk(b.score, b.wave, b.kills, now - r.started, first ? 2 : 1)) return json({ error: 'That score could not be checked, so it is not on the leaderboard.' }, 400);
    const before = await db.prepare('SELECT score FROM fps_surv WHERE user_id = ? AND week = ?').bind(uid, first).first();
    if (b.score) await db.batch([first, first + week].map(w => db.prepare(`INSERT INTO fps_surv (user_id, week, score, wave, kills, piece, at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, week)
      DO UPDATE SET score = excluded.score, wave = excluded.wave, kills = excluded.kills, piece = excluded.piece, at = excluded.at WHERE excluded.score > fps_surv.score`).bind(uid, w, b.score, b.wave, b.kills, r.piece, now)));
    return json({ ok: true, record: b.score > (before ? before.score : 0), fresh: await unlock() });
  }
  if (path === '/api/progress/fps/run/start') {   // the obstacle run: one for as many tries as somebody likes, on one course
    if (!PIECES.includes(b.piece) || typeof b.course !== 'string' || !Object.hasOwn(RUNS, b.course)) return json({ error: 'Bad request.' }, 400);
    const id = 'o' + b.course + '-' + fpsDay(now) + '.' + crypto.randomUUID(); await open(id); return json({ ok: true, id });
  }
  if (path === '/api/progress/fps/run/end') {   // a time has to fit between the start and now, and nobody is faster than the course allows
    const id = String(b.id || ''), m = /^o([a-z]+)-(\d+)\./.exec(id), r = m && Object.hasOwn(RUNS, m[1]) && await db.prepare('SELECT * FROM fps_open WHERE user_id = ? AND id = ?').bind(uid, id).first(); if (!r) return json({ error: 'That run is not open.' }, 409);
    const c = RUNS[m[1]], daily = c === RUNS.day; if (!PIECES.includes(b.piece) || !Number.isInteger(b.ms) || b.ms < c.least || b.ms >= RUN_MOST || now - r.started > DAY || b.ms > now - r.started + 1500 || (daily && +m[2] !== fpsDay(now))) return json({ error: 'That time could not be checked, so it is not on the board.' }, 400);
    const boards = daily ? [runBoard(c.id, fpsDay(now))] : [runBoard(c.id, 0), runBoard(c.id, week)], score = RUN_MOST - b.ms, before = await db.prepare('SELECT score FROM fps_surv WHERE user_id = ? AND week = ?').bind(uid, boards[0]).first();
    await db.batch([...boards.map(w => db.prepare(`INSERT INTO fps_surv (user_id, week, score, wave, kills, piece, at) VALUES (?, ?, ?, 0, 0, ?, ?) ON CONFLICT(user_id, week)
      DO UPDATE SET score = excluded.score, piece = excluded.piece, at = excluded.at WHERE excluded.score > fps_surv.score`).bind(uid, w, score, b.piece, now)), ...(daily ? [db.prepare('DELETE FROM fps_surv WHERE week >= ? AND week < ?').bind(runBoard(c.id, 0), boards[0] - 1)] : [])]);
    return json({ ok: true, record: score > (before ? before.score : 0) });
  }
  if (path === '/api/progress/fps/add') {
    await add(db, uid, b); const won = b.mid ? await match(db, uid, b, now, addSolo) : null;
    return json({ ok: true, ...(won && { match: won }), fresh: await unlock() });
  }
  return null;
}
