// Recovery codes: the way back into an account when the password is forgotten.
// A code is 20 random characters (100 bits). It is shown once, only its hash is stored, and using it replaces it.
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';   // 32 characters, without the ones that look alike (0 O 1 I)
const noTable = e => /no such table/i.test(String(e && e.message));

const makeCode = () => [...crypto.getRandomValues(new Uint8Array(20))].map(b => ALPHABET[b & 31]).join('');
const pretty = code => code.match(/.{5}/g).join('-');
const clean = text => String(text || '').toUpperCase().replace(/[\s-]/g, '');
const saveCode = (db, uid, hash, now) => db.prepare('INSERT INTO recovery (user_id, hash, created) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET hash = excluded.hash, created = excluded.created').bind(uid, hash, now);

// a new code for this player, which replaces any old one. null when recovery.sql has not been run yet
export async function newCode(env, uid, now, sha256) {
  const code = makeCode();
  try { await saveCode(env.DB, uid, await sha256(code), now).run(); } catch (e) { if (noTable(e)) return null; throw e; }
  return pretty(code);
}
export async function hasCode(env, uid) {   // null when recovery.sql has not been run yet
  try { return !!(await env.DB.prepare('SELECT 1 AS x FROM recovery WHERE user_id = ?').bind(uid).first()); }
  catch (e) { if (noTable(e)) return null; throw e; }
}
export async function recoveryForget(db, uid) {   // called when an account is deleted
  try { await db.prepare('DELETE FROM recovery WHERE user_id = ?').bind(uid).run(); } catch (e) { if (!noTable(e)) throw e; }
}

// Set a new password with a code. Every other device is signed out, and a new code is made.
// Wrong codes are not counted: 100 random bits cannot be guessed, and a lock would let anyone keep the real owner out.
export async function recover(env, b, now, { sha256, hashPassword }) {
  const bad = { status: 401, error: 'Wrong username or recovery code.' }, db = env.DB;
  const name = String(b.username || '').trim().toLowerCase(), code = clean(b.code), pw = String(b.password || '');
  if (pw.length < 8 || pw.length > 200) return { status: 400, error: 'The new password must be at least 8 characters.' };
  if (!/^[a-z0-9_]{3,20}$/.test(name) || code.length !== 20) return bad;
  const used = await sha256(code);
  let row;
  try { row = await db.prepare('SELECT u.id, u.display FROM users u JOIN recovery r ON r.user_id = u.id WHERE u.username = ? AND r.hash = ?').bind(name, used).first(); }
  catch (e) { if (noTable(e)) return bad; throw e; }
  if (!row) return bad;
  const pass = await hashPassword(pw), next = makeCode();
  // the code is swapped first and only if it is still the same one, so two requests at once cannot both use it
  const swap = await db.prepare('UPDATE recovery SET hash = ?, created = ? WHERE user_id = ? AND hash = ?').bind(await sha256(next), now, row.id, used).run();
  if (!swap.meta.changes) return bad;
  await db.batch([
    db.prepare('UPDATE users SET salt = ?, hash = ?, iters = ? WHERE id = ?').bind(pass.salt, pass.hash, pass.iters, row.id),
    db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.id),
    db.prepare('DELETE FROM fails WHERE username = ?').bind(name)
  ]);
  return { id: row.id, display: row.display, code: pretty(next) };
}
