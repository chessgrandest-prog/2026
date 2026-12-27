// The site owner's name is bold and glows wherever a player's name is shown.
// The server says which names those are (/api/owners). Without an owner account on the site this does nothing.
(() => {
  'use strict';
  // places that show player names. Text that players type themselves (chat messages, descriptions) is left alone
  const WHERE = '.strip .nm,.toast>span,.fName,#aHello,#prName,#prH2h,#specTxt,#chTitle,.who,.histRow,.rrLine,#runOppLbl,#cfmTitle,#cfmText,#goTitle,#goText,#status,#netInfo,#lbBody td,.toName,' +
    '#invT,#nvFr .fGrow>b,#eName,#ovT,#ovP';
  const NEVER = 'button,option,.ownerName,#ownDlg,#ownBar';
  let names = [], find = null;
  function paint(node) {   // node is a text node
    const text = node.data, box = node.parentElement;
    if (!box || !find.test(text) || box.closest(NEVER) || !box.closest(WHERE)) return;
    const all = document.createElement('span');   // one wrapper, so a flexible row still sees a single item
    text.split(find).forEach((part, i) => {
      if (!(i % 2)) { if (part) all.append(part); return; }
      const b = document.createElement('b'); b.className = 'ownerName'; b.textContent = part; all.append(b);
    });
    node.replaceWith(all);
  }
  function look(root) {
    if (root.nodeType === 3) return paint(root);
    if (root.nodeType !== 1 || !names.some(n => root.textContent.includes(n))) return;   // words of neighbouring elements run together here, so no word check yet
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
    while (walk.nextNode()) list.push(walk.currentNode);
    list.forEach(paint);
  }
  fetch('/api/owners').then(r => r.json()).then(r => {
    names = (Array.isArray(r.names) ? r.names : []).filter(n => /^\w{3,20}$/.test(n));
    if (!names.length) return;
    const st = document.createElement('style');
    st.textContent = `.ownerName{font-weight:800;color:inherit;text-shadow:0 0 5px #ffc83d,0 0 12px #ffb300;animation:ownerGlow 2.4s ease-in-out infinite alternate}
@keyframes ownerGlow{to{text-shadow:0 0 7px #ffdb70,0 0 20px #ffb300,0 0 30px #ff9d00}}
@media (prefers-reduced-motion:reduce){.ownerName{animation:none}}`;
    document.head.appendChild(st);
    find = new RegExp('\\b(' + names.join('|') + ')\\b');
    look(document.body);
    new MutationObserver(list => {
      for (const m of list) if (m.type === 'characterData') paint(m.target); else m.addedNodes.forEach(look);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }).catch(() => {});
})();
