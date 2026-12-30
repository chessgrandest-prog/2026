(() => {
  'use strict';
  const localStorageGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const KEYS = ['chessfile.settings','chessfile.bot','chessfile.games','chessfile.puz','chessfile.puz.kind','chessfile.puz.theme','chessfile.runs','chessfile.run.cfg','chessfile.ui','chessfile.live','chessfile.train','chessfile.elo','chessfile.puz.graves','chessfile.puz.log','chessfile.puz.daily','chessfile.reviews','chessfile.streak','chessfile.kept','chessfile.modes','chessfile.themes','chessfile.drawn','chessfile.stickers'];
  const META = 'chessfile.sync.meta', WHO = 'chessfile.sync.user', NAME = 'chessfile.acct';
  // Whose progress this browser holds (the account's number, because names can change), and what the server already has of it.
  // When another account comes in, everything that belongs to a player is swapped. PREFS stay as a start for an account that has none.
  const UID = 'chessfile.sync.uid', SENT = 'chessfile.sync.sent', LEFT = 'blunderland.left.';
  const PREFS = ['chessfile.settings','chessfile.bot','chessfile.puz.kind','chessfile.puz.theme','chessfile.run.cfg','chessfile.ui','chessfile.live'];
  const HERE = ['chessfile.save','chessfile.reports'];   // not synced, but still one player's: an unfinished game, and results waiting to be sent
  const $ = id => document.getElementById(id);
  let user = null, uid = +localStorageGet(UID) || 0, adding = false, frozen = false, pushTimer = 0, busy = false, authMode = 'in', gId = null, gCred = null, gReady = false, gLinked = false;
  try { user = localStorage.getItem(NAME) || null; } catch (e) {}

  const rd = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const wr = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
  const meta = () => { try { return JSON.parse(rd(META) || '{}') || {}; } catch (e) { return {}; } };
  const saveMeta = m => wr(META, JSON.stringify(m));

  async function api(path, method, data) {
    if (blFull.wait(method)) throw blFull.error();
    const o = { method: method || 'GET', credentials: 'same-origin', headers: {} };
    if (data) { o.headers['content-type'] = 'application/json'; o.body = JSON.stringify(data); }
    const r = await fetch(path, o);
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (blFull.check(r, j, method)) throw blFull.error();
    if (!r.ok) { const err = new Error(j.error || 'Something went wrong.'); err.status = r.status; throw err; }
    return j;
  }
  // who is signed in, according to the server. Several parts of the page want to know when it opens: they share one question
  let meAsk = null;
  const askMe = () => meAsk || (meAsk = api('/api/me').finally(() => { meAsk = null; }));

  function paintButton() {
    const b = $('acctBtn'); if (!b) return;
    b.classList.toggle('on', !!user);
    { const l = $('blAcctLink'); if (l) l.textContent = user ? 'Profile' : 'Sign in'; }
    b.title = user ? 'Account: ' + user : 'Account';
    const f = $('frBtn');
    if (f) {
      f.hidden = !user;
      const n = user && fr ? fr.incoming.length + fr.invites.length : 0;
      if (n) f.dataset.n = n > 9 ? '9+' : String(n); else delete f.dataset.n;
    }
    if (!user) { fr = null; shownInv.clear(); }
    if (window.__ghost) window.__ghost.sync(user);
    liveSync();
  }

  // lets the game code ask who is signed in and call the server (used for online game history and ratings)
  window.__acct = { name: () => user, api: (p, m, d) => api(p, m, d), me: () => askMe(), watching: () => SPEC ? SPEC.name : null, watchTour: m => watchTour(m), tourWatched: () => SPEC && SPEC.tour ? SPEC.tour : '', stopWatching: () => stopWatching(), watchedNode: () => SPEC && SPEC.tail, signedIn: r => afterLogin(r),
    // for js/accounts.js
    leaving: () => leaving(), renamed: r => { user = r.user; wr(NAME, user); wr(WHO, user.toLowerCase()); paintButton(); if (!dlg().hidden) showDialog(); frLoad(); },
    add: on => { adding = on; setMode('in'); $('aUser').value = $('aPass').value = ''; showDialog(); }, adding: () => adding,
    live: o => liveOpen() && (sendLive(o), true), linked: () => liveOpen(),   // for js/match.js, js/tournaments.js
    forget: id => wr(LEFT + id, null), avatar: (n, av) => avatarNode(n, av), google: (box, fn) => gConfirm(box, fn) };

  // called by lsSet / lsDel whenever the game saves something
  window.__acctTouch = k => {
    if (KEYS.indexOf(k) < 0) return;
    const m = meta(); m[k] = Date.now(); saveMeta(m);
    if (user) { clearTimeout(pushTimer); pushTimer = setTimeout(() => push().catch(() => {}), 3000); }
  };

  const sent = () => { try { return JSON.parse(rd(SENT) || '{}') || {}; } catch (e) { return {}; } };
  async function push(keepalive) {
    if (frozen) return;
    const m = meta(), data = {};
    for (const k of KEYS) {
      const v = rd(k);
      if (v != null && m[k]) data[k] = { v, t: m[k] };
    }
    if (!Object.keys(data).length) return;
    if (blFull.wait('PUT')) throw blFull.error();
    const body = JSON.stringify({ data, ...(uid ? { for: uid } : {}) }), whose = uid;
    await fetch('/api/sync', { method: 'PUT', credentials: 'same-origin', keepalive: !!keepalive && body.length < 60000,
      headers: { 'content-type': 'application/json' }, body }).then(async r => { let j = {}; if (!r.ok) try { j = await r.json(); } catch (e) {} blFull.check(r, j, 'PUT'); if (!r.ok) throw new Error('push failed'); });
    if (whose !== uid || frozen) return;
    const s = sent(); for (const k in data) s[k] = data[k].t; wr(SENT, JSON.stringify(s));
  }

  // Put one player's data away and make room for another's. What the server has not got yet waits here until that player is back
  function swap(from, to) {
    window.blLichess?.forget();   // nobody plays on somebody else's Lichess account
    const m = meta(), s = sent(), left = {};
    if (from) {
      for (const k of KEYS) if (m[k] && m[k] !== s[k] && rd(k) != null) left[k] = { v: rd(k), t: m[k] };
      for (const k of HERE) if (rd(k) != null) left[k] = { v: rd(k) };
    }
    for (const k of KEYS) if (!PREFS.includes(k)) wr(k, null);
    for (const k of [...HERE, 'chessfile.netsave', 'blunderland.ratings', SENT]) wr(k, null);
    if (from && Object.keys(left).length) wr(LEFT + from, JSON.stringify(left));
    const n = {}; let back = {}; try { back = JSON.parse(rd(LEFT + to) || '{}') || {}; } catch (e) {}
    for (const k in back) if (KEYS.includes(k) || HERE.includes(k)) { wr(k, back[k].v); if (back[k].t) n[k] = back[k].t; }
    wr(LEFT + to, null);
    return n;
  }
  // From here until the page loads again nothing may be saved: this page still has the last player's game and settings in memory
  function freeze() { frozen = true; clearTimeout(pushTimer); try { Storage.prototype.setItem = Storage.prototype.removeItem = () => {}; } catch (e) {} }
  function reloadNow() { freeze(); location.reload(); }


  function mergeGames(a, b) {
    try {
      const seen = new Set(), out = [];
      for (const g of [].concat(JSON.parse(a) || [], JSON.parse(b) || [])) {
        if (!g || seen.has(g.id)) continue; seen.add(g.id); out.push(g);
      }
      out.sort((x, y) => (y.t || 0) - (x.t || 0));
      return JSON.stringify(out.slice(0, KEEP_GAMES));
    } catch (e) { return a; }
  }

  // bring this device and the account level. returns true if local data changed
  async function sync() {
    const { data, id } = await api('/api/sync');
    let m = meta(), changed = false, needPush = false;
    const low = (user || '').toLowerCase(), had = +rd(UID) || 0, was = rd(WHO), page = uid;
    // before there were numbers, the name said whose data this is. No number and no name: a guest, who takes their progress along
    const other = had ? had !== id : !!was && was !== low;
    if (other) m = swap(had, id);
    else if (!had && !was) for (const k of KEYS) delete m[k];
    uid = id; wr(UID, String(id)); wr(WHO, low);
    const s0 = sent();
    for (const k of KEYS) {
      const local = rd(k), s = data[k], lt = m[k] || 0;
      if (!s) { if (local != null) { m[k] = lt || Date.now(); needPush = true; } continue; }
      if (local == null) { wr(k, s.v); m[k] = s0[k] = s.t; changed = true; continue; }
      if (local === s.v) { m[k] = s0[k] = Math.max(lt, s.t); continue; }
      if ((k === 'chessfile.games' || k === 'chessfile.reviews' || k === 'chessfile.kept' || k === 'chessfile.themes' || k === 'chessfile.drawn' || k === 'chessfile.stickers') && !lt) {   // first time together: keep games from both sides
        const merged = mergeGames(local, s.v);
        if (merged !== local) { wr(k, merged); changed = true; }
        m[k] = Date.now(); needPush = true; continue;
      }
      if (k === 'chessfile.streak') {   // days from both sides count, whichever was saved last
        const all = StreakCore.merge(local, s.v);
        if (all !== local) { wr(k, all); changed = true; }
        if (all === s.v) m[k] = s0[k] = s.t; else { m[k] = Math.max(Date.now(), s.t + 1); needPush = true; }
        continue;
      }
      if (s.t > lt) { wr(k, s.v); m[k] = s0[k] = s.t; changed = true; }
      else { m[k] = lt; needPush = true; }
    }
    saveMeta(m); wr(SENT, JSON.stringify(s0));
    if (other || page && page !== id) {   // (another tab may have swapped the data already) everything on this page belongs to the last player, so start again as the new one
      try { sessionStorage.setItem('blunderland.hello', user); } catch (e) {}
      if (needPush) await push().catch(() => {});   // stays marked as not sent, and goes with the next save
      reloadNow(); return await new Promise(() => {});
    }
    if (needPush) await push();
    return changed;
  }

  // may this page let go of the account now? Saves everything first. Says why not, or gives ''
  async function leaving() {
    if (window.blLock.on()) return 'Finish your Lichess game first. Changing who you are will not save you.';
    if (inProgress() && (mode === 'net' || mode === 'puz' && puzKind === 'battle')) return 'Finish your online game first. Changing who you are will not save you.';
    if (mode === 'puz' && inProgress() && !(await askOK('End this puzzle run?', 'Switching accounts stops it, and the score is lost.', 'End it'))) return ' ';
    if (user) { clearTimeout(pushTimer); try { await push(); } catch (e) { if (!navigator.onLine) return 'You are offline. Try again when you are connected.'; } }
    try { if (user && (await api('/api/accounts')).playing) return 'You have an online game going, here or in another tab. Finish it first.'; } catch (e) {}
    return '';
  }

  function reloadOnce() {
    try {
      const last = +sessionStorage.getItem('chessfile.sync.reload') || 0;
      if (Date.now() - last < 15000) return;
      sessionStorage.setItem('chessfile.sync.reload', String(Date.now()));
    } catch (e) {}
    location.reload();
  }

  // ----- the dialog -----
  const dlg = () => $('acctDlg');
  function setMode(m) {
    authMode = m;
    $('aTabIn').classList.toggle('on', m === 'in'); $('aTabNew').classList.toggle('on', m === 'new');
    $('aGo').textContent = m === 'in' ? 'Sign in' : 'Create account';
    $('aPass').autocomplete = m === 'in' ? 'current-password' : 'new-password';
    $('aPass').placeholder = m === 'in' ? 'Password' : 'Password, at least 8 characters';
    $('aNewNote').hidden = m === 'in'; $('rcForgot').hidden = m !== 'in';
    $('aErr').textContent = '';
  }
  let picked = false;   // which tab opens first: Create account where nobody has ever signed in, Sign in everywhere else
  function showDialog() {
    if (!user && !picked) { picked = true; setMode(uid || rd(WHO) ? 'in' : 'new'); }
    if (!user) adding = false;
    const form = !user || adding;
    $('aOut').hidden = !form; $('aIn').hidden = form; $('aPick').hidden = true;
    $('aOut').querySelector('h2').textContent = adding ? 'Add another account' : 'Save your stuff';
    $('aOut').querySelector('.aSub').textContent = adding ? user + ' stays signed in on this device, and you can switch back with one click.' : fromGame() ? 'Sign in or create an account, and you go straight back to Blunderground.' : 'Make an account to get a photo, a description, ratings, and your progress on every device. You can keep playing without one.';
    $('aCancel').textContent = adding ? 'Back' : 'Not now';
    $('gLinkWrap').hidden = !(user && gReady && !gLinked);
    if (!form) { $('aHello').textContent = 'Signed in as ' + user; $('aSync').textContent = 'Your settings and progress are saved to your account.'; }
    else { $('aErr').textContent = ''; $('aPass').value = ''; }
    dlg().hidden = false; loadGoogle();
    window.blAccounts?.draw();
    if (!form){ loadMe(); window.blRecovery?.box(); } else if (!dlg().classList.contains('blInline')) setTimeout(() => $('aUser').focus(), 30);
  }
  // on the Profile page the panel is part of the page, so "closing" it just redraws it
  const closeDialog = () => { adding = false; if (dlg().classList.contains('blInline')) showDialog(); else dlg().hidden = true; };

  // ----- your own photo, description and ratings -----
  let me = null, mePick = 'blitz';
  const meSay = (t, err) => { const m = $('meMsg'); m.textContent = t || ''; m.style.color = err ? '#e5645a' : ''; };
  function mePhoto(av) {
    $('meAv').replaceChildren(avatarNode(user, av, true));
    $('prRemove').hidden = !av;
  }
  async function loadMe() {
    const who = user;
    if (!me || me.who !== who) {   // never show the last player's details
      me = { who, ratings: {}, history: {} };
      $('prBio').value = ''; $('prCount').textContent = '0'; $('meSub').textContent = ''; mePhoto(0); meSay(''); drawRanked('me', null);
    }
    meRatings();
    const typed = $('prBio').value;
    try {
      const [p, h] = await Promise.all([api('/api/profile/' + encodeURIComponent(who)), api('/api/games/history')]);
      if (who !== user) return;
      me = { who, ratings: h.ratings, history: h.history, puzzle: p.rating };
      if ($('prBio').value === typed) { $('prBio').value = p.bio || ''; $('prCount').textContent = $('prBio').value.length; }
      $('meSub').textContent = p.joined ? 'Joined ' + new Date(p.joined).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : '';
      mePhoto(p.av); meRatings(); window.blProgress?.badge('meSub', p.progress); drawRanked('me', p.ranked);
    } catch (e) { meSay(e.status === 401 ? 'Your session ended. Sign in again.' : 'Could not load your profile. Try again in a moment.', true); }
  }
  // ranked Blunderground: the rank of this month, and the ones they ended other seasons with
  function drawRanked(pre, r) {
    const box = $(pre + 'Ranked'); box.hidden = !r; if (!r) return box.replaceChildren();
    const top = mk('p'), list = mk('ul'); top.append('Ranked Blunderground' + (r.season ? ', ' + r.season : '') + ': ', mk('b', null, r.rank), r.n ? ' \u00B7 ' + r.rating + ' \u00B7 ' + r.w + ' won of ' + r.n : ' \u00B7 not a single match yet this season');
    for (const s of r.past || []) { const li = mk('li', s.place === 1 ? 'won' : null); li.append(mk('span', null, s.name), mk('b', null, s.rank), mk('span', null, s.rating + (s.place === 1 ? ' \u00B7 won the season' : s.place ? ' \u00B7 place ' + s.place : ''))); list.append(li); }
    box.replaceChildren(top); if (list.children.length) box.append(list);
  }
  function meRatings() {
    let local = {}; try { local = JSON.parse(rd('chessfile.elo') || '{}') || {}; } catch (e) {}
    const puz = Array.isArray(local.puzzles) ? local.puzzles : [];
    drawRatings('me', { ratings: me.ratings, history: { ...me.history, puzzles: puz }, puzzle: me.puzzle }, mePick, k => { mePick = k; meRatings(); });
  }
  // the rating tiles and graph, for your own page (id prefix 'me') and a friend's ('pr')
  function drawRatings(pre, d, pick, onPick) {
    const mine = pre === 'me', puz = d.history.puzzles || [];
    const keys = ['bullet', 'blitz', 'rapid', 'classical', 'puzzles', 'battle', 'fps', ...Object.keys(OL_NAMES).filter(k => k.startsWith('v_'))]
      .filter(k => k === 'puzzles' ? puz.length || d.puzzle && d.puzzle !== 1500 : d.ratings[k]);   // only what has been played
    if (keys.length && !keys.includes(pick)) pick = keys[0];
    const names = { ...OL_NAMES, puzzles: 'Puzzles' };
    const value = k => k === 'puzzles' ? d.puzzle || puz[puz.length - 1] : d.ratings[k] && d.ratings[k].r;
    const box = $(pre + 'Ratings'); box.replaceChildren();
    for (const k of keys) {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', k === pick);
      const n = document.createElement('b'); n.textContent = value(k) || (k === 'puzzles' ? '\u2013' : 1200);
      b.append(n, names[k]); b.onclick = () => onPick(k); box.appendChild(b);
    }
    const h = d.history[pick] || [];
    const lo = Math.min(...h) - 20, hi = Math.max(...h) + 20;
    const xy = h.map((v, i) => (i * 600 / Math.max(1, h.length - 1)).toFixed(1) + ',' + (132 - (v - lo) / (hi - lo) * 124).toFixed(1)).join(' ');
    const svg = $(pre + 'Graph').querySelector('svg');
    svg.style.display = h.length > 1 ? '' : 'none';
    svg.innerHTML = h.length > 1 ? '<polygon points="0,140 ' + xy + ' 600,140" fill="var(--amber)" opacity=".15"/><polyline points="' + xy + '" fill="none" stroke="var(--amber)" stroke-width="3" vector-effect="non-scaling-stroke"/>' : '';
    $(pre + 'Graph').querySelector('p').textContent = !keys.length ? (mine ? 'No ratings yet. Play a rated game online or solve a puzzle, and find out how bad it is.' : 'No ratings yet.') :
      h.length > 1 ? names[pick] + ': best ' + Math.max(...h) + ' over the last ' + (h.length - 1) + (pick === 'puzzles' ? ' puzzles.' : ' rated games.') :
      pick === 'puzzles' ? (mine ? 'Solve a couple of puzzles to start this graph.' : 'No puzzle graph yet.') : 'No rated ' + names[pick] + ' games yet. Only online games against people count.';
  }

  async function submit() {
    if (busy) return;
    const u = $('aUser').value.trim(), p = $('aPass').value;
    if (!u || !p) { $('aErr').textContent = 'Enter a username and password.'; return; }
    const no = await leaving(); if (no) { $('aErr').textContent = no; return; }
    busy = true; $('aGo').disabled = true; $('aErr').textContent = '';
    try {
      const r = await api(authMode === 'in' ? '/api/login' : '/api/register', 'POST', { username: u, password: p });
      await afterLogin(r);
    } catch (e) {
      $('aErr').textContent = e.status ? e.message : 'Could not reach the server. Check your connection.';
    } finally { busy = false; $('aGo').disabled = false; }
  }

  async function signOut() {
    const no = await leaving(); if (no) { if (no.trim()) toast(no); return; }
    try { await api('/api/logout', 'POST', {}); } catch (e) { toast('Could not reach the server, so you are still signed in.'); return; }
    user = null; wr(NAME, null); window.blLichess?.forget(); paintButton(); closeDialog();
    if (typeof toast === 'function') toast('Signed out. This device keeps its saved settings.');
  }

  async function deleteAccount() {
    if (!confirm('Delete your account and everything saved on it? Data on this device stays. This cannot be undone.')) return;
    try {
      await api('/api/delete-account', 'POST', {});
      user = null; wr(NAME, null); window.blLichess?.forget();
      // with other accounts here, this data must not end up in one of them. Otherwise it goes along into the next account, like a guest's
      if (!(await window.blAccounts.others()).length) { uid = 0; wr(UID, null); wr(WHO, null); wr(SENT, null); }
      else wr(SENT, rd(META));
      paintButton(); closeDialog();
      if (typeof toast === 'function') toast('Account deleted.');
    } catch (e) { $('aSync').textContent = e.message; }
  }

  async function syncNow() {
    $('aSync').textContent = 'Syncing\u2026';
    try {
      const changed = await sync();
      if (changed) { reloadOnce(); return; }
      $('aSync').textContent = 'All synced just now.';
    } catch (e) { $('aSync').textContent = e.status === 401 ? 'Your session ended. Sign in again.' : 'Could not sync. Try again in a moment.'; }
    if (!user) return;
  }



  // ----- sign in with Google -----
  // Blunderground sent them here to sign in (fps/signin.js), so that is where they go next
  const fromGame = () => { try { const b = JSON.parse(sessionStorage.getItem('chessfile.back')); return !!b && b.to === 'fps.html' && Date.now() - b.at < 9e5; } catch (e) { return false; } };
  async function afterLogin(r) {
    meAsk = null; user = r.user; wr(NAME, user); gLinked = !!r.google; adding = false; paintButton();
    $('aPass').value = '';
    if (r.recovery) await window.blRecovery.show(user, r.recovery);
    const changed = await sync();
    if (fromGame()) { sessionStorage.removeItem('chessfile.back'); location.href = 'fps.html'; return; }
    closeDialog(); frLoad();
    if (changed) reloadOnce();
    else if (typeof toast === 'function') toast('Signed in as ' + user + '. Your progress will sync.');
  }

  async function onGoogle(resp) {
    if (gAsk) { const fn = gAsk; gAsk = null; return fn(resp.credential); }   // proving who you are, see js/accounts.js
    if (user && !adding) {   // already signed in: this is the "link Google" button
      try { await api('/api/google/link', 'POST', { credential: resp.credential }); gLinked = true; $('gLinkWrap').hidden = true; $('aSync').textContent = 'Google account linked. You can now sign in with it.'; }
      catch (e) { $('aSync').textContent = e.status ? e.message : 'Could not reach the server.'; }
      return;
    }
    if (busy) return;
    const no = await leaving(); if (no) { $('aErr').textContent = no; return; }
    busy = true; $('aErr').textContent = '';
    try {
      const r = await api('/api/google', 'POST', { credential: resp.credential });
      if (r.needUsername) {
        gCred = resp.credential; $('gUser').value = r.suggested || ''; $('gErr').textContent = '';
        $('aOut').hidden = true; $('aPick').hidden = false; dlg().hidden = false;
        setTimeout(() => $('gUser').focus(), 30);
      } else await afterLogin(r);
    } catch (e) { $('aErr').textContent = e.status ? e.message : 'Could not reach the server.'; }
    finally { busy = false; }
  }

  async function createGoogle() {
    if (busy) return;
    const name = $('gUser').value.trim();
    if (!name) { $('gErr').textContent = 'Pick a username.'; return; }
    busy = true; $('gCreate').disabled = true; $('gErr').textContent = '';
    try { await afterLogin(await api('/api/google', 'POST', { credential: gCred, username: name })); gCred = null; }
    catch (e) { $('gErr').textContent = e.status === 401 ? 'That Google sign-in expired. Press Cancel and try again.' : e.status ? e.message : 'Could not reach the server.'; }
    finally { busy = false; $('gCreate').disabled = false; }
  }

  let gLast = '';
  const gTheme = () => { const cs = getComputedStyle(document.documentElement).colorScheme || ''; return /light/.test(cs) && !/dark/.test(cs) ? 'outline' : 'filled_black'; };
  function gDraw() {   // draw Google's buttons in a style that fits the current site theme
    if (!(window.google && google.accounts && google.accounts.id)) return;
    gLast = gTheme();
    const o = { theme: gLast, size: 'large', shape: 'pill', width: 280 };
    $('gBtn').innerHTML = ''; $('gLink').innerHTML = '';
    google.accounts.id.renderButton($('gBtn'), Object.assign({ text: 'continue_with' }, o));
    google.accounts.id.renderButton($('gLink'), Object.assign({ text: 'signin_with' }, o));
  }
  // ask Google once more who this is. false when Google's button is not there
  let gAsk = null;
  function gConfirm(box, fn) {
    gAsk = null; if (!fn) return true;
    if (!gReady) { loadGoogle(true); return false; }
    box.replaceChildren(); google.accounts.id.renderButton(box, { theme: gTheme(), size: 'large', shape: 'pill', width: 280, text: 'continue_with' });
    gAsk = fn; return true;
  }
  let gAsked = false;
  async function loadGoogle(must) {   // only when someone opens the account panel and could use the button
    if (gAsked || user && gLinked && !adding && !must) return;
    gAsked = true;
    try { gId = (await api('/api/config')).googleClientId; } catch (e) { gAsked = false; return; }
    if (!gId) return;   // not set up on the server, so the buttons stay hidden
    const sc = document.createElement('script');
    sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.defer = true;
    sc.onerror = () => { gAsked = false; sc.remove(); };
    sc.onload = () => {
      try {
        google.accounts.id.initialize({ client_id: gId, callback: onGoogle, auto_select: false });
        gDraw();
        new MutationObserver(() => { if (gTheme() !== gLast) gDraw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme'] });
        gReady = true; $('gWrap').hidden = false;
        $('gLinkWrap').hidden = !(user && !gLinked);
      } catch (e) {}
    };
    document.head.appendChild(sc);
  }


  // ----- profiles -----
  let prName = '', prSelf = false;
  const prDlg = () => $('prDlg');
  const hueOf = n => { let h = 0; for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) % 360; return h; };
  function avatarNode(name, av, big) {
    const d = document.createElement('div');
    d.className = 'avatar' + (big ? ' big' : '');
    d.style.background = 'hsl(' + hueOf(name) + ' 42% 38%)';
    d.textContent = (name[0] || '?').toUpperCase();
    if (av) {
      const img = new Image();
      img.alt = ''; img.decoding = 'async';
      img.onload = () => { d.textContent = ''; d.appendChild(img); };
      img.src = '/api/avatar/' + encodeURIComponent(name) + '?v=' + av;
    }
    return d;
  }
  const prSay = (t, err) => { const m = $('prMsg'); m.textContent = t || ''; m.style.color = err ? '' : 'var(--muted)'; };


  function prLive() {
    const box = $('prLive');
    if (prDlg().hidden || !prName || !user) { box.hidden = true; return; }
    let label = '', cls = '', canWatch = false;
    if (prSelf) {
      if (!liveOpen()) { box.hidden = true; return; }
      const st = myStatus();
      label = statusLabel(st);
      if (pubOn && liveCfg.watch) label += ' \u00B7 friends can watch';
      else if (st === 'playing' && !liveCfg.watch) label += ' \u00B7 watching is turned off';
      cls = st === 'online' ? 'on' : 'busy';
      if (!liveCfg.show) { label = 'Hidden from friends'; cls = ''; }
    } else {
      const p = presence.get(prName.toLowerCase());
      if (p) { label = statusLabel(p.status); cls = p.status === 'online' ? 'on' : 'busy'; canWatch = !!p.watch; }
      else label = 'Offline';
    }
    box.hidden = false;
    $('prDot').className = 'dot' + (cls ? ' ' + cls : '');
    $('prLiveTxt').textContent = label;
    $('prWatch').hidden = !canWatch;
  }

  let prData = null, prPick = 'blitz';
  const prInline = () => prDlg().classList.contains('blInline');
  const prRatings = () => drawRatings('pr', prData, prPick, k => { prPick = k; prRatings(); });
  async function openProfile(name) {
    prName = name; prSelf = !!user && name.toLowerCase() === user.toLowerCase();
    $('prName').textContent = name; $('prStats').textContent = ''; $('prWas').hidden = true; prSay('');
    $('prAv').replaceWith(Object.assign(avatarNode(name, 0, true), { id: 'prAv' }));
    window.blProgress?.badge('prStats', null); $('prBioView').hidden = $('prMore').hidden = true; $('prChal').hidden = prSelf;
    if (frDlg().classList.contains('blInline')) window.blShowPlayer(name);   // on the Profile page it takes the place of the friends list
    window.blStats?.friend(null);
    prDlg().hidden = false; prDlg().querySelector('.box').scrollTop = 0; prLive();
    $('prClose').textContent = prInline() ? 'Back to friends' : 'Close';
    try {
      const r = await api('/api/profile/' + encodeURIComponent(name) + '?full=1');
      if (prName !== name) return;
      $('prName').textContent = r.name; if (r.flame) $('prName').append(window.blFlame?.(r.flame) || '');
      $('prAv').replaceWith(Object.assign(avatarNode(r.name, r.av, true), { id: 'prAv' }));
      if (r.joined) $('prStats').textContent = 'Joined ' + new Date(r.joined).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      window.blProgress?.badge('prStats', r.progress);
      $('prWas').hidden = !r.formerly; $('prWas').textContent = 'Formerly known as ' + (r.formerly || []).join(', ');
      $('prBioView').textContent = r.bio || 'No description yet.'; $('prBioView').hidden = false;
      prData = { ratings: r.ratings || {}, history: r.history || {}, puzzle: r.rating };
      const most = Object.entries(prData.ratings).sort((a, b) => b[1].n - a[1].n)[0];
      prPick = most ? most[0] : 'blitz'; prRatings(); drawRanked('pr', r.ranked);
      const rec = r.record || { n: 0, w: 0, d: 0, l: 0 }, grid = $('prGrid'); grid.replaceChildren();
      for (const [k, v] of [['Online games', rec.n], ['Won', rec.w], ['Drawn', rec.d], ['Lost', rec.l],
        ['Puzzle rating', r.rating], ['Puzzles solved', r.solved], ['Best streak', r.streak], ['Rush best', r.rush]]) {
        const c = mk('div', 'stat'); c.append(mk('b', null, v == null ? '\u2013' : String(v)), mk('span', null, k)); grid.appendChild(c);
      }
      $('prH2h').textContent = r.h2h ? h2hText(r.h2h, r.name) : '';
      $('prMore').hidden = false; if (r.stats && !prSelf) window.blStats?.friend(r.name);
    } catch (e) { if (prName === name) prSay(e.status ? e.message : 'Could not reach the server.', true); }
  }
  const closeProfile = () => { if (prInline()) window.blShowFriends(); else prDlg().hidden = true; };

  async function loadBitmap(file) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) {
      return await new Promise((res, rej) => {
        const u = URL.createObjectURL(file), im = new Image();
        im.onload = () => { URL.revokeObjectURL(u); res(im); };
        im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('bad image')); };
        im.src = u;
      });
    }
  }
  async function pickPhoto(file) {
    if (!file) return;
    meSay('Processing\u2026');
    try {
      const bmp = await loadBitmap(file), S = 160;
      const c = document.createElement('canvas'); c.width = c.height = S;
      const ctx = c.getContext('2d'), m = Math.min(bmp.width, bmp.height);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S, S);
      ctx.drawImage(bmp, (bmp.width - m) / 2, (bmp.height - m) / 2, m, m, 0, 0, S, S);
      const r = await api('/api/profile/avatar', 'POST', { image: c.toDataURL('image/jpeg', 0.85) });
      mePhoto(r.av); meSay('Photo updated.'); if (fr) frRender();
    } catch (e) { meSay(e.status ? e.message : 'That file could not be used as a photo.', true); }
    $('prFile').value = '';
  }
  async function removePhoto() {
    try { await api('/api/profile/avatar/delete', 'POST', {}); mePhoto(0); meSay('Photo removed.'); }
    catch (e) { meSay(e.status ? e.message : 'Could not reach the server.', true); }
  }
  async function saveBio() {
    try { const r = await api('/api/profile', 'POST', { bio: $('prBio').value }); $('prBio').value = r.bio; $('prCount').textContent = r.bio.length; meSay('Saved.'); }
    catch (e) { meSay(e.status ? e.message : 'Could not reach the server.', true); }
  }


  // ----- live connection: online status, instant invites, spectating -----
  let wasLive = false, ws = null, wsTries = 0, wsTimer = 0, wsPing = 0, wantLive = false;
  const presence = new Map();
  let liveCfg = { show: true, watch: true };
  try { Object.assign(liveCfg, JSON.parse(rd('chessfile.live') || '{}')); } catch (e) {}
  let lastStatus = '', pubSig = '', pubOn = false, liveOpp = '', SPEC = null;
  const liveOpen = () => !!ws && ws.readyState === 1;
  const sendLive = o => { if (liveOpen()) { try { ws.send(JSON.stringify(o)); } catch (e) {} } };
  const statusLabel = st => ({ online: 'Online', playing: 'In a game', puzzles: 'Solving puzzles', battle: 'In a Puzzle Battle', analysis: 'Analysing', watching: 'Watching a game' }[st] || 'Online');

  function saveLiveCfg() {
    wr('chessfile.live', JSON.stringify(liveCfg));
    try { window.__acctTouch('chessfile.live'); } catch (e) {}
    sendLive({ t: 'hello', hide: !liveCfg.show, share: liveCfg.watch });
    if (!liveCfg.watch) { pubOn = false; pubSig = ''; }
  }

  function connectLive() {
    if (!user || ws || !('WebSocket' in window)) return;
    const q = '?hide=' + (liveCfg.show ? 0 : 1) + '&share=' + (liveCfg.watch ? 1 : 0);
    let sock;
    try { sock = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/live' + q); } catch (e) { return; }
    ws = sock;
    sock.onopen = () => {
      wsTries = 0; lastStatus = ''; pubSig = ''; pubOn = false;
      let asked = 0; heard = Date.now();
      clearInterval(wsPing); wsPing = setInterval(() => {
        if (!liveOpen()) return;
        if (asked > heard && Date.now() - asked > 15000) {   // a device that slept or changed networks can hold on to a dead connection
          sock.onclose = null; try { sock.close(); } catch (e) {}
          gone({}); return;
        }
        asked = Date.now(); try { ws.send('ping'); } catch (e) {}
      }, 25000);
      if (SPEC && !SPEC.tour) sendLive({ t: 'watch', name: SPEC.name });
      liveTick(); window.blMatch?.link(true); window.blTour?.link(); window.blSlow?.link(); window.blParty?.link(); netBeat();
      if (wasLive) { frAt = 0; frLoad(); }   // something may have happened in between
      wasLive = true;
    };
    let heard = 0;
    sock.onmessage = ev => {
      heard = Date.now();
      if (ev.data === 'pong') return;
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'presence') {
        if (m.online) presence.set(String(m.name).toLowerCase(), { name: m.name, status: m.status, watch: !!m.watch });
        else presence.delete(String(m.name).toLowerCase());
        if (frOpen) frRender();
        prLive();
      } else if (m.t === 'poke') {
        frLoad(true).then(() => { if (m.what === 'friends') sendLive({ t: 'refresh' }); });
      } else if (m.t === 'haunt' || m.t === 'say') { if (window.__ghost) window.__ghost.message(m); }
      else if (m.t === 'beat') beatHeard(m);
      else if (/^mm_/.test(m.t)) window.blMatch?.message(m);
      else if (m.t === 'tour') window.blTour?.message(m);
      else if (m.t === 'slow') window.blSlow?.message(m);
      else if (m.t === 'party') window.blParty?.message(m);   // Bughouse and Puzzle Royale
      else if (m.t === 'react') window.blCrowd.told(m);
      else if (m.t === 'react_no') window.blCrowd.kept();
      else if (m.t === 'tour_none') window.blTour?.watched?.(m);
      else if (m.t === 'game') { window.blCrowd.fresh(m.name + m.game.id); if (m.tour) { window.blTour?.watched?.(m); if (!SPEC || SPEC.tour !== m.tour) return; SPEC.name = m.name; } specApply(m.name, m.game); }
      else if (m.t === 'game_gone') { if (m.tour) window.blTour?.watched?.(m); if (SPEC && SPEC.name.toLowerCase() === String(m.name).toLowerCase()) specBar(m.name + '\u2019s game has ended.', true); }
      else if (m.t === 'waiting') specBar(m.name + ' is not in a game right now. This will update when they start one.');
      else if (m.t === 'watch_err') { if (typeof toast === 'function') toast(m.msg || 'Could not watch that game.'); stopWatching(); }
    };
    const gone = sock.onclose = ev => {
      if (ws === sock) ws = null;
      if (ev.code === 4001) checkMe();   // the name or password changed, maybe on another device
      window.blMatch?.link(false);
      clearInterval(wsPing); presence.clear(); if (frOpen) frRender();
      if (user && wantLive) { clearTimeout(wsTimer); wsTimer = setTimeout(connectLive, blFull.on() ? 300000 : Math.min(30000, 1500 * Math.pow(2, wsTries++))); }
    };
    sock.onerror = () => {};
  }

  function liveSync() {
    wantLive = !!user;
    if (user && !ws) connectLive();
    if (!user && ws) { try { ws.close(); } catch (e) {} ws = null; presence.clear(); stopWatching(true); }
  }

  const myStatus = () => {
    if (window.blParty?.playing?.()) return 'playing';
    if (mode === 'puz') return (typeof puzKind !== 'undefined' && puzKind === 'battle') ? 'battle' : 'puzzles';
    if (mode === 'ana') return SPEC ? 'watching' : 'analysis';
    if ((mode === 'cpu' || mode === 'net' || mode === 'two' || mode === 'li') && log && log.length && !over && !window.blBots?.fighting()) return 'playing';
    return 'online';
  };

  const boardText = b => { let t = ''; for (let i = 0; i < 64; i++) { if (i && i % 8 === 0) t += '/'; t += b[i] || '1'; } return t.replace(/1+/g, x => x.length); };   // the pieces only, so that a small board can show any variant
  function livePublish() {
    const playing = liveCfg.watch && !window.blBots?.fighting() && (mode === 'cpu' || mode === 'two' || mode === 'net') && log && log.length > 0;
    if (!playing) { if (pubOn) { sendLive({ t: 'game_clear' }); pubOn = false; pubSig = ''; } return; }
    const G = window.__ghost && window.__ghost.tail();
    const sig = gameSeq + ':' + (G ? G.fen : '') + log.length + ':' + (over ? 1 : 0) + ':' + (ck ? ck.side : '') + ':' + (typeof result === 'string' ? result : '');
    if (sig === pubSig) return;
    pubSig = sig; pubOn = true;
    const std = toFen(initial()), startFen = G ? G.fen : toFen(log[0].prev);
    const opp = mode === 'cpu' ? cpuName() : mode === 'two' ? 'Guest' : (cleanName(net && net.oppName) || liveOpp || 'Opponent');
    const meWhite = mode === 'two' ? true : human === 'w';
    sendLive({ t: 'game', game: { id: String(gameSeq), start: startFen === std ? '' : startFen, ucis: (G ? G.log : log).map(e => uci(e.move)),
      white: meWhite ? user : opp, black: meWhite ? opp : user, over: !!over, res: over ? statusEl.textContent : '', mode, fen: boardText(cur.b), fog: VAR === 'fog',
      clk: ck ? { w: Math.round(ckRemain('w')), b: Math.round(ckRemain('b')), side: over ? '' : ck.side || '' } : null } });
  }

  function liveTick() {
    if (!liveOpen()) return;
    if (mode !== 'net') liveOpp = '';
    const st = myStatus();
    if (st !== lastStatus) { lastStatus = st; sendLive({ t: 'status', s: st }); }
    livePublish();
    if (SPEC && mode !== 'ana') stopWatching();
    prLive();
  }

  // ----- watching a friend -----
  function specBar(text, ended) {
    const b = $('specBar'); b.hidden = false; b.classList.toggle('ended', !!ended);
    $('specTxt').textContent = (ended ? '' : '\u25CF ') + text;
  }
  // while a friend is playing, the engine stays off unless you ask for it: half the fun is not knowing
  function specEngine(on) {
    if (!AN || mode !== 'ana' || AN.engineOn === on) return;
    AN.engineOn = on; AN.info = null; if (!on) Eng.stop();
    renderAna(); if (on) anaSchedule();
  }
  window.blWatchClock = c => {
    const k = SPEC && SPEC.clk; if (!k) return '';
    return fmtClock(Math.max(0, k[c] - (k.side === c ? performance.now() - k.t : 0)));
  };
  setInterval(() => { if (SPEC && SPEC.clk && SPEC.clk.side && mode === 'ana') renderClocks(); }, 500);
  $('engToggle').addEventListener('click', () => { if (SPEC && AN) SPEC.eng = AN.engineOn; });
  function stopWatching(quiet) {
    if (SPEC) sendLive({ t: 'unwatch' });
    const was = SPEC;
    SPEC = null; if (was) { specEngine(true); if (mode === 'ana') renderClocks(); } $('specBar').hidden = true;
  }
  function watchFriend(name) {
    if (!liveOpen()) { if (typeof toast === 'function') toast('Not connected right now. Try again in a moment.'); return; }
    guard(() => {
      closeFr();
      modeSel.value = 'ana'; newGame();
      try { syncModeUI(); } catch (e) {}
      showPage('analysis');
      SPEC = { name, gid: '', start: '', ucis: [], tail: null };
      specBar('Connecting to ' + name + '\u2026');
      sendLive({ t: 'watch', name });
    }, null, 'Watching a friend will end the game in progress.');
  }
  // A game of a tournament, on the big board. js/tour-watch.js is already watching it, so the news keeps coming
  function watchTour(m) {
    guard(() => {
      modeSel.value = 'ana'; newGame();
      try { syncModeUI(); } catch (e) {}
      showPage('analysis');
      SPEC = { name: m.name, tour: m.tour, gid: '', start: '', ucis: [], tail: null };
      specApply(m.name, m.game);
    }, null, 'Watching will end the game in progress.');
  }
  function specApply(name, g) {
    if (!SPEC || mode !== 'ana' || !AN || SPEC.name.toLowerCase() !== String(name).toLowerCase() || !g || !Array.isArray(g.ucis)) return;
    const same = SPEC.gid === g.id && SPEC.start === g.start && SPEC.tail && SPEC.ucis.length <= g.ucis.length && SPEC.ucis.every((u, i) => u === g.ucis[i]);
    if (!same) {
      let start;
      try { start = g.start ? fromFen(normFen(g.start)) : initial(); } catch (e) { return; }
      let st = start; const moves = [];
      for (const u of g.ucis) { const m = genLegal(st).find(x => uci(x) === u); if (!m) break; moves.push(m); st = makeMove(st, m); }
      anaStart({ start, moves, meta: { white: g.white, black: g.black, result: '*' }, flipped: String(g.black).toLowerCase() === SPEC.name.toLowerCase() });
      const ml = mainline(); SPEC.tail = ml[ml.length - 1];
      anaGo(SPEC.tail);
    } else if (g.ucis.length > SPEC.ucis.length) {
      const atLive = AN.node === SPEC.tail;
      let n = SPEC.tail;
      for (const u of g.ucis.slice(SPEC.ucis.length)) { const m = genLegal(n.st).find(x => uci(x) === u); if (!m) break; n = addChild(n, m); }
      if (n !== SPEC.tail) {
        SPEC.tail = n;
        if (atLive) { anaGo(n); try { Snd.forMove(n.san); } catch (e) {} } else update();
      }
    }
    SPEC.gid = g.id; SPEC.start = g.start; SPEC.ucis = g.ucis.slice();
    SPEC.clk = g.clk ? { w: +g.clk.w || 0, b: +g.clk.b || 0, side: g.over ? '' : g.clk.side, t: performance.now() - (+g.clk.ago || 0) } : null;
    specEngine(!!g.over || !!SPEC.eng); renderClocks();
    specBar((g.over ? (g.res || 'Game over') + ' \u00B7 ' : 'LIVE \u00B7 ') + 'Watching ' + name + ' (' + g.white + ' vs ' + g.black + ')', !!g.over);
  }

  // ----- friends -----
  // Over the live connection the server says when something changes, so then the list is only asked for now and then
  let fr = null, frOpen = false, frTimer = 0, frAt = 0;
  const frOld = ms => Date.now() - frAt > ms;
  const shownInv = new Set();
  const frDlg = () => $('frDlg');
  const mk = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const mkBtn = (label, fn, cls) => { const b = mk('button', cls, label); b.type = 'button'; b.onclick = fn; return b; };
  const say = (t, err) => { const m = $('frMsg'); m.textContent = t || ''; m.className = 'fMsg' + (err ? ' err' : ''); };
  const askOK = (title, text, ok) => typeof confirmDialog === 'function'
    ? confirmDialog({ title, text, ok, cancel: 'Cancel', danger: true }) : Promise.resolve(confirm(title + ' ' + text));

  async function frLoad(force) {
    if (!user || document.hidden && !frOpen && !force) return;
    frAt = Date.now();
    try { fr = await api('/api/friends'); }
    catch (e) { if (e.status === 401) { user = null; wr(NAME, null); } paintButton(); return; }
    paintButton(); notifyInvites();
    if (frOpen) frRender();
  }

  function notifyInvites() {
    if (!fr || typeof toast !== 'function') return;
    for (const inv of fr.invites) {
      if (shownInv.has(inv.id)) continue;
      shownInv.add(inv.id);
      toast(inv.name + ' challenged you: ' + inviteName(inv) + '.', { actions: [
        { label: 'Join', primary: true, fn: () => acceptInvite(inv) },
        { label: 'Not now', fn: () => dismissInvite(inv) }
      ]});
    }
  }

  function dismissInvite(inv) {
    if (fr) fr.invites = fr.invites.filter(i => i.id !== inv.id);
    paintButton(); if (frOpen) frRender();
    api('/api/invite/dismiss', 'POST', { id: inv.id }).catch(() => {});
  }

  function acceptInvite(inv) {
    if (inv.kind === 'fps') { guard(() => { dismissInvite(inv); location.href = 'fps.html?room=' + encodeURIComponent(inv.code); }, null, 'Joining will end the game in progress.'); return; }
    const kindOK = inv.kind === 'battle' ? typeof runBusyState === 'function' && !runBusyState() : true;
    if (!kindOK) { toast('Finish your current puzzle run first. The invite stays in your Friends list.', { ms: 5000 }); return; }
    const go = () => {
      dismissInvite(inv); closeFr();
      if (inv.kind === 'battle') {
        puzKind = 'battle'; kindSel.value = 'battle'; modeSel.value = 'puz'; newGame(); battleJoin(inv.code);
      } else {
        modeSel.value = 'net'; newGame(); joinGame(inv.code); liveOpp = inv.name;
      }
      try { syncModeUI(); } catch (e) {}
      closeProfileQuiet(); showPage(inv.kind === 'battle' ? 'puzzle' : 'game');
    };
    guard(go, null, 'Joining will end the game in progress.');
  }

  function whenReady(getCode, done, fail) {
    const t0 = Date.now();
    const iv = setInterval(() => {
      let c = null; try { c = getCode(); } catch (e) {}
      if (c) { clearInterval(iv); done(c); }
      else if (Date.now() - t0 > 12000) { clearInterval(iv); fail(); }
    }, 250);
  }

  // leave the Profile page (or the home page) for the board
  function showPage(page) { history.pushState(null, '', '#' + page); dispatchEvent(new PopStateEvent('popstate')); }

  // ----- the challenge window: any variant, time control and side, a Puzzle Battle, or FPS Chess -----
  const CH_KEY = 'chessfile.challenge';   // the last choices, kept on this device
  let chName = '';
  const chIsChess = v => !!VARS[v] || v === 'odds' || v === 'army';
  function chInit() {
    const copy = (to, from) => { for (const o of $(from).options) if (!('solo' in o.dataset)) $(to).add(new Option(o.text, o.value)); };
    copy('chGame', 'variant');
    ['odds', 'army', 'slow'].forEach((v, i) => $('chGame').add(new Option(['Odds: a head start for somebody', 'Build your army', 'Take your time: a day or more per move'][i], v), i + 1));   // js/deals.js, js/slow.js
    for (const [k, g] of Object.entries(blDealRules.GIVE)) $('chGive').add(new Option(k === 'none' ? 'Twice as much time' : g.name, k));
    for (const n of blDealRules.POINTS) $('chPts').add(new Option(n, n)); $('chPts').value = '39'; $('chGive').value = 'queen';
    $('chGame').add(new Option('Blunderground', 'fps')); $('chGame').add(new Option('Puzzle Battle', 'battle'));
    copy('chTc', 'tc'); copy('chRunMins', 'runMins'); copy('chStrikes', 'runStrikes');
    let last = {}; try { last = JSON.parse(rd(CH_KEY) || '{}') || {}; } catch (e) {}
    $('chTc').value = '10|0'; $('chRunMins').value = '3';
    for (const id of ['chGame', 'chTc', 'chSide', 'chRunMins', 'chStrikes', 'chGive', 'chHelp', 'chPts']) if ([...$(id).options].some(o => o.value === last[id])) $(id).value = last[id];
    for (const id of ['chMin', 'chInc']) if (Number.isFinite(+last[id]) && last[id] !== '') $(id).value = last[id] ?? $(id).value;
    $('chGame').onchange = $('chTc').onchange = $('chGive').onchange = chPaint;
    $('chCancel').onclick = () => { $('chDlg').hidden = true; };
    $('chDlg').addEventListener('mousedown', e => { if (e.target === $('chDlg')) $('chDlg').hidden = true; });
    $('chGo').onclick = () => {
      const save = {}; for (const id of ['chGame', 'chTc', 'chSide', 'chRunMins', 'chStrikes', 'chGive', 'chHelp', 'chPts', 'chMin', 'chInc']) save[id] = $(id).value;
      wr(CH_KEY, JSON.stringify(save));
      const game = $('chGame').value, [min, inc] = $('chTc').value === 'custom'
        ? [Math.min(180, Math.max(0.1, +$('chMin').value || 10)), Math.min(60, Math.max(0, Math.round(+$('chInc').value || 0)))] : $('chTc').value.split('|').map(Number);
      $('chDlg').hidden = true;
      if (game === 'slow') { closeProfileQuiet(); closeFr(); window.blGo('slow=new-' + chName); return; }
      const give = $('chGive').value, deal = game === 'odds' ? { game, give, clock: give === 'none' ? 2 : 1, mine: $('chHelp').value === 'me' } : game === 'army' ? { game, points: +$('chPts').value } : null;
      challenge(chName, { deal, game, tc: chIsChess(game) ? { min, inc } : { min: 0, inc: 0 }, side: $('chSide').value, mins: $('chRunMins').value, strikes: $('chStrikes').value });
    };
  }
  function chPaint() {
    const g = $('chGame').value, chess = chIsChess(g);
    $('chTcRow').hidden = !chess; $('chCustom').hidden = !chess || $('chTc').value !== 'custom';
    $('chSideRow').hidden = !(chess || g === 'checkers'); $('chBattle').hidden = g !== 'battle';
    $('chGo').disabled = g === 'odds' && $('chGive').value === 'none' && $('chTc').value === '0|0'; $('chOdds').hidden = g !== 'odds'; $('chPtsRow').hidden = g !== 'army'; $('chGo').textContent = g === 'slow' ? 'Pick the details' : 'Send challenge';
    $('chNote').textContent =
      g === 'odds' ? ($('chGive').value === 'none' && $('chTc').value === '0|0' ? 'With no clock there is no time to give away. Pick a clock.' : 'The rematch swaps the colors, not the head start. Not rated.') :
      g === 'army' ? 'You both buy pieces with the same points, and nobody sees the other army until both are done. Not rated.' :
      g === 'slow' ? 'Never online together? The game waits on Home until you get around to it. Not rated.' :
      g === 'fps' ? 'Every capture is a first-person duel. You play the color you last picked there. Changes your Blunderground rating.' :
      g === 'battle' ? 'Race through the same puzzles. Changes your Puzzle Battle rating.' :
      g === 'fourp' ? 'You host as Red. Challenge up to three friends, then press Start game. Bots fill empty seats and do not affect ratings.' :
      (VAR_HELP[g] ? VAR_HELP[g] + ' ' : '') + (g === 'std' && $('chTc').value === '0|0' ? 'Unlimited standard games are not rated.' : 'This game is rated.');
  }
  function openChallenge(name) {
    chName = name; $('chTitle').textContent = 'Challenge ' + name; chPaint(); $('chDlg').hidden = false; $('chGame').focus();
  }
  const inviteName = inv => inv.kind === 'battle' ? 'Puzzle Battle' : inv.kind === 'fps' ? 'Blunderground' :
    !inv.variant ? 'Online game' : OL_CASUAL['v_' + inv.variant] ? OL_CASUAL['v_' + inv.variant] + ' \u00B7 ' + tcLabel(inv.tc || { min: 0, inc: 0 }) : (VARS[inv.variant] || ALT[inv.variant] || 'Online game') + (VARS[inv.variant] ? ' \u00B7 ' + tcLabel(inv.tc || { min: 0, inc: 0 }) : '');

  function challenge(name, o) {
    const kind = o.game === 'battle' ? 'battle' : 'game';
    const leaveFriends = page => { closeProfileQuiet(); closeFr(); showPage(page); };
    const send = code => api('/api/invite', 'POST', { username: name, kind, code, ...(kind === 'game' ? { variant: o.game, tc: o.tc } : {}) })
      .then(() => toast('Invited ' + name + '. Waiting for them to join.', { ms: 5000 }))
      .catch(e => toast(e.message || 'Could not send the invite.'));
    if (o.game === 'fps') { guard(() => { location.href = 'fps.html?invite=' + encodeURIComponent(name); }, null, 'Leaving will end the game in progress.'); return; }
    if (o.game === 'fourp' && net && net.role === 'host' && net.altKind === 'fourp' && !alt.live && net.peer && net.peer.open) {   // more friends for the same table
      leaveFriends('game'); send(net.code); return;
    }
    if (kind === 'battle' && runBusyState()) { toast('Finish your current puzzle run first.'); return; }
    const go = () => {
      if (kind === 'battle') {
        puzKind = 'battle'; kindSel.value = 'battle'; modeSel.value = 'puz'; newGame();
        runMinsEl.value = o.mins; runStrikesEl.value = o.strikes; runMinsEl.dispatchEvent(new Event('change'));
        battleCreate();
      } else {
        modeSel.value = 'net'; newGame();
        $('variant').value = o.deal ? 'std' : o.game; $('variant').dispatchEvent(new Event('change'));
        setTCUI(o.tc); sideSel.value = o.side;
        blDeals.host(o.deal); createGame();
      }
      liveOpp = name;
      try { syncModeUI(); } catch (e) {}
      leaveFriends(kind === 'battle' ? 'puzzle' : 'game');
      const getCode = kind === 'battle'
        ? () => battle.role === 'host' && battle.peer && battle.peer.open ? battle.code : null
        : () => net && net.role === 'host' && net.peer && net.peer.open ? net.code : null;
      whenReady(getCode, send, () => toast('Could not start the game, so no invite was sent.'));
    };
    guard(go, null, 'Starting a new game will end the one in progress.');
  }
  const closeProfileQuiet = () => { prDlg().classList.remove('blInline'); prDlg().hidden = true; };

  async function act(path, data, okMsg) {
    try { await api(path, 'POST', data); if (okMsg) say(okMsg); }
    catch (e) { say(e.status ? e.message : 'Could not reach the server.', true); }
    await frLoad();
  }

  async function addFriend() {
    const name = $('frName').value.trim();
    if (!name) return;
    try {
      const r = await api('/api/friends/request', 'POST', { username: name });
      say(r.status === 'friends' ? 'You and ' + r.name + ' are now friends.' : 'Request sent to ' + r.name + '.');
      $('frName').value = '';
    } catch (e) { say(e.status ? e.message : 'Could not reach the server.', true); }
    await frLoad();
  }

  function section(box, title) { box.appendChild(mk('h3', null, title)); }

  function frRender() {
    const box = $('frBody'); box.textContent = '';
    if (!fr) { box.appendChild(mk('p', 'fEmpty', 'Loading\u2026')); return; }
    $('frAllow').checked = fr.allowRequests;

    if (fr.invites.length) {
      section(box, 'Invites');
      for (const inv of fr.invites) {
        const row = mk('div', 'fRow'), g = mk('div', 'fGrow');
        g.append(mk('span', 'fName', inv.name), mk('span', 'fSub', inviteName(inv)));
        row.append(g, mkBtn('Join', () => acceptInvite(inv), 'primary'), mkBtn('Dismiss', () => dismissInvite(inv)));
        box.appendChild(row);
      }
    }
    if (fr.incoming.length) {
      section(box, 'Friend requests');
      for (const n of fr.incoming) {
        const row = mk('div', 'fRow'), g = mk('div', 'fGrow');
        g.append(mk('span', 'fName', n));
        row.append(g, mkBtn('Accept', () => act('/api/friends/respond', { username: n, accept: true }), 'primary'),
          mkBtn('Decline', () => act('/api/friends/respond', { username: n, accept: false })));
        box.appendChild(row);
      }
    }

    section(box, 'Your friends (' + fr.friends.length + ')');
    if (!fr.friends.length) box.appendChild(mk('p', 'fEmpty', 'No friends yet. Add someone by their exact username.'));
    const pres = f => presence.get(f.name.toLowerCase());
    const ordered = fr.friends.slice().sort((a, b) => (pres(b) ? 1 : 0) - (pres(a) ? 1 : 0));
    for (const f of ordered) {
      const row = mk('div', 'fRow'), g = mk('div', 'fGrow'), pr = pres(f);
      const bits = [];
      if (pr) bits.push(statusLabel(pr.status));
      if (f.rating) bits.push('Puzzles ' + f.rating);
      if (f.rush) bits.push('Rush best ' + f.rush);
      const nm = mk('span', 'fName link', f.name); nm.tabIndex = 0; nm.setAttribute('role', 'button');
      nm.onclick = () => openProfile(f.name); nm.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProfile(f.name); } };
      if (f.flame) nm.append(window.blFlame?.(f.flame) || '');
      g.append(nm);
      if (bits.length) g.append(mk('span', 'fSub', bits.join(' \u00B7 ')));
      const more = mk('div', 'fMore'); more.hidden = true;
      more.append(
        mkBtn('Remove friend', async () => { if (await askOK('Remove ' + f.name + '?', 'You will no longer be friends.', 'Remove')) act('/api/friends/remove', { username: f.name }); }),
        mkBtn('Block', async () => { if (await askOK('Block ' + f.name + '?', 'They are removed from your friends and cannot send you requests.', 'Block')) act('/api/block', { username: f.name }); })
      );
      const avw = mk('div', 'avWrap'), dot = mk('span', 'dot' + (pr ? (pr.status === 'online' ? ' on' : ' busy') : ''));
      avw.append(avatarNode(f.name, f.av), dot);
      row.append(avw, g, ...(pr && pr.watch ? [mkBtn('Watch', () => watchFriend(f.name))] : []), mkBtn('Challenge', () => openChallenge(f.name), 'primary'),
        mkBtn('\u22EF', () => { more.hidden = !more.hidden; }), more);
      box.appendChild(row);
    }

    if (fr.outgoing.length) {
      section(box, 'Waiting for a reply');
      for (const n of fr.outgoing) {
        const row = mk('div', 'fRow'), g = mk('div', 'fGrow');
        g.append(mk('span', 'fName', n));
        row.append(g, mkBtn('Cancel', () => act('/api/friends/cancel', { username: n })));
        box.appendChild(row);
      }
    }
    if (fr.blocked.length) {
      section(box, 'Blocked');
      for (const n of fr.blocked) {
        const row = mk('div', 'fRow'), g = mk('div', 'fGrow');
        g.append(mk('span', 'fName', n));
        row.append(g, mkBtn('Unblock', () => act('/api/unblock', { username: n })));
        box.appendChild(row);
      }
    }
  }

  function openFr() {
    if (!user) return;
    frOpen = true; say(''); frDlg().hidden = false; $('frShow').checked = liveCfg.show; $('frWatch').checked = liveCfg.watch; frRender(); frLoad();
    clearInterval(frTimer); frTimer = setInterval(() => { if (!liveOpen() || frOld(29000)) frLoad(); }, 6000);
  }
  function closeFr() { frOpen = false; clearInterval(frTimer); frDlg().hidden = true; }

  function init() {
    $('acctBtn').onclick = showDialog;
    $('aTabIn').onclick = () => setMode('in'); $('aTabNew').onclick = () => setMode('new');
    $('aGo').onclick = submit; $('aCancel').onclick = closeDialog; $('aClose').onclick = closeDialog;
    $('aOutBtn').onclick = signOut; $('aNow').onclick = syncNow; $('aDel').onclick = deleteAccount;
    for (const id of ['aUser', 'aPass']) $(id).addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
    dlg().addEventListener('mousedown', e => { if (e.target === dlg()) closeDialog(); });
    window.addEventListener('keydown', e => { if (e.key === 'Escape' && !dlg().hidden) closeDialog(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && user) { clearTimeout(pushTimer); push(true).catch(() => {}); }
    });
    $('prWatch').onclick = () => { const n = prName; closeProfile(); watchFriend(n); };
    $('prChal').onclick = () => openChallenge(prName);
    chInit();
    $('prClose').onclick = closeProfile; $('prPick').onclick = () => $('prFile').click(); $('prRemove').onclick = removePhoto; $('prSave').onclick = saveBio;
    $('prFile').addEventListener('change', () => pickPhoto($('prFile').files[0]));
    $('prBio').addEventListener('input', () => { $('prCount').textContent = $('prBio').value.length; });
    prDlg().addEventListener('mousedown', e => { if (e.target === prDlg()) closeProfile(); });
    window.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('chDlg').hidden) { $('chDlg').hidden = true; e.stopImmediatePropagation(); } }, true);
    window.addEventListener('keydown', e => { if (e.key === 'Escape' && !prDlg().hidden) { closeProfile(); e.stopImmediatePropagation(); } }, true);
    $('gCreate').onclick = createGoogle; $('gBack').onclick = () => { $('aPick').hidden = true; $('aOut').hidden = false; };
    $('gUser').addEventListener('keydown', e => { if (e.key === 'Enter') createGoogle(); });
    $('frShow').addEventListener('change', () => { liveCfg.show = $('frShow').checked; saveLiveCfg(); });
    $('frWatch').addEventListener('change', () => { liveCfg.watch = $('frWatch').checked; saveLiveCfg(); });
    $('specJump').onclick = () => { if (SPEC && SPEC.tail && AN) anaGo(SPEC.tail); };
    $('specStop').onclick = () => stopWatching();
    setInterval(liveTick, 500);
    $('frBtn').onclick = openFr; $('frClose').onclick = closeFr; $('frAdd').onclick = addFriend;
    $('frName').addEventListener('keydown', e => { if (e.key === 'Enter') addFriend(); });
    $('frAllow').addEventListener('change', () => act('/api/prefs', { allowRequests: $('frAllow').checked }));
    frDlg().addEventListener('mousedown', e => { if (e.target === frDlg()) closeFr(); });
    window.addEventListener('keydown', e => { if (e.key === 'Escape' && !frDlg().hidden) closeFr(); });
    setInterval(() => {
      if (!frOpen && (!liveOpen() || frOld(599000))) frLoad();
    }, 45000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (!liveOpen() || frOld(120000))) frLoad(); });
    // another tab switched accounts or signed out: this one follows. Its own memory must not be saved under the new account
    window.addEventListener('storage', e => {
      if (frozen || e.key !== NAME && e.key !== UID) return;
      if (e.key === UID && e.newValue && uid && +e.newValue !== uid) reloadNow();
      else if (e.key === NAME && (e.newValue || '') !== (user || '')) setTimeout(() => { if (!frozen) checkMe(); }, 1500);   // a new name, or a switch that is still busy
    });
    try { const hi = sessionStorage.getItem('blunderland.hello'); if (hi) { sessionStorage.removeItem('blunderland.hello'); if (hi === user) toast('You are now ' + hi + '.'); } } catch (e) {}
    paintButton();
    if (user) checkMe();
  }
  // check the session is still good and the name is still right, then pull anything newer from other devices
  function checkMe() {
    return askMe().then(async r => {
      if (!r.user) { user = null; wr(NAME, null); paintButton(); if (!dlg().hidden) showDialog(); return; }
      if (user && r.user !== user && (!uid || r.id === uid) && rd(WHO) === user.toLowerCase()) wr(WHO, r.user.toLowerCase());
      const before = user;
      user = r.user; gLinked = !!r.google; wr(NAME, user); paintButton(); frLoad();
      if (before !== user && !dlg().hidden) showDialog();
      if (gReady) $('gLinkWrap').hidden = gLinked;
      if (await sync()) reloadOnce();
    }).catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
