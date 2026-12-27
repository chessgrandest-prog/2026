// Playing people on Lichess, on this board, through Lichess's own Board API (https://lichess.org/api#tag/Board).
// The browser talks to Lichess directly: the sign-in key ("token") never goes to this site's server. It can only play games
// (scope board:play), belongs to one Blunderland player on one device, and is cancelled at Lichess when they disconnect.
// What may not happen during a game is in js/lichess-lock.js. Looking for a game starts in js/match.js.
(() => {
  'use strict';
  const HOST = 'https://lichess.org', KEY = 'blunderland.lichess', ASK = 'blunderland.li.ask', CLIENT = location.host;
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };
  const button = (text, fn, cls) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const lock = window.blLock, wait = ms => new Promise(r => setTimeout(r, ms));

  // ----- whose Lichess account. A key that belongs to another Blunderland player is never used -----
  const owner = () => +get('chessfile.sync.uid') || 0;
  let who = get(KEY);
  if (who && who.for && who.for !== owner()) forget();
  function forget() {
    const w = get(KEY) || who; who = null;
    try { localStorage.removeItem(KEY); } catch (e) {}
    if (w && w.token) fetch(HOST + '/api/token', { method: 'DELETE', keepalive: true, headers: { Authorization: 'Bearer ' + w.token } }).catch(() => {});
    window.blMatch?.draw();
  }
  const mine = () => { who = get(KEY); if (who && !who.for && owner()) { who.for = owner(); lsSet(KEY, who); } return who && who.token && (!who.for || who.for === owner()) && who.until > Date.now() ? who : null; };   // a guest who signs in keeps theirs

  const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const rand = () => b64(crypto.getRandomValues(new Uint8Array(48)));
  const back = () => location.origin + location.pathname;
  async function connect() {
    const verifier = rand(), state = rand();
    const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    try { sessionStorage.setItem(ASK, JSON.stringify({ verifier, state, t: Date.now() })); } catch (e) { return toast('This browser blocks what signing in needs.'); }
    location.href = HOST + '/oauth?' + new URLSearchParams({ response_type: 'code', client_id: CLIENT, redirect_uri: back(), scope: 'board:play', code_challenge_method: 'S256', code_challenge: challenge, state });
  }
  async function returned() {   // back from Lichess, with a one-time code in the address
    const q = new URLSearchParams(location.search); let ask = null;
    if (!q.has('state') || !q.has('code') && !q.has('error')) return;
    try { ask = JSON.parse(sessionStorage.getItem(ASK)); sessionStorage.removeItem(ASK); } catch (e) {}
    history.replaceState(null, '', location.pathname + '#play'); window.blGo('play', false);
    if (!ask || ask.state !== q.get('state') || Date.now() - ask.t > 6e5) return toast('That sign-in did not start here, so it was ignored. Try again.', { ms: 6000 });
    if (q.has('error')) return toast('Not connected. Lichess says you changed your mind.');
    try {
      const r = await fetch(HOST + '/api/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: q.get('code'), code_verifier: ask.verifier, redirect_uri: back(), client_id: CLIENT }) });
      const t = await r.json(); if (!r.ok || !t.access_token) throw 0;
      const me = await (await fetch(HOST + '/api/account', { headers: { Authorization: 'Bearer ' + t.access_token } })).json();
      who = { token: t.access_token, name: String(me.username || 'You'), until: Date.now() + (+t.expires_in || 86400) * 1000, for: owner() };
      if (!lsSet(KEY, who)) throw 0;
      if (me.title === 'BOT') { forget(); return toast('That is a bot account. Lichess only lets people play this way.', { ms: 6000 }); }
      toast('Connected as ' + who.name + ' on Lichess.'); window.blMatch?.draw();
    } catch (e) { toast('Lichess did not finish the sign-in. Try again.', { ms: 6000 }); }
  }

  // ----- talking to Lichess -----
  async function call(path, body, signal) {
    const w = mine(); if (!w) throw Object.assign(new Error('Connect your Lichess account first.'), { status: 401 });
    const r = await fetch(HOST + path, { method: body ? 'POST' : 'GET', body: body === true ? undefined : body, signal, headers: { Authorization: 'Bearer ' + w.token } });
    if (r.ok) return r;
    let text = ''; try { const e = (await r.json()).error; text = typeof e === 'string' ? e : Object.values(e).flat().join(' '); } catch (e) {}
    if (r.status === 401) { who = null; try { localStorage.removeItem(KEY); } catch (e) {} text = 'Lichess signed you out. Connect again.'; }
    if (r.status === 429) text = 'Lichess says we are asking too much. Give it a minute.';
    throw Object.assign(new Error(text || 'Lichess had a problem.'), { status: r.status });
  }
  // one JSON object per line, with an empty line every few seconds to show that the connection lives
  async function stream(path, ctl, line, body, opened) {
    const r = await call(path, body, ctl.signal), rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', quiet = 0;
    opened?.();
    const alive = () => { clearTimeout(quiet); quiet = setTimeout(() => ctl.abort(), 30000); };
    try {
      for (alive(); ;) {
        const { done, value } = await rd.read(); if (done) return;
        alive(); buf += dec.decode(value, { stream: true });
        const parts = buf.split('\n'); buf = parts.pop();
        for (const p of parts) if (p.trim()) line(JSON.parse(p));
      }
    } finally { clearTimeout(quiet); }
  }

  // ----- looking for an opponent. Closing the connection withdraws the request -----
  let hunt = null;
  async function seek(o, say) {   // say(text, over): over = the search has stopped
    stopSeek();
    const h = hunt = { ev: new AbortController(), ask: null, stopped: false }, until = Date.now() + 5 * 60000;
    const end = text => { if (hunt === h) { hunt = null; h.ev.abort(); say(text, true); } };
    try {
      const old = new Set((await (await call('/api/account/playing?nb=50')).json()).nowPlaying.map(g => g.gameId));   // games that are already going are not ours
      if (h.stopped) return;
      const event = e => {
        const g = e.type === 'gameStart' && e.game; if (!g || old.has(g.gameId) || h.found || g.source && !['lobby', 'pool'].includes(g.source) || g.compat && g.compat.board === false) return;
        h.found = true; h.ev.abort(); if (h.ask) h.ask.abort(); if (hunt === h) hunt = null;
        window.blMatch?.found(); enter(g.gameId);   // even if the search was just cancelled: the opponent is there and the clock runs
      };
      await new Promise((ok, no) => { stream('/api/stream/event', h.ev, event, null, ok).then(() => no(new Error('Lichess closed the connection.')), no).finally(() => { if (!h.found && !h.stopped) end('The connection to Lichess was lost.'); }); });
      while (!h.stopped && !h.found && Date.now() < until) {
        h.ask = new AbortController(); const t = Date.now();
        try { await stream('/api/board/seek', h.ask, () => {}, new URLSearchParams({ rated: !!o.rated, time: o.min, increment: o.inc })); }
        catch (e) { if (h.stopped || h.found) return; if (e.status) throw e; }
        await wait(Math.max(4000, 8000 - (Date.now() - t)));   // the game itself is announced on the other connection
      }
      if (!h.found && !h.stopped) end('Nobody took it in five minutes. Try another clock, or rated: that is where most people are.');
    } catch (e) { if (!h.stopped && !h.found) end(e.status ? e.message : 'Could not reach Lichess. Check your connection.'); }
  }
  function stopSeek() {
    const h = hunt; hunt = null; if (!h) return;
    h.stopped = true; if (h.ask) h.ask.abort();
    setTimeout(() => h.ev.abort(), h.ask ? 4000 : 0);   // someone may have accepted in the last moment
  }

  // ----- the game -----
  let G = null, own = false;
  const white = c => G && G.full && G.full[c === 'w' ? 'white' : 'black'];
  function nameOf(c, short) {
    const p = white(c); if (!p) return c === human ? 'You' : 'Opponent';
    const n = (p.title ? p.title + ' ' : '') + (p.name || (p.aiLevel ? 'Stockfish' : 'Anonymous'));
    return short ? n : n + (p.rating ? ' \u00B7 ' + p.rating + (p.provisional ? '?' : '') : '');
  }
  function enter(id, from) {
    if (G) G.ctl.abort();
    window.blHomeStrip.hold();   // a game against the computer waits until this one is over
    lock.set(id, from ? { from } : {});
    const g = G = { id, ctl: null, raw: [], states: [], sent: null, queue: Promise.resolve(), tries: 0, first: true };
    follow(g); draw();
  }
  async function follow(g) {
    while (G === g && !g.done) {
      g.ctl = new AbortController();
      try {
        await stream('/api/board/game/stream/' + g.id, g.ctl, m => { if (G === g) { g.tries = 0; g.lost = ''; event(g, m); } });
      } catch (e) {
        if (G !== g || g.done) return;
        if (e.status === 404 || e.status === 401) { await gone(g, e); return; }
        g.wait = e.status === 429 ? 60000 : 0;
      }
      if (G !== g || g.done) return;
      g.lost = 'Connection to Lichess lost. Getting back\u2026'; draw();
      await wait(g.wait || Math.min(10000, 500 * 2 ** g.tries++)); g.wait = 0;
    }
  }
  async function gone(g, e) {   // signed out in the middle, or not our game
    if (await check()) return;
    g.lost = e.status === 401 ? 'Lichess signed you out, so this board can\u2019t follow the game. Finish it on Lichess.' : 'This board can\u2019t open the game. Finish it on Lichess.'; draw();
  }
  function event(g, m) {
    if (m.type === 'gameFull') { g.full = m; if (g.first) setup(g); state(g, m.state); }
    else if (m.type === 'gameState') state(g, m);
    else if (m.type === 'opponentGone') { g.away = m.gone ? performance.now() + (m.claimWinInSeconds || 0) * 1000 : 0; draw(); }
  }
  function setup(g) {
    const w = mine(), c = g.full.clock || { initial: 0, increment: 0 };
    own = true;
    try { modeSel.value = 'li'; newGame(); } finally { own = false; }
    g.first = false; human = w && g.full.black.id === w.name.toLowerCase() ? 'b' : 'w';
    tc = { min: c.initial / 60000, inc: c.increment / 1000 }; ck = c.initial ? { w: c.initial, b: c.initial, inc: c.increment, side: null, t: 0, grace: 0 } : null;
    flipped = human === 'b'; g.states = [cur];
    if (cfmAbort) cfmAbort(); document.querySelectorAll('.modal:not(.blInline)').forEach(d => { d.hidden = true; });
    history.pushState(null, '', '#game'); dispatchEvent(new PopStateEvent('popstate')); closeDrawer(); update();   // from wherever they were to the board
    try { Snd.tone(660, .25); } catch (e) {}
  }
  // Lichess has the truth. Moves it does not know (and that are not on their way) are taken back, new ones are played here
  const same = (m, u) => uci(m) === u || !!m.castle && u === sqName(m.from) + sqName((m.from >> 3) * 8 + (m.castle === 'K' ? 7 : 0));   // castling may be written as king takes rook
  function state(g, s) {
    const list = s.moves ? s.moves.split(' ') : []; let n = 0;
    while (n < list.length && n < log.length && same(log[n].move, list[n])) n++;
    if (g.sent && list.length >= g.sent.n + 1) g.sent = null;
    const ahead = g.sent && n === list.length && log.length === n + 1;
    if (!ahead && log.length > n) undoPlies(log.length - n);
    const live = list.length - n === 1 && !g.catch;
    if (!ahead) for (const u of list.slice(n)) {
      const m = legalMoves.find(x => same(x, u)); if (!m) { g.lost = 'The board lost track of the game. Finish it on Lichess.'; break; }
      if (live) doMove(m, true); else pushMove(m);
    }
    g.catch = false; g.s = s;
    if (ck && !ahead) { ck.w = s.wtime; ck.b = s.btime; ck.side = list.length > 1 && s.status === 'started' ? cur.turn : null; ck.t = performance.now(); }
    if (s.expiration) g.hurry = performance.now() + s.expiration.millisToMove - s.expiration.idleMillis; else g.hurry = 0;
    if (!['created', 'started'].includes(s.status)) return finish(g, s);
    if (list.length - n > (live ? 1 : 0) || !list.length) update(); else renderClocks();   // drawing twice would cut the animation short
    draw(); setTimeout(tryPremove, 30);
  }
  function moved(m) {   // called by doMove, right after your move is on the board
    const g = G; if (!g || g.done) return;
    const s = g.sent = { n: log.length - 1, u: uci(m) };
    if (ck && log.length < 2) ck.side = null;   // Lichess starts the clocks after the first two moves
    g.hurry = 0;
    g.queue = g.queue.then(async () => {
      for (let i = 0; g === G && !g.done && g.sent === s; i++) {
        try { await call('/api/board/game/' + g.id + '/move/' + s.u, true); break; }
        catch (e) {
          if (e.status === 400) { g.sent = null; g.catch = true; premoves = []; g.ctl.abort(); toast('Lichess did not take that move.'); return; }   // the new connection brings the real position
          if (e.status === 401) return;
          await wait(e.status === 429 ? 60000 : Math.min(4000, 400 * 2 ** i));
        }
      }
      setTimeout(() => { if (g === G && g.sent === s && !g.done) g.ctl.abort(); }, 6000);   // sent but never confirmed: ask again
    });
  }
  const HOW = { mate: 'Checkmate.', stalemate: 'Stalemate.', draw: 'Draw.', insufficientMaterialClaim: 'Draw. Not enough pieces to mate.', aborted: 'The game was aborted.', noStart: 'The game never started.', cheat: 'Lichess ended the game for cheating.', variantEnd: 'Game over.', unknownFinish: 'Game over.' };
  function finish(g, s) {
    g.done = true; g.ctl.abort(); lock.clear(g.id);
    const w = s.winner && s.winner[0], l = w && (w === 'w' ? 'b' : 'w'), win = w ? ` ${colorName(w)} wins.` : '';
    if (ck) { ck.side = null; }
    result = s.status === 'resign' && l ? (l === human ? 'You resigned.' : colorName(l) + ' resigned.') + win : s.status === 'timeout' && l ? colorName(l) + ' left the game.' + win
      : s.status === 'outoftime' ? (l ? colorName(l) + ' ran out of time.' + win : 'Out of time, but nobody can mate. Draw.')
      : s.status === 'stalemate' ? 'Stalemate. The game is a draw.' : (HOW[s.status] || 'Game over.') + win;
    gen++; premoves = []; sel = null; g.s = s; update(); draw();
    if (g.full && g.full.rated && resultTag() !== '*') setTimeout(() => change(g), 2500);
    window.blHomeStrip.draw();
  }
  async function change(g) {   // what it did to the real rating
    try {
      const j = await (await fetch(HOST + '/game/export/' + g.id + '?moves=false', { headers: { Accept: 'application/json' } })).json(), d = j.players[human === 'w' ? 'white' : 'black'].ratingDiff;
      if (G === g && Number.isFinite(d)) { g.diff = d; draw(); }
    } catch (e) {}
  }
  function ended() {   // kept in the history on this device and account, for looking at it later. No rating, no XP
    if (log.length < 2) return;
    const names = playerNames(), res = resultTag(); if (res === '*') return;
    keepGame({ mode: 'li', you: human, white: names[0], black: names[1], result: res, plies: log.length, tc: { min: tc.min, inc: tc.inc }, opp: 'Lichess', pgn: logPGN(names, res), how: howEnded() || undefined, clk: moveClocks() || undefined });
  }
  // is that game over? true, false, or null when Lichess does not say. Needs no sign-in
  async function check() {
    const g = lock.game(); if (!g) return true;
    try {
      const r = await fetch(HOST + '/game/export/' + encodeURIComponent(g.id) + '?moves=false', { headers: { Accept: 'application/json' } }); if (!r.ok) return null;
      const s = (await r.json()).status, over = !!s && !['created', 'started'].includes(s);
      if (over) { lock.clear(g.id); if (G && G.id === g.id && !G.done && G.full) finish(G, { status: s, moves: '' }); }
      return over;
    } catch (e) { return null; }
  }
  const take = () => { const g = lock.game(); if (g) enter(g.id, g.from); };
  function changed() {   // another tab took the game, or finished it
    if (G && !G.done && lock.on() && !lock.mine()) { G.ctl.abort(); G.done = true; if (mode === 'li' && !over) { result = 'This game went on in another tab.'; goDone = true; update(); draw(); } }
    window.blMatch?.draw();
  }

  // ----- under the board -----
  const bar = el('div'), txt = el('span', 'liText'), acts = el('div', 'liActs'); bar.id = 'liBar'; txt.setAttribute('role', 'status'); bar.append(txt, acts);
  document.querySelector('.stage').append(bar);
  const send = (what, ok) => () => { const g = G; call('/api/board/game/' + g.id + '/' + what, true).then(() => { if (ok) toast(ok); }, e => toast(e.status ? e.message : 'Could not reach Lichess. Try again.')); };
  let shown = '';
  function draw() {
    const g = G; if (!g) return;
    const s = g.s || {}, me = human, op = me === 'w' ? 'b' : 'w', left = t => Math.max(0, Math.ceil((t - performance.now()) / 1000)), list = [];
    let text = '';
    const link = { t: 'Open on Lichess', href: HOST + '/' + g.id };
    if (g.done) {
      text = (result || '') + (g.diff != null ? ' Lichess rating ' + (g.diff > 0 ? '+' : '') + g.diff + '.' : '');
      list.push({ t: 'Another one', p: 1, f: () => window.blMatch.again() }); if (log.length) list.push({ t: 'Analyze', f: () => $('anaBtn').click() }); list.push(link);
    } else if (!g.full) { text = g.lost || 'Opening your Lichess game\u2026'; if (g.lost) list.push(link); }
    else {
      const early = log.length < 2;
      if (g.lost) { text = g.lost; list.push(link); }
      else if (s[op + 'draw']) { text = 'They offer a draw.'; list.push({ t: 'Accept', p: 1, f: send('draw/yes') }, { t: 'Decline', f: send('draw/no') }); }
      else if (s[op + 'takeback']) { text = 'They want to take a move back.'; list.push({ t: 'Allow', f: send('takeback/yes') }, { t: 'No', p: 1, f: send('takeback/no') }); }
      else if (g.away) { const n = left(g.away); text = n ? 'They left. You can claim the win in ' + n + ' s.' : 'They left.'; if (!n) list.push({ t: 'Claim the win', p: 1, f: send('claim-victory') }); }
      else if (g.hurry && cur.turn === me) text = 'Make your first move within ' + left(g.hurry) + ' s, or the game is called off.';
      else text = s[me + 'draw'] ? 'You offered a draw.' : s[me + 'takeback'] ? 'You asked to take a move back.' : (g.full.rated ? 'Rated on Lichess. This one counts.' : 'Casual on Lichess.');
      if (early) list.push({ t: 'Call it off', f: send('abort') });
      else { if (!s[op + 'draw'] && !s[me + 'draw']) list.push({ t: 'Offer draw', f: send('draw/yes') }); if (!s[op + 'takeback'] && !s[me + 'takeback']) list.push({ t: 'Take back', f: send('takeback/yes') });
        list.push({ t: 'Resign', d: 1, f: () => S.askResign ? confirmDialog({ title: 'Resign this game?', text: g.full.rated ? 'It costs you real Lichess rating.' : 'Your opponent gets the win.', ok: 'Resign', danger: true }).then(y => { if (y && G === g && !g.done) send('resign')(); }) : send('resign')() }); }
    }
    if (txt.textContent !== text) txt.textContent = text;
    txt.setAttribute('aria-live', g.away || g.hurry ? 'off' : 'polite');
    const sig = g.id + list.map(b => b.t).join('|'); if (sig === shown) return; shown = sig;
    acts.replaceChildren(...list.map(b => { if (!b.href) return button(b.t, b.f, b.p ? 'primary' : b.d ? 'liBad' : ''); const a = el('a', '', b.t); a.href = b.href; a.target = '_blank'; a.rel = 'noopener'; return a; }));
  }
  setInterval(() => { if (!G || G.done) return; lock.beat(); if (G.away || G.hurry) draw(); }, 1000);
  addEventListener('beforeunload', e => { if (G && !G.done && lock.mine()) e.preventDefault(); });

  // ----- everything that starts something else. Behind the click guard, for keys, invites and whatever comes later -----
  const only = (name, no) => { const f = window[name]; if (typeof f !== 'function') return; window[name] = function () { if (lock.on() && !own) { lock.say(); return no?.(); } return f.apply(this, arguments); }; };
  for (const n of ['resumeGame', 'anaStart', 'analyzeCurrentGame', 'analyzeRecord', 'replayRecord', 'startReview', 'anaLoadText', 'openImport', 'createGame', 'joinGame', 'resumeNet', 'battleJoin', 'battleCreate', 'altStart', 'trainEnter', 'trResume', 'trPick', 'puzEnter', 'editStart', 'openHist']) only(n);
  only('newGame', () => { modeSel.value = mode; });
  { const f = newGame; newGame = function () { if (modeSel.value === 'li' && !own) modeSel.value = lastPlay; return f.apply(this, arguments); }; }
  { const go = window.blGo; window.blGo = (page, push) => { if (lock.on() && page !== 'game') return lock.say(); return go(page, push); }; }
  { const gh = window.__ghost, f = gh.message; gh.message = m => { if (lock.on() && m.op) return; f(m); }; }   // no haunting: it could cost somebody real rating

  window.blLichess = { account: mine, connect, forget, seek, stopSeek, moved, ended, nameOf, check, take, changed, playing: () => !!G && !G.done };

  // ----- on opening the page -----
  if (lock.on() && (lock.mine() || !lock.fresh())) setTimeout(take, 0);
  returned();
})();
