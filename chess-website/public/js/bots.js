// Bots with a face (js/bot-cast.js): how they pick a move, how long they think, and the box in which they talk.
//   blBots.now()          the bot whose game this is (in a bot fight: the one to move), or null
//   blBots.move(bot)      its move in the position on the board
//   blBots.fight          the bot fight on the board (js/bot-fights.js), or null
(() => {
  'use strict';
  const cast = window.blCast, kind = $('cpuKind');
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };

  // ----- picking one: a computer type like Maia or Leela, with its own list -----
  if (!cast.by(bot.who)) bot.who = 'rocco';
  kind.prepend(new Option('A bot with a face', 'bot'));
  const who = el('select'), row = el('label', 'cpuOnly faceOpt', 'Bot '); who.id = 'botWho'; row.append(who);
  for (const b of cast.list) who.add(new Option(b.name + ' (' + b.level.toLowerCase() + ')', b.id));
  who.value = bot.who; $('maiaRow').before(row);
  who.addEventListener('change', () => { bot.who = who.value; saveBot(); $('setupSum').textContent = setupSummary(); hello(); });
  if (!ui.play || ui.play.kind === 'bot' || ui.play.who && !ui.play.kind) kind.value = 'bot';   // new here, or the last game was against one of them
  const picked = () => kind.value === 'bot' && !window.mimic ? cast.by(bot.who) : null;

  const B = window.blBots = {
    fight: null,
    fighting: () => mode === 'cpu' && !!B.fight,
    now: () => mode !== 'cpu' || alt.on ? null : B.fight ? B.fight[cur ? cur.turn : 'w'] : picked(),
    of: c => mode !== 'cpu' || alt.on ? null : B.fight ? B.fight[c] : c !== human ? picked() : null,   // who has this color
    set(id) { if (!cast.by(id)) return; bot.who = who.value = id; saveBot(); },
    choose, score, think, pause, say, draw, line: null
  };

  // ----- picking a move -----
  // Every legal move gets a score from the engine. The bot adds what it enjoys and some fog, and takes the best of that.
  // Now and then it plays on sight: what looks good right now, without looking at the answer.
  const kingOf = (st, c) => kingSq(st.b, c), near = (a, b) => Math.max(Math.abs((a >> 3) - (b >> 3)), Math.abs((a & 7) - (b & 7)));
  const LIKES = {
    queen: (st, m) => m.piece.toUpperCase() === 'Q' ? 70 + ((m.to >> 3 < 4) === (st.turn === 'w') ? 40 : 0) : 0,
    grab: (st, m) => m.cap ? 75 + VAL[m.cap.toUpperCase()] * .1 : 0,
    pawns: (st, m) => m.piece.toUpperCase() === 'P' ? 50 + 9 * (st.turn === 'w' ? 6 - (m.to >> 3) : (m.to >> 3) - 1) : m.castle ? -120 : 0,
    shell: (st, m) => (m.cap ? -65 : 0) + (m.castle ? 90 : 0) - ((m.to >> 3 < 4) === (st.turn === 'w') ? 45 : 0),
    trade: (st, m) => m.cap && m.piece.toUpperCase() !== 'P' && m.piece.toUpperCase() !== 'K' && Math.abs(VAL[m.cap.toUpperCase()] - VAL[m.piece.toUpperCase()]) <= 20 ? 60 + VAL[m.cap.toUpperCase()] * .12 : 0,
    attack: (st, m) => { const k = kingOf(st, st.turn === 'w' ? 'b' : 'w'); return (inCheck(makeMove(st, m)) ? 60 : 0) + (near(m.to, k) <= 2 ? 35 : 0); }
  };
  const fog = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;   // about -2 to 2, mostly small
  function choose(who, st, legal, scores, past = []) {   // scores: move (e2e4) -> hundredths of a pawn for the side to move
    const like = LIKES[who.like], blind = who.blind + (who.forget ? 1 / who.forget : 0);
    const mate = legal.find(m => { const n = makeMove(st, m); return inCheck(n) && !genLegal(n).length; });
    if (mate && Math.random() >= who.blind * .6) return mate;
    if (Math.random() < blind) return top(legal, m => -evaluate(makeMove(st, m)) + fog() * (who.sight || 60) + (like ? like(st, m) : 0));
    const known = legal.filter(m => scores.has(uci(m))), best = Math.max(...known.map(m => scores.get(uci(m))));
    if (!known.length) return legal[Math.floor(Math.random() * legal.length)];
    return top(known, m => {
      const s = Math.max(-3000, Math.min(3000, scores.get(uci(m))));
      const again = best > 60 && past.includes(posKey(makeMove(st, m))) ? -90 : 0;   // ahead: no going round in circles
      return s + again + fog() * who.noise + (like && best > -900 ? like(st, m) : 0);
    });
  }
  function top(list, f) { let a = null, v = -Infinity; for (const m of list) { const s = f(m); if (s > v) { v = s; a = m; } } return a; }

  async function score(st, legal, depth, ms) {   // Stockfish looks at every move at once. Without it the built-in engine does, less deeply
    const out = new Map();
    if (await SF.waitReady(4000)) {
      let last = null;
      await new Promise(done => SF.go(toFen(st), { depth, time: ms, multipv: legal.length }, i => { if (!last || i.lines.length >= last.lines.length) last = i; }, done, done));
      if (last) for (const l of last.lines) out.set(l.pv[0], l.mate != null ? (l.mate > 0 ? 9000 - 100 * l.mate : -9000 - 100 * l.mate) : l.cp);
    }
    if (!out.size) for (const m of legal) out.set(uci(m), -negamax(makeMove(st, m), 1, -INF, INF, 1, 2));
    return out;
  }
  let shelf = null;   // the professor's: position -> the moves that the opening library plays there
  async function bookMove(st, legal) {
    if (!OPN_DATA) await trOpnLoad();
    if (!OPN_DATA) return null;
    if (!shelf) {
      shelf = new Map();
      for (const x of OPN_DATA) if (!x.r.odd && !x.own && !x.fen) for (let s = initial(), n = x.root; (n = n.n[0]);) {
        const m = sanMove(s, trOpnClean(n.s), genLegal(s)), k = opKey(s); if (!m) break;
        if (!shelf.has(k)) shelf.set(k, []); shelf.get(k).push(uci(m)); s = makeMove(s, m);
      }
    }
    const all = shelf.get(opKey(st)), u = all && all[Math.floor(Math.random() * all.length)];
    return u ? legal.find(m => uci(m) === u) || null : null;
  }
  // o: { left: ms on the clock, past: positions so far, line: positions before this one, game: 'position ...' for Patricia }
  async function think(who, st, legal, o = {}) {
    if (legal.length === 1) return legal[0];
    const cap = ms => Math.max(60, Math.min(ms, (o.left ?? Infinity) / 25));
    let m = null;
    if (who.book) m = await bookMove(st, legal);
    if (!m && who.engine === 'maia') { await blLazy.need('copycat').catch(() => {}); if (window.playMaia) m = await window.playMaia(st, legal, who.power, o.line).catch(() => null); }
    if (!m && who.engine === 'patricia') m = await window.Engines.play('patricia', who.power, legal, o).catch(() => null);
    if (!m && who.engine === 'elo' && await SF.waitReady(4000)) {
      const u = await SF.best(toFen(st), { elo: who.power, time: cap(who.power ? 300 + Math.max(0, who.power - 1320) * .6 : 1500) }).catch(() => null);
      m = legal.find(x => uci(x) === u) || null;
    }
    return m || choose(who, st, legal, await score(st, legal, who.depth, cap(900)), o.past);
  }
  const move = B.move = who => think(who, cur, legalMoves, { left: ck ? ckRemain(cur.turn) : Infinity, past: keys });

  const SPEED = { quick: 350, normal: 1200, slow: 2600 };
  function pause(who, m) {
    if (B.fighting()) return SPEED[bot.fightSpeed] ? SPEED[bot.fightSpeed] * Math.max(.6, Math.min(1.8, botThinkMs(m, who.tempo) / 2500)) : 1200;
    return S.botPause ? botThinkMs(m, who.tempo) : 0;
  }

  // ----- crowns: one for every bot you beat in a normal game from the start. Gold, or silver if you took moves back -----
  const crowns = B.crowns = () => bot.crowns && typeof bot.crowns === 'object' ? bot.crowns : (bot.crowns = {});   // id -> 2 gold, 1 silver
  B.crown = id => crowns()[id] ? cast.crown(crowns()[id] === 2) : '';
  B.crowned = () => cast.list.filter(b => crowns()[b.id]).length;
  const prize = el('p'); prize.id = 'goCrown'; prize.hidden = true; $('goRate').after(prize);
  function win() {   // called once when a game ends
    prize.hidden = true;
    const b = B.now(), res = resultTag();
    if (!b || B.fight || VAR !== 'std' || customStart || window.blOnTime?.on() || window.__ghost?.touched() || res !== (human === 'w' ? '1-0' : '0-1')) return;
    const now = B.took ? 1 : 2, had = crowns()[b.id] || 0; if (now <= had) return;
    crowns()[b.id] = now; saveBot();
    const n = B.crowned(), all = cast.list.length, left = document.createElement('span');
    left.textContent = (now === 2 ? had ? b.name + '\u2019s crown is gold now.' : 'You took ' + b.name + '\u2019s crown.' : 'You took ' + b.name + '\u2019s crown. Silver, because you took moves back.') + (n === all ? ' That was the last one. All hail.' : ' ' + n + ' of ' + all + '.');
    prize.innerHTML = cast.crown(now === 2); prize.append(left); prize.hidden = false;
  }

  // ----- the box: a face, a name, and an opinion -----
  const box = el('div'); box.id = 'botBox'; box.hidden = true;
  const face = el('span', 'bbFace'), words = el('div', 'bbText'), name = el('b'), text = el('p'), hush = el('button', 'bbHush'), other = el('span', 'bbFace bbOther');
  text.setAttribute('aria-live', 'polite'); hush.type = 'button';
  words.append(name, text); box.append(face, words, other, hush);
  hush.onclick = () => { S.botTalk = !S.botTalk; applySettings(); toast(S.botTalk ? 'You asked for it.' : 'Silence. The bots can talk again with the same button, or in Settings, Gameplay.', { ms: 4000 }); };
  // clicking a face gets an answer
  for (const f of [face, other]) f.onclick = () => { if (!S.botTalk) return; const c = f === other ? 'b' : B.fight ? 'w' : shown(); if (over || !B.of(c)) return; say(c, 'poke'); quiet = 1; };
  const small = matchMedia('(max-width:960px)'), html = document.documentElement;
  function place() {
    if (small.matches) { const bar = $('actBar') || $('clockBot'); if (bar.nextElementSibling !== box) bar.after(box); }
    else if (B.fighting() && $('blL') && html.classList.contains('blcols') && !html.classList.contains('blone')) { if ($('blL').lastElementChild !== box) $('blL').append(box); }
    else if (statusEl.nextElementSibling !== box) statusEl.after(box);
  }
  addEventListener('blmoved', place); small.addEventListener('change', place);

  let mood = 'calm', spoke = null, back = 0;   // spoke: the color that said the line on the screen
  const shown = () => B.fight ? spoke || 'w' : human === 'w' ? 'b' : 'w';
  function draw() {
    const c = shown(), b = B.of(c), f = B.fighting();
    box.hidden = !b; if (!b) return;
    place(); box.classList.toggle('bbFight', f); box.classList.toggle('bbQuiet', !S.botTalk);
    // in a fight White stands on the left and Black on the right, whoever is talking
    const put = (at, id, m) => { const k = id + m + (crowns()[id] || ''); if (at.dataset.k !== k) { at.dataset.k = k; at.innerHTML = cast.face(id, m) + (f ? '' : B.crown(id)); } };
    put(face, f ? B.fight.w.id : b.id, !f || c === 'w' ? mood : 'calm'); other.hidden = !f; if (f) put(other, B.fight.b.id, c === 'b' ? mood : 'calm');
    face.classList.toggle('on', f && c === 'w'); other.classList.toggle('on', f && c === 'b');
    name.textContent = b.name; text.textContent = S.botTalk && B.line ? B.line : f ? '' : b.style;
    const l = S.botTalk ? 'Mute the bots' : 'Let the bots talk'; if (hush.title !== l) { hush.title = l; hush.setAttribute('aria-label', l);
      hush.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H11l-5 4v-4H4z"/>' + (S.botTalk ? '<path d="M8 9h8M8 12h5"/>' : '<path d="M3 3l18 18"/>') + '</svg>'; }
  }
  const used = {};   // every line for a moment once before any comes back
  function say(c, when) {
    const b = B.of(c); if (!b) return;
    const all = cast.lines(b.id, when), k = b.id + when, last = (used[k] || []).slice(-1)[0]; let left = all.filter(x => !(used[k] || []).includes(x));
    if (!left.length) { used[k] = []; left = all.filter(x => x !== last || all.length === 1); }
    const t = left[Math.floor(Math.random() * left.length)];
    (used[k] || (used[k] = [])).push(t); B.line = t; spoke = c; mood = cast.mood(when); clearTimeout(back);
    words.classList.remove('bbPop'); void words.offsetWidth; words.classList.add('bbPop');
    if (!/win|lose|draw|ahead|behind/.test(when)) back = setTimeout(() => { mood = 'calm'; draw(); }, 6000);
    draw();
  }
  let greet = 0;
  B.back = () => { B.line = null; spoke = null; mood = 'calm'; clearTimeout(back); };

  // ----- when they talk: only about what everybody can see on the board, so a remark is never a hint -----
  let seen = {}, quiet = 0, still = 0, slowAt = 0, answer = 0;   // quiet: moves to stay silent, still: moves without a word
  const worth = c => cur.b.reduce((t, p) => t + (p && colorOf(p) === c && p.toUpperCase() !== 'K' ? PVAL[p.toLowerCase()] : 0), 0);
  function hello() { B.back(); seen = {}; quiet = still = 0; B.took = false; clearTimeout(answer); slowAt = Date.now(); if (B.now()) say(B.fight ? 'w' : human === 'w' ? 'b' : 'w', window.blMatchScore?.get()?.n ? 'again' : 'hi'); else draw();
    clearTimeout(greet); const g = gameSeq; if (B.fighting()) greet = setTimeout(() => { if (g === gameSeq && B.fighting() && !quiet && !over) say('b', 'hi'); }, 3200);   // the other one answers
  }
  function react() {   // after every move
    const e = log[log.length - 1]; if (!e || over || !B.now()) return;
    const mover = e.prev.turn, foe = mover === 'w' ? 'b' : 'w', prize = e.move.cap ? PVAL[e.move.cap.toLowerCase()] : 0;
    const took = Date.now() - slowAt; slowAt = Date.now(); if (quiet > 0) quiet--; still++; clearTimeout(answer);
    const speak = (c, when, chance, wait = 1) => { if (!B.of(c) || Math.random() >= chance) return false; say(c, when); quiet = wait; still = 0; return true; };
    const reply = (c, when, chance) => { const g = gen; if (B.fight && Math.random() < chance) answer = setTimeout(() => { if (g === gen && !over && B.fighting()) speak(c, when, 1); }, 1900); return true; };   // in a fight the other one talks back
    for (const c of ['w', 'b']) if (B.of(c)) {   // once a game: how it is going
      const d = worth(c) - worth(c === 'w' ? 'b' : 'w'), k = d >= 5 ? 'ahead' : d <= -5 ? 'behind' : '';
      if (k && !seen[c + k] && c !== mover) { seen[c + k] = true; if (speak(c, k, .9)) return; }
    }
    if (e.move.promo && speak(mover, 'queen', 1)) return;
    if (prize >= 5 && speak(mover, 'big', 1)) return reply(foe, 'hurt', .8);
    if (prize >= 5 && speak(foe, 'hurt', 1)) return;
    if (e.move.castle && (speak(mover, 'castle', .9) || speak(foe, 'safe', .9))) return;
    if (quiet) return;
    if (/\+/.test(e.san) && speak(mover, 'check', .85)) return;
    if (prize && speak(mover, 'take', prize > 1 ? .9 : .65)) return reply(foe, 'hurt', .5);
    if (prize && speak(foe, 'hurt', prize > 1 ? .9 : .5)) return;
    if (B.fight) { if (still > 2) speak(Math.random() < .5 ? 'w' : 'b', 'chat', .4, 2); return; }
    if (mover === human && log.length > 8 && took < 1200 && !(seen.quick > 2) && speak(foe, 'quick', .3, 2)) { seen.quick = (seen.quick || 0) + 1; return; }
    if (mover !== human && still > 2) speak(mover, 'chat', .55, 2);   // small talk when nothing else happens
  }
  const fresh = newGame; newGame = function () { const r = fresh.apply(this, arguments); hello(); return r; };
  const play = doMove; doMove = function () { const n = log.length, r = play.apply(this, arguments); if (mode === 'cpu' && log.length > n) react(); return r; };
  const undone = undo; undo = function () { const n = log.length, r = undone.apply(this, arguments); if (log.length < n || result === null && n && !over) B.took = true; if (log.length < n && B.now()) say(human === 'w' ? 'b' : 'w', 'undo'); return r; };
  const ended = onGameEnd; onGameEnd = function () {
    clearTimeout(answer); win();
    const r = ended.apply(this, arguments);
    if (B.now()) { const res = resultTag(); for (const c of B.fight ? [res === '0-1' ? 'b' : 'w'] : ['w', 'b']) say(c, res === '1/2-1/2' || res === '*' ? 'draw' : (res === '1-0') === (c === 'w') ? 'win' : 'lose'); }
    return r;
  };
  setInterval(() => {   // a long think: after half a minute, and then less and less often
    if (!B.now() || B.fight || over || busy || document.hidden || !log.length || cur.turn !== human || (seen.slow || 0) >= 6 || Date.now() - slowAt < 25000 + 15000 * (seen.slow || 0)) return;
    if (html.matches('.blhome,.blpage,.bltrain,.blsettings,.bllookup')) { slowAt = Date.now(); return; }
    seen.slow = (seen.slow || 0) + 1; slowAt = Date.now(); say(human === 'w' ? 'b' : 'w', Math.random() < .7 ? 'slow' : 'chat');
  }, 2000);
  const sync = syncModeUI; syncModeUI = function () { const r = sync.apply(this, arguments); draw(); return r; };
  const apply = applySettings; applySettings = function () { const r = apply.apply(this, arguments); draw(); return r; };
  kind.addEventListener('change', () => { $('setupSum').textContent = setupSummary(); hello(); });
  if (cur) { syncModeUI(); hello(); renderClocks(); }
})();
