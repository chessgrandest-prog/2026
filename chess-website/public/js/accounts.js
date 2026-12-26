// Several accounts on one device, and changing your username or password. The sessions themselves are in cookies that no
// script can read, so this file only knows names and numbers. Swapping the saved progress happens in sync() in index.html.
(() => {
  'use strict';
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const button = (text, fn, cls) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const input = (type, label, auto, max) => Object.assign(el('input'), { type, placeholder:label, ariaLabel:label, autocomplete:auto, maxLength:max, spellcheck:false, autocapitalize:'none' });
  const A = () => window.__acct, api = (path, data) => A().api(path, data ? 'POST' : 'GET', data);
  const why = e => e.status ? e.message : 'Could not reach the server. Check your connection.';
  let list = [], full = false, moving = false;

  async function load() {
    try { const r = await api('/api/accounts'); list = r.accounts; full = r.full; } catch (e) { list = []; full = false; }
    return list;
  }
  const others = async () => (await load()).filter(a => !a.current);

  async function go(a) {
    if (moving) return; moving = true;
    try {
      const no = await A().leaving();
      if (no) { if (no.trim()) toast(no, { ms:6000 }); return; }
      await A().signedIn(await api('/api/accounts/switch', { id:a.id }));
    } catch (e) { toast(why(e), { ms:6000 }); draw(); }
    finally { moving = false; }
  }
  async function off(a) {
    if (!await confirmDialog({ title:'Remove ' + a.name + ' from this device?', text:'The account itself stays. You need its password or Google to get back in here.', ok:'Remove', cancel:'Cancel' })) return;
    try { await api('/api/accounts/remove', { id:a.id }); A().forget(a.id); } catch (e) { toast(why(e)); }
    draw();
  }
  const row = a => {
    const r = el('div', 'acRow'), b = button('', () => go(a), 'acGo'), x = button('\u00D7', () => off(a), 'acOff');
    b.append(A().avatar(a.name, 0), el('b', '', a.name), el('i', '', 'Switch')); b.setAttribute('aria-label', 'Switch to ' + a.name);
    x.title = 'Remove from this device'; x.setAttribute('aria-label', 'Remove ' + a.name + ' from this device');
    r.append(b, x); return r;
  };
  function addNew() {
    if (full) return toast('Six accounts on one device is plenty. Remove one first.');
    A().add(true);
  }

  // the arrow next to Profile: switch from any page. Only there when there is somebody to switch to
  function topMenu(rest) {
    const pr = document.querySelector('#blTop [data-page="profile"]'); if (!pr) return;
    let m = $('acTop');
    if (!m) {
      m = el('div', 'blM'); m.id = 'acTop';
      const head = button('\u25BE', () => {}); head.title = 'Switch account'; head.setAttribute('aria-label', 'Switch account');
      m.append(head, el('div', 'blD')); pr.after(m);
    }
    m.hidden = !rest.length;
    m.lastChild.replaceChildren(...rest.map(a => button(a.name, () => go(a))), button('Add another account', () => { pr.click(); setTimeout(addNew, 50); }));
  }

  let turn = 0;
  async function draw() {
    const my = ++turn, me = A().name(), adding = A().adding(), rest = await others();
    if (my !== turn) return;
    topMenu(rest);
    const back = $('acBack'), mine = $('acMine');
    back.hidden = !!me || !rest.length;
    back.replaceChildren(...(back.hidden ? [] : [el('p', '', 'Still signed in on this device:'), ...rest.map(row)]));
    if (!me || adding) return;
    mine.replaceChildren(...(rest.length ? [el('p', '', 'Other accounts on this device')] : []), ...rest.map(row), button('Add another account', addNew, 'acAdd small'));
    login(my);
  }

  // ----- username and password -----
  async function login(my) {
    const box = $('acLogin'); let r;
    try { r = await api('/api/account'); } catch (e) { box.replaceChildren(); return; }
    if (my !== turn) return;
    const line = (name, value, text, form) => { const d = el('div', 'acLine'), l = el('div'); l.append(el('span', '', name + ' '), el('b', '', value)); d.append(l, button(text, () => { login2(r); const f = form(r); [...box.querySelectorAll('.acLine')][name === 'Username' ? 0 : 1].replaceWith(f); f.querySelector('input:not([hidden])').focus(); }, 'small')); return d; };
    const login2 = r => { A().google(null); box.replaceChildren(el('h3', 'meTitle', 'Username and password'), line('Username', A().name(), 'Change', nameForm), line('Password', r.password ? 'Set' : 'None, you sign in with Google', r.password ? 'Change' : 'Set one', passForm)); };
    login2(r);
  }
  // a small form in the Account tab. send() does the work, and what it throws is shown
  function form(fields, note, go, send) {
    const f = el('form', 'aFields'), err = el('p', 'aErr'), r = el('div', 'aRow'), ok = go && button(go, null, 'primary');
    err.setAttribute('role', 'alert');
    if (ok) { ok.type = 'submit'; r.append(ok); } r.append(button('Cancel', draw));
    f.append(...fields, el('p', 'aSub', note), err, r);
    f.run = async x => {
      if (f.busy) return; f.busy = true; if (ok) ok.disabled = true; err.textContent = '';
      try { await send(x); } catch (e) { err.textContent = e.own || why(e); }
      f.busy = false; if (ok) ok.disabled = false;
    };
    f.onsubmit = e => { e.preventDefault(); if (ok) f.run(); };
    return f;
  }
  const stop = text => { throw Object.assign(new Error(text), { own:text }); };

  function nameForm(r) {
    const n = input('text', 'New username', 'off', 20), p = input('password', 'Your password', 'current-password', 200); n.value = A().name();
    return form(r.password ? [n, p] : [n], 'Friends, ratings and games come along. You sign in with the new name from now on, and nobody else can take the old one for 30 days.' + (r.formerly ? ' Friends see it on your profile that long, so no quiet rebranding after a blunder.' : ' It is not shown on your profile.'), 'Change username', async () => {
      const no = n.value.trim() && (!r.password || p.value) ? '' : 'Fill in ' + (r.password ? 'both.' : 'a name.'); if (no) stop(no);
      const wait = await A().leaving(); if (wait) stop(wait);   // an opponent's page knows you by the old name
      const old = A().name(), a = await api('/api/account/username', { username:n.value.trim(), password:p.value });
      try { for (const [k, end] of [['blunderland.ach.', ''], ['blunderland.stats.', '.people'], ['blunderland.stats.', '.bots']]) { const v = localStorage.getItem(k + old.toLowerCase() + end); if (v) localStorage.setItem(k + a.user.toLowerCase() + end, v); } } catch (e) {}   // or old achievements would be announced again, and the engine's work for the Stats tab lost
      A().renamed(a); toast('You are ' + a.user + ' now. Your blunders are still yours.', { ms:6000 });
    });
  }

  function passForm(r) {
    const user = input('text', 'Username', 'username', 20), p = input('password', 'Your password now', 'current-password', 200), n = input('password', 'New password', 'new-password', 200), again = input('password', 'New password again', 'new-password', 200);
    user.value = A().name(); user.hidden = true;   // tells password managers which account this is
    const send = async credential => {
      if (!n.value || r.password && !p.value) stop('Fill in every field.');
      if (n.value !== again.value) stop('The two new passwords are different.');
      await api('/api/account/password', { password:p.value, next:n.value, credential });
      toast(r.password ? 'Password changed. Every other device is signed out.' : 'Password set. You can sign in with it or with Google.', { ms:6000 }); draw();
    };
    if (r.password) return form([user, p, n, again], 'At least 8 characters. Every other device is signed out. Your recovery code keeps working.', 'Change password', send);
    const g = el('div'), f = form([user, n, again], 'At least 8 characters. To finish, show that it is you by signing in with Google once more.', null, send);
    f.insertBefore(g, f.lastChild);
    let tries = 0; (function ask() { if (!A().google(g, c => { f.run(c).then(() => { if (f.isConnected) ask(); }); }) && tries++ < 40 && (tries === 1 || f.isConnected)) setTimeout(ask, 300); })();
    return f;
  }

  $('setLogins').onclick = () => $('setAcct').click();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => draw()); else draw();
  window.blAccounts = { draw, others };
})();
