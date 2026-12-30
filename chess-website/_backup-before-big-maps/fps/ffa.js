import * as THREE from 'three';
import { $, V3, clamp, NAMES, GLYPH, BOTS, EXTRA, STATS, NETV, NO_MOUSE, A, T, player, duel, mode, paused, cfg, cam, sfx, HUMAN, MAT, CODE_CHARS, mkFighter, phys, botThink, remoteUpdate, playerUpdate, ouch, spark, tracer, breakUp, ear, sees, enterMode, become, modeOver, leaveMode, lockPointer, showOv, hideOv, lsRead, lsWrite, pieceRow, markPick, loadout, setCfg, myPaint, myName, cleanName, isPiece, api, roomLink, fr, presence, net, openModes, chunks, PGEO, GEO, pickTheme } from './game.js';
import { paintById } from './paint.js';
/* FPS Chess, free-for-all: two to four pieces in one arena, first to a number of kills. Nothing is rated or saved.

   Everybody is connected to the one who made the room (the host), and nobody else. The host's computer runs the bots and keeps
   everyone's health and score; each player works out their own movement and what their own shots hit, and tells the host.
   The room has the same kind of code as a duel, so invites and links work the same way; the first message says what it is.

   host to guests:  lob: the lobby   fgo: a match starts   s: where everyone is, 20 times a second   sh: a shot   kill, spawn, ow (you were hit), wall, fend
   guests to host:  pk: my piece   in: I am ready   st: where I am   sh, hit, wall */
const KEY = 'chessfile.fpsffa', COLOR = ['#5aa9e6', '#e8604f', '#68c46a', '#e6b13c'], WAIT = 3, SAFE = 1.6, SECS = 480, GOALS = [5, 10, 15, 25];
const BOTN = ['Gary', 'Bertha', 'Vlad', 'Pip', 'Duchess', 'Rocco'];
const num = (v, a, b) => { v = +v; return isFinite(v) ? clamp(v, a, b) : 0; };
let R = null;   // the room: {host, code, peer, me: my seat, seats:[null or {name, t, bot, c, k, d, f, dead, wait, rx}], o: options, on: a match is running, M: the match}
let built = false, opts = null, myPiece = 'q';

/* ---------- the lobby ---------- */
export const ffaBusy = () => !!R;
const seatOf = o => ({name:'', t:'q', bot:false, c:null, k:0, d:0, f:null, dead:true, wait:0, rx:Date.now(), ...o});
function load(){ const o = lsRead(KEY, {}); opts = {goal:GOALS.includes(o.goal) ? o.goal : 10, bots:[0, 1, 2, 3].includes(o.bots) ? o.bots : 3, lv:Object.hasOwn(BOTS, o.lv) ? o.lv : 'normal'}; myPiece = isPiece(o.t) ? o.t : 'q'; }
const keep = () => lsWrite(KEY, {...opts, t:myPiece});
function build(){
  if (built) return; built = true; pieceRow('ffaMe', 'pnbrqk', t => { myPiece = t; keep(); if (!R) return; R.seats[R.me].t = t; if (R.host) lobby(); else R.c.send({t:'pk', p:t}); draw(); });
  for (const g of GOALS) $('ffaGoal').add(new Option(g + ' kills', g)); [['No bots', 0], ['Up to 1', 1], ['Up to 2', 2], ['Fill up', 3]].forEach(([n, v]) => $('ffaBots').add(new Option(n, v)));
  for (const k in BOTS) $('ffaLv').add(new Option(BOTS[k].name, k)); $('ffaAr').add(new Option('Surprise me', 'any')); for (const k in EXTRA) $('ffaAr').add(new Option(EXTRA[k], k));
  const ch = (id, f) => { $(id).onchange = e => { f(e.target.value); keep(); lobby(); draw(); }; }; ch('ffaGoal', v => { opts.goal = +v; }); ch('ffaBots', v => { opts.bots = +v; }); ch('ffaLv', v => { opts.lv = v; }); ch('ffaAr', v => setCfg({arena:v}));
  $('ffaGo').onclick = begin; $('ffaNo').onclick = () => { leaveFfa(); openModes(); };
}
export function openFfa(){
  if (mode !== 'board' || net || NO_MOUSE) return; load(); build();
  R = {host:true, code:'', me:0, seats:[seatOf({name:myName() || 'Host', t:myPiece}), null, null, null], on:false, msg:'Start right away against bots, or open the room and wait for friends.'};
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
  const free = R.seats.indexOf(null); if (free < 0){ c.send({t:'go', ffa:1, full:1}); return setTimeout(() => c.close(), 800); }
  const s = seatOf({name:'Joining\u2026', c, fresh:true}); R.seats[free] = s; c.send({t:'go', gid:'', u:myName(), v:NETV, duel:1, ffa:1});
  const r = R, mine = () => R === r && r.seats[free] === s, gone = () => { if (mine()) dropSeat(free); };
  c.on('data', m => { if (mine() && m && typeof m === 'object'){ s.rx = Date.now(); fromGuest(free, s, m); } }); c.on('close', gone); c.on('error', gone);
}
function dropSeat(i){
  const s = R.seats[i]; if (!s) return; R.seats[i] = null; if (s.f) clearBody(s); try { s.c && s.c.close(); } catch (e){}
  if (s.fresh) return; if (!R.on){ R.msg = s.name + ' left.'; return lobby(), draw(); }
  if (opts.bots && s.in){ const b = R.seats[i] = seatOf({name:botName(), t:s.t, bot:true, k:s.k, d:s.d, wait:1}); all({t:'nm', i, n:b.name, bot:1}); feed(s.name + ' left. ' + b.name + ' takes over.'); }
  else { all({t:'nm', i}); feed(s.name + ' left.'); if (R.seats.filter(x => x && x.in).length < 2) finish(); }
  rows();
}
const all = (m, not) => { for (const s of R.seats) if (s && s.c && s !== not) try { s.c.send(m); } catch (e){} };
const face = s => s && {n:s.name, p:s.t, b:s.bot ? 1 : 0, k:s.k, d:s.d};
function lobby(){ if (R && R.host) R.seats.forEach((s, i) => { if (s && s.c && !s.fresh) s.c.send({t:'lob', me:i, seats:R.seats.map(x => x && x.fresh ? null : face(x)), goal:opts.goal, bots:opts.bots, lv:opts.lv, ar:cfg.arena, on:R.on ? 1 : 0}); }); }
export function ffaJoined(c, p, code, host, v){   // we came in through somebody's code
  if (NO_MOUSE){ try { p.destroy(); } catch (e){} return showOv('A mouse is needed', 'Free-for-all is all aiming, and there are no dice for four.', 'Back to the board', hideOv); }
  load(); build(); $('modes').hidden = $('surv').hidden = true; hideOv(); const r = R = {host:false, code, peer:p, c, me:-1, seats:[null, null, null, null], on:false, hostName:host || 'The host', rx:Date.now(), msg:'You are in. The host starts the match.'};
  const lost = () => { if (R === r) hostGone(); }; c.on('data', m => { if (R === r && m && typeof m === 'object'){ r.rx = Date.now(); fromHost(m); } }); c.on('close', lost); c.on('error', lost);
  if (v !== NETV) return hostGone('Different versions'); c.send({t:'pk', p:myPiece, w:myPaint()}); draw(); $('ffa').hidden = false;
}
function hostGone(why){
  const n = R.hostName, playing = !!duel; leaveFfa(); if (playing && duel) leaveMode();
  showOv(why || n + ' left', why ? 'Both of you should reload the page, then try again.' : 'The room went down with its host.', 'Back to the board', hideOv);
}
export function leaveFfa(){   // close the room, or leave it
  if (!R) return; const r = R; R = null; $('ffa').hidden = true; if (r.host) for (const s of r.seats) if (s && s.c) try { s.c.send({t:'bye'}); } catch (e){}
  if (!r.host) try { r.c.send({t:'bye'}); } catch (e){} const p = r.peer; if (p) setTimeout(() => { try { p.destroy(); } catch (e){} }, 400);
}
setInterval(() => {   // still there?
  if (!R) return; const now = Date.now(); if (R.host){ all({t:'ka'}); R.seats.forEach((s, i) => { if (s && s.c && now - s.rx > 15000) dropSeat(i); }); } else { try { R.c.send({t:'ka'}); } catch (e){} if (now - R.rx > 15000) hostGone(); }
}, 5000);
function draw(){
  if (!R) return; const o = R.host ? {...opts, ar:cfg.arena} : R.o || {goal:10, bots:3, lv:'normal', ar:'any'}, el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; }, btn = (x, f) => { const b = el('button', x); b.type = 'button'; b.onclick = f; return b; };
  $('ffaMsg').textContent = !R.host && R.on ? 'A match is running. You are in the next one.' : R.msg; markPick('ffaMe', myPiece); $('ffaMeT').textContent = loadout(myPiece) + '. You can change it whenever you are dead, so soon.';
  const people = R.seats.filter(Boolean).length; let bots = Math.min(4 - people, o.bots); const box = $('ffaSeats'); box.textContent = '';
  R.seats.forEach((s, i) => { const d = el('div'), g = el('i', (s ? GLYPH[s.t] : GLYPH.p) + '\uFE0E'), n = el('span', s ? s.name + (i === R.me ? ' (you)' : '') : bots > 0 ? 'Bot' : 'Empty'); d.style.setProperty('--k', COLOR[i]); g.style.color = COLOR[i]; g.setAttribute('aria-hidden', 'true'); n.append(el('small', s ? NAMES[s.t] : bots > 0 ? (BOTS[o.lv] || BOTS.normal).name : 'Waiting for someone')); if (!s) bots--; d.className = s ? '' : 'free'; d.append(g, n); box.append(d); });
  const code = $('ffaCode'), friends = $('ffaFr'); code.textContent = friends.textContent = '';
  if (R.code){ code.append(el('span', 'Room code'), el('b', R.code)); if (R.host){ const b = btn('Copy link', () => { const done = t => { b.textContent = t; }; try { navigator.clipboard.writeText(roomLink(R.code)).then(() => done('Copied'), () => done(roomLink(R.code))); } catch (e){ done(roomLink(R.code)); } }); code.append(b); } }
  else if (R.host) code.append(btn('Open the room for friends', () => openRoom()));
  if (R.host && fr && people < 4) for (const f of fr.friends.filter(f => presence.has(f.name.toLowerCase())).slice(0, 8)){ const b = btn('Invite ' + f.name, () => openRoom(() => { api('/api/invite', 'POST', {username:f.name, kind:'fps', code:R.code}).then(() => { if (R){ R.msg = 'Invited ' + f.name + '.'; draw(); } }, () => { if (R){ R.msg = 'The invite did not go through. Send the code instead.'; draw(); } }); })); friends.append(b); }
  for (const [id, v] of [['ffaGoal', o.goal], ['ffaBots', o.bots], ['ffaLv', o.lv], ['ffaAr', o.ar]]){ $(id).value = v; $(id).disabled = !R.host; }
  const alone = people + Math.min(4 - people, o.bots) < 2; $('ffaGo').hidden = !R.host; $('ffaGo').disabled = alone; $('ffaGo').textContent = alone ? 'Nobody to fight' : 'Start'; $('ffaNo').textContent = R.host ? 'Back' : 'Leave the room';
}
function toLobby(){ if (duel) leaveMode(); if (!R) return; $('ffa').hidden = false; draw(); }

/* ---------- a match ---------- */
let sendT = 0;
const botName = () => { const used = R.seats.map(s => s && s.name); return BOTN.filter(n => !used.includes(n)).sort(() => Math.random() - .5)[0] || 'Bot'; };
const mats = []; const matOf = i => mats[i] || (mats[i] = Object.assign(MAT.w.clone(), {color:new THREE.Color(COLOR[i]), roughness:.5, metalness:0}));
function begin(){   // the host starts
  if (!R || !R.host || (R.on && mode === 'duel')) return; let bots = opts.bots;
  R.seats = R.seats.map(s => s && s.bot ? null : s);
  for (let i = 0; i < 4 && bots > 0; i++) if (!R.seats[i]){ R.seats[i] = seatOf({name:botName(), t:'pnbrqk'[Math.floor(Math.random() * 6)], bot:true}); bots--; }
  if (R.seats.filter(s => s && !s.fresh).length < 2) return;
  R.on = true; for (const s of R.seats) if (s) Object.assign(s, {k:0, d:0, dead:true, wait:0, in:s.bot || !s.c, f:null, safe:0});
  const g = {t:'fgo', seed:Math.floor(Math.random() * 1e9), theme:pickTheme(), goal:opts.goal, seats:R.seats.map(s => s && s.fresh ? null : face(s))};
  R.seats.forEach((s, i) => { if (s && s.c && !s.fresh) s.c.send({...g, me:i}); }); arena(g); lockPointer(); R.seats.forEach((s, i) => { if (s && s.in) rise(i); });
}
function arena(g){
  $('ffa').hidden = true; R.M = {goal:g.goal, left:SECS, sayT:0, killer:null, feed:[]}; enterMode(ffa, {seed:g.seed, theme:g.theme}); R.seats.forEach(s => { if (s) s.f = null; });
  become(myPiece, 0, 0, 0); player.dead = true; $('feed').textContent = ''; $('ammo').style.visibility = 'hidden'; for (const t of 'pnbrqk') chunks(PGEO[t] || GEO[t]); say('First to ' + g.goal, '1 to 6 picks another piece while you are down.', 3); rows();
}
const say = (big, small = '', secs = 2) => { $('sayT').textContent = big; $('sayS').textContent = small; $('say').hidden = false; R.M.sayT = secs; };
function feed(t){ if (!R.M) return; const li = document.createElement('li'); li.textContent = t; $('feed').append(li); while ($('feed').children.length > 5) $('feed').firstChild.remove(); setTimeout(() => li.remove(), 6000); }
function rows(){   // the score, best first
  const ol = $('rows'); ol.textContent = ''; if (!R || !R.M) return;
  for (const [s, i] of R.seats.map((s, i) => [s, i]).filter(x => x[0] && !x[0].fresh).sort((a, b) => b[0].k - a[0].k || a[0].d - b[0].d)){ const li = document.createElement('li'), g = document.createElement('i'), n = document.createElement('span'), b = document.createElement('b'); li.style.setProperty('--k', COLOR[i]); li.className = (i === R.me ? 'me' : '') + (s.dead ? ' off' : ''); g.textContent = GLYPH[s.t] + '\uFE0E'; n.textContent = s.name; b.textContent = s.k; li.append(g, n, b); ol.append(li); }
}
const SPOTS = [[-9.6, -9.6], [9.6, 9.6], [-9.6, 9.6], [9.6, -9.6], [0, -10], [0, 10], [-10, 0], [10, 0], [-5, -10], [5, 10], [-10, 5], [10, -5]];
function spot(){   // as far as possible from everybody who is alive
  let b = SPOTS[0], bs = -1; const live = R.seats.filter(s => s && !s.dead && s.f); for (const p of SPOTS){ if (!A.nav.free(p[0], p[1])) continue; let d = 20; for (const s of live) d = Math.min(d, Math.hypot(s.f.pos.x - p[0], s.f.pos.z - p[1])); d += Math.random() * 3; if (d > bs){ bs = d; b = p; } } return b;
}
function clearBody(s){ if (s.f && A && s.f !== player) A.sc.remove(s.f.mesh, s.f.bub); s.f = null; }
function rise(i){ const s = R.seats[i], [x, z] = spot(), yaw = Math.atan2(x, z), hp = STATS[s.t].hp; const m = {t:'spawn', i, x, z, yaw, p:s.t, hp}; all(m); risen(m); }
function risen(m){   // somebody is (back) in the arena
  const s = R.seats[m.i]; if (!s || !A) return; clearBody(s); s.t = m.p; s.dead = false;
  if (m.i === R.me){ myPiece = m.p; s.f = become(m.p, m.x, m.z, m.yaw); $('ammo').style.visibility = ''; $('say').hidden = true; if (!paused) lockPointer(); }
  else { s.f = mkFighter(m.p.toUpperCase(), false, m.x, m.z, m.yaw, s.paint || 'foe', {mat:matOf(m.i), lv:s.bot ? BOTS[opts ? opts.lv : 'normal'] : null}); s.f.mesh.position.set(m.x, 0, m.z); tag(s, m.i); if (!s.bot || !R.host) s.f.net = {pos:V3(m.x, 0, m.z), yaw:m.yaw, sh:0}; }
  s.f.seat = m.i; s.f.safeT = SAFE; spark(V3(m.x, 1, m.z), 0x8fd0ff); rows();
}
function tag(s, i){   // the name over a head. Walls hide it
  const c = document.createElement('canvas'); c.width = 256; c.height = 48; const x = c.getContext('2d'); x.font = '600 30px Bahnschrift,"Segoe UI",system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 6; x.strokeStyle = '#000b'; x.strokeText(s.name, 128, 24, 250); x.fillStyle = COLOR[i]; x.fillText(s.name, 128, 24, 250);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const q = new THREE.Sprite(new THREE.SpriteMaterial({map:t, transparent:true, depthWrite:false})); q.scale.set(1.7, .32, 1); q.position.y = s.f.h + .28; q.userData.keep = true; s.f.mesh.add(q);
}
function wound(by, i, dmg, head){   // host only: seat i was hit by seat by. Returns the health it has left
  const s = R.seats[i], b = R.seats[by]; if (!s || s.dead || !b || by === i || duel.over) return s ? 0 : 1; const f = s.f; if (f.safeT > 0) return f.hp;
  f.hp -= f.shieldT > 0 || (f.net && f.net.sh) ? dmg * .4 : dmg; f.ai.foe = by; if (i === R.me) ouch(b.f || null, dmg); else if (s.c) s.c.send({t:'ow', by, d:dmg});
  if (f.hp <= 0){
    b.k++; s.d++; if (b.f && !b.dead) b.f.hp = Math.min(b.f.max, b.f.hp + b.f.max * .35);   // a kill patches you up a little
    const m = {t:'kill', by, i, h:head ? 1 : 0, k:b.k, d:s.d}; all(m); killed(m); s.wait = WAIT; if (b.k >= R.M.goal) finish(); return 0;
  }
  return f.hp;
}
function killed(m){
  const s = R.seats[m.i], b = R.seats[m.by]; if (!s || !b || !s.f) return; s.dead = true; b.k = m.k; s.d = m.d; s.f.hp = 0; breakUp(s.f);
  feed(b.name + (m.h ? ' beheaded ' : ' captured ') + s.name);
  if (m.i === R.me){ R.M.killer = m.by; R.M.back = WAIT; $('ammo').style.visibility = 'hidden'; const bd = R.seats[m.by]; say('Captured by ' + bd.name, 'With a ' + NAMES[bd.t].toLowerCase() + '. 1 to 6 picks another piece.', WAIT); } else if (m.by === R.me){ sfx.down(); say('Captured ' + s.name, '', 1.1); }
  rows();
}
const table = () => R.seats.filter(s => s && !s.fresh).sort((a, b) => b.k - a.k || a.d - b.d);
function finish(){ if (duel.over) return; const m = {t:'fend'}; all(m); ended(); }
function ended(){
  const t = table(), me = R.seats[R.me], place = t.indexOf(me) + 1, tie = t.length < 2 || (t[0].k === t[1].k && t[0].d === t[1].d), won = place === 1 && !tie, title = tie ? 'Nobody wins' : won ? 'You win' : t[0].name + ' wins'; R.on = false; modeOver(won); if (R.host) lobby();
  const d = duel; setTimeout(() => { if (duel !== d || !R) return;
    const text = t.map((s, i) => (i + 1) + '. ' + s.name + (s === me ? ' (you)' : '') + ', ' + s.k + (s.k === 1 ? ' kill, ' : ' kills, ') + s.d + (s.d === 1 ? ' death' : ' deaths')).join('\n') + (place === t.length && t.length > 2 ? '\nDead last. Somebody has to be.' : '');
    if (R.host) showOv(title, text, 'Again', begin, {text:'Lobby', fn:toLobby}); else showOv(title, text + '\nThe host can start another one.', 'Lobby', toLobby); }, 1400);
}
const isBot = s => s && s.bot && R.host;
function target(s, i){   // who a bot goes for: somebody it can see, the nearest first, and whoever shot it a little sooner
  let b = null, bs = 1e9; for (const [q, j] of R.seats.map((q, j) => [q, j])) if (q && j !== i && !q.dead && q.f){ const d = q.f.pos.distanceTo(s.f.pos) * (sees(s.f, q.f) ? 1 : 2.2) * (s.f.ai.foe === j ? .7 : 1); if (d < bs){ bs = d; b = q.f; } } return b;
}
const ffa = {
  get leaveText(){ return !duel.over ? 'Leave the match' : R && R.host ? 'Close the room' : 'Leave the room'; }, live:() => !!R && (!R.host || R.seats.some(s => s && s.c)), pauseText:() => ffa.live() ? 'The others are not. They can still shoot you.' : 'Everyone froze politely.',
  title:() => { const s = Math.max(0, Math.ceil(R.M.left)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); },
  rivals:f => R.seats.filter(s => s && !s.dead && s.f && s.f !== f).map(s => s.f),
  strike(f, tgt, dmg, head){ if (R.host) return wound(f.seat, tgt.seat, dmg, head); R.c.send({t:'hit', i:tgt.seat, d:dmg, h:head ? 1 : 0}); return tgt.safeT > 0 ? tgt.hp : tgt.hp - dmg; },
  shot(f, a, e){ const m = {t:'sh', i:f.seat, k:f.t, a:[a.x, a.y, a.z], e}; if (R.host) all(m); else R.c.send(m); },
  wall(f, b){ const m = {t:'wall', x:b.x, z:b.z, hx:b.hx, hz:b.hz}; if (R.host) all(m); else R.c.send(m); },
  key(n){ const s = R.seats[R.me]; if (!s || !s.dead) return; myPiece = 'pnbrqk'[n - 1]; keep(); s.t = myPiece; if (!R.host) R.c.send({t:'pk', p:myPiece}); rows(); say('Next: ' + NAMES[myPiece], loadout(myPiece), 1.5); },
  update(dt){
    const M = R.M, me = R.seats[R.me]; M.left -= dt; if (M.sayT > 0 && (M.sayT -= dt) <= 0) $('say').hidden = true;
    if (me && !me.dead){ me.f.safeT -= dt; if (me.f.safeT > 0 && player.cd > 0) me.f.safeT = 0; playerUpdate(player, dt); }   // shooting ends the protection
    else { const k = M.killer != null && R.seats[M.killer], p = k && k.f && !k.dead ? k.f.pos : null; cam.position.y += (3.2 - cam.position.y) * Math.min(1, dt * 2); if (p){ const y = Math.atan2(cam.position.x - p.x, cam.position.z - p.z), d = ((y - cam.rotation.y + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; cam.rotation.set(cam.rotation.x + (-.25 - cam.rotation.x) * Math.min(1, dt * 4), cam.rotation.y + d * Math.min(1, dt * 4), 0, 'YXZ'); } }
    if (R.host) for (let i = 0; i < 4; i++){
      const s = R.seats[i]; if (!s || !s.in) continue; if (duel.over) return;
      if (s.dead){ if ((s.wait -= dt) <= 0){ if (s.bot && Math.random() < .5) s.t = 'pnbrqk'[Math.floor(Math.random() * 6)]; rise(i); } }
      else if (s.bot){ const f = s.f; f.safeT -= dt; f.ai.look = (f.ai.look || 0) - dt; if (f.ai.look <= 0 || !f.ai.at || R.seats[f.ai.at.seat]?.f !== f.ai.at || R.seats[f.ai.at.seat].dead){ f.ai.look = .5; f.ai.at = target(s, i); } if (f.ai.at) botThink(f, f.ai.at, dt); else phys(f, dt, V3(), false); if (duel.over) return; }
    }
    for (const s of R.seats) if (s && s.f && !s.dead && s.f.net){ s.f.safeT -= dt; remoteUpdate(s.f, dt); if (s.f.safeT > 0) s.f.bub.visible = true; }
    if ((sendT -= dt) <= 0){ sendT = .05;
      if (R.host){ if (R.seats.some(s => s && s.c)) all({t:'s', l:Math.round(M.left * 10) / 10, f:R.seats.map(s => s && s.f && !s.dead ? [r2(s.f.pos.x), r2(s.f.pos.y), r2(s.f.pos.z), r2(s.f.yaw), r2(s.f.hp), s.f.shieldT > 0 || (s.f.net && s.f.net.sh) ? 1 : 0, s.f.rl > 0 || (s.f.net && s.f.net.rl) ? 1 : 0] : 0)}); }
      else if (me && !me.dead) R.c.send({t:'st', x:r2(player.pos.x), y:r2(player.pos.y), z:r2(player.pos.z), yaw:r2(player.yaw), sh:player.shieldT > 0 ? 1 : 0, rl:player.rl > 0 ? 1 : 0}); }
    if (R.host && M.left <= 0) finish();
  },
  leave(){ if (!duel.over && R && R.host && R.seats.some(s => s && s.c)){ all({t:'fend'}); R.on = false; lobby(); return toLobby(); } leaveFfa(); leaveMode(); },
  stop(){ $('say').hidden = true; $('ammo').style.visibility = ''; $('rows').textContent = $('feed').textContent = ''; if (R){ R.M = null; for (const s of R.seats) if (s) s.f = null; if (R.host) R.seats = R.seats.map(s => s && s.bot ? null : s); } }
};
const r2 = v => Math.round(v * 100) / 100;
const put = (s, m) => { const n = s.f && s.f.net; if (n && !s.dead){ n.pos.set(num(m.x, -11.6, 11.6), num(m.y, 0, 12), num(m.z, -11.6, 11.6)); n.yaw = num(m.yaw, -1e4, 1e4); n.sh = m.sh ? 1 : 0; n.rl = m.rl ? 1 : 0; } };
function seenShot(m, i){   // somebody else fired: the sound, the flash and the trails
  const s = R.seats[i]; if (!A || !duel || !duel.mode || !s || !s.f || !Array.isArray(m.a) || !Array.isArray(m.e) || !STATS[m.k]) return; const v = q => V3(num(q[0], -60, 60), num(q[1], -60, 60), num(q[2], -60, 60)), a = v(m.a);
  sfx.shot(m.k, false, ear(s.f.pos)); if (s.f.mf){ s.f.mf.visible = true; s.f.mf.rotation.z = Math.random() * 6; s.f.mfT = .06; } for (const e of m.e.slice(0, 8)) if (Array.isArray(e)) tracer(a, v(e), 0xff8a7a);
}
function wallUp(m){ if (A && duel && duel.mode) A.addBox(num(m.x, -12, 12), num(m.z, -12, 12), num(m.hx, .1, 1.6), num(m.hz, .1, 1.6), 2.2, 0x5a6270).exp = T + 6; }
function fromGuest(i, s, m){   // host: a message from seat i
  switch (m.t){
    case 'who': if ((+m.v || 0) !== NETV){ s.c.send({t:'bye'}); return dropSeat(i); } s.name = cleanName(m.u) || 'Guest ' + (i + 1); if (R.seats.some((x, j) => x && j !== i && x.name === s.name)) s.name += ' ' + (i + 1); s.fresh = false; R.msg = s.name + ' is in.'; lobby(); draw(); break;
    case 'pk': if (isPiece(m.p)) s.t = m.p; if (m.w) s.paint = paintById(m.w).id; if (!R.on){ lobby(); draw(); } break;
    case 'in': if (R.on && !s.in && !s.fresh){ s.in = true; s.wait = 0; } break;
    case 'st': if (R.on) put(s, m); break;
    case 'hit': { const j = m.i | 0; if (R.on && duel && s.in && !s.dead && j >= 0 && j < 4) wound(i, j, num(m.d, 0, 90), !!m.h); break; }
    case 'sh': if (R.on && !s.dead){ m.i = i; all({t:'sh', i, k:m.k, a:m.a, e:m.e}, s); seenShot(m, i); } break;
    case 'wall': if (R.on && !s.dead){ all({t:'wall', x:m.x, z:m.z, hx:m.hx, hz:m.hz}, s); wallUp(m); } break;
    case 'bye': dropSeat(i); break;
  }
}
const people = a => (Array.isArray(a) ? a : []).slice(0, 4).map(x => x && isPiece(x.p) ? seatOf({name:String(x.n || '').slice(0, 24), t:x.p, bot:!!x.b, k:+x.k || 0, d:+x.d || 0}) : null);
function fromHost(m){
  const live = A && duel && duel.mode === ffa;
  switch (m.t){
    case 'lob': R.on = !!m.on; R.o = {goal:GOALS.includes(m.goal) ? m.goal : 10, bots:num(m.bots, 0, 3), lv:Object.hasOwn(BOTS, m.lv) ? m.lv : 'normal', ar:m.ar === 'any' || Object.hasOwn(EXTRA, m.ar) ? m.ar : 'any'}; if (!live){ R.me = num(m.me, 0, 3); R.seats = people(m.seats); draw(); } break;
    case 'fgo': R.on = true; R.me = num(m.me, 0, 3); R.seats = people(m.seats); if (!R.seats[R.me]) break; arena({seed:+m.seed || 0, theme:Object.hasOwn(EXTRA, m.theme) ? m.theme : 'station', goal:num(m.goal, 1, 99)});
      showOv('The match is on', 'First to ' + R.M.goal + ' kills. You only appear in the arena once you press Fight.', 'Fight', () => { hideOv(); lockPointer(); if (R) R.c.send({t:'in'}); }); break;
    case 's': if (live && Array.isArray(m.f)){ R.M.left = num(m.l, 0, 9999); m.f.slice(0, 4).forEach((f, i) => { const s = R.seats[i]; if (!f || !s || !s.f || s.dead) return; s.f.hp = num(f[4], -99, 999); if (i !== R.me) put(s, {x:f[0], y:f[1], z:f[2], yaw:f[3], sh:f[5], rl:f[6]}); }); } break;
    case 'spawn': if (live && isPiece(m.p) && R.seats[m.i]) risen({i:m.i, x:num(m.x, -11, 11), z:num(m.z, -11, 11), yaw:num(m.yaw, -9, 9), p:m.p}); break;
    case 'kill': if (live) killed(m); break;
    case 'ow': if (live && !R.seats[R.me].dead) ouch(R.seats[m.by] && R.seats[m.by].f, num(m.d, 0, 90)); break;
    case 'sh': if (live) seenShot(m, m.i); break;
    case 'wall': if (live) wallUp(m); break;
    case 'nm': { const s = R.seats[m.i]; if (!live || !s) break; clearBody(s); if (m.n){ feed(s.name + ' left. ' + String(m.n).slice(0, 24) + ' takes over.'); Object.assign(s, {name:String(m.n).slice(0, 24), bot:true, dead:true}); } else { feed(s.name + ' left.'); R.seats[m.i] = null; } rows(); break; }
    case 'fend': if (live && !duel.over) ended(); break;
    case 'bye': hostGone(); break;
  }
}
