// ===== stealth: tab disguise, panic key and about:blank launcher =====
(() => {
  const KEY = 'chessfile.stealth', SHOT_KEY = 'chessfile.stealth.shot';
  const ORIG_TITLE = document.title;
  const stIcon = k => typeof STEALTH_ICONS === 'undefined' ? '' : STEALTH_ICONS[k];   // js/stealth-icons.js comes a moment after the page, unless a disguise is on (js/lazy.js)
  const PRESETS = {
    docs: {name:'Google Docs', title:'Untitled document - Google Docs', get icon(){ return stIcon('docs'); }},
    gmail: {name:'Gmail', title:'Inbox (1) - Gmail', get icon(){ return stIcon('gmail'); }},
    slides: {name:'Google Slides', title:'Untitled presentation - Google Slides', get icon(){ return stIcon('slides'); }},
    drive: {name:'Google Drive', title:'My Drive - Google Drive', get icon(){ return stIcon('drive'); }},
    classroom: {name:'Classroom', title:'Classroom', get icon(){ return stIcon('classroom'); }},
    google: {name:'Google', title:'Google', get icon(){ return stIcon('google'); }},
    campus: {name:'Infinite Campus', title:'Infinite Campus', get icon(){ return stIcon('campus'); }},
    canvas: {name:'Canvas', title:'Dashboard', get icon(){ return stIcon('canvas'); }},
    wiki: {name:'Wikipedia', title:'Wikipedia, the free encyclopedia', get icon(){ return stIcon('wiki'); }}
  };
  const REDIRECTS = {google:'https://www.google.com/', classroom:'https://classroom.google.com/', docs:'https://docs.google.com/', gmail:'https://mail.google.com/'};
  const ST_DEFAULTS = {preset:'off', title:'', icon:'', onlyHidden:false, hkOn:true,
    hotkey:{code:'Backquote', label:'`', ctrl:false, alt:false, shift:false, meta:false}, overlay:'doc', redirect:'none', redirUrl:''};
  const ST = JSON.parse(JSON.stringify(ST_DEFAULTS));
  let shot = '';

  function load(){
    const v = lsGet(KEY, {});
    if (v && typeof v === 'object'){
      if (v.preset === 'off' || v.preset === 'custom' || PRESETS[v.preset]) ST.preset = v.preset;
      else if (v.preset === 'schoology') ST.preset = 'classroom';   // removed from the list: whoever used it stays disguised
      if (typeof v.title === 'string') ST.title = v.title.slice(0, 80);
      if (typeof v.icon === 'string' && (/^data:image\//.test(v.icon) || /^https?:\/\//i.test(v.icon))) ST.icon = v.icon;
      for (const k of ['onlyHidden', 'hkOn']) if (typeof v[k] === 'boolean') ST[k] = v[k];
      const h = v.hotkey;
      if (h === null) ST.hotkey = null;
      else if (h && typeof h.code === 'string') ST.hotkey = {code:h.code.slice(0, 30), label:String(h.label || h.code).slice(0, 24), ctrl:!!h.ctrl, alt:!!h.alt, shift:!!h.shift, meta:!!h.meta};
      if (['doc', 'gmail', 'shot'].includes(v.overlay)) ST.overlay = v.overlay;
      if (v.redirect === 'none' || v.redirect === 'custom' || REDIRECTS[v.redirect]) ST.redirect = v.redirect;
      if (typeof v.redirUrl === 'string') ST.redirUrl = v.redirUrl.slice(0, 300);
    }
    const s = lsGet(SHOT_KEY, '');
    shot = (typeof s === 'string' && /^data:image\//.test(s)) ? s : '';
  }
  const save = () => lsSet(KEY, ST);
  load();

  // ----- tab title and favicon -----
  const inFrame = (() => { try { return window.top !== window; } catch (e) { return true; } })();
  function tabDoc(){
    try { if (window.top !== window && window.top.document) return window.top.document; } catch (e) {}
    return document;
  }
  const ORIG_ICONS = Array.from(document.querySelectorAll('link[rel~="icon"]'))
    .map(l => ({type:l.getAttribute('type'), sizes:l.getAttribute('sizes'), href:l.getAttribute('href')}));
  function setTab(d){
    const doc = tabDoc();
    doc.title = d ? d.title : ORIG_TITLE;
    doc.querySelectorAll('link[rel~="icon"]').forEach(l => l.remove());
    const add = o => {
      const l = doc.createElement('link'); l.rel = 'icon';
      if (o.type) l.type = o.type;
      if (o.sizes) l.setAttribute('sizes', o.sizes);
      l.href = o.href; doc.head.appendChild(l);
    };
    if (d){ if (d.icon) add({href:d.icon}); }
    else ORIG_ICONS.forEach(add);
  }
  function effective(){
    if (ST.preset === 'custom') return {title: ST.title || ORIG_TITLE, icon: ST.icon};
    return PRESETS[ST.preset] || null;
  }
  let ovOpen = false;
  const overlayKind = () => ST.overlay === 'shot' && shot ? 'shot' : ST.overlay === 'gmail' ? 'gmail' : 'doc';
  function refreshTab(){
    let d = effective();
    if (ovOpen && !d){
      d = overlayKind() === 'gmail' ? PRESETS.gmail : {title:'English 10 Essay Draft - Google Docs', icon:PRESETS.docs.icon};
    }
    if (d && ST.onlyHidden && !ovOpen && !document.hidden) d = null;
    setTab(d);
  }
  document.addEventListener('visibilitychange', refreshTab);

  // ----- fake pages -----
  const ov = document.createElement('div');
  ov.id = 'stealthOverlay'; ov.hidden = true; ov.setAttribute('aria-hidden', 'true');
  document.body.appendChild(ov);
  const SVG = {
    burger:'<svg width="24" height="24" viewBox="0 0 24 24" fill="#5f6368"><path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z"/></svg>',
    search:'<svg width="22" height="22" viewBox="0 0 24 24" fill="#5f6368"><path d="M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5-5-5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z"/></svg>',
    pen:'<svg width="24" height="24" viewBox="0 0 24 24" fill="#001d35"><path d="M3 17.3V21h3.7L17.8 9.9l-3.7-3.7L3 17.3zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.7 3.7L20.7 7z"/></svg>'
  };
  function docHTML(){
    const date = new Date().toLocaleDateString('en-US', {month:'long', day:'numeric', year:'numeric'});
    const menu = ['File', 'Edit', 'View', 'Insert', 'Format', 'Tools', 'Extensions', 'Help'].map(m => '<span>' + m + '</span>').join('');
    return '<div class="so-bar"><img class="so-logo" alt="" src="' + PRESETS.docs.icon + '">' +
      '<div class="so-tt"><div class="so-name">English 10 Essay Draft</div><div class="so-menu">' + menu + '</div></div>' +
      '<div class="so-share"><span class="so-btn">Share</span><span class="so-av">S</span></div></div>' +
      '<div class="so-tool"><span>\u21B6</span><span>\u21B7</span><span>\u2399</span><i class="so-sep"></i><span>100%</span><i class="so-sep"></i><span>Normal text</span><i class="so-sep"></i><span>Arial</span><i class="so-sep"></i><span>\u2212 11 +</span><i class="so-sep"></i><b>B</b><i>I</i><u>U</u><span>A</span></div>' +
      '<div class="so-canvas"><div class="so-page" contenteditable="true" spellcheck="false">' +
      '<p>English 10, Period 3</p><p>' + date + '</p><h1>The Printing Press and Its Impact on Europe</h1>' +
      '<p class="ind">Before the middle of the fifteenth century, books in Europe were copied by hand, which made them slow to produce and far too expensive for most people to own. A single manuscript could take a scribe many months to finish, so libraries were small and reading was mostly limited to the clergy and the wealthy. When Johannes Gutenberg introduced movable metal type around 1450, that situation began to change faster than anyone at the time could have predicted.</p>' +
      '<p class="ind">The most immediate effect of the printing press was a sharp drop in the price of books. Once a printer had set the type, hundreds of identical copies could be produced in the time it once took to copy a single page. Ideas moved from city to city much more quickly, and scholars could finally compare the same text word for word instead of relying on copies that differed from one scribe to the next.</p>' +
      '<p class="ind">The press also helped drive the Reformation. Martin Luther\u2019s writings were printed and distributed across Germany within weeks, reaching readers who would never have heard him speak. Supporters and critics alike used pamphlets to argue their positions, which turned religious debate into a public conversation for the first time. In this way, a new technology reshaped not only how information was shared but who was allowed to take part in the discussion.</p>' +
      '<p class="ind">Literacy rates rose slowly at first, but by the</p></div></div>';
  }
  function gmailHTML(){
    const ago = n => new Date(Date.now() - n * 864e5).toLocaleDateString('en-US', {month:'short', day:'numeric'});   // an inbox stuck in November fools nobody
    const nextMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1).toLocaleDateString('en-US', {month:'long'});
    const rows = [
      ['Google Classroom', 'New assignment: Chapter 7 reading questions', 'Due Friday. Open Classroom to view the full instructions.', '10:42 AM', 0],
      ['Library Services', 'Your hold is ready for pickup', 'The book you requested is now available at the front desk.', '9:15 AM', 0],
      ['Student Council', 'Spirit week schedule', 'Monday is pajama day. The full schedule is below.', ago(1), 1],
      ['Khan Academy', 'Your weekly progress summary', 'You practiced 4 skills this week. Keep it up!', ago(2), 1],
      ['Counseling Office', 'Course selection reminder', 'Course requests for next year open on Monday.', ago(3), 1],
      ['School Notifications', 'Attendance summary for this week', 'No absences or tardies were recorded.', ago(4), 1],
      ['Yearbook Club', 'Photo day retakes', 'Retakes will be held in the gym on Thursday.', ago(6), 1],
      ['Athletics Department', 'Winter sports tryout information', 'Please review the forms and return them by next week.', ago(7), 1],
      ['Google Classroom', 'Graded: Lab report 3', 'Your teacher returned your work with a grade and comments.', ago(9), 1],
      ['Cafeteria', 'Updated lunch menu', 'The ' + nextMonth + ' menu is now available online.', ago(10), 1]
    ].map(r => '<div class="so-row' + (r[4] ? ' read' : '') + '"><i class="so-ck"></i><span class="fr">' + r[0] + '</span><span class="sb"><b>' + r[1] + '</b> <em>- ' + r[2] + '</em></span><span class="tm">' + r[3] + '</span></div>').join('');
    const fl = [['Inbox', '2', 1], ['Starred', '', 0], ['Snoozed', '', 0], ['Sent', '', 0], ['Drafts', '', 0], ['More', '', 0]]
      .map(f => '<div class="so-fl' + (f[2] ? ' on' : '') + '"><span>' + f[0] + '</span><span>' + f[1] + '</span></div>').join('');
    return '<div class="so-gm"><div class="so-gh">' + SVG.burger + '<img class="so-logo" alt="" src="' + PRESETS.gmail.icon + '"><span class="so-gl">Gmail</span><div class="so-sr">' + SVG.search + 'Search mail</div><span class="so-av" style="margin-left:auto">S</span></div>' +
      '<div class="so-gb"><div class="so-gs"><div class="so-comp">' + SVG.pen + 'Compose</div>' + fl + '</div>' +
      '<div class="so-gmain"><div class="so-gt"><span class="on">Primary</span><span>Social</span><span>Promotions</span></div>' + rows + '</div></div></div>';
  }
  function openOverlay(){
    const kind = overlayKind();
    ov.textContent = '';
    if (kind === 'shot'){
      const im = document.createElement('img'); im.className = 'so-shot'; im.alt = ''; im.draggable = false; im.src = shot; ov.appendChild(im);
    } else ov.innerHTML = kind === 'gmail' ? gmailHTML() : docHTML();
    const hot = document.createElement('div'); hot.className = 'so-hot'; ov.appendChild(hot);
    ov.hidden = false; ovOpen = true;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    refreshTab();
  }
  function closeOverlay(){
    ov.hidden = true; ov.textContent = ''; ovOpen = false; taps = [];
    refreshTab();
  }
  let taps = [];
  ov.addEventListener('click', e => {
    if (!e.target.classList || !e.target.classList.contains('so-hot')) return;
    const now = Date.now(); taps = taps.filter(t => now - t < 1400); taps.push(now);
    if (taps.length >= 3) closeOverlay();
  });

  // ----- hotkey -----
  let recording = false, lastRec = 0;
  const matches = e => { const h = ST.hotkey; return !!h && e.code === h.code && e.ctrlKey === h.ctrl && e.altKey === h.alt && e.shiftKey === h.shift && e.metaKey === h.meta; };
  const keyLabel = e => /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : /^Digit\d$/.test(e.code) ? e.code.slice(5) : e.code === 'Backquote' ? '`' : e.code === 'Space' ? 'Space' : (e.key && e.key.length === 1 ? e.key.toUpperCase() : (e.key || e.code));
  window.addEventListener('keydown', e => {
    if (recording){
      e.preventDefault(); e.stopPropagation();
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      recording = false; lastRec = Date.now();
      if (e.key !== 'Escape'){
        const parts = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta', keyLabel(e)].filter(Boolean);
        ST.hotkey = {code:e.code, label:parts.join('+'), ctrl:e.ctrlKey, alt:e.altKey, shift:e.shiftKey, meta:e.metaKey};
        ST.hkOn = true; save();
      }
      render();
      return;
    }
    if (ovOpen){
      e.stopPropagation();
      if (e.key === 'Escape' || (ST.hkOn && matches(e))){ e.preventDefault(); if (!e.repeat) closeOverlay(); }
      return;
    }
    if (ST.hkOn && matches(e)){ e.preventDefault(); e.stopPropagation(); if (!e.repeat) openOverlay(); }
  }, true);

  // ----- image helpers -----
  function readImage(file){
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onerror = rej;
      fr.onload = () => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = fr.result; };
      fr.readAsDataURL(file);
    });
  }
  function scaled(im, max, type, q, square){
    const c = document.createElement('canvas'), ctx = c.getContext('2d');
    if (square){
      c.width = c.height = max;
      const s = Math.min(im.width, im.height);
      ctx.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, max, max);
    } else {
      const k = Math.min(1, max / Math.max(im.width, im.height));
      c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
      ctx.drawImage(im, 0, 0, c.width, c.height);
    }
    return c.toDataURL(type, q);
  }

  // ----- settings pane -----
  const redirectTarget = () => {
    if (ST.redirect === 'none') return '';
    if (ST.redirect === 'custom'){
      const u = ST.redirUrl.trim();
      if (!u) return '';
      return /^https?:\/\//i.test(u) ? u : 'https://' + u;
    }
    return REDIRECTS[ST.redirect] || '';
  };
  function render(){
    const g = $('stPresets'); g.innerHTML = '';
    const glyph = t => { const s = document.createElement('span'); s.textContent = t; return s; };
    const img = src => { const i = document.createElement('img'); if (src) i.src = src; i.alt = ''; return i; };
    const add = (id, name, node) => {
      const b = document.createElement('button');
      b.className = 'sw' + (ST.preset === id ? ' on' : '');
      b.setAttribute('aria-label', name + ' tab disguise');
      const ic = document.createElement('span'); ic.className = 'stIc'; ic.appendChild(node);
      const nm = document.createElement('span'); nm.textContent = name;
      b.append(ic, nm);
      b.onclick = () => { ST.preset = id; save(); refreshTab(); render(); };
      g.appendChild(b);
    };
    add('off', 'Off', img(ORIG_ICONS[0].href)); add('custom', 'Custom', glyph('\u270E'));
    for (const id of Object.keys(PRESETS)) add(id, PRESETS[id].name, img(PRESETS[id].icon));

    $('stCustom').hidden = ST.preset !== 'custom';
    if (document.activeElement !== $('stTitle')) $('stTitle').value = ST.title;
    if (document.activeElement !== $('stIconUrl')) $('stIconUrl').value = /^https?:/i.test(ST.icon) ? ST.icon : '';
    $('stIconUrl').placeholder = /^data:/.test(ST.icon) ? '(using your uploaded icon)' : 'https://example.com/favicon.ico';

    const d = effective(), pi = $('stPrevIcon'); pi.className = 'stDef'; pi.textContent = '';
    const shown = d ? d.icon : ORIG_ICONS[0].href;
    if (shown){ pi.className = ''; pi.appendChild(img(shown)); } else pi.textContent = '\u25A1';
    $('stPrevTitle').textContent = d ? d.title : ORIG_TITLE;

    $('stHidden').checked = ST.onlyHidden; $('stHkOn').checked = ST.hkOn;
    $('stHk').textContent = recording ? 'Press keys\u2026' : (ST.hotkey ? ST.hotkey.label : 'Not set');
    $('stHk').classList.toggle('rec', recording);
    $('stOverlay').value = ST.overlay;
    $('stShotRow').hidden = ST.overlay !== 'shot';
    if (shot) $('stShotImg').src = shot; else $('stShotImg').removeAttribute('src');
    $('stShotImg').style.visibility = shot ? 'visible' : 'hidden';
    $('stRedirect').value = ST.redirect;
    $('stRedirWrap').hidden = ST.redirect !== 'custom';
    if (document.activeElement !== $('stRedirUrl')) $('stRedirUrl').value = ST.redirUrl;
    $('stBlank').disabled = inFrame;
    $('stBlank').title = inFrame ? 'This page is already running inside a wrapper tab.' : '';
  }

  $('stTitle').addEventListener('input', e => { ST.title = e.target.value.slice(0, 80); save(); refreshTab(); render(); });
  $('stIconUrl').addEventListener('change', e => {
    const v = e.target.value.trim();
    if (!v){ if (/^https?:/i.test(ST.icon)) ST.icon = ''; }
    else if (/^https?:\/\//i.test(v)) ST.icon = v;
    else toast('Use a full address that starts with https://');
    save(); refreshTab(); render();
  });
  $('stIconPick').onclick = () => $('stIconFile').click();
  $('stIconClear').onclick = () => { ST.icon = ''; save(); refreshTab(); render(); };
  $('stIconFile').onchange = async e => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    try { ST.icon = scaled(await readImage(f), 64, 'image/png', 1, true); save(); refreshTab(); render(); }
    catch (err) { toast('That image could not be read.'); }
  };
  $('stHidden').onchange = e => { ST.onlyHidden = e.target.checked; save(); refreshTab(); };
  $('stHkOn').onchange = e => { ST.hkOn = e.target.checked; save(); };
  $('stHk').onclick = () => { if (Date.now() - lastRec < 400) return; recording = true; render(); };
  $('stHk').onblur = () => { if (recording){ recording = false; render(); } };
  $('stHkClear').onclick = () => { ST.hotkey = null; recording = false; save(); render(); };
  $('stOverlay').onchange = e => { ST.overlay = e.target.value; save(); render(); };
  $('stShotPick').onclick = () => $('stShotFile').click();
  $('stShotClear').onclick = () => { shot = ''; lsDel(SHOT_KEY); render(); };
  $('stShotFile').onchange = async e => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const im = await readImage(f);
      let url = scaled(im, 1920, 'image/jpeg', .82);
      if (!lsSet(SHOT_KEY, url)){ url = scaled(im, 1280, 'image/jpeg', .6); if (!lsSet(SHOT_KEY, url)){ toast('That screenshot is too large to store. Try a smaller one.'); return; } }
      shot = url; ST.overlay = 'shot'; save(); render();
    } catch (err) { toast('That image could not be read.'); }
  };
  $('stPreview').onclick = openOverlay;
  $('stRedirect').onchange = e => { ST.redirect = e.target.value; save(); render(); };
  $('stRedirUrl').addEventListener('input', e => { ST.redirUrl = e.target.value.slice(0, 300); save(); });
  $('stBlank').onclick = () => {
    if (inFrame){ toast('This page is already inside an about:blank wrapper.'); return; }
    const w = window.open('about:blank', '_blank');
    if (!w){ toast('The browser blocked the pop-up. Allow pop-ups for this site and try again.', {ms:4200}); return; }
    try {
      const d = w.document, eff = effective();
      d.title = eff ? eff.title : ORIG_TITLE;
      const st = d.createElement('style');
      st.textContent = 'html,body{margin:0;height:100%;overflow:hidden;background:#1f252d}iframe{border:0;width:100%;height:100%;display:block}';
      d.head.appendChild(st);
      if (eff && eff.icon){ const l = d.createElement('link'); l.rel = 'icon'; l.href = eff.icon; d.head.appendChild(l); }
      const f = d.createElement('iframe');
      f.setAttribute('allow', 'fullscreen; clipboard-write');
      f.src = location.href.split('#')[0];   // the copy starts on the home page, not in settings
      d.body.appendChild(f);
    } catch (err) { try { w.close(); } catch (e2) {} toast('Could not open the cloaked tab.'); return; }
    const url = redirectTarget();
    if (url){ closeSettings(); setTimeout(() => { location.replace(url); }, 250); }
    else toast('Opened in a new about:blank tab. You can close this one.', {ms:3500});
  };
  $('stReset').onclick = () => confirmDialog({title:'Reset stealth settings?', text:'The tab disguise, panic key, cover page and uploaded images go back to their defaults.', ok:'Reset', danger:true})
    .then(ok => { if (ok){ Object.assign(ST, JSON.parse(JSON.stringify(ST_DEFAULTS))); shot = ''; lsDel(SHOT_KEY); save(); refreshTab(); render(); toast('Stealth settings reset.'); } });

  render(); refreshTab();
  document.addEventListener('bl:pack', e => { if (e.detail === 'icons'){ render(); refreshTab(); } });
})();

