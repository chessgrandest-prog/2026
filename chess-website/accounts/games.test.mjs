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
  return { prepare, raw: lite, exec: t => lite.exec(t), batch: async list => { const out = []; for (const s of list) out.push(await s.all()); return out; } };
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

// ----- how long an abandoned game was: the player who gains from it cannot simply say it -----
const sturdy = () => { env.DB.exec(sql('sturdy.sql')); };
const left = async (seen, claimed = 40) => {   // the victim's own page saw this many moves, then left
  await beat(thief, victim, 'w', { plies: claimed }); wait(1);
  await beat(victim, thief, 'b', seen == null ? {} : { plies: seen }); wait(31);
  return (await claim(thief)).body;
};
test('joining and leaving without a move costs nothing, whatever the other player says', async () => {
  sturdy(); const r = await left(0);
  assert.equal(r.outcome, 'win'); assert.equal(r.rated, false);
  assert.deepEqual(await victim.ratings(), {}); assert.deepEqual(await thief.ratings(), {});
  assert.equal((await thief.games())[0].plies, 0);
});
test('leaving after the game really started still counts', async () => {
  sturdy(); assert.equal((await left(6)).rated, true);
  assert.deepEqual(await victim.ratings(), { blitz: { r: 1180, n: 1 } });
  assert.equal((await thief.games())[0].plies, 6);   // and gives no more moves than both saw
});
test('a long game keeps its real length, and a page that does not count moves works as before', async () => {
  sturdy(); assert.equal((await left(25)).rated, true); assert.equal((await thief.games())[0].plies, 40);
});
test('an old page, or a database without sturdy.sql', async () => { assert.equal((await left(null)).rated, true); });
test('the count never goes down again, so checking in with fewer moves later does not undo a game', async () => {
  sturdy(); await beat(thief, victim, 'w', { plies: 12 }); await beat(victim, thief, 'b', { plies: 12 }); wait(8);
  await beat(victim, thief, 'b', { plies: 0 }); wait(31);
  assert.equal((await claim(thief)).body.rated, true);
});
test('two reports with a different length: the lower one counts', async () => {
  const report = (p, o, color, plies) => p.post('/api/games/report', { gid: 'TESTGAME1', kind: 'chess', color, result: '1-0', opp: o.username, tc: { min: 5, inc: 0 }, plies, pgn: '' });
  await beat(thief, victim, 'w');
  await report(thief, victim, 'w', 50);
  assert.equal((await report(victim, thief, 'b', 1)).body.rated, false);
});

// ----- the live hub -----
const hub = answer => ({ idFromName: () => 1, get: () => ({ fetch: async (url, o) => { if (answer === null) throw new Error('hub is down'); return Response.json(url.endsWith('/seen') ? answer(JSON.parse(o.body)) : {}); } }) });
test('the hub knows a later check-in than the database', async () => {
  await beat(thief, victim, 'w'); await beat(victim, thief, 'b'); wait(35);
  const id = env.DB.raw.prepare("SELECT id FROM users WHERE username = 'victim'").get().id, at = Date.now() - 5000;
  env.HUB = hub(() => [{ uid: id, seat: null, at, plies: 20 }]);
  assert.equal((await claim(thief)).body.wait, 25);
  wait(26); assert.equal((await claim(thief)).body.rated, true);
});
test('when the hub does not answer, a player gets the benefit of the doubt', async () => {
  await beat(thief, victim, 'w'); await beat(victim, thief, 'b'); env.HUB = hub(null); wait(40);
  assert.equal((await claim(thief)).body.wait, 20); wait(21);
  assert.equal((await claim(thief)).body.ok, true);
});

// ----- the error catcher and the daily limit -----
const oops = (msg, more) => victim.post('/api/oops', { msg, place: 'https://x.dev/js/a.js?v=1:3', stack: 'at https://x.dev/#join=ABC123:1', page: 'play', browser: 'Chrome 150', ...more });
test('problems are counted, tidied and limited', async () => {
  assert.equal((await oops('Boom')).body.ok, false);   // before sturdy.sql
  sturdy(); await oops('Boom 1'); await oops('Boom 2');
  const list = env.DB.raw.prepare('SELECT * FROM problems').all();
  assert.equal(list.length, 1); assert.equal(list[0].n, 2); assert.equal(list[0].place, '/js/a.js:3'); assert.ok(!/ABC123|x\.dev/.test(list[0].stack));
  for (let i = 0; i < 520; i++) await oops('Flood');
  assert.equal(env.DB.raw.prepare('SELECT SUM(n) AS n FROM problems').get().n, 500);
});
test('a full database says so', async () => {
  const real = env.DB.prepare; env.DB.prepare = () => { throw new Error("D1_ERROR: Your account has exceeded D1's free tier daily row write limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue."); };
  const r = await thief.post('/api/games/beat', {}); env.DB.prepare = real;
  assert.equal(r.status, 503); assert.equal(r.body.full, true);
});
