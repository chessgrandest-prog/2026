// Changing a username or password, and several accounts signed in on one device.
//
// The device keeps the sessions of its other accounts in a second cookie, cf_accounts. Like cf_session it is HttpOnly,
// so no script on the page can read it, and it holds nothing but session tokens. Switching swaps two tokens.
// Which name belongs to which token always comes from the database.
import { isAdmin, reservedName } from './admin.js';
import { hubSeen } from './games.js';

export const NAME = /^[A-Za-z0-9_]{3,20}$/;
const MAX_OTHERS = 5;                 // accounts kept besides the one in use
const HOLD = 30 * 864e5;              // how long an old name stays reserved for the player who had it
const MAX_CHANGES = 3;                // new names per HOLD
const noTable = e => /no such table/i.test(String(e && e.message));
const cookieLine = (name, value, maxAge) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

// ----- names -----
// true when another player gave this name up a short while ago, so nobody can pose as them
export async function heldName(db, name, now, uid = 0) {
  try { return !!(await db.prepare('SELECT 1 AS x FROM old_names WHERE username = ? AND user_id != ? AND created > ?').bind(name.toLowerCase(), uid, now - HOLD).first()); }
  catch (e) { if (noTable(e)) return false; throw e; }
}
// The player an opponent's page means. A page that was open during a name change still sends the old name. That works only
// for a game the two were already playing, so an old name never leads anybody else to the new one
export async function playerNamed(db, name, gid, me) {
  const u = await db.prepare('SELECT id, display FROM users WHERE username = ?').bind(name).first();
  if (u) return u;
  try { return await db.prepare('SELECT u.id, u.display FROM old_names o JOIN users u ON u.id = o.user_id JOIN games g ON g.gid = ?2 WHERE o.username = ?1 AND ((g.white_id = ?3 AND g.black_id = u.id) OR (g.black_id = ?3 AND g.white_id = u.id))').bind(name, gid, me).first(); }
  catch (e) { if (noTable(e)) return null; throw e; }
}
// "Formerly known as" on a profile, for as long as the old name is reserved. Friends are the only ones who get profiles.
// A secret admin has none. The player sees that in their own Account tab, nobody is told
const secretAdmin = async (db, uid) => {
  try { return !!(await db.prepare('SELECT 1 AS x FROM admins WHERE user_id = ? AND secret = 1').bind(uid).first()); }
  catch (e) { if (noTable(e)) return false; throw e; }
};
export async function formerNames(db, uid, now) {
  try {
    if (await secretAdmin(db, uid)) return [];
    return (await db.prepare('SELECT COALESCE(display, username) AS name FROM old_names WHERE user_id = ? AND created > ? ORDER BY created DESC LIMIT 3').bind(uid, now - HOLD).all()).results.map(r => r.name);
  } catch (e) { if (noTable(e)) return []; throw e; }
}
export async function loginsForget(db, uid) {   // called when an account is deleted
  try { await db.prepare('DELETE FROM old_names WHERE user_id = ?').bind(uid).run(); } catch (e) { if (!noTable(e)) throw e; }
}

// ----- the accounts on this device -----
const tokens = (req, site) => [...new Set((site.getCookie(req, 'cf_accounts') || '').split('.').filter(t => /^[0-9a-f]{64}$/.test(t)))].slice(0, MAX_OTHERS + 1);

// the sessions behind a list of tokens, in the same order. Ended sessions drop out
async function sessions(env, raws, site, now) {
  const out = [];
  for (const raw of raws) {
    const hash = await site.sha256(raw);
    const r = await env.DB.prepare('SELECT u.id, u.display, u.google_sub, s.expires FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').bind(hash).first();
    if (r && r.expires > now) out.push({ raw, hash, id: r.id, name: r.display, google: !!r.google_sub, expires: r.expires });
  }
  return out;
}
const jarCookie = (list, now) => list.length
  ? cookieLine('cf_accounts', list.map(s => s.raw).join('.'), Math.floor((Math.max(...list.map(s => s.expires)) - now) / 1000))
  : cookieLine('cf_accounts', '', 0);
const endSessions = async (env, list) => { for (const s of list) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(s.hash).run(); };

function reply(obj, status, cookies = []) {
  const h = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' });
  for (const c of cookies) h.append('set-cookie', c);
  return new Response(JSON.stringify(obj), { status, headers: h });
}

// Sign in on this device. An account that was in use moves to the list, so adding one never signs the other out
export async function signIn(req, env, id, obj, site, now) {
  const cur = site.getCookie(req, 'cf_session'), raws = tokens(req, site);
  const all = await sessions(env, [...new Set([...(cur ? [cur] : []), ...raws])], site, now);
  const seen = new Set([id]), keep = [], drop = [];
  for (const s of all) { if (seen.has(s.id) || keep.length >= MAX_OTHERS) drop.push(s); else { seen.add(s.id); keep.push(s); } }
  const fresh = await site.startSession(env, id);
  await endSessions(env, drop);
  return reply({ ...obj, id }, 200, [fresh, ...(keep.length || raws.length ? [jarCookie(keep, now)] : [])]);
}

// signing out ends this account's session here. The others on the device stay, unless all of them were asked for
export async function signOut(req, env, all, site, now) {
  const cur = site.getCookie(req, 'cf_session');
  if (cur) await endSessions(env, [{ hash: await site.sha256(cur) }]);
  const cookies = [cookieLine('cf_session', '', 0)];
  if (all) { await endSessions(env, await sessions(env, tokens(req, site), site, now)); cookies.push(jarCookie([], now)); }
  return reply({ ok: true }, 200, cookies);
}

// an online game whose page checked in just now, in any tab. Its result would be lost if this device became somebody else
async function playing(env, uid, now) {
  const db = env.DB, t = now - 15e3;
  if ((await hubSeen(env, { uid }) || []).some(s => s.at > t)) return true;
  const ask = async sql => { try { return !!(await db.prepare(sql).bind(uid, t).first()); } catch (e) { if (noTable(e)) return false; throw e; } };
  return await ask("SELECT 1 AS x FROM games WHERE status = 'live' AND ((white_id = ?1 AND w_beat > ?2) OR (black_id = ?1 AND b_beat > ?2)) LIMIT 1")
    || await ask("SELECT 1 AS x FROM fp_seats WHERE status = 'live' AND user_id = ?1 AND beat > ?2 LIMIT 1");
}

// /api/accounts: also for guests, who may have accounts here to go back to
export async function handleAccounts(req, env, path, body, site, now) {
  const curRaw = site.getCookie(req, 'cf_session');
  const cur = curRaw ? (await sessions(env, [curRaw], site, now))[0] : null;
  const others = (await sessions(env, tokens(req, site), site, now)).filter(s => !cur || s.id !== cur.id);

  if (path === '/api/accounts' && req.method === 'GET')
    return reply({ playing: !!cur && await playing(env, cur.id, now), accounts: [...(cur ? [{ id: cur.id, name: cur.name, current: true }] : []), ...others.map(s => ({ id: s.id, name: s.name }))], full: others.length >= MAX_OTHERS }, 200);

  if (req.method !== 'POST') return null;
  const b = await body(req);
  if (!b) return reply({ error: 'Bad request.' }, 400);
  const pick = others.find(s => s.id === b.id);

  if (path === '/api/accounts/switch') {
    if (cur && cur.id === b.id) return reply({ user: cur.name, id: cur.id, google: cur.google }, 200);
    if (!pick) return reply({ error: 'That account is signed out on this device. Sign in to it again.' }, 409);
    const rest = [...(cur ? [cur] : []), ...others.filter(s => s !== pick)].slice(0, MAX_OTHERS);
    return reply({ user: pick.name, id: pick.id, google: pick.google }, 200,
      [cookieLine('cf_session', pick.raw, Math.floor((pick.expires - now) / 1000)), jarCookie(rest, now)]);
  }
  if (path === '/api/accounts/remove') {
    if (pick) await endSessions(env, [pick]);
    return reply({ ok: true }, 200, [jarCookie(others.filter(s => s !== pick), now)]);
  }
  return null;
}

// ----- username and password -----
// site.checkPassword gives null when the password is right, or the answer to send
export async function handleLogin(req, env, user, path, body, site, now) {
  const db = env.DB;
  const acc = await db.prepare('SELECT id, username, display, salt, hash, iters, google_sub FROM users WHERE id = ?').bind(user.id).first();
  if (path === '/api/account' && req.method === 'GET') return reply({ password: !!acc.hash, google: !!acc.google_sub, formerly: !(await secretAdmin(db, acc.id)) }, 200);
  if (req.method !== 'POST') return null;
  const b = await body(req);
  if (!b) return reply({ error: 'Bad request.' }, 400);

  if (path === '/api/account/username') {
    const name = String(b.username || '').trim(), low = name.toLowerCase(), taken = () => reply({ error: 'That username is taken.' }, 409);
    if (!NAME.test(name)) return reply({ error: 'Username must be 3 to 20 letters, numbers or underscores.' }, 400);
    if (name === acc.display) return reply({ error: 'That is already your username.' }, 400);
    if (acc.hash) { const no = await site.checkPassword(env, acc, b.password, now); if (no) return no; }
    if (low === acc.username) {   // only capital letters changed
      await db.prepare('UPDATE users SET display = ? WHERE id = ?').bind(name, acc.id).run();
    } else {
      // the owner with the glowing name may use the reserved ones. For a secret admin they are taken, as for everybody
      if (reservedName(name) && !(await isAdmin(env, acc.id, true))) return taken();
      let used;
      try { used = (await db.prepare('SELECT COUNT(*) AS c FROM old_names WHERE user_id = ? AND created > ?').bind(acc.id, now - HOLD).first()).c; }
      catch (e) { if (noTable(e)) return reply({ error: 'Changing usernames is not set up on the server yet.' }, 503); throw e; }
      if (await heldName(db, low, now, acc.id) || await db.prepare('SELECT 1 AS x FROM users WHERE username = ?').bind(low).first()) return taken();
      if (used >= MAX_CHANGES) return reply({ error: 'You have changed your name ' + MAX_CHANGES + ' times in 30 days. Give your friends time to catch up.' }, 429);
      try {
        await db.batch([
          db.prepare('UPDATE users SET username = ?, display = ? WHERE id = ?').bind(low, name, acc.id),   // fails when somebody was faster, and then nothing changes
          db.prepare('DELETE FROM old_names WHERE username = ?').bind(low),
          db.prepare('INSERT INTO old_names (username, display, user_id, created) VALUES (?, ?, ?, ?) ON CONFLICT(username) DO UPDATE SET display = excluded.display, user_id = excluded.user_id, created = excluded.created').bind(acc.username, acc.display, acc.id, now)
        ]);
      } catch (e) { if (/unique/i.test(String(e && e.message))) return taken(); throw e; }
    }
    await site.accountChanged(env, acc.id, name);
    return reply({ user: name, id: acc.id }, 200);
  }

  if (path === '/api/account/password') {
    const next = String(b.next || ''), least = await isAdmin(env, acc.id) ? 10 : 8;
    if (next.length < least || next.length > 200) return reply({ error: 'The new password must be at least ' + least + ' characters.' }, 400);
    if (acc.hash) {
      const no = await site.checkPassword(env, acc, b.password, now); if (no) return no;
    } else {   // no password yet: a fresh Google sign-in proves who this is, so a borrowed computer is not enough
      const g = await site.verifyGoogle(b.credential, env);
      if (!g || g.sub !== acc.google_sub || now / 1000 - g.iat > 600) return reply({ error: 'Confirm with the Google account you sign in with.' }, 403);
    }
    const p = await site.hashPassword(next);
    await db.batch([
      db.prepare('UPDATE users SET salt = ?, hash = ?, iters = ? WHERE id = ?').bind(p.salt, p.hash, p.iters, acc.id),
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(acc.id, await site.sha256(site.getCookie(req, 'cf_session')))
    ]);
    await site.accountChanged(env, acc.id, acc.display);
    return reply({ ok: true }, 200);
  }
  return null;
}
