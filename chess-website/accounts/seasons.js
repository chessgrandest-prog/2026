// Ranked Blunderground in seasons: a fresh ladder every month. And rank badges, which other people see next to a name.
// Needs accounts/seasons.sql. Without it ranked works as it always did: one ladder that never ends.
//
// Nobody presses a button on the first of the month. Whoever touches ranked first in a new month closes the old season, in one go:
//   everybody's result is written down in fps_season, with their place, and every rating slides halfway back to 1200
//   matches, wins and opponents start at zero, so everybody needs PLACED matches again before they have a rank
// The first season is simply the ladder as it stood when this came along.
// A month nobody played in is skipped. Seasons start at the same moment as the run of the day: midnight in Chicago in winter, 1 AM in summer.
import { START } from './games.js';
import { PLACED, FOES, RANKS, rankName } from './ranked.js';
import { SHIFT } from './fps.js';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const seasonOf = now => { const d = new Date(now - SHIFT); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };
export const startOf = id => Date.UTC(Math.floor(id / 12), id % 12, 1) + SHIFT;
export const seasonName = id => MONTHS[id % 12] + ' ' + Math.floor(id / 12);
export const KEEP = .5;   // how much of the distance to 1200 is left after a season
export const noTable = e => /no such table: (main\.)?fps_(seasons?|badges|jobs)\b/i.test(String(e && e.message));

// ----- the title of whoever wins a season. title_pick keeps CROWN + the season -----
export const CROWN = 1e6;
export const crownTitle = pick => (pick > CROWN && pick < 2 * CROWN ? RANKS[0][1] + ' of ' + seasonName(pick - CROWN) : '');
export const crowns = async (db, uid, now) => {
  try { await openSeason(db, now); return (await db.prepare('SELECT season FROM fps_season WHERE user_id = ? AND place = 1 ORDER BY season DESC').bind(uid).all()).results.map(r => CROWN + r.season); }
  catch (e) { if (noTable(e)) return []; throw e; }
};

// ----- closing one season and opening the next -----
const known = new WeakMap();   // what this copy of the server has already seen, so it does not ask every time
export async function openSeason(db, now) {   // { id, start } of the season we are in, or null when the tables are not there
  const id = seasonOf(now), was = known.get(db); if (was && was.id >= id) return was;
  try {
    let last = await db.prepare('SELECT id, start FROM fps_seasons ORDER BY id DESC LIMIT 1').first();
    if (!last || last.id < id) {
      const real = await db.prepare('SELECT 1 FROM test_players LIMIT 0').first().then(() => ' AND user_id NOT IN (SELECT user_id FROM test_players)', () => ''), listed = `n >= ${PLACED} AND foes >= ${FOES}${real}`;   // the owner's test accounts can't win a season
      const st = [db.prepare('INSERT INTO fps_seasons (id, start, at) VALUES (?, ?, ?)').bind(id, last ? startOf(id) : 0, now)];   // first of all: if somebody else was faster, this fails and nothing below happens
      if (last) st.push(
        db.prepare(`INSERT INTO fps_season (season, user_id, rating, peak, n, w, foes, place) SELECT ?1, user_id, rating, peak, n, w, foes,
          CASE WHEN ${listed} THEN RANK() OVER (PARTITION BY ${listed} ORDER BY rating DESC) END FROM fps_rank WHERE n > 0`).bind(last.id),
        db.prepare(`UPDATE fps_rank SET rating = ${START} + CAST(ROUND((rating - ${START}) * ${KEEP}) AS INTEGER), peak = ${START} + CAST(ROUND((rating - ${START}) * ${KEEP}) AS INTEGER), n = 0, w = 0, foes = 0, streak = 0`));
      try { await db.batch(st); } catch (e) { if (noTable(e) || !/unique|constraint/i.test(String(e && e.message))) throw e; }
      last = await db.prepare('SELECT id, start FROM fps_seasons ORDER BY id DESC LIMIT 1').first();
    }
    known.set(db, last); return last;
  } catch (e) { if (noTable(e)) return null; throw e; }
}

// ----- what people see of it -----
const row = r => ({ season: r.season, name: seasonName(r.season), rating: r.rating, rank: rankName(r.rating, r.n), place: r.place, n: r.n, w: r.w });
export async function pastSeasons(db, uid) {   // the newest first
  try { return (await db.prepare('SELECT season, rating, n, w, place FROM fps_season WHERE user_id = ? ORDER BY season DESC LIMIT 24').bind(uid).all()).results.map(row); }
  catch (e) { if (noTable(e)) return []; throw e; }
}
export async function profileSeasons(db, uid, now) {   // for a profile: this season and the ones before, or null when they never played ranked. Never a reason for a profile not to open
  try {
    const s = await openSeason(db, now), me = await db.prepare('SELECT rating, n, w FROM fps_rank WHERE user_id = ?').bind(uid).first(), past = s ? await pastSeasons(db, uid) : [];
    if (!me || !me.n && !past.length) return null;
    return { season: s && seasonName(s.id), rating: me.rating, rank: rankName(me.rating, me.n), n: me.n, w: me.w, past };
  } catch (e) { return null; }
}
// The season on a leaderboard: when it ends, and who won the last one. Names only of players who chose to be seen, and never a test player
export async function seasonInfo(db, now, uid) {
  const s = await openSeason(db, now); if (!s) return null;
  const last = await db.prepare('SELECT MAX(season) AS s FROM fps_season').first(), out = { id: s.id, name: seasonName(s.id), ends: startOf(s.id + 1), last: null };
  if (last && last.s) {
    const l = (await db.prepare(`SELECT u.display AS name, r.rating, r.user_id AS uid, COALESCE(p.board, 0) AS shown FROM fps_season r JOIN users u ON u.id = r.user_id LEFT JOIN progress p ON p.user_id = r.user_id WHERE r.season = ? AND r.place = 1 LIMIT 5`).bind(last.s).all()).results;
    if (l.length) out.last = { name: seasonName(last.s), rating: l[0].rating, names: l.map(x => x.shown || x.uid === uid ? x.name : 'Somebody who hides from this list') };
  }
  return out;
}

// ----- what ranked has earned in the Locker -----
// w: matches won. top: the best rank reached with enough matches, 1 (the lowest) to 5. end: the best rank in which a season was finished. won: seasons won
export async function earned(db, uid, now) {
  const no = { w: 0, top: 0, end: 0, won: 0 }, level = (rating, n) => { const i = RANKS.findIndex(r => r[1] === rankName(rating, n)); return i < 0 ? 0 : RANKS.length - i; };
  await openSeason(db, now);
  const me = await db.prepare('SELECT rating, peak, n, w FROM fps_rank WHERE user_id = ?').bind(uid).first(); if (me) { no.w = me.w; no.top = level(me.peak, me.n); }
  try {
    for (const r of (await db.prepare('SELECT rating, peak, n, w, place FROM fps_season WHERE user_id = ?').bind(uid).all()).results) { no.w += r.w; no.top = Math.max(no.top, level(r.peak, r.n)); no.end = Math.max(no.end, level(r.rating, r.n)); if (r.place === 1) no.won++; }
  } catch (e) { if (!noTable(e)) throw e; }
  return no;
}

// ----- badges -----
// In a room people tell each other their names, and a page can say whatever it likes. So nobody says "I am a Grim Reaper". They pass on a code that
// only the server and their own page know, and whoever sees the name asks the server whose code it is. A badge is only shown when the names are the same.
// A code lasts half a day, so an old one that somebody wrote down is worth nothing.
export const CODE = /^[A-Za-z0-9]{16}$/, LASTS = 432e5;
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', fresh = () => [...crypto.getRandomValues(new Uint8Array(16))].map(n => ABC[n % ABC.length]).join('');
export async function myBadge(db, uid, now) {
  try {
    const r = await db.prepare('SELECT code, at FROM fps_badges WHERE user_id = ?').bind(uid).first(); if (r && now - r.at < LASTS / 2) return r.code;
    const code = fresh(); await db.prepare('INSERT INTO fps_badges (user_id, code, at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET code = excluded.code, at = excluded.at').bind(uid, code, now).run(); return code;
  } catch (e) { if (noTable(e)) return ''; throw e; }
}
export async function badges(db, text, now) {   // codes with commas between them. Anybody may ask, also without an account
  const l = [...new Set(String(text || '').split(','))].filter(c => CODE.test(c)).slice(0, 10), out = {}; if (!l.length) return out;
  try {
    await openSeason(db, now);
    const r = await db.prepare(`SELECT b.code, u.display AS name, k.rating, k.n, (SELECT COUNT(*) FROM fps_season s WHERE s.user_id = b.user_id AND s.place = 1) AS won
      FROM fps_badges b JOIN users u ON u.id = b.user_id LEFT JOIN fps_rank k ON k.user_id = b.user_id WHERE b.code IN (${l.map(() => '?').join()}) AND b.at > ?`).bind(...l, now - LASTS).all();
    for (const x of r.results) { const rank = rankName(x.rating || 0, x.n || 0), i = RANKS.findIndex(y => y[1] === rank); out[x.code] = { name: x.name, rank, r: i < 0 ? 0 : RANKS.length - i, won: x.won }; }
  } catch (e) { if (!noTable(e)) throw e; }
  return out;
}

export const forgetSeasons = ['fps_season', 'fps_badges', 'fps_jobs'];
