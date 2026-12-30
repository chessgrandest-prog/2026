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
//   ['f', color, x, y, mirror]           fill
//   ['s', name, x, y, size, mirror]      a sticker
// Everything is measured on a square of 1000 by 1000.
// With two: false only the white pieces are drawn. The black ones repeat the same steps in other colors on top of the black piece.
window.blDrawn = (() => {
  'use strict';
  const KEY = 'chessfile.drawn', ART = 'blunderland.drawnart', MOST = 12, ROOM = 8e5, SIZE = 512, SHOWN = 256;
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
    plaster: ['Plaster', [['M12 58L58 12Q66 6 74 12L88 26Q94 34 88 42L42 88Q34 94 26 88L12 74Q6 66 12 58z', '#eec39a', '#8a5c36', 4], [ring(42, 50, 3) + ring(50, 42, 3) + ring(50, 58, 3) + ring(58, 50, 3), '#8a5c36']]]
  };

  // ----- one step on a picture -----
  const sheet = () => { const c = document.createElement('canvas'); c.width = c.height = SIZE; return c.getContext('2d', { willReadFrequently: true }); };
  function line(x, pts) {
    x.beginPath(); x.moveTo(...pts[0]);
    if (pts.length < 3) x.lineTo(pts[pts.length - 1][0] + .1, pts[pts.length - 1][1]);   // a dot is a very short line
    else { let i = 1; for (; i < pts.length - 2; i++) x.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); x.quadraticCurveTo(...pts[i], ...pts[i + 1]); }
    x.stroke();
  }
  function region(x, px, py) {   // the area a fill covers, as a mask: 1 inside, 2 for the pixels right around it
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
  function sticker(x, name, px, py, size, flip) {
    const s = STICKERS[name]; if (!s) return;
    x.save(); x.translate(px, py); x.scale((flip ? -1 : 1) * size / 100, size / 100); x.translate(-50, -50); x.lineJoin = x.lineCap = 'round';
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
      const [, name, px, py, size, mirror] = op; sticker(x, name, px, py, size); if (mirror && Math.abs(px - 500) > 30) sticker(x, name, 1000 - px, py, size, true);
    } else if (kind === 'f') {
      const [, hex, px, py, mirror] = op, all = [region(look, px, py), mirror && region(look, 1000 - px, py)];
      for (const m of all) if (m) pour(x, m, col(hex));
    }
  }

  // ----- the normal piece underneath -----
  const bases = {};
  function under(set, key) {
    const url = /^url\("(.*)"\)$/.exec(pieceURL(set === 'glyph' ? 'cburnett' : set, key))[1];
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
    })().catch(e => { delete bases[url]; if (set !== 'cburnett') return under('cburnett', key); throw e; }));
  }
  const start = (x, im) => { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, SIZE, SIZE); if (im) x.drawImage(im, 0, 0, SIZE, SIZE); x.setTransform(SIZE / 1000, 0, 0, SIZE / 1000, 0, 0); };

  // The steps of one piece as they are drawn: how many of them come from the white piece, and are recolored
  function plan(set, key) {
    const own = set.p[key], white = set.p['w' + key[1]];
    if (key[0] === 'b' && !set.two) return { o: white?.o || [], blank: !!white?.blank, k: white?.o.length || 0 };
    return { o: own?.o || [], blank: !!own?.blank, k: key[0] === 'b' && own?.k || 0 };
  }
  async function painter(set, key) {   // a picture to go on drawing on: x, add(step), again(steps, k)
    const P = plan(set, key), im = P.blank ? null : await under(set.base, key), from = key[0] === 'b' && !P.blank ? await under(set.base, 'w' + key[1]) : null, x = sheet(), y = key[0] === 'b' ? sheet() : null;
    const me = { x, add(op, copied) { if (copied) { step(x, op, true, y); step(y, op); } else step(x, op); },
      again(o, k) { start(x, im); if (y) start(y, from); o.forEach((op, i) => { try { me.add(op, i < k); } catch (e) {} }); return me; } };
    return me.again(P.o, P.k);
  }

  // ----- the sets -----
  let sets = null, draft = null;   // draft: a new set, kept here until something is drawn in it
  const load = () => { const v = lsGet(KEY, []); return (Array.isArray(v) ? v : []).filter(s => s && OWN.test(s.id) && s.p && typeof s.p === 'object').map(s => ({ ...s, name: String(s.name || 'Nameless').slice(0, 24), base: typeof s.base === 'string' && !OWN.test(s.base) ? s.base : 'cburnett', p: Object.fromEntries(KEYS.filter(k => Array.isArray(s.p[k]?.o)).map(k => [k, s.p[k]])) })); };
  const all = () => sets || (sets = load()), get = id => OWN.test(id) ? all().find(s => s.id === id) || (draft?.id === id ? draft : null) : null;
  const drawn = (set, key) => plan(set, key).o.length > 0;
  const count = set => KEYS.filter(k => (set.two || k[0] === 'w') && drawn(set, k)).length;
  function put(list, quiet) {   // quiet: saved here now, sent to the account later (see sent)
    const text = JSON.stringify(list); if (text.length > ROOM) return false;
    try { localStorage.setItem(KEY, text); } catch (e) { return false; }
    sets = list; if (!quiet) window.__acctTouch?.(KEY); return true;
  }
  function save(set, quiet) {
    set.t = Date.now(); const list = all(), at = list.findIndex(s => s.id === set.id);
    if (at < 0 && list.length >= MOST) return false;
    const ok = put(at < 0 ? [...list, set] : list.map(s => s.id === set.id ? set : s), quiet); if (ok && draft?.id === set.id) draft = null; return ok;
  }
  function make() {
    const list = all(); let base = piecesNow(), name = 'My pieces'; const worn = get(base); if (worn) base = worn.base; if (base === 'glyph' || !PIECE_SETS[base]) base = 'cburnett';
    for (let i = 2; list.some(s => s.name === name); i++) name = 'My pieces ' + i;
    return draft = { id: 'own-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, t: 0, base, two: false, p: {} };
  }
  const remove = id => put(all().filter(s => s.id !== id)), restore = (set, at) => { const l = all().slice(); l.splice(at, 0, set); return put(l); };

  // ----- pictures for the boards -----
  const art = {}, asked = {};   // art: 'id:wK' -> {u: picture, s: which drawing it shows, see sig}
  const sig = (set, key) => [set.base, set.two, set.p['w' + key[1]]?.v || 0, key[0] === 'b' && set.two && set.p[key]?.v || 0].join();   // short, because every piece on every board asks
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
    if (!drawn(set, key)) return pieceURL(set.base, key);
    const a = art[id + ':' + key];
    if (a?.s !== sig(set, key)) draw(set, key);
    return a ? 'url("' + a.u + '")' : pieceURL(set.base, key);
  }
  function changed(set, key) {   // drawn on in the studio: the picture follows
    for (const k of key ? [key, 'b' + key[1]] : KEYS) show(set.id, k);
  }

  addEventListener('storage', e => { if (e.key === KEY) { sets = null; if (get(S.pieces)) changed(get(S.pieces)); } });   // drawn in another tab
  return { KEYS, MOST, STICKERS, SIZE, is: id => OWN.test(id), get, all, make, save, remove, restore, sent: () => window.__acctTouch?.(KEY), full: () => all().length >= MOST,
    drawn, count, plan, painter, step, sticker, pack, unpack, other, url, changed, under, get draft() { return draft; } };
})();
