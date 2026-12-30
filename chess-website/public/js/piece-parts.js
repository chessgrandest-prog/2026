// The parts of the piece creator (#build, js/piece-builder.js), and how they become a picture.
// blParts.svg(recipe, 'wK') gives an <svg>. Drawn on a square of 100 by 100: bodies end at y 77, the base is under them.
// A recipe is the set's `m` in 'chessfile.drawn' (js/drawn-pieces.js):
//   {base, line: outline width, fin: finish, w: [body, trim, outline, details], b: the same for black, K: piece, Q, R, B, N, P}
//   piece: {part: name of the option, ..., h, w, s: height, width and head size in percent, hs, ht: hat size and tilt}
// A part that is missing or unknown becomes the first option in its list, so options can be added and removed freely.
// To add an option: one line in LISTS (for one piece: 'K.body', for all of them: 'hat').
window.blParts = (() => {
  'use strict';
  const PIECES = [...'KQRBNP'];

  // ----- small shapes. Class b: the body's color, t: the trim's color, d: a line, e: a filled detail -----
  const n2 = v => +v.toFixed(2);
  function half(d) {   // half a shape, from top to bottom on the right. The left side is its mirror image
    const t = d.match(/[MLCQ]|-?[\d.]+/g), segs = []; let i = 0, c = '', p = null, start = null;
    while (i < t.length) {
      if (/[MLCQ]/.test(t[i])) c = t[i++];
      const k = { M: 2, L: 2, C: 6, Q: 4 }[c], v = t.slice(i, i += k).map(Number);
      if (c === 'M') start = v; else segs.push({ c, from: p, v }); p = v.slice(-2);
    }
    let s = 'M' + start.join(' ') + segs.map(g => g.c + g.v.join(' ')).join('');
    for (const g of segs.reverse()) { const q = []; for (let k = 0; k < g.v.length - 2; k += 2) q.unshift([g.v[k], g.v[k + 1]]); q.push(g.from); s += g.c + q.map(a => n2(100 - a[0]) + ' ' + a[1]).join(' '); }
    return s + 'Z';
  }
  const flip = d => { let x = true; return d.replace(/[A-Z]|-?[\d.]+/g, t => /[A-Z]/.test(t) ? (x = true, t) : (x = !x, x ? t : '' + n2(100 - t))); };
  const B = d => ({ c: 'b', d }), S = d => B(half(d)), D = d => ({ c: 'd', d }), E = d => ({ c: 'e', d }), T = o => ({ ...o, c: 't' });
  const oval = (x, y, rx, ry = rx) => { const k = .5523, a = rx * k, b = ry * k; return `M${n2(x - rx)} ${n2(y)}C${n2(x - rx)} ${n2(y - b)} ${n2(x - a)} ${n2(y - ry)} ${n2(x)} ${n2(y - ry)}C${n2(x + a)} ${n2(y - ry)} ${n2(x + rx)} ${n2(y - b)} ${n2(x + rx)} ${n2(y)}C${n2(x + rx)} ${n2(y + b)} ${n2(x + a)} ${n2(y + ry)} ${n2(x)} ${n2(y + ry)}C${n2(x - a)} ${n2(y + ry)} ${n2(x - rx)} ${n2(y + b)} ${n2(x - rx)} ${n2(y)}Z`; };
  const box = (x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); const X = x + w, Y = y + h; return `M${n2(x + r)} ${n2(y)}L${n2(X - r)} ${n2(y)}Q${n2(X)} ${n2(y)} ${n2(X)} ${n2(y + r)}L${n2(X)} ${n2(Y - r)}Q${n2(X)} ${n2(Y)} ${n2(X - r)} ${n2(Y)}L${n2(x + r)} ${n2(Y)}Q${n2(x)} ${n2(Y)} ${n2(x)} ${n2(Y - r)}L${n2(x)} ${n2(y + r)}Q${n2(x)} ${n2(y)} ${n2(x + r)} ${n2(y)}Z`; };
  const O = (x, y, r) => B(oval(x, y, r)), R = (x, y, w, h, r) => B(box(x, y, w, h, r)), dot = (x, y, r) => E(oval(x, y, r));

  // Moves the points of a path: fx and fy get one coordinate each. H and V become L first
  function points(d) {
    const out = [], t = d.match(/[A-Z]|-?[\d.]+/g); let i = 0, c = '', x = 0, y = 0;
    while (i < t.length) {
      if (/[A-Z]/.test(t[i])) c = t[i++]; if (c === 'Z') { out.push(['Z', []]); continue; }
      if (c === 'H') { x = +t[i++]; out.push(['L', [x, y]]); continue; } if (c === 'V') { y = +t[i++]; out.push(['L', [x, y]]); continue; }
      const v = t.slice(i, i += { M: 2, L: 2, C: 6, Q: 4 }[c]).map(Number); [x, y] = v.slice(-2); out.push([c, v]);
    }
    return out;
  }
  const move = (o, fx, fy) => ({ ...o, d: points(o.d).map(([c, v]) => c + v.map((a, i) => n2(i % 2 ? fy(a) : fx(a))).join(' ')).join('') });
  const about = (list, x, y, sx, sy, dx = 0, dy = 0) => list.map(o => move(o, a => x + dx + (a - x) * sx, a => y + dy + (a - y) * sy));
  function bounds(list) {   // [left, top, right, bottom], along the curves and not along their handles
    let l = 1e3, t = 1e3, r = -1e3, b = -1e3; const see = (x, y) => { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; };
    for (const o of list) { let x = 0, y = 0; for (const [c, v] of points(o.d)) { if (c === 'Z') continue; const p = [x, y, ...v], k = v.length / 2; [x, y] = v.slice(-2); see(x, y);
      if (k > 1) for (let q = .1; q < .95; q += .1) { const w = k === 2 ? [(1 - q) ** 2, 2 * q * (1 - q), q * q] : [(1 - q) ** 3, 3 * q * (1 - q) ** 2, 3 * q * q * (1 - q), q ** 3]; see(w.reduce((s, a, i) => s + a * p[i * 2], 0), w.reduce((s, a, i) => s + a * p[i * 2 + 1], 0)); } } }
    return [l, t, r, b];
  }

  // ----- what stands on top: drawn so that it rests on (0, 0). The long crosses go on a little below that, behind the body -----
  const up = (...l) => l.map(o => move(o, x => x - 50, y => y - 34)), none = ['none', 'Nothing', []];
  const TOPS = [
    none,
    ['fancy', 'Fancy cross', up(B('M45.5 4H54.5L53 11.5L62 10V20L53 18.5L54.5 40H45.5L47 18.5L38 20V10L47 11.5Z'))],
    ['cross', 'Cross', up(B('M45.5 6H54.5V11.5H60.5V20H54.5V40H45.5V20H39.5V11.5H45.5Z'))],
    ['slim', 'Slim cross', up(B('M46.8 4H53.2V10H60V16.4H53.2V40H46.8V16.4H40V10H46.8Z'))],
    ['bold', 'Bold cross', up(B('M44.5 5H55.5V11H62.5V21.5H55.5V40H44.5V21.5H37.5V11H44.5Z'))],
    ['soft', 'Soft cross', up(B('M45.8 9Q45.8 5 50 5Q54.2 5 54.2 9V11.5H57.5Q61.5 11.5 61.5 15.7Q61.5 20 57.5 20H54.2V40H45.8V20H42.5Q38.5 20 38.5 15.7Q38.5 11.5 42.5 11.5H45.8Z'))],
    ['down', 'Upside down', up(B('M45.5 6H54.5V22H60.5V30H54.5V40H45.5V30H39.5V22H45.5Z'))],
    ['small', 'Tiny ball', [O(0, -4, 4.4)]], ['ball', 'Ball', [O(0, -5, 6)]], ['big', 'Big ball', [O(0, -7.5, 8.6)]], ['stack', 'Two balls', [O(0, -4.5, 6), O(0, -14, 4.4)]],
    ['stick', 'Ball on a stick', [B('M-2.8 -14H2.800V5H-2.8Z'), O(0, -17, 6.4)]],
    ['drop', 'Drop', [B('M0 -21C3 -13 8 -9 8 -4C8 1 4 3 0 3C-4 3 -8 1 -8 -4C-8 -9 -3 -13 0 -21Z')]],
    ['gem', 'Diamond', [B('M0 -20L8.500 -10L0 1L-8.5 -10Z')]], ['heart', 'Heart', [B('M0 2C-12 -7 -13 -12 -11.5 -16C-9 -21 -2 -20 0 -14.500C2 -20 9 -21 11.500 -16C13 -12 12 -7 0 2Z')]],
    ['star', 'Star', [B('M0 -21L3.400 -13.800L11.300 -12.800L5.500 -7.300L7 .5L0 -3.300L-7 .5L-5.5 -7.300L-11.3 -12.800L-3.4 -13.800Z')]],
    ['moon', 'Moon', [B('M4 -21C-7 -21 -11 -13 -10 -8C-9 -1 -2 3 6 1C0 -1 -3 -5 -3 -10C-3 -15 0 -19 4 -21Z')]],
    ['spike', 'Spike', [B('M0 -22L5.500 2H-5.500Z')]], ['flag', 'Flag', [B('M-2 -24L18 -18L2 -11V5H-2Z')]], ['key', 'Wind-up key', [B('M-2.6 -10H2.600V5H-2.6Z'), O(-6.5, -13, 6), O(6.5, -13, 6)]]
  ].map(o => [o[0], o[1], { l: o[2] }]);

  // ----- crowns and tips -----
  const crown = (xs, ys, vy, b, round) => {   // xs, ys: the tips from left to right. vy: how deep the valleys go. b: half the width at the bottom
    let d = `M${50 - b} 77C${50 - b} 63 ${xs[0] + 8} 50 ${xs[0]} ${ys[0]}`; const n = xs.length - 1;
    for (let i = 1; i <= n; i++) d += round ? `C${xs[i - 1] + 4} ${vy} ${xs[i] - 4} ${vy} ${xs[i]} ${ys[i]}` : `L${(xs[i] + xs[i - 1]) / 2} ${vy}L${xs[i]} ${ys[i]}`;
    return { l: [B(d + `C${xs[n] - 8} 50 ${50 + b} 63 ${50 + b} 77Z`)], tips: xs.map((x, i) => [x, ys[i]]), ring: [70, b * 2 + 4], face: [50, 60], cap: Math.max(...ys.slice(1, -1)) };
  };
  const five = [17, 33.5, 50, 66.5, 83], stem = S('M50 40 L60 40 C60 58 66 66 70 77 L50 77'), club = { ring: [42, 38], face: [50, 62] }, dome = [50, 22], bowl = S('M50 24 C60 23 72 24 81 28 C77 45 69 60 68 77 L50 77');
  const CROWNS = [
    ['waves', 'Big waves', { l: [S('M50 20 C58 20 63 25 66 34 L50 34'), B('M18 27Q28 39 37 28Q43 37 50 28Q57 37 63 28Q72 39 82 27C76 44 69 58 68 77H32C31 58 24 44 18 27Z')], tips: [[50, 20]], ring: [70, 40], face: [50, 54], cap: 24 }],
    ['ripples', 'Small waves', { l: [S('M50 20 C61 20 67 26 70 34 L50 34'), B('M17 28Q24 33 29 27Q35 33 40 27Q45 33 50 27Q55 33 60 27Q65 33 71 27Q76 33 83 28C77 42 70 56 69 77H31C30 56 23 42 17 28Z')], tips: [[50, 20]], ring: [70, 40], face: [50, 54], cap: 24 }],
    ['three', 'Three points', crown([19, 50, 81], [36, 24, 36], 58, 20, true)], ['four', 'Four points', crown([19, 39.5, 60.5, 81], [34, 25, 25, 34], 49, 20)], ['five', 'Five points', crown(five, [33, 25, 21, 25, 33], 47, 20)],
    ['tall', 'Tall points', crown(five, [28, 18, 13, 18, 28], 45, 20)], ['seven', 'Seven points', crown([16, 27, 38.5, 50, 61.5, 73, 84], [29, 21, 16, 13, 16, 21, 29], 42, 20)], ['curve', 'Three, curved', crown([17, 50, 83], [28, 13, 28], 47, 20, true)],
    ['tulip', 'Tulip', crown([20, 40, 60, 80], [29, 21, 21, 29], 46, 20, true)], ['narrow', 'Slim', crown([24, 37, 50, 63, 76], [32, 24, 20, 24, 32], 45, 17)],
    ['bowl', 'Smooth bowl', { l: [bowl], tips: [dome], ring: [70, 40], face: [50, 50], cap: 24 }],
    ['clubw', 'Tall, wavy', { l: [B('M24 22Q33 29 38 20Q44 28 50 20Q56 28 62 20Q67 29 76 22C73 31 68 36 66 45H34C32 36 27 31 24 22Z'), stem], tips: [[50, 20]], ...club, cap: 22 }],
    ['clubp', 'Tall, points', { l: [B('M22 24L34 33L38 21L45 32L50 18L55 32L62 21L66 33L78 24C74 33 68 37 66 45H34C32 37 26 33 22 24Z'), stem], tips: [[22, 24], [38, 21], [50, 18], [62, 21], [78, 24]], ...club, cap: 24 }],
    ['clubt', 'Tall, three', { l: [B('M34 45C33 37 28 32 22 25Q33 32 38 31Q46 26 50 17Q54 26 62 31Q67 32 78 25C72 32 67 37 66 45Z'), stem], tips: [[22, 25], [50, 17], [78, 25]], ...club, cap: 24 }]
  ];
  const TIPS = [['big', 'Big balls', [O(0, -5, 6.4)]], none, ['small', 'Small balls', [O(0, -2.8, 4.6)]], ['ball', 'Balls', [O(0, -3.2, 5.4)]], ['huge', 'Huge balls', [O(0, -5, 8.6)]], ['gem', 'Diamonds', [B('M0 -12L6 -4L0 4L-6 -4Z')]],
    ['heart', 'Hearts', [B('M0 4C-8 -2 -9 -5 -8 -8C-6 -11.5 -1.500 -11 0 -7C1.500 -11 6 -11.500 8 -8C9 -5 8 -2 0 4Z')]], ['star', 'Stars', [B('M0 -13L2.600 -7.200L8.900 -6.400L4.300 -2L5.500 4.300L0 1.200L-5.5 4.300L-4.3 -2L-8.9 -6.400L-2.6 -7.200Z')]], ['spike', 'Spikes', [B('M0 -15L4 3H-4Z')]]].map(o => [o[0], o[1], { l: o[2] }]);

  // ----- king -----
  const LOOPS = 'M57 46C59 38 75 36 75 47C75 55 66 58 60 63C57 59 56 52 57 46Z', kb = (id, name, d, seat, face, ring = 40, x) => [id, name, { l: d, seat, ring: [70, ring], face: [50, face], cap: seat + 4, ...x }];
  const KINGS = [
    kb('bold', 'Big and bold', [S('M50 36 C66 28 90 35 86 51 C83 63 74 66 72 77 L50 77')], 34, 51, 44), kb('dome', 'Round', [S('M50 34 C66 29 86 33 83 48 C80 61 71 65 70 77 L50 77')], 33, 50), kb('slim', 'Slimmer', [S('M50 35 C62 30 79 33 77 47 C75 60 68 65 67 77 L50 77')], 34, 50, 36),
    kb('split', 'Heart', [S('M50 42 C54 28 86 28 84 47 C83 60 71 65 70 77 L50 77')], 37, 54, 40, { cap: 36 }), kb('straight', 'Straight', [S('M50 35 L79 35 C78 50 70 62 68 77 L50 77')], 34, 51), kb('flared', 'Flared', [S('M50 33 C62 30 74 30 84 35 C80 52 71 62 69 77 L50 77')], 33, 50),
    kb('loops', 'Open loops', [{ c: 'b', d: half('M50 34 C60 25 86 27 86 47 C86 60 75 64 70 77 L50 77') + LOOPS + flip(LOOPS) }], 34, 50), kb('chubby', 'Chubby', [S('M50 31 C75 30 87 41 81 54 C77 64 71 67 70 77 L50 77')], 31, 50), kb('glass', 'Hourglass', [S('M50 33 L78 30 C76 47 62 50 62 59 C62 67 68 71 70 77 L50 77')], 33, 42),
    kb('square', 'Soft square', [S('M50 33 L70 33 C82 33 83 45 79 55 C76 63 70 68 69 77 L50 77')], 33, 50), kb('thin', 'Tall and narrow', [S('M50 33 C58 29 74 30 73 43 C72 57 65 62 65 77 L50 77')], 32, 48, 32), kb('crown', 'Crown', [B('M31 77C31 64 26 50 20 35Q31 43 38 44Q45 38 50 31Q55 38 62 44Q69 43 80 35C74 50 69 64 69 77Z')], 33, 58),
    kb('club', 'Club', [S('M50 25 C60 24 71 25 76 29 C74 37 68 40 66 45 L50 45'), stem], 25, 62, 38, club), kb('round', 'Round cap', [S('M50 25 C63 25 72 30 72 37 L67 46 L50 46'), stem], 25, 62, 38, club), kb('blob', 'Blob', [S('M50 32 C72 32 80 44 79 58 C78 70 74 75 70 77 L50 77')], 32, 54, 50)
  ];

  // ----- rook -----
  const wall = (h, y0, y1, cut, gap, taper, n = 2) => { const w = (2 * h - n * gap) / (n + 1); let x = 50 - h, d = `M${x} ${y0}`; for (let i = 0; i < n; i++) { x += w; d += `H${n2(x)}V${y0 + cut}`; x += gap; d += `H${n2(x)}V${y0}`; } return { l: [B(d + `H${50 + h}L${50 + h - taper} ${y1}H${50 - h + taper}Z`)], seat: y0, w: h }; };
  const rt = (d, seat, w) => ({ l: [B(d)], seat, w });
  const WALLS = [
    ['square', 'Square', wall(24, 16, 36, 8, 8, 0)], ['wide', 'Wide', wall(27, 17, 37, 8, 9, 0)], ['bevel', 'Cut corners', rt('M25 15H37V23H45V15H55V23H63V15H75V32L67 40H33L25 32Z', 15, 25)],
    ['round', 'Round', rt('M25 19Q25 15 29 15H36Q40 15 40 19V23H45V19Q45 15 48 15H52Q55 15 55 19V23H60V19Q60 15 64 15H71Q75 15 75 19V31Q75 41 65 41H35Q25 41 25 31Z', 15, 25)], ['chunky', 'Chunky', rt('M21 22Q21 18 25 18H34Q38 18 38 22V27H45V22Q45 18 48 18H52Q55 18 55 22V27H62V22Q62 18 66 18H75Q79 18 79 22V37Q79 46 70 46H30Q21 46 21 37Z', 18, 29)],
    ['four', 'Four teeth', wall(26, 16, 36, 7, 6, 0, 3)], ['two', 'Two teeth', wall(24, 16, 37, 9, 14, 0, 1)], ['flared', 'Flared', wall(27, 15, 38, 8, 9, 8)], ['narrow', 'Narrow', wall(20, 13, 36, 7.5, 7, 0)],
    ['roof', 'Pointed roof', rt('M50 7L79 37H21Z', 9, 29)], ['dome', 'Dome', rt('M25 38C25 9 75 9 75 38Z', 17, 25)], ['flat', 'Flat', rt('M24 22H76V38H24Z', 22, 26)], ['spiky', 'Spikes', rt('M24 13L32 27L41 13L50 27L59 13L68 27L76 13V38H24Z', 15, 26)], ['broken', 'Broken', rt('M25 15H37V24L43 20L47 27L53 24L58 31L65 27L75 30V38H25Z', 18, 25)]
  ];
  const rb = (id, name, d, ring = 44) => [id, name, { l: [d], ring: [38, ring], face: [50, 54] }], tower = (a, b) => S(`M50 34 L${50 + a} 34 L${50 + b} 77 L50 77`), bent = (a, b) => S(`M50 34 L${50 + a} 34 C${50 + a} 56 ${50 + a + 1} 66 ${50 + b} 77 L50 77`);
  const TOWERS = [rb('straight', 'Straight', tower(16, 19)), rb('wide', 'Wide', tower(19, 22), 48), rb('curve', 'Curved', bent(15, 21)), rb('thin', 'Thin', tower(11, 15), 34), rb('waist', 'Waist', S('M50 34 L72 34 C70 42 63 46 63 54 C63 64 68 70 72 77 L50 77'), 48),
    rb('step', 'Stepped', S('M50 34 L66 34 L66 62 L73 77 L50 77')), rb('barrel', 'Barrel', S('M50 34 L64 34 C74 44 75 66 68 77 L50 77')), rb('leg', 'One leg', S('M50 34 L56 34 L56 68 L68 77 L50 77'), 26), rb('up', 'Upside down', tower(21, 13), 50)];

  // ----- bishop -----
  const bh = (id, name, d, x) => [id, name, { l: [d], seat: 18, face: [50, 44], ring: [58, 32], ...x }];
  const HOODS = [
    bh('egg', 'Egg', S('M50 17 C64 24 73 41 69 53 C66 61 60 64 50 64')), bh('slim', 'Slim', S('M50 17 C60 24 67 37 64 49 C62 55 57 57 50 57'), { ring: [53, 32], face: [50, 41] }), bh('plump', 'Plump', S('M50 19 C69 25 77 46 68 57 C63 62 57 64 50 64'), { seat: 20 }), bh('drop', 'Teardrop', S('M50 8 C55 22 73 34 71 48 C70 59 62 64 50 64'), { seat: 11, cap: 20 }),
    bh('full', 'Full body', S('M50 17 C64 26 76 43 72 59 C70 67 68 71 67 77 L50 77'), { ring: [68, 42], face: [50, 48] }), bh('hood', 'Hood', S('M50 14 C62 15 66 26 70 38 C76 54 71 65 68 77 L50 77'), { seat: 15, ring: [68, 42], face: [50, 46] }), bh('ball', 'Round', O(50, 41, 22), { seat: 20, face: [50, 42] }),
    bh('point', 'Pointy', S('M50 9 L70 48 L62 62 L50 62'), { seat: 13, cap: 22, face: [50, 46] }), bh('tulip', 'Tulip', S('M50 22 C56 22 66 18 72 14 C74 34 74 56 58 63 L50 63'), { seat: 23, face: [50, 44] }), bh('gem', 'Diamond', S('M50 15 L71 40 L50 65'), { seat: 18, cap: 24, face: [50, 42] })
  ];
  const HOLES = [
    ['line', 'Line', { d: [D('M59 30L51.5 41')] }], none, ['cross', 'Cross', { d: [D('M50 34V51M42 42H58')] }], ['cut', 'Open cut', { cut: 1 }], ['low', 'Long line', { d: [D('M63 28L47 50')] }], ['two', 'Two lines', { d: [D('M57 26L50.5 36M64 34L55 47')] }], ['x', 'X', { d: [D('M43.5 36L56.5 49M56.5 36L43.5 49')] }], ['down', 'Upside down', { d: [D('M50 32V51M43 45H57')] }]
  ].map(o => Array.isArray(o[2]) ? ['none', 'Nothing', {}] : o);
  const NECKS = [['flare', 'Curved', S('M50 50 L57 50 C61 68 69 70 69 77 L50 77')], ['straight', 'Straight', S('M50 48 L58 48 L66 77 L50 77')], ['cone', 'Wide cone', S('M50 48 L60 48 L72 77 L50 77')], ['step', 'Steps', S('M50 48 L58 48 L58 60 L64 60 L64 69 L71 69 L71 77 L50 77')], ['thin', 'Thin', S('M50 48 L54.5 48 C55 66 60 71 67 77 L50 77')], ['bell', 'Bell', S('M50 48 L57 48 C62 58 71 60 71 77 L50 77')], ['leg', 'Stick', S('M50 48 L54 48 L54 77 L50 77')]].map(o => [o[0], o[1], { l: [o[2]] }]);

  // ----- knight: chest, face, ears and back all meet at the same points -----
  const word = l => l.map(o => [o[0], o[1], { d: o[2] }]);
  const CHEST = word([['a', 'Smooth', 'M31 77C29 63 44 60 48 49'], ['b', 'Straight', 'M31 77C34 66 46 62 49 49'], ['c', 'Strong', 'M28 77C28 66 39 63 45 56Q48 53 48 49'], ['d', 'Chubby', 'M27 77C22 62 40 62 48 49'], ['e', 'Thin', 'M37 77C38 68 50 62 49 49']]);
  const FACES = word([['square', 'Strong jaw', 'C43 53 38 53 35 56L30 61Q26 64 22 60L17 55Q15 51 18 47C21 43 24 39 25 34'], ['round', 'Round', 'C42 54 37 55 33 58C25 63 16 58 17 49C18 43 23 40 25 34'], ['lean', 'Lean', 'C43 52 38 52 34 54C30 58 26 60 22 58C17 56 16 51 19 47C22 43 24 39 25 34'], ['sharp', 'Sharp', 'L36 53L28 59L17 51L25 34'],
    ['open', 'Screaming', 'C43 52 39 51 36 52L32 59C27 61 23 59 21 56L27 52L16 49C15 43 21 40 25 34'], ['lip', 'Lips', 'C42 54 37 54 34 57C32 61 28 62.5 24.5 60.5Q22.5 59 23 56.5C17 56 15 51 18 47C21 43 23 39 25 34'], ['long', 'Long nose', 'C43 54 36 56 28 63C20 68 9 64 11 56C13 49 22 43 25 34'], ['beak', 'Duck', 'C42 54 37 53 33 52C24 56 10 57 7 52Q6 49 10 48C17 47 23 43 25 34'], ['snub', 'Pug', 'C44 56 36 60 28 58C20 57 19 50 20 46C20 42 23 39 25 34']]);
  const EARS = word([['back', 'Swept back', 'C27 26 32 21 38 18L46 7.5L49 17'], ['point', 'Pointed', 'C27 26 32 22 37 19.5L37 8L49 17'], ['round', 'Round', 'C27 26 32 22 37 19L37 12Q38 8 42 11L49 17'], ['two', 'Two ears', 'C27 27 31 24 34.5 21L34 9.5Q40 11 43 16Q45 10 50 8.5L51 17'], ['small', 'Small', 'C27 26 32 22 38 18L41 10.5L48 17'], ['lock', 'Forelock', 'C26 29 29 26 31 23Q37 23 38 17L38 8L49 17'],
    ['none', 'No ears', 'C27 25 34 18 41 17Q45 16.500 49 17'], ['horn', 'Unicorn', 'C27 28 29 26 31 24L19 4L39 18L43 10L49 17'], ['donkey', 'Donkey', 'C27 26 32 22 36 20C31 9 34 1 38 1C42 2 43 9 43 15C46 7 50 2 53 4C56 7 53 13 50 17'], ['devil', 'Little horns', 'C27 26 31 23 34 21Q29 14 32 8Q36 13 41 16.500Q46 13 47 7Q52 12 49 17']]);
  const MANES = word([['arch', 'Smooth', 'C68 19 79 38 74 77Z'], ['full', 'Thick neck', 'C73 20 85 48 74 77Z'], ['slim', 'Slim neck', 'C64 20 74 38 70 77Z'], ['sharp', 'Sharp', 'L65 26Q77 44 73 77Z'], ['high', 'High neck', 'C61 12 79 24 78 48C78 60 75 68 74 77Z'], ['wavy', 'Wavy', 'Q58 14 61 22Q70 23 70 33Q78 38 75 48Q81 56 75 64Q78 71 74 77Z'], ['cut', 'Cropped', 'L57 14L59.5 21L67 23L67 30.5L73.5 34.5L72 42L77 48L74 55L77.5 62L74 77Z'],
    ['mohawk', 'Mohawk', 'L56 7L60 17L70 11L69 23L80 21L75 33L85 35L77 44L85 50L77 56L83 64L75 77Z'], ['flow', 'In the wind', 'C58 15 64 18 72 13Q74 24 82 24Q80 34 88 38Q80 44 86 53Q77 55 80 66Q75 68 74 77Z'], ['seahorse', 'Seahorse', 'Q64 8 63 22Q76 20 71 34Q83 35 75 46Q85 51 75 58Q82 65 74 77Z']]);
  const nose = dot(22.5, 50.5, 1.9);
  const LOOKS = [['almond', 'Sly', [E('M32.5 35.5Q36.5 29 42 33Q38.5 38 32.5 35.5Z'), nose]], ['dot', 'Dot', [dot(37.5, 34, 3.1), nose]], ['plain', 'Dot, no nose', [dot(37.5, 34, 3.1)]], ['wide', 'Wide open', [D(oval(37.5, 34, 5.2)), dot(36.5, 34.5, 1.8), nose]], ['angry', 'Angry', [D('M32.5 29.5L42 33'), dot(37.5, 36, 2.6), nose]], ['tired', 'Tired', [D('M33 33.5H42'), dot(38, 36, 2.2), nose]], ['happy', 'Happy', [D('M32.5 36Q37.5 29 42.5 36'), nose]],
    ['dead', 'Dead', [D('M34 31L41 38M41 31L34 38'), nose]], ['quest', 'Question mark', [D('M33.5 30.5C33.5 24.5 42 24.5 42 30C42 33.8 37.5 33.6 37.5 37.4'), dot(37.5, 43, 2)]], ['none', 'No eyes', []]].map(o => [o[0], o[1], { l: o[2] }]);
  const STRANDS = [['cheek', 'Cheek', [D('M48 49C51 45 51 41 49 38')]], none, ['one', 'One line', [D('M54 28C63 35 66 47 64 61')]], ['two', 'Two lines', [D('M53 26C64 34 69 47 67 64M52 37C58 43 60 51 58 61')]], ['three', 'Three strands', [D('M56 25C61 27 65 31 67 36M59 35C64 38 67 42 69 47M61 46C65 49 68 53 69 58')]], ['bridle', 'Bridle', [D('M26 56L30 38M31 40L49 36M42 21L48 50')]], ['curl', 'Curl', [D('M54 30C66 32 66 48 58 48C52 48 53 40 58 41')]]].map(o => [o[0], o[1], { l: o[2] }]);

  // ----- pawn -----
  const ph = (id, name, d, x) => [id, name, { l: [d], face: [50, 35], cap: 25, seat: 23, ...x }];
  const HEADS = [ph('round', 'Round', O(50, 35, 13)), ph('big', 'Big', O(50, 34, 16.5), { cap: 21, seat: 18 }), ph('small', 'Small', O(50, 37, 10.5), { cap: 29, seat: 27, face: [50, 37] }), ph('drop', 'Teardrop', S('M50 17 C54 25 64 30 64 38 C64 45 58 49 50 49'), { face: [50, 38], seat: 20 }), ph('flat', 'Flat cap', S('M50 24 C61 24 67 30 67 36 C67 43 61 47 50 47')), ph('square', 'Square', R(37, 23, 26, 24, 4)), ph('oval', 'Tall egg', B(oval(50, 33, 11, 15.5)), { cap: 20, seat: 18 }),
    ph('wide', 'Wide egg', B(oval(50, 36, 17.5, 11)), { cap: 27, seat: 25 }), ph('gem', 'Diamond', S('M50 18 L65 34 L50 50'), { seat: 21 }), ph('bean', 'Mushroom', S('M50 20 C66 20 72 32 71 40 L59 41 L58 48 L50 48'), { cap: 24, seat: 21, face: [50, 33] }), ph('cone', 'Pointy', S('M50 16 L64 47 L50 47'), { cap: 26, seat: 21, face: [50, 39] })];
  const pb = (id, name, d, ring = 30) => [id, name, { l: [d], ring: [47, ring] }];
  const SKIRTS = [pb('line', 'Straight', S('M50 42 L56 42 L67 77 L50 77')), pb('cone', 'Curved', S('M50 42 L57 42 C60 57 67 65 68 77 L50 77')), pb('bell', 'Bell', S('M50 44 L56 44 C58 60 70 62 70 77 L50 77')), pb('fat', 'Wide', S('M50 42 L60 42 C64 58 70 66 70 77 L50 77'), 34), pb('belly', 'Belly', S('M50 42 L58 42 C72 52 75 66 71 77 L50 77'), 34), pb('snow', 'Snowman', S('M50 42 C62 42 67 50 62 56 C70 61 72 69 71 77 L50 77'), 28), pb('skirt', 'Skirt', S('M50 42 L56 42 L58 58 C67 63 69 69 69 77 L50 77')), pb('step', 'Steps', S('M50 42 L57 42 L57 58 L63 58 L63 68 L69 68 L69 77 L50 77')), pb('leg', 'Stick', S('M50 42 L54 42 L54 77 L50 77'), 24), pb('box', 'Block', S('M50 48 L67 48 L67 77 L50 77'), 40)];

  // ----- for every piece -----
  // rings lie around the neck: x from -1 to 1 is as wide as this neck asks for
  const COLLARS = [none, ['ring', 'Ring', w => [R(-w, -4, 2 * w, 8, 4)]], ['thin', 'Thin ring', w => [R(-w, -2.5, 2 * w, 5, 2.5)]], ['wide', 'Wide ring', w => [R(-w * 1.25, -4, 2.5 * w, 8, 4)]], ['two', 'Two rings', w => [R(-w, -6, 2 * w, 7, 3.5), R(-w * .8, 1, 1.6 * w, 7, 3.5)]], ['beads', 'Pearls', w => { const r = Math.max(2.8, w / 5), l = []; for (let x = -w + r; x <= w - r + .1; x += (2 * w - 2 * r) / 5) l.push(O(x, 2 - (x / w) ** 2 * 3, r)); return l; }],
    ['ruff', 'Ruffles', w => { let d = `M${n2(-w)} -3`; const k = 5, s = 2 * w / k; for (let i = 0; i < k; i++) d += `L${n2(-w + s * (i + 1))} -3`; d += `L${n2(w * 1.12)} 3`; for (let i = k; i > 0; i--) d += `Q${n2(-w * 1.12 + 2.24 * w / k * (i - .5))} 11 ${n2(-w * 1.12 + 2.24 * w / k * (i - 1))} 3`; return [B(d + 'Z')]; }],
    ['scarf', 'Scarf', w => [B(`M${n2(w * .3)} 0L${n2(w * .75)} 19L${n2(w * .15)} 20L${n2(-w * .05)} 0Z`), R(-w, -4.5, 2 * w, 9, 4.5)]], ['bow', 'Bow tie', () => [B('M0 0L-13 -8Q-15 0 -13 8ZM0 0L13 -8Q15 0 13 8Z'), O(0, 0, 3.6)]]].map(o => [o[0], o[1], { f: typeof o[2] === 'function' ? o[2] : () => [] }]);
  // patterns are cut off at the edge of the body. 0, 0 is the middle of the piece
  const PATTERNS = [none, ['band', 'Band', [D('M-40 3Q0 -3 40 3')]], ['bands', 'Two bands', [D('M-40 -3Q0 -9 40 -3M-40 7Q0 1 40 7')]], ['stripes', 'Stripes', [D('M-24 -60V40M-12 -60V40M0 -60V40M12 -60V40M24 -60V40')]], ['zebra', 'Zebra', [D('M-40 -34Q0 -20 40 -34M-40 -22Q0 -8 40 -22M-40 -10Q0 4 40 -10M-40 2Q0 16 40 2M-40 14Q0 28 40 14')]], ['slant', 'Candy cane', [D([-60, -45, -30, -15, 0, 15, 30, 45, 60].map(x => `M${x - 22} 34L${x + 22} -44`).join(''))]],
    ['dots', 'Dots', [-28, -17, -6, 5, 16].flatMap((y, i) => [-24, -12, 0, 12, 24].map(x => dot(x + (i % 2 ? 6 : 0), y, 2)))], ['bricks', 'Bricks', [D('M-11 -10H-4M4 -2H11M-10 7H-3M3 15H9')]], ['check', 'Checks', [-24, -8, 8].flatMap(y => [-24, -8, 8].flatMap(x => [E(box(x, y, 8, 8, 0)), E(box(x + 8, y + 8, 8, 8, 0))]))], ['zigzag', 'Zigzag', [D('M-36 4L-27 -5L-18 4L-9 -5L0 4L9 -5L18 4L27 -5L36 4')]], ['crack', 'Cracked', [D('M4 -40L-3 -25L6 -16L-5 -5L3 3L-3 14M6 -16L15 -12M-5 -5L-14 -1')]],
    ['buttons', 'Buttons', [dot(0, -7, 2.3), dot(0, 2, 2.3), dot(0, 11, 2.3)]], ['rib', 'Ribs', [D('M0 -14V16M-11 -9Q0 -14 11 -9M-11 -1Q0 -6 11 -1M-10 7Q0 2 10 7')]], ['window', 'Window', [D('M-5 10V-3Q-5 -9 0 -9Q5 -9 5 -3V10ZM0 -9V10')]], ['door', 'Door', [D('M-7 26V7Q-7 -2 0 -2Q7 -2 7 7V26')]], ['heart', 'Heart', [E('M0 10C-12 1 -13 -3 -11 -7C-8 -12 -2 -11 0 -5C2 -11 8 -12 11 -7C13 -3 12 1 0 10Z')]], ['quest', 'The ??', [D('M-11 -4C-11 -11 -2 -11 -2 -5C-2 -1 -7 -1 -7 4M2 -4C2 -11 11 -11 11 -5C11 -1 6 -1 6 4'), dot(-7, 10, 1.7), dot(6, 10, 1.7)]], ['split', 'Split', [D('M0 -60V40')]]].map(o => [o[0], o[1], { l: o[2] }]);
  const BASES = [
    ['slab', 'Slab', w => [R(50 - w / 2, 76, w, 14, 3)]], ['pill', 'Pill', w => [R(50 - w / 2, 75, w, 15.5, 7.7)]], ['steps', 'Two steps', w => [R(50 - w * .41, 73.5, w * .82, 9, 3), R(50 - w / 2, 81, w, 9.5, 3)]], ['three', 'Three steps', w => [R(50 - w * .36, 71, w * .72, 8, 2), R(50 - w * .43, 77, w * .86, 8, 2), R(50 - w / 2, 83, w, 8, 2)]], ['foot', 'Foot', w => [S(`M50 73 L${50 + w * .36} 73 C${50 + w * .45} 74 ${50 + w * .48} 78 ${50 + w * .48} 83 L50 83`), R(50 - w / 2, 82, w, 8.5, 3)]], ['wedge', 'Wedge', w => [S(`M50 75 L${50 + w * .39} 75 L${50 + w * .5} 90 L50 90`)]],
    ['thin', 'Thin', w => [R(50 - w / 2, 77, w, 8, 2)]], ['cushion', 'Cushion', w => [B(`M${50 - w / 2} 73Q50 79 ${50 + w / 2} 73Q${47 + w / 2} 82 ${50 + w / 2} 91Q50 86 ${50 - w / 2} 91Q${53 - w / 2} 82 ${50 - w / 2} 73Z`)]], ['rock', 'Rock', w => [B(`M${50 - w * .5} 90L${50 - w * .46} 80L${50 - w * .3} 74L${50 - w * .08} 77L${50 + w * .14} 73L${50 + w * .38} 76L${50 + w * .47} 83L${50 + w * .5} 90Z`)]],
    ['cloud', 'Cloud', w => [B(`M${50 - w * .42} 90C${50 - w * .6} 90 ${50 - w * .58} 76 ${50 - w * .38} 78C${50 - w * .34} 70 ${50 - w * .12} 70 ${50 - w * .08} 76C${50 + w * .02} 69 ${50 + w * .24} 70 ${50 + w * .26} 77C${50 + w * .5} 72 ${50 + w * .62} 90 ${50 + w * .42} 90Z`)]], ['wheels', 'Wheels', w => [R(50 - w / 2, 74, w, 9, 3), O(50 - w * .29, 87, 6), O(50 + w * .29, 87, 6)]], ['feet', 'Little feet', w => [R(50 - w * .4, 74, w * .8, 8, 4), B(`M${50 - w * .3} 81H${50 - w * .08}V91H${50 - w * .46}Q${50 - w * .46} 85 ${50 - w * .3} 85Z`), B(`M${50 + w * .3} 81H${50 + w * .08}V91H${50 + w * .46}Q${50 + w * .46} 85 ${50 + w * .3} 85Z`)]], ['none', 'Nothing', () => []]
  ].map(o => [o[0], o[1], { f: o[2] }]);
  // from the stickers of the drawing page: [sticker, width, where its bottom edge is on a square of 100, 1 when it takes the place of what is on top, 2 when it floats above everything]
  const HATS = [none, ...[['crown', 1, 84, 1], ['party', .85, 90, 1], ['tophat', 1.1, 88, 1], ['cowboy', 1.35, 78, 1], ['wizard', 1.25, 88, 1], ['chef', 1.05, 90, 1], ['horns', 1.15, 74], ['halo', 1.05, 74, 2], ['cat', 1.05, 76], ['bunny', 1, 92, 1], ['phones', 1.3, 50], ['arrow', 1.6, 30], ['fire', 1.05, 90, 1], ['flower', .7, 80, 1], ['skull', .85, 86, 1], ['ghost', .8, 88, 1]].map(([s, k, y, off]) => [s, null, { s, k, y, off }])];
  const EYES = [none, ...['eyes', 'angry', 'sleepy', 'dead', 'love', 'cyclops', 'shades', 'nerd', 'monocle', 'patch', 'tears'].map(s => [s, null, { s }])];
  const MOUTHS = [none, ...['smile', 'fangs', 'tongue', 'tache', 'beard', 'clown', 'blush', 'scar', 'plaster'].map(s => [s, null, { s }])];
  const THINGS = [none, ...[['sword', 78, 56, 42], ['knife', 80, 60, 32], ['wings', 50, 52, 96, 1], ['bolt', 80, 40, 26], ['heart', 50, 64, 20], ['star', 50, 64, 20], ['bow', 50, 66, 26], ['flower', 74, 66, 22], ['skull', 50, 64, 22], ['logo', 50, 65, 22], ['marks', 80, 24, 28], ['grave', 80, 74, 28], ['ghost', 82, 30, 26]].map(([s, x, y, k, behind]) => [s, null, { s, x, y, k, behind }])];

  const LISTS = { base: BASES, collar: COLLARS, mark: PATTERNS, hat: HATS, eyes: EYES, mouth: MOUTHS, extra: THINGS, 'K.body': KINGS, 'K.top': TOPS, 'Q.body': CROWNS, 'Q.top': TIPS, 'R.head': WALLS, 'R.body': TOWERS, 'R.top': TOPS, 'B.head': HOODS, 'B.body': NECKS, 'B.cut': HOLES, 'B.top': TOPS, 'N.face': FACES, 'N.look': LOOKS, 'N.ears': EARS, 'N.mane': MANES, 'N.strands': STRANDS, 'N.chest': CHEST, 'P.head': HEADS, 'P.body': SKIRTS, 'P.top': TOPS };
  const DRESS = ['mark', 'hat', 'eyes', 'mouth', 'extra'], SLOTS = { K: ['body', 'top', 'collar', ...DRESS], Q: ['body', 'top', 'collar', ...DRESS], R: ['head', 'body', 'top', 'collar', ...DRESS], B: ['head', 'cut', 'body', 'top', 'collar', ...DRESS], N: ['face', 'look', 'ears', 'mane', 'strands', 'chest', 'collar', ...DRESS], P: ['head', 'body', 'top', 'collar', ...DRESS] };
  const options = (p, slot) => LISTS[p + '.' + slot] || LISTS[slot], stk = name => blDrawn.STICKERS[name];
  const label = o => o[1] || stk(o[0])?.[0] || o[0];
  const of = (p, slot, id) => { const l = options(p, slot); return (l.find(o => o[0] === id) || l[0])[2]; };

  // ----- colors: [body, trim, outline, details] -----
  const FINISH = [['flat', 'Flat'], ['soft', 'Rounded'], ['gloss', 'Shiny'], ['fade', 'Fade'], ['side', 'Two halves']], KEEP = { K: 61, Q: 61, R: 60, B: 57, N: 59, P: 49 };
  const mix = (a, b, t) => '#' + [1, 3, 5].map(i => { const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16); return Math.round(x + (y - x) * t).toString(16).padStart(2, '0'); }).join('');
  function shade(fin, c, trim, id) {
    const stops = { soft: [[0, mix(c, '#ffffff', .35)], [.35, c], [1, mix(c, '#000000', .32)]], gloss: [[0, mix(c, '#ffffff', .15)], [.3, mix(c, '#ffffff', .55)], [.36, c], [1, mix(c, '#000000', .16)]], fade: [[0, c], [1, trim]], side: [[.5, c], [.5, trim]] }[fin];
    return stops && `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" ${fin === 'fade' ? 'x1="0" y1="10" x2="0" y2="90"' : 'x1="18" y1="0" x2="82" y2="0"'}>${stops.map(([o, s]) => `<stop offset="${o}" stop-color="${s}"/>`).join('')}</linearGradient>`;
  }

  // ----- putting a piece together -----
  const pct = (v, lo, hi, d = 100) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : d)) / 100, HEX = /^#[0-9a-f]{6}$/i, RANGE = { h: [70, 130], w: [70, 130], s: [60, 150], hs: [60, 160], ht: [-60, 60] };
  function build(p, r) {   // {l: shapes from back to front, main: which of them are the body, face, cap, ring}
    const g = s => of(p, s, r[s]), s = pct(r.s, ...RANGE.s), hat = of(p, 'hat', r.hat), l = [], main = [], put = (list, body) => { for (const o of list) { l.push(o); if (body) main.push(o); } };
    const seated = (t, x, y, k = 1, room = 1) => put(about(t.l, 0, 0, k, k * room, x, y).map(T));
    if (p === 'N') {
      const all = [B(g('chest').d + g('face').d + g('ears').d + g('mane').d)], k = o => about(o, 50, 77, s, s); put(k(all), true); put(k([...g('look').l, ...g('strands').l]));
      const q = (x, y) => [50 + (x - 50) * s, 77 + (y - 77) * s]; return { l, main, face: q(37, 35), mouth: q(27, 54), cap: q(43, 18), ring: [71, 45], mid: [58, 60], size: s, hat };
    }
    if (p === 'K' || p === 'Q') {
      const b = g('body'), t = g('top');
      if (hat.off !== 1) { if (p === 'K') seated(t, 50, b.seat, s, Math.min(1, (b.seat - 1) / 32)); else for (const [x, y] of b.tips) seated(t, x, y, s); }
      put(b.l, true); return { l, main, face: b.face, cap: [50, b.cap], ring: b.ring, mid: [50, b.ring[0] < 60 ? 62 : 56], size: 1, hat };
    }
    const h = g('head'), b = g('body'), t = g('top'), foot = p === 'P' ? 48 : p === 'R' ? 38 : 60, k = p === 'R' ? [s, Math.sqrt(s)] : [s, s], y = v => foot + (v - foot) * k[1];
    if (hat.off !== 1) seated(t, 50, y(h.seat) + (p === 'P' ? 1 : 0), p === 'P' ? .8 : p === 'R' ? .9 : 1);
    put(b.l, p !== 'B'); const head = about(h.l, 50, foot, ...k); put(p === 'R' ? head.map(o => ({ ...o, top: 1 })) : head, p !== 'R');
    const out = { l, main, face: p === 'R' ? [50, 53] : [50, y(h.face[1])], cap: [50, y(p === 'R' ? h.seat + 3 : h.cap ?? h.seat + 5)], ring: p === 'P' || p === 'R' ? b.ring : h.ring, mid: p === 'B' ? [50, y(44)] : p === 'P' ? [50, 64] : [50, 57], size: p === 'R' ? 1 : s, hat };
    if (p === 'B') { const c = g('cut'); if (c.d) { out.over = about(c.d, 50, 42, s, s, 0, y(42) - 42); } if (c.cut) out.cut = about([B('M51 42L56.5 46.500L82 24L70 14Z')], 50, 42, s, s, 0, y(42) - 42)[0].d; }
    return out;
  }
  const FACE = { K: [38, 24], Q: [36, 22], R: [28, 20], B: [30, 20], N: [23, 20], P: [23, 14] }, HAT = { K: 45, Q: 42, R: 42, B: 28, N: 30, P: 28 };
  function sticker(name, x, y, size, turn, ay = 50) {   // ay: which height of the sticker lands on x, y
    const s = stk(name); if (!s) return ''; const k = size / 100, bg = s[1].map(([d, fill, edge, w]) => `<path d="${d}" fill="${fill || 'none'}"${edge ? ` stroke="${edge}" stroke-width="${w}"` : ''}/>`).join('');
    return `<g transform="translate(${n2(x)} ${n2(y)})${turn ? ` rotate(${turn})` : ''} scale(${+k.toFixed(3)}) translate(-50 ${-ay})" stroke-linejoin="round" stroke-linecap="round">${bg}</g>`;
  }
  function svg(m, key, size) {
    const p = key[1], r = m[p] || {}, c = [0, 1, 2, 3].map(i => HEX.test(m[key[0]]?.[i]) ? m[key[0]][i] : BLUNDER[key[0]][i]), fin = FINISH.some(f => f[0] === m.fin) ? m.fin : 'flat', wide = pct(r.w, ...RANGE.w), high = pct(r.h, ...RANGE.h), line = Math.min(8, Math.max(0, Number.isFinite(m.line) ? m.line : 4.4));
    const X = x => 50 + (x - 50) * wide, Y = y => 77 + (y - 77) * high, fit = l => l.map(o => move(o, X, Y)), a = build(p, r), base = of(p, 'base', m.base).f(KEEP[p] * (.4 + .6 * wide)).map(T), drop = base.length ? 0 : 12;
    const body = fit(a.l), main = body.filter((o, i) => a.main.includes(a.l[i])), collar = about(of(p, 'collar', r.collar).f(a.ring[1] / 2 * wide), 0, 0, 1, 1, p === 'N' ? X(52) : 50, Y(a.ring[0])).map(T);
    const mark = about(of(p, 'mark', r.mark).l, 0, 0, p === 'P' ? .8 : 1, p === 'P' ? .8 : 1, X(a.mid[0]), Y(a.mid[1])), over = a.over ? fit(a.over) : [], fx = X(a.face[0]), fy = Y(a.face[1]), [eye, down] = FACE[p].map(v => v * a.size), hat = a.hat, hatW = HAT[p] * (hat.k || 1) * (p === 'R' ? 1 : a.size) * pct(r.hs, ...RANGE.hs), tilt = Math.round(pct(r.ht, ...RANGE.ht, 0) * 100);
    const capX = X(a.cap[0]), b = bounds([...body, ...base, ...collar]), capY = hat.off === 2 ? b[1] + 2 : Y(a.cap[1]) + 2;
    // all of it has to fit in the square: what sticks out makes the whole piece smaller, standing on the same spot
    let [l, t, rr] = b; const extra = of(p, 'extra', r.extra);
    if (hat.s) { const h = hatW * hat.y / 100, side = hatW / 2; t = Math.min(t, capY - h * Math.cos(tilt * Math.PI / 180) - Math.abs(Math.sin(tilt * Math.PI / 180)) * side + 1); l = Math.min(l, capX - side * .97 + Math.min(0, tilt) * .3); rr = Math.max(rr, capX + side * .97 + Math.max(0, tilt) * .3); }
    const pad = line / 2 + .6, floor = 90.5, s = Math.min(1, (floor - pad) / (floor - t - drop), (50 - pad) / (50 - l), (50 - pad) / (rr - 50)), lw = n2(line / s), thin = n2(Math.max(1.8, line * .92) / s);
    const grads = [shade(fin, c[0], c[1], 'g'), shade(fin, c[1], c[0], 'h')], col = { b: grads[0] ? 'url(#g)' : c[0], t: grads[1] ? 'url(#h)' : c[1] }, edge = line ? ` stroke="${c[2]}" stroke-width="${lw}" stroke-linejoin="round"` : '';
    const draw = o => o.c === 'd' ? `<path d="${o.d}" fill="none" stroke="${c[3]}" stroke-width="${thin}" stroke-linecap="round" stroke-linejoin="round"/>` : o.c === 'e' ? `<path d="${o.d}" fill="${c[3]}"/>` : `<path d="${o.d}" fill="${col[o.c]}" fill-rule="evenodd"${edge}/>`, all = l => l.map(draw).join('');
    let mid = all(body); if (mark.length) { const i = main.map(o => `<path d="${o.d}" clip-rule="evenodd"/>`).join(''); mid = all(body.filter(o => !(a.l[body.indexOf(o)].top))) + `<g clip-path="url(#c)">${all(mark)}</g>` + (line ? main.map(o => `<path d="${o.d}" fill="none"${edge}/>`).join('') : '') + all(body.filter(o => a.l[body.indexOf(o)].top)); grads.push(`<clipPath id="c">${i}</clipPath>`); }
    mid += all(over);
    if (a.cut) { const d = move({ d: a.cut }, X, Y).d, i = body.at(-1).d; grads.push(`<mask id="m" maskUnits="userSpaceOnUse" x="-50" y="-50" width="200" height="200"><rect x="-50" y="-50" width="200" height="200" fill="#fff"/><path d="${d}" fill="#000"/></mask><clipPath id="k"><path d="${i}"/></clipPath>`); mid = `<g mask="url(#m)">${mid}</g>` + (line ? `<path d="${d}" fill="none"${edge} clip-path="url(#k)"/>` : ''); }
    const thing = extra.s ? sticker(extra.s, Math.min(99 - extra.k / 2, 50 + (extra.x - 50) * wide), Y(extra.y), extra.k * (extra.behind ? wide : 1), 0) : '', side = p === 'N' ? .85 : 1, mth = of(p, 'mouth', r.mouth), ey = of(p, 'eyes', r.eyes), [mx, my] = a.mouth ? [X(a.mouth[0]), Y(a.mouth[1])] : [fx, fy + down * high * (p === 'P' ? .8 : .75)];
    const defs = grads.filter(Boolean).join(''), inner = (extra.behind ? thing : '') + mid + all(base) + all(collar) + (mth.s ? sticker(mth.s, mx, my, eye * side * (mth.s === 'clown' ? .5 : .82), 0) : '') + (ey.s ? sticker(ey.s, fx, fy - (mth.s && !a.mouth ? down * .28 : 0), eye * (p === 'N' ? 1.15 : 1), 0) : '') + (extra.behind ? '' : thing) + (hat.s ? sticker(hat.s, capX, capY, hatW, tilt, hat.y) : '');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"${size ? ` width="${size}" height="${size}"` : ''}>${defs ? `<defs>${defs}</defs>` : ''}${s < 1 || drop ? `<g transform="translate(${n2(50 - 50 * s)} ${n2(floor - (floor - drop) * s)}) scale(${+s.toFixed(4)})">${inner}</g>` : inner}</svg>`;
  }

  // ----- whole recipes to start from -----
  const BLUNDER = { w: ['#fbfaf8', '#fbfaf8', '#28272d', '#28272d'], b: ['#4f4a4c', '#4f4a4c', '#141215', '#141215'] };
  const base = { base: 'slab', line: 4.4, fin: 'flat', ...BLUNDER, K: { body: 'bold', top: 'bold' }, Q: { body: 'waves', top: 'big' }, R: { head: 'square', body: 'straight' }, B: { head: 'egg', cut: 'cross', top: 'ball' }, N: { face: 'square', ears: 'back', mane: 'arch', look: 'almond', strands: 'cheek', chest: 'a' }, P: { head: 'round', body: 'line' } };
  const PRESETS = [
    ['Blunderland', base],
    ['Classic', { ...base, base: 'steps', line: 3.4, K: { body: 'split', top: 'cross', mark: 'band' }, Q: { body: 'five', top: 'ball', mark: 'band' }, R: { head: 'bevel', body: 'curve' }, B: { head: 'egg', cut: 'line', top: 'ball' }, N: { face: 'lean', ears: 'point', mane: 'arch', look: 'dot', strands: 'one', chest: 'b' }, P: { head: 'round', body: 'cone' } }],
    ['Soft', { ...base, base: 'pill', line: 3.4, fin: 'soft', K: { body: 'square', top: 'soft' }, Q: { body: 'tulip', top: 'ball' }, R: { head: 'round', body: 'curve' }, B: { head: 'plump', cut: 'none', top: 'ball' }, N: { face: 'round', ears: 'round', mane: 'full', look: 'dot', strands: 'none', chest: 'c' }, P: { head: 'big', body: 'bell' } }],
    ['Club', { ...base, base: 'foot', line: 2.6, K: { body: 'club', top: 'cross', collar: 'ring' }, Q: { body: 'clubp', top: 'small', collar: 'ring' }, R: { head: 'narrow', body: 'curve', collar: 'ring' }, B: { head: 'slim', cut: 'line', top: 'small', collar: 'two' }, N: { face: 'lip', ears: 'small', mane: 'high', look: 'almond', strands: 'two', chest: 'c' }, P: { head: 'small', body: 'cone', collar: 'ring' } }],
    ['Sharp', { ...base, base: 'wedge', line: 3.4, w: ['#e9eef2', '#9fb4c4', '#1f2a33', '#1f2a33'], b: ['#33424e', '#7c2230', '#0d1318', '#c9d6df'], K: { body: 'straight', top: 'slim' }, Q: { body: 'tall', top: 'none' }, R: { head: 'spiky', body: 'step' }, B: { head: 'point', cut: 'cut', body: 'cone', top: 'none' }, N: { face: 'sharp', ears: 'point', mane: 'mohawk', look: 'angry', strands: 'none', chest: 'b' }, P: { head: 'gem', body: 'line' } }],
    ['Toy box', { ...base, base: 'wheels', fin: 'gloss', w: ['#ffd84a', '#ff7a59', '#5a2a1a', '#5a2a1a'], b: ['#3f7fe0', '#7a4fd0', '#14204a', '#ffffff'], K: { body: 'chubby', top: 'key', eyes: 'eyes', mouth: 'smile' }, Q: { body: 'three', top: 'huge', eyes: 'love' }, R: { head: 'chunky', body: 'barrel', eyes: 'eyes' }, B: { head: 'ball', cut: 'none', top: 'big', eyes: 'sleepy' }, N: { face: 'beak', ears: 'round', mane: 'wavy', look: 'wide', strands: 'none', chest: 'd' }, P: { head: 'big', body: 'belly', eyes: 'eyes', s: 110 } }],
    ['Spooky', { ...base, base: 'rock', line: 3.4, fin: 'fade', w: ['#eef3ec', '#a9bfae', '#26332b', '#26332b'], b: ['#3b2f4d', '#7a1f2b', '#120c1a', '#e6b8ff'], K: { body: 'thin', top: 'down', mark: 'rib', eyes: 'dead' }, Q: { body: 'seven', top: 'none', eyes: 'angry', mouth: 'fangs' }, R: { head: 'broken', body: 'waist', mark: 'crack' }, B: { head: 'hood', cut: 'down', top: 'none', extra: 'knife' }, N: { face: 'open', ears: 'devil', mane: 'cut', look: 'dead', strands: 'none', chest: 'e' }, P: { head: 'bean', body: 'leg', hat: 'none', eyes: 'cyclops' } }]
  ];
  const PALETTES = [   // [name, white: body, trim, outline, details, black: the same]
    ['Blunderland', BLUNDER.w, BLUNDER.b], ['Gold trim', ['#fbf7ec', '#f0c04a', '#4a3410', '#4a3410'], ['#2b2d38', '#c9932a', '#0f1016', '#f0c04a']], ['Wood', ['#f0d2a0', '#d9a869', '#4b2c12', '#4b2c12'], ['#7a4a26', '#54301a', '#26130a', '#f0d2a0']], ['Ice and fire', ['#e4f4ff', '#8ecdf2', '#1f4d70', '#1f4d70'], ['#c23a22', '#f5922a', '#3f0d08', '#ffd84a']], ['Candy', ['#fff1f7', '#ff9cc6', '#8e2a5a', '#8e2a5a'], ['#8a4fd0', '#5a2f9c', '#2a1254', '#ffd1e6']], ['Forest', ['#eef4dc', '#b9cf8a', '#33451f', '#33451f'], ['#2f5a3c', '#1d3b28', '#0c1c12', '#cfe6a0']],
    ['Ocean', ['#e9fbf7', '#7fd6cc', '#17535a', '#17535a'], ['#1f4f86', '#12305a', '#07152c', '#8ee6e0']], ['Neon', ['#e8ffff', '#35f0ff', '#1b1145', '#1b1145'], ['#2a1360', '#ff3fd0', '#0c0524', '#ff8be4']], ['Bone', ['#efe8d4', '#cfc2a0', '#4a3f2a', '#4a3f2a'], ['#4d443a', '#352e27', '#16120e', '#efe8d4']], ['Mono', ['#ffffff', '#ffffff', '#000000', '#000000'], ['#000000', '#000000', '#000000', '#ffffff']], ['Royal', ['#f7f3ff', '#c9a8f5', '#3a2168', '#3a2168'], ['#5a1030', '#c9932a', '#22040f', '#f0c04a']], ['Slime', ['#f3ffd9', '#b8f04a', '#35510a', '#35510a'], ['#3d2a55', '#8be04a', '#150c22', '#b8f04a']]
  ];
  const copy = m => JSON.parse(JSON.stringify(m));
  function clean(m) {   // from the account or an older version of the site: only what is known
    m = m && typeof m === 'object' ? m : {}; const colors = s => [0, 1, 2, 3].map(i => HEX.test(m[s]?.[i]) ? m[s][i].toLowerCase() : BLUNDER[s][i]), known = (l, v) => l.some(o => o[0] === v) ? v : l[0][0];
    const o = { base: known(BASES, m.base), line: Math.min(8, Math.max(0, Number.isFinite(m.line) ? m.line : 4.4)), fin: known(FINISH, m.fin), w: colors('w'), b: colors('b') };
    for (const p of PIECES) { const r = m[p] && typeof m[p] === 'object' ? m[p] : {}, q = o[p] = {}; for (const s of SLOTS[p]) q[s] = known(options(p, s), r[s]); for (const k in RANGE) q[k] = Math.round(Math.min(RANGE[k][1], Math.max(RANGE[k][0], Number.isFinite(r[k]) ? r[k] : k === 'ht' ? 0 : 100))); }
    return o;
  }

  // ----- the dice -----
  // One roll in five is cursed: that is the whole point of the button. Otherwise the parts that decide what a piece is stay sensible.
  const any = l => l[Math.floor(Math.random() * l.length)], roll = (a, b) => Math.round(a + Math.random() * (b - a));
  function dice(m, p, cursed) {   // one piece
    const q = {}, pick = s => any(options(p, s))[0], skip = (s, l) => { let v; do v = pick(s); while (l.includes(v)); return v; };
    for (const s of SLOTS[p]) q[s] = 'none';
    for (const s of SLOTS[p]) if (!DRESS.includes(s) && s !== 'collar' && s !== 'top') q[s] = pick(s);
    if (p === 'Q') q.top = pick('top'); if (p === 'K') q.top = any(['fancy', 'cross', 'slim', 'bold', 'soft', ...cursed ? ['down', 'key', 'flag'] : []]); if (p === 'B') q.top = any(['ball', 'small', 'big', 'drop', 'gem', 'none']);
    if (Math.random() < .35) q.collar = skip('collar', ['none', 'bow']); if (Math.random() < .3) q.mark = skip('mark', ['none', 'quest', 'crack', 'rib']);
    Object.assign(q, { h: roll(90, 108), w: roll(90, 110), s: roll(90, 112), hs: 100, ht: 0 });
    if (cursed) {
      if (Math.random() < .8) q.eyes = skip('eyes', ['none']); if (Math.random() < .55) q.mouth = skip('mouth', ['none']); if (Math.random() < .6) { q.hat = skip('hat', ['none']); q.hs = roll(80, 150); q.ht = roll(-35, 35); } if (Math.random() < .4) q.extra = skip('extra', ['none']); if (Math.random() < .4) q.mark = skip('mark', ['none']); if (['R', 'P'].includes(p) && Math.random() < .3) q.top = skip('top', ['none']);
      q.h = roll(...RANGE.h); q.w = roll(...RANGE.w); q.s = roll(...RANGE.s);
    } else if (Math.random() < .12) q.hat = skip('hat', ['none', 'arrow', 'fire', 'ghost', 'skull']);
    m[p] = q; return m;
  }
  function randomSet(cursed) {
    const m = { base: any(BASES.slice(0, cursed ? 99 : 8))[0], line: cursed ? roll(0, 7) : any([2.6, 3.4, 4.4]), fin: any(cursed ? FINISH : FINISH.slice(0, 4))[0] }, c = any(PALETTES), d = cursed ? any(PALETTES) : c; m.w = [...c[1]]; m.b = [...d[2]];
    for (const p of PIECES) dice(m, p, cursed);
    if (!cursed) { const collar = any(['none', 'none', m.K.collar, 'ring']), mark = any(['none', 'none', 'band', 'bands']); for (const p of PIECES) { m[p].collar = p === 'N' ? 'none' : collar; m[p].mark = p === 'N' ? 'none' : mark; } }   // a set that belongs together
    return m;
  }
  return { PIECES, SLOTS, DRESS, FINISH, PRESETS, PALETTES, BASES, RANGE, options, label, svg, clean, copy, dice, randomSet };
})();
