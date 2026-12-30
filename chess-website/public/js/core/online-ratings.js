// ----- online games and ratings (kept on the account, confirmed by both players) -----
const OL_NAMES = {bullet:'Bullet', blitz:'Blitz', rapid:'Rapid', classical:'Classical', battle:'Puzzle Battle', fps:'Blunderground'};
for (const [k, n] of Object.entries({...VARS, ...ALT})) if (k !== 'std') OL_NAMES['v_' + k] = n;
const OL_CASUAL = {v_odds:'Odds game', v_army:'Build your army', v_slow:'Take your time'};   // never rated, so not in the lists of ratings
function h2hText(h, name){
  const parts = [['chess', 'chess'], ['battle', 'battles'], ['fps', 'Blunderground']].filter(([k]) => h[k] && h[k].w + h[k].d + h[k].l)
    .map(([k, lab]) => `${lab} ${h[k].w} won \u00B7 ${h[k].d} drawn \u00B7 ${h[k].l} lost`);
  return parts.length ? 'You against ' + name + ': ' + parts.join('; ') : 'No confirmed games against ' + name + ' yet.';
}
const placeName = n => ['1st', '2nd', '3rd', '4th'][n - 1] || '';
const olS = {name:'', games:[], opps:new Set(), more:false, busy:false};
async function olLoad(more){
  const note = $('olNote'), box = $('olBox');
  if (!acctName() || !window.__acct){
    box.hidden = true; note.hidden = false;
    note.textContent = 'Sign in to get a rating and a history of your online games. Both players need to be signed in, and a game counts once you both report the same result.';
    return;
  }
  if (olS.busy) return; olS.busy = true;
  try {
    const q = '/api/games?limit=30' + (olS.name ? '&with=' + encodeURIComponent(olS.name) : '') + (more && olS.games.length ? '&before=' + olS.games[olS.games.length - 1].t : '');
    const r = await window.__acct.api(q);
    olS.games = more ? olS.games.concat(r.games) : r.games;
    olS.more = r.games.length === 30;
    if (!olS.name) for (const g of olS.games) olS.opps.add(g.opp);
    note.hidden = true; box.hidden = false; olDraw(r);
  } catch (e) {
    box.hidden = true; note.hidden = false;
    note.textContent = e.status ? e.message : 'Could not reach the server, so your online games are not shown right now.';
  }
  olS.busy = false;
}
function olDraw(r){
  const rg = $('olRatings'); rg.innerHTML = '';
  const have = Object.keys(OL_NAMES).filter(k => r.ratings && r.ratings[k]);
  for (const k of have){
    const c = document.createElement('div'); c.className = 'stat';
    const b = document.createElement('b'); b.textContent = String(r.ratings[k].r);
    const sp = document.createElement('span'); sp.textContent = OL_NAMES[k] + ' (' + r.ratings[k].n + ')';
    c.append(b, sp); rg.appendChild(c);
  }
  rg.hidden = !have.length;
  const sel = $('olWith'), keep = olS.name;
  sel.innerHTML = ''; sel.add(new Option('Everyone', ''));
  for (const n of [...olS.opps].sort((a, b) => a.localeCompare(b))) sel.add(new Option(n, n));
  sel.value = keep;
  $('olH2h').textContent = r.h2h ? h2hText(r.h2h, olS.name) : '';
  const list = $('olList'); list.innerHTML = '';
  if (!olS.games.length){
    const e = document.createElement('div'); e.className = 'histEmpty';
    e.textContent = 'Online games show up here once both players have reported the result.'; list.appendChild(e);
  }
  for (const g of olS.games){
    const row = document.createElement('div'); row.className = 'histRow';
    const left = document.createElement('div');
    const t1 = document.createElement('div'); t1.textContent = 'vs ' + g.opp + ' \u00B7 ' + (OL_NAMES[g.cls] || OL_CASUAL[g.cls] || 'Untimed');
    const t2 = document.createElement('div'); t2.className = 'meta';
    const bits = [new Date(g.t).toLocaleDateString()];
    if (g.kind === 'chess') bits.push(...(g.cls === 'v_slow' ? [] : [tcLabel(g.tc)]), Math.ceil(g.plies / 2) + ' moves');
    if (g.status === 'pending') bits.push(g.kind === 'fourp' ? 'waiting for the other players to report' : 'waiting for your opponent to report');
    else if (g.status === 'disputed') bits.push('results did not match, not counted');
    else if (!g.rated) bits.push('not rated');
    t2.textContent = bits.join(' \u00B7 ');
    left.append(t1, t2);
    const res = document.createElement('div'); res.className = 'res';
    if (g.outcome){
      res.textContent = g.place ? placeName(g.place) : g.outcome === 'win' ? 'Won' : g.outcome === 'loss' ? 'Lost' : 'Draw';
      res.classList.add(g.outcome === 'win' ? 'w' : g.outcome === 'loss' ? 'l' : 'd');
      if (g.rated && g.before != null && g.after != null){
        const d = g.after - g.before, sm = document.createElement('small'); sm.textContent = (d > 0 ? '+' : '') + d + ' \u2192 ' + g.after; res.appendChild(sm);
      }
    } else { res.textContent = g.status === 'pending' ? 'Pending' : 'Disputed'; res.classList.add('p'); }
    row.append(left, res);
    if (g.kind === 'chess' && (!g.cls.startsWith('v_') || OL_CASUAL[g.cls])){
      const ra = document.createElement('div'); ra.className = 'ra';
      for (const [lab, act] of [['Analyze', 'an'], ['Copy PGN', 'cp']]){
        const b = document.createElement('button'); b.textContent = lab; b.dataset.act = act; b.dataset.gid = g.gid; ra.appendChild(b);
      }
      row.appendChild(ra);
    }
    list.appendChild(row);
  }
  $('olMore').hidden = !olS.more;
}
$('olWith').onchange = () => { olS.name = $('olWith').value; olS.games = []; olLoad(false); };
$('olMore').onclick = () => olLoad(true);
$('olList').addEventListener('click', async e => {
  const b = e.target.closest ? e.target.closest('button') : null;
  if (!b || !b.dataset.gid) return;
  const g = olS.games.find(x => x.gid === b.dataset.gid); if (!g) return;
  try {
    const r = await window.__acct.api('/api/games/' + encodeURIComponent(g.gid));
    if (!r.pgn){ toast('That game has no moves saved.'); return; }
    if (b.dataset.act === 'cp') copyText(r.pgn, 'PGN copied.');
    else analyzeRecord({pgn:r.pgn, you:g.color, tc:g.tc, own:{t:g.t, m:'net'}});
  } catch (x) { toast(x.status ? x.message : 'Could not reach the server.'); }
});
function openHist(at){   // at 'log': straight to the full history
  renderHist(); histDlg.hidden = false; olS.name = ''; olS.games = []; olLoad(false); flushReports(); window.blStats?.open(at === 'log' ? at : ''); }
$('statsBtn').onclick = openHist;
$('histClose').onclick = () => { histDlg.hidden = true; };
histDlg.addEventListener('click', e => { if (e.target === histDlg) histDlg.hidden = true; });
$('histList').addEventListener('click', e => {
  const b = e.target.closest ? e.target.closest('button') : null;
  if (!b) return;
  const g = lsGet(GAMES_KEY, []), rec = g.find(x => x.id === b.dataset.id);
  if (!rec) return;
  if (b.dataset.act === 'an') analyzeRecord(rec);
  else if (b.dataset.act === 'rp') replayRecord(rec);
  else if (b.dataset.act === 'cp') copyText(rec.pgn, 'PGN copied.');
  else if (b.dataset.act === 'del'){ lsSet(GAMES_KEY, g.filter(x => x.id !== rec.id)); renderHist(); }
});
$('histExport').onclick = () => {
  const g = lsGet(GAMES_KEY, []).filter(x => x.pgn);
  if (!g.length){ toast('There are no games to copy yet.'); return; }
  copyText(g.map(x => x.pgn).join('\n'), `Copied ${g.length} games as PGN.`);
};
$('histClear').onclick = () => {
  if (!lsGet(GAMES_KEY, []).length) return;
  confirmDialog({title:'Clear your game history?', text:'This removes every saved game from this browser.', ok:'Clear it', danger:true})
    .then(ok => { if (ok){ lsDel(GAMES_KEY); renderHist(); } });
};

