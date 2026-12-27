// Tests for who may win a rated game because the opponent left.
// Run from the chess-website folder (Node 22.13 or newer, nothing to install):
//   node --test accounts/games.test.mjs
// Everything runs against a throwaway database in memory. It never reads wrangler.jsonc and never touches the live one.
import { test, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from './accounts.js';

const sql = name => readFileSync(new URL('./' + name, import.meta.url), 'utf8');

// the small part of the D1 interface that the site uses, on top of an in-memory SQLite database
function memoryD1() {
  const lite = new DatabaseSync(':memory:');
  for (const f of ['schema.sql', 'google.sql', 'games.sql', 'games2.sql', 'games3.sql']) lite.exec(sql(f));
  const prepare = text => {
    let args = [];
    const st = {
      bind: (...a) => { args = a; return st; },
      first: async () => lite.prepare(text).get(...args) ?? null,
      all: async () => ({ results: lite.prepare(text).all(...args) }),
      run: async () => {
        const r = lite.prepare(text).run(...args);
        return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
      }
    };
    return st;
  };
  return { prepare, batch: async list => { const out = []; for (const s of list) out.push(await s.all()); return out; } };
}

let env, thief, victim;
const wait = seconds => mock.timers.tick(seconds * 1000);

async function signUp(username) {
  const call = async (method, path, data, cookie) => {
    const res = await handleApi(new Request('https://test.local' + path, {
      method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: data ? JSON.stringify(data) : undefined
    }), env);
    return { status: res.status, cookie: res.headers.get('set-cookie'), body: await res.json() };
  };
  const reg = await call('POST', '/api/register', { username, password: 'test-password' });
  assert.equal(reg.status, 200);
  const cookie = reg.cookie.split(';')[0];
  return {
    username,
    post: (path, data) => call('POST', path, data, cookie),
    ratings: async () => (await call('GET', '/api/games', null, cookie)).body.ratings,
    games: async () => (await call('GET', '/api/games', null, cookie)).body.games
  };
}
const beat = (player, opp, color, more) =>
  player.post('/api/games/beat', { gid: 'TESTGAME1', kind: 'chess', color, opp: opp.username, tc: { min: 5, inc: 0 }, ...more });
const claim = player => player.post('/api/games/claim', { gid: 'TESTGAME1', plies: 40, pgn: '1. e4 e5' });

beforeEach(async () => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) });
  env = { DB: memoryD1() };
  thief = await signUp('thief');
  victim = await signUp('victim');
});

for (const color of ['w', 'b']) {
  for (const more of [{}, { variant: 'atomic' }, { kind: 'fps' }]) {
    test(`no win over someone who never joined (${more.variant || more.kind || 'chess'}, claiming as ${color})`, async () => {
      assert.equal((await beat(thief, victim, color, more)).status, 200);
      wait(31);
      const r = await claim(thief);
      assert.equal(r.status, 409);
      assert.notEqual(r.body.ok, true);
      assert.deepEqual(await thief.ratings(), {});
      assert.deepEqual(await victim.ratings(), {});
      assert.deepEqual(await victim.games(), []);   // and no invented loss in their history either
    });
  }
}

test('waiting longer or checking in again does not help', async () => {
  for (let i = 0; i < 20; i++) { await beat(thief, victim, 'w'); wait(8); }
  assert.equal((await claim(thief)).status, 409);
  wait(3600);
  assert.equal((await claim(thief)).status, 409);
  assert.deepEqual(await victim.ratings(), {});
});

test('a check-in from some other player does not count as the opponent joining', async () => {
  const helper = await signUp('helper');
  await beat(thief, victim, 'w');
  assert.equal((await beat(helper, thief, 'b')).status, 409);
  wait(31);
  assert.equal((await claim(thief)).status, 409);
  assert.deepEqual(await victim.ratings(), {});
});

for (const color of ['w', 'b']) {
  test(`an opponent who joined and then left still loses (claiming as ${color})`, async () => {
    const other = color === 'w' ? 'b' : 'w';
    await beat(thief, victim, color);
    wait(1);
    await beat(victim, thief, other);
    wait(8);
    await beat(thief, victim, color);
    const early = await claim(thief);              // only 8 seconds gone: they may still come back
    assert.equal(early.body.ok, false);
    assert.equal(early.body.wait, 22);
    wait(23);
    const r = await claim(thief);
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'final');
    assert.equal(r.body.rated, true);
    assert.equal(r.body.outcome, 'win');
    assert.deepEqual(await thief.ratings(), { blitz: { r: 1220, n: 1 } });
    assert.deepEqual(await victim.ratings(), { blitz: { r: 1180, n: 1 } });
    assert.equal((await beat(victim, thief, other)).body.outcome, 'loss');   // told when they come back too late
    await claim(thief);                            // sent twice: counted once
    assert.deepEqual(await thief.ratings(), { blitz: { r: 1220, n: 1 } });
  });
}

test('it still works when the player who left was the first to check in', async () => {
  await beat(victim, thief, 'b');
  wait(1);
  await beat(thief, victim, 'w');
  wait(31);
  assert.equal((await claim(thief)).body.rated, true);
  assert.deepEqual(await victim.ratings(), { blitz: { r: 1180, n: 1 } });
});

test('a game that both players report is still rated', async () => {
  const report = (p, o, color) => p.post('/api/games/report', { gid: 'TESTGAME1', kind: 'chess', color, result: '1-0', opp: o.username, tc: { min: 5, inc: 0 }, plies: 40, pgn: '1. e4 e5' });
  assert.equal((await report(thief, victim, 'w')).body.status, 'pending');
  assert.deepEqual(await thief.ratings(), {});     // one report alone changes nothing
  assert.equal((await report(victim, thief, 'b')).body.rated, true);
  assert.deepEqual(await thief.ratings(), { blitz: { r: 1220, n: 1 } });
});
