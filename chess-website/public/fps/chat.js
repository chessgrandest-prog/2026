import { $, mode, net, cfg, sfx, lsRead, lsWrite, letGo, myName } from './game.js';
import { cupOn, cupIn } from './cup.js'; import { room as crowd, teamGame, sideColor, watching } from './ffa.js'; import { TEAMS } from './colors.js'; import { named } from './badge.js';
/* FPS Chess, typed chat with real people: in free-for-all and team matches (lobby, match and afterwards), in duels with a friend
   and in online games of chess, there also between the moves. The rules are those of the
   chat on the main site (js/core/chat.js): 200 characters, nothing invisible, floods are dropped, and "chat" there has to be on "full".

   Two players: {t:'chat', x: text}, straight to the other one. Below, that is a room with two seats, and you are its host (pair).
   Everyone: a guest sends {t:'chat', x: text} to the host, and the host passes it on as {t:'chat', i: seat, x}.
   Team:     must never reach a computer of the other team, and the host's computer is one. So with the host on your team it goes
             through the host (m:1), and otherwise straight to your teammates. For that the host tells every guest who their
             teammates are ({t:'mates', l:[[seat, peer id]]}), and those connect to each other.
   Watchers: they get what is meant for everyone, and can talk to everyone between matches (i:-1 and n: their name). During a match they see
             where everybody is, so then the host throws away whatever they send, and nobody has a line to them that goes around the host. */
const MOST = 200, KEEP = 100, FADE = 9000, WAIT = 500, MUTED = 'chessfile.fpsmute';
export const clean = t => String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MOST);
let was = null, msgs = [], links = new Map(), mates = [], to = 'team', typing = false, stage = '', sent = 0, quiet = new Set(), people = '';

let duo = null, folded = null, unread = 0;
const pair = n => ({pair:true, net:n, host:true, me:0, seats:[{name:myName() || 'You', tm:0}, {get name(){ return n.opp || 'Your friend'; }, tm:1, c:{send:m => n.send({t:'chat', x:m.x})}}]});
function room(){ const r = crowd(); if (r) return r; if (!net || (!net.c && (!duo || duo.net !== net))) return null; if (!duo || duo.net !== net) duo = pair(net); return duo; }

/* ---------- what a player wants to see ---------- */
const site = () => { const o = lsRead('chessfile.settings', {}); return !o || !o.chat || o.chat === 'full'; };
const wants = () => site() ? cfg.typed : 'off';                                  // 'all', 'team' or 'off'
const saved = () => { const l = lsRead(MUTED, []); return Array.isArray(l) ? l.filter(x => typeof x === 'string') : []; };
const guest = n => /^(guest \d|your friend$)/i.test(n) || !n;                                   // these names are given out again and again
export function muted(i){ const s = room() && room().seats[i]; return !!s && !s.bot && quiet.has(s.name.toLowerCase()); }
export function hears(i){ const w = wants(), r = room(); return w !== 'off' && !muted(i) && (w !== 'team' || (teamGame() && !!r && !!r.seats[i] && !!r.seats[r.me] && r.seats[i].tm === r.seats[r.me].tm)); }   // may the words of this seat be shown? For the names of guns
function mute(i, on){
  const s = room().seats[i], n = s.name.toLowerCase(); if (on) quiet.add(n); else quiet.delete(n);
  if (!guest(n)) lsWrite(MUTED, [...saved().filter(x => x !== n), ...(on ? [n] : [])].slice(-50)); info(on ? s.name + ' is muted. They won\u2019t know.' : s.name + ' can be heard again.');
}
const others = () => room().seats.map((s, i) => [s, i]).filter(([s, i]) => s && !s.bot && !s.fresh && i !== room().me && s.name);
const lookers = () => (room().crowd || []).slice(watching() ? 1 : 0), hushed = () => watching() && room().on;   // hushed: watchers, while a match runs
const usable = () => { fresh(); const w = wants(); return !!room() && w !== 'off' && (w !== 'team' || (teamGame() && !watching())) && (!room().pair || !!net.c) && (others().length > 0 || lookers().length > 0); };
const channel = () => !teamGame() || watching() ? 'all' : wants() === 'team' ? 'team' : to;

/* ---------- sending ---------- */
function fresh(){ const r = room(); if (r === was) return; was = r; msgs = []; mates = []; sent = unread = 0; folded = null; to = 'team'; quiet = new Set(saved()); for (const c of links.values()) try { c.close(); } catch (e){} links = new Map(); if (r && !r.host && r.peer) r.peer.on('connection', c => hold(c, r)); $('chatL').textContent = ''; }
function say(text){
  const r = room(), x = clean(text), now = performance.now(); if (!x || !usable()) return !x; const cmd = /^\/(un)?mute\s+(.+)$/i.exec(x);
  if (cmd){ const hit = others().find(([s]) => s.name.toLowerCase().startsWith(cmd[2].toLowerCase())); const w = hit ? null : lookers().find(n => n.toLowerCase().startsWith(cmd[2].toLowerCase())); if (hit) mute(hit[1], !cmd[1]); else if (w){ if (cmd[1]) quiet.delete(w.toLowerCase()); else quiet.add(w.toLowerCase()); info(w + (cmd[1] ? ' can be heard again.' : ' is muted. They won\u2019t know.')); } else info('Nobody here is called ' + cmd[2] + '.'); return true; }
  if (hushed()){ info('Watchers can talk again when the match is over.'); return true; }
  if (now - sent < WAIT) return false; sent = now; const me = r.seats[r.me], team = channel() === 'team', all = others();
  if (!team){ if (r.host) pass(r.me, x, false); else r.c.send({t:'chat', x}); }
  else if (r.host) pass(r.me, x, true);
  else if (r.seats[r.hs || 0] && r.seats[r.hs || 0].tm === me.tm) r.c.send({t:'chat', x, m:1});
  else { const lost = mates.filter(([, id]) => { const c = links.get(id); if (!c || !c.open) return true; try { c.send({t:'chat', x}); } catch (e){ return true; } }); if (lost.length) info('No direct line to ' + lost.map(([i]) => r.seats[i] ? r.seats[i].name : 'somebody').join(' and ') + ', so they did not get this.'); }
  if (team && !all.some(([s]) => s.tm === me.tm)) info('Only bots on your team. They nod politely.'); show(r.me, x, team); if (all.some(([, j]) => deaf(r.me, j)) && r.told !== r.M){ r.told = r.M; info('Whoever is still fighting can\u2019t read this. No coaching.'); } return true;
}
const deaf = (i, j) => cupOn() && room().on && !cupIn(i) && cupIn(j);   // the Duel cup: whoever is out sees both of them, so whoever is still fighting reads nothing of theirs
function pass(i, x, team, w){ const r = room(), s = r.seats[i]; if (!team) for (const q of r.watch || []) if (q !== w && !q.fresh) try { q.c.send({t:'chat', i, x, m:0, n:w ? w.name : ''}); } catch (e){} r.seats.forEach((q, j) => { if (q && q.c && !q.fresh && j !== i && !deaf(i, j) && (!team || q.tm === s.tm)) try { q.c.send({t:'chat', i, x, m:team ? 1 : 0, n:w ? w.name : ''}); } catch (e){} }); }
const calm = (l, now) => { while (l.length && now - l[0] > 5000) l.shift(); return l.length < 10 && l.push(now); };   // ten in five seconds is a flood
export function hostGot(i, m){   // host: seat i typed something
  fresh(); const r = room(), s = r.seats[i], x = typeof m.x === 'string' ? clean(m.x) : ''; if (!s || s.fresh || !x || !calm(s.typed = s.typed || [], Date.now())) return; const team = !!m.m; if (team && (!teamGame() || r.seats[r.me].tm !== s.tm)) return;
  pass(i, x, team); if (!deaf(i, r.me)) show(i, x, team);
}
export function watchGot(w, m){   // host: a watcher typed something. Only between matches, see fromWatcher() in ffa.js
  fresh(); const x = typeof m.x === 'string' ? clean(m.x) : ''; if (w.fresh || room().on || !x || !calm(w.typed = w.typed || [], Date.now())) return; pass(-1, x, false, w); show(-1, x, false, w.name);
}
export function guestGot(m){ fresh(); if (typeof m.x === 'string' && Number.isInteger(m.i)) show(m.i, clean(m.x), !!m.m, clean(m.n).slice(0, 24)); }

/* ---------- straight lines between teammates, when the host is on the other team ---------- */
export function hostMates(){   // host: called whenever a seat or a team changed
  const r = room(); if (!r || !r.host) return; const mine = r.seats[r.me] ? r.seats[r.me].tm : 0;
  r.seats.forEach((s, i) => { if (!s || !s.c || s.fresh) return; const l = teamGame() && s.tm !== mine ? r.seats.map((q, j) => [q, j]).filter(([q, j]) => q && q.c && !q.fresh && j !== i && q.tm === s.tm && q.c.peer).map(([q, j]) => [j, q.c.peer]) : [], k = JSON.stringify(l); if (k !== (s.mates || '[]')){ s.mates = k; s.c.send({t:'mates', l}); } });
}
export function guestMates(m){
  fresh(); const r = room(), me = r.peer && r.peer.id; mates = (Array.isArray(m.l) ? m.l : []).filter(x => Array.isArray(x) && x[0] >= 0 && x[0] < 8 && typeof x[1] === 'string' && x[1] !== me).slice(0, 7);
  for (const [id, c] of links) if (!mates.some(x => x[1] === id)){ links.delete(id); try { c.close(); } catch (e){} }
  for (const [, id] of mates) if (me && me < id && !links.has(id)) try { hold(r.peer.connect(id), r); } catch (e){}   // one of the two makes the call
}
function hold(c, r){
  if (c && c.metadata && c.metadata.back) return;   // not for the chat, see takeover.js
  if (!c || room() !== r || links.size > 15) return void (c && c.close()); const old = links.get(c.peer); if (old && old !== c && old.open) return c.close(); links.set(c.peer, c); const got = [];
  c.on('data', m => { const seat = mates.find(x => x[1] === c.peer); if (room() !== r || !seat || !m || m.t !== 'chat' || typeof m.x !== 'string' || !calm(got, Date.now())) return; const x = clean(m.x); if (x) show(seat[0], x, true); });
  const gone = () => { if (links.get(c.peer) === c) links.delete(c.peer); }; c.on('close', gone); c.on('error', gone);
}

/* ---------- on the screen ---------- */
const line = (...kids) => { const li = document.createElement('li'), l = $('chatL'); li.append(...kids); li.dataset.at = performance.now(); l.append(li); while (l.children.length > KEEP) l.firstChild.remove(); l.scrollTop = l.scrollHeight; return li; };
const info = t => { line(t).className = 'info'; };
function show(i, x, team, name){   // i: -1 is a watcher, and then name says who
  const r = room(), own = r && i === r.me && !(i < 0 && name), s = i < 0 ? {name:own ? 'You' : name} : r && r.seats[i], w = wants(); if (!r || !s || !s.name || !x || w === 'off' || (w === 'team' && !team) || (!own && (i < 0 ? quiet.has(name.toLowerCase()) : muted(i)))) return;
  const b = document.createElement('b'); b.textContent = own && r.pair ? 'You' : s.name + (i < 0 ? ' (watching)' : own ? ' (you)' : ''); named(b, s.name); b.style.color = r.pair ? TEAMS[i].col : sideColor(i); const tag = document.createElement('small'); tag.textContent = teamGame() ? (team ? 'Team ' : 'All ') : ''; line(tag, b, ' ' + x); if (!own){ sfx.chat(); if (folded) unread++; }
}
export const chatting = () => stage === 'free' && document.activeElement === $('chatIn');   // then nothing else may take the keyboard away
export function openChat(everyone){   // Enter during a match is for your team, Shift and Enter for everyone. Also while you wait to come back
  if (!usable()) return false; if (hushed()) return info('Watchers can talk again when the match is over.'), true; to = everyone ? 'all' : 'team'; letGo(); typing = true; tick(); $('chatIn').focus(); return true;
}
function close(){ if (!typing) return; typing = false; to = 'team'; $('chatIn').blur(); tick(); }
function label(){ const team = channel() === 'team', b = $('chatTo'); b.hidden = !teamGame() || watching(); b.disabled = wants() === 'team'; b.textContent = team ? 'Team' : 'Everyone'; b.className = team ? 'team' : ''; b.setAttribute('aria-label', 'Talking to ' + (team ? 'your team' : 'everyone') + (b.disabled ? '' : '. Press to change')); $('chatIn').placeholder = stage === 'match' && teamGame() && !b.disabled ? to === 'team' ? 'To your team. Tab: everyone' : 'To everyone. Tab: your team' : room().pair ? 'Enter to talk, also mid-duel' : 'Say something'; }
function tick(){
  const box = $('chat'); fresh(); const on = usable() && $('set').hidden, lobby = !$('ffa').hidden, now = on ? lobby || !$('ov').hidden || (room().pair && mode === 'board') ? 'free' : mode === 'duel' ? 'match' : '' : ''; if (now !== stage){ stage = now; typing = false; $('chatIn').blur(); $('chatL').scrollTop = 1e6; } box.hidden = !stage; if (!stage) return;
  const free = stage === 'free'; if (folded === null) folded = !!room().pair && innerWidth < 1000; const shut = free && folded && !!room().pair; if (!shut) unread = 0; box.className = shut ? 'shut' : free ? 'free' : typing ? 'typing' : ''; $('chatF').hidden = shut || !free && !typing || hushed(); label();   // on a small screen it starts as a button
  const m = $('chatMin'); m.hidden = !free || !room().pair; const mt = shut ? 'Chat' + (unread ? ' (' + unread + ' new)' : '') : 'Hide chat'; if (m.textContent !== mt) m.textContent = mt; m.setAttribute('aria-expanded', !shut);
  const card = lobby && innerWidth < 1330 ? $('ffa').querySelector('.card') : document.body; if (box.parentNode !== card){ if (card === document.body) card.append(box); else card.insertBefore(box, card.lastElementChild); }   // no room next to a wide lobby on a narrow screen
  const t = performance.now(); for (const li of $('chatL').children) li.classList.toggle('old', !free && !typing && t - li.dataset.at > FADE);
  const l = free ? others() : [], k = JSON.stringify(l.map(([s, i]) => [i, s.name, muted(i)])); if (k === people) return; people = k; const p = $('chatP'); p.textContent = ''; for (const [s, i] of l){ const b = document.createElement('button'), off = muted(i); b.type = 'button'; b.textContent = (off ? 'Unmute ' : 'Mute ') + s.name; b.onclick = () => { mute(i, !off); tick(); }; p.append(b); }
}
export function chatReady(){
  const box = $('chatIn'), send = () => { if (!say(box.value)) return; box.value = ''; if (stage === 'match') close(); }; $('chatF').onsubmit = e => e.preventDefault();
  box.onkeydown = e => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Escape') close(); if (e.key === 'Enter'){ e.preventDefault(); if (e.repeat) return; const kept = to; if (e.shiftKey) to = 'all'; send(); to = kept; label(); } if (e.key === 'Tab' && stage === 'match'){ e.preventDefault(); swap(); } }; box.onblur = () => { if (typing) close(); };
  const swap = () => { if (teamGame() && wants() === 'all'){ to = to === 'team' ? 'all' : 'team'; label(); } }; $('chatTo').onclick = () => { swap(); box.focus(); };
  for (const t of ['mousedown', 'contextmenu']) addEventListener(t, e => { if (typing && !$('chat').contains(e.target)){ e.preventDefault(); e.stopImmediatePropagation(); } }, true);   // a click while typing is not a shot
  $('chatMin').onclick = () => { folded = !folded; tick(); if (!folded){ $('chatL').scrollTop = 1e6; box.focus(); } };
  addEventListener('keydown', e => { if (e.key !== 'Enter' || e.repeat || stage !== 'free' || (e.target !== document.body && e.target.id !== 'c')) return; e.preventDefault(); folded = false; tick(); box.focus(); });   // when no button has the keyboard
  setInterval(tick, 200);
}
