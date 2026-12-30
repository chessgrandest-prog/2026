// Player lookup, the data: gets games from Chess.com, Lichess, Blunderland or a PGN file, and keeps them on this device.
// Both sites ask for one request at a time. Lichess wants a full minute of quiet after a "429 Too Many Requests", and we give both sites that.
(() => {
  'use strict';
  const STEP = 300;   // games per load
  const SITES = {cc:'Chess.com', li:'Lichess', bl:'Blunderland', file:'PGN file'};
  const TAG = {cc:'Chess.com', li:'Lichess', file:'file'};   // how saved players are named on this device
  const keyOf = p => `${p.user} (${TAG[p.site]})`;
  const gameKey = g => g.t + '|' + g.color + '|' + g.opp;
  const api = (path, method, body) => window.__acct.api(path, method, body);

  // ----- one request at a time per site -----
  const line = {}, COOL = 'blunderland.lookup.wait';
  const cool = () => { try { return JSON.parse(localStorage.getItem(COOL)) || {}; } catch (e) { return {}; } };
  const inLine = (site, fn) => line[site] = (line[site] || Promise.resolve()).catch(() => {}).then(fn);
  const stopped = signal => { if (signal && signal.aborted) throw new DOMException('Stopped', 'AbortError'); };
  const pause = (ms, signal) => new Promise((ok, no) => {
    const quit = () => { clearTimeout(t); no(new DOMException('Stopped', 'AbortError')); };
    const t = setTimeout(() => { signal?.removeEventListener('abort', quit); ok(); }, ms);
    signal?.addEventListener('abort', quit, {once:true});
  });
  const fail = text => Object.assign(new Error(text), {plain:true});
  // read(response) runs before the next request may start, so a long download counts as one request too
  function ask(site, url, {signal, say, headers} = {}, read = r => r.json()){
    return inLine(site, async () => {
      for (let tries = 0; ; tries++){
        for (let left; (left = (cool()[site] || 0) - Date.now()) > 0;){
          say?.(`${SITES[site]} asked us to slow down. Trying again in ${Math.ceil(left / 1000)} s.`);
          await pause(Math.min(1000, left), signal);
        }
        stopped(signal);
        const r = await fetch(url, {signal, headers});
        if (r.status === 429){
          try { localStorage.setItem(COOL, JSON.stringify({...cool(), [site]:Date.now() + 61e3})); } catch (e) { await pause(61e3, signal); }
          if (tries >= 2) throw fail(`${SITES[site]} is busy right now. Try again in a few minutes.`);
          continue;
        }
        if (r.status === 404 || r.status === 410) throw Object.assign(fail(`No player with that name on ${SITES[site]}.`), {missing:true});
        if (!r.ok) throw fail(`${SITES[site]} returned error ${r.status}. Try again later.`);
        return read(r);
      }
    });
  }

  // ----- opening names -----
  const APOS = /\b(Queen|King|Bird|Petrov|Alekhine|Bishop|Philidor)s\b(?= (?:Gambit|Pawn|Indian|Opening|Defen|Fianchetto|Knight|Game))/g;
  const tidy = n => (n || 'Unknown').replace(/ \d+\..*$/, '').replace(APOS, "$1's").replace(/^Ruy Lopez Opening/, 'Ruy Lopez').replace(/\bCaro Kann\b/, 'Caro-Kann').replace(/\bNimzo Indian\b/, 'Nimzo-Indian').replace(/\bOwens Def/, 'Owen Def').replace(/\s+/g, ' ').trim() || 'Unknown';
  const family = n => { n = tidy(n); return (n.split(':')[0].match(/^.*?\b(Defen[sc]e|Game|Opening|Gambit|Attack|System)\b/) || [n.split(':')[0]])[0]; };
  const slug = s => decodeURIComponent(s || '').replace(/\.\.\./g, ' ').replace(/-/g, ' ');
  const named = n => ({opening:family(n), full:tidy(n)});
  // games without an opening name: look the first moves up in the site's own list
  async function nameOpenings(games){
    const todo = games.filter(g => g.opening === 'Unknown');
    if (!todo.length) return;
    opNeed();
    await Promise.race([opJob.catch(() => {}), pause(4000)]);   // the built-in names are ready at once, the full list may take longer
    todo.forEach(g => {
      let st = initial(), hit = null;
      for (const s of LookupScan.facts(g).san.slice(0, 16)){
        const legal = genLegal(st), m = legal.find(x => normSan(toSAN(st, x, legal)) === normSan(s));
        if (!m) break;
        st = makeMove(st, m); hit = OPN.map.get(opKey(st)) || hit;
      }
      if (hit) Object.assign(g, named(hit.name));
    });
  }

  // ----- Chess.com: one file per month -----
  const CC = 'https://api.chess.com/pub/player/';
  const month = url => url.split('/').slice(-2).join('/');
  const monthOf = t => new Date(t).toISOString().slice(0, 7).replace('-', '/');
  function ccGames(list, u){
    const out = [];
    for (const g of list){
      if (g.rules !== 'chess' || !g.pgn || /^\[FEN /m.test(g.pgn) && !/^\[FEN "rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR w/m.test(g.pgn)) continue;
      const color = g.white.username.toLowerCase() === u ? 'w' : 'b', me = color === 'w' ? g.white : g.black, them = color === 'w' ? g.black : g.white;
      const res = me.result === 'win' ? 'w' : them.result === 'win' ? 'l' : 'd';
      out.push({color, res, mine:me.rating, theirs:them.rating, opp:them.username, speed:g.time_class, pgn:g.pgn, t:g.end_time * 1000,
        ...named(slug((g.pgn.match(/\[ECOUrl ".*\/openings\/([^"]+)"/) || [])[1])), end:res === 'w' ? them.result : me.result,
        url:g.url, acc:g.accuracies ? Math.round(10 * g.accuracies[color === 'w' ? 'white' : 'black']) / 10 : 0});
    }
    return out;
  }
  async function ccLoad(p, want, o){
    const base = CC + encodeURIComponent(p.user.toLowerCase());
    let months = (await ask('cc', base + '/games/archives', o)).archives.slice().reverse();
    const start = months.length;
    if (want === 'new'){ const last = p.games.length ? monthOf(p.games[0].t) : ''; months = months.filter(m => month(m) >= last).reverse(); }   // oldest first, so stopping halfway leaves no hole
    else if (p.from) months = months.filter(m => month(m) < p.from);
    else if (p.games.length){ const old = monthOf(p.games[p.games.length - 1].t); months = months.filter(m => month(m) <= old); }   // saved by the old lookup, maybe in the middle of a month
    let got = 0, i = 0;
    for (; i < months.length && (want === 'new' || got < want); i++){
      const list = ccGames((await ask('cc', months[i], o)).games, p.user.toLowerCase());
      got += merge(p, list);
      if (want !== 'new') p.from = month(months[i]);
      o.say?.(`Reading ${month(months[i])}. ${p.games.length} games so far.`, want === 'new' ? null : Math.min(1, got / want));
    }
    if (want !== 'new') p.all = i >= months.length || !start;
    return got;
  }
  async function ccInfo(p, o){
    const base = CC + encodeURIComponent(p.user.toLowerCase());
    const a = await ask('cc', base, o), s = await ask('cc', base + '/stats', o).catch(e => { if (e.name === 'AbortError') throw e; return {}; });
    const ratings = {};
    for (const k of ['bullet', 'blitz', 'rapid', 'daily']) if (s['chess_' + k]?.last) ratings[k] = {r:s['chess_' + k].last.rating, best:s['chess_' + k].best?.rating};
    return {name:(a.url || '').split('/').pop() || a.username, real:a.name || '', title:a.title || '', photo:a.avatar || '', url:a.url || '', joined:a.joined * 1000, ratings};
  }

  // ----- Lichess: one long download, newest first -----
  const LI = 'https://lichess.org/';
  const SPEEDS = 'ultraBullet,bullet,blitz,rapid,classical,correspondence';
  function liGame(g, u){
    if (g.variant !== 'standard' || !g.pgn || ['aborted', 'noStart', 'created', 'started'].includes(g.status)) return null;
    const color = (g.players.white.user?.name || '').toLowerCase() === u ? 'w' : 'b', side = c => g.players[c === 'w' ? 'white' : 'black'];
    const me = side(color), them = side(color === 'w' ? 'b' : 'w');
    return {color, res:!g.winner ? 'd' : g.winner[0] === color ? 'w' : 'l', mine:me.rating, theirs:them.rating, opp:them.user?.name || (them.aiLevel ? 'Computer level ' + them.aiLevel : 'Anonymous'),
      speed:g.speed, pgn:g.pgn, t:g.createdAt, ...named(g.opening?.name), end:g.status, url:LI + g.id, acc:me.analysis?.accuracy || 0};
  }
  async function liLoad(p, want, o){
    const u = p.user.toLowerCase(), fresh = want === 'new', n = p.games.length;
    const max = fresh ? 1000 : want, q = new URLSearchParams({max, perfType:SPEEDS, opening:true, clocks:true, evals:true, accuracy:true, pgnInJson:true});
    if (n) fresh ? q.set('since', p.games[0].t + 1) : q.set('until', p.games[n - 1].t - 1);
    const list = []; let seen = 0;
    const take = text => { if (!text.trim()) return; seen++; const g = liGame(JSON.parse(text), u); if (g) list.push(g); };
    const read = async r => {
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;){
        const {done, value} = await rd.read();
        buf += done ? dec.decode() : dec.decode(value, {stream:true});
        const rows = buf.split('\n'); buf = rows.pop();
        rows.forEach(take);
        o.say?.(`Lichess is sending games: ${seen} so far.`, fresh ? null : seen / max);
        if (done){ take(buf); return; }
      }
    };
    try { await ask('li', LI + 'api/games/user/' + encodeURIComponent(p.user) + '?' + q, {...o, headers:{Accept:'application/x-ndjson'}}, read); }
    catch (e) { if (!list.length || e.missing || fresh) throw e; merge(p, list); throw e; }   // stopped halfway: newest first, so what arrived has no holes
    if (!fresh) p.all = seen < max;
    return merge(p, list);
  }
  async function liInfo(p, o){
    const a = await ask('li', LI + 'api/user/' + encodeURIComponent(p.user), o);
    if (a.disabled) throw fail('That Lichess account is closed.');
    const ratings = {};
    for (const k of ['bullet', 'blitz', 'rapid', 'classical', 'correspondence']) if (a.perfs?.[k]?.games) ratings[k] = {r:a.perfs[k].rating, unsure:!!a.perfs[k].prov};
    return {name:a.username, real:'', title:a.title || '', photo:'', url:LI + '@/' + a.username, joined:a.createdAt, ratings};
  }

  // ----- Blunderland: the server decides who may be seen (accounts/lookup.js) -----
  async function blLoad(p, want, o){
    let got = 0;
    if (want === 'new'){ p.games = []; p.next = null; want = STEP; }
    do {
      const r = await inLine('bl', () => { stopped(o.signal); return api('/api/lookup/' + encodeURIComponent(p.user) + (p.next ? '?before=' + p.next : '')); });
      p.info = {name:r.name, real:'', title:'', photo:r.photo ? '/api/lookup/' + encodeURIComponent(r.name) + '/photo?v=' + r.photo : '', url:'', joined:r.joined,
        ratings:Object.fromEntries(['bullet', 'blitz', 'rapid', 'classical'].filter(k => r.ratings[k]).map(k => [k, {r:r.ratings[k].r, unsure:r.ratings[k].n < 5}]))};
      p.self = r.self;
      const list = r.games.map(g => {
        const w = g.color === 'w' ? r.name : g.opp, b = g.color === 'w' ? g.opp : r.name, tc = g.tc.min ? g.tc.min * 60 + (g.tc.inc ? '+' + g.tc.inc : '') : '-';
        return {color:g.color, res:g.res, mine:g.mine, theirs:g.theirs, opp:g.opp, speed:g.cls, t:g.t, opening:'Unknown', full:'Unknown', acc:0,
          end:g.left ? 'abandoned' : /#$/.test(g.moves) ? 'checkmated' : g.end || 'other', hidden:g.opp === 'Another player' || g.opp === 'Deleted player',
          pgn:`[Event "Blunderland game"]\n[Date "${new Date(g.t).toISOString().slice(0, 10).replace(/-/g, '.')}"]\n[White "${w}"]\n[Black "${b}"]\n[Result "${g.result}"]\n[TimeControl "${tc}"]\n\n${g.moves} ${g.result}\n`};
      });
      await nameOpenings(list);
      got += merge(p, list); p.next = r.next; p.all = !r.next;
      o.say?.(`${p.games.length} games so far.`, Math.min(1, got / want));
    } while (!p.all && got < want);
    return got;
  }

  // ----- a PGN file -----
  async function fromFile(file, user){
    const u = user.toLowerCase(), p = {v:2, site:'file', user, games:[], all:true, info:{name:user, ratings:{}}};
    const games = [];
    for (const pgn of (await file.text()).replace(/^\uFEFF/, '').split(/(?=^\[Event )/m)){
      const h = k => (pgn.match(new RegExp('^\\[' + k + ' "([^"]*)"', 'm')) || [])[1] || '';
      const color = h('White').toLowerCase() === u ? 'w' : h('Black').toLowerCase() === u ? 'b' : null;
      const r = h('Result'), v = h('Variant');
      if (!color || !['1-0', '0-1', '1/2-1/2'].includes(r) || (v && v !== 'Standard') || h('SetUp') === '1') continue;
      const res = r === '1/2-1/2' ? 'd' : (r === '1-0') === (color === 'w') ? 'w' : 'l';
      const tc = h('TimeControl'), [base, inc] = tc.split('+').map(Number), total = base + 40 * (inc || 0);
      const speed = !tc || !/^\d/.test(tc) ? 'unknown' : tc.includes('/') ? 'daily' : total < 180 ? 'bullet' : total < 480 ? 'blitz' : total < 1500 ? 'rapid' : 'classical';
      const over = h('Termination'), end = (over.match(/checkmate|resignation|time/i) || ['other'])[0].toLowerCase();
      const date = (h('UTCDate') || h('Date')).replace(/\./g, '-');
      games.push({color, res, speed, pgn, end, ...named(h('Opening') || slug(h('ECOUrl').split('/openings/')[1])), acc:0,
        opp:h(color === 'w' ? 'Black' : 'White') || 'Unknown', mine:+h(color === 'w' ? 'WhiteElo' : 'BlackElo') || 0, theirs:+h(color === 'w' ? 'BlackElo' : 'WhiteElo') || 0,
        t:Date.parse(date + 'T' + (h('UTCTime') || '12:00:00') + 'Z') || 0});
    }
    await nameOpenings(games);
    p.games = games.sort((a, b) => b.t - a.t);
    return p;
  }

  // ----- putting it together -----
  function merge(p, list){
    const have = new Set(p.games.map(gameKey)), add = list.filter(g => { const k = gameKey(g); return !have.has(k) && have.add(k); });
    if (add.length) p.games = [...p.games, ...add].sort((a, b) => b.t - a.t);
    return add.length;
  }
  const LOAD = {cc:ccLoad, li:liLoad, bl:blLoad}, INFO = {cc:ccInfo, li:liInfo};
  const start = (site, user) => ({v:2, site, user, games:[], all:false, info:{name:user, ratings:{}}});
  // want: how many more games, or 'new' for what was played since last time
  async function load(p, want, o = {}){
    if (INFO[p.site] && (want === 'new' || !p.games.length || !p.info.joined)){
      try { p.info = await INFO[p.site](p, o); }
      catch (e) { if (e.missing || e.name === 'AbortError' || !p.games.length) throw e; }   // the games matter more than the picture
    }
    let n;
    try { n = await LOAD[p.site](p, want === 'new' && !p.games.length ? STEP : want, o); }
    catch (e) { throw e.missing && INFO[p.site] ? fail(`${SITES[p.site]} knows ${p.info.name || p.user} but did not hand over the games. Try again later, or open a PGN file.`) : e; }
    p.at = Date.now();
    return n;
  }

  // ----- players kept on this device. Blunderland players are never kept, so someone who goes private is really gone. -----
  const db = new Promise((ok, no) => { const r = indexedDB.open('scProfiles', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  db.catch(() => {});
  const store = async (mode, fn) => { const d = await db; return new Promise((ok, no) => { const t = d.transaction('p', mode), r = fn(t.objectStore('p')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
  const parseKey = k => { const m = k.match(/^(.*) \((Chess\.com|Lichess|file)\)$/); return m && {key:k, user:m[1], site:Object.keys(TAG).find(s => TAG[s] === m[2])}; };
  const saved = async () => { try { return (await store('readonly', o => o.getAllKeys())).map(parseKey).filter(Boolean); } catch (e) { return []; } };
  const save = async p => { if (p.site === 'bl') return true; try { await store('readwrite', o => o.put(p, keyOf(p))); return true; } catch (e) { return false; } };
  const remove = key => store('readwrite', o => o.delete(key)).catch(() => {});
  async function open(site, user){   // null when this player is not on this device
    if (!TAG[site]) return null;
    try {
      const all = await saved(), hit = all.find(x => x.site === site && x.user.toLowerCase() === user.toLowerCase());
      const p = hit && await store('readonly', o => o.get(hit.key));
      if (!p) return null;
      if (!Array.isArray(p)) return p;
      return {...start(site, hit.user), games:p.map(g => ({full:g.opening, acc:0, ...g})), all:site === 'file'};   // saved by the old lookup
    } catch (e) { return null; }
  }
  window.LookupData = {SITES, STEP, start, load, fromFile, open, save, saved, remove, gameKey, nameOpenings, api, stopped};
})();
