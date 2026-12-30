(() => {
  const $ = id => document.getElementById(id), top = $('blTop'), train = $('blTrain'), html = document.documentElement;
  // 'page' = a page that lies over the board and leaves the game alone. js/pages.js draws puzzles, endgames and openings.
  // The boards behind them have addresses of their own: #puzzle and #drill.
  const MODE = {play:'play', puzzle:'puz', train:'train', drill:'train', analysis:'ana', editor:'editor', game:'play', themes:'page', variants:'page', puzzles:'page', 'puzzle-stats':'page', 'puzzle-history':'page', 'puzzle-openings':'page', endgames:'page', openings:'page', tournaments:'page', slow:'page', fights:'page', winning:'page', 'knight-paths':'page', speedrun:'page', 'on-time':'page', rules:'page', 'what-now':'page', 'find-opening':'page', 'add-line':'page', draw:'page', build:'page', bughouse:'page', royale:'page'};
  const TAB = {play:0, game:0, puzzle:1, train:2, drill:2, analysis:3, editor:4}, UNDER = {game:'play', themes:'puzzles', puzzle:'puzzles', 'puzzle-stats':'puzzles', 'puzzle-history':'puzzles', 'puzzle-openings':'puzzles', editor:'analysis', drill:'train', endgames:'train', openings:'train', tournaments:'play', slow:'play', fights:'play', winning:'puzzles', 'knight-paths':'puzzles', speedrun:'train', 'on-time':'train', rules:'train', 'what-now':'train', 'find-opening':'train', 'add-line':'train', bughouse:'variants', royale:'puzzles'};
  const tabBtn = p => document.querySelectorAll('#modeTabs button')[TAB[p]];
  const cont = document.createElement('button'); cont.type = 'button'; cont.id = 'blCont'; cont.onclick = () => { go('drill'); trResume(); };
  train.insertBefore(cont, train.lastElementChild);
  const showTrain = on => { train.hidden = !on; html.classList.toggle('bltrain', on); cont.hidden = !TR.parked; cont.textContent = TR.parked ? 'Continue ' + TR.parked.name : ''; };
  const wide = () => matchMedia('(min-width:961px)').matches && html.dataset.ui === 'modern';
  const pages = () => { ['blLobby','blThemes','blVariants','blProfile','pgPuzzles','pgEndgames','pgOpenings','pgTours','pgSlow','pgFights','pgWinning','pgKnight','pgSpeed','pgOnTime','pgRules','pgNow','pgQuiz','pgLine','pgParty','pgDraw','pgBuild'].forEach(i => { if ($(i)) $(i).hidden = true; }); html.classList.remove('blpage'); };
  const open = id => { if (!$(id)) return; $(id).hidden = false; html.classList.add('blpage'); };
  let seen = false;   // has a board been opened in this visit? Until then there is nothing to go back to
  function go(page, push = true){
    const at = page, code = page.match(/^(tournaments|slow|bughouse|royale)=(.*)/); if (code) page = code[1];   // #tournaments=CODE is one tournament (js/tournaments.js), #slow=ID one game (js/slow.js), #bughouse=CODE one room (js/party.js)
    const was = TR.game; if (['game','puzzle','drill','analysis','editor'].includes(page)) seen = true;
    showTrain(false); pages(); window.blProfileClose?.();
    if (page === 'profile' && !wide()) {   // small screens have no Profile page: the account panel is the same thing
      if (!$('acctBtn').onclick) return;   // too early: the account code is not ready and asks again when it is
      if (location.hash === '#profile') { history.replaceState(null, '', location.pathname + location.search); window.blShow(true); }
      setTimeout(() => $('acctBtn').click(), 0); return; }
    if (page === 'profile') { window.blShow(false); open('blProfile'); window.blProfileOpen?.();
      if (push && location.hash !== '#profile') history.pushState(null, '', '#profile');
      top.querySelectorAll('[data-page]').forEach(b => b.classList.toggle('on', b.dataset.page === page)); return; }
    if (!page) window.blShow(true);
    else if (MODE[page]) { window.blShow(false); const small = matchMedia('(max-width:960px)').matches, lobby = page === 'play' && (wide() || small);
      if (!lobby) tabBtn(page)?.click();   // the Play page leaves the board alone until Start
      if (page === 'train') showTrain(wide() || small);
      if (lobby) open('blLobby');
      if (page === 'themes') open('blThemes');
      if (page === 'drill' && !push && TR.parked) trResume();   // forward again to a drill that was left half done
      else if (page === 'drill' && !push && trListed(was) && mode === 'train' && TR.view === 'menu') { page = was === 'end' ? 'endgames' : 'openings'; history.replaceState(null, '', '#' + page); }   // nothing left to go on with: the list instead
      if (page === 'variants' && (wide() || matchMedia('(max-width:960px)').matches)) { if ($('blVarBack')) $('blVarBack').textContent = window.blBoard.text(); open('blVariants'); }
      window.blPages?.[page]?.(code ? code[2] : ''); }
    else return;
    { const to = code ? at : page; if (push && location.hash !== '#' + to) history.pushState(null, '', to ? '#' + to : location.pathname); }
    top.querySelectorAll('[data-page]').forEach(b => b.classList.toggle('on', b.dataset.page === (UNDER[page] || page)));
    window.blArrange?.();
  }
  window.blGo = go;
  // The address and the lit button follow the board when something else changed it (Analyze after a game), and when leaving a game was called off
  const OWN = { cpu: 'game', two: 'game', net: 'game', li: 'game', puz: 'puzzle', train: 'drill', ana: 'analysis', edit: 'editor' }, sync = syncModeUI;
  const follow = () => {
    const at = location.hash.slice(1), to = OWN[mode];
    if (!to || at === to || !Object.values(OWN).includes(at) || ['blhome', 'blpage', 'bltrain', 'blsettings', 'bllookup'].some(c => html.classList.contains(c))) return;
    history.replaceState(history.state, '', '#' + to);
    top.querySelectorAll('[data-page]').forEach(b => b.classList.toggle('on', b.dataset.page === (UNDER[to] || to)));
  };
  syncModeUI = function () { sync(); setTimeout(follow, 0); };
  window.blBoard = () => {   // Back to the board: a drill goes on where it was. With no drill open there is no board to go back to, so that is the Train page.
    if (window.blBoard.idle()) return go('');
    if (mode !== 'train') return go({ puz: 'puzzle', ana: 'analysis', edit: 'editor' }[mode] || 'game');
    if (window.blBoard.none()) return go('train');
    go('drill'); trResume();
  };
  window.blBoard.none = () => mode === 'train' && TR.view === 'menu' && !TR.parked;
  window.blBoard.idle = () => !seen && (mode === 'cpu' || mode === 'two') && !log.length && !(alt.on && alt.notes.length);   // a new visitor: the board behind the pages was never used
  window.blBoard.text = () => window.blBoard.idle() ? 'Back to Home' : window.blBoard.none() ? 'Back to Train' : 'Back to the board';
  addEventListener('popstate', () => go(location.hash.slice(1), false));

  const btn = (text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = () => fn(); return b; };
  const link = (name, page) => { const b = btn(name, () => go(page)); b.dataset.page = page; top.appendChild(b); };
  const logo = btn('', () => go('')); logo.className = 'blLogo'; logo.innerHTML = '<b>??</b>Blunderland'; top.appendChild(logo);
  for (const [t, p] of [['Play','play'], ['Variants','variants'], ['Puzzles','puzzles'], ['Train','train'], ['Analysis','analysis']]) link(t, p);   // what used to drop down is on the pages themselves
  const DR = [['Find the square','You get a name like e4, you press it'],['Name the square','A square lights up, you name it'],['Square color','Is f6 light or dark? No peeking'],['Click the square','Pure mouse speed'],['Make the move','Play what the arrow shows, fast'],['Recreate the position','Look, remember, rebuild'],['Endgames','Win it, or hold the draw'],['Openings','Learn the book moves'],['Learn the rules','Never played? Start here','rules'],['What now?','Pick the plan after the opening','what-now']];
  const pick = i => { if (DR[i][2]) return go(DR[i][2]); const id = TR_GAMES[i].id; if (id === 'end' || id === 'opn') return go(id === 'end' ? 'endgames' : 'openings'); go('drill'); trPick(id); };
  DR.forEach(([n, cat], i) => { const b = btn(n, () => pick(i)), sp = document.createElement('span'); sp.textContent = cat; b.appendChild(sp); train.lastElementChild.appendChild(b); });
  { const b = btn('Lookup', () => $('luBtn').click()); b.id = 'blLookupBtn'; b.title = 'Player lookup'; top.appendChild(b); }
  const gap = document.createElement('span'); gap.style.flex = '1'; top.appendChild(gap);
  for (const [t, id] of [['Flip','flipBtn'], ['Focus (Z)','focusBtn'], ['Settings','setBtn']]) {
    const b = btn(t, () => $(id).click()); if (id === 'setBtn') { const pr = btn(acctName() ? 'Profile' : 'Sign in', () => go('profile')); pr.id = 'blAcctLink'; pr.dataset.page = 'profile'; top.appendChild(pr); } top.appendChild(b);
  }

  // home tiles also get their own address
  const tiles = ['play','puzzles','train','play',null,'analysis'];
  document.querySelectorAll('#home .t').forEach((t, i) => { if (!tiles[i]) return; const old = t.onclick; t.onclick = () => { go(i === 3 ? 'variants' : tiles[i]); }; });
  $('homeTour').onclick = () => go('tournaments');
  $('blHome').onclick = () => go('');
  if (MODE[location.hash.slice(1)]) go(location.hash.slice(1), false);
})();
