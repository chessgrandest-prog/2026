// puzzle rating history, synced with the account. Game ratings come from the server, and bot games never count.
(() => {
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  try {   // bring over the puzzle graph this browser already had (the old game graphs mixed in bot games, so they stay behind)
    const old = read('blunderland.ratings');
    if (!read('chessfile.elo') && old && Array.isArray(old.Puzzles)) localStorage.setItem('chessfile.elo', JSON.stringify({puzzles:old.Puzzles}));
  } catch (e) {}
  window.blPoint = (cat, value) => {
    if (cat !== 'Puzzles') return;
    const all = read('chessfile.elo') || {};
    all.puzzles = (all.puzzles || []).concat(value).slice(-200);
    lsSet('chessfile.elo', all);
  };
  // online checkers and 4-player report their results here (other online games are reported when the game is recorded)
  let counted = null, countedFour = '';
  window.blAlt = () => {
    const st = alt.st; if (!st.over || counted === st || !alt.net) return; counted = st;
    lsDel(NETSAVE);
    if (alt.kind === 'fourp'){ if (net && net.gid && countedFour !== net.gid){ countedFour = net.gid; reportFour(); } return; }
    const mine = alt.human === 'w' ? 'White' : 'Black';
    const score = /^draw/i.test(st.msg) ? .5 : (/you win/i.test(st.msg) || st.msg.startsWith(mine + ' wins')) ? 1 : 0;
    reportOnline(score === .5 ? '1/2-1/2' : (score === 1) === (alt.human === 'w') ? '1-0' : '0-1', alt.notes.length, '');
  };
})();
