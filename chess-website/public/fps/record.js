import { $, NAMES, GLYPH, NO_MOUSE, mode, net, api, myName, cleanName, lsRead, lsWrite, openModes, rankLoad } from './game.js';
import { FINISHERS } from './finishers.js'; import { signBtn } from './signin.js'; import { locks } from './rewards.js'; import { jobEnd } from './jobs.js';
/* FPS Chess, your record: the numbers, the Survival leaderboard and the achievements.

   Everything that happens is first added up in this browser (chessfile.fpsq, one entry per account) and then sent to
   accounts/fps.js, so nothing is lost when the connection is. Without an account it simply stays here.
   A number has one letter: n matches, w wins, k kills, d deaths, h headshots, s shots, l shots that hit, f flags, t seconds, b best wave.

   A win against real people gives XP, but only when somebody from the losing side reports the same match (mid). */
const KEY = 'chessfile.fpsq', LOSER_FIRST = 2500, WAITS = 30;   // LOSER_FIRST: the winner reports a little later, so that the answer already says what it was worth
const WHAT = {surv:'Survival', ffa:'Free-for-all', team:'Team deathmatch', flags:'Capture the flags', one:'One shot', zom:'Infection', promo:'Promotion', giant:'Giant queen', hide:'Hide and Seek', coop:'Co-op Survival', chess:'Chess captures', solo:'Duels against bots', duel:'Duels with friends', rank:'Ranked duels', cup:'Duel cups', run:'Obstacle runs'};
const who = () => myName().toLowerCase();
const plus = (a, b) => { for (const k in b) a[k] = k === 'b' ? Math.max(a[k] || 0, b[k] || 0) : (a[k] || 0) + (b[k] || 0); return a; };
const all = () => { const o = lsRead(KEY, {}); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; };
const mineOf = (o, u) => { const m = o[u] = o[u] && typeof o[u] === 'object' ? o[u] : {}; m.modes = m.modes || {}; m.pieces = m.pieces || {}; m.guns = m.guns || {}; m.mids = Array.isArray(m.mids) ? m.mids : []; return m; };
function put(u, b){ const o = all(), m = mineOf(o, u); for (const k in b.modes) m.modes[k] = plus(m.modes[k] || {}, b.modes[k]); for (const k in b.pieces) m.pieces[k] = plus(m.pieces[k] || {}, b.pieces[k]); plus(m.guns, b.guns); m.mids.push(...(b.mids || [])); m.mids = m.mids.slice(-WAITS); lsWrite(KEY, o); }
const empty = m => !Object.keys(m.modes).length && !Object.keys(m.pieces).length && !Object.keys(m.guns).length && !m.mids.length;
const clean = v => { const r = {}; for (const k in v) if (v[k] > 0) r[k] = Math.round(v[k]); return r; };

/* what: the kind of match, v: the numbers, pieces: {letter: numbers}, mid and won: a match against real people */
export function note(what, v, pieces, mid, won){
  const ps = {}; for (const k in pieces) ps[k] = clean(pieces[k]);
  if (what !== 'late') jobEnd(what, v, pieces, won);
  if (what !== 'late'){ const t = tally(), a = total([v]); learn({k:(t.k || 0) + a.k, h:(t.h || 0) + a.h, wave:what === 'surv' ? v.b || 0 : 0}); }
  put(who(), {modes:{[what]:clean(v)}, pieces:ps, mids:mid ? [{mid, won, at:Date.now()}] : []}); setTimeout(send, mid && won ? LOSER_FIRST : 0);
}
/* what finishers unlock with: all your kills, headshots and the best wave, as far as this browser knows. {account: {k, h, wave}} */
const SUM = 'chessfile.fpstally'; export function tally(){ const o = lsRead(SUM, {}), t = o && o[who()]; return t && typeof t === 'object' ? t : {}; }
const real = o => Object.keys(o).filter(k => k !== 'late').map(k => o[k]);   // 'late' kills are in the real match as well, see LATE in accounts/fps.js
const total = l => { const s = l.reduce((a, v) => plus(a, v || {}), {}); return {k:s.k || 0, h:s.h || 0}; };
function learn(t){ const o = lsRead(SUM, {}), was = tally(), now = {...was, k:Math.max(was.k || 0, t.k), h:Math.max(was.h || 0, t.h), wave:Math.max(was.wave || 0, t.wave || 0)}; lsWrite(SUM, {...(o && typeof o === 'object' ? o : {}), [who()]:now}); for (const f of FINISHERS) if (f.lock && (was[f.lock.by] || 0) < f.lock.n && now[f.lock.by] >= f.lock.n) toast('New finisher: ' + f.name); }
/* the same for what ranked has earned, from the server. Returns the names of what is new. quiet: the caller tells them */
export function learnRank(e, quiet){
  const o = lsRead(SUM, {}), was = tally(), now = {...was}; for (const [k, v] of [['rw', e.w], ['rt', e.top], ['re', e.end], ['rn', e.won]]) now[k] = Math.max(was[k] || 0, +v || 0); if (['rw', 'rt', 're', 'rn'].every(k => now[k] === (was[k] || 0) && k in was)) return [];
  lsWrite(SUM, {...(o && typeof o === 'object' ? o : {}), [who()]:now}); const l = locks().filter(x => (was[x.by] || 0) < x.n && now[x.by] >= x.n); if (!quiet) for (const x of l) toast('New ' + x.kind + ': ' + x.name); return l.map(x => x.name + ' (' + x.kind + ')');
}
/* your numbers in one mode, for the cards of the main screen: what the account said last, and what still has to get there */
const NUMS = 'chessfile.fpsnums', told = () => { const o = lsRead(NUMS, {}); return o && o.u && o.u === who() && o.modes && typeof o.modes === 'object' ? o.modes : {}; };
export function sums(...modes){ const r = {}, rest = mineOf(all(), who()).modes; for (const k of modes) plus(plus(r, told()[k] || {}), rest[k] || {}); return r; }
/* kills with every gun, for the counters and for solid gold. Signed in they are on the account, so they are the same on every computer: what it said last, what is on its way,
   and what still has to be sent. Without an account they stay in this browser, and the first account that signs in here takes them along */
const LOCAL = 'chessfile.fpsgunkills', GUNS = 'chessfile.fpsguns'; let flying = {};
const plain = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {}, onAcc = () => { const o = plain(lsRead(GUNS, {})); return o.u === who() ? plain(o.g) : {}; };
export function gunKills(k){
  const u = who(), l = plain(lsRead(LOCAL, {})), n = v => Math.max(0, Math.floor(+v) || 0); if (!u) return n(l[k]);
  if (Object.keys(l).length){ const g = {}; for (const i in l) if (n(l[i])) g[i] = n(l[i]); lsWrite(LOCAL, {}); put(u, {guns:g}); } return n(onAcc()[k]) + n(flying[k]) + n(mineOf(all(), u).guns[k]);
}
export function gunKill(k){ const u = who(); if (u) put(u, {guns:{[k]:1}}); else { const l = plain(lsRead(LOCAL, {})); lsWrite(LOCAL, {...l, [k]:(Math.floor(+l[k]) || 0) + 1}); } }
let busy = false;
export async function send(){
  const u = who(); if (!u || busy) return; const o = all(), m = mineOf(o, u); if (empty(m)) return; busy = true; delete o[u]; lsWrite(KEY, o);   // taken out first, so that two open tabs can't both send it
  const mids = m.mids.filter(x => x && Date.now() - x.at < 8e5); let first = {modes:m.modes, pieces:m.pieces, guns:m.guns}, done = 0; flying = m.guns;
  try {
    for (const x of mids.length ? mids : [{}]){ const r = await api('/api/progress/fps/add', 'POST', {...first, ...(x.mid && {mid:x.mid, won:x.won})}); if (!done){ const t = told(); for (const k in first.modes) t[k] = plus({...t[k]}, first.modes[k]); lsWrite(NUMS, {u, modes:t}); flying = {}; const o = plain(lsRead(GUNS, {})); lsWrite(GUNS, {u, g:plus({...(o.u === u ? plain(o.g) : {})}, first.guns)}); } first = {modes:{}, pieces:{}, guns:{}}; done++; if (r.match && r.match.gained) { toast('+' + r.match.gained + ' XP for beating real people'); rankLoad(); } cheer(r.fresh); }
  } catch (e){ if (e.status !== 400) put(u, {...first, mids:mids.slice(done)}); }   // later, then
  flying = {}; busy = false;
}
const NOWIN = ['surv', 'coop', 'run'];   // nobody wins these
const cheer = l => { for (const n of Array.isArray(l) ? l : []) toast('Achievement: ' + n); };

/* ---------- small messages in the corner ---------- */
const line = []; let showing = false;
export function toast(t){ line.push(t); if (!showing) pop(); }
function pop(){ const b = $('toast'), t = line.shift(); showing = !!t; b.hidden = !t; if (!t) return; b.textContent = t; setTimeout(pop, 4200); }

/* ---------- Survival: the server keeps the time ---------- */
export function runStart(piece, big){ return who() ? api('/api/progress/fps/start', 'POST', {piece, big:!!big, rules:2}).then(r => r.id, () => null) : null; }
export async function runEnd(run, g){   // run: what runStart() gave
  if (!run) return; const id = await run; if (!id) return;
  try { const r = await api('/api/progress/fps/end', 'POST', {id, score:g.score, wave:g.wave, kills:g.kills}); if (r.record) toast('Your best run yet is on the leaderboard'); cheer(r.fresh); } catch (e){ if (e.status === 400) toast(e.message); }
}

/* ---------- the page ---------- */
let tab = 'stats', maps = 'small', when = 'week', scope = 'all', built = false, data = null, back = null, asked = 0;
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };
const button = (x, f, c) => { const b = el('button', x, c); b.type = 'button'; b.onclick = f; return b; };
const TABS = {stats:'Your numbers', board:'Survival leaderboard', feats:'Achievements'};
export function openRecord(t, from, w){   // from: opens again when this one closes. w: which board
  if (mode !== 'board' || net || NO_MOUSE) return; back = from || openModes; if (t) tab = t; if (w) when = w;
  if (!built){ built = true; for (const k in TABS){ const b = button(TABS[k], () => { tab = k; draw(); }); b.dataset.k = k; b.id = 'recT-' + k; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'recB'); $('recTabs').append(b); }
    $('recTabs').onkeydown = e => { const d = {ArrowRight:1, ArrowLeft:-1}[e.key]; if (!d) return; e.preventDefault(); const l = [...$('recTabs').children], n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; n.click(); n.focus(); };
    $('recNo').onclick = () => { $('rec').hidden = true; back(); }; }
  data = null; $('rec').hidden = false; draw(); $('recT-' + tab).focus(); load();
}
function heard(r){ if (r.guns) lsWrite(GUNS, {u:who(), g:plain(r.guns)}); lsWrite(NUMS, {u:who(), modes:r.modes || {}}); const rest = mineOf(all(), who()), m = r.modes || {}, a = total([...real(m), ...real(rest.modes)]); learn({...a, wave:Math.max(...[m.surv, rest.modes.surv, r.best && {b:r.best.wave}].map(x => x && +x.b || 0))}); }
export async function askTally(){ if (!who()) return; try { await send(); heard(await api('/api/progress/fps')); } catch (e){} }   // the account knows about your other computers
async function load(){ if (!who()) return; await send(); const n = ++asked; try { const r = await api('/api/progress/fps'); if (n === asked) data = r; heard(r); } catch (e){ if (n === asked) data = {out:e.status === 401, error:e.status === 401 ? 'You are signed out.' : e.message}; } if (tab !== 'board') draw(); }
function draw(){
  for (const b of $('recTabs').children){ const on = b.dataset.k === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; } const box = $('recB'); box.textContent = ''; box.setAttribute('aria-labelledby', 'recT-' + tab); box.scrollTop = 0;
  if (tab === 'board') return board(box); if (who() && !data) return void box.append(el('p', 'Counting the bodies\u2026')); if (tab === 'stats') stats(box); else feats(box);
}
const many = n => (n || 0).toLocaleString(), share = (a, b) => b ? Math.round(100 * a / b) + '%' : '\u2013', ratio = v => v.d ? (v.k / v.d || 0).toFixed(1) : v.k ? many(v.k) : '\u2013';
const time = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? h + ' h ' + m + ' min' : m ? m + ' min' : s + ' s'; };
function table(head, rows){ const t = el('table', null, 'recT'), h = el('tr'); for (const x of head) h.append(el('th', x)); t.append(el('thead')); t.lastChild.append(h); const b = el('tbody'); for (const r of rows){ const l = el('tr'); r.forEach((x, i) => { const c = el(i ? 'td' : 'th', x); if (!i) c.scope = 'row'; l.append(c); }); b.append(l); } t.append(b); return t; }
function stats(box){
  const u = who(), rest = mineOf(all(), u), have = {modes:{}, pieces:{}}; for (const s of [data, rest]) if (s) for (const g of ['modes', 'pieces']) for (const k in s[g] || {}) have[g][k] = plus(have[g][k] || {}, s[g][k]);   // what the server has, and what still has to get there
  if (!u) box.append(el('p', 'You are not signed in, so these numbers only live in this browser. Sign in to keep them, earn achievements and get on the leaderboard.'), signBtn(), el('p')); else if (data && data.error) box.append(el('p', data.error + ' What you see here is what this browser remembers.'), ...(data.out ? [signBtn('Sign in again'), el('p')] : []));
  const sum = {}; for (const k in have.modes) if (WHAT[k]) plus(sum, have.modes[k]); const vs = Object.entries(have.modes).filter(([k]) => !NOWIN.includes(k)).reduce((a, [, v]) => plus(a, v), {});
  if (!sum.n && !sum.k) return void box.append(el('p', 'Nothing yet. A spotless record, technically.'));
  const tiles = el('div', null, 'recN'); for (const [v, t] of [[many(sum.k), 'kills'], [ratio(sum), 'kills per death'], [share(vs.w || 0, vs.n), 'of fights won'], [share(sum.l || 0, sum.s), 'of shots hit'], [share(sum.h || 0, sum.k), 'headshot kills'], [time(sum.t), 'in the arena']]){ const d = el('div'); d.append(el('b', v), el('span', t)); tiles.append(d); } box.append(tiles);
  box.append(table(['', 'Played', 'Won', 'Kills', 'Deaths', 'Hit'], Object.keys(WHAT).filter(k => have.modes[k] && have.modes[k].n).map(k => { const v = have.modes[k]; return [WHAT[k] + (NOWIN.includes(k) && v.b ? ', best wave ' + v.b : k === 'flags' && v.f ? ', ' + many(v.f) + (v.f === 1 ? ' flag' : ' flags') : ''), many(v.n), k === 'run' ? '\u2013' : NOWIN.includes(k) ? 'Nobody wins' : many(v.w), ...(k === 'run' ? ['\u2013', '\u2013', '\u2013'] : [many(v.k), many(v.d), share(v.l || 0, v.s)])]; })));
  const ps = [...'pnbrqk'].filter(p => have.pieces[p]); if (ps.length) box.append(table(['As a', 'Fights', 'Won', 'Kills', 'Deaths', 'Kills per death'], ps.map(p => { const v = have.pieces[p]; return [GLYPH[p] + '\uFE0E ' + NAMES[p], many(v.n), share(v.w || 0, v.n), many(v.k), many(v.d), ratio(v)]; })));
  if (data && data.pays) box.append(el('p', 'Beating real people gives XP, up to ' + data.pays + ' wins a day. Today: ' + data.paid + '. Bots are worth nothing, emotionally or otherwise.', 'note'));
}
function feats(box){
  if (!who()) return void box.append(el('p', 'Achievements need an account to live in.'), signBtn()); if (data.error) return void box.append(el('p', data.error), ...(data.out ? [signBtn('Sign in again')] : [])); const l = data.achievements || []; box.append(el('p', l.filter(a => a.at).length + ' of ' + l.length + '. They show up on your Achievements page too, and give no XP.', 'note'));
  const g = el('div', null, 'recA'); for (const a of [...l].sort((x, y) => !!y.at - !!x.at)){ const d = el('div', null, a.at ? 'got' : ''), t = el('span'); t.append(el('b', a.name), el('small', a.text)); d.append(t, el('em', a.at ? '\u2713' : a.of > 1 ? many(a.n || 0) + ' / ' + many(a.of) : '')); if (a.at) d.lastChild.setAttribute('aria-label', 'Done'); g.append(d); } box.append(g);
}
function seg(list, now, pick, label){ const s = el('div', null, 'seg'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', label); for (const k in list){ const b = button(list[k], () => pick(k)); b.setAttribute('aria-pressed', k === now); s.append(b); } return s; }
async function board(box){
  if (!who()) return void box.append(el('p', 'Sign in to see the leaderboard and to get on it.'), signBtn());
  const top = el('div', null, 'recF'); const old = when === 'old', key = when === 'day' || old || maps === 'small' ? when : 'big' + when; top.append(seg({day:'Today', week:'This week', all:'All time'}, when, k => { when = k; draw(); }, 'Time'), ...(when === 'day' || old ? [] : [seg({small:'Small arenas', big:'Big maps'}, maps, k => { maps = k; draw(); }, 'Arenas')]), seg({all:'Everyone', friends:'Friends'}, scope, k => { scope = k; draw(); }, 'Who')); const list = el('ol', null, 'recL'), foot = el('div', null, 'recF'); list.append(el('li', 'Looking\u2026')); box.append(top, list, foot);
  await send(); let r; try { r = await api('/api/leaderboard?type=fps&when=' + key + '&scope=' + scope); } catch (e){ if (list.isConnected){ list.textContent = ''; list.append(el('li', e.message)); } return; } if (!list.isConnected) return;   // they looked at something else in the meantime
  list.textContent = ''; if (!r.rows.length) list.append(el('li', when === 'day' ? 'Nobody has tried today. The first one is first place.' : when === 'week' ? 'Nobody has survived anything this week. The first run is first place.' : 'Nobody yet. The first run is first place.'));
  for (const x of r.rows){ const li = el('li', null, x.me ? 'me' : ''), n = el('span'); n.append(el('b', cleanName(x.name) + (x.me ? ' (you)' : '')), el('small', x.title || '')); li.append(el('i', x.place), n, el('small', (NAMES[x.piece] || '') + ', wave ' + x.wave), el('strong', many(x.value))); list.append(li); }
  const day = when === 'day' ? (r.last ? 'Yesterday: ' + r.last.names.map(cleanName).join(', ') + ' with ' + many(r.last.value) + '. ' : '') + 'One try each, and it is gone at ' + new Date(r.resets).toLocaleTimeString(undefined, {hour:'numeric', minute:'2-digit'}) + '. ' : r.resets && when === 'week' ? 'Starts again ' + new Date(r.resets).toLocaleDateString(undefined, {weekday:'long', hour:'numeric', minute:'2-digit'}) + '. ' : '';
  foot.append(el('p', day + (r.on ? 'Everybody can see you on the leaderboards.' : 'Only you and your friends can see your scores.') + (old ? ' These runs are from before the new pawns, bosses and upgrades.' : ''), 'note'), button(old ? 'Back to today\u2019s rules' : 'Old scores', () => { when = old ? 'all' : 'old'; draw(); }), button(r.on ? 'Hide me' : 'Let everybody see me', async e => { e.target.disabled = true; try { await api('/api/progress/board', 'POST', {on:!r.on}); } catch (x){ return toast(x.message); } if (tab === 'board') draw(); }));
}
export function recordReady(){ setInterval(() => { if (mode === 'board') send(); }, 6e4); setTimeout(send, 4000); }
