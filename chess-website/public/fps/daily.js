import { NAMES, GLYPH, EXTRA, api, myName, cleanName, seeded, lsRead, lsWrite, duel } from './game.js';
import { ruleName } from './rules.js'; import { TWISTS } from './foes.js'; import { toast } from './record.js'; import { signBtn } from './signin.js';
/* Blunderground, Survival of the day: everybody gets the same piece, arena, waves, bosses, twists and upgrades, and one try.
   All of it follows from the number of the day (days since 1970, starting at midnight in Chicago in winter time, for everybody), so nothing has to be sent. That also means: whoever changes waves, twists or upgrades changes the run of that day.
   With an account the try is written down the moment it starts, and the score after every wave, so closing the page keeps what you have and doesn't give you another go.
   Without one it all stays in this browser (chessfile.fpsday). accounts/fps.js has the other half. */
const KEY = 'chessfile.fpsday', DAY = 864e5, who = () => myName().toLowerCase(), SHIFT = 216e5, today = () => Math.floor((Date.now() - SHIFT) / DAY);   // SHIFT: the same in accounts/fps.js
let plan = null, redraw = null, asked = 0, starting = false; export const dayReady = o => { plan = o.plan; redraw = o.draw; };
export function dayRun(day){ const r = seeded(day * 7919 + 13), any = l => l[Math.floor(r() * l.length)]; return {day, t:any([...'pnbrqk']), map:any(Object.keys(EXTRA)), w:any(['all', 'all', 'guns']), g:0, seed:Math.floor(r() * 1e9)}; }
const mine = day => { const o = lsRead(KEY, {}); return o && o.day === day && o.u === who() ? o : null; }, put = o => lsWrite(KEY, {...mine(o.day), ...o, u:who()});
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.append(x); if (c) e.className = c; return e; };
const left = () => { const m = Math.max(1, Math.ceil(((today() + 1) * DAY + SHIFT - Date.now()) / 6e4)), h = Math.floor(m / 60); return h ? h + ' h ' + m % 60 + ' min' : m + ' min'; };
export const dayNow = today, dayEnds = () => (today() + 1) * DAY + SHIFT;   // the jobs of the day (jobs.js) change at the same moment
export async function dayShow(box, go){   // the panel. go: the start button
  const n = ++asked, day = today(), d = dayRun(day), p = plan(d.seed, d.w), odd = [...Array(20).keys()].find(w => p.twist(w)); let had = mine(day);
  const paint = (r, err) => {
    box.textContent = ''; const card = el('div', null, 'dayC'); card.append(el('i', GLYPH[d.t]), el('b', NAMES[d.t] + ', ' + EXTRA[d.map]), el('span', (ruleName(d.w) || 'Everything') + '. Wave ' + odd + ': ' + TWISTS[p.twist(odd)].name.toLowerCase() + '. Wave 5: the ' + NAMES[p.boss(5)].toLowerCase() + '.')); box.append(card);
    box.append(el('p', had ? had.s ? 'You got ' + had.s.toLocaleString() + ' points, wave ' + had.w + '. That was your try. The next one is in ' + left() + '.' : 'You had your try, and it is best not to talk about it. The next one is in ' + left() + '.' : 'The same pawns and the same upgrades for everybody. One try, gone in ' + left() + '. No warm-up, no excuses.'));
    go.disabled = !!had; go.textContent = had ? 'Come back tomorrow' : 'Use your one try'; box.append(el('h3', 'Today')); const l = el('ol', null, 'recL'); box.append(l);
    if (!who()){ l.remove(); box.append(el('p', 'Without an account your score stays in this browser.'), signBtn()); return; } if (!r){ l.append(el('li', err || 'Looking\u2026')); return; }
    if (!r.rows.length) l.append(el('li', 'Nobody yet. Be the one to beat.')); for (const x of r.rows.slice(0, 12)){ const i = el('li', null, x.me ? 'me' : ''), q = el('span'); q.append(el('b', cleanName(x.name) + (x.me ? ' (you)' : ''))); i.append(el('i', x.place), q, el('small', 'wave ' + x.wave), el('strong', x.value.toLocaleString())); l.append(i); }
    if (r.last) box.append(el('p', 'Yesterday: ' + r.last.names.map(cleanName).join(', ') + ' with ' + r.last.value.toLocaleString() + '.', 'note')); if (!r.on) box.append(el('p', 'Only you and your friends see your score. The switch for that is under Leaderboard.', 'note'));
  };
  paint(); if (!who()) return;
  try { const [m, r] = await Promise.all([api('/api/progress/fps/day'), api('/api/leaderboard?type=fps&when=day')]); if (m.day === day && m.used){ put({day, s:Math.max(m.score, had && had.s || 0), w:Math.max(m.wave, had && had.w || 0)}); had = mine(day); } if (n === asked && box.isConnected && !box.hidden) paint(r); }
  catch (e){ if (n === asked && !box.hidden) paint(null, e.status === 401 ? 'You are signed out.' : 'The board can\u2019t be reached. ' + (e.message || '')); }
}
export async function dayStart(){   // the run, or nothing when there is no try left
  if (starting) return null; const d = dayRun(today()); if (mine(d.day)) return null; starting = true;
  try { if (who()){ const r = await api('/api/progress/fps/day/start', 'POST', {piece:d.t}); d.id = r.id; if (r.day !== d.day){ d.id = null; toast('Your clock is a day off, so this one is just for you.'); } } }
  catch (e){ if (e.status === 409){ put({day:d.day, s:0, w:0}); toast(e.message); starting = false; redraw(); return null; } toast('The board can\u2019t be reached, so this one stays in your browser.'); }
  starting = false; put({day:d.day, s:0, w:0}); return d;
}
const send = (G, done) => G.o.id ? api('/api/progress/fps/day/score', 'POST', {id:G.o.id, score:G.score, wave:G.wave, kills:G.kills, done}) : null;
export function daySave(G){ if (duel.odd) return; put({day:G.day, s:G.score, w:G.wave}); const p = send(G, false); if (p) p.catch(() => {}); }   // the next wave sends it again
export function dayEnd(G){ if (duel.odd) return; put({day:G.day, s:G.score, w:G.wave}); const p = send(G, true); if (p) p.then(() => {}, e => toast(e.status === 400 ? e.message : 'The end of your run didn\u2019t reach the board. Your last wave did.')); }
