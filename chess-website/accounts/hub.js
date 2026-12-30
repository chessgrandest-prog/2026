// Live hub: one Durable Object that every signed-in browser keeps a WebSocket to.
// It handles online status, instant "poke" notifications and live game relaying for spectators.
// Friend relationships always come from the D1 database, so only friends see each other.
import { DurableObject } from 'cloudflare:workers';
import { beat, saveBeat, cleanPlies, SAVE_MS, PROVEN } from './games.js';
import { fourBeat } from './fourplayer.js';
import { Party } from './party-hub.js';   // Bughouse and Puzzle Royale
import { Ranked } from './ranked.js';   // ranked Blunderground duels

const MAX_MSG = 24000;
const UCI = /^([a-h][1-8][a-h][1-8][qrbnk]?|[PNBRQ]@[a-h][1-8])$/;   // with the drops of Crazyhouse
const STATUSES = new Set(['online', 'playing', 'puzzles', 'battle', 'analysis', 'watching']);
const REACTIONS = 5, THROWS = 20, THROW_MS = 700, LATE_THROWS = 60000;   // what watchers can throw (js/crowd.js): how many kinds, how many each per game, how fast, and until when after the end
const CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const makeCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map(n => CODE[n % CODE.length]).join('');
const send = (ws, obj) => { try { ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj)); } catch (e) {} };

// an open FPS Chess room, so that friends can join it or watch (public/fps/ffa.js, openRoomInfo)
function cleanRoom(r) {
  if (!r || typeof r !== 'object' || !/^[A-HJ-NP-Z2-9]{5}$/.test(r.code) || !['ffa', 'team', 'flags', 'one', 'zom', 'promo', 'giant', 'hide', 'cup', 'coop'].includes(r.kind)) return null;
  const n = v => Math.max(1, Math.min(8, Math.round(+v) || 1)); return { code: String(r.code), kind: r.kind, n: n(r.n), max: n(r.max), on: r.on === true };
}

function cleanGame(g) {
  if (!g || typeof g !== 'object' || !Array.isArray(g.ucis) || g.ucis.length > 800) return null;
  if (!g.ucis.every(u => typeof u === 'string' && UCI.test(u))) return null;
  const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, n);
  const start = g.start ? str(g.start, 100) : '';
  if (start && !/^[prnbqkPRNBQK1-8/]+ [wb] [KQkq-]+ [a-h1-8-]+( \d+ \d+)?$/.test(start)) return null;
  const ms = v => Math.max(0, Math.min(864e5, Math.round(+v) || 0));
  const clk = g.clk && typeof g.clk === 'object' ? { w: ms(g.clk.w), b: ms(g.clk.b), side: ['w', 'b'].includes(g.clk.side) ? g.clk.side : '' } : null;
  return {
    id: str(g.id, 20), start, ucis: g.ucis, clk, fen: /^[prnbqkPRNBQK1-8/]{15,72}$/.test(g.fen) ? g.fen : '', fog: g.fog === true,
    white: str(g.white, 24) || 'White', black: str(g.black, 24) || 'Black',
    over: !!g.over, res: str(g.res, 80), mode: ['cpu', 'net', 'two'].includes(g.mode) ? g.mode : 'net'
  };
}

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.friends = new Map();   // uid -> { set, at }
    this.party = new Party(this); this.ranked = new Ranked(this);
    this.told = new WeakMap();   // browser -> what it last heard about who is looking for a game
    try { ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); } catch (e) {}
  }

  async friendsOf(uid, fresh) {
    const hit = this.friends.get(uid);
    if (!fresh && hit && Date.now() - hit.at < 60000) return hit.set;
    let set = new Set();
    try {
      const r = await this.env.chess_accounts.prepare('SELECT friend_id FROM friends WHERE user_id = ?').bind(uid).all();
      set = new Set(r.results.map(x => x.friend_id));
    } catch (e) { if (hit) return hit.set; }
    this.friends.set(uid, { set, at: Date.now() });
    return set;
  }

  socks(skip) {
    const out = [];
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === skip || ws.readyState !== 1) continue;
      const a = ws.deserializeAttachment();
      if (a) out.push({ ws, a });
    }
    return out;
  }
  save(ws, a) { try { ws.serializeAttachment(a); } catch (e) {} }

  presenceOf(uid, name, skip) {
    let latest = null, visible = false, watch = false, fps = null;
    for (const { a } of this.socks(skip)) {
      if (a.uid !== uid) continue;
      if (!a.hide) visible = true;
      if (a.live && a.share) watch = true;
      if (a.fps && !a.hide) fps = a.fps;
      if (!latest || a.at > latest.at) latest = a;
    }
    return { t: 'presence', name, online: !!latest && visible, status: latest ? latest.status : 'online', watch: !!latest && visible && watch, ...(fps && visible ? { fps } : {}) };
  }

  async broadcastPresence(uid, name, skip) {
    const msg = JSON.stringify(this.presenceOf(uid, name, skip));
    const set = await this.friendsOf(uid);
    for (const { ws, a } of this.socks(skip)) if (a.uid !== uid && set.has(a.uid)) send(ws, msg);
  }

  async snapshot(ws, me) {
    const set = await this.friendsOf(me.uid);
    const seen = new Set();
    for (const { a } of this.socks()) {
      if (a.uid === me.uid || !set.has(a.uid) || seen.has(a.uid)) continue;
      seen.add(a.uid);
      const p = this.presenceOf(a.uid, a.name);
      if (p.online) send(ws, p);
    }
  }

  watchers(uid) { return this.socks().filter(x => x.a.watching === uid); }
  // Nothing more to see here. Somebody who watched a tournament game is let go: what this player does next is not theirs to see
  lost(uid, name, list = this.watchers(uid)) {
    for (const { ws, a } of list) {
      send(ws, { t: 'game_gone', name, ...(a.tour ? { tour: a.tour.id } : {}) });
      if (a.tour) { a.watching = null; delete a.tour; this.save(ws, a); }
    }
  }

  // ----- watching a tournament: its players need not be friends, so both of them must allow it -----
  // m.order: names, the game this page would like best first. Which games are running is known from the check-ins (a.beat), and those
  // were checked against the pairings by games.js. Nothing is asked from the database except whether somebody is blocked.
  async tourWatch(ws, a, m) {
    const id = String(m.id || ''); if (!/^[A-Z2-9]{8}$/.test(id)) return;
    const order = (Array.isArray(m.order) ? m.order : []).slice(0, 80).map(n => String(n).toLowerCase()), rank = n => { const i = order.indexOf(n.toLowerCase()); return i < 0 ? 999 : i; };
    const games = new Map(), now = Date.now(); let closed = false;
    for (const { a: p } of this.socks()) if (p.beat && p.beat.gid.startsWith('tour' + id) && now - p.beat.at < 60000) games.set(p.beat.gid, [...(games.get(p.beat.gid) || []).filter(q => q.uid !== p.uid), p]);
    const open = [];
    for (const [gid, two] of games) {
      if (two.length !== 2 || two.some(p => p.uid === a.uid)) continue;
      if (two.some(p => !p.share || p.hide)) { closed = true; continue; }
      const names = two.map(p => p.name.toLowerCase()).sort().join();
      for (const p of two) {   // either player's page can show it
        const g = await this.ctx.storage.get('g:' + p.uid);
        if (g && !g.over && !g.fog && g.mode === 'net' && [g.white, g.black].map(n => n.toLowerCase()).sort().join() === names) { open.push({ gid, two, p, g, at: Math.min(...two.map(q => rank(q.name))) }); break; }
      }
    }
    let pick = null;
    for (const o of open.sort((x, y) => x.at - y.at).slice(0, 6)) {
      try { const [x, y] = o.two; if (await this.env.chess_accounts.prepare('SELECT 1 AS x FROM blocks WHERE user_id = ?1 AND blocked_id IN (?2, ?3) OR blocked_id = ?1 AND user_id IN (?2, ?3)').bind(a.uid, x.uid, y.uid).first()) continue; } catch (e) { break; }
      pick = o; break;
    }
    a = ws.deserializeAttachment(); if (!a) return;
    if (!pick) { a.watching = null; delete a.tour; this.save(ws, a); return send(ws, { t: 'tour_none', id, closed }); }
    a.watching = pick.p.uid; a.tour = { id, gid: pick.gid, game: pick.g.id }; this.save(ws, a);
    const { at, ...game } = pick.g; if (game.clk) game.clk = { ...game.clk, ago: Math.max(0, now - at) };
    send(ws, { t: 'game', name: pick.p.name, game, tour: id, more: open.length > 1 });
  }

  // ----- the crowd: watchers throw things. The players see it at once, and from whom -----
  // An admin who changed a game from the crowd (see /admin/send) stays out of it: a name next to a haunted board would be a confession
  async throwIt(ws, a, kind) {
    if (!Number.isInteger(kind) || kind < 0 || kind >= REACTIONS || a.watching == null) return;
    const uid = a.watching, now = Date.now(), g = await this.ctx.storage.get('g:' + uid); if (!g || g.over && now - g.at > LATE_THROWS) return;
    const all = this.socks(), gid = g.mode === 'net' && all.find(x => x.a.uid === uid && x.a.beat)?.a.beat.gid || '', key = uid + ':' + g.id, spook = await this.ctx.storage.get('s:' + a.uid);
    a = ws.deserializeAttachment(); const had = a.threw && a.threw.key === key ? a.threw : { key, n: 0, at: 0 };
    if (had.n >= THROWS || now - had.at < THROW_MS) return;
    if (spook && (spook.includes(key) || gid && spook.includes(gid))) return send(ws, { t: 'react_no' });
    a.threw = { key, gid, n: had.n + 1, at: now }; this.save(ws, a);
    const players = new Set([uid, ...(gid ? all.filter(x => x.a.beat && x.a.beat.gid === gid).map(x => x.a.uid) : [])]);
    for (const x of all) if (x.ws !== ws) {
      if (players.has(x.a.uid)) send(x.ws, { t: 'react', kind, by: a.name, ply: g.ucis.length, gid, id: x.a.uid === uid ? g.id : '' });
      else if (players.has(x.a.watching)) send(x.ws, { t: 'react', kind, by: a.name });
    }
  }
  // a watcher is about to haunt this game. Answers whether the players have already seen their name on something
  async spook(uid, gid) {
    const mine = this.socks().filter(x => x.a.uid === uid && x.a.watching != null), keys = gid ? [gid] : [];
    for (const { a } of mine) { const g = await this.ctx.storage.get('g:' + a.watching); if (g) keys.push(a.watching + ':' + g.id); }
    const old = await this.ctx.storage.get('s:' + uid) || []; if (keys.some(k => !old.includes(k))) await this.ctx.storage.put('s:' + uid, [...new Set([...old, ...keys])].slice(-40));
    return mine.some(({ a }) => a.threw && (keys.includes(a.threw.key) || !!gid && a.threw.gid === gid));
  }

  async dropGame(ws, a) {
    await this.ctx.storage.delete('g:' + a.uid);
    this.lost(a.uid, a.name);
    if (a.live) { a.live = false; this.save(ws, a); await this.broadcastPresence(a.uid, a.name); }
  }

  // ----- matchmaking: players looking for the same clock and the same kind of game are put together, whoever waited longest first -----
  // a.mm = { key, at, id }. id is set once an opponent is found; both then say mm_ok, the host opens the game and says mm_up.
  async pair(ws) {
    const db = this.env.chess_accounts, free = x => x.a.mm && !x.a.mm.id;
    const me = () => { const a = ws.deserializeAttachment(); return ws.readyState === 1 && a && free({ a }) ? a : null; };
    let a = me(); if (!a) return;
    const list = this.socks(ws).filter(x => free(x) && x.a.mm.key === a.mm.key && x.a.uid !== a.uid).sort((x, y) => x.a.mm.at - y.a.mm.at);
    for (const { ws: other, a: { uid } } of list) {
      try { if (await db.prepare('SELECT 1 AS x FROM blocks WHERE user_id = ?1 AND blocked_id = ?2 OR user_id = ?2 AND blocked_id = ?1').bind(a.uid, uid).first()) continue; } catch (e) { return; }
      a = me(); const b = other.readyState === 1 && other.deserializeAttachment();   // either may have left or been paired during that question
      if (!a) return;
      if (!b || !free({ a: b }) || b.mm.key !== a.mm.key) continue;
      const id = crypto.randomUUID(), code = makeCode(), white = Math.random() < .5;
      b.mm = { ...b.mm, id, code, host: true, color: white ? 'w' : 'b', ok: false };   // the one who waited longer hosts
      a.mm = { ...a.mm, id, code, host: false, ok: false };
      this.save(ws, a); this.save(other, b);
      send(ws, { t: 'mm_found', opp: b.name }); send(other, { t: 'mm_found', opp: a.name });
      return;
    }
  }
  partner(ws, a) { return a.mm && a.mm.id ? this.socks(ws).find(x => x.a.mm && x.a.mm.id === a.mm.id) : null; }
  // this player is no longer looking. Someone who was already paired with them goes back to looking, with their place in the queue
  async unseek(ws, a) {
    const p = this.partner(ws, a);
    delete a.mm; this.save(ws, a);
    if (!p) return;
    p.a.mm = { key: p.a.mm.key, at: p.a.mm.at }; this.save(p.ws, p.a);
    send(p.ws, { t: 'mm_off' }); await this.pair(p.ws);
  }
  async match(ws, a, m) {
    if (m.t === 'mm_seek') {
      const min = +m.min, inc = +m.inc;
      if (!(min > 0 && min <= 180 && inc >= 0 && inc <= 60)) return;
      await this.unseek(ws, a);
      a = ws.deserializeAttachment(); a.mm = { key: min + '|' + inc + '|' + (m.rated ? 1 : 0), at: Date.now() }; this.save(ws, a);
      await this.pair(ws);
    } else if (m.t === 'mm_stop') await this.unseek(ws, a);
    else {
      const p = this.partner(ws, a); if (!p) return;
      const go = x => { send(x.ws, { t: 'mm_go', host: x.a.mm.host, code: x.a.mm.code, color: x.a.mm.color, key: x.a.mm.key }); };
      if (m.t === 'mm_ok') {
        a.mm.ok = true; this.save(ws, a);
        if (p.a.mm.ok) go(a.mm.host ? { ws, a } : p);
      } else if (m.t === 'mm_up' && a.mm.host && a.mm.ok && p.a.mm.ok) {   // the game is open: the guest can come, and both are done here
        go(p);
        for (const x of [{ ws, a }, p]) { delete x.a.mm; this.save(x.ws, x.a); }
      }
    }
  }
  // Home says how many people are looking: which games, longest wait first, never who. Your own search and blocked players are left out.
  // to = only this browser (it just connected). Otherwise everyone hears it.
  async who(to, skip) {
    if (!to) this.whoSeq = (this.whoSeq || 0) + 1;
    const seq = this.whoSeq, looking = () => this.socks(skip).filter(x => x.a.mm && !x.a.mm.id).sort((x, y) => x.a.mm.at - y.a.mm.at).slice(0, 40);
    const uids = [...new Set(looking().map(x => x.a.uid))], blocks = new Set();
    if (uids.length) try {
      const q = uids.map((u, i) => '?' + (i + 1)).join();
      const r = await this.env.chess_accounts.prepare(`SELECT user_id, blocked_id FROM blocks WHERE user_id IN (${q}) OR blocked_id IN (${q})`).bind(...uids).all();
      for (const b of r.results) blocks.add(b.user_id + '|' + b.blocked_id).add(b.blocked_id + '|' + b.user_id);
    } catch (e) { return; }
    if (seq !== this.whoSeq) return;   // somebody came or went during that question, and that tells everyone again
    const now = looking().filter(x => uids.includes(x.a.uid));
    for (const { ws, a } of to ? this.socks().filter(x => x.ws === to) : this.socks(skip)) {
      const seen = new Set(), list = [];
      for (const x of now) if (x.a.uid !== a.uid && !seen.has(x.a.uid) && !blocks.has(a.uid + '|' + x.a.uid)) { seen.add(x.a.uid); list.push(x.a.mm.key); }
      const msg = JSON.stringify({ t: 'mm_who', list });
      if ((this.told.get(ws) || '{"t":"mm_who","list":[]}') === msg) continue;
      this.told.set(ws, msg); send(ws, msg);
    }
  }

  // ----- check-ins during an online game. They used to be a request to the server each, every 8 seconds -----
  // The database hears the first one, one every SAVE_MS, one when the game gets long enough to count, and the last one when the page
  // closes. The exact time of the latest one stays with the browser's connection: a.beat = { gid, seat, at, saved, plies }.
  // Every one is answered, so a page that hears nothing back goes on with ordinary requests.
  async beat(ws, a, m) {
    const b = m.b && typeof m.b === 'object' ? m.b : {}, gid = String(b.gid || '').slice(0, 48), now = Date.now(), k = a.beat;
    const seat = Number.isInteger(b.seat) ? b.seat : null, plies = cleanPlies(b.plies), mark = n => n >= PROVEN ? 2 : n >= 4 ? 1 : 0;
    if (k && k.gid === gid && k.seat === seat && now - k.at < 20000 && now - k.saved < SAVE_MS && mark(plies) <= mark(k.plies)) {
      k.at = now; if (plies != null) k.plies = Math.max(plies, k.plies || 0); this.save(ws, a);
      return send(ws, { t: 'beat', gid, code: 200, status: 'live' });
    }
    const env = { ...this.env, DB: this.env.chess_accounts };
    let r, d; try { r = await (seat == null ? beat : fourBeat)(env, { id: a.uid }, b, now); d = await r.json(); } catch (e) { return; }
    a = ws.deserializeAttachment(); if (!a) return;   // it may have changed during that question
    if (r.ok && (seat != null || d.status === 'live')) a.beat = { gid, seat, at: now, saved: now, plies }; else delete a.beat;
    this.save(ws, a); send(ws, { ...d, t: 'beat', gid, code: r.status });
  }

  async fetch(request) {
    const url = new URL(request.url);

    // who is still in a game (ask.gid), or which games a player is in (ask.uid)
    if (url.pathname === '/seen' && request.method === 'POST') {
      const ask = await request.json();
      return Response.json(this.socks().filter(({ a }) => a.beat && (ask.gid ? a.beat.gid === ask.gid : a.uid === ask.uid)).map(({ a }) => ({ uid: a.uid, seat: a.beat.seat, at: a.beat.at, plies: a.beat.plies })));
    }

    if (url.pathname === '/poke' && request.method === 'POST') {
      let b = {}; try { b = await request.json(); } catch (e) {}
      const to = new Set((b.to || []).map(Number)), what = b.what === 'invites' ? 'invites' : 'friends';
      for (const { ws, a } of this.socks()) if (to.has(a.uid)) send(ws, { t: 'poke', what });
      return new Response('ok');
    }

    // a new username or password: friends stop seeing the old name, and this player's pages connect again (see liveSync in index.html)
    if (url.pathname === '/account' && request.method === 'POST') {
      const { uid, name } = await request.json(), mine = this.socks().filter(x => x.a.uid === uid), set = await this.friendsOf(uid, true);
      const before = new Set(mine.map(x => x.a.name).filter(n => n !== name));
      for (const { ws, a } of this.socks()) if (a.uid !== uid && set.has(a.uid)) {
        for (const n of before) send(ws, { t: 'presence', name: n, online: false });
        send(ws, { t: 'poke', what: 'friends' });
      }
      for (const { ws, a } of mine) { a.name = name; this.save(ws, a); try { ws.close(4001, 'account changed'); } catch (e) {} }
      return new Response('ok');
    }

    // announcements and haunted boards (see admin.js). Browsers cannot reach this address: only /api/live is passed on from outside.
    if (url.pathname === '/admin/online' && request.method === 'POST') {
      const by = new Map();
      for (const { a } of this.socks()) {
        const p = by.get(a.uid);
        by.set(a.uid, { name: a.name, hide: a.hide && (!p || p.hide), status: p && p.at > a.at ? p.status : a.status, at: Math.max(a.at, p ? p.at : 0) });
      }
      const all = [...by.values()], seen = all.filter(p => !p.hide);
      return Response.json({ players: seen.map(p => ({ name: p.name, status: p.status })), hidden: all.length - seen.length });
    }
    if (url.pathname === '/admin/watching' && request.method === 'POST') {   // the game a player has open to watch right now
      const b = await request.json(), me = this.socks().find(x => x.a.uid === b.uid && x.a.watching);
      const g = me && await this.ctx.storage.get('g:' + me.a.watching);
      return Response.json(g && !g.over ? { uid: me.a.watching, mode: g.mode } : {});
    }
    if (url.pathname === '/admin/send' && request.method === 'POST') {
      const b = await request.json(), got = new Set(), named = b.by ? await this.spook(b.by, b.gid) : false;   // b.by never leaves the server
      for (const { ws, a } of this.socks()) if (b.to == null || b.to.includes(a.uid)) { send(ws, b.msg); got.add(a.uid); }
      return Response.json({ sent: got.size, named });
    }

    if (url.pathname === '/api/live' && request.headers.get('upgrade') === 'websocket') {
      const uid = +request.headers.get('x-uid'), name = request.headers.get('x-name');
      if (!uid || !name) return new Response('Bad request', { status: 400 });
      const pair = new WebSocketPair(), client = pair[0], server = pair[1];
      this.ctx.acceptWebSocket(server);
      const a = { uid, name, quiet: request.headers.get('x-quiet') === '1', share: url.searchParams.get('share') !== '0', hide: url.searchParams.get('hide') === '1',
        status: 'online', at: Date.now(), live: false, watching: null };
      this.save(server, a);
      await this.friendsOf(uid, true);
      await this.snapshot(server, a);
      await this.who(server);
      await this.broadcastPresence(uid, name);
      return new Response(null, { status: 101, webSocket: client });
    }
    return new Response('Not found', { status: 404 });
  }

  async webSocketMessage(ws, data) {
    if (typeof data !== 'string' || data.length > MAX_MSG) return;
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    const a = ws.deserializeAttachment();
    if (!a || !m || typeof m !== 'object') return;

    if (m.t === 'hello') {
      a.hide = !!m.hide; a.share = m.share !== false; this.save(ws, a);
      if (a.beat && (a.hide || !a.share)) this.lost(a.uid, a.name, this.socks().filter(x => x.a.tour && x.a.tour.gid === a.beat.gid));   // a tournament game is watched only while both players allow it
      if (!a.share && a.live) await this.dropGame(ws, a); else await this.broadcastPresence(a.uid, a.name);
    } else if (m.t === 'refresh') {
      await this.friendsOf(a.uid, true);
      await this.snapshot(ws, a);
    } else if (m.t === 'status') {
      const s = STATUSES.has(m.s) && !(a.quiet && m.s === 'watching') ? m.s : 'online';   // friends are not told that an admin is watching
      if (s !== a.status) { a.status = s; a.at = Date.now(); this.save(ws, a); await this.broadcastPresence(a.uid, a.name); }
    } else if (m.t === 'fps') {
      const r = cleanRoom(m.room), was = JSON.stringify(a.fps || null); if (JSON.stringify(r) !== was) { a.fps = r; this.save(ws, a); await this.broadcastPresence(a.uid, a.name); }
    } else if (m.t === 'game') {
      if (!a.share) return;
      const g = cleanGame(m.game); if (!g) return;
      await this.ctx.storage.put('g:' + a.uid, { ...g, at: Date.now() });
      if (!a.live) { a.live = true; this.save(ws, a); await this.broadcastPresence(a.uid, a.name); }
      const all = this.watchers(a.uid), other = all.filter(w => w.a.tour && w.a.tour.game !== g.id), same = all.filter(w => !other.includes(w));
      this.lost(a.uid, a.name, other);
      for (const w of same) send(w.ws, { t: 'game', name: a.name, game: g, ...(w.a.tour ? { tour: w.a.tour.id } : {}) });
    } else if (m.t === 'game_clear') {
      await this.dropGame(ws, a);
    } else if (m.t === 'watch') {
      const want = String(m.name || '').toLowerCase();
      const set = await this.friendsOf(a.uid);
      const target = this.socks().find(x => x.a.name.toLowerCase() === want && set.has(x.a.uid) && x.a.share && !x.a.hide);
      if (!target) { send(ws, { t: 'watch_err', msg: 'That friend is not online or is not sharing their games.' }); return; }
      a.watching = target.a.uid; delete a.tour; this.save(ws, a);
      const g = await this.ctx.storage.get('g:' + target.a.uid);
      if (g) { const { at, ...game } = g; if (game.clk) game.clk = { ...game.clk, ago: Math.max(0, Date.now() - (at || Date.now())) }; send(ws, { t: 'game', name: target.a.name, game }); }   // a watcher who comes in late still sees the right clocks
      else send(ws, { t: 'waiting', name: target.a.name });
    } else if (m.t === 'unwatch') {
      a.watching = null; delete a.tour; this.save(ws, a);
    } else if (m.t === 'tour_watch') {
      await this.tourWatch(ws, a, m);
    } else if (m.t === 'react') {
      await this.throwIt(ws, a, m.kind);
    } else if (m.t === 'beat') {
      await this.beat(ws, a, m);
    } else if (m.t === 'party') {
      await this.party.message(ws, a, m);
    } else if (m.t === 'rk') {
      await this.ranked.message(ws, a, m);
    } else if (/^mm_/.test(m.t)) {
      await this.match(ws, a, m); await this.who();
    }
  }

  async alarm() { await this.ranked.alarm(); await this.party.alarm(); }

  async webSocketClose(ws, code) {
    const a = ws.deserializeAttachment();
    try { ws.close(code && code !== 1005 && code !== 1006 ? code : 1000, 'bye'); } catch (e) {}
    await this.gone(ws, a);
  }
  async webSocketError(ws) { await this.gone(ws, ws.deserializeAttachment()); }

  async gone(ws, a) {
    if (!a) return;
    if (a.beat && a.beat.at > a.beat.saved) try { await saveBeat(this.env.chess_accounts, a.uid, a.beat); } catch (e) {}
    if (a.mm) { await this.unseek(ws, a); await this.who(null, ws); }
    const rest = this.socks(ws).some(x => x.a.uid === a.uid);
    await this.party.gone(ws, a); await this.ranked.gone(ws, a);
    if (!rest) {
      await this.ctx.storage.delete('g:' + a.uid);
      this.lost(a.uid, a.name);
    }
    await this.broadcastPresence(a.uid, a.name, ws);
  }
}
