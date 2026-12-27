// Pont entre la page et l'appli Android (Page.java) : le WebView n'a ni Bluetooth, ni voix, ni téléchargement.
// Reprend la petite partie de Web Bluetooth dont index.html se sert, pour ne rien changer au reste.
(() => {
  const N = window.T900Natif;
  const calls = new Map();
  let last = 0;
  const call = (f, ...a) => new Promise((ok, ko) => { const n = ++last; calls.set(n, { ok, ko }); N[f](n, ...a); });
  const NAMES = { heart_rate: 0x180D, heart_rate_measurement: 0x2A37 };
  const uuid = u => { u = NAMES[u] || u; return typeof u === 'number' ? `0000${u.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb` : u.toLowerCase(); };
  const b64 = d => btoa(String.fromCharCode(...(ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d))));
  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  const devices = new Map();
  class Characteristic extends EventTarget {
    constructor(dev, id, p) { super(); this.dev = dev; this.uuid = id; this.properties = { write: !!(p & 8), writeWithoutResponse: !!(p & 4), notify: !!(p & 16), indicate: !!(p & 32) }; }
    send(d, answer) { return call('write', this.dev.id, this.uuid, b64(d), answer); }
    writeValue(d) { return this.send(d, this.properties.write); }
    writeValueWithResponse(d) { return this.send(d, true); }
    writeValueWithoutResponse(d) { return this.send(d, false); }
    async startNotifications() { await call('listen', this.dev.id, this.uuid); return this; }
  }
  class Service {
    constructor(dev, id, chars) { this.uuid = id; this.chars = {}; for (const c in chars) this.chars[c] = new Characteristic(dev, c, chars[c]); }
    async getCharacteristic(u) { const c = this.chars[uuid(u)]; if (!c) throw new Error('caractéristique absente'); return c; }
  }
  class Device extends EventTarget {
    constructor(id, name) {
      super();
      this.id = id; this.name = name; this.services = {};
      this.gatt = {
        connected: false,
        connect: async () => {
          const s = JSON.parse(await call('connect', id));
          this.services = {}; // nouvelle liaison, nouveaux objets : les anciens abonnés ne reçoivent plus rien
          for (const u in s) this.services[u] = new Service(this, u, s[u]);
          this.gatt.connected = true;
          return {
            getPrimaryService: async u => { const x = this.services[uuid(u)]; if (!x) throw new Error('service absent'); return x; },
            getPrimaryServices: async () => Object.values(this.services)
          };
        },
        disconnect: () => N.disconnect(id)
      };
    }
  }
  const device = ({ id, name }) => { if (!devices.has(id)) devices.set(id, new Device(id, name)); return devices.get(id); };

  const linked = N.linked();
  window.T900App = {
    // Tapis resté relié alors que la page a été rechargée
    linked: linked ? device(JSON.parse(linked)) : null,
    hold: (on, line) => N.hold(on, line),
    async save(name, blob) { N.save(name, blob.type || '', b64Large(new Uint8Array(await blob.arrayBuffer()))); },
    reply(n, error, value) { const c = calls.get(n); if (!c) return; calls.delete(n); if (error === null) c.ok(value); else c.ko(new Error(error)); },
    data(id, c, v) {
      const dev = devices.get(id);
      if (dev) for (const s of Object.values(dev.services)) if (s.chars[c]) { s.chars[c].value = new DataView(bytes(v).buffer); s.chars[c].dispatchEvent(new Event('characteristicvaluechanged')); }
    },
    lost(id) { const dev = devices.get(id); if (!dev) return; dev.gatt.connected = false; dev.dispatchEvent(new Event('gattserverdisconnected')); }
  };
  function b64Large(a) { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); }

  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: {
    async requestDevice(o) {
      const filters = o.filters && o.filters.map(f => f.services ? { services: f.services.map(uuid) } : f);
      try { return device(JSON.parse(await call('choose', JSON.stringify({ filters })))); }
      catch (e) { if (/cancel/i.test(e.message)) e.name = 'NotFoundError'; throw e; }
    }
  } });

  // Voix du coach
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  let flush = false;
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
    getVoices: () => [], addEventListener() {}, cancel() { flush = true; N.hush(); }, speak(u) { N.say(u.text, flush); flush = false; }
  } });

  // Écran allumé tant que l'appli est visible
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: {
    async request() { N.keepScreen(true); const l = new EventTarget(); l.release = async () => { N.keepScreen(false); l.dispatchEvent(new Event('release')); }; return l; }
  } });
})();
