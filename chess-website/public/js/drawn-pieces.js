// Pieces the player drew: keeping them, turning them into pictures, and handing those to pieceURL (js/core/settings.js).
// Only the player sees them. Nothing here is ever sent to an opponent or put in a share code.
// The page they are drawn on is js/piece-studio.js, their cards in Settings are js/my-pieces.js.
//
// 'chessfile.drawn', synced with the account: a list of sets
//   {id: 'own-...', name, t: last change, base: the piece set for everything that is not drawn, two: both colors drawn separately, p: {wK: piece, ...}}
//   piece: {o: [steps], blank: true when the normal piece is not under it, k: how many of the steps came from the white piece (black pieces only), v: last change}
// A drawing is saved as its steps, not as a picture: small, sharp at any size, and every step can be undone.
//   ['p', color, size, points, mirror]   a line. points: 4 characters each, see pack()
//   ['e', size, points, mirror]          the eraser
//   ['f', color, x, y, mirror, reach]    fill. reach: how different a color may be and still be filled. Without it: a fill from before December 28, see region()
//   ['s', name, x, y, size, mirror, turn] a sticker, turned that many degrees
//   ['i', picture]                      an uploaded picture as a data: address, as large as fits. Only in the player's own stickers
// 'chessfile.stickers', synced too: the stickers the player made, {id: 'my-...', name, t, v: version, o: [steps]}. A step uses one as 'my-....version',
//   and a set keeps a copy of every one it uses (s: {'my-....version': [steps]}), so changing or deleting a sticker never changes a piece.
// A set can also be put together from parts, in the piece creator (js/piece-builder.js). Then it has m, the recipe, and mv, when that last changed:
//   js/piece-parts.js makes the pieces out of it, and they take the place of the normal ones. They can be drawn on like any other.
// Everything is measured on a square of 1000 by 1000.
// With two: false only the white pieces are drawn. The black ones repeat the same steps in other colors on top of the black piece.
window.blDrawn = (() => {
  'use strict';
  const KEY = 'chessfile.drawn', MINE = 'chessfile.stickers', ART = 'blunderland.drawnart', MOST = 20, ROOM = 8e5, MOST_MINE = 40, ROOM_MINE = 8e5, SIZE = 512, SHOWN = 256;
  const OWN = /^own-[a-z0-9]{4,24}$/, KEYS = ['K', 'Q', 'R', 'B', 'N', 'P'].flatMap(p => ['w' + p, 'b' + p]);
  const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', AT = Object.fromEntries([...AZ].map((c, i) => [c, i]));

  // ----- points as text -----
  const pack = pts => pts.map(p => p.map(v => { const n = Math.min(4095, Math.max(0, Math.round(v) + 1000)); return AZ[n >> 6] + AZ[n & 63]; }).join('')).join('');
  const unpack = s => { const out = []; for (let i = 0; i + 3 < s.length; i += 4) out.push([(AT[s[i]] << 6 | AT[s[i + 1]]) - 1000, (AT[s[i + 2]] << 6 | AT[s[i + 3]]) - 1000]); return out; };

  // ----- colors for the other side: light turns dark, black outlines turn light, and red stays red -----
  function other(hex) {
    const n = parseInt(hex.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => v / 255), mx = Math.max(...c), mn = Math.min(...c), l = (mx + mn) / 2, d = mx - mn;
    const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, h = !d ? 0 : mx === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
    const at = [[0, .92], [.2, .78], [.34, .3], [.55, .24], [1, .12]], i = Math.max(1, at.findIndex(p => p[0] >= l)), [a, b] = [at[i - 1], at[i]], L = a[1] + (b[1] - a[1]) * (l - a[0]) / (b[0] - a[0]);
    const C = (1 - Math.abs(2 * L - 1)) * s, x = C * (1 - Math.abs(h % 2 - 1)), m = L - C / 2, rgb = [[C, x, 0], [x, C, 0], [0, C, x], [0, x, C], [x, 0, C], [C, 0, x]][Math.floor(h) % 6];
    return '#' + rgb.map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
  }

  // ----- stickers, on a square of 100 by 100: [path, fill, outline, width of the outline] -----
  const ring = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  const STICKERS = {
    eyes: ['Googly eyes', [[ring(27, 50, 21) + ring(73, 50, 21), '#ffffff', '#15181d', 5], [ring(33, 57, 9) + ring(66, 43, 9), '#15181d']]],
    angry: ['Angry eyes', [[ring(28, 58, 17) + ring(72, 58, 17), '#ffffff', '#15181d', 5], [ring(33, 60, 7) + ring(67, 60, 7), '#15181d'], ['M6 30L46 50M94 30L54 50', '', '#15181d', 10]]],
    dead: ['Dead eyes', [['M14 36L42 64M42 36L14 64M58 36L86 64M86 36L58 64', '', '#15181d', 10]]],
    tears: ['Tears', [['M24 14C12 38 8 48 8 58a16 16 0 0 0 32 0C40 48 36 38 24 14zM76 34C66 54 62 62 62 71a14 14 0 0 0 28 0C90 62 86 54 76 34z', '#5ab8f5', '#1c5f93', 4]]],
    smile: ['Smile', [['M10 34Q50 60 90 34Q82 84 50 84Q18 84 10 34z', '#8f1d2c', '#15181d', 5], ['M17 41Q50 62 83 41L79 52Q50 70 21 52z', '#ffffff']]],
    fangs: ['Fangs', [['M8 36Q50 52 92 36Q80 66 50 66Q20 66 8 36z', '#3a0d15', '#15181d', 5], ['M24 44L32 74L42 47zM76 44L68 74L58 47z', '#ffffff', '#15181d', 3]]],
    tache: ['Moustache', [['M50 44C40 28 22 34 18 48C15 57 8 58 2 54C8 74 40 76 50 56C60 76 92 74 98 54C92 58 85 57 82 48C78 34 60 28 50 44z', '#3b2415', '#1a0f08', 3]]],
    shades: ['Sunglasses', [['M2 34H98V44H92Q92 70 72 70Q56 70 54 46H46Q44 70 28 70Q8 70 8 44H2z', '#15181d', '#000000', 2], ['M17 44L31 44L20 58zM63 44L77 44L66 58z', '#5d6b7c']]],
    crown: ['Tiny crown', [['M10 82L4 28L30 52L50 14L70 52L96 28L90 82z', '#f6c945', '#7a5200', 5], [ring(50, 66, 7), '#d63b4a'], [ring(26, 68, 5) + ring(74, 68, 5), '#3f8fe0']]],
    party: ['Party hat', [['M50 12L82 88Q50 98 18 88z', '#e4498f', '#5c1238', 5], ['M38 42L64 45L69 57L32 53zM27 68L74 70L79 82L22 80z', '#ffd84a'], [ring(50, 12, 9), '#5fd4c4', '#1c6a60', 3]]],
    horns: ['Horns', [['M10 86C-4 50 6 24 22 8C20 36 28 58 44 74zM90 86C104 50 94 24 78 8C80 36 72 58 56 74z', '#d3303c', '#5a0a12', 5]]],
    bow: ['Bow tie', [['M50 50L10 24Q2 50 10 76zM50 50L90 24Q98 50 90 76z', '#d3303c', '#5a0a12', 5], [ring(50, 50, 10), '#f0606b', '#5a0a12', 4]]],
    heart: ['Heart', [['M50 88C10 58 6 40 10 28C16 10 42 10 50 32C58 10 84 10 90 28C94 40 90 58 50 88z', '#e8384f', '#6d0f1e', 5]]],
    star: ['Star', [['M50 6L63 37L96 40L71 62L79 95L50 77L21 95L29 62L4 40L37 37z', '#ffd23e', '#8a5a00', 5]]],
    fire: ['On fire', [['M50 4C56 26 84 40 84 66C84 86 68 97 50 97C32 97 16 86 16 66C16 52 26 46 28 30C38 36 40 44 40 50C48 38 52 24 50 4z', '#f5672a', '#7d2206', 4], ['M51 50C54 62 67 66 67 79C67 89 60 94 50 94C40 94 33 88 33 79C33 70 44 66 51 50z', '#ffd23e']]],
    sleepy: ['Sleepy eyes', [[ring(27, 50, 20) + ring(73, 50, 20), '#ffffff', '#15181d', 5], [ring(27, 58, 7) + ring(73, 58, 7), '#15181d'], ['M7 52A20 20 0 0 1 47 52zM53 52A20 20 0 0 1 93 52z', '#9aa7b8', '#15181d', 5]]],
    love: ['Heart eyes', [['M27 74C6 58 4 48 7 40C11 30 23 30 27 42C31 30 43 30 47 40C50 48 48 58 27 74zM73 74C52 58 50 48 53 40C57 30 69 30 73 42C77 30 89 30 93 40C96 48 94 58 73 74z', '#e8384f', '#6d0f1e', 4]]],
    cyclops: ['One big eye', [[ring(50, 50, 38), '#ffffff', '#15181d', 5], [ring(50, 52, 20), '#4fa36b', '#1d4a2d', 3], [ring(50, 52, 10), '#15181d'], [ring(44, 45, 5), '#ffffff']]],
    nerd: ['Nerd glasses', [[ring(27, 50, 20) + ring(73, 50, 20), '#e6f4ff', '#15181d', 7], ['M46 46Q50 41 54 46M7 44L1 40M93 44L99 40', '', '#15181d', 6], [ring(29, 52, 6) + ring(71, 52, 6), '#15181d']]],
    monocle: ['Monocle', [[ring(44, 38, 26), '#dff1fbaa', '#c99a2e', 8], ['M66 54C82 66 62 78 74 94', '', '#c99a2e', 4], ['M32 30L42 22', '', '#ffffff', 5]]],
    patch: ['Eye patch', [['M2 18L98 40', '', '#15181d', 6], ['M34 30L78 40Q80 72 56 76Q32 70 34 30z', '#23272f', '#000000', 4]]],
    blush: ['Blushing cheeks', [['M4 50a18 12 0 1 0 36 0a18 12 0 1 0 -36 0zM60 50a18 12 0 1 0 36 0a18 12 0 1 0 -36 0z', '#f77f95'], ['M14 54L19 45M24 54L29 45M70 54L75 45M80 54L85 45', '', '#c43c58', 3]]],
    clown: ['Clown nose', [[ring(50, 50, 32), '#e2263a', '#6d0f1e', 5], [ring(39, 38, 8), '#ff9aa5']]],
    tongue: ['Tongue out', [['M12 32Q50 50 88 32', '', '#15181d', 7], ['M40 43H72V68Q72 86 56 86Q40 86 40 68z', '#f2647f', '#7a1530', 5], ['M56 48V70', '', '#a52a4a', 4]]],
    beard: ['Beard', [['M6 12Q14 34 30 30Q50 18 70 30Q86 34 94 12Q100 62 74 82L64 78L50 97L36 78L26 82Q0 62 6 12z', '#8a5a2b', '#3d2410', 4], ['M36 44Q50 52 64 44', '', '#3d2410', 5]]],
    tophat: ['Top hat', [['M26 72L22 14Q50 6 78 14L74 72z', '#23272f', '#000000', 4], ['M25.500 56Q50 63 74.500 56L74 72Q50 78 26 72z', '#b3283a'], ['M4 74Q50 92 96 74Q98 84 86 88Q50 100 14 88Q2 84 4 74z', '#23272f', '#000000', 4]]],
    cowboy: ['Cowboy hat', [['M26 64C28 30 32 16 42 16Q50 24 58 16C68 16 72 30 74 64z', '#b0713a', '#4d2c10', 5], ['M27 54Q50 64 73 54L74 66Q50 76 26 66z', '#5a3416'], ['M2 54C14 74 32 68 50 70C68 68 86 74 98 54C98 80 76 88 50 88C24 88 2 80 2 54z', '#b0713a', '#4d2c10', 5]]],
    wizard: ['Wizard hat', [['M20 78C36 54 38 24 66 4C62 20 70 24 64 32C70 50 76 66 80 78z', '#4a3bb0', '#1d1558', 5], ['M4 80Q50 62 96 80Q50 100 4 80z', '#5c4cc9', '#1d1558', 5], ['M50 42L53 49L60 50L55 55L56 62L50 58L44 62L45 55L40 50L47 49z' + ring(62, 66, 3) + ring(58, 26, 3), '#ffd84a']]],
    chef: ['Chef hat', [['M26 62C4 60 4 32 26 32C30 8 70 8 74 32C96 32 96 60 74 62V90H26z', '#ffffff', '#5d6675', 5], ['M27 76H73M40 62V50M60 62V50', '', '#b9c0ca', 4]]],
    halo: ['Halo', [['M6 50a44 18 0 1 0 88 0a44 18 0 1 0 -88 0z', '', '#a87400', 15], ['M6 50a44 18 0 1 0 88 0a44 18 0 1 0 -88 0z', '', '#ffdf5a', 9]]],
    cat: ['Cat ears', [['M8 84L12 14L46 52zM92 84L88 14L54 52z', '#3b3f49', '#15181d', 5], ['M17 62L19 32L34 50zM83 62L81 32L66 50z', '#f7a8c4']]],
    bunny: ['Bunny ears', [['M34 96C8 64 8 8 24 6C42 4 48 60 44 96zM66 96C92 64 92 8 76 6C58 4 52 60 56 96z', '#ffffff', '#5d6675', 5], ['M34 82C20 58 20 22 26 20C34 20 40 56 38 82zM66 82C80 58 80 22 74 20C66 20 60 56 62 82z', '#f7a8c4']]],
    phones: ['Headphones', [['M14 62C10 4 90 4 86 62', '', '#15181d', 10], ['M4 54Q4 48 10 48H24V86H10Q4 86 4 80zM96 54Q96 48 90 48H76V86H90Q96 86 96 80z', '#d3303c', '#15181d', 5]]],
    arrow: ['Arrow through the head', [['M2 50H26M74 50H92', '', '#8a5c36', 7], ['M80 34L99 50L80 66z', '#b9c0ca', '#3a4150', 4], ['M2 50L10 34H22L14 50L22 66H10z', '#d3303c', '#5a0a12', 3]]],
    bolt: ['Lightning', [['M60 4L16 56H46L36 96L84 40H54z', '#ffd23e', '#8a5a00', 5]]],
    skull: ['Skull', [['M50 6C20 6 8 28 10 48C11 60 18 64 26 68V88H74V68C82 64 89 60 90 48C92 28 80 6 50 6z', '#f2f0e6', '#3a3a3a', 5], [ring(32, 46, 11) + ring(68, 46, 11) + 'M50 56L43 68H57z', '#23272f'], ['M42 76V88M58 76V88', '', '#3a3a3a', 4]]],
    sword: ['Sword', [['M50 2L60 14V66H40V14z', '#d5dde6', '#3a4150', 4], ['M50 12V64', '', '#8f9bab', 3], ['M22 64H78V74H22z', '#c99a2e', '#5f4508', 4], ['M44 74H56V92H44z', '#6b4226', '#2f1b0c', 4], [ring(50, 93, 6), '#c99a2e', '#5f4508', 3]]],
    wings: ['Wings', [['M44 66C38 30 20 14 2 14C4 26 8 32 14 36C8 38 8 40 8 42C12 50 18 54 24 54C20 58 22 60 22 62C28 70 38 72 44 66zM56 66C62 30 80 14 98 14C96 26 92 32 86 36C92 38 92 40 92 42C88 50 82 54 76 54C80 58 78 60 78 62C72 70 62 72 56 66z', '#ffffff', '#5d6675', 4]]],
    flower: ['Flower', [[[0, 72, 144, 216, 288].map(a => ring(+(50 + 25 * Math.sin(a * Math.PI / 180)).toFixed(1), +(50 - 25 * Math.cos(a * Math.PI / 180)).toFixed(1), 18)).join(''), '#f58ab0', '#8e2a52', 4], [ring(50, 50, 14), '#ffd23e', '#8a5a00', 4]]],
    ghost: ['Ghost', [['M14 92V46C14 -6 86 -6 86 46V92L74 80L62 92L50 80L38 92L26 80z', '#f4f7fb', '#5d6675', 5], ['M30 44a7 10 0 1 0 14 0a7 10 0 1 0 -14 0zM56 44a7 10 0 1 0 14 0a7 10 0 1 0 -14 0z' + ring(50, 64, 6), '#23272f']]],
    logo: ['The ?? logo', [['M20 4H80Q96 4 96 20V80Q96 96 80 96H20Q4 96 4 80V20Q4 4 20 4z', '#0b1424', '#ff6b6b', 3], ['M22 42C21 22 45 22 45 40C45 50 34 50 34 60M56 42C55 22 79 22 79 40C79 50 68 50 68 60', '', '#ff6b6b', 10], [ring(34, 75, 6) + ring(68, 75, 6), '#ff6b6b']]],
    marks: ['??', [['M18 40C16 16 46 16 46 38C46 50 33 50 33 62M58 40C56 16 86 16 86 38C86 50 73 50 73 62', '', '#5c1717', 20], [ring(33, 82, 11) + ring(73, 82, 11), '#5c1717'], ['M18 40C16 16 46 16 46 38C46 50 33 50 33 62M58 40C56 16 86 16 86 38C86 50 73 50 73 62', '', '#ff6b6b', 12], [ring(33, 82, 7) + ring(73, 82, 7), '#ff6b6b']]],
    scar: ['Scar', [['M18 10C40 34 56 62 84 92', '', '#a3283a', 7], ['M22 34L40 20M36 52L56 36M50 70L70 54M64 86L84 72', '', '#5a0a12', 5]]],
    knife: ['Knife', [['M56 62L20 26Q8 12 6 4Q34 8 72 46z', '#d5dde6', '#3a4150', 4], ['M10 9L58 55', '', '#8f9bab', 3], ['M50 66L74 42L80 48L56 72z', '#5d6675', '#23272f', 4], ['M64 66L72 58L94 80Q98 90 90 94Q84 96 80 90z', '#6b4226', '#2f1b0c', 4]]],
    grave: ['Gravestone', [['M18 88V40C18 -4 82 -4 82 40V88z', '#a9b1bc', '#3a4150', 5], ['M50 22V60M36 36H64', '', '#3a4150', 7], ['M6 90Q14 78 22 86Q30 74 40 86Q50 76 60 86Q70 74 78 86Q88 78 94 90Q50 98 6 90z', '#4d8a3a', '#234a18', 4]]],
    plaster: ['Plaster', [['M12 58L58 12Q66 6 74 12L88 26Q94 34 88 42L42 88Q34 94 26 88L12 74Q6 66 12 58z', '#eec39a', '#8a5c36', 4], [ring(42, 50, 3) + ring(50, 42, 3) + ring(50, 58, 3) + ring(58, 50, 3), '#8a5c36']]]
  };

  // ----- stickers the player made -----
  const MY = /^my-[a-z0-9]{4,24}(\.\d+)?$/, steps = {}, made = {};   // both by 'my-....version'. made: the picture, and the part of it that is not empty
  const learn = (name, o) => { if (MY.test(name) && Array.isArray(o)) steps[name] = o.filter(op => Array.isArray(op) && !(op[0] === 's' && MY.test(op[1]))); };
  const pics = {}, PIC = /^data:image\/(webp|png|jpeg);base64,[\w+/=]+$/;   // uploaded pictures, by address. Only the ones that are ready to draw
  const load1 = u => pics[u] || !PIC.test(u) ? null : new Promise(ok => { const im = new Image(); im.onload = () => { pics[u] = im; ok(); }; im.onerror = ok; im.src = u; });
  const ready = o => Promise.all(o.flatMap(op => op[0] === 'i' ? [op] : op[0] === 's' && steps[op[1]] || []).map(op => op[0] === 'i' ? load1(op[1]) : null));   // before steps are drawn: the pictures in them are loaded
  function own(name) {
    if (made[name] || !steps[name] || steps[name].some(op => op[0] === 'i' && PIC.test(op[1]) && !pics[op[1]])) return made[name];
    const x = sheet(); x.setTransform(SIZE / 1000, 0, 0, SIZE / 1000, 0, 0); for (const op of steps[name]) try { step(x, op); } catch (e) {}
    const d = x.getImageData(0, 0, SIZE, SIZE).data; let l = SIZE, t = SIZE, r = -1, b = -1;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 8) { const p = (i - 3) / 4, c = p % SIZE, y = (p - c) / SIZE; if (c < l) l = c; if (c > r) r = c; if (y < t) t = y; if (y > b) b = y; }
    return made[name] = r < 0 ? { empty: true } : { c: x.canvas, l, t, w: r - l + 1, h: b - t + 1 };
  }

  // ----- one step on a picture -----
  const sheet = () => { const c = document.createElement('canvas'); c.width = c.height = SIZE; return c.getContext('2d', { willReadFrequently: true }); };
  function line(x, pts) {
    x.beginPath(); x.moveTo(...pts[0]);
    if (pts.length < 3) x.lineTo(pts[pts.length - 1][0] + .1, pts[pts.length - 1][1]);   // a dot is a very short line
    else { let i = 1; for (; i < pts.length - 2; i++) x.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); x.quadraticCurveTo(...pts[i], ...pts[i + 1]); }
    x.stroke();
  }
  // ----- fill -----
  // The area around a spot, as a mask. Only colors close to the one that was clicked (reach), and not through a small hole in a line:
  // where the area gets narrower than 2 * GAP pixels and opens up again behind that, it is cut in the middle.
  const GAP = 7, SPECK = 150;
  function area(d, at, reach) {
    const n = SIZE * SIZE, inside = new Uint8Array(n), k = at * 4, a0 = d[k + 3], r0 = d[k] * a0 / 255, g0 = d[k + 1] * a0 / 255, b0 = d[k + 2] * a0 / 255;
    const off = i => { const j = i * 4, a = d[j + 3], f = a / 255; return Math.abs(a - a0) + Math.abs(d[j] * f - r0) + Math.abs(d[j + 1] * f - g0) + Math.abs(d[j + 2] * f - b0); };
    const soft = (i, j) => { i *= 4; j *= 4; return Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]) + Math.abs(d[i + 3] - d[j + 3]) <= 5; };   // shading that changes slowly is still the same area
    const beside = (i, fn) => { const c = i % SIZE; if (c) fn(i - 1); if (c < SIZE - 1) fn(i + 1); if (i >= SIZE) fn(i - SIZE); if (i < n - SIZE) fn(i + SIZE); };
    let todo = [at]; inside[at] = 1; while (todo.length) { const i = todo.pop(); beside(i, j => { if (inside[j]) return; const o = off(j); if (o <= reach || o <= reach * 5 && soft(i, j)) { inside[j] = 1; todo.push(j); } }); }
    // how far every pixel is from the edge. The side of the picture is not an edge
    const far = new Uint8Array(n), low = (i, j, w) => { if (far[j] + w < far[i]) far[i] = far[j] + w; };
    for (let i = 0; i < n; i++) { if (!inside[i]) continue; far[i] = 250; const c = i % SIZE; if (c) low(i, i - 1, 2); if (i >= SIZE) { low(i, i - SIZE, 2); if (c) low(i, i - SIZE - 1, 3); if (c < SIZE - 1) low(i, i - SIZE + 1, 3); } }
    for (let i = n - 1; i >= 0; i--) { if (!inside[i]) continue; const c = i % SIZE; if (c < SIZE - 1) low(i, i + 1, 2); if (i < n - SIZE) { low(i, i + SIZE, 2); if (c) low(i, i + SIZE - 1, 3); if (c < SIZE - 1) low(i, i + SIZE + 1, 3); } }
    const wide = i => far[i] > GAP * 2, part = new Uint8Array(n); let first = -1;   // part: 1 is ours, 2 is behind a hole
    { const seen = new Uint8Array(n); let row = [at]; seen[at] = 1; for (let s = 0; s <= GAP * 3 && first < 0 && row.length; s++) { const next = []; for (const i of row) { if (wide(i)) { first = i; break; } beside(i, j => { if (inside[j] && !seen[j]) { seen[j] = 1; next.push(j); } }); } row = next; } }
    if (first < 0) return { inside, mine: inside };   // a thin shape: nothing to cut
    const flood = (from, v) => { const l = [from]; part[from] = v; for (let q = 0; q < l.length; q++) beside(l[q], j => { if (inside[j] && !part[j] && wide(j)) { part[j] = v; l.push(j); } }); return l; };
    let line = flood(first, 1), cut = false;
    for (let i = 0; i < n; i++) if (inside[i] && !part[i] && wide(i)) { const l = flood(i, 2); if (l.length >= SPECK) { cut = true; line = line.concat(l); } else for (const j of l) part[j] = 3; }
    if (!cut) return { inside, mine: inside };
    for (let q = 0; q < line.length; q++) { const i = line[q]; beside(i, j => { if (inside[j] && (!part[j] || part[j] === 3)) { part[j] = part[i]; line.push(j); } }); }
    return { inside, mine: part.map(v => v === 1 ? 1 : 0) };
  }
  // Colors that area. The soft pixels where it meets a line are taken apart into the old color and the line, and mixed again with the new one.
  function flow(x, look, px, py, hex, reach) {
    const cx = Math.floor(px * SIZE / 1000), cy = Math.floor(py * SIZE / 1000); if (cx < 0 || cy < 0 || cx >= SIZE || cy >= SIZE) return;
    const read = y => y.getImageData(0, 0, SIZE, SIZE), { inside, mine } = area(read(look).data, cy * SIZE + cx, reach), im = read(x), d = im.data, old = d.slice(), num = parseInt(hex.slice(1), 16), F = [num >> 16 & 255, num >> 8 & 255, num & 255, 255];
    const pre = i => { const a = old[i * 4 + 3]; return [old[i * 4] * a / 255, old[i * 4 + 1] * a / 255, old[i * 4 + 2] * a / 255, a]; }, apart = (p, q) => p.reduce((t, v, i) => t + Math.abs(v - q[i]), 0);
    const done = new Uint8Array(SIZE * SIZE); let rim = [];
    for (let i = 0; i < mine.length; i++) if (mine[i]) { d.set(F, i * 4); const c = i % SIZE; for (const s of [c ? -1 : 0, c < SIZE - 1 ? 1 : 0, i >= SIZE ? -SIZE : 0, i < mine.length - SIZE ? SIZE : 0]) if (s && !inside[i + s]) rim.push([i, s, 1]); }
    for (let q = 0; q < rim.length; q++) {
      const [from, s, far] = rim[q], i = from + s * far, out = [i + s, i + 2 * s].map(j => j >= 0 && j < mine.length && (Math.abs(s) > 1 || Math.floor(j / SIZE) === Math.floor(i / SIZE)) ? j : i);
      if (i < 0 || i >= mine.length || inside[i] || done[i]) continue; done[i] = 1;
      const S = pre(from), p = pre(i), O = out.map(pre).sort((a, b) => apart(b, S) - apart(a, S))[0], all = apart(O, S), t = all < 24 ? 1 : Math.min(1, apart(p, S) / all); if (t > .97) continue;
      const v = p.map((_, j) => F[j] * (1 - t) + O[j] * t), a = v[3]; d.set([v[0] * 255 / a, v[1] * 255 / a, v[2] * 255 / a, a], i * 4);
      if (far < 3 && Math.floor((i + s) / SIZE) === (Math.abs(s) > 1 ? Math.floor(i / SIZE) + Math.sign(s) : Math.floor(i / SIZE))) rim.push([from, s, far + 1]);
    }
    x.putImageData(im, 0, 0);
  }
  // Fills made before December 28, 2026 went further than people wanted. They stay the way they were drawn.
  function region(x, px, py) {   // the area as a mask: 1 inside, 2 for the pixels right around it
    const d = new Uint32Array(x.getImageData(0, 0, SIZE, SIZE).data.buffer), sx = Math.floor(px * SIZE / 1000), sy = Math.floor(py * SIZE / 1000);
    if (sx < 0 || sy < 0 || sx >= SIZE || sy >= SIZE) return null;
    const from = d[sy * SIZE + sx], a0 = from >>> 24, r0 = from & 255, g0 = from >> 8 & 255, b0 = from >> 16 & 255, m = new Uint8Array(SIZE * SIZE), todo = [sy * SIZE + sx];
    const near = v => { const a = v >>> 24; if (a < 24 && a0 < 24) return true; return Math.abs(a - a0) < 110 && Math.abs((v & 255) - r0) + Math.abs((v >> 8 & 255) - g0) + Math.abs((v >> 16 & 255) - b0) < 220; };
    m[todo[0]] = 1;
    while (todo.length) {
      const i = todo.pop(), c = i % SIZE;
      for (const j of [c ? i - 1 : -1, c < SIZE - 1 ? i + 1 : -1, i - SIZE, i + SIZE]) if (j >= 0 && j < m.length && !m[j]) { if (near(d[j])) { m[j] = 1; todo.push(j); } else m[j] = 2; }
    }
    return m;
  }
  function pour(x, m, hex) {   // the pixels around it get a part of the color, so that no pale rim stays next to a line
    const n = parseInt(hex.slice(1), 16), c = sheet(), im = c.createImageData(SIZE, SIZE), d = new Uint32Array(im.data.buffer), v = (0xff000000 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16 & 255) >>> 0;
    for (let i = 0; i < m.length; i++) if (m[i] === 1) d[i] = v;
    c.putImageData(im, 0, 0); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(c.canvas, 0, 0);
    im.data.fill(0); for (let i = 0; i < m.length; i++) if (m[i] === 2) d[i] = v;
    c.putImageData(im, 0, 0); x.globalAlpha = .6; x.globalCompositeOperation = 'source-atop'; x.drawImage(c.canvas, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'destination-over'; x.drawImage(c.canvas, 0, 0); x.restore();
  }
  function sticker(x, name, px, py, size, flip, turn = 0) {
    if (MY.test(name)) {
      const m = own(name); if (!m || m.empty) return; const k = size / Math.max(m.w, m.h);
      x.save(); x.imageSmoothingQuality = 'high'; x.translate(px, py); x.scale(flip ? -k : k, k); x.rotate(turn * Math.PI / 180); x.drawImage(m.c, m.l, m.t, m.w, m.h, -m.w / 2, -m.h / 2, m.w, m.h); x.restore(); return;
    }
    const s = STICKERS[name]; if (!s) return;
    x.save(); x.translate(px, py); x.scale((flip ? -1 : 1) * size / 100, size / 100); x.rotate(turn * Math.PI / 180); x.translate(-50, -50); x.lineJoin = x.lineCap = 'round';
    for (const [d, fill, edge, w] of s[1]) { const p = new Path2D(d); if (fill) { x.fillStyle = fill; x.fill(p); } if (edge) { x.strokeStyle = edge; x.lineWidth = w; x.stroke(p); } }
    x.restore();
  }
  // look: the picture that decides what a fill covers, normally x itself
  function step(x, op, change, look = x) {
    const swap = p => [1000 - p[0], p[1]], col = c => change ? other(c) : c, [kind] = op;
    if (kind === 'p' || kind === 'e') {
      const e = kind === 'e', [size, text, mirror] = op.slice(e ? 1 : 2), pts = unpack(text); if (!pts.length) return;
      x.save(); x.lineCap = x.lineJoin = 'round'; x.lineWidth = size; x.strokeStyle = e ? '#000000' : col(op[1]); if (e) x.globalCompositeOperation = 'destination-out';
      line(x, pts); if (mirror) line(x, pts.map(swap)); x.restore();
    } else if (kind === 's') {
      const [, name, px, py, size, mirror, turn] = op; sticker(x, name, px, py, size, false, turn); if (mirror && Math.abs(px - 500) > 30) sticker(x, name, 1000 - px, py, size, true, turn);
    } else if (kind === 'i') {
      const im = pics[op[1]]; if (!im) return; const k = 1000 / Math.max(im.width, im.height), w = im.width * k, h = im.height * k; x.save(); x.imageSmoothingQuality = 'high'; x.drawImage(im, (1000 - w) / 2, (1000 - h) / 2, w, h); x.restore();
    } else if (kind === 'f') {
      const [, hex, px, py, mirror, reach] = op;
      if (reach) { flow(x, look, px, py, col(hex), reach); if (mirror) flow(x, look, 1000 - px, py, col(hex), reach); return; }
      const all = [region(look, px, py), mirror && region(look, 1000 - px, py)];
      for (const m of all) if (m) pour(x, m, col(hex));
    }
  }

  // ----- the normal piece underneath -----
  const bases = {};
  const built = {};   // built: 'id:wK' -> {s: mv, u: picture}, for sets that are put together from parts
  function plain(set, key) {   // the piece without any drawing, for background-image
    if (!set.m) return pieceURL(set.base === 'glyph' ? 'cburnett' : set.base, key);
    const at = set.id + ':' + key, had = built[at]; if (had && had.s === set.mv) return had.u;
    if (!window.blParts) { window.blLazy.need('parts').then(() => changed(set), () => {}); return had ? had.u : pieceURL(set.base, key); }
    const u = 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(blParts.svg(set.m, key)) + '")'; built[at] = { s: set.mv, u }; return u;
  }
  const under = async (set, key) => { if (set.m) await window.blLazy.need('parts'); return loadPiece(plain(set, key), key); };
  function loadPiece(css, key) {
    const url = /^url\("(.*)"\)$/.exec(css)[1], standard = pieceURL('cburnett', key);
    return bases[url] || (bases[url] = (async () => {
      let src = url, drop = null;
      if (/^data:image\/svg|\.svg$/.test(url)) {   // some browsers draw nothing when a piece does not say how big it is
        const text = url.startsWith('data:') ? decodeURIComponent(url.slice(url.indexOf(',') + 1)) : await fetch(url).then(r => { if (!r.ok) throw new Error('no piece'); return r.text(); });
        const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement; if (svg.localName !== 'svg') throw new Error('no piece');
        if (!svg.hasAttribute('viewBox')) svg.setAttribute('viewBox', '0 0 ' + (parseFloat(svg.getAttribute('width')) || 45) + ' ' + (parseFloat(svg.getAttribute('height')) || 45));
        svg.setAttribute('width', SIZE); svg.setAttribute('height', SIZE);
        drop = src = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
      }
      try { return await new Promise((ok, no) => { const im = new Image(); if (/^https:/.test(src)) im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = no; im.src = src; }); }
      finally { if (drop) setTimeout(() => URL.revokeObjectURL(drop), 1000); }
    })().catch(e => { delete bases[url]; if (css !== standard) return loadPiece(standard, key); throw e; }));
  }
  const start = (x, im) => { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, SIZE, SIZE); if (im) x.drawImage(im, 0, 0, SIZE, SIZE); x.setTransform(SIZE / 1000, 0, 0, SIZE / 1000, 0, 0); };

  // The steps of one piece as they are drawn: how many of them come from the white piece, and are recolored
  function plan(set, key) {
    const own = set.p[key], white = set.p['w' + key[1]];
    if (key[0] === 'b' && !set.two) return { o: white?.o || [], blank: !!white?.blank, k: white?.o.length || 0 };
    return { o: own?.o || [], blank: !!own?.blank, k: key[0] === 'b' && own?.k || 0 };
  }
  async function painter(set, key) {   // a picture to go on drawing on: x, add(step), again(steps, k)
    const P = plan(set, key), im = P.blank ? null : await under(set, key), from = key[0] === 'b' && !P.blank ? await under(set, 'w' + key[1]) : null, x = sheet(), y = key[0] === 'b' ? sheet() : null; await ready(P.o);
    const me = { x, add(op, copied) { if (copied) { step(x, op, true, y); step(y, op); } else step(x, op); },
      again(o, k) { start(x, im); if (y) start(y, from); o.forEach((op, i) => { try { me.add(op, i < k); } catch (e) {} }); return me; } };
    return me.again(P.o, P.k);
  }

  // ----- the sets -----
  let sets = null, draft = null;   // draft: a new set, kept here until something is drawn in it
  const load = () => { const v = lsGet(KEY, []); return (Array.isArray(v) ? v : []).filter(s => s && OWN.test(s.id) && s.p && typeof s.p === 'object').map(s => ({ ...s, name: String(s.name || 'Nameless').slice(0, 24), base: typeof s.base === 'string' && !OWN.test(s.base) ? s.base : 'cburnett', p: Object.fromEntries(KEYS.filter(k => Array.isArray(s.p[k]?.o)).map(k => [k, s.p[k]])) })).map(s => { if (!s.m || typeof s.m !== 'object') { delete s.m; delete s.mv; } return s; }); };
  const all = () => { if (!sets) { sets = load(); for (const s of sets) if (s.s && typeof s.s === 'object') for (const n in s.s) learn(n, s.s[n]); } return sets; }, get = id => OWN.test(id) ? all().find(s => s.id === id) || (draft?.id === id ? draft : null) : null;
  const drawn = (set, key) => plan(set, key).o.length > 0;
  const count = set => set.m ? KEYS.length : KEYS.filter(k => (set.two || k[0] === 'w') && drawn(set, k)).length;
  function put(list, quiet) {   // quiet: saved here now, sent to the account later (see sent)
    const text = JSON.stringify(list); if (text.length > ROOM) return false;
    try { localStorage.setItem(KEY, text); } catch (e) { return false; }
    sets = list; if (!quiet) window.__acctTouch?.(KEY); return true;
  }
  function save(set, quiet) {
    const used = {}; for (const k in set.p) for (const op of set.p[k].o) if (op && op[0] === 's' && steps[op[1]]) used[op[1]] = steps[op[1]];
    if (Object.keys(used).length) set.s = used; else delete set.s;
    set.t = Date.now(); const list = all(), at = list.findIndex(s => s.id === set.id);
    if (at < 0 && list.length >= MOST) return false;
    const ok = put(at < 0 ? [...list, set] : list.map(s => s.id === set.id ? set : s), quiet); if (ok && draft?.id === set.id) draft = null; return ok;
  }
  function make(m) {   // m: a recipe, for a set that is built from parts
    const list = all(), first = m ? 'My army' : 'My pieces'; let base = piecesNow(), name = first; const worn = get(base); if (worn) base = worn.base; if (base === 'glyph' || !PIECE_SETS[base]) base = 'cburnett';
    for (let i = 2; list.some(s => s.name === name); i++) name = first + ' ' + i;
    return draft = { id: 'own-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, t: 0, base: m ? 'blunderland' : base, two: false, p: {}, ...(m && { m, mv: Date.now() }) };
  }
  const remove = id => put(all().filter(s => s.id !== id)), restore = (set, at) => { const l = all().slice(); l.splice(at, 0, set); return put(l); };

  // ----- the player's own stickers -----
  let bag = null;
  const title = s => s.id + '.' + s.v;
  function mine() {
    if (!bag) { const v = lsGet(MINE, []); bag = (Array.isArray(v) ? v : []).filter(s => s && MY.test(s.id) && !s.id.includes('.') && Array.isArray(s.o) && s.o.length).map(s => ({ ...s, v: Math.floor(+s.v) || 1, name: String(s.name || 'Sticker').slice(0, 24) })); for (const s of bag) learn(title(s), s.o); }
    return bag;
  }
  function putMine(list) { const text = JSON.stringify(list); if (text.length > ROOM_MINE || !lsSet(MINE, list)) return false; bag = list; return true; }
  function saveMine(s) {   // a new version every time, so pieces that have the old one keep it
    const list = mine(), at = list.findIndex(x => x.id === s.id); if (at < 0 && list.length >= MOST_MINE) return null;
    const next = { ...s, o: structuredClone(s.o), t: Date.now(), v: Math.max(Date.now(), (s.v || 0) + 1) }; learn(title(next), next.o);
    return putMine(at < 0 ? [...list, next] : list.map(x => x.id === s.id ? next : x)) ? next : null;
  }
  const stickers = { all: mine, save: saveMine, title, is: n => MY.test(n), of: n => mine().find(s => title(s) === n), full: () => mine().length >= MOST_MINE, MOST: MOST_MINE,
    make() { let i = 1; while (mine().some(s => s.name === 'Sticker ' + i)) i++; return { id: 'my-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: 'Sticker ' + i, v: 0, o: [] }; },
    remove: id => putMine(mine().filter(s => s.id !== id)), restore(s, at) { const l = mine().slice(); l.splice(at, 0, s); return putMine(l); } };

  // ----- pictures for the boards -----
  const art = {}, asked = {};   // art: 'id:wK' -> {u: picture, s: which drawing it shows, see sig}
  const sig = (set, key) => [set.m ? 'm' + set.mv : set.base, set.two, set.p['w' + key[1]]?.v || 0, key[0] === 'b' && set.two && set.p[key]?.v || 0].join();   // short, because every piece on every board asks
  const picture = x => { const c = document.createElement('canvas'); c.width = c.height = SHOWN; const y = c.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(x.canvas, 0, 0, SHOWN, SHOWN); return c.toDataURL('image/webp', .93); };
  { const c = lsGet(ART, null); if (c && get(c.id)) for (const k of KEYS) if (typeof c.a?.[k]?.u === 'string' && /^data:image\/(webp|png);base64,[\w+/=]+$/.test(c.a[k].u)) art[c.id + ':' + k] = c.a[k]; if (c && !get(c.id)) try { localStorage.removeItem(ART); } catch (e) {} }
  function show(id, key) {   // every piece on the page that uses this picture. The boards need not be drawn again
    const now = url(id, key); for (const e of document.querySelectorAll('[data-own="' + id + ':' + key + '"]')) e.style.backgroundImage = now;
  }
  let tidy = 0;
  function keep() {   // the set in use is ready at once on the next visit
    clearTimeout(tidy); tidy = setTimeout(() => { const s = get(S.pieces); if (!s || s === draft) return; const a = {}; for (const k of KEYS) if (drawn(s, k) && art[s.id + ':' + k]) a[k] = art[s.id + ':' + k]; try { localStorage.setItem(ART, JSON.stringify({ id: s.id, a })); } catch (e) {} }, 800);
  }
  async function draw(set, key) {
    const at = set.id + ':' + key, s = sig(set, key); if (asked[at] === s) return; asked[at] = s;
    try { const p = await painter(set, key); if (asked[at] === s) { art[at] = { u: picture(p.x), s }; show(set.id, key); keep(); } } catch (e) {}
    if (asked[at] === s) delete asked[at];
  }
  function url(id, key) {   // for pieceURL. null: not a drawn set
    const set = get(id); if (!set) return null;
    if (!drawn(set, key)) return plain(set, key);
    const a = art[id + ':' + key];
    if (a?.s !== sig(set, key)) draw(set, key);
    return a ? 'url("' + a.u + '")' : plain(set, key);
  }
  function changed(set, key) {   // drawn on in the studio: the picture follows
    for (const k of key ? [key, 'b' + key[1]] : KEYS) show(set.id, k);
  }

  addEventListener('storage', e => { if (e.key === MINE) bag = null; if (e.key === KEY) { sets = null; if (get(S.pieces)) changed(get(S.pieces)); } });   // drawn in another tab
  return { KEYS, MOST, STICKERS, stickers, SIZE, is: id => OWN.test(id), get, all, make, save, remove, restore, sent: () => window.__acctTouch?.(KEY), full: () => all().length >= MOST,
    drawn, count, plan, painter, step, ready, area, sheet, sticker, pack, unpack, other, url, changed, plain, get draft() { return draft; } };
})();
