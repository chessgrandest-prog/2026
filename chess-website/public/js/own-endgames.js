// Your own endgames: any ending from the board editor, played against perfect defense. With seven pieces or fewer the Lichess endgame tablebase
// (TR_TB, js/endgame-review.js; only the position is sent) says who wins and plays the other side. With more, or without a connection, the engine does it.
// They are saved in trSave.ends and played by the endgame trainer (js/core/train-endgames.js), which asks blEnds where they differ.
window.blEnds = (() => {
  'use strict';
  const MAX = 60, NAME = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }, ORDER = 'qrbnp';
  const list = () => (Array.isArray(trSave.ends) ? trSave.ends : []).filter(p => p && typeof p.id === 'string' && normFen(String(p.fen)) && (p.side === 'w' || p.side === 'b')).map(p => ({ ...p, own: true, grp: 'Your own', lvl: 'Yours', hold: 25, name: String(p.name || 'My endgame').slice(0, 60), goal: p.goal === 'draw' ? 'draw' : 'mate',
    hint: p.goal === 'draw' ? 'The position is a draw with best play. Keep your king close, look for stalemate, and don\u2019t let their pawns run.' : 'The position is won. Take your time, but not fifty moves of it, and check for stalemate before every quiet move.' }));
  const find = id => list().find(p => p.id === id);
  function remove(id) { trSave.ends = trSave.ends.filter(p => p.id !== id); delete trSave.end[id]; if (trSave.cfg.endId === id) trSave.cfg.endId = 'random'; trStore(); }

  // ----- what the tablebase says -----
  const count = st => st.b.filter(Boolean).length;
  async function look(fen, ms = 4000) {   // null when it does not know, or cannot be reached
    const f = fen.split(' '); if (f[2] !== '-' || f[0].replace(/[^a-z]/gi, '').length > 7) return null;
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(TR_TB + encodeURIComponent(fen), { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }), d = r.ok ? await r.json() : null;
      return d && Array.isArray(d.moves) && d.category && d.category !== 'unknown' ? d : null;
    } catch (e) { return null; } finally { clearTimeout(to); }
  }
  const verdict = c => c === 'win' ? 1 : c === 'loss' ? -1 : /^(draw|cursed-win|blessed-loss)$/.test(c) ? 0 : /win$/.test(c) ? 1 : -1;   // for the player to move. A win that needs more than fifty quiet moves is a draw
  async function judge(st) {   // { who: 'w', 'b' or '' for a draw, sure, mate: moves until mate }
    const fen = toFen(st), d = await look(fen);
    if (d) { const v = verdict(d.category); return { who: !v ? '' : (v > 0) === (st.turn === 'w') ? 'w' : 'b', sure: true, mate: v && d.dtm ? Math.ceil(Math.abs(d.dtm) / 2) : 0 }; }
    let score = 0; await trBest(fen, 1300, v => { score = v; });
    return { who: Math.abs(score) < 150 ? '' : (score > 0) === (st.turn === 'w') ? 'w' : 'b', sure: false, mate: 0 };
  }
  // The computer's move in one of your endgames, in UCI form. score: how it likes its position, as the trainer wants it
  async function reply(fen, ms, onScore) {
    const d = await look(fen);
    if (!d) return trBest(fen, 900, onScore);
    const v = verdict(d.category), good = d.moves.filter(m => -verdict(m.category) === v).map(m => m.uci); onScore(v * 9000);
    if (v || good.length < 2) return good[0] || d.moves[0].uci;   // winning: the shortest way. Losing: the longest
    const u = await trBest(fen, 450); return good.includes(u) ? u : good[0];   // every one of these holds, so take the one that asks most of you
  }

  // ----- making one -----
  function title(st) {   // "Queen and pawn against rook"
    const part = c => { const l = ORDER.split('').map(t => [t, st.b.filter(p => p === (c === 'w' ? t.toUpperCase() : t)).length]).filter(x => x[1]).map(([t, n]) => n > 1 ? n + ' ' + NAME[t] + 's' : NAME[t]); return l.length ? l.join(l.length > 2 ? ', ' : ' and ') : 'bare king'; };
    const t = part('w') + ' against ' + part('b'); return (t[0].toUpperCase() + t.slice(1)).slice(0, 60);
  }
  let dlg = null, asked = 0;
  function ask() {   // from the board editor
    if (ED.err) return edMsgSet(ED.err, true);
    const st = { ...cur, b: cur.b.slice(), c: 0, ep: -1, half: 0, full: 1 }, { el, button, segment, board } = window.blPuzzlePage, my = ++asked;   // no castling in an ending
    const std = VAR; VAR = 'std'; const legal = genLegal(st), dead = insufficient(st.b); VAR = std;
    if (!legal.length) return edMsgSet('That position is already over.', true);
    if (dead) return edMsgSet('Nobody can win or lose that one. Add a piece or a pawn.', true);
    dlg = dlg || window.blTools.dialog('oeDlg', 'Practice this endgame');
    let v = null, side = st.turn, picked = false;
    const name = el('input', 'pgFind'); name.maxLength = 60; name.placeholder = title(st);
    function draw() {
      const pic = board(st.b, side === 'b'), say = el('p', 'rtSay'), go = button('primary', 'Save and play', start), lost = v && v.who && v.who !== side, w = side === 'w' ? 'White' : 'Black';
      say.textContent = !v ? 'Asking the endgame oracle\u2026' : (lost ? (v.sure ? 'This one is lost for ' + w + ', even with perfect play. Take the other side.' : 'The engine thinks ' + w + ' is lost here. Take the other side.') :
        (v.who ? 'Your job: win it.' + (v.mate ? ' Perfect play mates in ' + v.mate + '.' : '') : 'Your job: hold the draw for 25 moves.') + (v.sure ? '' : count(st) > 7 ? ' More than seven pieces, so this is the engine\u2019s opinion and not proof.' : ' The tablebase can\u2019t be reached, so this is the engine\u2019s opinion and not proof.'));
      say.setAttribute('role', 'status'); go.disabled = !v || !!lost;
      const label = el('label', 'rtField', 'Name'); label.append(name); const acts = el('div', 'dlgBtns'); acts.append(go);
      const text = el('div', 'oeText'), box = el('div', 'oeBox'); text.append(el('p', 'pgCount', (st.turn === 'w' ? 'White' : 'Black') + ' moves first.'), segment('You play', [['w', 'White'], ['b', 'Black']], side, x => { side = x; picked = true; draw(); }), say, label, acts); box.append(pic, text);
      const at = document.activeElement; dlg.body.replaceChildren(box); if (at === name) name.focus();
    }
    function start() {
      const p = { id: 'own-' + Date.now().toString(36), name: name.value.trim() || title(st), fen: toFen(st), side, goal: v.who ? 'mate' : 'draw', sure: v.sure }, same = list().find(x => x.fen === p.fen && x.side === p.side);
      if (!same) { if (list().length >= MAX) return toast('Sixty endgames of your own is the limit. Delete one on the Endgames page first.', { ms: 4500 }); trSave.ends = [...list().map(({ id, name, fen, side, goal, sure }) => ({ id, name, fen, side, goal, sure })), p]; trStore(); }
      dlg.shut(); window.blPuzzlePage.playEndgame((same || p).id);
    }
    draw(); dlg.open(); name.focus({ preventScroll: true });
    judge(st).then(x => { if (my !== asked) return; v = x; if (!picked && x.who) side = x.who; draw(); });
  }
  document.getElementById('edEnd').onclick = ask;
  // From the Endgames page to the editor, with something on the board to begin with
  function make() { window.blPuzzlePage.enter('editor', 'edit', () => toast('Set up the position, then press \u201CPractice as endgame\u201D.', { ms: 6000 })); }
  function after(p) { const l = list(), k = l.findIndex(x => x.id === p.id); return l.length > 1 ? l[(k + 1) % l.length] : null; }
  return { list, find, remove, reply, judge, look, make, after, title };
})();
