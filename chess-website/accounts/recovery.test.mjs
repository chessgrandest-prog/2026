// Tests for recovery codes. Run from the chess-website folder: node --test accounts/recovery.test.mjs
// Everything runs against a throwaway database in memory.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from './accounts.js';

const FILES = ['schema.sql', 'google.sql', 'games.sql', 'games2.sql', 'games3.sql', 'progress.sql', 'admin.sql'];
let env;
function start(files) {
  const lite = new DatabaseSync(':memory:');
  for (const f of files) lite.exec(readFileSync(new URL('./' + f, import.meta.url), 'utf8'));
  const prepare = text => {
    let args = [];
    const st = { bind: (...a) => { args = a; return st; }, first: async () => lite.prepare(text).get(...args) ?? null, all: async () => ({ results: lite.prepare(text).all(...args) }),
      run: async () => { const r = lite.prepare(text).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; } };
    return st;
  };
  env = { DB: { lite, prepare, batch: async list => { const out = []; for (const s of list) out.push(await s.all()); return out; } } };
}
beforeEach(() => start([...FILES, 'recovery.sql']));
const call = async (method, path, data, cookie) => {
  const r = await handleApi(new Request('https://test.local' + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: data ? JSON.stringify(data) : undefined }), env);
  return { status: r.status, body: await r.json(), cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
};
const signUp = (username = 'Bob', password = 'first-password') => call('POST', '/api/register', { username, password });
const login = password => call('POST', '/api/login', { username: 'bob', password });

test('the code from sign-up sets a new password once, signs out other devices and gives a new code', async () => {
  const a = await signUp();
  assert.match(a.body.recovery, /^([2-9A-HJ-NP-Z]{5}-){3}[2-9A-HJ-NP-Z]{5}$/);
  assert.equal(JSON.stringify(env.DB.lite.prepare('SELECT * FROM recovery').all()).includes(a.body.recovery.replace(/-/g, '')), false);
  const code = ' ' + a.body.recovery.toLowerCase().replace(/-/g, ' ');   // however it was typed
  const r = await call('POST', '/api/recover', { username: 'BOB', code, password: 'second-password' });
  assert.equal(r.status, 200); assert.equal(r.body.user, 'Bob'); assert.notEqual(r.body.recovery, a.body.recovery);
  assert.equal((await call('GET', '/api/me', null, r.cookie)).body.user, 'Bob');
  assert.equal((await call('GET', '/api/me', null, a.cookie)).body.user, null);
  assert.equal((await login('first-password')).status, 401);
  assert.equal((await login('second-password')).status, 200);
  assert.equal((await call('POST', '/api/recover', { username: 'bob', code, password: 'third-password' })).status, 401);
  assert.equal((await call('POST', '/api/recover', { username: 'bob', code: r.body.recovery, password: 'third-password' })).status, 200);
});

test('a code opens only its own account, and wrong tries change nothing', async () => {
  const bob = await signUp(), eve = await signUp('Eve');
  for (const [username, code] of [['bob', eve.body.recovery], ['nobody', bob.body.recovery], ['bob', ''], ['bob', 'AAAAA-AAAAA-AAAAA-AAAAA'], ['', bob.body.recovery]]) {
    const r = await call('POST', '/api/recover', { username, code, password: 'stolen-password' });
    assert.equal(r.status, 401); assert.equal(r.body.error, 'Wrong username or recovery code.'); assert.equal(r.cookie, '');
  }
  assert.equal((await call('POST', '/api/recover', { username: 'bob', code: bob.body.recovery, password: 'short' })).status, 400);
  assert.equal((await login('first-password')).status, 200);
});

test('two requests at once cannot both use a code', async () => {
  const a = await signUp(), go = password => call('POST', '/api/recover', { username: 'bob', code: a.body.recovery, password });
  assert.deepEqual((await Promise.all([go('password-one'), go('password-two')])).map(r => r.status).sort(), [200, 401]);
});

test('a new code needs the password, with the same limit as signing in', async () => {
  const a = await signUp();
  assert.equal((await call('POST', '/api/recovery', { password: 'x' })).status, 401);
  assert.deepEqual((await call('GET', '/api/recovery', null, a.cookie)).body, { has: true, ready: true, password: true });
  const n = await call('POST', '/api/recovery', { password: 'first-password' }, a.cookie);
  assert.equal(n.status, 200);
  assert.equal((await call('POST', '/api/recover', { username: 'bob', code: a.body.recovery, password: 'second-password' })).status, 401);
  for (let i = 0; i < 8; i++) assert.equal((await call('POST', '/api/recovery', { password: 'wrong' }, a.cookie)).status, 403);
  assert.equal((await call('POST', '/api/recovery', { password: 'first-password' }, a.cookie)).status, 429);
  assert.equal((await call('POST', '/api/recover', { username: 'bob', code: n.body.recovery, password: 'second-password' })).status, 200);   // the lock never blocks a real code
});

test('Google accounts have no password, so they are not offered a code', async () => {
  const a = await signUp();
  env.DB.lite.prepare("UPDATE users SET hash = '', salt = '', iters = 0").run();
  assert.equal((await call('GET', '/api/recovery', null, a.cookie)).body.password, false);
  assert.equal((await call('POST', '/api/recovery', { password: '' }, a.cookie)).status, 400);
});

test('deleting an account deletes its code', async () => {
  const a = await signUp();
  assert.equal((await call('POST', '/api/delete-account', {}, a.cookie)).status, 200);
  assert.equal(env.DB.lite.prepare('SELECT COUNT(*) AS c FROM recovery').get().c, 0);
});

test('before recovery.sql has been run, everything else still works', async () => {
  start(FILES);
  const a = await signUp();
  assert.equal(a.status, 200); assert.equal(a.body.recovery, null);
  assert.deepEqual((await call('GET', '/api/recovery', null, a.cookie)).body, { has: false, ready: false, password: true });
  assert.equal((await call('POST', '/api/recovery', { password: 'first-password' }, a.cookie)).status, 503);
  assert.equal((await call('POST', '/api/recover', { username: 'bob', code: 'AAAAA-AAAAA-AAAAA-AAAAA', password: 'second-password' })).status, 401);
  assert.equal((await call('POST', '/api/delete-account', {}, a.cookie)).status, 200);
});
