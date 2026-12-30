// Tournaments made by players: the list, making one, the table, and getting two players onto one board.
// The server (accounts/tournaments.js) decides who meets whom and reads the results. A tournament game is a normal online game whose id
// starts with 'tour', followed by the tournament's own code. #tournaments is the list, #tournaments=CODE is one of them.
(() => {
  'use strict';
  const { el, button, many, segment } = window.blPuzzlePage, html = document.documentElement;
  const api = (path, method, data) => window.__acct.api('/api/tournaments' + path, method, data);
  const VARIANTS = ['std', 'c960', 'koth', 'three', 'anti', 'atomic', 'horde', 'race', 'crazy', 'fog'].filter(v => VARS[v]);
  const CLOCKS = ['1|0', '2|1', '3|0', '3|2', '5|0', '5|3', '10|0', '10|5', '15|10', '30|0'], LENGTHS = [15, 20, 30, 45, 60, 90, 120], RACES = [5, 10, 15], watch = window.blTourWatch, race = window.blRaceTour;
  const clockName = t => t.min + '+' + t.inc, half = n => (Math.floor(n) || (n % 1 ? '' : 0)) + (n % 1 ? '\u00BD' : '');
  const score = (r, flip) => r === '1/2-1/2' ? '\u00BD' : r === '0-0' ? '0' : (r === '1-0') !== !!flip ? '1' : '0';
  const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const and = (i, n) => !i ? '' : i === n - 1 ? ' and ' : ', ';
  const name = (n, cls) => el('span', 'toName' + (cls ? ' ' + cls : ''), n);
  const row = (cls, ...kids) => { const d = el('div', cls); d.append(...kids.filter(k => k != null && k !== '')); return d; };

  // ----- the page -----
  const root = el('div', 'pgPage'), wrap = el('div', 'pgWrap'), body = el('div', 'pgBody'); root.id = 'pgTours'; root.hidden = true; root.append(wrap); document.body.append(root);
  const title = el('h2', '', 'Tournaments'), line = el('p', '', ''), back = button('pgBack', '', () => {}), head = el('header', 'pgTitle');
  head.append(row('', title, line), back); wrap.append(head, body);
  let at = '', list = null, listAt = 0, drawn = '', problem = '';   // at: '' the list, 'new' the form, otherwise a tournament's code
  const seen = new Map();   // code -> what the server last said about it
  const T = () => seen.get(at), open = () => !root.hidden, visible = () => open() && !document.hidden && !/\b(blsettings|bllookup)\b/.test(html.className);
  const visit = id => window.blGo('tournaments' + (id ? '=' + id : ''));
  function heading(big, small, text, fn) { title.textContent = big; line.replaceChildren(...[].concat(small)); back.textContent = text; back.onclick = fn; }
  let held = false;   // a finger or mouse button is down: news waits a moment, so the button under it does not vanish
  body.addEventListener('pointerdown', () => { held = true; });
  for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { if (held) setTimeout(() => { held = false; draw(); }, 60); });
  function put(sign, ...parts) {   // redraw only when something changed, and leave the keyboard where it was. parts can be a function that makes them
    if (sign === drawn || held) return; drawn = sign;
    const f = document.activeElement, key = body.contains(f) ? f.dataset.k || f.textContent : null;
    if (typeof parts[0] === 'function') parts = parts[0]();
    body.replaceChildren(...parts.filter(Boolean)); tickText();
    if (key) [...body.querySelectorAll('button,input,select')].find(b => (b.dataset.k || b.textContent) === key)?.focus({ preventScroll: true });
  }
  // a time that keeps running. <span data-to> holds the server's clock, off is the difference with this device
  let off = 0;
  const until = (t, before = '', after = '', late = '') => { const s = el('span', 'toTime'); Object.assign(s.dataset, { to: t, before, after, late }); return s; };
  const left = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600); return h ? h + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function tickText() { for (const s of document.querySelectorAll('.toTime')) { const ms = +s.dataset.to - Date.now() - off, t = ms > 0 || !s.dataset.late ? s.dataset.before + left(ms) + s.dataset.after : s.dataset.late; if (s.textContent !== t) s.textContent = t; } }
  const when = t => { const d = new Date(t), today = new Date().toDateString() === d.toDateString(); return (today ? 'today' : d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })) + ' at ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
  const kindText = t => t.kind === 'puzzle' ? 'Puzzle race, ' + t.mins + ' minutes' : (t.kind === 'arena' ? 'Arena, ' + t.mins + ' minutes' : 'Everyone plays everyone' + (t.twice ? ' twice' : '')) + ' \u00B7 ' + clockName(t.tc) + (t.variant !== 'std' ? ' \u00B7 ' + (VARS[t.variant] || t.variant) : '') + ' \u00B7 ' + (t.rated ? 'rated' : 'casual');

  async function ask(what, data, id = at) {   // something the player pressed. Errors from the server are written for people
    try { const r = await api('/' + id + '/' + what, 'POST', data || {}); if (r.id) take(r); return r; }
    catch (e) { toast(e.status ? e.message : 'Could not reach the server. Try again.', { ms: 6000 }); return null; }
  }

  // ----- the list -----
  async function loadList(force) {
    if (!acctName() || !force && Date.now() - listAt < 5000) return;
    listAt = Date.now();
    try { list = await api(''); off = list.now - Date.now(); problem = ''; for (const t of list.live) if (t.joined && t.status === 'on' && !seen.has(t.id)) refresh(t.id); }
    catch (e) { problem = e.status ? e.message : 'Could not reach the server. Trying again.'; }
    drawHome(); if (open() && !at) draw();
  }
  function card(t) {
    const b = button('pgCard toCard', undefined, () => visit(t.id)), d = el('div'), state = el('em');
    b.dataset.k = t.id;
    if (t.status === 'on') state.append(t.kind !== 'round' ? until(t.ends, 'Running, ', ' left', t.kind === 'arena' ? 'Last games are finishing' : 'Counting') : 'Running now');
    else if (t.status === 'new') state.append(t.starts ? 'Starts ' + when(t.starts) : 'Starts when ' + (t.mine ? 'you say so' : t.by + ' says so'));
    else state.append((t.winners.length ? '\uD83D\uDC51 ' + t.winners.map((w, i, l) => and(i, l.length) + w).join('') : 'No winner') + (t.place ? '. You came ' + nth(t.place) + '.' : ''));
    d.append(el('strong', '', t.name), el('span', '', kindText(t)), el('span', '', many(t.n, 'player') + ', by ' + t.by + (t.open ? '' : ', invite only') + (t.joined && t.status !== 'done' ? '. You are in.' : '')), state);
    b.append(d); return b;
  }
  function drawList() {
    heading('Tournaments', 'Lose to several people in a row, but officially.', window.blBoard.text(), () => window.blBoard());
    if (!acctName()) return put('out', blank('You need an account for this', 'A tournament has to know who you are, so it knows who to disappoint.', button('primary', 'Sign in or create an account', () => $('acctBtn').click())));
    if (!list) return put('load' + problem, el('p', 'pgEmpty', problem || 'Loading\u2026'));
    const code = el('input', 'pgFind'), go = () => { const m = code.value.trim().match(/([A-Za-z0-9]{8})$/); m ? visit(m[1].toUpperCase()) : code.focus(); };
    code.placeholder = 'Code or link'; code.setAttribute('aria-label', 'Code or link of a tournament'); code.dataset.k = 'code'; code.value = body.querySelector('[data-k=code]')?.value || ''; code.onkeydown = e => { if (e.key === 'Enter') go(); };
    const top = row('toTop', button('primary', 'Create a tournament', () => visit('new')), row('toCode', code, button('', 'Go', go)));
    const cards = l => { const g = el('div', 'pgCards toCards'); g.append(...l.map(card)); return g; }, sec = (h, x) => row('pgSec', row('pgSecHead', el('h3', '', h)), x);
    put(JSON.stringify([list.live, list.past, problem]), problem && el('p', 'pgWarn', problem), top,
      sec('Running and coming up', list.live.length ? cards(list.live) : el('p', 'pgEmpty', 'Nothing planned. Make one and drag your friends into it.')), list.past.length ? sec('Finished', cards(list.past)) : '');
  }
  const blank = (h, p, ...acts) => row('pgBlank', el('h3', '', h), el('p', '', p), ...acts);

  // ----- making one -----
  const local = ms => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 16); };
  let form = null;
  function drawForm() {
    heading('Create a tournament', 'You make the rules. Everybody else gets to complain about them.', 'All tournaments', () => visit(''));
    if (!acctName()) return drawList();
    const day = new Date().toLocaleDateString('en', { weekday: 'long' }), f = form = form || { name: '', kind: 'round', tc: '5|3', variant: 'std', mins: 30, race: 10, twice: false, rated: false, open: false, plan: false, starts: local(Date.now() + 36e5), play: true, idea: day + [' Blunderfest', ' Bloodbath', ' Fork Festival', ' Hall of Shame'][new Date().getDate() % 4] };
    const arena = f.kind === 'arena', puzzles = f.kind === 'puzzle', set = (k, v) => { f[k] = v; draw(); };
    const label = (text, input, note) => { const l = el('label', 'toField'); l.append(el('b', '', text), input); if (note) l.append(el('small', '', note)); return l; };
    const select = (k, options) => { const s = el('select'); for (const [v, t] of options) s.add(new Option(t, v)); s.value = f[k]; s.dataset.k = k; s.onchange = () => set(k, k === 'mins' || k === 'race' ? +s.value : s.value); return s; };
    const choice = (k, title, options) => { const d = el('div', 'toField'), s = segment(title, options.map(o => [o[0], o[1]]), f[k], v => set(k, v)); [...s.children].forEach((b, i) => { b.dataset.k = k + i; }); d.append(el('b', '', title), s, el('small', '', options.find(o => o[0] === f[k])[2])); return d; };
    const text = el('input'); Object.assign(text, { maxLength: 40, placeholder: f.idea, value: f.name, autocomplete: 'off' }); text.dataset.k = 'name'; text.oninput = () => { f.name = text.value; };
    const date = el('input'); Object.assign(date, { type: 'datetime-local', value: f.starts, min: local(Date.now()), max: local(Date.now() + 13 * 864e5), required: true }); date.dataset.k = 'starts'; date.oninput = () => { f.starts = date.value; };
    const me = el('label', 'toCheck'), box = el('input'); box.type = 'checkbox'; box.checked = f.play; box.dataset.k = 'play'; box.onchange = () => { f.play = box.checked; }; me.append(box, 'I\u2019m playing too');
    const [m, i] = f.tc.split('|').map(Number), game = Math.max(1, Math.round((m * 60 + i * 40) * 1.5 / 60)), rounds = n => (n % 2 ? n : n - 1) * (f.twice ? 2 : 1), long = n => { const x = rounds(n) * (game + 1); return x < 90 ? 'about ' + x + ' minutes' : 'about ' + half(Math.round(x / 30) / 2) + ' hours'; };
    const go = el('button', 'primary', 'Create it'), F = el('form', 'toForm'); go.type = 'submit';
    F.append(label('Name', text), choice('kind', 'Kind', [['round', 'Everyone plays everyone', 'Best for 3 to 6 friends, 10 at most. Miss a round\u2019s start by 3 minutes and you lose that game.'], ['arena', 'Arena', 'Best for a bigger or messier group. Play whoever is free until the time is up. People can come late and take breaks.'], ['puzzle', 'Puzzle race', 'Same puzzles, same minutes, one winner. Everybody solves at the same time, on their own board.']]),
      puzzles ? row('toPair', label('Lasts', select('race', RACES.map(n => [n, n + ' minutes'])))) : row('toPair', label('Clock', select('tc', CLOCKS.map(c => [c, c.replace('|', '+')]))), arena ? label('Lasts', select('mins', LENGTHS.map(n => [n, n + ' minutes']))) : label('Each pair meets', Object.assign(select('twice', [['', 'Once'], ['1', 'Twice, colors swapped']]), { value: f.twice ? '1' : '', onchange: e => set('twice', !!e.target.value) })), label('Rules', select('variant', VARIANTS.map(v => [v, v === 'std' ? 'Normal chess' : VARS[v]])))),
      el('p', 'pgCount', puzzles ? 'They start easy and get nasty. Most solved wins, then fewest mistakes. A mistake costs ten seconds in the corner.' : arena ? 'A win is 2 points, a draw 1. Win two in a row and every win after that counts double, until you slip.' : 'With 4 players that is ' + rounds(4) + ' rounds, ' + long(4) + '. With 6 it is ' + rounds(6) + ', ' + long(6) + '.'),
      choice('open', 'Who can join', [[false, 'Invite link only', 'Nobody sees it without the link.'], [true, 'Everyone', 'It is on the list for every Blunderland player.']]),
      puzzles ? '' : choice('rated', 'Counts for rating', [[false, 'Casual', 'No ratings get hurt. Feelings might.'], [true, 'Rated', 'Every game changes your Blunderland rating.']]),
      choice('plan', 'Starts', [[false, 'When I say so', 'You press Start once everybody is there.'], [true, 'At a set time', 'It starts by itself. Everybody who is on the site gets a call.']]), f.plan ? label('Start time', date) : '', me, go);
    F.onsubmit = async e => {
      e.preventDefault(); go.disabled = true;
      try {
        const t = await api('', 'POST', { name: f.name.trim() || f.idea, kind: f.kind, tc: { min: m, inc: i }, variant: f.variant, mins: puzzles ? f.race : f.mins, twice: f.twice, rated: f.rated, open: f.open, play: f.play, starts: f.plan ? new Date(f.starts).getTime() : null });
        form = null; listAt = 0; take(t); history.replaceState(null, '', '#tournaments=' + t.id); window.blGo('tournaments=' + t.id, false);
      } catch (e) { toast(e.status ? e.message : 'Could not reach the server. Try again.', { ms: 6000 }); go.disabled = false; }
    };
    put('form' + JSON.stringify({ ...f, name: 0, starts: 0, play: 0 }), F);
  }

  // ----- one tournament -----
  const HOW = { noshow: 'no-show', left: 'left', argued: 'they disagreed', link: 'no connection', gone: 'both left', set: 'set by hand' };
  const want = new Set();   // arenas in which this player wants to be paired
  function drawOne() {
    const t = T();
    if (!t) { heading('Tournament', '', 'All tournaments', () => visit('')); return put('one' + problem, problem ? blank('Nothing here', problem, button('', 'All tournaments', () => visit(''))) : el('p', 'pgEmpty', 'Loading\u2026')); }
    heading(t.name, [kindText(t) + ' \u00B7 by ', name(t.by), t.open ? '' : ' \u00B7 invite only'], 'All tournaments', () => visit(''));
    const { now, ...same } = t;
    const live = watch.panel(t);   // the top game keeps itself up to date. It is one element that moves along, so only a page that is really put up may hold it
    put(JSON.stringify([same, want.has(t.id), playing(t), problem, !!live, race.waiting(t.id)]), () => [problem && el('p', 'pgWarn', problem), podium(t) || !live && status(t), row('toCols' + (live ? ' live' : ''), row('toMain', live && status(t), table(t), t.kind === 'puzzle' ? '' : t.kind === 'round' && t.games.length ? rounds(t) : arenaGames(t)), live, side(t))]);
  }
  function podium(t) {   // when it is over, the winners come first
    const rows = t.status === 'done' ? t.table.filter(p => t.kind === 'puzzle' ? p.solved + p.missed : p.w + p.d + p.l) : []; if (!rows.length) return null;
    return window.blPodium(t, rows, p => t.kind === 'puzzle' ? many(p.solved, 'puzzle') : half(p.pts) + (p.pts === 1 || p.pts === .5 ? ' point' : ' points'), verdict(t), rematchRow(t));
  }
  function rematchRow(t) {   // the same people, the same rules, fresh excuses
    const a = t.again, live = a && a.status !== 'done', full = live && t.kind === 'round' && a.status === 'on';
    if (!acctName() || !t.mine && !t.joined && !t.left && !a) return null;
    const join = !a?.me && !full && a?.status !== 'done' && (t.mine || t.joined || t.left), text = !a ? 'Rematch' : join ? 'Join the rematch' : a.me && live ? 'Go to the rematch' : 'See the rematch';
    const b = button('primary', text, async () => { if (!join) return visit(a.id); b.disabled = true; const r = await ask('again', {}, t.id); b.disabled = false; if (r?.id) visit(r.id); }), d = row('toAgain', b);
    b.dataset.k = 'again'; if (live) d.append(el('span', '', a.by + ' wants another one. ' + many(a.n, 'player') + ' in so far.')); return d;
  }
  function verdict(t) {
    const top = t.table.filter(p => p.place === 1), me = t.table.find(p => p.you), played = me && (t.kind === 'puzzle' ? me.solved + me.missed : me.form.length);
    return !played ? 'It is over. The damage is below.' : me.place === 1 ? top.length > 1 ? 'You are one of them. Sharing is not winning, but it will do.' : 'That is you up there. Try to be unbearable about it.' : me.place === t.table.length ? 'You came last. Somebody had to.' : 'You came ' + nth(me.place) + '. History will not remember, but the table does.';
  }
  const playing = t => t.kind === 'puzzle' ? race.playing(t.id) : mode === 'net' && !!net && String(net.gid || net.tour || '').startsWith('tour' + t.id) && !netOver();
  function status(t) {   // the box on top: what is going on, and the one button that matters now
    const n = t.table.filter(p => !p.gone).length, g = t.game, big = [], small = [], acts = [];
    const press = (text, fn, cls = 'primary') => { const b = button(cls, text, fn); acts.push(b); return b; };
    if (t.status === 'off') { big.push('Called off'); small.push('Nothing was played, so nothing was lost.'); }
    else if (t.status === 'done') {
      big.push('It is over'); small.push('Nobody finished a thing, so nobody wins.');
    } else if (!acctName()) { big.push(t.status === 'new' ? 'You are invited' : 'It is running'); small.push('Sign in to Blunderland to join. Watching the table is free.'); press('Sign in', () => $('acctBtn').click()); }
    else if (t.kind === 'puzzle' && t.status === 'on') {
      const now = Date.now() + off, me = t.table.find(p => p.you), stopped = me && me.done || race.stopped(t.id);
      if (now < t.began) { big.push(until(t.began, 'Starts in ', '', 'Go!')); small.push(t.joined ? 'Hands on the mouse. The board opens by itself.' : 'You can still join.'); if (!t.joined) press('Join', () => ask('join')); }
      else {
        big.push(until(t.ends, '', ' left', 'Time is up. Counting\u2026'));
        if (now >= t.ends) small.push('The last answers are coming in.');
        else if (playing(t)) { small.push('What are you doing here?'); press('Back to the board', () => window.blGo('puzzle')); }
        else if (stopped) small.push('You are done. Now watch the others catch up.');
        else if (t.joined) { small.push(me && me.solved + me.missed ? 'Your score is waiting for you. The clock is not.' : 'Everybody has the same puzzles. The clock is already running.'); press(me && me.solved + me.missed ? 'Keep solving' : 'Start solving', () => race.play(t)); }
        else { small.push('Late is better than never. You get whatever time is left.'); press('Join and solve', async () => { if (await ask('join')) race.play(T() || t); }); }
      }
    } else if (g && !g.begun && !playing(t)) {
      big.push('You play ', name(g.opp), ', as ' + (g.color === 'w' ? 'White' : 'Black'));
      if (!g.ready) { small.push(g.theirs ? g.opp + ' is ready and waiting. ' : '', until(g.due, 'Be ready within ', '', 'Time is up.')); press('I\u2019m ready', () => ready(t)); }
      else if (!g.theirs) small.push('Waiting for ' + g.opp + '. ', until(g.due, t.kind === 'round' ? 'No show in ' : 'We look for somebody else in ', t.kind === 'round' ? ' and the point is yours.' : '.', 'Checking\u2026'));
      else small.push('Both here. Setting up the board\u2026');
    } else if (playing(t) || g) {
      big.push('You are playing ', name(g?.opp || oppN()));
      if (playing(t)) { small.push('What are you doing here?'); press('Back to the board', () => window.blGo('game')); }
      else small.push(g.reported ? 'Checking the result with both of you\u2026' : 'That game is open somewhere else, or still being saved.');
    } else if (t.status === 'new') {
      big.push(t.starts ? until(t.starts, 'Starts in ', '', 'Starting\u2026') : t.mine ? (n < 2 ? 'Waiting for victims' : 'Ready when you are') : 'Waiting for ', ...(!t.starts && !t.mine ? [name(t.by), ' to start it'] : []));
      small.push(many(n, 'player') + ' so far' + (t.starts ? ', ' + when(t.starts) : '') + '. ' + (t.joined ? 'Keep Blunderland open and you get a call when it begins.' : ''));
      if (!t.joined) press(t.mine ? 'Join it myself' : 'Join', () => ask('join'));
      if (t.mine) { const b = press('Start now', () => start(t), t.joined ? 'primary' : ''); b.disabled = t.kind === 'round' && n < 2 || !n; }
    } else if (t.kind === 'arena') {
      big.push(until(t.ends, '', ' left', 'Time is up. The last games are finishing.')); const over = t.ends <= Date.now() + off;
      if (over) small.push('No new games. The table settles when the last one is done.');
      else if (!t.joined) { small.push('It is not too late to ruin somebody\u2019s streak.'); press(t.left ? 'Come back' : 'Join and play', async () => { if (await ask('join')) look(t.id, true); }); }
      else if (want.has(t.id)) { small.push('Looking for your next opponent. ', t.table.filter(p => !p.gone && !p.you && p.now).length ? 'You may leave this page, just keep Blunderland open.' : 'Nobody else is here right now, though.'); press('Take a break', () => look(t.id, false), ''); }
      else { small.push('You are taking a break.'); press('Find me games', () => look(t.id, true)); }
    } else {
      big.push('Round ' + t.round + ' of ' + t.rounds); const wait = t.games.filter(x => x.round === t.round && !x.res);
      if (t.left) { small.push('You left. Your remaining games are being given away.'); press('Come back', () => ask('join')); }
      else small.push(t.joined ? (t.games.some(x => x.round === t.round && [x.white, x.black].includes(acctName())) ? 'You are done for this round.' : 'You sit this round out.') + ' Waiting for: ' + wait.map(x => x.white + ' and ' + x.black).join(', ') + '.' : 'Somebody is suffering right now.');
    }
    const box = row('toNow', row('', row('toBig', ...big), row('toSmall', ...small)), acts.length ? row('pgActs', ...acts) : ''); box.setAttribute('role', 'status'); return box;
  }
  function table(t) {
    if (t.kind === 'puzzle') return raceTable(t);
    const arena = t.kind === 'arena', tb = el('table', 'toTable'), hd = el('tr'), on = t.status !== 'new', cross = !arena && !t.twice && on && t.table.length <= 10;
    const th = (x, cls) => { const c = el('th', cls, x); c.scope = 'col'; hd.append(c); };
    if (on) th('#'); th('Player', 'wide'); if (cross) t.table.forEach((p, i) => th(String(i + 1), 'cell')); else if (on) th(arena ? 'Points per game' : 'Results', 'wide'); if (on) { th('Points'); if (!arena) { th('Tie-break'); hd.lastChild.title = 'The points of everybody you beat, and half of those you drew with'; } }
    tb.append(hd);
    t.table.forEach((p, i) => {
      const r = el('tr', (p.you ? 'you' : '') + (p.gone ? ' gone' : '')), who = el('td', 'wide'), td = (x, cls) => { const c = el('td', cls); c.append(x); r.append(c); return c; };
      if (on) td(t.status === 'done' && p.place <= 3 ? ['\uD83E\uDD47', '\uD83E\uDD48', '\uD83E\uDD49'][p.place - 1] : cross ? String(i + 1) : String(p.place));
      who.append(name(p.name)); if (p.hot) who.append(el('i', 'toHot', '\uD83D\uDD25')); if (p.gone) who.append(el('small', '', 'left')); else if (p.now) who.append(el('small', '', p.now === 'playing' ? 'playing' : 'waiting'));
      remover(t, p, who);
      r.append(who);
      if (cross) t.table.forEach((o, j) => { const g = t.games.find(g => g.res && (g.white === p.name && g.black === o.name || g.black === p.name && g.white === o.name)); const c = td(i === j ? '' : !g ? '\u00B7' : score(g.res, g.black === p.name), 'cell' + (i === j ? ' self' : '')); if (g && i !== j) c.title = 'Against ' + o.name + (HOW[g.how] ? ', ' + HOW[g.how] : ''); });
      else if (on) td(arena ? p.form.map(half).join(' ') : p.form.map(o => ({ w: '1', d: '\u00BD', l: '0' })[o]).join(' '), 'wide form');
      if (on) { td(el('b', '', half(p.pts))); if (!arena) td(half(Math.round(p.tie * 2) / 2)); }
      tb.append(r);
    });
    const box = row('toScroll', tb); if (!t.table.length) return el('p', 'pgEmpty', 'Nobody yet. Send the link around.'); return box;
  }
  function raceTable(t) {
    if (!t.table.length) return el('p', 'pgEmpty', 'Nobody yet. Send the link around.');
    const on = t.status !== 'new', tb = el('table', 'toTable toRace'), hd = el('tr'), th = (x, cls) => { const c = el('th', cls, x); c.scope = 'col'; hd.append(c); };
    if (on) th('#'); th('Player', 'wide'); if (on) { th('Puzzles', 'wide'); th('Solved'); th('Mistakes'); } tb.append(hd);
    for (const p of t.table) {
      const r = el('tr', (p.you ? 'you' : '') + (p.gone ? ' gone' : '')), td = (x, cls) => { const c = el('td', cls); c.append(x); r.append(c); return c; };
      if (on) td(p.solved + p.missed ? t.status === 'done' && p.place <= 3 ? ['\uD83E\uDD47', '\uD83E\uDD48', '\uD83E\uDD49'][p.place - 1] : String(p.place) : '\u2013');
      const who = td(name(p.name), 'wide'); if (p.gone) who.append(el('small', '', 'left')); else if (p.done && t.status === 'on') who.append(el('small', '', 'done')); remover(t, p, who);
      if (on) { const m = el('span', 'toMarks'); m.setAttribute('role', 'img'); m.setAttribute('aria-label', p.solved + ' solved, ' + p.missed + ' missed'); for (const c of p.marks.slice(-24)) m.append(el('i', c === '1' ? 'ok' : '')); td(m, 'wide'); td(el('b', '', String(p.solved))); td(String(p.missed)); }
      tb.append(r);
    }
    return row('toScroll', tb);
  }
  function remover(t, p, who) {   // the creator can throw somebody out
    if (!t.mine || p.you || p.gone || t.status !== 'new' && t.status !== 'on') return;
    const b = button('toX', '\u00D7', async () => { if (await confirmDialog({ title: 'Remove ' + p.name + '?', text: 'They can\u2019t come back to this tournament. ' + (t.kind === 'puzzle' ? 'Their score goes too.' : 'Their remaining games count as lost.'), ok: 'Remove', danger: true })) ask('remove', { name: p.name }); }); b.title = 'Remove ' + p.name; b.setAttribute('aria-label', b.title); b.dataset.k = 'x' + p.name; who.append(b);
  }
  function game(t, g) {
    const r = row('toGame', name(g.white), el('b', '', g.res ? g.res.replace(/1\/2/g, '\u00BD').replace('-', '\u2013') : g.live ? 'playing' : 'vs'), name(g.black));
    const note = g.argued ? 'they disagree about the result' : HOW[g.how]; if (note) r.append(el('small', '', note));
    if (g.gid && (g.res || g.argued) && t.status === 'on') { const s = el('select', 'toFix'); for (const [v, x] of [['', g.argued ? 'Who won?' : 'Correct it'], ['1-0', g.white + ' won'], ['0-1', g.black + ' won'], ['1/2-1/2', 'Draw']]) s.add(new Option(x, v)); s.setAttribute('aria-label', 'Result of ' + g.white + ' against ' + g.black); s.dataset.k = g.gid; s.onchange = () => s.value && ask('result', { gid: g.gid, res: s.value }); r.append(s); }
    return r;
  }
  function rounds(t) {
    const d = el('div', 'toRounds');
    for (let n = t.round; n > 0; n--) { const games = t.games.filter(g => g.round === n), names = games.flatMap(g => [g.white, g.black]), out = t.table.length % 2 ? t.table.find(p => !p.gone && !names.includes(p.name)) : null; d.append(row('toRound', el('h3', '', 'Round ' + n), ...games.map(g => game(t, g)), out && t.table.length === names.length + 1 ? el('p', 'pgCount', out.name + ' sits this one out') : '')); }
    return d;
  }
  function arenaGames(t) { return t.games.length ? row('toRounds', row('toRound', el('h3', '', 'Latest games'), ...t.games.slice(-12).reverse().map(g => game(t, g)))) : null; }
  let friends = null, friendsAt = 0;
  function side(t) {
    const s = el('aside', 'toSide'), alive = t.status === 'new' || t.status === 'on' && t.kind !== 'round';
    if (alive) {
      const url = location.origin + location.pathname + '#tournaments=' + t.id;
      s.append(el('h3', '', 'Invite people'), el('p', 'pgCount', 'Code: ' + t.id), button('', 'Copy the link', () => copyText(url, 'Link copied. Go bother people with it.')));
      if (acctName() && (t.joined || t.mine)) {
        const f = (friends || []).filter(n => !t.table.some(p => p.name === n)), box = row('toFriends'); if (friends === null) loadFriends();
        for (const n of f.slice(0, 12)) { const b = button('', 'Invite ' + n, async () => { b.disabled = true; const r = await ask('invite', { name: n }); if (r) toast(r.there ? 'Sent to ' + n + '. Their move.' : n + ' is not online. Send them the link instead.'); }); b.dataset.k = 'inv' + n; box.append(b); }
        if (f.length) s.append(box);
      }
    }
    if ((t.status === 'new' || t.status === 'on') && acctName()) {
      const b = [];
      if (t.joined) b.push(button('', t.status === 'on' ? 'Leave the tournament' : 'Leave', async () => { if (t.status === 'new' || await confirmDialog({ title: 'Leave ' + t.name + '?', text: t.kind === 'puzzle' ? 'Your score stays on the table.' : t.kind === 'round' ? 'The games you have left count as lost.' : 'You keep your points and can come back while it runs.', ok: 'Leave', danger: true })) { want.delete(t.id); ask('leave'); } }));
      if (t.mine) b.push(button('', t.status === 'on' ? 'End it now' : 'Cancel it', async () => { if (await confirmDialog({ title: (t.status === 'on' ? 'End ' : 'Cancel ') + t.name + '?', text: t.kind === 'puzzle' && t.status === 'on' ? 'Everybody stops right now, and whoever is ahead wins.' : t.status === 'on' ? 'Games being played stop counting, and the table stays as it is now.' : 'Everybody who joined is out of luck.', ok: t.status === 'on' ? 'End it' : 'Cancel it', cancel: 'Keep it', danger: true })) ask('cancel'); }));
      if (b.length) s.append(row('toLeave', ...b));
    }
    return s.firstChild ? s : null;
  }
  async function loadFriends() { if (Date.now() - friendsAt < 60000) return; friendsAt = Date.now(); try { friends = (await window.__acct.api('/api/friends')).friends.map(f => f.name); drawn = ''; draw(); } catch (e) {} }
  const start = async t => { const n = t.table.filter(p => !p.gone).length; if (t.kind !== 'round' || n > 2 || await confirmDialog({ title: 'Only two players?', text: 'That is a tournament the way a sandwich is a banquet. Nobody can join after the start.', ok: 'Start anyway', cancel: 'Wait' })) ask('start'); };
  const look = (id, on) => { on ? want.add(id) : want.delete(id); return ask('look', { on }, id); };
  function draw() { if (!open()) return; if (at === 'new') drawForm(); else if (at) drawOne(); else drawList(); }

  // ----- news from the server, and the way to the board -----
  const busy = new Set(), next = new Map();   // requests under way, and when to ask again
  async function refresh(id) {
    if (busy.has(id)) return next.set(id, 0); busy.add(id); next.set(id, Date.now() + 15000);
    try { const here = acctName() && (want.has(id) || seen.get(id)?.game || id === at && open()); const t = await api('/' + id + (here ? '?here=1' : '')); if (id === at) problem = ''; take(t); }
    catch (e) { if (id === at) { problem = e.status ? e.message : 'Could not reach the server. Trying again.'; draw(); } if (e.status === 404) { seen.delete(id); next.delete(id); } }
    finally { busy.delete(id); if (next.get(id) === 0) refresh(id); }
  }
  // how long until the next question. Changes are announced over the live connection, so this is the safety net
  function pace(t) {
    if (t.status === 'done' || t.status === 'off') return Infinity;
    if (t.kind === 'puzzle' && t.status === 'on') return t.ends <= t.now ? 5000 : t.id === at && visible() ? 8000 : race.playing(t.id) ? 20000 : t.joined ? 60000 : Infinity;   // whoever is solving hears it with their own answers
    const g = t.game; if (g && !g.begun && g.ready) return g.theirs ? 1500 : 4000;
    if (want.has(t.id) && !playing(t)) return document.hidden ? 20000 : 5000;
    if (t.id === at && visible()) return t.status === 'on' ? 6000 : 10000;
    return t.joined ? (g ? 15000 : 30000) : Infinity;
  }
  let called = '';   // the puzzle race this player was called for
  let told = '', host = null, tried = { code: '', at: 0 };   // told: the game this player was called for. host: the board opened for a game
  function take(t) {
    const old = seen.get(t.id); if (old && old.now > t.now) return;
    seen.set(t.id, t); off = t.now - Date.now(); next.set(t.id, Date.now() + pace(t));
    if (t.kind === 'puzzle') { race.news(t); if (t.status === 'on' && t.joined && t.now < t.began && called !== t.id) { called = t.id; if (t.id === at && visible() || race.waiting(t.id)) race.play(t); else call(t.name + ' starts in a few seconds.', t.id, 'I\u2019m in', () => { visit(t.id); race.play(t); }); } }
    else if (old && old.status === 'new' && t.status === 'on' && t.joined && t.kind === 'arena' && t.id !== at) call(t.name + ' has started.', t.id, 'Go there');
    if (old && old.status === 'on' && t.status === 'done' && t.joined && !(t.id === at && visible())) call(t.name + ' is over.', t.id, 'See the table');
    if (t.status !== 'on' || !t.joined) want.delete(t.id);
    const was = old?.game, g = t.game;
    if (was && !was.begun && (!g || g.gid !== was.gid)) {   // that game did not happen
      if (!was.ready && t.kind === 'arena' && want.has(t.id)) { want.delete(t.id); toast('You missed a game, so you are on a break now.', { ms: 6000 }); }
      if (waiting(was.gid)) giveUp(t, was.opp + ' did not make it.');
    }
    if (g && !g.begun) meet(t, g);
    else if (want.has(t.id) && !g && !t.looking && t.ends > t.now && !inProgress() && !document.hidden && (open() && at === t.id)) look(t.id, true);
    draw(); drawPill(); drawHome();
  }
  const waiting = gid => mode === 'net' && !!net && net.tour === gid && !net.started;
  function giveUp(t, text) { host = null; teardownNet(); update(); toast(text); if (location.hash === '#game') window.blGo('tournaments=' + t.id); }
  let ring = null, ringFor = '';
  function call(text, id, label, fn) { ring?.close(); try { Snd.tone(660, .25); } catch (e) {} ringFor = id; ring = toast(text, { ms: 20000, actions: [{ label, primary: true, fn: fn || (() => visit(id)) }] }); }
  function meet(t, g) {
    if (mode === 'net' && net && net.gid === g.gid) return;   // already on the board
    if (g.ready) { if (g.theirs) board(t, g); return; }
    const auto = t.kind === 'arena' && want.has(t.id) && !document.hidden && !inProgress();
    if (auto) return ready(t);
    if (told === g.gid) return; told = g.gid;
    if (!(t.id === at && visible())) call((t.kind === 'round' ? 'Round ' + t.round + ': you' : 'You') + ' play ' + g.opp + '.', t.id, 'I\u2019m ready', () => ready(t)); else try { Snd.tone(660, .25); } catch (e) {}
  }
  async function ready(t) {
    if (window.blLock.on()) return window.blLock.say();
    if (inProgress() && mode !== 'cpu' && mode !== 'two') return toast(mode === 'net' ? 'Finish your other online game first.' : 'Finish your puzzle run first.');
    ring?.close(); if (window.blMatch.on()) window.blMatch.stop();
    const g = (seen.get(t.id) || t).game; if (g && !g.ready) { g.ready = true; await ask('ready', { gid: g.gid }, t.id); }
  }
  // White opens the board under a code, black comes to it. Both wait on the tournament's page until the other one is there
  function board(t, g) {
    if (window.blLock.on() || inProgress() && mode !== 'cpu' && mode !== 'two' || waiting(g.gid) || blLazy.wait('peer', () => board(t, g))) return;
    if (g.color === 'b' && (!g.code || g.code === tried.code && Date.now() - tried.at < 24000)) return;
    ring?.close(); window.blHomeStrip.hold();   // a game against the computer waits until this one is over
    setTCUI(t.tc); $('variant').value = t.variant; modeSel.value = 'net'; newGame();
    const code = g.color === 'w' ? makeCode() : g.code; tried = { code, at: Date.now() };
    if (g.color === 'w') createGame({ code, color: 'w', casual: false, gid: g.gid, up: () => { ask('up', { gid: g.gid, code }, t.id); } });
    else { joinGame(code); if (net) net.tour = g.gid; }
    const mine = net; window.blGo('game'); closeDrawer(); syncModeUI();
    toast(t.name + ': against ' + g.opp + '.', { ms: 3000 });
    const from = Date.now(), most = g.color === 'w' ? 40000 : 22000, t0 = setInterval(() => {   // gone, started, or it is time to try again from the start
      if (mode !== 'net' || net && (net !== mine || net.started)) return clearInterval(t0);
      if (net && Date.now() - from < most) return;
      clearInterval(t0); giveUp(t, 'Could not reach ' + g.opp + '. Trying again.'); setTimeout(() => refresh(t.id), net ? 0 : 3000);
    }, 500);
  }

  // ----- tournament games on the board: no rematch, no takebacks, and a way back to the table -----
  const here = () => mode === 'net' && net && /^tour[A-Z2-9]{8}/.test(String(net.gid || net.tour || '')) ? String(net.gid || net.tour).slice(4, 12) : '';
  const again = rematch; rematch = function () { const id = here(); return id && netOver() ? (goDlg.hidden = true, visit(id)) : again(); };
  const undo = askTakeback; askTakeback = function () { return here() ? toast('No takebacks in a tournament. Live with it.') : undo(); };
  const extras = netExtras; netExtras = function (d) { if (here() && d.t === 'tb') { try { net.conn.send({ t: 'tbNo' }); } catch (e) {} return; } return extras(d); };
  const bar = goDlg.querySelector('.goBtns'), toTable = button('primary', 'Back to the tournament', () => { const id = here() || toTable.dataset.id; goDlg.hidden = true; visit(id); }); toTable.hidden = true; bar.prepend(toTable);
  const over2 = showGameOver; showGameOver = function () { over2(); const id = here(); toTable.hidden = !id; $('goRematch').hidden = !!id; if (id) { toTable.dataset.id = id; toTable.focus(); refresh(id); } };
  const label = update; update = function () { const r = label.apply(this, arguments); if (here()) { newBtn.textContent = 'Tournament'; if (netOver()) drawPill(); } return r; };

  // ----- a small reminder on every other page, and a line on Home -----
  const pill = button('', '', () => { const id = pill.dataset.id, g = seen.get(id)?.game; if (g && !g.begun && !g.ready) ready(seen.get(id)); visit(id); }); pill.id = 'toPill'; pill.hidden = true; document.body.append(pill);
  function drawPill() {
    let text = '', id = '';
    for (const t of seen.values()) {
      if (t.status !== 'on' || !t.joined || t.id === at && open()) continue; const g = t.game;
      if (g && !g.begun && !waiting(g.gid)) { text = g.ready ? 'Waiting for ' + g.opp : 'You play ' + g.opp + '. Ready?'; id = t.id; break; }
      if (!g && !inProgress() || here() === t.id && netOver()) { text = t.kind === 'puzzle' && t.ends <= Date.now() + off ? '' : (want.has(t.id) && t.looking ? 'Looking for an opponent: ' : 'Back to ') + t.name; id = t.id; }
    }
    if (here() && !netOver() && net.started) text = '';
    pill.hidden = !text; if (text && pill.textContent !== text) pill.textContent = text; pill.dataset.id = id;
  }
  const home = el('div'); home.id = 'toHome'; home.hidden = true; $('hsStrip').before(home);
  let homeWas = '';
  function drawHome() {
    const l = acctName() && list ? list.live.map(t => seen.has(t.id) ? { ...t, status: seen.get(t.id).status, joined: seen.get(t.id).joined } : t).filter(t => t.status === 'on' || t.status === 'new') : [];
    const t = l.find(t => t.joined && t.status === 'on') || l.find(t => t.joined) || l.find(t => t.open && !(t.kind === 'round' && t.status === 'on')), sign = t ? [t.id, t.status, t.joined, t.starts].join() : '';
    if (sign === homeWas) return; homeWas = sign; home.hidden = !t; if (!t) return;
    home.replaceChildren(row('', el('b', '', t.name + (t.status === 'on' ? ' is running' : t.starts ? ' starts ' + when(t.starts) : t.mine ? ' is waiting for you to start it' : ' is about to start')), el('span', '', (t.joined ? 'You are in. ' : 'A tournament by ' + t.by + '. ') + kindText(t))), button('primary', t.joined ? 'Open' : 'Have a look', () => visit(t.id)));
  }

  // ----- all the time -----
  let who = '', stage = '';
  setInterval(() => {
    tickText(); drawPill(); watch.tick(!!at && at !== 'new' && visible() && T()?.status === 'on');
    { const t = T(), s = t && t.kind === 'puzzle' && t.status === 'on' ? (Date.now() + off < t.began) + '|' + (Date.now() + off < t.ends) + playing(t) : ''; if (s !== stage) { stage = s; if (s) { drawn = ''; draw(); } } }   // from waiting to running to counting
    if (who !== acctName()) { who = acctName(); seen.clear(); next.clear(); want.clear(); list = null; listAt = 0; friends = null; friendsAt = 0; drawn = ''; if (who) loadList(true); else drawHome(); if (at && at !== 'new' && open()) refresh(at); draw(); }
    const now = Date.now();
    for (const [id, t] of seen) if (now >= Math.min(next.get(id) ?? Infinity, t.status === 'new' && t.joined && t.starts && t.starts > t.now ? t.starts - off + 500 : Infinity)) refresh(id);
    if (at && at !== 'new' && open() && !seen.has(at) && !document.hidden && now >= (next.get(at) ?? 0)) refresh(at);
    if (who && now - listAt > (open() && !at && !document.hidden ? 15000 : !$('home').hidden && !document.hidden ? (window.__acct.linked() ? 180000 : 60000) : Infinity)) loadList(true);
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) for (const t of seen.values()) if (t.status === 'on' && (t.joined || t.id === at)) refresh(t.id); });
  addEventListener('pagehide', () => { for (const id of want) try { navigator.sendBeacon('/api/tournaments/' + id + '/look', new Blob(['{"on":false}'], { type: 'application/json' })); } catch (e) {} });

  race.with({ api, take, table: id => seen.get(id), visit });
  window.blTour = {
    watched: m => watch.heard(m),   // from js/core/account.js
    message(m) {
      if (typeof m.id !== 'string' || !/^[A-Z2-9]{8}$/.test(m.id)) return;
      if (m.what === 'invite') { const by = cleanName(m.by) || 'Somebody'; return call(by + ' invites you to ' + String(m.name || 'a tournament').slice(0, 40) + '.', m.id, 'Have a look'); }
      if (m.what === 'again') { listAt = 0; if (m.of === at && visible()) return; const by = cleanName(m.by) || 'Somebody'; return call(by + ' wants a rematch: ' + String(m.name || 'the same tournament').slice(0, 40) + '.', m.id, 'Join', async () => { visit(m.id); await ask('join', {}, m.id); }); }
      listAt = 0; refresh(m.id);
    },
    link() { watch.link(); if (acctName()) { loadList(true); for (const t of seen.values()) if (t.joined && t.status !== 'done') refresh(t.id); } }
  };
  window.blPages.tournaments = id => {
    const to = id === 'new' ? 'new' : /^[A-Za-z0-9]{8}$/.test(id) ? id.toUpperCase() : ''; if (to !== at) { at = to; problem = ''; drawn = ''; root.scrollTop = 0; }
    if (to && to === ringFor) { ring?.close(); ringFor = ''; }
    closeDrawer(); root.hidden = false; html.classList.add('blpage'); draw(); pill.hidden = true;
    if (!at) loadList(); else if (at !== 'new') refresh(at);
  };
  if (/^#tournaments(=|$)/.test(location.hash)) dispatchEvent(new PopStateEvent('popstate'));   // a reload, or an invite link
})();
