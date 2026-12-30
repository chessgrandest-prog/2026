import { $, cfg, net, mode, NO_MOUSE, A, V3, setCfg, enterMode, leaveMode, openPaint, closePaint, lsRead, lsWrite, keyName, pickTheme, showOnly } from './game.js';
import { FINISHERS, finisherOf, anyFinisher, playFinisher } from './finishers.js';
import { ownRig } from './rigs.js'; import { wake } from './gunroom.js';
import { tally, askTally } from './record.js';
import { logo, fit, mine, MINE, hiddenNames, unhide } from './sprays.js';
/* The Locker: guns and paint (gunroom.js has that tab), the finisher you do to people, and your spray.
   The little pictures of the finishers are fps/finishers/<id>.webp, 320 by 180, taken with playFinisher and seekFinisher. */
const TABS = ['guns', 'fin', 'spr']; let tab = 'guns', watched = '', busy = 0;
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };
export const owned = f => !f.lock || (tally()[f.lock.by] || 0) >= f.lock.n;   // see tally() in record.js

/* ---------- finishers ---------- */
function drawFin(){
  const box = $('finL'), t = tally(), on = finisherOf(cfg.fini) && owned(finisherOf(cfg.fini)) ? cfg.fini : 'any', at = document.activeElement && document.activeElement.dataset.f; box.textContent = '';
  $('finP').textContent = 'What happens to them when you win a match. Everybody in it gets to watch. ' + (NO_MOUSE ? '' : 'Bots have all of them, and no manners.');
  const card = (id, name, text, f) => {
    const d = el('div', null, 'finC'), b = el('button'), open = !f || owned(f), im = el(f ? 'img' : 'span', f ? null : '?', 'pic'); d.classList.toggle('shut', !open); b.type = 'button'; b.dataset.f = id; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', id === on); b.disabled = !open; if (f){ im.src = 'fps/finishers/' + id + '.webp'; im.alt = ''; im.width = 320; im.height = 180; im.loading = 'lazy'; }
    b.append(im, el('b', name), el('small', open ? text : f.lock.text + ' (' + Math.min(f.lock.n, t[f.lock.by] || 0) + ' of ' + f.lock.n + ')')); if (!open){ const k = el('i', 'Locked'); k.title = 'Achievement: ' + f.lock.is; b.append(k); }
    b.onclick = () => { setCfg({fini:id}); drawFin(); }; d.append(b); if (f && !net && !NO_MOUSE){ const w = el('button', 'Watch', 'see'); w.type = 'button'; w.dataset.f = 'w' + id; w.setAttribute('aria-label', 'Watch ' + name); w.onclick = () => watch(id); d.append(w); } box.append(d);
  };
  card('any', 'Surprise me', 'A different one every time, from those you have.'); for (const f of FINISHERS) card(f.id, f.name, f.text, f);
  const back = at && box.querySelector('[data-f="' + at + '"]'); if (back) back.focus({preventScroll:true});
}
const stage = {leaveText:'Back to the Locker', rivals:() => [], strike:() => 0, update(){}, key(){}, press:() => false, live:() => false, title:() => '', pauseText:() => '', leave(){ home(); }};
function home(){ if (mode === 'board') return; const id = watched, y = $('paint').dataset.y; leaveMode(); openPaint('fin'); $('paint').firstElementChild.scrollTop = $('paint').scrollTop = +y || 0; const b = $('finL').querySelector('[data-f="w' + id + '"]'); if (b) b.focus({preventScroll:true}); }
function watch(id){   // a small show in an arena of its own. The game of chess waits
  if (mode !== 'board' || net) return; watched = id; const y = $('paint').scrollTop || $('paint').firstElementChild.scrollTop; closePaint(); $('paint').dataset.y = y;
  enterMode(stage, {seed:Math.floor(Math.random() * 1e9), theme:pickTheme()}); showOnly(); const lose = 'krbn'[Math.floor(Math.random() * 4)];
  playFinisher({id, win:{ch:'Q', g:0, paint:ownRig()}, lose:{ch:lose, g:0, paint:'factory'}, at:V3(), line:finisherOf(id).text, after:() => setTimeout(home)});   // later: the Esc that ends the show must not close the Locker as well
}

/* ---------- sprays ---------- */
let art = null;   // js/drawn-pieces.js of the main site, which knows all the stickers. Loaded when somebody opens this tab
export const stickers = () => art || (art = new Promise((ok, no) => {
  window.lsGet = window.lsGet || lsRead; window.lsSet = window.lsSet || ((k, v) => { lsWrite(k, v); return true; }); window.S = window.S || {pieces:''}; window.pieceURL = window.pieceURL || (() => ''); window.PIECE_SETS = window.PIECE_SETS || {};
  if (window.blDrawn) return ok(window.blDrawn); const s = el('script'); s.src = 'js/drawn-pieces.js'; s.onload = () => window.blDrawn ? ok(window.blDrawn) : no(); s.onerror = no; document.head.append(s);
}).catch(() => { art = null; return null; }));
export const paintOf = (d, name, n) => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = n; x.setTransform(n / 1000, 0, 0, n / 1000, 0, 0); d.sticker(x, name, 500, 500, 960); return c; };
function choose(k, src, w, h){ const u = src && fit(src, w || src.width, h || src.height); if (src && !u) return tell('That picture is too detailed for a spray. Try a simpler one.'); lsWrite(MINE, src ? {k, u} : null); tell(''); marks(); }
const tell = t => { $('sprE').textContent = t; };
function marks(){ const o = mine(), k = o ? o.k : 'logo', im = $('sprMe'); im.src = o ? o.u : logo().toDataURL(); im.alt = 'Your spray'; for (const b of $('sprL').querySelectorAll('button')){ const on = b.dataset.k === k; b.setAttribute('aria-checked', on); } $('sprUp').textContent = k === 'up' ? 'Another picture' : 'Use a picture'; }
async function drawSpr(){
  const n = ++busy; $('sprP').textContent = keyName(cfg.keys.spray) + ' puts it on the nearest wall or floor, in every kind of match. Up to three at a time.'; tell(''); marks(); people(); const box = $('sprL'); if (box.children.length < 2){ box.textContent = ''; box.append(tile('logo', 'The ?? logo', logo(96), () => choose('logo', null))); marks(); }
  const d = await stickers(); if (n !== busy || !d) return; const own = d.stickers.all(); await d.ready(own.map(s => ['s', d.stickers.title(s)])); if (n !== busy) return; box.textContent = '';
  box.append(tile('logo', 'The ?? logo', logo(96), () => choose('logo', null)));
  for (const s of own){ const t = d.stickers.title(s); try { box.append(tile(t, s.name, paintOf(d, t, 96), () => choose(t, paintOf(d, t, 384)))); } catch (e){} }
  for (const k in d.STICKERS) if (k !== 'logo') box.append(tile(k, d.STICKERS[k][0], paintOf(d, k, 96), () => choose(k, paintOf(d, k, 384)))); marks();
}
function tile(k, name, c, f){ const b = el('button'); b.type = 'button'; b.dataset.k = k; b.title = name; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', name); b.append(c); b.onclick = f; return b; }
async function upload(file){
  if (!file) return; if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 2e7) return tell('That has to be a picture: PNG, JPG, WebP or GIF, up to 20 MB.');
  try { const im = await createImageBitmap(file); choose('up', im, im.width, im.height); im.close(); } catch (e){ tell('Your browser can\u2019t open that picture.'); }
}
function people(){   // whose sprays you don't want to see
  const l = hiddenNames(), p = $('sprNo'); p.textContent = ''; p.hidden = !l.length; if (!l.length) return; p.append('Hidden people: '); for (const n of l){ const b = el('button', 'Show ' + n); b.type = 'button'; b.onclick = () => { unhide(n); people(); $('tabspr').focus(); }; p.append(b); }
}

/* ---------- the page ---------- */
export function openTab(t = tab, focus){
  tab = TABS.includes(t) ? t : 'guns'; for (const k of TABS){ const b = $('tab' + k), on = k === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $('pg' + k).hidden = !on; if (on && focus) b.focus(); }
  if (tab === 'fin'){ drawFin(); askTally().then(() => { if (tab === 'fin' && !$('paint').hidden) drawFin(); }); } if (tab === 'spr') drawSpr(); if (tab === 'guns') wake(); $('paint').firstElementChild.classList.toggle('wide', tab === 'guns'); $('sprAll').checked = cfg.sprays;
}
export function lockerReady(){
  for (const k of TABS) $('tab' + k).onclick = () => openTab(k); $('lockT').onkeydown = e => { const d = {ArrowRight:1, ArrowLeft:-1}[e.key]; if (!d) return; e.preventDefault(); openTab(TABS[(TABS.indexOf(tab) + d + TABS.length) % TABS.length], true); };
  $('sprUp').onclick = () => $('sprF').click(); $('sprF').onchange = e => { upload(e.target.files[0]); e.target.value = ''; }; $('sprAll').onchange = e => setCfg({sprays:e.target.checked});
}
