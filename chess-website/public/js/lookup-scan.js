// Player lookup, the maths: reads a player's games and works out what is true about them.
// No page and no engine in here, so it can be tested on its own (node --test accounts/lookup-scan.test.mjs).
//
// A game: {color:'w'|'b', res:'w'|'d'|'l', mine, theirs (ratings), opp, speed, pgn, t (ms), opening, end}
//
// The rule for findings: a group of games is compared with the rest of the player's games, after taking the ratings of
// the opponents into account. It is only reported when there are enough games and the gap is too big to be plain luck.
(() => {
  'use strict';
  const FILES = 'abcdefgh', PIECE = {P:1, N:3, B:3, R:5, Q:9, K:0};
  const sq = s => FILES.indexOf(s[0]) + (8 - +s[1]) * 8;
  const own = (p, white) => p !== '.' && (p === p.toUpperCase()) === white;

  // ----- reading a game -----
  const secs = c => { const [h, m, s] = c.split(':'); return h * 3600 + m * 60 + +s; };
  function read(pgn){
    const san = [], clk = [], ev = [];
    const body = pgn.replace(/^\s*\[\w+\s+"(?:[^"\\]|\\.)*"\s*\]\s*$/gm, '');
    let depth = 0;
    for (const [t] of body.matchAll(/\{[^}]*\}|[()]|[^\s{}()]+/g)){
      if (t === '('){ depth++; continue; }
      if (t === ')'){ depth = Math.max(0, depth - 1); continue; }
      if (depth) continue;
      if (t[0] === '{'){
        if (!san.length) continue;
        const c = t.match(/%clk (\d+:\d+:[\d.]+)/), e = t.match(/%eval (#?-?[\d.]+)/);
        if (c) clk[san.length - 1] = secs(c[1]);
        if (e) ev[san.length - 1] = e[1][0] === '#' ? (e[1][1] === '-' ? -100 : 100) * 100 : +e[1] * 100;
        continue;
      }
      if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)) break;
      const m = t.replace(/^\d+\.(\.\.)?/, '').replace(/[!?]+$/, '');
      if (m && m[0] !== '$') san.push(m);
    }
    return {san, clk, ev};
  }

  // Plays the moves on a small board. The moves come from finished games, so they are legal and only need to be found.
  const START = 'rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR';
  const STEP = {N:[-17, -15, -10, -6, 6, 10, 15, 17], K:[-9, -8, -7, -1, 1, 7, 8, 9], B:[-9, -7, 7, 9], R:[-8, -1, 1, 8]};
  STEP.Q = STEP.K;
  const near = (a, b) => Math.abs((a & 7) - (b & 7)) <= 2;   // a step may not wrap around the edge
  function reach(b, piece, white, to){   // squares from which this piece can go to that square
    const out = [], want = white ? piece : piece.toLowerCase();
    for (const d of STEP[piece])
      for (let from = to, k = 0; ; k++){
        const next = from + d;
        if (next < 0 || next > 63 || !near(from, next)) break;
        from = next;
        if (b[from] === want) out.push(from);
        if (b[from] !== '.' || piece === 'N' || piece === 'K') break;
      }
    return out;
  }
  function attacked(b, at, byWhite){
    const p = byWhite ? 'P' : 'p', d = byWhite ? 8 : -8;
    for (const s of [at + d - 1, at + d + 1]) if (s >= 0 && s < 64 && Math.abs((s & 7) - (at & 7)) === 1 && b[s] === p) return true;
    return ['N', 'B', 'R', 'Q', 'K'].some(x => reach(b, x, byWhite, at).length);
  }
  // visit(board after the move, {ply, white, piece, from, to, took, castle, san})
  function walk(san, visit){
    const b = START.split('');
    for (let ply = 0; ply < san.length; ply++){
      const white = ply % 2 === 0, s = san[ply].replace(/[+#]/g, '');
      const castle = /^[O0]-[O0]-[O0]/.test(s) ? 'Q' : /^[O0]-[O0]/.test(s) ? 'K' : null;
      let piece = 'K', from, to, took = '.';
      if (castle){
        const row = white ? 56 : 0; from = row + 4; to = row + (castle === 'K' ? 6 : 2);
        const r = row + (castle === 'K' ? 7 : 0);
        if (b[from] !== (white ? 'K' : 'k') || b[r] !== (white ? 'R' : 'r')) return ply;
        b[row + (castle === 'K' ? 5 : 3)] = b[r]; b[r] = '.'; b[to] = b[from]; b[from] = '.';
      } else {
        const m = s.match(/^([KQRBN])?([a-h])?([1-8])?x?([a-h][1-8])=?([QRBN])?$/);
        if (!m) return ply;
        piece = m[1] || 'P'; to = sq(m[4]);
        let list;
        if (piece === 'P'){
          const d = white ? 8 : -8, me = white ? 'P' : 'p';
          if (m[2]) list = [to + d + FILES.indexOf(m[2]) - (to & 7)];
          else list = [b[to + d] === me ? to + d : to + 2 * d];
          list = list.filter(f => b[f] === me);
        } else list = reach(b, piece, white, to).filter(f => (!m[2] || (f & 7) === FILES.indexOf(m[2])) && (!m[3] || (f >> 3) === 8 - +m[3]));
        if (list.length > 1) list = list.filter(f => {   // one of them is pinned
          const c = b.slice(); c[to] = c[f]; c[f] = '.';
          return !attacked(c, c.indexOf(white ? 'K' : 'k'), !white);
        });
        if (!list.length) return ply;
        from = list[0]; took = b[to];
        if (own(took, white)) return ply;
        if (piece === 'P' && took === '.' && (from & 7) !== (to & 7)){ const v = to + (white ? 8 : -8); took = b[v]; b[v] = '.'; }   // en passant
        b[to] = m[5] ? (white ? m[5] : m[5].toLowerCase()) : b[from]; b[from] = '.';
      }
      visit(b, {ply, white, piece, from, to, took, castle, san:san[ply]});
    }
    return san.length;
  }

  // ----- what happened in one game, from the player's side -----
  const memo = new WeakMap();
  const winOf = cp => 100 / (1 + Math.exp(-.00368208 * cp));
  const untimed = g => ['daily', 'correspondence', 'untimed', 'unknown'].includes(g.speed);
  function facts(g){
    let f = memo.get(g);
    if (f) return f;
    const {san, clk, ev} = read(g.pgn), me = g.color === 'w';
    f = {san, clk, moves:Math.ceil(san.length / 2), castle:null, theirCastle:null, castleMove:0, queensOff:0, lead:0, behind:0, endgame:0, kind:null, mate:null, corridor:false};
    memo.set(g, f);
    let bal = 0, up = 0, down = 0, last = null;
    walk(san, (b, m) => {
      const mine = m.white === me, move = (m.ply >> 1) + 1;
      if (m.castle){ if (mine){ f.castle = m.castle; f.castleMove = move; } else f.theirCastle = m.castle; }
      if (m.took !== '.') bal += (mine ? 1 : -1) * PIECE[m.took.toUpperCase()];
      const pro = m.san.match(/=?([QRBN])[+#]?$/);
      if (m.piece === 'P' && pro) bal += (mine ? 1 : -1) * (PIECE[pro[1]] - 1);
      // a lead counts when it lasts six half-moves, so a half-finished trade is not one
      up = bal >= 3 ? up + 1 : 0; down = bal <= -3 ? down + 1 : 0;
      if (up >= 6) f.lead = Math.max(f.lead, bal); if (down >= 6) f.behind = Math.max(f.behind, -bal);
      if (m.took !== '.' || pro){
        const men = b.filter(p => p !== '.' && !'PpKk'.includes(p)).map(p => p.toUpperCase());
        if (!f.queensOff && !men.includes('Q')) f.queensOff = move;
        if (!f.endgame && men.length <= 6) f.endgame = move;
        if (men.length <= 2) f.kind = !men.length ? 'Pawn endgames' : men.every(p => p === 'R') ? 'Rook endgames' : men.every(p => p === 'Q') ? 'Queen endgames'
          : men.every(p => p === 'N' || p === 'B') ? 'Minor piece endgames' : 'Mixed endgames';
      }
      last = m;
      if (m.san.endsWith('#')){
        f.mate = m.piece;
        const k = b.indexOf(m.white ? 'k' : 'K');
        // a back rank mate: checked from a distance along the first row, with the king shut in by its own men
        const file = k & 7, up = [file - 1, file, file + 1].filter(x => x >= 0 && x < 8).map(x => b[(m.white ? 8 : 48) + x]);
        const own = up.filter(p => /[a-z]/i.test(p) && (p === p.toLowerCase()) === m.white).length;
        f.corridor = (m.piece === 'R' || m.piece === 'Q') && (k >> 3) === (m.white ? 0 : 7) && (m.to >> 3) === (k >> 3) && Math.abs(m.to - k) > 1 && own >= up.length - 1;
      }
    });
    f.balance = bal;
    if (!untimed(g) && clk.length > 4){
      const tc = (g.pgn.match(/\[TimeControl "(\d+)(?:\+(\d+))?"/) || []), base = +tc[1] || clk[0], inc = +tc[2] || 0;
      const low = Math.max(10, base * .1), first = me ? 0 : 1;
      f.spent = [0, 0, 0]; f.count = [0, 0, 0]; f.low = 0; f.theirLow = 0; f.long = 0;
      for (let i = first; i < san.length; i += 2){
        if (clk[i] === undefined) continue;
        const move = (i >> 1) + 1, phase = move <= 10 ? 0 : move <= 30 ? 1 : 2;
        if (i >= 2 && clk[i - 2] !== undefined){ const s = Math.max(0, clk[i - 2] - clk[i] + inc); f.spent[phase] += s; f.count[phase]++; f.long = Math.max(f.long, s); }
        if (!f.low && clk[i] < low) f.low = move;
      }
      for (let i = 1 - first; i < san.length; i += 2) if (clk[i] !== undefined && clk[i] < low){ f.theirLow = (i >> 1) + 1; break; }
    }
    if (ev.filter(x => x !== undefined).length >= san.length - 2 && san.length > 10){   // Lichess games someone already had analysed
      f.lost = [0, 0, 0]; f.seen = [0, 0, 0]; f.blunders = [0, 0, 0];
      for (let i = me ? 2 : 1; i < san.length; i += 2){
        if (ev[i] === undefined || ev[i - 1] === undefined) continue;
        const sign = me ? 1 : -1, drop = Math.max(0, winOf(sign * ev[i - 1]) - winOf(sign * ev[i])), move = (i >> 1) + 1, p = move <= 10 ? 0 : move <= 30 ? 1 : 2;
        f.lost[p] += drop; f.seen[p]++; if (drop >= 20) f.blunders[p]++;
      }
    }
    return f;
  }

  // ----- scores and comparisons -----
  const POINT = {w:1, d:.5, l:0};
  const elo = g => g.mine && g.theirs ? 1 / (1 + 10 ** ((g.theirs - g.mine) / 400)) : null;
  const tally = games => {
    const t = {n:games.length, w:0, d:0, l:0};
    for (const g of games) t[g.res]++;
    t.score = t.n ? (t.w + t.d / 2) / t.n : 0;
    return t;
  };
  // How a group of games went compared with the rest. z = how many "standard errors" apart: 2 is about a 1 in 20 fluke
  function compare(inside, rest){
    const mean = tally([...inside, ...rest]).score;
    const left = g => POINT[g.res] - (elo(g) ?? mean);
    const stat = list => { const x = list.map(left), m = x.reduce((a, b) => a + b, 0) / x.length; return {m, v:x.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, x.length - 1)}; };
    if (inside.length < 2 || rest.length < 2) return null;
    const a = stat(inside), b = stat(rest), A = tally(inside), B = tally(rest);
    // a small group can look steadier than it is, so it gets at least the spread of all the other games
    const v = Math.max(.05, a.v, b.v) / inside.length + Math.max(.05, b.v) / rest.length;
    return {n:A.n, score:A.score, other:B.score, others:B.n, t:A, gap:a.m - b.m, z:(a.m - b.m) / Math.sqrt(v)};
  }
  function group(games, key){
    const m = new Map();
    for (const g of games){ const k = key(g); if (k == null) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(g); }
    return m;
  }

  // ----- sessions: games played one after another -----
  const sess = new WeakMap();
  function sessions(all){   // all = every loaded game, so a filter does not break up an evening
    const old = all.slice().sort((a, b) => a.t - b.t);
    let prev = null, n = 0;
    for (const g of old){
      if (untimed(g) || !g.t){ sess.set(g, null); continue; }
      const gap = prev ? g.t - prev.t : Infinity;
      n = gap < 90 * 60e3 ? n + 1 : 1;
      sess.set(g, {nth:n, after:gap < 60 * 60e3 ? prev.res : null, again:gap < 60 * 60e3 && prev.opp === g.opp});
      prev = g;
    }
  }

  const strength = g => !g.mine || !g.theirs ? null : g.theirs - g.mine > 50 ? 'Higher rated (50+)' : g.mine - g.theirs > 50 ? 'Lower rated (50+)' : 'Similar rating';
  const length = g => { const n = facts(g).moves; return n <= 20 ? 'Up to 20 moves' : n <= 40 ? '21 to 40 moves' : 'Over 40 moves'; };
  const HOURS = ['Night (0 to 6)', 'Morning (6 to 12)', 'Afternoon (12 to 18)', 'Evening (18 to 24)'];
  const hour = g => g.t ? HOURS[Math.floor(new Date(g.t).getHours() / 6)] : null;
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const day = g => g.t ? DAYS[new Date(g.t).getDay()] : null;
  const castled = g => { const f = facts(g); return f.moves < 15 ? null : f.castle === 'K' ? 'Castled short' : f.castle === 'Q' ? 'Castled long' : 'Never castled'; };
  const sides = g => { const f = facts(g); return f.castle && f.theirCastle ? (f.castle === f.theirCastle ? 'Both kings on the same side' : 'Kings on opposite sides') : null; };
  const queens = g => { const f = facts(g); return f.moves < 20 ? null : f.queensOff && f.queensOff <= 20 ? 'Queens traded by move 20' : 'Queens still on at move 20'; };
  const mood = g => { const s = sess.get(g); return s && s.after ? {w:'Right after a win', d:'Right after a draw', l:'Right after a loss'}[s.after] : null; };
  const stamina = g => { const s = sess.get(g); return !s ? null : s.nth <= 3 ? 'Games 1 to 3 in a row' : s.nth <= 6 ? 'Games 4 to 6 in a row' : 'Game 7 or later in a row'; };
  const clock = g => { const f = facts(g); return !f.spent || f.moves < 20 ? null : f.low ? (f.theirLow ? 'Both short of time' : 'Short of time') : f.theirLow ? 'Only the opponent short of time' : 'Nobody short of time'; };
  const reply = g => g.color === 'b' ? facts(g).san[0] : null;
  const ends = g => facts(g).kind;

  // ----- findings: sentences that hold up -----
  // who: {you:true} for your own games. Text is built from parts so it can say "you" or "they".
  const pct = x => x > 0 && x < .005 ? '<1%' : Math.round(100 * x) + '%';
  // About 25 things are checked per player, so the bar is higher than the usual 2: at 3, about one player in ten gets one that was only luck.
  const CLEAR = 3, HINT = 2;
  const SPOTS = [
    // [key, how to say it, fewest games, area]
    [strength, {'Higher rated (50+)':null, 'Lower rated (50+)':null, 'Similar rating':null}, 15, 'opponents'],
    [length, {'Up to 20 moves':'in games that end within 20 moves', '21 to 40 moves':null, 'Over 40 moves':'in games that go past move 40'}, 15, 'length'],
    [queens, {'Queens traded by move 20':'when the queens come off by move 20', 'Queens still on at move 20':null}, 15, 'queens'],
    [castled, {'Castled short':null, 'Castled long':'after castling long', 'Never castled':'in games without castling'}, 12, 'king'],
    [sides, {'Kings on opposite sides':'when the kings castle on opposite sides', 'Both kings on the same side':null}, 12, 'king'],
    [ends, {'Pawn endgames':'in pawn endgames', 'Rook endgames':'in rook endgames', 'Queen endgames':'in queen endgames', 'Minor piece endgames':'in knight and bishop endgames', 'Mixed endgames':null}, 12, 'endgame'],
    [clock, {'Short of time':'in games where only {their} clock runs low', 'Both short of time':'when both clocks run low', 'Only the opponent short of time':null, 'Nobody short of time':null}, 12, 'clock'],
    [mood, {'Right after a loss':'in the next game right after a loss', 'Right after a win':'in the next game right after a win', 'Right after a draw':null}, 20, 'mood'],
    [stamina, {'Games 1 to 3 in a row':null, 'Games 4 to 6 in a row':'from the fourth to the sixth game in a row', 'Game 7 or later in a row':'from the seventh game in a row'}, 20, 'mood'],
    [hour, Object.fromEntries(HOURS.map((h, i) => [h, ['between midnight and 6 AM', 'between 6 AM and noon', 'between noon and 6 PM', 'between 6 PM and midnight'][i] + ' (your time)'])), 25, 'when'],
    [day, Object.fromEntries(DAYS.map(d => [d, 'on ' + d + 's'])), 25, 'when']
  ];
  const say = (text, you) => text.replace(/\{(\w+)\}/g, (m, w) => ({They:you ? 'You' : 'They', they:you ? 'you' : 'they', their:you ? 'your' : 'their', Their:you ? 'Your' : 'Their', them:you ? 'you' : 'them'})[w] ?? m);
  const sure = z => Math.abs(z) >= 4 ? 'strong' : Math.abs(z) >= CLEAR ? 'clear' : 'hint';
  const compared = (c, where, you, versus) => ({
    n:c.n, z:c.z, sure:sure(c.z), good:c.z > 0, score:c.score, other:c.other, t:c.t,
    text:say(`{They} score ${pct(c.score)} ${where}.`, you),
    detail:say(`${c.n} games: ${c.t.w} won, ${c.t.d} drawn, ${c.t.l} lost. In ${versus || '{their} other games'} it is ${pct(c.other)}.`, you)
  });
  // the plain numbers and the rating-corrected ones have to agree, and the gap has to matter
  const holds = (c, z) => c && Math.abs(c.z) >= z && Math.sign(c.gap) === Math.sign(c.score - c.other) && Math.abs(c.score - c.other) >= .06;

  function findings(games, opt = {}){
    const you = !!opt.you, limit = opt.hints ? HINT : CLEAR, out = [];
    const add = (area, list, rest, where, versus, more) => {
      const c = compare(list, rest);
      if (holds(c, limit)) out.push({area, games:list, ...compared(c, where, you, versus), ...more});
    };
    for (const c of ['w', 'b']){
      const side = games.filter(g => g.color === c), name = c === 'w' ? 'White' : 'Black';
      for (const [o, list] of group(side, g => g.opening)){
        if (list.length < 10 || o === 'Unknown') continue;
        add('opening', list, side.filter(g => g.opening !== o), `in the ${o} as ${name}`, `{their} other games as ${name}`, {opening:o, color:c});
      }
    }
    const black = games.filter(g => g.color === 'b');
    for (const [m, list] of group(black, reply)) if (list.length >= 15) add('opening', list, black.filter(g => reply(g) !== m), `as Black against 1. ${m}`, '{their} other games as Black', {color:'b'});
    const white = games.filter(g => g.color === 'w');
    if (white.length >= 20 && black.length >= 20) add('color', white, black, 'as White', '{their} games as Black');
    for (const [key, words, min, area] of SPOTS){
      const known = games.filter(g => key(g) != null);
      for (const [k, list] of group(known, key)) if (words[k] && list.length >= min) add(area, list, known.filter(g => key(g) !== k), words[k]);
    }
    // two findings about nearly the same games say one thing twice: keep the surer one
    const same = (a, b) => { const s = new Set(a.games), both = b.games.filter(g => s.has(g)).length; return both / (a.games.length + b.games.length - both) > .7; };
    return out.sort((a, b) => Math.abs(b.z) - Math.abs(a.z)).filter((f, i, l) => !l.slice(0, i).some(x => same(x, f)));
  }

  // ----- counts that need no comparison -----
  function habits(games){
    const h = {n:games.length}, F = games.map(g => [g, facts(g)]);
    const lost = F.filter(([g]) => g.res === 'l'), won = F.filter(([g]) => g.res === 'w');
    h.lost = lost.length; h.won = won.length;
    h.lostOnTime = lost.filter(([g]) => /time/i.test(g.end || '')).length;
    h.lostByMate = lost.filter(([g, f]) => f.mate).length;
    h.backRank = lost.filter(([g, f]) => f.corridor).length;
    h.lostResign = lost.filter(([g]) => /resign/i.test(g.end || '')).length;
    h.quickLoss = lost.filter(([g, f]) => f.moves <= 20).length;
    const lead = F.filter(([g, f]) => f.lead >= 3); h.leads = lead.length; h.leadsKept = lead.filter(([g]) => g.res === 'w').length;
    h.thrown = lead.filter(([g]) => g.res !== 'w').map(([g]) => g);
    const back = F.filter(([g, f]) => f.behind >= 3); h.behind = back.length; h.saved = back.filter(([g]) => g.res !== 'l').length; h.turned = back.filter(([g]) => g.res === 'w').length;
    h.aheadOnTime = lost.filter(([g, f]) => /time/i.test(g.end || '') && f.balance >= 3).length;
    const timed = F.filter(([g, f]) => f.spent); h.timed = timed.length; h.low = timed.filter(([g, f]) => f.low).length;
    h.pace = [0, 1, 2].map(i => { const s = timed.reduce((a, [g, f]) => a + f.spent[i], 0), c = timed.reduce((a, [g, f]) => a + f.count[i], 0); return c >= 20 ? s / c : null; });
    const ev = F.filter(([g, f]) => f.lost); h.checked = ev.length;
    h.loss = [0, 1, 2].map(i => { const s = ev.reduce((a, [g, f]) => a + f.seen[i], 0); return s >= 40 ? {avg:ev.reduce((a, [g, f]) => a + f.lost[i], 0) / s, blunders:ev.reduce((a, [g, f]) => a + f.blunders[i], 0), moves:s} : null; });
    const acc = games.filter(g => g.acc > 0); h.acc = acc.length >= 5 ? {avg:acc.reduce((a, g) => a + g.acc, 0) / acc.length, n:acc.length} : null;
    const castle = F.filter(([g, f]) => f.moves >= 15); h.castleN = castle.length; h.castleShort = castle.filter(([g, f]) => f.castle === 'K').length; h.castleLong = castle.filter(([g, f]) => f.castle === 'Q').length;
    const m = castle.map(([g, f]) => f.castleMove).filter(Boolean).sort((a, b) => a - b); h.castleMove = m.length >= 10 ? m[m.length >> 1] : null;
    let w = 0, l = 0; h.bestRun = h.worstRun = 0;
    for (const g of games.slice().sort((a, b) => a.t - b.t)){ w = g.res === 'w' ? w + 1 : 0; l = g.res === 'l' ? l + 1 : 0; h.bestRun = Math.max(h.bestRun, w); h.worstRun = Math.max(h.worstRun, l); }
    const rated = games.filter(g => g.mine && g.theirs);
    h.bestWin = rated.filter(g => g.res === 'w').sort((a, b) => b.theirs - a.theirs)[0] || null;
    h.worstLoss = rated.filter(g => g.res === 'l' && g.theirs < g.mine).sort((a, b) => (a.theirs - a.mine) - (b.theirs - b.mine))[0] || null;
    return h;
  }

  // ----- the move tree: what they play, and how it goes -----
  function tree(games, color, depth = 16){
    const root = {san:'', games:[], kids:new Map(), ply:0};
    for (const g of games){
      if (g.color !== color) continue;
      let n = root; n.games.push(g);
      for (const s of facts(g).san.slice(0, depth)){
        const k = s.replace(/[+#]/g, '');
        if (!n.kids.has(k)) n.kids.set(k, {san:k, games:[], kids:new Map(), ply:n.ply + 1, up:n});
        n = n.kids.get(k); n.games.push(g);
      }
    }
    return root;
  }
  const kids = n => [...n.kids.values()].sort((a, b) => b.games.length - a.games.length);
  const line = n => { const out = []; for (; n && n.up; n = n.up) out.unshift(n.san); return out; };
  const lineText = l => l.map((m, i) => (i % 2 ? '' : i / 2 + 1 + '. ') + m).join(' ');

  // ----- how to beat them -----
  // For each color: the line that costs them the most, where the last choice is ours. Then the kind of game to steer for.
  function weakLine(games, color){   // color = the one they play
    const root = tree(games, color, 8), all = root.games, found = [];
    const visit = n => {
      for (const k of n.kids.values()){
        if (k.games.length < 8) continue;
        const ours = (k.ply % 2 === 1) === (color === 'b');   // the opponent of a Black player makes the odd moves
        if (ours){ const c = compare(k.games, all.filter(g => !k.games.includes(g))); if (c && c.gap < 0 && holds(c, HINT)) found.push({node:k, line:line(k), c}); }
        visit(k);
      }
    };
    visit(root);
    // two lines through the same games say the same thing: keep the surest
    return found.sort((a, b) => a.c.z - b.c.z).filter((x, i, l) => !l.slice(0, i).some(y => lineText(x.line).startsWith(lineText(y.line)) || lineText(y.line).startsWith(lineText(x.line)))).slice(0, 2);
  }
  const usual = (games, color) => {   // what they nearly always play, so you can prepare for it
    const out = []; let n = tree(games, color, 10);
    if (n.games.length < 10) return null;
    while (n.kids.size && out.length < 8){
      const k = kids(n)[0], theirs = (k.ply % 2 === 1) === (color === 'w');
      if (k.games.length < 6) break;
      if (theirs) out.push({line:line(k), share:k.games.length / n.games.length, n:n.games.length});
      n = k;
    }
    return out;
  };
  function plan(games, opt = {}){
    const all = findings(games, {you:opt.you, hints:true}).filter(f => !['opening', 'color', 'when'].includes(f.area) || f.sure !== 'hint');
    const best = (good, areas) => all.filter(f => f.good === good && areas.includes(f.area));
    const steer = ['queens', 'length', 'endgame', 'king', 'clock'];
    return {
      asWhite:{lines:weakLine(games, 'b'), usual:usual(games, 'b'), n:games.filter(g => g.color === 'b').length},   // you have White, so they are Black
      asBlack:{lines:weakLine(games, 'w'), usual:usual(games, 'w'), n:games.filter(g => g.color === 'w').length},
      steer:best(false, steer).slice(0, 4), avoid:best(true, steer).slice(0, 3), when:best(false, ['mood', 'when']).slice(0, 2), habits:habits(games)
    };
  }

  const api = {read, walk, facts, tally, compare, group, sessions, findings, habits, tree, kids, line, lineText, plan, elo, pct, say, untimed,
    by:{strength, length, hour, day, castled, sides, queens, mood, stamina, clock, ends}};
  globalThis.LookupScan = api;
})();
