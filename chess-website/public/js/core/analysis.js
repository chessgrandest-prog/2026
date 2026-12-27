// ===== analysis board & game review =====
const E = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
const WORKER_SRC = 'importScripts(' + JSON.stringify(new URL('js/core/engine.js', document.baseURI).href) + ');\nself.onmessage=function(e){var d=e.data;if(d.cmd!=="go")return;var a=makeAnalysis(d.fen,d.opts),i;while((i=a.step())){i.id=d.id;self.postMessage(i);}self.postMessage({id:d.id,done:true});};';
const REVIEW_Q = {fast:{depth:8, time:200}, normal:{depth:10, time:450}, deep:{depth:12, time:1200}};
const engToggle = $('engToggle'), mpvSel = $('mpv'), engLines = $('engLines'), engMeta = $('engMeta');
const revBox = $('revBox'), revBtn = $('revBtn'), revQ = $('revQ');
const evalbar = $('evalbar'), evbW = $('evbW'), evbT = $('evbT'), arrowsEl = $('arrows');
const impDlg = $('impDlg'), pgnText = $('pgnText'), impMsg = $('impMsg');
let AN = null;

// ----- Stockfish (optional). It runs from two files that sit next to this page. If they are missing, the built-in engine is used. -----
const SF_URL = 'stockfish-19-lite-single.js';   // the matching .wasm file must be in the same folder
const SF = {
  state:'idle', w:null, readyP:null, outstanding:0, cur:null, mpv:1, elo:null, wd:0,
  ok(){ return this.state === 'ready'; },
  init(){
    if (this.readyP) return this.readyP;
    this.state = 'loading';
    this.readyP = new Promise(resolve => {
      let w, timer = 0, booted = false;
      const fail = why => {
        clearTimeout(timer); console.warn('Stockfish not available:', why);
        if (this.w === w) this.w = null;
        try { if (w) w.terminate(); } catch (e) {}
        this.state = 'failed'; this.outstanding = 0;
        const c = this.cur; this.cur = null;
        if (c && c.onFail) c.onFail();
        resolve(false);
      };
      try { w = new Worker(SF_URL); } catch (e){ return fail(e); }
      this.w = w; this.mpv = 1; this.elo = null; this.outstanding = 0;
      w.onerror = e => fail((e && e.message) || 'worker error');
      w.onmessage = e => {
        const line = typeof e.data === 'string' ? e.data : '';
        if (!booted){
          if (line === 'uciok'){ w.postMessage('setoption name Hash value 32'); w.postMessage('isready'); }
          else if (line === 'readyok'){ booted = true; clearTimeout(timer); this.state = 'ready'; resolve(true); }
        } else this.line(line);
      };
      w.postMessage('uci');
      timer = setTimeout(() => fail('timed out'), 45000);
    });
    return this.readyP;
  },
  waitReady(ms){
    if (this.state === 'failed') return Promise.resolve(false);
    return Promise.race([this.init(), new Promise(r => setTimeout(() => r(false), ms))]);
  },
  line(l){
    if (l.startsWith('info ')) return this.info(l);
    if (!l.startsWith('bestmove')) return;
    this.outstanding = Math.max(0, this.outstanding - 1);
    const c = this.cur;
    if (!c || this.outstanding > 0) return;   // the answer to a search we already abandoned
    this.cur = null; this.flush(c);
    const b = l.split(/\s+/)[1];
    if (c.onDone) c.onDone(b && b !== '(none)' ? b : null);
  },
  info(l){
    const c = this.cur;
    if (!c || / (lowerbound|upperbound)( |$)/.test(l)) return;
    const d = l.match(/ depth (\d+)/), s = l.match(/ score (cp|mate) (-?\d+)/), p = l.match(/ pv (.+)$/);
    if (!d || !s || !p) return;
    const idx = +((l.match(/ multipv (\d+)/) || [0, 1])[1]);
    if (idx > c.mpv) return;
    const depth = +d[1];
    if (depth !== c.depth){ c.depth = depth; c.lines = []; }
    const pv = p[1].trim().split(/\s+/);
    c.lines[idx - 1] = s[1] === 'cp' ? {cp:+s[2], mate:null, pv} : {cp:null, mate:+s[2], pv};
    const n = l.match(/ nodes (\d+)/), t = l.match(/ time (\d+)/);
    if (n) c.nodes = +n[1];
    if (t) c.time = +t[1];
    c.dirty = true;
    if (idx === c.mpv) this.flush(c);
    else if (!c.timer) c.timer = setTimeout(() => { c.timer = 0; if (this.cur === c) this.flush(c); }, 40);
  },
  flush(c){
    if (c.timer){ clearTimeout(c.timer); c.timer = 0; }
    if (c.dirty && c.onInfo){ c.dirty = false; c.onInfo({depth:c.depth, nodes:c.nodes, time:c.time, lines:c.lines.filter(Boolean).map(x => ({cp:x.cp, mate:x.mate, pv:x.pv}))}); }
  },
  go(fen, o, onInfo, onDone, onFail){
    if (!this.ok()){ if (onFail) onFail(); return; }
    const w = this.w;
    if (this.cur && this.cur.timer) clearTimeout(this.cur.timer);
    if (this.outstanding > 0){ w.postMessage('stop'); this.watch(); }
    const mpv = Math.max(1, o.multipv || 1), elo = o.elo ? Math.max(1320, Math.min(3190, o.elo)) : 0;
    if (this.mpv !== mpv){ w.postMessage('setoption name MultiPV value ' + mpv); this.mpv = mpv; }
    if (this.elo !== elo){
      if (elo){ w.postMessage('setoption name UCI_LimitStrength value true'); w.postMessage('setoption name UCI_Elo value ' + elo); }
      else w.postMessage('setoption name UCI_LimitStrength value false');
      this.elo = elo;
    }
    this.cur = {onInfo, onDone, onFail, mpv, lines:[], depth:-1, nodes:0, time:0, dirty:false, timer:0};
    w.postMessage('position fen ' + fen);
    w.postMessage('go' + (o.depth ? ' depth ' + o.depth : '') + (o.time ? ' movetime ' + Math.round(o.time) : '') + (o.depth || o.time ? '' : ' depth 20'));
    this.outstanding++;
  },
  stop(){
    const c = this.cur; this.cur = null;
    if (c && c.timer) clearTimeout(c.timer);
    if (this.outstanding > 0 && this.w){ this.w.postMessage('stop'); this.watch(); }
  },
  watch(){   // if an abandoned search never answers, the engine ignored "stop": restart it
    clearTimeout(this.wd);
    this.wd = setTimeout(() => { if (this.outstanding - (this.cur ? 1 : 0) > 0) this.reset(); }, 1000);
  },
  reset(){
    const c = this.cur; this.cur = null;
    try { if (this.w) this.w.terminate(); } catch (e) {}
    this.w = null; this.readyP = null; this.state = 'idle'; this.outstanding = 0;
    if (c && c.onFail) c.onFail();
    this.init();
  },
  best(fen, o){
    return new Promise((res, rej) => this.go(fen, o, null, b => b ? res(b) : rej(new Error('no move')), () => rej(new Error('engine failed'))));
  },
  evalCp(fen, ms){   // quick full-strength score for the side to move, in centipawns (mate counts as +-10000)
    return new Promise(res => {
      let last = null;
      this.go(fen, {time:ms, multipv:1}, info => { const l = info.lines && info.lines[0]; if (l) last = l.mate != null ? (l.mate > 0 ? 10000 : -10000) : l.cp; }, () => res(last), () => res(null));
    });
  }
};
// Computer levels that use Stockfish: strength in Elo (0 = full strength) and thinking time in ms. Casual always uses the built-in engine.
const SF_LEVELS = [null, {elo:1500, ms:350}, {elo:2000, ms:700}, {elo:2600, ms:1000}, {elo:0, ms:1500}];

// ----- engine manager: Stockfish when it is available, otherwise a Web Worker that runs js/core/engine.js -----
const Eng = {
  worker:null, id:0, busy:false, tok:0, noWorker:false, onInfo:null, onDone:null, pending:null,
  spawn(){
    if (this.worker || this.noWorker) return;
    try {
      const url = URL.createObjectURL(new Blob([WORKER_SRC], {type:'text/javascript'}));
      const w = new Worker(url);
      w.onmessage = e => this.msg(e.data);
      w.onerror = () => {
        this.noWorker = true;
        try { w.terminate(); } catch (e) {}
        this.worker = null;
        const p = this.pending;
        if (this.busy && p){ this.busy = false; this.go(p.fen, p.opts, p.onInfo, p.onDone); }
      };
      this.worker = w;
    } catch (e){ this.noWorker = true; }
  },
  go(fen, opts, onInfo, onDone){
    this.stop();
    this.id++; this.busy = true;
    this.onInfo = onInfo; this.onDone = onDone; this.pending = {fen, opts, onInfo, onDone};
    const id = this.id;
    if (SF.ok()){
      const so = {depth: opts.depth >= 20 ? opts.depth : opts.depth + 4, time: opts.time, multipv: opts.multipv};
      SF.go(fen, so,
        info => { if (id === this.id && this.onInfo){ info.sf = true; this.onInfo(info); } },
        () => { if (id !== this.id) return; const f = this.onDone; this.busy = false; this.onDone = this.onInfo = this.pending = null; if (f) f(); },
        () => { if (id === this.id) this.goBuiltin(fen, opts, id); });
      return;
    }
    SF.init();
    this.goBuiltin(fen, opts, id);
  },
  goBuiltin(fen, opts, id){
    this.spawn();
    if (this.worker) this.worker.postMessage({cmd:'go', id, fen, opts});
    else this.runLocal(fen, opts, id);
  },
  msg(d){
    if (d.id !== this.id) return;
    if (d.done){
      const f = this.onDone;
      this.busy = false; this.onDone = this.onInfo = this.pending = null;
      if (f) f();
    } else if (this.onInfo) this.onInfo(d);
  },
  stop(){
    SF.stop(); if (window.Engines) Engines.stop();
    if (this.busy && this.worker){ try { this.worker.terminate(); } catch (e) {} this.worker = null; }
    this.busy = false; this.tok++; this.onInfo = this.onDone = this.pending = null;
  },
  runLocal(fen, opts, id){
    const tok = ++this.tok;
    const a = makeAnalysis(fen, {depth:Math.min(opts.depth, 9), time:Math.min(opts.time, 1500), multipv:opts.multipv});
    const tick = () => {
      if (tok !== this.tok || id !== this.id) return;
      const info = a.step();
      if (info){ info.id = id; if (this.onInfo) this.onInfo(info); setTimeout(tick, 0); }
      else { const f = this.onDone; this.busy = false; this.onDone = this.onInfo = this.pending = null; if (f) f(); }
    };
    setTimeout(tick, 0);
  }
};

// ----- evaluation helpers (all evals are from White's point of view) -----
function winPct(ev){
  if (ev.win != null) return ev.win;
  if (ev.mate != null) return ev.mate > 0 ? 100 : 0;
  const cp = Math.max(-1500, Math.min(1500, ev.cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}
const povWin = (ev, color) => color === 'w' ? winPct(ev) : 100 - winPct(ev);
function fmtEval(ev){
  if (!ev) return '';
  if (ev.label) return ev.label;
  if (ev.mate != null) return ev.mate > 0 ? '#' + ev.mate : '-#' + Math.abs(ev.mate);
  const v = ev.cp / 100;
  return (v > 0 ? '+' : '') + v.toFixed(2);
}
function lineEv(l, turn){
  const f = turn === 'w' ? 1 : -1;
  return l.mate != null ? {cp:null, mate:l.mate * f} : {cp:(l.cp * f) || 0, mate:null};
}
function termInfo(st){
  if (genLegal(st).length) return null;
  if (inCheck(st)) return {win: st.turn === 'w' ? 0 : 100, label: st.turn === 'w' ? '0-1' : '1-0'};
  return {cp:0, mate:null, label:'\u00BD-\u00BD'};
}
function pvToSan(st, ucis){
  const out = []; let s = st;
  for (const u of ucis){
    const legal = genLegal(s);
    const m = legal.find(x => uci(x) === u);
    if (!m) break;
    out.push(toSAN(s, m, legal));
    s = makeMove(s, m);
  }
  return out;
}
function pvText(st, sans){
  let n = st.full, white = st.turn === 'w';
  return sans.slice(0, 12).map((s, j) => {
    let t = '';
    if (white) t = n + '. '; else if (j === 0) t = n + '... ';
    if (!white) n++;
    white = !white;
    return t + s;
  });
}
function uciToSan(st, u){
  const legal = genLegal(st);
  const m = legal.find(x => uci(x) === u);
  return m ? toSAN(st, m, legal) : u;
}

// ----- move tree -----
function mainline(){
  const out = [AN.root]; let n = AN.root;
  while (n.kids.length){ n = n.kids[0]; out.push(n); }
  return out;
}
function anaInit(st, meta){
  Eng.stop();
  if (AN) clearTimeout(AN.timer);
  const root = {id:0, parent:null, kids:[], mv:null, uci:'', san:'', st, ply:0, cls:null};
  AN = {root, node:root, n:0, byId:new Map([[0, root]]), engineOn:true, mpv:+mpvSel.value || 2, review:null, reviewing:false, rv:null,
        runId:0, retry:null, info:null, note:null, judging:false, hero:null, timer:0,
        meta:Object.assign({white:'White', black:'Black', result:'*'}, meta || {})};
}
function addChild(parent, m){
  const code = uci(m);
  for (const k of parent.kids) if (k.uci === code) return k;
  const legal = genLegal(parent.st);
  const node = {id:++AN.n, parent, kids:[], mv:m, uci:code, san:toSAN(parent.st, m, legal), st:makeMove(parent.st, m), ply:parent.ply + 1, cls:null};
  parent.kids.push(node);
  AN.byId.set(node.id, node);
  return node;
}
function anaStart(src){
  src = src || {};
  anaInit(src.start || initial(), src.meta);
  AN.hero = src.hero || null;
  if (src.moves){ let n = AN.root; for (const m of src.moves) n = addChild(n, m); }
  blReview.setClocks(src.clk, src.tc);
  AN.own = src.own ? {...src.own, id:blReview.idOf(mainline(), AN.hero)} : null;   // a game you played: its review counts in your stats
  flipped = !!src.flipped;
  gen++; busy = false; result = null; ck = null; puz = null;
  premoves = []; clearMarks(); gameSeq++;
  anaGo(AN.root);
}
function anaGo(node){
  const prev = AN.node;
  animMove = (!noAnim && S.anim !== 'off' && node.mv && node.parent === prev)
    ? {from:node.mv.from, to:node.mv.to, cap:node.mv.cap, ep:node.mv.ep, castle:node.mv.castle} : null;
  noAnim = false;
  clearMarks();
  AN.node = node; cur = node.st; lastMove = node.mv; sel = null;
  legalMoves = genLegal(cur);
  AN.info = null; AN.note = null; AN.runId++;
  if (node.term === undefined) node.term = termInfo(cur);
  update();
  if (node.mv && node.parent === prev) fxAfterMove(node.mv, node.san);
  anaSchedule();
}
function anaPlay(m){
  if (AN.judging) return;
  if (AN.retry && AN.retry.active && AN.retry.state === 'ask') return retryTry(m);
  const nd = addChild(AN.node, m);
  anaGo(nd);
  Snd.forMove(nd.san);
}
function anaPlayUcis(node, ucis){
  let n = node;
  for (const u of ucis){
    const m = genLegal(n.st).find(x => uci(x) === u);
    if (!m) break;
    n = addChild(n, m);
  }
  if (n !== node) anaGo(n);
}
// puts a line behind a move and steps to its first move, so the arrows walk through the rest
function anaShow(node, ucis){
  let n = node, first = null;
  for (const u of ucis){ const m = genLegal(n.st).find(x => uci(x) === u); if (!m) break; n = addChild(n, m); first = first || n; }
  if (first) anaGo(first);
}
function anaDelete(){
  const n = AN.node;
  if (!n.parent) return;
  const p = n.parent, wasMain = mainline().includes(n);
  p.kids = p.kids.filter(k => k !== n);
  if (wasMain){ AN.review = null; mainline().forEach(x => { x.cls = null; x.kind = null; x.ev = null; x.best = null; }); }
  anaGo(p);
}

// ----- live engine -----
function anaSchedule(){
  if (!AN) return;
  clearTimeout(AN.timer);
  if (AN.reviewing || AN.judging || (AN.retry && AN.retry.active)) return;
  Eng.stop();
  AN.timer = setTimeout(anaEngineRun, 160);
}
function anaEngineRun(){
  if (!AN || mode !== 'ana' || !AN.engineOn || AN.reviewing || AN.judging) return;
  const node = AN.node;
  if (node.term) return;
  const st = node.st, my = ++AN.runId;
  const opts = {depth:20, time:12000, multipv:AN.mpv}, show = info => {
    if (!AN || my !== AN.runId || AN.node !== node) return;
    AN.info = {depth:info.depth, nodes:info.nodes, time:info.time, sf:info.sf, note:info.note,
      lines:info.lines.map(l => ({ev:lineEv(l, st.turn), pv:l.pv, san:pvToSan(st, l.pv)}))};
    renderEngine();
  };
  if (!(window.Engines && Engines.live(st, opts, show))) Eng.go(toFen(st), opts, show, () => {});
}

// ----- rendering -----
// what the review says about a move: the verdict, why it was bad (js/explain.js), what was better, and links that show both on the board
function anaVerdict(node){
  const why = blExplain(node), best = node.drop >= 2 && node.parent.best ? uciToSan(node.parent.st, node.parent.best) : '', links = [];
  const link = (text, fn) => { const a = E('a', 'lnk', text); a.href = '#'; a.onclick = ev => { ev.preventDefault(); fn(); }; links.push(links.length ? ' \u00B7 ' : ' ', a); };
  if (why && why.line.length) link('Show why', () => anaShow(node, why.line));
  if (best) link(links.length ? 'Play ' + best : 'Play it', () => anaPlayUcis(node.parent, [node.parent.best]));
  return [blReview.sentence(node) + (why ? ' ' + why.text : '') + (best && !(why && why.best) ? ' Best was ' + best + '.' : ''), ...links];
}
function anaStatus(){
  const node = AN.node, r = AN.retry;
  statusEl.className = ''; statusEl.textContent = '';
  if (r && r.active){ statusEl.textContent = r.msg || ''; if (r.warn) statusEl.className = 'warn'; return; }
  if (AN.note){ statusEl.textContent = AN.note; return; }
  if (node.term){
    statusEl.className = 'over';
    statusEl.textContent = node.term.win != null ? `Checkmate. ${node.term.win === 100 ? 'White' : 'Black'} wins.` : 'Stalemate. The game is a draw.';
    return;
  }
  if (blReview.sentence(node)){ statusEl.className = node.cls && node.cls !== 'inaccuracy' ? 'warn' : ''; statusEl.append(...anaVerdict(node)); return; }
  const side = cur.turn === 'w' ? 'White' : 'Black';
  statusEl.textContent = inCheck(cur) ? `${side} to move. ${side} is in check.` : `${side} to move.`;
}

function moveTok(n, needNum){
  const sp = E('span', 'mv' + (n === AN.node ? ' now' : '') + (n.cls ? ' ' + n.cls : ''));
  sp.dataset.id = n.id;
  let t = '';
  if (n.parent.st.turn === 'w') t = n.parent.st.full + '. ';
  else if (needNum) t = n.parent.st.full + '... ';
  sp.textContent = t + n.san;
  if (n.kind && blReview.MARKED.includes(n.kind)) sp.append(blReview.mark(n.kind));
  return sp;
}
function lineNodes(parent, needNum){
  const out = [];
  let p = parent;
  while (p.kids.length){
    const n = p.kids[0];
    out.push(moveTok(n, needNum)); needNum = false;
    for (let k = 1; k < p.kids.length; k++){
      const v = E('span', 'var');
      v.append('(', moveTok(p.kids[k], true), ...lineNodes(p.kids[k], false), ')');
      out.push(v); needNum = true;
    }
    p = n;
  }
  return out;
}
function renderTree(){
  movesEl.innerHTML = '';
  if (!AN.root.kids.length){
    movesEl.appendChild(E('p', 'empty', 'Move the pieces on the board for either side, or import a game.'));
    return;
  }
  movesEl.append(...lineNodes(AN.root, true));
  const now = movesEl.querySelector('.mv.now');
  if (now){
    const r = now.getBoundingClientRect(), pr = movesEl.getBoundingClientRect(), k = pr.height / movesEl.offsetHeight || 1;   // k: the column can be drawn smaller
    if (r.bottom > pr.bottom) movesEl.scrollTop += (r.bottom - pr.bottom) / k + 8;
    else if (r.top < pr.top) movesEl.scrollTop -= (pr.top - r.top) / k + 8;
  }
}

function setBar(ev){
  const w = ev ? winPct(ev) : 50;
  evbW.style.height = w + '%';
  evalbar.classList.toggle('flip', flipped);
  const whiteLeads = w >= 50;
  evbT.textContent = !ev ? '' : (ev.label || ev.mate != null) ? fmtEval(ev) : ((ev.cp > 0 ? '+' : '') + (ev.cp / 100).toFixed(1));
  evbT.style.top = evbT.style.bottom = '';
  if (whiteLeads !== flipped) evbT.style.bottom = '0'; else evbT.style.top = '0';
  evbT.style.color = whiteLeads ? '#22262d' : '#ece9e2';
}
const uciArrow = (u, k) => ({from:uciSq(u, 0), to:uciSq(u, 2), cls:k});
function drawArrows(list){ drawArrowsTo(arrowsEl, list); }

function renderEngine(){
  if (!AN) return;
  const node = AN.node, st = node.st, r = AN.retry;
  engToggle.classList.toggle('on', AN.engineOn); evalbar.classList.toggle('off', !AN.engineOn);
  engLines.innerHTML = ''; engMeta.textContent = '';
  let ev = node.ev || null, arrows = [];
  const msg = t => engLines.appendChild(E('div', 'engMsg', t));
  if (node.term){ ev = node.term; msg('Game over.'); }
  else if (r && r.active){
    msg('Engine lines are hidden while you practice.');
    if (r.state === 'shown' && r.pos.best) arrows = [uciArrow(r.pos.best, 0)];
  }
  else if (AN.reviewing) msg('Analyzing the game\u2026');
  else if (!AN.engineOn) msg(window.__acct && window.__acct.watching() ? 'The engine is off while you watch. Press Engine if you want spoilers.' : 'Engine is off.');
  else if (!AN.info) msg('Thinking\u2026');
  else {
    const info = AN.info;
    ev = info.lines[0].ev;
    engMeta.textContent = info.note || 'depth ' + info.depth;
    info.lines.forEach((l, li) => {
      const row = E('div', 'eline');
      row.append(E('span', 'ev', fmtEval(l.ev)));
      const pv = E('div', 'pv');
      pvText(st, l.san).forEach((t, j) => { const sp = E('span', 'pvm', t); sp.dataset.l = li; sp.dataset.j = j; pv.append(sp); });
      row.append(pv); engLines.append(row);
      if (l.pv[0]) arrows.push(uciArrow(l.pv[0], li));
    });
  }
  setBar(ev);
  drawArrows(arrows);
}

function renderReviewBox(){
  revBox.innerHTML = '';
  const R = AN.review, rv = AN.rv, r = AN.retry;
  if (!AN.reviewing && !R){ revBox.hidden = true; return; }
  revBox.hidden = false;
  if (AN.reviewing){
    revBox.append(E('div', 'engMsg', rv.extra ? `Looking for brilliant moves\u2026 ${rv.extra[0] + 1} of ${rv.extra[1]}` : rv.doubt ? `Double-checking ${rv.doubt} suspicious move${rv.doubt === 1 ? '' : 's'}\u2026` : `Analyzing move ${Math.min(rv.i, rv.n - 1)} of ${rv.n - 1}\u2026`));
    const bar = E('div', 'pbar'), fill = E('i');
    fill.style.width = (rv.extra ? 60 + 40 * rv.extra[0] / rv.extra[1] : 60 * rv.i / rv.n) + '%';
    bar.append(fill); revBox.append(bar);
    const cb = E('button', '', 'Cancel'); cb.onclick = reviewCancel;
    revBox.append(cb);
    return;
  }
  revBox.append(...blReview.box(R));
  if (r && r.active){
    const bar = E('div', 'acts');
    const mk = (t, f) => { const b = E('button', '', t); b.onclick = f; bar.append(b); };
    if (r.state === 'ask') mk('Show solution', retrySolution);
    mk(r.state === 'ask' ? 'Skip' : 'Next', retryNext);
    mk('Exit', retryExit);
    revBox.append(bar);
  } else {
    const n = retryList().length;
    const b = E('button', 'primary', n ? `Learn from your mistakes (${n})` : 'No mistakes to learn from');
    b.disabled = !n; b.onclick = retryStart;
    revBox.append(b);
  }
}

function renderAna(){
  movesEl.classList.add('ana');
  renderTree(); renderEngine(); renderReviewBox();
  $('nFirst').disabled = $('nPrev').disabled = !AN.node.parent;
  $('nNext').disabled = $('nLast').disabled = !AN.node.kids.length;
  $('delBtn').disabled = !AN.node.parent;
  revBtn.disabled = AN.reviewing || !AN.root.kids.length;
  revBtn.textContent = AN.review ? 'Re-analyze' : 'Computer analysis';
}

// ----- game review -----
function startReview(){
  if (!AN || AN.reviewing || !AN.root.kids.length) return;
  Eng.stop(); clearTimeout(AN.timer);
  const nodes = mainline();
  nodes.forEach(n => { n.ev = null; n.best = null; n.pv = null; n.cls = null; n.kind = null; n.drop = null; n.two = n.gift = n.gave = undefined; });
  AN.retry = null; AN.review = null; AN.reviewing = true; AN.info = null;
  AN.rv = {i:0, n:nodes.length, nodes, q:REVIEW_Q[revQ.value] || REVIEW_Q.normal};
  update();
  reviewNext();
}
function reviewNext(){
  const rv = AN && AN.rv;
  if (!rv || !AN.reviewing) return;
  if (rv.i >= rv.n) return reviewDoubt();
  const node = rv.nodes[rv.i];
  if (node.term === undefined) node.term = termInfo(node.st);
  if (node.term){ node.ev = node.term; rv.i++; return reviewNext(); }
  let last = null;
  Eng.go(toFen(node.st), {depth:rv.q.depth, time:rv.q.time, multipv:1}, info => { last = info; }, () => {
    if (!AN || AN.rv !== rv || !AN.reviewing) return;
    if (last){ const l = last.lines[0]; node.ev = lineEv(l, node.st.turn); node.best = l.pv[0]; node.pv = l.pv.slice(0, 12); }
    else node.ev = {cp:0, mate:null};
    rv.i++;
    renderReviewBox();
    setTimeout(reviewNext, 0);
  });
}
// how much worse than the best move a move was, in winning chances
function moveDrop(a, b){
  return b.uci === a.best ? 0 : Math.max(0, povWin(a.ev, a.st.turn) - povWin(b.ev, a.st.turn));
}
function doubtful(nodes, mark){   // the next position that needs a longer look, and how many moves are waiting for one
  let node = null, bad = 0;
  for (let i = 1; i < nodes.length; i++){
    if (Math.abs(winPct(nodes[i - 1].ev) - winPct(nodes[i].ev)) < 8) continue;   // up or down: a jump either way means one of the two looks missed something
    const todo = [nodes[i], nodes[i - 1]].find(n => !n.term && n.sure !== mark);
    if (todo){ bad++; node = node || todo; }
  }
  return {node, bad};
}
// A quick look can miss a sacrifice that wins. Before a move is called a mistake, both positions around it get a longer look.
function reviewDoubt(){
  const rv = AN.rv, {node, bad} = doubtful(rv.nodes, rv);
  if (!node) return blReview.look(rv, reviewDone);
  rv.doubt = bad; renderReviewBox();
  let last = null;
  Eng.go(toFen(node.st), {depth:rv.q.depth + 6, time:Math.min(rv.q.time * 4, 2000), multipv:1}, info => { last = info; }, () => {
    if (!AN || AN.rv !== rv || !AN.reviewing) return;
    node.sure = rv;
    if (last){ const l = last.lines[0]; node.ev = lineEv(l, node.st.turn); node.best = l.pv[0]; node.pv = l.pv.slice(0, 12); }
    setTimeout(reviewDoubt, 0);
  });
}
function reviewDone(){
  AN.review = gradeMoves(AN.rv.nodes);
  blReview.save(AN.rv.nodes, AN.review, AN.hero, AN.own, true, AN.meta && AN.meta.result);
  AN.reviewing = false; AN.rv = null;
  update();
  anaSchedule();
}
function reviewCancel(){
  if (!AN || !AN.reviewing) return;
  Eng.stop();
  mainline().forEach(n => { n.ev = null; n.best = null; });
  AN.reviewing = false; AN.rv = null;
  update(); anaSchedule();
}

// ----- learn from your mistakes -----
function retryList(){
  return mainline().slice(1).filter(n => (n.cls === 'mistake' || n.cls === 'blunder') && (!AN.hero || n.parent.st.turn === AN.hero));
}
function retryStart(){
  const list = retryList();
  if (!list.length) return;
  Eng.stop(); clearTimeout(AN.timer);
  AN.retry = {list, idx:0, active:true, solved:0, state:'ask', msg:'', warn:false, pos:null};
  if (AN.hero) flipped = AN.hero === 'b';
  retryShow();
}
function retryShow(){
  const r = AN.retry, bad = r.list[r.idx];
  r.state = 'ask'; r.warn = false; r.pos = bad.parent;
  r.msg = r.list.length === 1 ? `Find a better move than ${bad.san}.` : `Mistake ${r.idx + 1} of ${r.list.length}: find a better move than ${bad.san}.`;
  anaGo(bad.parent);
}
function retryTry(m){
  const r = AN.retry, bad = r.list[r.idx], pos = bad.parent;
  if (r.state !== 'ask' || AN.judging) return;
  if (uci(m) === bad.uci){ r.msg = `${bad.san} is the move from the game. Try something else.`; r.warn = true; update(); return; }
  const accept = () => {
    r.state = 'good'; r.warn = false; r.solved++; r.msg = 'Good move! That fixes it.';
    anaGo(addChild(pos, m));
  };
  if (uci(m) === pos.best) return accept();
  const after = makeMove(pos.st, m);
  const finish = ev => {
    AN.judging = false;
    const drop = povWin(pos.ev, pos.st.turn) - povWin(ev, pos.st.turn);
    if (drop < 5) accept();
    else { r.msg = 'Not the best move. Try again.'; r.warn = true; anaGo(pos); }
  };
  const t = termInfo(after);
  if (t) return finish(t);
  AN.judging = true; r.msg = 'Checking your move\u2026'; r.warn = false; update();
  let last = null;
  Eng.go(toFen(after), {depth:10, time:600, multipv:1}, info => { last = info; }, () => {
    if (!AN || AN.retry !== r) return;
    finish(last ? lineEv(last.lines[0], after.turn) : {cp:0, mate:null});
  });
}
function retrySolution(){
  const r = AN.retry;
  if (!r || r.state !== 'ask') return;
  r.state = 'shown'; r.warn = false;
  r.msg = `The best move was ${r.pos.best ? uciToSan(r.pos.st, r.pos.best) : 'not found'}.`;
  update();
}
function retryNext(){
  const r = AN.retry;
  if (!r) return;
  r.idx++;
  if (r.idx >= r.list.length){
    const note = `Practice finished: you fixed ${r.solved} of ${r.list.length}.`;
    AN.retry = null; anaGo(AN.node); AN.note = note; update();
  } else retryShow();
}
function retryExit(){ AN.retry = null; AN.judging = false; anaGo(AN.node); }

