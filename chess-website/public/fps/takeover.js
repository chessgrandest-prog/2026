import { $, T, NETV, NO_MOUSE, myName, cleanName, lsRead, lsWrite, showOv, hideOv, joinRoom, openModes } from './game.js';
import { room, ME, live, all, listen, enter, sit, place, dropSeat, clearBody, lobby, draw, rows, feed, say, takeOver, moved, ffaJoined, hostGone, leaveQuiet, state0 } from './ffa.js';
import { coopCatchUp, onlyPerks } from './coop.js'; import { note } from './record.js'; import { pack, unpack } from './results.js';
/* Blunderground, group matches: what happens when a line breaks. Two halves that use the same means.

   THE HOST GOES (idea 54)   The host tells everybody who would take over, in which order, and how to reach them (hr). When the host is gone, everybody
     first tries the old address once more, and then the first of that list, then the second. The first one who finds their own name there becomes the
     host: they already know every score, every health and every place. The fight stands still (M.hold) until the others are back, eight seconds at most.
     The room keeps its code: the new host opens the old address as a second door as soon as it is free.
   COMING BACK (idea 83)   A player who drops out or reloads gets their seat, their team and their own score back. Meanwhile a bot sits there.

   WHY NOBODY CAN USE THIS TO CHEAT
     Everybody thinks up a secret and tells the host only its hash (kh). Whoever comes back shows the secret itself, so nobody can come back as
     somebody else, not even with the list of hashes in hand. After use it is replaced by a new one.
     Nobody can bring a score along. What you get back is what the host remembers about you.
     After a change of hosts everybody compares the new host's scores with the ones they had. If they don't fit, the match pays no XP on their side,
     and without the losing side it pays nobody. The number of the match stays the same, so a haunted match stays haunted (admin.js, mods.js).

   Messages: kh, gone (guest to host), hr, z (host to guests, see ffa.js), and on a new line: mvd: here is how things stand, at: ask that one instead,
     wait: I am still looking myself, busy: that seat is taken, nope: never heard of you. The same circle as the other files: nothing at the top level may use game.js. */
const NOTE = 'chessfile.fpsback', LEFT = 'chessfile.fpsleft', LONG = 90000, SEEK = 32000;   // LONG: how long after a reload it still tries
export const SILENT = 9000, HOLD = 8, SEAT = 20000;   // SILENT: ms without a word until somebody is gone. HOLD: seconds everybody waits for the others. SEAT: ms a seat stays free when there are no bots
const HASH = /^[0-9a-f]{64}$/, SECRET = /^[0-9a-f]{32}$/, hexed = b => [...b].map(v => v.toString(16).padStart(2, '0')).join(''), nap = ms => new Promise(f => setTimeout(f, ms));
const seal = async x => { try { return hexed(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('blunderground ' + x)))); } catch (e){ return ''; } };
const addr = code => 'fpschess-' + code, shut = (c, ms = 900) => setTimeout(() => { try { c.close(); } catch (e){} }, ms), tell = (c, m) => { try { c.send(m); } catch (e){} };
const DEAD = {open:false, peer:'', send(){}, close(){}};   // the line while there is none

/* ---------- the note in this tab, for after a reload ---------- */
const ss = { get(){ try { return JSON.parse(sessionStorage.getItem(NOTE)); } catch (e){ return null; } }, set(o){ try { o ? sessionStorage.setItem(NOTE, JSON.stringify(o)) : sessionStorage.removeItem(NOTE); } catch (e){} } };
export function remember(gone){ const r = room(); if (!r || !r.code || !r.sec || (r.host && !r.seats.some(s => s && s.c && !s.fresh))) return ss.set(null); const l = r.host ? list(r).map(x => x[1]) : (r.heirs ? r.heirs.l.map(x => x[1]) : []).filter(id => id !== r.peer.id); ss.set({code:r.code, sec:r.sec, l, at:Date.now(), w:r.me < 0 ? 1 : 0, gone:gone ? 1 : 0}); }
export const forget = () => ss.set(null);
export async function secret(r){   // a new one, and the host gets its hash
  const s = r.sec = hexed(crypto.getRandomValues(new Uint8Array(16))), h = await seal(s); if (room() !== r || r.sec !== s) return; r.key = h; if (r.host) heirs(); else tell(r.c, {t:'kh', h}); remember();
}

/* ---------- the host: who is next, and whom do we remember ---------- */
export function gotKey(p, h){ const r = room(); if (typeof h !== 'string' || !HASH.test(h) || [...r.seats, ...r.watch].some(q => q && q !== p && q.key === h)) return; p.key = h; r.hrWas = ''; heirs(); }
const list = r => r.seats.map((s, i) => [i, s && s.c && !s.fresh && s.key ? s.c.peer : '', s && s.key, s ? (s.hid ? 1e6 : 0) + Math.floor((s.ms ?? 400) / 80) : 0]).filter(x => x[1]).sort((a, b) => a[3] - b[3] || a[0] - b[0]).map(x => x.slice(0, 3));
export function heirs(){   // tell everybody, when something about it changed
  const r = room(); if (!r || !r.host || !r.peer) return; const k = [...(r.kept || new Map())].slice(-12).map(([h, e]) => [h, e.seat, e.k, e.d, e.q, e.tm, pack(e.z), e.name, e.seed, e.bot, ...(e.perks ? [e.perks, e.gone || 0, e.took | 0] : [])]), m = {t:'hr', hs:r.me, hk:r.key || '', l:list(r), k}, was = JSON.stringify(m); if (was === r.hrWas) return; r.hrWas = was; all(m); remember();
}
export function heard(m){   // a guest gets the list
  const r = room(), l = (Array.isArray(m.l) ? m.l : []).filter(x => Array.isArray(x) && Number.isInteger(x[0]) && x[0] >= 0 && x[0] < 8 && typeof x[1] === 'string' && x[1].length < 80 && HASH.test(x[2])).slice(0, 8);
  const k = (Array.isArray(m.k) ? m.k : []).filter(x => Array.isArray(x) && HASH.test(x[0])).slice(0, 12); r.hs = Number.isInteger(m.hs) ? m.hs : r.hs; r.heirs = {l, k, hk:HASH.test(m.hk) ? m.hk : ''}; remember();
}
export const remembered = r => new Map((r.heirs ? r.heirs.k : []).map(([h, seat, k, d, q, tm, z, name, seed, bot, perks, gone, took]) => [h, {key:h, seat:seat | 0, k:+k || 0, d:+d || 0, q:+q || 0, tm:tm === 1 ? 1 : 0, z:unpack(z), name:String(name || '').slice(0, 24), seed, bot:String(bot || ''), at:Date.now(), ...(perks && {perks:onlyPerks(perks), gone:onlyPerks(gone), took:took | 0})}]));
export function keepFor(i, s){   // host: seat i just lost its player. What they get back
  const r = room(); if (!s.key || s.fresh) return null; const e = {key:s.key, seat:i, k:s.k, d:s.d, q:s.q, tm:s.tm, z:s.z, name:s.name, seed:r.on && r.M ? r.M.seed : 0, bot:'', at:Date.now(), used:s.grace ? 1 : 0, ...(s.perks && r.M && r.M.K.coop && {perks:s.perks, gone:s.gone, took:s.took})}; (r.kept = r.kept || new Map()).set(s.key, e); while (r.kept.size > 12) r.kept.delete(r.kept.keys().next().value); return e;
}

/* ---------- the host: somebody is back ---------- */
const pawns = c => { const r = room(); if (live() && r.M.K.coop) coopCatchUp(m => tell(c, m), true); };   // with friends in Survival: all the enemies again, after a change of hosts
export async function returned(c){
  const r = room(), md = c.metadata || {}, h = SECRET.test(md.back) ? await seal(md.back) : ''; if (room() !== r || !r.host) return shut(c, 0); const on = live(), have = Number.isFinite(md.have);
  if ((+md.v || 0) !== NETV || !h){ tell(c, {t:'nope'}); return shut(c); }
  if (md.watch){ if (!have) return enter(c, md); if (r.watch.length >= 4){ tell(c, {t:'nope'}); return shut(c); } let n = cleanName(md.u) || 'Guest ' + (9 + r.watch.length); while ([...r.seats, ...r.watch].some(x => x && x.name === n)) n += ' ' + (2 + Math.floor(Math.random() * 90)); const w = {name:n, c, fresh:false, want:!!md.want, t:'q', g:0, rx:Date.now()}; r.watch.push(w); listen(c); tell(c, {t:'mvd', me:-1, ...state0()}); pawns(c); r.crowd = r.watch.filter(q => !q.fresh).map(q => q.name); all({t:'wa', l:r.crowd}); return heirs(); }
  const i = r.seats.findIndex(s => s && s.key === h), s = r.seats[i];
  if (s && have && (!on || md.have === r.M.seed) && (!s.away || !on || s.f || s.dead)){   // the line broke, the page didn't
    const old = s.c; s.c = c; s.away = 0; s.rx = Date.now(); s.mates = null; s.fresh = false; if (s.f) s.f.way = null; if (old && old !== c) try { old.close(); } catch (e){} listen(c);
    if (on && md.dead && !s.dead){ clearBody(s); s.dead = true; s.wait = r.M.K.wait || 1; } tell(c, {t:'mvd', me:i, ...state0()}); pawns(c); if (on && s.held){ s.held = false; s.in = true; } if (!on) lobby(); draw(); rows(); return heirs();
  }
  if (s && s.c && s.c.open && Date.now() - s.rx < 4000 && !have){ tell(c, {t:'busy'}); return shut(c); }   // the same tab twice, or the old line isn't dead yet
  let e = r.kept && r.kept.get(h); if (s){ e = {...keepFor(i, s), at:Date.now()}; if (s.c){ dropSeat(i, 'gone'); e = r.kept.get(h) || e; } } if (!e){ tell(c, {t:'nope'}); return shut(c); }
  e.key = h; r.kept.set(h, e); const same = on && e.seed === r.M.seed, twice = r.seats.findIndex(q => q && q.fresh && q.ent && q.ent.key === h), b = r.seats[e.seat]; if (twice >= 0){ const c0 = r.seats[twice].c; r.seats[twice].c = null; try { c0.close(); } catch (x){} }   // the first try got stuck halfway
  const j = twice >= 0 ? twice : (b ? (b.bot && b.name === e.bot) || b === s : same && !e.bot) ? e.seat : place(); if (j < 0) return enter(c, {}); const was = r.seats[j], q = sit(j, {name:'Joining\u2026', c, fresh:true}, true);
  if (same){ Object.assign(q, {k:e.k, d:e.d, q:e.q, z:e.z, back:e.name, ...(e.perks && {perks:e.perks, gone:e.gone, took:e.took})}); if (!was) q.tm = r.M.K.turns ? 1 : r.M.K.giant ? 0 : e.tm; else q.tm = r.M.K.giant ? 0 : was.tm; if (r.M.K.turns && !q.tm){ if (e.used) q.tm = 1; else q.grace = T + 15; } } q.ent = e; listen(c); tell(c, {t:'go', gid:'', u:myName(), v:NETV, duel:1, ffa:1});
}

/* ---------- a guest: the line to the host ---------- */
export function link(r, c, got){ r.c = c; r.rx = Date.now(); const lost = () => { if (room() === r && r.c === c) lostHost(); }; c.on('data', m => { if (room() === r && r.c === c && m && typeof m === 'object'){ r.rx = Date.now(); got(m); } }); c.on('close', lost); c.on('error', lost); }
export function open(r){   // called when a guest gets in: a secret, and an ear for the others
  secret(r); r.peer.on('connection', c => { if (!c.metadata || !c.metadata.back) return; const go = () => asked(r, c); if (c.open) go(); else c.on('open', go); }); r.peer.on('disconnected', () => { if (room() === r) try { r.peer.reconnect(); } catch (e){} }); r.peer.on('error', e => { if (r.no && /unavailable/.test(e.type)) r.no(String(e.message || '')); });
}
function asked(r, c){   // another guest thinks we are the host, or should be
  if (room() !== r) return shut(c, 0); if (r.host) return void returned(c); if (r.seek){ (r.wait = r.wait || []).push(c); return tell(c, {t:'wait'}); } tell(c, {t:'at', id:r.c.peer}); shut(c);
}
export function lostHost(bye){   // bye: they said so
  const r = room(); if (!r || r.host || r.seek) return; const playing = live(), l = r.heirs && r.heirs.l; if (!l || !l.length || r.peer.destroyed || (r.me >= 0 && !r.key)) return hostGone();
  const old = r.c, k = r.seek = {bye:!!bye, at:Date.now(), host:old.peer}; r.c = DEAD; r.ms = null; shut(old, 0); const mine = l[0][1] === r.peer.id, who = mine ? 'You take' : (r.seats[l[0][0]] ? r.seats[l[0][0]].name : 'Somebody') + ' takes'; r.msg = (bye ? r.hostName + ' left. ' : 'Lost ' + r.hostName + '. ') + who + ' over in a moment.';
  if (playing){ r.M.hold = 99; feed(bye ? r.hostName + ' left the match' : 'Lost the connection to ' + r.hostName); say(bye ? r.hostName + ' left' : 'Lost ' + r.hostName, who + ' over. Hold on.', 6); } else draw(); seek(r, k);
}
const meta = r => ({back:r.sec, v:NETV, u:myName(), have:r.M ? r.M.seed : 0, dead:ME().dead ? 1 : 0, watch:r.me < 0 ? 1 : 0, want:r.want ? 1 : 0});
function dial(peer, id, md, ms, r){   // one call. What comes of it: {m, c}, or null
  return new Promise(done => {
    let c = null, end = setTimeout(() => out(null), ms); const out = v => { if (!done) return; clearTimeout(end); const f = done; done = null; if (r) r.no = null; if (!v && c) try { c.close(); } catch (e){} f(v); }; if (r) r.no = t => { if (t.includes(id)) out(null); };
    try { if (peer.disconnected && !peer.destroyed) peer.reconnect(); c = peer.connect(id, {reliable:true, metadata:md}); } catch (e){ return out(null); } if (!c) return out(null);
    c.on('data', m => { if (!done || !m) return; if (m.t === 'wait'){ clearTimeout(end); end = setTimeout(() => out(null), 9000); } else if (['mvd', 'go', 'at', 'nope', 'busy'].includes(m.t)){ out({m, c}); if (m.t !== 'mvd' && m.t !== 'go') shut(c, 0); } }); c.on('close', () => out(null)); c.on('error', () => out(null));
  });
}
async function seek(r, k){
  const on = () => room() === r && r.seek === k, l = r.heirs.l, me = r.peer.id; let tries = 0;
  const got = v => {   // true: settled
    if (!on()){ if (v) shut(v.c, 0); return true; } if (!v) return false; if (v.m.t === 'nope') return hostGone(), true; if (v.m.t === 'mvd'){ settle(r, v.c); moved(v.m); secret(r); return true; }
    if (v.m.t === 'go'){ const p = r.peer, code = r.code; r.wait && r.wait.forEach(c => tell(c, {t:'at', id:v.c.peer})); leaveQuiet(); tell(v.c, {t:'who', u:myName(), v:NETV}); ffaJoined(v.c, p, code, cleanName(v.m.u), +v.m.v || 0, true); return true; } return false;
  };
  while (on() && Date.now() - k.at < SEEK){
    if (!k.bye || tries > 1){ if (got(await dial(r.peer, tries ? addr(r.code) : k.host, meta(r), 3000, r))) return; }
    for (const [, id] of l){
      if (!on()) return; if (id === me) return promote(r, k);   // a refusal that comes fast is often only a hiccup, and two hosts are worse than a second's wait
      const t = Date.now(); let v = await dial(r.peer, id, meta(r), 4500, r); if (!v && Date.now() - t < 2500){ await nap(900); if (on()) v = await dial(r.peer, id, meta(r), 4500, r); } for (let n = 0; on() && v && v.m.t === 'at' && n < 5; n++){ const to = typeof v.m.id === 'string' ? v.m.id : ''; await nap(700); v = await dial(r.peer, to && to !== k.host ? to : id, meta(r), 4000, r); } if (got(v)) return;
    } tries++; await nap(500);
  } if (on()) hostGone('Connection lost');
}
function settle(r, c){ r.seek = null; link(r, c, r.got); for (const w of r.wait || []){ tell(w, {t:'at', id:c.peer}); shut(w); } r.wait = null; }
function promote(r, k){   // it is us
  const l = r.wait || []; r.seek = r.wait = null; r.c = null; r.host = true; r.kept = remembered(r); const old = r.hs; r.hs = r.me; takeOver(old, r.heirs, k.bye); door(r); secret(r); for (const c of l) returned(c);
}
function door(r, n = 0){   // the old address, for friends with the code. Whoever had it may still hold it for a minute
  if (room() !== r || !r.host || n > 30) return; const p = new Peer(addr(r.code)); let ok = false; p.on('open', () => { if (room() !== r) return p.destroy(); ok = true; r.door = p; }); p.on('disconnected', () => { if (room() === r && ok) try { p.reconnect(); } catch (e){} });
  p.on('error', () => { if (ok) return; try { p.destroy(); } catch (e){} setTimeout(() => door(r, n + 1), 4000); }); p.on('connection', c => { const go = () => room() === r ? enter(c, c.metadata || {}) : c.close(); if (c.open) go(); else c.on('open', go); });
}

/* ---------- after a reload ---------- */
export function comeBack(q){   // q: the code in the address, if there is one. True: we are on it
  const o = ss.get(); if (!o || typeof o.code !== 'string' || !SECRET.test(o.sec) || Date.now() - o.at > LONG || NO_MOUSE || (q && q.toUpperCase() !== o.code)){ forget(); return false; }
  let on = true; const stop = () => { on = false; forget(); flush(); try { p.destroy(); } catch (e){} }, p = new Peer(), give = () => { if (!on) return; stop(); if (q) return joinRoom(q); showOv('Too late', 'That match went on without you, or everybody left.', 'Main screen', hideOv); };
  showOv('Coming back\u2026', 'Your seat and your score are being kept for you.', 'Never mind', () => { stop(); hideOv(); openModes(); }); $('ovS').hidden = true;
  p.on('open', async () => {
    await new Promise(f => requestAnimationFrame(() => setTimeout(f, 60)));   // the page has just been built, and that can take a slow computer seconds
    const l = [addr(o.code), ...(Array.isArray(o.l) ? o.l : []).filter(x => typeof x === 'string').slice(0, 7)], end = Date.now() + 26000, r = {no:null}; p.on('error', e => { if (r.no && /unavailable/.test(e.type)) r.no(String(e.message || '')); }); let busy = 0, nope = 0;
    while (on && Date.now() < end) for (const id of l){
      if (!on) return; let v = await dial(p, id, {back:o.sec, v:NETV, u:myName(), watch:o.w}, 6000, r); if (v && v.m.t === 'at' && typeof v.m.id === 'string'){ await nap(500); v = await dial(p, v.m.id, {back:o.sec, v:NETV, u:myName(), watch:o.w}, 3500, r); } if (!on) return; if (!v) continue;
      if (v.m.t === 'go'){ on = false; hideOv(); if (v.m.full) return showOv('That room is full', 'And so is the crowd around it.', 'Main screen', hideOv); tell(v.c, {t:'who', u:myName(), v:NETV}); return ffaJoined(v.c, p, o.code, cleanName(v.m.u), +v.m.v || 0, true); }
      if (v.m.t === 'busy'){ if (++busy > 5) return give(); } else if (v.m.t === 'nope' && ++nope > 1) return give(); await nap(1200);
    } give();
  }); p.on('disconnected', () => { if (on) try { p.reconnect(); } catch (e){} }); return true;
}

/* ---------- your record of a match you were torn out of: kept until you are back in it, or until it is clear that you won't be ---------- */
export const setAside = o => lsWrite(LEFT, {...o, u:myName(), at:Date.now()});
export function takeBack(seed){ const o = lsRead(LEFT, null); if (!o || o.seed !== seed || o.u !== myName()) return flush(), null; lsWrite(LEFT, null); return o; }
export function flush(){ const o = lsRead(LEFT, null); if (!o || typeof o !== 'object') return; lsWrite(LEFT, null); if (Array.isArray(o.a) && o.u === myName()) note(...o.a); }
