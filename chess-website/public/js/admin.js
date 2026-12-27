// The owner panel. Loaded only after the server says this account is an admin.
// Having this file gives nobody any power: every action is a request that the server checks again (accounts/admin.js).
(() => {
  'use strict';
  const O = window.__ghost, api = (p, d) => window.__acct.api('/api/admin/' + p, d ? 'POST' : 'GET', d);
  const el = (tag, text, cls) => { const x = document.createElement(tag); if (text != null) x.textContent = text; if (cls) x.className = cls; return x; };
  const btn = (text, fn, cls) => { const b = el('button', text, cls); b.type = 'button'; b.onclick = fn; return b; };
  const row = (...kids) => { const d = el('div', null, 'ownRow'); d.append(...kids); return d; };

  const st = el('style', `
#ownDlg .box{width:min(94vw,600px);max-height:88vh;overflow:auto;text-align:left;font-family:system-ui,sans-serif}
#ownDlg h2{margin:0}#ownDlg h3{margin:18px 0 6px;font-size:.95rem}#ownDlg p{margin:6px 0;color:var(--muted);font-size:.85rem}
#ownDlg .ownRow{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0}
#ownDlg :is(input,select){flex:1;min-width:140px}
#ownDlg [role="tablist"]{display:flex;gap:6px;margin:12px 0 4px}#ownDlg [aria-selected="true"]{border-color:var(--amber);color:var(--acc-text)}
#ownDlg .ownNums{display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:8px;margin-top:10px}
#ownDlg .ownNums div{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font-size:.78rem;color:var(--muted)}
#ownDlg .ownNums b{display:block;font-size:1.4rem;color:var(--ink)}
#ownDlg ul{margin:4px 0;padding-left:18px;font-size:.85rem}#ownDlg .bad{color:var(--warn)}#ownDlg .good{color:var(--good)}
#ownDlg details{border:1px solid var(--line);border-radius:8px;padding:6px 10px;margin:6px 0;font-size:.85rem}#ownDlg summary{cursor:pointer;overflow-wrap:anywhere}#ownDlg summary small{display:block;color:var(--muted)}#ownDlg pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.75rem;max-height:200px;overflow:auto}
#ownDlg code{user-select:all;color:var(--acc-text)}#ownMsg{min-height:1.3em}
#ownBar{position:fixed;right:14px;bottom:14px;z-index:95;width:min(330px,94vw);padding:10px 12px;background:var(--panel);border:1px solid var(--line);border-radius:10px;box-shadow:0 14px 40px #0008;font:.85rem system-ui,sans-serif;color:var(--ink)}
#ownBar .ownRow{display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin:6px 0}#ownBar select{flex:1;min-width:90px}#ownBar button{padding:5px 8px}#ownBar p{margin:4px 0 0;min-height:1.3em;color:var(--muted)}
#ownBar .ownPc{position:relative;width:46px;height:42px;padding:0;display:grid;place-items:center;background:#8fa1b3}#ownBar .ownPc .pc{width:36px;height:36px;font-size:30px}#ownBar .ownPc[aria-pressed="true"]{outline:3px solid var(--amber)}`);
  document.head.appendChild(st);

  const dlg = el('div', null, 'modal'), box = el('div', null, 'box'); dlg.id = 'ownDlg'; dlg.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Owner panel'); dlg.appendChild(box);
  const ask = document.getElementById('cfmDlg'); ask.before(dlg);   // so "are you sure?" opens on top of this panel
  const close = () => { dlg.hidden = true; };
  const head = row(el('h2', '\u{1F451} Owner panel'), btn('Done', close, 'primary')); head.style.justifyContent = 'space-between';
  const tabs = el('div'), msg = el('p'); tabs.setAttribute('role', 'tablist'); msg.id = 'ownMsg'; msg.setAttribute('role', 'status');
  const pages = {};
  const say = (t, bad) => { msg.textContent = t || ''; msg.className = bad ? 'bad' : ''; };
  const run = fn => async e => {
    const b = e && e.currentTarget; if (b) b.disabled = true; say('');
    try { await fn(); } catch (err) { say(err.status ? err.message : 'Could not reach the server.', true); } finally { if (b) b.disabled = false; }
  };
  const show = name => {
    for (const k in pages) pages[k].hidden = k !== name;
    [...tabs.children].forEach(b => b.setAttribute('aria-selected', b.textContent === name)); say('');
  };
  box.append(head, tabs, msg);
  for (const name of ['Overview', 'Fun', 'Testing']) {
    const b = btn(name, () => show(name)); b.setAttribute('role', 'tab'); tabs.appendChild(b);
    box.appendChild(pages[name] = el('div'));
  }
  dlg.addEventListener('mousedown', e => { if (e.target === dlg) close(); });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !dlg.hidden && ask.hidden) { close(); e.stopImmediatePropagation(); } }, true);

  // ----- overview -----
  const over = el('div'), find = el('input'), found = el('div'); find.placeholder = 'Username'; find.setAttribute('aria-label', 'Username to look up'); find.maxLength = 20;
  const look = run(async () => {
    const p = await api('player?name=' + encodeURIComponent(find.value.trim())); found.replaceChildren();
    const ul = el('ul'), li = t => ul.appendChild(el('li', t)), r = p.record;
    li(p.name + (p.admin ? ' (owner)' : p.test ? ' (test player)' : '') + ', joined ' + new Date(p.joined).toLocaleDateString() + ', signs in with ' + (p.google ? 'Google' : 'a password'));
    li(p.status ? 'Online now: ' + p.status : 'Not online');
    li(r.n + ' online games: ' + r.w + ' won, ' + r.d + ' drawn, ' + r.l + ' lost');
    li('Ratings: ' + (Object.entries(p.ratings).map(([k, v]) => k.replace(/^v_/, '') + ' ' + v.r).join(', ') || 'none yet'));
    found.appendChild(ul);
  });
  find.addEventListener('keydown', e => { if (e.key === 'Enter') look(); });
  pages.Overview.append(over, el('h3', 'Look up a player'), row(find, btn('Look up', look)), found);

  async function load() {
    const d = await api('overview'), nums = el('div', null, 'ownNums'), on = d.online;
    const num = (n, t) => { const x = el('div'); x.append(el('b', n == null ? '?' : n), t); nums.appendChild(x); };
    num(on ? on.players.length + on.hidden : null, 'online now'); num(d.players, 'players'); num(d.fresh, 'joined this week'); num(d.games, 'online games in 24 h'); num(d.disputed, 'disputed this week');
    over.replaceChildren(nums);
    if (on) over.append(el('p', (on.players.map(p => p.name + ' (' + p.status + ')').join(', ') || 'Nobody visible') + (on.hidden ? ', and ' + on.hidden + ' hiding' : '')));
    const missing = d.parts.filter(p => !p.ok).map(p => p.file);
    over.append(el('h3', 'Database check'), missing.length
      ? el('p', 'Not run on this database yet: ' + missing.join(', ') + '. Parts of the site that need it will not work.', 'bad')
      : el('p', 'Every update has been run on this database.', 'good'));
    problems(d.problems);
    const ul = el('ul'); for (const l of d.log) ul.appendChild(el('li', new Date(l.t).toLocaleString() + ': ' + l.action + ', ' + l.detail));
    over.append(el('h3', 'What you did lately'), d.log.length ? ul : el('p', 'Nothing yet. Suspiciously innocent.'));
    signed.textContent = 'Pops up for signed-in players who have the site open right now. ' + (d.secret ? 'It is signed Blunderland, so nobody sees it came from you.' : 'It shows your name.');
    tests(d.testers);
  }

  // what went wrong in players' browsers and on the server lately (js/oops.js, accounts/problems.js)
  function problems(list) {
    if (!list) return;   // sturdy.sql has not been run, and the database check above says so
    const card = el('div', null, 'ownOops'), ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? Math.max(1, m) + ' min ago' : m < 2880 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };
    const clear = id => run(async () => { await api('problems/clear', id ? { id } : {}); problemsLeft(id); });
    const problemsLeft = id => { list = id ? list.filter(p => p.id !== id) : []; draw(); };
    const text = p => p.msg + '\n' + p.place + '\nPage: ' + p.page + '. Browser: ' + p.browser + '. ' + p.n + ' times, first ' + new Date(p.first).toLocaleString() + ', last ' + new Date(p.last).toLocaleString() + (p.stack ? '\n' + p.stack : '');
    const copy = t => run(async () => { await navigator.clipboard.writeText(t); say('Copied.'); });
    function draw() {
      card.replaceChildren();
      if (!list.length) return void card.append(el('p', 'Nothing broke. Enjoy it while it lasts.', 'good'));
      card.append(row(btn('Copy all', copy(list.map(text).join('\n\n'))), btn('Clear all', clear())));
      for (const p of list) {
        const d = el('details'), s = el('summary', p.msg); s.append(el('small', p.n + (p.n === 1 ? ' time, ' : ' times, last ') + ago(p.last) + ' \u00B7 ' + (p.page || '/') + (p.browser ? ' \u00B7 ' + p.browser : '')));
        d.append(s, el('pre', (p.place + '\n' + p.stack).trim()), row(btn('Copy', copy(text(p))), btn('Clear', clear(p.id)))); card.append(d);
      }
    }
    draw(); over.append(el('h3', 'What broke lately'), card);
  }

  // ----- fun -----
  const text = el('input'); text.maxLength = 200; text.placeholder = 'Message to everyone online'; text.setAttribute('aria-label', 'Announcement');
  const signed = el('p');
  const people = n => n + (n === 1 ? ' player' : ' players');
  pages.Fun.append(
    el('h3', 'Announcement'), row(text, btn('Send', run(async () => { const r = await api('announce', { text: text.value }); text.value = ''; say('Sent to ' + people(r.sent) + '.'); }))),
    signed,
    el('h3', 'Haunt a game'), row(btn('Open the ghost bar', () => { close(); showBar(true); }, 'primary')),
    el('p', 'Works in a game you are playing or watching: add or remove pieces, change the clocks, or play a visual prank. Players see a ghost, never your name. A haunted game is not rated and gives no XP, even if the change did not fit.'));

  // ----- the ghost bar: stays open next to the board -----
  const bar = el('div'); bar.id = 'ownBar'; bar.hidden = true; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Ghost bar'); document.body.appendChild(bar);
  const note = el('p'); note.setAttribute('role', 'status');
  let armed = null;
  const arm = (v, b) => { armed = v; bar.querySelectorAll('.ownPc').forEach(x => x.setAttribute('aria-pressed', !!v && x === b)); note.textContent = v ? (v === 'x' ? 'Click a piece to make it vanish.' : 'Click an empty square.') : ''; };
  const where = () => window.__acct.watching() ? 'watch' : O.playing() ? 'game' : null;
  const haunt = async op => {
    const w = where();
    if (!w) { note.textContent = 'Play a game or watch a friend first.'; return; }
    if (w === 'game' && (op.do === 'add' || op.do === 'remove')) {
      if (VAR !== 'std') { note.textContent = 'Pieces can only be changed in standard chess.'; return; }
    }
    if (w === 'game' && op.do === 'clock' && !ck) { note.textContent = 'This game has no clock.'; return; }
    note.textContent = 'Boo\u2026';
    try { const r = await api('haunt', { ...op, where: w }); note.textContent = 'Sent. It happens when the player to move has the board.' + (r.named ? ' Careful: you already threw something in this game, so they know you are watching.' : ''); }
    catch (e) { note.textContent = e.status ? e.message : 'Could not reach the server.'; }
  };
  const pcs = el('div', null, 'ownRow');
  for (const p of 'QRBNPqrbnp') {
    const b = btn(null, () => arm(armed === p ? null : p, b), 'ownPc'); b.setAttribute('aria-label', (p < 'a' ? 'White ' : 'Black ') + (NAMES[p.toLowerCase()] || 'Pawn').toLowerCase()); b.title = b.getAttribute('aria-label'); b.appendChild(pieceEl(p)); pcs.appendChild(b);
  }
  const rub = btn('\u2715', () => arm(armed === 'x' ? null : 'x', rub), 'ownPc'); rub.title = 'Remove a piece'; rub.setAttribute('aria-label', rub.title); pcs.appendChild(rub);
  const side = el('select'); side.setAttribute('aria-label', 'Whose clock'); for (const [v, t] of [['w', 'White clock'], ['b', 'Black clock']]) { const o = el('option', t); o.value = v; side.appendChild(o); }
  const clocks = row(side, ...[-60, -10, 10, 60].map(sec => btn((sec > 0 ? '+' : '\u2212') + Math.abs(sec) + ' s', () => haunt({ do: 'clock', side: side.value, sec }))));
  const fx = el('select'); fx.setAttribute('aria-label', 'Visual prank'); for (const k in O.FX) { const o = el('option', O.FX[k].name); o.value = k; fx.appendChild(o); }
  const top = row(el('b', '\u{1F47B} Ghost bar'), btn('Close', () => showBar(false))); top.style.justifyContent = 'space-between';
  bar.append(top, pcs, clocks, row(fx, btn('Haunt', () => haunt({ do: 'fx', fx: fx.value })), btn('Preview', () => O.preview(fx.value))), note);
  function showBar(v) { bar.hidden = !v; arm(null); if (v && !where()) note.textContent = 'Play a game or watch a friend first.'; }
  window.addEventListener('pointerdown', e => {   // a click on the board places the chosen piece instead of moving one
    if (!armed || bar.hidden || !e.target.closest || !e.target.closest('#board')) return;
    const sq = sqAt(e); if (sq === null) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const op = armed === 'x' ? { do: 'remove', sq } : { do: 'add', p: armed, sq };
    if (op.p && /p/i.test(op.p) && (sq < 8 || sq > 55)) { note.textContent = 'Pawns cannot stand there.'; return; }
    if (where() === 'game' && VAR === 'std' && !O.fits(op)) { note.textContent = 'That does not fit here: the square, a check or the end of the game is in the way.'; return; }
    haunt(op);
  }, true);
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && armed && dlg.hidden) { arm(null); e.stopImmediatePropagation(); } }, true);
  window.__ownerOff = off => { if (off) { dlg.hidden = true; showBar(false); } };

  // ----- testing -----
  const POS = {
    'Promotion': '8/4P1k1/8/8/8/8/6K1/8 w - - 0 1', 'Castling both ways': 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1',
    'En passant': '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', 'Checkmate in 1': '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    'Stalemate in 1': '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', 'One move from the 50-move draw': '4k3/8/8/8/8/8/R7/4K3 w - - 99 80'
  };
  const pos = el('select'); pos.setAttribute('aria-label', 'Position'); for (const k in POS) pos.appendChild(el('option', k));
  const openPos = () => guard(() => {
    close(); modeSel.value = 'ana'; newGame(); syncModeUI();
    history.pushState(null, '', '#analysis'); dispatchEvent(new PopStateEvent('popstate'));
    anaStart({ start: fromFen(normFen(POS[pos.value])) });
  });
  const tList = el('p'), tNew = el('p');
  const tests = list => { tList.textContent = list.length ? 'Test players: ' + list.join(', ') : 'No test players right now.'; };
  const sounds = { Win: () => { Snd.win(); Confetti.fire(1); }, Loss: () => Snd.lose(), Draw: () => Snd.draw(), Check: () => Snd.check(), Checkmate: () => Snd.mate(), Capture: () => Snd.capture(), Promotion: () => Snd.promote() };
  pages.Testing.append(
    el('h3', 'Jump to a position'), row(pos, btn('Open in Analysis', openPos)),
    el('h3', 'Effects and sounds'), row(...Object.keys(sounds).map(k => btn(k, sounds[k]))),
    el('h3', 'Test players'), el('p', 'Real accounts for trying online play against yourself. Sign in as one in a private window. They can win and lose rating like anyone else, so play them against each other.'),
    row(btn('Make a test player', run(async () => {
      const r = await api('test-player', {}); tNew.replaceChildren('Name: ', el('code', r.username), '  Password: ', el('code', r.password), '  (shown only once)'); await load();
    })), btn('Delete all test players', run(async () => {
      if (!(await confirmDialog({ title: 'Delete all test players?', text: 'Only accounts made with the button here are deleted.', ok: 'Delete', danger: true }))) return;
      const r = await api('test-players/delete', {}); tNew.replaceChildren(); await load(); say('Deleted ' + r.deleted + '.');
    }))), tNew, tList);

  window.__ownerPanel = () => { dlg.hidden = false; show('Overview'); run(load)(); };
})();
