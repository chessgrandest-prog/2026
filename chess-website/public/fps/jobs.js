import { $, NO_MOUSE, api, duel, myName, lsRead, lsWrite, player } from './game.js';
import { ALL_PAY, PAY, counts, jobsOf, reaches } from './joblist.js'; import { dayNow, dayEnds } from './daily.js'; import { gunKey } from './paint.js'; import { toast } from './record.js'; import { openMode } from './menu.js';
/* Blunderground: three jobs a day (joblist.js has the list). This page counts, and accounts/fps.js pays every job once.
   Kills wait in p until the fight is over: note() in record.js is only called for fights that count, so one with powers of the mod menu in it is worth nothing here either.
   Kept per account in this browser: {day, g: how many of each, p: the fight that is going on, q: what the server still has to hear, d: what is done, x: all three were paid}.
   Nothing at the top level here may use game.js. */
const KEY = 'chessfile.fpsjobs', el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };
const who = () => myName().toLowerCase(), ints = l => [0, 1, 2].map(i => Math.max(0, Math.min(999, Math.floor(+(l || [])[i]) || 0)));
function state(){
  const o = lsRead(KEY, {}), s = o && typeof o === 'object' && o[who()] || {}, day = dayNow(), same = s.day === day;
  return {day, g:ints(same && s.g), p:same && s.p && typeof s.p === 'object' ? {in:s.p.in, g:ints(s.p.g)} : null, d:same && Array.isArray(s.d) ? s.d : [], x:same && !!s.x, q:(Array.isArray(s.q) ? s.q : []).filter(c => Array.isArray(c) && day - c[0] <= 1)};
}
function keep(s){ const o = lsRead(KEY, {}); lsWrite(KEY, {...(o && typeof o === 'object' && !Array.isArray(o) ? o : {}), [who()]:s}); }
let fight = null;   // the duel these kills belong to

/* ---------- counting ---------- */
export function jobKill(mode, how, head){   // you got somebody. how: 'toss', another word for anything that is not your gun, or nothing
  if (!duel || duel.odd || duel.range) return; const s = state(), e = {kill:1, in:mode, head:!!head, by:how === 'toss' ? 't:' + player.t : how ? '' : gunKey(player.t, player.st)};
  if (!s.p || s.p.in !== mode || (fight && fight !== duel)) s.p = {in:mode, g:[0, 0, 0]}; fight = duel;   // after a reload the match may go on, and so does this
  let any = false; jobsOf(s.day).forEach((j, i) => { const n = counts(j, e); if (!n) return; any = true; const was = s.g[i] + s.p.g[i]; s.p.g[i] += n; if (was < j.n && was + n >= j.n && !s.d.includes(j.id)) toast('Job done: ' + j.text + '. It counts when this fight is over.'); }); if (any) keep(s);
}
export function jobEnd(mode, v, pieces, won){   // a fight that counts is over
  const s = state(), e = {end:1, in:mode, won:!!(won ?? v.w), as:Object.keys(pieces || {}).find(p => pieces[p].n) || '', flags:v.f || 0, wave:v.b || 0}, p = s.p && s.p.in === mode ? s.p.g : [0, 0, 0], waits = s.p; s.p = null; fight = null; let any = !!waits;
  jobsOf(s.day).forEach((j, i) => { const was = s.g[i], now = Math.min(j.n, Math.max(reaches(j, e), was + p[i] + counts(j, e))); if (now === was) return; any = true; s.g[i] = now; if (now >= j.n && !s.d.includes(j.id)){ s.d.push(j.id); s.q.push([s.day, j.id]); if (!p[i]) toast('Job done: ' + j.text); } });
  if (!any) return; keep(s); if (s.q.length) setTimeout(claim, 300); paintJobs();
}

/* ---------- the server ---------- */
let busy = false, missing = false;
async function claim(){
  if (busy) return; const u = who(); if (!u) return; let paid = 0; busy = true;
  try { for (let c; (c = state().q[0]) && who() === u;){
    let r = null; try { r = await api('/api/progress/fps/job', 'POST', {day:c[0], job:c[1]}); } catch (e){ if (e.status !== 400) break; } if (who() !== u) break;
    const s = state(); s.q = s.q.filter(x => x[0] !== c[0] || x[1] !== c[1]); if (r){ paid += +r.gained || 0; merge(s, r); } keep(s);
  } } finally { busy = false; }
  if (paid) toast('+' + paid + ' XP for honest work'); paintJobs();
}
function merge(s, r){ if (r.day !== s.day || !Array.isArray(r.done)) return; s.x = !!r.all; jobsOf(s.day).forEach((j, i) => { if (r.done.includes(j.id)){ s.g[i] = j.n; if (!s.d.includes(j.id)) s.d.push(j.id); } }); }   // done on another computer
export async function askJobs(){
  const u = who(); if (!u || NO_MOUSE) return; await claim(); try { const r = await api('/api/progress/fps/jobs'); if (who() !== u) return; missing = false; const s = state(); merge(s, r); keep(s); } catch (e){ missing = e.status === 503; } paintJobs();
}

/* ---------- on the main screen ---------- */
const PLACE = {surv:'surv', solo:'solo', ffa:'ffa', team:'team', chess:'chess', one:'one', zom:'zom', promo:'promo', giant:'giant', hide:'hide', run:'run', cup:'cup'}, whereTo = j => j.flag ? 'flags' : j.wave ? 'surv' : PLACE[(j.in || [])[0]] || (j.id === 'any' ? 'ffa' : 'surv');   // where you can do it
export function paintJobs(){
  const box = $('hmJobs'); box.hidden = NO_MOUSE; if (NO_MOUSE) return; const s = state(), l = jobsOf(s.day), h = Math.max(1, Math.round((dayEnds() - Date.now()) / 36e5)), head = el('h2', 'Jobs of the day'), left = l.filter(j => !s.d.includes(j.id)).length, had = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.j : ''; box.textContent = '';
  head.append(el('small', left ? 'New ones in ' + h + ' h' : 'All done. New ones in ' + h + ' h')); box.append(head);
  l.forEach((j, i) => { const done = s.d.includes(j.id), n = done ? j.n : Math.min(j.n, s.g[i]), b = el('button', null, done ? 'ok' : ''), bar = el('i'); b.type = 'button'; b.dataset.j = j.id; b.style.setProperty('--v', 100 * n / j.n + '%'); bar.setAttribute('aria-hidden', 'true'); b.append(el('span', j.text), el('em', done ? '\u2713' : j.n > 1 ? n + ' / ' + j.n : ''), bar); if (done) b.lastChild.previousSibling.setAttribute('aria-label', 'Done'); b.onclick = () => openMode(whereTo(j)); box.append(b); if (had === j.id) b.focus({preventScroll:true}); });
  box.append(el('p', !myName() ? 'Sign in and they pay XP. Without an account it is volunteer work.' : missing ? 'They don\u2019t pay yet: the server is not ready for them.' : left ? PAY + ' XP each, and ' + ALL_PAY + ' more for all three.' : 'Go outside. Or don\u2019t, there is always more to shoot.'));
}
export function jobsReady(){ paintJobs(); let day = dayNow(); setInterval(() => { if (dayNow() !== day){ day = dayNow(); paintJobs(); } }, 3e4); }
