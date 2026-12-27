// Ratings for online 4-player chess.
// Every signed-in player checks in while the game runs and reports the final standings when it ends.
// The game counts once everyone has reported (or has been gone for 30 seconds) and most of the reports agree.
// Each player is then scored against every other signed-in player: finishing above someone is a win over them.
// Bots and players without an account are left out.
import { gameFinished } from './progress.js';
import { START, SAVE_MS, expected, kFactor, ratingOf, graceOf, hubSeen } from './games.js';

const CLS = 'v_fourp', MIN_PLIES = 8;
const GID = /^[A-Za-z0-9._-]{6,48}$/;
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const seatsOf = async (db, gid) => (await db.prepare('SELECT * FROM fp_seats WHERE gid = ? ORDER BY seat').bind(gid).all()).results;
// the rest of the site keeps working if games3.sql has not been run yet
const orElse = async (fn, fallback) => {
  try { return await fn(); } catch (e) { if (/no such table/i.test(String(e && e.message))) return fallback; throw e; }
};

// sit a player down, or mark them as still here. returns an error Response, or null
async function checkIn(db, user, b, now) {
  const gid = String(b.gid || ''), seat = b.seat;
  if (!GID.test(gid) || ![0, 1, 2, 3].includes(seat)) return json({ error: 'Bad request.' }, 400);
  await db.prepare('INSERT OR IGNORE INTO fp_seats (gid, seat, user_id, beat, created) VALUES (?, ?, ?, ?, ?)').bind(gid, seat, user.id, now, now).run();
  const got = await db.prepare("UPDATE fp_seats SET beat = CASE WHEN status = 'live' THEN ? ELSE beat END WHERE gid = ? AND seat = ? AND user_id = ?").bind(now, gid, seat, user.id).run();
  return got.meta.changes === 1 ? null : json({ error: 'That seat is already taken.' }, 409);
}

export async function fourBeat(env, user, b, now) {
  return (await checkIn(env.DB, user, b || {}, now)) || json({ ok: true });
}

// the standings must rank all four seats: every place is 1 + the number of seats that finished above it
function cleanPlaces(p) {
  if (!Array.isArray(p) || p.length !== 4 || !p.every(x => Number.isInteger(x))) return null;
  return p.every(x => x === 1 + p.filter(y => y < x).length) ? p.join(',') : null;
}

export async function fourReport(env, user, b, now) {
  const db = env.DB;
  b = b || {};
  const places = cleanPlaces(b.places);
  if (!places) return json({ error: 'Bad request.' }, 400);
  const bad = await checkIn(db, user, b, now);
  if (bad) return bad;
  const plies = Math.min(1000, Math.max(0, Math.floor(+b.plies) || 0));
  await db.prepare("UPDATE fp_seats SET places = ?, plies = ? WHERE gid = ? AND seat = ? AND places IS NULL AND status = 'live'").bind(places, plies, b.gid, b.seat).run();
  let rows = await seatsOf(db, b.gid);
  if (rows.every(r => r.status === 'live')) {
    const quiet = rows.some(r => r.places == null), hub = quiet ? await hubSeen(env, { gid: b.gid }) : [], grace = graceOf(env) + (hub ? 0 : SAVE_MS);
    const lastBeat = r => Math.max(r.beat, ...(hub || []).filter(s => s.uid === r.user_id && s.seat === r.seat).map(s => s.at));
    const missing = rows.filter(r => r.places == null && now - lastBeat(r) < grace);
    if (missing.length) return json({ ok: true, status: 'pending' });
    await settle(db, b.gid, rows, now);
    rows = await seatsOf(db, b.gid);
  }
  const mine = rows.find(r => r.user_id === user.id);
  return json({ ok: true, status: mine.status, rated: !!mine.rated, place: mine.place, before: mine.r_before, after: mine.r_after });
}

async function settle(db, gid, rows, now) {
  const votes = {}, voted = rows.filter(r => r.places != null);
  for (const r of voted) votes[r.places] = (votes[r.places] || 0) + 1;
  const [top, n] = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
  const agreed = n * 2 > voted.length;
  // claim the game first, so two reports at once can't change ratings twice
  const claim = await db.prepare("UPDATE fp_seats SET status = ? WHERE gid = ? AND status = 'live'").bind(agreed ? 'final' : 'disputed', gid).run();
  if (!agreed || !claim.meta.changes) return;
  const place = top.split(',').map(Number);
  const plies = Math.min(...voted.filter(r => r.places === top).map(r => r.plies));
  const players = rows.filter(r => r.user_id > 0);
  const stmts = rows.map(r => db.prepare('UPDATE fp_seats SET place = ? WHERE gid = ? AND seat = ?').bind(place[r.seat], gid, r.seat));
  if (players.length > 1 && plies >= MIN_PLIES) {
    const rt = await Promise.all(players.map(r => ratingOf(db, r.user_id, CLS)));
    players.forEach((r, i) => {
      let sum = 0;
      players.forEach((o, j) => {
        if (i === j) return;
        const a = place[r.seat], z = place[o.seat];
        sum += (a < z ? 1 : a > z ? 0 : 0.5) - expected(rt[i].rating, rt[j].rating);
      });
      const delta = Math.round(kFactor(rt[i].n) * sum / (players.length - 1));
      stmts.push(
        db.prepare('UPDATE fp_seats SET rated = 1, r_before = ?, r_after = ? WHERE gid = ? AND seat = ?').bind(rt[i].rating, rt[i].rating + delta, gid, r.seat),
        db.prepare('INSERT INTO ratings (user_id, cls, rating, n) VALUES (?, ?, ?, 1) ON CONFLICT(user_id, cls) DO UPDATE SET rating = rating + ?, n = n + 1')
          .bind(r.user_id, CLS, START + delta, delta));
    });
  }
  await db.batch(stmts);
  await gameFinished(db, players.map(r => r.user_id), now);
}

// finished 4-player games in the same shape as the other online games
export const fourList = (db, uid, before, limit) => orElse(async () => {
  const rows = (await db.prepare(
    `SELECT f.*, (SELECT GROUP_CONCAT(COALESCE(u.display, 'Deleted player'), ', ') FROM fp_seats o LEFT JOIN users u ON u.id = o.user_id WHERE o.gid = f.gid AND o.seat != f.seat) AS others
    FROM fp_seats f WHERE f.user_id = ? AND f.created < ? AND (f.places IS NOT NULL OR f.status != 'live') ORDER BY f.created DESC LIMIT ?`
  ).bind(uid, before, limit).all()).results;
  return rows.map(r => ({
    gid: r.gid, kind: 'fourp', cls: CLS, status: r.status === 'live' ? 'pending' : r.status, reason: null, rated: !!r.rated, plies: r.plies,
    tc: { min: 0, inc: 0 }, t: r.created, color: 'w', opp: r.others || 'bots', place: r.place,
    outcome: r.status === 'final' ? (r.place === 1 ? 'win' : 'loss') : null, before: r.r_before, after: r.r_after
  }));
}, []);

export const fourHistory = (db, uid) => orElse(async () => {
  const rows = (await db.prepare('SELECT r_before, r_after FROM fp_seats WHERE user_id = ? AND rated = 1 ORDER BY created DESC LIMIT 1000').bind(uid).all()).results.reverse();
  return rows.length ? [rows[0].r_before, ...rows.map(r => r.r_after)] : [];
}, []);

export const fourRecord = (db, uid) => orElse(async () => {
  const r = await db.prepare("SELECT COUNT(*) AS n, SUM(CASE WHEN place = 1 THEN 1 ELSE 0 END) AS w FROM fp_seats WHERE user_id = ? AND rated = 1").bind(uid).first();
  return { n: r.n, w: r.w || 0 };
}, { n: 0, w: 0 });

// called when a player deletes their account
export const fourForget = (db, uid) => orElse(() => db.prepare('UPDATE fp_seats SET user_id = 0 WHERE user_id = ?').bind(uid).run(), null);
