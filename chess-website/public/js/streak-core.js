/* The daily streak: which days counted, and what that adds up to. Used by the main site (js/streak.js) and FPS Chess.

   Saved on this device, and synced with the account:
     'chessfile.streak'  {d:[day, day, ...], p:[day, puzzles solved that day]}
        A day is the number of days since 1970 on the player's own calendar. Only days that counted are saved.
        The streak is worked out from them, so two devices can simply put their days together (merge).

   A missed Saturday or Sunday never ends a streak. Playing on one still adds to it. */
window.StreakCore = (() => {
  'use strict';
  const KEY = 'chessfile.streak', PUZZLES = 3, PLIES = 20;   // three puzzles make a day, and a game counts from ten moves each
  const dayOf = t => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
  const today = () => dayOf(Date.now());
  const weekend = d => (d + 4) % 7 % 6 === 0;   // 1 January 1970 was a Thursday
  const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };
  const get = k => { try { return parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const isDay = n => Number.isInteger(n) && n > 0 && n < 1e5;
  function clean(v) {
    if (!v || typeof v !== 'object') return null;
    const p = Array.isArray(v.p) && isDay(v.p[0]) && v.p[1] > 0 ? [v.p[0], Math.min(PUZZLES, v.p[1])] : [0, 0];
    return { d: [...new Set((Array.isArray(v.d) ? v.d : []).filter(isDay))].sort((a, b) => a - b), p };
  }
  function merge(a, b) {   // two saved texts in, one out. Used when a device and the account differ
    const x = clean(parse(a)) || { d: [], p: [0, 0] }, y = clean(parse(b)) || { d: [], p: [0, 0] };
    const p = x.p[0] === y.p[0] ? [x.p[0], Math.max(x.p[1], y.p[1])] : x.p[0] > y.p[0] ? x.p : y.p;
    return JSON.stringify(clean({ d: [...x.d, ...y.d], p }));
  }

  // Until the first day is saved: the days that would have counted, from the games and puzzles already on record
  function before() {
    const d = [], n = {}, list = v => Array.isArray(v) ? v : [], t = today();
    for (const g of list(get('chessfile.games'))) if (g && g.t && g.plies >= PLIES) d.push(dayOf(g.t));
    for (const x of list(get('chessfile.puz.log')?.a)) if (Array.isArray(x) && x[2]) { const k = dayOf(x[1] * 60000); n[k] = (n[k] || 0) + 1; if (n[k] === PUZZLES) d.push(k); }
    return clean({ d: d.filter(x => x <= t), p: [t, n[t] || 0] });
  }
  const read = () => clean(get(KEY)) || before();   // read fresh each time, because signing in can replace it

  // n: days in a row. done: today counted. best: the longest ever. puz: puzzles solved today, while today is still open
  function state(v = read(), now = today()) {
    let n = 0, best = 0, prev = 0;
    const alive = to => { for (let i = prev + 1; i < to; i++) if (!weekend(i)) return false; return prev > 0; };
    for (const d of v.d) {
      if (d > now) break;   // the clock was set back
      n = alive(d) ? n + 1 : 1; best = Math.max(best, n); prev = d;
    }
    const done = prev === now;
    if (!done && !alive(now)) n = 0;
    return { n, done, best, puz: v.p[0] === now ? v.p[1] : 0 };
  }

  // a friend's streak, as the server sends it: how long it was on its last day, and which day that was
  function friend(f) {
    const now = today();
    for (let i = f.last + 1; i < now; i++) if (!weekend(i)) return { n: 0, done: false };
    return { n: f.n, done: f.last >= now };
  }

  function save(v) {
    try { localStorage.setItem(KEY, JSON.stringify(clean(v))); } catch (e) { return; }
    if (window.__acctTouch) return window.__acctTouch(KEY);
    try { const m = get('chessfile.sync.meta') || {}; m[KEY] = Date.now(); localStorage.setItem('chessfile.sync.meta', JSON.stringify(m)); } catch (e) {}   // FPS Chess: goes to the account on the next visit to the main site
  }
  function hit() {   // something real was finished
    const v = read(), t = today();
    if (get(KEY) && v.d.includes(t)) return;
    v.d.push(t); save(v);
  }
  function puzzle() {
    const v = read(), t = today();
    if (get(KEY) && v.d.includes(t)) return;
    // the first time, the puzzle log is what is read, and it already holds this puzzle
    if (get(KEY)) v.p = [t, (v.p[0] === t ? v.p[1] : 0) + 1];
    if (v.p[1] >= PUZZLES) v.d.push(t);
    save(v);
  }
  return { KEY, PUZZLES, PLIES, today, merge, state, friend, hit, puzzle };
})();
