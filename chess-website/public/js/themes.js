// The site's themes. Each one is a list of colors plus a little personality; the special touches are in css/themes.css.
//   colors   every key becomes a CSS variable (--bg, --panel, ...). 'acc-text' is worked out from the accent.
//   scheme   dark or light, for the browser's own controls
//   accent   the theme's own accent color, used until the player picks another
//   hl       last move and selection color, when the accent would vanish on the board
//   board    light and dark squares; tex a board texture; fx the background effect
//   font     a font from the list in Settings; pieces a piece set
//   tone     piece colors: white fill and outline, black fill and details. Left out: the set's own colors
//   tint     effect colors for this theme, so snow is not white on white
//   glass    see-through panels
// To add a theme: add an entry here. The picker in Settings and the saved settings read this list.
const THEMES = {
  frost:{name:'Frost glass', note:'Cold, clear, slightly judgmental.', hl:'#f2c14e', scheme:'dark', font:'inter', pieces:'blunderland', accent:'#5aa9e6', board:['#dfeaf2', '#5f86a8'], fx:'snow', glass:true, colors:{
    bg:'#0a1324', bgd:'#060c17', panel:'#16223a', line:'#33455f', ink:'#eef5ff', muted:'#a9bbd6', field:'#101b30', surface:'#142036',
    btn:'#223250', 'btn-hover':'#2d4166', card:'#1b2943', 'card-on':'#263a5e', hover:'#2d4166', toast:'#1b2943',
    warn:'#ff9a94', good:'#7fe0a6', 'c-inacc':'#f1c45b', 'c-mistake':'#f0924a', 'c-blunder':'#ff7a77'}},
  dark:{name:'Dark', note:'Quiet stars. Loud blunders.', scheme:'dark', font:'plex', pieces:'chessnut', accent:'#e3a83b', board:['#d9d9d6', '#6f757d'], fx:'stars', tint:{star:'#d8d4c8'}, colors:{
    bg:'#121315', bgd:'#0b0c0d', panel:'#1b1d20', line:'#363a40', ink:'#f0f0ee', muted:'#a2a6ad', field:'#141619', surface:'#181a1d',
    btn:'#2a2d32', 'btn-hover':'#363a41', card:'#212429', 'card-on':'#2d3138', hover:'#30343a', toast:'#25282d',
    warn:'#f28b84', good:'#7bc88f', 'c-inacc':'#f1c45b', 'c-mistake':'#f0924a', 'c-blunder':'#f56f6b'}},
  light:{name:'Light', note:'For people who play outside. Allegedly.', scheme:'light', font:'atkinson', pieces:'fresca', accent:'#d9902a', board:['#f0ead9', '#a98f6b'], fx:'clouds', tint:{soft:'#93a7bd', sqL:'#d9902a', sqD:'#8a7250', snow:'#8fa9c4', line:'#6c8fb8', star:'#c49a3c', fly:'#a08a10'}, colors:{
    bg:'#ece9e2', bgd:'#d3cfc4', panel:'#fbfaf7', line:'#cfcabd', ink:'#1f2329', muted:'#5b6470', field:'#ffffff', surface:'#f4f2ec',
    btn:'#e6e2d8', 'btn-hover':'#dad5c9', card:'#ffffff', 'card-on':'#efe9dc', hover:'#e7e2d7', toast:'#ffffff',
    warn:'#b83227', good:'#257a49', 'c-inacc':'#8a6300', 'c-mistake':'#b04f0e', 'c-blunder':'#b83227'}},
  graveyard:{name:'Graveyard shift', note:'Where hung pieces go to rest.', hl:'#e8d44d', scheme:'dark', font:'humanist', pieces:'merida', tone:['#e6f2e4', '#22302a', '#22332a', '#a4e2a4'], tex:'slate', accent:'#8be28b', board:['#c3cdb9', '#56664f'], fx:'ghosts', glass:true, tint:{fly:'#a6ff9e', snow:'#cfe6d2'}, colors:{
    bg:'#0d1311', bgd:'#070a09', panel:'#17201d', line:'#35463f', ink:'#e6efe6', muted:'#9fb3a6', field:'#101715', surface:'#141c19',
    btn:'#23302b', 'btn-hover':'#2e3f38', card:'#1b2622', 'card-on':'#283831', hover:'#2a3a33', toast:'#1d2925',
    warn:'#ff9d8f', good:'#8be28b', 'c-inacc':'#ecd06a', 'c-mistake':'#f0a05a', 'c-blunder':'#ff7f78'}},
  bloodmoon:{name:'Blood moon', note:'Every trade looks good tonight. It is not.', hl:'#ffb347', scheme:'dark', font:'lora', pieces:'maestro', tone:['#fbe7e0', '#4a1214', '#3a0e11', '#ff9a90'], accent:'#ff5a52', board:['#e8cfc6', '#8c3434'], fx:'embers', glass:true, tint:{snow:'#ffb0a0'}, colors:{
    bg:'#160809', bgd:'#0c0405', panel:'#261012', line:'#532629', ink:'#ffece8', muted:'#d0a29d', field:'#1b0b0d', surface:'#200d0f',
    btn:'#3b191c', 'btn-hover':'#4d2125', card:'#2c1316', 'card-on':'#441d21', hover:'#451e22', toast:'#2f1417',
    warn:'#ffa39b', good:'#8fd49a', 'c-inacc':'#f4c860', 'c-mistake':'#f79a55', 'c-blunder':'#ff7d76'}},
  neon:{name:'Neon arcade', note:'Insert coin. Lose rook.', scheme:'dark', font:'twentieth', pieces:'tatiana', tone:['#d5fbff', '#1c1040', '#26104f', '#ff8be4'], accent:'#ff4fd8', board:['#cfc4ff', '#5b3fb0'], fx:'meteors', glass:true, tint:{snow:'#7df9ff', line:'#7df9ff', star:'#ff9df0', fly:'#7df9ff'}, colors:{
    bg:'#0e0720', bgd:'#070312', panel:'#1a1033', line:'#46307c', ink:'#f7f0ff', muted:'#b9a8de', field:'#130b28', surface:'#170e2e',
    btn:'#2b1b54', 'btn-hover':'#38256c', card:'#20143f', 'card-on':'#33205f', hover:'#352262', toast:'#23164a',
    warn:'#ff9bb0', good:'#6ff2c0', 'c-inacc':'#ffd866', 'c-mistake':'#ff9f5a', 'c-blunder':'#ff7393'}},
  library:{name:'Old library', note:'Smells of leather and resignations.', hl:'#f0b93a', scheme:'dark', font:'book', pieces:'cardinal', tone:['#fbf0d9', '#5a3a1c', '#46270f', '#e8c98a'], tex:'wood', accent:'#d6a552', board:['#ecd9b4', '#8a5a34'], fx:'flies', tint:{fly:'#ffcf7a', snow:'#f0dcb4'}, colors:{
    bg:'#1c130c', bgd:'#110b06', panel:'#2a1d13', line:'#543d28', ink:'#f5e9d3', muted:'#c5aa84', field:'#20160e', surface:'#251a11',
    btn:'#3d2b1b', 'btn-hover':'#4e3823', card:'#322317', 'card-on':'#463220', hover:'#463220', toast:'#352518',
    warn:'#f5a08c', good:'#a3c97e', 'c-inacc':'#eec765', 'c-mistake':'#ee9a55', 'c-blunder':'#f58070'}},
  terminal:{name:'Terminal', note:'sudo undo --move Qxb2', scheme:'dark', font:'jetbrains', pieces:'pirouetti', tone:['#dcffe7', '#0d3a20', '#0b2415', '#3dff8a'], accent:'#3dff8a', board:['#a9c9b0', '#2f5a3e'], fx:'code', tint:{snow:'#3dff8a', line:'#1c8a4a', star:'#9dffc4', fly:'#3dff8a'}, colors:{
    bg:'#050a07', bgd:'#020503', panel:'#0b140f', line:'#23452f', ink:'#d2ffdf', muted:'#83b895', field:'#07100b', surface:'#09120d',
    btn:'#11241a', 'btn-hover':'#193524', card:'#0d1a12', 'card-on':'#163020', hover:'#173021', toast:'#0f2016',
    warn:'#ff9a8a', good:'#3dff8a', 'c-inacc':'#e8dc5a', 'c-mistake':'#ffa552', 'c-blunder':'#ff7a6b'}},
  newspaper:{name:'Morning paper', note:'Local player loses queen, blames mouse.', scheme:'light', font:'georgia', pieces:'merida', tex:'paper', accent:'#a3291f', board:['#f4efe2', '#9c9584'], fx:'fallen', tint:{soft:'#4a4436', sqL:'#a3291f', sqD:'#6f6a5c', snow:'#8b8574', line:'#6f6a5c', star:'#8b7a3c', fly:'#8b7a3c'}, colors:{
    bg:'#ebe5d6', bgd:'#d2cab6', panel:'#f6f2e7', line:'#a89f8a', ink:'#1a1814', muted:'#575142', field:'#fdfbf4', surface:'#f1ecdf',
    btn:'#e1dac8', 'btn-hover':'#d5cdb8', card:'#f6f2e7', 'card-on':'#e7dfcc', hover:'#e0d8c5', toast:'#fdfbf4',
    warn:'#a3291f', good:'#2f6b3c', 'c-inacc':'#7d5a00', 'c-mistake':'#a0480c', 'c-blunder':'#a3291f'}},
  bubblegum:{name:'Bubblegum', note:'Adorable. You will still get mated.', scheme:'light', font:'rounded', pieces:'gioco', tone:['#fff7fb', '#a8326c', '#9c2c64', '#ffd9ea'], accent:'#e0408e', board:['#fff0f6', '#e58bb3'], fx:'petals', tint:{soft:'#e07aae', sqL:'#e0408e', sqD:'#d76aa6', snow:'#f08bb8', line:'#d76aa6', star:'#e0408e', fly:'#e0408e'}, colors:{
    bg:'#fde6f0', bgd:'#f3c6da', panel:'#fff6fa', line:'#efb5cf', ink:'#43182d', muted:'#874f6a', field:'#ffffff', surface:'#fff0f6',
    btn:'#fbd3e4', 'btn-hover':'#f7c0d8', card:'#fffafc', 'card-on':'#fbdbe9', hover:'#f9cfe1', toast:'#ffffff',
    warn:'#b3262f', good:'#23784c', 'c-inacc':'#855c00', 'c-mistake':'#ad4a10', 'c-blunder':'#b3262f'}},
  match:{name:'Match my board', note:'Takes its colors from your squares.', scheme:'dark', font:'inter', pieces:'cburnett'}   // filled in by matchTheme
};
function themeHl(t){   // every highlight and effect color, from the theme's own palette
  const c = t.colors, last = t.hl || t.accent;
  return {hlLast:last, hlSel:last, hlCheck:t.scheme === 'light' ? '#d9534f' : c['c-blunder'], hlPre:t.pre || '#4a90d9', fxMine:c.good, fxOpp:c['c-mistake'], fxHint:t.accent, fxCap:c['c-blunder'],
    fxAuraCol:t.accent, fxHoverOk:t.accent, fxHoverNo:c.muted, fxDropCol:t.accent, fxDropCap:c['c-blunder'], fxBurstCol:c['c-mistake'], fxKing:c['c-blunder']};
}
const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const lumOf = rgb => { const c = rgb.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const contrastOf = (a, b) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
function readableOn(hex, bg, light){   // the same hue, moved toward black or white until it can be read as text
  const c = hexRgb(hex), b = hexRgb(bg), end = light ? 0 : 255;
  for (let t = 0; t <= 1; t += .04){ const v = c.map(x => Math.round(x + (end - x) * t)); if (contrastOf(v, b) >= 4.6) return v; }
  return [end, end, end];
}
function hslHex(h, s, l){
  s /= 100; l /= 100;
  const f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return '#' + f(0) + f(8) + f(4);
}
function matchTheme(light, dark){   // light and dark: the board's two square colors
  const [h, s0] = hslOf(dark), s = Math.max(8, Math.min(42, s0 * .8)), gray = s0 < 4, c = (l, k) => hslHex(h, gray ? 0 : s * (k == null ? 1 : k), l);
  const [ah, as] = hslOf(dark);
  return Object.assign({}, THEMES.match, {hl:'#e3a83b', accent:hslHex(ah, gray ? 0 : Math.max(38, Math.min(75, as * 1.5)), 66), board:[light, dark], glass:true, fx:'squares', tint:{sqL:light, sqD:dark}, colors:Object.assign({}, THEMES.dark.colors, {
    bg:c(8), bgd:c(5), panel:c(14), line:c(29), ink:c(95, .5), muted:c(71, .55), field:c(9.5), surface:c(12),
    btn:c(22), 'btn-hover':c(28), card:c(17), 'card-on':c(25), hover:c(26), toast:c(19)})});
}
const mixHex = (a, b, t) => '#' + hexRgb(a).map((v, i) => Math.round(v + (hexRgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const inkFor = (...on) => ['#f3f5f8', '#17191d'].map(c => [Math.min(...on.map(b => contrastOf(hexRgb(c), hexRgb(b)))), c]).sort((a, b) => b[0] - a[0])[0][1];   // light or dark text, whichever reads best on all of these
function ownPage(t, page, panel){   // theme t with the player's own page and panel colors. Text, lines and buttons are worked out from those two
  const ink = inkFor(page, panel), light = ink === '#17191d', scheme = light ? 'light' : 'dark', base = t.scheme === scheme ? t : THEMES[scheme];
  const on = k => mixHex(panel, ink, k), read = hex => '#' + readableOn(hex, panel, light).map(v => v.toString(16).padStart(2, '0')).join('');
  const colors = Object.assign({}, base.colors, {bg:page, bgd:mixHex(page, '#000000', light ? .1 : .35), panel, line:on(.22), ink, muted:read(on(.62)), field:mixHex(panel, light ? '#ffffff' : '#000000', .25), surface:mixHex(page, panel, .5),
    btn:on(.12), 'btn-hover':on(.18), card:on(.04), 'card-on':on(.13), hover:on(.15), toast:on(.06)});
  for (const k of ['warn', 'good', 'c-inacc', 'c-mistake', 'c-blunder']) colors[k] = read(colors[k]);
  return Object.assign({}, t, {scheme, colors, tint:t.scheme === scheme ? t.tint : base.tint});
}
// Gradients. dir: down, side, diag or round
const gradOf = (dir, a, b) => dir === 'round' ? 'radial-gradient(circle,' + a + ',' + b + ')' : 'linear-gradient(' + ({side:'90deg', diag:'135deg'}[dir] || '180deg') + ',' + a + ',' + b + ')';
function fadeTo(hex, accent){   // a second color that goes well with the first, as a start
  const [h, s, l] = hslOf(hex), gray = s < 8 || l > 97 || l < 3;
  return hslHex(gray ? hslOf(accent)[0] : (h + 50) % 360, Math.max(gray ? 60 : 45, Math.min(80, s)), l > 80 ? 68 : l < 25 ? 38 : Math.max(24, l - 8));
}
const themeOf = (id, light, dark) => id === 'match' ? matchTheme(light, dark) : THEMES[id] || THEMES.frost;

function themeCard(id, name, note, t, on){   // one card, also used for the player's own themes (js/my-themes.js)
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'thC' + (on ? ' on' : ''); b.dataset.id = id;
  b.setAttribute('aria-pressed', on);
  const v = b.style; v.setProperty('--tb', t.colors.bg); v.setProperty('--tp', t.colors.card); v.setProperty('--tl', t.colors.line);
  v.setProperty('--ti', t.colors.ink); v.setProperty('--ta', t.accent); v.setProperty('--bl', t.board[0]); v.setProperty('--bd', t.board[1]);
  b.innerHTML = '<span class="thP" aria-hidden="true"><i class="thB"></i><span><i></i><i></i><i></i></span></span><b></b><small></small>';
  b.querySelector('b').textContent = name; b.querySelector('small').textContent = note;
  return b;
}
function drawThemeCards(host, sel, light, dark, pick){   // the picker in Settings
  host.textContent = '';
  for (const id in THEMES){
    const t = themeOf(id, light, dark), b = themeCard(id, t.name, t.note, t, id === sel);
    b.onclick = () => pick(id);
    host.appendChild(b);
  }
}
