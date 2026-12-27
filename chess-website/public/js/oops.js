// The error catcher: when something breaks on this page, one short report goes to the site (POST /api/oops, accounts/problems.js)
// and shows up in the owner panel. It says what broke, where, on which page and in which browser. Never who it was.
// This file needs nothing else, so any page can load it. It should be the first script.
(() => {
  'use strict';
  const MOST = 5, seen = new Set();   // per visit
  const agent = navigator.userAgent;
  const browser = (/(Edg|OPR|SamsungBrowser|Firefox|CriOS|FxiOS|Chrome)\/[\d]+/.exec(agent) || /Version\/[\d]+.*Safari/.exec(agent) || ['Other browser'])[0]
    .replace(/Version\/(\d+).*Safari/, 'Safari/$1').replace('/', ' ') + ', ' +
    (/CrOS/.test(agent) ? 'Chromebook' : /Android/.test(agent) ? 'Android' : /iPhone|iPad/.test(agent) ? 'iPhone or iPad' : /Windows/.test(agent) ? 'Windows' : /Mac OS/.test(agent) ? 'Mac' : /Linux/.test(agent) ? 'Linux' : 'other');
  // not our mistakes: browser extensions, a lost connection, a request that was stopped on purpose, sound that waits for a click
  const NOISE = /ResizeObserver loop|^Script error|Failed to fetch|NetworkError|Load failed|network connection|AbortError|aborted|NotAllowedError|play\(\) (request|failed)|Extension context/i;
  const plain = s => String(s || '').replace(/[?#][^\s:)]*/g, '').split(location.origin).join('');
  function report(msg, place, stack) {
    msg = plain(msg).slice(0, 200); place = plain(place).slice(0, 120); stack = plain(stack).slice(0, 1200);
    if (!msg || NOISE.test(msg) || /-extension:\/\//.test(place + stack) || !navigator.onLine) return;
    const key = msg.replace(/\d+/g, '0') + place;
    if (seen.has(key) || seen.size >= MOST) return;
    seen.add(key);
    const page = (location.pathname + '#' + location.hash.slice(1).split('=')[0]).replace(/#$/, '');   // without the code after "="
    try {
      fetch('/api/oops', { method: 'POST', credentials: 'omit', keepalive: true, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ msg, place, stack, page, browser }) }).catch(() => {});
    } catch (e) {}
  }
  addEventListener('error', e => {
    if (!e.message) return;   // a picture or file that did not load
    report(e.message, (e.filename || '') + (e.lineno ? ':' + e.lineno : ''), e.error && e.error.stack);
  });
  addEventListener('unhandledrejection', e => {
    const r = e.reason, msg = r && r.message ? (r.name || 'Error') + ': ' + r.message : String(r);
    if (r && (r.status || r.name === 'AbortError')) return;   // an answer from the server that nobody was waiting for
    report(msg, (/(?:at |@)?[^\n]*?([^\s()@]+\.(?:js|html)[^\s()]*:\d+)/.exec(r && r.stack || '') || [])[1] || '', r && r.stack);
  });
  window.blOops = report;   // for a mistake that was caught, but should be known about
})();
