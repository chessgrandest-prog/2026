// The error catcher. When something breaks in a player's browser (js/oops.js) or here on the server, one short line lands in the
// owner panel. It never says who it was: no name, no account, no address. The same mistake in the same place is one row with a count.
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const noTable = e => /no such table/i.test(String(e && e.message));

export const PER_DAY = 500, KEEP = 200;   // a flood stops here, so it cannot eat the day's database limit

// invite links, tournament codes and sign-in answers sit behind ? and #, so those parts of an address are never kept
export const tidy = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ').replace(/[?#][^\s:)'"]*/g, '').replace(/https?:\/\/[^/\s)]+\//g, '/').replace(/\S+@\S+\.\S+/g, '(email)').trim().slice(0, n);

export async function note(db, p, now) {
  const msg = tidy(p.msg, 200), place = tidy(p.place, 120), day = Math.floor(now / 864e5);
  if (!msg) return false;
  const today = await db.prepare('INSERT INTO problem_days (day, n) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1 WHERE n < ? RETURNING n').bind(day, PER_DAY).first();
  if (!today) return false;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(msg.replace(/\d+/g, '0') + '|' + place)));
  const id = [...hash.slice(0, 8)].map(b => b.toString(16).padStart(2, '0')).join('');
  await db.prepare('INSERT INTO problems (id, msg, place, stack, page, browser, n, first, last) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7, ?7) ON CONFLICT(id) DO UPDATE SET n = n + 1, last = excluded.last, msg = excluded.msg, stack = excluded.stack, page = excluded.page, browser = excluded.browser')
    .bind(id, msg, place, tidy(p.stack, 1200), tidy(p.page, 40), tidy(p.browser, 60), now).run();
  if (today.n === 1) await db.prepare('DELETE FROM problem_days WHERE day < ?').bind(day - 30).run();
  if (today.n % 20 === 1) await db.prepare('DELETE FROM problems WHERE id NOT IN (SELECT id FROM problems ORDER BY last DESC LIMIT ' + KEEP + ')').run();
  return true;
}

// POST /api/oops: anybody may send one, also without an account
export async function handleOops(req, env, body, url, now) {
  const origin = req.headers.get('origin');
  if (origin && origin !== url.origin) return json({ error: 'Not allowed.' }, 403);
  const b = await body(req);
  if (!b || typeof b !== 'object') return json({ error: 'Bad request.' }, 400);
  try { return json({ ok: await note(env.DB, b, now) }); } catch (e) { if (noTable(e)) return json({ ok: false }); throw e; }   // sturdy.sql has not been run
}

// something broke here on the server
export async function serverOops(env, path, e, now) {
  try { await note(env.DB, { msg: (e && e.message) || e, place: 'server ' + path.split('/').slice(0, 4).join('/'), stack: e && e.stack, page: 'server', browser: '' }, now); } catch (x) {}
}

export async function problemList(db) {
  try { return (await db.prepare('SELECT id, msg, place, stack, page, browser, n, first, last FROM problems ORDER BY last DESC LIMIT 50').all()).results; }
  catch (e) { if (noTable(e)) return null; throw e; }
}
export const problemsClear = (db, id) => (id ? db.prepare('DELETE FROM problems WHERE id = ?').bind(String(id)) : db.prepare('DELETE FROM problems')).run();

// Cloudflare's free plan has a limit per day, for requests and for the database. It starts again at midnight UTC.
export const isFull = e => /free tier|daily (row )?(read|write|request)s? limit|exceeded.{0,40}(daily|free)/i.test(String(e && e.message));
