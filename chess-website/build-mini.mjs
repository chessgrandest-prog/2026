// Builds a tiny (~78 KB) HTML launcher (blunderland-mini.html) from public/index.html.
// Uses <base href="https://chess-website.chessgrandest.workers.dev/"> so CSS, JS, and images load
// directly from the deployed site without CORS, and intercepts Web Workers so Stockfish 19 loads
// from jsDelivr CDN (fallback: unpkg) and Patricia, Maia, Leela, Bughouse, and the built-in engine
// run in same-origin Blob Workers.
//
// Run: node build-mini.mjs
// Output: blunderland-mini.html (in the repo root, NOT inside public/)

import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const LIVE = 'https://chess-website.chessgrandest.workers.dev/';
const OUT = join(ROOT, 'blunderland-mini.html');

const HEAD_SHIM = `<base href="${LIVE}">
<script>
/* Blunderland Mini Launcher — loads assets from live site & CDNs */
window.__BL_MINI__ = true;
window.blOops = () => {};
(() => {
  'use strict';
  const LIVE_ORIGIN = '${LIVE.slice(0, -1)}';
  const SF_CDNS = [
    LIVE_ORIGIN + '/',
    'https://unpkg.com/stockfish@19.0.1/bin/'
  ];
  const SF_FILE = 'stockfish-19-lite-single';

  // Prevent SecurityError if scripts call history.replaceState/pushState with <base> on file://.
  for (const fn of ['replaceState', 'pushState']) {
    const orig = history[fn]?.bind(history);
    if (orig) history[fn] = (...a) => { try { return orig(...a); } catch (e) {} };
  }

  // Quietly stub /api/* requests (no CORS/cookie auth on file://).
  const realFetch = window.fetch.bind(window);
  const jsonRes = (obj, status) => new Response(JSON.stringify(obj), {
    status, headers: { 'content-type': 'application/json' }
  });
  window.fetch = function(input, init) {
    const raw = typeof input === 'string' ? input : (input && input.url) || '';
    const isApi = /^\\/api(\\/|$|\\?)/.test(raw) || raw.startsWith(LIVE_ORIGIN + '/api/') || raw === LIVE_ORIGIN + '/api';
    if (isApi) {
      if (/\\/api\\/me(\\?|$)/.test(raw)) return Promise.resolve(jsonRes({ user: null, google: false }, 200));
      if (/\\/api\\/oops(\\?|$)/.test(raw)) return Promise.resolve(jsonRes({ ok: true }, 200));
      return Promise.resolve(jsonRes({ error: 'Accounts and server features are unavailable in the local HTML file.' }, 503));
    }
    return realFetch(input, init);
  };

  // Load Stockfish 19 lite single from jsDelivr CDN (fallback unpkg) via Blob Worker.
  let sfBlobUrl = null;
  async function loadStockfishUrl() {
    if (sfBlobUrl) return sfBlobUrl;
    let last;
    for (const base of SF_CDNS) {
      const jsUrl = base + SF_FILE + '.js', wasmUrl = base + SF_FILE + '.wasm';
      try {
        const res = await realFetch(jsUrl);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        let src = await res.text();
        const needle = 'location.origin+location.pathname.replace(/\\\\.js$/i,".wasm")';
        if (!src.includes(needle)) throw new Error('Unexpected Stockfish bundle format');
        src = src.replace(needle, JSON.stringify(wasmUrl));
        sfBlobUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
        return sfBlobUrl;
      } catch (e) { last = e; }
    }
    throw last || new Error('Stockfish CDN unreachable');
  }

  // Proxy wrapper so callers can attach onmessage/onerror and postMessage before async worker resolves.
  function asyncWorker(promise) {
    let real = null, dead = false;
    const queue = [], listeners = { message: [], error: [] };
    const proxy = {
      onmessage: null,
      onerror: null,
      addEventListener(type, fn) { if (listeners[type]) listeners[type].push(fn); },
      removeEventListener(type, fn) { if (listeners[type]) listeners[type] = listeners[type].filter(f => f !== fn); },
      postMessage(msg, xfer) { if (dead) return; if (real) real.postMessage(msg, xfer); else queue.push([msg, xfer]); },
      terminate() { dead = true; queue.length = 0; if (real) try { real.terminate(); } catch (e) {} }
    };
    const emitError = err => {
      const ev = err instanceof Event ? err : { message: (err && err.message) || String(err) };
      if (proxy.onerror) proxy.onerror(ev);
      for (const fn of listeners.error) fn(ev);
    };
    promise.then(url => {
      if (dead) return;
      try { real = new RealWorker(url); } catch (e) { return emitError(e); }
      real.onmessage = ev => {
        if (proxy.onmessage) proxy.onmessage(ev);
        for (const fn of listeners.message) fn(ev);
      };
      real.onerror = emitError;
      for (const [m, x] of queue) real.postMessage(m, x);
      queue.length = 0;
    }, emitError);
    return proxy;
  }

  // Proxy remote CORS-enabled engine workers (Patricia, Maia, Leela) into same-origin Blob Workers.
  const workerSrcCache = new Map();
  async function loadProxiedWorkerUrl(absUrl) {
    const u = new URL(absUrl), basePath = u.origin + u.pathname;
    if (!workerSrcCache.has(basePath)) {
      workerSrcCache.set(basePath, realFetch(basePath).then(r => {
        if (!r.ok) throw new Error('HTTP ' + r.status + ' loading ' + basePath);
        return r.text();
      }).catch(e => { workerSrcCache.delete(basePath); throw e; }));
    }
    const raw = await workerSrcCache.get(basePath);
    const patched = raw.replace(/\\bself\\.location\\.href\\b/g, JSON.stringify(absUrl));
    const preamble =
      "'use strict';\\n" +
      'const __BL_WURL__=' + JSON.stringify(absUrl) + ';' +
      'const __blIS=self.importScripts.bind(self);' +
      'self.importScripts=(...a)=>__blIS(...a.map(x=>new URL(x,__BL_WURL__).href));' +
      'const __blF=self.fetch.bind(self);' +
      'self.fetch=(x,o)=>{const v=typeof x==="string"?new URL(x,__BL_WURL__).href:x;const c=o&&o.credentials==="same-origin"?Object.assign({},o,{credentials:"omit"}):o;return __blF(v,c);};\\n';
    return URL.createObjectURL(new Blob([preamble + patched], { type: 'text/javascript' }));
  }

  // Intercept cross-origin/relative Worker scripts so they work from file://.
  const RealWorker = window.Worker;
  window.Worker = function(url, opts) {
    const s = String(url || '');
    if (/^(blob|data):/i.test(s)) return new RealWorker(url, opts);
    if (s === 'stockfish-19-lite-single.js' || s.endsWith('/stockfish-19-lite-single.js')) {
      return asyncWorker(loadStockfishUrl());
    }
    if (s === 'js/bug-rules.js' || s.endsWith('/js/bug-rules.js')) {
      const abs = LIVE_ORIGIN + '/js/bug-rules.js';
      return new RealWorker(URL.createObjectURL(new Blob(['importScripts(' + JSON.stringify(abs) + ');'], { type: 'text/javascript' })), opts);
    }
    const abs = new URL(s, LIVE_ORIGIN + '/').href;
    if (abs.startsWith(LIVE_ORIGIN + '/engines/') || abs.startsWith(LIVE_ORIGIN + '/maia/')) {
      return asyncWorker(loadProxiedWorkerUrl(abs));
    }
    return new RealWorker(url, opts);
  };
  window.Worker.prototype = RealWorker.prototype;
})();
</script>`;

let html = readFileSync(join(ROOT, 'public/index.html'), 'utf8');
html = html.replace(/<link\s+rel="manifest"\s+href="\/manifest\.webmanifest">\s*/i, '');
html = html.replace(/<script\s+src="js\/oops\.js"><\/script>/, HEAD_SHIM);
html = html.replace(/<script\s+src="js\/offline\.js"><\/script>\s*/i, '');

writeFileSync(OUT, html, 'utf8');
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Built ${OUT} (${kb} KB)`);
