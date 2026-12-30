// Carries the rooms of accounts/party.js inside the live hub (accounts/hub.js): who is in which room, saving, and waking up in time.
// Browsers talk over the live connection they already have: { t: 'party', do: ... }. Every answer is the whole room as that player may see it,
// so a message that gets lost does no harm. The rooms are kept in the hub's own storage ('p:' + code). There is nothing in the database.
import * as P from './party.js';
import { partyFinished } from './progress.js';

const ROOMS_MAX = 150, CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', FILE = '/puzzles/race.txt', INVITE_EVERY = 8000;
const code = () => [...crypto.getRandomValues(new Uint8Array(6))].map(n => CODE[n % CODE.length]).join('');
const IN_ROOM = new Set(['sit', 'set', 'bot', 'kick', 'again']);

export class Party {
  constructor(hub) { this.hub = hub; this.rooms = null; this.loading = null; this.alarmAt = 0; this.invited = new Map(); this.text = ''; }
  get store() { return this.hub.ctx.storage; }
  async load() {   // the hub sleeps when nothing happens, and then it forgets everything that is not in storage
    if (this.rooms) return;
    this.loading ||= (async () => { const l = await this.store.list({ prefix: 'p:' }), at = await this.store.getAlarm(); this.alarmAt = at || 0; this.rooms = new Map([...l.values()].map(r => [r.id, r])); })().finally(() => { this.loading = null; });
    await this.loading;
  }
  send(ws, o) { try { ws.send(JSON.stringify({ t: 'party', ...o })); } catch (e) {} }
  tell(r) {   // everybody in the room, on every page they have it open
    const now = Date.now(), seen = new Map();
    for (const { ws, a } of this.hub.socks()) if (a.party === r.id && r.people.some(p => p.uid === a.uid)) { if (!seen.has(a.uid)) seen.set(a.uid, JSON.stringify({ t: 'party', ev: 'room', room: P.view(r, a.uid, now) })); try { ws.send(seen.get(a.uid)); } catch (e) {} }
  }
  // XP and achievements, once per game. A problem here must never stop a room
  async pay(r, list) {
    for (const p of list) try {
      let n = 0; if (p.blood) { const k = 'c:' + p.uid; n = (await this.store.get(k) || 0) + 1; if (n <= 5) await this.store.put(k, n); if (n >= 5) p.ids.push('ryfirst'); }   // how often somebody went out first
      await this.award(r, p.uid, p.xp, p.ids, n <= 5 ? n : 0);
    } catch (e) { console.error('party pay', e); }
  }
  async award(r, uid, xp, ids, blood) {
    const got = await partyFinished(this.hub.env.chess_accounts, uid, xp, ids, Date.now()); if (!got) return;
    for (const x of this.hub.socks()) if (x.a.uid === uid && x.a.party === r.id) this.send(x.ws, { ev: 'xp', id: r.id, xp, blood, look: ids.length > 0, got });
  }
  async keep(r) {   // after every change. What is written is what the room is now, also when two changes come at once
    let due = null; if (r.state === 'over' && r.g && !r.g.paid) { r.g.paid = true; due = P.rewards(r); }
    if (P.dead(r, Date.now()) || !r.people.length) { this.rooms.delete(r.id); await this.store.delete('p:' + r.id); } else await this.store.put('p:' + r.id, r);
    await this.wake(); if (due) await this.pay(r, due);
  }
  async wake() {   // one alarm for all rooms and ranked duels, moved only when something has to happen sooner
    const next = Math.min(this.hub.ranked ? this.hub.ranked.next() : Infinity, ...[...this.rooms.values()].map(P.due)); if (next === Infinity) return;
    const at = Math.max(next, Date.now() + 50); if (this.alarmAt && this.alarmAt <= at + 20 && this.alarmAt > Date.now() - 1000) return;
    this.alarmAt = at; await this.store.setAlarm(at);
  }
  async alarm() {
    this.alarmAt = 0; await this.load(); const now = Date.now();
    for (const r of [...this.rooms.values()]) if (P.dead(r, now)) await this.keep(r); else if (P.tick(r, now, Math.random)) { this.tell(r); await this.keep(r); }
    await this.wake();
  }

  // the room this connection is in. Another page of the same player may still have it open
  set(ws, id) { const a = ws.deserializeAttachment(); if (!a) return; if (id) a.party = id; else delete a.party; this.hub.save(ws, a); }
  async out(uid, r) { if (!r || !r.people.some(p => p.uid === uid)) return; P.leave(r, uid, Date.now(), Math.random); this.tell(r); await this.keep(r); }
  async gone(ws, a) {   // a connection closed: a reload, a phone in a pocket, or somebody who had enough
    if (!a.party || this.hub.socks(ws).some(x => x.a.uid === a.uid && x.a.party === a.party)) return;
    await this.load(); const r = this.rooms.get(a.party); if (!r) return; P.away(r, a.uid, Date.now()); this.tell(r); await this.keep(r);
  }
  async blocked(uid) {
    const q = await this.hub.env.chess_accounts.prepare('SELECT user_id, blocked_id FROM blocks WHERE user_id = ?1 OR blocked_id = ?1').bind(uid).all(); return new Set(q.results.map(b => b.user_id === uid ? b.blocked_id : b.user_id));
  }
  async puzzles() {
    if (!this.text) { const f = await this.hub.env.ASSETS.fetch(new URL(FILE, 'https://assets.local')); if (!f.ok) throw new Error('The puzzles did not load. Try again.'); this.text = await f.text(); }
    return P.choose(this.text, Math.random);
  }

  async message(ws, a, m) {
    await this.load();
    try { await this.does(ws, { uid: a.uid, name: a.name }, a, m); }
    catch (e) { const own = e instanceof Error && e.constructor === Error; this.send(ws, { ev: 'no', do: String(m.do).slice(0, 12), msg: own ? e.message : 'That did not work. Try again.' }); if (!own) console.error('party', e); const r = this.rooms.get(a.party); if (r && r.people.some(p => p.uid === a.uid)) this.send(ws, { ev: 'room', room: P.view(r, a.uid, Date.now()) }); }
  }
  async does(ws, me, a, m) {
    const now = Date.now(), rnd = Math.random, what = String(m.do), mine = () => { const r = this.rooms.get(a.party); if (!r || !r.people.some(p => p.uid === me.uid)) throw new Error('You are not in a room.'); return r; };
    const kind = m.kind === 'royale' ? 'royale' : 'bug';
    if (what === 'list') {
      const no = await this.blocked(me.uid), l = [...this.rooms.values()].filter(r => r.kind === kind && r.open && r.state !== 'play' && !P.barred(r, me.uid) && r.people.some(p => !p.away) && !r.people.some(p => no.has(p.uid)));
      return this.send(ws, { ev: 'list', kind, list: l.sort((x, y) => y.used - x.used).slice(0, 30).map(P.card) });
    }
    if (what === 'make' || what === 'join') {
      const id = String(m.id || '').toUpperCase(); let r = what === 'join' ? this.rooms.get(id) : null; const no = what === 'join' && r && !r.people.some(p => p.uid === me.uid) ? await this.blocked(me.uid) : new Set();
      r = what === 'join' ? this.rooms.get(id) : null;
      if (what === 'join' && (!r || P.barred(r, me.uid) || r.people.some(p => no.has(p.uid)))) return this.send(ws, { ev: 'none', id });
      if (what === 'make' && this.rooms.size >= ROOMS_MAX) throw new Error('Too many rooms are open right now. Try again in a few minutes.');
      const old = [...this.rooms.values()].filter(x => x !== r && x.people.some(p => p.uid === me.uid)); if (r) P.enter(r, me, now);   // first the new one: it may be full
      for (const x of old) await this.out(me.uid, x);
      if (!r) { let c = code(); while (this.rooms.has(c)) c = code(); r = P.make(c, kind, me, { open: m.open === true, min: m.min }, Date.now()); this.rooms.set(c, r); }
      for (const x of this.hub.socks()) if (x.a.uid === me.uid && x.a.party && x.a.party !== r.id) this.set(x.ws, '');
      this.set(ws, r.id); this.tell(r); return this.keep(r);
    }
    if (what === 'leave') { const r = this.rooms.get(a.party); for (const x of this.hub.socks()) if (x.a.uid === me.uid && x.a.party) { this.set(x.ws, ''); this.send(x.ws, { ev: 'left' }); } return this.out(me.uid, r); }
    let r = mine();
    if (what === 'start') { const list = r.kind === 'royale' && r.state === 'lobby' && r.host === me.uid ? await this.puzzles() : null; r = mine(); P.start(r, me.uid, list, Date.now(), rnd); }
    else if (IN_ROOM.has(what)) { P.lobby(r, me.uid, m, now, rnd); if (what === 'kick') for (const x of this.hub.socks()) if (x.a.uid === m.uid && x.a.party === r.id) { this.set(x.ws, ''); this.send(x.ws, { ev: 'left', kicked: true }); } }
    else if (what === 'move') P.move(r, me.uid, m.seat, m.move, now);
    else if (what === 'resign') P.resign(r, me.uid, now);
    else if (what === 'try') { P.tick(r, now, rnd); if (r.state !== 'play' || !P.tryMove(r, me.uid, m.round, m.move, now, rnd)) return this.send(ws, { ev: 'room', room: P.view(r, me.uid, now) }); }
    else if (what === 'say') { const s = P.say(r, me.uid, m.n, now); for (const x of this.hub.socks()) if (x.a.party === r.id && x.a.uid === s.to) this.send(x.ws, { ev: 'say', n: m.n, from: s.from }); }
    else if (what === 'toss') {   // everybody sees it land, and whose it was
      const n = P.toss(r, me.uid, m.to, now); if (!n) return;
      for (const x of this.hub.socks()) if (x.a.party === r.id) this.send(x.ws, { ev: 'toss', by: me.name, to: m.to });
      if (P.sore(n)) await this.award(r, me.uid, 0, ['rysore'], 0);
      return;
    } else if (what === 'invite') return this.invite(ws, me, r, String(m.name || ''));
    else throw new Error('Bad request.');
    this.tell(r); return this.keep(r);
  }
  async invite(ws, me, r, name) {   // only friends can be invited
    const set = await this.hub.friendsOf(me.uid), to = this.hub.socks().filter(x => x.a.name.toLowerCase() === name.toLowerCase() && set.has(x.a.uid) && !x.a.hide), key = me.uid + ':' + name.toLowerCase(), now = Date.now();
    if (to.length && now - (this.invited.get(key) || 0) < INVITE_EVERY) return this.send(ws, { ev: 'told', name, there: true });
    if (this.invited.size > 500) this.invited.clear(); this.invited.set(key, now);
    for (const x of to) if (x.a.party !== r.id) this.send(x.ws, { ev: 'invite', id: r.id, kind: r.kind, by: me.name });
    this.send(ws, { ev: 'told', name, there: to.length > 0 });
  }
}
