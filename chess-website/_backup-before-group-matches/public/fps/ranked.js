import { $, NAMES, NETV, NO_MOUSE, EXTRA, RK, mode, duel, net, api, myName, cleanName, lsRead, lsWrite, sfx, startRange, gunRow, pieceRow, markPick, body, openModes } from './game.js';
import { paintMenu } from './menu.js'; import { toast } from './record.js'; import { signIn } from './signin.js'; import { foeBars } from './hud.js';
/* Blunderground, ranked: one against one, first to three duels, always with every weapon, and a rating of its own.

   The server (accounts/ranked.js) finds the opponent, keeps the picks secret, deals the arena and counts. It sends the whole match after every
   change ('m'), so this page only has to look like what it says. The duels are ordinary online duels (friendDuel in game.js) with duel.rk set.
   k in a match is the number of the connection between the two computers: when it changes, both start a new one.
   What we said is remembered (S.said), and said again when the live connection was away for a moment.
   The same circle as the other files: nothing at the top level may use game.js. */
const PICK = 'chessfile.fpsrank', MINE = 'chessfile.fpsmyrank',   // MINE: what the card on the main screen says until the server answers
   PAGE = Array.from(crypto.getRandomValues(new Uint8Array(12)), n => (n % 36).toString(36)).join('');
const S = {m:null, k:0, linked:false, cut:0, n:0, said:{}, until:0, away:0, over:null, search:0, wait:false, waiting:0, pick:'q', tab:'board', scope:'all', me:null, ranks:null, out:false, msg:'', asked:0};
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };
const button = (x, f, c) => { const b = el('button', x, c); b.type = 'button'; b.onclick = f; return b; };
const say = (what, o) => RK.say({do:what, page:PAGE, ...(S.m && {id:S.m.id, n:S.m.n, k:S.m.k}), ...o});
const fighting = () => !!duel && !!duel.rk && !duel.over, showing = () => !!duel && !!duel.rk && duel.over;   // showing: the killcam or the finisher
const who = o => o.rating + (o.rank ? ', ' + o.rank : ', new');
export const rankBusy = () => !!S.m;
export const rankCard = () => S.waiting ? S.waiting === 1 ? 'Somebody is searching right now.' : S.waiting + ' players are searching right now.' : myCard() || 'For a rating. No excuses.';
export const rankBest = () => !S.waiting && !!myCard();
function myCard(){ const o = lsRead(MINE, {}); return !o || !o.u || o.u !== myName().toLowerCase() || !o.n ? '' : o.rank ? o.rank + ', ' + o.rating : o.left > 0 ? o.left + (o.left === 1 ? ' match' : ' matches') + ' to your first rank' : 'Rated ' + o.rating; }
export const rankAsk = () => { if (myName()) load(); };   // for that card
const guest = () => !myName() || S.out;

/* ---------- what the server says ---------- */
export const rankHello = () => say('here');   // the live connection is there (again)
export function rankMsg(o){
  if (o.ev === 'm') return take(o.m);
  if (o.ev === 'who'){ S.waiting = +o.n || 0; paintMenu(); }
  else if (o.ev === 'over'){ if (!S.m || S.m.id !== o.id) return; S.over = o; S.m = null; if (fighting()) settle(); else if (!showing()) finish(); return; }
  else if (o.ev === 'none'){ if (S.m){ S.m = null; S.over = {won:null, why:'gone'}; if (fighting()) RK.toBoard(); finish(); } else if (S.search) say('seek', {v:NETV}); }
  else if (o.ev === 'on') S.wait = false;
  else if (o.ev === 'off') S.search = 0;
  else if (o.ev === 'no'){ S.search = 0; S.msg = String(o.msg); }
  else if (o.ev === 'old'){ S.search = 0; S.msg = 'There is a newer version of the game. Reload this page, then search again.'; }
  else if (o.ev === 'else'){ S.search = 0; S.msg = 'You are in a ranked match in another tab.'; }
  else if (o.ev === 'shut'){ S.search = 0; S.msg = shut(o.until); }
  paint();
}
const shut = t => 'Too many of your matches ended in an argument about who won. Ranked opens for you again ' + new Date(t).toLocaleString(undefined, {weekday:'long', hour:'numeric', minute:'2-digit'}) + '.';
function take(m){
  const fresh = !S.m || S.m.id !== m.id; S.until = Date.now() + m.left; S.away = m.opp.away ? Date.now() + m.opp.away : 0; m.opp.name = cleanName(m.opp.name) || 'Your opponent';
  if (fresh){
    S.m = m; if (!RK.enter()){ say('leave'); S.m = null; return; } S.search = 0; S.over = null; S.k = S.cut = 0; S.linked = false; S.n = 0; S.said = {}; S.msg = '';
    sfx.move(); if (document.hidden){ const t = document.title; document.title = '\u2757 Opponent found'; addEventListener('visibilitychange', () => { document.title = t; }, {once:true}); }
  }
  if (S.m.n !== m.n || S.m.st !== m.st) S.said = {...(m.st === 'duel' && S.m.n === m.n && {ready:S.said.ready, res:S.said.res})}; S.m = m;
  if (m.k !== S.k){   // a new connection between the two
    S.k = m.k; S.linked = false; if (fighting()){ if (m.st === 'duel' && m.n === duel.n && !m.me.told) tell('res', {won:null}); RK.toBoard(); } RK.link(m.host, m.code + '-' + m.k, m.opp.name);
  } else if (S.cut === m.k) say('cut'); else if (S.linked && !m.me.linked) say('linked');
  if (fighting() && (m.st !== 'duel' || m.n !== duel.n)) settle();
  if (m.st === 'pick' && !m.me.pick && S.said.pick) say('pick', S.said.pick);
  if (m.st === 'duel'){
    if (S.said.ready && !m.me.ready) say('ready'); if (S.said.res && !m.me.told) say('res', S.said.res);
    if (S.n !== m.n && S.linked && m.duel){ S.n = m.n; const l = Object.keys(EXTRA); $('rank').hidden = true; RK.duel({a:m.duel.a, b:m.duel.b, seed:m.duel.seed, theme:l[m.duel.seed % l.length], w:'all', rk:true, n:m.n}); }
    if (m.opp.claims && fighting()){ const d = duel; setTimeout(() => { if (duel === d && fighting()) rankObject(); }, 4000); }   // they say they won, and here the fight is still going on
  }
  paint();
}
function settle(){ const d = duel; setTimeout(() => { if (duel !== d || !fighting()) return; RK.toBoard(); if (S.m) paint(); else finish(); }, 1500); }   // the server knows how this duel ended. Usually this page hears it from the other computer a moment later
function tell(what, o){ S.said[what] = o || true; say(what, o || {}); }

/* ---------- what happens in the duel, called by game.js ---------- */
export const rankLinked = () => { if (!S.m) return RK.drop(); S.linked = true; say('linked'); paint(); };
export function rankCut(){ if (!S.m) return; S.linked = false; S.cut = S.m.k; say('cut'); if (fighting()) RK.toBoard(); paint(); }
export const rankReady = () => tell('ready');
export const rankResult = won => { if (S.m && duel.n === S.m.n) tell('res', {won}); };
export function rankObject(){ if (S.m && duel.n === S.m.n) tell('res', {won:null}); toast('The two computers do not agree about this duel.'); RK.toBoard(); paint(); }
export const rankLast = won => !!S.m && S.m.w[won ? 0 : 1] + (S.m.n === duel.n && S.m.st === 'duel' ? 1 : 0) >= S.m.need || !S.m;   // was that the last duel of the match?
export function rankNext(){ RK.toBoard(); if (S.m) paint(); else finish(); }   // the killcam is over
export function rankLeave(){ if (S.m && confirm(S.m.n ? 'Leaving now loses the match. Leave anyway?' : 'Leave this match?')) say('leave'); }
function finish(){   // back on the main screen, with the result on top
  RK.done(); openModes(); $('rank').hidden = false; S.me = null; S.tab = 'board'; load(); paint(); $('rkGo').focus();
}

/* ---------- the page ---------- */
export function openRanked(){
  if (mode !== 'board' || net || NO_MOUSE || S.m) return; S.over = null; S.msg = ''; $('rank').hidden = false; load(); paint(); if (guest() || S.me) tabs(); $('rkGo').focus({preventScroll:true});
}
export function closeRanked(){ if (S.m) return rankLeave(); if (S.search){ S.search = 0; say('stop'); } $('rank').hidden = true; const c = document.querySelector('[data-m=rank]'); if (c) c.focus({preventScroll:true}); }
function find(){
  if (guest()) return signIn();
  if (S.search){ S.search = 0; say('stop'); return paint(); }
  S.over = null; S.msg = ''; if (!say('seek', {v:NETV})) S.msg = 'No live connection yet. Try again in a moment.'; else { S.search = Date.now(); S.wait = true; } paint();
}
function lock(){ tell('pick', {p:S.pick}); lsWrite(PICK, S.pick); paint(); }
async function load(){ if (!myName()) return; const n = ++S.asked; let r; try { r = await api('/api/progress/fps/rank'); } catch (e){ r = {error:e.message}; S.out = e.status === 401; } if (n !== S.asked) return; if (!r.error){ S.out = false; S.ranks = r.ranks; lsWrite(MINE, {u:myName().toLowerCase(), rank:r.rank, rating:r.rating, n:r.n, left:r.placed - r.n}); paintMenu(); } S.me = r; paint(); if (!$('rank').hidden) tabs(); }
const mmss = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const HOW = {reload:'They reloaded the page.', gone:'The connection of one of you is gone.', late:'Somebody never pressed Fight.', silent:'The other computer said nothing.', clash:'The two computers did not agree about that one, so it is fought again. Next time the match counts for nobody.'};
const WHY = {left:'by leaving', away:'by not coming back', clash:'The two computers told two different stories, or lost each other. It counts for nobody.', link:'The two computers could not reach each other. It counts for nobody.', idle:'Neither of you pressed Fight. It counts for nobody.', odd:'Something haunted this match. It counts for nobody.', lost:'The server could not save this match.', gone:'That match ended while you were away. It is in the list of your matches.'};
function result(o){
  if (o.won == null) return ['No result', o.why === 'left' ? 'The match was left before it began.' : WHY[o.why] || ''];
  const n = o.w[0] + ' to ' + o.w[1], how = WHY[o.why] && o.why !== 'score' ? (o.won ? o.name + ' lost ' : 'You lost ') + WHY[o.why] + ', at ' + n + '. ' : n + ' against ' + o.name + '. ', d = o.now - o.was;
  return [o.won ? 'You win the match' : 'You lose the match', how + (o.rated ? 'Rating: ' + o.was + ' \u2192 ' + o.now + ' (' + (d > 0 ? '+' : '') + d + ').' : 'You two have played enough rated matches today, so this one was only for honor.')];
}
function paint(){
  const m = S.m, P = $('rank'); if (m && mode === 'board' && !showing()) P.hidden = false; if (P.hidden) return;
  $('rkHome').hidden = !!m; $('rkMatch').hidden = !m;
  if (m) return paintMatch(m);
  const o = S.over, u = !guest(), me = u ? S.me : null, r = o && result(o); $('rankT').textContent = r ? r[0] : 'Ranked duel';
  $('rkP').textContent = r ? r[1] : !u ? 'One on one against whoever is searching, first to three. Everybody starts at 1200 and finds out what they are worth. You need an account, so there is somebody to blame for the losses.' : me && me.error ? me.error : S.msg || (me && me.shut ? shut(me.shut) : S.search ? '' : 'You get anybody who is searching. First to three duels, every weapon allowed.');
  const t = $('rkMe'); t.textContent = ''; t.hidden = u ? !me || !!me.error : !S.ranks; t.classList.toggle('ranks', !u);
  if (!u && S.ranks) for (const [i, [n, name]] of [...S.ranks].entries()){ const d = el('div'); d.append(el('b', name), el('span', n ? n + ' and up' : 'Below ' + S.ranks[i - 1][0])); t.prepend(d); }
  if (u && !t.hidden) for (const [v, x] of [[me.rating, 'rating'], [me.rank || 'No rank yet', me.rank ? 'your rank' : me.placed - me.n > 0 ? me.placed - me.n + (me.placed - me.n === 1 ? ' match to go' : ' matches to go') : ''], [me.w + ' of ' + me.n, 'matches won'], [me.peak, 'best ever'], [me.streak > 0 ? me.streak + ' won' : me.streak < 0 ? -me.streak + ' lost' : '\u2013', 'in a row']]){ const d = el('div'); d.append(el('b', v), el('span', x)); t.append(d); }
  $('rkGo').disabled = !!(me && (me.error || me.shut)); $('rkGo').textContent = !u ? 'Sign in to play' : S.search ? 'Stop searching' : o ? 'Find another opponent' : 'Find an opponent'; $('rkWarm').hidden = !S.search; clock();
}
function clock(){ if (S.search && !S.m && !$('rank').hidden && !S.over) $('rkP').textContent = 'Searching\u2026 ' + mmss(Date.now() - S.search) + (Date.now() - S.search > 25000 ? '. It is quiet down here. You can practice meanwhile, the match finds you.' : ''); if (S.m && !$('rank').hidden) waitText(S.m); }
function waitText(m){
  const left = Math.max(0, Math.ceil((S.until - Date.now()) / 1000)), n = m.opp.name;
  $('rkWait').textContent = S.away ? n + ' is gone. ' + Math.max(0, Math.ceil((S.away - Date.now()) / 1000)) + ' s to come back, or the match is yours.' : m.st === 'join' ? (S.linked ? 'Waiting for ' + n + '\u2026 ' : 'Connecting to ' + n + '\u2026 ') + left + ' s' : m.st === 'pick' ? (S.said.pick ? 'Waiting for ' + n + ' to pick. ' : m.opp.picked ? n + ' has picked and is waiting. ' : 'Pick in secret. ') + left + ' s' : 'Settling that one\u2026';
}
function paintMatch(m){
  const l = m.last, open = m.st === 'pick' && !S.said.pick; $('rankT').textContent = m.st === 'join' && !m.n ? 'Opponent found' : 'Duel ' + (m.w[0] + m.w[1] + 1);
  const side = (id, name, o) => { const b = $(id); b.textContent = ''; const t = el('b', name); if (id === 'rkZ') t.append(' ', el('span', null, 'foeBars')); b.append(t, el('small', who(o))); }; side('rkA', 'You', m.me); side('rkZ', m.opp.name, m.opp); foeBars(); $('rkS').textContent = m.w[0] + ' : ' + m.w[1]; $('rkS').setAttribute('aria-label', 'You ' + m.w[0] + ', ' + m.opp.name + ' ' + m.w[1]);
  $('rkL').textContent = l ? (l.won === null ? '' : l.won ? 'You won the last duel. ' : 'You lost the last duel. ') + (HOW[l.how] || '') : m.rated ? '' : 'You two have played three rated matches today. This one is only for honor.';
  markPick('rkPick', S.pick); for (const b of $('rkPick').children) b.disabled = !open; $('rkPick').hidden = $('rkGun').hidden = $('rkBody').hidden = m.st === 'join'; gunRow($('rkGun'), S.pick, null, !open); $('rkBody').textContent = body(S.pick);
  $('rkReady').hidden = m.st === 'join'; $('rkReady').disabled = !open; $('rkReady').textContent = S.said.pick ? 'Locked in' : 'Lock in'; waitText(m);
}
const TABS = {board:'Ladder', mine:'Your matches', rules:'How it works'};
function tabs(){ for (const b of $('rkTabs').children){ const on = b.dataset.k === S.tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; } const box = $('rkB'); box.textContent = ''; box.scrollTop = 0; ({board, mine, rules})[S.tab](box); }
function rules(box){
  const r = S.ranks; if (r){ const l = el('ol', null, 'recL'); r.forEach(([n, name], i) => { const li = el('li', null, S.me && S.me.rank === name ? 'me' : ''), s = el('span'); s.append(el('b', name)); li.append(s, el('small', n ? n + ' and up' : 'Below ' + r[i - 1][0])); l.append(li); }); box.append(l); }
  for (const t of ['Everybody starts at 1200. After five matches, against at least two different people, you get a rank and a place on the ladder. Your chess ratings are not touched.',
    'Leaving, or being away for more than 30 seconds, loses the match. Reloading during a duel loses that duel. Esc does not stop anything.', 'Three matches a day against the same person count. After that you two play for honor.', 'If the two computers do not agree who won, the duel is fought again. If it happens twice, the match counts for nobody. When that happens with three different people in a week, ranked closes for you for a day.']) box.append(el('p', t));
}
function mine(box){
  if (guest()) return void box.append(el('p', 'Your last ten matches show up here. Right now that is a list of nobody, against nobody.')); const l = S.me && S.me.games || [], o = el('ol', null, 'recL'); if (!l.length) return void box.append(el('p', S.me && !S.me.error ? 'No matches yet. Undefeated, technically.' : ''));
  for (const g of l){ const li = el('li'), s = el('span'); s.append(el('b', g.name), el('small', new Date(g.at).toLocaleDateString(undefined, {month:'short', day:'numeric'}))); li.append(s, el('small', (g.won == null ? 'No result' : g.won ? 'Won' : 'Lost') + ' ' + g.me + ' : ' + g.opp), el('strong', g.d == null ? '\u2013' : (g.d > 0 ? '+' : '') + g.d)); o.append(li); } box.append(o);
}
async function board(box){
  const top = el('div', null, 'seg'), list = el('ol', null, 'recL'), foot = el('div', null, 'recF'); top.setAttribute('role', 'group'); top.setAttribute('aria-label', 'Who');
  for (const [k, t] of [['all', 'Everyone'], ['friends', 'Friends']]){ const b = button(t, () => { S.scope = k; tabs(); }); b.setAttribute('aria-pressed', S.scope === k); top.append(b); } top.hidden = guest(); list.append(el('li', 'Looking\u2026')); box.append(top, list, foot);
  let r; try { r = await api('/api/leaderboard?type=duel&scope=' + (guest() ? 'all' : S.scope)); } catch (e){ if (list.isConnected){ list.textContent = ''; list.append(el('li', e.message)); } return; } if (r.ranks && !S.ranks){ S.ranks = r.ranks; paint(); } if (!list.isConnected) return; list.textContent = '';
  if (!r.rows.length) list.append(el('li', 'Nobody has a rank yet. The first one here is number one, however bad.'));
  for (const x of r.rows){ const li = el('li', null, x.me ? 'me' : ''), n = el('span'); n.append(el('b', cleanName(x.name) + (x.me ? ' (you)' : '')), el('small', x.rank)); li.append(el('i', x.place), n, el('small', x.w + ' of ' + x.n + ' won'), el('strong', x.value)); list.append(li); }
  if (guest()) return void foot.append(el('p', 'Only players who chose to be on the leaderboards are listed.', 'note'));
  foot.append(el('p', r.on ? 'Everybody can see you on the leaderboards.' : 'Only you and your friends can see you here.', 'note'), button(r.on ? 'Hide me' : 'Let everybody see me', async e => { e.target.disabled = true; try { await api('/api/progress/board', 'POST', {on:!r.on}); } catch (x){ return toast(x.message); } if (S.tab === 'board') tabs(); }));
}
export function rankSetup(){
  const p = lsRead(PICK, 'q'); if (Object.hasOwn(NAMES, p)) S.pick = p;
  for (const k in TABS){ const b = button(TABS[k], () => { S.tab = k; tabs(); }); b.dataset.k = k; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'rkB'); $('rkTabs').append(b); }
  $('rkTabs').onkeydown = e => { const d = {ArrowRight:1, ArrowLeft:-1}[e.key]; if (!d) return; e.preventDefault(); const l = [...$('rkTabs').children], n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; n.click(); n.focus(); };
  pieceRow('rkPick', 'pnbrqk', t => { S.pick = t; if (S.m) paintMatch(S.m); });
  $('rkGo').onclick = find; $('rkNo').onclick = closeRanked; $('rkReady').onclick = lock; $('rkLeave').onclick = rankLeave; $('rkWarm').onclick = () => { $('rank').hidden = true; startRange(); };
  setInterval(() => {
    if (S.search && net){ S.search = 0; say('stop'); }   // went off with a friend
    if (S.search && $('rank').hidden && mode === 'board') { $('rank').hidden = false; paint(); }   // back from practice
    clock();
  }, 250);
}
