/* FPS Chess: the crosshair a player draws. settings.js shows the editor, game.js only keeps the drawing (cfg.xp).
   A drawing is one string: the size (1 to 3, screen pixels per square), then N x N squares, row by row.
   '.' is empty, 0 follows the crosshair color, 1 to f are the colors in INKS. */
export const N = 21, INKS = ['', '#ffffff', '#5dff7a', '#4de8ff', '#ffe94d', '#ff7ae0', '#ff5a4a', '#000000', '#ff9a3d', '#a06bff', '#3d7bff', '#1f9d55', '#8a5a35', '#ffd2ad', '#9aa4b2', '#4a5364'];
const INKNAMES = ['Crosshair color', 'White', 'Green', 'Cyan', 'Yellow', 'Pink', 'Red', 'Black', 'Orange', 'Purple', 'Blue', 'Dark green', 'Brown', 'Peach', 'Gray', 'Dark gray'];
const stamp = (ink, ...rows) => {   // a small picture, put in the middle of the grid
  const a = Array(N * N).fill('.'), x0 = (N - rows[0].length) / 2, y0 = Math.floor((N - rows.length) / 2);
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') a[(y0 + y) * N + x0 + x] = ink; })); return a.join('');
};
const STAMPS = {
  Blank:'.'.repeat(N * N),
  Cross:stamp('0', '.....#.....', '.....#.....', '.....#.....', '...........', '...........', '###..#..###', '...........', '...........', '.....#.....', '.....#.....', '.....#.....'),
  Skull:stamp('0', '..#######..', '.#########.', '###########', '#...###...#', '#...###...#', '#...###...#', '#####.#####', '.###...###.', '..#######..', '..#.#.#.#..', '..#.#.#.#..'),
  Heart:stamp('6', '..##...##..', '.#..#.#..#.', '#....#....#', '#.........#', '#.........#', '#....#....#', '.#.......#.', '..#.....#..', '...#...#...', '....#.#....', '.....#.....'),
  Crown:stamp('4', '#....#....#', '#...#.#...#', '##..#.#..##', '#.##...##.#', '#.........#', '#....#....#', '#.........#', '#.........#', '###########')
};
export const DRAWN = '2' + STAMPS.Cross;   // what you start from
export const goodDrawing = s => typeof s === 'string' && s.length === N * N + 1 && /^[1-3][.0-9a-f]+$/.test(s);

export function drawnSvg(s, S, color, hit, outline){   // the insides of the SVG, S wide and high
  const k = +s[0], o = (S - N * k) / 2, d = {};
  for (let y = 0; y < N; y++) for (let x = 0; x < N;){ const c = s[1 + y * N + x]; let n = 1; if (c !== '.'){ while (x + n < N && s[1 + y * N + x + n] === c) n++; d[c] = (d[c] || '') + `M${o + x * k} ${o + y * k}h${n * k}v${k}h${-n * k}z`; } x += n; }
  return '<g shape-rendering="crispEdges">' + (outline ? `<path d="${Object.values(d).join('')}" fill="#000" stroke="#000" stroke-width="2"/>` : '') + Object.entries(d).map(([c, p]) => `<path d="${p}" fill="${hit ? '#ff4d3d' : INKS[parseInt(c, 16)] || color}"/>`).join('') + '</g>';
}

/* o: {get(), color(), set(drawing), live(drawing)}. live shows a line while it is being drawn, set keeps it */
export function drawingBox(el, o){
  const box = el('div', 'xhDraw'), cv = el('canvas'), g = cv.getContext('2d'), side = el('div'), Q = 14, undo = [], redo = [];
  let ink = '0', mirror = 'lr', work = null, last = o.get(), from = null, put = '.', cur = null;   // cur: the square the arrow keys are on
  cv.width = cv.height = N * Q; cv.tabIndex = 0; cv.setAttribute('role', 'application'); cv.setAttribute('aria-label', 'Drawing grid. Arrow keys move, space paints or erases.');
  const button = (label, fn) => { const b = el('button', '', label); b.type = 'button'; b.onclick = fn; return b; };
  const group = (label, ...kids) => { const r = el('div', 'xhTool'), b = el('div', 'seg'); b.setAttribute('role', 'group'); b.setAttribute('aria-label', label); b.append(...kids); r.append(el('b', '', label), b); return r; };

  const inks = [...INKS.map((h, i) => [i.toString(16), INKNAMES[i]]), ['.', 'Eraser']].map(([v, name]) => { const b = button('', () => { ink = v; paint(); }); b.className = 'ink' + (v === '.' ? ' rub' : ''); b.dataset.v = v; b.title = name; b.setAttribute('aria-label', name); return b; });
  const mir = [['', 'Off'], ['lr', 'Left and right'], ['all', 'All four sides']].map(([v, t]) => { const b = button(t, () => { mirror = v; paint(); }); b.dataset.v = v; return b; });
  const size = ['Small', 'Medium', 'Big'].map((t, i) => { const b = button(t, () => o.set(i + 1 + o.get().slice(1))); b.dataset.v = i + 1; return b; });
  const back = button('Undo', () => step(undo, redo)), forth = button('Redo', () => step(redo, undo));
  side.append(group('Pen', ...inks), group('Mirror', ...mir), group('Start with', ...Object.keys(STAMPS).map(k => button(k, () => o.set(o.get()[0] + STAMPS[k])))), group('Size', ...size), group('Oops', back, forth));
  const note = el('small'); note.setAttribute('role', 'status'); box.append(cv, side, note);

  function step(a, b){ if (!a.length) return; b.push(o.get()); last = a.pop(); o.set(last); }
  const at = e => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * N), Math.floor((e.clientY - r.top) / r.height * N)]; };
  function dab(x, y){ for (const [a, b] of mirror ? mirror === 'all' ? [[x, y], [N - 1 - x, y], [x, N - 1 - y], [N - 1 - x, N - 1 - y]] : [[x, y], [N - 1 - x, y]] : [[x, y]]) if (a >= 0 && b >= 0 && a < N && b < N) work[1 + b * N + a] = put; }
  function line(x, y){ const n = Math.max(Math.abs(x - from[0]), Math.abs(y - from[1]), 1); for (let i = 0; i <= n; i++) dab(Math.round(from[0] + (x - from[0]) * i / n), Math.round(from[1] + (y - from[1]) * i / n)); from = [x, y]; grid(); o.live(work.join('')); }
  function begin(x, y, rub){ const s = o.get(); work = [...s]; put = rub || s[1 + y * N + x] === ink ? '.' : ink; from = [x, y]; line(x, y); }   // painting over the same color erases it
  function end(){ if (!work) return; const s = work.join(''); work = null; s === o.get() ? paint() : o.set(s); }
  cv.onpointerdown = e => { if (work || e.button > 0 && e.button !== 2) return; const [x, y] = at(e); if (x < 0 || y < 0 || x >= N || y >= N) return; cv.setPointerCapture(e.pointerId); cur = null; begin(x, y, e.button === 2); };
  cv.onpointermove = e => { if (work) for (const p of e.getCoalescedEvents?.() || [e]) line(...at(p)); };
  cv.onpointerup = cv.onpointercancel = cv.onlostpointercapture = end; cv.oncontextmenu = e => e.preventDefault(); cv.onblur = () => { cur = null; grid(); };
  cv.onkeydown = e => {
    const d = {ArrowRight:[1, 0], ArrowLeft:[-1, 0], ArrowDown:[0, 1], ArrowUp:[0, -1]}[e.code]; if (!d && e.code !== 'Space') return; e.preventDefault(); e.stopPropagation(); cur = cur || [(N - 1) / 2, (N - 1) / 2];
    if (d){ cur = cur.map((v, i) => Math.min(N - 1, Math.max(0, v + d[i]))); grid(); } else if (!work){ begin(...cur); end(); }
  };
  addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || !box.offsetParent || work || /^(text|number)$/.test(e.target.type)) return; const k = e.key.toLowerCase(); if (k === 'z' || k === 'y'){ e.preventDefault(); k === 'y' || e.shiftKey ? step(redo, undo) : step(undo, redo); } });

  function grid(){
    const s = work || o.get(), mid = (N - 1) / 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){ const c = s[1 + y * N + x]; g.fillStyle = c === '.' ? (x === mid || y === mid ? '#31435c' : (x + y) % 2 ? '#1b2739' : '#202e43') : INKS[parseInt(c, 16)] || o.color(); g.fillRect(x * Q, y * Q, Q, Q); }
    g.strokeStyle = '#ffb347'; g.lineWidth = 1; g.strokeRect(mid * Q + .5, mid * Q + .5, Q - 1, Q - 1);   // the bullet goes here
    if (cur){ g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(cur[0] * Q + 1, cur[1] * Q + 1, Q - 2, Q - 2); }
  }
  function paint(){
    const s = o.get(); if (s !== last){ undo.push(last); if (undo.length > 60) undo.shift(); redo.length = 0; last = s; }   // also when a saved crosshair replaced the drawing, so it can be brought back
    for (const b of inks){ b.setAttribute('aria-pressed', b.dataset.v === ink); if (b.dataset.v !== '.') b.style.setProperty('--sw', INKS[parseInt(b.dataset.v, 16)] || o.color()); }
    for (const b of mir) b.setAttribute('aria-pressed', b.dataset.v === mirror); for (const b of size) b.setAttribute('aria-pressed', b.dataset.v === s[0]);
    back.disabled = !undo.length; forth.disabled = !redo.length;
    note.textContent = /[0-9a-f]/.test(s.slice(1)) ? 'Shots go to the square with the orange edge. Right click erases. The first pen follows the color below.' : 'Nothing here yet. Play like this and you have no crosshair at all. Brave.';
    grid();
  }
  return {box, paint};
}
