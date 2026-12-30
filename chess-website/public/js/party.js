// Rooms: the list, making and joining one, the lobby, invites. js/bughouse.js and js/royale.js draw what happens after Start.
// #bughouse and #royale are the lists, #bughouse=CODE is one room. The server (accounts/party.js) has the rules, the clocks and the results:
// over the live connection it sends the whole room after every change, and this page shows whatever arrived last.
(() => {
  'use strict';
  const { el, button, many, segment } = window.blPuzzlePage, html = document.documentElement, KEEP = 'blunderland.party';
  const KINDS = {
    bug: { hash: 'bughouse', name: 'Bughouse', line: 'Two boards, two teams. What you capture, your partner gets to use.', back: 'variants', backText: 'All variants', how: ['Two against two, on two boards. You play White, your partner plays Black next to you, or the other way around.', 'Whatever you capture lands in your partner\u2019s hand, and they can put it on any empty square instead of moving. A pawn can\u2019t go on the first or last row.', 'The first board to finish decides it for both: mate, or somebody\u2019s time runs out. If a drop could still block the check, it isn\u2019t mate yet, so keep your partner\u2019s hand full.'] },
    royale: { hash: 'royale', name: 'Puzzle Royale', line: 'Same puzzle, same second. The slowest one is out.', back: 'puzzles', backText: 'All puzzles', how: ['Two to ten players get the same puzzle at the same moment. Whoever solves it last is out.', 'You have 45 seconds. If time runs out, everybody who hasn\u2019t solved it goes at once.', 'A wrong move freezes your board for four seconds. The puzzles get harder, and then there is one. Once you\u2019re out, you may throw tomatoes at whoever is left.'] }
  };
  const root = el('div', 'pgPage'), wrap = el('div', 'pgWrap'), head = el('header', 'pgTitle'), words = el('div'), title = el('h2'), line = el('p'), body = el('div', 'pgBody'); root.id = 'pgParty'; root.hidden = true;
  const back = button('pgBack', '', () => window.blGo(KINDS[kind].back)); words.append(title, line); head.append(words, back); wrap.append(head, body); root.append(wrap); document.body.append(root);
  const row = (cls, ...kids) => { const d = el('div', cls); d.append(...kids.filter(k => k != null && k !== '')); return d; }, name = (n, cls) => el('span', 'toName' + (cls ? ' ' + cls : ''), n);

  let kind = 'bug', V = null, off = 0, want = '', problem = '', drawn = '', friends = null, friendsAt = 0, asked = 0, held = false, quick = false, xp = '';   // V: the room as the server last told it. want: the code in the address
  const lists = {}, views = {}, now = () => Date.now() + off, open = () => !root.hidden, visible = () => open() && !document.hidden && !/\b(blsettings|bllookup)\b/.test(html.className), here = () => open() && !!V && V.kind === kind;
  const send = (what, o = {}) => { const ok = window.__acct.live({ t: 'party', do: what, ...o }); if (!ok) toast('No connection right now. Trying again\u2026'); return ok; };
  const remember = id => { try { id ? sessionStorage.setItem(KEEP, id) : sessionStorage.removeItem(KEEP); } catch (e) {} };
  const face = p => { const d = el('span', 'paFace'); d.setAttribute('aria-hidden', 'true'); if (p.bot || p.sub) d.innerHTML = window.blCast.face(p.bot || p.sub, p.mood); else d.append(window.__acct.avatar(p.name)); return d; };
  const free = () => { if (window.blLock.on()) return window.blLock.say(), false; if (inProgress() && mode !== 'cpu' && mode !== 'two') return toast(mode === 'net' ? 'Finish your online game first.' : 'Finish your puzzle run first.'), false; if (window.blMatch.on()) window.blMatch.stop(); return true; };

  // ----- going in and out -----
  const busy = () => !!V && V.state === 'play' && (V.kind === 'bug' ? V.seat >= 0 : V.g.alive.includes(V.you));
  async function sure(text) { return !busy() || await confirmDialog({ title: 'Leave the game?', text, ok: 'Leave', cancel: 'Stay', danger: true }); }
  const LEAVE = () => V && V.kind === 'bug' ? 'A bot takes your seat, and your partner will remember this.' : 'You are out, and there is no way back in.';
  async function make(o) { if (free() && await sure(LEAVE())) { quick = !!o.quick; send('make', { kind, open: !!o.open, min: ui.partyMin || 3 }); } }
  async function join(id) { if (free() && (V && V.id === id || await sure(LEAVE()))) { problem = ''; send('join', { id }); } }
  async function leave() { if (await sure(LEAVE())) send('leave'); }
  function gone(text) { V = null; remember(''); want = ''; drawn = ''; for (const k in views) views[k].stop(); if (text) toast(text, { ms: 5000 }); if (open() && location.hash !== '#' + KINDS[kind].hash) history.replaceState(null, '', '#' + KINDS[kind].hash); if (open()) ask(true); draw(); drawPill(); }

  function heard(m) {
    if (m.ev === 'room') {
      const v = m.room, was = V && V.id === v.id ? V : null; V = v; off = v.now - Date.now(); problem = ''; want = ''; remember(v.id); if (v.state !== 'over' || !was) xp = '';
      if (quick) { quick = false; if (v.host && v.state === 'lobby') { if (v.kind === 'royale') for (let i = 0; i < 5; i++) send('bot'); send('start'); } }
      if (open()) { if (!was) { kind = v.kind; root.scrollTop = 0; } if (kind === v.kind && location.hash !== '#' + KINDS[kind].hash + '=' + v.id) history.replaceState(null, '', '#' + KINDS[kind].hash + '=' + v.id); }
      if (was && was.state === 'lobby' && v.state === 'play' && !here()) toast(KINDS[v.kind].name + ' is starting.', { ms: 8000, actions: [{ label: 'Go there', primary: true, fn: visit }] });
      views[v.kind].news(v, was); draw(); drawPill();
    } else if (m.ev === 'list') { lists[m.kind] = m.list; if (!V || V.kind !== kind) draw(); }
    else if (m.ev === 'none') { if (V && V.id === m.id) gone('That room has closed.'); else { want = ''; problem = 'That room is gone, or it never existed.'; remember(''); if (open()) { history.replaceState(null, '', '#' + KINDS[kind].hash); ask(true); draw(); } } }
    else if (m.ev === 'left') gone(m.kicked ? 'You were thrown out of the room. Nothing personal. Probably.' : '');
    else if (m.ev === 'no') { views[V ? V.kind : kind].refused?.(m); toast(m.msg, { ms: 4500 }); }
    else if (m.ev === 'told') toast(m.there ? 'Sent to ' + m.name + '. Their move.' : m.name + ' is not online. Send them the link instead.');
    else if (m.ev === 'say') views.bug.said(m);
    else if (m.ev === 'toss') views.royale.tossed(m);
    else if (m.ev === 'xp') { window.blProgress?.party(m.got, m.look); if (V && V.id === m.id && V.state === 'over' && (m.xp || m.blood)) { xp = [m.got.gained ? '+' + m.got.gained + ' XP.' : m.xp ? 'No XP: you already have today\u2019s ' + m.got.cap + '.' : '', m.blood ? 'Out in round one: ' + m.blood + ' of 5 for First Blood.' : ''].filter(Boolean).join(' '); draw(); } }
    else if (m.ev === 'invite') { const by = cleanName(m.by) || 'Somebody', k = KINDS[m.kind]; if (!k || !/^[A-Z2-9]{6}$/.test(m.id) || busy()) return; try { Snd.tone(660, .25); } catch (e) {} toast(by + ' invites you to ' + k.name + '.', { ms: 20000, actions: [{ label: 'Join', primary: true, fn: () => window.blGo(k.hash + '=' + m.id) }, { label: 'Not now', fn() {} }] }); }
  }
  const visit = () => { if (V) window.blGo(KINDS[V.kind].hash + '=' + V.id); };
  function ask(force) { if (!window.__acct.linked() || !force && Date.now() - asked < 7000) return; asked = Date.now(); window.__acct.live({ t: 'party', do: 'list', kind }); }

  // ----- drawing: only when something changed, never under a finger, and the keyboard stays where it was -----
  body.addEventListener('pointerdown', () => { held = true; });
  for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { if (held) setTimeout(() => { held = false; draw(); }, 60); });
  function put(sign, make) {
    if (sign === drawn || held) return; drawn = sign; const f = document.activeElement, key = body.contains(f) ? f.dataset.k || f.textContent : null, parts = make();
    body.replaceChildren(...parts.filter(Boolean)); if (key) [...body.querySelectorAll('button,input,select')].find(b => (b.dataset.k || b.textContent) === key)?.focus({ preventScroll: true });
  }
  function draw() {
    if (!open()) return; const K = KINDS[kind], me = acctName(), room = V && V.kind === kind, playing = room && V.state !== 'lobby';
    root.classList.toggle('paOn', !!playing); title.textContent = K.name; line.textContent = room ? (V.state === 'lobby' ? 'Room ' + V.id + ', by ' + V.by : '') : K.line; back.textContent = K.backText;
    if (!me) return put('out', () => [row('pgBlank', el('h3', '', 'You need an account for this'), el('p', '', 'The other players would like to know who to blame.'), button('primary', 'Sign in or create an account', () => $('acctBtn').click())), how(K)]);
    if (!window.__acct.linked() && !room) return put('wait', () => [el('p', 'pgEmpty', 'Connecting\u2026')]);
    if (want) return put('want', () => [el('p', 'pgEmpty', 'Looking for the room\u2026')]);
    if (playing) { if (drawn !== 'play' + V.id && !held) { drawn = 'play' + V.id; body.replaceChildren(views[kind].el); } return views[kind].draw(V); }
    if (room) return put('lobby' + JSON.stringify({ ...V, now: 0 }) + JSON.stringify(friends), lobby);
    put('list' + JSON.stringify([lists[kind], problem, V && V.id, kind]), listing);
  }
  const how = K => { const d = el('div', 'paHow'); d.append(el('h3', '', 'How it works'), ...K.how.map(t => el('p', '', t))); return d; };
  function listing() {
    const K = KINDS[kind], code = el('input', 'pgFind'), go = () => { const m = code.value.trim().match(/([A-Za-z0-9]{6})$/); m ? join(m[1].toUpperCase()) : code.focus(); }; Object.assign(code, { placeholder: 'Code or link', autocomplete: 'off', spellcheck: false }); code.setAttribute('aria-label', 'Code or link of a room'); code.dataset.k = 'code'; code.onkeydown = e => { if (e.key === 'Enter') go(); }; code.value = body.querySelector('[data-k=code]')?.value || '';
    const l = lists[kind] || [], cards = el('div', 'pgCards');
    for (const r of l) { const b = button('pgCard', undefined, () => join(r.id)), d = el('div'); d.append(el('strong', '', r.by + '\u2019s room'), el('span', '', r.n + ' of ' + r.max + ' players' + (r.min ? ', ' + many(r.min, 'minute') + ' each' : ''))); b.dataset.k = r.id; b.append(d); cards.append(b); }
    return [problem && el('p', 'pgWarn', problem), V && row('pgWarn paOther', el('span', '', 'You are in a ' + KINDS[V.kind].name + ' room. '), button('', 'Go there', visit)),
      row('paTop', button('primary', 'Create a room', () => make({})), button('', 'Play with bots', () => make({ quick: true })), row('paCode', code, button('', 'Join', go))),
      row('pgSec', row('pgSecHead', el('h3', '', 'Open rooms')), l.length ? cards : el('p', 'pgEmpty', 'Nobody is waiting right now. Make a room and drag your friends into it.')), how(K)];
  }

  // ----- the lobby -----
  function lobby() {
    const bug = V.kind === 'bug', start = button('primary paStart', 'Start', () => { if (free()) send('start'); }), n = bug ? V.seats.filter(s => s && s.uid).length : V.people.length + V.bots.length; start.dataset.k = 'start';
    const say = !V.host ? 'Waiting for ' + V.by + ' to start.' : bug ? (V.seats.some(s => !s) ? 'Bots take the empty seats.' : 'All seats taken.') : n < 2 ? 'You need somebody to beat. Bots count.' : many(n, 'player') + '. The more, the bloodier.'; if (!bug && n < 2) start.disabled = true;
    return [row('paLobby', row('', bug ? seats() : crowd(), row('paGo', V.host ? start : '', el('p', 'pgCount', say))), aside())];
  }
  function seats() {
    const team = (t, list) => row('paTeam', el('h3', '', t), ...list.map(i => {
      const s = V.seats[i], color = i === 0 || i === 3 ? 'White' : 'Black', d = row('paSeat' + (i === V.seat ? ' you' : ''), s ? face(s) : el('span', 'paFace none', '?'), row('paWho', s ? name(s.name) : el('span', 'pgCount', 'Empty seat'), el('small', '', color + ' on board ' + (i < 2 ? 1 : 2)))), acts = row('paActs'), b = (text, fn, k) => { const x = button('', text, fn); x.dataset.k = k + i; acts.append(x); return x; };
      if ((!s || s.bot) && i !== V.seat) b('Sit here', () => send('sit', { seat: i }), 'sit');
      if (V.host && (!s || s.bot)) { const l = el('select'); l.dataset.k = 'bot' + i; l.setAttribute('aria-label', 'Bot for this seat'); l.add(new Option(s ? 'No bot' : 'Add a bot', '')); for (const c of window.blCast.list) if (s && s.bot === c.id || !V.seats.some(x => x && x.bot === c.id)) l.add(new Option(c.name + ' (' + c.level.toLowerCase() + ')', c.id)); l.value = s ? s.bot : ''; l.onchange = () => send('bot', l.value ? { seat: i, bot: l.value } : { seat: i, off: true }); acts.append(l); }
      if (V.host && s && s.uid && i !== V.seat) kick(b('Remove', null, 'kick'), s);
      d.append(acts); return d;
    }));
    const rest = V.people.filter(p => !V.seats.some(s => s && s.uid === p.uid)); return row('', row('paTeams', team('Team one', [0, 2]), el('b', 'paVs', 'vs'), team('Team two', [1, 3])), rest.length ? el('p', 'pgCount', 'Watching: ' + rest.map(p => p.name).join(', ')) : '');
  }
  function kick(b, p) { b.onclick = async () => { if (await confirmDialog({ title: 'Remove ' + p.name + '?', text: 'They can\u2019t come back to this room.', ok: 'Remove', danger: true })) send('kick', { uid: p.uid }); }; b.setAttribute('aria-label', 'Remove ' + p.name); return b; }
  function crowd() {
    const g = el('div', 'paCrowd'), all = [...V.people, ...V.bots];
    for (const p of all) { const d = row('paOne' + (p.uid === V.you ? ' you' : '') + (p.away ? ' away' : ''), face(p), name(p.name)); if (V.host && p.uid !== V.you) { const x = button('toX', '\u00D7', () => send('bot', { bot: p.bot, off: true })); x.setAttribute('aria-label', 'Remove ' + p.name); if (p.uid) kick(x, p); x.dataset.k = 'x' + p.name; d.append(x); } g.append(d); }
    if (V.host && all.length < V.max) { const b = button('paOne paAdd', undefined, () => send('bot')); b.append(el('span', 'paFace none', '+'), el('span', '', 'Add a bot')); b.dataset.k = 'add'; g.append(b); }
    return row('', el('h3', 'paCount', all.length + ' of ' + V.max + ' players'), g);
  }
  function aside() {
    const s = el('aside', 'paSide'), url = location.origin + location.pathname + '#' + KINDS[V.kind].hash + '=' + V.id;
    s.append(el('h3', '', 'Invite people'), row('paKey', el('span', 'pgCount', 'Code: ' + V.id)), button('', 'Copy the link', () => copyText(url, 'Link copied. Go bother people with it.')));
    loadFriends(); for (const n of (friends || []).filter(n => !V.people.some(p => p.name === n)).slice(0, 8)) { const b = button('', 'Invite ' + n, () => { b.disabled = true; send('invite', { name: n }); setTimeout(() => { b.disabled = false; }, 8000); }); b.dataset.k = 'inv' + n; s.append(b); }
    if (V.host) {
      if (V.kind === 'bug') s.append(el('h3', '', 'Minutes each'), segment('Minutes each', [1, 2, 3, 5, 10].map(m => [m, String(m)]), V.min, m => { ui.partyMin = m; lsSet(UI_KEY, ui); send('set', { min: m }); }));
      s.append(el('h3', '', 'Who can join'), segment('Who can join', [[false, 'Link only'], [true, 'Everybody']], V.open, v => send('set', { open: v })));
    } else if (V.min) s.append(el('p', 'pgCount', many(V.min, 'minute') + ' each'));
    const b = button('paLeave', 'Leave the room', leave); s.append(b); return s;
  }
  async function loadFriends() { if (Date.now() - friendsAt < 60000) return; friendsAt = Date.now(); try { friends = (await window.__acct.api('/api/friends')).friends.map(f => f.name); draw(); } catch (e) {} }

  // ----- a reminder on every other page -----
  const pill = button('', '', visit); pill.id = 'paPill'; pill.hidden = true; document.body.append(pill);
  function drawPill() { const show = !!V && !here(); pill.hidden = !show; if (!show) return; const t = V.state === 'play' ? 'Back to ' + KINDS[V.kind].name + ': the game is running' : V.state === 'lobby' ? KINDS[V.kind].name + ' room: ' + many(V.people.length, 'player') : 'Back to ' + KINDS[V.kind].name; if (pill.textContent !== t) pill.textContent = t; }

  let who = acctName();
  setInterval(() => {
    if (who !== acctName()) { who = acctName(); friends = null; friendsAt = 0; if (V) gone(''); drawn = ''; draw(); }
    if (visible() && !(V && V.kind === kind) && acctName()) { if (want) { if (Date.now() - asked > 4000) { asked = Date.now(); window.__acct.live({ t: 'party', do: 'join', id: want }); } } else ask(); if (drawn === 'wait') draw(); }
    drawPill();
  }, 1000);

  window.blPartyRooms = { el, button, row, name, face, many, send, now, leave, room: () => V, xp: () => xp, visible: () => visible() && here(), add(k, v) { views[k] = v; }, KINDS,
    begin() {   // called by the last file of the pack
      window.blParty = {
        message: heard, playing: () => busy(),
        link() { let id = V ? V.id : want; if (!id) try { id = sessionStorage.getItem(KEEP) || ''; } catch (e) {} if (id) window.__acct.live({ t: 'party', do: 'join', id }); else if (open()) { ask(true); draw(); } }
      };
      for (const k of Object.keys(KINDS)) window.blPages[KINDS[k].hash] = id => {
        kind = k; const to = /^[A-Za-z0-9]{6}$/.test(id || '') ? id.toUpperCase() : ''; problem = '';
        closeDrawer(); root.hidden = false; html.classList.add('blpage'); drawn = '';
        if (to && !(V && V.id === to)) { if (busy()) { sure(LEAVE()).then(ok => ok ? enter(to) : visit()); } else enter(to); }
        else if (!to && V && V.kind === k) history.replaceState(null, '', '#' + KINDS[k].hash + '=' + V.id); else if (!V || V.kind !== k) ask(true);
        draw(); drawPill();
      };
      const enter = id => { if (!acctName()) return void (want = id); if (!free()) return; want = id; asked = window.__acct.live({ t: 'party', do: 'join', id }) ? Date.now() : 0; draw(); };
      new MutationObserver(() => { if (root.hidden) { drawn = ''; drawPill(); } }).observe(root, { attributes: true, attributeFilter: ['hidden'] });
      if (/^#(bughouse|royale)(=|$)/.test(location.hash)) dispatchEvent(new PopStateEvent('popstate'));   // a reload, or an invite link
      else if (window.__acct.linked()) window.blParty.link();
    } };
})();
