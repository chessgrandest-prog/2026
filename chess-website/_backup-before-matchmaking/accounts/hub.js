// Live hub: one Durable Object that every signed-in browser keeps a WebSocket to.
// It handles online status, instant "poke" notifications and live game relaying for spectators.
// Friend relationships always come from the D1 database, so only friends see each other.
import { DurableObject } from 'cloudflare:workers';

const MAX_MSG = 24000;
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const STATUSES = new Set(['online', 'playing', 'puzzles', 'battle', 'analysis', 'watching']);
const send = (ws, obj) => { try { ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj)); } catch (e) {} };

function cleanGame(g) {
  if (!g || typeof g !== 'object' || !Array.isArray(g.ucis) || g.ucis.length > 800) return null;
  if (!g.ucis.every(u => typeof u === 'string' && UCI.test(u))) return null;
  const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, n);
  const start = g.start ? str(g.start, 100) : '';
  if (start && !/^[prnbqkPRNBQK1-8/]+ [wb] [KQkq-]+ [a-h1-8-]+( \d+ \d+)?$/.test(start)) return null;
  const ms = v => Math.max(0, Math.min(864e5, Math.round(+v) || 0));
  const clk = g.clk && typeof g.clk === 'object' ? { w: ms(g.clk.w), b: ms(g.clk.b), side: ['w', 'b'].includes(g.clk.side) ? g.clk.side : '' } : null;
  return {
    id: str(g.id, 20), start, ucis: g.ucis, clk,
    white: str(g.white, 24) || 'White', black: str(g.black, 24) || 'Black',
    over: !!g.over, res: str(g.res, 80), mode: ['cpu', 'net', 'two'].includes(g.mode) ? g.mode : 'net'
  };
}

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.friends = new Map();   // uid -> { set, at }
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
    let latest = null, visible = false, watch = false;
    for (const { a } of this.socks(skip)) {
      if (a.uid !== uid) continue;
      if (!a.hide) visible = true;
      if (a.live && a.share) watch = true;
      if (!latest || a.at > latest.at) latest = a;
    }
    return { t: 'presence', name, online: !!latest && visible, status: latest ? latest.status : 'online', watch: !!latest && visible && watch };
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

  async dropGame(ws, a) {
    await this.ctx.storage.delete('g:' + a.uid);
    for (const w of this.watchers(a.uid)) send(w.ws, { t: 'game_gone', name: a.name });
    if (a.live) { a.live = false; this.save(ws, a); await this.broadcastPresence(a.uid, a.name); }
  }

  async fetch(request) {
    const url = new URL(request.url);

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
      const b = await request.json(), got = new Set();
      for (const { ws, a } of this.socks()) if (b.to == null || b.to.includes(a.uid)) { send(ws, b.msg); got.add(a.uid); }
      return Response.json({ sent: got.size });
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
      if (!a.share && a.live) await this.dropGame(ws, a); else await this.broadcastPresence(a.uid, a.name);
    } else if (m.t === 'refresh') {
      await this.friendsOf(a.uid, true);
      await this.snapshot(ws, a);
    } else if (m.t === 'status') {
      const s = STATUSES.has(m.s) && !(a.quiet && m.s === 'watching') ? m.s : 'online';   // friends are not told that an admin is watching
      if (s !== a.status) { a.status = s; a.at = Date.now(); this.save(ws, a); await this.broadcastPresence(a.uid, a.name); }
    } else if (m.t === 'game') {
      if (!a.share) return;
      const g = cleanGame(m.game); if (!g) return;
      await this.ctx.storage.put('g:' + a.uid, { ...g, at: Date.now() });
      if (!a.live) { a.live = true; this.save(ws, a); await this.broadcastPresence(a.uid, a.name); }
      for (const w of this.watchers(a.uid)) send(w.ws, { t: 'game', name: a.name, game: g });
    } else if (m.t === 'game_clear') {
      await this.dropGame(ws, a);
    } else if (m.t === 'watch') {
      const want = String(m.name || '').toLowerCase();
      const set = await this.friendsOf(a.uid);
      const target = this.socks().find(x => x.a.name.toLowerCase() === want && set.has(x.a.uid) && x.a.share && !x.a.hide);
      if (!target) { send(ws, { t: 'watch_err', msg: 'That friend is not online or is not sharing their games.' }); return; }
      a.watching = target.a.uid; this.save(ws, a);
      const g = await this.ctx.storage.get('g:' + target.a.uid);
      if (g) { const { at, ...game } = g; if (game.clk) game.clk = { ...game.clk, ago: Math.max(0, Date.now() - (at || Date.now())) }; send(ws, { t: 'game', name: target.a.name, game }); }   // a watcher who comes in late still sees the right clocks
      else send(ws, { t: 'waiting', name: target.a.name });
    } else if (m.t === 'unwatch') {
      a.watching = null; this.save(ws, a);
    }
  }

  async webSocketClose(ws, code) {
    const a = ws.deserializeAttachment();
    try { ws.close(code && code !== 1005 && code !== 1006 ? code : 1000, 'bye'); } catch (e) {}
    await this.gone(ws, a);
  }
  async webSocketError(ws) { await this.gone(ws, ws.deserializeAttachment()); }

  async gone(ws, a) {
    if (!a) return;
    const rest = this.socks(ws).some(x => x.a.uid === a.uid);
    if (!rest) {
      await this.ctx.storage.delete('g:' + a.uid);
      for (const w of this.watchers(a.uid)) send(w.ws, { t: 'game_gone', name: a.name });
    }
    await this.broadcastPresence(a.uid, a.name, ws);
  }
}
