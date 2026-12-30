// ----- settings: board colors and piece sets -----
const BOARD_THEMES = [
  ['slate','Slate','#e1e4da','#6d8298'], ['green','Green','#eeeed2','#769656'], ['brown','Brown','#f0d9b5','#b58863'],
  ['blue','Blue','#dee3e6','#8ca2ad'], ['purple','Purple','#efefef','#8877b7'], ['rose','Rose','#f3e4e1','#c98a86'],
  ['night','Night','#aab2bd','#3f4b5c']
];
const PIECE_CHOICES = [['blunderland','Blunderland'], ['cburnett','Standard'], ['merida','Merida'], ['chessnut','Chessnut'], ['alpha','Alpha'], ['glyph','Text symbols']];
// ----- more board colours and subtle textures -----
BOARD_THEMES.push(
  ['ice', 'Ice', '#e9f2f7', '#7ea5c1'], ['sand', 'Sand', '#f3e7c9', '#c7a66c'], ['walnut', 'Walnut', '#e2cba8', '#7b5333'],
  ['forest', 'Forest', '#e0e7d0', '#5d7c4d'], ['mint', 'Mint', '#eaf6ef', '#6cb48b'], ['ocean', 'Ocean', '#d8eaee', '#2f7f95'],
  ['coral', 'Coral', '#fbe6d8', '#da8560'], ['crimson', 'Crimson', '#f5e4e4', '#a43b3b'], ['grape', 'Grape', '#e8dff1', '#7b5ba8'],
  ['newspaper', 'Newsprint', '#f2eee3', '#b8b09d'], ['midnight', 'Midnight', '#8d99aa', '#1f2937'], ['mono', 'Mono', '#f3f3f3', '#8c8c8c']
);
// ----- more piece sets: the Lichess open-source collection, plus any sets you add to the pieces/ folder -----
// Lichess sets load from this site's own pieces/ folder when it has them, otherwise from a CDN.
// Your own sets are listed in pieces/index.json (see add-piece-set.mjs) and always load from pieces/.
// A set that cannot be loaded is simply not offered.
const PIECE_REMOTE = [
  {id:'staunty',   name:'Staunty',   by:'sadsnake1', lic:'CC BY-NC-SA 4.0', ext:'svg', custom:false},
  {id:'cardinal',  name:'Cardinal',  by:'sadsnake1', lic:'CC BY-NC-SA 4.0', ext:'svg', custom:false},
  {id:'maestro',   name:'Maestro',   by:'sadsnake1', lic:'CC BY-NC-SA 4.0', ext:'svg', custom:false},
  {id:'fresca',    name:'Fresca',    by:'sadsnake1', lic:'CC BY-NC-SA 4.0', ext:'svg', custom:false},
  {id:'gioco',     name:'Gioco',     by:'sadsnake1', lic:'CC BY-NC-SA 4.0', ext:'svg', custom:false},
  {id:'tatiana',   name:'Tatiana',   by:'sadsnake1', lic:'CC BY-NC-SA 4.0', ext:'svg', custom:false},
  {id:'pirouetti', name:'Pirouetti', by:'pirouetti', lic:'AGPL-3.0 or later', ext:'svg', custom:false},
  {id:'dubrovny',  name:'Dubrovny',  by:'sadsnake1', lic:'CC BY-NC-SA 4.0', ext:'svg', custom:false},
  {id:'chess7',    name:'Chess7',    by:'', lic:'', ext:'svg', custom:false},
  {id:'reillycraig', name:'Reilly Craig', by:'', lic:'', ext:'svg', custom:false},
  {id:'companion', name:'Companion', by:'', lic:'', ext:'svg', custom:false},
  {id:'riohacha',  name:'Riohacha',  by:'', lic:'', ext:'svg', custom:false},
  {id:'kosal',     name:'Kosal',     by:'Kosal Sen', lic:'', ext:'svg', custom:false},
  {id:'leipzig',   name:'Leipzig',   by:'James A. Kessler', lic:'', ext:'svg', custom:false},
  {id:'california', name:'California', by:'', lic:'', ext:'svg', custom:false},
  {id:'caliente',  name:'Caliente',  by:'', lic:'', ext:'svg', custom:false},
  {id:'governor',  name:'Governor',  by:'', lic:'', ext:'svg', custom:false},
  {id:'icpieces',  name:'IC Pieces', by:'', lic:'', ext:'svg', custom:false},
  {id:'mpchess',   name:'MPchess',   by:'Maxime Chupin', lic:'', ext:'svg', custom:false},
  {id:'cooke',     name:'Cooke',     by:'', lic:'', ext:'svg', custom:false}
];
const PIECE_LOCAL = ['staunty', 'cardinal', 'maestro', 'fresca', 'gioco', 'tatiana', 'pirouetti'];   // the ones in this site's pieces/ folder. A set that is not in this list is asked for at the CDN first.
const PIECE_CDN = 'https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/piece/';
const PIECE_BASE_KEY = 'chessfile.pieces.v2';
const PIECE_ID = /^[A-Za-z0-9_-]{1,32}$/;
const PIECE_BASE_OK = /^(pieces\/[A-Za-z0-9_-]+\/|https:\/\/cdn\.jsdelivr\.net\/gh\/lichess-org\/lila@master\/public\/piece\/[a-z0-9-]+\/)$/;
const PIECE_EXTS = ['svg', 'png', 'webp'];
const pieceBase = {}, pieceExt = {}, pieceMiss = {};   // pieceMiss: when a set last failed to load
const PIECE_BUILTIN = PIECE_CHOICES.map(c => c[0]);   // the sets that ship inside this file
const isRemotePiece = id => PIECE_REMOTE.some(r => r.id === id);
for (const r of PIECE_REMOTE){ PIECE_SETS[r.id] = PIECE_SETS[r.id] || {}; pieceExt[r.id] = 'svg'; }
function addCustomPieces(list){   // sets listed in pieces/index.json
  let n = 0;
  for (const e of (Array.isArray(list) ? list.slice(0, 40) : [])){
    if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !PIECE_ID.test(e.id)) continue;
    if (e.id === 'glyph' || PIECE_REMOTE.some(r => r.id === e.id && !r.custom)) continue;
    if (PIECE_SETS[e.id] && Object.keys(PIECE_SETS[e.id]).length) continue;   // never replace a built-in set
    const rec = {id:e.id, name:String(e.name || e.id).slice(0, 40), by:e.by ? String(e.by).slice(0, 60) : '', lic:e.license ? String(e.license).slice(0, 60) : '', ext:PIECE_EXTS.includes(e.ext) ? e.ext : 'svg', custom:true};
    const i = PIECE_REMOTE.findIndex(r => r.id === e.id);
    if (i >= 0) PIECE_REMOTE[i] = rec; else PIECE_REMOTE.push(rec);
    PIECE_SETS[e.id] = PIECE_SETS[e.id] || {}; pieceExt[e.id] = rec.ext; n++;
  }
  return n;
}
const customPieceList = () => PIECE_REMOTE.filter(r => r.custom).map(r => ({id:r.id, name:r.name, by:r.by, license:r.lic, ext:r.ext}));
{
  const c = lsGet(PIECE_BASE_KEY, null);
  if (c && typeof c === 'object' && Date.now() - c.t < 7 * 864e5){
    if (Array.isArray(c.m)) addCustomPieces(c.m);
    if (c.b && typeof c.b === 'object') for (const id in c.b) if (isRemotePiece(id) && typeof c.b[id] === 'string' && PIECE_BASE_OK.test(c.b[id])) pieceBase[id] = c.b[id];
    if (c.n && typeof c.n === 'object') for (const id in c.n) if (isRemotePiece(id) && Number.isFinite(+c.n[id])) pieceMiss[id] = +c.n[id];
  }
  for (const id of PIECE_LOCAL) if (!pieceBase[id]) pieceBase[id] = 'pieces/' + id + '/';   // no need to go looking for the ones we ship
  for (const r of PIECE_REMOTE) if (pieceBase[r.id]) PIECE_CHOICES.push([r.id, r.name]);
}
const pieceProbe = url => new Promise(res => {
  const im = new Image(), t = setTimeout(() => { im.src = ''; res(false); }, 8000);
  im.onload = () => { clearTimeout(t); res(true); };
  im.onerror = () => { clearTimeout(t); res(false); };
  im.src = url;
});
async function pieceFind(r){
  const ext = r.ext || 'svg', here = 'pieces/' + r.id + '/', cdn = PIECE_CDN + r.id + '/', bases = r.custom ? [here] : PIECE_LOCAL.includes(r.id) ? [here, cdn] : [cdn, here];
  for (const base of bases) if (await pieceProbe(base + 'wK.' + ext) && await pieceProbe(base + 'bN.' + ext)) return base;
  return null;
}
function updatePieceCredit(){
  const el = $('pieceCredit');
  if (!el) return;
  const r = PIECE_REMOTE.find(x => x.id === piecesNow());
  el.textContent = blDrawn.get(piecesNow()) ? 'Made by you. Only you see them.' : r ? (r.name + ' pieces' + (r.by ? ' by ' + r.by : '') + (r.lic ? ', ' + r.lic : '') + (r.custom ? '.' : ' (from the Lichess collection).')) : piecesNow() === 'blunderland' ? 'Blunderland pieces, made for this site.' : piecesNow() === 'cburnett' ? 'Standard pieces by Colin M.L. Burnett, GPLv2+.' : '';
}
async function piecesInit(all){   // all: look for every set, for the list in Settings. Otherwise only the set in use.
  let manifest = null;   // null: could not tell (offline?). A list: what the site owner has put in pieces/index.json
  try {
    const res = await fetch('pieces/index.json', {cache:'no-cache'});
    if (res.ok){ const j = await res.json(); manifest = Array.isArray(j && j.sets) ? j.sets : []; }
    else if (res.status === 404) manifest = [];
  } catch (e) {}
  if (manifest){
    const listed = new Set(manifest.filter(e => e && typeof e.id === 'string').map(e => e.id));
    for (let i = PIECE_REMOTE.length - 1; i >= 0; i--){
      const r = PIECE_REMOTE[i];
      if (r.custom && !listed.has(r.id)){ PIECE_REMOTE.splice(i, 1); delete PIECE_SETS[r.id]; delete pieceBase[r.id]; delete pieceExt[r.id]; delete pieceMiss[r.id]; }
    }
    addCustomPieces(manifest);
  }
  const todo = [];
  for (const r of PIECE_REMOTE){
    if (!all && r.id !== piecesNow()) continue;
    const missedRecently = !r.custom && pieceMiss[r.id] && Date.now() - pieceMiss[r.id] < 864e5;
    if (r.id !== piecesNow() && (pieceBase[r.id] || missedRecently)) continue;   // trust the cache, except for the set in use
    todo.push(pieceFind(r).then(b => { if (b){ pieceBase[r.id] = b; delete pieceMiss[r.id]; } else { delete pieceBase[r.id]; pieceMiss[r.id] = Date.now(); } }));
  }
  await Promise.all(todo);
  for (let i = PIECE_CHOICES.length - 1; i >= 0; i--) if (!PIECE_BUILTIN.includes(PIECE_CHOICES[i][0]) && !isRemotePiece(PIECE_CHOICES[i][0])) PIECE_CHOICES.splice(i, 1);   // sets that were taken out of the list
  for (const r of PIECE_REMOTE){
    const i = PIECE_CHOICES.findIndex(c => c[0] === r.id);
    if (pieceBase[r.id] && i < 0) PIECE_CHOICES.push([r.id, r.name]);
    if (!pieceBase[r.id] && i >= 0) PIECE_CHOICES.splice(i, 1);
  }
  lsSet(PIECE_BASE_KEY, {t:Date.now(), b:pieceBase, n:pieceMiss, m:customPieceList()});
  if (piecesNow() !== 'glyph' && !blDrawn.is(piecesNow()) && !PIECE_CHOICES.some(c => c[0] === piecesNow())){   // keep the choice, but show Standard until the set is back
    const r = PIECE_REMOTE.find(x => x.id === piecesNow());
    toast('Could not load the ' + (r ? r.name : piecesNow()) + ' pieces, so Standard is shown for now.', {ms:5000});
  }
  renderSettings(); if (cur) render();
}
let piecesAll = null;
const piecesNeed = () => piecesAll || (piecesAll = piecesInit(true));   // called when Settings opens
setTimeout(() => { if (!piecesAll && !PIECE_BUILTIN.includes(piecesNow())) piecesInit(false); }, 700);
const TEXTURES = [['none', 'None (flat colors)'], ['wood', 'Wood grain'], ['marble', 'Marble'], ['paper', 'Paper'], ['linen', 'Linen'], ['brushed', 'Brushed metal'], ['granite', 'Granite'], ['leather', 'Leather'], ['slate', 'Slate'], ['cloud', 'Soft clouds']];
const TEX_SVG = {
  wood:"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 600' preserveAspectRatio='none'><filter id='f' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.007 0.13' numOctaves='5' seed='11'/><feColorMatrix type='matrix' values='1.9 0 0 0 -.45 1.9 0 0 0 -.45 1.9 0 0 0 -.45 0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>",
  marble:"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 600' preserveAspectRatio='none'><filter id='f' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.006 0.011' numOctaves='6' seed='5'/><feColorMatrix type='matrix' values='1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 1'/><feComponentTransfer><feFuncR type='table' tableValues='.62 .3 .66 .3 .62 .3 .66'/><feFuncG type='table' tableValues='.62 .3 .66 .3 .62 .3 .66'/><feFuncB type='table' tableValues='.62 .3 .66 .3 .62 .3 .66'/></feComponentTransfer></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>",
  paper:"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400' preserveAspectRatio='none'><filter id='f' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' seed='2'/><feColorMatrix type='matrix' values='1.5 0 0 0 -.25 1.5 0 0 0 -.25 1.5 0 0 0 -.25 0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>"
};
Object.assign(TEX_SVG, {
  linen:"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400' preserveAspectRatio='none'><filter id='f' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.015 0.9' numOctaves='2' seed='3' result='a'/><feTurbulence type='fractalNoise' baseFrequency='0.9 0.015' numOctaves='2' seed='8' result='b'/><feBlend in='a' in2='b' mode='screen'/><feColorMatrix type='matrix' values='2 0 0 0 -1 2 0 0 0 -1 2 0 0 0 -1 0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>",
  brushed:"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 600' preserveAspectRatio='none'><filter id='f' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.003 0.8' numOctaves='3' seed='4'/><feColorMatrix type='matrix' values='1.8 0 0 0 -.4 1.8 0 0 0 -.4 1.8 0 0 0 -.4 0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>",
  granite:"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400' preserveAspectRatio='none'><filter id='f' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.5' numOctaves='3' seed='9'/><feColorMatrix type='matrix' values='2.4 0 0 0 -.7 2.4 0 0 0 -.7 2.4 0 0 0 -.7 0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>",
  leather:"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400' preserveAspectRatio='none'><filter id='f' x='0' y='0' width='100%' height='100%'><feTurbulence type='turbulence' baseFrequency='0.07' numOctaves='2' seed='6'/><feColorMatrix type='matrix' values='1.7 0 0 0 0 1.7 0 0 0 0 1.7 0 0 0 0 0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>",
  slate:"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 600' preserveAspectRatio='none'><filter id='f' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.012 0.02' numOctaves='6' seed='14'/><feColorMatrix type='matrix' values='2.2 0 0 0 -.6 2.2 0 0 0 -.6 2.2 0 0 0 -.6 0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>",
  cloud:"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 600' preserveAspectRatio='none'><filter id='f' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.004' numOctaves='4' seed='21'/><feColorMatrix type='matrix' values='2 0 0 0 -.5 2 0 0 0 -.5 2 0 0 0 -.5 0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>"
});
const TEX_OP = {wood:.9, marble:.6, paper:.8, linen:.5, brushed:.55, granite:.5, leather:.6, slate:.55, cloud:.45};
const TEX_URL = {};
for (const k in TEX_SVG) TEX_URL[k] = 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(TEX_SVG[k]) + '")';
const SAVE_KEY = 'chessfile.settings';
const settingsEl = $('settings'), cLight = $('cLight'), cDark = $('cDark');
const PIECE_URL = {};

const pieceShown = set => !PIECE_SETS[set] || (isRemotePiece(set) && !pieceBase[set]) ? 'cburnett' : set;   // the set that is really drawn
function pieceURL(set, key){
  const own = blDrawn.url(set, key); if (own) return own;   // drawn by the player (js/drawn-pieces.js)
  if (!PIECE_SETS[set]) set = 'cburnett';   // an unknown set: show the standard pieces
  if (isRemotePiece(set)){
    if (!pieceBase[set]) set = 'cburnett';   // not available (yet): show the standard pieces instead of nothing
    else { const k = set + key; return PIECE_URL[k] || (PIECE_URL[k] = 'url("' + pieceBase[set] + key + '.' + (pieceExt[set] || 'svg') + '")'); }
  }
  const k = set + key;
  return PIECE_URL[k] || (PIECE_URL[k] = 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(PIECE_SETS[set][key]) + '")');
}
function pieceEl(p, set){
  set = set || piecesNow();
  const sp = document.createElement('span'), own = blDrawn.get(set), tinted = !own && (S.pieceTint || (S.pieces === 'theme' && set === piecesNow() && !!themeNow().tone));   // a theme recolors its own set only, and drawings keep the colors they were drawn in
  if (set === 'glyph'){
    sp.className = 'pc ' + colorOf(p);
    sp.textContent = GLYPH[p.toUpperCase()];
  } else {
    sp.className = 'pc svg'; sp.dataset.c = colorOf(p);
    sp.style.backgroundImage = pieceURL(set, colorOf(p) + p.toUpperCase());
    if (own) sp.dataset.own = set + ':' + colorOf(p) + p.toUpperCase();   // its picture can change while it is on the board
    if (tinted) PieceColors.mark(sp, pieceShown(set), colorOf(p));
  }
  if (tinted) sp.classList.add('tc');
  return sp;
}
// Board, pieces, texture, font and accent can each be 'theme': then they follow the theme. Anything else is the player's own pick and stays.
function themeColors(){
  if (S.board === 'theme' && S.theme !== 'match' && THEMES[S.theme]) return THEMES[S.theme].board;
  if (S.board === 'custom' || S.board === 'theme') return [S.light, S.dark];
  const t = BOARD_THEMES.find(x => x[0] === S.board) || BOARD_THEMES[0];
  return [t[2], t[3]];
}
const piecesNow = () => S.pieces === 'theme' ? themeNow().pieces || 'cburnett' : S.pieces;
const textureNow = () => S.texture === 'theme' ? (S.board === 'theme' && themeNow().tex) || 'none' : S.texture;
const look = k => S.hlTheme && themeHl(themeNow())[k] || S[k];   // a highlight or effect color
const lookKeys = () => S.hlTheme ? themeHl(themeNow()) : {};
