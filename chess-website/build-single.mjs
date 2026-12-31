// Builds a single standalone HTML file (blunderland-standalone.html) from public/.
// - Inlines all CSS/JS (including lazy packs) in the exact order of public/index.html
// - Loads heavy/external runtime dependencies via CDN:
//     * Stockfish 19 lite single (JS + WASM) from jsDelivr (fallback: unpkg)
//     * PeerJS 1.5.4 from jsDelivr (fallback: unpkg)
//     * Extra Lichess piece sets from jsDelivr (built-in sets are already inlined)
//     * Main Lichess puzzle CSV & opening names from GitHub raw (already in source)
//     * Google Fonts (already in source)
// - Inlines the built-in JS engine worker, Bughouse bot worker, and puzzle data
//   (positions.json + gzipped opening puzzle packs decoded lazily in the browser).
// - Gracefully stubs /api/* calls and disables the service worker for file:// use.
//
// Run: node build-single.mjs
// Output: blunderland-standalone.html (in the repo root, NOT inside public/)

import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUB = join(ROOT, 'public');
const OUT = join(ROOT, 'blunderland-standalone.html');
const LIVE_ORIGIN = 'https://chess-website.chessgrandest.workers.dev';
const WITH_OPENINGS = !process.argv.includes('--no-openings');

const read = rel => readFileSync(join(PUB, rel), 'utf8');
const safeJS = code => code.replace(/<\/(script)/gi, '<\\/$1');
const safeCSS = code => code.replace(/<\/(style)/gi, '<\\/$1');

// Replace an exact substring and fail loudly if the source changed.
function replaceOnce(code, target, replacement, label) {
  const norm = s => s.replace(/\r\n/g, '\n');
  const nCode = norm(code), nTarget = norm(target);
  const idx = nCode.indexOf(nTarget);
  if (idx === -1) throw new Error(`Patch target not found in ${label}: ${nTarget.slice(0, 80)}`);
  if (nCode.indexOf(nTarget, idx + 1) !== -1) throw new Error(`Patch target appeared multiple times in ${label}`);
  return nCode.slice(0, idx) + replacement + nCode.slice(idx + nTarget.length);
}

// Parse PACKS from public/js/lazy.js so we stay in sync automatically.
function parseLazyPacks() {
  const src = read('js/lazy.js');
  const packs = {};
  for (const m of src.matchAll(/^ {4}(\w+): \{ ([^}]+) \}/gm)) {
    const name = m[1], body = m[2];
    const css = [...(body.match(/css: \[([^\]]*)\]/)?.[1] || '').matchAll(/'([^']+)'/g)].map(x => x[1]);
    const js = [...(body.match(/js: \[([^\]]*)\]/)?.[1] || '').matchAll(/'([^']+)'/g)].map(x => x[1]);
    packs[name] = { css, js };
  }
  return packs;
}

const PACKS = parseLazyPacks();
const CDN_PACKS = new Set(['peer']);

// Build gzipped opening puzzle bundle if enabled.
let openingsGzB64 = null;
if (WITH_OPENINGS && existsSync(join(PUB, 'puzzles/openings'))) {
  const dir = join(PUB, 'puzzles/openings');
  const bundle = {};
  for (const f of readdirSync(dir)) {
    if (f.endsWith('.json') || f.endsWith('.txt')) bundle[f] = readFileSync(join(dir, f), 'utf8');
  }
  openingsGzB64 = gzipSync(JSON.stringify(bundle), { level: 9 }).toString('base64');
}

const positionsJson = existsSync(join(PUB, 'puzzles/positions.json'))
  ? readFileSync(join(PUB, 'puzzles/positions.json'), 'utf8')
  : null;
const openingLibJson = existsSync(join(PUB, 'openings/library.json'))
  ? readFileSync(join(PUB, 'openings/library.json'), 'utf8')
  : null;
const openingPlansJson = existsSync(join(PUB, 'openings/plans.json'))
  ? readFileSync(join(PUB, 'openings/plans.json'), 'utf8')
  : null;

// Standalone head shim: no /api/* errors, no error reporting beacon, plus embedded puzzle data.
function makeHeadShim() {
  const lines = [
    `/* Blunderland Standalone Mode */`,
    `window.__BL_STANDALONE__ = true;`,
    `window.blOops = () => {};`,
    `(() => {`,
    `  'use strict';`,
    `  const realFetch = window.fetch.bind(window);`,
    `  const jsonRes = (obj, status) => new Response(JSON.stringify(obj), {`,
    `    status, headers: { 'content-type': 'application/json' }`,
    `  });`,
    `  window.fetch = function(input, init) {`,
    `    const raw = typeof input === 'string' ? input : (input && input.url) || '';`,
    `    if (/^\\/api(\\/|$|\\?)/.test(raw)) {`,
    `      if (/^\\/api\\/me(\\?|$)/.test(raw)) return Promise.resolve(jsonRes({ user: null, google: false }, 200));`,
    `      if (/^\\/api\\/oops(\\?|$)/.test(raw)) return Promise.resolve(jsonRes({ ok: true }, 200));`,
    `      return Promise.resolve(jsonRes({ error: 'Accounts and server features are unavailable in the standalone HTML file.' }, 503));`,
    `    }`,
    `    return realFetch(input, init);`,
    `  };`,
    `})();`,
  ];
  if (positionsJson) {
    lines.push(`window.__BL_POSITIONS__ = ${positionsJson};`);
  }
  if (openingLibJson) {
    lines.push(`window.__BL_OPENING_LIB__ = ${openingLibJson};`);
  }
  if (openingPlansJson) {
    lines.push(`window.__BL_OPENING_PLANS__ = ${openingPlansJson};`);
  }
  if (openingsGzB64) {
    lines.push(
      `window.__BL_OPENINGS_GZ__ = ${JSON.stringify(openingsGzB64)};`,
      `window.__blOpeningsReady__ = null;`,
      `window.__blGetOpeningFile__ = function(file) {`,
      `  if (!window.__blOpeningsReady__) {`,
      `    window.__blOpeningsReady__ = (async () => {`,
      `      const bin = atob(window.__BL_OPENINGS_GZ__);`,
      `      const bytes = new Uint8Array(bin.length);`,
      `      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);`,
      `      const ds = new DecompressionStream('gzip');`,
      `      const stream = new Blob([bytes]).stream().pipeThrough(ds);`,
      `      const data = JSON.parse(await new Response(stream).text());`,
      `      delete window.__BL_OPENINGS_GZ__;`,
      `      return data;`,
      `    })();`,
      `  }`,
      `  return window.__blOpeningsReady__.then(d => d[file]);`,
      `};`
    );
  }
  return safeJS(lines.join('\n'));
}

// Standalone blLazy: all local packs are already inlined; `peer` loads PeerJS from CDN.
function makeLazyShim() {
  const inlined = Object.keys(PACKS).filter(k => !CDN_PACKS.has(k));
  return safeJS(`/* standalone blLazy (all local packs inlined; PeerJS loaded from CDN) */
(() => {
  'use strict';
  const PEER_CDNS = [
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'
  ];
  const state = {};
  for (const k of ${JSON.stringify(inlined)}) state[k] = 'here';
  const going = {}, missing = new Set();
  const loadScript = src => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src; s.crossOrigin = 'anonymous'; s.async = false;
    s.onload = () => ok();
    s.onerror = () => { s.remove(); no(new Error('Could not load ' + src)); };
    document.body.append(s);
  });
  async function loadPeer() {
    let last;
    for (const url of PEER_CDNS) {
      try { await loadScript(url); return; } catch (e) { last = e; }
    }
    throw last || new Error('Could not load PeerJS from CDN');
  }
  function need(name) {
    if (state[name] === 'here') return Promise.resolve();
    if (going[name]) return going[name];
    const p = name === 'peer' ? loadPeer() : Promise.resolve();
    return going[name] = p.then(() => {
      state[name] = 'here';
      document.dispatchEvent(new CustomEvent('bl:pack', { detail: name }));
    }).finally(() => { delete going[name]; });
  }
  function wait(name, again) {
    if (state[name] === 'here' || missing.has(name)) return false;
    need(name).then(again, () => { missing.add(name); try { again(); } finally { missing.delete(name); } });
    return true;
  }
  window.blLazy = {
    PACKS: ${JSON.stringify(PACKS)},
    need, wait,
    has: name => state[name] === 'here',
    css() {},
    here() {}
  };
  const soon = f => window.requestIdleCallback ? requestIdleCallback(f, { timeout: 2500 }) : setTimeout(f, 600);
  addEventListener('load', () => soon(() => { need('peer').catch(() => {}); }));
})();`);
}

// Per-file patches for standalone mode.
function transformJS(rel, code) {
  if (rel === 'js/core/analysis.js') {
    // 1. Inline engine.js directly into WORKER_SRC so built-in engine works with zero external files.
    const engineSrc = read('js/core/engine.js');
    const workerSrc = engineSrc + '\nself.onmessage=function(e){var d=e.data;if(d.cmd!=="go")return;var a=makeAnalysis(d.fen,d.opts),i;while((i=a.step())){i.id=d.id;self.postMessage(i);}self.postMessage({id:d.id,done:true});};';
    code = replaceOnce(
      code,
      `const WORKER_SRC = 'importScripts(' + JSON.stringify(new URL('js/core/engine.js', document.baseURI).href) + ');\\nself.onmessage=function(e){var d=e.data;if(d.cmd!=="go")return;var a=makeAnalysis(d.fen,d.opts),i;while((i=a.step())){i.id=d.id;self.postMessage(i);}self.postMessage({id:d.id,done:true});};';`,
      `const WORKER_SRC = ${JSON.stringify(workerSrc)};`,
      rel
    );

    // 2. Load Stockfish 19 lite single from jsDelivr CDN (fallback: unpkg) via Blob worker,
    //    rewriting its default .wasm URL to the absolute CDN .wasm URL.
    code = replaceOnce(
      code,
      `// ----- Stockfish (optional). It runs from two files that sit next to this page. If they are missing, the built-in engine is used. -----
const SF_URL = 'stockfish-19-lite-single.js';   // the matching .wasm file must be in the same folder
const SF = {
  state:'idle', w:null, readyP:null, outstanding:0, cur:null, mpv:1, elo:null, wd:0,
  ok(){ return this.state === 'ready'; },
  init(){
    if (this.readyP) return this.readyP;
    this.state = 'loading';
    this.readyP = new Promise(resolve => {
      let w, timer = 0, booted = false;
      const fail = why => {
        clearTimeout(timer); console.warn('Stockfish not available:', why);
        if (this.w === w) this.w = null;
        try { if (w) w.terminate(); } catch (e) {}
        this.state = 'failed'; this.outstanding = 0;
        const c = this.cur; this.cur = null;
        if (c && c.onFail) c.onFail();
        resolve(false);
      };
      try { w = new Worker(SF_URL); } catch (e){ return fail(e); }
      this.w = w; this.mpv = 1; this.elo = null; this.outstanding = 0;
      w.onerror = e => fail((e && e.message) || 'worker error');
      w.onmessage = e => {
        const line = typeof e.data === 'string' ? e.data : '';
        if (!booted){
          if (line === 'uciok'){ w.postMessage('setoption name Hash value 32'); w.postMessage('isready'); }
          else if (line === 'readyok'){ booted = true; clearTimeout(timer); this.state = 'ready'; resolve(true); }
        } else this.line(line);
      };
      w.postMessage('uci');
      timer = setTimeout(() => fail('timed out'), 45000);
    });
    return this.readyP;
  },`,
      `// ----- Stockfish 19 lite single loaded from CDN (jsDelivr, fallback unpkg). Falls back to built-in JS engine offline. -----
const SF_CDNS = [
  'https://unpkg.com/stockfish@19.0.1/bin/',
  '${LIVE_ORIGIN}/'
];
const SF_FILE = 'stockfish-19-lite-single';
let SF_BLOB_URL = null;
async function sfLoadWorkerUrl(){
  if (SF_BLOB_URL) return SF_BLOB_URL;
  let lastErr;
  for (const base of SF_CDNS){
    const jsUrl = base + SF_FILE + '.js', wasmUrl = base + SF_FILE + '.wasm';
    try {
      const res = await fetch(jsUrl);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      let src = await res.text();
      const needle = 'location.origin+location.pathname.replace(/\\\\.js$/i,".wasm")';
      if (!src.includes(needle)) throw new Error('Unexpected Stockfish bundle format');
      src = src.replace(needle, JSON.stringify(wasmUrl));
      SF_BLOB_URL = URL.createObjectURL(new Blob([src], {type:'text/javascript'}));
      return SF_BLOB_URL;
    } catch (e){ lastErr = e; }
  }
  throw lastErr || new Error('Stockfish CDN unreachable');
}
const SF = {
  state:'idle', w:null, readyP:null, outstanding:0, cur:null, mpv:1, elo:null, wd:0,
  ok(){ return this.state === 'ready'; },
  init(){
    if (this.readyP) return this.readyP;
    this.state = 'loading';
    this.readyP = new Promise(resolve => {
      let w, timer = 0, booted = false, done = false;
      const fail = why => {
        if (done) return;
        done = true;
        clearTimeout(timer); console.warn('Stockfish not available:', why);
        if (this.w === w) this.w = null;
        try { if (w) w.terminate(); } catch (e) {}
        this.state = 'failed'; this.outstanding = 0;
        const c = this.cur; this.cur = null;
        if (c && c.onFail) c.onFail();
        resolve(false);
      };
      timer = setTimeout(() => fail('timed out'), 45000);
      sfLoadWorkerUrl().then(url => {
        if (done) return;
        try { w = new Worker(url); } catch (e){ return fail(e); }
        this.w = w; this.mpv = 1; this.elo = null; this.outstanding = 0;
        w.onerror = e => fail((e && e.message) || 'worker error');
        w.onmessage = e => {
          const line = typeof e.data === 'string' ? e.data : '';
          if (!booted){
            if (line === 'uciok'){ w.postMessage('setoption name Hash value 32'); w.postMessage('isready'); }
            else if (line === 'readyok'){ booted = true; done = true; clearTimeout(timer); this.state = 'ready'; resolve(true); }
          } else this.line(line);
        };
        w.postMessage('uci');
      }, fail);
    });
    return this.readyP;
  },`,
      rel
    );
  }

  if (rel === 'js/core/settings.js') {
    // Load all extra Lichess piece sets straight from jsDelivr CDN (no local pieces/ folder).
    code = replaceOnce(
      code,
      `const PIECE_LOCAL = ['staunty', 'cardinal', 'maestro', 'fresca', 'gioco', 'tatiana', 'pirouetti'];`,
      `const PIECE_LOCAL = [];`,
      rel
    );
    code = replaceOnce(
      code,
      `bases = r.custom ? [here] : PIECE_LOCAL.includes(r.id) ? [here, cdn] : [cdn, here];`,
      `bases = r.custom ? [] : [cdn];`,
      rel
    );
    code = replaceOnce(
      code,
      `  try {
    const res = await fetch('pieces/index.json', {cache:'no-cache'});
    if (res.ok){ const j = await res.json(); manifest = Array.isArray(j && j.sets) ? j.sets : []; }
    else if (res.status === 404) manifest = [];
  } catch (e) {}`,
      `  manifest = [];`,
      rel
    );
  }

  if (rel === 'js/bughouse.js') {
    // Inline bug-rules.js into a Blob worker so the Bughouse bot runs cleanly standalone.
    const bugRulesSrc = read('js/bug-rules.js');
    code = replaceOnce(
      code,
      `brain = new Worker('js/bug-rules.js');`,
      `brain = new Worker(URL.createObjectURL(new Blob([${JSON.stringify(bugRulesSrc)}], {type:'text/javascript'})));`,
      rel
    );
  }

  if (rel === 'js/modes.js' && positionsJson) {
    code = replaceOnce(
      code,
      `const positions = () => asked || (asked = fetch('puzzles/positions.json').then(x => { if (!x.ok) throw new Error(x.status); return x.json(); }).catch(e => { asked = null; throw e; }));`,
      `const positions = () => asked || (asked = window.__BL_POSITIONS__ ? Promise.resolve(window.__BL_POSITIONS__) : fetch('puzzles/positions.json').then(x => { if (!x.ok) throw new Error(x.status); return x.json(); }).catch(e => { asked = null; throw e; }));`,
      rel
    );
  }

  if (rel === 'js/puzzle-log.js' && openingsGzB64) {
    code = replaceOnce(
      code,
      `if (!openFiles.has(file)) openFiles.set(file, fetch('puzzles/openings/' + file).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return read(r); }).catch(e => { openFiles.delete(file); throw e; }));`,
      `if (!openFiles.has(file)) openFiles.set(file, window.__blGetOpeningFile__(file).then(t => { if (t == null) throw new Error('Missing ' + file); return read(new Response(t)); }).catch(e => { openFiles.delete(file); throw e; }));`,
      rel
    );
  }

  if (rel === 'js/engines.js') {
    // Leela & Patricia require large local WASM/ONNX bundles not available on npm CDN.
    code = replaceOnce(code, `const LEELA_ON = true;`, `const LEELA_ON = false;`, rel);
    code = replaceOnce(
      code,
      `  const ABOUT = {
    leela:['Leela learned chess by playing herself. This is her real network with a small search, so she is not at full power in a browser. First use downloads about 40 MB.', 'engines/leela/NOTICE.txt'],
    patricia:['Patricia will happily sacrifice her pieces to get at your king. First use downloads about 5 MB.', 'engines/patricia/NOTICE.txt']
  };`,
      `  const ABOUT = {
    leela:['Leela is not included in the standalone HTML file.', ''],
    patricia:['Patricia is not included in the standalone HTML file (falls back to Stockfish / built-in engine).', '']
  };`,
      rel
    );
    code = replaceOnce(
      code,
      `      const mine = w = new Worker(o.url());`,
      `      tell(o.id, o.name + ' is not included in the standalone HTML file.'); return fail('not bundled in standalone');
      const mine = w = new Worker(o.url());`,
      rel
    );
  }

  if (rel === 'js/copycat.js') {
    // Maia requires ~51 MB of local ONNX/WASM files; fall back cleanly to Stockfish.
    code = replaceOnce(
      code,
      `try { n.worker = new Worker('maia/maia3-worker.js?model=' + size); } catch (x) { return fail(); }`,
      `return fail();`,
      rel
    );
  }

  if (rel === 'js/offline.js') {
    // Service worker registration fails on file://; keep only the online/offline banner.
    code = replaceOnce(
      code,
      `  if (!('serviceWorker' in navigator) || !window.caches) return;`,
      `  return;`,
      rel
    );
  }

  if (rel === 'js/core/train-openings.js' && openingLibJson) {
    code = replaceOnce(
      code,
      `      const res = await fetch('openings/library.json', {cache:'no-cache'}); if (!res.ok) throw new Error('HTTP ' + res.status);
      OPN_DATA = (await res.json()).flatMap(`,
      `      const data = window.__BL_OPENING_LIB__ || await (async () => { const res = await fetch('openings/library.json', {cache:'no-cache'}); if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })();
      OPN_DATA = data.flatMap(`,
      rel
    );
  }

  if (rel === 'js/what-now.js' && openingPlansJson) {
    code = replaceOnce(
      code,
      `      const [r] = await Promise.all([fetch('openings/plans.json', { cache: 'no-cache' }), OPN_DATA || trOpnLoad()]);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      DATA = await r.json();`,
      `      const [data] = await Promise.all([window.__BL_OPENING_PLANS__ ? Promise.resolve(window.__BL_OPENING_PLANS__) : fetch('openings/plans.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }), OPN_DATA || trOpnLoad()]);
      DATA = data;`,
      rel
    );
  }

  if (rel === 'js/core/home.js' || rel === 'js/menu-bar.js' || rel === 'js/play-page.js' || rel === 'js/core/account.js') {
    code = code.replace(/location\.href\s*=\s*'fps\.html/g, `location.href = '${LIVE_ORIGIN}/fps.html`);
  }

  return code;
}

function inlineCSS(rel) {
  return `<style>/* ${rel} */\n${safeCSS(read(rel))}\n</style>`;
}

function inlineJS(rel) {
  const transformed = transformJS(rel, read(rel));
  return `<script>/* ${rel} */\n${safeJS(transformed)}\n</script>`;
}

// Assemble the single HTML document from public/index.html.
let html = read('index.html');

// Remove web manifest link (not valid from file://).
html = html.replace(/<link\s+rel="manifest"\s+href="\/manifest\.webmanifest">\s*/i, '');

// Replace oops.js with standalone shims + embedded data.
html = html.replace(
  /<script\s+src="js\/oops\.js"><\/script>/,
  () => `<script>\n${makeHeadShim()}\n</script>`
);

// Replace lazy.js with standalone loader.
html = html.replace(
  /<script\s+src="js\/lazy\.js"><\/script>/,
  () => `<script>\n${makeLazyShim()}\n</script>`
);

// Inline every <link rel="stylesheet" href="css/..."> tag.
let cssCount = 0;
html = html.replace(/<link\s+rel="stylesheet"\s+href="([^"]+)">/g, (full, href) => {
  if (/^https?:|^data:/.test(href)) return full;
  cssCount++;
  return inlineCSS(href);
});

// Inline every <script src="js/..."></script> tag.
let jsCount = 0;
html = html.replace(/<script\s+src="([^"]+)"><\/script>/g, (full, src) => {
  if (/^https?:|^data:/.test(src)) return full;
  jsCount++;
  return inlineJS(src);
});

// Replace <script>blLazy.css('name')</script> with inlined pack CSS.
html = html.replace(/<script>blLazy\.css\('(\w+)'\)<\/script>/g, (_, name) => {
  if (CDN_PACKS.has(name) || !PACKS[name]) return '';
  return PACKS[name].css.map(f => { cssCount++; return inlineCSS(f); }).join('\n');
});

// Replace <script>blLazy.here('name')</script> with inlined pack JS.
html = html.replace(/<script>blLazy\.here\('(\w+)'\)<\/script>/g, (_, name) => {
  if (CDN_PACKS.has(name) || !PACKS[name]) return '';
  return PACKS[name].js.map(f => { jsCount++; return inlineJS(f); }).join('\n');
});

// Verify no relative script/stylesheet references slipped through.
const leftover = [...html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="(?!https?:|data:|#)([^"]+)"/gi)].map(m => m[1]);
if (leftover.length) {
  throw new Error('Unexpected leftover relative resource tags: ' + leftover.join(', '));
}

writeFileSync(OUT, html, 'utf8');
const mb = (Buffer.byteLength(html, 'utf8') / (1024 * 1024)).toFixed(2);
console.log(`Built ${OUT}`);
console.log(`  Size: ${mb} MB (${cssCount} CSS files, ${jsCount} JS files inlined)`);
console.log(`  Embedded positions.json: ${positionsJson ? 'yes' : 'no'}`);
console.log(`  Embedded openings/library.json & plans.json: ${openingLibJson && openingPlansJson ? 'yes' : 'no'}`);
console.log(`  Embedded opening puzzles (gzip+b64): ${openingsGzB64 ? 'yes' : 'no'}`);
console.log(`  CDN deps: Stockfish 19 lite single, PeerJS 1.5.4, Lichess piece sets, puzzle CSV, opening names, Google Fonts`);
