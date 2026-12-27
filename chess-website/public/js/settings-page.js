// The settings page: menu, search, sample board, and opening and closing.
// The settings themselves are plain rows in index.html (#settings), and S, applySettings and renderSettings live there too.
// To add a section, put a <section class="setPane" data-pane="id" data-title="Name"> of .sRow rows in #settings .setBody.
// The menu and the search pick it up by themselves, also when a later script adds it.
(() => {
  const $ = id => document.getElementById(id), html = document.documentElement;
  const wrap = settingsEl.querySelector('.setWrap'), body = settingsEl.querySelector('.setBody'), tabs = $('setTabs'), find = $('setFind');
  const pv = settingsEl.querySelector('.pvBoard'), live = $('setLive');
  const SHORT = {board:'Board', effects:'Effects', layout:'Screen'};
  const ICONS = {
    appearance:'<path d="M12 3a9 9 0 1 0 0 18c1.6 0 2-1 1.6-2.2-.5-1.6.4-2.8 2-2.8H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10z"/><circle cx="8" cy="10" r="1"/><circle cx="13" cy="7.500" r="1"/><circle cx="17" cy="11" r="1"/>',
    board:'<rect x="3.500" y="3.500" width="17" height="17" rx="2"/><path d="M12 3.500v17M3.500 12h17"/>',
    effects:'<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.500 2.500M15.500 15.500 18 18M18 6l-2.500 2.500M8.500 15.500 6 18"/>',
    gameplay:'<path d="M9 11V5a1.700 1.700 0 0 1 3.400 0v5l5 1.200a2 2 0 0 1 1.500 2.300L18 20H10l-4.500-6a1.600 1.600 0 0 1 2.400-2z"/>',
    sound:'<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
    layout:'<rect x="3" y="4.500" width="18" height="12" rx="2"/><path d="M9 20h6M12 16.500V20"/>',
    stealth:'<path d="M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6zM4 20 20 4"/>',
    account:'<circle cx="12" cy="8" r="3.600"/><path d="M5 20c.8-3.800 3.600-5.600 7-5.600s6.200 1.800 7 5.600"/>',
    other:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'
  };
  const panes = () => [...body.querySelectorAll('.setPane')];
  const isOpen = () => !settingsEl.hidden;
  const onPage = () => /^#settings(\/|$)/.test(location.hash);
  let sec = 'appearance', timer = 0, opener = null;

  // ----- menu and search -----
  function buildMenu(){
    tabs.textContent = '';
    for (const p of panes()){
      const id = p.dataset.pane, b = document.createElement('button');
      b.type = 'button'; b.dataset.pane = id;
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[id] || ICONS.other) + '</svg><span></span>';
      b.lastChild.textContent = SHORT[id] || p.dataset.title;
      b.onclick = () => { select(id); settingsEl.scrollTop = 0; };
      tabs.appendChild(b);
    }
    paint();
  }
  function paint(){
    const q = find.value.trim();
    for (const b of tabs.children){
      const on = !q && b.dataset.pane === sec;
      b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
    }
    let prev = false;
    for (const p of panes()){
      const on = p.dataset.pane === sec;
      p.classList.toggle('on', on);
      if (on && !q && p.classList.contains('sHasPrev')) prev = true;
    }
    wrap.classList.toggle('hasPrev', prev);
  }
  function select(id){
    if (!panes().some(p => p.dataset.pane === id)) id = 'appearance';
    sec = id;
    if (find.value){ find.value = ''; search(); }
    if (onPage()) history.replaceState(history.state, '', '#settings/' + id);
    paint();
  }
  const words = el => (el.textContent + ' ' + (el.dataset.find || '') + ' ' + [...el.querySelectorAll('[aria-label]')].map(x => x.getAttribute('aria-label')).join(' ')).toLowerCase();
  function search(){
    const q = find.value.trim().toLowerCase().replace(/colour/g, 'color').split(/\s+/).filter(Boolean);
    body.classList.toggle('finding', !!q.length);
    let any = false;
    for (const p of panes()){
      const title = p.dataset.title.toLowerCase(); let hit = false;
      for (const g of p.querySelectorAll('.sGrp')){
        const h = title + ' ' + (g.querySelector('h3')?.textContent.toLowerCase() || ''); let gHit = false;
        for (const r of g.querySelectorAll('.sRow,.sBlock,#blBgSet label')){
          const t = h + ' ' + words(r), ok = q.every(w => t.includes(w));
          r.classList.toggle('sMiss', !ok); if (ok) gHit = true;
        }
        g.classList.toggle('sMiss', !gHit); if (gHit) hit = true;
      }
      p.classList.toggle('hit', hit); if (hit) any = true;
    }
    $('setNone').hidden = !q.length || any;
    paint();
  }
  find.addEventListener('input', search);
  buildMenu();
  new MutationObserver(buildMenu).observe(body, {childList:true});

  // ----- sample board: one position that shows every highlight at once -----
  const POS = 'r...k..r' + 'pp...ppp' + '..pb....' + 'q...R.N.' + '........' + '..NP....' + 'PPP..PP.' + 'R.BQKB..';
  const MARK = {4:'incheck', 19:'sel', 12:'dot', 28:'cap last lmine', 31:'last lmine', 24:'last lopp', 3:'last lopp', 30:'pre', 13:'pre'};
  function drawSample(){
    pv.className = 'pvBoard hs-' + S.hintStyle + (S.fxGlow ? ' glow' : '') + (S.fxOutline ? ' outline' : '') + (S.fxCheckFx ? ' king' : '');
    pv.textContent = '';
    for (let i = 0; i < 64; i++){
      const q = document.createElement('span'), dark = ((i >> 3) + i) & 1;
      const marks = (MARK[i] || '').split(' ').filter(m => (S.hints || (m !== 'dot' && m !== 'cap')) && (S.fxOutline || !/^l(mine|opp)$/.test(m)));
      q.className = ['sq', dark ? 'dk' : 'lt', ...marks].filter(Boolean).join(' ');
      if (i === 19 && S.fxAura) q.classList.add('aura');
      if (POS[i] !== '.') q.appendChild(pieceEl(POS[i]));
      const co = (cls, t) => { const c = document.createElement('span'); c.className = 'co ' + cls; c.textContent = t; q.appendChild(c); };
      if (S.coords){ if (!(i & 7)) co('r', 8 - (i >> 3)); if (i > 55) co('f', 'abcdefgh'[i & 7]); }
      pv.appendChild(q);
    }
  }

  // ----- keep the page in step with the settings -----
  const row = id => $(id).closest('.sRow');
  function sync(){
    if (!isOpen()) return;
    drawSample(); Seg.sync();
    for (const r of body.querySelectorAll('.sRow')){ const sw = r.querySelector('.sSw'); if (sw && r.querySelector('[type=color]')) r.classList.toggle('sOff', !sw.checked); }
    row('cLight2').hidden = !boardGradOn(); row('cPage').hidden = !S.pageOwn;
    row('optPieceGrad').hidden = !S.pieceTint; row('cPieceW2').hidden = !S.pieceTint || !S.pieceGrad;
    row('cPieceW').hidden = row('cPieceB').hidden = !S.pieceTint;
    row('optTexInt').hidden = S.texture === 'none';
    row('optPack').hidden = row('optVol').hidden = !S.sound;
    $('sizeHint').textContent = S.boardSize <= 100 ? 'Go past 100% for a bigger board.' : !sizeCapped() ? 'You may need to scroll to see both clocks.' : 'That is as big as this screen allows.' + (innerWidth > 960 ? ' Focus mode goes further.' : '');
    const who = acctName();
    $('setWho').textContent = who ? 'Signed in as ' + who : 'Not signed in';
    $('setSync').textContent = who ? 'Settings follow your account. The background and Stealth stay on this device.' : 'Settings are saved on this device only. Sign in to take them with you.';
    $('setAcct').textContent = who ? 'Open account' : 'Sign in';
  }
  function sizeCapped(){   // true when a slightly smaller number would give the same board
    const w = boardEl.offsetWidth;
    html.style.setProperty('--bscale', (S.boardSize - 1) / 100);
    const same = boardEl.offsetWidth === w;
    html.style.setProperty('--bscale', S.boardSize / 100);
    return w > 0 && same;
  }
  function tick(){   // a game does not wait for anyone to pick a wallpaper
    const on = inProgress(), time = id => $(id).querySelector('.tm').textContent.trim();
    live.hidden = !on;
    if (!on) return;
    const name = id => $(id).querySelector('.nm').textContent.trim(), a = time('clockBot'), b = time('clockTop');
    const t = 'Your game is still running.' + (a && b ? ' ' + name('clockBot') + ' ' + a + ', ' + name('clockTop') + ' ' + b + '.' : '');
    if (live.firstElementChild.textContent !== t) live.firstElementChild.textContent = t;
  }
  live.querySelector('button').onclick = () => closeSettings();
  for (const [id, label] of [['optUi', 'Interface style'], ['optAnim', 'Piece animation'], ['optInput', 'Move input'], ['optHint', 'Hint style'], ['optBGrad', 'Square gradient'], ['optPack', 'Sound pack']]) segify($(id), label);

  // ----- opening and closing. The browser's Back button leaves settings and must not touch the page or game underneath. -----
  let under = null, skipPop = false;
  const topBtn = () => [...document.querySelectorAll('#blTop button')].find(b => b.textContent === 'Settings');
  function show(id){
    const was = isOpen();
    settingsEl.hidden = false; html.classList.add('blsettings'); topBtn()?.classList.add('on');
    select(id || sec);
    if (was) return;
    opener = document.activeElement;
    settingsEl.scrollTop = 0; renderSettings(); piecesNeed(); tick();
    clearInterval(timer); timer = setInterval(tick, 500);
    $('setClose').focus({preventScroll:true});
  }
  function hide(){
    if (!isOpen()) return;
    settingsEl.hidden = true; html.classList.remove('blsettings'); topBtn()?.classList.remove('on');
    clearInterval(timer);
    if (find.value){ find.value = ''; search(); }
    if (opener && opener.isConnected) opener.focus({preventScroll:true});
  }
  window.openSettings = id => {
    if (isOpen()) return select(id || sec);
    under = location.hash;
    history.pushState({blSet:1}, '', '#settings');
    show(id);
  };
  window.closeSettings = () => {
    if (!isOpen()) return;
    hide();
    if (!onPage()) return;
    if (under !== null && history.state && history.state.blSet){ skipPop = true; history.back(); }
    else history.replaceState(null, '', location.pathname + location.search);
  };
  window.addEventListener('popstate', e => {
    if (skipPop && e.isTrusted){ skipPop = false; e.stopImmediatePropagation(); return; }
    if (onPage()){ e.stopImmediatePropagation(); under = null; show(location.hash.split('/')[1]); return; }
    if (!isOpen()) return;
    hide();
    if (e.isTrusted && location.hash === under) e.stopImmediatePropagation();
  }, true);
  $('setBtn').onclick = () => openSettings();
  $('setClose').onclick = () => closeSettings();
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || !isOpen() || document.querySelector('.modal:not([hidden]):not(.blInline)')) return;
    if (!$('fontList').hidden) return $('fontBtn').click();
    if (find.value){ find.value = ''; return search(); }
    closeSettings();
  }, true);
  document.addEventListener('click', e => {   // leaving through the top menu
    const b = isOpen() && e.target.closest('#blTop button,[data-leave]');
    if (!b || b === topBtn()) return;
    if (b.id || /^(Flip|Focus)/.test(b.textContent)) closeSettings(); else hide();
  }, true);
  $('focusBtn2').addEventListener('click', () => { if (html.classList.contains('blhome')) blShow(false); });
  $('setAcct').onclick = () => { if ($('blProfile').hidden) $('acctBtn').click(); else closeSettings(); };
  $('acctBtn') && new MutationObserver(sync).observe($('acctBtn'), {attributes:true, attributeFilter:['class']});

  window.blSettings = {sync, open:id => openSettings(id)};
  if (onPage()){ blShow(true); show(location.hash.split('/')[1]); }   // a reload, or a link straight to settings
})();
