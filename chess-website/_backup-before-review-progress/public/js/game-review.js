// The game review on the analysis board: what every move was, accuracy, game rating, the three parts of the game and the clock.
// The main script runs the engine over the game (startReview to reviewDone). This file does the second, closer look, the grading
// (gradeMoves, also used by game-summary.js), and draws the box. The sums are in review-math.js.
//
// On a node: ev and best (engine), alt (its second-best move, where that was looked up), cls (inaccuracy, mistake or blunder, for
// "Learn from your mistakes"), kind (what the review calls the move), left and spent (seconds on the clock, and used for the move).
const blReview = (() => {
  'use strict';
  const M = window.ReviewMath;
  // id: [name, sign, how the sentence goes, what it means]
  const KINDS = {
    brilliant:['Brilliant', '!!', 'is brilliant', 'A sound sacrifice: a piece given away on purpose, and it works.'],
    great:['Great', '!', 'is a great move', 'The only move that kept things going your way, and not an obvious one.'],
    best:['Best', '\u2605', 'is the best move', 'The engine would have played it too.'],
    excellent:['Excellent', '\u2713', 'is excellent', 'Almost as good as the best move.'],
    good:['Good', '\u25CF', 'is good', 'Fine, but there was something better.'],
    book:['Book', '\u2261', 'is a book move', 'A known opening move.'],
    tricky:['Tricky', '!?', 'is tricky', 'Not the best, but it leaves the opponent with only one good answer.'],
    inaccuracy:['Inaccuracy', '?!', 'is an inaccuracy', 'Gave away 5 to 10% winning chances.'],
    mistake:['Mistake', '?', 'is a mistake', 'Gave away 10 to 15% winning chances.'],
    miss:['Miss', '\u2715', 'is a miss', 'The opponent slipped, and this let them get away with it.'],
    blunder:['Blunder', '??', 'is a blunder', 'Gave away 15% or more.']
  };
  const MARKED = ['brilliant', 'great', 'tricky', 'inaccuracy', 'mistake', 'miss', 'blunder'];   // the ones with a sign in the move list
  const PARTS = ['Opening', 'Middlegame', 'Endgame'], SIDE = { w:'White', b:'Black' };
  const VALUE = { P:1, N:3, B:3, R:5, Q:9, K:0 }, worth = p => p ? VALUE[p.toUpperCase()] : 0;
  const num = (n, d) => n.toFixed(d), plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  const secs = s => s < 10 ? num(Math.round(s * 10) / 10, s % 1 && s < 9.95 ? 1 : 0) + ' s' : s < 60 ? Math.round(s) + ' s' : Math.floor(Math.round(s) / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0');
  const label = n => n.parent.st.full + (n.parent.st.turn === 'w' ? '. ' : '... ') + n.san;
  const isYou = c => !!AN && AN.hero === c;

  // ----- the clock -----
  // left[i] = seconds left after move i for the player who made it (null = not known), tc = {min, inc} or nothing
  function setClocks(left, tc) {
    if (!AN || !left || !left.some(x => x != null)) return;
    const nodes = mainline().slice(1), base = tc && tc.min ? tc.min * 60 : null;
    let inc = tc && tc.inc || 0;
    if (!tc) left.forEach((x, i) => { if (x != null && left[i - 2] != null) inc = Math.max(inc, Math.round(x - left[i - 2])); });   // a clock only goes up by the increment
    nodes.forEach((n, i) => {
      n.left = left[i] == null ? null : left[i];
      const before = i > 1 ? left[i - 2] : base;
      n.spent = n.left == null || before == null ? null : i < 2 && n.left === base ? 0 : Math.max(0, before - n.left + inc);
    });
    AN.tc = { base:base || Math.max(...left.filter(x => x != null)), inc, known:!!base };
  }
  // the clock comments of a PGN, one for each move of the main line, and its time control
  function fromPGN(text) {
    const tag = text.match(/\[TimeControl\s+"(\d+)(?:\+(\d+(?:\.\d+)?))?"\]/), out = [];
    const body = text.replace(/^\s*\[\w+\s+"(?:[^"\\]|\\.)*"\s*\]\s*$/gm, '');
    let depth = 0;
    for (const t of body.match(/\{[^}]*\}|\(|\)|[^\s(){}]+/g) || []) {
      if (t === '(') depth++; else if (t === ')') depth = Math.max(0, depth - 1);
      else if (depth) continue;
      else if (t[0] === '{') { const m = t.match(/\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/); if (m && out.length) out[out.length - 1] = m[1] * 3600 + m[2] * 60 + +m[3]; }
      else if (/^(\d+\.*)?[KQRBNOa-h0][\w\-=+#!?]+$/.test(t) && !/^(\d+\.*|1-0|0-1|1\/2-1\/2)$/.test(t)) out.push(null);
    }
    return { left:out, tc:tag ? { min:tag[1] / 60, inc:+tag[2] || 0 } : null };
  }
  function clockAt(c) {   // for the strips beside the board, while you step through the game
    if (!AN || !AN.tc) return '';
    for (let n = AN.node; n && n.parent; n = n.parent) if (n.parent.st.turn === c) return n.left == null ? '' : fmtClock(n.left * 1000);
    return AN.tc.known ? fmtClock(AN.tc.base * 1000) : '';
  }

  // ----- the closer look: which good moves were brilliant or great, and which bad ones were tricky -----
  const retakes = (nodes, i) => i > 1 && nodes[i].mv && nodes[i - 1].mv && nodes[i].mv.to === nodes[i - 1].mv.to && !!nodes[i - 2].st.b[nodes[i - 1].mv.to];
  function takeOn(st, sq) {   // what the side to move wins by trading on a square, cheapest piece first
    const on = worth(st.b[sq]); if (!on) return 0;
    const m = genLegal(st).filter(x => x.to === sq && !x.castle).sort((a, b) => (worth(st.b[a.from]) || 99) - (worth(st.b[b.from]) || 99))[0];
    return m ? Math.max(0, on - takeOn(makeMove(st, m), sq)) : 0;
  }
  function offered(a, b) {   // the square of a piece (not a pawn) this move leaves to be taken for nothing, or -1
    const got = b.mv.ep ? 1 : worth(a.st.b[b.mv.to]), me = a.st.turn; let sq = -1, most = 1;
    for (const m of genLegal(b.st)) {
      const p = b.st.b[m.to]; if (!p || m.castle || worth(p) < 3 || colorOf(p) !== me) continue;
      const loss = takeOn(b.st, m.to) - got; if (loss > most) { most = loss; sq = m.to; }
    }
    return sq;
  }
  const count = (b, c) => b.reduce((n, p) => n + (p ? (colorOf(p) === c ? 1 : -1) * worth(p) : 0), 0);
  function openUntil(nodes) {   // the last position of the game that has a name in the opening book
    let last = 0;
    for (let i = 1; i < nodes.length && i <= 40; i++) if (OPN.map.has(opKey(nodes[i].st))) last = i;
    return last;
  }
  function jobs(nodes) {   // [position to look at, what for, the move it is about]
    const out = [], book = openUntil(nodes);
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1], b = nodes[i], c = a.st.turn, drop = moveDrop(a, b), was = povWin(a.ev, c), is = povWin(b.ev, c);
      if (i <= book || b.term || !b.mv || genLegal(a.st).length < 3) continue;
      if (drop < 2 && is >= 40) {
        b.gift = offered(a, b);
        if (b.gift >= 0 || b.uci === a.best && was < 97 && !retakes(nodes, i)) out.push([a, 'two', b]);
        if (b.gift >= 0) out.push([b, 'gift', b]);
      } else if (drop >= 2 && drop < 10 && is >= 25 && is <= 90 && !retakes(nodes, i) && !inCheck(b.st) && !backward(b.mv, c)) out.push([b, 'reply', b]);
    }
    return out;
  }
  const backward = (m, c) => (m.to >> 3) !== (m.from >> 3) && ((m.to >> 3) > (m.from >> 3)) === (c === 'w');
  function look(rv, done) {
    const list = jobs(rv.nodes), q = rv.q; let k = 0;
    const next = () => {
      if (!AN || AN.rv !== rv || !AN.reviewing) return;
      if (k >= list.length) return Promise.race([opJob, new Promise(r => setTimeout(r, 4000))]).then(() => { if (AN && AN.rv === rv && AN.reviewing) done(); });
      rv.extra = [k, list.length]; renderReviewBox();
      const [node, what, move] = list[k++];
      let st = node.st;
      if (what === 'gift') { const m = genLegal(st).filter(x => x.to === move.gift).sort((a, b) => worth(st.b[a.from]) - worth(st.b[b.from]))[0]; if (!m) return next(); st = makeMove(st, m); }
      // most moves turn out ordinary, so two answers get a glance first, and only a promising position gets the long look
      const ask = quick => { let last = null; Eng.go(toFen(st), { depth:quick ? 3 : q.depth + 2, time:quick ? 60 : Math.round(q.time * 1.5), multipv:what === 'gift' ? 1 : 2 }, i => { last = i; }, () => {
        if (!AN || AN.rv !== rv || !AN.reviewing) return;
        const l = last && last.lines;
        if (quick) { const c = st.turn; return setTimeout(l && l.length > 1 && povWin(lineEv(l[0], c), c) - povWin(lineEv(l[1], c), c) >= 6 ? () => ask(false) : next, 0); }
        if (what === 'gift') move.gave = !!l && staysGiven(move, st, l[0]);
        else if (l && l.length > 1) { node.two = { best:l[0].pv[0], ev:lineEv(l[0], st.turn), alt:lineEv(l[1], st.turn) }; node.ev = node.two.ev; node.best = node.two.best; }   // the longer look counts
        setTimeout(next, 0);
      }); };
      ask(what !== 'gift' && !(move.gift >= 0));
    };
    opNeed(); next();
  }
  // after the piece is taken: is it really gone, or does it come straight back?
  function staysGiven(move, st, line) {
    const me = move.parent.st.turn;
    if (line.mate != null) return line.mate > 0;   // the side to move gave it away, and mates
    for (const u of line.pv.slice(0, 3)) { const m = genLegal(st).find(x => uci(x) === u); if (!m) break; st = makeMove(st, m); }
    return count(move.parent.st.b, me) - count(st.b, me) >= 2;
  }

  // ----- grading -----
  function kindOf(nodes, i, book) {
    const a = nodes[i - 1], b = nodes[i], c = a.st.turn, drop = b.drop, was = povWin(a.ev, c), is = povWin(b.ev, c), two = a.two;
    if (i <= book && drop < 10) return 'book';
    if (b.term && b.term.win != null) return 'best';
    if (drop < 2) {
      const other = !two ? null : two.best === b.uci ? povWin(two.alt, c) : povWin(two.ev, c);
      const only = two && two.best === b.uci ? povWin(two.ev, c) - other : 0;
      if (b.gave && is >= 45 && other !== null && other < 88) return 'brilliant';
      const grabs = b.mv && a.st.b[b.mv.to] && takeOn(a.st, b.mv.to) >= 1;   // taking something for free is not genius
      if (only >= 10 && is >= 40 && other < 85 && !retakes(nodes, i) && !grabs) return 'great';
      return b.uci === a.best ? 'best' : 'excellent';
    }
    if (drop < 10 && b.two && is >= 25 && is <= 90) {
      const foe = c === 'w' ? 'b' : 'w', t = b.two, m = genLegal(b.st).find(x => uci(x) === t.best);
      if (m && !b.st.b[m.to] && povWin(t.ev, foe) - povWin(t.alt, foe) >= 15) return 'tricky';   // and the answer is not simply taking something
    }
    if (drop >= 10 && i > 1 && nodes[i - 1].drop >= 10 && was >= 65 && is >= 40) return 'miss';
    return drop < 5 ? 'good' : drop < 10 ? 'inaccuracy' : drop < 15 ? 'mistake' : 'blunder';
  }
  // labels every move, and returns everything the box shows. speed: the class of the time control, for the game rating
  function grade(nodes, speed) {
    // The engine picked this move itself, and one move later it thinks very differently: the later look saw more, so it counts for both.
    for (let i = nodes.length - 1; i > 0; i--) { const a = nodes[i - 1], b = nodes[i]; if (b.uci === a.best && Math.abs(winPct(a.ev) - winPct(b.ev)) >= 8) a.ev = b.ev.win != null ? { cp:null, mate:b.ev.win > 50 ? 1 : -1 } : b.ev; }
    const first = nodes[0].st.turn, evs = nodes.map(n => n.ev), book = openUntil(nodes), zero = () => Object.fromEntries(Object.keys(KINDS).map(k => [k, 0]));
    const counts = { w:zero(), b:zero() }, clean = { w:0, b:0 }, moves = { w:0, b:0 };
    for (let i = 1; i < nodes.length; i++) {
      const b = nodes[i], c = nodes[i - 1].st.turn; b.drop = moveDrop(nodes[i - 1], b);
      b.kind = kindOf(nodes, i, book);
      b.cls = b.kind === 'tricky' || b.drop < 5 ? null : b.drop >= 15 ? 'blunder' : b.drop >= 10 ? 'mistake' : 'inaccuracy';
      counts[c][b.kind]++; moves[c]++; if (b.drop < 2) clean[c]++;
    }
    const d = M.split(nodes.map(n => n.st.b)), acc = M.accuracy(evs, first), cpl = M.loss(evs, first), whole = toFen(nodes[0].st) === toFen(initial());
    const rate = c => whole ? M.rating(speed, moves[c], cpl[c], clean[c] / moves[c]) : null;
    return { acc, cpl, counts, moves, split:d, parts:M.parts(evs, d, first), rating:{ w:rate('w'), b:rate('b') }, speed, turn:turning(nodes) };
  }
  // the move after which the winner was never caught again
  function turning(nodes) {
    const n = nodes.length - 1, end = nodes[n].ev; if (n < 4 || !end) return null;
    const c = winPct(end) >= 70 ? 'w' : winPct(end) <= 30 ? 'b' : null; if (!c) return null;
    let i = n; while (i >= 0 && povWin(nodes[i].ev, c) >= 60) i--;
    const b = nodes[i + 1]; if (i < 0 || !b || nodes[i].st.turn === c || b.drop < 5) return null;
    return { i:i + 1, side:c, before:Math.round(povWin(nodes[i].ev, c)), after:Math.round(povWin(b.ev, c)) };
  }
  function comebacks(c) {   // how many times this side was losing and got out of it
    let k = 0, down = false;
    for (const n of mainline()) { const w = povWin(n.ev, c); if (w <= 30) down = true; else if (down && w >= 45) { down = false; k++; } }
    return k;
  }
  const speedNow = () => AN && AN.tc ? classOfTC({ min:AN.tc.base / 60, inc:AN.tc.inc }) : 'untimed';
  const ratingText = r => r ? String(r.r) + (r.top ? '+' : '') : '\u2013';

  // ----- the clock report -----
  function clockReport(c) {
    const nodes = mainline(), mine = nodes.slice(1).map((n, i) => ({ n, i:i + 1, before:nodes[i] })).filter(x => x.before.st.turn === c && x.n.spent != null);
    if (mine.length < 5) return null;
    const total = mine.reduce((s, x) => s + x.n.spent, 0), avg = total / mine.length, base = AN.tc.base, low = Math.min(30, Math.max(5, base * 0.1));
    const long = mine.reduce((a, x) => x.n.spent > a.n.spent ? x : a), last = mine[mine.length - 1].n;
    const had = x => x.n.left + x.n.spent - AN.tc.inc, bad = x => x.n.cls === 'mistake' || x.n.cls === 'blunder';
    const per = [0, 1, 2].map(k => { const a = mine.filter(x => M.partOf(AN.review.split, x.i - 1) === k); return a.length ? { n:a.length, avg:a.reduce((s, x) => s + x.n.spent, 0) / a.length } : null; });
    const acc = f => { const a = mine.filter(f); return a.length < 4 ? NaN : a.reduce((s, x) => s + M.moveAcc(x.n.drop), 0) / a.length; };
    return { total, avg, long, calm:acc(x => had(x) > low), panic:acc(x => had(x) <= low), left:last.left, per, low, base, moves:mine.length,
      rushed:mine.filter(x => bad(x) && had(x) > base * 0.2 && had(x) > low && x.n.spent <= Math.min(5, avg * 0.6)),
      trouble:mine.filter(x => had(x) <= low), wrong:mine.filter(x => bad(x) && had(x) <= low),
      wasted:mine.filter(x => bad(x) && x.n.spent >= Math.max(8, avg * 2.5)) };
  }
  function clockNotes(c, r) {   // what the numbers mean, at most three
    const out = [], you = isYou(c), who = you ? 'You' : SIDE[c], res = AN.meta.result, lost = res === (c === 'w' ? '0-1' : '1-0');
    if (r.rushed.length) out.push([who + ' rushed ' + plural(r.rushed.length, 'bad move') + ' with plenty of time left: ', r.rushed]);
    if (r.wrong.length) out.push([plural(r.wrong.length, 'bad move') + ' came with under ' + secs(r.low) + ' left: ', r.wrong]);
    else if (r.trouble.length >= 3) out.push([who + ' played ' + plural(r.trouble.length, 'move') + ' with under ' + secs(r.low) + ' left, and none of them was a mistake. Nerves of steel.']);
    if (r.calm - r.panic >= 8) out.push([`Panic mode: ${you ? 'your' : SIDE[c] + '\u2019s'} accuracy fell from ${Math.round(r.calm)}% to ${Math.round(r.panic)}% with under ${secs(r.low)} left.`]);
    if (r.wasted.length) out.push([who + ' thought long and still got it wrong: ', r.wasted]);
    if (lost && r.left > r.base * 0.4 && r.left > 30) out.push([who + ' lost with ' + secs(r.left) + ' unused. ' + (you ? 'It does not carry over to the next game.' : 'It does not carry over.')]);
    return out.slice(0, 3);
  }

  // ----- drawing -----
  const NS = 'http://www.w3.org/2000/svg', W = 300;
  const svg = (tag, at, title) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (title) { const t = document.createElementNS(NS, 'title'); t.textContent = title; e.append(t); } return e; };
  const mark = k => { const s = E('span', 'rvMark k-' + k, KINDS[k][1]); s.setAttribute('aria-hidden', 'true'); return s; };
  function canvas(H, cls, name) {
    const s = svg('svg', { viewBox:`0 0 ${W} ${H}`, preserveAspectRatio:'none', class:'graph ' + (cls || ''), role:'img', 'aria-label':name });
    s.addEventListener('click', e => {
      const b = s.getBoundingClientRect(), nodes = mainline(), n = nodes.length; if (!b.width) return;
      anaGo(nodes[Math.max(0, Math.min(n - 1, Math.round((e.clientX - b.left) / b.width * (n - 1))))]);
    });
    return s;
  }
  function cursor(s, nodes, H) {
    const i = nodes.indexOf(AN.node); if (i < 0) return;
    const x = nodes.length > 1 ? i / (nodes.length - 1) * W : 0; s.append(svg('line', { x1:x, x2:x, y1:0, y2:H, class:'rvNow' }));
  }
  function evalGraph() {
    const H = 76, nodes = mainline(), n = nodes.length, s = canvas(H, '', 'Winning chances through the game'), d = AN.review.split;
    const pt = nodes.map((nd, i) => [n > 1 ? i / (n - 1) * W : 0, H * (1 - (nd.ev ? winPct(nd.ev) : 50) / 100)]);
    s.append(svg('polygon', { points:`0,${H} ` + pt.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ') + ` ${W},${H}`, fill:'#e6e3dc' }));
    s.append(svg('line', { x1:0, x2:W, y1:H / 2, y2:H / 2, stroke:'#6d8298', 'stroke-width':'.6', 'stroke-dasharray':'3 3' }));
    for (const i of [d.mid, d.end]) if (i) s.append(svg('line', { x1:pt[i][0], x2:pt[i][0], y1:0, y2:H, class:'rvPart' }));
    nodes.forEach((nd, i) => { if (nd.kind && MARKED.includes(nd.kind)) s.append(svg('ellipse', { cx:pt[i][0], cy:pt[i][1], rx:2.6, ry:2.6, class:'f-' + nd.kind }, label(nd) + ': ' + KINDS[nd.kind][0])); });
    cursor(s, nodes, H); return s;
  }
  function clockGraph() {   // White's thinking goes up, Black's goes down
    const H = 84, nodes = mainline(), n = nodes.length, s = canvas(H, 'rvTimes', 'Seconds used on each move. White is above the line, Black below.');
    const t = nodes.map(x => x.spent || 0), top = Math.max(1, ...t), bar = Math.max(1, W / (n - 1) * 0.8);
    nodes.forEach((x, i) => {
      if (x.spent == null || !i) return;
      const h = Math.max(0.8, Math.sqrt(t[i] / top) * (H / 2 - 2)), up = x.parent.st.turn === 'w';
      s.append(svg('rect', { x:Math.max(0, Math.min(W - bar, i / (n - 1) * W - bar / 2)), width:bar, y:up ? H / 2 - h : H / 2, height:h, class:x.cls === 'mistake' || x.cls === 'blunder' ? 'f-' + x.cls : up ? 'rvW' : 'rvB' }, label(x) + ': ' + secs(x.spent) + ', ' + fmtClock(x.left * 1000) + ' left'));
    });
    s.append(svg('line', { x1:0, x2:W, y1:H / 2, y2:H / 2, stroke:'#6d8298', 'stroke-width':'.6' }));
    cursor(s, nodes, H); return s;
  }
  function table(rows) {
    const t = E('table', 'sum'), head = E('tr');
    head.append(E('th'), ...['w', 'b'].map(c => E('th', '', isYou(c) ? 'You' : SIDE[c]))); t.append(head);
    for (const r of rows) {
      const tr = E('tr', r.cls || ''), th = E('th'); th.append(...(r.icon ? [mark(r.icon), ' '] : []), r.name); if (r.title) th.title = r.title;
      tr.append(th, ...['w', 'b'].map(c => { const v = r.get(c), td = E('td'); td.append(v == null ? '\u2013' : v); return td; })); t.append(tr);
    }
    return t;
  }
  const go = (n, text) => { const b = E('button', 'rvGo', text || label(n)); b.type = 'button'; b.onclick = () => anaGo(n); return b; };
  const list = xs => xs.slice(0, 4).flatMap((x, i) => [i ? ', ' : '', go(x.n)]).concat(xs.length > 4 ? ' and ' + (xs.length - 4) + ' more.' : '.');
  let tab = 'report', open = false;
  const TABS = {
    report:['Report', R => {
      const pc = x => x == null || !isFinite(x) ? null : num(x, 1) + '%', out = [table([
        { name:'Game rating', cls:'rvBig', title:'What this game looks like, on Lichess\u2019s rating scale', get:c => ratingText(R.rating[c]) },
        { name:'Accuracy', cls:'rvBig', get:c => pc(R.acc[c]) },
        ...PARTS.map((p, k) => ({ name:p, cls:'rvSub', get:c => R.parts[k] ? pc(R.parts[k][c]) : null })),
        { name:'Centipawn loss', title:'On average, how much of a pawn each move gave away, in hundredths. Lower is better.', get:c => isFinite(R.cpl[c]) ? String(Math.round(R.cpl[c])) : null }
      ])];
      const slips = ['w', 'b'].map(c => [c, comebacks(c)]).filter(x => x[1]).sort((a, b) => isYou(b[0]) - isYou(a[0]))[0];
      if (R.turn) {
        const n = mainline()[R.turn.i], p = E('p', 'rvNote'); if (n) { p.append('Turning point: ', go(n), `. ${SIDE[R.turn.side]}\u2019s winning chances went from ${R.turn.before}% to ${R.turn.after}% and stayed high.`); out.push(p); }
      }
      if (slips) {
        const [c, k] = slips, res = AN.meta.result, won = res === (c === 'w' ? '1-0' : '0-1'), who = isYou(c) ? 'You were' : SIDE[c] + ' was';
        if (won || res === '1/2-1/2') out.push(E('p', 'rvNote', `Escape artist: ${who} losing ${k === 1 ? 'once' : k === 2 ? 'twice' : k + ' times'} and still ${won ? 'won' : 'got a draw'}.`));
      }
      const d = E('details', 'rvHow'), s = E('summary', '', 'How are these worked out?'); d.open = open; d.ontoggle = () => { open = d.open; };
      d.append(s, E('p', '', 'Accuracy, centipawn loss and the parts of the game use Lichess\u2019s own formulas. The engine here thinks for a shorter time, so expect small differences. Chess.com keeps its formula secret.'),
        E('p', '', 'The game rating compares this game with 43,000 real Lichess games of about the same speed and length. One game says little: half the time it is more than 300 points off. Lichess ratings are usually higher than Chess.com ones.'));
      out.push(d); return out;
    }],
    moves:['Moves', R => {
      const jump = (k, c) => {   // each click goes to the next one, and starts again after the last
        const all = mainline().filter(n => n.kind === k && n.parent.st.turn === c), b = E('button', 'rvGo', String(all.length)); b.type = 'button';
        b.setAttribute('aria-label', plural(all.length, KINDS[k][0] + ' move') + ' by ' + SIDE[c] + '. Show the next one.');
        b.onclick = () => { const at = AN.node.ply; anaGo(all.find(n => n.ply > at) || all[0]); }; return b;
      };
      const out = [table(Object.keys(KINDS).filter(k => R.counts.w[k] + R.counts.b[k]).map(k => ({ name:KINDS[k][0], icon:k, title:KINDS[k][3], get:c => R.counts[c][k] ? jump(k, c) : '0' })))];
      out.push(E('p', 'rvNote', R.quick ? 'This was the quick check from the end of the game. Press Re-analyze to find the brilliant, great and tricky moves too.' : 'Tap a number to go to those moves.'));
      return out;
    }],
    clock:['Clock', () => {
      const r = { w:clockReport('w'), b:clockReport('b') };
      if (!r.w && !r.b) return [E('p', 'rvNote', AN.tc ? 'This game is too short to say anything about the clock.' : 'This game has no move times. Games with a clock that you play here have them, and so do most games you import from Lichess and Chess.com.')];
      const out = [clockGraph(), E('p', 'rvNote rvKey', 'Time used on each move. White is above the line, Black below, bad moves in color.')], f = k => c => r[c] ? k(r[c]) : null;
      out.push(table([
        { name:'Time used', get:f(x => secs(x.total)) }, { name:'Average move', get:f(x => secs(x.avg)) },
        { name:'Longest think', get:f(x => go(x.long.n, secs(x.long.n.spent))) }, { name:'Left at the end', get:f(x => fmtClock(x.left * 1000)) }
      ]));
      for (const c of AN.hero === 'b' ? ['b', 'w'] : ['w', 'b']) if (r[c]) for (const [t, xs] of clockNotes(c, r[c]).slice(0, AN.hero && !isYou(c) ? 1 : 2)) { const p = E('p', 'rvNote'); p.append(t, ...(xs ? list(xs) : [])); out.push(p); }
      const d = E('details', 'rvHow'); d.append(E('summary', '', 'Average move in each part of the game'), table(PARTS.map((p, k) => ({ name:p, get:f(x => x.per[k] ? secs(x.per[k].avg) : null) })))); out.push(d);
      return out;
    }]
  };

  // ----- the roast: both players, in the tone Ryan picked ("delete your account"). Every line is about something that happened in the game. -----
  let roasting = 0, roasted = null;   // roasting: which version of the jokes, 0 = off
  function roastLines(c, R) {
    const nodes = mainline(), foe = c === 'w' ? 'b' : 'w', k = R.counts[c], acc = R.acc[c], r = R.rating[c], t = AN.tc && clockReport(c), res = AN.meta.result, out = [];
    const won = res === (c === 'w' ? '1-0' : '0-1'), lost = res === (c === 'w' ? '0-1' : '1-0'), say = (weight, ...jokes) => out.push([weight, jokes]);
    const bad = nodes.slice(1).filter((n, i) => nodes[i].st.turn === c && n.cls).sort((a, b) => b.drop - a.drop), worst = bad[0];
    if (worst && worst.drop >= 15) {
      const at = label(worst), a = Math.round(povWin(worst.parent.ev, c)), z = Math.round(povWin(worst.ev, c)), best = worst.parent.best && uciToSan(worst.parent.st, worst.parent.best);
      say(10, `${at}. From ${a}% to ${z}% in one move. People have been banned from chess clubs for less.`, `${at} took the winning chances from ${a}% to ${z}%. A random legal move had a real shot at beating that.`,
        `${at}. ${best ? best + ' was right there, begging.' : 'Anything else was right there.'} You looked at it and chose violence against yourself.`);
    }
    if (t && worst && worst.spent != null && worst.cls === 'blunder') {
      if (worst.spent >= 30) say(9, `${secs(worst.spent)} of deep thought went into ${label(worst)}. Next time, think less. It can't get worse.`, `You spent ${secs(worst.spent)} on ${label(worst)}. A microwave does more with that time.`);
      else if (worst.spent <= 5) say(9, `${label(worst)} took you ${secs(worst.spent)}. We could tell.`, `${secs(worst.spent)} for ${label(worst)}. Your mouse hand should be arrested.`);
    }
    if (k.miss) say(8, `The opponent handed over the game ${k.miss === 1 ? 'once' : k.miss + ' times'}, gift wrapped, and you returned it for store credit.`, `${plural(k.miss, 'miss', 'misses')}. Your opponent tried to lose and you wouldn't let them.`);
    if (k.blunder >= 2) say(7, `${k.blunder} blunders. At that point it isn't a mistake, it's a playing style.`, `${k.blunder} blunders in ${R.moves[c]} moves. The site is named after you.`);
    if (lost && t && t.left > t.base * 0.3) say(6, `Lost with ${fmtClock(t.left * 1000)} still on the clock. Were you saving it for the apology?`, `${fmtClock(t.left * 1000)} left when you lost. You had time. You just didn't have ideas.`);
    if (t && t.left < t.low * 1.7 && !lost) say(5, `You finished with ${fmtClock(t.left * 1000)} left. That's not time management, that's a hostage situation.`, `${fmtClock(t.left * 1000)} on the clock at the end. Your heart rate had a higher rating than you.`);
    if (won && comebacks(c)) say(6, 'You were losing this game. You won because the other one was worse at winning than you were at losing.', 'You were losing and got rescued by your opponent. Send flowers.');
    const parts = [0, 1, 2].map(i => R.parts[i] && R.parts[i][c]).map(x => x == null || !isFinite(x) ? null : x), low = parts.reduce((m, x, i) => x != null && (m < 0 || x < parts[m]) ? i : m, -1);
    if (low >= 0 && parts[low] < 75) say(5, `${Math.round(parts[low])}% accuracy in the ${PARTS[low].toLowerCase()}. ${['The game had barely started and you were already the problem.', 'You left the opening and your brain stayed there.', 'Fewer pieces to keep track of, and you still lost track.'][low]}`);
    if (r && r.r < 1300) say(6, `This looked like ${r.r}. Pigeons knock over the pieces with more of a plan.`, `Played like a ${r.r}. The number is lower than you think, and so is the ceiling.`);
    if (acc >= 88 && !k.blunder) say(4, `${num(acc, 1)}% accuracy. Fine. Annoying, but fine. Go outside.`, `${num(acc, 1)}%. Clean game. Nobody at the party will want to hear about it.`);
    if (k.book >= 8) say(3, `${k.book} book moves. Impressive memory. Shame about the part where you had to think.`);
    if (!out.length) say(1, 'There is nothing here to roast. That is the insult: this game was forgettable.', 'Too boring to insult. The engine fell asleep.');
    return out.sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]);
  }
  function roast(R) {
    const out = [], pick = (a, n) => a[(n + roasting) % a.length];
    const verdict = c => { const acc = R.acc[c]; return acc >= 90 ? ['Verdict: you may keep the account. For now.', 'Verdict: account survives. Your personality is still under review.'] : acc >= 80 ? ['Verdict: log out and think about what you did.', 'Verdict: account suspended by common sense.'] : ['Verdict: delete your account.', 'Verdict: delete your account. Then make a new one and delete that too.', 'Verdict: delete your account, uninstall the browser, return the computer.']; };
    for (const c of AN.hero === 'b' ? ['b', 'w'] : ['w', 'b']) {
      const d = E('div', 'rvRoast'), name = AN.meta[c === 'w' ? 'white' : 'black'] || SIDE[c];
      d.append(E('b', '', name === 'You' || isYou(c) ? 'You (' + SIDE[c] + ')' : name === SIDE[c] ? name : name + ' (' + SIDE[c] + ')'), ...roastLines(c, R).map((a, i) => E('p', '', pick(a, i))), E('p', 'rvVerdict', pick(verdict(c), 0)));
      out.push(d);
    }
    const acts = E('div', 'acts'), more = E('button', '', 'Hit me again'), stop = E('button', '', 'I\u2019ve had enough');
    more.type = stop.type = 'button'; more.onclick = () => { roasting++; renderReviewBox(); }; stop.onclick = () => { roasting = 0; renderReviewBox(); };
    acts.append(more, stop); out.push(acts); return out;
  }
  function roastButton() {
    const b = E('button', 'rvRoastBtn', 'Roast this game \uD83D\uDC80'); b.type = 'button'; b.hidden = !!roasting;
    b.onclick = () => { roasting = 1; renderReviewBox(); revBox.scrollIntoView({ block:'nearest' }); }; return b;
  }
  function box(R) {
    if (roasted !== R) { roasted = R; roasting = 0; }   // a new game starts with the report
    const bar = E('div', 'rvTabs'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Parts of the review');
    for (const k in TABS) { const b = E('button', '', TABS[k][0]); b.type = 'button'; b.setAttribute('aria-pressed', !roasting && k === tab); b.onclick = () => { tab = k; roasting = 0; renderReviewBox(); revBox.querySelector('.rvTabs [aria-pressed="true"]').focus({ preventScroll:true }); }; bar.append(b); }
    return [evalGraph(), bar, ...(roasting ? roast(R) : TABS[tab][1](R))];
  }
  // the sign on the square of the move, on the board
  function badge() {
    for (const b of boardEl.querySelectorAll('.rvMark')) b.remove();
    const n = mode === 'ana' && AN && AN.node; if (!n || !n.kind || !n.mv || !AN.review || !S.revMarks || AN.retry && AN.retry.active) return;
    const sq = boardEl.querySelector('.sq[data-i="' + n.mv.to + '"]'); if (sq) sq.append(mark(n.kind));
  }
  function sentence(n) {   // for the line under the board
    if (!n.kind || !AN.review) return '';
    let t = `${n.san} ${KINDS[n.kind][2]}.`;
    if (n.spent != null) t += ` It took ${secs(n.spent)}.`;
    const ev = n.parent.ev, c = n.parent.st.turn, k = ev && ev.mate != null && (ev.mate > 0) === (c === 'w') ? Math.abs(ev.mate) : 0;
    if (k && n.drop && k <= 5 && !(n.ev && (n.ev.win != null || n.ev.mate != null && (n.ev.mate > 0) === (c === 'w')))) t += ` There was a mate in ${k}.`;
    return t;
  }
  return { KINDS, MARKED, mark, badge, roastButton, box, look, grade, setClocks, fromPGN, clockAt, sentence, speedNow, ratingText };
})();
function gradeMoves(nodes, speed) { return blReview.grade(nodes, speed || blReview.speedNow()); }
