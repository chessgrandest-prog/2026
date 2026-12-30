// Tools on the analysis board: play on from any position against a bot, and copy or save the game with everything the review found.
(() => {
  'use strict';
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const button = (text, fn, cls) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };

  // ----- a small window -----
  function dialog(id, title) {
    const root = el('div', 'modal rtDlg'), box = el('div', 'box set'), head = el('div', 'setHead'), body = el('div'), shut = () => { if (root.hidden) return; root.hidden = true; if (root.back && root.back.isConnected) root.back.focus(); };
    root.id = id; root.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', title);
    head.append(el('h2', '', title), button('Close', () => shut())); box.append(head, body); root.append(box); document.body.append(root);
    root.addEventListener('click', e => { if (e.target === root) shut(); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && !root.hidden && cfmDlg.hidden) { e.preventDefault(); e.stopImmediatePropagation(); shut(); } }, true);
    return { root, body, title: head.firstChild, shut, open() { root.back = document.activeElement; root.hidden = false; } };
  }

  // ----- play from here -----
  const pf = dialog('pfDlg', 'Play from here');
  let held = null;   // the review you left for it: {an, node, flipped, fen}
  function ask() {
    if (!AN || AN.reviewing || AN.node.term || window.blLock.on()) return;
    const P = window.blPlay, now = P.now(), pick = { side: AN.node.st.turn, kind: now.kind, power: now.power };
    if (AN.hero) pick.side = AN.hero;
    const field = (label, control) => { const l = el('label', 'rtField', label); l.append(control); return l; };
    const draw = () => {
      const sides = el('div', 'pgSeg'); sides.setAttribute('role', 'group'); sides.setAttribute('aria-label', 'You play');
      for (const c of ['w', 'b']) { const b = button(colorName(c), () => { pick.side = c; draw(); pf.body.querySelector('.pgSeg [aria-pressed="true"]').focus(); }); b.setAttribute('aria-pressed', String(pick.side === c)); sides.append(b); }
      const copy = (from, value, set) => { const s = el('select'); for (const o of from.options) s.add(new Option(o.text, o.value)); s.value = value; if (s.selectedIndex < 0) s.selectedIndex = 0; set(s.value); s.onchange = () => set(s.value, true); return s; };
      const rows = [el('p', 'rtSay', (AN.node.st.turn === 'w' ? 'White' : 'Black') + ' is to move. No clock, no rating.'), sides];
      rows.push(field('Against', copy($('cpuKind'), pick.kind, (v, again) => { pick.kind = v; if (again) { pick.power = $(P.lists[v])?.value; draw(); } })));
      const list = $(P.lists[pick.kind]); if (list) rows.push(field(pick.kind === 'bot' ? 'Who' : 'Strength', copy(list, pick.power, v => { pick.power = v; })));
      const go = el('div', 'dlgBtns'); go.append(button('Start', () => start(pick), 'primary')); rows.push(go);
      pf.body.replaceChildren(...rows);
    };
    draw(); pf.open(); pf.body.querySelector('.primary').focus();
  }
  function start(pick) {
    const fen = normFen(toFen(AN.node.st)); if (!fen) return;
    const keep = { an: AN, node: AN.node, flipped, fen };
    pf.shut();
    window.blPlay.start({ ...window.blPlay.now(), who: 'cpu', tc: '0|0', side: pick.side, kind: pick.kind, power: pick.power }, null, { from: fen, once: true, held: held = keep });
  }
  const playing = () => !!held && mode === 'cpu' && !!customStart && customStart === held.fen;   // also after a rematch from the same position
  function back() {
    const h = held; if (!h) return;
    guard(() => {
      goDlg.hidden = true;
      Eng.stop(); lsDel(SAVE_GAME); window.blHomeStrip.draw();
      mode = 'ana'; modeSel.value = 'ana'; document.body.className = 'mode-ana'; ck = null; result = null; goDone = false; newBtn.textContent = 'New game';
      gen++; busy = false; premoves = []; clearMarks(); gameSeq++;
      AN = h.an; AN.reviewing = false; AN.rv = null; AN.judging = false; AN.retry = null; flipped = h.flipped; held = null;
      anaGo(h.node); syncModeUI(); window.blGo('analysis');
    }, null, 'The game in progress will be lost. Your review is still there.');
  }
  $('pfBtn').onclick = ask;
  const backs = [button('Back to the review', back, 'playBtn rtBack'), button('Back to the review', back, 'rtBack')];
  for (const b of backs) b.hidden = true;
  $('anaBtn').after(backs[0]); goDlg.querySelector('.goBtns').append(backs[1]);
  const drawn = update; update = function () { const r = drawn.apply(this, arguments); const on = playing(); for (const b of backs) b.hidden = !on; if (mode === 'ana' && AN && !verdict.hidden && small.matches) $('drawerStatus').textContent = blReview.sentence(AN.node); return r; };
  const tools = renderAna; renderAna = function () {
    tools(); const watching = !!window.__acct?.watching();
    $('pfBtn').disabled = AN.reviewing || !!AN.node.term; $('pfBtn').hidden = watching || !!window.blTogether?.on();
    $('svBtn').disabled = !AN.root.kids.length; under();
  };
  // small screens have the words in a closed panel, so what the review says also goes under the board
  const small = matchMedia('(max-width:960px)'), verdict = el('div'); verdict.id = 'anaSays'; verdict.hidden = true; $('lbBar').parentNode.append(verdict);
  function under() {
    const n = AN.node, on = small.matches && !(AN.retry && AN.retry.active) && !AN.note && !n.term && !!blReview.sentence(n); verdict.hidden = !on; if (!on) return;
    const at = document.querySelector('.stage'); if (verdict.parentNode !== at || at.lastElementChild !== verdict) at.append(verdict);
    verdict.className = n.cls || ''; verdict.replaceChildren(...anaVerdict(n));
  }
  small.addEventListener('change', () => { if (mode === 'ana' && AN) under(); });

  // ----- the game with everything the review found, as a PGN any chess program can read -----
  const SIGN = { brilliant: 3, great: 1, tricky: 5, inaccuracy: 6, mistake: 2, miss: 2, blunder: 4 };
  const clean = t => String(t).replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
  function words(n) {   // what goes in the braces after a move, as pieces that may not be split over two lines
    const out = [];
    if (AN.review && n.kind) {
      if (n.ev && !n.ev.label) out.push('[%eval ' + (n.ev.mate != null ? '#' + n.ev.mate : (n.ev.cp / 100).toFixed(2)) + ']');
    }
    if (n.left != null) out.push(clkTag(n.left).slice(1, -1));
    if (AN.review && n.kind && blReview.MARKED.includes(n.kind)) {
      const why = blExplain(n, true), best = n.drop >= 5 && n.parent.best && !(why && why.best) ? 'Best was ' + uciToSan(n.parent.st, n.parent.best) + '.' : '';
      out.push(...clean([blReview.KINDS[n.kind][0] + '.', why && why.text, best].filter(Boolean).join(' ')).split(' '));
    }
    return out;
  }
  function pgn() {
    if (!AN.review && !note() && !side()) return toPGN();
    const plain = toPGN(), head = plain.slice(0, plain.indexOf('\n\n') + 2), res = (head.match(/\[Result "([^"]*)"\]/) || [])[1] || '*', toks = [];
    const comment = list => { if (!list.length) return false; list = list.slice(); list[0] = '{' + list[0]; list[list.length - 1] += '}'; toks.push(...list); return true; };
    const say = (n, num) => { const w = n.parent.st.turn === 'w'; if (w || num) toks.push(n.parent.st.full + (w ? '.' : '...')); toks.push(n.san); };
    function walk(from, num) {   // from: a position whose first line is written, with the other tries in brackets
      for (let p = from; p.kids.length; p = p.kids[0]) {
        const n = p.kids[0]; say(n, num); num = false;
        if (AN.review && SIGN[n.kind]) toks.push('$' + SIGN[n.kind]);
        num = comment(words(n));
        for (const k of p.kids.slice(1)) { branch(k); num = true; }
        const better = AN.review && n.drop >= 5 && p.pv && p.pv.length && !p.kids.some(k => k.uci === p.pv[0]) ? p.pv.slice(0, 6) : [];
        if (better.length) { line(p, better); num = true; }
      }
    }
    const wrap = at => { toks[at] = '(' + toks[at]; toks[toks.length - 1] += ')'; };
    function branch(n) { const at = toks.length; say(n, true); walk(n, comment(words(n))); wrap(at); }
    function line(p, ucis) { const at = toks.length; let st = p.st; pvText(p.st, pvToSan(p.st, ucis)).forEach(t => toks.push(...t.split(' '))); wrap(at); }
    const n0 = note(); comment(n0 ? clean(n0).split(' ') : []);
    walk(AN.root, true); toks.push(res);
    let out = head, row = '';
    for (const t of toks) { if ((row + ' ' + t).trim().length > 80) { out += row + '\n'; row = t; } else row = (row + ' ' + t).trim(); }
    return out + row + '\n';
  }
  const note = () => window.blSaved?.note(AN) || '', side = () => [...AN.byId.values()].some(n => n.kids.length > 1);
  const full = $('impFull');
  window.blPgn = () => full.checked ? pgn() : toPGN();
  full.onchange = () => { if (AN && AN.root.kids.length) pgnText.value = window.blPgn(); impMsg.textContent = ''; };
  const open = openImport; openImport = function () { open(); $('impFullRow').hidden = !AN || !AN.review && !note() && !side(); };
  $('impBtn').onclick = () => openImport();
  $('impFile').onclick = () => {
    if (!AN || !AN.root.kids.length) { impMsg.textContent = 'There are no moves to save yet.'; return; }
    const name = (AN.meta.white + ' vs ' + AN.meta.black).replace(/[^\w \-]+/g, '').trim() || 'game', a = el('a'), u = URL.createObjectURL(new Blob([window.blPgn()], { type: 'application/x-chess-pgn' }));
    a.href = u; a.download = name + '.pgn'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
    impMsg.textContent = 'Saved as ' + a.download + '.';
  };
  window.blTools = { dialog, el, button };
})();
