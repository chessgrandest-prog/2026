applySettings();
const startSave = lsGet(SAVE_GAME, null);
const startNet = lsGet(NETSAVE, null);
newGame();
booting = false;
setTimeout(() => SF.init(), 1200);
const joinMatch = location.hash.match(/join=([A-Za-z0-9]{4,8})/);
const battleMatch = location.hash.match(/battle=([A-Za-z0-9]{4,8})/);
const netFresh = !!startNet && Array.isArray(startNet.moves) && !!startNet.gid && !!startNet.code && Date.now() - startNet.t < 36000;
if (battleMatch){
  puzKind = 'battle'; kindSel.value = 'battle';
  modeSel.value = 'puz'; newGame();
  battleJoin(battleMatch[1]);
} else if (joinMatch && !(netFresh && startNet.code === joinMatch[1].toUpperCase())){
  modeSel.value = 'net'; newGame();
  joinGame(joinMatch[1]);
} else if (netFresh){   // straight back to the board: the clock is running, so no home page and no lobby in between
  history.replaceState(history.state, '', '#game');
  modeSel.value = 'net'; newGame();
  resumeNet(startNet);
} else if (startNet){
  lsDel(NETSAVE); setTimeout(() => checkLeftGame(startNet), 3500);
} else if (startSave && Array.isArray(startSave.moves) && startSave.moves.length && (startSave.mode === 'cpu' || startSave.mode === 'two')){
  if (S.homeStrip && !location.hash && S.startPage === 'home') window.blHeld = startSave; else offerResume(startSave);   // the home page shows it (js/home-strip.js)
}
