// Says why a move was bad, in one sentence: "It leaves your knight on f3 undefended: Bxf3 wins it."
//
// The rule: say nothing sooner than something wrong. Every sentence is built from the engine's own line after the move (node.pv) and then
// checked on the board: the pieces are really there, the reply is legal, and once the dust has settled the material is really gone.
// The line with the best move must keep that material, otherwise the move is not to blame. Anything else stays unexplained.
//   blExplain(node)  {text, line, best} or null. line: the moves that show it, starting after the move. best: the sentence names the best move
const blExplain = (() => {
  'use strict';
  const NAME = { P:'pawn', N:'knight', B:'bishop', R:'rook', Q:'queen', K:'king' }, VAL = { P:1, N:3, B:3, R:5, Q:9, K:0 }, SIDE = { w:'White', b:'Black' };
  const LOOK = 8;   // how many half-moves of the line a sentence may lean on
  const type = p => p.toUpperCase(), worth = p => p ? VAL[type(p)] : 0, foeOf = c => c === 'w' ? 'b' : 'w';
  const count = (b, c) => b.reduce((n, p) => n + (p ? (colorOf(p) === c ? 1 : -1) * worth(p) : 0), 0);
  const find = (st, u) => genLegal(st).find(m => uci(m) === u), san = (st, m) => toSAN(st, m, genLegal(st));

  function wins(st, sq) {   // what the side to move wins by trading on a square, cheapest piece first
    const on = worth(st.b[sq]); if (!on) return 0;
    const m = genLegal(st).filter(x => x.to === sq && !x.castle).sort((a, b) => (worth(a.piece) || 99) - (worth(b.piece) || 99))[0];
    return m ? Math.max(0, on - wins(makeMove(st, m), sq)) : 0;
  }
  const calm = st => !inCheck(st) && genLegal(st).every(m => !m.promo && (!m.cap || !wins(st, m.to)));   // nothing is hanging
  // does the piece on `from` attack `to`?
  function hits(b, from, to) {
    const p = b[from]; if (!p || from === to) return false;
    const dr = (to >> 3) - (from >> 3), dc = (to & 7) - (from & 7), r = Math.abs(dr), c = Math.abs(dc), t = type(p);
    if (t === 'N') return r * c === 2;
    if (t === 'K') return Math.max(r, c) === 1;
    if (t === 'P') return c === 1 && dr === (colorOf(p) === 'w' ? -1 : 1);
    if (!(r === c && t !== 'R' || (!r || !c) && t !== 'B')) return false;
    const step = Math.sign(dr) * 8 + Math.sign(dc);
    for (let i = from + step; i !== to; i += step) if (b[i]) return false;
    return true;
  }
  const guards = (b, sq, c) => b.map((p, i) => i).filter(i => b[i] && colorOf(b[i]) === c && hits(b, i, sq));
  const between = (a, x, z) => {   // x lies on the straight line from a to z
    const s = (p, q) => [Math.sign((q >> 3) - (p >> 3)), Math.sign((q & 7) - (p & 7))], [r1, c1] = s(a, x), [r2, c2] = s(x, z), d = (p, q) => Math.max(Math.abs((p >> 3) - (q >> 3)), Math.abs((p & 7) - (q & 7)));
    return r1 === r2 && c1 === c2 && d(a, x) + d(x, z) === d(a, z);
  };

  // plays a line, and finds what side c has lost by the end of it: pieces gone, pieces won, and the point where it was settled
  function follow(st, line, c, first) {
    const s = [st], m = [];
    for (const u of line) { const x = find(s[s.length - 1], u); if (!x) break; m.push(x); s.push(makeMove(s[s.length - 1], x)); }
    const base = count((first || st).b, c), at = s.map(x => base - count(x.b, c)), quiet = s.map(calm);
    return { s, m, at, quiet };
  }
  // What is missing for good: the least (or, for the best move, the most) that is missing at any calm moment, and when that is reached first
  function settled(f, pick) {
    const ks = f.s.map((x, i) => i).filter(i => i >= 1 && f.quiet[i]); if (!ks.length) return null;
    const loss = pick(...ks.map(i => f.at[i])), k = ks.find(i => f.at[i] === loss);
    return { k, loss, soon:k <= LOOK };
  }
  // "a rook for a bishop". The pieces c lost and won up to move k, with equal trades crossed out
  function bill(f, k, c, own) {
    const lost = [], got = own ? [own] : [];
    for (let i = 0; i < k; i++) {
      const x = f.m[i], me = f.s[i].turn === c;
      if (x.promo) return null;
      if (x.cap || x.ep) (me ? got : lost).push(x.ep ? 'P' : type(x.cap));
    }
    const cut = same => { for (let i = lost.length - 1; i >= 0; i--) { const j = got.findIndex(p => same(p, lost[i])); if (j >= 0) { lost.splice(i, 1); got.splice(j, 1); } } };
    cut((a, b) => a === b); cut((a, b) => VAL[a] === VAL[b]);
    const say = l => {   // "a rook and two pawns"
      const kinds = ['Q', 'R', 'B', 'N', 'P'].filter(t => l.includes(t)).map(t => { const n = l.filter(x => x === t).length; return n === 1 ? 'a ' + NAME[t] : (n === 2 ? 'two ' : n === 3 ? 'three ' : n + ' ') + NAME[t] + 's'; });
      return kinds.length && kinds.length < 3 ? kinds.join(' and ') : null;
    };
    const a = say(lost), b = got.length ? say(got) : '';
    return a && b !== null ? a + (b && ' for ' + b) : null;
  }

  function why(n, plain) {   // plain: White and Black instead of you and them
    const a = n.parent, c = a && a.st.turn, foe = c && foeOf(c);
    if (!a || !n.mv || !a.ev || !n.ev || VAR !== 'std') return null;
    const hero = plain ? null : typeof AN !== 'undefined' && AN && AN.byId && AN.byId.get(n.id) === n ? AN.hero : n.hero || null;
    const of = x => hero === x ? 'your' : hero ? 'their' : SIDE[x] + '\u2019s', the = (b, i) => of(colorOf(b[i])) + ' ' + NAME[type(b[i])] + ' on ' + sqName(i);
    if (n.term) return n.term.win == null && !inCheck(n.st) && povWin(a.ev, c) >= 60 ? { text:`It is stalemate: ${SIDE[foe]} has no legal move, so the game is a draw.`, line:[] } : null;
    const pv = n.pv || [], r = pv.length ? find(n.st, pv[0]) : null; if (!r) return null;
    const rs = san(n.st, r), after = makeMove(n.st, r);

    // it lets the opponent mate
    if (n.ev.mate != null && (n.ev.mate > 0) === (foe === 'w')) {
      const k = Math.abs(n.ev.mate);
      if (k <= 1) return !genLegal(after).length && inCheck(after) ? { text:`It allows mate on the spot: ${rs}.`, line:pv.slice(0, 1) } : null;
      return { text:`It allows a forced mate in ${k}, starting with ${rs}.`, line:pv.slice(0, 2 * k - 1) };
    }

    const own = n.mv.ep ? 'P' : n.mv.cap ? type(n.mv.cap) : null;
    const f = follow(n.st, pv, c, a.st), bad = settled(f, Math.min), g = a.pv && a.pv.length ? follow(a.st, a.pv, c) : null, good = g && settled(g, Math.max);
    if (!bad || !good) return null;   // no calm end in sight: nothing can be promised
    // the material has to explain the drop: in the best line it is still there, and the engine's score fell by about as much
    const gap = bad.loss - good.loss, fell = a.ev.cp != null && n.ev.cp != null ? (a.ev.cp - n.ev.cp) * (c === 'w' ? 1 : -1) : null;
    if (gap < 1 || fell !== null && fell < 60 * gap) return null;
    return bad.loss >= 1 ? bad.soon ? lost() : null : good.loss <= -1 && good.soon ? missed() : null;

    function lost() {
      const line = pv.slice(0, bad.k), x = r.cap && r.to, what = bill(f, bad.k, c, own), yes = text => ({ text, line });
      const alone = bad.k === 1 || !f.m.slice(1, bad.k).some(m => m.to === x);   // nobody takes back in the line
      if (r.cap && !own && !r.promo) {
        const free = !genLegal(after).some(m => m.to === x), full = what === 'a ' + NAME[type(r.cap)];
        const b = n.st.b, it = the(b, x);
        if (free && alone && full) {
          if (x === n.mv.to) return yes(`${cap(it)} can be taken for free: ${rs}.`);
          const was = a.st.b, had = guards(was, x, c), has = guards(b, x, c), p = was[r.from];
          if (!has.length && had.length === 1 && had[0] === n.mv.from) return yes(`${cap(of(c))} ${NAME[type(n.mv.piece)]} was the only piece guarding ${it}. Now ${rs} wins it.`);
          if (p && !hits(was, r.from, x) && hits(b, r.from, x) && between(r.from, n.mv.from, x)) return yes(`It opens the line to ${it}: ${rs} wins it.`);
          return yes(has.length ? `${cap(it)} can be taken for free: ${rs}.` : `It leaves ${it} undefended: ${rs} wins it.`);
        }
        if (!free && full && wins(n.st, x) >= 1 && f.m.slice(0, bad.k).every(m => m.to === x || !m.cap)) return yes(`${cap(it)} does not have enough defenders: ${rs} wins it.`);
      }
      if (own && x === n.mv.to && what && what.includes(' for ')) return yes(`It gives up ${what}: ${rs}.`);
      const two = fork(n.st, r, f, c); if (two && what) return yes(`It allows ${rs}, which attacks ${two} at the same time and wins ${what}.`);
      const pr = f.m.findIndex((m, i) => i < bad.k && m.promo && f.s[i].turn === foe);
      if (pr >= 0) return pr || bad.loss < 5 ? null : yes(`It lets a pawn become a ${NAME[type(r.promo)]}: ${rs}.`);
      return what ? yes(`It allows ${rs}, which wins ${what}.`) : null;
    }
    function missed() {   // the best move won something, and this one does not
      const m = g.m[0], s = san(a.st, m), what = bill(g, good.k, foe), out = text => ({ text, line:[], best:true }); if (!what) return null;
      const free = m.cap && !m.promo && !genLegal(g.s[1]).some(y => y.to === m.to) && what === 'a ' + NAME[type(m.cap)];
      if (free) return out(`It misses a free ${NAME[type(m.cap)]}: ${s}.`);
      const two = fork(a.st, m, g, foe);
      return out(two ? `It misses ${s}, which attacks ${two} at the same time and wins ${what}.` : `It misses ${s}, which wins ${what}.`);
    }
    // the move attacks two pieces of side c at once, and two moves later the same piece takes one of them
    function fork(st, m, f, c) {
      const b = f.s[1].b, t = m.to, y = f.m[2]; if (!y || y.from !== t || !y.cap || m.castle || m.promo) return '';
      const me = worth(b[t]), hit = b.map((p, i) => i).filter(i => b[i] && colorOf(b[i]) === c && hits(b, t, i) && (type(b[i]) === 'K' || worth(b[i]) > me || !guards(b, i, c).length));
      if (hit.length < 2 || !hit.includes(y.to) || f.m[1].to === t) return '';
      const by = hit.sort((p, q) => (type(b[q]) === 'K') - (type(b[p]) === 'K') || worth(b[q]) - worth(b[p])), list = by.indexOf(y.to) < 2 ? by.slice(0, 2) : [by[0], y.to];   // the two that matter
      const words = list.map(i => type(b[i]) === 'K' ? of(c) + ' king' : the(b, i));
      return words.join(' and ');
    }
  }
  const cap = t => t[0].toUpperCase() + t.slice(1);
  // kept on the node, until the engine has looked again
  function explain(n, plain) {
    if (!n || !(n.drop >= 5) || !n.parent) return null;
    if (plain) try { return why(n, true); } catch (e) { return null; }
    const key = [n.pv, n.parent.pv, n.ev, n.parent.ev, typeof AN !== 'undefined' && AN && AN.hero];
    if (n.whyKey && n.whyKey.every((x, i) => x === key[i])) return n.why;
    n.whyKey = key;
    try { n.why = why(n); } catch (e) { n.why = null; }
    return n.why;
  }
  return explain;
})();
