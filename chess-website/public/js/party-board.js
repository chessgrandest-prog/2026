// The board of Bughouse and Puzzle Royale. Like the other small boards it is on its own: the game on the big board stays as it is.
//   const B = blPartyBoard({ move(uci), label })
//   B.show({ s, last, n, me, flip, live })   s: position (js/bug-rules.js). last: the move that led to it, n: its number. me: the color that may move, or ''. live: moves are possible now
//   B.pocket(color)                          the row with the pieces that color can put on the board. Only your own can be picked up
//   B.no(square)                             a wrong move: a red flash
// Moves can be dragged, or pressed square by square, or made with the arrow keys and Enter. While the other side thinks, one move can be planned ahead.
(() => {
  'use strict';
  const R = window.blBug, NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }, calm = matchMedia('(prefers-reduced-motion: reduce)');
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };
  const own = p => p < 'a' ? 'w' : 'b';

  window.blPartyBoard = ({ move, label = 'Board' }) => {
    const box = el('div', 'pgBoard paBoard'), marks = el('div', 'paMarks'), men = el('div', 'paMen'), pockets = { w: el('div', 'paPocket'), b: el('div', 'paPocket') };
    box.append(marks, men); box.tabIndex = 0; box.setAttribute('role', 'application');
    let V = null, sel = null, plan = null, drag = null, cursor = -1, choice = null, seenN = -1, dropped = false, wrong = null;   // sel and plan: { from } or { drop }, plan also has to and promo
    const seat = i => V && V.flip ? 63 - i : i, put = (x, i) => { x.style.left = (seat(i) & 7) * 12.5 + '%'; x.style.top = (seat(i) >> 3) * 12.5 + '%'; return x; };
    const mine = () => V && V.live && V.me, turn = () => mine() && V.s.turn === V.me;
    const list = () => !mine() ? [] : turn() ? R.legal(V.s) : S.premove ? R.moves({ ...V.s, turn: V.me }) : [];
    const same = (m, x) => x.drop ? m.drop === x.drop : !m.drop && m.from === x.from;

    function draw() {
      if (!V) return;
      const out = [], mark = (i, cls) => out.push(put(el('i', cls), i));
      for (const q of (V.last || '').match(/[a-h][1-8]/g) || []) mark(R.at(q), 'last');
      if (plan) { if (!plan.drop) mark(plan.from, 'pre'); mark(plan.to, 'pre'); }
      const k = R.check(V.s) ? R.king(V.s.b, V.s.turn) : -1; if (k >= 0) mark(k, 'chk');
      if (sel) { if (!sel.drop) mark(sel.from, 'sel'); if (S.hints !== false) for (const to of new Set(list().filter(m => same(m, sel)).map(m => m.to))) mark(to, V.s.b[to] ? 'hit' : 'dot'); }
      if (wrong != null) mark(wrong, 'no'); if (cursor >= 0) mark(cursor, 'cursor');
      marks.replaceChildren(...out);
      men.replaceChildren(...V.s.b.flatMap((p, i) => { if (!p) return []; const s = put(el('span'), i); s.dataset.i = i; s.append(pieceEl(p)); if (drag && drag.on && drag.x.from === i) s.style.opacity = .3; return [s]; }));
      box.classList.toggle('can', !!mine()); box.setAttribute('aria-label', label + '. ' + (V.s.turn === 'w' ? 'White' : 'Black') + ' to move' + (cursor >= 0 ? '. ' + R.name(cursor) + (V.s.b[cursor] ? ', ' + (own(V.s.b[cursor]) === 'w' ? 'white ' : 'black ') + NAMES[V.s.b[cursor].toLowerCase()] : ', empty') : ''));
      for (const c of ['w', 'b']) bag(c);
    }
    function bag(c) {
      const me = mine() && V.me === c, sign = [V.s.pk[c], me, sel && sel.drop, plan && plan.drop, piecesNow(), S.pieceTint, S.pieceGrad].join('|'), d = pockets[c]; if (d.dataset.s === sign) return; d.dataset.s = sign;
      const f = d.contains(document.activeElement) ? document.activeElement.dataset.t : '';
      d.replaceChildren(...[...R.PIECES].flatMap(t => {
        const n = [...V.s.pk[c]].filter(x => x === t).length; if (!n) return [];
        const b = el(me ? 'button' : 'span', 'paHand'); if (me) { b.type = 'button'; b.setAttribute('aria-pressed', !!sel && sel.drop === t); b.onpointerdown = e => { if (e.button) return; e.preventDefault(); b.focus({ preventScroll: true }); lift({ drop: t }, e, sel && sel.drop === t); }; b.onclick = e => { if (!e.detail) { sel = sel && sel.drop === t ? null : { drop: t }; draw(); } }; }
        b.dataset.t = t; b.setAttribute('aria-label', n + ' ' + NAMES[t] + (n > 1 ? 's' : '') + ' to drop'); if (!me) b.setAttribute('role', 'img');
        b.append(pieceEl(c === 'w' ? t.toUpperCase() : t)); if (n > 1) b.append(el('b', '', String(n))); return [b];
      }));
      if (f) d.querySelector('[data-t="' + f + '"]')?.focus({ preventScroll: true });
    }

    // ----- picking a move -----
    const spot = e => { const r = box.getBoundingClientRect(), c = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8); return c < 0 || y < 0 || c > 7 || y > 7 ? -1 : seat(y * 8 + c); };
    const can = i => mine() && V.s.b[i] && own(V.s.b[i]) === V.me && (turn() || S.premove);
    function go(x, to, fromDrag) {   // true when it is a move
      const l = list().filter(m => same(m, x) && m.to === to); if (!l.length) return false;
      sel = null; const send = m => { if (turn()) { plan = null; dropped = !!fromDrag; move(R.uci(m)); } else { plan = { ...m }; draw(); } };
      if (l.length > 1 && !S.autoQueen && turn()) ask(l, send); else send(l.find(m => m.promo === 'q') || l[0]);
      return true;
    }
    function ask(l, send) {
      choice?.remove(); choice = el('div', 'paChoose'); choice.setAttribute('role', 'group'); choice.setAttribute('aria-label', 'Promote to');
      for (const m of l) { const b = el('button'); b.type = 'button'; b.setAttribute('aria-label', NAMES[m.promo]); b.append(pieceEl(V.me === 'w' ? m.promo.toUpperCase() : m.promo)); b.onclick = () => { shut(); send(m); }; choice.append(b); }
      box.append(choice); choice.firstChild.focus({ preventScroll: true });
    }
    const shut = () => { choice?.remove(); choice = null; };
    function press(i) {
      if (plan) { plan = null; if (!can(i)) return draw(); }
      if (sel && go(sel, i)) return draw();
      sel = can(i) && !(sel && sel.from === i) ? { from: i } : null; draw();
    }
    function lift(x, e, was) {
      shut(); plan = null; sel = x; const g = el('div', 'paGhost'), w = box.getBoundingClientRect().width / 8, p = x.drop ? (V.me === 'w' ? x.drop.toUpperCase() : x.drop) : V.s.b[x.from];
      drag = { x, id: e.pointerId, X: e.clientX, Y: e.clientY, on: false, was, g, w, touch: e.pointerType === 'touch' }; g.style.width = g.style.height = w + 'px'; g.append(pieceEl(p)); draw();
    }
    box.addEventListener('pointerdown', e => {
      if (e.button || !e.isPrimary || e.target.closest('.paChoose')) return; const i = spot(e); if (i < 0) return; cursor = -1; if (choice) { shut(); return draw(); }
      if (!mine()) return; e.preventDefault(); box.focus({ preventScroll: true });
      if (sel && !(can(i) && sel.from !== i && !list().some(m => same(m, sel) && m.to === i)) && sel.from !== i) return press(i);
      if (can(i)) lift({ from: i }, e, !!sel && sel.from === i); else press(i);
    });
    addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return; if (!drag.on && Math.hypot(e.clientX - drag.X, e.clientY - drag.Y) < 5) return;
      if (!drag.on) { drag.on = true; document.body.append(drag.g); draw(); }
      drag.g.style.transform = 'translate(' + (e.clientX - drag.w / 2) + 'px,' + (e.clientY - drag.w * (drag.touch ? .9 : .5)) + 'px)';
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; d.g.remove();
      if (d.on) { const i = e.type === 'pointerup' ? spot(e) : -1; if (i >= 0 && i !== d.x.from && !go(d.x, i, true) || i < 0) sel = null; } else if (d.was) sel = null;
      draw();
    };
    addEventListener('pointerup', end); addEventListener('pointercancel', end);
    box.addEventListener('keydown', e => {
      if (e.target !== box) { if (e.key === 'Escape' && choice) { shut(); box.focus(); draw(); e.stopPropagation(); } return; }
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key];
      if (step) { const v = cursor < 0 ? 35 : seat(cursor), n = v + step; if (n >= 0 && n < 64 && (Math.abs(step) === 8 || n >> 3 === v >> 3)) cursor = seat(n); draw(); }
      else if ((e.key === 'Enter' || e.key === ' ') && cursor >= 0) press(cursor); else if (e.key === 'Escape' && (sel || plan)) { sel = plan = null; draw(); } else return;
      e.preventDefault(); e.stopPropagation();
    });

    return {
      el: box, pocket: c => pockets[c],
      show(v) {
        const fresh = !!V && v.n === seenN + 1, was = V; V = v; seenN = v.n; if (was && (was.me !== v.me || was.flip !== v.flip) || v.n < 1) { sel = plan = null; }
        if (!v.live) { sel = plan = null; shut(); if (drag) { drag.g.remove(); drag = null; } }
        if (sel && !sel.drop && !can(sel.from) || sel && sel.drop && !V.s.pk[V.me].includes(sel.drop)) { sel = null; if (drag) { drag.g.remove(); drag = null; } }
        if (fresh) wrong = null; draw();
        if (fresh && !dropped && v.last && v.last[1] !== '@' && S.anim !== 'off' && !S.calm && !calm.matches) {
          const a = seat(R.at(v.last)), b = seat(R.at(v.last.slice(2))), p = men.querySelector('[data-i="' + R.at(v.last.slice(2)) + '"]'); p?.animate([{ transform: 'translate(' + 100 * ((a & 7) - (b & 7)) + '%,' + 100 * ((a >> 3) - (b >> 3)) + '%)' }, { transform: 'none' }], { duration: 130, easing: 'ease-out' });
        }
        if (fresh) dropped = false;
        if (plan && turn()) { const p = plan, m = R.legal(V.s).find(m => same(m, p) && m.to === p.to && (m.promo || '') === (p.promo || '')); plan = null; if (m) move(R.uci(m)); else draw(); }
      },
      no(i) { wrong = i; sel = null; draw(); wrong = null; }, redraw: draw
    };
  };
})();
