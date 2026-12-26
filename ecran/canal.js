// Lien téléphone <-> PC : un canal de diffusion Supabase Realtime, le même serveur que l'écran télé de Vélo Maison.
// Rien n'est stocké : chaque message va aux appareils présents sur le canal, puis disparaît.
// La clé « publishable » est faite pour être publique.
const URL_WS = 'wss://wleqcbzuirkwmwzkvjak.supabase.co/realtime/v1/websocket?vsn=1.0.0&apikey=sb_publishable_bb5tkRd5owZEH7e7FjB_DA_v-6AALza';

export const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans I, O, 0, 1 : illisibles de loin
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

/** Canal qui se rouvre tout seul après une coupure. on = { nomDuMessage: fonction }. */
export class Canal {
  constructor(code, { on, onOpen, onStatus }) {
    this.topic = 'realtime:tapis-pc:' + code;
    this.on = on; this.onOpen = onOpen; this.onStatus = onStatus;
    this.status = 'connecting'; this.tries = 0; this.ref = 0; this.closed = false;
    this.wake = () => { if (document.visibilityState === 'visible' && this.status === 'lost') { this.tries = 0; this.open(); } };
    addEventListener('online', this.wake);
    document.addEventListener('visibilitychange', this.wake);
    this.beat = setInterval(() => this.heartbeat(), 20000);
    this.open();
  }

  set(s) { if (s !== this.status) { this.status = s; this.onStatus(s); } }

  open() {
    clearTimeout(this.retry); clearTimeout(this.joining);
    if (this.ws) { this.ws.onclose = this.ws.onmessage = null; this.ws.close(); }
    const ws = this.ws = new WebSocket(URL_WS);
    this.waiting = false;
    this.joining = setTimeout(() => this.lost(), 10000);
    ws.onopen = () => {
      this.joinRef = String(++this.ref);
      this.push(this.topic, 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { key: '' }, private: false } }, this.joinRef);
    };
    ws.onmessage = e => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.topic === 'phoenix') { this.waiting = false; return; }
      if (m.topic !== this.topic) return;
      if (m.event === 'phx_reply' && m.ref === this.joinRef) {
        if (m.payload.status !== 'ok') { this.lost(); return; }
        clearTimeout(this.joining);
        this.tries = 0;
        this.set('on');
        this.onOpen();
      } else if (m.event === 'phx_error' || m.event === 'phx_close') this.lost();
      else if (m.event === 'broadcast') {
        const f = this.on[m.payload.event];
        if (f) f(m.payload.payload || {});
      }
    };
    ws.onclose = () => this.lost();
  }

  lost() {
    if (this.closed) return;
    clearTimeout(this.joining); clearTimeout(this.retry);
    if (this.ws) { this.ws.onclose = this.ws.onmessage = null; this.ws.close(); this.ws = null; }
    this.set('lost');
    this.retry = setTimeout(() => this.open(), Math.min(15000, 1500 * 2 ** this.tries++));
  }

  // Un réseau perdu ne ferme pas toujours la connexion : sans réponse au battement précédent, on la refait
  heartbeat() {
    if (this.status !== 'on') return;
    if (this.waiting) { this.lost(); return; }
    this.waiting = true;
    this.push('phoenix', 'heartbeat', {});
  }

  push(topic, event, payload, joinRef) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ topic, event, payload, ref: joinRef || String(++this.ref), join_ref: topic === 'phoenix' ? null : this.joinRef }));
  }

  send(event, payload) { if (this.status === 'on') this.push(this.topic, 'broadcast', { type: 'broadcast', event, payload }); }

  close() {
    this.closed = true;
    clearInterval(this.beat); clearTimeout(this.retry); clearTimeout(this.joining);
    removeEventListener('online', this.wake);
    document.removeEventListener('visibilitychange', this.wake);
    if (this.ws) { this.ws.onclose = this.ws.onmessage = null; this.ws.close(); }
    this.status = 'off';
  }
}
