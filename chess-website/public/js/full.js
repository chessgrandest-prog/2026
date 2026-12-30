// "We're full": the free plan of the server answers a fixed number of requests a day and starts again at midnight UTC.
// Until then everything that needs the server says when it is back, and bots, puzzles and training go on as always.
(() => {
  'use strict';
  const KEY = 'blunderland.full', PAUSE = 5 * 60000;   // one real question every five minutes, so it is noticed when there is room again
  const next = () => (Math.floor(Date.now() / 864e5) + 1) * 864e5;
  const at = { r: 0, w: 0 };   // reading and writing have limits of their own
  const kind = method => !method || method === 'GET' ? 'r' : 'w';
  const time = t => { const d = new Date(t); return d.toLocaleTimeString([], d.getMinutes() ? { hour: 'numeric', minute: '2-digit' } : { hour: 'numeric' }); };
  const text = () => 'We\u2019re full for today. Online play is back at ' + time(next()) + '.';
  const on = () => at.r > 0 || at.w > 0;
  function line() {   // stays on Home as long as it lasts
    let p = document.getElementById('blFull'); const strip = document.getElementById('hsStrip');
    if (!on()) { p?.remove(); return; }
    if (!p && strip) { p = document.createElement('p'); p.id = 'blFull'; p.setAttribute('role', 'status'); strip.before(p); }
    if (p) p.textContent = text() + ' Bots, puzzles and training still work, and your progress is saved here until then.';
  }
  function hit(method) {
    at[kind(method)] = Date.now(); line();
    let told = 0; try { told = +sessionStorage.getItem(KEY) || 0; } catch (e) {}
    if (told === next()) return;
    try { sessionStorage.setItem(KEY, next()); } catch (e) {}
    toast(text() + ' Bots, puzzles and training still work.', { ms: 9000 });
  }
  // the server is called with r = its answer and j = what it said, or {}
  function check(r, j, method) {
    if (r.status === 429 && !j.error || j.full && !r.ok) { hit(method); return true; }
    if (r.ok && at[kind(method)]) { at[kind(method)] = 0; line(); }
    return false;
  }
  window.blFull = {
    on, text, check,
    wait: method => Date.now() - at[kind(method)] < PAUSE,   // no need to ask: it was full a moment ago
    error() { const e = new Error(text()); e.status = 503; e.full = true; return e; }   // 503, so that results of games are kept and sent later
  };
})();
