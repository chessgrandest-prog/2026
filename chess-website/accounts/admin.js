// The owner account: who is an admin, and everything only an admin may do.
// Being an admin means having a row in the admins table, and that is looked up again on every request.
// Nothing the browser sends (a name, a header, a flag) can grant it. See make-owner.mjs for how a row gets there.
import { ratingsFor, recordOf } from './games.js';
import { problemList, problemsClear } from './problems.js';

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const noTable = e => /no such table/i.test(String(e && e.message));

const MAX_TEST = 10;

// ----- names nobody can sign up with, so no other player can pass as the owner -----
// look-alikes count too: 0wner, Adm1n, The_Owner, admin2
const fold = s => s.replace(/0/g, 'o').replace(/[1l]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's');
const RESERVED = new Set(['owner', 'admin', 'administrator', 'mod', 'moderator', 'staff', 'support', 'system', 'official', 'blunderland',
  'siteowner', 'siteadmin', 'blunderlandowner', 'blunderlandadmin'].map(fold));
export function reservedName(name) {
  const n = String(name).toLowerCase().replace(/_/g, '').replace(/^the/, '');
  return RESERVED.has(fold(n)) || RESERVED.has(fold(n.replace(/\d+$/, '')));
}

export async function isAdmin(env, uid, glowing) {   // glowing = only the owner everybody can see, not a secret admin
  try { return !!(await env.DB.prepare('SELECT 1 AS x FROM admins WHERE user_id = ?' + (glowing ? ' AND secret = 0' : '')).bind(uid).first()); }
  catch (e) { if (noTable(e)) return false; throw e; }   // admin.sql has not been run: nobody is an admin
}

// The names every player's page makes bold and glowing. Secret admins are never in this list: it goes to everybody
export async function ownerNames(env) {
  try {   // every visit asks for this, so a browser keeps the answer for an hour
    const names = (await env.DB.prepare('SELECT u.display FROM admins a JOIN users u ON u.id = a.user_id WHERE a.secret = 0 ORDER BY u.id').all()).results.map(r => r.display);
    return new Response(JSON.stringify({ names }), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } });
  }
  catch (e) { if (noTable(e)) return json({ names: [] }); throw e; }
}

// called when an account is deleted
export async function adminForget(db, uid) {
  try {
    await db.prepare('DELETE FROM admins WHERE user_id = ?').bind(uid).run();
    await db.prepare('DELETE FROM test_players WHERE user_id = ?').bind(uid).run();
  } catch (e) { if (!noTable(e)) throw e; }
}

const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join('');

// ----- haunted games -----
const FX = new Set(['flip', 'wobble', 'tiny', 'disco', 'float', 'ducks', 'blunder', 'party']);
const square = v => Number.isInteger(v) && v >= 0 && v < 64;   // 0 is a8, 63 is h1
function cleanOp(b) {
  if (b.do === 'add' && /^[pnbrqPNBRQ]$/.test(String(b.p)) && square(b.sq) && !(/p/i.test(b.p) && (b.sq < 8 || b.sq > 55))) return { do: 'add', p: String(b.p), sq: b.sq };
  if (b.do === 'remove' && square(b.sq)) return { do: 'remove', sq: b.sq };
  if (b.do === 'clock' && (b.side === 'w' || b.side === 'b') && Number.isInteger(b.sec) && b.sec && Math.abs(b.sec) <= 3600) return { do: 'clock', side: b.side, sec: b.sec };
  if (b.do === 'fx' && FX.has(b.fx)) return { do: 'fx', fx: b.fx };
  return null;
}
const sqText = i => 'abcdefgh'[i & 7] + (8 - (i >> 3));
const describe = op => op.do === 'add' ? 'added ' + op.p + ' on ' + sqText(op.sq) : op.do === 'remove' ? 'removed the piece on ' + sqText(op.sq)
  : op.do === 'clock' ? (op.side === 'w' ? 'White' : 'Black') + ' clock ' + (op.sec > 0 ? '+' : '') + op.sec + ' s' : 'visual prank ' + op.fx;

// true when a game was tampered with. Such a game is never rated, and should not earn XP or achievements either
export async function haunted(db, gid) {
  try { return !!(await db.prepare('SELECT 1 AS x FROM haunts WHERE gid = ? LIMIT 1').bind(gid).first()); }
  catch (e) { if (noTable(e)) return false; throw e; }
}
export async function hauntLookup(env, url) {
  const id = String(url.searchParams.get('id') || '');
  let r = null;
  if (/^[0-9a-f]{32}$/.test(id)) try { r = await env.DB.prepare('SELECT gid, op FROM haunts WHERE id = ?').bind(id).first(); } catch (e) { if (!noTable(e)) throw e; }
  return r ? json({ op: { ...JSON.parse(r.op), id, gid: r.gid } }) : json({ error: 'Not found.' }, 404);
}

async function hub(env, path, data) {
  if (!env.HUB) return null;
  try {
    const r = await env.HUB.get(env.HUB.idFromName('hub')).fetch('https://hub' + path, { method: 'POST', body: JSON.stringify(data || {}) });
    return r.ok ? await r.json() : null;
  } catch (e) { return null; }
}

// each update's SQL file, and a harmless question that only works once that file has been run
const PARTS = [
  ['schema.sql', 'SELECT 1 FROM users, sessions, kv, fails, friends, friend_requests, blocks, invites, prefs, profiles LIMIT 0'],
  ['google.sql', 'SELECT google_sub FROM users LIMIT 0'],
  ['games.sql', 'SELECT 1 FROM games, ratings LIMIT 0'],
  ['games2.sql', 'SELECT w_beat, b_beat, reason FROM games LIMIT 0'],
  ['games3.sql', 'SELECT 1 FROM fp_seats LIMIT 0'],
  ['progress.sql', 'SELECT 1 FROM progress, achievements, run_open, run_best LIMIT 0'],
  ['admin.sql', 'SELECT admins.secret FROM admins, admin_log, test_players, haunts LIMIT 0'],
  ['recovery.sql', 'SELECT 1 FROM recovery LIMIT 0'],
  ['lookup.sql', 'SELECT hidden FROM lookup_choice LIMIT 0'],
  ['logins.sql', 'SELECT 1 FROM old_names LIMIT 0'],
  ['tournaments.sql', 'SELECT 1 FROM tours, tour_players, tour_games LIMIT 0'],
  ['sturdy.sql', 'SELECT 1 FROM game_seen, problems, problem_days LIMIT 0'],
  ['weekly.sql', 'SELECT 1 FROM xp_week, title_pick LIMIT 0'],
  ['puzzle-tournaments.sql', 'SELECT 1 FROM tour_puzzles, tour_solves LIMIT 0'],
  ['slow.sql', 'SELECT 1 FROM slow_games LIMIT 0'],
  ['fps.sql', 'SELECT 1 FROM fps_mode, fps_piece, fps_open, fps_surv, fps_match LIMIT 0'],
  ['ranked.sql', 'SELECT 1 FROM fps_rank, fps_ranked LIMIT 0'],
  ['seasons.sql', 'SELECT 1 FROM fps_seasons, fps_season, fps_badges, fps_jobs LIMIT 0']
];

// site is { handleApi, sha256 } from accounts.js. Test players go through the site's own sign-up and delete, so they behave like real ones.
export async function handleAdmin(req, env, user, path, url, body, now, site) {
  // the same answer as for any address that does not exist
  if (!(await isAdmin(env, user.id))) return json({ error: 'Not found.' }, 404);
  const origin = req.headers.get('origin');
  if (origin && origin !== url.origin) return json({ error: 'Not allowed.' }, 403);

  const db = env.DB;
  const log = (action, detail) => db.prepare('INSERT INTO admin_log (user_id, action, detail, created) VALUES (?, ?, ?, ?)').bind(user.id, action, detail || '', now).run();
  const find = async name => {
    const n = String(name == null ? '' : name).trim().toLowerCase();
    return /^[a-z0-9_]{3,20}$/.test(n) ? db.prepare('SELECT id, username, display, created, google_sub FROM users WHERE username = ?').bind(n).first() : null;
  };
  const secret = !!(await db.prepare('SELECT secret FROM admins WHERE user_id = ?').bind(user.id).first()).secret;
  const testers = async () => (await db.prepare('SELECT u.id, u.display, t.created FROM test_players t JOIN users u ON u.id = t.user_id ORDER BY t.created').all()).results;

  if (req.method === 'GET' && path === '/api/admin/overview') {
    const n = async (sql, ...a) => { try { return (await db.prepare(sql).bind(...a).first()).c; } catch (e) { return null; } };
    const day = now - 864e5, week = now - 7 * 864e5;
    const [players, fresh, games, disputed, live, tests, logs, problems] = await Promise.all([
      n('SELECT COUNT(*) AS c FROM users'),
      n('SELECT COUNT(*) AS c FROM users WHERE created > ?', week),
      n("SELECT COUNT(*) AS c FROM games WHERE status = 'final' AND created > ?", day),
      n("SELECT COUNT(*) AS c FROM games WHERE status = 'disputed' AND created > ?", week),
      hub(env, '/admin/online'),
      testers(),
      db.prepare('SELECT action, detail, created FROM admin_log ORDER BY id DESC LIMIT 20').all(),
      problemList(db)
    ]);
    const parts = [];
    for (const [file, sql] of PARTS) {
      let ok = true; try { await db.prepare(sql).all(); } catch (e) { ok = false; }
      parts.push({ file, ok });
    }
    return json({ secret, players, fresh, games, disputed, online: live, parts, problems, testers: tests.map(t => t.display),
      log: logs.results.map(r => ({ action: r.action, detail: r.detail, t: r.created })) });
  }

  if (req.method === 'GET' && path === '/api/admin/player') {
    const u = await find(url.searchParams.get('name'));
    if (!u) return json({ error: 'No player with that username.' }, 404);
    const [ratings, record, live, test] = await Promise.all([ratingsFor(db, u.id), recordOf(db, u.id), hub(env, '/admin/online'),
      db.prepare('SELECT 1 AS x FROM test_players WHERE user_id = ?').bind(u.id).first()]);
    const on = live && live.players.find(p => p.name === u.display);
    return json({ name: u.display, joined: u.created, google: !!u.google_sub, admin: await isAdmin(env, u.id), test: !!test, ratings, record, status: on ? on.status : null });
  }

  // FPS Chess, the mod menu: its code only leaves this server for an admin. The rest is in public/fps/mods.js
  if (req.method === 'GET' && path === '/api/admin/fps-menu.js') {
    const r = await env.ASSETS.fetch(new Request(url.origin + path));
    return new Response(r.body, { status: r.status, headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' } });
  }

  if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
  const b = await body(req);
  if (!b || typeof b !== 'object') return json({ error: 'Bad request.' }, 400);

  if (path === '/api/admin/problems/clear') { await problemsClear(db, b.id); return json({ ok: true }); }

  if (path === '/api/admin/announce') {
    const text = String(b.text == null ? '' : b.text).replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 200);
    if (!text) return json({ error: 'Write a message first.' }, 400);
    const r = await hub(env, '/admin/send', { msg: { t: 'say', text, from: secret ? 'Blunderland' : user.display } });
    if (!r) return json({ error: 'The live connection is not available.' }, 503);
    await log('announce', text);
    return json({ ok: true, sent: r.sent });
  }

  // Trolling reaches only a game the admin is playing or watching right now, and the server works out which one that is.
  if (path === '/api/admin/haunt') {
    const op = cleanOp(b);
    if (!op) return json({ error: 'That is not something a ghost can do.' }, 400);
    let target = user.id, online = true;
    if (b.where === 'watch') {
      const w = await hub(env, '/admin/watching', { uid: user.id });
      if (!w || !w.uid) return json({ error: 'You are not watching a game that is still going.' }, 409);
      target = w.uid; online = w.mode === 'net';
    } else if (b.where !== 'game') return json({ error: 'Bad request.' }, 400);
    // the running game this player's own page checked in to most recently
    const g = online ? await db.prepare(`SELECT gid, white_id, black_id FROM games WHERE status = 'live' AND kind = 'chess' AND ((white_id = ?1 AND w_beat > ?2) OR (black_id = ?1 AND b_beat > ?2))
      ORDER BY CASE WHEN white_id = ?1 THEN w_beat ELSE b_beat END DESC LIMIT 1`).bind(target, now - 45e3).first() : null;
    const players = g ? [g.white_id, g.black_id] : [target];
    // looks go to one player: the opponent, or the friend being watched
    const to = op.do !== 'fx' ? players : b.where === 'watch' ? [target] : players.filter(id => id !== user.id);
    if (!to.length) return json({ error: 'Visual pranks need an online opponent who is signed in.' }, 409);
    const id = hex(16), gid = g ? g.gid : null;
    // filed first, so a game can never be changed and still be rated. Rows with a game id are kept: XP is worked out again from old games
    await db.batch([
      db.prepare('INSERT INTO haunts (id, gid, op, created) VALUES (?, ?, ?, ?)').bind(id, gid, JSON.stringify(op), now),
      db.prepare('DELETE FROM haunts WHERE gid IS NULL AND created < ?').bind(now - 60 * 864e5)
    ]);
    const r = await hub(env, '/admin/send', { to, msg: { t: 'haunt', op: { ...op, id, gid } }, ...(b.where === 'watch' ? { by: user.id, gid } : {}) });   // says nothing about who did it
    if (!r) return json({ error: 'The live connection is not available.' }, 503);
    if (!r.sent) return json({ error: 'They are not connected right now.' }, 409);
    await log('haunt', describe(op) + (b.where === 'watch' ? ', in a game you watched' : ', in your own game'));
    return json({ ok: true, named: !!r.named });
  }

  // A pass for one match of FPS Chess. Filed before any power works, so such a match can never be rated or pay XP.
  // The other players' pages look the pass up with /api/haunt, which does not say whose it is.
  if (path === '/api/admin/fps') {
    const gid = String(b.gid || '');
    if (!/^((match|duel)-[A-Za-z0-9-]{1,40}|[A-Za-z0-9]{6,30}\.\d{1,6}|[A-Za-z0-9]{6,30})$/.test(gid)) return json({ error: 'Bad request.' }, 400);
    const g = await db.prepare('SELECT white_id, black_id, kind, status FROM games WHERE gid = ?').bind(gid).first();
    if (g && (g.kind !== 'fps' || g.status !== 'live' || (g.white_id !== user.id && g.black_id !== user.id))) return json({ error: 'That is not a game you are playing.' }, 409);
    const known = await haunted(db, gid), id = hex(16);
    await db.prepare('INSERT INTO haunts (id, gid, op, created) VALUES (?, ?, ?, ?)').bind(id, gid, JSON.stringify({ do: 'fps' }), now).run();
    if (!known) await log('haunt', 'mod menu in Blunderground');
    return json({ ok: true, id });
  }

  const own = (p, data, cookie) => site.handleApi(new Request(url.origin + p, {
    method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(data) }), env);

  if (path === '/api/admin/test-player') {
    if ((await testers()).length >= MAX_TEST) return json({ error: 'You have ' + MAX_TEST + ' test players already. Delete them first.' }, 400);
    const username = 'test_' + hex(3), password = hex(6);
    const r = await own('/api/register', { username, password });
    if (!r.ok) return json({ error: 'Could not make a test player. Try again.' }, 500);
    const u = await find(username);
    await db.prepare('INSERT INTO test_players (user_id, created) VALUES (?, ?)').bind(u.id, now).run();
    await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id).run();   // signing up also signs in, and nobody is using that
    await log('test player', 'made ' + username);
    return json({ ok: true, username, password });   // shown once: only the hash is stored
  }

  if (path === '/api/admin/test-players/delete') {
    const list = await testers();
    let gone = 0;
    for (const t of list) {
      if (t.id === user.id || await isAdmin(env, t.id)) continue;
      const raw = hex(32);
      await db.prepare('INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)').bind(await site.sha256(raw), t.id, now + 60e3).run();
      if ((await own('/api/delete-account', {}, 'cf_session=' + raw)).ok) gone++;
    }
    await log('test player', 'deleted ' + gone);
    return json({ ok: true, deleted: gone });
  }

  return json({ error: 'Not found.' }, 404);
}
