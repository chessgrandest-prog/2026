// Looking up Blunderland's own players.
// Everyone can be looked up unless they turn it off (hidden = 1 in lookup_choice). You can always look up yourself.
// Only the exact username works: no lists, no suggestions. The Friends page promises that nobody finds you any other way,
// so the name of an opponent is only shown to that opponent, to their friends, and to the player whose games they are.
// What is sent: name, photo, join date, ratings and finished standard games. Never an email address or anything from sign-in.
import { ratingsFor } from './games.js';

const PAGE = 100;                     // games per request
const NAME = /^[a-z0-9_]{3,20}$/;
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const missing = (e, table) => new RegExp('no such table: (main\\.)?' + table, 'i').test(String(e && e.message));
// the same answer for "does not exist", "turned it off" and "blocked", so this can't be used to find out who has an account
const nobody = () => json({ error: 'No player with that name, or they turned lookup off.' }, 404);

// run a query with a condition on one of the owner account's tables, or without it if admin.sql has not been run yet
const withTable = async (table, condition, run) => {
  try { return await run(condition); } catch (e) { if (missing(e, table)) return run(''); throw e; }
};

const SAN = /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[QRBN])?)[+#]?[!?]{0,2}$/;
// Players' browsers write the PGN, so only real moves and clock times are passed on. Headers (with both names) are left out.
export function movesOnly(pgn) {
  const out = [];
  for (const [t] of String(pgn).replace(/^\s*\[\w+\s+"(?:[^"\\]|\\.)*"\s*\]\s*$/gm, '').matchAll(/\{[^}]*\}|[^\s{}]+/g)) {
    if (t[0] === '{') { const c = t.match(/%clk (\d{1,3}:\d{1,2}:\d{1,2}(?:\.\d{1,3})?)/); if (c && out.length) out[out.length - 1] += ' {[%clk ' + c[1] + ']}'; continue; }
    const m = t.replace(/^\d+\.(?:\.\.)?/, '');
    if (!m) continue;
    if (!SAN.test(m)) break;          // the result, or something that is not a move
    out.push(m);
  }
  return out.map((m, i) => (i % 2 ? '' : i / 2 + 1 + '. ') + m).join(' ');
}

// how the game ended, as the site's own page writes it into the game. Older games don't say
const ENDS = ['checkmate', 'resignation', 'time', 'stalemate', 'agreed', 'repetition', 'insufficient', '50move', 'timevsinsufficient'];
const endOf = pgn => { const m = String(pgn).match(/^\[Termination "([\w ]+)"\]\s*$/m); return m && ENDS.includes(m[1]) ? m[1] : null; };

// called when a player deletes their account
export async function lookupForget(db, uid) {
  try { await db.prepare('DELETE FROM lookup_choice WHERE user_id = ?').bind(uid).run(); } catch (e) { if (!missing(e, 'lookup_choice')) throw e; }
}

const HIDDEN = 'IN (SELECT user_id FROM lookup_choice WHERE hidden = 1)';
const NOT_BLOCKED = 'NOT IN (SELECT blocked_id FROM blocks WHERE user_id = ?1 UNION SELECT user_id FROM blocks WHERE blocked_id = ?1)';

// Your full stats on your profile, for your friends. On unless you turn it off. Being hidden from lookup hides them too.
// The choice is a row in kv that browsers can't write themselves ('profile.stats' is not one of the synced keys)
const STATS = 'profile.stats';
const statsOn = async (db, uid) => { const r = await db.prepare('SELECT v FROM kv WHERE user_id = ? AND k = ?').bind(uid, STATS).first(); return !(r && r.v === '0'); };
export async function statsShown(db, uid) {
  try { return !(await db.prepare('SELECT 1 AS x FROM lookup_choice WHERE user_id = ? AND hidden = 1').bind(uid).first()) && await statsOn(db, uid); }
  catch (e) { if (missing(e, 'lookup_choice')) return false; throw e; }
}

// this player's own settings. told = they have seen the notice or used the switch, so the page need not explain it again
async function mine(db, me) {
  const r = await db.prepare('SELECT hidden FROM lookup_choice WHERE user_id = ?').bind(me).first();
  return json({ on: !(r && r.hidden), told: !!r, ready: true, stats: await statsOn(db, me) });
}

// the player with this name, if this viewer may see them
async function find(db, me, raw) {
  let n; try { n = decodeURIComponent(raw).trim().toLowerCase(); } catch (e) { return null; }
  if (!NAME.test(n)) return null;
  const u = await db.prepare('SELECT id, display, created FROM users WHERE username = ?').bind(n).first();
  if (!u || u.id === me) return u;
  const ok = await db.prepare(`SELECT 1 AS x FROM users u WHERE u.id = ?2 AND u.id NOT ${HIDDEN} AND u.id ${NOT_BLOCKED}`).bind(me, u.id).first();
  return ok ? u : null;
}

async function games(db, me, u, before) {
  const calm = 'AND NOT EXISTS (SELECT 1 FROM haunts WHERE haunts.gid = g.gid)';   // a haunted game says nothing about the player
  const rows = (await withTable('haunts', calm, extra => db.prepare(
    `SELECT g.cls, g.white_id, g.w_res, g.reason, g.pgn, g.tc_min, g.tc_inc, g.created, g.w_before, g.b_before, o.id AS oid, o.display AS oname,
       (EXISTS (SELECT 1 FROM friends f WHERE f.user_id = ?1 AND f.friend_id = o.id) AND o.id NOT ${HIDDEN} AND o.id ${NOT_BLOCKED}) AS known
     FROM games g LEFT JOIN users o ON o.id = CASE WHEN g.white_id = ?2 THEN g.black_id ELSE g.white_id END
     WHERE g.status = 'final' AND g.kind = 'chess' AND g.cls NOT LIKE 'v\\_%' ESCAPE '\\' AND g.pgn != '' AND (g.white_id = ?2 OR g.black_id = ?2) AND g.created < ?3 ${extra}
     ORDER BY g.created DESC LIMIT ${PAGE + 1}`).bind(me, u.id, before).all())).results;
  const page = rows.slice(0, PAGE);
  const out = page.map(r => {
    const white = r.white_id === u.id, moves = /^\s*\[FEN /m.test(r.pgn) ? '' : movesOnly(r.pgn);
    return moves && {
      color: white ? 'w' : 'b', res: r.w_res === '1/2-1/2' ? 'd' : (r.w_res === '1-0') === white ? 'w' : 'l', result: r.w_res,
      mine: (white ? r.w_before : r.b_before) || null, theirs: (white ? r.b_before : r.w_before) || null,
      opp: !r.oid ? 'Deleted player' : u.id === me || r.oid === me || r.known ? r.oname : 'Another player',
      cls: r.cls, tc: { min: r.tc_min, inc: r.tc_inc }, left: r.reason === 'abandoned', end: endOf(r.pgn), t: r.created, moves
    };
  }).filter(Boolean);
  return { games: out, next: rows.length > PAGE ? page[page.length - 1].created : null };
}

// returns a Response for /api/lookup..., or null when the path isn't ours. Only signed-in players get this far
export async function handleLookup(req, env, user, path, url, body, now) {
  const db = env.DB, me = user.id;
  try {
    if (path === '/api/lookup' && req.method === 'GET') return await mine(db, me);
    if (path === '/api/lookup' && req.method === 'POST') {
      const b = await body(req);
      if (b && typeof b.stats === 'boolean') {
        await db.prepare('INSERT INTO kv (user_id, k, v, updated) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (user_id, k) DO UPDATE SET v = ?3, updated = ?4').bind(me, STATS, b.stats ? '1' : '0', now).run();
        return json({ ok: true, stats: b.stats });
      }
      if (!b || typeof b.on !== 'boolean') return json({ error: 'Bad request.' }, 400);
      await db.prepare('INSERT INTO lookup_choice (user_id, hidden, created) VALUES (?1, ?2, ?3) ON CONFLICT (user_id) DO UPDATE SET hidden = ?2, created = ?3').bind(me, b.on ? 0 : 1, now).run();
      return json({ ok: true, on: b.on });
    }
    const m = path.match(/^\/api\/lookup\/([^/]+)(\/photo)?$/);
    if (!m || req.method !== 'GET') return null;
    const u = await find(db, me, m[1]);
    if (!u) return nobody();
    if (m[2]) {
      const p = await db.prepare('SELECT avatar FROM profiles WHERE user_id = ?').bind(u.id).first();
      if (!p || !p.avatar) return new Response('Not found', { status: 404 });
      return new Response(Uint8Array.from(atob(p.avatar), c => c.charCodeAt(0)), { headers: {
        'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=300' } });   // short, so turning lookup off works quickly
    }
    const before = +url.searchParams.get('before') || now + 1;
    const [p, ratings, g] = await Promise.all([
      db.prepare('SELECT avatar_v FROM profiles WHERE user_id = ?').bind(u.id).first(), ratingsFor(db, u.id), games(db, me, u, before)]);
    return json({ name: u.display, self: u.id === me, joined: u.created, photo: p && p.avatar_v ? p.avatar_v : 0, ratings, ...g });
  } catch (e) {
    if (!missing(e, 'lookup_choice')) throw e;   // without the table nobody's choice is known, so nobody is shown
    return json({ error: 'Looking up Blunderland players is not set up on the server yet.', ready: false }, 503);
  }
}
