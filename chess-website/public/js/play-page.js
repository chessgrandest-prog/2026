// The Play page: who, which clock, which color, one button.
(() => {
  'use strict';
  const $ = id => document.getElementById(id), { btn, card } = window.blHomeStrip;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const STRENGTH = { bot: 'botWho', sf: 'level', maia: 'maiaElo', leela: 'leelaLevel', patricia: 'patLevel' };   // each computer has its own list
  const has = (sel, v) => !!sel && [...sel.options].some(o => o.value === v);
  const text = (id, v) => [...$(id).options].find(o => o.value === v)?.text || '';

  // ----- what is picked. The controls beside the board have the truth, the last game fills in after a reload -----
  function fromControls() {
    const kind = $('cpuKind').value;
    return { who: PLAY_MODES.includes(mode) ? mode : lastPlay, tc: tcSel.value, min: tcMin.value, inc: tcInc.value, side: sideSel.value, kind, power: $(STRENGTH[kind])?.value || '', elo: $('eloRange').value };
  }
  function cleaned(o) {
    const s = fromControls(); if (!o || typeof o !== 'object') return s;
    if (PLAY_MODES.includes(o.who)) s.who = o.who;
    if (has(tcSel, o.tc)) s.tc = o.tc;
    if (+o.min > 0) s.min = o.min; if (+o.inc >= 0) s.inc = o.inc; if (+o.elo > 0) s.elo = o.elo;
    if (has(sideSel, o.side)) s.side = o.side;
    if (o.deal && ['odds', 'army'].includes(o.deal.game)) s.deal = { ...DEAL, ...o.deal };
    if (has($('cpuKind'), o.kind)) { s.kind = o.kind; s.power = has($(STRENGTH[o.kind]), o.power) ? o.power : $(STRENGTH[o.kind])?.value || ''; }
    return s;
  }
  const M = window.blMatch, R = window.blDealRules, DEAL = { game: 'std', give: 'queen', help: 'me', clock: 1, points: 39 };
  let pick = cleaned(ui.play), odds = { ...DEAL, ...pick.deal }, find = M.on() || M.last(), slow = false, more = false, opened = false;
  const clockName = s => s.tc === '0|0' ? 'no clock' : s.tc === 'custom' ? +s.min + '+' + +s.inc : s.tc.replace('|', '+');
  function last() {
    if (!ui.play) return null;
    const s = cleaned(ui.play), bot = s.kind === 'bot' ? window.blCast.by(s.power).name : s.kind === 'sf' ? 'Computer, ' + (s.power === '5' ? s.elo : text('level', s.power).replace(/ \(.*/, '')) : text('cpuKind', s.kind).replace(/ \(.*/, '');
    if (s.who === 'net') return null;   // a friend has to be there for that
    return { set: s, title: s.who === 'two' ? 'Two players, one screen' : bot, text: [clockName(s), s.deal && (s.deal.game === 'army' ? 'build your army' : 'odds game'), s.who === 'cpu' && ({ w: 'you are White', b: 'you are Black', r: 'random color' })[s.side]].filter(Boolean).join(', ') };
  }

  // ----- start: everything is set first, then one new game, so a game in progress asks only once -----
  function start(set, code, extra = {}) {   // extra: book, what the computer opens with; from, a position to start from; once, do not remember these choices; for js/deals.js: side, the color it settled on; before, called when it really begins; host, what an online game is about
    if (set.deal && !code && !extra.from && !extra.host && !extra.keep) return void window.blDeals.play(set);   // odds or armies: they need a position first
    const s = extra.keep ? cleaned({ ...ui.play, ...set }) : { ...set }, old = window.blHomeStrip.unfinished();   // keep: strength and color as last time
    const go = () => {
      window.blHomeStrip.drop(); if (!extra.once) { ui.play = s; lsSet(UI_KEY, ui); }
      if (mode === 'train' && TR.view !== 'menu') trPark();
      if (s.who === 'cpu') {
        const kind = $('cpuKind'), list = $(STRENGTH[s.kind]);
        kind.value = s.kind; kind.dispatchEvent(new Event('change', { bubbles: true }));   // also ends a copycat
        if (list && has(list, s.power)) { list.value = s.power; list.dispatchEvent(new Event('change', { bubbles: true })); }
        if (s.kind === 'sf' && s.power === '5') for (const t of ['input', 'change']) { $('eloRange').value = s.elo; $('eloRange').dispatchEvent(new Event(t, { bubbles: true })); }
      }
      if (extra.book) window.blBook.set(extra.book);
      window.blBook.force(extra.book);
      sideSel.value = extra.side || s.side; $('variant').value = 'std';
      const [m, i] = s.tc === 'custom' ? [+s.min, +s.inc] : s.tc.split('|').map(Number); setTCUI({ min: m, inc: i || 0 });
      modeSel.value = s.who; pendingStart = extra.from || null; extra.before?.(); newGame(); syncModeUI(); closeDrawer();
      window.blGo('game');
      if (s.who !== 'net') return;
      window.blDeals.host(extra.host);
      if (code) { $('codeIn').value = code; $('joinBtn').click(); } else $('createBtn').click();
      if (matchMedia('(max-width:720px)').matches) { setDrawer(true); setTimeout(() => document.querySelector('.net').scrollIntoView({ block: 'center' }), 350); }   // the code to send is in the panel
    };
    if (old && old.discard) confirmDialog({ title: 'Forget the old game?', text: old.title + ' (' + old.text + ') is still unfinished. A new game replaces it.', ok: 'Start the new one', cancel: 'Keep the old one', danger: true }).then(ok => { if (ok) go(); });
    else guard(go, null, mode === 'net' ? 'Leaving will disconnect you from your opponent.' : 'Start a new game? The current one will be lost.');
  }

  // ----- the page -----
  const page = $('blLobby'), form = el('form', 'ppWrap'); page.replaceChildren(form);
  form.onsubmit = e => { e.preventDefault(); if (find) M.start(); else if (slow) window.blGo('slow=new'); else start(pick); };
  function choice(name, title, options, value, set) {   // real radio buttons, so arrow keys and screen readers work
    const f = el('fieldset', 'pp pp-' + name); f.append(el('legend', '', title));
    const box = el('div', 'ppRow');
    for (const [v, big, small] of options) {
      const l = el('label', 'ppPick'), i = el('input'); i.type = 'radio'; i.name = 'pp-' + name; i.value = v; i.checked = v === value;
      i.onchange = () => { set(v); draw(name); };
      l.append(i, el('b', '', big)); if (small) l.append(el('small', '', small)); box.append(l);
    }
    f.append(box); return f;
  }
  const speed = v => { const [m, i] = v.split('|').map(Number), t = m + (i || 0) * 2 / 3; return !m ? 'No clock' : t < 3 ? 'Bullet' : t < 8 ? 'Blitz' : t < 25 ? 'Rapid' : 'Classical'; };
  function list(label, options, value, set) {
    const l = el('label', 'ppList', label), s = el('select'); for (const o of options) s.add(new Option(o.text, o.value)); s.value = value;
    s.onchange = () => { set(s.value); draw(); [...form.querySelectorAll('.ppList select')].find(x => x.parentNode.firstChild.textContent === label)?.focus(); }; l.append(s); return l;
  }
  function number(label, key, min, max, step) {
    const l = el('label', 'ppList', label), i = el('input'); Object.assign(i, { type: 'number', min, max, step, value: pick[key], required: true });
    i.oninput = () => { pick[key] = i.value; }; l.append(i); return l;
  }
  // the bots with a face, and two tiles at the end: the old lists, and a fight between two of them
  function bots() {
    const f = el('fieldset', 'pp pp-bot'), box = el('div', 'ppRow'), who = pick.kind === 'bot' ? window.blCast.by(pick.power) : null; const n = window.blBots.crowned(); f.append(el('legend', '', 'Which bot' + (n ? ', ' + n + ' of ' + window.blCast.list.length + ' crowns' : ': beat one to take its crown')));
    const tile = (v, name, html, on, set, level) => {
      const l = el('label', 'ppPick ppBot'), i = el('input'), pic = el('span', 'ppFace'); i.type = 'radio'; i.name = 'pp-bot'; i.value = v; i.checked = on; pic.innerHTML = html;
      i.onchange = () => { set(); draw('bot'); }; l.append(i, pic, el('b', '', name)); if (level) l.append(el('small', '', level)); box.append(l); return l;
    };
    for (const b of window.blCast.list) tile(b.id, b.name.replace(/^(The|Professor) /, ''), window.blCast.face(b.id) + window.blBots.crown(b.id), who === b, () => { pick.kind = 'bot'; pick.power = b.id; }, b.level).title = b.name + ': ' + b.style + (window.blBots.crowns()[b.id] ? '. You have the crown' + (window.blBots.crowns()[b.id] === 1 ? ', win without taking moves back to turn it gold' : '') : '');
    tile('own', 'Own mix', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>', !who, () => { pick.kind = 'sf'; pick.power = levelSel.value; }, 'You decide').title = 'Pick the engine, its strength and its openings yourself';
    const fight = btn('ppPick ppBot', '', () => window.blGo('fights')), vs = el('span', 'ppFace ppVs', 'VS'); fight.append(vs, el('b', '', 'Bot fight'), el('small', '', 'You watch')); fight.title = 'Two bots play each other and you guess who wins'; box.append(fight);
    f.append(box);
    if (who) { const p = el('p', 'ppWho'); p.append(el('b', '', who.name), ' ' + who.bio + ' ', el('em', '', who.level), ' ' + who.style + '.' + (who.note ? ' ' + who.note : '')); f.append(p); }
    return f;
  }
  // who starts with less, or an army of your own (js/deals.js)
  function deals() {
    const put = (k, v) => { odds = { ...odds, [k]: v }; pick.deal = odds.game === 'std' ? undefined : odds; }, two = pick.who === 'two', them = pick.who === 'cpu' ? 'The computer' : 'My friend', row = el('div', 'ppLists'), game = pick.deal ? odds.game : 'std';
    const f = choice('game', 'Game', [['std', 'Normal', 'Same pieces for both'], ['odds', 'Odds', 'Somebody gets a head start'], ['army', 'Build your army', 'Buy your pieces with points']], game, v => put('game', v));
    if (game === 'odds') {
      if (odds.give === 'none' && pick.tc === '0|0') put('give', 'queen');
      if (odds.give === 'none' && odds.clock === 1) put('clock', 2);
      row.append(list('Head start for', [{ value: 'me', text: two ? 'White' : 'Me' }, { value: 'them', text: two ? 'Black' : them }], odds.help, v => put('help', v)));
      row.append(list('Head start', Object.keys(R.GIVE).filter(k => k !== 'none' || pick.tc !== '0|0').map(k => ({ value: k, text: R.GIVE[k].name })), odds.give, v => put('give', v)));
      if (pick.tc !== '0|0') row.append(list('Time', R.CLOCK.filter(n => n > 1 || odds.give !== 'none').map(n => ({ value: String(n), text: n === 1 ? 'The same for both' : n === 2 ? 'Twice as much' : n + ' times as much' })), String(odds.clock), v => put('clock', +v)));
    }
    if (game === 'army') row.append(list('Points to spend', R.POINTS.map((n, i) => ({ value: String(n), text: n + [', a skirmish', ', like a normal army', ', mayhem'][i] })), String(odds.points), v => put('points', +v)));
    return row.children.length ? [f, row] : [f];
  }
  function draw(focus) {
    const u = window.blHomeStrip.unfinished(), parts = [], net = pick.who === 'net';
    const head = el('div', 'ppHead'); head.append(el('h2', '', 'Play'), btn('ppBack', window.blBoard.text(), () => window.blBoard()));
    parts.push(head);
    if (u) parts.push(card('hsMain', 'Unfinished business', u.title, u.text, ...(u.discard ? [btn('hsQuiet', 'Discard', u.discard)] : []), btn('', 'Continue', u.go)));
    if (M.on()) { form.replaceChildren(head, M.view()); return; }
    parts.push(choice('who', 'Against', [['find', 'Find a game', 'A stranger awaits'], ['cpu', 'Computer', 'Never tired, never kind'], ['net', 'A friend online', 'You send a code'], ['slow', 'No rush', 'A day or more per move'], ['two', 'Same screen', 'Two players, one device']], find ? 'find' : slow ? 'slow' : pick.who, v => { find = v === 'find'; slow = v === 'slow'; M.last(find); if (!find && !slow) pick.who = v; }));
    if (find) { parts.push(...M.fields(choice, () => draw())); form.replaceChildren(...parts); if (focus) form.querySelector('.pp-' + focus + ' input:checked')?.focus({ preventScroll: true }); return; }
    if (slow) {   // js/slow.js
      const n = window.blSlow.mine(), p = el('p', 'ppSlow', 'Play a friend without being online together. The game waits on Home until you get around to it.' + (n ? ' Right now ' + (n === 1 ? 'one game is' : n + ' games are') + ' waiting for your move.' : '')), go = el('button', 'primary ppGo', 'Pick a friend'); go.type = 'submit';
      const links = el('p', 'ppLinks'); links.append(btn('', 'My slow games', () => window.blGo('slow')));
      parts.push(p, go, links); form.replaceChildren(...parts); if (focus) form.querySelector('.pp-' + focus + ' input:checked')?.focus({ preventScroll: true }); return;
    }
    if (pick.who === 'cpu') parts.push(bots());
    if (pick.who === 'cpu' && pick.kind !== 'bot') {
      const row = el('div', 'ppLists'), powers = $(STRENGTH[pick.kind]);
      row.append(list('Computer type', [...$('cpuKind').options].filter(o => o.value !== 'bot'), pick.kind, v => { pick.kind = v; pick.power = $(STRENGTH[v])?.value || ''; }));
      if (powers) row.append(list(pick.kind === 'leela' ? 'Network' : 'Strength', [...powers.options], pick.power, v => { pick.power = v; }));
      if (pick.kind === 'sf' && pick.power === '5') { const r = $('eloRange'); row.append(number('Rating', 'elo', r.min, r.max, r.step)); }
      for (const f of window.blBook.fields(pick.side)) row.append(list(f.label, f.options.map(([value, text]) => ({ value, text })), f.value, v => window.blBook.set({ [f.key]: v })));
      parts.push(row);
    }
    if (net) {
      const row = el('div', 'ppLists ppCode'), l = el('label', 'ppList', 'Got a code from a friend?'), i = el('input'); Object.assign(i, { maxLength: 6, placeholder: 'CODE', autocomplete: 'off', spellcheck: false });
      const join = btn('', 'Join', () => i.value.trim() ? start(pick, i.value.trim()) : i.focus());
      i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); join.click(); } };
      l.append(i); row.append(l, join); parts.push(row);
    }
    parts.push(...deals());
    const FIRST = ['0|0', '1|0', '3|2', '10|0', '30|0'], open = more || !FIRST.includes(pick.tc);
    const clocks = [...tcSel.options].map(o => o.value === 'custom' ? ['custom', 'Custom', 'Your rules'] : [o.value, o.value === '0|0' ? '\u221E' : o.value.replace('|', '+'), speed(o.value)]);
    const clock = choice('tc', 'Clock: minutes each + seconds added per move', open ? clocks : clocks.filter(c => FIRST.includes(c[0])), pick.tc, v => { pick.tc = v; });
    if (!open) { const b = btn('ppPick ppMore', '', () => { more = true; draw('tc'); }); b.append(el('b', '', 'More'), el('small', '', 'All clocks')); clock.querySelector('.ppRow').append(b); }
    parts.push(clock);
    if (pick.tc === 'custom') { const row = el('div', 'ppLists'); row.append(number('Minutes', 'min', .1, 180, 'any'), number('Extra seconds per move', 'inc', 0, 60, 1)); parts.push(row); }
    if (pick.who === 'cpu' && pick.tc !== '0|0') {   // js/move-budget.js
      const l = el('label', 'ppBudget'), i = el('input'), t = el('span', '', 'Move budget '); i.type = 'checkbox'; i.checked = S.budget; i.onchange = () => { S.budget = i.checked; applySettings(); };
      t.append(el('small', '', 'warns you when you think too long')); l.append(i, t); clock.classList.add('ppHasBudget'); clock.append(l);
    }
    if (pick.who !== 'two') parts.push(choice('side', 'You play', [['w', 'White'], ['b', 'Black'], ['r', 'Random']], pick.side, v => { pick.side = v; }));
    const go = el('button', 'primary ppGo', net ? 'Create the game' : pick.deal && odds.game === 'army' ? 'Build my army' : 'Start game'); go.type = 'submit';
    const links = el('p', 'ppLinks'); links.append('Bored of normal chess? ', btn('', 'Variants', () => window.blGo('variants')), btn('', 'Blunderground', () => { location.href = 'fps.html'; }), btn('', 'Tournaments', () => window.blGo('tournaments')));
    parts.push(go, links); form.replaceChildren(...parts);
    if (focus) form.querySelector('.pp-' + focus + ' input:checked')?.focus({ preventScroll: true });
  }
  window.blPages.play = () => { if (page.hidden) return; if (opened) pick = { ...fromControls(), deal: pick.deal }; slow = false; opened = true; more = false; closeDrawer(); page.scrollTop = 0; draw(); };
  window.blPlay = { start, last, now: fromControls, lists: STRENGTH, against: (side, extra) => start({ ...fromControls(), who: 'cpu', side }, null, extra), draw: () => { if (!page.hidden) draw(); } };
  window.blHomeStrip.draw(); window.blPages.play();
})();
