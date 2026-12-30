// The page for your own opening lines (#add-line): play the moves on the board, or paste them. A pasted PGN may hold variations, comments and
// several games; every variation becomes a line of its own.
(() => {
  'use strict';
  const { el, button, many, segment, page, show, playOpening } = window.blPuzzlePage, R = window.blRules, own = window.blOwn;
  const P = page('pgLine', 'Your own line', 'Play the moves on the board, or paste them. Then drill them like all the others.', 'All openings', 'openings');
  const PLIES = 80, LINES = 60, NAG = { $1: '!', $2: '?', $3: '!!', $4: '??', $5: '!?', $6: '?!' };
  const number = k => (k >> 1) + 1 + (k % 2 ? '...' : '. ');
  const write = moves => moves.map((m, k) => (k % 2 ? (k && moves[k - 1].c ? number(k) + ' ' : '') : number(k)) + m.s + (m.c ? ' {' + m.c + '}' : '')).join(' ');
  const note = t => t.replace(/\[%[^\]]*\]/g, ' ').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, 400);

  // Text -> { lines: [{ title, moves: [{ s, c }] }], bad: the first move that made no sense, more: lines left out }
  function read(text) {
    const out = { lines: [], bad: '', more: 0 }, games = text.replace(/\r/g, '').split(/\n\s*(?=\[Event\s)/);
    for (const game of games) {
      const head = {}, body = game.replace(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]\s*$/gm, (m, k, v) => { head[k] = v.replace(/\\(.)/g, '$1'); return ''; });
      if (head.FEN && head.FEN.split(' ', 2).join(' ') !== toFen(initial()).split(' ', 2).join(' ')) { out.bad = out.bad || 'fen'; continue; }
      const root = { n: [], st: initial() }, back = []; let at = root, dead = -1;   // dead: skip the rest of a variation that went wrong
      for (const t of body.match(/\{[^}]*\}|;[^\n]*|[()]|[^\s(){};]+/g) || []) {
        if (t === '(') { back.push(at); if (dead < 0) { if (at.p) at = at.p; else dead = back.length; } continue; }
        if (t === ')') { if (dead === back.length) dead = -1; at = back.pop() || at; continue; }
        if (dead >= 0) continue;
        if (t[0] === '{' || t[0] === ';') { const c = note(t.replace(/^[{;]|\}$/g, '')); if (c && at.p) at.c = at.c ? at.c + ' ' + c : c; continue; }
        if (NAG[t]) { if (at.p && !/[!?]$/.test(at.s)) at.s += NAG[t]; continue; }
        const s = t.replace(/^\d+\.+/, '').replace(/^\.+/, ''); if (!s || t[0] === '$' || /^(1-0|0-1|1\/2-1\/2|\*|\d+|e\.p\.)$/.test(s)) continue;
        const m = R.find(at.st, s.replace(/[!?]+$/, '').replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O'));
        if (!m) { out.bad = out.bad || s; dead = back.length; if (!back.length) break; continue; }
        const san = R.san(at.st, m), same = at.n.find(x => x.san === san), n = same || { s: san + (s.match(/[!?]+$/) || [''])[0], san, c: '', n: [], p: at, k: (at.k ?? -1) + 1, st: R.make(at.st, m) };
        if (!same) at.n.push(n); at = n;
      }
      const base = head.ChapterName || (games.length > 1 ? head.White && head.Black && !/^\?*$/.test(head.White) ? head.White + ' against ' + head.Black : head.Event || '' : '');
      const leaves = []; (function walk(n) { if (n.n.length) n.n.forEach(walk); else if (n.p) leaves.push(n); })(root);
      for (const leaf of leaves) {
        if (out.lines.length >= LINES) { out.more++; continue; }
        const moves = []; let turn = null; for (let n = leaf; n.p; n = n.p) { moves.unshift({ s: n.s, c: n.c }); if (!turn && n.p.n[0] !== n) turn = n; }   // turn: where it leaves the main line
        out.lines.push({ title: base, turn: turn ? number(turn.k).trim() + turn.s : '', moves: moves.slice(0, PLIES) });
      }
    }
    return out;
  }
  window.blReadLines = { read, write };

  // The library opening these moves belong to: the one that goes along the longest
  function guess(moves, side) {
    let best = null, len = 2;
    for (const x of OPN_DATA || []) { if (x.own || x.side !== side || x.r.slot === 't') continue; let k = 0, n = x.root; while ((n = n.n[0]) && moves[k] && trOpnClean(n.s).replace(/[+#]/g, '') === moves[k].s.replace(/[+#!?]/g, '')) k++; if (k > len) { len = k; best = x.r; } }
    return best;
  }

  function draw() {
    const want = history.state?.edit || {}, old = own.list().find(l => l.id === want.line), libs = [...new Map((OPN_DATA || []).filter(x => x.r.slot !== 't').map(x => [x.r.id, x.r])).values()], home = libs.find(r => r.id === (old ? old.o : want.opening));
    let side = old ? old.side : home ? home.side : 'w', got = old ? read(old.pgn) : { lines: [], bad: '', more: 0 }, pick = 0, at = 0, typing = 0;
    const field = (label, input) => { const l = el('label', 'leField', label); l.append(input); return l; }, input = (value, hint, max) => { const i = el('input', 'pgFind'); i.value = value; i.placeholder = hint; i.maxLength = max; i.autocomplete = 'off'; return i; };
    const wrap = el('div', 'pgOne'), left = el('div', 'pgOneBoard'), right = el('div', 'pgOneText leForm');
    const names = el('datalist'); names.id = 'leNames'; names.append(...libs.map(r => new Option('', r.name)));
    const opening = input(old ? home ? home.name : old.name : home ? home.name : '', 'My openings', 60), title = input(old ? old.title : '', 'My line', 80), area = el('textarea', 'pgFind leMoves'), say = el('p', 'ruNote'), remark = input('', 'Why this move? (optional)', 400), sides = el('div'), which = el('div', 'leLines');
    opening.setAttribute('list', 'leNames'); say.setAttribute('role', 'status'); area.rows = 4; area.spellcheck = false; area.placeholder = '1. e4 c6 2. d4 d5 \u2026 or a whole PGN';
    const B = window.blTry({ flip: side === 'b', label: 'The line', pick(m) { const l = line(), s = R.san(B.st, m); l.moves.length = at; l.moves.push({ s, c: '' }); at++; got.bad = ''; area.value = write(l.moves); B.play(m).then(ok => ok && place()); told(); } });
    const back = button('', '\u2190', () => { at--; place(); }), forth = button('', '\u2192', () => { at++; place(); }), undo = button('', 'Take back', () => { const l = line(); l.moves.length = --at; area.value = write(l.moves); place(); told(); });
    back.setAttribute('aria-label', 'One move back'); forth.setAttribute('aria-label', 'One move forward');
    const steps = el('div', 'leSteps'); steps.append(back, forth, undo); left.append(B.el, steps);
    const line = () => got.lines[pick] || (got.lines[pick] = { title: '', turn: '', moves: [] }), several = () => got.lines.length > 1;

    function place() {   // the board after move number `at`
      const l = line(), path = R.line(l.moves.slice(0, at).map(m => m.s).join(' ')), last = path[path.length - 1];
      B.set(last ? last.st : initial(), { side: several() ? '' : 'both' }); if (last) B.marks([[last.m.from, 'was'], [last.m.to, 'was']]);
      back.disabled = !at; forth.disabled = at >= l.moves.length; undo.hidden = several(); undo.disabled = !at || at < l.moves.length;
      noteField.hidden = !at || several(); if (at) { noteField.firstChild.textContent = 'Note for ' + number(at - 1).trim() + (at % 2 ? ' ' : '') + l.moves[at - 1].s; remark.value = l.moves[at - 1].c; }
    }
    function told() {   // what we made of it
      const l = line(), n = l.moves.length, g = guess(l.moves, side);
      say.className = 'ruNote' + (got.bad ? ' no' : '');
      say.textContent = got.bad === 'fen' ? 'That game starts from a position of its own. Lines have to begin at move one.' : (got.bad ? 'I got as far as \u201C' + got.bad + '\u201D, which is not a legal move there. ' : '') + (several() ? many(got.lines.length, 'line') + ' found' + (got.more ? ', and ' + got.more + ' more that did not fit' : '') + '. All of them will be saved.' : n ? many(Math.ceil(n / 2), 'move') + '.' : 'Nothing here yet. Make a move.');
      opening.placeholder = g ? g.name : 'My openings';
      which.replaceChildren(...(several() ? got.lines.map((x, i) => { const b = button('', (x.title || 'Line ' + (i + 1)) + (x.turn ? ', ' + x.turn : ''), () => { pick = i; at = line().moves.length; place(); told(); }); b.setAttribute('aria-pressed', i === pick); return b; }) : []));
      for (const b of saves) b.disabled = !got.lines.some(ok);
    }
    const ok = l => l.moves.length > (side === 'w' ? 0 : 1);
    function parse() { got = read(area.value); pick = 0; at = line().moves.length; if (several() && !title.value && got.lines[0].title) title.placeholder = 'Their own names'; place(); told(); }
    area.oninput = () => { clearTimeout(typing); typing = setTimeout(parse, 250); };
    remark.oninput = () => { line().moves[at - 1].c = note(remark.value); area.value = write(line().moves); };
    const noteField = field('Note', remark);
    const colors = () => sides.replaceChildren(segment('You play', [['w', 'White'], ['b', 'Black']], side, v => { side = v; B.flip(v === 'b'); colors(); place(); told(); }));

    function save() {
      clearTimeout(typing); if (area.value !== write(line().moves) && !several()) parse();
      const typed = opening.value.trim(), g = !typed && guess(line().moves, side), r = typed ? libs.find(x => x.name.toLowerCase() === typed.toLowerCase() && x.side === side) : g, base = title.value.trim();
      const list = got.lines.filter(ok), have = new Set(own.list().filter(l => l.side === side && l.id !== old?.id).map(l => l.pgn));
      const fresh = list.map((l, i) => ({ id: i ? '' : old?.id || '', o: r && !r.own ? r.id : '', name: r ? r.name : typed || 'My openings', side, title: [several() ? base || l.title || 'My line' : base || l.title || 'My line', several() ? l.turn || (list.some((x, k) => k < i && x.title === l.title) ? String(i + 1) : '') : ''].filter(Boolean).join(', ').slice(0, 80), pgn: write(l.moves) })).filter(l => !have.has(l.pgn));
      if (!fresh.length) { toast('You have that line already.', { ms: 3000 }); return null; }
      if (!own.save(fresh)) { toast('That is more than ' + own.MAX + ' lines of your own. Delete a few first. Nobody remembers 200 lines anyway.', { ms: 5000 }); return null; }
      return OPN_DATA.filter(x => fresh.some(l => l.id === x.own));
    }
    const list = r => { history.replaceState({ opening: r.id }, '', '#openings'); window.blGo('openings', false); };
    const saves = [button('primary', 'Save and practise', () => { const x = save(); if (x) { history.replaceState({ opening: x[0].r.id }, '', '#openings'); playOpening(x[0].r.name, x.length > 1 ? 'random' : x[0].key); } }), button('', 'Save', () => { const x = save(); if (x) { toast(x.length > 1 ? x.length + ' lines saved.' : 'Line saved.', { ms: 2500 }); list(x[0].r); } })];
    const acts = el('div', 'pgActs'); acts.append(...saves);
    if (old) acts.append(button('', 'Delete', async () => { if (await confirmDialog({ title: 'Delete this line?', text: 'The moves and your results with it are gone for good.', ok: 'Delete', cancel: 'Keep it', danger: true })) { own.remove(old.id); history.replaceState(null, '', '#openings'); window.blGo('openings', false); } }));
    const row = el('div', 'leRow'); row.append(field('Opening', opening), field('Name of the line', title));
    right.append(sides, field('Moves', area), say, which, noteField, row, names, acts);
    wrap.append(left, right); P.body.replaceChildren(wrap);
    if (old) area.value = old.pgn; at = line().moves.length; colors(); place(); told();
  }
  function open() {
    if (OPN_DATA) return draw();
    P.body.replaceChildren(el('p', 'pgEmpty', 'Loading the openings\u2026'));
    trOpnLoad().then(() => { if (P.root.hidden) return; if (OPN_DATA) draw(); else P.body.replaceChildren(el('p', 'pgEmpty', 'The openings did not load. Check your connection.'), button('primary', 'Try again', open)); });
  }
  window.blPages['add-line'] = () => { open(); P.root.scrollTop = 0; show(P); };

  if (/^#(rules|what-now|find-opening|add-line)$/.test(location.hash)) dispatchEvent(new PopStateEvent('popstate'));   // the last file of the pack, loaded for one of these pages
})();
