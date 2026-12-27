// Playing without internet: switches on sw.js, which keeps a copy of the site, and says so on Home when there is no connection.
(() => {
  'use strict';
  const LINE = 'You are offline. Bots, puzzles and training still work. Playing people has to wait.';
  function line() {
    const off = !navigator.onLine, strip = document.getElementById('hsStrip'); let p = document.getElementById('blOff');
    if (!off) return p?.remove();
    if (!p && strip) { p = document.createElement('p'); p.id = 'blOff'; p.setAttribute('role', 'status'); p.textContent = LINE; strip.before(p); }
  }
  addEventListener('online', line); addEventListener('offline', line); line();

  if (!('serviceWorker' in navigator) || !window.caches) return;
  addEventListener('load', () => setTimeout(async () => {
    try {
      await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
      const reg = await navigator.serviceWorker.ready;
      if (!navigator.onLine || navigator.connection?.saveData) return;   // somebody who counts their megabytes
      const used = performance.getEntriesByType('resource').map(r => new URL(r.name)).filter(u => u.origin === location.origin).map(u => u.pathname);
      const save = () => reg.active?.postMessage({ do: 'save', used: [...new Set(used)] });
      save(); setInterval(() => { if (!document.hidden && navigator.onLine) save(); }, 2 * 3600e3);   // a page that stays open for days
    } catch (e) {}   // a private window, or a browser that does not want to
  }, 4000));
})();
