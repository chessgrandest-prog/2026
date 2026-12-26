// Shows the current square name (and the 3-2-1 countdown) big in the middle of the board during Train drills.
// Called from trHudUpdate in the main script. It runs ten times a second, so it only touches the page when the text changes.
let trBigEl = null;
function trBigShow(){
  const r = mode === 'train' && TR.view === 'run' ? TR.run : null;
  const named = r && r.state === 'live' && (r.game === 'find' || r.game === 'color') && trSave.cfg.big !== 'off';
  const text = r && (r.state === 'count' || named) ? r.prompt : '';
  if (!trBigEl){
    if (!text) return;
    trBigEl = document.createElement('div'); trBigEl.id = 'trBig'; trBigEl.setAttribute('aria-hidden', 'true');   // the prompt above the board already says it
    trBigEl.appendChild(document.createElement('span'));
    document.querySelector('.boardWrap').appendChild(trBigEl);
  }
  trBigEl.hidden = !text;
  const s = trBigEl.firstChild;
  if (s.textContent === text) return;
  s.textContent = text;
  if (text && S.anim !== 'off'){ s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); }
}
