// The match score: "You 3, Rocco 2" over the games you play in a row against the same opponent, or first to three, five or ten.
// It counts online games with their rematches, games against the computer and bot fights. A draw is half a point each.
// Kept in this tab only (sessionStorage). Online both players count for themselves, from the same results.
(() => {
  'use strict';
  const KEY = 'blunderland.match.scores', GOALS = [0, 3, 5, 10];
  let all = {}; try { all = JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) {}
  const keep = () => { try { const k = Object.keys(all); while (k.length > 20) delete all[k.shift()]; sessionStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {} };
  const B = () => window.blBots, tour = () => /^tour/.test(String(net && (net.gid || net.tour) || ''));
  // who is playing: { id, me, you: names, side: the color of the first one }, or null when nothing is counted
  function pair() {
    if (alt.on || replaying && replaying.seq === gameSeq || window.blOnTime?.on()) return null;
    if (B()?.fighting()) { const [a, b] = [B().fight.w, B().fight.b], first = a.id < b.id; return { id: 'fight ' + [a.id, b.id].sort().join(' '), me: (first ? a : b).name, you: (first ? b : a).name, side: first ? 'w' : 'b' }; }
    if (mode === 'cpu') { const n = cpuName(); return { id: 'cpu ' + acctName() + ' ' + (n === 'Computer' ? $('cpuKind').value === 'sf' ? levelSel.value : $('cpuKind').value : n), me: 'You', you: n, side: human }; }
    if (mode === 'net' && net && net.base && !tour()) return { id: 'net ' + net.base, me: 'You', you: cleanName(net.oppName) || 'Opponent', side: human };
    return null;
  }
  const half = n => (Math.floor(n) || (n % 1 ? '' : '0')) + (n % 1 ? '\u00BD' : '');
  const won = s => s.to && Math.max(s.a, s.b) >= s.to && s.a !== s.b;
  const get = p => p && (all[p.id] || (all[p.id] = { a: 0, b: 0, to: 0, n: 0 }));

  // ----- counting -----
  function count() {
    const p = pair(), res = resultTag(), s = p && all[p.id];
    if (p && res !== '*' && !(s && s.seq === gameSeq)) {
      if (s && won(s)) Object.assign(s, { a: 0, b: 0, n: 0 });   // the last match was over: this is the first game of a new one
      const t = get(p), v = res === '1/2-1/2' ? .5 : (res === '1-0') === (p.side === 'w') ? 1 : 0;
      t.a += v; t.b += 1 - v; t.n++; t.seq = gameSeq; keep();
    }
    marks();
  }
  const ended = onGameEnd; onGameEnd = function () { count(); return ended.apply(this, arguments); };
  for (const s of Object.values(all)) delete s.seq;   // the numbers start again with every visit

  // ----- on the name bars -----
  function marks() {
    const p = pair(), s = p && all[p.id], show = !!s && s.n > 0 && !(won(s) && !over);
    for (const el of [clockTop, clockBot]) {
      let m = el.querySelector('.ms'); if (!m) { m = document.createElement('span'); m.className = 'ms'; el.querySelector('.nm').after(m); }
      const mine = show && el.dataset.c === p.side, t = show ? half(mine ? s.a : s.b) : '';
      if (m.textContent !== t) m.textContent = t; if (m.hidden !== !show) m.hidden = !show;
      const l = show ? 'Match score: ' + words(p, s) : ''; if (m.title !== l) m.title = l;
    }
  }
  const words = (p, s) => p.me + ' ' + half(s.a) + ', ' + p.you + ' ' + half(s.b) + (s.to ? ' (first to ' + s.to + ')' : '');
  const clocks = renderClocks; renderClocks = function () { const r = clocks.apply(this, arguments); if (cur) marks(); return r; };

  // ----- on the card after a game -----
  const line = document.createElement('div'), text = document.createElement('b'), label = document.createElement('label'), pick = document.createElement('select');
  line.id = 'goMatch'; line.hidden = true; for (const g of GOALS) pick.add(new Option(g ? 'First to ' + g : 'No end in sight', g)); pick.setAttribute('aria-label', 'Length of the match');
  label.append(pick); line.append(text, label); $('goRate').after(line);
  function card() {
    const p = pair(), s = p && all[p.id]; line.hidden = !s || !s.n; if (line.hidden) return;
    const done = won(s), top = s.a > s.b ? p.me : p.you;
    text.textContent = done ? (top === 'You' ? 'You win' : top + ' wins') + ' the match, ' + half(Math.max(s.a, s.b)) + ' to ' + half(Math.min(s.a, s.b)) + '.' : p.me + ' ' + half(s.a) + ', ' + p.you + ' ' + half(s.b);
    pick.value = s.to;
  }
  pick.onchange = () => { const p = pair(); if (!p) return; get(p).to = +pick.value; keep(); card(); marks(); if (mode === 'net') try { net.conn.send({ t: 'match', to: +pick.value }); } catch (e) {} };
  const shown = showGameOver; showGameOver = function () { const r = shown.apply(this, arguments); card(); return r; };
  const extra = netExtras; netExtras = function (d) {   // the other player changed the length of the match
    if (d.t !== 'match') return extra.apply(this, arguments);
    const p = pair(), to = +d.to; if (!p || !GOALS.includes(to) || get(p).to === to) return;
    get(p).to = to; keep(); card(); marks(); toast(p.you + (to ? ' made it first to ' + to + '.' : ' made the match endless.'));
  };
  window.blMatchScore = { pair, count, card, get: () => { const p = pair(); return p && all[p.id] ? { ...p, ...all[p.id] } : null; } };
  marks();
})();
