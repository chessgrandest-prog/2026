// Accounts + sync API for the chess site. Needs a D1 database bound as env.DB.
// Use it from your Worker's fetch handler:
//   import { handleApi } from './accounts.js';
//   if (url.pathname.startsWith('/api/')) return handleApi(request, env);

import { handleGames, ratingsFor, historyOf, recordOf, headToHead, cleanupForDelete } from './games.js';
import { fourForget } from './fourplayer.js';
import { handleProgress, progressOf, progressForget } from './progress.js';
import { badges, profileSeasons } from './seasons.js';
import { handleLookup, lookupForget, statsShown } from './lookup.js';
import { newCode, hasCode, recover, recoveryForget } from './recovery.js';
import { handleAccounts, handleLogin, signIn, signOut, heldName, formerNames, loginsForget } from './logins.js';
import { handleTournaments, tourForget } from './tournaments.js';
import { handleSlow, slowForget } from './slow.js';
import { flameOf, FLAME_SHOWN } from './streak.js';
import { handleOops, serverOops, isFull } from './problems.js';
import { handleAdmin, isAdmin, adminForget, reservedName, hauntLookup, ownerNames } from './admin.js';

const ITERS = 100000;                 // the most Workers allow for PBKDF2
const SESSION_DAYS = 90;
const MAX_VALUE = 900 * 1024;         // per synced key
const KEYS = new Set([
  'chessfile.settings', 'chessfile.bot', 'chessfile.games', 'chessfile.puz',
  'chessfile.puz.kind', 'chessfile.puz.theme', 'chessfile.runs', 'chessfile.run.cfg', 'chessfile.ui', 'chessfile.live',
  'chessfile.train', 'chessfile.elo', 'chessfile.puz.graves', 'chessfile.puz.daily', 'chessfile.puz.log', 'chessfile.reviews', 'chessfile.streak', 'chessfile.kept', 'chessfile.modes', 'chessfile.themes', 'chessfile.drawn', 'chessfile.stickers'
]);
const enc = new TextEncoder();

const json = (obj, status = 200, headers = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

// what kind of game an invite is for, so the other player can see it before joining
function inviteOpts(b) {
  if (!/^[a-z0-9]{2,10}$/.test(String(b.variant || ''))) return '';
  const num = (v, max) => Math.min(max, Math.max(0, +v || 0));
  return ':' + b.variant + '|' + num(b.tc && b.tc.min, 180) + '|' + num(b.tc && b.tc.inc, 60);
}
function splitKind(raw) {
  const [kind, rest] = String(raw).split(':');
  if (!rest) return { kind };
  const [variant, min, inc] = rest.split('|');
  return { kind, variant, tc: { min: +min || 0, inc: +inc || 0 } };
}

// tell the live hub to nudge some players' browsers (instant invites and friend updates)
async function poke(env, uids, what) {
  if (!env.HUB) return;
  try {
    await env.HUB.get(env.HUB.idFromName('hub')).fetch('https://hub/poke', {
      method: 'POST', body: JSON.stringify({ to: uids, what: what || 'friends' }) });
  } catch (e) {}
}

const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

async function pbkdf2(password, salt, iters) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iters }, key, 256);
}
async function hashPassword(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: b64(salt), hash: b64(await pbkdf2(pw, salt, ITERS)), iters: ITERS };
}
async function sha256(s) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ----- Google sign-in: check the ID token Google hands the browser -----
const unb64url = str => Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(str.length / 4) * 4, '=')), c => c.charCodeAt(0));
let jwksCache = null, jwksAt = 0;
async function googleKeys() {
  if (jwksCache && Date.now() - jwksAt < 3600e3) return jwksCache;
  const r = await fetch('https://www.googleapis.com/oauth2/v3/certs', { cf: { cacheTtl: 3600, cacheEverything: true } });
  if (!r.ok) throw new Error('Could not load Google keys');
  jwksCache = (await r.json()).keys || []; jwksAt = Date.now();
  return jwksCache;
}
async function verifyGoogle(credential, env) {
  try {
    if (!env.GOOGLE_CLIENT_ID || typeof credential !== 'string') return null;
    const parts = credential.split('.');
    if (parts.length !== 3) return null;
    const header = JSON.parse(new TextDecoder().decode(unb64url(parts[0])));
    const payload = JSON.parse(new TextDecoder().decode(unb64url(parts[1])));
    if (header.alg !== 'RS256') return null;
    const jwk = (await googleKeys()).find(k => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64url(parts[2]), enc.encode(parts[0] + '.' + parts[1]));
    if (!ok) return null;
    if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') return null;
    if (payload.aud !== env.GOOGLE_CLIENT_ID) return null;
    if (!(payload.exp > Date.now() / 1000)) return null;
    if (!payload.sub) return null;
    return { sub: String(payload.sub), email: String(payload.email || ''), iat: +payload.iat || 0 };
  } catch (e) { return null; }
}
const suggestName = email => {
  let n = (email.split('@')[0] || 'player').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
  return n.length >= 3 ? n : 'player' + n;
};

function getCookie(req, name) {
  const m = (req.headers.get('cookie') || '').match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return m ? m[1] : null;
}
const cookie = (token, maxAge) =>
  `cf_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

async function startSession(env, userId) {
  const raw = hex(crypto.getRandomValues(new Uint8Array(32)));
  const expires = Date.now() + SESSION_DAYS * 864e5;
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)')
    .bind(await sha256(raw), userId, expires).run();
  return cookie(raw, SESSION_DAYS * 86400);
}

async function currentUser(req, env) {
  const raw = getCookie(req, 'cf_session');
  if (!raw) return null;
  const row = await env.DB.prepare(
    'SELECT u.id, u.display, u.google_sub, s.expires, COALESCE(p.avatar_v, 0) AS av FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN profiles p ON p.user_id = u.id WHERE s.token_hash = ?'
  ).bind(await sha256(raw)).first();
  if (!row || row.expires < Date.now()) return null;
  return { id: row.id, display: row.display, google: !!row.google_sub, av: row.av };
}

// one more wrong password for this name. Eight in a row means a five minute wait
async function countFail(env, name, f, now) {
  const n = (f ? f.n : 0) + 1;
  await env.DB.prepare('INSERT INTO fails (username, n, until) VALUES (?, ?, ?) ON CONFLICT(username) DO UPDATE SET n = excluded.n, until = excluded.until')
    .bind(name, n >= 8 ? 0 : n, n >= 8 ? now + 5 * 60e3 : 0).run();
}

// is this the password of a signed-in player's account? null when it is, otherwise the answer to send
async function checkPassword(env, acc, password, now) {
  const f = await env.DB.prepare('SELECT n, until FROM fails WHERE username = ?').bind(acc.username).first();
  if (f && f.until > now) return json({ error: 'Too many tries. Wait a few minutes and try again.' }, 429);
  if (safeEqual(b64(await pbkdf2(String(password || '').slice(0, 200), unb64(acc.salt), acc.iters)), acc.hash)) return null;
  await countFail(env, acc.username, f, now);
  return json({ error: 'Wrong password.' }, 403);
}

// after a new username or password: this player's open pages connect again, and friends' pages load the new name
async function accountChanged(env, uid, name) {
  if (!env.HUB) return;
  try { await env.HUB.get(env.HUB.idFromName('hub')).fetch('https://hub/account', { method: 'POST', body: JSON.stringify({ uid, name }) }); } catch (e) {}
}
const site = { sha256, getCookie, startSession, hashPassword, verifyGoogle, checkPassword, accountChanged };

async function body(req) {
  if (!(req.headers.get('content-type') || '').includes('application/json')) return null;
  try { return await req.json(); } catch (e) { return null; }
}

export async function handleApi(req, env) {
  if (!env.DB) return json({ error: 'The database is not set up yet.' }, 500);
  const url = new URL(req.url), path = url.pathname, now = Date.now();

  try {
    if (path === '/api/me' && req.method === 'GET') {
      const u = await currentUser(req, env);
      return json({ user: u ? u.display : null, id: u ? u.id : null, google: u ? u.google : false, av: u ? u.av : 0, ...(u && await isAdmin(env, u.id) ? { admin: true } : {}) });
    }

    if (path === '/api/config' && req.method === 'GET') {
      return json({ googleClientId: env.GOOGLE_CLIENT_ID && !/PASTE/i.test(env.GOOGLE_CLIENT_ID) ? env.GOOGLE_CLIENT_ID : null });
    }

    if (path === '/api/google' && req.method === 'POST') {
      const b = await body(req);
      if (!b) return json({ error: 'Bad request.' }, 400);
      const g = await verifyGoogle(b.credential, env);
      if (!g) return json({ error: 'Google sign-in failed. Try again.' }, 401);
      const existing = await env.DB.prepare('SELECT id, display FROM users WHERE google_sub = ?').bind(g.sub).first();
      if (existing) return await signIn(req, env, existing.id, { user: existing.display, google: true }, site, now);
      if (b.username == null) return json({ needUsername: true, suggested: suggestName(g.email) });
      const name = String(b.username).trim();
      if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return json({ error: 'Username must be 3 to 20 letters, numbers or underscores.' }, 400);
      if (reservedName(name) || await heldName(env.DB, name, now)) return json({ error: 'That username is taken.' }, 409);
      let id;
      try {
        const r = await env.DB.prepare("INSERT INTO users (username, display, salt, hash, iters, created, google_sub) VALUES (?, ?, '', '', 0, ?, ?)")
          .bind(name.toLowerCase(), name, now, g.sub).run();
        id = r.meta.last_row_id;
      } catch (e) {
        return json({ error: 'That username is taken.' }, 409);
      }
      return await signIn(req, env, id, { user: name, google: true }, site, now);
    }

    if (path === '/api/register' && req.method === 'POST') {
      const b = await body(req);
      if (!b) return json({ error: 'Bad request.' }, 400);
      const name = String(b.username || '').trim(), pw = String(b.password || '');
      if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return json({ error: 'Username must be 3 to 20 letters, numbers or underscores.' }, 400);
      if (reservedName(name) || await heldName(env.DB, name, now)) return json({ error: 'That username is taken.' }, 409);
      if (pw.length < 8 || pw.length > 200) return json({ error: 'Password must be at least 8 characters.' }, 400);
      const { salt, hash, iters } = await hashPassword(pw);
      let id;
      try {
        const r = await env.DB.prepare('INSERT INTO users (username, display, salt, hash, iters, created) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(name.toLowerCase(), name, salt, hash, iters, now).run();
        id = r.meta.last_row_id;
      } catch (e) {
        return json({ error: 'That username is taken.' }, 409);
      }
      return await signIn(req, env, id, { user: name, recovery: await newCode(env, id, now, sha256) }, site, now);
    }

    // forgot the password: a recovery code sets a new one
    if (path === '/api/recover' && req.method === 'POST') {
      const b = await body(req);
      if (!b) return json({ error: 'Bad request.' }, 400);
      const r = await recover(env, b, now, { sha256, hashPassword });
      if (r.error) return json({ error: r.error }, r.status);
      return await signIn(req, env, r.id, { user: r.display, recovery: r.code }, site, now);
    }

    if (path === '/api/login' && req.method === 'POST') {
      const b = await body(req);
      if (!b) return json({ error: 'Bad request.' }, 400);
      const name = String(b.username || '').trim().toLowerCase(), pw = String(b.password || '');
      const f = await env.DB.prepare('SELECT n, until FROM fails WHERE username = ?').bind(name).first();
      if (f && f.until > now) return json({ error: 'Too many tries. Wait a few minutes and try again.' }, 429);
      const u = await env.DB.prepare('SELECT id, display, salt, hash, iters, google_sub FROM users WHERE username = ?').bind(name).first();
      // always do the hashing work so a missing user takes as long as a wrong password
      const usable = !!(u && u.hash);   // accounts made with Google have no password
      const calc = b64(await pbkdf2(pw.slice(0, 200), usable ? unb64(u.salt) : new Uint8Array(16), usable ? u.iters : ITERS));
      if (!usable || !safeEqual(calc, u.hash)) {
        await countFail(env, name, f, now);
        return json({ error: 'Wrong username or password.' }, 401);
      }
      await env.DB.prepare('DELETE FROM fails WHERE username = ?').bind(name).run();
      return await signIn(req, env, u.id, { user: u.display, google: !!u.google_sub }, site, now);
    }

    if (path === '/api/logout' && req.method === 'POST') {
      const b = await body(req);
      return await signOut(req, env, !!(b && b.all), site, now);
    }

    // the accounts signed in on this device
    if (path === '/api/accounts' || path.startsWith('/api/accounts/')) return await handleAccounts(req, env, path, body, site, now) || json({ error: 'Not found.' }, 404);

    // a player's page checks that a change to its board really came from the server (guests need this too)
    if (path === '/api/haunt' && req.method === 'GET') return await hauntLookup(env, url);

    // something broke in a player's browser
    if (path === '/api/oops' && req.method === 'POST') return await handleOops(req, env, body, url, now);

    // whose name glows (guests see that too)
    if (path === '/api/owners' && req.method === 'GET') return await ownerNames(env);

    // everything below needs a signed-in user
    const user = await currentUser(req, env);
    // tournaments made by players. Anybody with the link can look, even without an account
    if (path === '/api/tournaments' || path.startsWith('/api/tournaments/')) return await handleTournaments(req, env, user, path, body, now) || json({ error: 'Not found.' }, 404);
    // the ranked ladder too: the players on it chose to be seen by everybody
    if (!user && path === '/api/leaderboard' && req.method === 'GET' && url.searchParams.get('type') === 'duel') return await handleProgress(req, env, { id: 0 }, path, url, body, now);
    // rank badges in Blunderground: whose code is this? Codes only go to people in the same room (accounts/seasons.js)
    if (path === '/api/fps/badges' && req.method === 'GET') return json(await badges(env.DB, url.searchParams.get('c'), now));
    if (!user) return json({ error: 'Not signed in.' }, 401);

    if (path === '/api/live' && req.method === 'GET') {
      if (!env.HUB || req.headers.get('upgrade') !== 'websocket') return json({ error: 'Live updates are not available.' }, 426);
      const origin = req.headers.get('origin');
      if (origin) { let host = ''; try { host = new URL(origin).host; } catch (e) {} if (host !== url.host) return json({ error: 'Not allowed.' }, 403); }
      const h = new Headers(req.headers);
      h.set('x-uid', String(user.id)); h.set('x-name', user.display); h.set('x-quiet', await isAdmin(env, user.id) ? '1' : '0');
      return env.HUB.get(env.HUB.idFromName('hub')).fetch(new Request(req, { headers: h }));
    }

    // does this account have a recovery code? A new one needs the password, so a borrowed computer is not enough to take an account
    if (path === '/api/recovery') {
      const acc = await env.DB.prepare('SELECT username, salt, hash, iters FROM users WHERE id = ?').bind(user.id).first();
      const has = await hasCode(env, user.id);
      if (req.method === 'GET') return json({ has: !!has, ready: has !== null, password: !!acc.hash });
      if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
      const b = await body(req);
      if (!b) return json({ error: 'Bad request.' }, 400);
      if (!acc.hash) return json({ error: 'This account signs in with Google, so it has no password to forget.' }, 400);
      const no = await checkPassword(env, acc, b.password, now);
      if (no) return no;
      const code = await newCode(env, user.id, now, sha256);
      return code ? json({ recovery: code }) : json({ error: 'Recovery codes are not set up yet.' }, 503);
    }

    // a new username or password
    if (path === '/api/account' || path.startsWith('/api/account/')) return await handleLogin(req, env, user, path, body, site, now) || json({ error: 'Not found.' }, 404);

    if (path === '/api/google/link' && req.method === 'POST') {
      const b = await body(req);
      if (!b) return json({ error: 'Bad request.' }, 400);
      const g = await verifyGoogle(b.credential, env);
      if (!g) return json({ error: 'Google sign-in failed. Try again.' }, 401);
      const other = await env.DB.prepare('SELECT id FROM users WHERE google_sub = ?').bind(g.sub).first();
      if (other && other.id !== user.id) return json({ error: 'That Google account is already linked to another player.' }, 409);
      await env.DB.prepare('UPDATE users SET google_sub = ? WHERE id = ?').bind(g.sub, user.id).run();
      return json({ ok: true, google: true });
    }

    if (path === '/api/sync' && req.method === 'GET') {
      const rows = await env.DB.prepare('SELECT k, v, updated FROM kv WHERE user_id = ?').bind(user.id).all();
      const data = {};
      for (const r of rows.results) data[r.k] = { v: r.v, t: r.updated };
      return json({ data, id: user.id });
    }

    if (path === '/api/sync' && req.method === 'PUT') {
      const b = await body(req);
      if (!b || typeof b.data !== 'object' || !b.data) return json({ error: 'Bad request.' }, 400);
      // a page that was still open when the device switched accounts must not save one player's progress under the other
      if (b.for != null && b.for !== user.id) return json({ error: 'This device switched to another account.' }, 409);
      const stmts = [];
      for (const [k, item] of Object.entries(b.data)) {
        if (!KEYS.has(k) || !item || typeof item.v !== 'string') continue;
        if (item.v.length > MAX_VALUE) return json({ error: 'Too much data in ' + k + '.' }, 413);
        try { JSON.parse(item.v); } catch (e) { continue; }
        const t = Math.min(now + 6e4, Math.max(0, +item.t || now));
        stmts.push(env.DB.prepare('INSERT INTO kv (user_id, k, v, updated) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, k) DO UPDATE SET v = excluded.v, updated = excluded.updated WHERE excluded.updated >= kv.updated')
          .bind(user.id, k, item.v, t));
      }
      if (stmts.length) await env.DB.batch(stmts);
      return json({ ok: true });
    }

    if (path === '/api/delete-account' && req.method === 'POST') {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM friends WHERE user_id = ? OR friend_id = ?').bind(user.id, user.id),
        env.DB.prepare('DELETE FROM friend_requests WHERE from_id = ? OR to_id = ?').bind(user.id, user.id),
        env.DB.prepare('DELETE FROM blocks WHERE user_id = ? OR blocked_id = ?').bind(user.id, user.id),
        env.DB.prepare('DELETE FROM invites WHERE from_id = ? OR to_id = ?').bind(user.id, user.id),
        env.DB.prepare('DELETE FROM prefs WHERE user_id = ?').bind(user.id),
        env.DB.prepare('DELETE FROM profiles WHERE user_id = ?').bind(user.id),
        env.DB.prepare('DELETE FROM kv WHERE user_id = ?').bind(user.id),
        env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
        ...cleanupForDelete(env.DB, user.id),
        env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id)
      ]);
      await fourForget(env.DB, user.id);
      await progressForget(env.DB, user.id);
      await adminForget(env.DB, user.id);
      await recoveryForget(env.DB, user.id);
      await lookupForget(env.DB, user.id);
      await loginsForget(env.DB, user.id);
      await tourForget(env.DB, user.id, now);
      await slowForget(env.DB, user.id, now);
      return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
    }

    // ----- the owner account (admin.js checks that this player really is an admin) -----
    if (path.startsWith('/api/admin/')) return await handleAdmin(req, env, user, path, url, body, now, { handleApi, sha256 });

    // ----- online game history and ratings -----
    if (path === '/api/games' || path.startsWith('/api/games/')) {
      const r = await handleGames(req, env, user, path, url, body, now);
      if (r) return r;
      return json({ error: 'Not found.' }, 404);
    }

    // ----- games with a day or more per move -----
    if (path === '/api/slow' || path.startsWith('/api/slow/')) return await handleSlow(req, env, user, path, body, now) || json({ error: 'Not found.' }, 404);

    // ----- achievements, XP and leaderboards -----
    if (path === '/api/leaderboard' || path === '/api/progress' || path.startsWith('/api/progress/')) {
      const r = await handleProgress(req, env, user, path, url, body, now);
      return r || json({ error: 'Not found.' }, 404);
    }

    // ----- looking up other Blunderland players, unless they turned that off -----
    if (path === '/api/lookup' || path.startsWith('/api/lookup/')) {
      const r = await handleLookup(req, env, user, path, url, body, now);
      return r || json({ error: 'Not found.' }, 404);
    }

    // ----- profiles and photos -----
    if (path.startsWith('/api/profile') || path.startsWith('/api/avatar/')) {
      const me = user.id, db = env.DB;
      const target = async raw => {   // yourself or a friend, otherwise nothing
        let n; try { n = decodeURIComponent(raw).trim().toLowerCase(); } catch (e) { return null; }
        if (!/^[a-z0-9_]{3,20}$/.test(n)) return null;
        const u = await db.prepare('SELECT id, display, created FROM users WHERE username = ?').bind(n).first();
        if (!u) return null;
        if (u.id !== me && !(await db.prepare('SELECT 1 AS x FROM friends WHERE user_id = ? AND friend_id = ?').bind(me, u.id).first())) return null;
        return u;
      };

      if (req.method === 'GET' && path.startsWith('/api/avatar/')) {
        const u = await target(path.slice('/api/avatar/'.length));
        const row = u && await db.prepare('SELECT avatar FROM profiles WHERE user_id = ?').bind(u.id).first();
        if (!row || !row.avatar) return new Response('Not found', { status: 404 });
        return new Response(unb64(row.avatar), { headers: {
          'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=86400' } });
      }

      if (req.method === 'GET' && path.startsWith('/api/profile/')) {
        const u = await target(path.slice('/api/profile/'.length));
        if (!u) return json({ error: 'Profile not available.' }, 404);
        const [p, rows] = await Promise.all([
          db.prepare('SELECT bio, avatar_v FROM profiles WHERE user_id = ?').bind(u.id).first(),
          db.prepare("SELECT k, v FROM kv WHERE user_id = ? AND k IN ('chessfile.puz', 'chessfile.runs', 'chessfile.elo', 'chessfile.streak') AND " + FLAME_SHOWN).bind(u.id).all()
        ]);
        const out = { name: u.display, self: u.id === me, bio: p ? p.bio : '', av: p ? p.avatar_v : 0, joined: u.created };
        const was = await formerNames(db, u.id, now); if (was.length) out.formerly = was;
        out.ratings = await ratingsFor(db, u.id);
        out.progress = await progressOf(db, u.id);
        const ranked = await profileSeasons(db, u.id, now); if (ranked) out.ranked = ranked;
        const full = url.searchParams.get('full') === '1';   // the whole profile page: graphs, totals and your score against them
        if (full) {
          [out.history, out.record, out.stats] = await Promise.all([historyOf(db, u.id), recordOf(db, u.id), statsShown(db, u.id)]);
          if (u.id !== me) out.h2h = await headToHead(db, me, u.id);
        }
        for (const r of rows.results) {
          try {
            const val = JSON.parse(r.v);
            if (r.k === 'chessfile.puz') { if (Number.isFinite(+val.rating)) out.rating = Math.round(+val.rating); if (Number.isFinite(+val.solved)) out.solved = +val.solved; if (Number.isFinite(+val.best)) out.streak = +val.best; }
            else if (r.k === 'chessfile.streak') { const f = flameOf(val); if (f) out.flame = f; }
            else if (r.k === 'chessfile.elo') { if (full && Array.isArray(val.puzzles)) out.history.puzzles = val.puzzles.filter(Number.isFinite).slice(-200); }
            else { let best = 0; for (const [key, n] of Object.entries(val || {})) if (key.startsWith('rush|') && +n > best) best = +n; if (best) out.rush = best; }
          } catch (e) {}
        }
        return json(out);
      }

      if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
      const b = await body(req);
      if (!b) return json({ error: 'Bad request.' }, 400);

      if (path === '/api/profile') {
        const bio = String(b.bio == null ? '' : b.bio).replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim().slice(0, 160);
        await db.prepare('INSERT INTO profiles (user_id, bio) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET bio = excluded.bio').bind(me, bio).run();
        return json({ ok: true, bio });
      }

      if (path === '/api/profile/avatar') {
        const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.image || ''));
        if (!m || m[1].length > 90000) return json({ error: 'That photo could not be used.' }, 400);
        let head; try { head = unb64(m[1].slice(0, 8)); } catch (e) { return json({ error: 'That photo could not be used.' }, 400); }
        if (head[0] !== 0xFF || head[1] !== 0xD8 || head[2] !== 0xFF) return json({ error: 'That photo could not be used.' }, 400);
        const v = now;
        await db.prepare('INSERT INTO profiles (user_id, avatar, avatar_v) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET avatar = excluded.avatar, avatar_v = excluded.avatar_v').bind(me, m[1], v).run();
        return json({ ok: true, av: v });
      }

      if (path === '/api/profile/avatar/delete') {
        await db.prepare('UPDATE profiles SET avatar = NULL, avatar_v = 0 WHERE user_id = ?').bind(me).run();
        return json({ ok: true });
      }
    }

    // ----- friends, blocking and invites -----
    if (path.startsWith('/api/friends') || path.startsWith('/api/invite') || path === '/api/block' || path === '/api/unblock' || path === '/api/prefs') {
      const me = user.id;
      const db = env.DB;
      const findUser = async name => {
        const n = String((name == null ? '' : name)).trim().toLowerCase();
        if (!/^[a-z0-9_]{3,20}$/.test(n)) return null;
        return db.prepare('SELECT id, display FROM users WHERE username = ?').bind(n).first();
      };
      const count = async (sql, ...args) => (await db.prepare(sql).bind(...args).first()).c;
      const areFriends = async other => !!(await db.prepare('SELECT 1 AS x FROM friends WHERE user_id = ? AND friend_id = ?').bind(me, other).first());
      const unfriend = (a, b) => [
        db.prepare('DELETE FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)').bind(a, b, b, a),
        db.prepare('DELETE FROM invites WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)').bind(a, b, b, a)
      ];
      const dropRequests = (a, b) =>
        db.prepare('DELETE FROM friend_requests WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)').bind(a, b, b, a);
      const makeFriends = (a, b) => [
        dropRequests(a, b),
        db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id, created) VALUES (?, ?, ?)').bind(a, b, now),
        db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id, created) VALUES (?, ?, ?)').bind(b, a, now)
      ];
      const MAX_FRIENDS = 100, MAX_PENDING = 20, INVITE_MS = 10 * 60e3;

      if (path === '/api/friends' && req.method === 'GET') {
        const res = await db.batch([
          db.prepare('DELETE FROM invites WHERE created < ?').bind(now - INVITE_MS),
          db.prepare('SELECT u.id, u.display, COALESCE(p.avatar_v, 0) AS av FROM friends f JOIN users u ON u.id = f.friend_id LEFT JOIN profiles p ON p.user_id = u.id WHERE f.user_id = ? ORDER BY u.username').bind(me),
          db.prepare('SELECT u.display FROM friend_requests r JOIN users u ON u.id = r.from_id WHERE r.to_id = ? ORDER BY r.created DESC').bind(me),
          db.prepare('SELECT u.display FROM friend_requests r JOIN users u ON u.id = r.to_id WHERE r.from_id = ? ORDER BY r.created DESC').bind(me),
          db.prepare('SELECT i.id, u.display AS name, i.kind, i.code, i.created FROM invites i JOIN users u ON u.id = i.from_id WHERE i.to_id = ? ORDER BY i.created DESC LIMIT 10').bind(me),
          db.prepare('SELECT u.display FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.user_id = ? ORDER BY u.username').bind(me),
          db.prepare('SELECT allow_requests FROM prefs WHERE user_id = ?').bind(me),
          db.prepare("SELECT user_id, k, v FROM kv WHERE k IN ('chessfile.puz', 'chessfile.runs', 'chessfile.streak') AND user_id IN (SELECT friend_id FROM friends WHERE user_id = ?) AND " + FLAME_SHOWN).bind(me)
        ]);
        const stats = {};
        for (const r of res[7].results) {
          const o = stats[r.user_id] || (stats[r.user_id] = {});
          try {
            const val = JSON.parse(r.v);
            if (r.k === 'chessfile.puz') { if (Number.isFinite(+val.rating)) o.rating = Math.round(+val.rating); if (Number.isFinite(+val.solved)) o.solved = +val.solved; }
            else if (r.k === 'chessfile.streak') { const f = flameOf(val); if (f) o.flame = f; }
            else {
              let best = 0;
              for (const [key, n] of Object.entries(val || {})) if (key.startsWith('rush|') && +n > best) best = +n;
              if (best) o.rush = best;
            }
          } catch (e) {}
        }
        return json({
          friends: res[1].results.map(f => ({ name: f.display, av: f.av, ...(stats[f.id] || {}) })),
          incoming: res[2].results.map(r => r.display),
          outgoing: res[3].results.map(r => r.display),
          invites: res[4].results.map(i => ({ id: i.id, name: i.name, ...splitKind(i.kind), code: i.code, t: i.created })),
          blocked: res[5].results.map(r => r.display),
          allowRequests: res[6].results.length ? !!res[6].results[0].allow_requests : true
        });
      }

      if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
      const b = await body(req);
      if (!b) return json({ error: 'Bad request.' }, 400);

      if (path === '/api/friends/request') {
        const t = await findUser(b.username);
        if (!t) return json({ error: 'No player with that username.' }, 404);
        if (t.id === me) return json({ error: 'That is you.' }, 400);
        const generic = { error: 'Could not send a request to that player.' };
        const theyBlock = await db.prepare('SELECT 1 AS x FROM blocks WHERE user_id = ? AND blocked_id = ?').bind(t.id, me).first();
        const iBlock = await db.prepare('SELECT 1 AS x FROM blocks WHERE user_id = ? AND blocked_id = ?').bind(me, t.id).first();
        if (iBlock) return json({ error: 'You blocked this player. Unblock them first.' }, 400);
        if (theyBlock) return json(generic, 400);
        if (await areFriends(t.id)) return json({ error: 'You are already friends.' }, 400);
        const theirReq = await db.prepare('SELECT 1 AS x FROM friend_requests WHERE from_id = ? AND to_id = ?').bind(t.id, me).first();
        if (theirReq) {   // they already asked you: that makes you friends
          if (await count('SELECT COUNT(*) AS c FROM friends WHERE user_id = ?', me) >= MAX_FRIENDS) return json({ error: 'Your friends list is full.' }, 400);
          await db.batch(makeFriends(me, t.id));
          await poke(env, [me, t.id], 'friends');
          return json({ ok: true, status: 'friends', name: t.display });
        }
        const pref = await db.prepare('SELECT allow_requests FROM prefs WHERE user_id = ?').bind(t.id).first();
        if (pref && !pref.allow_requests) return json(generic, 400);
        if (await count('SELECT COUNT(*) AS c FROM friend_requests WHERE from_id = ?', me) >= MAX_PENDING) return json({ error: 'You have too many pending requests.' }, 400);
        await db.prepare('INSERT OR IGNORE INTO friend_requests (from_id, to_id, created) VALUES (?, ?, ?)').bind(me, t.id, now).run();
        await poke(env, [t.id], 'friends');
        return json({ ok: true, status: 'sent', name: t.display });
      }

      if (path === '/api/friends/respond') {
        const t = await findUser(b.username);
        if (!t) return json({ error: 'No player with that username.' }, 404);
        const rq = await db.prepare('SELECT 1 AS x FROM friend_requests WHERE from_id = ? AND to_id = ?').bind(t.id, me).first();
        if (!rq) return json({ error: 'That request is gone.' }, 404);
        if (b.accept) {
          if (await count('SELECT COUNT(*) AS c FROM friends WHERE user_id = ?', me) >= MAX_FRIENDS) return json({ error: 'Your friends list is full.' }, 400);
          await db.batch(makeFriends(me, t.id));
        } else await dropRequests(me, t.id).run();
        await poke(env, [me, t.id], 'friends');
        return json({ ok: true });
      }

      if (path === '/api/friends/cancel') {
        const t = await findUser(b.username);
        if (t) await db.prepare('DELETE FROM friend_requests WHERE from_id = ? AND to_id = ?').bind(me, t.id).run();
        return json({ ok: true });
      }

      if (path === '/api/friends/remove') {
        const t = await findUser(b.username);
        if (t) { await db.batch(unfriend(me, t.id)); await poke(env, [me, t.id], 'friends'); }
        return json({ ok: true });
      }

      if (path === '/api/block') {
        const t = await findUser(b.username);
        if (!t) return json({ error: 'No player with that username.' }, 404);
        if (t.id === me) return json({ error: 'That is you.' }, 400);
        await db.batch([
          db.prepare('INSERT OR IGNORE INTO blocks (user_id, blocked_id) VALUES (?, ?)').bind(me, t.id),
          ...unfriend(me, t.id),
          dropRequests(me, t.id)
        ]);
        await poke(env, [me, t.id], 'friends');
        return json({ ok: true });
      }

      if (path === '/api/unblock') {
        const t = await findUser(b.username);
        if (t) await db.prepare('DELETE FROM blocks WHERE user_id = ? AND blocked_id = ?').bind(me, t.id).run();
        return json({ ok: true });
      }

      if (path === '/api/prefs') {
        await db.prepare('INSERT INTO prefs (user_id, allow_requests) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET allow_requests = excluded.allow_requests')
          .bind(me, b.allowRequests === false ? 0 : 1).run();
        return json({ ok: true });
      }

      if (path === '/api/invite') {
        const kind = b.kind === 'battle' ? 'battle' : b.kind === 'game' ? 'game' : b.kind === 'fps' ? 'fps' : null;
        const code = String(b.code || '').trim().toUpperCase();
        const opts = kind === 'game' ? inviteOpts(b) : '';   // stored behind the kind, e.g. 'game:atomic|5|3'
        if (!kind || !/^[A-Z0-9]{4,8}$/.test(code)) return json({ error: 'Bad request.' }, 400);
        const t = await findUser(b.username);
        if (!t || !(await areFriends(t.id))) return json({ error: 'You can only invite friends.' }, 400);
        if (await count('SELECT COUNT(*) AS c FROM invites WHERE from_id = ? AND created > ?', me, now - 60e3) >= 10) return json({ error: 'Slow down a little.' }, 429);
        await db.batch([
          db.prepare('DELETE FROM invites WHERE from_id = ? AND to_id = ? AND (kind = ? OR kind LIKE ?)').bind(me, t.id, kind, kind + ':%'),
          db.prepare('INSERT INTO invites (from_id, to_id, kind, code, created) VALUES (?, ?, ?, ?, ?)').bind(me, t.id, kind + opts, code, now)
        ]);
        await poke(env, [t.id], 'invites');
        return json({ ok: true });
      }

      if (path === '/api/invite/dismiss') {
        await db.prepare('DELETE FROM invites WHERE id = ? AND to_id = ?').bind(+b.id || 0, me).run();
        return json({ ok: true });
      }
    }

    return json({ error: 'Not found.' }, 404);
  } catch (e) {
    if (isFull(e)) return json({ error: 'Blunderland is full for today.', full: true }, 503);   // js/full.js says the rest
    await serverOops(env, path, e, now);
    return json({ error: 'Something went wrong on the server.' }, 500);
  }
}
