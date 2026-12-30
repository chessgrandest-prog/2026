// "Find a game": first somebody on Blunderland (accounts/hub.js pairs them up), then an offer to look on Lichess, or to play
// the computer while the search goes on. js/play-page.js shows what fields() and view() return.
(() => {
  'use strict';
  const KEY = 'blunderland.match', OFFER = 15, L = window.blLichess;
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };
  const button = (text, fn, cls) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const CLOCKS = ['3|2', '5|0', '10|0', '10|5', '15|10', '30|0'];
  const set = Object.assign({ tc: '10|0', rated: false, here: false }, lsGet(KEY, {})); if (!CLOCKS.includes(set.tc)) set.tc = '10|0';
  const save = () => lsSet(KEY, set);
  const time = tc => { const [min, inc] = tc.split('|').map(Number); return { min, inc }; }, name = tc => tc.replace('|', '+');
  const slow = tc => { const t = time(tc); return t.min * 60 + t.inc * 40 >= 480; };   // the fastest game Lichess gives to other sites
  const liClock = () => slow(set.tc) ? set.tc : '10|0';
  const signedIn = () => !!acctName();

  let Q = null;   // the search: { at: 'here' | 'lichess' | 'found', since, tc, rated, opp, note }
  const secs = () => Math.floor((Date.now() - Q.since) / 1000), offering = () => Q.at === 'here' && (secs() >= OFFER || !Q.linked);

  // ----- the form -----
  function fields(choice, again) {
    const out = [], li = L.account();
    out.push(choice('tc', 'Clock: minutes each + seconds added per move', CLOCKS.map(c => [c, name(c), slow(c) ? (time(c).min >= 30 ? 'Classical' : 'Rapid') : 'Blitz']), set.tc, v => { set.tc = v; save(); }));
    out.push(choice('rated', 'Counts?', [['0', 'Casual', 'Nothing at stake'], ['1', 'Rated', 'Hurts when you lose']], set.rated ? '1' : '0', v => { set.rated = v === '1'; save(); }));
    out.push(el('p', 'mmNote', (signedIn() ? 'Looks for a Blunderland player first. Nobody after ' + OFFER + ' seconds? Then you can try Lichess, or play the computer while you wait.' : 'Sign in to Blunderland to meet its players. Without that, Lichess is still open to you.')
      + (slow(set.tc) ? '' : ' Lichess only gives other sites games of 10+0 and slower, so there you would get 10+0.')
      + (set.rated ? ' On Lichess, rated means your real Lichess rating.' : '')));
    const go = el('button', 'primary ppGo', 'Find a game'); go.type = 'submit'; out.push(go);
    const links = el('p', 'ppLinks'); if (!signedIn()) links.append(button('Sign in or create an account', () => $('acctBtn').click()));
    links.append(button('Skip the line, go straight to Lichess', () => { start(true); }), button('Or join a tournament', () => window.blGo('tournaments')));
    out.push(links, account(li, again)); return out;
  }
  function account(li, again) {
    const box = el('div', 'mmAcct'), t = el('div');
    t.append(el('b', '', li ? 'Lichess: ' + li.name : 'Lichess: not connected'), el('span', '', li ? 'Blunderland can play games for you there, nothing else. It is forgotten when you sign out or switch accounts.' : 'Free, and you need an account there. Blunderland only asks to play games, never for your password.'));
    box.append(t, li ? button('Disconnect', async () => { if (window.blLock.on()) return window.blLock.say(); if (Q && Q.at === 'lichess') stop(); L.forget(); toast('Disconnected. Lichess forgot this device too.'); again(); }) : button('Connect', connect));
    return box;
  }
  async function connect() {
    const ok = await confirmDialog({ title: 'Connect your Lichess account?', ok: 'Go to Lichess', cancel: 'Not now',
      text: 'You sign in on lichess.org and come back here. Games there are real: real people, and rated ones change your real rating. While one is going, Blunderland locks its engine, analysis, lookup and training, because help gets accounts banned. Lichess is for people aged 15 and up, or younger with a parent\u2019s okay.' });
    if (ok) { set.here = true; save(); L.connect(); }
  }

  // ----- searching -----
  async function start(straight) {
    if (window.blLock.on()) return window.blLock.say();
    if (inProgress() && mode !== 'cpu' && mode !== 'two') return toast(mode === 'net' ? 'Finish your online game first. One disappointed opponent at a time.' : 'Finish your puzzle run first.');
    if (straight && !L.account()) return connect();
    if (signedIn()) try { if ((await window.__acct.api('/api/accounts')).playing) return toast('You have an online game going in another tab. Finish it first.', { ms: 6000 }); } catch (e) {}
    if (Q) return;
    Q = { at: 'here', since: Date.now(), tc: set.tc, rated: set.rated, linked: false, note: '' };
    if (straight) lichess(); else ask();
    draw();
  }
  function ask() { Q.at = 'here'; Q.linked = signedIn() && !!window.__acct.live({ t: 'mm_seek', ...time(Q.tc), rated: Q.rated }); }
  function stop() {
    if (!Q) return;
    if (Q.at === 'lichess') L.stopSeek(); else window.__acct.live({ t: 'mm_stop' });
    Q.toast?.close(); clearTimeout(Q.timer); Q = null; draw();
  }
  function lichess() {
    if (!L.account()) return connect();
    if (Q.linked) window.__acct.live({ t: 'mm_stop' });   // never two opponents at once
    const q = Q; Q.at = 'lichess'; Q.linked = false; Q.since = Date.now(); Q.note = ''; clearTimeout(Q.timer); Q.toast?.close(); draw();
    L.seek({ ...time(slow(Q.tc) ? Q.tc : '10|0'), rated: Q.rated }, text => { if (Q !== q) return; Q = null; draw(); toast(text, { ms: 7000 }); });
  }
  function bot() { window.blPlay.start({ who: 'cpu', tc: '0|0' }, null, { keep: true }); }

  // ----- what the server says -----
  function message(m) {
    if (m.t === 'mm_who') { others = Array.isArray(m.list) ? m.list : []; return drawWho(); }
    if (!Q || Q.at === 'lichess') { if (m.t === 'mm_found') window.__acct.live({ t: 'mm_stop' }); return; }
    const q = Q;
    if (m.t === 'mm_off') { q.toast?.close(); clearTimeout(q.timer); q.at = 'here'; q.opp = ''; draw(); }
    else if (m.t === 'mm_found') {
      q.at = 'found'; q.opp = cleanName(m.opp) || 'Somebody'; draw();
      try { Snd.tone(660, .25); } catch (e) {}
      const arm = ms => { clearTimeout(q.timer); q.timer = setTimeout(() => { if (Q !== q || q.at !== 'found') return; if (!q.said) { stop(); toast('Somebody was there, but you were not. The search has stopped.', { ms: 6000 }); } else { window.__acct.live({ t: 'mm_stop' }); ask(); draw(); } }, ms); };
      const yes = () => { if (Q !== q || q.at !== 'found') return; q.said = true; window.__acct.live({ t: 'mm_ok' }); arm(25000); draw(); };
      if (!inProgress() && !document.hidden) yes();
      else q.toast = toast(q.opp + ' wants a ' + name(q.tc) + ' game with you.', { ms: 20000, actions: [{ label: 'Play', primary: true, fn: yes }, { label: 'Not now', fn: stop }] });
      if (!q.said) arm(20000);
    } else if (m.t === 'mm_go' && q.at === 'found' && /^[A-Z2-9]{6}$/.test(m.code)) play(q, m);
  }
  function play(q, m) {
    const t = time(q.tc), casual = !q.rated; clearTimeout(q.timer); q.toast?.close();
    window.blHomeStrip.hold();   // a game against the computer waits until this one is over
    setTCUI(t); $('variant').value = 'std'; modeSel.value = 'net'; newGame();
    if (m.host) createGame({ code: m.code, color: m.color === 'b' ? 'b' : 'w', casual, up: () => { window.__acct.live({ t: 'mm_up' }); if (Q === q) Q = null; draw(); } });
    else { Q = null; joinGame(m.code, casual); }
    history.pushState(null, '', '#game'); dispatchEvent(new PopStateEvent('popstate')); closeDrawer(); syncModeUI(); draw();
    toast('Against ' + q.opp + ', ' + name(q.tc) + ', ' + (casual ? 'casual.' : 'rated.'), { ms: 3000 });
    const seq = gameSeq;
    setTimeout(() => {   // they never came
      if (mode !== 'net' || net && net.started || gameSeq - seq > 1) return;
      if (Q === q) { window.__acct.live({ t: 'mm_stop' }); Q = null; }
      teardownNet(); update(); toast('That opponent got away. Looking again.'); set.tc = q.tc; set.rated = q.rated; start(); window.blGo('play');
    }, 25000);
  }
  function link(up) { if (!up) { others = []; drawWho(); } if (!Q || Q.at === 'lichess') return; if (up) ask(); else { clearTimeout(Q.timer); Q.toast?.close(); Q.at = 'here'; Q.linked = false; } draw(); }

  // ----- on the screen -----
  let clock = null, was = '';
  function words() {
    const s = secs(), t = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    if (Q.at === 'found') return Q.said ? 'Found ' + Q.opp + '. Shaking hands\u2026' : Q.opp + ' is waiting for your answer.';
    return t + (Q.at === 'lichess' ? '  Looking on Lichess' + (Q.rated ? '' : '. Casual can take a while, rated is usually quicker') : Q.linked ? '  Looking on Blunderland' : '');
  }
  function view() {
    const box = el('div', 'mmBox'), tc = Q.at === 'lichess' && !slow(Q.tc) ? '10|0' : Q.tc; clock = el('p', 'mmTime', words()); clock.setAttribute('role', 'timer');
    box.append(el('h3', '', name(tc) + ', ' + (Q.rated ? 'rated' : 'casual')), clock);
    if (offering()) {
      box.append(el('p', '', !signedIn() ? 'You are not signed in to Blunderland, so its players can\u2019t find you.' : Q.linked ? 'Nobody here right now. They are all hiding from you. The search goes on, or:' : 'Can\u2019t reach the Blunderland server right now. Trying again. Meanwhile:'));
      const a = el('div', 'mmActs'), l = slow(Q.tc) ? '' : ' (10+0)';
      a.append(button('Find someone on Lichess' + l, lichess, 'primary'), button(Q.linked ? 'Play the computer while you wait' : 'Play the computer', () => { if (!Q.linked) stop(); bot(); })); box.append(a);
      if (Q.rated) box.append(el('p', 'mmNote', 'Rated there means your real Lichess rating.'));
    } else if (Q.at === 'lichess') box.append(el('p', 'mmNote', 'Stay near the board. The game starts the moment somebody says yes, and its clock does not wait for you.'));
    box.append(button('Stop looking', stop)); return box;
  }
  const pill = el('div'), pillText = button('', () => window.blGo('play')), pillStop = button('\u00D7', stop); pill.id = 'mmPill'; pill.hidden = true; pillStop.title = 'Stop looking'; pillStop.setAttribute('aria-label', 'Stop looking'); pill.append(pillText, pillStop); document.body.append(pill);
  // on Home, only while somebody else on Blunderland is looking for a game. The button joins whoever has waited longest
  let others = [];   // their games as '10|0|1' (minutes, increment, rated)
  const whoBox = el('div'); whoBox.id = 'mmWho'; whoBox.hidden = true; whoBox.setAttribute('role', 'status'); $('hsStrip').before(whoBox);
  let whoWas = '';
  function drawWho() {
    const list = Q || window.blLock.on() || inProgress() && mode !== 'cpu' && mode !== 'two' ? [] : others.filter(k => CLOCKS.includes(k.slice(0, -2)));
    if (list.join() === whoWas) return; whoWas = list.join();
    whoBox.hidden = !list.length; if (!list.length) return whoBox.replaceChildren();
    const tc = list[0].slice(0, -2), rated = list[0].endsWith('|1'), t = el('div'), kind = name(tc) + ', ' + (rated ? 'rated' : 'casual');
    t.append(el('b', '', list.length === 1 ? 'Somebody is looking for a game' : list.length + ' people are looking for a game'), el('span', '', (list.length === 1 ? kind : 'Longest wait: ' + kind) + '. Put them out of their misery.'));
    whoBox.replaceChildren(t, button('Play them', () => { set.tc = tc; set.rated = rated; set.here = true; save(); window.blGo('play'); start(); }, 'primary'));
  }
  const sig = () => !Q ? '' : [Q.at, Q.linked, Q.said, offering()].join();
  function draw() { was = sig(); window.blPlay?.draw(); tick(); }
  function tick() {
    drawWho();
    const lobby = $('blLobby'), open = lobby && !lobby.hidden;
    pill.hidden = !Q || !!open; if (!Q) return;
    if (sig() !== was) return draw();
    const t = words(); if (clock && clock.isConnected && clock.textContent !== t) clock.textContent = t;
    if (!pill.hidden && pillText.textContent !== t) pillText.textContent = t;
  }
  setInterval(tick, 500);
  addEventListener('pagehide', () => { if (Q && Q.at === 'lichess') L.stopSeek(); });

  window.blMatch = { on: () => !!Q, last: v => { if (v !== undefined) { set.here = v; save(); } return set.here; }, start: () => start(), stop, fields, view, message, link, draw,
    found: () => { if (Q) { Q = null; draw(); } },   // Lichess found somebody
    again: () => { window.blGo('play'); start(true); } };
})();
