// A small board to try things on, used by the lessons, "What now?" and the line editor. It knows nothing about the game on the big board.
//   const B = blTry({ flip, pick(move, B), tap(square, B), label });
//   B.set(state, { side, free, only })   a position. only: the one square whose piece may move. side: whose pieces may move ('w', 'b', 'both', or '' for nobody). free: boards without kings, where any piece move is fine
//   B.play(move, fast)             makes a move and gives a promise for when the piece has landed. B.st is the position after it
//   B.marks([[square, 'ok' | 'bad' | 'star' | 'hint']])   B.arrows([{ from, to, bad }])
(() => {
  'use strict';
  const NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  // Every page lies over a game that may be a variant. The rules here are always those of normal chess.
  const std = f => { const was = VAR; VAR = 'std'; try { return f(); } finally { VAR = was; } };
  const rules = {
    std,
    legal: st => std(() => genLegal0(st)), make: (st, m) => std(() => makeMove0(st, m)), san: (st, m) => std(() => toSAN0(st, m, genLegal0(st))),
    find: (st, san) => std(() => sanMove(st, trOpnClean(san), genLegal0(st))), check: st => std(() => inCheck0(st)),
    line(text, st = initial()) { const out = []; for (const s of text.split(' ').filter(Boolean)) { const m = rules.find(st, s); if (!m) break; const next = rules.make(st, m); out.push({ m, san: s, was: st, st: next }); st = next; } return out; }   // moves written out -> what each one does
  };

  window.blRules = rules;
  window.blTry = ({ flip = false, pick, tap, label = 'Board' } = {}) => {
    const box = document.createElement('div'), sq = [], svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    box.className = 'lbBoard' + (pick || tap ? '' : ' still'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', label + '. Arrow keys move between the squares, Enter picks up and puts down a piece.');
    svg.setAttribute('viewBox', '0 0 8 8'); svg.setAttribute('class', 'lbArrows'); svg.setAttribute('aria-hidden', 'true');
    const seat = i => flip ? 63 - i : i;   // square <-> place on the screen
    let side = '', free = false, only = null, moves = [], sel = -1, marks = new Map(), focus = 0, drag = null, landing = 0;
    const B = { el: box, st: null };

    for (let k = 0; k < 64; k++) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'lbSq ' + ((k + (k >> 3)) % 2 ? 'dk' : 'lt'); b.tabIndex = -1; b.dataset.k = k; box.append(b); sq.push(b);
    }
    box.append(svg);

    function draw() {
      const to = new Map(); if (sel >= 0) for (const m of moves) if (m.from === sel) to.set(m.to, m);
      for (let i = 0; i < 64; i++) {
        const b = sq[seat(i)], p = B.st ? B.st.b[i] : '', mark = marks.get(i), k = seat(i);
        b.className = 'lbSq ' + ((k + (k >> 3)) % 2 ? 'dk' : 'lt') + (i === sel ? ' sel' : '') + (to.has(i) ? p || to.get(i).ep ? ' take' : ' dot' : '') + (mark ? ' ' + mark : '');
        if (b.dataset.p !== p) { b.dataset.p = p; b.replaceChildren(); if (p) b.append(pieceEl(p)); }
        b.dataset.file = k >> 3 === 7 ? FILES[i & 7] : ''; b.dataset.rank = (k & 7) === 0 ? 8 - (i >> 3) : '';
        b.setAttribute('aria-label', sqName(i) + (p ? ', ' + (colorOf(p) === 'w' ? 'white ' : 'black ') + NAMES[p.toLowerCase()] : '') + (to.has(i) ? ', possible move' : '') + (mark === 'star' ? ', star' : ''));
        b.tabIndex = k === focus ? 0 : -1;
      }
    }
    const can = i => side && B.st.b[i] && (only == null || i === only) && (side === 'both' ? colorOf(B.st.b[i]) === B.st.turn : colorOf(B.st.b[i]) === side && B.st.turn === side);
    function choose(i, dragged) {   // a square was pressed, or a piece was dropped on it
      if (tap && !side) return tap(i, B);
      if (sel >= 0 && i !== sel) {
        const list = moves.filter(m => m.from === sel && m.to === i), m = list.find(x => !x.promo || x.promo === 'q');
        if (m) { sel = -1; draw(); return pick && pick(m, B, dragged); }
      }
      sel = !dragged && can(i) && i !== sel ? i : dragged ? sel : -1; draw();
    }
    const at = e => { const r = box.getBoundingClientRect(), x = Math.floor(8 * (e.clientX - r.left) / r.width), y = Math.floor(8 * (e.clientY - r.top) / r.height); return x < 0 || x > 7 || y < 0 || y > 7 ? -1 : seat(y * 8 + x); };

    box.addEventListener('pointerdown', e => {
      if (e.button || !e.isPrimary) return;
      const i = at(e); if (i < 0) return;
      focus = seat(i);
      if (!side || !can(i)) return;
      e.preventDefault(); sq[seat(i)].focus({ preventScroll: true });
      drag = { i, x: e.clientX, y: e.clientY, was: sel === i, moved: false, piece: sq[seat(i)].firstChild };
      try { box.setPointerCapture(e.pointerId); } catch (x) {}
      sel = i; draw();
    });
    box.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y, w = box.getBoundingClientRect().width / 8;
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      drag.moved = true; drag.piece.style.transform = 'translate(' + 100 * dx / w + '%,' + 100 * dy / w + '%)'; drag.piece.parentNode.classList.add('up');   // in per cent, so it is right at any page size
    });
    const drop = (e, off) => {
      if (!drag) return;
      const d = drag; drag = null; d.piece.style.transform = ''; d.piece.parentNode?.classList.remove('up');
      if (off) return;
      if (d.moved) { const i = at(e); if (i >= 0 && i !== d.i) choose(i, true); }
      else if (d.was) { sel = -1; draw(); }
    };
    box.addEventListener('pointerup', e => drop(e)); box.addEventListener('pointercancel', e => drop(e, true));
    box.addEventListener('click', e => {   // a press on anything but your own piece, and Enter on every square
      const b = e.target.closest('.lbSq'); if (!b || !B.st) return;
      const i = seat(+b.dataset.k); if (e.detail && can(i)) return;   // pointerdown did it
      focus = +b.dataset.k; choose(i);
    });
    box.addEventListener('keydown', e => {
      const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key]; if (!d) { if (e.key === 'Escape' && sel >= 0) { sel = -1; draw(); e.stopPropagation(); } return; }
      e.preventDefault(); e.stopPropagation();
      const n = focus + d; if (n < 0 || n > 63 || Math.abs(d) === 1 && n >> 3 !== focus >> 3) return;
      sq[focus].tabIndex = -1; focus = n; sq[n].tabIndex = 0; sq[n].focus();
    });

    Object.assign(B, {
      set(st, o = {}) { landing++; B.st = st; side = o.side ?? ''; free = !!o.free; only = o.only ?? null; sel = -1; if (!o.keep) { marks = new Map(); B.arrows([]); } moves = (side ? free ? std(() => genPseudo(st)) : rules.legal(st) : []).filter(m => o.only == null || m.from === o.only); draw(); box.classList.toggle('tap', !side && !!tap); return B; },
      flip(v) { if (v !== flip) { flip = v; draw(); } return B; },
      lock() { side = ''; sel = -1; moves = []; draw(); return B; },
      marks(list) { marks = new Map(list); draw(); return B; },
      arrows(list) {
        svg.replaceChildren(...list.map(a => {
          const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'), k = seat(a.from), t = seat(a.to), x = (k & 7) + .5, y = (k >> 3) + .5, X = (t & 7) + .5, Y = (t >> 3) + .5, l = Math.hypot(X - x, Y - y), u = (X - x) / l, v = (Y - y) / l, w = .08, h = .24;
          const P = (d, s) => (x + u * d - v * s).toFixed(3) + ' ' + (y + v * d + u * s).toFixed(3), e = l - .12;
          p.setAttribute('d', 'M' + [P(.3, w), P(e - .38, w), P(e - .38, h), P(e, 0), P(e - .38, -h), P(e - .38, -w), P(.3, -w)].join('L') + 'Z'); p.setAttribute('class', a.bad ? 'bad' : ''); return p;
        })); return B;
      },
      play(m, fast) {
        const st = rules.make(B.st, m); B.set(st); marks = new Map([[m.from, 'was'], [m.to, 'was']]); draw();
        const my = landing, piece = sq[seat(m.to)].firstChild; if (!piece || !piece.animate || calm.matches || S.anim === 'off' || S.calm) return Promise.resolve(my === landing);
        const a = seat(m.from), b = seat(m.to);
        sq[b].classList.add('up');
        return piece.animate([{ transform: 'translate(' + 100 * ((a & 7) - (b & 7)) + '%,' + 100 * ((a >> 3) - (b >> 3)) + '%)' }, { transform: 'none' }], { duration: fast ? 110 : 260, easing: 'ease-out' }).finished.catch(() => {}).then(() => { sq[b].classList.remove('up'); return my === landing; });
      }
    });
    return B;
  };
})();
