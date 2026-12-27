// The computer plays the openings it is told to: a repertoire, or the lines of one opening. bot.book holds the choice.
// Out of the book it plays on as the computer that was picked, so this works with every kind except the copycat, who has their own openings.
(() => {
  'use strict';
  const KINDS = [['any', 'Anything'], ['rep', 'A repertoire I pick'], ['drill', 'One opening, both sides']];
  const SLOTS = { w: 'Its opening as White', e: 'Its answer to 1. e4', d: 'Its answer to 1. d4' };
  const book = () => bot.book = { kind: 'any', w: '', e: '', d: '', id: 'kia', ...(bot.book && typeof bot.book === 'object' ? bot.book : {}) };
  let map = null, made = '', src = null;

  function build() {   // position -> the moves to choose from. A move that more lines play is in the list more often.
    const b = book(), whole = b.kind === 'drill', ids = whole ? [b.id] : [b.w, b.e, b.d], key = b.kind + ids;
    if (map && made === key && src === OPN_DATA) return map;
    map = new Map(); made = key; src = OPN_DATA;   // OPN_DATA is a new list after you add a line of your own
    for (const x of OPN_DATA) {
      if (!ids.includes(x.r.id)) continue;
      let st = initial(), n = x.root;
      while ((n = n.n[0])) {
        const m = sanMove(st, trOpnClean(n.s), genLegal(st)), k = opKey(st);
        if (whole || st.turn === x.side) { if (!map.has(k)) map.set(k, []); map.get(k).push(uci(m)); }
        st = makeMove(st, m);
      }
    }
    return map;
  }
  async function move(st, legal) {
    if (!OPN_DATA) await trOpnLoad();
    const all = OPN_DATA && build().get(opKey(st)), u = all && all[Math.floor(Math.random() * all.length)];
    return u ? legal.find(m => uci(m) === u) : null;
  }

  // ----- the choices, drawn on the Play page and beside the board -----
  const groups = () => [...new Map((OPN_DATA || []).map(x => [x.r.id, x.r])).values()];
  function fields(side) {   // side: the color the player has, or r
    const b = book(), out = [{ key: 'kind', label: 'Computer\u2019s openings', options: KINDS, value: b.kind }];
    if (b.kind === 'any') return out;
    if (!OPN_DATA) { if (!OPN_FAIL) trOpnLoad().then(redraw); return out; }
    const list = f => groups().filter(f).map(o => [o.id, o.name]);
    if (b.kind === 'drill') return out.concat({ key: 'id', label: 'Opening', options: list(() => true), value: b.id });
    for (const s of side === 'w' ? ['e', 'd'] : side === 'b' ? ['w'] : ['w', 'e', 'd'])
      out.push({ key: s, label: SLOTS[s], options: [['', 'Anything']].concat(list(o => o.slot === s || o.slot === 't' && (o.side === 'w') === (s === 'w'))), value: b[s] });
    return out;
  }
  function set(change) { Object.assign(book(), change); saveBot(); redraw(); }
  const box = document.createElement('div'); box.id = 'botBook'; box.className = 'cpuOnly';
  function redraw() {
    const focus = box.contains(document.activeElement) && document.activeElement.dataset.key;
    box.replaceChildren(...fields(sideSel.value).map(f => {
      const l = document.createElement('label'), s = document.createElement('select'); l.append(f.label + ' ', s);
      for (const [v, t] of f.options) s.add(new Option(t, v)); s.value = f.value; s.dataset.key = f.key;
      s.onchange = () => set({ [f.key]: s.value }); return l;
    }));
    if (focus) box.querySelector('[data-key="' + focus + '"]')?.focus();
    window.blPlay?.draw();
  }
  $('adaptRow').after(box); sideSel.addEventListener('change', redraw);
  // The bots with a face have openings of their own. They only follow these when a game was started for that (an opening's own page).
  let forced = false;
  window.blBook = { on: () => book().kind !== 'any' && (forced || !window.blBots?.now()), force: v => { forced = !!v; }, move, fields, set };
  redraw();
})();
