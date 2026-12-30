// Achievements, XP, rank titles and leaderboards. The server keeps the score (accounts/progress.js); this file shows it
// and tells the server about things only the browser sees: solved puzzles, timed runs, computer games and feats.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const button = (text, fn, cls) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const who = () => { try { return (window.__acct && window.__acct.name()) || ''; } catch (e) { return ''; } };
  const post = (path, data) => window.__acct.api('/api/progress/' + path, 'POST', data);
  const num = n => Number(n).toLocaleString();
  const TROPHY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4c0 3 1.5 5 4 5M16 6h4c0 3-1.5 5-4 5M12 14v4M8 20h8"/></svg>';
  let data = null, level = 0, xpNow = null, online = null;   // online: the finished online game whose XP has not arrived yet

  // ----- windows and buttons -----
  document.body.insertAdjacentHTML('beforeend',
    '<div id="achDlg" class="modal" hidden><div class="box" role="dialog" aria-label="Achievements"><div class="pgHead"><h2>Achievements</h2><button id="achLb" type="button">Leaderboards</button><button id="achClose" class="primary" type="button">Close</button></div><div id="achBody"></div></div></div>' +
    '<div id="lbDlg" class="modal" hidden><div class="box" role="dialog" aria-label="Leaderboards"><div class="pgHead"><h2>Leaderboards</h2><button id="lbAch" type="button">Achievements</button><button id="lbClose" class="primary" type="button">Close</button></div>' +
    '<div class="pgPick"><button id="lbAll" type="button">Everyone</button><button id="lbFriends" type="button">Friends</button><select id="lbType" aria-label="Leaderboard"></select><select id="lbMins" aria-label="Time"></select><select id="lbStrikes" aria-label="Mistakes"><option value="3">3 strikes</option><option value="1">Sudden death</option></select></div><div id="lbBody" aria-live="polite"></div></div></div>');
  const ach = $('achDlg'), lb = $('lbDlg');
  const open = button('', () => showAch(), 'iconBtn');
  open.id = 'achBtn'; open.title = 'Achievements and leaderboards'; open.setAttribute('aria-label', open.title); open.innerHTML = TROPHY;
  $('statsBtn').before(open);
  const inline = d => d.classList.contains('blInline');
  const tab = name => [...document.querySelectorAll('#blProfile [role="tab"]')].find(b => b.textContent === name);
  const swap = (from, name, show) => { if (inline(from)) tab(name).click(); else { from.hidden = true; show(); } };
  $('achClose').onclick = () => { ach.hidden = true; }; $('lbClose').onclick = () => { lb.hidden = true; };
  $('achLb').onclick = () => swap(ach, 'Leaderboards', showBoards); $('lbAch').onclick = () => swap(lb, 'Achievements', showAch);
  for (const d of [ach, lb]) d.addEventListener('mousedown', e => { if (e.target === d && !inline(d)) d.hidden = true; });
  addEventListener('keydown', e => { if (e.key === 'Escape') for (const d of [ach, lb]) if (!d.hidden && !inline(d)) { d.hidden = true; e.stopImmediatePropagation(); } }, true);
  { const home = document.querySelector('#home nav [data-go="#statsBtn"]'); if (home) home.after(button('Leaderboards', () => showBoards())); }

  const signIn = (box, text) => box.replaceChildren(el('p', 'pgNote', text),
    button('Sign in or create an account', () => { if (inline(ach) || inline(lb)) tab('Account').click(); else { ach.hidden = lb.hidden = true; $('acctBtn').click(); } }, 'primary'));
  const failed = (box, e) => box.replaceChildren(el('p', 'pgNote', e && e.status === 401 ? 'Your session ended. Sign in again.' : e && e.status ? e.message : 'Could not reach the server. Try again in a moment.'));

  function bar(p) {
    const b = el('div', 'pgBar'), i = el('i');
    i.style.width = Math.max(0, Math.min(100, (p.xp - p.from) / (p.to - p.from) * 100)) + '%';
    b.appendChild(i); return b;
  }
  // the title under a name on a profile. No progress = nothing to show
  function badge(afterId, p) {
    const at = $(afterId), id = afterId + 'Rank';
    if ($(id)) $(id).remove();
    if (!at || !p) return;
    const d = el('div', 'pgBadge', p.title + ' '); d.id = id; d.dataset.of = who();
    d.append(el('small', null, 'Level ' + p.level + ' \u00B7 ' + num(p.xp) + ' XP \u00B7 ' + p.done + ' of ' + p.of + ' achievements'), bar(p));
    at.after(d);
  }

  // ----- achievements -----
  const seenKey = () => 'blunderland.ach.' + who().toLowerCase();   // which ones this browser has already announced
  let asking = null;
  function refresh() {
    if (!who()) { data = null; level = 0; return Promise.resolve(null); }
    if (asking) return asking;
    const name = who();
    asking = window.__acct.api('/api/progress').then(d => {
      if (name !== who()) return null;
      data = d; announce(d); if (!ach.hidden) drawAch();
      return d;
    }).finally(() => { asking = null; });
    return asking;
  }
  const later = ms => setTimeout(() => refresh().catch(() => {}), ms);
  function announce(d) {
    const have = d.achievements.filter(a => a.at);
    let seen = null; try { seen = JSON.parse(localStorage.getItem(seenKey()) || 'null'); } catch (e) {}
    try { localStorage.setItem(seenKey(), JSON.stringify(have.map(a => a.id))); } catch (e) {}
    const fresh = Array.isArray(seen) ? have.filter(a => !seen.includes(a.id)) : [];   // the first visit on a device stays quiet
    for (const a of fresh.slice(0, 3)) toast('Achievement unlocked: ' + a.name + (a.xp ? ' (+' + a.xp + ' XP)' : '') + (a.title ? '. Secret title: ' + a.title + '!' : ''), { ms: 6000 });
    if (fresh.length > 3) toast('And ' + (fresh.length - 3) + ' more achievements. Show-off.', { ms: 6000 });
    if (fresh.length) { try { Confetti.fire(1); } catch (e) {} }
    levelUp(d);
  }
  function levelUp(p) {
    if (level && p.level > level) {
      const t = data && data.titles.findLast(t => t.level > level && t.level <= p.level);   // a new title only comes at some levels
      toast('Level ' + p.level + '!' + (t ? ' New title: ' + t.title + '.' : ''), { ms: 6000 });
    }
    level = p.level;
    if (online && p.xp > online.xp) { if (online.seq === gameSeq) earned('+' + num(p.xp - online.xp) + ' XP'); online = null; }
    xpNow = p.xp;
  }
  const ICONS = { Online: '\u265A', Puzzles: '\u265B', Tournaments: '\u265C', Training: '\u265D', Bots: '\u2699', Blunderground: '\u2316', Blunders: '\u2639', Party: '\u2659', Feats: '\u265E' };
  let group = 'Next up';
  function card(a) {
    const c = el('div', 'pgA' + (a.at ? ' got' : '')), ic = el('i', null, a.hidden ? '?' : ICONS[a.group] + '\uFE0E');
    ic.setAttribute('aria-hidden', 'true');
    c.append(ic, el('b', null, a.name), el('em', null, a.at ? 'Done' : a.xp ? '+' + a.xp + ' XP' : ''), el('span', null, a.text + (a.title ? ' Secret title: ' + a.title + '.' : '')));
    if (a.of) {   // how far along it is, for the ones that count something
      const p = el('div', 'achFar'), m = el('div', 'pgBar'), i = el('i'); i.style.width = 100 * a.n / a.of + '%'; m.setAttribute('aria-hidden', 'true'); m.append(i);
      p.append(m, el('small', null, num(a.n) + ' of ' + num(a.of))); c.append(p);
    }
    if (a.at) c.title = 'Unlocked ' + new Date(a.at).toLocaleDateString();
    return c;
  }
  // the ones you are closest to, furthest along first. Then single steps you have not taken, so a new player sees something too
  function nextUp(all) {
    const open = all.filter(a => !a.at && !a.hidden), far = a => a.of ? a.n / a.of : 0;
    const near = open.filter(a => far(a) > 0).sort((a, b) => far(b) - far(a)), counts = new Set();   // 50 wins and 100 wins count the same thing: only the nearer one
    return [...near.filter(a => !counts.has(a.k) && counts.add(a.k)), ...open.filter(a => !a.of && a.id !== 'flee'), ...open.filter(a => a.of && !a.n), ...all.filter(a => a.hidden)].slice(0, 6);
  }
  function titlePick(d) {   // the title under your name: the one that goes with your level, or any you have already reached
    const l = el('label', 'achTitle', 'Your title '), s = el('select');
    s.append(new Option('Follow my level', 0));
    for (const t of d.titles) { const o = new Option(t.title + (t.level > d.level ? ' (level ' + t.level + ')' : ''), t.level); o.disabled = t.level > d.level; s.append(o); }
    const x = d.secret;
    if (x) {
      const g = el('optgroup'); g.label = 'Secret titles, ' + x.found.length + ' of ' + x.of + ' found';
      for (const t of x.found) g.append(new Option(t.title, t.level));
      if (x.found.length < x.of) { const o = new Option('???', ''); o.disabled = true; g.append(o); }
      s.append(g);
    }
    if (d.crowns?.length) { const g = el('optgroup'); g.label = 'Won in ranked Blunderground'; for (const t of d.crowns) g.append(new Option(t.title, t.level)); s.append(g); }
    s.value = d.pick || 0;
    s.onchange = async () => {
      s.disabled = true;
      try { const r = await post('title', { level: +s.value }); if (data === d) { d.title = r.title; d.pick = r.pick; } }
      catch (e) { toast(e.status ? e.message : 'Could not reach the server.'); }
      if (data === d) { drawAch(); $('achBody').querySelector('.achTitle select').focus(); }
    };
    l.append(s); return l;
  }
  function drawAch() {
    const box = $('achBody'), d = data, all = d.achievements;
    const top = el('div', 'pgTop'), head = el('div', 'achHead');
    head.append(el('b', null, d.title), titlePick(d));
    top.append(head, el('span', null, 'Level ' + d.level + ' \u00B7 ' + num(d.xp) + ' XP' + (d.week == null ? '' : ' \u00B7 ' + num(d.week) + ' this week')), bar(d),
      el('span', null, num(d.to - d.xp) + ' XP to level ' + (d.level + 1) + '. ' + (d.next ? 'Next title at level ' + d.next.level + ': ' + d.next.title + '.' : 'There are no titles left. Go outside.')));
    const groups = [...new Set(all.map(a => a.group))], tabs = el('div', 'achKinds'), list = el('div', 'pgList');
    if (group !== 'Next up' && !groups.includes(group)) group = 'Next up';
    for (const g of ['Next up', ...groups]) {
      const of = all.filter(a => a.group === g), b = button(g, () => { group = g; drawAch(); [...$('achBody').querySelectorAll('.achKinds button')].find(x => x.dataset.g === g).focus(); });
      b.dataset.g = g; b.setAttribute('aria-pressed', g === group);
      if (of.length) { const n = el('small', null, of.filter(a => a.at).length + '/' + of.length); n.setAttribute('aria-label', of.filter(a => a.at).length + ' of ' + of.length + ' done'); b.append(' ', n); }
      tabs.append(b);
    }
    const show = group === 'Next up' ? nextUp(all) : all.filter(a => a.group === group);
    list.append(...show.map(card));
    const how = group === 'Blunders' ? [el('p', 'pgNote', 'Blunders are counted when the site checks your moves: leave the window at the end of a game open for a moment, or review the game later. Against the computer only whole games count, so no throwing queens at Pip.')] : [];
    box.replaceChildren(top, tabs, ...how, show.length ? list : el('p', 'pgNote', 'You have every single one. Please call somebody.'),
      el('p', 'pgNote', 'Online games give the most XP: 50 for a win, 30 for a draw, 20 for a loss. Puzzles, timed runs, computer games, Bughouse, Puzzle Royale and Blunderground wins against real people give up to ' + d.cap + ' XP a day (today: ' + d.today + ').'));
  }
  function showAch() {
    ach.hidden = false; ach.querySelector('.box').scrollTop = 0;
    if (!who()) return signIn($('achBody'), 'Achievements and XP are kept on your account, so they need one. Your blunders will be remembered.');
    if (data) drawAch(); else $('achBody').replaceChildren(el('p', 'pgNote', 'Loading\u2026'));
    refresh().catch(e => failed($('achBody'), e));
  }

  // ----- leaderboards -----
  const typeSel = $('lbType'), minsSel = $('lbMins');
  let scope = 'all', asked = 0;
  function fillTypes() {   // once, on first open: by then every other script has loaded
    if (typeSel.options.length) return;
    const modes = typeof runBoard === 'function';   // the page has endless rush and mate in 2 or 3
    const group = (label, list) => { const g = el('optgroup'); g.label = label; for (const [v, t] of list) g.appendChild(new Option(t, v)); typeSel.appendChild(g); };
    typeSel.append(new Option('XP this week', 'week'), new Option('XP, all time', 'xp'));
    group('Puzzle runs', [['run:rush', 'Puzzle Rush'], ['run:surv', 'Borrowed Time'], ['run:arm', 'Checkmate Armageddon' + (modes ? ' (mate in 1)' : '')], ...(modes ? [['run:arm2', 'Armageddon (mate in 2)'], ['run:arm3', 'Armageddon (mate in 3)']] : [])]);
    group('Blunderground', [['fps:day', 'Survival of the day'], ['fps:week', 'Survival, this week'], ['fps:all', 'Survival, all time'], ['fps:bigweek', 'Survival on big maps, this week'], ['fps:bigall', 'Survival on big maps, all time'], ['duel:', 'Ranked duels']]);
    group('Ratings', ['bullet', 'blitz', 'rapid', 'classical', 'battle', 'fps', ...Object.keys(OL_NAMES).filter(k => k.startsWith('v_'))].map(k => ['cls:' + k, OL_NAMES[k] || k]));
    for (const m of [1, 2, 3, 5]) minsSel.appendChild(new Option(m + ' min', m));
    if (modes) minsSel.appendChild(new Option('Endless', 0));
    minsSel.value = '3';
  }
  async function loadBoard() {
    const box = $('lbBody'), [kind, key] = typeSel.value.split(':'), my = ++asked;
    const endless = [...minsSel.options].find(o => o.value === '0');
    if (endless) { endless.disabled = key !== 'rush'; if (key !== 'rush' && minsSel.value === '0') minsSel.value = '3'; }
    minsSel.hidden = $('lbStrikes').hidden = kind !== 'run' || key === 'surv';   // Borrowed Time has no options
    $('lbAll').setAttribute('aria-pressed', scope === 'all'); $('lbFriends').setAttribute('aria-pressed', scope === 'friends');
    if (!who()) return signIn(box, 'Sign in to see who is winning. Spoiler: not you, yet.');
    const xp = kind === 'xp' || kind === 'week', q = xp ? 'type=' + kind : kind === 'fps' ? 'type=fps&when=' + key : kind === 'duel' ? 'type=duel' : kind === 'cls' ? 'type=rating&cls=' + key : 'type=run&kind=' + key + (key === 'surv' ? '&mins=1&strikes=3' : '&mins=' + minsSel.value + '&strikes=' + $('lbStrikes').value);
    let r; try { r = await window.__acct.api('/api/leaderboard?' + q + '&scope=' + scope); } catch (e) { if (my === asked) failed(box, e); return; }
    if (my !== asked) return;
    const out = [];
    if (r.rows.length) {
      const t = el('table', 'pgRows'), head = el('tr'), body = el('tbody');
      for (const h of ['Place', 'Player', xp ? 'XP' : kind === 'cls' || kind === 'duel' ? 'Rating' : 'Score']) { const th = el('th', null, h); th.scope = 'col'; head.appendChild(th); }
      for (const p of r.rows) {
        const tr = el('tr', p.me ? 'me' : ''), n = el('td', null, p.name + (p.me ? ' (you)' : ''));
        n.appendChild(el('small', null, p.title + ' \u00B7 Level ' + p.level + (p.wave ? ' \u00B7 Wave ' + p.wave : '') + (p.rank ? ' \u00B7 ' + p.rank : '')));
        tr.append(el('td', null, p.place), n, el('td', null, kind === 'cls' || kind === 'duel' ? p.value : num(p.value))); body.appendChild(tr);
      }
      const th = el('thead'); th.appendChild(head); t.append(th, body); out.push(t);
    } else out.push(el('p', 'pgNote', kind === 'week' ? 'Nobody has earned XP this week. One game puts you on top, so hurry.' : 'Nobody here yet. First place is free, which is the only way some of us get it.'));
    if (kind === 'week') {
      const until = new Date(r.resets), hours = Math.max(1, Math.round((until - Date.now()) / 36e5));
      out.unshift(el('p', 'pgNote', (r.last ? 'Last week: ' + r.last.names.join(', ').replace(/, ([^,]*)$/, ' and $1') + ' won with ' + num(r.last.value) + ' XP. ' : '') +
        'Starts again ' + until.toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' }) + ', in ' + (hours < 48 ? hours + (hours === 1 ? ' hour' : ' hours') : Math.round(hours / 24) + ' days') + '. XP from achievements does not count here.'));
    }
    if (kind === 'fps') out.push(el('p', 'pgNote', key === 'day' ? 'Everybody gets the same pawns and one try. ' + (r.last ? 'Yesterday: ' + r.last.names.join(', ') + ' with ' + num(r.last.value) + '. ' : '') + 'A new run starts ' + new Date(r.resets).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) + '.' : 'The pawns learned new tricks, so these boards started fresh. Old scores are still in Blunderground, under Your record.'));
    if (kind === 'duel' && r.season) {
      const s = r.season, h = (s.ends - Date.now()) / 36e5, l = s.last;
      out.unshift(el('p', 'pgNote', s.name + (h < 1 ? ' ends within the hour' : ' ends in ' + (h < 48 ? Math.round(h) + ' hours' : Math.round(h / 24) + ' days')) + ', and everybody slides halfway back to 1200.' + (l ? ' ' + l.names.join(' and ') + ' won ' + l.name + ' with ' + l.rating + '.' : '')));
    }
    if (kind === 'duel') out.push(el('p', 'pgNote', 'You need five ranked matches in Blunderground, against at least two different people, to be listed.'));
    if (kind === 'cls') out.push(el('p', 'pgNote', 'You need ' + r.need + ' rated games of this kind to be listed.'));
    const join = el('div', 'pgJoin');
    join.append(el('p', 'pgNote', r.on ? 'Every signed-in player can see your username and scores on these boards.' : 'Only your friends can see you here. Join to show your username and scores to every signed-in player.'),
      button(r.on ? 'Hide me' : 'Join the public boards', async e => {
        e.target.disabled = true;
        try { await post('board', { on: !r.on }); loadBoard(); } catch (err) { e.target.disabled = false; toast(err.status ? err.message : 'Could not reach the server.'); }
      }, r.on ? '' : 'primary'));
    out.push(join); box.replaceChildren(...out);
  }
  function showBoards() { fillTypes(); lb.hidden = false; $('lbBody').replaceChildren(el('p', 'pgNote', 'Loading\u2026')); loadBoard(); }
  typeSel.onchange = minsSel.onchange = $('lbStrikes').onchange = loadBoard;
  $('lbAll').onclick = () => { scope = 'all'; loadBoard(); }; $('lbFriends').onclick = () => { scope = 'friends'; loadBoard(); };

  // ----- telling the server what happened -----
  const solo = (d, then) => { if (who()) post('solo', d).then(p => { levelUp(p); then?.(p); }).catch(() => {}); };
  // the XP line in the window at the end of a game (js/game-summary.js)
  function earned(text) { window.blXp = { seq: gameSeq, text }; dispatchEvent(new Event('blxp')); }
  let openRun = null;
  const runKind = r => r.kind === 'arm' && r.mate > 1 ? 'arm' + r.mate : r.kind;
  function runGo(r) {
    openRun = null;
    if (!who() || r.battle) return;
    openRun = { run: r, id: post('run/start', { kind: runKind(r), mins: r.mins, strikes: r.max }).then(x => x.id).catch(() => null) };
  }
  async function runEnd(r) {
    const o = openRun; openRun = null;
    if (!o || o.run !== r) return;
    const id = await o.id; if (!id) return;
    try { levelUp(await post('run/end', { id, score: r.score })); later(200); } catch (e) {}
  }
  // all eight pieces of the winner on their first squares, the other king alone, and nothing else on the board
  const tidy = (b, side) => {
    const home = side === 'w' ? b.slice(56) : b.slice(0, 8), rest = (side === 'w' ? b.slice(0, 56) : b.slice(8)).filter(Boolean).join('');
    return home.map(p => p || '.').join('') === (side === 'w' ? 'RNBQKBNR' : 'rnbqkbnr') && rest === (side === 'w' ? 'k' : 'K');
  };
  // the same in the saved games, from before this existed. That ending takes exactly 23 captures, so almost no game has to be played through
  function tidyBefore() {
    return lsGet(GAMES_KEY, []).some(g => {
      if ((g.mode !== 'cpu' && g.mode !== 'net') || g.v || g.hx || !g.pgn || !g.you || g.result !== (g.you === 'w' ? '1-0' : '0-1')) return false;
      const { headers, tokens } = parsePGN(g.pgn);
      if (headers.FEN || !/#$/.test(tokens.at(-1) || '') || tokens.filter(t => t.includes('x')).length !== 23) return false;   // a FEN: a set-up or haunted board
      let st = initial();
      for (const t of tokens) {
        const all = genLegal(st), m = all.find(m => normSan(toSAN(st, m, all)) === normSan(t));
        if (!m) return false;
        st = makeMove(st, m);
      }
      return tidy(st.b, g.you);
    });
  }
  // a finished game on the main board. m = the page's mode, side = your colour, moves = the page's move log, res = '1-0' and so on
  function gameOver(m, side, moves, res, standard) {
    online = null;
    if (!who() && m === 'cpu') earned('Sign in to earn XP.');
    if (!who() || (m !== 'cpu' && m !== 'net') || (window.__ghost && window.__ghost.touched())) return;
    const won = res === (side === 'w' ? '1-0' : '0-1'), lost = res === (side === 'w' ? '0-1' : '1-0'), ids = [];
    const mine = moves.filter(e => e.prev.turn === side), last = moves[moves.length - 1], mate = !!last && /#/.test(last.san);
    if (standard) {
      if (mine.some(e => e.move.ep)) ids.push('holyhell');
      if (mine.some(e => /=[NBR]/.test(e.san))) ids.push('underpromo');
      if (won && mate && /^[a-h]/.test(last.san) && !/=/.test(last.san)) ids.push('pawnmate');
      if (won && mate && /^N/.test(last.san)) ids.push('knightmate');
      if (won && mate && tidy(cur.b, side)) ids.push('tidy');
      if (lost && mate && moves.length <= 20) ids.push('fools');
      if (last && !genLegal(cur).length && !inCheck(cur)) ids.push('stalemate');
      if (won && m === 'cpu' && ($('level').value === '4' && $('cpuKind').value === 'sf' || window.blBots.now()?.id === 'granny')) ids.push('maxbot');
    }
    if (ids.length) post('feat', { ids, gid: m === 'net' && net ? net.gid : '' }).then(() => later(200)).catch(() => {});
    if (m === 'net') { if (xpNow != null) online = { seq: gameSeq, xp: xpNow }; return; }
    if (moves.length < 20) return earned('None. Games against the computer count from 10 moves.');
    const seq = gameSeq;
    solo({ kind: 'bot', won }, p => { if (seq === gameSeq) earned(p.gained ? '+' + p.gained + ' XP' : 'None. You already have today\u2019s ' + p.cap + ' XP from games and puzzles like this.'); });
  }

  // look for new XP after an online result is sent. The second report settles the game, so ask again a little later
  const api = window.__acct.api;
  window.__acct.api = (path, method, body) => api(path, method, body).then(r => {
    if (/^\/api\/games\/(report|claim|four\/report)$/.test(path)) later(r.status === 'pending' ? 9000 : 300);
    return r;
  });
  // achievements that come from saved progress (endgames, openings, crowns, reviews and so on): look once that has reached the account
  const SAVES = ['chessfile.train', 'chessfile.modes', 'chessfile.bot', 'chessfile.reviews', 'chessfile.streak', 'chessfile.puz.daily'];
  let soon = 0, looked = 0;
  const touch = window.__acctTouch;
  window.__acctTouch = k => {
    touch(k);
    if (!SAVES.includes(k) || !data || soon) return;
    soon = setTimeout(() => { soon = 0; looked = Date.now(); refresh().catch(() => {}); }, Math.max(8000, looked + 45000 - Date.now()));   // saving takes 3 seconds. At most one look every 45 seconds
  };
  let last = null;
  setInterval(() => {   // signed in, signed out or switched account
    const n = who(); if (n === last) return;
    last = n; data = null; level = 0; xpNow = online = null; if ($('meSubRank')?.dataset.of !== n) badge('meSub', null);   // the new player's own line can be there already
    if (n) setTimeout(() => refresh().then(d => {
      if (!d || n !== who() || !d.achievements.some(a => a.hidden)) return;
      if (tidyBefore()) return post('feat', { ids: ['tidy'] }).then(() => later(200));
    }).catch(() => {}), 1500);
  }, 1000);

  let fullUntil = 0;
  window.blProgress = { party(p, look) { levelUp(p); if (look) later(200); }, badge, runGo, runEnd, gameOver,
    feat: ids => { const open = ids.filter(id => !data || data.achievements.some(a => a.id === id && !a.at)); if (who() && open.length) post('feat', { ids: open }).then(() => later(200)).catch(() => {}); },
    puzzle: () => { if (Date.now() > fullUntil) solo({ kind: 'puzzle' }, p => { if (!p.gained) fullUntil = Date.now() + 9e5; });   // today's XP is full, so save the requests for a while
     if ([10, 100, 1000].includes(puzStats.solved) || puzStats.streak === 10) later(5000); } };
  window.blBoardsOpen = showBoards;
})();
