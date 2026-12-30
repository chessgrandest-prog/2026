// The Stats part of your profile: your own games in the same report as the player lookup (player-report.js),
// with games against people and games against bots kept apart, and the full history as it always was.
//   People: games the server has confirmed (accounts/lookup.js), plus games with friends who have no account, from this device.
//   Bots: only saved in the history on this device, which is synced with the account and holds the newest KEEP_GAMES games.
(() => {
  'use strict';
  const D = window.LookupData, L = window.LookupScan, {h, btn, num, plural, date, speedName, ORDER, card} = PlayerReport;
  const view = $('stView'), log = $('stLog'), box = histDlg.querySelector('.box');
  const who = () => acctName(), note = t => h('p', 'luNote', t);
  const isOpen = () => !histDlg.hidden;

  // ----- a saved game, in the form the report reads -----
  const known = new Map();
  function fromHistory(r){
    if (r.v || !r.you || !r.pgn || !['1-0', '0-1', '1/2-1/2'].includes(r.result) || /^\[FEN /m.test(r.pgn)) return null;   // variants, two players on one screen, custom positions
    if (known.has(r.id)) return known.get(r.id);
    const tc = r.tc && r.tc.min ? r.tc.min * 60 + (r.tc.inc ? '+' + r.tc.inc : '') : '-', clk = r.clk || [];
    const moves = L.lineText(L.read(r.pgn).san.map((m, i) => clk[i] == null ? m : m + ' ' + clkTag(clk[i])));
    const g = {color:r.you, res:r.result === '1/2-1/2' ? 'd' : (r.result === '1-0') === (r.you === 'w') ? 'w' : 'l', mine:null, theirs:null,
      opp:r.opp.replace(/^Computer \((\w+).*\)$/, 'Computer ($1)'), speed:classOfTC(r.tc), t:r.t, opening:'Unknown', full:'Unknown', acc:0,   // "Adaptive (~1234)" is one bot, whatever its level was
      end:r.how || (/#\s*(1-0|0-1)\s*$/.test(r.pgn) ? 'checkmate' : 'other'),
      pgn:`[Event "Blunderland game"]\n[Date "${new Date(r.t).toISOString().slice(0, 10).replace(/-/g, '.')}"]\n[White "${r.white}"]\n[Black "${r.black}"]\n[Result "${r.result}"]\n[TimeControl "${tc}"]\n\n${moves} ${r.result}\n`};
    known.set(r.id, g);
    return g;
  }
  async function history(mode, want = () => true){
    const list = lsGet(GAMES_KEY, []).filter(r => r.mode === mode && want(r)).map(fromHistory).filter(Boolean);
    await D.nameOpenings(list);
    return list;
  }

  // ----- what the engine found is kept on this device, because it takes minutes -----
  const keyOf = p => 'blunderland.stats.' + (p.user || '').toLowerCase() + (p.bots ? '.bots' : '.people');
  const keep = p => { try { localStorage.setItem(keyOf(p), JSON.stringify({miss:p.miss, scout:p.scout})); } catch (e) {} };
  const kept = p => { try { return JSON.parse(localStorage.getItem(keyOf(p))) || {}; } catch (e) { return {}; } };
  const player = (user, more) => { const p = {...D.start('bl', user), all:true, ...more}; return Object.assign(p, kept(p)); };

  // ----- leaving for another part of the site -----
  function leave(where){ histDlg.hidden = true; window.history.pushState(null, '', '#' + where); dispatchEvent(new PopStateEvent('popstate')); }
  const go = (page, old) => window.blGo ? (histDlg.hidden = true, window.blGo(page)) : leave(old);
  const theme = t => { if (!window.blPuzzlePage) return leave('puzzles'); histDlg.hidden = true; window.blPuzzlePage.practice(t); };

  // ----- the top: three piles of games -----
  let pile = 'people', ratings = {}, best = {}, problem = '', loading = false;
  const picks = h('div', 'stPick'), status = h('p', 'luNote'); status.setAttribute('role', 'status');
  picks.setAttribute('role', 'group'); picks.setAttribute('aria-label', 'Which games');
  const make = (id, tabs) => {
    const root = h('div'), top = h('div', 'luTop');
    const V = PlayerReport({root, top, tabs, scroller:box, stick:0, save:async p => keep(p), visible:() => isOpen() && pile === id, leave,
      drawTop:() => drawTop(V, top), before:(tab, put) => tab === 'overview' && put(h('div', 'luTwo', lately(V), work(V)), progress(V.player.bots)), after:(tab, put) => tab === 'weaknesses' && put(gaps(V)), empty,
      tools(kids){ if (!V.player.all){ const b = btn('Load 1,000 more', () => more(1000)); b.disabled = loading; kids.push(b); } }});
    return Object.assign(V, {root});
  };
  const TABS = [['overview', 'Overview'], ['openings', 'Openings'], ['games', 'Games'], ['weaknesses', 'Weaknesses'], ['beat', 'How people beat you'], ['bot', 'Play your bot']];
  const V = {people:make('people', TABS), bots:make('bots', TABS.filter(t => t[0] !== 'beat'))};
  // ----- your friends see the people part on your profile, unless you turn that off -----
  const shareText = h('small'), shareBox = h('input'), share = h('label', 'luSwitch stShare', shareBox, h('span', '', h('b', '', 'Show these stats on my profile'), shareText));
  shareBox.type = 'checkbox'; share.hidden = true;
  let shareFor = '';
  async function drawShare(){
    const me = who();
    if (shareFor !== me){ shareFor = ''; share.hidden = true; }
    if (!me) return;
    try {
      const r = await D.api('/api/lookup');
      if (me !== who()) return;
      shareFor = me; shareBox.checked = r.stats && r.on; shareBox.disabled = !r.on; share.hidden = pile !== 'people';
      shareText.textContent = r.on ? 'Your friends can see them. Games against bots, puzzle details and what the engine found for you stay private. Player lookup has its own switch, in Friends.'
        : 'You are hidden from Player lookup, so nobody sees these. You can change that in Friends.';
    } catch (e) { share.hidden = true; }
  }
  shareBox.onchange = async () => {
    const on = shareBox.checked; shareBox.disabled = true;
    try { await D.api('/api/lookup', 'POST', {stats:on}); toast(on ? 'Your friends can see your stats.' : 'Your stats are hidden from your profile. Your secrets are safe.'); }
    catch (e) { shareBox.checked = !on; toast('Could not change that. Try again.'); }
    shareBox.disabled = false;
  };
  view.append(picks, status, share, V.people.root, V.bots.root);

  function drawPicks(){
    const n = id => V[id].player ? V[id].player.games.length : null, all = {people:'Against people', bots:'Against bots', log:'Full history'};
    picks.replaceChildren(...Object.entries(all).map(([id, t]) => {
      const b = btn([t, id !== 'log' && n(id) != null ? h('small', '', num(n(id))) : null].filter(Boolean), () => { choose(id); picks.querySelector('[aria-pressed=true]').focus(); });
      b.setAttribute('aria-pressed', id === pile); return b;
    }));
    status.textContent = pile === 'log' ? 'Every finished game, also variants, Puzzle Battles and games on one screen.' : pile === 'people' ? problem : '';
    status.hidden = !status.textContent;
  }
  function choose(id){
    if (V[pile]) V[pile].stop();
    pile = id;
    for (const k of ['people', 'bots']) V[k].root.hidden = k !== id;
    log.hidden = id !== 'log'; share.hidden = id !== 'people' || !shareFor;
    drawPicks();
    if (V[id] && V[id].player) V[id].refresh();   // graphs are drawn to fit, so only once they can be seen
  }
  function drawTop(V, top){
    const p = V.player, t = L.tally(V.games), tiles = [];
    if (!p.bots) for (const k of Object.keys(OL_NAMES).filter(k => ratings[k]).sort((a, b) => ratings[b].n - ratings[a].n)){
      const r = ratings[k];
      tiles.push(h('div', '', h('span', '', OL_NAMES[k]), h('b', '', num(r.r) + (r.n < 5 ? '?' : '')), h('small', '', (best[k] > r.r ? 'best ' + num(best[k]) + ' \u00B7 ' : '') + plural(r.n, 'game'))));
    }
    top.replaceChildren(h('div', 'luRatings', tiles),
      !p.games.length ? '' : h('div', 'luRecord', h('p', '', h('b', '', plural(t.n, 'game')), `: ${num(t.w)} won, ${num(t.d)} drawn, ${num(t.l)} lost`, V.filtered ? ' (with the filters below)' : ''), t.n ? V.wdl(t) : null),
      h('div', 'luActs', btn('Puzzle stats', () => go('puzzle-stats', 'puzzles'))));
  }
  function empty(p){
    const play = p.bots ? ['No finished standard games against bots yet. They are waiting, and they have no feelings to hurt.', 'Play a bot'] : ['No finished standard games against people yet. Win one, or lose one. The graphs like both.', 'Play online'];
    return [note(play[0]), btn(play[1], () => leave('play')), !p.bots && !who() ? btn('Sign in', () => { histDlg.hidden = true; $('acctBtn').click(); }) : null, saved(p.bots).length ? progress(p.bots) : null];
  }

  // ----- lately: the last 20 games against the ones before -----
  function lately(V){
    const G = V.games, last = G.slice(0, 20), rest = G.slice(20), t = L.tally(last), out = [];
    let run = 1; while (run < G.length && G[run].res === G[0].res) run++;
    const row = h('div', 'stRun', last.slice().reverse().map(g => { const i = h('i', g.res, {w:'W', d:'D', l:'L'}[g.res]); i.title = `${g.opp}, ${date(g.t)}`; return i; }));
    row.setAttribute('role', 'img'); row.setAttribute('aria-label', `Last ${last.length} games, oldest first: ${t.w} won, ${t.d} drawn, ${t.l} lost`);
    if (rest.length >= 20){
      const c = L.compare(last, rest), sure = c && Math.abs(c.z) >= 2;
      out.push(`You score ${L.pct(t.score)} in your last 20 games and ${L.pct(L.tally(rest).score)} in the ${num(rest.length)} before them. ` + (sure ? (c.gap > 0 ? 'That looks like real progress.' : 'That looks like a real slump. Take a walk.') : 'That gap can still be plain luck.'));
    } else out.push(`You score ${L.pct(t.score)} in ${last.length < 20 ? 'these' : 'your last'} ${plural(last.length, 'game')}.`);
    if (run >= 3) out.push(`${run} ${{w:'wins', d:'draws', l:'losses'}[G[0].res]} in a row right now.${G[0].res === 'l' ? ' It can only go up. Probably.' : ''}`);
    const month = Date.now() - 30 * 864e5;
    for (const [s, l] of L.group(G.filter(g => g.mine && g.t >= month), g => g.speed)){
      const r = ratings[s], d = r && r.r - l[l.length - 1].mine;   // the rating now, against the one before the first game of these 30 days
      if (l.length >= 3 && r && d) out.push(`${speedName(s)} rating: ${d > 0 ? 'up' : 'down'} ${Math.abs(d)} in 30 days.`);
    }
    return card('Lately', row, h('ul', 'luFacts', out.map(x => h('li', '', x))));
  }

  // ----- accuracy and game rating over time, from the game reviews (blReview.save in game-review.js) -----
  const saved = bots => blReview.saved().filter(x => (x.m === 'cpu') === !!bots).sort((a, b) => a.t - b.t);
  const shown = {what:'a', speed:'all'}, SHOW = {a:['Accuracy', v => v.toFixed(1) + '%', [1, 2, 5, 10, 20, 25]], r:['Game rating', v => num(Math.round(v)), [50, 100, 200, 500, 1000]]};
  const mean = l => l.reduce((s, v) => s + v, 0) / l.length;
  function progress(bots){
    const every = saved(bots), out = card('Are you getting better?'), again = () => out.replaceWith(progress(bots));
    if (every.length < 3){
      out.append(note(`Every game of 8 moves or more that you finish or review from now on adds a point here: your accuracy and your game rating. ${every.length ? plural(every.length, 'game') + ' so far. ' : ''}It takes 3 to draw a line.`)); return out;
    }
    const speeds = [...L.group(every, x => x.s)].filter(x => x[1].length >= 3).map(x => x[0]).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    const speed = speeds.includes(shown.speed) ? shown.speed : 'all', all = speed === 'all' ? every : every.filter(x => x.s === speed), [name, text, steps] = SHOW[shown.what], val = x => x[shown.what];
    const seg = h('div', 'luSeg'), pick = (label, on, fn) => { const b = btn(label, () => { fn(); again(); }); b.setAttribute('aria-pressed', on); seg.append(b); };
    for (const k in SHOW) pick(SHOW[k][0], shown.what === k, () => { shown.what = k; });
    if (speeds.length > 1){
      const s = h('select'); s.setAttribute('aria-label', 'Time control'); for (const [v, t] of [['all', 'All time controls'], ...speeds.map(x => [x, speedName(x)])]) s.add(new Option(t, v));
      s.value = speed; s.onchange = () => { shown.speed = s.value; again(); }; seg.append(s);
    }
    // one game says little, so the line is the average of the last ten
    const line = all.map((x, i) => mean(all.slice(Math.max(0, i - 9), i + 1).map(val))), last = all.slice(-10).map(val), rest = all.slice(0, -10).map(val), now = mean(last);
    let say = `Your last ${plural(last.length, 'game')}: ${text(now)} on average.`;
    if (rest.length >= 10){
      const was = mean(rest), sq = (l, m) => l.reduce((s, v) => s + (v - m) ** 2, 0) / (l.length - 1) / l.length, z = (now - was) / Math.sqrt(sq(last, now) + sq(rest, was) || 1e-9);
      say += ` The ${num(rest.length)} before them: ${text(was)}. ` + (Math.abs(z) < 2 ? 'That gap can still be plain luck.' : z > 0 ? 'That looks like real progress.' : 'That looks like a real slump. Take a walk.');
    } else say += ' After 20 games this can tell luck from progress.';
    const box = h('div', 'luGraph stProg'), H = 220, l = 50, r = 12, tp = 12, b = 26, ys = all.map(val);
    let lo = Math.min(...ys), hi = Math.max(...ys); const step = steps.find(s => (hi - lo) / s <= 4) || steps[steps.length - 1];
    lo = Math.floor(lo / step) * step; hi = Math.max(lo + step, Math.ceil(hi / step) * step);
    const draw = () => {
      const w = Math.max(280, box.clientWidth || 1000), X = i => l + 6 + (w - l - r - 12) * i / (all.length - 1), Y = v => tp + (H - tp - b) * (hi - v) / (hi - lo);
      let s = `<svg viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" aria-hidden="true">`;
      for (let v = lo; v <= hi; v += step) s += `<line class="grid" x1="${l}" x2="${w - r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${shown.what === 'a' ? v + '%' : num(v)}</text>`;
      s += `<text x="${l}" y="${H - 6}">${date(all[0].t)}</text><text x="${w - r}" y="${H - 6}" text-anchor="end">${date(all[all.length - 1].t)}</text>`;
      s += all.map((x, i) => `<circle class="game" cx="${X(i).toFixed(1)}" cy="${Y(val(x)).toFixed(1)}" r="4"/>`).join('') + `<path d="M${line.map((v, i) => X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join('L')}"/><line class="cross" y1="${tp}" y2="${H - b}" hidden/></svg>`;
      box.innerHTML = s;   // numbers and dates only
      const tip = h('div', 'luTip'), cross = box.querySelector('.cross'); tip.hidden = true; box.append(tip);
      box.onpointermove = e => {
        const at0 = box.getBoundingClientRect(), i = Math.max(0, Math.min(all.length - 1, Math.round(((e.clientX - at0.left) * (box.offsetWidth / at0.width || 1) - l - 6) / (w - l - r - 12) * (all.length - 1)))), x = X(i);
        cross.removeAttribute('hidden'); cross.setAttribute('x1', x); cross.setAttribute('x2', x);
        tip.replaceChildren(h('b', '', text(val(all[i]))), ' ' + date(all[i].t), h('br'), 'average ' + text(line[i])); tip.hidden = false; tip.style.left = Math.min(w - 150, Math.max(0, x - 75)) + 'px';
      };
      box.onpointerleave = () => { tip.hidden = true; cross.setAttribute('hidden', ''); };
    };
    out.append(seg, note(say), box, note(`Each dot is one game, oldest on the left. The line is the average of the last ten.${shown.what === 'r' ? ' The rating is a rough guess on Lichess\u2019s scale.' : ''}`),
      h('details', '', h('summary', '', 'Show as a table'), h('table', 'luTable', h('tr', '', h('th', '', 'Date'), h('th', '', 'Time control'), h('th', '', 'Accuracy'), h('th', '', 'Game rating')),
        all.slice(-50).reverse().map(x => h('tr', '', h('td', '', date(x.t)), h('td', '', speedName(x.s)), h('td', '', SHOW.a[1](x.a)), h('td', '', num(x.r)))))));
    requestAnimationFrame(draw);
    new ResizeObserver((e, o) => { if (!box.isConnected) return o.disconnect(); if (box.firstChild && +box.firstChild.getAttribute('width') !== Math.max(280, box.clientWidth)) draw(); }).observe(box);
    return out;
  }

  // ----- what to work on: the clearest problems, each with the place on this site to fix it -----
  function work(V){
    const G = V.games, x = L.habits(G), out = [], add = (text, why, label, fn) => out.push([text, why, label, fn]);
    const bad = L.findings(G, {you:true}).filter(f => !f.good), at = area => bad.find(f => f.area === area);
    const ids = new Set(G.map(D.gameKey)), miss = V.player.miss, seen = miss ? miss.checked.filter(k => ids.has(k)).length : 0;
    const kinds = [...L.group((miss ? miss.list : []).filter(m => ids.has(m.k)), m => ({hang:'free', missfree:'free', missmate:'mate', getmated:'mated'}[m.kind]))].sort((a, b) => b[1].length - a[1].length)[0];
    if (kinds && kinds[1].length >= 3){
      const [text, label, t] = {free:['Pieces left hanging', 'Practice hanging pieces', 'hangingPiece'], mate:['Missed checkmates', 'Practice checkmates', 'mateIn2'], mated:['Walking into checkmate', 'Practice defending', 'defensiveMove']}[kinds[0]];
      add(text, `${kinds[1].length} times in ${plural(seen, 'checked game')}.`, label, () => theme(t));
    }
    const o = at('opening'); if (o) add(o.opening ? `The ${o.opening} as ${o.color === 'w' ? 'White' : 'Black'}` : o.text, o.detail, 'Train openings', () => go('openings', 'train'));
    const e = at('endgame'); if (e) add(e.text, e.detail, 'Train endgames', () => go('endgames', 'train'));
    if (x.backRank >= 3) add('Your back rank', `You got mated there ${x.backRank} times. Give the king a window.`, 'Practice back rank mates', () => theme('backRankMate'));
    if (x.leads >= 10 && x.leadsKept / x.leads < .75) add('Winning won games', `You were 3 or more points of material ahead in ${x.leads} games and won ${x.leadsKept} of them.`, 'Train endgames', () => go('endgames', 'train'));
    if (x.lost >= 10 && x.lostOnTime / x.lost >= .25) add('The clock', `${x.lostOnTime} of your ${x.lost} losses were on time. Try a game with extra seconds per move.`, 'Play', () => leave('play'));
    if (seen < 10 && G.length > seen) add('Your blunders', 'The engine can go through ten games and show the moves that hurt the most.', 'Check my games', () => V.setTab('weaknesses'));
    return card('What to work on', out.length ? out.slice(0, 3).map(([text, why, label, fn]) => h('div', 'stWork', h('div', '', h('b', '', text), h('p', '', why)), btn(label, fn))) : note('Nothing stands out. Suspiciously decent.'));
  }

  // ----- what older games lack -----
  function gaps(V){
    const p = V.player, G = p.games, clocks = G.filter(g => !L.untimed(g) && !/%clk/.test(g.pgn)).length, ends = G.filter(g => g.end === 'other').length, out = [];
    if (clocks) out.push(`${plural(clocks, 'game')} with a clock ${clocks === 1 ? 'has' : 'have'} no move times, so ${clocks === 1 ? 'it is' : 'they are'} not in the numbers about speed and time trouble.`);
    if (ends) out.push(`For ${plural(ends, 'game')} it is not known how ${ends === 1 ? 'it' : 'they'} ended.`);
    if (out.length) out.push('Blunderland did not save this before. New games have it.');
    if (p.bots){
      const saved = lsGet(GAMES_KEY, []), left = saved.filter(r => r.mode === 'cpu').length - G.length;
      if (left > 0) out.push(`Left out: ${plural(left, 'game')} with a variant, a custom position or no result. See Full history.`);
      if (saved.length >= KEEP_GAMES) out.push(`Only your newest ${KEEP_GAMES} saved games are kept, bots and everything else together.`);
    }
    return out.length ? note(out.join(' ')) : null;
  }

  // ----- getting the games -----
  let turn = 0;
  const keysOf = p => new Set(p.games.map(D.gameKey));
  async function people(){
    const me = who(), my = ++turn, old = V.people.player && V.people.player.user === me ? V.people.player : null, p = player(me, {all:false});
    const late = () => my !== turn;
    if (!me){ ratings = {}; best = {}; Object.assign(p, {all:true, games:await history('net')}); if (!late()) done(p, 'You are signed out, so this only counts the online games saved on this device.'); return; }
    loading = true; problem = old ? '' : 'Getting your games\u2026'; drawPicks();
    let why = '';
    try {
      const r = await D.api('/api/games/history');
      if (late()) return;
      ratings = r.ratings; best = Object.fromEntries(Object.entries(r.history).map(([k, l]) => [k, Math.max(...l)]));
      await D.load(p, 1);   // one page is enough when you were here before
      if (old && p.games.some(g => keysOf(old).has(D.gameKey(g)))){ const have = keysOf(p); p.games.push(...old.games.filter(g => !have.has(D.gameKey(g)))); p.games.sort((a, b) => b.t - a.t); p.next = old.next; p.all = old.all; }
      else if (!p.all) await D.load(p, 900, {say:t => { if (!late()){ problem = t; drawPicks(); } }});
    } catch (e) { why = e.status === 401 ? 'Your session ended. Sign in again to see all your games.' : 'Could not get your games from the server, so this only counts the ones saved on this device.'; }
    if (late()) return;
    const extra = await history('net', why ? undefined : r => r.opp === 'Online friend');   // friends without an account: the server never hears about those games
    if (late()) return;
    if (why && old) p.games = old.games;
    const have = keysOf(p); p.games = [...p.games, ...extra.filter(g => !have.has(D.gameKey(g)))].sort((a, b) => b.t - a.t);
    if (why) p.all = true;
    done(p, why);
  }
  function done(p, text){ loading = false; problem = text; fill('people', p); }
  async function more(n){
    const p = V.people.player, my = ++turn; loading = true; V.people.controls();
    try { await D.load(p, n, {say:t => { if (my === turn){ problem = t; drawPicks(); } }}); problem = ''; } catch (e) { problem = 'Could not load more. Try again.'; }
    if (my !== turn) return;
    loading = false; drawPicks(); if (V.people.player === p) V.people.refresh();
  }
  function fill(id, p){
    const v = V[id], old = v.player, same = old && old.user === p.user, mark = JSON.stringify(saved(p.bots));
    if (same && old.games.length === p.games.length && old.all === p.all && D.gameKey(old.games[0] || {}) === D.gameKey(p.games[0] || {}) && v.reviews === mark){ if (pile === id) v.refreshTop(); drawPicks(); return; }   // nothing new: leave the page as you left it
    v.reviews = mark; v.show(p, true, same); drawPicks();
  }
  async function bots(){ fill('bots', player(who(), {bots:true, games:(await history('cpu')).sort((a, b) => b.t - a.t)})); }

  function open(at){
    if (at) pile = at;
    box.style.setProperty('--stPad', getComputedStyle(box).paddingTop);
    if (V[pile] && V[pile].player && V[pile].player.user !== who()) for (const v of Object.values(V)) v.clear();   // someone else signed in
    people(); bots(); choose(pile); drawShare();
  }
  new MutationObserver(() => { if (histDlg.hidden) Object.values(V).forEach(v => v.stop()); }).observe(histDlg, {attributes:true, attributeFilter:['hidden']});

  // ----- the same report on a friend's profile. The server says whether they show it (statsShown in accounts/lookup.js) -----
  const prBox = $('prDlg').querySelector('.box'), full = $('prFull'), fTop = h('div', 'luTop'), fNote = note(''), fRoot = h('div');
  let fTurn = 0, fBusy = false;
  const FR = PlayerReport({root:fRoot, top:fTop, scroller:prBox, stick:0, save:async () => {}, visible:() => !$('prDlg').hidden,
    tabs:[['overview', 'Overview'], ['openings', 'Openings'], ['games', 'Games'], ['weaknesses', 'Weaknesses'], ['beat', 'How to beat them'], ['bot', 'Play their bot']],
    leave(where){ friend(null); $('prDlg').hidden = true; window.history.pushState(null, '', '#' + where); dispatchEvent(new PopStateEvent('popstate')); },
    drawTop(){ const t = L.tally(FR.games); fTop.replaceChildren(h('div', 'luRecord', h('p', '', h('b', '', plural(t.n, 'standard game')), `: ${num(t.w)} won, ${num(t.d)} drawn, ${num(t.l)} lost`, FR.filtered ? ' (with the filters below)' : ''), t.n ? FR.wdl(t) : '')); },
    tools(kids){ if (!FR.player.all){ const b = btn('Load 300 more', () => load(FR.player)); b.disabled = fBusy; kids.push(b); } }});
  full.append(h('h3', 'meTitle', 'Full stats'), fNote, fRoot);
  async function load(p){
    const my = ++fTurn, first = !p.games.length; let text = '';
    fBusy = true; fNote.textContent = 'Getting games\u2026'; if (!first) FR.controls();
    try { await D.load(p, D.STEP); } catch (e) { text = 'Could not load the games. Try again later.'; }
    if (my !== fTurn) return;
    fBusy = false; fNote.textContent = text || (p.games.length ? '' : 'No finished standard games against people yet.');
    fRoot.hidden = !p.games.length;
    if (p.games.length) first ? FR.show(p, false) : FR.refresh();
  }
  function friend(name){   // null = nothing to show
    fTurn++; FR.stop(); full.hidden = !name; fRoot.hidden = true; fNote.textContent = '';
    if (!name) return;
    prBox.style.setProperty('--stPad', getComputedStyle(prBox).paddingTop);
    load(D.start('bl', name));
  }
  new MutationObserver(() => { if ($('prDlg').hidden) friend(null); }).observe($('prDlg'), {attributes:true, attributeFilter:['hidden']});
  window.blStats = {open, friend};
})();
