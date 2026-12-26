/* Service worker : l'app fonctionne hors ligne une fois ouverte une première fois.
   Page : réseau d'abord (pour recevoir les mises à jour), cache si hors ligne.
   Icônes / manifeste : cache d'abord. Requêtes vers d'autres sites (IGN) : non interceptées. */
const CACHE = 'zwift-t900c-v5';
// Fichiers de ecran/ et pc.html : changer le numéro de CACHE à chaque modification
const ASSETS = ['./', './index.html', './pc.html', './ecran/canal.js', './ecran/telephone.js', './ecran/pc.js', './ecran/pc.css', './ecran/qrcode.mjs', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // Vélo Maison partage la même adresse (bixy57.github.io) : on ne touche qu'à nos propres versions
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('zwift-t900c-v') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html')) {
    const page = /\/pc(\.html)?$/.test(url.pathname) ? './pc.html' : './index.html'; // l'écran PC a sa propre page
    e.respondWith(
      fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(page, copy)); }
        return res;
      }).catch(() => caches.match(page).then(r => r || caches.match('./')))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }))
  );
});
