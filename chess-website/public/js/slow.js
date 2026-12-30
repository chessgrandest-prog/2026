// Take-your-time games: a day or more per move against a friend, without being online together. The server (accounts/slow.js) has the games
// and checks every move. This file has the list (#slow), asking a friend (#slow=new, #slow=new-name), one game (#slow=ID) and the box on Home.
(() => {
  'use strict';
  const { el, button, many, segment, board: still } = window.blPuzzlePage, D = window.blDealRules, html = document.documentElement;
  const api = (path, method, data) => window.__acct.api('/api/slow' + path, method, data);
  const row = (cls, ...kids) => { const d = el('div', cls); d.append(...kids.filter(k => k != null && k !== '')); return d; };
  const root = el('div', 'pgPage'), wrap = el('div', 'pgWrap'), body = el('div', 'pgBody'), head = el('header', 'pgTitle'), title = el('h2'), line = el('p'), back = button('pgBack', '', () => {}); root.id = 'pgSlow'; root.hidden = true;
  head.append(row('', title, line), back); wrap.append(head, body); root.append(wrap); document.body.append(root);
  let at = '', list = null, listAt = 0, off = 0, problem = '', drawn = '', friends = null, form = null, who = '';
  const seen = new Map();   // id -> the whole game, as the server last told it
  const open = () => !root.hidden, visible = () => open() && !document.hidden && !/\b(blsettings|bllookup)\b/.test(html.className), visit = id => window.blGo('slow' + (id ? '=' + id : '')), isGame = () => /^[a-z2-9]{10}$/.test(at);
  const oops = e => toast(e.status ? e.message : 'Could not reach the server. Try again.', { ms: 6000 });

  // ----- words -----
  const left = t => { const m = Math.max(0, Math.round((t - Date.now() - off) / 6e4)), h = Math.floor(m / 60), d = Math.floor(h / 24); return d ? many(d, 'day') + (d < 4 && h % 24 ? ' ' + many(h % 24, 'hour') : '') : h ? many(h, 'hour') + (h < 6 && m % 60 ? ' ' + m % 60 + ' min' : '') : m ? many(m, 'minute') : 'seconds'; };
  const pace = d => d === 1 ? '1 day per move' : d + ' days per move', num = g => Math.floor(g.ply / 2) + 1;
  const kind = g => g.game === 'army' ? 'Build your army, ' + g.points + ' points' : g.game === 'odds' ? odds(g.give, g.helped, g.opp) : 'Normal chess';
  const odds = (give, me, opp) => give === 'extra' ? (me ? 'You get' : opp + ' gets') + ' an extra queen' : (me ? opp + ' starts' : 'You start') + ({ pawn: ' a pawn down', knight: ' a knight down', rook: ' a rook down', queen: ' without a queen', both: ' without queen and rooks' })[give];
  const outcome = g => g.res === '1/2-1/2' ? 'd' : (g.res === '1-0') === (g.color === 'w') ? 'w' : 'l';
  function ending(g) {
    const o = outcome(g), how = { mate: 'by checkmate', time: 'on time', resign: 'by resignation', gone: 'because the other account is gone' }[g.how];
    return o === 'd' ? 'Draw' + ({ agreed: ', you both agreed', stalemate: ' by stalemate', repetition: ' by repetition', fifty: ', nothing was happening any more', material: ', nobody has enough left to mate', time: ': time ran out, but a lonely king can\u2019t win' })[g.how] : (o === 'w' ? 'You won ' : 'You lost ') + how;
  }

  // ----- news -----
  async function load(force) {
    if (!acctName() || !force && Date.now() - listAt < 4000) return; listAt = Date.now(); const me = acctName();
    try { const r = await api(''); if (me !== acctName()) return; list = r; off = r.now - Date.now(); problem = ''; } catch (e) { problem = e.status ? e.message : 'Could not reach the server. Trying again.'; }
    home(); draw();
  }
  function take(r) { off = r.now - Date.now(); seen.set(r.game.id, r.game); listAt = 0; }
  async function refresh(id) {
    const me = acctName();
    try { const r = await api('/' + id); if (me !== acctName()) return; take(r); problem = ''; } catch (e) { if (id === at) problem = e.status ? e.message : seen.has(id) ? '' : 'Could not reach the server. Trying again.'; }
    if (id === at) draw();
  }
  async function act(what, data = {}, id = at) {
    try { const r = await api('/' + id + '/' + what, 'POST', data); take(r); load(true); draw(); return r.game; } catch (e) { oops(e); listAt = 0; if (e.status === 409) refresh(id); load(true); return null; }
  }
  const waiting = () => list ? list.games.filter(g => g.turn || g.status === 'asked' && !g.mine || g.draw === 'theirs') : [];

  // ----- the page -----
  function put(sign, ...parts) {   // only when something changed, and the keyboard stays where it was
    if (sign === drawn) return; drawn = sign;
    const f = document.activeElement, key = body.contains(f) ? f.dataset.k || f.textContent : null; body.replaceChildren(...parts.filter(Boolean));
    if (key) [...body.querySelectorAll('button,select')].find(b => (b.dataset.k || b.textContent) === key)?.focus({ preventScroll: true });
  }
  const heading = (big, small, text, fn) => { title.textContent = big; line.textContent = small; back.textContent = text; back.onclick = fn; };
  const blank = (h, p, ...acts) => row('pgBlank', el('h3', '', h), el('p', '', p), ...acts);
  function draw() {
    if (!open()) return;
    if (!acctName()) { heading('Take your time', 'A day or more per move.', window.blBoard.text(), () => window.blBoard()); return put('out', blank('You need an account for this', 'These games last for days. Somebody has to remember whose fault it is.', button('primary', 'Sign in or create an account', () => $('acctBtn').click()))); }
    if (at.startsWith('new')) drawForm(); else if (at) drawGame(); else drawList();
  }

  function card(g) {
    const b = button('pgCard slCard', undefined, () => g.status === 'asked' ? null : visit(g.id)), d = el('div'), em = el('em'), done = g.status === 'done'; b.dataset.k = g.id;
    b.append(still(fromFen(g.fen).b, g.color === 'b'));
    em.textContent = done ? ending(g) + '.' : g.draw === 'theirs' ? g.opp + ' offers a draw.' : (g.turn ? 'You have ' : g.opp + ' has ') + left(g.deadline) + ' left.';
    d.append(el('strong', '', g.opp), el('span', '', (done ? many(Math.ceil(g.ply / 2), 'move') : 'Move ' + num(g)) + ', you are ' + (g.color === 'w' ? 'White' : 'Black')), g.game === 'std' ? '' : el('span', '', kind(g)), em); b.append(d); return b;
  }
  function challenge(g) {
    const d = row('slAsk', row('', el('b', '', g.mine ? 'Waiting for ' + g.opp + ' to accept' : g.opp + ' wants a game'), el('span', '', [kind(g), pace(g.days), g.color === 'r' ? 'random colors' : 'you are ' + (g.color === 'w' ? 'White' : 'Black')].join(', ') + '. Gone in ' + left(g.until) + '.')));
    const acts = row('pgActs');
    if (g.mine) acts.append(button('', 'Take it back', () => act('withdraw', {}, g.id)));
    else acts.append(button('primary', g.game === 'army' ? 'Build an army' : 'Accept', () => accept(g)), button('', 'No thanks', () => act('decline', {}, g.id)));
    acts.childNodes.forEach(b => { b.dataset.k = g.id + b.textContent; }); d.append(acts); return d;
  }
  async function builder(points, note, ok) {
    try { await window.blLazy.need('army'); } catch (e) { toast('The army builder did not load. Try again.'); return null; }
    return window.blArmy.open({ points, note, ok, color: 'w' });
  }
  async function accept(g) {
    let data = {};
    if (g.game === 'army') { const army = await builder(g.points, g.opp + ' has built an army already. You see it when the game begins, and not a second sooner.', 'Accept and begin'); if (!army) return; data = { army }; }
    const r = await act('accept', data, g.id); if (r) visit(r.id);
  }
  function drawList() {
    heading('Take your time', 'A day or more per move. Blunder at your own pace.', window.blBoard.text(), () => window.blBoard());
    if (!list) return put('load' + problem, el('p', 'pgEmpty', problem || 'Loading\u2026'));
    const sec = (h, l) => l.length ? row('pgSec', row('pgSecHead', el('h3', '', h)), row('pgCards slCards', ...l.map(card))) : '', soon = (a, b) => a.deadline - b.deadline;
    const on = list.games.filter(g => g.status === 'on'), asked = list.games.filter(g => g.status === 'asked'), mine = on.filter(g => g.turn).sort(soon), theirs = on.filter(g => !g.turn).sort(soon);
    put(JSON.stringify([list.games, list.done, problem, Math.floor(Date.now() / 6e4)]), problem && el('p', 'pgWarn', problem), row('slTop', button('primary', 'Challenge a friend', () => visit('new'))),
      ...asked.filter(g => !g.mine).map(challenge), sec('Your move', mine), sec('Waiting for them', theirs), ...asked.filter(g => g.mine).map(challenge),
      !list.games.length && blank('Nothing going on', 'Challenge a friend, make your move, and get on with your life until they answer.'), sec('Finished', list.done));
  }

  // ----- asking a friend -----
  async function loadFriends() { try { friends = (await window.__acct.api('/api/friends')).friends.map(f => f.name); } catch (e) { friends = friends || []; } draw(); }
  function drawForm() {
    heading('Challenge a friend', 'They can answer whenever they like. That is the whole point.', 'All slow games', () => visit(''));
    if (!friends) return put('friends', el('p', 'pgEmpty', 'Loading\u2026'));
    if (!friends.length) return put('alone', blank('No friends yet', 'Add somebody as a friend first. It is only awkward once.', button('primary', 'Open Friends', () => $('frBtn').click())));
    const f = form = form || { to: '', days: 1, side: 'r', game: 'std', give: 'queen', help: 'them', points: 39 }, name = at.slice(4);
    if (name && f.from !== at) { f.from = at; f.to = friends.find(x => x.toLowerCase() === name.toLowerCase()) || ''; }
    if (!friends.includes(f.to)) f.to = friends[0];
    const set = (k, v) => { f[k] = v; draw(); }, field = (t, x, note) => { const d = el('div', 'slField'); d.append(el('b', '', t), x); if (note) d.append(el('small', '', note)); return d; };
    const seg = (k, t, options, note) => { const s = segment(t, options, f[k], v => set(k, v)); [...s.children].forEach((b, i) => { b.dataset.k = k + i; }); return field(t, s, note); };
    const select = (k, t, options) => { const s = el('select'); for (const [v, x] of options) s.add(new Option(x, v)); s.value = f[k]; s.dataset.k = k; s.setAttribute('aria-label', t); s.onchange = () => set(k, k === 'points' ? +s.value : s.value); return field(t, s); };
    const go = button('primary slGo', f.game === 'army' ? 'Build my army and send it' : 'Send the challenge', async () => {
      const b = { to: f.to, days: f.days, side: f.side, game: f.game, give: f.give, help: f.help, points: f.points }; await sendOff(b, go);
    });
    put('form' + JSON.stringify([f, friends]), row('slForm', select('to', 'Against', friends.map(x => [x, x])),
      seg('days', 'Time per move', [[1, '1 day'], [2, '2 days'], [3, '3 days'], [7, 'A week']], 'Run out and you lose. The clock starts again with every move.'),
      seg('side', 'You play', [['r', 'Random'], ['w', 'White'], ['b', 'Black']]),
      seg('game', 'Game', [['std', 'Normal'], ['odds', 'Odds'], ['army', 'Build your army']], { std: '', odds: 'Somebody gets a head start, so the weaker one has a real chance.', army: 'Both of you buy pieces with the same number of points. Nobody sees the other army before the game begins.' }[f.game]),
      f.game === 'odds' ? row('slPair', select('help', 'Head start for', [['them', f.to], ['me', 'Me']]), select('give', 'Head start', Object.keys(D.GIVE).filter(k => k !== 'none').map(k => [k, D.GIVE[k].name]))) : '',
      f.game === 'army' ? row('slPair', select('points', 'Points to spend', D.POINTS.map((n, i) => [n, n + [', a skirmish', ', like a normal army', ', mayhem'][i]]))) : '', go));
  }
  async function sendOff(b, press) {   // b: what the server wants to know
    if (b.game === 'army') { b.army = await builder(b.points, b.to + ' builds one too, after accepting. This is your only try, so no regrets.', 'Send the challenge'); if (!b.army) return; }
    if (press) press.disabled = true;
    try { await api('', 'POST', b); toast(b.to + ' has been challenged. Now you wait.', { ms: 5000 }); await load(true); visit(''); } catch (e) { oops(e); }
    if (press) press.disabled = false;
  }

  // ----- one game -----
  // B is the board, kept between redraws. step: how many moves are shown. mind: the move that is on the board but not sent yet
  let B = null, B4 = '', step = 0, mind = null, sending = false;
  const RU = () => window.blRules;
  const states = g => { if (g.states?.length === g.ply + 1) return g.states; let st = fromFen(g.start); g.states = [st]; g.played = []; for (const u of g.moves ? g.moves.split(' ') : []) { const m = RU().legal(st).find(x => uci(x) === u); if (!m) break; g.played.push(m); st = RU().make(st, m); g.states.push(st); } return g.states; };
  function show(g, slide) {   // puts the board where it should be
    const all = states(g), last = step === g.ply, st = all[step], m = g.played[step - 1];
    const wasAt = B.key, key = g.id + step + '|' + g.ply + g.status; B.flip(g.color === 'b');
    if (mind) return;
    if (key !== wasAt || B.stale) {
      if (slide && m) { B.set(all[step - 1]); B.play(m).then(ok => { if (ok) settle(); }); } else { B.set(st); settle(); }
      B.key = key; B.stale = false;
    }
    function settle() { const mine = last && g.turn && !sending; B.set(st, { side: mine ? g.color : '' }); const k = RU().check(st) ? st.b.indexOf(st.turn === 'w' ? 'K' : 'k') : -1; B.marks([...(m ? [[m.from, 'was'], [m.to, 'was']] : []), ...(k >= 0 ? [[k, 'bad']] : [])]); }
  }
  function choose(g, m) {   // a move was made on the board: it stays there until the player is sure
    mind = m; B.play(m); drawn = ''; draw();
  }
  const takeBack = () => { mind = null; B.stale = true; drawn = ''; draw(); };
  async function send(g) {
    if (sending) return; sending = true; const m = mind; drawn = ''; draw();
    const r = await act('move', { ply: g.ply, move: uci(m) }); sending = false; mind = null; B.stale = true; if (r) { step = r.ply; try { Snd.move?.(); } catch (e) {} } drawn = ''; draw();
  }
  function drawGame() {
    const g = seen.get(at), all = () => visit('');
    if (!g) { heading('Take your time', '', 'All slow games', all); return put('one' + problem, problem ? blank('Nothing here', problem, button('', 'All slow games', all)) : el('p', 'pgEmpty', 'Loading\u2026')); }
    heading('Against ' + g.opp, [kind(g), pace(g.days)].join(', '), 'All slow games', all);
    if (g.status === 'asked' || g.status === 'off') return put('ask' + JSON.stringify(g) + Math.floor(Date.now() / 6e4), g.status === 'off' ? blank('This game is off', g.start ? 'It never really began, so nobody won.' : 'It was declined, taken back, or forgotten.', button('', 'All slow games', all)) : challenge(g));
    if (!window.blLazy.has('learn')) { window.blLazy.need('learn').then(draw, () => put('nolearn', blank('The board did not load', 'Check your connection and try again.', button('', 'Try again', () => { drawn = ''; draw(); })))); return put('board', el('p', 'pgEmpty', 'Loading\u2026')); }
    let slide = false;
    if (!B) { B = window.blTry({ flip: g.color === 'b', label: 'Game board', pick: m => { const x = seen.get(at); if (x) choose(x, m); } }); }
    if (B4 !== g.id) { B4 = g.id; step = g.ply; mind = null; B.ply = g.ply; B.stale = true; slide = g.ply > 0; }   // opening a game replays the last move
    else if (B.ply !== g.ply) { if (step >= B.ply || mind) { slide = step !== g.ply && !mind; step = g.ply; } mind = null; B.ply = g.ply; B.stale = true; }
    show(g, slide);
    const { states: s, played: p, ...same } = g, soon = Math.floor(Date.now() / 6e4); if (JSON.stringify([same, step, mind, sending, soon, waiting().map(x => x.id)]) === drawn) return;

    const say = [], acts = row('pgActs'), press = (text, fn, cls = '') => { const b = button(cls, text, fn); acts.append(b); return b; }, moves = g.sans ? g.sans.split(' ') : [], next = waiting().find(x => x.id !== g.id && x.status === 'on');
    if (mind) {
      const st = g.states[g.ply], legal = RU().legal(st), others = legal.filter(x => x.from === mind.from && x.to === mind.to);
      say.push(el('h3', '', RU().san(st, mind)), el('p', '', 'You are sure about this?'));
      if (others.length > 1) { const s = segment('Promote to', others.map(x => [x.promo, D.NAMES[x.promo.toUpperCase()]]), mind.promo, v => { mind = others.find(x => x.promo === v); B.set(st); B.play(mind, true); drawn = ''; draw(); }); s.classList.add('slPromo'); say.push(s); }
      press(sending ? 'Sending\u2026' : 'Send it', () => send(g), 'primary').disabled = sending; press('Take it back', takeBack).disabled = sending;
    } else if (g.status === 'done') {
      const o = outcome(g); say.push(el('h3', '', ending(g)), el('p', '', o === 'w' ? 'It only took you ' + many(Math.max(1, Math.round((g.ended - g.created) / 864e5)), 'day') + '.' : o === 'l' ? 'All that time to think, and this is what came out.' : 'Days of thinking, and nobody is better off.'));
      press('Rematch, colors swapped', () => again(g), 'primary'); if (g.how !== 'gone' && g.ply > 1) press('Analyze', () => analyze(g));
    } else {
      if (g.draw === 'theirs') { say.push(el('p', 'slOffer', g.opp + ' offers a draw. Making a move says no.')); press('Accept the draw', () => act('draw'), g.turn ? '' : 'primary'); }
      const none = !g.ply ? 'The first move is yours. ' : '';
      if (g.turn) say.unshift(el('h3', '', 'Your move'), el('p', '', none + 'You have ' + left(g.deadline) + '. Move a piece, look at it, then send it.'));
      else say.unshift(el('h3', '', g.opp + ' is thinking'), el('p', '', 'Or eating. ' + g.opp + ' has ' + left(g.deadline) + ' left. You can close this page, the game stays.'));
      if (g.ply > 1 && !g.draw) press('Offer a draw', () => confirmDialog({ title: 'Offer a draw?', text: g.opp + ' can accept it until they make their next move.', ok: 'Offer it', cancel: 'Fight on' }).then(ok => ok && act('draw')));
      if (g.draw === 'mine') say.push(el('p', 'slOffer', 'You offered a draw.'));
      press(g.ply > 1 ? 'Resign' : 'Call it off', () => confirmDialog({ title: g.ply > 1 ? 'Resign?' : 'Call this game off?', text: g.ply > 1 ? g.opp + ' wins, and will probably mention it.' : 'You have not both moved yet, so nobody loses.', ok: g.ply > 1 ? 'Resign' : 'Call it off', cancel: 'Keep playing', danger: true }).then(ok => ok && act('resign')));
    }
    if (next && !mind) press('Next game: ' + next.opp, () => visit(next.id), g.turn ? '' : 'primary');
    const jump = (n, text, aria, stop) => { const b = button('', text, () => { step = n; mind = null; B.stale = true; drawn = ''; if (n === B.shown + 1) show(g, true); B.shown = n; draw(); }); b.setAttribute('aria-label', aria); b.disabled = stop; b.dataset.k = 'j' + aria; return b; };
    B.shown = step;
    const steps = row('slSteps', jump(0, '\u23EE\uFE0E', 'First position', !step), jump(step - 1, '\u25C0\uFE0E', 'One move back', !step), jump(step + 1, '\u25B6\uFE0E', 'One move forward', step === g.ply), jump(g.ply, '\u23ED\uFE0E', 'Now', step === g.ply));
    const sheet = row('slMoves'), first = g.start.split(' ')[1] === 'b' ? 1 : 0; let line2 = null;
    moves.forEach((m, i) => { if (!i || (i + first) % 2 === 0) { line2 = row('', el('span', '', Math.floor((i + first) / 2) + 1 + '.'), first && !i ? el('span', '', '\u2026') : ''); sheet.append(line2); } const b = button(step === i + 1 ? 'on' : '', m, () => { step = i + 1; mind = null; B.stale = true; drawn = ''; draw(); }); b.dataset.k = 'm' + i; if (step === i + 1) b.setAttribute('aria-current', 'true'); line2.append(b); });
    const text = row('pgOneText', ...say, acts, step < g.ply && !mind ? el('p', 'pgCount', 'You are looking back. The game is at move ' + num(g) + '.') : '', moves.length ? steps : '', moves.length ? sheet : ''), frame = row('pgOneBoard', B.el);
    put(JSON.stringify([same, step, mind, sending, soon, waiting().map(x => x.id)]), row('pgOne slOne', frame, text));
    sheet.querySelector('.on')?.scrollIntoView?.({ block: 'nearest' });
  }
  async function again(g) {
    const b = { to: g.opp, days: g.days, side: g.color === 'w' ? 'b' : 'w', game: g.game, points: g.points, give: g.give, help: g.helped ? 'me' : 'them' }; await sendOff(b);
  }
  function analyze(g) {
    guard(async () => { try { const r = await window.__acct.api('/api/games/' + g.gid); analyzeRecord({ pgn: r.pgn, you: g.color, own: g.game === 'std' ? { t: g.ended, m: 'net' } : null }); window.blGo('analysis'); } catch (e) { oops(e); } }, null, 'Opening the analysis ends the game on the board.');
  }

  // ----- Home -----
  const box = el('div'); box.id = 'slHome'; box.hidden = true; $('hsStrip').before(box); let boxWas = '';
  function home() {
    const all = acctName() && list ? list.games : [], turn = all.filter(g => g.turn).sort((a, b) => a.deadline - b.deadline), asked = all.filter(g => g.status === 'asked' && !g.mine), draws = all.filter(g => g.draw === 'theirs' && !g.turn), on = all.filter(g => g.status === 'on'), g = turn[0] || asked[0] || draws[0] || on[0], n = turn.length + asked.length + draws.length;
    const sign = g ? JSON.stringify([g.id, g.ply, g.status, n, on.length, left(g.deadline || g.until)]) : ''; if (sign === boxWas) return; boxWas = sign; box.hidden = !g; box.classList.toggle('calm', !n); if (!g) return;
    const more = n > 1 ? ' ' + many(n - 1, 'other game') + (n === 2 ? ' is' : ' are') + ' waiting too.' : '';
    const [big, small, text, fn] = turn[0] ? ['Your move against ' + g.opp, 'You have ' + left(g.deadline) + ' left.' + more, 'Play', () => visit(g.id)]
      : asked[0] ? [g.opp + ' wants a slow game', kind(g) + ', ' + pace(g.days) + '.' + more, 'Have a look', () => visit('')]
      : draws[0] ? [g.opp + ' offers a draw', 'Move ' + num(g) + '.' + more, 'Have a look', () => visit(g.id)]
      : [on.length === 1 ? g.opp + ' is thinking' : many(on.length, 'slow game') + ' going on', on.length === 1 ? 'They have ' + left(g.deadline) + ' left.' : 'It is everybody else\u2019s turn.', 'Open', () => visit(on.length === 1 ? g.id : '')];
    box.replaceChildren(row('', el('b', '', big), el('span', '', small)), button(n ? 'primary' : '', text, fn));
  }

  // ----- all the time -----
  let bell = null, nextAt = 0;
  function ring(text, label, id) { bell?.close?.(); bell = toast(text, { ms: 9000, actions: [{ label, primary: true, fn: () => visit(id) }] }); }
  setInterval(() => {
    if (who !== acctName()) { who = acctName(); seen.clear(); list = null; friends = null; form = null; listAt = 0; problem = ''; drawn = ''; B4 = ''; if (who) { load(true); if (open()) { if (isGame()) refresh(at); if (at.startsWith('new')) loadFriends(); } } home(); draw(); return; }
    if (!who || document.hidden) return;
    const now = Date.now(), linked = window.__acct.linked(), late = list && list.games.some(g => g.deadline && now + off > g.deadline);
    if (visible() && isGame() && now > nextAt) { nextAt = now + (linked ? 120000 : 20000); refresh(at); }
    if ((visible() || !$('home').hidden) && now - listAt > (late ? 20000 : linked ? 300000 : 60000)) load(true);
    home(); if (visible() && !mind) draw();
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && who) { nextAt = 0; if (Date.now() - listAt > 30000) load(true); } });
  root.addEventListener('keydown', e => {   // stepping through the moves, when no field or board wants the arrows
    const g = isGame() && seen.get(at), d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!g || !d || !B || /^(INPUT|SELECT)$/.test(e.target.tagName) || step + d < 0 || step + d > g.ply) return;
    e.preventDefault(); body.querySelector('[data-k="j' + (d < 0 ? 'One move back' : 'One move forward') + '"]')?.click();
  });

  window.blPages.slow = id => {
    at = id || ''; drawn = ''; B4 = ''; bell?.close?.(); bell = null; problem = ''; closeDrawer(); root.hidden = false; html.classList.add('blpage'); root.scrollTop = 0; nextAt = 0;
    if (acctName()) { load(); if (isGame()) { nextAt = Date.now() + 20000; refresh(at); } if (at.startsWith('new')) loadFriends(); }
    draw();
  };
  window.blSlow = {
    mine: () => waiting().length,
    link() { if (acctName()) { load(true); if (open() && isGame()) refresh(at); } },
    message(m) {
      if (typeof m.id !== 'string' || !/^[a-z2-9]{10}$/.test(m.id)) return; const by = cleanName(m.from) || 'Your friend', here = visible() && at === m.id;
      listAt = 0; load(true); if (seen.has(m.id) || at === m.id) refresh(m.id);
      if (here || inProgress()) return;   // a game on the board is not disturbed. Home and the Play page show what is waiting
      if (m.what === 'ask') ring(by + ' challenges you to a slow game.', 'Have a look', '');
      else if (m.what === 'start') ring(by + ' accepted your slow game.', 'Open it', m.id);
      else if (m.what === 'move') ring(by + ' played ' + String(m.san || 'a move').slice(0, 8) + ' in your slow game.', 'Your move', m.id);
      else if (m.what === 'draw') ring(by + ' offers a draw in your slow game.', 'Have a look', m.id);
      else if (m.what === 'end') ring('Your slow game' + (m.from ? ' with ' + by : '') + ' is over.', 'See how', m.id);
      else if (m.what === 'no') toast(by + ' does not want a slow game.', { ms: 6000 });
    }
  };
  who = acctName(); if (who) load(true);
  if (/^#slow(=|$)/.test(location.hash)) window.blGo(location.hash.slice(1), false);
})();
