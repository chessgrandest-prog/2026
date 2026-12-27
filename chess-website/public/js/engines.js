// More engines besides Stockfish and Maia: Leela Chess Zero's network and Patricia, for the computer opponent and
// the analysis board. Each runs in its own worker in engines/, and nothing is downloaded until a player picks it.
(() => {
  // To leave Leela out: change true to false here, and delete the folder public/engines/leela. Patricia is not affected.
  const LEELA_ON = true;
  const KEY = 'chessfile.engines';
  const pref = Object.assign({ana:'sf', leela:'think', patricia:'1500'}, lsGet(KEY, {}));
  if (!LEELA_ON && pref.ana === 'leela') pref.ana = 'sf';
  const save = () => lsSet(KEY, pref);

  const LEELA = {   // how long Leela thinks. "flat" makes the unlikely moves likelier
    tipsy:{name:'Tipsy (plays on a whim)', nodes:1, flat:.45},
    gut:{name:'Instinct (first look, no search)', nodes:1},
    think:{name:'Thinking (up to 3 seconds)', nodes:150, ms:3000},
    deep:{name:'Deep thought (up to 8 seconds)', nodes:1000, ms:8000}
  };
  const SKILL = [500, 800, 1000, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000, 2100, 2200, 2300, 2400, 2500, 2650, 2800, 3000];
  const FULL = SKILL.length + 1;

  // ----- the two places in the page -----
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const picker = (id, options, value, change) => {
    const s = el('select', {id});
    for (const [v, t] of options) s.append(el('option', {value:v, textContent:t}));
    s.value = value; if (s.selectedIndex < 0) s.selectedIndex = 0;
    s.addEventListener('change', () => change(s.value));
    return s;
  };
  document.head.append(el('style', {textContent:
    'body:has(#cpuKind option:is([value=leela],[value=patricia]):checked) :is(.sfOnly,#eloRow,#adaptRow),' +
    'body:not(:has(#cpuKind option[value=leela]:checked)) .leelaOpt,body:not(:has(#cpuKind option[value=patricia]:checked)) .patOpt{display:none!important}' +
    'body:not(:has(#cpuKind option[value=maia]:checked)) #maiaMsg{display:none!important}' +
    '#setupBody>:is(.leelaOpt,.patOpt,label:has(#cpuKind)){grid-column:1/-1}' +
    '#setupBody>#engBotMsg{grid-column:1/-1;order:2;font:.8rem/1.4 system-ui,sans-serif;color:var(--muted)}#engBotMsg:empty,#anaEngMsg:empty{display:none}' +
    '#anaEngMsg{font:.8rem/1.4 system-ui,sans-serif;color:var(--muted);margin-top:4px}#anaEng{max-width:7.5em;min-width:0}#mpv{flex:none;width:3.6em}#engMeta{white-space:nowrap}.engHead label{display:flex;align-items:center;gap:5px;white-space:nowrap}'}));
  const kind = $('cpuKind');
  if (LEELA_ON) kind.append(el('option', {value:'leela', textContent:'Leela Chess Zero'}));
  kind.append(el('option', {value:'patricia', textContent:'Patricia (attacker)'}));
  const botMsg = el('div', {id:'engBotMsg', className:'cpuOnly'}), anaMsg = el('div', {id:'anaEngMsg'});
  botMsg.setAttribute('role', 'status');
  const row = (cls, text, sel) => el('label', {className:'cpuOnly ' + cls}, text + ' ', sel);
  $('maiaRow').after(
    row('leelaOpt', 'Leela plays', picker('leelaLevel', Object.entries(LEELA).map(([k, v]) => [k, v.name]), pref.leela, v => { pref.leela = v; save(); })),
    row('patOpt', 'Patricia\u2019s strength', picker('patLevel', SKILL.map(e => [String(e), 'About ' + e]).concat([['full', 'Full strength']]), pref.patricia, v => { pref.patricia = v; save(); })),
    botMsg);
  const anaSel = picker('anaEng', [['sf', 'Stockfish'], ['leela', 'Leela'], ['patricia', 'Patricia']].filter(o => LEELA_ON || o[0] !== 'leela'), pref.ana, v => {
    pref.ana = v; save(); anaMsg.textContent = '';
    if (AN){ AN.info = null; renderEngine(); anaSchedule(); }
  });
  anaSel.setAttribute('aria-label', 'Analysis engine');
  anaSel.title = 'The engine for the live lines. Computer analysis of a whole game always uses Stockfish.';
  engMeta.before(anaSel); engLines.after(anaMsg);

  const ABOUT = {
    leela:['Leela learned chess by playing herself. This is her real network with a small search, so she is not at full power in a browser. First use downloads about 40 MB.', 'engines/leela/NOTICE.txt'],
    patricia:['Patricia will happily sacrifice her pieces to get at your king. First use downloads about 5 MB.', 'engines/patricia/NOTICE.txt']
  };
  const about = id => { const a = el('a', {href:ABOUT[id][1], target:'_blank', textContent:'License and source'}); botMsg.replaceChildren(ABOUT[id][0] + ' ', a); };
  const tell = (id, text) => { if (kind.value === id) botMsg.textContent = text; if (pref.ana === id) anaMsg.textContent = text; };

  // ----- one worker per engine, one question at a time -----
  // ask() resolves with the engine's move, or null when it was stopped or failed
  function client(o){
    let w = null, ready = false, job = null, next = null, count = 0;
    const end = move => { const j = job; job = null; if (j) j.res(j.dead ? null : move); const n = next; next = null; if (n) run(n); };
    const drop = () => { if (w) w.terminate(); w = null; ready = false; };
    const fail = why => { console.warn(o.id + ' engine:', why); drop(); if (o.retry && o.retry()){ if (job){ const j = job; job = null; run(j); } return; } if (job) job.failed = true; end(null); };
    function line(l){
      if (l.startsWith('info string error')) return fail(l);
      if (!ready){
        const load = l.match(/^info string load (\d+) (\d+)/);
        if (load) tell(o.id, `Loading ${o.name}\u2026 ${Math.round(100 * load[1] / load[2])}%`);
        if (l !== 'readyok') return;
        ready = true; tell(o.id, ''); if (kind.value === o.id) about(o.id);
      }
      if (!job) return;
      if (l.startsWith('bestmove')) return end(l.split(/\s+/)[1] || null);
      if (!job.dead && job.onLine) job.onLine(l);
    }
    function start(){
      if (w) return;
      tell(o.id, `Loading ${o.name}\u2026`);
      const mine = w = new Worker(o.url());
      w.onmessage = e => { if (w === mine) line(String(e.data)); };
      w.onerror = e => { if (w === mine) fail(e.message || 'worker error'); };
      w.postMessage(o.hello); w.postMessage('isready');
    }
    function run(j){
      if (j.dead){ j.res(null); return; }
      job = j; j.id = ++count; start(); for (const l of j.lines) w.postMessage(l.replace(/^go /, o.cancel ? `go id ${j.id} ` : 'go '));
    }
    function kill(j){
      if (!j || j.dead) return;
      j.dead = true;
      if (j !== job) return;
      if (o.cancel) o.cancel(w, j.id); else { drop(); end(null); }
    }
    return {
      start,
      ask(lines, onLine, live){
        return new Promise(res => {
          const j = {lines, onLine, live, res:m => res({move:m, failed:!!j.failed})};
          if (job){ if (next) next.res(null); next = j; kill(job); } else run(j);
        });
      },
      stopLive(){ if (next && next.live){ next.res(null); next = null; } if (job && job.live) kill(job); }
    };
  }
  let cpuOnly = false;
  const E = {
    leela:client({id:'leela', name:'Leela', hello:'uci', url:() => 'engines/leela/leela-worker.js' + (cpuOnly ? '?ep=wasm' : ''),
      cancel:(w, id) => w.postMessage('stop ' + id), retry:() => !cpuOnly && (cpuOnly = true)}),   // if the graphics card lets us down, try once more without it
    patricia:client({id:'patricia', name:'Patricia', hello:'uci', url:() => 'engines/patricia/patricia-worker.js'})
  };

  // ----- the computer opponent -----
  const isOn = () => kind.value === 'leela' || kind.value === 'patricia';
  kind.addEventListener('change', () => {
    botMsg.textContent = '';
    if (!isOn()) return;
    window.mimic = null;   // like Maia, this replaces any copied player
    about(kind.value); E[kind.value].start(); $('setupSum').textContent = setupSummary();
  });
  function gameLine(){   // the game so far, so the engine sees repetitions and the opening
    if (!log.length || (window.__ghost && window.__ghost.touched())) return 'position fen ' + toFen(cur);
    return `position fen ${toFen(log[0].prev)} moves ${log.map(e => uci(e.move)).join(' ')}`;
  }
  function draw(shares, power, least){   // a random move, likelier the more the engine likes it
    const top = Math.max(...shares.map(s => s[1]));
    const list = shares.filter(s => s[1] >= top * least).map(([m, p]) => [m, p ** power]);
    let r = Math.random() * list.reduce((t, s) => t + s[1], 0);
    return (list.find(s => (r -= s[1]) < 0) || list[0])[0];
  }
  let patGame = null;
  async function ask(id, o = {}){   // o.power, o.left and o.game: a bot that brings its own strength (js/bots.js)
    const left = o.left != null ? o.left / 25 : ck ? ckRemain(cur.turn) / 25 : Infinity;
    if (id === 'patricia'){
      const at = SKILL.indexOf(+(o.power || pref.patricia)) + 1 || FULL, ms = Math.max(80, Math.min(at === FULL ? 1500 : 250 + 40 * at, left));
      const lines = [`setoption name Skill_Level value ${at}`, 'setoption name MultiPV value 1', o.game || gameLine(), `go movetime ${Math.round(ms) + 50}`];
      if (patGame !== gameSeq){ patGame = gameSeq; lines.unshift('ucinewgame'); }
      return E.patricia.ask(lines);
    }
    const v = LEELA[pref.leela] || LEELA.think, legal = legalMoves.map(uci).join(' '), quick = v.nodes < 2 || left < 250;
    let shares = null;
    const r = await E.leela.ask([gameLine(), quick ? `go searchmoves ${legal}` : `go nodes ${v.nodes} movetime ${Math.round(Math.min(v.ms, left))} searchmoves ${legal}`],
      l => { if (l.startsWith('info string policy ')) shares = l.split(' ').slice(3).map(x => x.split(':')).map(([m, p]) => [m, +p]); });
    if (r.move && shares && quick){
      if (v.flat) r.move = draw(shares, v.flat, .004);
      else if (log.length < 8) r.move = draw(shares, 1, .35);   // some variety in the opening
    }
    return r;
  }
  async function move(){
    const id = kind.value, legal = legalMoves, my = gen;
    const r = await ask(id);
    if (my !== gen) return null;
    const m = r.move && legal.find(x => uci(x) === r.move);
    if (!m) botMsg.textContent = `${id === 'leela' ? 'Leela' : 'Patricia'} did not answer, so the standard computer played this move.`;
    return m || null;
  }

  // ----- the analysis board -----
  // Leela thinks in chances. This turns a chance into the pawn score that the evaluation bar turns back into the same chance
  const toCp = s => Math.round(Math.max(-1500, Math.min(1500, Math.log(Math.max(s, 1e-6) / Math.max(1 - s, 1e-6)) / .00368208)));
  function leelaLive(st, o, onInfo){
    const began = performance.now();
    let head = null, lines = [];
    return E.leela.ask([`position fen ${toFen(st)}`, `go nodes 3000 movetime ${o.time} searchmoves ${genLegal(st).map(uci).join(' ')}`], l => {
      if (l.startsWith('info string search ')){ head = l.split(' ').slice(3); lines = []; return; }
      if (!head || !l.startsWith('info string line ')) return;
      const pv = l.split(' ').slice(3), stat = (head[4 + lines.length] || '').split(':');
      const mv = pv.length === 1 && stat[2] === '1.0000' && genLegal(st).find(x => uci(x) === pv[0]), end = mv && termInfo(makeMove(st, mv));
      lines.push(stat[2] && stat[2] !== '-' ? end && end.win != null ? {cp:null, mate:1, pv} : {cp:toCp(+stat[2]), mate:null, pv} : null);
      if (lines.length !== head.length - 4) return;
      const [n, win, tie, loss] = head.map(Number), pc = x => Math.round(100 * x) + '%', good = lines.filter(Boolean).slice(0, o.multipv);
      if (!good.length) return;
      anaMsg.textContent = `White wins ${pc(st.turn === 'w' ? win : loss)}, draw ${pc(tie)}, Black wins ${pc(st.turn === 'w' ? loss : win)}.`;
      onInfo({depth:0, nodes:n, time:performance.now() - began, lines:good, note:n + ' nodes'});
    }, true);
  }
  function patriciaLive(st, o, onInfo){
    let depth = 0, lines = [];
    const want = Math.min(o.multipv, genLegal(st).length);
    return E.patricia.ask([`setoption name Skill_Level value ${FULL}`, `setoption name MultiPV value ${o.multipv}`, `position fen ${toFen(st)}`, `go depth 30 movetime ${o.time}`], l => {
      const m = l.match(/^info multipv (\d+) depth (\d+) .*?score (cp|mate) (-?\d+) nodes (\d+) .*?time (\d+) pv (.+)$/);
      if (!m) return;
      if (+m[2] !== depth){ depth = +m[2]; lines = []; }
      lines[m[1] - 1] = {cp:m[3] === 'cp' ? +m[4] : null, mate:m[3] === 'mate' ? +m[4] : null, pv:m[7].trim().split(/\s+/)};
      if (+m[1] === want && lines.filter(Boolean).length === want) onInfo({depth, nodes:+m[5], time:+m[6], lines});
    }, true);
  }
  window.Engines = {
    on:isOn, move,
    play: async (id, power, legal, o) => { const r = await ask(id, {...o, power}); return r.move && legal.find(x => uci(x) === r.move) || null; },
    stop(){ E.leela.stopLive(); E.patricia.stopLive(); },
    live(st, o, onInfo){   // false when Stockfish should do it
      const id = pref.ana;
      if (!E[id]) return false;
      Eng.stop(); anaMsg.textContent = '';
      (id === 'leela' ? leelaLive : patriciaLive)(st, o, onInfo).then(r => {
        if (!r.failed) return;
        anaMsg.textContent = `${id === 'leela' ? 'Leela' : 'Patricia'} did not load, so this is Stockfish.`;
        Eng.go(toFen(st), o, onInfo, () => {});
      });
      return true;
    }
  };
})();
