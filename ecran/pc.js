// Écran PC : affiche un code, attend le téléphone, puis dessine la course reçue.
// Cette page n'envoie que « je suis là » : elle ne peut pas commander le tapis.
import { Canal, ALPHABET, cleanCode } from './canal.js';
import qrcode from './qrcode.mjs';

const $ = id => document.getElementById(id);
const fr = (v, d) => v.toFixed(d).replace('.', ',');
const clock = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(Math.floor(s % 60)).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const pace = kmh => { if (kmh < 0.5) return '--:--'; const s = Math.round(3600 / kmh); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/* ---------- Code et QR ---------- */
const SCREEN_KEY = 'zwift_t900c_pc_screen';
let code = cleanCode(localStorage.getItem(SCREEN_KEY));
if (code.length !== 5) {
  code = Array.from(crypto.getRandomValues(new Uint8Array(5)), n => ALPHABET[n % 32]).join('');
  localStorage.setItem(SCREEN_KEY, code);
}
$('code').textContent = code;
(() => {
  const q = qrcode(0, 'M');
  q.addData(new URL('./?pc=' + code, location.href).href);
  q.make();
  const n = q.getModuleCount(), m = 2, s = 10, c = $('qr'), x = c.getContext('2d');
  c.width = c.height = (n + 2 * m) * s;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#0b1120';
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect((j + m) * s, (i + m) * s, s, s);
})();

/* ---------- Décor 3D ---------- */
let decor = null, opening = null, paths = null, setup = null, tick = null, tickAt = 0;

function openDecor(v) {
  return opening = opening || (async () => {
    const m = await import('../decor3d/dist/decor.js?v=' + v);
    decor = new m.Decor($('monde'), { onStatus: t => { $('etat').textContent = t; credit(); }, onProfile: () => {} });
    decor.setQuality(quality);
  })().catch(e => { opening = null; throw e; });
}
function credit() { $('credit').hidden = !(decor && decor.real); }

async function showRoute(s) {
  try {
    $('etat').textContent = 'Chargement du décor 3D…';
    await openDecor(s.v);
    if (s.id && !s.path) paths = paths || await fetch('./decor3d/dist/parcours.json?v=' + s.v).then(r => r.ok ? r.json() : null).catch(() => null);
    if (setup !== s) return; // un autre parcours est arrivé entre-temps
    decor.setTime(s.time || 'auto');
    decor.setView(localStorage.getItem('zwift_t900c_pc_view') || s.view || 'chase');
    decor.show(true);
    await decor.load({ key: routeKey(s), name: s.name, totalM: s.totalM, path: s.path || (s.id && paths && paths[s.id]) || null, profile: s.lift ? s.segs : null });
    if (setup === s) { move(); credit(); }
  } catch (e) {
    if (setup === s) $('etat').textContent = `Décor 3D indisponible sur ce PC (${e.message}). Les chiffres restent affichés.`;
  }
}
const routeKey = s => [s.id || s.name, Math.round(s.totalM), s.lift, s.segs.length, Math.round(s.segs.reduce((a, x) => a + x[1], 0))].join('|');
function move() { if (decor && tick) decor.update(tick.d, Date.now() - tickAt > 4000 ? 0 : tick.v / 3.6, tick.ghost); }

/* ---------- Chiffres ---------- */
function drawProfile() {
  const c = $('profil'), w = c.clientWidth, h = c.clientHeight;
  if (!setup || !w) return;
  const k = devicePixelRatio || 1, x = c.getContext('2d'), S = setup.segs, len = setup.totalM;
  c.width = w * k; c.height = h * k; x.scale(k, k);
  let lo = Infinity, hi = -Infinity;
  for (const [, e] of S) { lo = Math.min(lo, e); hi = Math.max(hi, e); }
  if (hi - lo < 20) hi = lo + 20; // un parcours plat doit rester plat
  const X = d => Math.min(1, d / len) * w, Y = e => h - 4 - (e - lo) / (hi - lo) * (h - 18);
  const area = new Path2D();
  area.moveTo(0, h); for (const [d, e] of S) area.lineTo(X(d), Y(e));
  area.lineTo(w, Y(S[S.length - 1][1])); area.lineTo(w, h); area.closePath();
  x.fillStyle = '#475569'; x.fill(area);
  const at = d => { let i = 1; while (i < S.length - 1 && S[i][0] < d) i++; const a = S[i - 1], b = S[i] || a, t = b[0] > a[0] ? Math.max(0, Math.min(1, (d - a[0]) / (b[0] - a[0]))) : 0; return a[1] + (b[1] - a[1]) * t; };
  const d = tick ? tick.d : 0;
  x.save(); x.beginPath(); x.rect(0, 0, X(d), h); x.clip(); x.fillStyle = '#f97316'; x.fill(area); x.restore();
  const dot = (m, color, r) => { x.beginPath(); x.arc(Math.max(r + 1, Math.min(w - r - 1, X(m))), Math.max(r + 1, Y(at(m))), r, 0, 7); x.fillStyle = color; x.fill(); x.lineWidth = 2; x.strokeStyle = '#0b1120'; x.stroke(); };
  if (tick && tick.ghost) dot(tick.ghost.d, '#7dd3fc', 6);
  dot(d, '#fff', 8);
}

const ran = k => k.run_m ?? k.d;
function paint() {
  const k = tick;
  $('allure').textContent = pace(k.v); $('vitesse').textContent = fr(k.v, 1);
  // Position choisie à la main sur le téléphone : la distance courue n'est plus celle du parcours, on montre les deux
  $('dist').textContent = fr(ran(k) / 1000, 2);
  $('reste').textContent = k.moved ? `km courus, au km ${fr(k.d / 1000, 1)} sur ${fr(setup.totalM / 1000, 1)}` : `sur ${fr(setup.totalM / 1000, 1)} km`;
  $('temps').textContent = clock(k.t); $('pente').textContent = fr(k.g, 1) + ' %'; $('montee').textContent = k.climb;
  $('fc').textContent = k.hr || '--'; $('zone').textContent = k.zone ? k.zone.label : 'bpm';
  $('coeur').style.color = k.zone ? k.zone.color : '';
  $('seance').hidden = !k.step;
  if (k.step) {
    $('etape').textContent = k.step.label; $('cible').textContent = k.step.target; $('decompte').textContent = k.step.remain;
    $('avance').style.width = k.step.frac * 100 + '%';
  }
  $('fantome').hidden = !k.gap;
  if (k.gap) {
    const g = k.gap, a = Math.abs(g.s), t = a >= 60 ? `${Math.floor(a / 60)} min ${String(a % 60).padStart(2, '0')}` : `${a} s`;
    $('fantome').className = 'plaque ' + (g.s === null || g.s >= 0 ? 'devant' : 'derriere');
    $('ecart').textContent = g.s === null ? 'Record dépassé' : `${t} ${g.s >= 0 ? 'd’avance' : 'de retard'}`;
    $('ecartM').textContent = `${Math.abs(g.m)} m sur votre record`;
  }
  drawProfile();
}

function note() {
  if (!setup) return;
  const silent = Date.now() - (tickAt || setupAt) > 6000;
  let t = '';
  if (tick && tick.done) t = `🎉 Parcours terminé en ${clock(tick.t)}`;
  else if (silent) t = net.status === 'on' ? 'Téléphone injoignable. L’affichage reprendra tout seul ; le tapis n’est pas touché.' : 'Réseau perdu sur le PC, je réessaie… Le tapis n’est pas touché.';
  else if (tick && tick.hidden) t = 'Rouvrez l’appli sur le téléphone : la course y est suspendue.';
  else if (tick && !tick.run) t = ran(tick) >= 1 ? 'En pause' : 'Prêt. Lancez la course sur le téléphone.';
  $('note').textContent = t;
}

function showWait(on) { $('attente').hidden = !on; $('course').hidden = on; }

/* ---------- Messages du téléphone ---------- */
let owner = null, ownerRuns = false, ownerAt = 0, setupAt = 0;

// Deux appareils peuvent connaître le même code : on suit celui qui vient d'être relié, sinon celui qui court
function accepts(m) {
  const ok = m.from === owner || !owner || m.claim || Date.now() - ownerAt > 10000 || (!ownerRuns && m.run);
  if (!ok) return false;
  if (m.from !== owner) { owner = m.from; ownerRuns = false; setup = null; tick = null; tickAt = 0; }
  ownerAt = Date.now();
  return true;
}

function onSetup(s) {
  if (!accepts(s)) return;
  const same = setup && routeKey(setup) === routeKey(s) && setup.time === s.time;
  net.send('pc', {});
  if (same) return;
  setup = s; setupAt = Date.now(); tick = null; tickAt = 0;
  $('parcours').textContent = s.name;
  showWait(false);
  drawProfile(); note();
  showRoute(s);
}
function onTick(k) {
  if (!accepts(k)) return;
  if (!setup) { net.send('pc', { hello: true }); return; }
  tick = k; tickAt = Date.now(); ownerRuns = k.run;
  paint(); move(); note();
}
function leave() { setup = null; tick = null; tickAt = 0; owner = null; ownerRuns = false; if (decor) decor.show(false); showWait(true); }

const net = new Canal(code, {
  on: { setup: onSetup, tick: onTick, ping: () => net.send('pc', { hello: true }), bye: m => { if (m.from === owner) leave(); } },
  onOpen: () => net.send('pc', { hello: true }),
  onStatus: s => { $('reseau').textContent = s === 'on' ? 'Prêt, en attente du téléphone' : s === 'lost' ? 'Pas de réseau, je réessaie…' : 'Connexion…'; note(); }
});
setInterval(() => net.send('pc', {}), 8000);
setInterval(() => {
  if (!setup) return;
  if (Date.now() - tickAt > 4000) move(); // plus de nouvelles : le coureur s'arrête à l'écran
  note();
  if (Date.now() - ownerAt > 20 * 60000) leave();
}, 1000);

/* ---------- Commandes de l'écran : clavier et souris, rien pour le tapis ---------- */
function nextView() { if (decor) localStorage.setItem('zwift_t900c_pc_view', decor.nextView()); }
const QUALITY = { auto: 'auto', high: 'maximale', light: 'légère' };
let quality = localStorage.getItem('zwift_t900c_pc_quality');
if (!QUALITY[quality]) quality = 'auto';
const showQuality = () => { $('qualite').textContent = '✨ Qualité ' + QUALITY[quality]; };
function nextQuality() {
  const all = Object.keys(QUALITY);
  quality = all[(all.indexOf(quality) + 1) % all.length];
  localStorage.setItem('zwift_t900c_pc_quality', quality);
  showQuality();
  if (decor && decor.setQuality(quality) && setup) showRoute(setup); // les quartiers légers et détaillés ne sont pas les mêmes
}
showQuality();
function fullscreen() { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); }
$('vue').addEventListener('click', nextView);
$('qualite').addEventListener('click', nextQuality);
$('plein').addEventListener('click', fullscreen);
addEventListener('keydown', e => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'v') nextView(); if (e.key === 'q') nextQuality(); if (e.key === 'f') fullscreen(); });
addEventListener('resize', drawProfile);

let idle;
function stir() { document.body.classList.remove('calme'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('calme'), 3000); }
addEventListener('mousemove', stir); addEventListener('keydown', stir); stir();

const awake = () => { if (document.visibilityState === 'visible' && navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); };
document.addEventListener('visibilitychange', awake); awake();
