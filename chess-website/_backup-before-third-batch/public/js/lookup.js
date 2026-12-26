// Player lookup, the page: #lookup, #lookup/<site>/<name>/<tab>.
// lookup-core.js gets the games, lookup-scan.js does the maths, copycat.js plays like the player. This file shows it all.
(() => {
  'use strict';
  const D = window.LookupData, L = window.LookupScan, html = document.documentElement, $ = id => document.getElementById(id);
  const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.flat().filter(k => k != null && k !== false)); return e; };
  const btn = (text, fn, cls) => { const b = h('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const num = n => Number(n).toLocaleString('en-US'), plural = (n, one, many) => num(n) + ' ' + (n === 1 ? one : many || one + 's');
  const date = t => t ? new Date(t).toLocaleDateString('en-US', {year:'numeric', month:'short', day:'numeric'}) : 'No date';
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const SPEED = {ultraBullet:'UltraBullet', bullet:'Bullet', blitz:'Blitz', rapid:'Rapid', classical:'Classical', daily:'Daily', correspondence:'Correspondence', untimed:'No clock', unknown:'Unknown speed'};
  const ORDER = Object.keys(SPEED), speedName = s => SPEED[s] || cap(s);
  const RES = {w:'Won', d:'Drew', l:'Lost'};
  const TABS = [['overview', 'Overview'], ['openings', 'Openings'], ['games', 'Games'], ['weaknesses', 'Weaknesses'], ['bot', 'Play their bot', 'Play your bot'], ['beat', 'How to beat them', 'How people beat you']];

  let P = null, you = false, tab = 'overview', G = [], pick = null, ctl = null, seq = 0;
  const F = {speed:'all', color:'both', range:'all', from:'', to:''};
  const who = () => { try { return window.__acct.name() || ''; } catch (e) { return ''; } };
  const S = text => L.say(text, you);
  const name = () => P.info.name || P.user;

  // ----- the page -----
  const page = h('main'); page.id = 'lookup'; page.hidden = true; page.tabIndex = -1; page.setAttribute('aria-label', 'Player lookup');
  const wrap = h('div', 'luWrap'); page.append(wrap); document.body.append(page);
  const live = h('div', 'luLive', h('span'), btn('Back to the game', () => close())); live.hidden = true;
  const front = h('section', 'luFront'), player = h('section', 'luPlayer');

  // ----- the front: who do you want to look up? -----
  const head = h('header', 'luHead', h('h1', '', 'Player lookup'), btn('Close', () => close(), 'luClose'));
  let site = 'cc';
  const siteRow = h('div', 'luSeg'); siteRow.setAttribute('role', 'group'); siteRow.setAttribute('aria-label', 'Where they play');
  for (const s of ['cc', 'li', 'bl']) siteRow.append(btn(D.SITES[s], () => { setSite(s); user.focus(); }));
  const user = h('input'); user.id = 'luUser'; user.placeholder = 'Username'; user.autocapitalize = 'none'; user.spellcheck = false; user.autocomplete = 'off'; user.maxLength = 40; user.setAttribute('aria-label', 'Username');
  const go = btn('Look up', null, 'primary'); go.type = 'submit';
  const form = h('form', 'luForm', siteRow, h('div', 'luRow', user, go));
  const msg = h('p', 'luMsg'); msg.setAttribute('role', 'status');
  const bar = h('div', 'luBar', h('i')); bar.hidden = true;
  const stopBtn = btn('Stop', () => ctl && ctl.abort()); stopBtn.hidden = true;
  const busyBox = h('div', 'luBusy', msg, bar, stopBtn);
  const file = h('input'); file.type = 'file'; file.accept = '.pgn'; file.id = 'luFile';
  const fileRow = h('label', 'luFile', 'Or type the username and open a saved PGN file ', file);
  const savedBox = h('div', 'luCard'), blBox = h('div', 'luCard');
  front.append(h('p', 'luLead', 'Find out how someone really plays, then fight a bot that plays like them. Works on you too, if you can handle it.'), form, fileRow, h('div', 'luTwo', savedBox, blBox));
  function setSite(s){
    site = s;
    ['cc', 'li', 'bl'].forEach((x, i) => siteRow.children[i].setAttribute('aria-pressed', x === s));
    user.placeholder = s === 'bl' ? 'Blunderland username' : D.SITES[s] + ' username';
  }
  form.onsubmit = e => { e.preventDefault(); const u = user.value.trim(); if (u) find(site, u, true); else user.focus(); };
  file.onchange = async () => {
    const f = file.files[0], u = user.value.trim(); file.value = '';
    if (!f) return;
    if (!u){ tell('Type the username first, so I know who is who in the file. Then choose it again.'); user.focus(); return; }
    halt(); tell('Reading the file\u2026');
    try {
      const p = await D.fromFile(f, u);
      if (!p.games.length) return tell('No games of ' + u + ' in this file. Check the spelling.');
      tell(''); if (!await D.save(p)) toast('Could not save this player on this device.');
      showPlayer(p);
    } catch (e) { tell('That file could not be read.'); }
  };
  const ME = 'blunderland.lookup.me';
  const mine = () => { try { return JSON.parse(localStorage.getItem(ME)) || {}; } catch (e) { return {}; } };
  const isMe = p => p.site === 'bl' ? !!p.self : (mine()[p.site] || '').toLowerCase() === p.user.toLowerCase();

  function tell(text, part){   // part: 0 to 1, null = busy without a number, undefined = done
    msg.textContent = text; bar.hidden = stopBtn.hidden = part === undefined;
    bar.classList.toggle('luWait', part === null); bar.firstChild.style.width = part == null ? '' : Math.round(part * 100) + '%';
  }
  async function drawFront(){
    const list = await D.saved(), my = mine();
    list.sort((a, b) => a.user.localeCompare(b.user));
    savedBox.replaceChildren(h('h2', '', 'On this device'));
    if (!list.length) savedBox.append(h('p', 'luNote', 'Players you look up are kept here, so they open right away next time.'));
    const box = h('div', 'luChips');
    for (const x of list){
      const me = (my[x.site] || '').toLowerCase() === x.user.toLowerCase();
      const del = btn('\u00D7', async () => { await D.remove(x.key); drawFront(); }, 'luDel'); del.setAttribute('aria-label', 'Delete ' + x.user);
      box.append(h('span', 'luChip', btn([x.user, ' ', h('small', '', D.SITES[x.site] + (me ? ', you' : ''))], () => find(x.site, x.user)), del));
    }
    if (list.length) savedBox.append(box);
    drawPublic();
  }
  // ----- your own setting: on the front page here, in Friends, and in a notice that every player sees once -----
  const SEEN = 'Signed-in players who type your exact username can see your name, photo, join date, ratings and finished standard online games, and play a bot that copies you. Your opponents\u2019 names are hidden from strangers.';
  const choose = async on => {
    const r = await D.api('/api/lookup', 'POST', {on});
    document.querySelectorAll('.luAllow').forEach(x => { x.checked = r.on; }); told();
    toast(r.on ? 'Other players can look you up.' : 'Nobody can look you up now. Sneaky.');
  };
  function allowBox(cls, on, more){
    const sw = h('input', 'luAllow'); sw.type = 'checkbox'; sw.checked = on;
    sw.onchange = async () => {
      sw.disabled = true;
      try { await choose(sw.checked); } catch (e) { sw.checked = !sw.checked; toast('Could not change that. Try again.'); }
      sw.disabled = false;
    };
    return h('label', cls, sw, more ? h('span', '', h('b', '', 'Let other players look me up'), more) : ' Let other players look me up');
  }
  const TOLD = 'blunderland.lookup.told', toldOnce = () => localStorage.getItem(TOLD) === who();
  function told(){ try { localStorage.setItem(TOLD, who()); } catch (e) {} }
  // Friends page
  const inFriends = allowBox('fPref', true); inFriends.hidden = true; $('frWatch').closest('label').after(inFriends);
  new MutationObserver(async () => {
    if ($('frDlg').hidden || !who()) return;
    try { const r = await D.api('/api/lookup'); inFriends.firstChild.checked = r.on; inFriends.hidden = false; } catch (e) { inFriends.hidden = true; }
  }).observe($('frDlg'), {attributes:true, attributeFilter:['hidden']});
  // the notice waits for a quiet moment: no game running and no other window open
  const notice = h('div', 'modal'); notice.id = 'luNotice'; notice.hidden = true; document.body.append(notice);
  const calm = () => !document.hidden && !inProgress() && !document.querySelector('.modal:not([hidden]):not(.blInline)');
  let asked = '';
  function showNotice(){
    const err = h('p', 'luNote'); err.setAttribute('role', 'alert');
    const pick = on => async () => { try { await choose(on); notice.hidden = true; } catch (e) { err.textContent = 'Could not save that. Try again.'; } };
    const ok = btn('Fine by me', pick(true), 'primary'), title = h('h2', '', 'Players can look you up now'); title.id = 'luNoticeTitle';
    const box = h('div', 'box', title, h('p', '', SEEN + ' Your email and sign-in details are never shown.'), h('p', '', 'You can change this any time in Friends or Player lookup.'), err, h('div', 'dlgBtns', btn('Hide me', pick(false)), ok));
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', title.id);
    notice.replaceChildren(box); notice.hidden = false; ok.focus();
  }
  addEventListener('keydown', e => { if (e.key === 'Escape' && !notice.hidden){ e.stopImmediatePropagation(); notice.hidden = true; } }, true);   // not an answer, so it comes back on the next visit
  setInterval(async () => {
    const me = who();
    if (!notice.hidden && me !== asked) notice.hidden = true;   // signed out meanwhile
    if (!me || asked === me || toldOnce() || !calm()) return;
    asked = me;
    try { const r = await D.api('/api/lookup'); if (r.told) told(); else if (who() === me){ if (calm()) showNotice(); else asked = ''; } } catch (e) {}
  }, 3000);
  async function drawPublic(){
    const kids = [h('h2', '', 'Blunderland players')], me = who();
    if (!me) kids.push(h('p', 'luNote', 'Sign in to look up players of this site by their exact username.'), btn('Sign in', () => { close(); setTimeout(() => $('acctBtn').click(), 60); }));
    else {
      kids.push(h('p', 'luNote', 'Pick Blunderland above and type their exact username.'), btn('Look up yourself', () => find('bl', me)));
      try { const r = await D.api('/api/lookup'); kids.push(allowBox('luSwitch', r.on, h('small', '', SEEN + ' Turn it off and nobody can look you up.'))); }
      catch (e) { kids.push(h('p', 'luNote', e.status === 503 ? 'Looking up Blunderland players is not switched on yet.' : 'Could not load your lookup setting.')); }
    }
    blBox.replaceChildren(...kids);
  }

  // ----- getting a player -----
  function halt(){ ctl?.abort(); ctl = null; stopJob(); if (window.Copycat) Copycat.cancel?.(); }
  const errorText = e => e.plain || e.status ? e.message : e instanceof TypeError ? 'Could not reach the site. Check your connection.' : 'Something went wrong: ' + e.message;
  async function find(s, u, fresh){
    halt(); setSite(s); user.value = u;
    const kept = await D.open(s, u);
    if (kept && kept.games.length){ showPlayer(kept, true); if (fresh || Date.now() - (kept.at || 0) > 864e5) more('new'); return; }
    front.after(busyBox);
    const p = D.start(s, u);
    if (await run(p, D.STEP) && p.games.length) showPlayer(p);
  }
  async function run(p, want){   // true when it worked, also when it was stopped with some games in hand
    const my = new AbortController(); ctl = my; go.disabled = true;
    tell('Getting games\u2026', null);
    let ok = true, note = '';
    try { await D.load(p, want, {signal:my.signal, say:(t, part = null) => { if (ctl === my) tell(t, part); }}); }
    catch (e) { ok = p.games.length > 0; note = e.name === 'AbortError' ? '' : errorText(e); }
    if (ctl !== my) return false;   // something else started meanwhile
    ctl = null; go.disabled = false;
    if (!note && !p.games.length && ok) note = 'No finished standard games found.';
    tell(note);
    if (p.games.length && !await D.save(p)) toast('Could not save this player on this device.');
    return ok;
  }
  async function more(want){
    const p = P, before = p.games.length;
    if (await run(p, want) && P === p){
      const n = p.games.length - before;
      if (!msg.textContent) tell(want === 'new' ? (n ? plural(n, 'new game') + ' since last time.' : '') : plural(n, 'older game') + ' added.');
      refresh();
    } else if (P === p) controls();
  }

  // ----- the top of a player's page -----
  const top = h('div', 'luTop'), filters = h('div', 'luFilters'), tabs = h('div', 'luTabs'), body = h('div', 'luBody');
  tabs.setAttribute('role', 'tablist'); body.setAttribute('role', 'tabpanel'); body.tabIndex = -1;
  player.append(top, tabs, filters, body);
  const put = (...kids) => body.append(...kids.filter(Boolean));

  function showPlayer(p, keepTab){
    P = p; you = isMe(p); pick = null; Object.assign(F, {speed:'all', color:'both', range:'all', from:'', to:''});
    if (!keepTab) tab = 'overview';
    front.hidden = true; player.hidden = false; top.after(busyBox);
    page.scrollTop = 0; refresh();
  }
  function showFront(){
    halt(); P = null; player.hidden = true; front.hidden = false; fileRow.after(busyBox); tell(''); address(); drawFront();
  }
  function refresh(){ L.sessions(P.games); apply(); address(); drawTop(); drawTabs(); controls(); draw(); }
  function apply(){
    const now = Date.now(), days = {30:30, 90:90, 365:365}[F.range];
    const from = F.range === 'custom' && F.from ? Date.parse(F.from + 'T00:00') : days ? now - days * 864e5 : -Infinity;
    const to = F.range === 'custom' && F.to ? Date.parse(F.to + 'T23:59:59') : Infinity;
    G = P.games.filter(g => (F.speed === 'all' || g.speed === F.speed) && (F.color === 'both' || g.color === F.color) && (from === -Infinity && to === Infinity || g.t >= from && g.t <= to));
    if (F.range === 'last100') G = G.slice(0, 100);
  }
  const filtered = () => G.length !== P.games.length;

  function wdl(t, thin){
    const b = h('div', 'luWdl' + (thin ? ' thin' : '')); b.setAttribute('role', 'img'); b.setAttribute('aria-label', `${t.w} won, ${t.d} drawn, ${t.l} lost`);
    for (const k of ['w', 'd', 'l']) if (t[k]){ const i = h('i', k); i.style.flexGrow = t[k]; if (!thin && t[k] / t.n > .07) i.textContent = Math.round(100 * t[k] / t.n) + '%'; b.append(i); }
    return b;
  }
  function drawTop(){
    const i = P.info, t = L.tally(G), pic = h('div', 'luPic', (name()[0] || '?').toUpperCase());
    if (/^https:\/\/|^\/api\//.test(i.photo || '')){ const im = new Image(); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.onload = () => pic.replaceChildren(im); im.src = i.photo; }
    const title = h('h1', '', i.title && h('span', 'luTitle', i.title), i.title ? ' ' : null, name());
    const sub = h('p', 'luSub', D.SITES[P.site], i.joined ? ' \u00B7 joined ' + date(i.joined) : null, you ? ' \u00B7 this is you' : null);
    if (/^https:\/\/(www\.)?(chess\.com|lichess\.org)\//.test(i.url || '')){ const a = h('a', '', 'profile'); a.href = i.url; a.target = '_blank'; a.rel = 'noopener'; sub.append(' \u00B7 ', a); }
    let R = ORDER.filter(k => i.ratings[k]).map(k => [k, i.ratings[k]]);
    if (!R.length) R = ORDER.map(k => [k, P.games.find(g => g.speed === k && g.mine)]).filter(x => x[1]).map(([k, g]) => [k, {r:g.mine}]);
    const chips = h('div', 'luRatings', R.map(([k, r]) => h('div', '', h('span', '', speedName(k)), h('b', '', num(r.r) + (r.unsure ? '?' : '')), r.best > r.r ? h('small', '', 'best ' + num(r.best)) : null)));
    const acts = h('div', 'luActs',
      btn(you ? 'Play a bot that plays like you' : 'Play a bot that plays like them', () => setTab('bot'), 'primary luStar'),
      btn(you ? 'How people beat you' : 'How to beat them', () => setTab('beat')));
    const small = h('div', 'luSmall', btn('Look up someone else', showFront));
    if (P.site !== 'bl') small.append(btn(you ? 'This is not me' : 'This is me', () => {
      const m = mine(); if (you) delete m[P.site]; else m[P.site] = P.user;
      try { localStorage.setItem(ME, JSON.stringify(m)); } catch (e) {}
      you = !you; refresh();
    }));
    top.replaceChildren(
      h('div', 'luId', pic, h('div', '', title, sub), small), chips,
      h('div', 'luRecord', h('p', '', h('b', '', plural(t.n, 'game')), ': ', `${num(t.w)} won, ${num(t.d)} drawn, ${num(t.l)} lost`, filtered() ? ' (with the filters below)' : ''), t.n ? wdl(t) : null), acts);
  }
  function drawTabs(){
    tabs.replaceChildren(...TABS.map(([id, t, t2]) => { const b = btn(you && t2 || t, () => setTab(id)); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', id === tab); return b; }));
    const on = tabs.querySelector('[aria-selected=true]'); if (on) tabs.scrollLeft = on.offsetLeft - 30;
  }
  tabs.addEventListener('keydown', e => {
    const d = {ArrowRight:1, ArrowLeft:-1}[e.key]; if (!d) return;
    const i = TABS.findIndex(t => t[0] === tab); setTab(TABS[(i + d + TABS.length) % TABS.length][0]); tabs.querySelector('[aria-selected=true]').focus(); e.preventDefault();
  });
  function setTab(id, set){ if (tab !== id) stopJob(); tab = id; pick = set || null; address(); drawTabs(); controls(); draw(); if (page.scrollTop > tabs.offsetTop) page.scrollTop = tabs.offsetTop - 70; }

  function select(label, list, value, fn){
    const s = h('select'); s.setAttribute('aria-label', label);
    for (const [v, t] of list) s.append(new Option(t, v, false, v === value));
    s.onchange = () => fn(s.value); return s;
  }
  function controls(){
    const speeds = [...L.group(P.games, g => g.speed)].sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
    const set = (k, v) => { F[k] = v; pick = null; stopJob(); apply(); drawTop(); controls(); draw(); };
    const kids = [
      select('Time control', [['all', 'All time controls'], ...speeds.map(([s, l]) => [s, `${speedName(s)} (${num(l.length)})`])], F.speed, v => set('speed', v)),
      select('Color', [['both', 'Both colors'], ['w', 'As White'], ['b', 'As Black']], F.color, v => set('color', v)),
      select('Dates', [['all', 'All dates'], ['last100', 'Last 100 games'], ['30', 'Last 30 days'], ['90', 'Last 3 months'], ['365', 'Last year'], ['custom', 'Pick dates']], F.range, v => set('range', v))];
    if (F.range === 'custom') for (const k of ['from', 'to']){ const i = h('input'); i.type = 'date'; i.value = F[k]; i.setAttribute('aria-label', k === 'from' ? 'From' : 'To'); i.onchange = () => set(k, i.value); kids.push(h('label', 'luDate', k === 'from' ? 'From' : 'to', i)); }
    if (F.speed !== 'all' || F.color !== 'both' || F.range !== 'all') kids.push(btn('Clear', () => { Object.assign(F, {speed:'all', color:'both', range:'all', from:'', to:''}); set('from', ''); }));
    const old = P.games[P.games.length - 1], span = h('span', 'luSpan', plural(P.games.length, 'game') + ' loaded' + (old && old.t ? ', back to ' + date(old.t) : ''));
    kids.push(h('span', 'luGap'), span);
    if (P.site !== 'file'){
      if (!P.all) kids.push(btn('Load 300 more', () => more(D.STEP)), btn('Load 1,000 more', () => more(1000)));
      kids.push(btn('Update', () => more('new')));
    }
    if (ctl) for (const k of kids) if (k.tagName === 'BUTTON' && /^(Load|Update)/.test(k.textContent)) k.disabled = true;
    filters.replaceChildren(...kids);
    filters.hidden = tab === 'bot';
  }

  // ----- shared pieces -----
  const card = (title, ...kids) => h('section', 'luCard', title && h('h2', '', title), ...kids);
  const note = t => h('p', 'luNote', t);
  const few = n => note(P.all ? `Not enough games for this yet (${n}).` : `Not enough games for this yet (${n}). Load more above.`);
  // a list of groups with their results. Clicking one shows those games
  function rows(map, {order, limit = 12, min = 1, label = x => x} = {}){
    let list = [...map].filter(x => x[1].length >= min);
    list.sort(order ? (a, b) => order.indexOf(a[0]) - order.indexOf(b[0]) : (a, b) => b[1].length - a[1].length);
    const box = h('div', 'luRows'), cut = list.length - limit;
    const add = part => { for (const [k, games] of part){
      const t = L.tally(games), b = btn([h('span', 'n', label(k)), h('span', 'c', `${num(t.n)}`), wdl(t, true), h('span', 's', L.pct(t.score))], () => setTab('games', {title:label(k), games}), 'luR');
      b.title = `${t.w} won, ${t.d} drawn, ${t.l} lost`; box.append(b);
    } };
    add(list.slice(0, limit));
    if (cut > 0) box.append(btn(`Show ${cut} more`, e => { e.target.remove(); add(list.slice(limit)); }, 'luMore'));
    return list.length ? box : note('No games for this.');
  }
  const key = () => h('p', 'luKey', h('i', 'w'), 'won ', h('i', 'd'), 'drawn ', h('i', 'l'), 'lost. The last number is the score: wins plus half the draws.');
  const SURE = {strong:'Very sure', clear:'Sure', hint:'Hint, could be luck'};
  function finding(f){
    const b = f.games && btn('See the games', () => setTab('games', {title:f.text.replace(/^(They|You) score \d+% /, '').replace(/\.$/, ''), games:f.games}), 'luLink');
    return h('div', 'luFind ' + (f.good ? 'good' : 'bad'), h('b', '', f.text), h('p', '', f.detail), h('div', 'luFoot', h('small', 'luSure ' + f.sure, SURE[f.sure]), b));
  }

  // ----- facts: plain counts, only shown with enough games behind them -----
  function factList(x){
    const out = [], p = (a, b) => L.pct(a / b), add = (ok, text) => { if (ok) out.push(S(text)); };
    const w = L.tree(G, 'w', 1), m = L.kids(w)[0];
    add(w.games.length >= 15 && m, `{They} open with 1. ${m?.san} in ${p(m?.games.length, w.games.length)} of {their} ${w.games.length} games as White.`);
    add(x.leads >= 10, `{They} got at least 3 points of material ahead in ${x.leads} games and won ${x.leadsKept} of them (${p(x.leadsKept, x.leads)}).`);
    add(x.behind >= 10, `{They} fell at least 3 points behind in ${x.behind} games and still saved ${x.saved} (${x.turned} wins).`);
    add(x.lost >= 10 && x.lostOnTime, `${x.lostOnTime} of {their} ${x.lost} losses were on time (${p(x.lostOnTime, x.lost)}).`);
    add(x.aheadOnTime >= 3, `${x.aheadOnTime} times {they} lost on time while ahead on material. Painful.`);
    add(x.timed >= 15, `{Their} clock ran low in ${x.low} of ${x.timed} timed games (${p(x.low, x.timed)}).`);
    add(x.lost >= 10 && x.quickLoss >= 3, `${x.quickLoss} of {their} ${x.lost} losses were over within 20 moves.`);
    add(x.backRank >= 3, `{They} got mated along {their} own back rank ${x.backRank} times.`);
    add(x.castleN >= 20, `{They} castled short in ${p(x.castleShort, x.castleN)} and long in ${p(x.castleLong, x.castleN)} of ${x.castleN} games that went past move 15${x.castleMove ? `, usually by move ${x.castleMove}` : ''}.`);
    add(x.acc, `Average accuracy: ${x.acc?.avg.toFixed(1)}% over ${x.acc?.n} games that were analyzed on ${D.SITES[P.site]}.`);
    add(x.n >= 10, `Longest winning streak: ${x.bestRun}. Longest losing streak: ${x.worstRun}.`);
    add(x.bestWin, `Best win: against ${x.bestWin?.opp} (${x.bestWin?.theirs}) on ${date(x.bestWin?.t)}.`);
    add(x.worstLoss && x.worstLoss.mine - x.worstLoss.theirs >= 100, `Most embarrassing loss: against ${x.worstLoss?.opp}, rated ${x.worstLoss?.mine - x.worstLoss?.theirs} points lower.`);
    return out;
  }

  // ----- Overview -----
  function overview(){
    const f = L.findings(G, {you}), bad = f.filter(x => !x.good).slice(0, 5), good = f.filter(x => x.good).slice(0, 5);
    const col = (title, list, none) => card(title, list.length ? list.map(finding) : note(none));
    const none = G.length < 60 ? 'Nothing solid yet. This needs more games: ' + (P.all ? 'this is all there is.' : 'load more above.') : 'Nothing stands out enough to be sure.';
    put(h('div', 'luTwo', col(you ? 'Where you struggle' : 'Where they struggle', bad, none), col(you ? 'Where you shine' : 'Where they shine', good, none)),
      note('Each line compares those games with the rest and takes the opponents\u2019 ratings into account. It only shows up when plain luck is unlikely.'));
    const facts = factList(L.habits(G));
    put(card('Worth knowing', facts.length ? h('ul', 'luFacts', facts.map(t => h('li', '', t))) : few(G.length)), graph(),
      h('div', 'luTwo', card('By time control', rows(L.group(G, g => g.speed), {order:ORDER, label:speedName})), card('By color', rows(L.group(G, g => g.color), {order:['w', 'b'], label:c => c === 'w' ? 'As White' : 'As Black'})),
        card('By opponent strength', rows(L.group(G, L.by.strength), {order:['Higher rated (50+)', 'Similar rating', 'Lower rated (50+)']})), card('Most played opponents', rows(L.group(G.filter(g => !g.hidden), g => g.opp), {limit:6, min:2}))), key());
  }

  // ----- the rating graph: one speed at a time, so there is one line and one scale -----
  let graphSpeed = '';
  function graph(){
    const by = L.group(G.filter(g => g.mine && g.t), g => g.speed), list = [...by].filter(x => x[1].length >= 5).sort((a, b) => b[1].length - a[1].length);
    if (!list.length) return card('Rating', few(G.length));
    if (!by.has(graphSpeed) || by.get(graphSpeed).length < 5) graphSpeed = list[0][0];
    const box = h('div', 'luGraph'), out = card('Rating');
    if (list.length > 1){
      const seg = h('div', 'luSeg'); list.forEach(([s]) => { const b = btn(speedName(s), () => { graphSpeed = s; out.replaceWith(graph()); }); b.setAttribute('aria-pressed', s === graphSpeed); seg.append(b); }); out.append(seg);
    }
    const all = by.get(graphSpeed).slice().sort((a, b) => a.t - b.t);
    let pts = all;
    if (all.length > 240){ const d = new Map(); for (const g of all) d.set(new Date(g.t).toDateString(), g); pts = [...d.values()]; }   // many games: the last one of each day
    if (pts.length < 2) pts = all;
    const W = 1000, H = 240, l = 46, r = 12, tp = 12, b = 26, ys = pts.map(g => g.mine);
    let lo = Math.min(...ys), hi = Math.max(...ys); const step = [10, 20, 25, 50, 100, 200, 500].find(s => (hi - lo) / s <= 4) || 1000;
    lo = Math.floor(lo / step) * step; hi = Math.max(lo + step, Math.ceil(hi / step) * step);
    const draw = () => {
      const w = Math.max(280, box.clientWidth || W), t0 = pts[0].t, t1 = Math.max(t0 + 1, pts[pts.length - 1].t);
      const X = t => l + (w - l - r) * (t - t0) / (t1 - t0), Y = v => tp + (H - tp - b) * (hi - v) / (hi - lo);
      let s = `<svg viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" aria-hidden="true">`;
      for (let v = lo; v <= hi; v += step) s += `<line class="grid" x1="${l}" x2="${w - r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
      const n = w < 500 ? 2 : 4; for (let i = 0; i <= n; i++){ const t = t0 + (t1 - t0) * i / n; s += `<text x="${X(t)}" y="${H - 6}" text-anchor="${i ? i === n ? 'end' : 'middle' : 'start'}">${date(t)}</text>`; }
      s += `<path d="M${pts.map(g => X(g.t).toFixed(1) + ' ' + Y(g.mine).toFixed(1)).join('L')}"/><line class="cross" y1="${tp}" y2="${H - b}" hidden/><circle r="4.5" hidden/></svg>`;
      box.innerHTML = s;   // numbers and dates only
      const tip = h('div', 'luTip'); tip.hidden = true; box.append(tip);
      const cross = box.querySelector('.cross'), dot = box.querySelector('circle');
      const at = i => { const g = pts[i], x = X(g.t); for (const e of [cross, dot]) e.removeAttribute('hidden'); cross.setAttribute('x1', x); cross.setAttribute('x2', x); dot.setAttribute('cx', x); dot.setAttribute('cy', Y(g.mine));
        tip.replaceChildren(h('b', '', num(g.mine)), ' ' + date(g.t)); tip.hidden = false; tip.style.left = Math.min(w - 150, Math.max(0, x - 70)) + 'px'; };
      box.onpointermove = e => { const x = e.clientX - box.getBoundingClientRect().left; let best = 0; pts.forEach((g, i) => { if (Math.abs(X(g.t) - x) < Math.abs(X(pts[best].t) - x)) best = i; }); at(best); };
      box.onpointerleave = () => { tip.hidden = true; for (const e of [cross, dot]) e.setAttribute('hidden', ''); };
    };
    const first = all[0], last = all[all.length - 1], peak = all.reduce((a, g) => g.mine > a.mine ? g : a);
    const months = [...L.group(all, g => new Date(g.t).toLocaleDateString('en-US', {year:'numeric', month:'long'}))].reverse();
    out.append(note(`${speedName(graphSpeed)}: from ${num(first.mine)} to ${num(last.mine)} over ${plural(all.length, 'game')}. Highest: ${num(peak.mine)} on ${date(peak.t)}.`), box,
      h('details', '', h('summary', '', 'Show as a table'), h('table', 'luTable', h('tr', '', h('th', '', 'Month'), h('th', '', 'Games'), h('th', '', 'Rating at the end')), months.map(([m, l]) => h('tr', '', h('td', '', m), h('td', '', num(l.length)), h('td', '', num(l[l.length - 1].mine)))))));
    requestAnimationFrame(draw);
    new ResizeObserver((e, o) => { if (!box.isConnected) return o.disconnect(); if (box.firstChild && +box.firstChild.getAttribute('width') !== Math.max(280, box.clientWidth)) draw(); }).observe(box);
    return out;
  }

  // ----- Openings -----
  let opColor = 'w', path = [];
  const boardOf = (san, flip) => {
    let b = 'rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR'.split(''), last = null;
    L.walk(san, (x, m) => { b = x.slice(); last = m; });
    const box = h('div', 'pvBoard luBoard'); box.setAttribute('role', 'img'); box.setAttribute('aria-label', san.length ? 'Position after ' + L.lineText(san) : 'Starting position');
    for (let k = 0; k < 64; k++){ const i = flip ? 63 - k : k, q = h('span', 'sq ' + (((i >> 3) + i) & 1 ? 'dk' : 'lt') + (last && (i === last.from || i === last.to) ? ' last' : '')); if (b[i] !== '.') q.append(pieceEl(b[i])); box.append(q); }
    return box;
  };
  function openings(){
    if (F.color !== 'both') opColor = F.color;
    const seg = h('div', 'luSeg'), side = G.filter(g => g.color === opColor);
    if (F.color === 'both') for (const [c, t] of [['w', 'As White'], ['b', 'As Black']]){ const b = btn(t, () => { opColor = c; path = []; draw(); }); b.setAttribute('aria-pressed', c === opColor); seg.append(b); }
    const list = L.findings(G, {you}).filter(f => f.area === 'opening' && (!f.color || f.color === opColor));
    const tree = h('div');
    put(seg, list.length ? h('div', 'luTwo', list.slice(0, 4).map(finding)) : null, h('div', 'luTwo wideL', card(you ? 'Your moves, one by one' : 'Their moves, one by one', tree), card('Openings', side.length ? rows(L.group(side, g => g.opening), {limit:14}) : few(0), key())), scoutCard());
    const root = L.tree(side, opColor, 24);
    const show = () => {
      let n = root; for (const m of path){ if (!n.kids.has(m)) break; n = n.kids.get(m); }
      path = L.line(n);
      const theirs = (n.ply % 2 === 0) === (opColor === 'w'), kids = L.kids(n), full = n.games.length && L.group(n.games, g => g.full);
      const top = full && [...full].sort((a, b) => b[1].length - a[1].length)[0][0];
      const nav = h('div', 'luNav', btn('Start', () => { path = []; show(); }), btn('Back', () => { path = path.slice(0, -1); show(); }), btn('Open in Analysis', () => analyze(null, path)));
      nav.children[0].disabled = nav.children[1].disabled = !path.length;
      const moves = h('div', 'luRows');
      for (const k of kids.slice(0, 8)){
        const t = L.tally(k.games), b = btn([h('span', 'n', (n.ply % 2 ? (n.ply >> 1) + 1 + '\u2026 ' : n.ply / 2 + 1 + '. ') + k.san), h('span', 'c', L.pct(t.n / n.games.length)), wdl(t, true), h('span', 's', L.pct(t.score))], () => { path = L.line(k); show(); }, 'luR');
        b.title = `${plural(t.n, 'game')}: ${t.w} won, ${t.d} drawn, ${t.l} lost`; moves.append(b);
      }
      tree.replaceChildren(h('div', 'luTree', boardOf(path, opColor === 'b'), h('div', '',
        h('p', 'luLine', path.length ? L.lineText(path) : 'Click a move to follow it.'), path.length && top !== 'Unknown' ? note(top) : null,
        h('p', 'luAsk', !kids.length ? 'No more moves in these games.' : theirs ? `What ${you ? 'you play' : name() + ' plays'} here (${plural(n.games.length, 'game')}):` : `What opponents play here (${plural(n.games.length, 'game')}):`),
        moves, nav, n.games.length && path.length ? btn('See these games', () => setTab('games', {title:L.lineText(path), games:n.games}), 'luLink') : null)));
    };
    show();
  }

  // ----- Games -----
  function games(){
    const f = {res:'all', q:''}, base = pick ? pick.games.filter(g => G.includes(g)) : G, list = h('div', 'luGames'), count = h('p', 'luNote');
    if (pick) put(h('div', 'luPick', h('span', '', 'Showing: ', h('b', '', pick.title)), btn('Show all games', () => setTab('games'))));
    const q = h('input'); q.placeholder = 'Search opponent or opening'; q.setAttribute('aria-label', q.placeholder); q.type = 'search';
    q.oninput = () => { f.q = q.value.trim().toLowerCase(); fill(); };
    put(h('div', 'luRow', q, select('Result', [['all', 'All results'], ['w', 'Won'], ['d', 'Drawn'], ['l', 'Lost']], 'all', v => { f.res = v; fill(); })), count, list);
    const row = g => {
      const x = L.facts(g), b = btn('Analyze', () => analyze(g));
      return h('div', 'luG ' + g.res, h('b', 'r', RES[g.res]), h('div', '', h('span', 'o', (g.color === 'w' ? 'White' : 'Black') + ' vs ' + g.opp, g.theirs ? h('small', '', ` (${g.theirs})`) : null), h('small', '', [g.full === 'Unknown' ? null : g.full, speedName(g.speed), plural(x.moves, 'move'), END[g.end], g.acc ? g.acc + '% accuracy' : null, date(g.t)].filter(Boolean).join(' \u00B7 '))), b);
    };
    function fill(){
      const hit = base.filter(g => (f.res === 'all' || g.res === f.res) && (!f.q || (g.opp + ' ' + g.full).toLowerCase().includes(f.q)));
      count.textContent = hit.length ? plural(hit.length, 'game') + ', newest first' : 'No games match.';
      list.replaceChildren(); let at = 0;
      const add = () => { hit.slice(at, at += 40).forEach(g => list.append(row(g))); if (at < hit.length) list.append(btn(`Show ${Math.min(40, hit.length - at)} more`, e => { e.target.remove(); add(); }, 'luMore')); };
      add();
    }
    fill();
  }
  const END = {mate:'checkmate', checkmated:'checkmate', checkmate:'checkmate', resign:'resignation', resigned:'resignation', resignation:'resignation', timeout:'time', outoftime:'time', time:'time',
    stalemate:'stalemate', agreed:'draw agreed', draw:'draw', repetition:'repetition', insufficient:'too few pieces', '50move':'50-move rule', timevsinsufficient:'time, but too few pieces', abandoned:'left the game', insufficientMaterialClaim:'too few pieces'};

  // ----- Weaknesses -----
  function weaknesses(){
    const x = L.habits(G), bad = L.findings(G, {you}).filter(f => !f.good);
    if (bad.length) put(h('div', 'luTwo', bad.slice(0, 6).map(finding)));
    put(missCard());
    const block = (title, map, o, extra) => card(title, map.size ? rows(map, o) : note('No games for this.'), extra);
    const lost = G.filter(g => g.res === 'l');
    const ways = L.group(lost, g => END[g.end] ? 'By ' + END[g.end] : L.facts(g).mate ? 'By checkmate' : 'Other');
    const count = (map, total) => { const t = h('table', 'luTable'); for (const [k, l] of [...map].sort((a, b) => b[1].length - a[1].length)) t.append(h('tr', '', h('td', '', k), h('td', '', num(l.length)), h('td', '', L.pct(l.length / total)))); return t; };
    const pace = x.pace.some(v => v != null) && h('table', 'luTable', ['Moves 1 to 10', 'Moves 11 to 30', 'Move 31 on'].map((t, i) => x.pace[i] == null ? null : h('tr', '', h('td', '', t), h('td', '', x.pace[i].toFixed(1) + ' s per move'))));
    const loss = x.checked >= 3 && x.loss.some(Boolean) && h('table', 'luTable', h('tr', '', h('th', '', 'Part of the game'), h('th', '', 'Chances lost per move'), h('th', '', 'Blunders')), ['Moves 1 to 10', 'Moves 11 to 30', 'Move 31 on'].map((t, i) => x.loss[i] && h('tr', '', h('td', '', t), h('td', '', x.loss[i].avg.toFixed(1) + '%'), h('td', '', `${x.loss[i].blunders} in ${num(x.loss[i].moves)} moves`))));
    const thrown = x.thrown.length >= 3 && btn(`See ${x.thrown.length} winning positions that got away`, () => setTab('games', {title:'at least 3 points ahead, but not won', games:x.thrown}), 'luLink');
    put(h('div', 'luTwo',
      card(you ? 'How you lose' : 'How they lose', lost.length ? count(ways, lost.length) : note('No losses here. Suspicious.'), thrown),
      block('By game length', L.group(G, L.by.length), {order:['Up to 20 moves', '21 to 40 moves', 'Over 40 moves']}),
      block('Endgames', L.group(G, L.by.ends), {}, note('Games that got down to two pieces or fewer besides kings and pawns.')),
      block('Queens on or off', L.group(G, L.by.queens), {}),
      block('Castling', L.group(G, L.by.castled), {order:['Castled short', 'Castled long', 'Never castled']}),
      block('King positions', L.group(G, L.by.sides), {}),
      L.group(G, L.by.clock).size ? block('Clock trouble', L.group(G, L.by.clock), {}, note('Short of time means under a tenth of the starting time, or under 10 seconds.')) : null,
      pace ? card('Speed', pace) : null,
      loss ? card('Mistakes by part of the game', loss, note(`From ${x.checked} games that were already analyzed on Lichess.`)) : null,
      L.group(G, L.by.mood).size ? block('Mood: the next game within an hour', L.group(G, L.by.mood), {order:['Right after a win', 'Right after a draw', 'Right after a loss']}) : null,
      L.group(G, L.by.stamina).size ? block('Stamina: games in a row', L.group(G, L.by.stamina), {order:['Games 1 to 3 in a row', 'Games 4 to 6 in a row', 'Game 7 or later in a row']}) : null,
      block('Time of day (your time)', L.group(G, L.by.hour), {order:['Morning (6 to 12)', 'Afternoon (12 to 18)', 'Evening (18 to 24)', 'Night (0 to 6)']}),
      block('Day of the week', L.group(G, L.by.day), {order:['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']})), key());
  }

  // ----- the engine: one job at a time, and never while a game is on -----
  let job = null;
  function stopJob(){ if (!job) return; job.off = true; job = null; Eng.stop(); }
  function startJob(){
    if (inProgress()){ toast('Finish your game first. The engine can only do one thing at a time, and this would be cheating anyway.'); return null; }
    stopJob(); Copycat?.cancel?.();
    if (AN){ AN.reviewing = false; clearTimeout(AN.timer); }
    return job = {off:false};
  }
  const think = (st, time = 300) => new Promise(done => {
    const end = termInfo(st); if (end) return done({ev:end, over:true});
    let last = null, over = false;
    const finish = () => { if (over) return; over = true; clearTimeout(timer); const x = last && last.lines[0]; done(x && x.pv[0] ? {ev:lineEv(x, st.turn), best:x.pv[0]} : null); };
    const timer = setTimeout(finish, time * 4 + 5000);
    Eng.go(toFen(st), {depth:14, time, multipv:1}, i => { last = i; }, finish);
  });
  function replay(san, visit){   // with the site's own rules, for the engine
    let st = initial();
    for (let ply = 0; ply < san.length; ply++){
      const legal = genLegal(st), want = normSan(san[ply]), m = legal.find(x => sqName(x.to) === want.replace(/[QRBN]$/, '').slice(-2) || x.castle ? normSan(toSAN(st, x, legal)) === want : false);
      if (!m) return; const next = makeMove(st, m); if (visit(st, m, ply, next) === false) return; st = next;
    }
  }
  function progress(box, text, part, stop){
    const b = h('div', 'luBar', h('i')); b.firstChild.style.width = Math.round(part * 100) + '%';
    if (box.dataset.on) { box.children[0].textContent = text; box.children[1].firstChild.style.width = b.firstChild.style.width; return; }
    box.dataset.on = 1; box.replaceChildren(h('p', 'luNote', text), b, btn('Stop', stop));
  }

  // opening moves they repeat although the engine dislikes them
  async function scout(p, all, box, me){
    const spots = new Map();
    for (const g of all) replay(L.facts(g).san.slice(0, 30), (st, m, ply, next) => {
      if (st.turn !== g.color) return;
      const k = toFen(st).split(' ').slice(0, 4).join(' ') + uci(m), x = spots.get(k) || {st, m, next, ply, color:g.color, n:0, line:L.facts(g).san.slice(0, ply), san:L.facts(g).san[ply]};
      x.n++; spots.set(k, x);
    });
    const common = [...spots.values()].filter(x => x.n >= 3).sort((a, b) => b.n - a.n).slice(0, 60), weak = [];
    for (let i = 0; i < common.length; i++){
      const x = common[i]; progress(box, `Checking opening position ${i + 1} of ${common.length}\u2026`, i / common.length, () => { stopJob(); draw(); });
      const drop = async t => { const a = await think(x.st, t); if (me.off) return null; const b = await think(x.next, t); if (me.off || !a || !b) return null;
        return {d:a.best === uci(x.m) ? 0 : povWin(a.ev, x.color) - povWin(b.ev, x.color), best:a.best, reply:b.best}; };
      let r = await drop(300); if (me.off) return null;
      if (r && r.d >= 7){ r = await drop(1200); if (me.off) return null; }   // a second, longer look before accusing anyone
      if (r && r.d >= 8) weak.push({line:x.line, san:x.san, n:x.n, color:x.color, drop:Math.round(r.d), best:uciToSan(x.st, r.best), reply:r.reply ? uciToSan(x.next, r.reply) : ''});
    }
    weak.sort((a, b) => b.drop * b.n - a.drop * a.n);
    p.scout = {weak:weak.slice(0, 12), checked:common.length, games:all.length, filter:filterText()};
    return p.scout;
  }
  const filterText = () => [F.speed !== 'all' && speedName(F.speed), F.color !== 'both' && (F.color === 'w' ? 'as White' : 'as Black'), F.range !== 'all' && 'chosen dates'].filter(Boolean).join(', ');
  function weakRow(x){
    return h('div', 'luFind bad', h('b', '', S(`As ${x.color === 'w' ? 'White' : 'Black'}${x.line.length ? ' after ' + L.lineText(x.line) : ''}, {they} play ${x.san}.`)),
      h('p', '', `${x.n} times, giving away about ${x.drop}% winning chances. Better: ${x.best}.${x.reply ? ` Best answer: ${x.reply}.` : ''}`),
      h('div', 'luFoot', btn('Show position', () => analyze(null, x.line, x.color), 'luLink')));
  }
  function jobCard(title, text, label, fn, result){
    const box = h('div', 'luJob'), out = card(title, note(text), box);
    const start = btn(label, async () => {
      const me = startJob(); if (!me) return;
      const p = P; box.removeAttribute('data-on');
      try { await fn(box, me, p); } catch (e) { if (!me.off) toast('The engine stopped. Try again.'); }
      if (job === me) job = null;
      if (!me.off){ await D.save(p); if (P === p) draw(); }
    });
    box.append(start);
    if (result) out.append(...result);
    return out;
  }
  function scoutCard(){
    const s = P.scout;
    return jobCard('Repeated opening mistakes', S('The engine checks the positions {they} reach again and again, and finds the bad habits. This takes a minute or two.'), s ? 'Check again' : 'Check the openings', (box, me, p) => scout(p, G, box, me),
      s && [note(`Checked ${plural(s.checked, 'position')} that came up at least 3 times in ${plural(s.games, 'game')}${s.filter ? ' (' + s.filter + ')' : ''}.`), ...(s.weak.length ? s.weak.slice(0, 8).map(weakRow) : [note(S('No repeated opening mistakes found. Annoyingly solid.'))])]);
  }

  // big mistakes in recent games: what kind, when, and what was better
  const VAL = {P:1, N:3, B:3, R:5, Q:9, K:0}, NAMES = {P:'pawn', N:'knight', B:'bishop', R:'rook', Q:'queen'};
  const wins = (st, u) => {   // does this capture simply win a piece? Returns the piece
    if (!u) return null; const m = genLegal(st).find(x => uci(x) === u), t = m && st.b[m.to];
    if (!t || t === '.' || VAL[t.toUpperCase()] < 3) return null;
    const after = makeMove(st, m), back = genLegal(after).some(x => x.to === m.to);
    return !back || VAL[t.toUpperCase()] > VAL[m.piece.toUpperCase()] ? t.toUpperCase() : null;
  };
  const KIND = {missmate:'Missed a forced checkmate', getmated:'Walked into a forced checkmate', hang:'Left a piece to be taken', missfree:'Missed a piece for free', deep:'Something deeper'};
  async function misses(p, all, box, me){
    const done = p.miss || (p.miss = {checked:[], list:[]}), todo = all.filter(g => !done.checked.includes(D.gameKey(g)) && L.facts(g).moves >= 8).slice(0, 10);
    for (let n = 0; n < todo.length; n++){
      const g = todo[n], spots = [], found = [], san = L.facts(g).san;
      replay(san, (st, m, ply, next) => { if (st.turn === g.color && ply >= 8) spots.push({st, m, ply, next}); });
      for (let i = 0; i < spots.length; i++){
        const x = spots[i]; progress(box, `Checking game ${n + 1} of ${todo.length}, move ${(x.ply >> 1) + 1}\u2026`, (n + i / spots.length) / todo.length, () => { stopJob(); draw(); });
        const look = async t => { const a = await think(x.st, t); if (me.off) return null; if (!a || a.best === uci(x.m)) return {d:0}; const c = await think(x.next, t); if (me.off || !c) return null;
          const before = povWin(a.ev, g.color), after = povWin(c.ev, g.color); return {a, c, d:before > 35 && after < 80 ? before - after : 0}; };   // not when it was already won or lost
        let r = await look(200); if (me.off) return;
        if (r && r.d >= 18){ r = await look(900); if (me.off) return; }
        if (!r || r.d < 20) continue;
        const sign = g.color === 'w' ? 1 : -1, hung = !r.c.over && wins(x.next, r.c.best), free = wins(x.st, r.a.best);
        const kind = r.a.ev.mate != null && r.a.ev.mate * sign > 0 ? 'missmate' : r.c.ev.mate != null && r.c.ev.mate * sign < 0 ? 'getmated' : hung ? 'hang' : free ? 'missfree' : 'deep';
        found.push({k:D.gameKey(g), ply:x.ply, san:san[x.ply], best:uciToSan(x.st, r.a.best), kind, piece:kind === 'hang' ? hung : kind === 'missfree' ? free : '', drop:Math.round(r.d)});
      }
      done.checked.push(D.gameKey(g)); done.list.push(...found);   // whole games only, so a stopped check leaves no half results
    }
  }
  function missInfo(){   // the engine's results for the games on screen now
    if (!P.miss) return null;
    const by = new Map(G.map(g => [D.gameKey(g), g])), n = P.miss.checked.filter(k => by.has(k)).length;
    return {n, list:P.miss.list.filter(x => by.has(x.k)).map(x => ({...x, g:by.get(x.k)}))};
  }
  function missSummary(m){
    const t = h('table', 'luTable'); for (const [k, l] of [...L.group(m.list, x => x.kind)].sort((a, b) => b[1].length - a[1].length)) t.append(h('tr', '', h('td', '', KIND[k]), h('td', '', num(l.length))));
    return t;
  }
  function missCard(){
    const m = missInfo(), has = m && m.n > 0;
    return jobCard(you ? 'Your missed chances and blunders' : 'Missed tactics and blunders', 'The engine plays through ten games and points out the moves that threw away the most. Takes a few minutes. You can stop any time.', has ? 'Check 10 more games' : 'Check the last 10 games', (box, me, p) => misses(p, G, box, me),
      has && (m.list.length ? [note(`${plural(m.list.length, 'big mistake')} in ${plural(m.n, 'checked game')}:`), missSummary(m), missList(m.list)] : [note(`No big mistakes in ${plural(m.n, 'checked game')}. Rude.`)]));
  }
  function missList(list){
    const box = h('div', 'luGames'); let at = 0;
    const add = () => { list.slice(at, at += 8).forEach(x => box.append(h('div', 'luG l', h('b', 'r', `-${x.drop}%`), h('div', '', h('span', 'o', `Move ${(x.ply >> 1) + 1} vs ${x.g.opp}: ${x.san}`), h('small', '', KIND[x.kind] + (x.piece ? ` (${NAMES[x.piece]})` : ''))), btn(you ? 'Find better' : 'Show', () => analyze(x.g, null, null, x.ply))))); if (at < list.length) box.append(btn('Show more', e => { e.target.remove(); add(); }, 'luMore')); };
    add(); return box;
  }

  // ----- the bot -----
  const bot = {speed:'', strength:'matched', only:false};
  let botBusy = false;
  function botTab(){
    if (!window.Copycat) return put(note('The bot did not load. Refresh the page and try again.'));
    const list = () => bot.only && filtered() ? G : P.games;
    const out = h('div', 'luJob'), status = h('p', 'luNote'); status.setAttribute('role', 'status');
    const pb = h('div', 'luBar', h('i')); pb.hidden = true;
    const STR = [['matched', 'Just like them', 'Just like you'], ['weaker', 'A bit weaker'], ['stronger', 'A bit stronger'], ['clean', 'No silly mistakes']];
    const seg = h('div', 'luSeg'); STR.forEach(([v, t, t2]) => { const b = btn(you && t2 || t, () => { bot.strength = v; [...seg.children].forEach((x, i) => x.setAttribute('aria-pressed', STR[i][0] === v)); }); b.setAttribute('aria-pressed', v === bot.strength); seg.append(b); });
    const play = btn(`Play ${you ? 'yourself' : name()}`, null, 'primary luBig'), test = btn('How convincing is it?'), stop = btn('Cancel', () => { off = true; status.textContent = 'Stopping\u2026'; Copycat.cancel(); });
    let off = false;
    stop.hidden = true;
    // which of their time controls to copy: only the ones they played, most played first
    const times = h('div', 'luSeg'), clocks = h('label', 'luClock'), hint = h('p', 'luNote');
    let clock;
    function drawTimes(){
      const speeds = Copycat.speeds(list());
      if (!speeds.some(x => x.speed === bot.speed)) bot.speed = speeds[0]?.speed || '';
      times.replaceChildren(...speeds.map(x => { const b = btn([x.label, ' ', h('small', '', plural(x.games, 'game'))], () => { bot.speed = x.speed; drawTimes(); times.querySelector('[aria-pressed=true]').focus(); }); b.setAttribute('aria-pressed', x.speed === bot.speed); return b; }));
      const s = speeds.find(x => x.speed === bot.speed), many = s && s.clocks.length > 1;
      clock = s ? s.clock : undefined; clocks.hidden = !many; hint.textContent = s && s.note || ''; hint.hidden = !hint.textContent;
      if (many) clocks.replaceChildren('Clock', select('Clock', s.clocks.map(c => [c.clock ?? '', `${c.label} (${plural(c.games, 'game')})`]), clock ?? '', v => { clock = v || null; }));
    }
    drawTimes();
    const show = x => { if (off) return; status.textContent = x.text || ''; const p = x.total ? x.done / x.total : null; pb.hidden = false; pb.classList.toggle('luWait', p == null); pb.firstChild.style.width = p == null ? '' : Math.round(100 * p) + '%'; };
    const busy = on => { botBusy = on; if (on) off = false; play.disabled = test.disabled = on; stop.hidden = !on; if (!on) pb.hidden = true; };
    play.onclick = () => guard(async () => {
      const p = P; stopJob(); busy(true); status.textContent = 'Getting to know them\u2026';
      let r; try { r = await Copycat.start({games:list(), speed:bot.speed, clock, strength:bot.strength, name:name(), onProgress:show}); } catch (e) { r = {ok:false, reason:e.message}; }
      busy(false);
      if (!r || !r.ok){ status.textContent = off ? '' : r && r.reason || 'The bot could not start. Try again.'; return; }
      if (P !== p || page.hidden) return;
      leave('game'); toast(r.traits || `${name()} is ready. Sort of.`, {ms:6000});
    });
    test.onclick = async () => {
      if (inProgress()) return toast('Finish your game first. The engine can only do one thing at a time.');
      stopJob(); busy(true); out.replaceChildren();
      let r; try { r = await Copycat.test({games:list(), speed:bot.speed, onProgress:show}); } catch (e) { r = {ok:false, reason:e.message}; }
      busy(false); status.textContent = '';
      if (!r || !r.ok) return void (status.textContent = off ? '' : r && r.reason || 'The test did not finish.');
      const t = h('table', 'luTable'), add = (a, b) => b != null && t.append(h('tr', '', h('td', '', a), h('td', '', b)));
      add('Same move as the real player', r.match == null ? null : Math.round(r.match) + '%'); add('A normal strong engine', r.engineMatch == null ? null : Math.round(r.engineMatch) + '%'); add('Positions tested', r.positions);
      if (r.seconds?.them != null && r.seconds?.bot != null) add('Seconds per move, real and bot', r.seconds.them.toFixed(1) + ' and ' + r.seconds.bot.toFixed(1));
      out.replaceChildren(h('p', '', r.text || ''), t);
    };
    const on = Copycat.active?.(), only = h('input'); only.type = 'checkbox'; only.checked = bot.only; only.onchange = () => { bot.only = only.checked; drawTimes(); };
    const credit = h('a', '', 'Uses Maia 3 (AGPL-3.0): license and source'); credit.href = 'maia/NOTICE.txt'; credit.target = '_blank'; credit.rel = 'noopener';
    put(h('section', 'luCard luHero', h('h2', '', you ? 'Play against yourself' : `Play a bot that plays like ${name()}`),
      note(S('Pick a time control. The bot copies {their} openings, habits, speed and mistakes from those games, and you play at that clock. More games make a better copy.')),
      on ? h('div', 'luPick', h('span', '', 'The bot is on: ', h('b', '', on.name || 'copied player'), on.stage ? '. ' + on.stage : ''), btn('Turn it off', () => { Copycat.stop(); draw(); })) : null,
      h('div', 'luOpts', h('div', '', h('span', '', 'Time control'), times), clocks, h('div', '', h('span', '', 'Strength'), seg)),
      hint, filtered() ? h('label', 'luSwitch', only, h('span', '', h('b', '', 'Learn only from the filtered games'), h('small', '', `${plural(G.length, 'game')} instead of all ${num(P.games.length)}. Usually a worse copy.`))) : null,
      h('div', 'luActs', play, test, stop), status, pb, out, h('p', 'luNote', credit)));
  }

  // ----- How to beat them -----
  function beat(){
    const pl = L.plan(G, {you}), text = [], x = pl.habits, m = missInfo(), them = you ? 'you' : name();
    if (G.length < 30) put(note(`Only ${plural(G.length, 'game')} to go on, so take this with a bucket of salt.`));
    const line = (list, t) => { list.push(h('li', '', t)); text.push('- ' + t); };
    const part = (title, make) => { const at = text.length, items = [], extra = []; text.push('', title); make(items, extra); if (!items.length && !extra.length){ text.length = at; return null; } return card(title, items.length ? h('ul', 'luFacts', items) : null, extra); };
    const side = (s, meWhite) => (items, extra) => {
      for (const l of s.lines){
        const mark = Math.abs(l.c.z) >= 3 ? '' : ' It is a hint, not proof.';
        line(items, `${you ? 'Watch out for' : 'Go for'} ${L.lineText(l.line)}. ${S(`{They} score ${L.pct(l.c.score)} against it, compared with ${L.pct(l.c.other)} otherwise (${l.c.n} games).`)}${mark}`);
      }
      if (s.usual) for (const u of s.usual.filter(u => u.share >= .6).slice(0, 3)) line(items, S(`Expect ${L.lineText(u.line)}: {they} choose it ${L.pct(u.share)} of the time here (${u.n} games).`));
      if (s.lines[0]) extra.push(btn('Show the line', () => analyze(null, s.lines[0].line, meWhite ? 'w' : 'b'), 'luLink'));
      if (!items.length) extra.push(note(s.n < 10 ? `Only ${plural(s.n, 'game')} with this color.` : 'No opening stands out. Play what you know.'));
    };
    const A = [part(you ? 'When they have White against you' : 'When you have White', side(pl.asWhite, true)), part(you ? 'When they have Black against you' : 'When you have Black', side(pl.asBlack, false))];
    if (you) A.forEach((c, i) => c && (c.firstChild.textContent = i ? 'Your weak spots as White' : 'Your weak spots as Black'));
    const B = part(you ? 'What they should aim for' : 'Steer the game here', items => { for (const f of pl.steer) line(items, f.text + ' ' + f.detail + (f.sure === 'hint' ? ' A hint, not proof.' : '')); });
    const C = part(you ? 'What suits you' : 'Stay away from this', items => { for (const f of pl.avoid) line(items, f.text + ' ' + f.detail + (f.sure === 'hint' ? ' A hint, not proof.' : '')); });
    const E = part(you ? 'Your habits' : 'Use their habits', items => {
      if (x.leads >= 10 && x.leadsKept / x.leads < .75) line(items, S(`Never resign early. {They} won only ${x.leadsKept} of ${x.leads} games after getting 3 or more points ahead.`));
      if (x.lost >= 10 && x.lostOnTime / x.lost >= .25) line(items, S(`Make {them} think. ${x.lostOnTime} of {their} ${x.lost} losses were on time.`));
      if (x.timed >= 15 && x.low / x.timed >= .4) line(items, S(`{Their} clock runs low in ${L.pct(x.low / x.timed)} of ${x.timed} timed games.`));
      if (x.backRank >= 3) line(items, S(`Look at the back rank. {They} got mated there ${x.backRank} times.`));
      if (x.behind >= 10 && x.saved / x.behind >= .3) line(items, S(`Finish the job. {They} saved ${x.saved} of ${x.behind} games after falling 3 or more points behind.`));
      for (const f of pl.when) line(items, f.text + ' ' + f.detail + (f.sure === 'hint' ? ' A hint, not proof.' : ''));
    });
    const Mx = part(you ? 'Your usual mistakes' : 'Their usual mistakes', (items, extra) => {
      if (m && m.n) for (const [k, l] of [...L.group(m.list, q => q.kind)].sort((a, b) => b[1].length - a[1].length).slice(0, 4)) line(items, `${KIND[k]}: ${l.length} ${l.length === 1 ? 'time' : 'times'} in ${plural(m.n, 'checked game')}.`);
      if (P.scout) for (const w of P.scout.weak.slice(0, 4)) line(items, S(`As ${w.color === 'w' ? 'White' : 'Black'} after ${L.lineText(w.line) || 'the start'}, {they} play ${w.san} (${w.n} times). ${w.reply ? 'Answer with ' + w.reply + '.' : ''}`));
      if (!items.length && (m && m.n || P.scout)) extra.push(note('The engine found no big ones in the games it checked.'));
    });
    const eng = jobCard('Let the engine dig', S('Finds opening mistakes {they} keep repeating and the blunders in ten games. Takes a few minutes, and the report gets better.'), m && m.n || P.scout ? 'Dig deeper' : 'Start digging', async (box, me, p) => { if (!p.scout) await scout(p, G, box, me); if (!me.off){ box.removeAttribute('data-on'); await misses(p, G, box, me); } });
    const copy = btn('Copy the report', () => copyText([you ? 'How people beat ' + name() : 'How to beat ' + name(), `Based on ${plural(G.length, 'game')} from ${D.SITES[P.site]}`, ...text].join('\n'), 'Report copied. Use it for evil.'));
    put(h('div', 'luIntro', h('p', 'luLead', you ? 'What someone would learn if they looked you up. Fix it before they do.' : `Your battle plan against ${them}, from ${plural(G.length, 'game')}. Friendship not included.`), h('div', 'luActs', btn(you ? 'Practice against your bot' : 'Practice on their bot', () => setTab('bot'), 'primary'), copy)),
      h('div', 'luTwo', A[0], A[1], B, C, E, Mx), eng);
  }

  // ----- leaving for the board -----
  function leave(where){
    hide(); halt();
    under = null; history.pushState(null, '', '#' + where); dispatchEvent(new PopStateEvent('popstate'));
  }
  function analyze(g, san, color, ply){
    guard(() => {
      const pgn = g ? g.pgn : L.lineText(san || []) + ' *';
      if (!g && !(san && san.length)) return toast('Pick a move first.');
      modeSel.value = 'ana'; newGame(); syncModeUI(); leave('analysis');
      if (g) analyzeRecord({pgn, you:g.color});
      else { anaLoadText(pgn); flipped = (color || opColor) === 'b'; let n = AN.root; while (n.kids.length) n = n.kids[0]; anaGo(n); }
      if (ply != null && AN){ AN.engineOn = false; let n = AN.root; for (let i = 0; i < ply && n.kids.length; i++) n = n.kids[0]; anaGo(n); toast('Find the better move.'); }
    });
  }

  function draw(){
    seq++; body.replaceChildren();
    if (!G.length && tab !== 'bot') return void put(note('No games match these filters.'));
    ({overview, openings, games, weaknesses, bot:botTab, beat})[tab]();
  }

  // ----- opening and closing: the same way as the settings page, so a game underneath stays as it is -----
  let under = null, skipPop = false, timer = 0, opener = null;
  const onPage = () => /^#lookup(\/|$)/.test(location.hash), isOpen = () => !page.hidden;
  const topBtn = () => [...document.querySelectorAll('#blTop button')].find(b => b.textContent === 'Lookup');
  function address(){
    if (!onPage()) return;
    const a = P && P.site !== 'file' ? `#lookup/${P.site}/${encodeURIComponent(P.user)}/${tab}` : '#lookup';
    if (location.hash !== a) history.replaceState(history.state, '', a);
  }
  function tick(){ const on = inProgress(); live.hidden = !on; if (on) live.firstChild.textContent = 'Your game is still running.'; }
  function follow(){   // open the player in the address
    const [, s, u, t] = location.hash.split('/'); let n = ''; try { n = decodeURIComponent(u || ''); } catch (e) {}
    if (D.SITES[s] && s !== 'file' && /^[\w-]{2,30}$/.test(n)){
      if (TABS.some(x => x[0] === t)) tab = t;
      if (P && P.site === s && P.user.toLowerCase() === n.toLowerCase()){ refresh(); return; }
      const want = tab; const f = () => find(s, n).then(() => { if (P && tab !== want && P.user === n) setTab(want); });
      if (s !== 'bl' || who()) f(); else { showFront(); let k = 0; const w = setInterval(() => { if (who() || ++k > 20){ clearInterval(w); if (who() && isOpen()) f(); } }, 250); }
    } else if (P) refresh(); else showFront();
  }
  function show(){
    const was = isOpen();
    page.hidden = false; html.classList.add('bllookup'); topBtn()?.classList.add('on');
    if (!was){ opener = document.activeElement; tick(); clearInterval(timer); timer = setInterval(tick, 1000); }
    follow();
    if (!was) (P || matchMedia('(pointer:coarse)').matches ? page : user).focus({preventScroll:true});
  }
  function hide(){
    if (!isOpen()) return;
    page.hidden = true; html.classList.remove('bllookup'); topBtn()?.classList.remove('on'); clearInterval(timer);
    stopJob(); if (botBusy) window.Copycat?.cancel?.();
    if (opener && opener.isConnected) opener.focus({preventScroll:true});
  }
  function open(){
    if (isOpen()) return showFront();
    under = location.hash; history.pushState({blLu:1}, '', '#lookup'); show();
  }
  function close(){
    if (!isOpen()) return;
    hide(); ctl?.abort();
    if (!onPage()) return;
    if (under !== null && history.state && history.state.blLu){ skipPop = true; history.back(); }
    else { history.replaceState(null, '', location.pathname + location.search); window.blShow(true); }
  }
  window.addEventListener('popstate', e => {
    if (skipPop && e.isTrusted){ skipPop = false; e.stopImmediatePropagation(); return; }
    if (onPage()){ e.stopImmediatePropagation(); if (!isOpen()) under = null; show(); return; }
    if (!isOpen() || /^#settings/.test(location.hash)) return;
    hide();
    if (e.isTrusted && location.hash === under) e.stopImmediatePropagation();
  }, true);
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.defaultPrevented && isOpen() && !html.classList.contains('blsettings') && !document.querySelector('.modal:not([hidden]):not(.blInline)')) close();
  }, true);
  document.addEventListener('click', e => {   // leaving through the top menu
    const b = isOpen() && e.target.closest('#blTop button');
    if (!b || b === topBtn() || b.textContent === 'Settings') return;
    if (/^(Flip|Focus)/.test(b.textContent)) close(); else hide();
  }, true);
  $('luBtn').onclick = open;
  wrap.append(head, live, front, player); player.hidden = true; fileRow.after(busyBox); setSite('cc');

  window.blLookup = {open, find:(s, u) => { open(); find(s, u); }};
  if (onPage()){ window.blShow(true); show(); }
})();
