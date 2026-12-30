// Works without internet. This file sits between the site and the network in the browser of everyone who visited before.
//
// The rule that keeps everybody up to date: THE NETWORK ALWAYS GOES FIRST. A saved copy is only used when the network does not answer,
// so after `npx wrangler deploy` the next visit has the new site, exactly as without this file.
//
// What is saved: SET = one complete copy of the site (index.html and every js and css file it names, also the ones that load late).
// It is made in the background and only replaces the last one when all of it has arrived, so old and new files never get mixed.
// USED = big or optional files (engines, piece sets, openings), kept when somebody uses them.
// FPS Chess is not saved: it needs the internet.
//
// To switch all of this off for everybody, replace this whole file with the next two lines and deploy:
//   self.addEventListener('install', () => self.skipWaiting());
//   self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.map(n => caches.delete(n)))).then(() => self.registration.unregister())));
'use strict';
const SET = 'blunderland-set-', USED = 'blunderland-used', NOTES = 'blunderland-notes', EVERY = 3600e3, PATIENCE = 6000;
const ALSO = ['manifest.webmanifest', 'img/icon-192.png', 'openings/library.json', 'openings/plans.json', 'stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'];
const KEEP = /^\/(pieces|img|openings|puzzles|engines|maia)\/|^\/stockfish-/;   // saved when used
const isHome = p => p === '/' || p === '/index.html', isFps = p => /^\/fps(\.html|\/|$)/.test(p);

const note = async (k, v) => {
  const c = await caches.open(NOTES), url = '/__note/' + k;
  if (v === undefined) { const r = await c.match(url); return r ? r.json() : null; }
  return v === null ? c.delete(url) : c.put(url, new Response(JSON.stringify(v)));
};
const saved = async (path, name) => { const s = name || (await note('set'))?.name; return s ? (await caches.open(s)).match(path) : undefined; };

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  try { await self.registration.navigationPreload?.enable(); } catch (x) {}
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url);
  if (r.mode === 'navigate') return e.respondWith(visit(e, url));
  if (r.method !== 'GET' || url.origin !== location.origin || /^\/(api\/|sw\.js)/.test(url.pathname) || isFps(url.pathname) || r.headers.has('range')) return;
  e.respondWith(file(e, r, url));
});

// opening a page
async function visit(e, url) {
  const live = (async () => (await e.preloadResponse) || fetch(e.request))();
  if (!isHome(url.pathname)) return live.catch(() => offlinePage(isFps(url.pathname)));
  const set = await note('set').catch(() => null);
  if (!set) return live.catch(() => offlinePage());
  let t; const late = new Promise(ok => { t = setTimeout(ok, PATIENCE); });   // a phone with one bar of signal can take forever to give up
  const r = await Promise.race([live.catch(() => null), late]); clearTimeout(t);
  if (r && r.status < 500) return r;
  const copy = await saved('/', set.name);
  if (!copy) return live.catch(() => offlinePage());
  live.catch(() => {});
  if (e.resultingClientId) await note('page-' + e.resultingClientId, set.name).catch(() => {});   // the rest of this page comes from the same copy
  return copy;
}
const from = new Map();   // page -> the saved copy it was opened from, or ''
async function setOf(id) {
  if (!id) return '';
  if (!from.has(id)) from.set(id, (await note('page-' + id).catch(() => null)) || '');
  return from.get(id);
}

// every other file
async function file(e, r, url) {
  const mine = await setOf(e.clientId);
  if (mine) { const c = await saved(url.pathname, mine); if (c) return c; }
  try {
    const res = await fetch(r);
    if (res.status === 200 && KEEP.test(url.pathname)) e.waitUntil(keep(url.pathname, res.clone()).catch(() => {}));
    return res;
  } catch (x) {
    const c = await saved(url.pathname).catch(() => null) || await (await caches.open(USED)).match(url.pathname);
    if (c) return c;
    throw x;
  }
}
async function keep(path, res) {
  const c = await caches.open(USED), old = await c.match(path), tag = res.headers.get('etag');
  if (old && tag && old.headers.get('etag') === tag) return res.body?.cancel();
  await c.put(path, res);
}

// ----- making the saved copy -----
const looksRight = (path, r) => {   // school and hotel networks like to answer with a page of their own
  const t = r.headers.get('content-type') || '';
  return r.status === 200 && !r.redirected && (/\.js$/.test(path) ? /javascript/.test(t) : /\.css$/.test(path) ? /css/.test(t) : path === '/' || !/html/.test(t));
};
const names = text => text.match(/\b(?:js|css)\/[\w./-]+\.(?:js|css)\b/g) || [];
let busy = null;
async function save() {
  const was = await note('set');
  if (was && Date.now() - was.at < EVERY && Date.now() >= was.at) return;
  const name = SET + Date.now(), got = async path => {
    const r = await fetch(path, { cache: 'no-cache' });
    if (!looksRight(path, r)) throw new Error('Not saved: ' + path);
    return r;
  };
  try {
    const c = await caches.open(name), home = await got('/'), html = await home.clone().text(), lazy = await got('/js/lazy.js'), tag = home.headers.get('etag');
    if (!/js\/lazy\.js/.test(html)) throw new Error('Not our page');
    const list = [...new Set([...names(html), ...names(await lazy.clone().text()), ...ALSO])].map(p => '/' + p).filter(p => p !== '/js/lazy.js');
    await c.put('/', home); await c.put('/js/lazy.js', lazy);
    const one = async () => { for (let p; (p = list.pop());) await c.put(p, await got(p)); };
    await Promise.all([one(), one(), one(), one(), one(), one()]);
    if ((await got('/')).headers.get('etag') !== tag) throw new Error('A new version came out meanwhile');
    await note('set', { name, at: Date.now() });
  } catch (x) { await caches.delete(name); throw x; }
  // tidy up: older copies, except the ones that an open page still uses
  const open = new Set((await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })).map(w => w.id)), inUse = new Set([name]), n = await caches.open(NOTES);
  for (const k of await n.keys()) {
    const id = /\/__note\/page-(.+)$/.exec(k.url)?.[1]; if (!id) continue;
    if (open.has(id)) inUse.add(await note('page-' + id)); else { await n.delete(k); from.delete(id); }
  }
  for (const k of await caches.keys()) if (k.startsWith(SET) && !inUse.has(k)) await caches.delete(k);
}
self.addEventListener('message', e => {   // from js/offline.js, once the page is ready
  if (e.data?.do !== 'save') return;
  e.waitUntil((async () => {
    try { await (busy ||= save().finally(() => { busy = null; })); } catch (x) {}
    const c = await caches.open(USED);   // what the page used before this file was there to see it
    for (const p of (e.data.used || []).slice(0, 60)) if (typeof p === 'string' && KEEP.test(p) && !(await c.match(p))) try { const r = await fetch(p); if (looksRight(p, r)) await c.put(p, r); } catch (x) {}
  })());
});

const offlinePage = fps => new Response(`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>No internet · Blunderland</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;text-align:center;gap:10px;padding:24px;box-sizing:border-box;background:#0b1424;color:#eef5ff;font:1.05rem/1.5 system-ui,sans-serif}b{font-size:4rem;color:#ff6b6b;line-height:1}h1{margin:0;font-size:1.7rem}p{margin:0 0 12px;max-width:380px;color:#a9bbd6}a{padding:12px 18px;border-radius:8px;background:#ff6b6b;color:#1a0709;text-decoration:none;font-weight:600}</style>
<b>??</b><h1>You are offline</h1><p>${fps ? 'Blunderground needs the internet. The bots, puzzles and drills do not, and they are just as happy to see you lose.' : 'This page needs the internet. Try again when you are connected.'}</p><a href="/">Back to Blunderland</a></html>`,
  { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
