// ===== interface style: accent colours and segmented controls =====
const ACCENTS = {amber:['Amber', '#e3a83b'], sky:['Sky', '#5aa9e6'], mint:['Mint', '#4fc39b'], rose:['Rose', '#ef7a8c'], violet:['Violet', '#a78bfa']};
function applyAccent(){
  const root = document.documentElement, hex = S.accent === 'custom' && /^#[0-9a-f]{6}$/i.test(S.accentHex) ? S.accentHex : ACCENTS[S.accent] ? ACCENTS[S.accent][1] : themeNow().accent;
  root.dataset.ui = S.ui === 'classic' ? 'classic' : 'modern';
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, t = themeNow();
  root.style.setProperty('--amber', hex);
  root.style.setProperty('--on-acc', contrastOf([r, g, b], [20, 23, 28]) >= contrastOf([r, g, b], [255, 255, 255]) ? '#14171c' : '#ffffff');
  root.style.setProperty('--acc-text', 'rgb(' + readableOn(hex, t.scheme === 'light' ? t.colors.bg : t.colors.card, t.scheme === 'light') + ')');
}
function renderAccents(){
  const row = $('accents');
  if (!row) return;
  row.textContent = '';
  const all = {theme:["The theme's own", themeNow().accent], ...ACCENTS};
  for (const id in all){
    const b = document.createElement('button'); b.type = 'button';
    b.className = 'acc' + (S.accent === id ? ' on' : '');
    b.style.setProperty('--c', all[id][1]); b.title = all[id][0];
    b.setAttribute('aria-label', all[id][0] + ' accent'); b.setAttribute('aria-pressed', S.accent === id ? 'true' : 'false');
    b.onclick = () => { S.accent = id; S.accentHex = all[id][1]; applySettings(); };
    row.appendChild(b);
  }
}
const Seg = {list:[],
  sync(){
    for (const [sel, box] of this.list) for (const b of box.children){
      const on = b.dataset.v === sel.value;
      b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); b.disabled = sel.disabled;
    }
  }
};
function segify(sel, label){   // a short list of options shown as a row of buttons; the dropdown stays as the source of truth
  if (!sel || sel.dataset.seg) return;
  sel.dataset.seg = '1'; sel.classList.add('segd'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
  const box = document.createElement('div'); box.className = 'seg'; box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', label || '');
  for (const o of Array.from(sel.options)){
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio');
    b.dataset.v = o.value; b.textContent = o.textContent;
    b.onclick = () => { if (sel.disabled || sel.value === o.value) return; sel.value = o.value; sel.dispatchEvent(new Event('change', {bubbles:true})); Seg.sync(); };
    box.appendChild(b);
  }
  sel.insertAdjacentElement('afterend', box);
  Seg.list.push([sel, box]);
}
segify(sideSel, 'You play'); segify($('runMate'), 'Mate in'); segify($('runMins'), 'Time'); segify($('runStrikes'), 'Mistakes'); segify($('edTurn'), 'Side to move');
Seg.sync();

