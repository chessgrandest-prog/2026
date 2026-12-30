import * as THREE from 'three';
import { $, V3, clamp, NAMES, GLYPH, BOTS, EXTRA, STATS, NETV, NO_MOUSE, A, T, player, duel, mode, paused, cfg, cam, sfx, HUMAN, MAT, CODE_CHARS, mkFighter, phys, botThink, remoteUpdate, playerUpdate, ouch, spark, tracer, breakUp, ear, sees, enterMode, become, modeOver, leaveMode, lockPointer, showOv, hideOv, lsRead, lsWrite, pieceRow, markPick, loadout, setCfg, myPaint, myName, cleanName, isPiece, api, roomLink, fr, presence, net, openModes, chunks, PGEO, GEO, pickTheme, cast, keyName, FAR, ARMS, gunNo, gunOf, myGun, anyGun, pickGun, gunRow, body, announcer } from './game.js';
import { botGadget, ball } from './gadgets.js';
import { gift, handHurts, dropHand, stepHands, underHand, xray, HAND, SEE } from './streaks.js';
import { note } from './record.js';
import { hostGot, guestGot, hostMates, guestMates, openChat, muted } from './chat.js';
import { paintById } from './paint.js';
import { BIGS } from './bigmaps.js';
/* FPS Chess, everything with more than two: free-for-all, team deathmatch and flags, two to eight pieces in one arena. Nothing is rated. Beating real people gives a little XP (record.js).

   Everybody is connected to the one who made the room (the host), and nobody else. The host's computer runs the bots and keeps
   everyone's health and score; each player works out their own movement and what their own shots hit, and tells the host.
   The room has the same kind of code as a duel, so invites and links work the same way; the first message says what it is.

   host to guests:  lob: the lobby   fgo: a match starts   s: where everyone is and who fired, 20 times a second   said: a ping or a message for one team   chat, mates: see chat.js   kill, spawn, ow (you were hit), wall, nm (a seat changed hands), hand (a giant one comes down), fend
   guests to host:  hand: I want mine here   pk: my piece and its gun   tm: I want the other team   in: I am ready   st: where I am and what I fired   say: a ping or a message   hit, wall

   Why eight: the host sends everybody to everybody, so its upload grows with the square of the number of players.
   Measured with eight: about 0.2 Mbit/s up for the host, and 0.2 ms of work per frame for seven bots. Drawing the map costs far more than that. */
const KEY = 'chessfile.fpsffa', MAX = 8, SAFE = 1.6, COLOR = ['#5aa9e6', '#e8604f', '#68c46a', '#e6b13c', '#b184ec', '#4fd0c4', '#f08bc4', '#e9e3d2'];
const TEAMS = [{name:'Blue', col:'#5aa9e6'}, {name:'Red', col:'#e8604f'}];
const KINDS = {   // goal: the usual one. wait: seconds you stay dead
  ffa:{name:'Free-for-all', text:'Everyone against everyone.', goals:[5, 10, 15, 25], goal:10, unit:'kills', secs:480, wait:3},
  team:{name:'Team deathmatch', text:'Blue against red, most kills wins. You can\u2019t hit your own team.', goals:[25, 50, 100], goal:50, unit:'kills', secs:480, wait:3, teams:true},
  flags:{name:'Capture the flags', text:'Stand by a flag to raise it. At the top it is yours and earns points, until they pull it all the way down.', goals:[200, 400, 800], goal:400, unit:'points', secs:900, wait:4, teams:true, flags:true}
};
const BOTN = ['Gary', 'Bertha', 'Vlad', 'Pip', 'Duchess', 'Rocco', 'Olga', 'Kevin', 'Sir Loses', 'Mildred', 'Blunderbuss'];
const num = (v, a, b) => { v = +v; return isFinite(v) ? clamp(v, a, b) : 0; };
let R = null;   // the room: {host, code, peer, me: my seat, seats:[null or {name, t, tm: team, bot, c, k, d, q: flags raised, f, dead, wait, rx}], o: options, on: a match is running, M: the match}
let built = false, opts = null, myPiece = 'q';

/* ---------- the lobby ---------- */
export const ffaBusy = () => !!R, room = () => R, teamGame = () => !!R && !!KIND().teams, sideColor = i => colOf(i);   // the last three are for chat.js
const seatOf = o => ({name:'', t:'q', tm:0, bot:false, c:null, k:0, d:0, q:0, f:null, dead:true, wait:0, rx:Date.now(), g:0, st:0, hand:0, ...o});   // g: which gun, st: kills since the last death, hand: a giant one is waiting
const mapOk = k => Object.hasOwn(EXTRA, k) || Object.hasOwn(BIGS, k), nobody = () => Array(MAX).fill(null);
function cleanOpts(o){   // from the last visit, or from the host
  const kind = Object.hasOwn(KINDS, o.kind) ? o.kind : 'ffa', g = o.goals || {}, goals = {}; for (const k in KINDS) goals[k] = KINDS[k].goals.includes(g[k]) ? g[k] : KINDS[k].goal;
  return {kind, goals, size:Number.isInteger(o.size) && o.size >= 2 && o.size <= MAX ? o.size : 6, fill:o.fill !== false, lv:Object.hasOwn(BOTS, o.lv) ? o.lv : 'normal', ar:mapOk(o.ar) ? o.ar : 'any'};
}
function load(){ const o = lsRead(KEY, {}); opts = cleanOpts(o); myPiece = isPiece(o.t) ? o.t : 'q'; }
const keep = () => lsWrite(KEY, {...opts, t:myPiece});
const O = () => R && !R.host ? R.o || cleanOpts({}) : opts, KIND = () => KINDS[O().kind];
const inTeam = t => R.seats.filter(s => s && s.tm === t).length, folk = () => R.seats.filter(s => s && !s.bot).length;
const sizeNow = () => { const n = Math.max(O().size, folk()); return KIND().teams ? Math.min(MAX, n + n % 2) : n; };   // teams are even, and nobody is thrown out for making it smaller
const colOf = i => KIND().teams && R.seats[i] ? TEAMS[R.seats[i].tm].col : COLOR[i];
function level(){ if (!KIND().teams) return; const cap = sizeNow() / 2; for (const t of [0, 1]) for (let i = MAX - 1; i >= 0 && inTeam(t) > cap; i--) if (R.seats[i] && R.seats[i].tm === t) R.seats[i].tm = 1 - t; }   // nobody's team is too full
function swap(i){   // host: this one wants the other team
  const s = R.seats[i]; if (!s || R.on || !KIND().teams) return; if (inTeam(1 - s.tm) >= sizeNow() / 2){ R.msg = 'The ' + TEAMS[1 - s.tm].name.toLowerCase() + ' team is full. Somebody has to switch first, or make the teams bigger.'; return draw(); } s.tm = 1 - s.tm; lobby(); draw();
}
function build(){
  if (built) return; built = true; pieceRow('ffaMe', 'pnbrqk', t => { myPiece = t; keep(); if (!R) return; R.seats[R.me].t = t; if (R.host) lobby(); else R.c.send({t:'pk', p:t, g:gunOf(t)}); draw(); });
  for (const k in KINDS){ const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = KINDS[k].name; b.setAttribute('role', 'radio'); b.onclick = () => { if (!R || !R.host) return; opts.kind = k; keep(); lobby(); draw(); }; $('ffaKind').append(b); }
  $('ffaKind').onkeydown = e => { const d = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[e.key]; if (!d || !R || !R.host) return; e.preventDefault(); const all = [...$('ffaKind').children], n = all[(all.indexOf(document.activeElement) + d + all.length) % all.length]; n.click(); n.focus(); };
  $('ffaFill').add(new Option('Bots', 1)); $('ffaFill').add(new Option('Stay empty', 0)); for (const k in BOTS) $('ffaLv').add(new Option(BOTS[k].name, k));
  $('ffaAr').add(new Option('Surprise me', 'any')); for (const [n, list] of [['Big', Object.entries(BIGS).map(([k, m]) => [k, m.name])], ['Small', Object.entries(EXTRA)]]){ const g = document.createElement('optgroup'); g.label = n; for (const [k, t] of list) g.append(new Option(t, k)); $('ffaAr').add(g); }
  const ch = (id, f) => { $(id).onchange = e => { f(e.target.value); keep(); lobby(); draw(); }; }; ch('ffaGoal', v => { opts.goals[opts.kind] = +v; }); ch('ffaSize', v => { opts.size = +v; }); ch('ffaFill', v => { opts.fill = v === '1'; }); ch('ffaLv', v => { opts.lv = v; }); ch('ffaAr', v => { opts.ar = v; });
  $('ffaGo').onclick = begin; $('ffaNo').onclick = () => { leaveFfa(); openModes(); };
}
export function openFfa(){
  if (mode !== 'board' || net || NO_MOUSE) return; load(); build();
  R = {host:true, code:'', me:0, seats:[seatOf({name:myName() || 'Host', t:myPiece}), ...nobody().slice(1)], on:false, msg:'Start right away with bots, or open the room and wait for friends.'};
  draw(); $('ffa').hidden = false; $('ffaGo').focus();
}
function openRoom(then){
  const r = R; if (r.peer) return then && then(); const code = Array.from({length:5}, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(''), p = r.peer = new Peer('fpschess-' + code); r.msg = 'Opening the room\u2026'; draw();
  p.on('open', () => { if (R !== r) return; r.code = code; r.msg = 'The room is open. Friends join with the code, the link or an invite.'; draw(); if (then) then(); });
  p.on('disconnected', () => { if (R === r) try { p.reconnect(); } catch (e){} });
  p.on('error', e => { if (R !== r) return; if (!r.code){ r.peer = null; if (e.type === 'unavailable-id') return openRoom(then); r.msg = 'Could not open the room (' + e.type + '). Bots are still up for it.'; draw(); } });
  p.on('connection', c => { const go = () => { if (R === r) knock(c); else c.close(); }; if (c.open) go(); else c.on('open', go); });
}
function knock(c){   // somebody wants in
  let free = -1, tm = inTeam(1) < inTeam(0) ? 1 : 0, old = null;
  if (R.on){ const crowd = [0, 1].map(t => R.seats.filter(s => s && !s.bot && s.tm === t).length), bots = R.seats.filter(s => s && s.bot).sort((a, b) => crowd[a.tm] - crowd[b.tm]); if (bots[0]){ old = bots[0]; free = R.seats.indexOf(old); } }   // during a match a bot makes room, on the team with fewer people
  if (free < 0) free = R.seats.indexOf(null); if (free < 0){ c.send({t:'go', ffa:1, full:1}); return setTimeout(() => c.close(), 800); }
  const s = seatOf({name:'Joining\u2026', c, fresh:true, tm:old ? old.tm : tm, k:old ? old.k : 0, d:old ? old.d : 0, q:old ? old.q : 0}); if (old) clearBody(old); R.seats[free] = s; if (old) seated(free, old.name + ' makes room for somebody.'); lobby(); draw(); c.send({t:'go', gid:'', u:myName(), v:NETV, duel:1, ffa:1});
  const r = R, mine = () => R === r && r.seats[free] === s, gone = () => { if (mine()) dropSeat(free); };
  c.on('data', m => { if (mine() && m && typeof m === 'object'){ s.rx = Date.now(); fromGuest(free, s, m); } }); c.on('close', gone); c.on('error', gone);
}
function dropSeat(i){
  const s = R.seats[i]; if (!s) return; R.seats[i] = null; if (s.f) clearBody(s); try { s.c && s.c.close(); } catch (e){}
  if (!R.on || !duel || duel.over){ if (!s.fresh) R.msg = s.name + ' left.'; return lobby(), draw(); }
  if (opts.fill){ const b = R.seats[i] = seatOf({name:botName(), t:s.t, tm:s.tm, bot:true, in:true, k:s.k, d:s.d, q:s.q, wait:1}); seated(i, (s.fresh ? '' : s.name + ' left. ') + b.name + ' takes over.'); }
  else { seated(i, s.fresh ? '' : s.name + ' left.'); const l = R.seats.filter(x => x && x.in); if (KIND().teams ? new Set(l.map(x => x.tm)).size < 2 : l.length < 2) finish(); }
}
function seated(i, x){ const s = R.seats[i]; all({t:'nm', i, f:s && !s.fresh ? face(s) : 0, x}, s); if (x) feed(x); rows(); hostMates(); }   // during a match: somebody else sits here now
const all = (m, not) => { for (const s of R.seats) if (s && s.c && s !== not) try { s.c.send(m); } catch (e){} };
const face = s => s && {n:s.name, p:s.t, m:s.tm, b:s.bot ? 1 : 0, k:s.k, d:s.d, q:s.q}, faces = () => R.seats.map(s => s && s.fresh ? null : face(s));
function lobby(){ if (!R || !R.host) return; if (!R.on) level(); R.seats.forEach((s, i) => { if (s && s.c && !s.fresh) s.c.send({t:'lob', me:i, seats:faces(), o:opts, on:R.on ? 1 : 0}); }); hostMates(); }
export function ffaJoined(c, p, code, host, v){   // we came in through somebody's code
  if (NO_MOUSE){ try { p.destroy(); } catch (e){} return showOv('A mouse is needed', 'Free-for-all is all aiming, and there are no dice for this many.', 'Back to the board', hideOv); }
  load(); build(); $('modes').hidden = $('surv').hidden = true; hideOv(); const r = R = {host:false, code, peer:p, c, me:-1, seats:nobody(), on:false, hostName:host || 'The host', rx:Date.now(), msg:'You are in. The host starts the match.'};
  const lost = () => { if (R === r) hostGone(); }; c.on('data', m => { if (R === r && m && typeof m === 'object'){ r.rx = Date.now(); fromHost(m); } }); c.on('close', lost); c.on('error', lost);
  if (v !== NETV) return hostGone('Different versions'); c.send({t:'pk', p:myPiece, g:gunOf(myPiece), w:myPaint()}); draw(); $('ffa').hidden = false;
}
function hostGone(why){
  const n = R.hostName, playing = !!duel; leaveFfa(); if (playing && duel) leaveMode();
  showOv(why || n + ' left', why ? 'Both of you should reload the page, then try again.' : 'The room went down with its host.', 'Back to the board', hideOv);
}
export function leaveFfa(){   // close the room, or leave it
  if (!R) return; tally(); const r = R; R = null; $('ffa').hidden = true; if (r.host) for (const s of r.seats) if (s && s.c) try { s.c.send({t:'bye'}); } catch (e){}
  if (!r.host) try { r.c.send({t:'bye'}); } catch (e){} const p = r.peer; if (p) setTimeout(() => { try { p.destroy(); } catch (e){} }, 400);
}
setInterval(() => {   // still there?
  if (!R) return; const now = Date.now(); if (R.host){ all({t:'ka'}); R.seats.forEach((s, i) => { if (s && s.c && now - s.rx > 15000) dropSeat(i); }); } else { try { R.c.send({t:'ka'}); } catch (e){} if (now - R.rx > 15000) hostGone(); }
}, 5000);
function draw(){
  if (!R) return; const o = O(), K = KIND(), n = sizeNow(), el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; }, btn = (x, f) => { const b = el('button', x); b.type = 'button'; b.onclick = f; return b; };
  $('ffaT').textContent = K.name; $('ffaMsg').textContent = !R.host && R.on ? 'A match is running.' : R.msg; $('ffaKindT').textContent = K.text; markPick('ffaMe', myPiece); gunRow($('ffaGun'), myPiece, () => { if (R && !R.host) R.c.send({t:'pk', p:myPiece, g:gunOf(myPiece)}); }); $('ffaMeT').textContent = body(myPiece) + '. You can change it whenever you are dead, so soon.';
  for (const b of $('ffaKind').children){ const on = b.dataset.k === o.kind; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; b.disabled = !R.host && !on; }
  const box = $('ffaSeats'), seat = (i, tm) => {   // one place at the table. i: who sits there, or -1
    const s = R.seats[i], d = el('div', null, s ? '' : 'free'), g = el('i', (s ? GLYPH[s.t] : GLYPH.p) + '\uFE0E'), t = el('span', s ? s.name + (i === R.me ? ' (you)' : '') : o.fill ? 'Bot' : 'Empty'), c = tm != null ? TEAMS[tm].col : s ? COLOR[i] : 'var(--line)'; d.style.setProperty('--k', c); if (s || tm != null) g.style.color = c; g.setAttribute('aria-hidden', 'true');
    t.append(el('small', s ? NAMES[s.t] : o.fill ? BOTS[o.lv].name : 'Waiting for someone')); d.append(g, t); if (tm != null && s && !s.fresh && !R.on && (R.host || i === R.me)){ const b = btn('Switch', () => R.host ? swap(i) : R.c.send({t:'tm'})); b.setAttribute('aria-label', 'Move ' + s.name + ' to the ' + TEAMS[1 - tm].name.toLowerCase() + ' team'); d.append(b); } return d;
  };
  box.textContent = ''; box.style.setProperty('--n', K.teams ? n / 2 : n <= 4 ? n : Math.ceil(n / 2)); const ids = [...R.seats.keys()].filter(i => R.seats[i]);
  if (K.teams) for (const t of [0, 1]){ const l = ids.filter(i => R.seats[i].tm === t); for (let j = 0; j < n / 2; j++) box.append(seat(j < l.length ? l[j] : -1, t)); } else for (let j = 0; j < n; j++) box.append(seat(j < ids.length ? ids[j] : -1, null));
  const code = $('ffaCode'), friends = $('ffaFr'), people = folk(); code.textContent = friends.textContent = '';
  if (R.code){ code.append(el('span', 'Room code'), el('b', R.code)); if (R.host){ const b = btn('Copy link', () => { const done = t => { b.textContent = t; }; try { navigator.clipboard.writeText(roomLink(R.code)).then(() => done('Copied'), () => done(roomLink(R.code))); } catch (e){ done(roomLink(R.code)); } }); code.append(b); } }
  else if (R.host) code.append(btn('Open the room for friends', () => openRoom()));
  if (R.host && fr && people < MAX) for (const f of fr.friends.filter(f => presence.has(f.name.toLowerCase())).slice(0, 8)){ const b = btn('Invite ' + f.name, () => openRoom(() => { api('/api/invite', 'POST', {username:f.name, kind:'fps', code:R.code}).then(() => { if (R){ R.msg = 'Invited ' + f.name + '.'; draw(); } }, () => { if (R){ R.msg = 'The invite did not go through. Send the code instead.'; draw(); } }); })); friends.append(b); }
  const goal = $('ffaGoal'), size = $('ffaSize'); goal.textContent = size.textContent = ''; for (const g of K.goals) goal.add(new Option(g + ' ' + (g === 1 ? K.unit.slice(0, -1) : K.unit), g)); for (let i = 2; i <= MAX; i += K.teams ? 2 : 1) size.add(new Option(K.teams ? i / 2 + ' against ' + i / 2 : i, i));
  for (const q of $('ffaAr').querySelectorAll('option')) q.disabled = !!K.flags && q.value !== 'any' && !Object.hasOwn(BIGS, q.value);   // flags need a map that has them
  for (const [id, v] of [['ffaGoal', o.goals[o.kind]], ['ffaSize', n], ['ffaFill', o.fill ? 1 : 0], ['ffaLv', o.lv], ['ffaAr', K.flags && !Object.hasOwn(BIGS, o.ar) ? 'any' : o.ar]]){ $(id).value = v; $(id).disabled = !R.host || (id === 'ffaLv' && !o.fill); }
  const alone = !o.fill && (K.teams ? !inTeam(0) || !inTeam(1) : people < 2); $('ffaGo').hidden = !R.host; $('ffaGo').disabled = alone; $('ffaGo').textContent = alone ? 'Nobody to fight' : 'Start'; $('ffaNo').textContent = R.host ? 'Back' : 'Leave the room';
}
function toLobby(){ if (duel) leaveMode(); if (!R) return; $('ffa').hidden = false; draw(); }

/* ---------- a match ---------- */
let sendT = 0;
const botName = () => { const used = R.seats.map(s => s && s.name); return BOTN.filter(n => !used.includes(n)).sort(() => Math.random() - .5)[0] || 'Bot'; };
const mats = []; const matOf = c => mats[c] || (mats[c] = Object.assign(MAT.w.clone(), {color:new THREE.Color(c), roughness:.5, metalness:0}));
let lastMap = '';
function pickMap(){   // a big one for a crowd, and always when there are flags
  const K = KIND(), big = Object.keys(BIGS); if (opts.ar !== 'any' && (!K.flags || Object.hasOwn(BIGS, opts.ar))) return opts.ar;
  const l = K.flags || sizeNow() > 4 ? big : [...big, ...Object.keys(EXTRA)], q = l.filter(k => k !== lastMap); return lastMap = (q.length ? q : l)[Math.floor(Math.random() * (q.length || l.length))];
}
function begin(){   // the host starts
  if (!R || !R.host || (R.on && mode === 'duel' && !duel.over)) return; R.seats = R.seats.map(s => s && s.bot ? null : s); level(); const K = KIND();
  for (let i = 0, n = opts.fill ? sizeNow() - folk() : 0; i < MAX && n > 0; i++) if (!R.seats[i]){ R.seats[i] = seatOf({name:botName(), t:'pnbrqk'[Math.floor(Math.random() * 6)], bot:true, tm:inTeam(1) < inTeam(0) ? 1 : 0}); n--; }
  const l = R.seats.filter(s => s && !s.fresh); if (l.length < 2 || (K.teams && new Set(l.map(s => s.tm)).size < 2)) return;
  R.on = true; for (const s of R.seats) if (s) Object.assign(s, {k:0, d:0, q:0, st:0, hand:0, dead:true, wait:0, in:s.bot || !s.c, f:null, safe:0});
  const g = R.g = {t:'fgo', seed:Math.floor(Math.random() * 1e9), theme:pickMap(), goal:opts.goals[opts.kind], o:opts};
  R.seats.forEach((s, i) => { if (s && s.c && !s.fresh) s.c.send({...g, seats:faces(), sc:[0, 0], me:i}); }); arena(g); lockPointer(); R.seats.forEach((s, i) => { if (s && s.in) rise(i); });
}
function lateTo(i){   // host: somebody comes in during a match, and gets to see how things stand
  const s = R.seats[i], M = R.M; seated(i, s.name + ' joined.'); s.dead = true; s.in = false; s.c.send({...R.g, seats:faces(), sc:M.sc, me:i});
  R.seats.forEach((q, j) => { if (q && q.f && !q.dead) s.c.send({t:'spawn', i:j, x:q.f.pos.x, z:q.f.pos.z, yaw:q.f.yaw, p:q.t, g:q.f.g}); }); M.sent = '';
}
function arena(g){
  const K = KIND(), me = R.seats[R.me]; $('ffa').hidden = true; R.M = {K, goal:g.goal, left:K.secs, sayT:0, killer:null, sc:(g.sc || [0, 0]).slice(), fl:[], out:[], seed:g.seed, my:{n:1, w:0, k:0, d:0, h:0, t:0}, by:{}, q0:me.q, marks:{}, menu:0, sight:0, lastK:-99, multi:0, dry:0, giftWas:''}; enterMode(ffa, {seed:g.seed, theme:g.theme}); R.seats.forEach(s => { if (s) s.f = null; });
  become(myPiece, 0, 0, 0); player.dead = true; swapRow(true); $('feed').textContent = ''; $('ammo').style.visibility = 'hidden'; for (const t of 'pnbrqk') chunks(PGEO[t] || GEO[t]); const far = A.half * .8; cam.position.set(far, far * .5, far); cam.rotation.set(-.35, Math.PI / 4, 0, 'YXZ');
  if (K.flags && A.big) R.M.fl = A.big.flags.map(([x, z], i) => ({n:LET[i], x, z, tm:-1, h:0, on:false, mesh:flagMesh(i, x, z)}));
  $('flags').textContent = $('flagT').textContent = ''; for (const f of R.M.fl){ const b = document.createElement('b'); b.textContent = f.n; $('flags').append(b); }
  say(K.teams ? 'You are on the ' + TEAMS[me.tm].name.toLowerCase() + ' team' : 'First to ' + g.goal, K.flags ? 'Stand by a flag to raise it. First to ' + g.goal + ' points.' : K.teams ? 'First to ' + g.goal + ' kills.' : 'Everyone against everyone.', 3.5); if (K.teams && cfg.chat) feed(keyName(cfg.keys.ping) + ' points at something, ' + keyName(cfg.keys.chat) + ' talks to your team'); if (R.seats.some(s => s && s !== me && !s.bot)) feed(K.teams ? 'Enter types to your team, Shift+Enter to everyone' : 'Enter opens the chat'); rows();
}
const say = (big, small = '', secs = 2, look = '') => { $('say').className = look; $('sayT').textContent = big; $('sayS').textContent = small; $('say').hidden = false; R.M.sayT = secs; };
function feed(t, col){ if (!R.M) return; const li = document.createElement('li'); li.textContent = t; if (col){ li.className = 'said'; li.style.setProperty('--k', col); } $('feed').append(li); while ($('feed').children.length > 5) $('feed').firstChild.remove(); setTimeout(() => li.remove(), 6000); }
function rows(){   // the score, best first
  const ol = $('rows'); ol.textContent = ''; if (!R || !R.M) return; const M = R.M, line = (c, cls, ic, name, v) => { const li = document.createElement('li'), g = document.createElement('i'), n = document.createElement('span'), b = document.createElement('b'); li.style.setProperty('--k', c); li.className = cls; g.textContent = ic; n.textContent = name; b.textContent = v; li.append(g, n, b); ol.append(li); };
  const l = R.seats.map((s, i) => [s, i]).filter(x => x[0] && !x[0].fresh).sort((a, b) => b[0].k - a[0].k || a[0].d - b[0].d), row = ([s, i]) => line(colOf(i), (i === R.me ? 'me' : '') + (s.dead ? ' off' : ''), GLYPH[s.t] + '\uFE0E', s.name, s.k);
  if (!M.K.teams) return l.forEach(row); for (const t of M.sc[1] > M.sc[0] ? [1, 0] : [0, 1]){ line(TEAMS[t].col, 'team', M.K.flags ? '\u2691' : '\u265A\uFE0E', TEAMS[t].name, Math.floor(M.sc[t])); ol.lastChild.dataset.t = t; l.filter(x => x[0].tm === t).forEach(row); }
}
const SPOTS = [[-9.6, -9.6], [9.6, 9.6], [-9.6, 9.6], [9.6, -9.6], [0, -10], [0, 10], [-10, 0], [10, 0], [-5, -10], [5, 10], [-10, 5], [10, -5]];
function spot(s){   // as far as possible from everybody who is out to get you. Teams start at home, and with flags they always come back there
  const M = R.M, team = M.K.teams, home = team && A.big && (M.K.flags || M.K.secs - M.left < 2), l = home ? A.big.home[s.tm] : A.big ? A.big.spots : SPOTS; let b = l[0], bs = -1e9;
  for (const p of l){ if (!A.nav.free(p[0], p[1])) continue; let d = home ? 9 : 26; for (const q of R.seats) if (q && !q.dead && q.f){ const e = Math.hypot(q.f.pos.x - p[0], q.f.pos.z - p[1]); if (!team || q.tm !== s.tm) d = Math.min(d, e); else if (e < 1.6) d -= 8; } if (team && !home && M.K.secs - M.left < 2) d += p[1] * (s.tm ? 2 : -2); d += Math.random() * 3; if (d > bs){ bs = d; b = p; } } return b;
}
function points(){ for (const li of $('rows').querySelectorAll('.team')){ const v = String(Math.floor(R.M.sc[+li.dataset.t])); if (li.lastChild.textContent !== v) li.lastChild.textContent = v; } }   // only the two numbers: with flags they change all the time
function swapRow(on){   // while you are down: the six pieces and their keys, and when you are back
  const box = $('swap'); box.hidden = !on; if (!on) return; if (!box.children.length){ for (const t of 'pnbrqk'){ const b = document.createElement('span'); b.dataset.t = t; b.append('pnbrqk'.indexOf(t) + 1 + ' ', Object.assign(document.createElement('i'), {textContent:GLYPH[t] + '\uFE0E'})); box.append(b); } box.append(document.createElement('p')); }
  for (const b of box.children) if (b.dataset.t) b.className = b.dataset.t === myPiece ? 'on' : ''; R.M.told = null; for (const o of cam.children) o.visible = false;
}
function clearBody(s){ if (s.f && A && s.f !== player) A.sc.remove(s.f.mesh, s.f.bub); s.f = null; }
function rise(i){ const s = R.seats[i], [x, z] = spot(s), yaw = Math.atan2(x, z), hp = STATS[s.t].hp; const g = s.bot ? anyGun(s.t) : i === R.me ? myGun(s.t) : gunNo(s.t, s.g), m = {t:'spawn', i, x, z, yaw, p:s.t, g, hp}; all(m); risen(m); }
function risen(m){   // somebody is (back) in the arena
  const s = R.seats[m.i]; if (!s || !A) return; clearBody(s); s.t = m.p; s.dead = false;
  if (m.i === R.me){ swapRow(false); myPiece = m.p; s.f = become(m.p, m.x, m.z, m.yaw, {g:m.g}); R.M.born = T; $('ammo').style.visibility = ''; $('say').hidden = true; if (!paused) lockPointer(); }
  else { s.f = mkFighter(m.p.toUpperCase(), false, m.x, m.z, m.yaw, s.paint || 'foe', {mat:matOf(colOf(m.i)), lv:s.bot ? BOTS[O().lv] : null, g:m.g}); s.f.mesh.position.set(m.x, 0, m.z); tag(s, m.i); if (!s.bot || !R.host) s.f.net = {pos:V3(m.x, 0, m.z), yaw:m.yaw, sh:0}; }
  s.f.seat = m.i; s.f.safeT = SAFE; spark(V3(m.x, 1, m.z), 0x8fd0ff); rows();
}
function tag(s, i){   // the name over a head. Walls hide it, except for your own team
  const mate = KIND().teams && s.tm === R.seats[R.me].tm, c = document.createElement('canvas'); c.width = 256; c.height = 48; const x = c.getContext('2d'); x.font = '600 30px Bahnschrift,"Segoe UI",system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 6; x.strokeStyle = '#000b'; x.strokeText(s.name, 128, 24, 250); x.fillStyle = colOf(i); x.fillText(s.name, 128, 24, 250);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const q = new THREE.Sprite(new THREE.SpriteMaterial({map:t, transparent:true, depthWrite:false, depthTest:!mate})); q.scale.set(1.7, .32, 1); q.position.y = s.f.h + .28; q.userData.keep = true; s.f.mesh.add(q);
}
function wound(by, i, dmg, head, how){   // how: 'cannon' or 'hand', nothing for a gun
    // host only: seat i was hit by seat by. Returns the health it has left
  const s = R.seats[i], b = R.seats[by]; if (!s || s.dead || !b || by === i || duel.over) return s ? 0 : 1; const f = s.f; if (R.M.K.teams && b.tm === s.tm) return f.hp; if (f.safeT > 0) return f.hp;
  f.hp -= f.shieldT > 0 || (f.net && f.net.sh) ? dmg * .4 : dmg; f.ai.foe = by; if (i === R.me) ouch(b.f || null, dmg); else if (s.c) s.c.send({t:'ow', by, d:dmg});
  if (f.hp <= 0){
    b.k++; s.d++; s.st = 0; let won = ''; if (how !== 'hand' && !b.dead){ won = gift(++b.st); if (won === 'h') b.hand = 1; } if (R.M.K.teams && !R.M.K.flags) R.M.sc[b.tm]++; if (b.f && !b.dead) b.f.hp = Math.min(b.f.max, b.f.hp + b.f.max * .35);   // a kill patches you up a little
    const m = {t:'kill', by, i, h:head ? 1 : 0, w:how || 0, r:won, st:b.st, k:b.k, d:s.d, sc:R.M.K.flags ? 0 : R.M.sc}; all(m); killed(m); s.wait = R.M.K.wait; if (!R.M.K.flags && (R.M.K.teams ? R.M.sc[b.tm] : b.k) >= R.M.goal) finish(); return 0;
  }
  return f.hp;
}
function killed(m){
  const s = R.seats[m.i], b = R.seats[m.by]; if (!s || !b || !s.f) return; s.dead = true; b.k = m.k; s.d = m.d; s.st = 0; b.st = num(m.st, 0, 999); if (m.r === 'h') b.hand = 1; if (Array.isArray(m.sc)) R.M.sc = m.sc.slice(0, 2); s.f.hp = 0; breakUp(s.f);
  if (m.by === R.me){ as().k++; R.M.my.k++; if (m.h) R.M.my.h++; } if (m.i === R.me){ as().d++; R.M.my.d++; }
  feed(b.name + (m.w === 'hand' ? ' flattened ' : m.w === 'cannon' ? ' shelled ' : m.h ? ' beheaded ' : ' captured ') + s.name); if (m.r === 'h' && m.by !== R.me) feed(b.name + ' has earned a giant hand');
  if (m.i === R.me){ R.M.killer = m.by; R.M.back = R.M.K.wait; swapRow(true); $('ammo').style.visibility = 'hidden'; const bd = R.seats[m.by]; embarrassed(m, bd) ? say('That was embarrassing', 'Captured by ' + bd.name + '.', R.M.K.wait, 'bad') : say('Captured by ' + bd.name, how(m, bd), R.M.K.wait); } else if (m.by === R.me) praise(m, s);
  if (R.host && R.M.K.teams && !b.bot && m.h && Math.random() < .3){ const l = R.seats.map((q, j) => j).filter(j => R.seats[j] && R.seats[j].bot && R.seats[j].tm === b.tm); if (l.length) botSays(l[Math.floor(Math.random() * l.length)], 4, 900); } else if (R.host && R.M.K.teams && s.bot && Math.random() < .06) botSays(m.i, 5, 900);
  rows();
}
const how = (m, b) => m.w === 'hand' ? 'With a hand. A very large one.' : m.w === 'cannon' ? 'With a cannon.' : 'With a ' + (b.f ? b.f.st.gun.toLowerCase() : NAMES[b.t].toLowerCase()) + '.';
const MULTI = ['', '', 'Double kill', 'Triple kill', 'Quadruple kill', 'Somebody stop them'], FAST = 4;   // FAST: seconds between two kills that still count as one go
function praise(m, s){   // you got somebody
  const M = R.M; sfx.down(); M.dry = 0; M.multi = T - M.lastK < FAST ? M.multi + 1 : 1; M.lastK = T; const n = Math.min(M.multi, 5), more = m.r === 's' ? 'You see everybody for a moment' : m.r === 'h' ? 'Aim at the floor and press ' + keyName(cfg.keys.hand) : '';
  if (m.r === 's') M.sight = SEE; if (m.r){ sfx.fanfare(4); say(m.r === 's' ? 'Three in a row' : 'Giant hand', more, 2.4, 'big'); announcer.speak(m.r === 's' ? 'Three in a row' : 'Give them a hand', {soon:true}); }
  else if (n > 1){ sfx.fanfare(n); say(MULTI[n], 'Captured ' + s.name, 1.7, 'big'); announcer.speak(MULTI[n], {soon:n > 2}); } else say('Captured ' + s.name, '', 1.1);
}
function embarrassed(m, b){   // you were got, and it was not your finest moment
  const M = R.M; M.dry++; const why = (player.t === 'q' && b.t === 'p' && !m.w) || M.dry === 4 || (T - (M.born || 0) < SAFE + 2.5 && !m.w); if (!why || T - (M.shame || -99) < 40) return false; M.shame = T; sfx.sad(); announcer.speak('That was embarrassing'); return true;
}
const as = () => R.M.by[player.t] = R.M.by[player.t] || {k:0, d:0, t:0};   // how you are doing as this piece
function tally(won, tie){   // your record. Once per match, also when you walk out of it
  const M = R && R.M, me = M && R.seats[R.me]; if (!me || M.noted || !duel || M.my.t < 15) return; M.noted = true; const main = Object.keys(M.by).sort((a, b) => M.by[b].t - M.by[a].t)[0], ps = {};
  for (const p in M.by) ps[p] = {n:p === main ? 1 : 0, w:p === main && won ? 1 : 0, k:M.by[p].k, d:M.by[p].d};   // the match counts for the piece you were longest
  const kind = Object.keys(KINDS).find(k => KINDS[k] === M.K), real = R.code && !tie && won !== undefined && R.seats.some(s => s && s !== me && !s.bot && !s.fresh && (!M.K.teams || s.tm !== me.tm));
  note(kind, {...M.my, w:won ? 1 : 0, f:Math.max(0, me.q - M.q0), s:duel.fired, l:duel.landed}, ps, real ? 'match-' + M.seed + '-' + R.code.toUpperCase() : null, !!won);
}
addEventListener('pagehide', () => tally());
const table = () => R.seats.filter(s => s && !s.fresh).sort((a, b) => (R.M.K.teams ? R.M.sc[b.tm] - R.M.sc[a.tm] || a.tm - b.tm : 0) || b.k - a.k || a.d - b.d);
function finish(){ if (duel.over) return; all({t:'fend', q:R.seats.map(s => s ? s.q : 0), c:R.M.sc.map(Math.floor)}); ended(); }
function ended(){
  R.M.sc = R.M.sc.map(Math.floor); const M = R.M, team = M.K.teams, t = table(), me = R.seats[R.me], place = t.indexOf(me) + 1, n = (v, w) => v + ' ' + w + (v === 1 ? '' : 's');
  const tie = team ? M.sc[0] === M.sc[1] : t.length < 2 || (t[0].k === t[1].k && t[0].d === t[1].d), won = !tie && (team ? M.sc[me.tm] > M.sc[1 - me.tm] : place === 1), top = team && TEAMS[M.sc[1] > M.sc[0] ? 1 : 0].name;
  const title = tie ? 'Nobody wins' : team ? top + ' wins ' + Math.max(...M.sc) + ' to ' + Math.min(...M.sc) : won ? 'You win' : t[0].name + ' wins'; tally(won, tie); menu(false); xray(R.seats.map(s => s && s.f).filter(Boolean), false); announcer.speak(tie ? 'Nobody wins' : won ? 'Victory' : 'Defeat', {soon:true}); R.on = false; swapRow(false); modeOver(won); if (R.host) lobby();
  const d = duel; setTimeout(() => { if (duel !== d || !R) return; const say = (s, i) => (team ? '' : i + 1 + '. ') + s.name + (s === me ? ' (you)' : '') + ', ' + (M.K.flags && s.q ? n(s.q, 'flag') + ' raised, ' : '') + n(s.k, 'kill') + ', ' + n(s.d, 'death');
    const text = (team ? (tie ? [0, 1] : M.sc[1] > M.sc[0] ? [1, 0] : [0, 1]).map(q => TEAMS[q].name + ', ' + M.sc[q] + '\n' + t.filter(s => s.tm === q).map(say).join('\n')).join('\n\n') : t.map(say).join('\n') + (place === t.length && t.length > 2 ? '\nDead last. Somebody has to be.' : ''));
    if (R.host) showOv(title, text, 'Again', begin, {text:'Lobby', fn:toLobby}); else showOv(title, text + '\nThe host can start another one.', 'Lobby', toLobby); }, 1400);
}

/* ---------- the flags. Stand by one and it goes up. The host works it out, the others get the heights with the positions ---------- */
const POLE = 5.2, NEAR = 3.4, RAISE = 5, LET = 'ABCDEFG', GREY = '#c9ced6';   // NEAR: how close counts. RAISE: seconds for one piece from the ground to the top
function flagMesh(i, x, z){   // a pole with a cloth, a ring on the floor, and a letter that shows through walls
  const g = new THREE.Group(), lam = (c, o) => new THREE.MeshLambertMaterial({color:c, ...o}), pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, POLE, 8), lam(0xe8dcc0)), knob = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), lam(0xe0b24a)); pole.position.y = POLE / 2; knob.position.y = POLE + .08;
  const geo = new THREE.PlaneGeometry(1.7, 1.1, 8, 1); geo.translate(.88, 0, 0); const cloth = g.cloth = new THREE.Mesh(geo, lam(GREY, {side:THREE.DoubleSide, emissive:GREY, emissiveIntensity:.25}));
  const ring = g.ring = new THREE.Mesh(new THREE.RingGeometry(NEAR - .16, NEAR, 48), new THREE.MeshBasicMaterial({color:GREY, transparent:true, opacity:.75})); ring.rotation.x = -Math.PI / 2; ring.position.y = .03;
  const m = g.mark = new THREE.Sprite(new THREE.SpriteMaterial({depthTest:false, depthWrite:false, fog:false, sizeAttenuation:false, transparent:true})); m.scale.set(.05, .05, 1); m.position.y = POLE + .9; m.renderOrder = 8;
  g.pics = [GREY, TEAMS[0].col, TEAMS[1].col].map(col => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = col; x.strokeStyle = '#000a'; x.lineWidth = 5; x.beginPath(); x.arc(32, 32, 27, 0, 7); x.stroke(); x.fill(); x.fillStyle = '#0b1322'; x.font = '700 38px Bahnschrift,"Segoe UI",system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(LET[i], 32, 34); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; });
  g.add(pole, knob, cloth, ring, m); g.position.set(x, 0, z); A.sc.add(g); return g;
}
const near = (f, t) => R.seats.filter(s => s && !s.dead && s.f && (t == null || s.tm === t) && Math.hypot(s.f.pos.x - f.x, s.f.pos.z - f.z) < NEAR);   // who stands by this flag
function flags(dt){   // host: raise, lower, and count the points
  const M = R.M; for (const f of M.fl){
    const n = [near(f, 0).length, near(f, 1).length]; if (!n[0] !== !n[1]){   // with both teams there it stays where it is
      const t = n[1] ? 1 : 0, v = dt / RAISE * [0, 1, 1.5, 2][Math.min(3, n[t])];
      if (f.tm === t || f.tm < 0){ if (f.h < 1){ f.tm = t; f.h = Math.min(1, f.h + v); if (f.h === 1 && !f.on){ for (const s of near(f, t)) s.q++; turned(f, true); } } }
      else if ((f.h -= v) <= 0){ const was = f.on; f.h = 0; if (was) turned(f, false); f.tm = -1; }
    }
    if (f.on) M.sc[f.tm] += dt / 2;   // a point every two seconds
  }
  const now = M.sc.map(Math.floor); if (now.join() !== M.seen){ M.seen = now.join(); points(); } if (Math.max(...now) >= M.goal) finish();
}
function turned(f, on){   // a flag reached the top, or the ground after being somebody's
  const M = R.M, mine = f.tm === R.seats[R.me].tm, t = TEAMS[f.tm].name; f.on = on; feed(on ? t + ' raised flag ' + f.n : t + ' lost flag ' + f.n);
  if (on){ if (mine) sfx.cap(); if (mine && near(f).some(s => s.f === player)) say('Flag ' + f.n + ' is yours', 'It earns points for as long as it stays yours.', 1.8); else if (!mine) say('They have flag ' + f.n, '', 1.2); } else if (mine){ sfx.hurt(); if (!R.seats[R.me].dead) say('Flag ' + f.n + ' lost', '', 1.4); announcer.speak('Flag lost', {rare:20}); } rows();
}
function showFlags(){   // the cloths, the rings and the letters at the top of the screen
  const M = R.M, box = $('flags'); if (!M.fl.length) return; let here = null;
  M.fl.forEach((f, i) => {
    const g = f.mesh, c = f.tm < 0 ? GREY : TEAMS[f.tm].col, me = player && !player.dead && !R.seats[R.me].dead && Math.hypot(player.pos.x - f.x, player.pos.z - f.z) < NEAR, el = box.children[i]; if (me) here = f;
    g.cloth.position.y = .75 + f.h * (POLE - 1.4); g.cloth.visible = f.tm >= 0; if (g.col !== c + f.on){ g.col = c + f.on; g.cloth.material.color.set(c); g.cloth.material.emissive.set(c); g.ring.material.color.set(f.on ? c : GREY); g.mark.material.map = g.pics[f.on ? f.tm + 1 : 0]; g.mark.material.needsUpdate = true; }
    const P = g.cloth.geometry.attributes.position; for (let k = 0; k < P.count; k++) P.setZ(k, Math.sin(T * 5 - P.getX(k) * 4 + i) * .11 * P.getX(k)); P.needsUpdate = true;
    const look = c + Math.round(f.h * 50) + f.on + me; if (el.dataset.v !== look){ el.dataset.v = look; el.style.setProperty('--k', c); el.style.setProperty('--h', Math.round(f.h * 100) + '%'); el.className = (f.on ? 'on' : '') + (me ? ' here' : ''); }
  });
  let t = ''; if (here){ const my = R.seats[R.me].tm, foes = near(here, 1 - my).length; t = foes ? 'Both teams are here. Nothing moves until somebody leaves or dies.' : here.tm === my || here.tm < 0 ? here.h < 1 ? 'Raising ' + here.n : '' : 'Lowering their flag'; } const w = $('flagT'); if (w.textContent !== t) w.textContent = t;
}
function errand(s, i, dt){   // where a bot has to be, or null: just fight
  const M = R.M, p = s.f.pos, a = s.f.ai, far = q => Math.hypot(q.x - p.x, q.z - p.z); a.goT = (a.goT || 0) - dt; const f = M.fl[a.flag], busy = q => q.tm !== s.tm || q.h < 1 || near(q, 1 - s.tm).length > 0;
  if (!f || a.goT <= 0 || (a.goT < 4 && !busy(f))){   // a flag that needs somebody, not too far away, and preferably one nobody else is after
    a.goT = 5 + Math.random() * 5; let b = -1, bs = 1e9; M.fl.forEach((q, k) => { const mates = R.seats.filter(x => x && x !== s && x.bot && x.tm === s.tm && !x.dead && x.f && x.f.ai.flag === k).length, v = far(q) + mates * 13 + (busy(q) ? 0 : 40) + Math.random() * 9; if (v < bs){ bs = v; b = k; } }); a.flag = b; const g = M.fl[b]; a.post = null;
    for (let k = 0; k < 12 && !a.post; k++){ const w = Math.random() * 6.283, r = 1 + Math.random() * 1.6, x = g.x + Math.cos(w) * r, z = g.z + Math.sin(w) * r; if (A.nav.free(x, z)) a.post = {x, z}; } a.post = a.post || g;
  }
  return far(a.post) > 1.3 ? a.post : null;
}

/* ---------- pings and quick messages, for your own team only. Only numbers travel, everybody makes their own text out of them,
   so nobody can write anything nasty. k: 'e' an enemy was here, 'f' a flag, 'x' a place, or the number of a line in LINES ---------- */
const PING = 6, GAP = 1100, CALL = 12;   // PING: seconds a mark stays. GAP: milliseconds between two messages of one player. CALL: seconds bots listen to you
const AT = n => R.M.fl[n] ? ' at flag ' + R.M.fl[n].n : '', TO = n => R.M.fl[n] ? ' flag ' + R.M.fl[n].n : '';
const LINES = [   // flag: which flag it is about, seen from the player. mark: also shows where. bots: how many of them do something about it
  {short:'Help me!', flag:'here', say:n => 'Help me' + AT(n) + '!', mark:true, bots:2},
  {short:'On my way', say:() => 'On my way.'},
  {short:'Defend', flag:'mine', say:n => R.M.K.flags ? 'Defend' + TO(n) + '!' : 'Stay together!', mark:true, bots:2},
  {short:'Attack', flag:'theirs', say:n => R.M.K.flags ? 'Attack' + TO(n) + '!' : 'Push!', mark:true, bots:2},
  {short:'Nice shot', say:() => 'Nice shot.'},
  {short:'Sorry, I blundered', say:() => 'Sorry, I blundered.'}
];
const talk = () => cfg.chat && R && R.M && R.M.K.teams && !duel.over;
function menu(on){
  const box = $('lines'), M = R.M; M.menu = on ? 5 : 0; box.hidden = !on; if (!on) return; box.textContent = ''; M.offer = LINES.map((l, i) => ({k:i, n:l.flag ? about(l.flag) : -1}));
  M.offer.forEach((o, i) => { const d = document.createElement('div'), k = document.createElement('kbd'); k.textContent = i + 1; d.append(k, i === 2 || i === 3 ? LINES[i].say(o.n).slice(0, -1) : LINES[i].short); box.append(d); });
}
function about(what){   // the flag a message is about, or -1
  const M = R.M, me = R.seats[R.me], p = player.pos; let b = -1, bs = what === 'here' ? NEAR * 2 : 1e9; M.fl.forEach((f, i) => { const mine = f.tm === me.tm && f.on, d = Math.hypot(f.x - p.x, f.z - p.z); if ((what === 'here' || (what === 'mine') === mine) && d < bs){ bs = d; b = i; } }); return b;
}
function spotAt(o = cam.getWorldPosition(V3()), d = cam.getWorldDirection(V3())){ const w = cast(o, d, []).wall, l = Math.min(w, d.y < -.001 ? -o.y / d.y : FAR), at = o.clone().addScaledVector(d, Math.max(0, l - .1)), e = A.half - .4; at.x = clamp(at.x, -e, e); at.z = clamp(at.z, -e, e); return at; }   // the first thing in the way
function ping(){   // whatever is under the crosshair: an enemy, a flag, or the first thing in the way
  const o = cam.getWorldPosition(V3()), d = cam.getWorldDirection(V3()), off = (x, y, z) => d.angleTo(V3(x, y, z).sub(o)); let k = 'x', n = -1, at = null, best = .055;
  for (const f of ffa.rivals(player)){ const a = off(f.pos.x, f.pos.y + f.h * .55, f.pos.z); if (a < best && sees(player, f)){ best = a; k = 'e'; at = f.pos; } }
  if (!at){ best = .07; R.M.fl.forEach((f, i) => { const a = Math.min(off(f.x, POLE * .5, f.z), off(f.x, POLE + .9, f.z)); if (a < best){ best = a; k = 'f'; n = i; at = f; } }); }
  at = at || spotAt(o, d);
  tell({k, n, x:at.x, z:at.z});
}
function tell(m){   // the player says something
  const now = performance.now(); if (now - (R.M.spoke || 0) < GAP) return; R.M.spoke = now; const c = {k:m.k, n:m.n, x:Math.round(m.x * 10) / 10, z:Math.round(m.z * 10) / 10}; if (R.host) relay(R.me, c); else R.c.send({t:'say', ...c});
}
function tidy(m){   // from somebody else's computer. Returns null for nonsense
  const e = A.half - .4, line = Number.isInteger(m.k) && LINES[m.k]; if (!line && !['e', 'f', 'x'].includes(m.k)) return null; const n = Number.isInteger(m.n) && R.M.fl[m.n] ? m.n : -1; if (m.k === 'f' && n < 0) return null; return {k:m.k, n, x:num(m.x, -e, e), z:num(m.z, -e, e)};
}
function relay(i, m){   // host: seat i says m, so its team gets to hear it, and its bots do something about it
  const s = R.seats[i]; m = tidy(m); if (!s || !m || !R.M.K.teams || duel.over) return; const o = {t:'said', i, ...m}; for (const q of R.seats) if (q && q.c && !q.fresh && q.tm === s.tm) try { q.c.send(o); } catch (e){} if (R.seats[R.me].tm === s.tm) heard(o);
  if (s.bot) return; const want = m.k === 'e' ? 1 : m.k === 'f' ? 2 : m.k === 'x' ? 1 : LINES[m.k].bots || 0; if (!want) return; const f = R.M.fl[m.n], at = m.k !== 0 && f ? f : m;
  const l = R.seats.map((q, j) => [q, j]).filter(([q]) => q && q.bot && q.tm === s.tm && !q.dead && q.f).sort((a, b) => dist(a[0], at) - dist(b[0], at)).slice(0, want);
  l.forEach(([q]) => { const p = free(at, at === f ? 2.2 : 1.6); q.f.ai.call = {x:p.x, z:p.z, t:CALL}; }); if (l.length) botSays(l[0][1], 1, 700);
}
const dist = (s, p) => Math.hypot(s.f.pos.x - p.x, s.f.pos.z - p.z);
function free(p, r){ for (let k = 0; k < 14; k++){ const w = Math.random() * 6.283, q = Math.random() * r, x = p.x + Math.cos(w) * q, z = p.z + Math.sin(w) * q; if (A.nav.free(x, z)) return {x, z}; } return {x:p.x, z:p.z}; }
function botSays(i, k, wait){   // host: bots are chatty, but not too chatty
  const M = R.M, s = R.seats[i], d = duel; if (M.botAt && T - M.botAt < 5) return; M.botAt = T; setTimeout(() => { if (duel === d && !d.over && R && R.M === M && R.seats[i] === s) relay(i, {k, n:-1, x:0, z:0}); }, wait);
}
function called(s, dt){   // where the player sent this bot, or null
  const c = s.f.ai.call; if (!c) return null; if ((c.t -= dt) <= 0 || s.dead){ s.f.ai.call = null; return null; } return Math.hypot(c.x - s.f.pos.x, c.z - s.f.pos.z) > 1.3 ? c : null;
}
function heard(m){   // somebody on your team said this
  const s = R.seats[m.i]; if (!talk() || !s || muted(m.i) || !(m = tidy(m) && {...tidy(m), i:m.i})) return; const l = LINES[m.k], me = m.i === R.me, spot = !l || l.mark, fl = R.M.fl[m.n];
  feed((me ? 'You' : s.name) + ': ' + (l ? l.say(m.n) : m.k === 'e' ? 'Enemy spotted.' : m.k === 'f' ? 'Look at flag ' + fl.n + '.' : 'Over here.'), TEAMS[s.tm].col); if (spot) sfx.ping(); else sfx.chat();
  if (!spot) return; const on = m.k !== 0 && fl; mark(m.i, m.k === 'e' ? 'e' : m.k === 0 ? 'h' : 'x', on ? fl.x : m.x, on ? fl.z : m.z, me ? 'You' : s.name);
}
const ICON = {e:['#ff5a48', '!'], h:['#ffd23d', '+'], x:['#8fd0ff', '\u2022']};
function mark(i, k, x, z, name){   // a sign that shows through walls. One per player
  unmark(i); const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'), [col, t] = ICON[k]; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(128, 126); g.lineTo(98, 84); g.lineTo(158, 84); g.fillStyle = col; g.fill(); g.beginPath(); g.arc(128, 66, 32, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = '#0b1322'; g.stroke(); g.fillStyle = '#0b1322'; g.font = '800 46px Bahnschrift,"Segoe UI",system-ui,sans-serif'; g.fillText(t, 128, 69);
  g.font = '600 26px Bahnschrift,"Segoe UI",system-ui,sans-serif'; g.lineWidth = 6; g.strokeStyle = '#000c'; g.strokeText(name, 128, 16, 250); g.fillStyle = '#fff'; g.fillText(name, 128, 16, 250);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const q = new THREE.Sprite(new THREE.SpriteMaterial({map:tx, depthTest:false, depthWrite:false, fog:false, sizeAttenuation:false, transparent:true})); q.center.set(.5, 0); q.scale.set(.22, .11, 1); q.position.set(x, k === 'h' ? 2.1 : 1.3, z); q.renderOrder = 9; q.userData.keep = true; A.sc.add(q); R.M.marks[i] = {q, t:PING};
}
function unmark(i){ const m = R.M.marks[i]; if (!m) return; A.sc.remove(m.q); m.q.material.map.dispose(); m.q.material.dispose(); delete R.M.marks[i]; }
function marks(dt){ const M = R.M; for (const i in M.marks){ const m = M.marks[i]; m.t -= dt; m.q.material.opacity = Math.min(1, Math.max(0, m.t)); if (m.t <= 0) unmark(i); } if (M.menu > 0 && (M.menu -= dt) <= 0) menu(false); }
/* ---------- the giant hand, see streaks.js. The host decides whether you may, and whom it hits ---------- */
function slam(i, at){   // host: seat i calls it down
  const s = R.seats[i], e = A.half - .4; if (!s || !s.hand || s.dead || duel.over) return; s.hand = 0; const m = {t:'hand', i, x:num(at.x, -e, e), z:num(at.z, -e, e)}; all(m); handCame(m);
}
function handCame(m){   // everybody sees it coming
  const s = R.seats[m.i], M = R.M; if (!s) return; s.hand = 0; const me = R.seats[R.me], own = m.i === R.me || (M.K.teams && s.tm === me.tm);
  dropHand({x:m.x, z:m.z, own, hit:R.host ? () => { if (R && R.M === M) R.seats.forEach((q, j) => { if (!q || q.dead || !q.f || j === m.i || duel.over) return; const d = handHurts(Math.hypot(q.f.pos.x - m.x, q.f.pos.z - m.z)); if (d) wound(m.i, j, d, false, 'hand'); }); } : null});
  if (!me.dead && player && underHand(player.pos)){ sfx.lookup(); say('Look up', '', 1.2, 'big bad'); announcer.speak('Look up', {soon:true}); }
}
function gifts(dt){   // what your streak has earned you
  const M = R.M, me = R.seats[R.me], foes = duel.mode.rivals(player), on = (M.sight = Math.max(0, M.sight - dt)) > 0 && !me.dead; if (on || M.seeing) xray(R.seats.map(s => s && s.f).filter(f => f && f !== player), false); if (on) xray(foes, true); M.seeing = on;
  const t = (me.hand && !me.dead ? 'h' : '') + '|' + (on ? Math.ceil(M.sight) : '') + '|' + (me.dead ? 0 : me.st); if (t === M.giftWas) return; M.giftWas = t; const box = $('gift'); box.textContent = '';
  if (me.dead) return; if (me.hand) box.append(Object.assign(document.createElement('b'), {textContent:keyName(cfg.keys.hand)}), 'Giant hand'); else if (on) box.append('You see everybody: ' + Math.ceil(M.sight)); else if (me.st > 1) box.append(me.st + ' in a row');
}
function flee(f){   // bots get out from under a hand, most of the time
  const h = (A.hands || []).find(q => q.t < -.1 && Math.hypot(f.pos.x - q.x, f.pos.z - q.z) < HAND.r + .5 && (q.seen = q.seen || {}, q.seen[f.seat] = q.seen[f.seat] || (Math.random() < .55 ? 1 : 2)) === 1); if (!h) return null;
  const x = f.pos.x - h.x || .1, z = f.pos.z - h.z, l = Math.hypot(x, z), e = A.half - 1; return {x:clamp(h.x + x / l * (HAND.r + 2.5), -e, e), z:clamp(h.z + z / l * (HAND.r + 2.5), -e, e)};
}

function target(s, i){   // who a bot goes for: somebody it can see, the nearest first, and whoever shot it a little sooner
  let b = null, bs = 1e9; for (const [q, j] of R.seats.map((q, j) => [q, j])) if (q && j !== i && !q.dead && q.f && !(R.M.K.teams && q.tm === s.tm)){ const d = q.f.pos.distanceTo(s.f.pos) * (sees(s.f, q.f) ? 1 : 2.2) * (s.f.ai.foe === j ? .7 : 1); if (d < bs){ bs = d; b = q.f; } } return b;
}
const ffa = {
  get leaveText(){ return !duel.over ? 'Leave the match' : R && R.host ? 'Close the room' : 'Leave the room'; }, live:() => !!R && (!R.host || R.seats.some(s => s && s.c)), pauseText:() => ffa.live() ? 'The others are not. They can still shoot you.' : 'Everyone froze politely.',
  title:() => { const s = Math.max(0, Math.ceil(R.M.left)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); },
  rivals:f => { if (!R) return []; const me = R.seats[f.seat], team = R.M.K.teams && me; return R.seats.filter(s => s && !s.dead && s.f && s.f !== f && !(team && s.tm === me.tm)).map(s => s.f); },   // shots go straight through your own team
  everyone:() => R ? R.seats.filter(s => s && !s.dead && s.f).map(s => s.f) : [],   // a room that just closed is still drawn for a moment
  strike(f, tgt, dmg, head, how){ if (R.host) return wound(f.seat, tgt.seat, dmg, head, how); R.c.send({t:'hit', i:tgt.seat, d:dmg, h:head ? 1 : 0, w:how ? 1 : 0}); return tgt.safeT > 0 ? tgt.hp : tgt.hp - dmg; },
  shot(f, a, e){ if (R.M.out.length < 24) R.M.out.push([f.seat, f.t, ...[[a.x, a.y, a.z], ...e.slice(0, 8)].flat().map(v => Math.round(v * SHOT))]); },   // goes out with the next positions
  fx(f, what, p, v){ if (R.M.out.length < 24) R.M.out.push([f.seat, what, ...[p.x, p.y, p.z, v.x, v.y, v.z].map(n => Math.round(n * SHOT))]); },   // a cannon ball: the others let it fly themselves
  wall(f, b){ const m = {t:'wall', x:b.x, z:b.z, hx:b.hx, hz:b.hz}; if (R.host) all(m); else R.c.send(m); },
  press(code, shift){   // the hand and the talking keys
    if (code === 'Enter' || code === 'NumpadEnter') return openChat(shift);
    if (code === cfg.keys.hand){ const me = R.seats[R.me]; if (!me.hand || me.dead || duel.over) return true; const at = spotAt(); if (R.host) slam(R.me, at); else R.c.send({t:'hand', x:at.x, z:at.z}); return true; }
    if (code !== cfg.keys.ping && code !== cfg.keys.chat) return false; if (!talk()) return false; if (code === cfg.keys.chat) menu(!R.M.menu); else if (!R.seats[R.me].dead) ping(); return true;
  },
  key(n){ const s = R.seats[R.me]; if (R.M.menu > 0){ const o = R.M.offer[n - 1]; menu(false); if (o) tell({...o, x:player.pos.x, z:player.pos.z}); return; } if (!s || !s.dead) return; const p = 'pnbrqk'[n - 1]; if (p === myPiece) pickGun(p, (gunOf(p) + 1) % ARMS[p].length); myPiece = p; keep(); s.t = myPiece; if (!R.host) R.c.send({t:'pk', p:myPiece, g:gunOf(myPiece)}); rows(); swapRow(true); },
  update(dt){
    const M = R.M, me = R.seats[R.me]; M.left -= dt; M.my.t += dt; if (M.sayT > 0 && (M.sayT -= dt) <= 0) $('say').hidden = true;
    if (me && !me.dead){ me.f.safeT -= dt; if (me.f.safeT > 0 && player.cd > 0) me.f.safeT = 0; playerUpdate(player, dt); as().t += dt; }   // shooting ends the protection
    else { const n = Math.ceil(M.back = Math.max(0, (M.back || 0) - dt)), t = NAMES[myPiece] + ': ' + loadout(myPiece) + '. Press ' + ('pnbrqk'.indexOf(myPiece) + 1) + ' for another gun' + (n ? '. Back in ' + n : ''); if (M.told !== t) $('swap').lastChild.textContent = M.told = t; const k = M.killer != null && R.seats[M.killer], p = k && k.f && !k.dead ? k.f.pos : null; if (k) cam.position.y += (3.2 - cam.position.y) * Math.min(1, dt * 2); if (p){ const y = Math.atan2(cam.position.x - p.x, cam.position.z - p.z), d = ((y - cam.rotation.y + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; cam.rotation.set(cam.rotation.x + (-.25 - cam.rotation.x) * Math.min(1, dt * 4), cam.rotation.y + d * Math.min(1, dt * 4), 0, 'YXZ'); } }
    if (R.host) for (let i = 0; i < MAX; i++){
      const s = R.seats[i]; if (!s || !s.in) continue; if (duel.over) return;
      if (s.dead){ if ((s.wait -= dt) <= 0){ if (s.bot && Math.random() < .5) s.t = 'pnbrqk'[Math.floor(Math.random() * 6)]; rise(i); } }
      else if (s.bot){ const f = s.f; f.safeT -= dt; f.ai.look = (f.ai.look || 0) - dt; if (f.ai.look <= 0 || !f.ai.at || R.seats[f.ai.at.seat]?.f !== f.ai.at || R.seats[f.ai.at.seat].dead){ f.ai.look = .5; f.ai.at = target(s, i); } const go = f.ai.call ? called(s, dt) : R.M.K.flags ? errand(s, i, dt) : null, run = A.hands && A.hands.length ? flee(f) : null, foe = f.ai.at;
        if (s.hand && foe && (s.handT = (s.handT || 1.5 + Math.random() * 2) - dt) <= 0){ s.handT = 0; slam(i, foe.pos); }
        if (!botGadget(f, foe && sees(f, foe) ? foe : null, dt, go || (foe && foe.pos), () => phys(f, dt, STILL, false))) botThink(f, foe, dt, run || go); if (duel.over) return; }
    }
    for (const s of R.seats) if (s && s.f && !s.dead && s.f.net){ s.f.safeT -= dt; remoteUpdate(s.f, dt); if (s.f.safeT > 0) s.f.bub.visible = true; }
    stepHands(dt); if (duel.over) return; if (R.host && M.fl.length) flags(dt); if (duel.over) return; showFlags(); marks(dt); gifts(dt); if (M.left <= 60 && !M.minute && M.K.secs > 90){ M.minute = true; announcer.speak('One minute left', {soon:true}); if (me && !me.dead) say('One minute left', '', 1.6); }
    if ((sendT -= dt) <= 0){ sendT = .05; const x = M.out; M.out = [];
      if (R.host){ if (R.seats.some(s => s && s.c)) all({t:'s', l:Math.round(M.left), f:R.seats.map(s => s && s.f && !s.dead ? [...where(s.f), Math.ceil(s.f.hp)] : 0), x, ...state()}); }
      else if (me && !me.dead) R.c.send({t:'st', p:where(player), x}); }
    if (R.host && M.left <= 0) finish();
  },
  leave(){ if (!duel.over && R && R.host && R.seats.some(s => s && s.c)){ tally(); all({t:'fend'}); R.on = false; lobby(); return toLobby(); } leaveFfa(); leaveMode(); },
  stop(){ $('say').className = $('gift').textContent = ''; $('say').hidden = $('swap').hidden = $('lines').hidden = true; $('ammo').style.visibility = ''; $('rows').textContent = $('feed').textContent = $('flags').textContent = $('flagT').textContent = ''; if (R){ R.M = null; for (const s of R.seats) if (s) s.f = null; if (R.host) R.seats = R.seats.map(s => s && s.bot ? null : s); } }
};
const STILL = new THREE.Vector3(), state = () => { const M = R.M, g = M.fl.map(f => [f.tm, f.on ? 1 : 0, Math.round(f.h * 100)]), c = M.sc.map(Math.floor), k = JSON.stringify([g, c]); if (!g.length || k === M.sent) return {}; M.sent = k; return {g, c}; };   // the flags, when something about them changed
const SHOT = 20;   // shots are sent in whole numbers, 5 centimetres each. Positions go by the centimetre
const where = f => [Math.round(f.pos.x * 100), Math.round(f.pos.y * 100), Math.round(f.pos.z * 100), Math.round(f.yaw * 100), (f.shieldT > 0 || (f.net && f.net.sh) ? 1 : 0) + (f.rl > 0 || (f.net && f.net.rl) ? 2 : 0)];
const put = (s, p) => { const n = s.f && s.f.net, e = A.half - .4; if (n && !s.dead && Array.isArray(p)){ n.pos.set(num(p[0] / 100, -e, e), num(p[1] / 100, 0, 12), num(p[2] / 100, -e, e)); n.yaw = num(p[3] / 100, -1e4, 1e4); n.sh = p[4] & 1; n.rl = p[4] & 2; } };
function seenShot(m, i){   // somebody else fired: the sound, the flash and the trails. m: [seat, piece, where from, where to, ...]
  const s = R.seats[i]; if (!A || !duel || !duel.mode || !s || !s.f || s.dead || !Array.isArray(m)) return; const v = k => V3(...[0, 1, 2].map(j => num(m[k + j] / SHOT, -75, 75))), a = v(2); if (m[1] === 'C') return ball(a, v(5), null); if (!STATS[m[1]]) return;
  sfx.shot(s.f.st.snd || m[1], false, ear(s.f.pos)); if (s.f.mf){ s.f.mf.visible = true; s.f.mf.rotation.z = Math.random() * 6; s.f.mfT = .06; } for (let k = 5; k + 2 < Math.min(m.length, 29); k += 3) tracer(a, v(k), s.f.st.col || 0xff8a7a);
}
function wallUp(m){ if (A && duel && duel.mode) A.addBox(num(m.x, -A.half, A.half), num(m.z, -A.half, A.half), num(m.hx, .1, 1.6), num(m.hz, .1, 1.6), 2.2, 0x5a6270).exp = T + 6; }
function fromGuest(i, s, m){   // host: a message from seat i
  switch (m.t){
    case 'who': if ((+m.v || 0) !== NETV){ s.c.send({t:'bye'}); return dropSeat(i); } s.name = cleanName(m.u) || 'Guest ' + (i + 1); if (R.seats.some((x, j) => x && j !== i && x.name === s.name)) s.name += ' ' + (i + 1); s.fresh = false; R.msg = s.name + ' is in.'; if (R.on && duel && !duel.over) lateTo(i); else { lobby(); draw(); } break;
    case 'pk': if (isPiece(m.p)){ s.t = m.p; s.g = gunNo(m.p, m.g); } if (m.w) s.paint = paintById(m.w).id; if (!R.on){ lobby(); draw(); } break;
    case 'tm': if (!s.fresh) swap(i); break;
    case 'in': if (R.on && !s.in && !s.fresh){ s.in = true; s.wait = 0; } break;
    case 'st': if (!R.on || !A) break; put(s, m.p); if (R.M && !s.dead && Array.isArray(m.x)) for (const q of m.x.slice(0, 6)) if (Array.isArray(q)){ q[0] = i; if (R.M.out.length < 24) R.M.out.push(q.slice(0, 29)); seenShot(q, i); } break;
    case 'hit': { const j = m.i | 0; if (R.on && duel && s.in && !s.dead && j >= 0 && j < MAX) wound(i, j, num(m.d, 0, 130), !!m.h, m.w === 1 ? 'cannon' : undefined); break; }
    case 'chat': hostGot(i, m); break;
    case 'say': { const now = Date.now(); if (!R.on || !A || !R.M || s.fresh || now - (s.said || 0) < GAP * .8) break; s.said = now; relay(i, m); break; }
    case 'hand': if (R.on && A && R.M && s.in) slam(i, m); break;
    case 'wall': if (R.on && !s.dead){ all({t:'wall', x:m.x, z:m.z, hx:m.hx, hz:m.hz}, s); wallUp(m); } break;
    case 'bye': dropSeat(i); break;
  }
}
const person = x => x && isPiece(x.p) ? seatOf({name:String(x.n || '').slice(0, 24), t:x.p, tm:x.m === 1 ? 1 : 0, bot:!!x.b, k:+x.k || 0, d:+x.d || 0, q:+x.q || 0}) : null, people = a => nobody().map((n, i) => person(Array.isArray(a) && a[i])), score = a => [0, 1].map(i => num(Array.isArray(a) && a[i], 0, 999));
function fromHost(m){
  const live = A && duel && duel.mode === ffa;
  switch (m.t){
    case 'lob': R.on = !!m.on; if (live && !duel.over) break; R.o = cleanOpts(m.o || {}); if (!live){ R.me = num(m.me, 0, MAX - 1); R.seats = people(m.seats); draw(); } break;
    case 'fgo': R.on = true; R.o = cleanOpts(m.o || {}); R.me = num(m.me, 0, MAX - 1); R.seats = people(m.seats); if (!R.seats[R.me]) break; arena({seed:+m.seed || 0, theme:mapOk(m.theme) ? m.theme : 'station', goal:num(m.goal, 1, 999), sc:score(m.sc)});
      showOv('The match is on', KIND().text + ' First to ' + R.M.goal + '.' + (KIND().teams ? ' You are ' + TEAMS[R.seats[R.me].tm].name.toLowerCase() + '.' : '') + ' You only appear in the arena once you press Fight.', 'Fight', () => { hideOv(); lockPointer(); if (R) R.c.send({t:'in'}); }); break;
    case 's': if (live && Array.isArray(m.f)){ R.M.left = num(m.l, 0, 9999); m.f.slice(0, MAX).forEach((f, i) => { const s = R.seats[i]; if (!Array.isArray(f) || !s || !s.f || s.dead) return; s.f.hp = num(f[5], -99, 999); if (i !== R.me) put(s, f); }); if (Array.isArray(m.x)) for (const q of m.x.slice(0, 24)) if (Array.isArray(q) && q[0] !== R.me) seenShot(q, q[0]); if (Array.isArray(m.g)){ m.g.forEach((g, i) => { const f = R.M.fl[i]; if (!f || !Array.isArray(g)) return; const on = !!g[1]; if (f.on && !on) turned(f, false); f.tm = num(g[0], -1, 1); f.h = num(g[2], 0, 100) / 100; if (!f.on && on && f.tm >= 0) turned(f, true); }); R.M.sc = score(m.c); points(); } } break;
    case 'spawn': if (live && isPiece(m.p) && R.seats[m.i]) risen({i:m.i, x:num(m.x, 1 - A.half, A.half - 1), z:num(m.z, 1 - A.half, A.half - 1), yaw:num(m.yaw, -1e4, 1e4), p:m.p, g:gunNo(m.p, m.g)}); break;
    case 'kill': if (live) killed(m); break;
    case 'ow': if (live && !R.seats[R.me].dead) ouch(R.seats[m.by] && R.seats[m.by].f, num(m.d, 0, 200)); break;
    case 'chat': guestGot(m); break;
    case 'mates': guestMates(m); break;
    case 'hand': if (live && !duel.over && m.i >= 0 && m.i < MAX){ const e = A.half - .4; handCame({i:m.i, x:num(m.x, -e, e), z:num(m.z, -e, e)}); } break;
    case 'said': if (live && !duel.over && m.i >= 0 && m.i < MAX) heard(m); break;
    case 'wall': if (live) wallUp(m); break;
    case 'nm': { if (!live || !(m.i >= 0 && m.i < MAX) || m.i === R.me) break; const s = R.seats[m.i]; if (s) clearBody(s); R.seats[m.i] = person(m.f); if (m.x) feed(String(m.x).slice(0, 90)); rows(); break; }
    case 'fend': if (!live || duel.over) break; if (Array.isArray(m.q)) R.seats.forEach((s, i) => { if (s) s.q = num(m.q[i], 0, 999); }); if (Array.isArray(m.c)) R.M.sc = score(m.c); ended(); break;
    case 'bye': hostGone(); break;
  }
}
