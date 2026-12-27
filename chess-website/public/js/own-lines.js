// Your own opening lines. They are saved in trSave.lines and join the library's lines (OPN_DATA) as soon as those are loaded, so everything
// that works for the library works for them: drills, the test, "Play it against the computer". js/line-editor.js is the page that makes them.
//   A line: { id, o: a library opening's id or '', name: the opening's name, side: 'w' or 'b', title, pgn: moves with {notes} }
window.blOwn = (() => {
  'use strict';
  const MAX = 200, text = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
  const list = () => (Array.isArray(trSave.lines) ? trSave.lines : []).filter(l => l && typeof l.id === 'string' && typeof l.pgn === 'string' && (l.side === 'w' || l.side === 'b'));
  const bare = pgn => pgn.replace(/\{[^}]*\}|\d+\.+/g, t => t[0] === '{' ? t : ' ');   // without the move numbers, but not inside the notes
  function merge() {
    if (!OPN_DATA) return;
    const lib = OPN_DATA.filter(x => !x.own), groups = new Map(lib.map(x => [x.r.id, x.r])), taken = new Map(lib.map(x => [x.r.name.toLowerCase(), x.r])), mine = new Map();
    const group = l => {
      const home = groups.get(l.o); if (home && home.side === l.side) return home;
      const name = text(l.name, 60) || 'My openings', key = name.toLowerCase() + l.side;
      if (!mine.has(key)) {
        const shown = taken.has(name.toLowerCase()) ? name + (l.side === 'w' ? ' as White' : ' as Black') : name, r = { id: 'own-' + key.normalize('NFD').replace(/[^a-z0-9]+/g, '-'), name: shown, side: l.side, slot: 'own', level: 'Yours', about: 'Your own lines. If they lose, nobody else can be blamed.', lines: [], own: true };
        taken.set(shown.toLowerCase(), r); mine.set(key, r);
      }
      return mine.get(key);
    };
    OPN_DATA = lib.concat(list().map(l => { const r = group(l); return { key: 'own/' + l.id, own: l.id, r, title: text(l.title, 80) || 'My line', fen: '', side: l.side, root: Object.assign(trOpnParse(bare(l.pgn)), { c: '' }), eco: '', book: '' }; }));
  }
  function save(lines) {   // new ones, or changed ones with the id they had. Gives false when there is no room
    const all = list(), old = new Map(all.map((l, i) => [l.id, i]));
    if (all.length + lines.filter(l => !old.has(l.id)).length > MAX) return false;
    for (const l of lines) {
      l.id = l.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      if (!old.has(l.id)) all.push(l);
      else { if (all[old.get(l.id)].pgn !== l.pgn) delete trSave.opn['own/' + l.id]; all[old.get(l.id)] = l; }   // other moves: the old results say nothing about them
    }
    trSave.lines = all; trStore(); merge(); return true;
  }
  function remove(id) { trSave.lines = list().filter(l => l.id !== id); delete trSave.opn['own/' + id]; trStore(); merge(); }
  function edit(o) { history.pushState({ edit: o || {} }, '', '#add-line'); window.blGo('add-line', false); }   // { opening: id } for a new line there, { line: id } to change one
  return { MAX, list, merge, save, remove, edit };
})();
