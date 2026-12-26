// Recovery codes: shown once after signing up, made again from the Account tab, and used from "Forgot your password?".
(() => {
  'use strict';
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const button = (text, fn, cls) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const input = (type, label, auto, max) => Object.assign(el('input'), { type, placeholder:label, ariaLabel:label, autocomplete:auto, maxLength:max, spellcheck:false, autocapitalize:'none' });
  const api = (path, data) => window.__acct.api(path, data ? 'POST' : 'GET', data);
  const dlg = el('div', 'modal'), pane = el('div', 'box'); dlg.id = 'rcDlg'; dlg.hidden = true;
  pane.setAttribute('role', 'dialog'); pane.setAttribute('aria-labelledby', 'rcTitle'); dlg.append(pane); document.body.append(dlg);
  const title = text => { const h = el('h2', '', text); h.id = 'rcTitle'; return h; };
  let leave = null;   // what Escape does. While a code is on the screen it does nothing, so the code cannot be lost by accident
  const close = () => { dlg.hidden = true; leave = null; };
  addEventListener('keydown', e => { if (e.key === 'Escape' && !dlg.hidden) { e.stopImmediatePropagation(); leave?.(); } }, true);

  // show a code, and resolve once the player says it is saved
  function show(name, code) {
    return new Promise(done => {
      const text = 'Blunderland recovery code\nUsername: ' + name + '\nCode: ' + code + '\nUse it under "Forgot your password?" on the sign-in screen. It works once, and then you get a new one.\n';
      const out = el('output', 'rcCode', code), tick = Object.assign(el('input'), { type:'checkbox' }), lab = el('label', 'rcTick'), ok = button('Done', () => { close(); done(); }, 'primary');
      ok.disabled = true; tick.onchange = () => { ok.disabled = !tick.checked; };
      lab.append(tick, ' I have saved it somewhere safe');
      const save = button('Save as a file', () => { const a = el('a'), u = URL.createObjectURL(new Blob([text], { type:'text/plain' })); a.href = u; a.download = 'blunderland-recovery-code.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); });
      const row = el('div', 'aRow'), end = el('div', 'aRow'); row.append(button('Copy', () => copyText(code, 'Code copied.')), save); end.append(ok);
      pane.replaceChildren(title('Your recovery code'), el('p', 'aSub', 'If you forget your password, this code is the only way back in. Not even the site can read it, so this is the one time you will see it.'), out, row, lab, end);
      leave = null; dlg.hidden = false; tick.focus();
    });
  }

  // forgot the password
  function forgot() {
    const u = input('text', 'Username', 'username', 20), c = input('text', 'Recovery code', 'off', 40), p = input('password', 'New password', 'new-password', 200), err = el('p', 'aErr'), f = el('form', 'aFields'), row = el('div', 'aRow');
    const go = button('Set new password', null, 'primary'); go.type = 'submit'; go.onclick = null;
    u.value = $('aUser').value; err.setAttribute('role', 'alert'); row.append(go, button('Back', close)); f.append(u, c, p, err, row);
    f.onsubmit = async e => {
      e.preventDefault(); if (go.disabled) return;
      if (!u.value.trim() || !c.value.trim() || !p.value) { err.textContent = 'Fill in all three.'; return; }
      const no = await window.__acct.leaving(); if (no) { err.textContent = no; return; }
      go.disabled = true; err.textContent = '';
      try { const r = await api('/api/recover', { username:u.value.trim(), code:c.value, password:p.value }); close(); await window.__acct.signedIn(r); }
      catch (x) { err.textContent = x.status ? x.message : 'Could not reach the server. Check your connection.'; go.disabled = false; }
    };
    pane.replaceChildren(title('Forgot your password?'), el('p', 'aSub', 'Type the recovery code you saved. You get a new password, a new code, and every other device is signed out. If the account is linked to Google, you can also just sign in with that.'), f);
    leave = close; dlg.hidden = false; (u.value ? c : u).focus();
  }
  $('rcForgot').onclick = forgot;

  // on the Account tab
  const box = $('rcBox');
  async function draw() {
    let r; try { r = await api('/api/recovery'); } catch (e) { box.hidden = true; return; }
    box.hidden = !r.ready || !r.password; if (box.hidden) return;
    const start = button(r.has ? 'Make a new code' : 'Get a recovery code', () => {
      const p = input('password', 'Your password', 'current-password', 200), err = el('p', 'aErr'), f = el('form', 'aFields'), row = el('div', 'aRow'), go = button(r.has ? 'Make a new code' : 'Show my code', null, 'primary');
      go.type = 'submit'; go.onclick = null; err.setAttribute('role', 'alert'); row.append(go, button('Cancel', draw)); f.append(p, err, row);
      f.onsubmit = async e => {
        e.preventDefault(); if (go.disabled) return; go.disabled = true; err.textContent = '';
        try { const x = await api('/api/recovery', { password:p.value }); await show(window.__acct.name(), x.recovery); draw(); }
        catch (x) { err.textContent = x.status ? x.message : 'Could not reach the server. Check your connection.'; go.disabled = false; }
      };
      start.replaceWith(f); p.focus();
    });
    box.replaceChildren(el('h3', 'meTitle', 'Recovery code'), el('p', 'aSub', r.has ? 'You have one. A new code makes the old one useless.' : 'You do not have one yet. Forget your password without it, and this account is gone for good, like your queen usually is.'), start);
  }

  // accounts from before recovery codes: say so once on each device
  const KEY = 'blunderland.rc.told';
  setTimeout(async function tell() {
    try {
      if (inProgress() || [...document.querySelectorAll('.modal')].some(m => !m.hidden)) return setTimeout(tell, 15000);   // never over a game or another window
      const n = window.__acct.name(); if (!n || localStorage.getItem(KEY) === n) return;
      const r = await api('/api/recovery'); if (!r.ready) return;
      localStorage.setItem(KEY, n);
      if (r.password && !r.has) toast('New: get a recovery code, in case you forget your password.', { ms:12000, actions:[{ label:'Get it', primary:true, fn:() => { const p = document.querySelector('#blTop [data-page="profile"]'); p && p.offsetParent ? p.click() : $('acctBtn').click(); setTimeout(() => box.scrollIntoView({ block:'center' }), 700); } }, { label:'Later' }] });
    } catch (e) {}
  }, 5000);

  window.blRecovery = { show, box:draw };
})();
