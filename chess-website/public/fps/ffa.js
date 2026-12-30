import * as THREE from 'three';
import { $, V3, clamp, NAMES, GLYPH, BOTS, EXTRA, STATS, NETV, NO_MOUSE, A, T, player, duel, mode, paused, cfg, cam, sfx, HUMAN, MAT, CODE_CHARS, mkFighter, phys, botThink, remoteUpdate, playerUpdate, ouch, spark, tracer, breakUp, ear, sees, enterMode, become, modeOver, leaveMode, lockPointer, pauseDuel, showOv, hideOv, lsRead, lsWrite, pieceRow, markPick, loadout, useAbility, redraw, setCfg, arm, myName, cleanName, isPiece, api, roomLink, fr, presence, net, openModes, chunks, PGEO, GEO, pickTheme, cast, keyName, FAR, ARMS, setBoss, gunNo, gunOf, myGun, anyGun, pickGun, gunRow, body, announcer, bot, myFinisher, clearField, leftovers } from './game.js';
import { botGadget, ball } from './gadgets.js';
import { gift, handHurts, dropHand, stepHands, underHand, xray, HAND, SEE } from './streaks.js';
import { note } from './record.js';
import { claim, codeOk, myCode, named } from './badge.js'; import { jobKill } from './jobs.js'; import { freshBadge } from './ranked.js';
import { hostGot, watchGot, guestGot, hostMates, guestMates, openChat, muted } from './chat.js';
import { counted, enough, gotLook, gotPic, gunName, lookGuest, ownRig, passOn, sendPics, shotsOf, shownOff, myLook } from './rigs.js';
import { BIGS } from './bigmaps.js'; import { asked, told, powers, steady, hits, kneel, hunted } from './mods.js';
import { ONE, TOSS, JOBS } from './arms.js'; import { finisherOk, anyFinisher, playFinisher } from './finishers.js';
import { deal, choiceOk, ruleOk, ruleName, fillRules } from './rules.js';
import { swapTo, swapKey } from './swap.js';
import { aGun, ago, bars, howYouDied, icon, iconOf, LOST } from './hud.js'; import { TEAMS, colorName, foeCol, manyCols, zomCol, aliveCol } from './colors.js';
import { fly, gloat } from './throws.js';
import { openSurvival } from './survival.js'; import { played } from './menu.js'; import { sprayHost, sprayGuest, sprayCatchUp, dropSprays } from './sprays.js';
import { WAKE, SLEEP, firstZombies, side, smells, biter, zombieArms, groan, lastOne, anyJob, grow, SCREAM, shriek, jobText } from './zombies.js';
import { coopBefore, coopAfter, coopPower, coopAim, coopTakeOver, goneNow, goneIs } from './coop.js';
import { coopStart, coopStop, coopStep, coopState, coopSync, coopHeard, coopHit, coopStrike, coopTarget, coopTake, coopPerk, coopTitle, coopWave, coopScore, coopArms, regrow, coopMayRise, coopCatchUp, coopNow, coopEnd, enemies, foeOf } from './coop.js';
import { aiming } from './scope.js';
import { habit, tipOf, boast, kept } from './brain.js'; import { knock as shoved, act, flagsOf, takeFlags } from './moves.js'; import { camRec, camShot, camFrom, camStep, camDraw, camOff, replaying } from './groupcam.js'; import { heatOf } from './fightmusic.js'; import { line } from './announce.js';
import { showResults, medalsOf, paintVote, newVote, winner, blank, pack, unpack, aim as aimOf, clock as mins } from './results.js'; import { leader, crownOn, crownOff, BOUNTY } from './crown.js'; import { mapStep, mapOff, baseTurn } from './minimap.js';
import { gotKey, heirs, heard as gotHeirs, keepFor, returned, link, open as openLine, lostHost, remember, forget, secret, setAside, takeBack, flush, SILENT, HOLD, SEAT } from './takeover.js';
import { bracket, cupBegin, cupCall, cupClose, cupEnd, cupFoe, cupGot, cupHeat, cupIn, cupKill, cupLoad, cupMay, cupPress, cupRows, cupSpot, cupState, cupStep, cupStop, cupTail, cupTitle, called as cupCalled, duelsOf, forSeat, inView, layers, placeOf, placeText, sameLayer } from './cup.js';
import { climb, fall, top, pieceOf, ladder, ladderOff, nowA, withGun } from './promotion.js';
import { FELL, HEAL, STOMP, SAFE_Q, health, giantArms, firstQueen, hurtMost, stompDmg, stomped, botStomp, regalia } from './giant.js';
import { HIDE, HIDER, FINE, MERCY, PLACES, anyLook, blindfold, clampLook, cough, facing, firstHunters, found, furnish, hear, hideCam, hideHud, hideOff, hunt, lurk, nameOf, nextCough, solid, stepProps, strip, turn, wasted, wear as wearProp } from './hide.js';
import { watchFrom, watchNext, watchKey, watchStep, watchOff, watched } from './watch.js';
/* FPS Chess, everything with more than two: free-for-all, team deathmatch, flags, One shot, Promotion (promotion.js), Infection (zombies.js), Giant queen (giant.js), Hide and Seek (hide.js), the Duel cup (cup.js) and Survival with friends (coop.js), two to eight pieces in one arena. Nothing is rated. Beating real people gives a little XP (record.js).

   Everybody is connected to the one who made the room (the host), and nobody else. The host's computer runs the bots and keeps
   everyone's health and score; each player works out their own movement and what their own shots hit, and tells the host.
   The room has the same kind of code as a duel, so invites and links work the same way; the first message says what it is.

   host to guests:  lob: the lobby   fgo: a match starts   s: where everyone is and who fired, 20 times a second   said: a ping or a message for one team   chat, mates: see chat.js   kill, spawn, ow (you were hit), wall, nm (a seat changed hands), hand (a giant one comes down), fend: it is over, and who finishes whom
                    wa: who is watching   turn: somebody is a zombie now, without having been caught   en, ex, cw, cb, cn, down: see coop.js
                    z: everybody's numbers for the results, and who is ready, every few seconds   hr, mvd: see takeover.js   ot: overtime   vt: who wants which map next   ho: the fight goes on   scr: a zombie screamed
                    up: somebody is another piece now, on the spot   queen: somebody is the giant one now   stomp: she stomps   fine: that was real furniture   self: and it was the last thing they did   cgh: somebody coughed
   both ways:       spi, spr: see sprays.js   pr: a hider turns into something else
                    cup: the bracket, whole, after every change (host to guests), call: who I think wins this one (guests to host), see cup.js
   guests to host:  fx: my finisher   hand: I want mine here   pk: my piece and its gun   tm: I want the other team   in: I am ready   st: where I am and what I fired   say: a ping or a message   hit, wall   seat: I would rather watch, or play   perk: see coop.js   aim: how many shots I fired and how many hit   vote: this map next   job: which zombie I want to be   scr: I scream   stomp: I stomp   kh, gone: see takeover.js   hid: nobody looks at my tab

   Watching: somebody without a seat (R.watch at the host) hears everything everyone hears, and nothing that is only for one team. They see through walls and
   fly wherever they like, so while a match runs the host passes on nothing they say: no chat, no pings. Their camera is in watch.js.
   Whoever finds the room full watches, and gets the first seat that comes free.
   When the host goes somebody else takes over, and whoever drops out can come back: takeover.js. So every guest has to know everything the next host needs.

   Why eight: the host sends everybody to everybody, so its upload grows with the square of the number of players.
   Measured with eight: about 0.2 Mbit/s up for the host, and 0.2 ms of work per frame for seven bots. Drawing the map costs far more than that. */
const KEY = 'chessfile.fpsffa', MAX = 8, SAFE = 1.6;
const KINDS = {   // goal: the usual one. wait: seconds you stay dead
  ffa:{name:'Free-for-all', text:'Everyone against everyone.', goals:[5, 10, 15, 25], goal:10, unit:'kills', secs:480, wait:3},
  team:{name:'Team deathmatch', text:'Two teams, most kills wins. You can\u2019t hit your own team.', goals:[25, 50, 100], goal:50, unit:'kills', secs:480, wait:3, teams:true},
  flags:{name:'Capture the flags', text:'Stand by a flag to raise it. At the top it is yours and earns points, until they pull it all the way down.', goals:[200, 400, 800], goal:400, unit:'points', secs:900, wait:4, teams:true, flags:true},
  one:{name:'One shot', text:'Sniper rifles only, and one hit is enough. No upgrades, no excuses.', goals:[5, 10, 15, 25], goal:15, unit:'kills', secs:480, wait:2, plain:true, one:true},
  zom:{name:'Infection', text:'One zombie pawn, or two from six players on. Whoever they catch joins them. The last one standing wins.', goals:[120, 180, 300], goal:180, unit:'time', wait:4, sides:true, zom:true, turns:true, min:3},
  promo:{name:'Promotion', text:'Everybody starts as a pawn, and kills promote you to the next piece and its gun. A shove off the board demotes. Get enough as the king to win.', goals:[1, 2, 3], goal:2, goalT:'Per promotion', unit:'kills', secs:600, wait:2, plain:true, promo:true, pts:true, same:true, fixed:true},
  giant:{name:'Giant queen', text:'One player is a giant, and the rest of you have to bring her down. Whoever hurts her most is the next one.', goals:[20, 30, 50], goal:30, unit:'points', secs:480, wait:3, plain:true, sides:true, giant:true, pts:true, min:3},
  hide:{name:'Hide and Seek', text:'Hiders are furniture: a die, a pencil, a dead pawn. Hunters lose health for shooting the real thing. Whoever is found hunts along.', goals:[120, 180, 240], goal:180, unit:'time', wait:4, plain:true, sides:true, hide:true, turns:true, fixed:true, min:3},
  cup:{name:'Duel cup', text:'A bracket. All duels of a round run at once, and everybody watches the final, which takes one win more.', goals:[1, 2, 3], goal:2, unit:'duels', secs:9999, wait:4.2, plain:true, cup:true, min:3},
  coop:{name:'Survival with friends', text:'The endless pawns, with up to four of you. Whoever goes down is back after the wave, if anybody is left to finish it.', goals:[0], goal:0, unit:'', wait:0, sides:true, plain:true, coop:true, max:4}
};   // sides: some of you can't hurt each other, but there are no teams to pick. plain: no killstreaks. turns: whoever is caught changes sides. pts: s.q counts, not the kills. same: nobody picks a piece. fixed: no choice of weapons
const BOTN = ['Gary', 'Bertha', 'Vlad', 'Pip', 'Duchess', 'Rocco', 'Olga', 'Kevin', 'Sir Loses', 'Mildred', 'Blunderbuss'];
export const num = (v, a, b) => { v = +v; return isFinite(v) ? clamp(v, a, b) : 0; };
let R = null;   // the room: {host, hs: the seat of the host, vote: see results.js, kept, heirs, seek: see takeover.js, code, peer, me: my seat, seats:[null or {name, t, tm: team, bot, c, k, d, q: flags raised, f, dead, wait, rx}], watch: at the host, who only looks: [{c, name, want: would rather play}], crowd: their names, o: options, on: a match is running, M: the match}
const CROWD = 4, GHOST = {name:'', t:'p', tm:-1, k:0, d:0, q:0, st:0, hand:0, f:null, dead:true};   // CROWD: how many can watch. GHOST: somebody without a seat
export const options = () => opts, ME = () => R && R.seats[R.me] || GHOST;
let built = false, opts = null, myPiece = 'q';

/* ---------- the lobby ---------- */
export const ffaBusy = () => !!R, room = () => R, watching = () => !!R && R.me < 0, teamGame = () => !!R && !!KIND().teams, sideColor = i => colOf(i);   // the last three are for chat.js
const seatOf = o => ({name:'', own:'', t:'q', tm:0, bot:false, c:null, k:0, d:0, q:0, f:null, dead:true, wait:0, rx:Date.now(), g:0, st:0, hand:0, z:blank(), job:0, ...o});   // g: which gun, st: kills since the last death, hand: a giant one is waiting, own: the piece they picked, in modes where everybody is the same one, z: numbers for the results, job: which kind of zombie, key: see takeover.js, away: until when we wait for this one
const pickFor = (s, t) => { if (s.own) s.own = t; else s.t = t; }, unmask = () => { for (const s of R.seats) if (s && s.own){ s.t = s.own; s.own = ''; } };
const mapOk = k => Object.hasOwn(EXTRA, k) || Object.hasOwn(BIGS, k), nobody = () => Array(MAX).fill(null);
function cleanOpts(o){   // from the last visit, or from the host
  const kind = Object.hasOwn(KINDS, o.kind) ? o.kind : 'ffa', g = o.goals || {}, goals = {}; for (const k in KINDS) goals[k] = KINDS[k].goals.includes(g[k]) ? g[k] : KINDS[k].goal;
  return {kind, goals, size:Number.isInteger(o.size) && o.size >= 2 && o.size <= MAX ? o.size : 6, fill:o.fill !== false, lv:Object.hasOwn(BOTS, o.lv) ? o.lv : 'normal', ar:mapOk(o.ar) ? o.ar : 'any', see:o.see !== false, w:choiceOk(o.w)};   // see: friends find this room on the main screen
}
let group = 'ffa';   // the last kind of group match. Survival has its own place in the menu, so it isn't remembered as one
function load(){ const o = lsRead(KEY, {}); opts = cleanOpts(o); if (opts.kind === 'coop') opts.kind = 'ffa'; group = opts.kind; myPiece = isPiece(o.t) ? o.t : 'q'; }
const keep = () => lsWrite(KEY, {...opts, kind:opts.kind === 'coop' ? group : opts.kind, t:myPiece});
const O = () => R && !R.host ? R.o || cleanOpts({}) : opts, KIND = () => KINDS[O().kind];
const inTeam = t => R.seats.filter(s => s && s.tm === t).length, folk = () => R.seats.filter(s => s && !s.bot).length;
const sizeNow = () => { const n = Math.max(O().size, folk()); const K = KIND(); return K.teams ? Math.min(MAX, n + n % 2) : clamp(n, K.min || 2, Math.max(K.max || MAX, folk())); };   // teams are even, and nobody is thrown out for making it smaller
const colOf = i => !R.seats[i] ? '#c9ced6' : KIND().teams ? TEAMS[R.seats[i].tm].col : KIND().turns && R.M ? (R.seats[i].tm ? KIND().hide ? TEAMS[1].col : zomCol() : aliveCol()) : KIND().giant && R.M && R.seats[i].tm ? '#ffd23d' : KIND().coop ? manyCols()[[0, 2, 5, 6][i % 4]] : manyCols()[i];
const sided = () => !!R.M && !!(R.M.K.teams || R.M.K.sides), most = () => KIND().max || MAX;   // sided: with the same tm you can't hurt each other
function level(){ if (!KIND().teams) return; const cap = sizeNow() / 2; for (const t of [0, 1]) for (let i = MAX - 1; i >= 0 && inTeam(t) > cap; i--) if (R.seats[i] && R.seats[i].tm === t) R.seats[i].tm = 1 - t; }   // nobody's team is too full
function swap(i){   // host: this one wants the other team
  const s = R.seats[i]; if (!s || R.on || !KIND().teams) return; if (inTeam(1 - s.tm) >= sizeNow() / 2){ R.msg = 'The ' + TEAMS[1 - s.tm].name.toLowerCase() + ' team is full. Somebody has to switch first, or make the teams bigger.'; return draw(); } s.tm = 1 - s.tm; lobby(); draw();
}
function build(){
  if (built) return; built = true; pieceRow('ffaMe', 'pnbrqk', t => { myPiece = t; keep(); if (!R) return; if (R.seats[R.me]) R.seats[R.me].t = t; if (R.host) lobby(); else R.c.send({t:'pk', p:t, g:gunOf(t)}); draw(); });
  for (const k in KINDS) if (k !== 'coop'){ const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = KINDS[k].name; b.setAttribute('role', 'radio'); b.onclick = () => { if (!R || !R.host) return; opts.kind = k; R.vote = null; keep(); lobby(); draw(); }; $('ffaKind').append(b); }
  $('ffaKind').onkeydown = e => { const d = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[e.key]; if (!d || !R || !R.host) return; e.preventDefault(); const all = [...$('ffaKind').children], n = all[(all.indexOf(document.activeElement) + d + all.length) % all.length]; n.click(); n.focus(); };
  $('ffaFill').add(new Option('Bots', 1)); $('ffaFill').add(new Option('Stay empty', 0)); for (const k in BOTS) $('ffaLv').add(new Option(BOTS[k].name, k));
  $('ffaAr').add(new Option('Surprise me', 'any')); for (const [n, list] of [['Big', Object.entries(BIGS).map(([k, m]) => [k, m.name])], ['Small', Object.entries(EXTRA)]]){ const g = document.createElement('optgroup'); g.label = n; for (const [k, t] of list) g.append(new Option(t, k)); $('ffaAr').add(g); }
  const ch = (id, f) => { $(id).onchange = e => { f(e.target.value); keep(); lobby(); draw(); }; }; ch('ffaGoal', v => { opts.goals[opts.kind] = +v; }); ch('ffaSize', v => { opts.size = +v; }); ch('ffaFill', v => { opts.fill = v === '1'; }); ch('ffaLv', v => { opts.lv = v; }); ch('ffaAr', v => { opts.ar = v; if (R) R.vote = null; }); fillRules($('ffaW')); ch('ffaW', v => { opts.w = v; });
  $('ffaSee').onchange = e => { opts.see = e.target.checked; keep(); }; $('ffaGo').onclick = begin; $('ffaNo').onclick = () => { const s = R && R.host && KIND().coop; leaveFfa(); if (s) openSurvival(); else openModes(); }; $('ffaAlone').onclick = () => { leaveFfa(); openSurvival(); };
  addEventListener('keydown', e => { if (e.code === 'Escape' && !$('ffa').hidden && R && R.host && !R.peer && !R.on && mode === 'board'){ e.stopImmediatePropagation(); $('ffaNo').click(); } }, true);   // like the other windows, but never with an open room
}
export function openFfa(kind){
  if (mode !== 'board' || net || NO_MOUSE) return; load(); build(); freshBadge(); if (kind) opts.kind = kind;
  R = {host:true, code:'', me:0, hs:0, kept:new Map(), seats:[seatOf({name:myName() || 'Guest', t:myPiece}), ...nobody().slice(1)], watch:[], crowd:[], on:false, msg:'Start right away with bots, or open the room and wait for friends.'};
  draw(); $('ffa').hidden = false; $('ffaGo').focus();
}
export function againFfa(kind){ openFfa(kind); begin(); }   // from the main screen, with the choices of last time. The lobby stays open if there is nobody to fight
export function openRoomInfo(){ return R && R.host && R.peer && R.code && opts.see ? {code:R.code, kind:opts.kind, n:Math.min(folk(), most()), max:most(), on:!!R.on} : null; }   // what friends get to see
function openRoom(then){
  const r = R; if (r.peer) return then && then(); const code = Array.from({length:5}, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(''), p = r.peer = new Peer('fpschess-' + code); r.msg = 'Opening the room\u2026'; draw();
  p.on('open', () => { if (R !== r) return; r.code = code; secret(r); r.msg = 'The room is open. Friends join with the code, the link or an invite.'; draw(); if (then) then(); });
  p.on('disconnected', () => { if (R === r) try { p.reconnect(); } catch (e){} });
  p.on('error', e => { if (R !== r) return; if (!r.code){ r.peer = null; if (e.type === 'unavailable-id') return openRoom(then); r.msg = 'Could not open the room (' + e.type + '). Bots are still up for it.'; draw(); } });
  p.on('connection', c => { const go = () => { if (R === r) enter(c, c.metadata || {}); else c.close(); }; if (c.open) go(); else c.on('open', go); });
}
export function place(){   // host: a seat for one more person, or -1. During a match a bot makes room: a zombie if there is one, and otherwise on the team with fewer people
  if (folk() >= most() || (R.on && KIND().cup)) return -1; const free = R.seats.indexOf(null); if (!R.on) return free;
  const crowd = [0, 1].map(t => R.seats.filter(s => s && !s.bot && s.tm === t).length), z = KIND().turns, g = KIND().giant, bots = R.seats.filter(s => s && s.bot).sort((a, b) => z ? b.tm - a.tm : g ? a.tm - b.tm : crowd[a.tm] - crowd[b.tm]);
  return bots[0] ? R.seats.indexOf(bots[0]) : R.seats.filter(s => s).length < most() ? free : -1;
}
export function sit(i, p, quiet){   // host: p gets seat i
  const old = R.seats[i], late = R.on && KIND().turns, s = seatOf({...p, tm:late ? 1 : KIND().giant ? 0 : old ? old.tm : inTeam(1) < inTeam(0) ? 1 : 0, k:old ? old.k : 0, d:old ? old.d : 0, q:old ? old.q : 0}); if (old) clearBody(old); s.perks = {}; s.took = 0; R.seats[i] = s; if (old) seated(i, quiet ? '' : old.name + ' makes room for somebody.'); return s;
}
export function enter(c, md){   // somebody wants in. md: what they said while knocking
  if (md.back) return void returned(c); const play = !md.watch, i = play ? place() : -1;
  if (i < 0 && R.watch.length >= CROWD){ c.send({t:'go', ffa:1, full:1}); return setTimeout(() => c.close(), 800); }
  if (i >= 0) sit(i, {name:'Joining\u2026', c, fresh:true}); else R.watch.push({name:'', c, fresh:true, want:play, t:'q', g:0, rx:Date.now()}); lobby(); draw(); c.send({t:'go', gid:'', u:myName(), v:NETV, duel:1, ffa:1}); listen(c);
}
export function listen(c){   // host: everything that comes in on this line. The seat it belongs to can change
  const r = R, mine = () => R === r && r.host ? r.seats.findIndex(s => s && s.c === c) : -1, looks = () => R === r && r.host && r.watch.find(w => w.c === c);
  const gone = () => { const j = mine(), w = looks(); if (j >= 0) dropSeat(j, 'gone'); if (w) dropWatch(w); };
  c.on('data', m => { if (R !== r || !m || typeof m !== 'object') return; const j = mine(), s = j >= 0 ? r.seats[j] : looks(); if (!s) return; s.rx = Date.now(); if (j >= 0) fromGuest(j, s, m); else fromWatcher(s, m); }); c.on('close', gone); c.on('error', gone);
}
function newcomer(p, m){   // host: the first thing they say is who they are. False: another version
  if ((+m.v || 0) !== NETV){ p.c.send({t:'bye'}); return false; } let n = cleanName(m.u) || 'Guest ' + (R.seats.indexOf(p) + 1 || 9 + R.watch.indexOf(p)); if (p.back && !cleanName(m.u)) n = p.back; while ([...R.seats, ...R.watch].some(x => x && x !== p && x.name === n)) n += ' ' + (2 + Math.floor(Math.random() * 90)); p.name = n; p.fresh = false; return true;
}
function crowd(x){ R.crowd = R.watch.filter(w => !w.fresh).map(w => w.name); all({t:'wa', l:R.crowd, x}); if (x){ if (R.M) feed(x); else R.msg = x; } draw(); }   // everybody may know who is looking
function dropWatch(w){ const i = R.watch.indexOf(w); if (i < 0) return; R.watch.splice(i, 1); try { w.c.close(); } catch (e){} crowd(w.fresh ? '' : w.name + ' stopped watching.'); }
function placeWaiting(){   // host: whoever waits for a seat gets it as soon as there is one
  for (const w of [...R.watch]) if (w.want && !w.fresh){ const i = place(); if (i < 0) return; R.watch.splice(R.watch.indexOf(w), 1); const s = sit(i, {name:w.name, c:w.c, t:w.t, g:w.g, rig:w.rig, rb:w.rb}); crowd(R.on ? '' : s.name + ' has a seat now.'); if (R.on && duel && !duel.over) lateTo(i); else { lobby(); draw(); } }
}
function standUp(i){   // host: seat i would rather watch. Only between two matches
  const s = R.seats[i]; if (R.on || !s.c || s.fresh || R.watch.length >= CROWD) return; R.seats[i] = null; R.watch.push({name:s.name, c:s.c, fresh:false, want:false, t:s.t, g:s.g, rig:s.rig, rb:s.rb, rx:Date.now()}); crowd(s.name + ' is watching.'); placeWaiting(); lobby(); draw();
}
function fromWatcher(w, m){   // host. There is no case for anything they could tell a player with while a match runs
  switch (m.t){
    case 'who': if (!w.fresh) break; if (!newcomer(w, m)) return dropWatch(w); crowd(w.name + (w.want ? ' is waiting for a seat.' : ' is watching.')); if (R.on && duel && !duel.over) catchUp(w.c, -1, w.want); else lobby(); placeWaiting(); break;
    case 'pk': w.rb = codeOk(m.rb); if (isPiece(m.p)){ w.t = m.p; w.g = gunNo(m.p, m.g); } case 'lk': case 'gpi': if (m.t === 'gpi' || m.w) lookGuest(m, w, () => -1, () => false); break;
    case 'seat': w.want = !m.w; if (w.want) placeWaiting(); if (R.watch.includes(w) && !R.on) lobby(); break;
    case 'chat': if (!R.on) watchGot(w, m); break;
    case 'mod': if (R.on && A && R.M && !w.fresh) asked(-1, w, m); break;   // only with a pass from the server, see mods.js
    case 'call': if (live() && R.M.K.cup && !w.fresh) cupCalled({seat:-1, o:w}, m); break;
    case 'kh': gotKey(w, m.h); break;
    case 'bye': case 'gone': dropWatch(w); break;
  }
}
export function dropSeat(i, how){   // how: 'gone' when the line broke or the page closed, so they may come back. Otherwise they left
  const s = R.seats[i]; if (!s) return; const on = live(), e = how === 'gone' && !s.away ? keepFor(i, s) : null; try { s.c && s.c.close(); } catch (x){}
  if (e && on && !opts.fill && !KIND().sides){ clearBody(s); Object.assign(s, {c:null, away:Date.now() + SEAT, held:true, dead:true, in:false}); seated(i, s.name + ' dropped out. Their seat is kept for ' + SEAT / 1000 + ' seconds.'); return heirs(); }   // without bots nobody would hold it
  R.seats[i] = null; if (s.f) clearBody(s); if (R.vote) delete R.vote.by[i];
  if (!on){ if (!s.fresh) R.msg = s.name + ' left.'; placeWaiting(); lobby(); draw(); return heirs(); }
  if (opts.fill || KIND().sides && !KIND().coop){ const b = R.seats[i] = seatOf({name:botName(), t:s.own || s.t, tm:s.tm, bot:true, in:true, k:s.k, d:s.d, q:s.q, wait:1, job:s.job, perks:s.perks, took:s.took, gone:s.gone}); if (e) e.bot = b.name; seated(i, (s.fresh ? '' : s.name + (e ? ' dropped out. ' : ' left. ')) + b.name + (e ? ' keeps the seat warm.' : ' takes over.')); }
  else { seated(i, s.fresh ? '' : s.name + ' left.'); const l = R.seats.filter(x => x && (x.in || x.away)); if (KIND().coop ? !l.some(x => !x.dead) && coopWave() : KIND().teams ? new Set(l.map(x => x.tm)).size < 2 : l.length < 2) return finish(); }
  placeWaiting(); heirs();
}
function seated(i, x){ const s = R.seats[i]; dropSprays(i); all({t:'nm', i, f:s && !s.fresh ? face(s) : 0, x}, s); if (s && s.rig) passOn(i, s.rig, m => all(m, s)); if (x) feed(x); rows(); hostMates(); }   // during a match: somebody else sits here now
export const all = (m, not) => { for (const s of [...R.seats, ...R.watch]) if (s && s.c && s !== not) try { s.c.send(m); } catch (e){} };   // also to whoever is watching, so never anything for one team
export const face = s => s && {n:s.name, p:s.own || s.t, m:s.tm, b:s.bot ? 1 : 0, k:s.k, d:s.d, q:s.q, rb:s.bot ? '' : R.host && s === R.seats[R.me] ? myCode() : s.rb || ''}, faces = () => R.seats.map(s => s && s.fresh ? null : face(s));
export function lobby(){ if (!R || !R.host) return; if (!R.on) level(); R.seats.forEach((s, i) => { if (s && s.c && !s.fresh) s.c.send({t:'lob', me:i, seats:faces(), o:opts, on:R.on ? 1 : 0, wa:R.crowd}); }); for (const w of R.watch) if (!w.fresh) w.c.send({t:'lob', me:-1, seats:faces(), o:opts, on:R.on ? 1 : 0, wa:R.crowd, w:w.want ? 1 : 0}); hostMates(); }
export function ffaJoined(c, p, code, host, v, again){   // we came in through somebody's code
  if (NO_MOUSE){ try { p.destroy(); } catch (e){} return showOv('A mouse is needed', 'Free-for-all is all aiming, and there are no dice for this many.', 'Main screen', hideOv); }
  load(); build(); $('surv').hidden = true; hideOv(); const r = R = {host:false, code, peer:p, c, me:-1, seats:nobody(), crowd:[], on:false, hs:0, hostName:host || 'The host', rx:Date.now(), msg:'You are in. The host starts the match.', got:fromHost, again};
  link(r, c, fromHost); if (v !== NETV) return hostGone('Different versions'); openLine(r); sendLook('pk'); draw(); $('ffa').hidden = false;
}
export function sendLook(t){ const w = myLook(); R.lookIs = JSON.stringify(w); R.c.send({t, p:myPiece, g:gunOf(myPiece), w, rb:myCode()}); sendPics(R.c, m => R.c.send(m)); }   // to the host, who tells the others
const shown = (m, s) => { lookGuest(m, s, () => R.seats.indexOf(s), () => !!R && R.on && !!R.M && !s.fresh && R.seats.includes(s)); if (m.t !== 'gpi') wear(s); };   // host: from a guest
function wear(s){ if (s.f && s.f.mesh && !s.dead && !s.f.st.reach && A) arm(s.f, s.rig); }
export function hostGone(why){
  const n = R.hostName, playing = !!duel; leaveFfa(); if (playing && duel) leaveMode();
  showOv(why || n + ' left', why === 'Connection lost' ? 'Nobody in that room can be reached any more. Is your internet still there?' : why ? 'Both of you should reload the page, then try again.' : 'The room went down with its host.', 'Main screen', hideOv);
}
export function leaveFfa(){   // close the room, or leave it
  if (!R) return; tally(); forget(); const r = R; R = null; $('ffa').hidden = true; if (r.host) for (const s of [...r.seats, ...r.watch]) if (s && s.c) try { s.c.send({t:'bye'}); } catch (e){}
  if (!r.host) try { r.c.send({t:'bye'}); } catch (e){} for (const p of [r.peer, r.door]) if (p) setTimeout(() => { try { p.destroy(); } catch (e){} }, 400);
}
export function leaveQuiet(){ aside(); R = null; $('ffa').hidden = true; if (duel) leaveMode(); }   // for a moment: we come right back in through the front door
setInterval(() => {   // still there?
  if (!R) return; const now = Date.now(); if (R.host){ R.seats.forEach((s, i) => { if (!s) return; if (s.away){ if (now > s.away) dropSeat(i); } else if (s.c && now - s.rx > 15000) dropSeat(i, 'gone'); }); for (const w of [...R.watch]) if (now - w.rx > 15000) dropWatch(w); } else if (!R.seek && now - R.rx > SILENT) lostHost();
}, 1000);
setInterval(() => { if (!R) return; if (R.host) all({t:'ka'}); else try { R.c.send({t:'ka'}); } catch (e){} remember(); }, 5000);
document.addEventListener('visibilitychange', () => { if (R && !R.host) try { R.c.send({t:'hid', h:document.hidden ? 1 : 0}); } catch (e){} });   // a hidden tab stands still, so it should not be the next host
/* ---------- how good everybody's connection is: how long a message to the host takes there and back. An older version doesn't answer, and gets no bars ---------- */
function pinged(o, m){   // o: whose line it is. The seat at the host, the room for a guest
  if (m.t === 'pg'){ try { o.c.send({t:'po', a:m.a}); } catch (e){} return; } const d = Number.isFinite(m.a) ? performance.now() - m.a : -1; if (d >= 0 && d < 60000) o.ms = ago(o.ms, d);
}
const lineOf = o => o.ms == null ? null : Date.now() - o.rx > LOST ? -1 : Math.round(o.ms);
const msOf = i => { const s = R.seats[i]; return !s || s.bot || s.fresh ? null : R.host ? s.c ? lineOf(s) : null : i === R.me || i === R.hs ? lineOf(R) : (R.pings || [])[i]; };   // the host has no line to themselves
function barsOf(i){ const s = R.seats[i]; if (!s || s.bot) return []; const e = document.createElement('span'), b = bars(msOf(i)); e.dataset.bar = i; if (b) e.append(b); return [e]; }   // what goes next to a name
function paintBars(){ for (const e of document.querySelectorAll('[data-bar]')){ const b = bars(msOf(+e.dataset.bar)); e.replaceChildren(...(b ? [b] : [])); } }
setInterval(() => {
  if (!R) return; const m = {t:'pg', a:performance.now()}; if (!R.host){ try { R.c.send(m); if (R.M && R.me >= 0 && duel && !duel.over) R.c.send(aimNow()); } catch (e){} return paintBars(); }
  if (!R.seats.some(s => s && s.c) && !R.watch.length) return; heirs(); if (R.M && !duel.over){ numbers(); all({t:'z', ...(R.M.K.coop && {gn:goneNow()}), z:R.seats.map(s => s ? pack(s.z) : 0), n:R.seats.map(s => s && s.in ? 1 : 0), q:R.seats.map(s => s ? [s.q, s.k, s.d] : 0)}); } for (const s of R.seats) if (s && s.c && !s.fresh) try { s.c.send(m); } catch (e){} all({t:'pi', l:R.seats.map(s => s && s.c && !s.fresh ? lineOf(s) : null)}); paintBars();
}, 2000);
export function draw(){
  if (!R) return; const o = O(), K = KIND(), n = sizeNow(), el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; }, btn = (x, f) => { const b = el('button', x); b.type = 'button'; b.onclick = f; return b; };
  $('ffaT').textContent = K.name; $('ffaMsg').textContent = !R.host && R.on && !R.seek ? 'A match is running.' : R.host && R.vote && !R.on && Object.keys(R.vote.by).length ? R.msg + ' The vote decides the map.' : R.msg; $('ffaKindT').textContent = K.text; $('ffa').classList.toggle('same', !!K.one || !!K.same || R.me < 0); markPick('ffaMe', myPiece); if (K.one || K.same || R.me < 0) $('ffaGun').textContent = ''; else gunRow($('ffaGun'), myPiece, () => { if (R && !R.host) R.c.send({t:'pk', p:myPiece, g:gunOf(myPiece)}); }); $('ffaMeT').textContent = R.me < 0 && !R.host ? (R.want ? 'You get the first seat that comes free.' : 'You are only here to watch. While a match runs, watchers can\u2019t talk to the players.') : K.one ? 'Everybody is a bishop with the same rifle.' : K.promo ? 'Everybody climbs from pawn to king. You carry the guns you picked in the other modes, and you can change them on the way.' : body(myPiece) + (K.zom ? '. That is you until somebody catches you.' : K.hide ? '. That is you with a gun, as a hunter. Hiders are whatever they want to be.' : K.giant ? '. That is you until you are the giant.' : '. You can change it whenever you are dead, so soon.');
  $('ffaKind').hidden = !!K.coop; $('ffaWho').hidden = !K.coop || !R.host || !!R.peer;   // with the room open, one wrong click would throw everybody out
  for (const b of $('ffaKind').children){ const on = b.dataset.k === o.kind; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; b.disabled = !R.host && !on; }
  const box = $('ffaSeats'), seat = (i, tm) => {   // one place at the table. i: who sits there, or -1
    const s = R.seats[i], d = el('div', null, s ? '' : 'free'), g = el('i', (s ? GLYPH[s.t] : GLYPH.p) + '\uFE0E'), t = named(el('span', s ? s.name + (i === R.me ? ' (you)' : '') : o.fill ? 'Bot' : 'Empty'), s && !s.bot && s.name), cb = i >= 0 ? barsOf(i) : [], c = tm != null ? TEAMS[tm].col : s ? colOf(i) : 'var(--line)'; d.style.setProperty('--k', c); if (s || tm != null) g.style.color = c; g.setAttribute('aria-hidden', 'true');
    t.append(el('small', s ? s.away ? 'Coming back\u2026' : NAMES[s.t] : o.fill ? BOTS[o.lv].name : 'Waiting for someone')); d.append(g, t, ...cb); if (tm != null && s && !s.fresh && !R.on && (R.host || i === R.me)){ const b = btn('Switch', () => R.host ? swap(i) : R.c.send({t:'tm'})); b.setAttribute('aria-label', 'Move ' + s.name + ' to the ' + TEAMS[1 - tm].name.toLowerCase() + ' team'); d.append(b); } return d;
  };
  box.textContent = ''; box.style.setProperty('--n', K.teams ? n / 2 : n <= 4 ? n : Math.ceil(n / 2)); const ids = [...R.seats.keys()].filter(i => R.seats[i]);
  if (K.teams) for (const t of [0, 1]){ const l = ids.filter(i => R.seats[i].tm === t); for (let j = 0; j < n / 2; j++) box.append(seat(j < l.length ? l[j] : -1, t)); } else for (let j = 0; j < n; j++) box.append(seat(j < ids.length ? ids[j] : -1, null));
  const wl = $('ffaWa'); wl.textContent = ''; if (R.crowd.length) wl.append('Watching: ' + R.crowd.join(', ') + '. '); if (!R.host && !R.on && R.seats.some(s => s)) wl.append(btn(R.me >= 0 ? 'Watch instead' : R.want ? 'Just watch' : 'Take a seat', () => { const w = R.me >= 0 || R.want; R.want = !w; R.c.send({t:'seat', w:w ? 1 : 0}); draw(); }));
  $('ffaSeeL').hidden = !R.host || !R.code || !myName(); $('ffaSee').checked = opts.see; $('ffaWL').hidden = !!(K.one || K.fixed); const code = $('ffaCode'), friends = $('ffaFr'), people = folk(); code.textContent = friends.textContent = '';
  if (R.code){ code.append(el('span', 'Room code'), el('b', R.code)); if (R.host){ const b = btn('Copy link', () => { const done = t => { b.textContent = t; }; try { navigator.clipboard.writeText(roomLink(R.code)).then(() => done('Copied'), () => done(roomLink(R.code))); } catch (e){ done(roomLink(R.code)); } }); code.append(b); } }
  else if (R.host) code.append(btn('Open the room for friends', () => openRoom()));
  if (R.host && fr && people < most()) for (const f of fr.friends.filter(f => presence.has(f.name.toLowerCase())).slice(0, 8)){ const b = btn('Invite ' + f.name, () => openRoom(() => { api('/api/invite', 'POST', {username:f.name, kind:'fps', code:R.code}).then(() => { if (R){ R.msg = 'Invited ' + f.name + '.'; draw(); } }, () => { if (R){ R.msg = 'The invite did not go through. Send the code instead.'; draw(); } }); })); friends.append(b); }
  const goal = $('ffaGoal'), size = $('ffaSize'); goal.textContent = size.textContent = ''; $('ffaGoalL').hidden = !!K.coop; $('ffaGoalT').textContent = K.turns ? 'Time' : K.goalT || 'First to'; for (const g of K.goals) goal.add(new Option(K.turns ? g / 60 + ' minutes' : g + ' ' + (g === 1 ? K.unit.slice(0, -1) : K.unit), g)); for (let i = K.min || 2; i <= Math.max(most(), n); i += K.teams ? 2 : 1) size.add(new Option(K.teams ? i / 2 + ' against ' + i / 2 : i, i));
  for (const q of $('ffaAr').querySelectorAll('option')) q.disabled = q.value !== 'any' && !fits(q.value);
  for (const [id, v] of [['ffaGoal', o.goals[o.kind]], ['ffaSize', n], ['ffaFill', o.fill ? 1 : 0], ['ffaLv', o.lv], ['ffaW', o.w], ['ffaAr', fits(o.ar) ? o.ar : 'any']]){ $(id).value = v; $(id).disabled = !R.host || (id === 'ffaLv' && !o.fill); }
  const alone = !o.fill && (K.teams ? !inTeam(0) || !inTeam(1) : people < (K.min || 2)), many = people > most(); $('ffaGo').hidden = !R.host; $('ffaGo').disabled = alone || many || R.seats.some(s => s && s.away); $('ffaGo').textContent = many ? 'Only ' + most() + ' can play' : alone ? K.coop ? 'Nobody beside you' : 'Nobody to fight' : 'Start'; $('ffaNo').textContent = R.host ? 'Back' : 'Leave the room';
}
function toLobby(){ if (R) R.res = null; if (duel) leaveMode(); if (!R) return; $('ffa').hidden = false; draw(); }

/* ---------- a match ---------- */
let sendT = 0;
const botName = () => { const used = R.seats.map(s => s && s.name); return BOTN.filter(n => !used.includes(n)).sort(() => Math.random() - .5)[0] || 'Bot'; };
const mats = []; const matOf = c => mats[c] || (mats[c] = Object.assign(MAT.w.clone(), {color:new THREE.Color(c), roughness:.5, metalness:0}));
let lastMap = ''; const fits = k => KIND().flags ? Object.hasOwn(BIGS, k) : KIND().hide ? PLACES.includes(k) : KIND().cup ? Object.hasOwn(EXTRA, k) : true;   // flags need a map that has them, hiding needs one with the right furniture, and two alone would never meet on a big one
function pickMap(){   // a big one for a crowd, and always when there are flags
  const K = KIND(), big = Object.keys(BIGS); if (R.vote){ const m = winner(R.vote); R.vote = null; if (fits(m)) return lastMap = m; } if (opts.ar !== 'any' && fits(opts.ar)) return lastMap = opts.ar;
  const l = K.coop || K.cup ? Object.keys(EXTRA) : K.hide ? PLACES : K.flags || sizeNow() > 4 ? big : [...big, ...Object.keys(EXTRA)], q = l.filter(k => k !== lastMap); return lastMap = (q.length ? q : l)[Math.floor(Math.random() * (q.length || l.length))];
}
function ballot(){   // host: three maps to choose from. The one from the lobby comes first, and the one you just had comes last if at all
  const K = KIND(), big = Object.keys(BIGS), small = Object.keys(EXTRA), mix = l => l.map(k => [k, Math.random()]).sort((a, b) => a[1] - b[1]).map(x => x[0]), here = duel && A ? A.theme : lastMap, pool = K.hide ? PLACES : K.flags ? big : K.coop || K.cup ? small : sizeNow() > 4 ? [...mix(big), ...mix(small)] : mix([...big, ...small]);
  const fixed = opts.ar !== 'any' && fits(opts.ar) ? [opts.ar] : [], l = [...new Set([...fixed, ...pool.filter(k => k !== here), here])].filter(fits).slice(0, 3); return l.length > 1 ? l : null;
}
const mapName = k => BIGS[k] ? BIGS[k].name : EXTRA[k], voteFor = l => newVote(l, l.map(mapName), n => { if (!R || !R.vote || R.me < 0) return; if (R.host) voted(R.me, n); else { R.vote.by[R.me] = n; paintVote(); R.c.send({t:'vote', n}); } });
function voted(i, n){ const v = R.vote; if (!v || !v.maps[n] || !R.seats[i]) return; v.by[i] = n; all({t:'vt', l:Object.entries(v.by)}); paintVote(); }   // host
function begin(){   // the host starts
  if (R && R.seats.some(s => s && s.away)){ R.msg = 'Waiting for everybody to come back.'; return draw(); }
  if (!R || !R.host || (R.on && mode === 'duel' && !duel.over)) return; unmask(); R.seats = R.seats.map(s => s && s.bot ? null : s); placeWaiting(); if (folk() > most()) return draw(); level(); const K = KIND();
  for (let i = 0, n = opts.fill ? sizeNow() - folk() : 0; i < MAX && n > 0; i++) if (!R.seats[i]){ R.seats[i] = seatOf({name:botName(), t:'pnbrqk'[Math.floor(Math.random() * 6)], bot:true, tm:inTeam(1) < inTeam(0) ? 1 : 0}); n--; }
  const l = R.seats.filter(s => s && !s.fresh); if (l.length < (K.min || 2) || (K.teams && new Set(l.map(s => s.tm)).size < 2)) return;
  R.on = true; for (const s of R.seats) if (s) Object.assign(s, {k:0, d:0, q:0, st:0, hand:0, dead:true, wait:0, in:s.bot || !s.c, f:null, safe:0, z:blank(), grace:0, job:s.bot ? anyJob() : s.job}); if (K.sides) for (const s of R.seats) if (s) s.tm = 0; if (K.zom) for (const s of firstZombies(l)) s.wait = WAKE; if (K.hide){ for (const s of R.seats) if (s && s.bot) s.job = anyLook(); for (const s of firstHunters(l)) s.wait = HIDE; } if (K.giant) firstQueen(l);
  const g = R.g = {t:'fgo', seed:Math.floor(Math.random() * 1e9), theme:pickMap(), goal:opts.goals[opts.kind], w:deal(opts.w), o:{...opts}}; R.kept = new Map();
  R.seats.forEach((s, i) => { if (s && s.c && !s.fresh) s.c.send({...g, seats:faces(), sc:[0, 0], me:i}); }); for (const w of R.watch) if (!w.fresh) w.c.send({...g, seats:faces(), sc:[0, 0], me:-1, w:w.want ? 1 : 0}); R.seats.forEach((s, i) => { if (s && !s.fresh) passOn(i, i === R.me ? ownRig() : s.rig, m => all(m, s)); }); arena(g); lockPointer(); if (K.cup) cupBegin(); else R.seats.forEach((s, i) => { if (s && s.in && !(s.wait > 0)) rise(i); }); heirs();
}
function lateTo(i){   // host: somebody comes in during a match
  const s = R.seats[i]; seated(i, s.name + (s.back ? ' is back.' : ' joined.')); s.back = ''; s.dead = true; s.in = false; catchUp(s.c, i);
}
function catchUp(c, me, want){   // host: and gets to see how things stand
  const M = R.M; c.send({...R.g, seats:faces(), sc:M.sc, me, w:want ? 1 : 0, l:Math.round(M.left), ot:M.ot ? 1 : 0, b:me >= 0 && R.seats[me].ent ? 1 : 0}); if (M.K.coop) coopCatchUp(m => c.send(m)); if (M.K.cup) c.send({t:'cup', ...cupState(), ev:{k:'sync'}});
  R.seats.forEach((q, j) => { if (q && q.f && !q.dead) c.send({t:'spawn', i:j, x:q.f.pos.x, z:q.f.pos.z, yaw:facing(q.f), p:q.f.t, g:q.f.g, m:q.tm, j:q.job, ...(q.f.st.giant && {v:q.f.max})}); }); R.seats.forEach((q, j) => { if (q && j !== me) passOn(j, j === R.me ? ownRig() : q.rig, m => c.send(m)); }); M.sent = ''; if (M.pass) c.send({t:'odd', id:M.pass}); sprayCatchUp(m => c.send(m), me);
}
function arena(g){
  const K = KIND(), me = ME(); $('ffa').hidden = true; if (R.me >= 0) played(O().kind, !R.host || !!R.peer); R.M = {K, goal:g.goal, left:K.hide ? g.goal + HIDE : K.secs || g.goal || 9999, secs:K.hide ? g.goal + HIDE : K.secs || g.goal || 9999, sayT:0, killer:null, sc:(g.sc || [0, 0]).slice(), fl:[], out:[], seed:g.seed, my:{n:1, w:0, k:0, d:0, h:0, t:0}, by:{}, q0:me.q, marks:{}, menu:0, sight:0, lastK:-99, multi:0, dry:0, giftWas:''}; cupStop(); enterMode(ffa, {seed:g.as || g.seed, theme:g.theme, w:K.one ? 'all' : K.hide ? 'guns' : K.fixed ? 'all' : ruleOk(g.w)}); if (K.hide) furnish(g.seed); ladderOff(); if (K.cup) layers(g.as || g.seed); R.seats.forEach(s => { if (s){ s.f = null; s.dead = true; } }); $('scoreT').textContent = $('scoreS').textContent = ''; R.res = null; R.vote = null; if (g.ot) R.M.ot = true; if (g.left > 0) R.M.left = g.left; { const o = R.me >= 0 && takeBack(g.seed); if (o){ Object.assign(R.M.my, o.my); R.M.by = o.by || {}; R.M.q0 = o.q0 || 0; [duel.fired, duel.landed] = o.hits || [0, 0]; } else if (R.me < 0) flush(); } if (K.coop) coopStart();
  become(myPiece, 0, 0, 0); player.dead = true; swapRow(true); watchFrom(); if (K.turns && me.tm === 1) R.M.back = K.hide ? HIDE : WAKE; $('feed').textContent = ''; $('ammo').style.visibility = 'hidden'; for (const t of 'pnbrqk') chunks(PGEO[t] || GEO[t]); if (K.coop) chunks(PGEO.p || GEO.p, 14); const far = A.half * .8; cam.position.set(far, far * .5, far); cam.rotation.set(-.35, Math.PI / 4, 0, 'YXZ'); if (!R.host && R.me >= 0){ R.c.send({t:'fx', x:myFinisher()}); if (JSON.stringify(myLook()) !== R.lookIs) sendLook('lk'); }
  if (K.flags && A.big) R.M.fl = A.big.flags.map(([x, z], i) => ({n:LET[i], x, z, tm:-1, h:0, on:false, mesh:flagMesh(i, x, z)}));
  $('flags').textContent = $('flagT').textContent = ''; for (const f of R.M.fl){ const b = document.createElement('b'); b.textContent = f.n; $('flags').append(b); }
  const only = K.one || K.fixed ? '' : ruleName(duel.w); if (only) feed(only);
  if (K.cup); else if (R.me < 0) say(K.name, 'You are watching.', 3.5); else if (K.zom){ say(me.tm ? 'You are the zombie' : 'Stay away from the ' + colorName(zomCol()).toLowerCase() + ' ones', me.tm ? 'Catch somebody. Your arms are your weapon, and you can climb. 1 to 4 choose what kind of zombie you are.' : 'Their arms are short, but they climb. Be the last one standing.', 4.5, me.tm ? 'bad' : ''); if (me.tm) groan(); } else if (K.hide) say(me.tm ? 'You are a hunter' : 'Hide', me.tm ? 'Shoot whatever doesn\u2019t belong. Real furniture costs you health.' : HIDE + ' seconds. Pick something with 1 to 5, stand somewhere sensible, and don\u2019t move.', 5); else if (K.promo) say('Six kills to the top'.replace('Six', ['Six', 'Twelve', 'Eighteen'][g.goal - 1] || 'Many'), (g.goal > 1 ? ['', '', 'Two', 'Three'][g.goal] + ' of them make a promotion.' : 'Every one is a promotion.') + ' The last one has to be as a king.', 4); else if (K.giant) say(me.tm ? 'You are the giant queen' : 'Bring her down', me.tm ? 'Everybody is after you. ' + keyName(cfg.keys.ab) + ' stomps on whoever is too close.' : 'Whoever hurts her most gets ' + FELL + ' points and is the next giant.', 4.5, me.tm ? 'big' : ''); else if (K.coop) say('Survival', 'Pawns get promoted if you leave them alone for too long.', 3.5); else
  say(K.teams ? 'You are on the ' + TEAMS[me.tm].name.toLowerCase() + ' team' : 'First to ' + g.goal, K.one ? 'One hit is enough.' : K.flags ? 'Stand by a flag to raise it. First to ' + g.goal + ' points.' : K.teams ? 'First to ' + g.goal + ' kills.' : 'Everyone against everyone.', 3.5); if (only) $('sayS').textContent += ' ' + only + '.'; if (K.teams && cfg.chat) feed(keyName(cfg.keys.ping) + ' points at something, ' + keyName(cfg.keys.chat) + ' talks to your team'); if (R.seats.some(s => s && s !== me && !s.bot)) feed(K.teams ? 'Enter types to your team, Shift+Enter to everyone' : 'Enter opens the chat'); rows();
}
export function cupArena(theme, seed){   // the next round of a cup is somewhere else
  const M = R.M, d = duel; camOff(); for (const s of R.seats) if (s){ s.f = null; s.dead = true; s.born = null; } for (const i in M.marks) unmark(i); const talking = !$('ov').hidden; enterMode(ffa, {seed, theme, w:d.w}); layers(seed); Object.assign(duel, {odd:d.odd, fired:d.fired, landed:d.landed, dealt:d.dealt}); M.lastK = -99; M.shame = M.born = undefined; M.late = false;
  become(myPiece, 0, 0, 0); player.dead = true; swapRow(true); $('ammo').style.visibility = 'hidden'; const far = A.half * .8; cam.position.set(far, far * .5, far); cam.rotation.set(-.35, Math.PI / 4, 0, 'YXZ'); if (talking) pauseDuel();   // whoever was in the menu stays in it
}
export const live = () => !!R && !!R.M && !!A && !!duel && duel.mode === ffa && !duel.over, held = () => !!R && !!R.M && R.M.hold > 0;   // held: between two hosts nobody can be hurt and the clock stands still
/* ---------- the numbers for the results. The host counts, except how well somebody shoots: that is up to their own computer ---------- */
const aimNow = () => ({t:'aim', s:duel.fired || 0, l:duel.landed || 0});
function numbers(){ const me = ME(); if (R.me >= 0) aimed(me, aimNow()); for (const s of R.seats) if (s && s.f && !s.dead) lived(s); }
const aimed = (s, m) => { s.z.s = num(m.s, 0, 99999); s.z.l = num(m.l, 0, s.z.s); }, lived = s => { if (s.born != null) s.z.t = Math.max(s.z.t, T - s.born); };
function shotBy(s){ if (s && s.bot) s.z.s++; }   // a bot fires, and this one hits: a shot with ten pellets counts once
function hitBy(s){ if (s.bot && s.hitAt !== s.z.s){ s.hitAt = s.z.s; s.z.l = Math.min(s.z.s + 1, s.z.l + 1); } }
export const say = (big, small = '', secs = 2, look = '') => { $('say').className = look; $('sayT').textContent = big; $('sayS').textContent = small; $('say').hidden = false; R.M.sayT = secs; };
export function feed(t, col){ if (!R.M) return; const li = document.createElement('li'); li.textContent = t; if (col){ li.className = 'said'; li.style.setProperty('--k', col); } fed(li, 6000); }
function fed(li, ms){ const f = $('feed'); f.append(li); while (f.children.length > 5) f.firstChild.remove(); setTimeout(() => li.remove(), ms); }
function feedKill(m, b, s, words){   // who, with what, whom. Yours stand out and stay a little longer. words: the same in a sentence, for whoever has it read out
  const li = document.createElement('li'), t = (x, c, i) => { const e = document.createElement('b'); e.textContent = x; if (i != null) e.style.color = colOf(i); if (c) e.className = c; return e; }, all = document.createElement('span'), say = document.createElement('span'); li.className = 'kill' + (m.by === R.me ? ' mine' : m.i === R.me ? ' dead' : ''); all.setAttribute('aria-hidden', 'true'); say.className = 'vh'; say.textContent = words;
  const mark = (e, s) => s.bot ? e : named(e, s.name); all.append(mark(t(b.name, '', m.by), b), icon(m.w === 'hand' || m.w === 'stomp' ? 'slam' : m.w === 'cannon' ? 'cannon' : m.w === 'shove' ? 'shove' : m.w === 'toss' ? 't' + (b.f ? b.f.t : b.t) : m.z ? 'claw' : b.f ? iconOf(b.f) : b.t)); if (m.gn) all.append(t(m.gn, 'gn')); if (m.h && !m.z) all.append(icon('head')); if (m.c) all.append(t('\u265B\uFE0E +2', 'cr')); all.append(mark(t(s.name, '', m.i), s)); li.append(all, say); fed(li, m.by === R.me || m.i === R.me ? 9000 : 6000);
}
function crowned(){   // somebody else is ahead now
  const M = R.M, k = M.king; if (k === M.wore) return; const was = M.wore; M.wore = k; if (k < 0 || was === undefined && !R.seats[k].k) return; if (k === R.me){ sfx.fanfare(3); feed('You wear the crown now. Whoever gets you gets two kills'); if (!ME().dead) say('The crown is yours', 'Everybody can see it, and you are worth two kills.', 2.4, 'big'); } else feed(R.seats[k].name + ' wears the crown: worth two kills');
}
export function rows(){   // the score, best first
  const ol = $('rows'); ol.textContent = ''; if (!R || !R.M) return; const M = R.M, pts = s => M.K.pts ? s.q : s.k, king = M.king = M.K.sides || M.K.flags || M.K.cup ? -1 : leader(M.K.pts ? R.seats.map(s => s && {k:s.q, fresh:s.fresh}) : R.seats), line = (c, cls, ic, name, v, net) => { const li = document.createElement('li'), g = document.createElement('i'), n = document.createElement('span'), b = document.createElement('b'); li.style.setProperty('--k', c); li.className = cls; g.textContent = ic; n.textContent = name; b.textContent = v; li.append(g, n, ...(net || []), b); ol.append(li); };
  const l = R.seats.map((s, i) => [s, i]).filter(x => x[0] && !x[0].fresh).sort((a, b) => pts(b[0]) - pts(a[0]) || b[0].k - a[0].k || a[0].d - b[0].d), row = ([s, i]) => { line(colOf(i), (i === R.me ? 'me' : '') + (s.dead ? ' off' : '') + (i === king || (M.K.giant && s.tm) ? ' king' : ''), GLYPH[M.K.promo ? pieceOf(s.q, M.goal) : s.t] + '\uFE0E', s.away ? s.name + ' (away)' : s.name, M.K.promo ? s.q + '/' + top(M.goal) : pts(s), barsOf(i)); if (!s.bot) named(ol.lastChild.children[1], s.name); };
  if (M.K.cup) return cupRows(ol);
  if (M.K.turns) for (const t of [0, 1]){ const n = l.filter(x => x[0].tm === t); line(t ? M.K.hide ? TEAMS[1].col : zomCol() : aliveCol(), 'team', t ? '\u265F\uFE0E' : '\u265A\uFE0E', M.K.hide ? t ? 'Hunters' : 'Hidden' : t ? 'Zombies' : 'Standing', n.length); n.forEach(row); }
  crowned(); if (M.K.turns) return; if (!M.K.teams) return l.forEach(row); for (const t of M.sc[1] > M.sc[0] ? [1, 0] : [0, 1]){ line(TEAMS[t].col, 'team', M.K.flags ? '\u2691' : '\u265A\uFE0E', TEAMS[t].name, Math.floor(M.sc[t])); ol.lastChild.dataset.t = t; l.filter(x => x[0].tm === t).forEach(row); }
}
const SPOTS = [[-9.6, -9.6], [9.6, 9.6], [-9.6, 9.6], [9.6, -9.6], [0, -10], [0, 10], [-10, 0], [10, 0], [-5, -10], [5, 10], [-10, 5], [10, -5]];
function lair(){   // where a zombie gets up: near enough to be a problem, not so near that it's unfair
  const l = A.big ? A.big.spots : SPOTS, up = side(R.seats, 0).filter(q => !q.dead && q.f); let b = l[0], bs = 1e9; for (const p of l){ if (!A.nav.free(p[0], p[1])) continue; const d = Math.min(...up.map(q => Math.hypot(q.f.pos.x - p[0], q.f.pos.z - p[1]) + (A.nav.clear(p[0], p[1], q.f.pos.x, q.f.pos.z) ? 0 : 4)), 60), v = Math.abs(d - 15) + (d < 9 ? 20 : 0) + Math.random() * 4; if (v < bs){ bs = v; b = p; } } return b;
}
function spot(s){   // as far as possible from everybody who is out to get you. Teams start at home, and with flags they always come back there
  if (R.M.K.zom && s.tm) return lair(); const M = R.M, team = M.K.teams, home = team && A.big && (M.K.flags || M.secs - M.left < 2), l = home ? A.big.home[s.tm] : A.big ? A.big.spots : SPOTS; let b = l[0], bs = -1e9;
  for (const p of l){ if (!A.nav.free(p[0], p[1])) continue; let d = home ? 9 : 26; for (const q of R.seats) if (q && !q.dead && q.f){ const e = Math.hypot(q.f.pos.x - p[0], q.f.pos.z - p[1]); if (!team || q.tm !== s.tm) d = Math.min(d, e); else if (e < 1.6) d -= 8; } if (M.K.coop) for (const q of enemies()) d = Math.min(d, Math.hypot(q.pos.x - p[0], q.pos.z - p[1])); if (team && !home && M.secs - M.left < 2) d += p[1] * (s.tm ? 2 : -2); d += Math.random() * 3; if (d > bs){ bs = d; b = p; } } return b;
}
function points(){ for (const li of $('rows').querySelectorAll('.team')){ const v = String(Math.floor(R.M.sc[+li.dataset.t])); if (li.lastChild.textContent !== v) li.lastChild.textContent = v; } }   // only the two numbers: with flags they change all the time
export function swapRow(on){   // while you are down: the six pieces and their keys, and when you are back
  const box = $('swap'), K = R && KIND(); box.hidden = !on || !K || R.me < 0; const z = !!K && !!K.zom && ME().tm === 1; box.classList.toggle('same', !!K && !!(K.one || K.zom || K.same)); box.classList.toggle('jobs', z); if (!on) return; if (!box.children.length){ for (const t of 'pnbrqk'){ const b = document.createElement('span'); b.dataset.t = t; b.append('pnbrqk'.indexOf(t) + 1 + ' ', Object.assign(document.createElement('i'), {textContent:GLYPH[t] + '\uFE0E'})); box.append(b); } for (const j in JOBS){ const b = document.createElement('span'), t = document.createElement('small'); b.dataset.j = j; b.className = 'job'; t.textContent = JOBS[j].tell; b.append(+j + 1 + ' ' + JOBS[j].name, t); box.append(b); } box.append(document.createElement('p')); }
  if (z) for (const b of box.children) if (b.dataset.j) b.classList.toggle('on', +b.dataset.j === (ME().job || 0));
  for (const b of box.children) if (b.dataset.t) b.className = b.dataset.t === myPiece ? 'on' : ''; R.M.told = null; for (const o of cam.children) o.visible = false;
}
export function clearBody(s){ if (s.f && A) strip(s.f); if (s.f && A && s.f !== player) A.sc.remove(s.f.mesh, s.f.bub); s.f = null; }
const piece = s => KIND().one ? 'b' : KIND().zom && s.tm ? 'p' : KIND().promo ? pieceOf(s.q, R.M ? R.M.goal : 1) : KIND().giant && s.tm ? 'q' : KIND().hide && !s.tm ? 'p' : s.own || s.t;   // what this seat comes back as
export function rise(i){ const s = R.seats[i], [x, z] = R.M.K.cup ? forSeat(i, () => cupSpot(i)) : spot(s), yaw = Math.atan2(x, z), p = piece(s), g = s.bot ? anyGun(p) : i === R.me ? myGun(p) : gunNo(p, s.g), m = {t:'spawn', i, x, z, yaw, p, g, m:s.tm, j:s.job, ...(KIND().giant && s.tm && {v:bigHp()})}; if (KIND().giant && s.tm) s.by = {}; all(m); risen(m); }
const bigHp = () => health(R.seats.filter(s => s && !s.fresh).length - 1);
const risen = (m, stay) => forSeat(m.i, () => riseUp(m, stay));
function riseUp(m, stay){   // somebody is (back) in the arena. stay: they were already there
  const s = R.seats[m.i]; if (!s || !A) return; const K = KIND(), zombie = !!K.zom && s.tm === 1, big = !!K.giant && s.tm === 1, hid = !!K.hide && !s.tm, st = K.one ? {st:ONE} : big ? {st:giantArms(num(m.v, 1, 9999) || bigHp())} : hid ? {st:HIDER} : zombie ? {st:JOBS[s.job = JOBS[m.j] ? m.j : 0]} : K.coop ? {st:coopArms(m.p, m.g), make:g => coopArms(m.p, g)} : null; clearBody(s); if (hid) s.job = clampLook(m.j); if ((K.one || zombie || K.promo || big || hid) && !s.own) s.own = s.t; s.t = m.p; s.dead = false; s.born = T;
  if (m.i === R.me){ camOff(); swapRow(false); if (!s.own) myPiece = m.p; s.f = become(m.p, m.x, m.z, m.yaw, {g:m.g, ...st}); if (zombie || big) grow(s.f); R.M.born = T; $('ammo').style.visibility = zombie || hid ? 'hidden' : ''; if (!zombie && !big && !hid && !stay) $('say').hidden = true; watchOff(); if (zombie) arms(); if (!paused) lockPointer(); }
  else { s.f = mkFighter(m.p.toUpperCase(), false, m.x, m.z, m.yaw, zombie || hid ? 'none' : s.rig || 'foe', {mat:matOf(colOf(m.i)), lv:s.bot ? aim(s) : null, g:m.g, ...(s.bot && {habit:habit(s.name)}), ...st}); s.f.mesh.position.set(m.x, 0, m.z); if (zombie){ zombieArms(s.f); grow(s.f); } if (big){ grow(s.f); regalia(s.f); } tag(s, m.i); if (!s.bot || !R.host) s.f.net = {pos:V3(m.x, 0, m.z), yaw:m.yaw, sh:0}; }
  if (hid) wearProp(s.f, s.job); if (K.coop) regrow(s.f, m.i); s.f.seat = m.i; s.f.safeT = SAFE; if (!hid) spark(V3(m.x, 1, m.z), zombie ? new THREE.Color(zomCol()).getHex() : 0x8fd0ff); if (zombie && Math.random() < .6) groan(s.f); rows();
}
/* ---------- somebody turns into another piece where they stand: a promotion, or the next giant ---------- */
function become2(i, hp, safe){ const s = R.seats[i], p = piece(s), big = KIND().giant && s.tm, m = {t:'up', i, p, g:big ? 0 : s.bot ? anyGun(p) : i === R.me ? myGun(p) : gunNo(p, s.g), m:s.tm, h:Math.round(hp * 1000) / 1000, s:safe || 0, ...(big && {v:bigHp()})}; if (big) s.by = {}; all(m); changed(m); }   // host. hp: how much of its health it has, 0 to 1
function changed(m){   // everybody
  const s = R.seats[m.i], o = s && s.f; if (!o || s.dead) return; const pos = o.pos.clone(), {vy, imp, net:n, yaw, pitch, way} = o, born = s.born, was = R.M.born; s.tm = m.m === 1 ? 1 : 0; risen({...m, x:pos.x, z:pos.z, yaw}, true);
  const f = s.f; f.pos.copy(pos); f.vy = vy; f.imp.copy(imp); f.pitch = pitch; f.way = way; if (n){ f.net = n; } f.hp = Math.max(1, f.max * num(m.h, 0, 1)); f.safeT = num(m.s, 0, 5); f.cd = .35; f.upT = T + .4; s.born = born; if (m.i === R.me) R.M.born = was; if (f.mesh) f.mesh.position.copy(pos);
  if (!KIND().promo) return; if (m.i === R.me){ sfx.perk(); say(m.p === 'k' ? 'You are the king' : nowA(m.p), withGun(f, R.M.goal), 1.8, m.p === 'k' ? 'big' : ''); if (m.p === 'k') announcer.speak('Your majesty', {soon:true}); } else if (m.p === 'k'){ feed(s.name + ' is a king now. ' + ['', 'One more kill', 'Two more kills', 'Three more kills'][R.M.goal] + ', and it is over'); if (!ME().dead){ sfx.alarm(); } }
}
function crownHer(i, share){ const m = {t:'queen', i, c:share || 0, q:R.seats.map(s => s ? s.q : 0)}; all(m); newQueen(m); R.seats.forEach((q, j) => { if (q && j !== i && q.f && !q.dead && q.f.st.giant) become2(j, 1); }); const s = R.seats[i]; if (s.f && !s.dead) become2(i, 1, SAFE_Q); else s.wait = Math.min(s.wait, .6); }   // host
function newQueen(m){   // everybody: seat i is the giant from now on
  const s = R.seats[m.i], M = R.M; if (!s) return; R.seats.forEach((q, j) => { if (q){ q.tm = j === m.i ? 1 : 0; if (Array.isArray(m.q)) q.q = num(m.q[j], 0, 999); } }); R.seats.forEach((q, j) => { if (q && q.f && !q.dead && q.f.mesh) tag(q, j); });
  const c = num(m.c, 0, 100) | 0, why = c ? c + '% of the damage was ' + (m.i === R.me ? 'yours. ' : 'theirs. ') : ''; if (m.i === R.me){ sfx.fanfare(4); say('You are the giant queen', why + 'Now they are all after you. ' + keyName(cfg.keys.ab) + ' stomps.', 3.5, 'big'); announcer.speak('Long live the queen', {soon:true}); } else { feed(s.name + ' is the giant queen now' + (c ? ', with ' + c + '% of the damage' : '')); if (!ME().dead) say(s.name + ' is the giant queen', why + 'Bring her down.', 2.4); } M.reign = T; rows();
}
function reign(){   // host: there is always a queen
  const M = R.M, q = R.seats.find(s => s && s.tm); if (q && !q.fresh && !q.away && (q.in || M.secs - M.left < 12)) return; const l = R.seats.map((s, i) => i).filter(i => R.seats[i] && R.seats[i].in && !R.seats[i].away && !R.seats[i].fresh && R.seats[i] !== q); if (l.length) crownHer(l[Math.floor(Math.random() * l.length)]);
}
function stomp(i){   // host: she does it, if she may
  const s = R.seats[i], f = s && s.f; if (!f || s.dead || !f.st.giant || held() || duel.over || T - (s.stompT ?? -99) < STOMP.wait - .8) return; s.stompT = T; all({t:'stomp', i}); stomped(f);
  R.seats.forEach((q, j) => { if (!q || q.dead || !q.f || q.tm || duel.over || q.f.pos.y > f.pos.y + 1.7) return; const d = stompDmg(Math.hypot(q.f.pos.x - f.pos.x, q.f.pos.z - f.pos.z)); if (d) wound(i, j, d, false, 'stomp'); });
}
/* ---------- Hide and Seek: see hide.js. The host decides who is found, what a wasted shot costs, and who coughs ---------- */
function disguise(i, k){ const s = R.seats[i]; if (!s || s.dead || !s.f || !s.f.prop || (R.host && T - (s.hurtAt ?? -9) < 2)) return; const m = {t:'pr', i, k:clampLook(k)}; all(m); dressed(m); }   // host
function dressed(m){ const s = R.seats[m.i]; if (!s || !s.f || s.dead || !s.f.prop) return; s.job = clampLook(m.k); wearProp(s.f, s.job); if (s.f.isPlayer || R.me < 0 || !ME().tm) sfx.scope(); }
function pick(n){ const f = player; if (!f || !f.prop || T - (R.M.chg ?? -9) < .35) return; if (T - (R.M.hurtAt ?? -9) < 2) return void feed('Not while they are shooting at you'); R.M.chg = T; const k = n + 5 * Math.floor(Math.random() * 2); if (R.host) disguise(R.me, k); else R.c.send({t:'pr', k}); }
function judge(i, ends){   // host: seat i fired, and the shots ended there
  const s = R.seats[i]; if (!s || !s.tm || !s.f || s.dead || held() || duel.over || (s.free ?? -9) > T) return; const n = wasted(ends); if (!n) return; const d = Math.min(20, Math.round(n * s.f.st.dmg * FINE * 10) / 10); s.f.hp -= d; s.z.w = (s.z.w || 0) + d;
  if (i === R.me) fined(d); else if (s.c) s.c.send({t:'fine', d}); if (s.f.hp > 0) return; s.d++; const m = {t:'self', i, d:s.d}; all(m); gaveUp(m); s.wait = R.M.K.wait;
}
function fined(d){ ouch(null, d); const M = R.M; M.owe = (M.owe || 0) + d; if (T - (M.fineT ?? -9) < 1.6) return; M.fineT = T; say('That was furniture', '\u2212' + Math.max(1, Math.round(M.owe)) + ' health. It was real, and it had a family.', 1.5, 'bad'); M.owe = 0; }
function gaveUp(m){ const s = R.seats[m.i]; if (!s || !s.f) return; const n = s.name; down(m.i); s.d = num(m.d, 0, 9999); feed(n + ' lost a fight against the furniture'); if (m.i === R.me){ R.M.killer = null; R.M.back = R.M.K.wait; say('Killed by furniture', 'Every shot at something real costs you health. This one cost you your dignity too.', R.M.K.wait, 'bad'); } rows(); }
function seek(dt){   // host, every frame
  const M = R.M, past = M.secs - M.left; if (past > HIDE) for (const [i, s] of R.seats.entries()) if (s && !s.fresh && !s.in && s.tm === 0 && !(s.grace > T)) turnHost(i);
  if (past > HIDE + 4) R.seats.forEach((s, i) => { if (!s || s.tm || s.dead || !s.f) return; if ((s.cough = (s.cough ?? nextCough(M.left)) - dt) > 0) return; s.cough = nextCough(M.left); all({t:'cgh', i}); coughed(i); for (const z of R.seats) if (z && z.bot && z.tm && z.f && !z.dead) hear(z.f, s.f.pos); });
  if (!side(R.seats, 1).length && past > 1){ const l = R.seats.map((s, i) => i).filter(i => R.seats[i] && !R.seats[i].fresh); if (l.length > 1) turnHost(l[Math.floor(Math.random() * l.length)]); } if (!side(R.seats, 0).length) finish();
}
function coughed(i){ const s = R.seats[i]; if (!s || !s.f || s.dead) return; cough(s.f, i === R.me, ear(s.f.pos)); if (i === R.me) feed('You coughed. Everybody near you heard that'); }
const aim = s => { const lv = O().lv, b = BOTS[lv]; return KIND().zom && s.tm ? biter(lv) : KIND().one ? {...b, see:b.see * 1.6 + .35, spr:b.spr * 1.5 + .012} : b; };   // one hit is enough, so they get to miss more often
const arms = () => { $('pName').textContent = 'You \u00b7 ' + JOBS[ME().job || 0].name; };
export const shield = f => f.shieldT > 0 || !!(f.net && f.net.sh), tallyKill = (h, late) => { as().k++; R.M.my.k++; if (h) R.M.my.h++; if (late) R.M.late = (R.M.late || 0) + 1; };   // late: with something you threw, after you died
export function down(i){   // this seat is dead, and stays that way for a while
  const s = R.seats[i]; if (!s) return; lived(s); s.dead = true; s.st = 0; if (s.f){ s.f.hp = 0; forSeat(i, () => breakUp(s.f)); } if (i !== R.me) return; as().d++; R.M.my.d++; $('ammo').style.visibility = 'hidden'; swapRow(true); watchFrom();
}
function turnInto(i){   // everybody: seat i is a zombie from now on
  const s = R.seats[i]; if (!s || s.tm === 1) return; s.tm = 1; if (i === R.me) R.seats.forEach((q, j) => { if (q && q.f && !q.dead && j !== i) tag(q, j); }); const n = side(R.seats, 0).length; if (R.M.K.hide ? n > 0 && n <= 3 : n > 1 && n <= 3) feed(n + (R.M.K.hide ? ' still hidden' : ' left standing'));
}
function madeZombie(m){ const s = R.seats[m.i], was = s && s.f && !s.dead; if (!s) return; turnInto(m.i); if (was) down(m.i); s.dead = true; feed(s.name + (R.M.K.hide ? ' never found a place to hide, and hunts now' : ' did not feel well, and is a zombie now')); if (m.i === R.me){ R.M.back = 3; say(R.M.K.hide ? 'You are a hunter now' : 'You are a zombie now', R.M.K.hide ? 'Go and find the others.' : 'Go and get the others.', 3, 'bad'); swapRow(true); } rows(); }
function infection(){   // host: is it over, and is everybody awake?
  const M = R.M, past = M.secs - M.left, z = side(R.seats, 1); if (past > SLEEP) R.seats.forEach((s, i) => { if (s && !s.fresh && !s.in && s.tm === 0 && !(s.grace > T)) turnHost(i); });
  if (!z.length && past > 1){ const l = R.seats.map((s, i) => i).filter(i => R.seats[i] && !R.seats[i].fresh); if (l.length > 1) turnHost(l[Math.floor(Math.random() * l.length)]); } if (side(R.seats, 0).length < 2) finish();
}
function turnHost(i){ const m = {t:'turn', i}; all(m); madeZombie(m); R.seats[i].wait = 3; }
function tag(s, i){   // the name over a head. Walls hide it, except for your own team
  if (!s.f || !s.f.mesh) return; if (s.f.tag){ s.f.mesh.remove(s.f.tag); s.f.tag.material.map.dispose(); s.f.tag.material.dispose(); } if (KIND().hide && !s.tm && R.me >= 0 && ME().tm){ s.f.tag = null; return; } const mate = R.me < 0 || (sided() && s.tm === ME().tm) || s.f.st.giant, c = document.createElement('canvas'); c.width = 256; c.height = 48; const x = c.getContext('2d'); x.font = '600 30px Bahnschrift,"Segoe UI",system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 6; x.strokeStyle = '#000b'; x.strokeText(s.name, 128, 24, 250); x.fillStyle = colOf(i); x.fillText(s.name, 128, 24, 250);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const q = new THREE.Sprite(new THREE.SpriteMaterial({map:t, transparent:true, depthWrite:false, depthTest:!mate})); q.scale.set(1.7, .32, 1); q.position.y = s.f.h + .28; q.userData.keep = true; s.f.mesh.add(s.f.tag = q);
}
function wound(by, i, dmg, head, how){   // how: 'cannon', 'toss', 'shove' or 'hand', nothing for a gun
    // host only: seat i was hit by seat by. Returns the health it has left
  const s = R.seats[i], b = R.seats[by]; if (!s || s.dead || !b || by === i || duel.over) return s ? 0 : 1; if (held() || R.M.K.cup && !cupMay(by, i)) return s.f ? s.f.hp : 1; const f = s.f; if (sided() && b.tm === s.tm || (R.M.K.zom && b.dead && how === 'toss')) return f.hp; if (f.safeT > 0 || f.god || (powers(s) || 0).god) return f.hp;
  if (R.M.K.hide){ b.free = T + MERCY; s.hurtAt = T; found(f); } const cost = f.shieldT > 0 || (f.net && f.net.sh) ? dmg * .4 : dmg; b.z.g += Math.min(cost, Math.max(0, f.hp)); if (!how) hitBy(b); if (R.M.K.giant && s.tm) (s.by = s.by || {})[by] = (s.by[by] || 0) + Math.min(cost, Math.max(0, f.hp)); f.hp -= cost; f.ai.foe = by; if (i === R.me){ R.M.hurtAt = T; ouch(b.f || null, dmg); if (how === 'stomp') shoved(player, b.f); } else if (s.c) s.c.send({t:'ow', by, d:dmg, ...((how === 'shove' || how === 'stomp') && {w:1})}); if ((how === 'shove' || how === 'stomp') && !s.c && i !== R.me) shoved(f, b.f);
  if (f.hp <= 0){
    const king = R.M.king === i, worth = king ? BOUNTY : 1; const K = R.M.K, heir = K.giant && s.tm ? hurtMost(s, R.seats) : null; b.k += K.pts ? 1 : worth; if (K.promo){ b.q = climb(b.q, worth, R.M.goal); if (how === 'shove') s.q = fall(s.q, R.M.goal); } if (K.giant){ b.q++; if (heir) R.seats[heir[0]].q += FELL; if (s.tm) b.z.c++; } s.d++; s.st = 0; if (king) b.z.c++; if (head) b.z.h++; if (how === 'shove') b.z.v++; if (how === 'toss') b.z.x++; if (!b.dead) b.z.b = Math.max(b.z.b, b.run = (b.run || 0) + 1); s.run = 0; let won = ''; if (how !== 'hand' && !b.dead && !R.M.K.plain && !(R.M.K.zom && b.tm)){ won = gift(++b.st); if (R.M.K.zom && won === 'h') won = 's'; if (won === 'h') b.hand = 1; } if (R.M.K.teams && !R.M.K.flags) R.M.sc[b.tm] += worth; const left = b.f && !b.dead ? Math.max(1, Math.ceil(b.f.hp)) : 0; if (b.f && !b.dead) b.f.hp = Math.min(b.f.max, b.f.hp + (b.f.st.giant ? HEAL : b.f.max * .35));   // a kill patches you up a little
    const m = {t:'kill', by, i, z:R.M.K.zom && s.tm === 0 ? 1 : 0, h:head ? 1 : 0, w:how || 0, ...(R.M.K.hide && {f:1}), ...(R.M.K.pts && {q:R.seats.map(q => q ? q.q : 0)}), x:b.dead && how === 'toss' ? 1 : 0, r:won, st:b.st, l:left, k:b.k, d:s.d, c:king ? 1 : 0, sc:R.M.K.flags ? 0 : R.M.sc}; all(m); killed(m); s.wait = (powers(s) || 0).back ? .1 : R.M.K.wait; if (R.M.K.cup) return cupKill(by, i), 0; if (K.pts){ if (K.promo ? b.q >= top(R.M.goal) : R.seats.some(q => q && q.q >= R.M.goal)) finish(); else if (K.promo){ if (!b.dead && b.f && piece(b) !== b.f.t) become2(by, b.f.hp / b.f.max); } else if (s.tm) crownHer(heir ? heir[0] : by, heir ? heir[1] : 0); return 0; } if (!R.M.K.flags && !R.M.K.turns && (R.M.K.teams ? R.M.sc[b.tm] : b.k) >= R.M.goal) finish(); return 0;
  }
  return f.hp;
}
function killed(m){
  const s = R.seats[m.i], b = R.seats[m.by]; if (!s || !b || !s.f) return; lived(s); R.M.last = [m.by, m.i]; s.dead = true; b.k = m.k; s.d = m.d; if (Array.isArray(m.q)) R.seats.forEach((q, j) => { if (q) q.q = num(m.q[j], 0, 999); }); s.st = 0; const what = s.f.prop ? nameOf(s.f.prop.k) : '', giant = !!s.f.st.giant, by1 = !!(b.f && b.f.st.giant); if (s.f.prop){ strip(s.f); s.f.h = 1.5; } b.st = num(m.st, 0, 999); if (m.r === 'h') b.hand = 1; if (Array.isArray(m.sc)) R.M.sc = m.sc.slice(0, 2); s.f.hp = 0; forSeat(m.i, () => breakUp(s.f, false, b.dead ? null : b.f)); const gun = !m.w && !m.z && !b.dead && b.f && !b.f.st.reach; if (gun && !R.M.K.hide && !by1) counted(b.f); m.gn = gun ? gunName(b.f, m.by) : ''; if (m.z || m.f) turnInto(m.i); const own = m.i === R.me;
  if (m.by === R.me){ tallyKill(m.h, m.x); if (!R.M.K.hide) jobKill(Object.keys(KINDS).find(k => KINDS[k] === R.M.K), m.w || (by1 ? 'giant' : 0), m.h && !m.z); } if (m.i === R.me){ as().d++; R.M.my.d++; }
  feedKill(m, b, s, m.gn ? s.name + (m.h ? ' was beheaded by ' : ' was deleted by ') + b.name + '\u2019s ' + m.gn : b.name + (m.f ? ' found ' : m.w === 'hand' ? ' flattened ' : m.w === 'stomp' ? ' stepped on ' : giant ? ' brought down ' : m.w === 'cannon' ? ' shelled ' : m.w === 'shove' ? ' shoved ' : m.w === 'toss' ? ' ' + TOSS[b.f ? b.f.t : b.t].did + ' ' : m.h ? m.z ? ' bit ' : ' beheaded ' : m.z ? ' caught ' : ' captured ') + s.name + (what ? ', who was ' + (/^[aeiou]/.test(what) ? 'an ' : 'a ') + what : m.w === 'shove' ? ' off the board' : '')); if (m.r === 'h' && m.by !== R.me) feed(b.name + ' has earned a giant hand'); if (m.c && m.by !== R.me) feed(b.name + ' took down the leader, for two kills');
  if (R.host && b.bot && b.f && !b.dead && !R.M.K.plain) boast(b.f); if (R.host && O().lv === 'keep' && m.by !== m.i){ if (own && b.bot) kept(false, .16); else if (m.by === R.me && s.bot) kept(true, .16); }   // the bots that keep up with you learn from every kill
  const brag = m.w === 'toss' && b.bot && !s.bot && cfg.chat ? gloat(b.f ? b.f.t : b.t, b.k + s.d) : ''; if (brag) feed(b.name + ': ' + brag);
  if (own && m.f){ R.M.killer = m.by; R.M.back = R.M.K.wait; swapRow(true); $('ammo').style.visibility = 'hidden'; sfx.sad(); say(b.name + ' found you', 'You were a very good ' + what + '. Now you are a hunter, and you know how they think.', 3.5, 'bad'); }
  else if (own && m.z){ R.M.killer = m.by; R.M.back = R.M.K.wait; swapRow(true); $('ammo').style.visibility = 'hidden'; groan(); say(b.name + ' got you', 'You are one of them now. Go and get the others.', 3, 'bad'); }
  else if (own){ R.M.killer = m.by; R.M.back = R.M.K.wait; swapRow(true); $('ammo').style.visibility = 'hidden'; const bd = R.seats[m.by]; const sad = embarrassed(m, bd), tip = bd.bot ? tipOf(bd.name) : ''; camFrom(m.by, m.i, R.M.K.wait, bd.name + '\u2019s view'); sad ? say(sad, 'Captured by ' + bd.name + '. ' + how(m, bd) + tip, R.M.K.wait, 'bad') : say('Captured by ' + bd.name, (brag ? '\u201c' + brag + '\u201d\n' : '') + how(m, bd) + tip, R.M.K.wait); } else if (m.by === R.me) praise(m, s, what, giant);
  if (R.host && R.M.K.teams && !b.bot && m.h && Math.random() < .3){ const l = R.seats.map((q, j) => j).filter(j => R.seats[j] && R.seats[j].bot && R.seats[j].tm === b.tm); if (l.length) botSays(l[Math.floor(Math.random() * l.length)], 4, 900); } else if (R.host && R.M.K.teams && s.bot && Math.random() < .06) botSays(m.i, 5, 900);
  rows();
}
const how = (m, b) => (weapon(m, b) + ' ' + howYouDied(b.f, num(m.l, 0, 9999))).trim();   // with what, and how close it was
const weapon = (m, b) => m.gn ? 'With ' + m.gn + '.' : m.w === 'hand' ? 'With a hand. A very large one.' : m.w === 'stomp' ? 'With a foot. You are part of the floor now.' : m.w === 'cannon' ? 'With a cannon.' : m.w === 'shove' ? 'With their bare base. No gun needed.' : m.w === 'toss' ? 'With a ' + TOSS[b.f ? b.f.t : b.t].one + '.' : 'With ' + (b.f ? aGun(b.f.st) : 'a ' + NAMES[b.t].toLowerCase()) + '.';
const MULTI = ['', '', 'Double kill', 'Triple kill', 'Quadruple kill', 'Somebody stop them'], FAST = 4;   // FAST: seconds between two kills that still count as one go
function praise(m, s, what, giant){   // you got somebody
  const M = R.M; sfx.down(); if (what){ say('Found ' + s.name, 'That ' + what + ' had a pulse.', 1.8, 'big'); return void sfx.fanfare(2); } if (giant){ sfx.fanfare(4); return void say('She is down', 'The last hit was yours, and that is a point.', 2, 'big'); } M.dry = 0; M.multi = T - M.lastK < FAST ? M.multi + 1 : 1; M.lastK = T; const n = Math.min(M.multi, 5), more = m.r === 's' ? 'You see everybody for a moment' : m.r === 'h' ? 'Aim at the floor and press ' + keyName(cfg.keys.hand) : '';
  const die = m.w === 'toss' ? TOSS[player.t].die : ''; if (m.r === 's') M.sight = SEE; if (m.c && !m.r){ const t = line('Long live the king'); sfx.fanfare(4); say(t, 'You took down the leader. That is worth two kills.', 2.2, 'big'); return void announcer.speak(t, {soon:true}); } if (m.r){ const t = line(m.r === 's' ? 'Three in a row' : 'Give them a hand'); sfx.fanfare(4); say(m.r === 's' ? t : 'Giant hand', more, 2.4, 'big'); announcer.speak(t, {soon:true}); }
  else if (die && n < 3){ const t = line(die); if (n > 1) sfx.fanfare(n); say(t, (n > 1 ? MULTI[n] + '. ' : '') + (m.z ? 'You caught ' : 'Captured ') + s.name, 1.5, n > 1 ? 'big' : ''); announcer.speak(t, {rare:15}); }
  else if (n > 1){ const t = line(MULTI[n]); sfx.fanfare(n); say(t, (m.z ? 'You caught ' : 'Captured ') + s.name, 1.7, 'big'); announcer.speak(t, {soon:n > 2}); } else say((m.z ? 'You caught ' : 'Captured ') + s.name, m.z ? 'One more of you.' : '', 1.1);
}
function embarrassed(m, b){   // you were got, and it was not your finest moment
  const M = R.M; M.dry++; const why = !M.K.one && !M.K.sides && !M.K.promo && (player.t === 'q' && b.t === 'p' && !m.w) || M.dry === 4 || (T - (M.born || 0) < SAFE + 2.5 && !m.w && !M.K.zom); if (!why || T - (M.shame || -99) < 40) return false; M.shame = T; sfx.sad(); const t = line('That was embarrassing'); announcer.speak(t); return t;
}
const as = () => R.M.by[player.t] = R.M.by[player.t] || {k:0, d:0, t:0};   // how you are doing as this piece
function tally(won, tie, put = note){   // your record. Once per match, also when you walk out of it
  const M = R && R.M, me = M && R.seats[R.me]; if (!me || duel?.odd || M.noted || (M.K.coop && !coopWave()) || !duel || M.my.t < 15) return; if (put === note) M.noted = true; const main = Object.keys(M.by).sort((a, b) => M.by[b].t - M.by[a].t)[0], ps = {};
  for (const p in M.by) ps[p] = {n:p === main ? 1 : 0, w:p === main && won ? 1 : 0, k:M.by[p].k, d:M.by[p].d};   // the match counts for the piece you were longest
  const kind = Object.keys(KINDS).find(k => KINDS[k] === M.K), real = R.code && !M.off && !M.K.coop && !tie && won !== undefined && R.seats.some(s => s && s !== me && !s.bot && !s.fresh && (!sided() || M.K.giant || (M.K.hide ? s.tm !== me.tm || s.q !== me.q : s.tm !== me.tm)));
  if (M.late && put === note) note('late', {k:M.late}, {});
  put(kind, {...M.my, ...(M.K.coop && {b:coopWave()}), w:won ? 1 : 0, f:M.K.flags ? Math.max(0, me.q - M.q0) : 0, s:duel.fired, l:duel.landed}, M.K.hide ? {} : ps, real ? 'match-' + M.seed + '-' + R.code.toUpperCase() : null, !!won);
}
function aside(){   // the page closes, or we go out for a moment. If this match can be continued its numbers wait in this browser, otherwise they are sent
  const M = R && R.M; if (!M || M.noted || !live() || duel.odd || R.me < 0) return tally(); let a = null; tally(undefined, false, (...x) => { a = x; }); setAside({seed:M.seed, a, my:M.my, by:M.by, q0:M.q0, hits:[duel.fired || 0, duel.landed || 0]}); M.noted = true;
}
addEventListener('pagehide', () => {
  if (!R) return; const real = !!R.code && R.seats.some(s => s && s !== ME() && (s.c || (!R.host && !s.bot))); remember(real); if (live() && R.me >= 0 && !real && !R.watch?.length && !R.M.K.coop) freeze(); aside();
  if (R.host) all({t:'bye', r:1}); else try { R.c.send({t:'gone'}); } catch (e){}
});
addEventListener('pageshow', e => { if (e.persisted && R && R.M && duel && !duel.over && takeBack(R.M.seed)) R.M.noted = false; });   // the browser kept the page after all
/* ---------- alone with bots: the whole match waits in this tab when the page is reloaded ---------- */
const COLD = 'chessfile.fpssolo';
function freeze(){ const M = R.M; numbers(); try { sessionStorage.setItem(COLD, JSON.stringify({at:Date.now(), u:myName(), g:{...R.g, left:M.left, ot:M.ot ? 1 : 0, sc:M.sc}, cu:M.K.cup ? cupState() : 0, o:opts, me:R.me, p:myPiece, s:R.seats.map(s => s && {...face(s), z:pack(s.z), j:s.job, own:s.own}), fl:M.fl.map(f => [f.tm, f.on, f.h]), odd:duel.odd ? 1 : 0})); } catch (e){} }
export function thaw(){   // the page just opened. True: a match is waiting, and we ask
  let o = null; try { o = JSON.parse(sessionStorage.getItem(COLD)); sessionStorage.removeItem(COLD); } catch (e){} if (!o || NO_MOUSE || Date.now() - o.at > 18e5 || o.u !== myName() || !o.g || !Array.isArray(o.s) || !o.s[o.me] || !Object.hasOwn(KINDS, o.o && o.o.kind)) return false;
  const me = o.s[o.me], K = KINDS[o.o.kind]; showOv('Your match is waiting', K.name + ', ' + me.k + (me.k === 1 ? ' kill' : ' kills') + ' so far. The bots froze politely and promise they didn\u2019t practice.', 'Continue', () => { hideOv(); warm(o); }, {text:'Never mind', fn:() => { flush(); hideOv(); openModes(); }}); $('ovS').hidden = true; return true;
}
function warm(o){
  load(); build(); opts = cleanOpts(o.o); if (isPiece(o.p)) myPiece = o.p; R = {host:true, code:'', me:o.me, hs:o.me, kept:new Map(), seats:nobody().map((n, i) => { const x = o.s[i], s = person(x); return s && Object.assign(s, {z:unpack(x.z), job:x.j | 0, in:true}); }), watch:[], crowd:[], on:true, msg:'Start right away with bots, or open the room and wait for friends.'};
  R.seats[R.me].name = myName() || 'Guest'; R.g = {...o.g, o:opts}; delete R.g.left; arena(o.g); if (o.odd) duel.odd = true; for (const [i, f] of (o.fl || []).entries()) if (R.M.fl[i]) [R.M.fl[i].tm, R.M.fl[i].on, R.M.fl[i].h] = f; lockPointer(); if (R.M.K.cup) cupLoad(o.cu); else R.seats.forEach((s, i) => { if (s) rise(i); }); say('Where were we?', 'Everything is as you left it.', 2.5);
}
/* ---------- somebody else is the host now: this computer, or another one. See takeover.js ---------- */
export const state0 = () => ({hs:R.me, name:myName() || ME().name, on:R.on ? 1 : 0, o:opts, seats:faces(), ...(live() && {sc:R.M.sc, l:Math.round(R.M.left), up:R.seats.map(s => s && s.f && !s.dead ? [s.f.pos.x, s.f.pos.z, facing(s.f), s.f.g, s.job] : 0), g:{...R.g, o:0}, hold:Math.max(.1, R.M.hold || 0), ot:R.M.ot ? 1 : 0, ...(R.M.K.cup && {cu:cupState()})})});
export function takeOver(old, h, bye){   // we are the host from now on. old: the seat of the one before
  const on = live(), M = R.M, now = Date.now(), see = opts.see; opts = {...cleanOpts(R.o || {}), see}; R.watch = []; R.crowd = []; R.want = false; if (R.g) R.g.o = {...opts}; const keys = new Map(h.l.map(x => [x[0], x[2]]));
  R.seats.forEach((s, i) => { if (!s) return; s.rx = now; s.c = null; s.in = !!(s.bot || i === R.me || s.f || (R.ready || [])[i]); if (!s.bot && i !== R.me && i !== old){ s.key = keys.get(i); s.away = now + HOLD * 1000; } if (s.f && s.bot){ s.f.net = null; s.f.lv = aim(s); s.f.ai.at = null; } if (s.dead) s.wait = Math.random() * 2 + (s.tm && M && M.K.zom ? 1 : .5); });
  if (on){ Object.assign(M, {hold:HOLD, out:[], sent:'', ids:M.pass ? new Map([[M.pass, null]]) : undefined}); say('You are the host now', 'The fight goes on as soon as the others are back.', HOLD); feed(ME().name + ' is the host now'); } else R.msg = 'You are the host now.';
  if (on && M.K.coop) coopTakeOver(); const q = R.seats[old]; if (q && old !== R.me){ q.key = h.hk; dropSeat(old, bye === true ? '' : 'gone'); if (q.away && R.seats[old] === q) q.away = now + SEAT; } if (R.vote) delete R.vote.by[old]; all({t:'wa', l:[]});
  if (duel && duel.over && R.res) R.res(); else if (!on){ lobby(); draw(); } heirs();
}
export function moved(m){   // a guest: somebody else is the host now, or the old one is back. How do things stand?
  const on = live(), M = R.M; R.hs = num(m.hs, 0, MAX - 1); R.hostName = cleanName(m.name) || 'The host'; R.o = cleanOpts(m.o || {}); R.on = !!m.on; R.me = num(m.me, -1, MAX - 1); const l = people(m.seats);
  if (!on || !m.on || !m.g || m.g.seed !== M.seed){ if (on){ hideOv(); leaveMode(); } if (!duel){ R.seats = l; R.msg = R.hostName + ' is the host.'; $('ffa').hidden = false; draw(); } else { R.seats.forEach((s, i) => { if (s && !l[i]) R.seats[i] = null; }); if (R.res) R.res(); } if (R.c) sendLook('pk'); return; }
  const more = !M.K.coop && l.some((s, i) => s && R.seats[i] && (s.k - R.seats[i].k > (i === R.hs ? 1 : 3) || (M.K.pts && s.q - R.seats[i].q > 7))) || (!M.K.zom && score(m.sc).some((v, i) => v - Math.floor(M.sc[i]) > (M.K.flags ? 25 : 4))); if (more){ M.off = true; feed('The scores don\u2019t match the old ones, so this match pays no XP'); }
  if (M.K.cup && m.cu) cupGot({...m.cu, ev:{k:'sync'}});
  l.forEach((n, i) => { const s = R.seats[i], up = Array.isArray(m.up) && m.up[i]; if (!n || !s || s.name !== n.name || s.bot !== n.bot){ if (s) clearBody(s); R.seats[i] = n; } else Object.assign(s, {k:n.k, d:n.d, q:n.q, tm:n.tm}); const q = R.seats[i]; if (!q) return; if (i === R.me){ if (!up && !q.dead && q.f){ q.dead = true; clearBody(q); M.back = M.K.wait; swapRow(true); } return; }
    if (up && !q.f) risen({i, x:num(up[0], -A.half, A.half), z:num(up[1], -A.half, A.half), yaw:num(up[2], -1e4, 1e4), p:piece(q), g:gunNo(piece(q), up[3]), j:up[4]}); else if (!up && q.f && !q.dead){ q.dead = true; clearBody(q); } });
  M.sc = score(m.sc); M.left = num(m.l, 0, 9999); M.hold = num(m.hold, 0, HOLD) || 0; if (m.ot) M.ot = true; feed(R.hostName + ' is the host now'); say(R.hostName + ' is the host now', 'The fight goes on in a moment.', 3); R.c.send({t:'fx', x:myFinisher()}); sendLook('lk'); rows();
}
function goOn(){ R.M.hold = 0; if (!duel.over){ sfx.fanfare(2); say('Fight on', '', 1.2); } }
const table = () => R.seats.filter(s => s && !s.fresh).sort((a, b) => (R.M.K.cup ? placeOf(R.seats.indexOf(a)) - placeOf(R.seats.indexOf(b)) || duelsOf(R.seats.indexOf(b))[0] - duelsOf(R.seats.indexOf(a))[0] : R.M.K.turns ? a.tm - b.tm || (R.M.K.hide ? b.q - a.q : 0) : R.M.K.pts ? b.q - a.q : R.M.K.teams ? R.M.sc[b.tm] - R.M.sc[a.tm] || a.tm - b.tm : 0) || b.k - a.k || a.d - b.d);
const LEVEL = 90;   // seconds of overtime at most. After that the old rules count: fewer deaths, or nobody wins
function even(){ const M = R.M; if (M.K.turns || M.K.coop || M.K.cup) return false; if (M.K.teams) return Math.floor(M.sc[0]) === Math.floor(M.sc[1]); const l = table(); return l.length > 1 && (M.K.pts ? l[0].q === l[1].q : l[0].k === l[1].k); }
function overtime(){ const M = R.M; if (R.host){ M.left = LEVEL; all({t:'ot'}); } M.ot = true; const t = line('Overtime'); sfx.fanfare(4); announcer.speak(t, {soon:true}); say('Overtime', M.K.flags ? 'The next point wins.' : 'The next kill wins.', 3, 'big'); feed('Overtime: the next ' + (M.K.flags ? 'point' : 'kill') + ' wins'); }
export function finish(){ if (duel.over) return; for (const s of R.seats) if (s && s.away){ s.away = 0; dropSeat(R.seats.indexOf(s)); if (duel.over) return; } numbers(); if (R.M.K.cup) cupClose(); const l = R.M.K.coop ? null : ballot(); R.vote = l && voteFor(l); const f = pair(); all({t:'fend', z:R.seats.map(s => s ? pack(s.z) : 0), v:l, k:R.seats.map(s => s ? [s.k, s.d] : 0), q:R.seats.map(s => s ? s.q : 0), c:R.M.sc.map(Math.floor), f, ...(R.M.K.coop && {o:coopState().o})}); ended(f); }
const drawn = t => (!R.M.K.pts || t[0].q === t[1].q) && t[0].k === t[1].k && t[0].d === t[1].d;   // nobody can tell the first two apart
function pair(){   // host: who finishes whom, and how: [seat, seat, finisher]. The last kill if the winner made it, otherwise the best of the winners and the best of the rest. Null: nobody won
  const M = R.M, K = M.K, t = table(), sc = M.sc.map(Math.floor), seat = s => R.seats.indexOf(s); if (K.coop || t.length < 2) return null; let [w, l] = (M.last || []).map(i => R.seats[i]);
  if (K.turns){ const up = t.filter(s => !s.tm); if (up.length){ if (!w || !w.tm) w = t.find(s => s.tm); l = w; w = up[0]; } else if (!w || !l) return null; }   // whoever is left does it to the zombie that caught the last one
  else { const won = K.teams ? sc[0] === sc[1] ? () => false : s => s.tm === (sc[1] > sc[0] ? 1 : 0) : !K.cup && drawn(t) ? () => false : s => s === t[0]; if (K.cup) [w, l] = t; if (!w || !l || !won(w) || won(l)){ w = t.find(won); l = t.find(s => !won(s)); } }
  if (!w || !l || w === l) return null; return [seat(w), seat(l), w.bot ? anyFinisher() : (w === ME() ? myFinisher() : w.fx) || anyFinisher()];
}
function finale(f, d, after){   // everybody: play it. False: there is none, or you don't want to see any
  if (cfg.finw === 'off' || !Array.isArray(f) || !finisherOk(f[2])) return false; const [w, l] = f.map(i => Number.isInteger(i) && i >= 0 && i < MAX && R.seats[i]); if (!w || !l || w === l) return false;
  const K = R.M.K, one = (s, i) => { const z = K.zom && s.tm === 1, q = s.f, t = z ? 'p' : q ? q.t : piece(s); return {ch:t.toUpperCase(), mat:matOf(colOf(i)), g:q ? q.g : 0, paint:z ? 'none' : i === R.me ? ownRig() : s.rig || 'factory', ...(z ? {st:JOBS[s.job] || JOBS[0], dress:zombieArms} : K.hide ? {} : K.one && {st:ONE})}; };
  const o = {id:f[2], win:one(w, f[0]), lose:one(l, f[1]), line:w === ME() ? 'You finish ' + l.name : w.name + ' finishes ' + (l === ME() ? 'you' : l.name), after}, at = l.f ? l.f.pos.clone() : w.f ? w.f.pos.clone() : V3();
  setTimeout(() => { if (duel !== d || !R || !R.M || !A) return; hideOv(); clearField(true); for (const i in R.M.marks) unmark(i); playFinisher({...o, at, hide:[...R.seats.flatMap(s => s && s.f ? [s.f.mesh, s.f.bub] : []), ...R.M.fl.map(q => q.mesh.mark), ...leftovers()]}); }, 600); return true;
}
function ended(f){
  R.M.sc = R.M.sc.map(Math.floor); const M = R.M, team = M.K.teams, t = table(), me = ME(), here = R.me >= 0, place = t.indexOf(me) + 1, n = (v, w) => v + ' ' + w + (v === 1 ? '' : 's');
  const up = M.K.turns ? t.filter(s => s.tm === 0) : [], over = M.K.coop && coopEnd(t); const tie = M.K.turns || M.K.coop || M.K.cup ? false : team ? M.sc[0] === M.sc[1] : t.length < 2 || drawn(t), won = !tie && !M.K.coop && here && (M.K.hide ? up.length ? me.tm === 0 : me.q === 1 : M.K.zom ? me.tm === 0 : team ? M.sc[me.tm] > M.sc[1 - me.tm] : place === 1), top = team && TEAMS[M.sc[1] > M.sc[0] ? 1 : 0].name;
  const title = over ? over.title : M.K.hide ? !up.length ? 'Everybody was found' : up.length > 1 ? up.length + ' were never found' : up[0] === me ? 'They never found you' : up[0].name + ' was never found' : M.K.zom ? !up.length ? 'Nobody got out alive' : up.length > 1 ? up.length + ' got out alive' : up[0] === me ? 'You are the last one standing' : up[0].name + ' is the last one standing' : tie ? 'Nobody wins' : team ? top + ' wins ' + Math.max(...M.sc) + ' to ' + Math.min(...M.sc) : won ? M.K.cup ? 'The cup is yours' : 'You win' : t[0].name + (M.K.cup ? ' wins the cup' : ' wins'); tally(won, tie); menu(false); xray(R.seats.map(s => s && s.f).filter(Boolean), false); const speak = () => won && up.length === 1 && M.K.zom ? lastOne() : here && announcer.speak(tie ? 'Nobody wins' : won ? 'Victory' : M.K.coop ? 'Overrun' : 'Defeat', {soon:true}); $('perks').hidden = true; watchOff(); R.on = false; R.M.hold = 0; swapRow(false); $('say').hidden = true; modeOver(won || !here); if (R.host) lobby();
  const d = duel, show = () => { if (duel !== d || !R || (M.showing = true, false)) return; const seat = q => R.seats.indexOf(q), odd = d.odd ? '\nThis match was haunted, so it counts for nothing.' : '', off = M.off && !d.odd ? '\nThe scores changed when the host did, so it pays no XP.' : '', alt = {text:'Lobby', fn:toLobby};
    if (over){ if (R.host) showOv(title, over.text + odd, 'Again', begin, alt); else showOv(title, over.text + odd + '\nThe host can start another one.', 'Lobby', toLobby); if (over.card) over.card(); return; }
    const claws = q => M.K.zom && !!q.tm, row = q => ({i:q.i, name:q.name, t:q.t, col:q.col, me:q.i === M.at, off:!R.seats[q.i] || R.seats[q.i].name !== q.name, k:q.k, d:q.d, q:M.K.flags ? q.q : 0, z:q.z, claws:claws(q), v:[...(M.K.cup ? [q.pl, q.du] : M.K.pts ? [q.q] : []), q.k, ...(M.K.cup ? [] : [q.d]), ...(M.K.flags ? [q.q] : []), ...(M.K.zom ? [] : [q.z.h]), claws(q) || aimOf(q.z) < 0 ? '\u2013' : aimOf(q.z) + '%', ...(M.K.cup ? [] : [q.z.b, mins(q.z.t)]), Math.round(q.z.g)]});
    M.end = M.end || t.map(q => ({i:seat(q), name:q.name, t:M.K.promo ? pieceOf(q.q, M.goal) : M.K.zom && q.own ? 'p' : q.own || q.t, col:colOf(seat(q)), k:q.k, d:q.d, q:q.q, z:{...q.z}, tm:q.tm, ...(M.K.cup && {pl:placeText(seat(q)), du:duelsOf(seat(q)).join(' \u2013 ')})})); if (M.at === undefined) M.at = R.me; const l = M.end.map(row), of = q => l.filter((_, k) => M.end[k].tm === q), side = (q, name, col, score) => ({name, col, score, rows:of(q)});
    const groups = M.K.hide ? [side(0, 'Still hidden', aliveCol(), ''), side(1, 'Hunters', TEAMS[1].col, '')].filter(g => g.rows.length) : M.K.zom ? [side(0, 'Still standing', aliveCol(), ''), side(1, 'Zombies', zomCol(), '')].filter(g => g.rows.length) : team ? (M.sc[1] > M.sc[0] ? [1, 0] : [0, 1]).map(q => side(q, TEAMS[q].name, TEAMS[q].col, M.sc[q] + ' ' + M.K.unit)) : [{rows:l}], own = l.find(q => q.me), nth = v => v + (v % 10 === 1 && v !== 11 ? 'st' : v % 10 === 2 && v !== 12 ? 'nd' : v % 10 === 3 && v !== 13 ? 'rd' : 'th');
    const text = (!own ? 'You watched this one.' : M.K.hide ? !me.tm ? 'You are at one with the furniture.' : me.q ? up.length ? 'Somebody out there is still a chair, and laughing.' : 'No piece of furniture is safe from you.' : own.k ? 'They found you, and you found ' + n(own.k, 'other') + '.' : 'They found you. You found nobody.' : M.K.zom ? own.claws ? 'You caught ' + n(own.k, 'player') + '.' : 'They never got you.' : team ? 'You got ' + n(own.k, 'kill') + ' for the ' + (own.k ? 'team.' : 'team. They noticed.') : M.K.cup ? won ? 'Nobody could stop you.' : place === 2 ? 'So close. Second is the first of the losers.' : 'Out in the ' + placeText(M.at).toLowerCase() + '.' : place === 1 ? tie ? 'Level at the top.' : 'Nobody was better.' : place === t.length && t.length > 2 ? 'Dead last. Somebody has to be.' : 'You came ' + nth(place) + '.') + (M.K.cup ? M.said = M.said ?? cupEnd() : '') + odd + off;
    showResults({title, text:text + (R.host ? '' : R.seek ? '\n' + R.msg : ''), button:R.host ? ['Next match', begin] : ['Lobby', toLobby], alt:R.host ? alt : null, groups, cols:[...(M.K.cup ? ['Reached', 'Duels', 'Kills'] : [...(M.K.promo ? ['Steps'] : M.K.giant ? ['Points'] : []), M.K.hide ? 'Found' : 'Kills', 'Deaths']), ...(M.K.flags ? ['Flags'] : []), ...(M.K.zom ? [] : ['Headshots']), 'Aim', ...(M.K.cup ? [] : ['Best run', 'Longest life']), 'Damage'], top:M.K.cup ? bracket() : null, small:!!M.K.cup, medals:medalsOf(l), vote:R.vote, me:R.me, alone:folk() < 2 && R.host, again:M.shown}); M.shown = true;
  }; R.res = show;
  if (finale(f, d, () => { show(); speak(); })) return; speak(); setTimeout(show, 1400);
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
  const M = R.M, mine = f.tm === ME().tm, look = R.me < 0, t = TEAMS[f.tm].name; f.on = on; feed(on ? t + ' raised flag ' + f.n : t + ' lost flag ' + f.n);
  if (on){ if (mine) sfx.cap(); if (mine && near(f).some(s => s.f === player)) say('Flag ' + f.n + ' is yours', 'It earns points for as long as it stays yours.', 1.8); else if (!mine && !look) say('They have flag ' + f.n, '', 1.2); } else if (mine){ sfx.hurt(); if (!ME().dead) say('Flag ' + f.n + ' lost', '', 1.4); announcer.speak('Flag lost', {rare:20}); } rows();
}
function showFlags(){   // the cloths, the rings and the letters at the top of the screen
  const M = R.M, box = $('flags'); if (!M.fl.length) return; let here = null;
  M.fl.forEach((f, i) => {
    const g = f.mesh, c = f.tm < 0 ? GREY : TEAMS[f.tm].col, me = player && !player.dead && !ME().dead && Math.hypot(player.pos.x - f.x, player.pos.z - f.z) < NEAR, el = box.children[i]; if (me) here = f;
    g.cloth.position.y = .75 + f.h * (POLE - 1.4); g.cloth.visible = f.tm >= 0; if (g.col !== c + f.on){ g.col = c + f.on; g.cloth.material.color.set(c); g.cloth.material.emissive.set(c); g.ring.material.color.set(f.on ? c : GREY); g.mark.material.map = g.pics[f.on ? f.tm + 1 : 0]; g.mark.material.needsUpdate = true; }
    const P = g.cloth.geometry.attributes.position; for (let k = 0; k < P.count; k++) P.setZ(k, Math.sin(T * 5 - P.getX(k) * 4 + i) * .11 * P.getX(k)); P.needsUpdate = true;
    const look = c + Math.round(f.h * 50) + f.on + me; if (el.dataset.v !== look){ el.dataset.v = look; el.style.setProperty('--k', c); el.style.setProperty('--h', Math.round(f.h * 100) + '%'); el.className = (f.on ? 'on' : '') + (me ? ' here' : ''); }
  });
  let t = ''; if (here){ const my = ME().tm, foes = near(here, 1 - my).length; t = foes ? 'Both teams are here. Nothing moves until somebody leaves or dies.' : here.tm === my || here.tm < 0 ? here.h < 1 ? 'Raising ' + here.n : '' : 'Lowering their flag'; } const w = $('flagT'); if (w.textContent !== t) w.textContent = t;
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
const talk = () => cfg.chat && R && R.M && R.me >= 0 && (R.M.K.teams || R.M.K.coop) && !duel.over;   // not in Infection: somebody who was just caught knows too much
function menu(on){
  const box = $('lines'), M = R.M; M.menu = on ? 5 : 0; box.hidden = !on; if (!on) return; box.textContent = ''; M.offer = LINES.map((l, i) => ({k:i, n:l.flag ? about(l.flag) : -1}));
  M.offer.forEach((o, i) => { const d = document.createElement('div'), k = document.createElement('kbd'); k.textContent = i + 1; d.append(k, i === 2 || i === 3 ? LINES[i].say(o.n).slice(0, -1) : LINES[i].short); box.append(d); });
}
function about(what){   // the flag a message is about, or -1
  const M = R.M, me = ME(), p = player.pos; let b = -1, bs = what === 'here' ? NEAR * 2 : 1e9; M.fl.forEach((f, i) => { const mine = f.tm === me.tm && f.on, d = Math.hypot(f.x - p.x, f.z - p.z); if ((what === 'here' || (what === 'mine') === mine) && d < bs){ bs = d; b = i; } }); return b;
}
function spotAt(o = cam.getWorldPosition(V3()), d = cam.getWorldDirection(V3())){ const w = cast(o, d, []).wall, l = Math.min(w, d.y < -.001 ? -o.y / d.y : FAR), at = o.clone().addScaledVector(d, Math.max(0, l - .1)), e = A.half - .4; at.x = clamp(at.x, -e, e); at.z = clamp(at.z, -e, e); return at; }   // the first thing in the way
function ping(){   // whatever is under the crosshair: an enemy, a flag, or the first thing in the way
  const o = cam.getWorldPosition(V3()), d = cam.getWorldDirection(V3()), off = (x, y, z) => d.angleTo(V3(x, y, z).sub(o)); let k = 'x', n = -1, at = null, best = .055;
  for (const f of ffa.rivals(player)) if (!f.prop){ const a = off(f.pos.x, f.pos.y + f.h * .55, f.pos.z); if (a < best && sees(player, f)){ best = a; k = 'e'; at = f.pos; } }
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
  const s = R.seats[i]; m = tidy(m); if (!s || !m || !(R.M.K.teams || R.M.K.coop) || duel.over) return; const o = {t:'said', i, ...m}; for (const q of R.seats) if (q && q.c && !q.fresh && q.tm === s.tm) try { q.c.send(o); } catch (e){} if (ME().tm === s.tm) heard(o);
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
  feed((me ? 'You' : s.name) + ': ' + (l ? l.say(m.n) : m.k === 'e' ? 'Enemy spotted.' : m.k === 'f' ? 'Look at flag ' + fl.n + '.' : 'Over here.'), sideColor(m.i)); if (spot) sfx.ping(); else sfx.chat();
  if (!spot) return; const on = m.k !== 0 && fl; mark(m.i, m.k === 'e' ? 'e' : m.k === 0 ? 'h' : 'x', on ? fl.x : m.x, on ? fl.z : m.z, me ? 'You' : s.name);
}
const ICON = {get e(){ return [foeCol(), '!']; }, h:['#ffd23d', '+'], x:['#8fd0ff', '\u2022']};
function mark(i, k, x, z, name){   // a sign that shows through walls. One per player
  unmark(i); const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'), [col, t] = ICON[k]; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(128, 126); g.lineTo(98, 84); g.lineTo(158, 84); g.fillStyle = col; g.fill(); g.beginPath(); g.arc(128, 66, 32, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = '#0b1322'; g.stroke(); g.fillStyle = '#0b1322'; g.font = '800 46px Bahnschrift,"Segoe UI",system-ui,sans-serif'; g.fillText(t, 128, 69);
  g.font = '600 26px Bahnschrift,"Segoe UI",system-ui,sans-serif'; g.lineWidth = 6; g.strokeStyle = '#000c'; g.strokeText(name, 128, 16, 250); g.fillStyle = '#fff'; g.fillText(name, 128, 16, 250);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const q = new THREE.Sprite(new THREE.SpriteMaterial({map:tx, depthTest:false, depthWrite:false, fog:false, sizeAttenuation:false, transparent:true})); q.center.set(.5, 0); q.scale.set(.22, .11, 1); q.position.set(x, k === 'h' ? 2.1 : 1.3, z); q.renderOrder = 9; q.userData.keep = true; A.sc.add(q); R.M.marks[i] = {q, t:PING, col};
}
function unmark(i){ const m = R.M.marks[i]; if (!m) return; A.sc.remove(m.q); m.q.material.map.dispose(); m.q.material.dispose(); delete R.M.marks[i]; }
function marks(dt){ const M = R.M; for (const i in M.marks){ const m = M.marks[i]; m.t -= dt; m.q.material.opacity = Math.min(1, Math.max(0, m.t)); if (m.t <= 0) unmark(i); } if (M.menu > 0 && (M.menu -= dt) <= 0) menu(false); }
/* ---------- the giant hand, see streaks.js. The host decides whether you may, and whom it hits ---------- */
export function slam(i, at, free){   // host: seat i calls it down. free: from the mod menu
  const s = R.seats[i], e = A.half - .4; if (!s || !(s.hand || (powers(s) || 0).hand) || (s.dead && !free) || duel.over || R.M.K.coop) return; s.hand = 0; const m = {t:'hand', i, x:num(at.x, -e, e), z:num(at.z, -e, e)}; all(m); handCame(m);
}
function handCame(m){   // everybody sees it coming
  const s = R.seats[m.i], M = R.M; if (!s) return; s.hand = 0; const me = ME(), own = m.i === R.me || R.me < 0 || (sided() && s.tm === me.tm);
  dropHand({x:m.x, z:m.z, own, hit:R.host ? () => { if (R && R.M === M) R.seats.forEach((q, j) => { if (!q || q.dead || !q.f || j === m.i || duel.over) return; const d = handHurts(Math.hypot(q.f.pos.x - m.x, q.f.pos.z - m.z)); if (d) wound(m.i, j, d, false, 'hand'); }); } : null});
  if (!me.dead && player && underHand(player.pos)){ const t = line('Look up'); sfx.lookup(); say(t, '', 1.2, 'big bad'); announcer.speak(t, {soon:true}); }
}
function gifts(dt){   // what your streak has earned you
  const M = R.M, me = ME(); if (M.K.plain) return; const foes = duel.mode.rivals(player), nose = !!M.K.zom && me.tm === 1 && smells(R.seats, M.left), on = ((M.sight = Math.max(0, M.sight - dt)) > 0 || nose) && !me.dead; const found = !on && M.scr && M.scr.t > T && !me.dead ? M.scr.l.map(j => R.seats[j]).filter(s => s && s.f && !s.dead && !s.tm).map(s => s.f) : [], see = on || found.length > 0; if (see || M.seeing) xray(R.seats.map(s => s && s.f).filter(f => f && f !== player), false); if (on) xray(foes, true); else if (found.length) xray(found, true); M.seeing = see;
  const t = (me.hand && !me.dead ? 'h' : '') + '|' + (on ? nose || Math.ceil(M.sight) : '') + '|' + (me.dead ? 0 : me.st); if (t === M.giftWas) return; M.giftWas = t; const box = $('gift'); box.textContent = '';
  if (me.dead) return; if (me.hand) box.append(Object.assign(document.createElement('b'), {textContent:keyName(cfg.keys.hand)}), 'Giant hand'); else if (on && nose) box.append('You smell everybody who is left'); else if (on) box.append('You see everybody: ' + Math.ceil(M.sight)); else if (me.st > 1) box.append(me.st + ' in a row');
}
function flee(f){   // bots get out from under a hand, most of the time
  const h = (A.hands || []).find(q => q.t < -.1 && Math.hypot(f.pos.x - q.x, f.pos.z - q.z) < HAND.r + .5 && (q.seen = q.seen || {}, q.seen[f.seat] = q.seen[f.seat] || (Math.random() < .55 ? 1 : 2)) === 1); if (!h) return null;
  const x = f.pos.x - h.x || .1, z = f.pos.z - h.z, l = Math.hypot(x, z), e = A.half - 1; return {x:clamp(h.x + x / l * (HAND.r + 2.5), -e, e), z:clamp(h.z + z / l * (HAND.r + 2.5), -e, e)};
}

function target(s, i){   // who a bot goes for: somebody it can see, the nearest first, and whoever shot it a little sooner
  if (R.M.K.cup) return duel.mode.rivals(s.f)[0] || null;
  const h = hunted(s); if (h) return h; let b = null, bs = 1e9; for (const [q, j] of R.seats.map((q, j) => [q, j])) if (q && j !== i && !q.dead && q.f && !(sided() && q.tm === s.tm)){ const d = q.f.pos.distanceTo(s.f.pos) * (sees(s.f, q.f) ? 1 : 2.2) * (s.f.ai.foe === j ? .7 : 1); if (d < bs){ bs = d; b = q.f; } } return b;
}
const ffa = {
  get leaveText(){ return !duel.over ? R && R.host && heirless() === false ? 'Leave, somebody takes over' : 'Leave the match' : R && R.host && heirless() !== false ? 'Close the room' : 'Leave the room'; },
  pauseAlt:() => R && R.host && R.code && !duel.over && ffa.live() ? {text:'End it for everyone', fn:endAll} : null, live:() => !!R && (!R.host || R.watch.length > 0 || R.seats.some(s => s && s.c)), pauseText:() => ffa.live() ? R.host && R.M && heirless() === false ? 'The others are not. They can still shoot you. If you leave, one of them runs the match from then on.' : 'The others are not. They can still shoot you.' : 'Everyone froze politely.',
  title:() => { if (R.M && R.M.K.coop) return coopTitle(); if (R.M && R.M.K.cup) return cupTitle(); if (R.M.ot && !duel.over) return 'Overtime'; const s = Math.max(0, Math.ceil(R.M.left)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); },
  rivals:f => { if (!R || !R.M) return []; if (R.M.K.coop && !f.sort) return enemies(); if (R.M.K.cup){ const q = sameLayer(f.seat) && cupFoe(f.seat); return q && !q.dead && q.f ? [q.f] : []; } const me = R.seats[f.seat], team = sided() && me; return R.seats.filter(s => s && !s.dead && s.f && s.f !== f && !(team && s.tm === me.tm)).map(s => s.f); },   // shots go straight through your own team
  everyone:() => R ? R.seats.filter((s, i) => s && !s.dead && s.f && (!R.M || !R.M.K.cup || inView(i))).map(s => s.f) : [],   // a room that just closed is still drawn for a moment
  power:(f, t, head, how) => R && R.M && R.M.K.coop ? coopPower(f, t, head, how) : 1, aim:(o, d) => R && R.M && R.M.K.coop ? coopAim(o, d) : d,
  get nocan(){ return !!(R && R.M && R.M.K.hide); }, solid:f => R && R.M && R.M.K.hide ? solid(R.seats, f) : [], stomp(f){ if (R.host) stomp(f.seat); else { R.c.send({t:'stomp'}); } },   // nocan: no cannons, they would settle it
  strike(f, tgt, dmg, head, how){ const w = how === 'cannon' ? 1 : how === 'toss' ? 2 : how === 'shove' ? 3 : 0; if (R.M.K.coop) return coopStrike(f, tgt, dmg, head, w); if (R.host) return wound(f.seat, tgt.seat, dmg, head, how); R.c.send({t:'hit', i:tgt.seat, d:dmg, h:head ? 1 : 0, w}); return tgt.safeT > 0 ? tgt.hp : tgt.hp - dmg; },
  pushes:true,   // the host sends whoever was shoved flying, see wound()
  act(f, k){ if (R.host) all({t:'act', i:f.seat, k}); else if (f.seat === R.me) R.c.send({t:'act', k}); },   // a shove or a taunt, for everybody to see
  heat(){ const M = R.M, me = ME(), K = M.K; if (!me) return .2; const hp = me.dead ? 1 : player.hp / player.max; if (K.coop) return heatOf({hp, wave:coopWave()}); if (K.cup) return heatOf({hp, close:cupHeat()}); const l = K.turns ? side(R.seats, 0).length : 0, high = K.pts ? Math.max(0, ...R.seats.map(s => s ? s.q : 0)) / (K.promo ? top(M.goal) : M.goal) * (M.goal || 1) : K.teams ? Math.max(...M.sc) : Math.max(0, ...R.seats.map(s => s ? s.k : 0)), low = K.teams ? Math.min(...M.sc) : 0; return heatOf({hp, left:M.left, close:K.turns ? l > 3 ? .3 : 1 - l * .15 : high / (M.goal || 1) * (K.teams ? 1 - .5 * Math.min(1, (high - low) / (M.goal * .3)) : 1)}); },
  scream(f){ if (R.M.K.zom) R.host ? scream(f.seat) : R.c.send({t:'scr'}); },
  shot(f, a, e){ if (R.host && !f.sort) shotBy(R.seats[f.seat]); if (R.host && R.M.K.hide) judge(f.seat, e); if (!A.dark) camShot(f, a.clone(), e.map(q => V3(...q))); if (R.M.out.length < 24) R.M.out.push([f.sort ? 100 + f.id : f.seat, f.t, ...[[a.x, a.y, a.z], ...e.slice(0, 8)].flat().map(v => Math.round(v * SHOT))]); },   // goes out with the next positions
  fx(f, what, p, v){ if (R.M.out.length < 24) R.M.out.push([f.seat, what, ...[p.x, p.y, p.z, v.x, v.y, v.z].map(n => Math.round(n * SHOT))]); },   // a cannon ball (C) or something thrown (T): the others let it fly themselves
  swap(f, g){ if (R.host) all({t:'gun', i:f.seat, g}); else R.c.send({t:'gun', g}); },   // a guest's own, or a bot's
  tell(m){ if (R.host) all({...m, i:R.me}); else if (R.me >= 0) R.c.send(m); },   // you show off your gun
  wall(f, b){ const m = {t:'wall', i:f.seat, x:b.x, z:b.z, hx:b.hx, hz:b.hz}; if (R.host) all(m); else R.c.send(m); },
  press(code, shift, raw = code){   // raw: the key itself, if it is the second one of something   // the hand and the talking keys
    if (code === 'Enter' || code === 'NumpadEnter') return openChat(shift);
    if (looking()){ if (raw === 'KeyJ' && R.me < 0){ R.want = !R.want; R.c.send({t:'seat', w:R.want ? 0 : 1}); return true; } if (watchKey(raw) || R.M.K.cup && cupPress(raw)) return true; }
    if (R.M.K.hide && player.prop && !ME().dead && code === cfg.keys.rl){ turn(player, shift ? -1 : 1); return true; }
    if (code === cfg.keys.hand){ const me = ME(); if (!me.hand || me.dead || duel.over) return true; const at = spotAt(); if (R.host) slam(R.me, at); else R.c.send({t:'hand', x:at.x, z:at.z}); return true; }
    if (code !== cfg.keys.ping && code !== cfg.keys.chat) return false; if (!talk()) return false; if (code === cfg.keys.chat) menu(!R.M.menu); else if (!ME().dead) ping(); return true;
  },
  click(b){ if (R.M.K.hide && player.prop && !ME().dead && b === 0){ pick((player.prop.k + 1) % 5); return true; } if (!looking()) return false; watchNext(b === 2 ? -1 : 1); return true; },
  key(n){ const s = ME(); if (R.M.K.coop && coopTake(n - 1)) return; if (R.M.K.cup && looking()) return cupCall(n); if (R.M.menu > 0){ const o = R.M.offer[n - 1]; menu(false); if (o) tell({...o, x:player.pos.x, z:player.pos.z}); return; } if (R.me >= 0 && !s.dead && player.prop) return void (n < 6 && pick(n - 1)); if (R.me >= 0 && !s.dead) return void swapKey(n - 1); if (R.M.K.zom && R.me >= 0 && s.tm === 1 && JOBS[n - 1]){ s.job = n - 1; swapRow(true); if (!R.host) R.c.send({t:'job', j:n - 1}); return; } if (R.me < 0 || R.M.K.one || R.M.K.zom || R.M.K.same) return; const p = 'pnbrqk'[n - 1]; if (p === myPiece) pickGun(p, (gunOf(p) + 1) % ARMS[p].length); myPiece = p; keep(); pickFor(s, myPiece); if (!R.host) R.c.send({t:'pk', p:myPiece, g:gunOf(myPiece)}); rows(); swapRow(true); },
  update(dt){ this.step(dt); if (R && R.M && A){ if (!duel.over) camDraw(R.seats); else camOff(); camRec(R.seats); const k = R.M.king >= 0 && !duel.over ? R.seats[R.M.king] : null; crownOn(k && !k.dead ? k.f : null); mapStep(dt, duel.over ? null : mapView()); } },
  step(dt){
    const M = R.M, me = R.seats[R.me], stop = M.hold > 0; if (stop){ M.hold -= dt; if (R.host && (M.hold <= 0 || !R.seats.some(s => s && s.away && !s.held))){ all({t:'ho'}); goOn(); } } if (M.K.cup){ if (!stop) cupStep(dt); if (duel.over || !R || !R.M) return; if (!R.host && !M.inn && R.me >= 0 && document.pointerLockElement){ M.inn = true; R.c.send({t:'in'}); } } else if (!M.K.coop && !stop) M.left -= dt; if (me && (!M.K.coop || coopWave())) M.my.t += dt; { const w = looking(); if (w !== M.look){ M.look = w; $('duel').classList.toggle('watch', w); if (!w) watchOff(); } } if (M.sayT > 0 && (M.sayT -= dt) <= 0) $('say').hidden = true;
    if (me && !me.dead){ me.f.safeT -= dt; if (me.f.safeT > 0 && player.cd > 0) me.f.safeT = 0; if (M.K.coop) coopBefore(dt); playerUpdate(player, dt); if (M.K.coop) coopAfter(dt); as().t += dt; if (player.prop) hideCam(player); }   // shooting ends the protection
    else if (looking()){ watchStep(dt, M.K.cup ? cupTail() : me ? '' : R.want ? 'You get the next free seat. J: just watch' : 'J: ask for a seat'); if (me && M.K.coop && $('swap').lastChild) $('swap').lastChild.textContent = 'You are back when the wave is over. Until then you can change piece.'; }
    else { const n = Math.ceil(M.back = Math.max(0, (M.back || 0) - dt)), t = M.K.zom ? me.tm ? (n ? (M.secs - M.left > WAKE + 1 ? 'You are back in ' : 'You wake up in ') + n + '. ' : '') + jobText(me.job) : '' : M.K.one ? n ? 'Back in ' + n : '' : M.K.promo ? 'You come back as a ' + NAMES[piece(me)].toLowerCase() + (n ? ' in ' + n : '') : M.K.giant && me.tm ? 'You come back as the giant queen' : NAMES[myPiece] + ': ' + loadout(myPiece) + '. Press ' + ('pnbrqk'.indexOf(myPiece) + 1) + ' for another gun' + (n ? '. Back in ' + n : ''); if (M.told !== t) $('swap').lastChild.textContent = M.told = t; const seen = camStep(dt), k = !seen && M.killer != null && R.seats[M.killer], p = k && k.f && !k.dead ? k.f.pos : null; if (k) cam.position.y += (3.2 - cam.position.y) * Math.min(1, dt * 2); if (p){ const y = Math.atan2(cam.position.x - p.x, cam.position.z - p.z), d = ((y - cam.rotation.y + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; cam.rotation.set(cam.rotation.x + (-.25 - cam.rotation.x) * Math.min(1, dt * 4), cam.rotation.y + d * Math.min(1, dt * 4), 0, 'YXZ'); } }
    if (R.host && !stop) for (let i = 0; i < MAX; i++){
      const s = R.seats[i]; if (!s || !s.in || s.away) continue; if (duel.over) return;
      if (s.dead){ if (!M.K.cup && (s.wait -= dt) <= 0 && (!M.K.coop || coopMayRise(s) || (powers(s) || 0).back)){ if (s.bot && M.K.zom && s.tm && Math.random() < .6) s.job = anyJob(); if (s.bot && (!s.own || M.K.giant || M.K.hide && s.tm) && Math.random() < .5) pickFor(s, 'pnbrqk'[Math.floor(Math.random() * 6)]); rise(i); } }
      else if (s.bot){ forSeat(i, () => botTurn(s, i, dt)); if (duel.over) return; }
    }
    if (M.K.coop){ if (!stop) coopStep(dt); if (duel.over || !R || !R.M) return; const t = coopScore().toLocaleString(); if ($('scoreT').textContent !== t) $('scoreT').textContent = t; } else if (R.host && !stop && (M.K.turns || M.K.giant)){ M.K.zom ? infection() : M.K.hide ? seek(dt) : reign(); if (duel.over) return; }
    for (const [i, s] of R.seats.entries()) if (s && s.f && !s.dead && s.f.net){ s.f.safeT -= dt; forSeat(i, () => remoteUpdate(s.f, dt)); if (s.f.safeT > 0) s.f.bub.visible = true; }
    if (M.K.hide){ stepProps(R.seats, stop ? 0 : dt); const past = M.secs - M.left, mine = me && !me.dead && player.prop; blindfold(me && me.tm && me.dead && past < HIDE ? HIDE - past : 0); hideHud(mine ? player : null, HIDE - past); } if (M.K.promo && R.me >= 0) ladder(ME().q, M.goal, colOf(R.me)); if (M.K.giant){ const q = R.seats.find(s => s && s.tm), f = q && q.f && !q.dead && q.f !== player ? q.f : null; if (bot !== f){ setBoss(f); if (f) $('eName').textContent = 'Giant queen: ' + q.name; } }
    stepHands(dt); if (duel.over) return; if (R.host && M.fl.length && !stop) flags(dt); if (duel.over) return; showFlags(); marks(dt); gifts(dt); if (M.left <= 60 && !M.minute && M.secs > 90){ M.minute = true; const t = line('One minute left'); announcer.speak(t, {soon:true}); if (me && !me.dead) say(t, '', 1.6); }
    if ((sendT -= dt) <= 0){ sendT = .05; const x = M.out; M.out = [];
      if (R.host){ if (R.seats.some(s => s && s.c) || R.watch.length) all({t:'s', l:Math.round(M.left), f:R.seats.map(s => s && s.f && !s.dead ? [...where(s.f), Math.ceil(s.f.hp)] : 0), x, ...state(), ...(M.K.coop && coopState())}); }
      else if (me && !me.dead) R.c.send({t:'st', p:where(player), x}); }
    if (R.host && !stop){ if (M.ot ? !even() || M.left <= 0 : M.left <= 0 && !even()) finish(); else if (M.left <= 0) overtime(); }
  },
  leave(){ if (!duel.over && R && R.host && heirless() === true) return endAll(); leaveFfa(); leaveMode(); },
  stop(){ cupStop(); mapOff(); crownOff(); hideOff(); ladderOff(); $('duel').classList.remove('watch'); $('scoreT').textContent = $('scoreS').textContent = ''; watchOff(); coopStop(); setBoss(null); if (R) unmask(); $('say').className = $('gift').textContent = ''; $('say').hidden = $('swap').hidden = $('lines').hidden = true; $('ammo').style.visibility = ''; $('rows').textContent = $('feed').textContent = $('flags').textContent = $('flagT').textContent = ''; if (R){ R.M = null; for (const s of R.seats) if (s) s.f = null; if (R.host) R.seats = R.seats.map(s => s && s.bot ? null : s); } }
};
function botTurn(s, i, dt){   // host: one bot, for one frame
  const M = R.M; const f = s.f; f.safeT -= dt; if (kneel(s, dt)) return; if (M.K.hide) return void (s.tm ? hunt(f, side(R.seats, 0).filter(q => q.f && !q.dead), side(R.seats, 1).filter(q => q.f && !q.dead && q.f !== f && q.bot).map(q => q.f), O().lv, dt) : lurk(f, side(R.seats, 1).filter(q => q.f && !q.dead).map(q => q.f), k => disguise(i, k), dt)); if (f.st.giant) botStomp(f, ffa.rivals(f)); if (duel.over || f !== s.f || s.dead) return; if (f.st.ab === 'scream' && f.abT <= 0 && side(R.seats, 0).some(q => q.f && !q.dead && q.f.pos.distanceTo(f.pos) < SCREAM.r * .8)) useAbility(f); f.ai.look = (f.ai.look || 0) - dt; if (f.ai.look <= 0 || !f.ai.at || (f.ai.at.sort ? f.ai.at.dead : R.seats[f.ai.at.seat]?.f !== f.ai.at || R.seats[f.ai.at.seat].dead)){ f.ai.look = .5; f.ai.at = M.K.coop ? coopTarget(f) : target(s, i); } const go = f.ai.call ? called(s, dt) : R.M.K.flags ? errand(s, i, dt) : null, run = A.hands && A.hands.length ? flee(f) : null, foe = f.ai.at;
  if (s.hand && foe && (s.handT = (s.handT || 1.5 + Math.random() * 2) - dt) <= 0){ s.handT = 0; slam(i, foe.pos); }
  if (!botGadget(f, foe && sees(f, foe) ? foe : null, dt, go || (foe && foe.pos), () => phys(f, dt, STILL, false))) botThink(f, foe, dt, run || go);
}
const heirless = () => !R.seats.some(s => s && s.c) && !R.watch.length ? null : !R.seats.some(s => s && s.c && !s.fresh && s.key);   // is there nobody who could take over? null: nobody is here at all
function endAll(){ tally(); all({t:'fend'}); R.on = false; R.seats.forEach((s, i) => { if (s && s.away) R.seats[i] = null; }); lobby(); toLobby(); }   // the host stops it for everybody
function mapView(){   // what the small map may show. Never an enemy, and a watcher gets nobody but the one they look at
  const M = R.M, me = ME(), at = R.me < 0 ? watched() : -1, l = !cfg.map || !A.big ? [] : R.seats.filter((s, i) => s && s.f && !s.dead && i !== R.me && (R.me < 0 ? i === at : sided() && s.tm === me.tm));
  return {turn:M.K.teams && R.me >= 0 ? baseTurn(me.tm) : 1, me:R.me >= 0 && !me.dead ? player : null, mates:l.map(s => ({pos:s.f.pos, yaw:s.f.yaw, col:colOf(R.seats.indexOf(s))})), flags:M.fl.map(f => ({n:f.n, x:f.x, z:f.z, on:f.on, col:f.tm < 0 ? GREY : TEAMS[f.tm].col})), marks:Object.values(M.marks).map(m => ({x:m.q.position.x, z:m.q.position.z, col:m.col}))};
}
/* ---------- a zombie screams. The host decides whether it may, and who was near enough to be found out ---------- */
export function scream(i){
  const s = R.seats[i]; if (!s || s.dead || !s.f || !s.tm || !R.M.K.zom || held() || duel.over || !JOBS[s.job] || JOBS[s.job].ab !== 'scream' || T - (s.scrT ?? -99) < JOBS[s.job].cd - 1) return; s.scrT = T;
  const l = R.seats.map((q, j) => j).filter(j => { const q = R.seats[j]; return q && !q.tm && !q.dead && q.f && q.f.pos.distanceTo(s.f.pos) < SCREAM.r; }), m = {t:'scr', i, l}; all(m); screamed(m);
  if (l.length) for (const z of R.seats) if (z && z.bot && z.tm && z.f && !z.dead){ const q = l.map(j => R.seats[j].f.pos).sort((a, b) => a.distanceTo(z.f.pos) - b.distanceTo(z.f.pos))[0]; if (q.distanceTo(z.f.pos) < 30) z.f.ai.call = {x:q.x, z:q.z, t:SCREAM.s + 1}; }
}
function screamed(m){   // everybody hears it, and the zombies see who was near
  const s = R.seats[m.i], M = R.M, l = (Array.isArray(m.l) ? m.l : []).filter(j => R.seats[j]); if (!s || !s.f) return; shriek(s.f, m.i === R.me); if (l.includes(R.me)){ sfx.hurt(); say('It found you', s.name + ' is screaming, and now they all know where you are.', 2, 'bad'); }
  if (R.me < 0 || !ME().tm) return; M.scr = {l, t:T + SCREAM.s}; if (m.i === R.me) say(l.length ? 'Found ' + l.length : 'Nobody near', l.length ? 'Every zombie can see them for a moment.' : '', 1.6); else if (l.length && !ME().dead) feed(s.name + ' found somebody');
}
const looking = () => !!R && !!R.M && !duel.over && (R.me < 0 || (!!R.M.K.coop && ME().dead && coopWave() > 0) || (!!R.M.K.cup && !cupIn(R.me)));   // nothing to steer but the camera
const close = (a, b) => !!a.f && !!b && !!b.f && a.f.pos.distanceTo(b.f.pos) < 6;   // near enough for a shove, slow connections included
const STILL = new THREE.Vector3(), state = () => { const M = R.M, g = M.fl.map(f => [f.tm, f.on ? 1 : 0, Math.round(f.h * 100)]), c = M.sc.map(Math.floor), k = JSON.stringify([g, c]); if (!g.length || k === M.sent) return {}; M.sent = k; return {g, c}; };   // the flags, when something about them changed
const SHOT = 20;   // shots are sent in whole numbers, 5 centimetres each. Positions go by the centimetre
const where = f => [Math.round(f.pos.x * 100), Math.round(f.pos.y * 100), Math.round(f.pos.z * 100), Math.round(facing(f) * 100), (f.shieldT > 0 || (f.net && f.net.sh) ? 1 : 0) + (f.rl > 0 || (f.net && f.net.rl) ? 2 : 0) + (aiming(f) ? 4 : 0) + flagsOf(f)];
const put = (s, p) => { const n = s.f && s.f.net, e = A.half - .4; if (n && !s.dead && Array.isArray(p)){ n.pos.set(num(p[0] / 100, -e, e), num(p[1] / 100, 0, 12), num(p[2] / 100, -e, e)); n.yaw = num(p[3] / 100, -1e4, 1e4); n.sh = p[4] & 1; n.rl = p[4] & 2; n.sc = p[4] & 4; takeFlags(n, p[4]); if (R.host) steady(s.f, !!powers(s)); } };
const seenShot = (m, i) => i >= 100 ? sawShot(m, i) : forSeat(i, () => { if (!A || !A.dark) sawShot(m, i); });
function sawShot(m, i){   // somebody else fired: the sound, the flash and the trails. m: [seat, piece, where from, where to, ...]
  const s = i >= 100 ? {f:foeOf(i - 100)} : R.seats[i]; if (!A || !duel || !duel.mode || !s || !s.f || s.dead || !Array.isArray(m)) return; const v = k => V3(...[0, 1, 2].map(j => num(m[k + j] / SHOT, -75, 75))), a = v(2); if (m[1] === 'C') return ball(a, v(5), null); if (m[1] === 'T'){ const d = v(5); if (!s.f.st.reach && d.length() < 60) fly(s.f, a, d, false); return; } if (!STATS[m[1]]) return;
  sfx.shot(s.f.st.snd || m[1], false, ear(s.f.pos)); s.f.tauntT = 0; { const l = []; for (let k = 5; k + 2 < Math.min(m.length, 29); k += 3) l.push(v(k)); if (!s.f.sort) camShot(s.f, a, l); if (R.host && R.M.K.hide) judge(i, l.map(q => [q.x, q.y, q.z])); if (s.dead || !s.f) return; } if (s.f.st.reach) return void (s.f.lunge = .25); if (s.f.mf){ s.f.mf.visible = true; s.f.mf.rotation.z = Math.random() * 6; s.f.mfT = .06; } for (let k = 5; k + 2 < Math.min(m.length, 29); k += 3) tracer(a, v(k), s.f.st.col || 0xff8a7a, shotsOf(s.f)); enough(s.f);
}
function seenAct(s, k){ if (!s || !s.f || s.dead || duel.over || replaying()) return; forSeat(R.seats.indexOf(s), () => { if (!k) sfx.shove(ear(s.f.pos)); act(s.f, k); }); }
function wallUp(m){ if (A && duel && duel.mode) forSeat(num(m.i, 0, MAX - 1) | 0, () => putWall(m)); }
function putWall(m){ A.addBox(num(m.x, -A.half, A.half), num(m.z, -A.half, A.half), num(m.hx, .1, 1.6), num(m.hz, .1, 1.6), 2.2, 0x5a6270).exp = T + 6; }
function fromGuest(i, s, m){   // host: a message from seat i
  switch (m.t){
    case 'pg': case 'po': pinged(s, m); break;
    case 'who': if (!s.fresh) break; if (!newcomer(s, m)) return dropSeat(i); if (s.ent) R.kept.delete(s.ent.key); R.msg = s.name + ' is in.'; if (R.on && duel && !duel.over) lateTo(i); else { lobby(); draw(); } break;
    case 'seat': if (m.w) standUp(i); break;
    case 'perk': if (R.on && R.M && R.M.K.coop) coopPerk(i, m.id); break;
    case 'pk': coded(s, m, i); if (isPiece(m.p)){ pickFor(s, m.p); s.g = gunNo(m.p, m.g); } if (m.w) shown(m, s); if (!R.on){ lobby(); draw(); } break;
    case 'lk': coded(s, m, i); case 'gpi': shown(m, s); break;
    case 'insp': if (R.on && A && R.M && s.in && s.f && !s.dead && T - (s.insp ?? -9) > 2){ s.insp = T; shownOff(s.f); all({t:'insp', i}, s); } break;
    case 'spi': case 'spr': if (R.on && A && R.M && s.in && !s.fresh) sprayHost(i, s, m); break;
    case 'fx': s.fx = finisherOk(m.x); break;
    case 'kh': gotKey(s, m.h); break;
    case 'aim': if (!duel || duel.over) break; aimed(s, m); break;
    case 'call': if (live() && R.M.K.cup) cupCalled({seat:i, o:s}, m); break;
    case 'hid': s.hid = !!m.h; break;
    case 'vote': if (Number.isInteger(m.n)) voted(i, m.n); break;
    case 'job': if (Object.hasOwn(JOBS, m.j)) s.job = m.j | 0; break;
    case 'scr': if (R.on && A && R.M && s.in) scream(i); break;
    case 'stomp': if (R.on && A && R.M && s.in && R.M.K.giant) stomp(i); break;
    case 'pr': if (R.on && A && R.M && s.in && R.M.K.hide && T - (s.chg ?? -9) > .25){ s.chg = T; disguise(i, m.k); } break;
    case 'tm': if (!s.fresh) swap(i); break;
    case 'in': if (R.on && !s.in && !s.fresh){ s.in = true; s.ent = null; { const w = KIND().hide ? HIDE : WAKE; s.wait = KIND().turns && s.tm ? Math.max(.5, R.M && R.M.secs - R.M.left < w ? w - (R.M.secs - R.M.left) : 0) : 0; } } break;
    case 'st': if (!R.on || !A) break; put(s, m.p); if (R.M && !s.dead && Array.isArray(m.x)) for (const q of m.x.slice(0, 6)) if (Array.isArray(q)){ q[0] = i; if (R.M.out.length < 24) R.M.out.push(q.slice(0, 29)); seenShot(q, i); } break;
    case 'hit': { if (R.M && R.M.K.coop){ if (s.in && s.f && duel && !duel.over){ const d = hits(s.f, m, !!powers(s)); if (d) coopHit(i, {...m, d}); } break; } const j = m.i | 0; if (R.on && duel && s.in && (!s.dead || (m.w === 2 && !!s.f)) && j >= 0 && j < MAX){ const d = hits(s.f, m, !!powers(s)); if (d && !(m.w === 3 && !close(s, R.seats[j]))) wound(i, j, d, !!m.h, m.w === 1 ? 'cannon' : m.w === 2 ? 'toss' : m.w === 3 ? 'shove' : undefined); } break; }
    case 'mod': if (R.on && A && R.M && !s.fresh) asked(i, s, m); break;
    case 'chat': hostGot(i, m); break;
    case 'say': { const now = Date.now(); if (!R.on || !A || !R.M || s.fresh || now - (s.said || 0) < GAP * .8) break; s.said = now; relay(i, m); break; }
    case 'act': { const k = m.k | 0, now = Date.now(); if (!R.on || !A || !R.M || !s.in || !s.f || s.dead || k < 0 || k > 3 || now - (s.acted || 0) < (k ? 2500 : 600)) break; s.acted = now; all({t:'act', i, k}, s); seenAct(s, k); break; }
    case 'hand': if (R.on && A && R.M && s.in) slam(i, m); break;
    case 'gun': if (R.on && A && R.M && s.in && s.f && !s.dead && swapTo(s.f, m.g, true)) all({t:'gun', i, g:s.f.g}, s); break;
    case 'wall': if (R.on && !s.dead){ all({t:'wall', i, x:m.x, z:m.z, hx:m.hx, hz:m.hz}, s); wallUp({...m, i}); } break;
    case 'bye': dropSeat(i); break;
    case 'gone': dropSeat(i, 'gone'); break;
  }
}
function coded(s, m, i){ if (typeof m.rb !== 'string') return; const c = codeOk(m.rb); claim(s.name, c); if (s.rb === c) return; s.rb = c; if (R.on) all({t:'rb', i, r:c}, s); }   // host: seat i has a rank badge, see badge.js
const person = x => x && isPiece(x.p) ? (x.b || claim(x.n, x.rb), seatOf({rb:codeOk(x.rb), name:String(x.n || '').slice(0, 24), t:x.p, tm:x.m === 1 ? 1 : 0, bot:!!x.b, k:+x.k || 0, d:+x.d || 0, q:+x.q || 0})) : null, people = a => nobody().map((n, i) => person(Array.isArray(a) && a[i])), score = a => [0, 1].map(i => num(Array.isArray(a) && a[i], 0, 999));
const crowdOf = l => (Array.isArray(l) ? l : []).slice(0, CROWD).map(x => String(x).slice(0, 24));
function fromHost(m){
  const live = A && duel && duel.mode === ffa;
  switch (m.t){
    case 'pg': case 'po': pinged(R, m); break;
    case 'pi': R.pings = Array.isArray(m.l) ? m.l.slice(0, MAX).map(v => v === null ? null : num(v, -1, 9999)) : []; paintBars(); break;
    case 'wa': R.crowd = crowdOf(m.l); if (m.x && live) feed(String(m.x).slice(0, 90)); else draw(); break;
    case 'lob': R.on = !!m.on; R.crowd = crowdOf(m.wa); if (m.me < 0) R.want = !!m.w; if (live && !duel.over) break; R.o = cleanOpts(m.o || {}); if (!live){ R.me = num(m.me, -1, MAX - 1); R.seats = people(m.seats); draw(); } break;
    case 'fgo': R.on = true; R.o = cleanOpts(m.o || {}); R.me = num(m.me, -1, MAX - 1); R.want = !!m.w; R.seats = people(m.seats); if (R.me >= 0 && !R.seats[R.me]) break; arena({seed:+m.seed || 0, theme:mapOk(m.theme) ? m.theme : 'station', goal:num(m.goal, 0, 999), w:m.w, sc:score(m.sc), left:num(m.l, 0, 9999), ot:!!m.ot, as:+m.as || 0}); R.g = {t:'fgo', seed:+m.seed || 0, theme:A.theme, goal:R.M.goal, w:m.w, as:+m.as || 0};
      if (R.me < 0){ showOv('You are watching', KIND().name + '. Click for the next player, move the mouse to look around, press Space to fly.', 'Watch', () => { hideOv(); lockPointer(); }); break; }
      const mine = R.seats[R.me]; showOv(m.b ? 'You are back' : 'The match is on', m.b ? (KIND().hide ? mine.tm ? 'You are one of the hunters.' : 'You are still hidden, as far as anybody knows.' : KIND().zom ? mine.tm ? 'You are one of the zombies.' : 'You are still standing, but not for long if you wait here.' : (mine.k ? 'You still have your ' + mine.k + (mine.k === 1 ? ' kill' : ' kills') + '.' : 'You had no kills yet, so nothing was lost.') + ' Press Fight to go on.') : KIND().promo ? KIND().text + ' You only appear in the arena once you press Fight.' : KIND().hide ? KIND().text + (mine.tm ? ' You are a hunter.' : ' You are hiding, and you have ' + HIDE + ' seconds for it. Whoever isn\u2019t in by then hunts.') : KIND().zom || KIND().coop ? KIND().text + (KIND().zom ? ' Don\u2019t take too long: whoever isn\u2019t in after ' + SLEEP + ' seconds is a zombie.' : '') : KIND().text + ' First to ' + R.M.goal + '.' + (KIND().teams ? ' You are ' + TEAMS[R.seats[R.me].tm].name.toLowerCase() + '.' : '') + (KIND().zom ? '' : KIND().cup ? ' You have ' + 20 + ' seconds to press Fight, then your opponent goes through.' : ' You only appear in the arena once you press Fight.'), 'Fight', () => { hideOv(); lockPointer(); if (R) R.c.send({t:'in'}); }); break;
    case 's': if (live && Array.isArray(m.f)){ R.M.left = num(m.l, 0, 9999); if (R.M.K.coop) coopSync(m); m.f.slice(0, MAX).forEach((f, i) => { const s = R.seats[i]; if (!Array.isArray(f) || !s || !s.f || s.dead) return; s.f.hp = num(f[5], -99, 9999); if (i !== R.me) put(s, f); }); if (Array.isArray(m.x)) for (const q of m.x.slice(0, 24)) if (Array.isArray(q) && q[0] !== R.me) seenShot(q, q[0]); if (Array.isArray(m.g)){ m.g.forEach((g, i) => { const f = R.M.fl[i]; if (!f || !Array.isArray(g)) return; const on = !!g[1]; if (f.on && !on) turned(f, false); f.tm = num(g[0], -1, 1); f.h = num(g[2], 0, 100) / 100; if (!f.on && on && f.tm >= 0) turned(f, true); }); R.M.sc = score(m.c); points(); } } break;
    case 'spawn': if (live && isPiece(m.p) && R.seats[m.i]) R.seats[m.i].tm = m.m === 1 ? 1 : 0, risen({i:m.i, x:num(m.x, 1 - A.half, A.half - 1), z:num(m.z, 1 - A.half, A.half - 1), yaw:num(m.yaw, -1e4, 1e4), p:m.p, g:gunNo(m.p, m.g), j:m.j, v:m.v}); break;
    case 'up': if (live && isPiece(m.p) && R.seats[m.i]) changed({...m, g:gunNo(m.p, m.g)}); break;
    case 'queen': if (live && R.M.K.giant && R.seats[m.i]) newQueen(m); break;
    case 'stomp': if (live && R.seats[m.i] && R.seats[m.i].f && !R.seats[m.i].dead) stomped(R.seats[m.i].f); break;
    case 'pr': if (live && R.M.K.hide) dressed(m); break;
    case 'fine': if (live && !ME().dead) fined(num(m.d, 0, 99)); break;
    case 'self': if (live && R.seats[m.i]) gaveUp(m); break;
    case 'cgh': if (live && R.M.K.hide) coughed(m.i); break;
    case 'kill': if (live) killed(m); break;
    case 'cup': if (live && R.M.K.cup && !duel.over) cupGot(m); break;
    case 'ow': if (live) R.M.hurtAt = T; if (live && !ME().dead) ouch(m.e ? foeOf(m.e) : R.seats[m.by] && R.seats[m.by].f, num(m.d, 0, 200)); if (live && !ME().dead && m.w === 1) shoved(player, m.e ? foeOf(m.e) : R.seats[m.by] && R.seats[m.by].f); break;
    case 'turn': if (live && !duel.over && m.i >= 0 && m.i < MAX) madeZombie(m); break;
    case 'en': case 'ex': case 'cw': case 'cb': case 'cf': case 'cs': case 'cg': case 'down': if (live && R.M.K.coop) coopHeard(m); break;
    case 'cn': if (live && R.M.K.coop) coopNow(m); break;
    case 'odd': case 'spell': if (live) told(m); break;
    case 'chat': guestGot(m); break;
    case 'mates': guestMates(m); break;
    case 'hand': if (live && !duel.over && m.i >= 0 && m.i < MAX){ const e = A.half - .4; handCame({i:m.i, x:num(m.x, -e, e), z:num(m.z, -e, e)}); } break;
    case 'gun': { const s = live && m.i !== R.me && R.seats[m.i]; if (s && s.f) swapTo(s.f, m.g, true); break; }
    case 'spi': case 'spr': if (live) sprayGuest(m); break;
    case 'lk': case 'gpi': case 'insp': { const s = live && Number.isInteger(m.i) && m.i !== R.me && R.seats[m.i]; if (!s || s.bot) break; if (m.t === 'lk'){ s.rig = gotLook(s.rig, m.w); wear(s); } else if (m.t === 'gpi') gotPic(s.rig, m.k, m.b); else if (s.f && !s.dead) shownOff(s.f); break; }
    case 'act': if (live && m.i !== R.me) seenAct(R.seats[m.i], num(m.k, 0, 3) | 0); break;
    case 'said': if (live && !duel.over && m.i >= 0 && m.i < MAX) heard(m); break;
    case 'rb': { const s = m.i >= 0 && m.i < MAX && R.seats[m.i]; if (s && !s.bot){ s.rb = codeOk(m.r); claim(s.name, s.rb); } break; }
    case 'wall': if (live) wallUp(m); break;
    case 'nm': { if (!live || !(m.i >= 0 && m.i < MAX) || m.i === R.me) break; const s = R.seats[m.i]; if (s) clearBody(s); dropSprays(m.i); R.seats[m.i] = person(m.f); if (m.x) feed(String(m.x).slice(0, 90)); rows(); break; }
    case 'fend': if (!live || duel.over) break; if (Array.isArray(m.q)) R.seats.forEach((s, i) => { if (s) s.q = num(m.q[i], 0, 999); }); if (Array.isArray(m.c)) R.M.sc = score(m.c); if (R.M.K.coop) coopSync({o:m.o}); if (Array.isArray(m.z)) R.seats.forEach((s, i) => { if (s) s.z = unpack(m.z[i]); }); if (Array.isArray(m.k)) R.seats.forEach((s, i) => { if (s && Array.isArray(m.k[i])) [s.k, s.d] = [num(m.k[i][0], 0, 9999), num(m.k[i][1], 0, 9999)]; }); { const l = (Array.isArray(m.v) ? m.v : []).filter(mapOk).slice(0, 3); R.vote = l.length > 1 ? voteFor(l) : null; } ended(m.f); break;
    case 'bye': lostHost(m.r ? 1 : true); break;
    case 'hr': gotHeirs(m); break;
    case 'z': if (live) R.seats.forEach((s, i) => { if (!s) return; if (Array.isArray(m.z)) s.z = unpack(m.z[i]); if (Array.isArray(m.q) && Array.isArray(m.q[i])) [s.q, s.k, s.d] = m.q[i].map(v => num(v, 0, 9999)); }); R.ready = Array.isArray(m.n) ? m.n : []; if (live && R.M.K.coop) goneIs(m.gn); break;
    case 'ot': if (live && !R.M.ot) overtime(); break;
    case 'ho': if (live) goOn(); break;
    case 'vt': if (R.vote && Array.isArray(m.l)){ R.vote.by = {}; for (const x of m.l.slice(0, MAX)) if (Array.isArray(x) && R.seats[x[0]] && R.vote.maps[x[1]]) R.vote.by[x[0]] = x[1]; paintVote(); } break;
    case 'scr': if (live && R.M.K.zom && m.i >= 0 && m.i < MAX) screamed(m); break;
  }
}
