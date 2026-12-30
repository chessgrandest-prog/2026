// Player lookup, the page: #lookup, #lookup/<site>/<name>/<tab>.
// lookup-core.js gets the games and player-report.js shows a player. This file finds the player and is the page around it.
(() => {
  'use strict';
  const D = window.LookupData, L = window.LookupScan, {h, btn, num, plural, date, speedName, ORDER} = PlayerReport, html = document.documentElement, $ = id => document.getElementById(id);
  const TABS = [['overview', 'Overview'], ['openings', 'Openings'], ['games', 'Games'], ['weaknesses', 'Weaknesses'], ['bot', 'Play their bot', 'Play your bot'], ['beat', 'How to beat them', 'How people beat you']];

  let ctl = null;
  const who = () => { try { return window.__acct.name() || ''; } catch (e) { return ''; } };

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
  const MET = 'blunderland.lookup.met';   // a new player's first visit is busy enough, so the notice waits for a later one
  function firstVisit(){
    try { const [n, at] = JSON.parse(localStorage.getItem(MET) || '[]'); if (n === who()) return Date.now() - at < 36e5; localStorage.setItem(MET, JSON.stringify([who(), Date.now()])); return true; } catch (e) { return false; }
  }
  function told(){ try { localStorage.setItem(TOLD, who()); } catch (e) {} }
  // Friends page
  const inFriends = allowBox('fPref', true); inFriends.hidden = true; $('frWatch').closest('label').after(inFriends);
  const inFriendsSync = async () => {
    if ($('frDlg').hidden || !who()) return;
    try { const r = await D.api('/api/lookup'); inFriends.firstChild.checked = r.on; inFriends.hidden = false; } catch (e) { inFriends.hidden = true; }
  };
  new MutationObserver(inFriendsSync).observe($('frDlg'), {attributes:true, attributeFilter:['hidden']}); inFriendsSync();   // Friends may be what this file was loaded for
  // the notice waits for a quiet moment: no game running and no other window open
  const notice = h('div', 'modal'); notice.id = 'luNotice'; notice.hidden = true; document.body.append(notice);
  const calm = () => !document.hidden && !inProgress() && !window.__acct.adding() && !document.activeElement?.matches('input:not([type=checkbox]),textarea') && !document.querySelector('.modal:not([hidden]):not(.blInline)');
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
    if (!me || asked === me || toldOnce() || firstVisit() || !calm()) return;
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
  function halt(){ ctl?.abort(); ctl = null; PlayerReport.stopJob(); if (window.Copycat) Copycat.cancel?.(); }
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
    const p = V.player, before = p.games.length;
    if (await run(p, want) && V.player === p){
      const n = p.games.length - before;
      if (!msg.textContent) tell(want === 'new' ? (n ? plural(n, 'new game') + ' since last time.' : '') : plural(n, 'older game') + ' added.');
      V.refresh();
    } else if (V.player === p) V.controls();
  }

  // ----- a player's page -----
  const top = h('div', 'luTop');
  const V = PlayerReport({root:player, top, tabs:TABS, scroller:page, stick:70, address, drawTop, save:D.save, visible:() => isOpen(),
    tools(kids){
      const p = V.player, add = (...a) => { const b = btn(...a); b.disabled = !!ctl; kids.push(b); };
      if (p.site === 'file') return;
      if (!p.all){ add('Load 300 more', () => more(D.STEP)); add('Load 1,000 more', () => more(1000)); }
      add('Update', () => more('new'));
    },
    leave(where){ hide(); halt(); under = null; history.pushState(null, '', '#' + where); dispatchEvent(new PopStateEvent('popstate')); }});
  function showPlayer(p, keepTab){ front.hidden = true; player.hidden = false; top.after(busyBox); V.show(p, isMe(p), keepTab); }
  function showFront(){
    halt(); V.clear(); player.hidden = true; front.hidden = false; fileRow.after(busyBox); tell(''); address(); drawFront();
  }
  function drawTop(){
    const P = V.player, you = V.you, i = P.info, name = i.name || P.user, t = L.tally(V.games), pic = h('div', 'luPic', (name[0] || '?').toUpperCase());
    if (/^https:\/\/|^\/api\//.test(i.photo || '')){ const im = new Image(); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.onload = () => pic.replaceChildren(im); im.src = i.photo; }
    const title = h('h1', '', i.title && h('span', 'luTitle', i.title), i.title ? ' ' : null, name);
    const sub = h('p', 'luSub', D.SITES[P.site], i.joined ? ' \u00B7 joined ' + date(i.joined) : null, you ? ' \u00B7 this is you' : null);
    if (/^https:\/\/(www\.)?(chess\.com|lichess\.org)\//.test(i.url || '')){ const a = h('a', '', 'profile'); a.href = i.url; a.target = '_blank'; a.rel = 'noopener'; sub.append(' \u00B7 ', a); }
    let R = ORDER.filter(k => i.ratings[k]).map(k => [k, i.ratings[k]]);
    if (!R.length) R = ORDER.map(k => [k, P.games.find(g => g.speed === k && g.mine)]).filter(x => x[1]).map(([k, g]) => [k, {r:g.mine}]);
    const chips = h('div', 'luRatings', R.map(([k, r]) => h('div', '', h('span', '', speedName(k)), h('b', '', num(r.r) + (r.unsure ? '?' : '')), r.best > r.r ? h('small', '', 'best ' + num(r.best)) : null)));
    const acts = h('div', 'luActs',
      btn(you ? 'Play a bot that plays like you' : 'Play a bot that plays like them', () => V.setTab('bot'), 'primary luStar'),
      btn(you ? 'How people beat you' : 'How to beat them', () => V.setTab('beat')));
    const small = h('div', 'luSmall', btn('Look up someone else', showFront));
    if (P.site !== 'bl') small.append(btn(you ? 'This is not me' : 'This is me', () => {
      const m = mine(); if (you) delete m[P.site]; else m[P.site] = P.user;
      try { localStorage.setItem(ME, JSON.stringify(m)); } catch (e) {}
      V.you = !you; V.refresh();
    }));
    top.replaceChildren(
      h('div', 'luId', pic, h('div', '', title, sub), small), chips,
      h('div', 'luRecord', h('p', '', h('b', '', plural(t.n, 'game')), ': ', `${num(t.w)} won, ${num(t.d)} drawn, ${num(t.l)} lost`, V.filtered ? ' (with the filters below)' : ''), t.n ? V.wdl(t) : null), acts);
  }

  // ----- opening and closing: the same way as the settings page, so a game underneath stays as it is -----
  let under = null, skipPop = false, timer = 0, opener = null;
  const onPage = () => /^#lookup(\/|$)/.test(location.hash), isOpen = () => !page.hidden;
  const topBtn = () => [...document.querySelectorAll('#blTop button')].find(b => b.textContent === 'Lookup');
  function address(){
    if (!onPage()) return;
    const P = V.player, a = P && P.site !== 'file' ? `#lookup/${P.site}/${encodeURIComponent(P.user)}/${V.tab}` : '#lookup';
    if (location.hash !== a) history.replaceState(history.state, '', a);
  }
  function tick(){ const on = inProgress(); live.hidden = !on; if (on) live.firstChild.textContent = 'Your game is still running.'; }
  function follow(){   // open the player in the address
    const [, s, u, t] = location.hash.split('/'), P = V.player; let n = ''; try { n = decodeURIComponent(u || ''); } catch (e) {}
    if (D.SITES[s] && s !== 'file' && /^[\w-]{2,30}$/.test(n)){
      if (TABS.some(x => x[0] === t)) V.start(t);
      if (P && P.site === s && P.user.toLowerCase() === n.toLowerCase()){ V.refresh(); return; }
      const want = V.tab; const f = () => find(s, n).then(() => { if (V.player && V.tab !== want && V.player.user === n) V.setTab(want); });
      if (s !== 'bl' || who()) f(); else { showFront(); let k = 0; const w = setInterval(() => { if (who() || ++k > 20){ clearInterval(w); if (who() && isOpen()) f(); } }, 250); }
    } else if (P) V.refresh(); else showFront();
  }
  function show(){
    const was = isOpen();
    page.hidden = false; html.classList.add('bllookup'); topBtn()?.classList.add('on');
    if (!was){ opener = document.activeElement; tick(); clearInterval(timer); timer = setInterval(tick, 1000); }
    follow();
    if (!was) (V.player || matchMedia('(pointer:coarse)').matches ? page : user).focus({preventScroll:true});
  }
  function hide(){
    if (!isOpen()) return;
    page.hidden = true; html.classList.remove('bllookup'); topBtn()?.classList.remove('on'); clearInterval(timer);
    V.stop();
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
    const b = isOpen() && e.target.closest('#blTop button,[data-leave]');
    if (!b || b === topBtn() || b.textContent === 'Settings') return;
    if (/^(Flip|Focus)/.test(b.textContent)) close(); else hide();
  }, true);
  $('luBtn').onclick = open;
  wrap.append(head, live, front, player); player.hidden = true; fileRow.after(busyBox); setSite('cc');

  window.blLookup = {open, find:(s, u) => { open(); find(s, u); }};
  if (onPage()){ window.blShow(true); show(); }
})();
