// ===== in-game chat (online games and Puzzle Battle) =====
const CHAT_QUICK = ['Good luck!', 'Have fun!', 'Nice move!', 'Good game!', 'Oops!', 'Thanks!', 'One moment please.', 'Rematch?'];
const chatEl = {box:$('chatBox'), log:$('chatLog'), quick:$('chatQuick'), row:$('chatRow'), input:$('chatIn'), send:$('chatSend'), note:$('chatNote')};
const Chat = {
  msgs:[], unread:0, lastSent:0, lastToast:0, rx:[],
  clean(t){ return String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200); },
  active(){
    if (S.chat === 'off') return false;
    return (mode === 'net' && netReady && !!net && !!net.conn) || (mode === 'puz' && puzKind === 'battle' && battle.ready);
  },
  route(o){
    if (mode === 'net'){ try { if (net && net.conn && net.conn.open) net.conn.send(o); } catch (e) {} }
    else battleSend(o);
  },
  send(text, q){
    if (!this.active()) return false;
    const now = Date.now();
    if (now - this.lastSent < 500) return false;
    let shown;
    if (q != null && CHAT_QUICK[q]){ this.route({t:'chat', q}); shown = CHAT_QUICK[q]; }
    else if (S.chat === 'full'){ shown = this.clean(text); if (!shown) return false; this.route({t:'chat', text:shown}); }
    else return false;
    this.lastSent = now; this.add('me', shown);
    return true;
  },
  receive(d){
    if (S.chat === 'off' || !d || typeof d !== 'object') return;
    const now = Date.now();
    this.rx = this.rx.filter(x => now - x < 5000);
    if (this.rx.length >= 10) return;   // somebody flooding the chat
    this.rx.push(now);
    let text = '';
    if (Number.isInteger(d.q) && CHAT_QUICK[d.q]) text = CHAT_QUICK[d.q];
    else if (S.chat === 'full' && typeof d.text === 'string') text = this.clean(d.text);
    if (!text) return;
    this.add('them', text);
    Snd.chat();
    if (!this.visible()){
      this.unread++; this.dot();
      if (now - this.lastToast > 2500){ this.lastToast = now; toast('Opponent: ' + text.slice(0, 60), {ms:3500}); }   // one at a time, so a flood cannot bury the board
    }
  },
  add(who, text){ this.msgs.push({who, text}); if (this.msgs.length > 100) this.msgs.shift(); this.render(); },
  clear(){ this.msgs = []; this.unread = 0; this.rx = []; this.render(); this.dot(); },
  dot(){ const d = $('drawerBtn'); if (d) d.classList.toggle('unread', this.unread > 0); },
  visible(){
    const b = chatEl.box;
    if (!b || b.hidden || !b.offsetParent) return false;
    const r = b.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight && !document.hidden;
  },
  render(){
    const log = chatEl.log;
    if (!log) return;
    log.textContent = '';
    for (const m of this.msgs){
      const row = document.createElement('div'); row.className = 'chatMsg ' + m.who;
      const w = document.createElement('span'); w.className = 'who'; w.textContent = m.who === 'me' ? (acctName() || 'You') : (cleanName(mode === 'net' ? net && net.oppName : battle.oppName) || 'Opponent');
      row.append(w, document.createTextNode(m.text)); log.appendChild(row);
    }
    log.scrollTop = log.scrollHeight;
  },
  sync(){
    const on = this.active();
    chatEl.box.hidden = !on;
    chatEl.row.hidden = S.chat !== 'full';
    chatEl.note.textContent = S.chat === 'quick' ? 'Quick messages only' : '';
  }
};
Snd.chat = function(){ this.tone(660, .08, {type:'triangle', v:.25}); this.tone(880, .1, {type:'triangle', v:.25, at:.08}); };
CHAT_QUICK.forEach((t, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = t;
  b.onclick = () => Chat.send(null, i);
  chatEl.quick.appendChild(b);
});
const sendTyped = () => { if (Chat.send(chatEl.input.value)) chatEl.input.value = ''; };
chatEl.send.onclick = sendTyped;
chatEl.input.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); sendTyped(); } });
if (window.IntersectionObserver) new IntersectionObserver(es => { if (es.some(e => e.isIntersecting) && !document.hidden){ Chat.unread = 0; Chat.dot(); } }).observe(chatEl.box);

