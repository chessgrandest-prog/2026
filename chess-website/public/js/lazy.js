// Files that wait until somebody needs them, so that the site opens faster.
//   blLazy.need('report')           loads a pack and gives a promise. Calling it again is free
//   blLazy.wait('peer', again)      false when the pack is here. Otherwise true, and again() is called once it is (or could not be loaded)
// In index.html every pack still has its own place: <script>blLazy.css('report')</script> and <script>blLazy.here('report')</script>.
// When the page being opened needs the pack right away (WANT), the files are written there as if they had never been lazy.
// Otherwise the pack's door (DOORS) waits there for the first person who needs it. IDLE packs come by themselves once the page is ready.
(() => {
  'use strict';
  const PACKS = {
    peer: { js: ['js/peerjs.js'] },                     // the connection between two players
    sample: { js: ['js/puzzle-sample.js'] },            // built-in puzzles, for when the big collection cannot be reached
    icons: { js: ['js/stealth-icons.js'] },             // icons of the Stealth disguises
    tour: { css: ['css/tournaments.css'], js: ['js/tour-watch.js', 'js/tour-podium.js', 'js/tour-puzzles.js', 'js/tournaments.js'] },
    modes: { css: ['css/modes.css'], js: ['js/modes.js', 'js/on-time.js'] },   // Who is winning?, Knight paths, the speedrun, Win on time
    learn: { js: ['js/lesson-board.js', 'js/rules.js', 'js/what-now.js', 'js/opening-quiz.js', 'js/line-editor.js'] },   // Learn the rules, What now?, Find your opening, your own lines
    army: { js: ['js/army.js'] },                       // Build your army
    slow: { css: ['css/slow.css'], js: ['js/slow.js'] },   // games with a day or more per move
    party: { css: ['css/party.css'], js: ['js/bug-rules.js', 'js/party-board.js', 'js/party.js', 'js/bughouse.js', 'js/royale.js'] },   // Bughouse and Puzzle Royale
    draw: { css: ['css/piece-studio.css'], js: ['js/piece-studio.js'] },   // drawing your own pieces
    parts: { js: ['js/piece-parts.js'] },               // the parts that built pieces are made of
    build: { css: ['css/piece-builder.css'], js: ['js/piece-builder.js'], also: 'parts' },   // the piece creator
    copycat: { js: ['js/copycat.js'] },                 // plays like a certain player, and Maia
    report: { css: ['css/lookup.css'], js: ['js/lookup-scan.js', 'js/lookup-core.js', 'js/player-report.js', 'js/lookup.js', 'js/profile-stats.js'], also: 'copycat' }   // player lookup and Stats
  };
  const $ = id => document.getElementById(id), read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const at = re => re.test(location.hash), signedIn = () => !!window.__acct?.name();
  const WANT = {
    peer: () => at(/^#(join|battle)=/) || !!read('chessfile.netsave'),
    sample: () => at(/^#(puz|battle)/),
    icons: () => { const p = read('chessfile.stealth')?.preset; return !!p && p !== 'off' && p !== 'custom'; },
    tour: () => at(/^#tournaments(=|$)/),
    modes: () => at(/^#(winning|knight-paths|speedrun|on-time)$/),
    learn: () => at(/^#(rules|what-now|find-opening|add-line)$/),
    army: () => false,
    slow: () => at(/^#slow(=|$)/),
    party: () => at(/^#(bughouse|royale)(=|$)/),
    draw: () => at(/^#draw$/),
    parts: () => at(/^#build$/) || !!read('chessfile.drawn')?.some?.(s => s?.m),   // somebody who built pieces needs them on the first board
    build: () => at(/^#build$/),
    copycat: () => WANT.report(),
    report: () => at(/^#lookup(\/|$)/)
  };
  const IDLE = ['peer', 'sample', 'icons'];

  const state = {}, going = {}, missing = new Set();   // state: 'here' once the files have run
  const add = (tag, o) => new Promise((ok, no) => {
    const e = Object.assign(document.createElement(tag), o); e.async = false;
    e.onload = () => ok(); e.onerror = () => { e.remove(); no(new Error('Could not load ' + (o.src || o.href))); };
    document.body.append(e);
  });
  function need(name) {
    if (state[name] === 'here') return Promise.resolve();
    if (going[name]) return going[name];
    const p = PACKS[name];
    const css = [...document.querySelectorAll('link[data-pack="' + name + '"]')].map(l => new Promise(ok => {   // a link that waits in its own place
      l.onload = l.onerror = ok; l.rel = 'stylesheet'; l.href = l.dataset.href; delete l.dataset.pack;
    }));
    return going[name] = Promise.all([p.also && need(p.also), ...css]).then(() => Promise.all(p.js.map(src => add('script', { src }))))
      .then(() => { state[name] = 'here'; document.dispatchEvent(new CustomEvent('bl:pack', { detail: name })); })
      .finally(() => { delete going[name]; });
  }
  function wait(name, again) {
    if (state[name] === 'here' || missing.has(name)) return false;
    need(name).then(again, () => { missing.add(name); try { again(); } finally { missing.delete(name); } });
    return true;
  }

  // ----- something to look at while a page is on its way -----
  let slow = 0;
  function open(name) {
    let c = $('blWait');
    if (!c) { c = document.createElement('div'); c.id = 'blWait'; c.className = 'pgPage'; c.setAttribute('role', 'status'); c.style.cssText = 'z-index:58;background:var(--bg)'; c.hidden = true; document.body.append(c); }
    c.textContent = ''; c.hidden = false; const my = ++slow;
    setTimeout(() => { if (my === slow) c.textContent = 'Loading\u2026'; }, 400);
    return need(name).catch(() => { toast('That page did not load. Check your connection and try again.', { ms: 5000 }); throw 0; }).finally(() => { if (my === slow) { slow++; c.hidden = true; } });
  }
  const quiet = () => {};

  const DOORS = {
    icons() {},
    peer() {},
    sample() {},
    tour() {
      const opened = window.blPages; let first = true;
      opened.tournaments = () => open('tour').catch(() => { if (at(/^#tournaments/)) window.blGo(''); });   // js/tournaments.js opens its own page when the address says so
      window.blTour = { message: m => { need('tour').then(() => window.blTour.message(m), quiet); }, link() { if (first) { first = false; soon(() => need('tour').catch(quiet)); } } };   // signed in: invites and running games
    },
    army() {},
    slow() {
      let first = true;
      window.blPages.slow = () => open('slow').catch(() => { if (at(/^#slow/)) window.blGo('play'); });   // js/slow.js opens its own page when the address says so
      window.blSlow = { message: m => { need('slow').then(() => window.blSlow.message(m), quiet); }, link() { if (first) { first = false; soon(() => need('slow').catch(quiet)); } }, mine: () => 0 };   // signed in: whose move it is, for Home
    },
    party() {
      for (const p of ['bughouse', 'royale']) window.blPages[p] = () => open('party').catch(() => { if (at(/^#(bughouse|royale)/)) window.blGo(''); });   // js/party.js opens its own page when the address says so
      window.blParty = { message: m => { if (m.ev === 'invite') need('party').then(() => window.blParty.message(m), quiet); }, link() { let id = ''; try { id = sessionStorage.getItem('blunderland.party'); } catch (e) {} if (id) need('party').catch(quiet); } };   // an invite, or a reload in the middle of a room
    },
    draw() { window.blPages.draw = () => open('draw').catch(() => { if (at(/^#draw$/)) window.blGo(''); }); },   // js/piece-studio.js opens its own page when the address says so
    parts() {},
    build() { window.blPages.build = () => open('build').catch(() => { if (at(/^#build$/)) window.blGo(''); }); },   // js/piece-builder.js opens its own page when the address says so
    learn() {   // the files put their own pages here once they have run
      for (const p of ['rules', 'what-now', 'find-opening', 'add-line']) window.blPages[p] = () => open('learn').catch(() => { if (location.hash === '#' + p) window.blGo('train'); });
    },
    modes() {   // js/modes.js and js/on-time.js put their own pages here once they have run
      for (const p of ['winning', 'knight-paths', 'speedrun', 'on-time']) window.blPages[p] = () => open('modes').catch(() => { if (location.hash === '#' + p) window.blGo(''); });
    },
    copycat() {
      const kind = $('cpuKind'), look = () => { if (kind.value === 'maia') need('copycat').catch(quiet); };
      kind.addEventListener('change', look); look();
    },
    report() {
      const gone = () => state.report === 'here';
      // the page
      $('luBtn').onclick = () => open('report').then(() => $('luBtn').onclick(), quiet);
      addEventListener('popstate', e => {
        if (gone() || !WANT.report()) return;
        e.stopImmediatePropagation(); open('report').catch(() => { if (WANT.report()) { history.replaceState(null, '', location.pathname + location.search); window.blGo(''); } });   // js/lookup.js opens itself
      }, true);
      // Stats on your own profile and on a friend's
      let name = null;
      window.blStats = {
        open(at) { need('report').then(() => { if (!$('histDlg').hidden) window.blStats.open(at); }, quiet); },
        friend(n) { name = n; if (n) need('report').then(() => { if (name && !$('prDlg').hidden) window.blStats.friend(name); }, quiet); }
      };
      // the switch in Friends, and the notice that every player sees once
      const fr = $('frDlg'), told = () => { try { return localStorage.getItem('blunderland.lookup.told') === window.__acct.name(); } catch (e) { return true; } };
      const w = new MutationObserver(() => { if (gone()) w.disconnect(); else if (!fr.hidden && signedIn()) need('report').catch(quiet); });
      w.observe(fr, { attributes: true, attributeFilter: ['hidden'] });
      const t = setInterval(() => { if (gone()) return clearInterval(t); if (signedIn() && !told() && !document.hidden && !blFull.on()) need('report').catch(quiet); }, 5000);
    }
  };

  // ----- the pack's place in index.html -----
  const tell = name => { state[name] = 'here'; };
  window.blLazy = {
    PACKS, need, wait, has: name => state[name] === 'here',
    css(name) { for (const f of PACKS[name].css) document.write(WANT[name]() ? '<link rel="stylesheet" href="' + f + '">' : '<link data-pack="' + name + '" data-href="' + f + '">'); },
    here(name) {
      if (!WANT[name]()) return DOORS[name]();
      window.blLazy.done = tell;
      document.write(PACKS[name].js.map(f => '<script src="' + f + '"><\/script>').join('') + '<script>blLazy.done("' + name + '")<\/script>');
    }
  };
  const soon = f => window.requestIdleCallback ? requestIdleCallback(f, { timeout: 2500 }) : setTimeout(f, 600);
  addEventListener('load', () => soon(async () => { for (const n of IDLE) await need(n).catch(quiet); }));
})();
