// Tests for changing usernames and passwords and for several accounts on one device.
// Run from the chess-website folder: node --test accounts/logins.test.mjs
// Everything runs against a throwaway database in memory.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from './accounts.js';

const FILES = ['schema.sql', 'google.sql', 'games.sql', 'games2.sql', 'games3.sql', 'progress.sql', 'admin.sql', 'recovery.sql', 'lookup.sql'];
let env, lite;
function start(files) {
  lite = new DatabaseSync(':memory:');
  for (const f of files) lite.exec(readFileSync(new URL('./' + f, import.meta.url), 'utf8'));
  const prepare = text => {
    let args = [];
    const st = { bind: (...a) => { args = a; return st; }, first: async () => lite.prepare(text).get(...args) ?? null, all: async () => ({ results: lite.prepare(text).all(...args) }),
      run: async () => { const r = lite.prepare(text).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; } };
    return st;
  };
  const batch = async list => { lite.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.all()); lite.exec('COMMIT'); return out; } catch (e) { lite.exec('ROLLBACK'); throw e; } };   // all or nothing, like D1
  env = { DB: { prepare, batch } };
}
beforeEach(() => start([...FILES, 'logins.sql']));

// a browser: remembers its cookies
function device() {
  const jar = {};
  const call = async (method, path, data) => {
    const cookie = Object.entries(jar).map(([k, v]) => k + '=' + v).join('; ');
    const r = await handleApi(new Request('https://test.local' + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: data ? JSON.stringify(data) : undefined }), env);
    for (const line of r.headers.getSetCookie()) {
      assert.match(line, /; HttpOnly; Secure; SameSite=Lax; Max-Age=\d+$/);
      const [, k, v] = line.match(/^(\w+)=([^;]*)/); if (/Max-Age=0$/.test(line)) delete jar[k]; else jar[k] = v;
    }
    const text = await r.text(); let body = null; try { body = JSON.parse(text); } catch (e) {}
    for (const t of Object.values(jar).join('.').split('.')) if (t) assert.ok(!text.includes(t), 'a session token was sent to the page');
    return { status: r.status, body };
  };
  const d = { jar, get: p => call('GET', p), post: (p, b = {}) => call('POST', p, b), put: (p, b) => call('PUT', p, b) };
  d.up = async (username, password = 'password-' + username) => { const r = await d.post('/api/register', { username, password }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.id; };
  d.in = (username, password = 'password-' + username) => d.post('/api/login', { username, password });
  d.me = async () => (await d.get('/api/me')).body.user;
  d.names = async () => (await d.get('/api/accounts')).body.accounts.map(a => a.name + (a.current ? '*' : ''));
  d.rename = (username, password) => d.post('/api/account/username', { username, password });
  return d;
}
const sessions = () => lite.prepare('SELECT COUNT(*) AS c FROM sessions').get().c;

test('adding, switching, removing and signing out', async () => {
  const d = device();
  assert.deepEqual(await d.names(), []);
  const ann = await d.up('Ann'), bob = await d.up('Bob'), cat = await d.up('Cat');
  assert.deepEqual(await d.names(), ['Cat*', 'Bob', 'Ann']);
  let r = await d.post('/api/accounts/switch', { id: ann });
  assert.deepEqual(r.body, { user: 'Ann', id: ann, google: false }); assert.equal(await d.me(), 'Ann');
  assert.deepEqual(await d.names(), ['Ann*', 'Cat', 'Bob']);
  await d.post('/api/accounts/switch', { id: bob }); await d.post('/api/accounts/switch', { id: ann });
  assert.equal(sessions(), 3);
  // signing in to one that is on the list leaves one session of it
  await d.in('Bob'); assert.deepEqual(await d.names(), ['Bob*', 'Ann', 'Cat']); assert.equal(sessions(), 3);
  await d.post('/api/accounts/remove', { id: cat }); assert.deepEqual(await d.names(), ['Bob*', 'Ann']); assert.equal(sessions(), 2);
  assert.equal((await d.post('/api/accounts/switch', { id: cat })).status, 409); assert.equal(await d.me(), 'Bob');
  await d.post('/api/logout'); assert.equal(await d.me(), null); assert.deepEqual(await d.names(), ['Ann']);
  await d.post('/api/accounts/switch', { id: ann }); assert.equal(await d.me(), 'Ann');
  await d.in('Bob'); await d.post('/api/logout', { all: true }); assert.deepEqual(await d.names(), []); assert.equal(sessions(), 0);
});

test('only accounts that signed in here can be switched to', async () => {
  const a = device(), b = device(), ann = await a.up('Ann'), bob = await b.up('Bob');
  for (const id of [bob, String(bob), 0, null, 'x']) assert.equal((await a.post('/api/accounts/switch', { id })).status, 409);
  a.jar.cf_accounts = 'f'.repeat(64) + '.nonsense.' + "' OR 1=1"; assert.deepEqual(await a.names(), ['Ann*']);
  lite.prepare('UPDATE sessions SET expires = 1 WHERE user_id = ?').run(bob);
  a.jar.cf_accounts = b.jar.cf_session; assert.deepEqual(await a.names(), ['Ann*']);   // ended sessions do not count
  assert.equal((await a.post('/api/accounts/switch', { id: bob })).status, 409); assert.equal(await a.me(), 'Ann'); assert.ok(ann);
});

test('six accounts at most, and deleting one keeps the others', async () => {
  const d = device(); for (const n of ['One1', 'Two2', 'Three3', 'Four4', 'Five5', 'Six6', 'Seven7']) await d.up(n);
  assert.deepEqual(await d.names(), ['Seven7*', 'Six6', 'Five5', 'Four4', 'Three3', 'Two2']); assert.equal(sessions(), 6);
  await d.post('/api/delete-account'); assert.deepEqual(await d.names(), ['Six6', 'Five5', 'Four4', 'Three3', 'Two2']);
});

test('progress is never saved under another account', async () => {
  const d = device(), ann = await d.up('Ann'), bob = await d.up('Bob'), data = { 'chessfile.puz': { v: '{"rating":1700}', t: 5 } };
  assert.equal((await d.put('/api/sync', { data, for: ann })).status, 409);
  const s = (await d.get('/api/sync')).body; assert.deepEqual(s, { data: {}, id: bob });
  assert.equal((await d.put('/api/sync', { data, for: bob })).status, 200);
  assert.equal((await d.put('/api/sync', { data })).status, 200);   // pages from before this update
});

test('a new username: needs the password, keeps everything, and holds the old name', async () => {
  const d = device(), e = device(), id = await d.up('Ann'); await e.up('Eve');
  lite.prepare('INSERT INTO friends VALUES (?, 2, 1), (2, ?, 1)').run(id, id);
  assert.equal((await d.rename('Anna', 'wrong')).status, 403); assert.equal((await d.rename('a', 'password-Ann')).status, 400);
  for (const n of ['EVE', 'Owner', 'Adm1n']) assert.deepEqual((await d.rename(n, 'password-Ann')).body, { error: 'That username is taken.' });
  assert.deepEqual((await d.rename('Anna', 'password-Ann')).body, { user: 'Anna', id }); assert.equal(await d.me(), 'Anna');
  assert.deepEqual((await e.get('/api/friends')).body.friends.map(f => f.name), ['Anna']);
  assert.deepEqual((await e.get('/api/profile/anna')).body.formerly, ['Ann']);
  assert.equal((await e.get('/api/profile/eve')).body.formerly, undefined);
  const c = device(); await c.up('Cat'); assert.equal((await c.get('/api/profile/anna')).status, 404); assert.ok(!JSON.stringify((await c.get('/api/lookup/anna')).body).includes('"Ann"'));
  assert.equal((await device().in('Ann')).status, 401); assert.equal((await device().in('anna', 'password-Ann')).status, 200);
  assert.equal((await device().post('/api/register', { username: 'ann', password: 'password-x' })).status, 409);
  assert.equal((await e.rename('Ann', 'password-Eve')).status, 409);
  assert.equal((await d.rename('ANNA', 'password-Ann')).body.user, 'ANNA');   // capitals only: not counted
  assert.equal((await d.rename('Ann', 'password-Ann')).status, 200);          // the player can go back
  assert.deepEqual((await e.get('/api/profile/ann')).body.formerly, ['ANNA']);
  assert.equal((await d.rename('Ann3', 'password-Ann')).status, 200); assert.equal((await d.rename('Ann4', 'password-Ann')).status, 200);
  assert.equal((await d.rename('Ann5', 'password-Ann')).status, 429);
  lite.exec('UPDATE old_names SET created = 1'); assert.equal((await e.get('/api/profile/ann4')).body.formerly, undefined); assert.equal((await e.rename('Ann', 'password-Eve')).status, 200);
});

test('wrong passwords are counted like at sign-in', async () => {
  const d = device(); await d.up('Ann');
  for (let i = 0; i < 8; i++) assert.equal((await d.post('/api/account/password', { password: 'no', next: 'long-enough' })).status, 403);
  assert.equal((await d.rename('Anna', 'password-Ann')).status, 429);
});

test('a new password signs out other devices, here and in their lists, but not this one', async () => {
  const d = device(), other = device(); await d.up('Ann'); await other.in('Ann'); await other.up('Bob');
  const code = lite.prepare('SELECT hash FROM recovery WHERE user_id = 1').get().hash;
  assert.equal((await d.post('/api/account/password', { password: 'password-Ann', next: 'short' })).status, 400);
  assert.equal((await d.post('/api/account/password', { password: 'password-Ann', next: 'second-password' })).status, 200);
  assert.equal(await d.me(), 'Ann'); assert.deepEqual(await other.names(), ['Bob*']);
  assert.equal((await device().in('Ann')).status, 401); assert.equal((await device().in('Ann', 'second-password')).status, 200);
  assert.equal(lite.prepare('SELECT hash FROM recovery WHERE user_id = 1').get().hash, code);
});

test('the glow follows the owner, and a secret admin stays secret', async () => {
  const o = device(), x = device(), oid = await o.up('Zed_1'), xid = await x.up('Quiet1');
  lite.prepare("UPDATE users SET username = 'owner', display = 'Owner' WHERE id = ?").run(oid);
  lite.prepare('INSERT INTO admins VALUES (?, 1, 0), (?, 1, 1)').run(oid, xid);
  const glow = async () => (await device().get('/api/owners')).body.names;
  assert.equal((await o.rename('Boss', 'password-Zed_1')).status, 200); assert.deepEqual(await glow(), ['Boss']);
  assert.equal((await o.rename('Owner', 'password-Zed_1')).status, 200); assert.deepEqual(await glow(), ['Owner']);
  assert.deepEqual((await x.rename('Admin', 'password-Quiet1')).body, { error: 'That username is taken.' });
  assert.equal((await x.rename('Quiet2', 'password-Quiet1')).status, 200);
  lite.prepare('INSERT INTO friends VALUES (?, ?, 1), (?, ?, 1)').run(oid, xid, xid, oid);
  const seen = (await o.get('/api/profile/quiet2')).body; assert.equal(seen.name, 'Quiet2'); assert.ok(!('formerly' in seen)); assert.ok(!/admin|secret|quiet1/i.test(JSON.stringify(seen)));
  assert.equal((await x.get('/api/account')).body.formerly, false);
  assert.deepEqual(await glow(), ['Owner']); assert.equal((await x.get('/api/me')).body.admin, true); assert.equal((await x.get('/api/admin/overview')).status, 200);
  const own = await x.in('Owner', 'password-Zed_1'); assert.deepEqual(Object.keys(own.body).sort(), ['google', 'id', 'user']);
  assert.deepEqual((await x.get('/api/accounts')).body.accounts, [{ id: oid, name: 'Owner', current: true }, { id: xid, name: 'Quiet2' }]);
  assert.equal((await x.post('/api/account/password', { password: 'password-Zed_1', next: '9letters!' })).status, 400);
});

test('a game in progress survives a new name, and an old name does not lead strangers to the new one', async () => {
  const a = device(), b = device(), c = device(); await a.up('Ann'); await b.up('Bob'); await c.up('Cat');
  const g = { gid: 'GAME-1', kind: 'chess', tc: { min: 5, inc: 0 } };
  await a.post('/api/games/beat', { ...g, color: 'w', opp: 'Bob' }); assert.equal((await a.get('/api/accounts')).body.playing, true);
  await b.post('/api/games/beat', { ...g, color: 'b', opp: 'Ann' });
  await a.rename('Anna', 'password-Ann');
  const end = { ...g, result: '1-0', plies: 40, pgn: '' };
  assert.equal((await b.post('/api/games/report', { ...end, color: 'b', opp: 'Ann' })).status, 200);
  assert.equal((await a.post('/api/games/report', { ...end, color: 'w', opp: 'Bob' })).body.rated, true);
  assert.equal((await a.get('/api/accounts')).body.playing, false);
  assert.equal((await c.post('/api/games/report', { ...end, gid: 'GAME-2', color: 'b', opp: 'Ann' })).status, 404);
  assert.equal((await c.post('/api/games/report', { ...end, color: 'b', opp: 'Ann' })).status, 404);
  assert.equal((await c.get('/api/lookup/ann')).status, 404);
});

test('Google accounts: a password only after signing in with Google again', async t => {
  env.GOOGLE_CLIENT_ID = 'test-client';
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...await crypto.subtle.exportKey('jwk', pair.publicKey), kid: 'k1' };
  t.mock.method(globalThis, 'fetch', async () => Response.json({ keys: [jwk] }));
  const url = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url'), now = Math.floor(Date.now() / 1000);
  const token = async (sub, iat = now) => { const h = url({ alg: 'RS256', kid: 'k1' }) + '.' + url({ iss: 'https://accounts.google.com', aud: 'test-client', exp: now + 3000, iat, sub, email: 'x@y.z' });
    return h + '.' + Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(h))).toString('base64url'); };
  const d = device(); await d.up('Ann');
  assert.equal((await d.post('/api/google', { credential: await token('g1'), username: 'Gus' })).body.user, 'Gus');
  assert.deepEqual(await d.names(), ['Gus*', 'Ann']); assert.deepEqual((await d.get('/api/account')).body, { password: false, google: true, formerly: true });
  const set = credential => d.post('/api/account/password', { next: 'brand-new-one', credential });
  for (const c of [undefined, 'x.y.z', await token('g2'), await token('g1', now - 1200)]) assert.equal((await set(c)).status, 403);
  assert.equal((await d.rename('Gustav')).status, 200);
  assert.equal((await set(await token('g1'))).status, 200); assert.equal((await device().in('Gustav', 'brand-new-one')).status, 200);
  assert.equal((await device().post('/api/google', { credential: await token('g1') })).body.user, 'Gustav');
});

test('without logins.sql everything else still works', async () => {
  start(FILES); const d = device(); await d.up('Ann');
  assert.equal((await d.rename('Anna', 'password-Ann')).status, 503); assert.equal(await d.me(), 'Ann');
  assert.equal((await d.rename('ANN', 'password-Ann')).status, 200);
  assert.equal((await d.post('/api/account/password', { password: 'password-Ann', next: 'second-password' })).status, 200);
  assert.equal((await d.post('/api/delete-account')).status, 200);
});
