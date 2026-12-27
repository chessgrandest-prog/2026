// ===== opening names: a small built-in list, upgraded with the Lichess opening database when it can be loaded =====
const OPN = {map:new Map()};
const OPN_CACHE = 'chessfile.openings.v1';
const OPN_URLS = ['a', 'b', 'c', 'd', 'e'].map(l => 'https://raw.githubusercontent.com/lichess-org/chess-openings/master/' + l + '.tsv');
const OPN_CORE = `A00|Amar Opening|1. Nh3
A00|Van Geet Opening|1. Nc3
A00|Hungarian Opening|1. g3
A00|Polish Opening|1. b4
A00|Grob Opening|1. g4
A01|Nimzo-Larsen Attack|1. b3
A02|Bird Opening|1. f4
A03|Bird Opening: Dutch Variation|1. f4 d5
A04|Zukertort Opening|1. Nf3
A07|King's Indian Attack|1. Nf3 d5 2. g3
A09|Réti Opening|1. Nf3 d5 2. c4
A10|English Opening|1. c4
A15|English Opening: Anglo-Indian Defense|1. c4 Nf6
A20|English Opening: Reversed Sicilian|1. c4 e5
A30|English Opening: Symmetrical Variation|1. c4 c5
A40|Queen's Pawn Game|1. d4
A40|Englund Gambit|1. d4 e5
A43|Old Benoni Defense|1. d4 c5
A45|Indian Defense|1. d4 Nf6
A45|Trompowsky Attack|1. d4 Nf6 2. Bg5
A46|Torre Attack|1. d4 Nf6 2. Nf3 e6 3. Bg5
A51|Indian Defense: Budapest Defense|1. d4 Nf6 2. c4 e5
A57|Benko Gambit|1. d4 Nf6 2. c4 c5 3. d5 b5
A60|Benoni Defense|1. d4 Nf6 2. c4 c5 3. d5 e6
A80|Dutch Defense|1. d4 f5
A83|Dutch Defense: Staunton Gambit|1. d4 f5 2. e4 fxe4 3. Nc3 Nf6 4. Bg5
B00|King's Pawn Game|1. e4
B00|Nimzowitsch Defense|1. e4 Nc6
B00|Owen Defense|1. e4 b6
B00|St. George Defense|1. e4 a6
B01|Scandinavian Defense|1. e4 d5
B02|Alekhine Defense|1. e4 Nf6
B06|Modern Defense|1. e4 g6
B07|Pirc Defense|1. e4 d6 2. d4 Nf6 3. Nc3
B10|Caro-Kann Defense|1. e4 c6
B12|Caro-Kann Defense: Advance Variation|1. e4 c6 2. d4 d5 3. e5
B13|Caro-Kann Defense: Exchange Variation|1. e4 c6 2. d4 d5 3. exd5 cxd5
B14|Caro-Kann Defense: Panov Attack|1. e4 c6 2. d4 d5 3. exd5 cxd5 4. c4
B17|Caro-Kann Defense: Karpov Variation|1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nd7
B18|Caro-Kann Defense: Classical Variation|1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5
B20|Sicilian Defense|1. e4 c5
B21|Sicilian Defense: Smith-Morra Gambit|1. e4 c5 2. d4 cxd4 3. c3
B22|Sicilian Defense: Alapin Variation|1. e4 c5 2. c3
B23|Sicilian Defense: Closed|1. e4 c5 2. Nc3
B30|Sicilian Defense: Old Sicilian|1. e4 c5 2. Nf3 Nc6
B33|Sicilian Defense: Lasker-Pelikan Variation|1. e4 c5 2. Nf3 Nc6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 e5
B35|Sicilian Defense: Accelerated Dragon|1. e4 c5 2. Nf3 Nc6 3. d4 cxd4 4. Nxd4 g6
B40|Sicilian Defense: French Variation|1. e4 c5 2. Nf3 e6
B41|Sicilian Defense: Kan Variation|1. e4 c5 2. Nf3 e6 3. d4 cxd4 4. Nxd4 a6
B44|Sicilian Defense: Taimanov Variation|1. e4 c5 2. Nf3 e6 3. d4 cxd4 4. Nxd4 Nc6
B51|Sicilian Defense: Canal Attack|1. e4 c5 2. Nf3 d6 3. Bb5+
B60|Sicilian Defense: Richter-Rauzer Attack|1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 Nc6 6. Bg5
B70|Sicilian Defense: Dragon Variation|1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6
B80|Sicilian Defense: Scheveningen Variation|1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 e6
B90|Sicilian Defense: Najdorf Variation|1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6
C00|French Defense|1. e4 e6
C01|French Defense: Exchange Variation|1. e4 e6 2. d4 d5 3. exd5 exd5
C02|French Defense: Advance Variation|1. e4 e6 2. d4 d5 3. e5
C03|French Defense: Tarrasch Variation|1. e4 e6 2. d4 d5 3. Nd2
C10|French Defense: Rubinstein Variation|1. e4 e6 2. d4 d5 3. Nc3 dxe4
C11|French Defense: Classical Variation|1. e4 e6 2. d4 d5 3. Nc3 Nf6
C15|French Defense: Winawer Variation|1. e4 e6 2. d4 d5 3. Nc3 Bb4
C20|King's Pawn Game|1. e4 e5
C21|Danish Gambit|1. e4 e5 2. d4 exd4 3. c3
C22|Center Game|1. e4 e5 2. d4 exd4 3. Qxd4
C23|Bishop's Opening|1. e4 e5 2. Bc4
C25|Vienna Game|1. e4 e5 2. Nc3
C30|King's Gambit|1. e4 e5 2. f4
C33|King's Gambit Accepted|1. e4 e5 2. f4 exf4
C40|King's Knight Opening|1. e4 e5 2. Nf3
C40|Latvian Gambit|1. e4 e5 2. Nf3 f5
C40|Elephant Gambit|1. e4 e5 2. Nf3 d5
C41|Philidor Defense|1. e4 e5 2. Nf3 d6
C42|Russian Game|1. e4 e5 2. Nf3 Nf6
C42|Russian Game: Classical Attack|1. e4 e5 2. Nf3 Nf6 3. Nxe5 d6 4. Nf3 Nxe4
C44|Ponziani Opening|1. e4 e5 2. Nf3 Nc6 3. c3
C44|Scotch Game: Scotch Gambit|1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Bc4
C45|Scotch Game|1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4
C46|Three Knights Opening|1. e4 e5 2. Nf3 Nc6 3. Nc3
C47|Four Knights Game|1. e4 e5 2. Nf3 Nc6 3. Nc3 Nf6
C48|Four Knights Game: Spanish Variation|1. e4 e5 2. Nf3 Nc6 3. Nc3 Nf6 4. Bb5
C50|Italian Game|1. e4 e5 2. Nf3 Nc6 3. Bc4
C51|Italian Game: Evans Gambit|1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4
C53|Italian Game: Classical Variation|1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3
C55|Italian Game: Two Knights Defense|1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6
C57|Italian Game: Two Knights Defense, Fried Liver Attack|1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7
C60|Ruy Lopez|1. e4 e5 2. Nf3 Nc6 3. Bb5
C62|Ruy Lopez: Steinitz Defense|1. e4 e5 2. Nf3 Nc6 3. Bb5 d6
C63|Ruy Lopez: Schliemann Defense|1. e4 e5 2. Nf3 Nc6 3. Bb5 f5
C64|Ruy Lopez: Classical Variation|1. e4 e5 2. Nf3 Nc6 3. Bb5 Bc5
C65|Ruy Lopez: Berlin Defense|1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6
C68|Ruy Lopez: Exchange Variation|1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6
C70|Ruy Lopez: Morphy Defense|1. e4 e5 2. Nf3 Nc6 3. Bb5 a6
C84|Ruy Lopez: Closed|1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7
D00|Queen's Pawn Game: London System|1. d4 d5 2. Bf4
D00|Blackmar-Diemer Gambit|1. d4 d5 2. e4 dxe4 3. Nc3 Nf6 4. f3
D01|Richter-Veresov Attack|1. d4 d5 2. Nc3 Nf6 3. Bg5
D02|Queen's Pawn Game: London System|1. d4 d5 2. Nf3 Nf6 3. Bf4
D04|Queen's Pawn Game: Colle System|1. d4 d5 2. Nf3 Nf6 3. e3
D06|Queen's Gambit|1. d4 d5 2. c4
D07|Queen's Gambit Declined: Chigorin Defense|1. d4 d5 2. c4 Nc6
D08|Queen's Gambit Declined: Albin Countergambit|1. d4 d5 2. c4 e5
D10|Slav Defense|1. d4 d5 2. c4 c6
D20|Queen's Gambit Accepted|1. d4 d5 2. c4 dxc4
D30|Queen's Gambit Declined|1. d4 d5 2. c4 e6
D35|Queen's Gambit Declined: Exchange Variation|1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. cxd5 exd5
D43|Semi-Slav Defense|1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Nf3 c6
D80|Grünfeld Defense|1. d4 Nf6 2. c4 g6 3. Nc3 d5
E00|Catalan Opening|1. d4 Nf6 2. c4 e6 3. g3
E11|Bogo-Indian Defense|1. d4 Nf6 2. c4 e6 3. Nf3 Bb4+
E12|Queen's Indian Defense|1. d4 Nf6 2. c4 e6 3. Nf3 b6
E20|Nimzo-Indian Defense|1. d4 Nf6 2. c4 e6 3. Nc3 Bb4
E60|King's Indian Defense|1. d4 Nf6 2. c4 g6`;
const opKey = st => toFen(st).split(' ', 3).join(' ');   // board, side to move and castling: transpositions end up on the same key
const opTokens = pgn => pgn.replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/).filter(Boolean);
function sanMove(st, tok, legal){
  tok = tok.replace(/[+#!?]+$/, '');
  if (/^[0O]-[0O](-[0O])?$/.test(tok)){
    const long = tok.length > 3;
    return legal.find(m => st.b[m.from] && st.b[m.from].toUpperCase() === 'K' && Math.abs(m.to - m.from) === 2 && ((m.to & 7) === 2) === long) || null;
  }
  const x = /^([KQRBN])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([QRBN]))?$/.exec(tok);
  if (!x) return null;
  const piece = x[1] || 'P', dest = (8 - +x[4][1]) * 8 + (x[4].charCodeAt(0) - 97);
  return legal.find(m => m.to === dest && st.b[m.from] && st.b[m.from].toUpperCase() === piece
    && (!x[2] || (m.from & 7) === x[2].charCodeAt(0) - 97) && (!x[3] || 8 - (m.from >> 3) === +x[3])
    && (m.promo || '').toUpperCase() === (x[5] || '')) || null;
}
function opReplay(rows, override){   // plays each opening's moves and files its final position under its name
  return new Promise(resolve => {
    rows = rows.map(r => ({eco:r[0], name:r[1], toks:opTokens(r[2] || '')})).filter(r => r.toks.length && r.name)
      .sort((a, b) => { const x = a.toks.join(' '), y = b.toks.join(' '); return x < y ? -1 : x > y ? 1 : 0; });
    let i = 0, prev = [], stack = [initial()];
    const step = () => {
      const t0 = performance.now(), keepVar = VAR; VAR = 'std';   // the book is standard chess, whatever variant is selected
      try {
      while (i < rows.length && performance.now() - t0 < 12){
        const r = rows[i++];
        let k = 0;
        while (k < prev.length && k < r.toks.length && prev[k] === r.toks[k]) k++;
        stack.length = k + 1;
        let ok = true;
        for (let j = k; j < r.toks.length; j++){
          const st = stack[j], mv = sanMove(st, r.toks[j], genLegal(st));
          if (!mv){ ok = false; break; }
          stack.push(makeMove(st, mv));
        }
        prev = r.toks.slice(0, stack.length - 1);
        if (!ok) continue;
        const key = opKey(stack[stack.length - 1]);
        if (override || !OPN.map.has(key)) OPN.map.set(key, {eco:r.eco || '', name:r.name});
      }
      } finally { VAR = keepVar; }
      if (i < rows.length) setTimeout(step, 0); else resolve();
    };
    step();
  });
}
async function opFetch(url){
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
  try { const r = await fetch(url, {signal:ctl.signal}); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); }
  finally { clearTimeout(timer); }
}
let opJob = null;
const opNeed = () => { if (!opJob) opJob = opLoad(); };   // the first game move or analysis needs the names, the home page does not
async function opLoad(){
  await opReplay(OPN_CORE.trim().split('\n').map(l => l.split('|')), false);
  renderOpening();
  try {
    const c = lsGet(OPN_CACHE, null);
    if (c && Array.isArray(c.list) && c.list.length > 100 && Date.now() - c.t < 30 * 864e5){
      for (const e of c.list) if (Array.isArray(e) && typeof e[0] === 'string' && typeof e[2] === 'string') OPN.map.set(e[0], {eco:String(e[1] || ''), name:e[2]});
      renderOpening(); return;
    }
  } catch (e) {}
  try {
    const texts = await Promise.all(OPN_URLS.map(opFetch));
    const rows = [];
    for (const t of texts) for (const ln of t.split('\n')){ const f = ln.replace(/\r$/, '').split('\t'); if (f.length >= 3 && f[0] !== 'eco') rows.push(f); }
    if (rows.length < 1000) return;
    await opReplay(rows, true);
    lsSet(OPN_CACHE, {t:Date.now(), list:Array.from(OPN.map, ([k, v]) => [k, v.eco, v.name])});
    renderOpening();
  } catch (e) { console.warn('Opening database not loaded:', e); }
}
function openingFromNode(n){
  for (let k = 0; n && k < 60; k++, n = n.parent){ const o = OPN.map.get(opKey(n.st)); if (o) return o; }
  return null;
}
function openingNow(){
  if (mode === 'ana' && AN){ if (AN.node.parent) opNeed(); return openingFromNode(AN.node); }
  if (!(mode === 'cpu' || mode === 'two' || mode === 'net') || !log || VAR !== 'std' || alt.on) return null;   // variants have no opening book
  if (log.length) opNeed();
  for (let i = log.length, k = 0; i >= 0 && k < 60; i--, k++){
    const o = OPN.map.get(opKey(i === log.length ? cur : log[i].prev));
    if (o) return o;
  }
  return null;
}
function renderOpening(){
  const el = $('opening');
  if (!el) return;
  const o = openingNow(), key = o ? o.eco + '|' + o.name : '';
  if (el.dataset.k === key) return;
  el.dataset.k = key; el.textContent = ''; el.hidden = !o;
  if (!o) return;
  if (o.eco){ const s = document.createElement('span'); s.className = 'eco'; s.textContent = o.eco; el.appendChild(s); }
  el.appendChild(document.createTextNode(o.name));
}

