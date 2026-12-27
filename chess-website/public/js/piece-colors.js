// Custom piece colors: the color you pick is the color you get, in every piece set.
// Piece art is not pure black and white: Staunty's black pieces, for example, are mid gray. A plain tint therefore came out as a mix.
// So each set is measured once (how bright are its body, outline and small details?) and gets its own color map:
// the body becomes exactly the first color, the outline or details exactly the second, and shading stays a shade of the first.
const PieceColors = (() => {
  const N = 64, NS = 'http://www.w3.org/2000/svg', html = document.documentElement;
  const maps = {};          // 'set-w' -> {el, m: measured brightness}
  let col = null, host = null;
  const hx = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  // brightness (0 to 255) -> color, as a list of fixed points with straight lines between them
  function points(c, m, two){   // two: the color a gradient fades to
    const main = hx(col['piece' + c.toUpperCase() + (two ? 2 : '')]), second = hx(c === 'w' ? col.pieceWL : col.pieceBL);
    const p = [], out = m.line == null ? null : m.detail == null ? second : mix(main, [0, 0, 0], .55);
    if (out){
      const lo = m.line + (m.body - m.line) * .4;
      p.push([0, out], [m.line + 4, out], [Math.max(lo, m.line + 6), mix(main, [0, 0, 0], .16)]);
    }
    p.push([out ? m.body - 9 : 0, main], [m.body + 9, main]);
    if (m.detail != null) p.push([m.body + 9 + (m.detail - m.body) * .2, mix(main, [255, 255, 255], .06)], [m.detail - 7, second], [255, second]);
    else p.push([255, mix(main, [255, 255, 255], m.body < 235 ? .14 : 0)]);
    return p;
  }
  function paint(key){
    const o = maps[key], p = points(o.c, o.m, o.two), t = [[], [], []];
    for (let i = 0; i < N; i++){
      const L = i * 255 / (N - 1);
      let k = 1; while (k < p.length - 1 && p[k][0] < L) k++;
      const a = p[k - 1], b = p[k], f = b[0] > a[0] ? Math.min(1, Math.max(0, (L - a[0]) / (b[0] - a[0]))) : 1;
      mix(a[1], b[1], f).forEach((v, j) => t[j].push((v / 255).toFixed(4)));
    }
    [...o.el.lastChild.children].forEach((fn, j) => fn.setAttribute('tableValues', t[j].join(' ')));
  }
  function measure(set, c){   // resolves to {body, line, detail}; line and detail are null when the art has none
    const urlOf = k => /^url\("(.*)"\)$/.exec(pieceURL(set, c + k))[1], hist = new Float64Array(256);
    const one = src => new Promise((res, rej) => {
      const im = new Image(); if (/^https:/.test(src)) im.crossOrigin = 'anonymous';
      im.onload = () => {
        const s = 120, cv = document.createElement('canvas'); cv.width = cv.height = s;
        const x = cv.getContext('2d', {willReadFrequently:true}); x.drawImage(im, 0, 0, s, s);
        const d = x.getImageData(0, 0, s, s).data;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 250) hist[Math.round(.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2])]++;
        res();
      };
      im.onerror = rej; im.src = src;
    });
    return Promise.all(['K', 'Q', 'R', 'B', 'N', 'P'].map(k => one(urlOf(k)).catch(() => {}))).then(() => {
      const share = (a, b) => { let n = 0; for (let i = a; i <= b; i++) n += hist[i]; return n; };
      const at = (a, b, q) => { let n = share(a, b) * q; for (let i = a; i <= b; i++) if ((n -= hist[i]) <= 0) return i; return b; };
      const all = share(0, 255);
      if (!all) return null;
      // the body is the brightness that covers the most, looking on the light side for White and the dark side for Black
      const [a, b] = c === 'w' ? [140, 255] : [0, 165];
      let body = a, best = -1;
      const mid = at(a, b, .5);
      for (let i = a; i <= b; i++){ const n = share(Math.max(a, i - 7), Math.min(b, i + 7)) - Math.abs(i - mid) * all * .0004; if (n > best){ best = n; body = i; } }
      let top = body; for (let i = Math.max(a, body - 7); i <= Math.min(b, body + 7); i++) if (hist[i] > hist[top]) top = i;
      body = top;
      const r = {body, line:null, detail:null};
      if (body > 30 && share(0, body - 28) > all * .05) r.line = at(0, body - 28, .4);
      if (c === 'b' && share(185, 255) > all * .03) r.detail = at(185, 255, .5);
      return r;
    });
  }
  function filter(set, c, two){   // the CSS filter for one side of one set
    const key = set.replace(/[^\w-]/g, '') + '-' + c + (two ? 2 : '');
    if (!maps[key]){
      if (!host){ host = document.createElementNS(NS, 'svg'); host.setAttribute('width', 0); host.setAttribute('height', 0); host.setAttribute('aria-hidden', 'true'); host.style.position = 'absolute'; document.body.appendChild(host); }
      const el = document.createElementNS(NS, 'filter'); el.id = 'pcol-' + key; el.setAttribute('color-interpolation-filters', 'sRGB');
      const lum = '.2126 .7152 .0722 0 0 ';
      el.innerHTML = '<feColorMatrix type="matrix" values="' + lum + lum + lum + '0 0 0 1 0"/><feComponentTransfer><feFuncR type="table"/><feFuncG type="table"/><feFuncB type="table"/></feComponentTransfer>';
      host.appendChild(el);
      maps[key] = {el, c, two, m: c === 'w' ? {body:255, line:0, detail:null} : {body:0, line:null, detail:255}};
      paint(key);
      measure(set, c).then(m => { if (m){ maps[key].m = m; paint(key); } }).catch(() => {});
    }
    return 'url(#pcol-' + key + ')';
  }
  return {
    maps, filter,
    update(s){   // called by applySettings
      col = s; html.classList.toggle('pcol', !!s.pieceTint); html.classList.toggle('pgrad', !!(s.pieceTint && s.pieceGrad));
      if (s.pieceTint && s.pieceGrad){   // the second color lies over the first, behind a mask
        html.style.setProperty('--pfade', gradOf(s.pieceDir, '#0000 15%', '#000 85%'));
        for (const c of ['W', 'B']) html.style.setProperty('--piece' + c + 'G', gradOf(s.pieceDir, s['piece' + c] + ' 15%', s['piece' + c + 2] + ' 85%'));
      }
      for (const k of ['pieceW', 'pieceWL', 'pieceB', 'pieceBL']) html.style.setProperty('--' + k, s[k]);
      if (s.pieceTint) for (const k in maps) if (!maps[k].two || s.pieceGrad) paint(k);
    },
    mark(el, set, c){ if (col && col.pieceTint) el.style.setProperty('--pcol', filter(set, c)); if (col && col.pieceTint && col.pieceGrad) el.style.setProperty('--pcol2', filter(set, c, true)); }
  };
})();
