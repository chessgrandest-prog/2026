// Online game history and Elo ratings.
// Online games run directly between two browsers, so the server never sees the moves.
// Instead each player reports the finished game, and the server only counts it
// (and changes ratings) once BOTH players report the same result.

import { gameFinished } from './progress.js';
import { fourBeat, fourReport, fourList, fourHistory, fourRecord } from './fourplayer.js';
import { haunted } from './admin.js';
import { playerNamed } from './logins.js';
import { tourAllows, tourCasual } from './tournaments.js';

export const START = 1200;
const RESULTS = new Set(['1-0', '0-1', '1/2-1/2']);
const CLASSES = ['bullet', 'blitz', 'rapid', 'classical', 'battle', 'fps'];
// online variants that get their own rating, stored as 'v_<name>' (4-player is 'v_fourp', see fourplayer.js)
const VARIANTS = new Set(['c960', 'koth', 'three', 'anti', 'atomic', 'horde', 'race', 'crazy', 'fog', 'dice', 'checkers']);
// casual games that never get a rating, stored as 'v_odds' and 'v_army' (js/deals.js). 'v_slow' is written by slow.js alone
const CASUAL = new Set(['odds', 'army']);
const variantOf = (kind, v) => kind === 'chess' && (VARIANTS.has(v) || CASUAL.has(v)) ? v : null;
const casual = cls => cls.startsWith('v_') && CASUAL.has(cls.slice(2));
const KINDS = ['chess', 'battle', 'fps'];
export const isClass = c => CLASSES.includes(c) || c === 'v_fourp' || (c.startsWith('v_') && VARIANTS.has(c.slice(2)));
const MAX_PGN = 20000;
export const GRACE_MS = 30000;   // how long a player has to come back before the game counts as a loss
export const graceOf = env => +(env && env.GRACE_MS) || GRACE_MS;
export const SAVE_MS = 30000;    // check-ins over the live connection reach the database this often (see beat() in hub.js, which knows the exact time)

// What the live hub knows about who is still in this game: [{ uid, seat, at, plies }]. null when it does not answer
export async function hubSeen(env, ask) {
  if (!env.HUB) return [];   // no live connections here, so every check-in went straight to the database
  try {
    const r = await env.HUB.get(env.HUB.idFromName('hub')).fetch('https://hub/seen', { method: 'POST', body: JSON.stringify(ask) });
    const list = r.ok ? await r.json() : null; return Array.isArray(list) ? list : null;
  } catch (e) { return null; }
}

// How many moves each player's own page saw, written down with their check-ins (accounts/sturdy.sql).
// Up to PROVEN moves the exact number matters, for ratings and XP. After that it is not written any more.
export const PROVEN = 10;
const noTable = e => /no such table/i.test(String(e && e.message));
export const cleanPlies = v => Number.isInteger(v) && v >= 0 ? Math.min(1000, v) : null;   // null: a page that does not say
async function notePlies(db, gid, uid, plies) {
  if (plies == null) return;
  try {
    await db.prepare('INSERT INTO game_seen (gid, user_id, plies) VALUES (?, ?, ?) ON CONFLICT(gid, user_id) DO UPDATE SET plies = excluded.plies WHERE excluded.plies > plies AND plies < ' + PROVEN)
      .bind(gid, uid, plies).run();
  } catch (e) { if (!noTable(e)) throw e; }
}
async function pliesSeen(db, gid, uid) {
  try { const r = await db.prepare('SELECT plies FROM game_seen WHERE gid = ? AND user_id = ?').bind(gid, uid).first(); return r ? r.plies : null; }
  catch (e) { if (noTable(e)) return null; throw e; }
}
// the hub writes down the last check-in of a page that closed
export async function saveBeat(db, uid, k) {
  if (k.seat != null) return void await db.prepare("UPDATE fp_seats SET beat = ?1 WHERE gid = ?2 AND seat = ?3 AND user_id = ?4 AND status = 'live' AND beat < ?1").bind(k.at, k.gid, k.seat, uid).run();
  await db.prepare(`UPDATE games SET w_beat = CASE WHEN white_id = ?1 THEN MAX(COALESCE(w_beat, 0), ?2) ELSE w_beat END, b_beat = CASE WHEN black_id = ?1 THEN MAX(COALESCE(b_beat, 0), ?2) ELSE b_beat END
    WHERE gid = ?3 AND status = 'live' AND (white_id = ?1 OR black_id = ?1)`).bind(uid, k.at, k.gid).run();
  await notePlies(db, k.gid, uid, k.plies);
}

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

// time control -> rating class (the usual "minutes + 40 x increment" estimate)
export function classOf(kind, min, inc) {
  if (kind === 'battle' || kind === 'fps') return kind;
  if (!min) return 'untimed';
  const t = min * 60 + inc * 40;
  return t < 180 ? 'bullet' : t < 480 ? 'blitz' : t < 1500 ? 'rapid' : 'classical';
}

export const expected = (ra, rb) => 1 / (1 + Math.pow(10, (rb - ra) / 400));
export const kFactor = n => (n < 20 ? 40 : 20);

export async function ratingOf(db, uid, cls) {
  const r = await db.prepare('SELECT rating, n FROM ratings WHERE user_id = ? AND cls = ?').bind(uid, cls).first();
  return r ? { rating: r.rating, n: r.n } : { rating: START, n: 0 };
}

// every rating a player has, as { blitz: {r, n}, ... }
export async function ratingsFor(db, uid) {
  const rows = await db.prepare('SELECT cls, rating, n FROM ratings WHERE user_id = ?').bind(uid).all();
  const out = {};
  for (const r of rows.results) if (isClass(r.cls)) out[r.cls] = { r: r.rating, n: r.n };
  return out;
}

// called when a player deletes their account
export function cleanupForDelete(db, uid) {
  return [
    db.prepare('DELETE FROM ratings WHERE user_id = ?').bind(uid),
    db.prepare('UPDATE games SET white_id = 0 WHERE white_id = ?').bind(uid),
    db.prepare('UPDATE games SET black_id = 0 WHERE black_id = ?').bind(uid),
    db.prepare('DELETE FROM games WHERE white_id = 0 AND black_id = 0')
  ];
}

async function finalize(db, g, now) {
  // both players reported; do they agree?
  if (g.w_res !== g.b_res) {
    await db.prepare("UPDATE games SET status = 'disputed' WHERE gid = ? AND status = 'pending'").bind(g.gid).run();
    return 'disputed';
  }
  const rated = g.cls !== 'untimed' && !casual(g.cls) && (g.kind === 'battle' || g.plies >= 4) && g.white_id && g.black_id && g.white_id !== g.black_id && !(await haunted(db, g.gid)) && !(await tourCasual(db, g.gid));
  let wb = null, bb = null, wa = null, ba = null, W, B;
  if (rated) {
    [W, B] = await Promise.all([ratingOf(db, g.white_id, g.cls), ratingOf(db, g.black_id, g.cls)]);
    const sw = g.w_res === '1-0' ? 1 : g.w_res === '0-1' ? 0 : 0.5;
    const ew = expected(W.rating, B.rating);
    wb = W.rating; bb = B.rating;
    wa = Math.round(W.rating + kFactor(W.n) * (sw - ew));
    ba = Math.round(B.rating + kFactor(B.n) * ((1 - sw) - (1 - ew)));
  }
  // claim the game first, so a duplicate report can't change ratings twice
  const claim = await db.prepare(
    "UPDATE games SET status = 'final', rated = ?, w_before = ?, b_before = ?, w_after = ?, b_after = ? WHERE gid = ? AND status = 'pending'"
  ).bind(rated ? 1 : 0, wb, bb, wa, ba, g.gid).run();
  if (!claim.meta || claim.meta.changes !== 1) return 'final';
  if (rated) {
    const up = (uid, delta) => db.prepare(
      'INSERT INTO ratings (user_id, cls, rating, n) VALUES (?, ?, ?, 1) ON CONFLICT(user_id, cls) DO UPDATE SET rating = rating + ?, n = n + 1'
    ).bind(uid, g.cls, START + delta, delta);
    await db.batch([up(g.white_id, wa - W.rating), up(g.black_id, ba - B.rating)]);
  }
  await gameFinished(db, [g.white_id, g.black_id], now);
  return 'final';
}

async function report(req, env, user, body, now) {
  const db = env.DB;
  const b = body || {};
  const gid = String(b.gid || ''), kind = KINDS.includes(b.kind) ? b.kind : 'chess';
  const color = b.color === 'b' ? 'b' : b.color === 'w' ? 'w' : null;
  const res = String(b.result || '');
  const oppName = String(b.opp || '').trim().toLowerCase();
  if (!/^[A-Za-z0-9._-]{6,48}$/.test(gid) || gid.startsWith('slow') || !color || !RESULTS.has(res) || !/^[a-z0-9_]{3,20}$/.test(oppName))
    return json({ error: 'Bad request.' }, 400);
  const opp = await playerNamed(db, oppName, gid, user.id);
  if (!opp || opp.id === user.id) return json({ error: 'Opponent not found.' }, 404);
  const white = color === 'w' ? user.id : opp.id, black = color === 'w' ? opp.id : user.id;
  if (!(await tourAllows(db, gid, white, black))) return json({ error: 'That game id is already used.' }, 409);
  const min = Math.min(180, Math.max(0, +(b.tc && b.tc.min) || 0)), inc = Math.min(60, Math.max(0, +(b.tc && b.tc.inc) || 0));
  const plies = Math.min(1000, Math.max(0, +b.plies || 0));
  const variant = variantOf(kind, b.variant);
  const pgn = kind === 'chess' && (!variant || CASUAL.has(variant)) ? String(b.pgn || '').slice(0, MAX_PGN) : '';
  const cls = variant ? 'v_' + variant : classOf(kind, min, inc);

  let g = await db.prepare('SELECT * FROM games WHERE gid = ?').bind(gid).first();
  if (!g) {
    try {
      await db.prepare(
        "INSERT INTO games (gid, kind, cls, white_id, black_id, w_res, b_res, pgn, tc_min, tc_inc, plies, created, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')"
      ).bind(gid, kind, cls, white, black, color === 'w' ? res : null, color === 'b' ? res : null, pgn, min, inc, plies, now).run();
      return json({ ok: true, status: 'pending' });
    } catch (e) {
      g = await db.prepare('SELECT * FROM games WHERE gid = ?').bind(gid).first();   // the other player's report landed first
      if (!g) return json({ error: 'Could not save the game.' }, 500);
    }
  }
  if (g.white_id !== white || g.black_id !== black || g.kind !== kind || ((variant || g.cls.startsWith('v_')) && g.cls !== cls)) return json({ error: 'That game id is already used.' }, 409);
  if (g.status !== 'pending' && g.status !== 'live') return json({ ok: true, status: g.status });
  const mine = color === 'w' ? 'w_res' : 'b_res', theirs = color === 'w' ? 'b_res' : 'w_res';
  if (g[mine] == null) {
    await db.prepare(`UPDATE games SET ${mine} = ?, pgn = CASE WHEN pgn = '' THEN ? ELSE pgn END, plies = CASE WHEN ${theirs} IS NULL THEN ? ELSE MIN(plies, ?) END, status = 'pending' WHERE gid = ? AND ${mine} IS NULL AND status IN ('live', 'pending')`).bind(res, pgn, plies, plies, gid).run();   // when the two counts differ, the lower one decides whether the game was long enough
    g = await db.prepare('SELECT * FROM games WHERE gid = ?').bind(gid).first();
  }
  if (g.w_res == null || g.b_res == null) return json({ ok: true, status: g.status === 'live' ? 'pending' : g.status });
  const status = await finalize(db, g, now);
  const out = await db.prepare('SELECT status, rated, w_before, b_before, w_after, b_after FROM games WHERE gid = ?').bind(gid).first();
  return json({ ok: true, status, rated: !!out.rated, before: color === 'w' ? out.w_before : out.b_before, after: color === 'w' ? out.w_after : out.b_after });
}

// results between two players, from the first one's side
export async function headToHead(db, me, other) {
  const h = {};
  for (const k of KINDS) h[k] = { w: 0, d: 0, l: 0 };
  const all = await db.prepare(
    "SELECT kind, white_id, w_res FROM games WHERE status = 'final' AND ((white_id = ? AND black_id = ?) OR (white_id = ? AND black_id = ?))"
  ).bind(me, other, other, me).all();
  for (const r of all.results) {
    const white = r.white_id === me, k = h[r.kind]; if (!k) continue;
    if (r.w_res === '1/2-1/2') k.d++; else if ((r.w_res === '1-0') === white) k.w++; else k.l++;
  }
  return h;
}

// how many finished online games a player has won, drawn and lost (4-player: first place counts as a win)
export async function recordOf(db, uid) {
  const r = await db.prepare(
    `SELECT COUNT(*) AS n, SUM(CASE WHEN w_res = '1/2-1/2' THEN 1 ELSE 0 END) AS d,
      SUM(CASE WHEN (white_id = ?1 AND w_res = '1-0') OR (black_id = ?1 AND w_res = '0-1') THEN 1 ELSE 0 END) AS w
    FROM games WHERE status = 'final' AND (white_id = ?1 OR black_id = ?1)`).bind(uid).first();
  const f = await fourRecord(db, uid), n = r.n + f.n, w = (r.w || 0) + f.w, d = r.d || 0;
  return { n, w, d, l: n - w - d };
}

async function list(env, user, url, now) {
  const db = env.DB, me = user.id;
  const limit = Math.min(100, Math.max(1, +url.searchParams.get('limit') || 50));
  const before = +url.searchParams.get('before') || now + 1;
  const withName = String(url.searchParams.get('with') || '').trim().toLowerCase();
  let withId = null;
  if (withName) {
    const o = /^[a-z0-9_]{3,20}$/.test(withName) && await db.prepare('SELECT id FROM users WHERE username = ?').bind(withName).first();
    if (!o) return json({ error: 'No such player.' }, 404);
    withId = o.id;
  }
  const old = await db.prepare("DELETE FROM games WHERE status IN ('pending', 'live') AND created < ?").bind(now - 30 * 864e5).run();
  if (old.meta && old.meta.changes) try { await db.prepare('DELETE FROM game_seen WHERE gid NOT IN (SELECT gid FROM games)').run(); } catch (e) { if (!noTable(e)) throw e; }
  const q = `SELECT g.gid, g.kind, g.cls, g.status, g.reason, g.rated, g.plies, g.tc_min, g.tc_inc, g.created, g.white_id, g.black_id, g.w_res, g.b_res,
      g.w_before, g.b_before, g.w_after, g.b_after, wu.display AS wname, bu.display AS bname
    FROM games g LEFT JOIN users wu ON wu.id = g.white_id LEFT JOIN users bu ON bu.id = g.black_id
    WHERE (g.white_id = ? OR g.black_id = ?) AND g.status != 'live' AND g.created < ?` + (withId ? ' AND (g.white_id = ? OR g.black_id = ?)' : '') +
    ' ORDER BY g.created DESC LIMIT ?';
  const args = withId ? [me, me, before, withId, withId, limit] : [me, me, before, limit];
  const rows = (await db.prepare(q).bind(...args).all()).results;
  let games = rows.map(r => {
    const white = r.white_id === me, mine = white ? r.w_res : r.b_res;
    let outcome = null;
    if (r.status === 'final') outcome = mine === '1/2-1/2' ? 'draw' : (mine === '1-0') === white ? 'win' : 'loss';
    return {
      gid: r.gid, kind: r.kind, cls: r.cls, status: r.status, reason: r.reason || null, rated: !!r.rated, plies: r.plies,
      tc: { min: r.tc_min, inc: r.tc_inc }, t: r.created, color: white ? 'w' : 'b',
      opp: (white ? r.bname : r.wname) || 'Deleted player', outcome,
      before: white ? r.w_before : r.b_before, after: white ? r.w_after : r.b_after
    };
  });
  if (!withId) games = games.concat(await fourList(db, me, before, limit)).sort((a, b) => b.t - a.t).slice(0, limit);
  const out = { games, ratings: await ratingsFor(db, me) };
  if (withId) {
    out.h2h = await headToHead(db, me, withId);
  }
  return json(out);
}

async function one(env, user, gid) {
  if (!/^[A-Za-z0-9._-]{6,48}$/.test(gid)) return json({ error: 'Not found.' }, 404);
  const g = await env.DB.prepare('SELECT pgn, white_id, black_id FROM games WHERE gid = ?').bind(gid).first();
  if (!g || (g.white_id !== user.id && g.black_id !== user.id)) return json({ error: 'Not found.' }, 404);
  return json({ pgn: g.pgn });
}

// A player's open game page checks in every few seconds. The first check-in creates the 'live' game.
// If one player stops checking in for 30 seconds, the other may claim the game as a win.
export async function beat(env, user, b, now) {
  const db = env.DB;
  b = b || {};
  const gid = String(b.gid || ''), kind = b.kind === 'fps' ? 'fps' : 'chess', color = b.color === 'b' ? 'b' : b.color === 'w' ? 'w' : null;
  const variant = variantOf(kind, b.variant);
  const oppName = String(b.opp || '').trim().toLowerCase();
  if (!/^[A-Za-z0-9._-]{6,48}$/.test(gid) || gid.startsWith('slow') || !color || !/^[a-z0-9_]{3,20}$/.test(oppName)) return json({ error: 'Bad request.' }, 400);
  const opp = await playerNamed(db, oppName, gid, user.id);
  if (!opp || opp.id === user.id) return json({ error: 'Opponent not found.' }, 404);
  const white = color === 'w' ? user.id : opp.id, black = color === 'w' ? opp.id : user.id;
  if (!(await tourAllows(db, gid, white, black))) return json({ error: 'That game id is already used.' }, 409);
  const min = Math.min(180, Math.max(0, +(b.tc && b.tc.min) || 0)), inc = Math.min(60, Math.max(0, +(b.tc && b.tc.inc) || 0)), plies = cleanPlies(b.plies);
  let g = await db.prepare('SELECT * FROM games WHERE gid = ?').bind(gid).first();
  if (!g) {
    try {
      await db.prepare(
        "INSERT INTO games (gid, kind, cls, white_id, black_id, pgn, tc_min, tc_inc, plies, created, status, w_beat, b_beat) VALUES (?, ?, ?, ?, ?, '', ?, ?, 0, ?, 'live', ?, ?)"
      ).bind(gid, kind, variant ? 'v_' + variant : classOf(kind, min, inc), white, black, min, inc, now, color === 'w' ? now : null, color === 'b' ? now : null).run();
      await notePlies(db, gid, user.id, plies);
      return json({ ok: true, status: 'live' });
    } catch (e) {
      g = await db.prepare('SELECT * FROM games WHERE gid = ?').bind(gid).first();
      if (!g) return json({ error: 'Could not save the game.' }, 500);
    }
  }
  if (g.white_id !== white || g.black_id !== black || g.kind !== kind) return json({ error: 'That game id is already used.' }, 409);
  if (g.status === 'live') {
    await db.prepare(`UPDATE games SET ${color === 'w' ? 'w_beat' : 'b_beat'} = ? WHERE gid = ? AND status = 'live'`).bind(now, gid).run();
    await notePlies(db, gid, user.id, plies);
  }
  // tell a player who left too long that the game is already over for them
  const out = { ok: true, status: g.status };
  if (g.status === 'final') {
    const mine = color === 'w' ? g.w_res : g.b_res;
    out.reason = g.reason || null;
    out.outcome = mine === '1/2-1/2' ? 'draw' : (mine === '1-0') === (color === 'w') ? 'win' : 'loss';
    out.rated = !!g.rated;
    out.before = color === 'w' ? g.w_before : g.b_before; out.after = color === 'w' ? g.w_after : g.b_after;
  }
  return json(out);
}

// "My opponent left and did not come back." Allowed only when the opponent's page checked in at least once and then went quiet for 30 seconds.
async function claim(env, user, b, now) {
  const db = env.DB;
  b = b || {};
  const gid = String(b.gid || '');
  if (!/^[A-Za-z0-9._-]{6,48}$/.test(gid)) return json({ error: 'Bad request.' }, 400);
  const g = await db.prepare('SELECT * FROM games WHERE gid = ?').bind(gid).first();
  if (!g || (g.white_id !== user.id && g.black_id !== user.id)) return json({ error: 'Not found.' }, 404);
  const white = g.white_id === user.id;
  if (g.status === 'final') {   // already decided (for example the claim was sent twice)
    const mine = white ? g.w_res : g.b_res;
    return json({ ok: true, status: 'final', rated: !!g.rated, reason: g.reason || null, before: white ? g.w_before : g.b_before, after: white ? g.w_after : g.b_after,
      outcome: mine === '1/2-1/2' ? 'draw' : (mine === '1-0') === white ? 'win' : 'loss' });
  }
  if (g.status !== 'live' || g.w_res != null || g.b_res != null) return json({ ok: false, error: 'This game already has a result.' }, 409);
  // Only the opponent's own signed-in page can check in for them. No check-in at all means the server has no proof they ever joined.
  const saved = white ? g.b_beat : g.w_beat, opp = white ? g.black_id : g.white_id;
  if (saved == null) return json({ ok: false, error: 'Your opponent never joined this game.' }, 409);
  const hub = await hubSeen(env, { gid }), live = (hub || []).filter(s => s.uid === opp);
  const age = now - Math.max(saved, ...live.map(s => s.at));
  const grace = graceOf(env) + (hub ? 0 : SAVE_MS);   // without the hub, the time in the database can be that much behind
  if (age < grace) return json({ ok: false, wait: Math.ceil((grace - age) / 1000) });   // they may still come back
  const res = white ? '1-0' : '0-1';
  // The number of moves decides whether this game is rated and gives XP, so the player who gains from it cannot simply say it:
  // it is never more than the other player's own page saw before it left. A page that does not count moves (null) is taken at the claimer's word.
  const seen = [await pliesSeen(db, gid, opp), ...live.map(s => s.plies)].filter(n => n != null), known = seen.length ? Math.max(...seen) : null;
  const said = Math.min(1000, Math.max(0, +b.plies || 0)), plies = known != null && known < PROVEN ? Math.min(said, known) : said;
  const pgn = g.kind === 'chess' && (!g.cls.startsWith('v_') || casual(g.cls)) ? String(b.pgn || '').slice(0, MAX_PGN) : '';
  const got = await db.prepare(
    "UPDATE games SET w_res = ?, b_res = ?, status = 'pending', reason = 'abandoned', plies = MAX(plies, ?), pgn = CASE WHEN pgn = '' THEN ? ELSE pgn END WHERE gid = ? AND status = 'live' AND w_res IS NULL AND b_res IS NULL"
  ).bind(res, res, plies, pgn, gid).run();
  if (!got.meta || got.meta.changes !== 1) return json({ ok: false, error: 'This game already has a result.' }, 409);
  const fresh = await db.prepare('SELECT * FROM games WHERE gid = ?').bind(gid).first();
  await finalize(db, fresh, now);
  const out = await db.prepare('SELECT status, rated, w_before, b_before, w_after, b_after FROM games WHERE gid = ?').bind(gid).first();
  return json({ ok: true, status: out.status, rated: !!out.rated, reason: 'abandoned', outcome: 'win', before: white ? out.w_before : out.b_before, after: white ? out.w_after : out.b_after });
}

// rating after every rated game, oldest first, for the graphs on the account page
export async function historyOf(db, uid) {
  const rows = (await db.prepare(
    "SELECT cls, white_id, w_before, b_before, w_after, b_after FROM games WHERE status = 'final' AND rated = 1 AND (white_id = ? OR black_id = ?) ORDER BY created DESC LIMIT 1000"
  ).bind(uid, uid).all()).results.reverse();
  const out = {};
  for (const r of rows) {
    if (!isClass(r.cls)) continue;
    const white = r.white_id === uid;
    const h = out[r.cls] || (out[r.cls] = [white ? r.w_before : r.b_before]);
    h.push(white ? r.w_after : r.b_after);
  }
  const four = await fourHistory(db, uid);
  if (four.length) out.v_fourp = four;
  return out;
}

// returns a Response for /api/games..., or null when the path isn't ours
export async function handleGames(req, env, user, path, url, body, now) {
  if (path === '/api/games/report' && req.method === 'POST') return report(req, env, user, await body(req), now);
  if (path === '/api/games/beat' && req.method === 'POST') return beat(env, user, await body(req), now);
  if (path === '/api/games/claim' && req.method === 'POST') return claim(env, user, await body(req), now);
  if (path === '/api/games/four/beat' && req.method === 'POST') return fourBeat(env, user, await body(req), now);
  if (path === '/api/games/four/report' && req.method === 'POST') return fourReport(env, user, await body(req), now);
  if (path === '/api/games' && req.method === 'GET') return list(env, user, url, now);
  if (path === '/api/games/history' && req.method === 'GET') return json({ history: await historyOf(env.DB, user.id), ratings: await ratingsFor(env.DB, user.id) });
  if (path.startsWith('/api/games/') && req.method === 'GET') return one(env, user, path.slice('/api/games/'.length));
  return null;
}
