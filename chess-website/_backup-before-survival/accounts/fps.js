// FPS Chess on the account: numbers, the Survival boards, and XP for beating real people.
// The page in public/fps/record.js sends everything here. The numbers come from the player's own browser and can be faked, so
// they are only shown to that player, and their achievements give no XP. What other people see is checked as far as possible:
//   Survival   the server keeps the start time, and a score has to fit the wave, the kills and the time it really took
//   XP         only when a winner and a loser, two different accounts, report the same match
import { haunted } from './admin.js';
import { myRank } from './ranked.js';
const COLS = ['n', 'w', 'k', 'd', 'h', 's', 'l', 'f', 't'], MOST = { n: 500, w: 500, k: 5000, d: 5000, h: 5000, s: 2e5, l: 2e5, f: 2000, t: 86400 };   // the most one message may add
const LATE = 'late';   // not a kind of match: kills by something thrown before its owner died. They are in the numbers of the real match too
export const FPS_MODES = ['surv', 'ffa', 'team', 'flags', 'one', 'zom', 'coop', 'duel', 'solo', 'chess', 'rank', LATE];   // rank: ranked duels, chess: the captures in a game of chess
const PIECES = 'pnbrqk'.split('');
export const WIN_XP = { m: 30, d: 10 }, PAID_WINS = 5;   // m: a match, d: a duel with a friend. PAID_WINS: how many a day give XP
const DAY = 864e5, GAP = 6e4, TOGETHER = 9e5;            // GAP: between two wins that pay. TOGETHER: both reports have to come within this

const int = (v, most) => (Number.isFinite(+v) ? Math.max(0, Math.min(most, Math.floor(+v))) : 0);
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

// ----- Survival: what is possible. The same numbers as waveOf(), SORTS and update() in public/fps/survival.js -----
const crowd = w => Math.min(36, Math.round(4 + w * 1.7)) + (w % 5 === 0 ? 1 : 0);
export function survivalOk(score, wave, kills, ms) {
  if (![score, wave, kills].every(Number.isInteger) || score < 0 || kills < 0 || wave < 1 || wave > 300) return false;
  let secs = 0, most = 0, least = 0, bodies = 0;
  for (let w = 1; w <= wave; w++) {
    const n = crowd(w), done = w < wave;
    most += 3 * (n * 500 + (w % 5 === 0 ? 1550 + w * 100 : 0)) + (done ? 200 * w + 500 : 0); bodies += n * 3;
    if (done) { secs += (n - 1) * Math.max(.4, 1.6 - w * .08) + 3; least += n; }   // they come in one at a time, and there is a break after every wave
  }
  return score <= most && kills >= least && kills <= bodies && ms >= secs * 950;
}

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

// ----- requests -----
export async function handleFps(db, uid, path, method, b, now, { json, addSolo, unlock, week }) {
  if (path === '/api/progress/fps/rank' && method === 'GET') { try { return json(await myRank(db, uid, now)); } catch (e) { if (/no such table: (main\.)?fps_rank/i.test(String(e && e.message))) return json({ error: 'Ranked is not set up on the server yet.' }, 503); throw e; } }
  if (path === '/api/progress/fps' && method === 'GET') {
    const [m, p, s, x] = await Promise.all([db.prepare('SELECT * FROM fps_mode WHERE user_id = ?').bind(uid).all(), db.prepare('SELECT * FROM fps_piece WHERE user_id = ?').bind(uid).all(),
      db.prepare('SELECT week, score, wave, kills, piece FROM fps_surv WHERE user_id = ? AND week IN (0, ?)').bind(uid, week).all(),
      db.prepare('SELECT COUNT(*) AS c FROM fps_match WHERE user_id = ? AND paid >= ?').bind(uid, Math.floor(now / DAY) * DAY).first()]);
    const cut = (rows, key) => Object.fromEntries(rows.map(({ user_id, [key]: k, ...r }) => [k, r]));
    return json({ modes: cut(m.results.filter(r => r.mode !== LATE), 'mode'), pieces: cut(p.results, 'piece'), best: s.results.find(r => !r.week) || null, week: s.results.find(r => r.week) || null, paid: x.c, pays: PAID_WINS, xp: WIN_XP.m, achievements: await unlock(true) });
  }
  if (method !== 'POST') return null;
  if (path === '/api/progress/fps/start') {
    if (!PIECES.includes(b.piece)) return json({ error: 'Bad request.' }, 400);
    const id = crypto.randomUUID();
    await db.prepare('INSERT INTO fps_open (user_id, id, piece, started) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET id = excluded.id, piece = excluded.piece, started = excluded.started').bind(uid, id, b.piece, now).run();
    return json({ ok: true, id });
  }
  if (path === '/api/progress/fps/end') {
    const r = await db.prepare('SELECT * FROM fps_open WHERE user_id = ? AND id = ?').bind(uid, String(b.id || '')).first();
    const gone = r && await db.prepare('DELETE FROM fps_open WHERE user_id = ? AND id = ?').bind(uid, r.id).run();   // each run counts once
    if (!r || gone.meta.changes !== 1) return json({ error: 'That run is not open.' }, 409);
    if (now - r.started > DAY || !survivalOk(b.score, b.wave, b.kills, now - r.started)) return json({ error: 'That score could not be checked, so it is not on the leaderboard.' }, 400);
    const before = await db.prepare('SELECT score FROM fps_surv WHERE user_id = ? AND week = 0').bind(uid).first();
    if (b.score) await db.batch([0, week].map(w => db.prepare(`INSERT INTO fps_surv (user_id, week, score, wave, kills, piece, at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, week)
      DO UPDATE SET score = excluded.score, wave = excluded.wave, kills = excluded.kills, piece = excluded.piece, at = excluded.at WHERE excluded.score > fps_surv.score`).bind(uid, w, b.score, b.wave, b.kills, r.piece, now)));
    return json({ ok: true, record: b.score > (before ? before.score : 0), fresh: await unlock() });
  }
  if (path === '/api/progress/fps/add') {
    await add(db, uid, b); const won = b.mid ? await match(db, uid, b, now, addSolo) : null;
    return json({ ok: true, ...(won && { match: won }), fresh: await unlock() });
  }
  return null;
}
