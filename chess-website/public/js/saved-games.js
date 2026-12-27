// Saved games: a star on any finished game or anything on the analysis board, with a label and a note, to find it again later.
// They are copies, so they stay when the history of the newest KEEP_GAMES games moves on. Synced with the account: chessfile.kept,
// a list of {id, t (when it was saved), key (same game, same key), label, note, gid (online games), rec (as in the history)}.
(() => {
  'use strict';
  const KEY = 'chessfile.kept', MOST = 200, ROOM = 6e5, { dialog, el, button } = window.blTools;
  const all = () => { const a = lsGet(KEY, []); return Array.isArray(a) ? a.filter(x => x && x.id && x.rec) : []; };
  function put(list) {
    if (list.length > MOST || JSON.stringify(list).length > ROOM) { toast('You have saved as many games as fit. Remove an old one first.', { ms: 5000 }); return false; }
    if (!lsSet(KEY, list)) { toast('Could not save: this browser is out of space.'); return false; }
    return true;
  }
  // the same game has the same key, whether it comes from the history, the server or the analysis board
  const seen = new Map();
  function keyOf(rec) {
    if (rec.v || !rec.pgn) return 'v:' + rec.id;
    if (seen.has(rec.pgn)) return seen.get(rec.pgn);
    const { headers: h, tokens } = parsePGN(rec.pgn), text = [h.White, h.Black, h.FEN || '', ...tokens.map(normSan)].join(' ').toLowerCase(); let a = 5381, b = 52711;
    for (let i = 0; i < text.length; i++) { const k = text.charCodeAt(i); a = (a * 33 ^ k) >>> 0; b = (b * 31 + k) >>> 0; }
    const key = a.toString(36) + b.toString(36); if (seen.size > 900) seen.clear(); seen.set(rec.pgn, key); return key;
  }
  const find = rec => { const list = all(); if (!list.length) return null; const k = keyOf(rec); return list.find(x => x.key === k) || null; };
  const byGid = gid => all().find(x => x.gid === gid) || null;

  // ----- label and note -----
  const IDEAS = ['Best game', 'Disaster', 'Study this', 'Nice attack', 'Endgame', 'Swindle'], dlg = dialog('svDlg', 'Saved game');
  function edit(id, fresh) {
    const x = all().find(g => g.id === id); if (!x) return;
    const label = el('input'), note = el('textarea'), chips = el('div', 'svChips'), row = el('div', 'dlgBtns'), form = el('form');
    label.maxLength = 30; label.value = x.label || ''; label.placeholder = 'Optional'; note.maxLength = 1000; note.rows = 4; note.value = x.note || ''; note.placeholder = 'What do you want to remember about it?';
    const used = [...new Set([...all().map(g => g.label).filter(Boolean), ...IDEAS])].slice(0, 8);
    for (const t of used) chips.append(button(t, () => { label.value = label.value === t ? '' : t; }));
    const field = (text, e) => { const l = el('label', 'rtField', text); l.append(e); return l; }, ok = button('Done', null, 'primary'); ok.type = 'submit';
    row.append(ok, button('Remove from saved', () => { put(all().filter(g => g.id !== id)); dlg.shut(); changed(); toast('No longer saved.'); }));
    form.onsubmit = e => { e.preventDefault(); dlg.shut(); };
    form.append(el('p', 'rtSay', title(x.rec) + (fresh ? '. It is saved. A label and a note help you find it later.' : '')), field('Label', label), chips, field('Note', note), row);
    dlg.leave = () => { const l = label.value.trim(), n = note.value.trim(); if (l === (x.label || '') && n === (x.note || '')) return; const list = all(), g = list.find(y => y.id === id); if (!g) return; g.label = l; g.note = n; if (put(list)) changed(); };
    dlg.body.replaceChildren(form); dlg.title.textContent = fresh ? 'Game saved' : 'Saved game'; dlg.open(); (fresh ? label : note).focus();
  }
  // whatever was typed counts, however the window is closed
  new MutationObserver(() => { if (dlg.root.hidden && dlg.leave) { const f = dlg.leave; dlg.leave = null; f(); } }).observe(dlg.root, { attributes: true, attributeFilter: ['hidden'] });
  addEventListener('pagehide', () => { if (!dlg.root.hidden && dlg.leave) dlg.leave(); });

  function star(rec, gid) {   // save it, or open what was saved
    const old = find(rec);
    if (old) { if (gid && !old.gid) { const list = all(); list.find(x => x.id === old.id).gid = gid; if (put(list)) changed(); } return edit(old.id); }   // saved from the history before: now the online list knows it too
    const x = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now(), key: keyOf(rec), label: '', note: '', rec }; if (gid) x.gid = gid;
    if (put([x, ...all()])) { changed(); edit(x.id, true); }
  }
  const title = r => r.v === 'fourp' ? r.opp : r.white + ' vs ' + r.black;
  function onBoard() {   // the game on the analysis board, as a record
    const o = AN.own, nodes = mainline(), clk = nodes.slice(1).map(n => n.left == null ? null : n.left);
    return { id: 'a' + Date.now().toString(36), t: o && o.t || Date.now(), mode: o ? o.m : 'ana', you: AN.hero || null, white: AN.meta.white, black: AN.meta.black, result: AN.meta.result || '*', plies: nodes.length - 1,
      tc: AN.tc && AN.tc.known ? { min: AN.tc.base / 60, inc: AN.tc.inc } : { min: 0, inc: 0 }, opp: '', pgn: toPGN(), clk: clk.some(x => x != null) ? clk : undefined };
  }
  const here = () => { if (!AN || !AN.root.kids.length) return null; const list = all(); if (!list.length) return null; const n = mainline(); return find({ pgn: toPGN() }); };

  // ----- stars on the lists, and the list of saved games -----
  const SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z"/></svg>';
  function starButton(on, fn) { const b = button('', fn, 'svStar' + (on ? ' on' : '')); b.innerHTML = SVG; const t = on ? 'Saved. Change the label or note' : 'Save this game'; b.title = t; b.setAttribute('aria-label', t); b.setAttribute('aria-pressed', String(!!on)); return b; }
  const box = el('div', 'svBox'), query = el('input', 'svFind'), list = el('div', 'histList'), count = el('p', 'histEmpty');
  query.type = 'search'; query.placeholder = 'Find by name, label, note or opening'; query.setAttribute('aria-label', 'Find a saved game'); query.oninput = () => draw();
  box.append(el('h3', '', 'Saved games'), query, list); $('stLog').prepend(box);
  const plain = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function draw() {
    const mine = all(), words = plain(query.value).split(/\s+/).filter(Boolean);
    const hits = mine.filter(x => { const t = plain([title(x.rec), x.label, x.note, x.rec.opp, (x.rec.pgn || '').match(/\[Opening "([^"]*)"\]/)?.[1], x.rec.v && (VARS[x.rec.v] || ALT[x.rec.v])].join(' ')); return words.every(w => t.includes(w)); });
    query.hidden = mine.length < 4; list.replaceChildren();
    if (!hits.length) { count.textContent = mine.length ? 'Nothing matches that.' : 'Press the star on a game to keep it here, with a note if you like.'; list.append(count); return; }
    for (const x of hits) {
      const r = x.rec, row = el('div', 'histRow'), left = el('div'), acts = el('div', 'ra'), name = el('div', '', title(r)), op = (r.pgn || '').match(/\[Opening "([^"]*)"\]/);
      if (x.label) name.append(' ', el('span', 'svLabel', x.label));
      left.append(name, el('div', 'meta', [new Date(r.t).toLocaleDateString(), r.v && (VARS[r.v] || ALT[r.v]), op && op[1], r.plies && Math.ceil(r.plies / 2) + ' moves'].filter(Boolean).join(' \u00B7 ')));
      if (x.note) left.append(el('div', 'svNote', x.note));
      const res = el('div', 'res'), won = r.result === '1-0' ? 'w' : 'b'; res.textContent = r.you && r.result === '1/2-1/2' ? 'Draw' : r.you && r.result !== '*' && r.result ? (won === r.you ? 'Won' : 'Lost') : r.result === '*' ? '' : r.result || '';
      if (r.you && r.result && r.result !== '*') res.classList.add(r.result === '1/2-1/2' ? 'd' : won === r.you ? 'w' : 'l');
      if (!r.v) acts.append(button('Analyze', () => analyzeRecord(r))); else if (r.moves) acts.append(button('Replay', () => replayRecord(r)));
      acts.append(button('Label and note', () => edit(x.id)));
      if (r.pgn) acts.append(button('Copy PGN', () => copyText(x.note ? r.pgn.replace('\n\n', '\n\n{' + x.note.replace(/[{}]/g, '').replace(/\s+/g, ' ') + '}\n') : r.pgn, 'PGN copied.')));
      row.append(left, res, acts); list.append(row);
    }
  }
  const hist = renderHist; renderHist = function () {
    hist(); draw(); const g = lsGet(GAMES_KEY, []), have = new Set(all().map(x => x.key));
    [...$('histList').querySelectorAll('.histRow')].forEach((row, i) => { const r = g[i], acts = row.querySelector('.ra'); if (r && acts) acts.prepend(starButton(have.size && have.has(keyOf(r)), () => star(r))); });
  };
  const online = olDraw; olDraw = function () {
    online.apply(this, arguments);
    for (const row of $('olList').querySelectorAll('.histRow')) {
      const b = row.querySelector('[data-act="an"]'); if (!b) continue; const g = olS.games.find(x => x.gid === b.dataset.gid); if (!g) continue;
      b.parentNode.prepend(starButton(byGid(g.gid), async () => {
        const old = byGid(g.gid); if (old) return edit(old.id);
        try {
          const r = await window.__acct.api('/api/games/' + encodeURIComponent(g.gid)); if (!r.pgn) { toast('That game has no moves saved.'); return; }
          const { headers: h, tokens } = parsePGN(r.pgn);
          star({ id: 'n' + g.gid, t: g.t, mode: 'net', you: g.color, white: h.White || 'White', black: h.Black || 'Black', result: h.Result || '*', plies: tokens.length, tc: g.tc, opp: g.opp || '', pgn: r.pgn }, g.gid);
        } catch (e) { toast(e.status ? e.message : 'Could not reach the server.'); }
      }));
    }
  };

  // ----- on the analysis board and at the end of a game -----
  $('svBtn').onclick = () => { if (AN && AN.root.kids.length) star(onBoard()); };
  $('svList').onclick = () => { openHist('log'); };
  const ana = renderAna; let was = '';
  renderAna = function () { ana(); const x = here(); $('svBtn').textContent = x ? 'Saved' + (x.label ? ': ' + x.label : '') : 'Save game'; $('svBtn').classList.toggle('svOn', !!x); };
  let last = null; const keep = keepGame; keepGame = function (rec) { const r = keep.apply(this, arguments); last = { rec, seq: gameSeq }; return r; };
  const end = button('Save this game', () => { if (last && last.seq === gameSeq) star(last.rec); }, 'linkBtn'); end.id = 'goSave'; $('goClose').before(end);
  const endText = () => { const on = !!last && last.seq === gameSeq; end.hidden = !on || document.documentElement.classList.contains('botFight'); if (on) end.textContent = find(last.rec) ? 'Saved \u2605' : 'Save this game'; };
  const card = showGameOver; showGameOver = function () { card.apply(this, arguments); endText(); };
  function changed() { if (!histDlg.hidden) { renderHist(); for (const s of $('olList').querySelectorAll('.svStar')) s.classList.toggle('on', !!byGid(s.nextElementSibling?.dataset.gid)); } if (mode === 'ana' && AN) renderAna(); endText(); }
  window.blSaved = { note: () => here()?.note || '', star, all };
})();
