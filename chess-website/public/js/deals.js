// Games that do not begin equal: odds (somebody gets a head start) and Build your army. The rules are in js/deal-rules.js, the builder is js/army.js.
// To the rest of the site such a game is a normal one that starts from its own position (customStart). This file remembers what that position was about,
// so a rematch gives the head start to the same person and not to the same color.
//   deal: { game: 'odds', give, clock, mine } or { game: 'army', points, my, their }, always from the side of the player on this page
//   (with two players on one screen: from White's). mine: the head start is for this player. clock: how many times as much time that is.
(() => {
  'use strict';
  const D = window.blDealRules, KEY = 'chessfile.deal', other = c => c === 'w' ? 'b' : 'w', STD = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const mates = fen => { const was = VAR; VAR = 'std'; try { const s = fromFen(fen); return genLegal0(s).some(m => { const n = makeMove0(s, m); return inCheck0(n) && !genLegal0(n).length; }); } finally { VAR = was; } };
  let deal = lsGet(KEY, null), hosting = null;   // hosting: what the next online game made here will be
  if (deal && (typeof deal.fen !== 'string' || !['odds', 'army'].includes(deal.game))) deal = null;
  const on = () => !!deal && !!customStart && customStart === deal.fen && mode !== 'ana';
  const lay = (d, color) => d.game === 'army' ? color === 'w' ? D.armies(d.my, d.their, mates) : D.armies(d.their, d.my, mates) : D.odds(d.give, d.mine ? color : other(color));
  function keep(d, color) { deal = d; if (d) { d.fen = lay(d, color); d.color = color; lsSet(KEY, d); } return d ? d.fen : null; }

  // ----- against the computer and on one screen -----
  // Every road to a new game ends in newGame: Rematch, another color, another clock. When the player changes color, the position is laid again.
  const fresh = newGame, side = pickSide;
  newGame = function () {
    hosting = null;
    if (!deal || !pendingStart || pendingStart !== deal.fen) return fresh.apply(this, arguments);
    const c = modeSel.value === 'cpu' ? side() : 'w'; if (c !== deal.color) pendingStart = keep({ ...deal }, c);
    pickSide = () => modeSel.value === 'cpu' ? c : side();
    try { return fresh.apply(this, arguments); } finally { pickSide = side; }
  };
  const wind = ckInit;
  ckInit = function () { const r = wind.apply(this, arguments); if (ck && on() && deal.clock > 1) ck[deal.mine ? deal.color : other(deal.color)] *= deal.clock; return r; };

  const who = { cpu: ['You', 'the computer'], two: ['White', 'Black'], net: ['You', ''] };
  function text(d = deal, m = mode) {   // a few words about a game: "Bert has no queen"
    if (d.game === 'army') return 'Build your army, ' + d.points + ' points';
    const [me, them] = who[m] || who.net, you = m !== 'two', opp = them || (net ? oppN() : 'the other one'), cap = s => s.replace(/^the /, 'The ');
    const [a, b] = d.mine ? [me, opp] : [opp, me], has = x => cap(x) + (you && x === me ? ' have ' : ' has '), starts = x => cap(x) + (you && x === me ? ' start ' : ' starts ');
    const piece = d.give === 'extra' ? starts(a) + 'with an extra queen' : d.give === 'none' ? '' : starts(b) + ({ pawn: 'a pawn down', knight: 'a knight down', rook: 'a rook down', queen: 'without a queen', both: 'without queen and rooks' })[d.give];
    const time = d.clock > 1 ? has(a) + (d.clock === 2 ? 'twice' : d.clock + ' times') + ' the time' : '';
    return [piece, time].filter(Boolean).join('. ');
  }
  const need = () => window.blLazy.need('army').catch(() => { toast('The army builder did not load. Check your connection and try again.', { ms: 5000 }); throw 0; });

  // What was picked on the Play page: set.deal is { game, give, clock, help: 'me' or 'them', points }
  async function play(set) {
    const p = set.deal, color = set.who === 'two' ? 'w' : set.side === 'r' ? Math.random() < .5 ? 'w' : 'b' : set.side, timed = set.tc !== '0|0';
    if (set.who === 'net') return window.blPlay.start(set, null, { host: p.game === 'army' ? { game: 'army', points: p.points } : { game: 'odds', give: p.give, clock: timed ? p.clock : 1, mine: p.help === 'me' } });
    let d;
    if (p.game === 'odds') d = { game: 'odds', give: p.give, clock: timed ? p.clock : 1, mine: p.help === 'me' };
    else {
      try { await need(); } catch (e) { return; }
      const two = set.who === 'two', my = await window.blArmy.open({ points: p.points, color, title: two ? 'White builds' : 'Build your army', note: two ? 'Black looks the other way.' : 'You play ' + (color === 'w' ? 'White' : 'Black') + '. The computer is shopping too, and you see its army when the game begins.', ok: two ? 'Done. Black\u2019s turn' : 'To battle' });
      if (!my) return;
      const their = two ? await window.blArmy.open({ points: p.points, color: 'b', title: 'Black builds', note: 'White looks the other way. No peeking.', fresh: true }) : D.random(p.points);
      if (!their) return;
      d = { game: 'army', points: p.points, my, their };
    }
    window.blPlay.start(set, null, { from: lay(d, color), side: color, before: () => keep(d, color) });
  }

  // ----- online -----
  // The host's hello carries the deal. Odds are laid out at once. For armies both players build at the same time: each first sends a fingerprint of the
  // finished army, and the army itself only after the other's fingerprint is in. So nobody can wait to see what the other one bought.
  const clean = d => !d || typeof d !== 'object' ? null : d.game === 'army' && D.POINTS.includes(d.points) ? { game: 'army', points: d.points }
    : d.game === 'odds' && Object.hasOwn(D.GIVE, d.give) && D.CLOCK.includes(d.clock) && typeof d.mine === 'boolean' ? { game: 'odds', give: d.give, clock: d.clock, mine: d.mine } : null;
  const print = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
  function board(d) {   // the game begins from this deal's position
    customStart = keep(d, human); customBase = fromFen(customStart); netReady = true; netNote = ''; net.building = null; net.lastRx = Date.now(); resetBoard(); setInfo('Connected. You play ' + colorName(human) + '.'); netBeat();
  }
  function begin(n) {   // both pages are connected (or want a rematch)
    if (n.deal.game === 'odds') { board({ ...n.deal }); toast(text() + '.', { ms: 5000 }); return; }
    const b = n.building = { n: n.n, salt: Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join(''), my: null, sent: false, hash: '', their: null }, late = n.early; n.early = null;
    customStart = customBase = null; netReady = false; netNote = 'Both of you are building an army.'; $('goDlg').hidden = true; resetBoard();
    const here = () => net === n && n.building === b;
    need().then(() => here() && window.blArmy.open({ points: n.deal.points, color: human, note: 'You play ' + colorName(human) + '. ' + oppN() + ' is building too. Neither of you sees the other army until both are done.', ok: 'I\u2019m ready', cancel: 'Leave the game', stay: true }), () => null).then(async my => {
      if (!here()) return;
      if (!my) return leave(n);
      b.my = my; netNote = 'Your army is ready. Waiting for ' + oppN() + '.'; setInfo(netNote); update();
      const hash = await print(b.salt + my); if (here()) { send(n, { hash }); b.sent = true; step(n); }
    });
    if (late) heard(late);
  }
  function leave(n) { if (net !== n) return; window.blArmy?.close(); netFail('You left before the battle.'); }
  const send = (n, d) => { try { n.conn.send({ t: 'deal', n: n.building.n, ...d }); } catch (e) {} };
  async function step(n) {
    const b = n.building; if (!b) return;
    if (b.sent && b.hash && !b.shown) { b.shown = true; send(n, { army: b.my, salt: b.salt }); }
    if (b.shown && b.their) board({ game: 'army', points: n.deal.points, my: b.my, their: b.their });
  }
  async function heard(d) {
    const n = net, b = n && n.building; if (!n || !n.deal || n.deal.game !== 'army') return;
    if (!b || d.n !== b.n) { if (d.n === (n.n || 1) + 1 || !b) n.early = d; return; }   // the other page can be a step ahead
    if (typeof d.hash === 'string' && !b.hash) { b.hash = d.hash; if (!b.my) window.blArmy?.say(oppN() + ' is ready and waiting. No pressure.'); step(n); }
    else if (typeof d.army === 'string' && b.hash && !b.their) {
      const ok = !D.problem(d.army, n.deal.points) && await print(String(d.salt) + d.army) === b.hash; if (net !== n || n.building !== b) return;
      if (!ok) return netFail('The other army broke the rules, so there is no battle.');
      b.their = d.army; step(n);
    }
  }

  window.blDeals = {
    on, text, play, now: () => on() ? deal : null, kind: () => on() || net && net.building ? (net && net.deal || deal).game : null,
    host: d => { hosting = clean(d); }, hosting: () => hosting,
    wire: d => d.game === 'odds' ? { ...d, mine: !d.mine } : d,   // the same deal, told to the other player
    clean, begin, heard, stop() { if (window.blArmy) window.blArmy.close(); },
    saved: () => on() ? { start: customStart, deal } : {},
    restore(sv, n) {   // back in an online game after the page was closed
      const d = sv.deal; if (!d || typeof d.fen !== 'string' || d.fen !== sv.start || !normFen(sv.start)) return;
      deal = d; lsSet(KEY, d); customStart = sv.start; customBase = fromFen(sv.start); n.deal = clean(d);
    }
  };
})();
