// Côté téléphone : relie l'appli (index.html) à l'écran PC (pc.html).
// Sens unique, exprès : le téléphone envoie la course, le PC répond seulement « je suis là ».
// Aucun message reçu ne touche à la vitesse, à la pente ou au Bluetooth ; si le lien tombe, le tapis continue sans rien changer.
/* global state, workout, outdoor, decor, outdoorCfg, REAL_ROUTES, DECOR_VERSION */
import { Canal, cleanCode } from './canal.js';

const CODE_KEY = 'zwift_t900c_pc_code', ECO_KEY = 'zwift_t900c_pc_eco';
const $ = id => document.getElementById(id);
const me = crypto.randomUUID();
const num = (v, d) => +v.toFixed(d);

const link = { canal: null, code: '', live: false, seen: 0, asked: false, sent: '', searchTimer: 0 };

function setup() {
  const r = state.route, def = r.id && REAL_ROUTES.find(x => x.id === r.id);
  let path = r.path && !r.id ? r.path : null;
  if (path && path.length > 3000) { const n = Math.ceil(path.length / 3000), last = path.length - 1; path = path.filter((_, i) => i % n === 0 || i === last); }
  return {
    from: me, v: DECOR_VERSION, id: r.id || null, name: r.name, totalM: r.totalM,
    path: path && path.map(p => [num(p[0], 5), num(p[1], 5)]),
    segs: r.segments.map(s => [Math.round(s.distM), num(s.elev, 1)]),
    // Tracé approximatif : ses altitudes ne collent pas aux vraies rues, le PC lit alors le relief lui-même
    lift: !def || !!decor.profiles[r.id] || (!!def.trace && /^Profil IGN/.test(r.source || '')),
    time: outdoorCfg.decorTime, view: outdoorCfg.decorView
  };
}

function sendSetup(force) {
  if (!link.canal || !state.route) return;
  const s = setup();
  const key = JSON.stringify([s.id, s.name, s.totalM, s.lift, s.time, s.segs.length, s.segs.reduce((a, x) => a + x[1], 0)]);
  if (!force && key === link.sent) return;
  link.sent = key;
  // « claim » : le code vient d'être saisi ici, ce téléphone prend la main sur l'écran
  link.canal.send('setup', { ...s, claim: link.asked });
}

function sendTick() {
  if (!link.canal || !link.live) return;
  const hr = currentHR(), z = hr ? hrZone(hr) : null, gap = ghostGap(), started = state.running || state.distanceM >= 1;
  const p = workoutActive() ? workoutProgress() : null;
  const hidden = document.visibilityState !== 'visible'; // page cachée : Chrome suspend la course, le PC ne doit pas continuer seul
  link.canal.send('tick', {
    from: me, run: state.running, hidden, done: !state.running && !!state.route && routePos() >= state.route.totalM - 1, ble: bleConnected,
    d: num(routePos(), 1), run_m: num(state.distanceM, 1), moved: state.moved, // position sur le parcours, distance courue
    t: Math.floor(state.elapsedSec), v: state.running && !hidden ? num(state.speedKmh, 2) : 0,
    g: num(state.currentGrade, 1), climb: Math.round(state.elevGainM),
    hr: hr || null, zone: z && { n: z.z, label: z.label, color: z.color },
    ghost: started ? ghostNow() : null,
    gap: gap && started && state.distanceM > 20 ? { s: gap.seconds === null ? null : Math.round(gap.seconds), m: Math.round(gap.meters) } : null,
    step: p && { label: stepLabel(p.step), target: stepTargetText(p.step), remain: p.step.type === 'dist' ? `${Math.ceil(p.remain)} m` : fmtMinSec(Math.ceil(p.remain)), frac: num(p.frac, 3) }
  });
}

function onPc(m) {
  link.seen = Date.now();
  if (m.hello) sendSetup(true);
  if (link.live) return;
  link.live = true;
  clearTimeout(link.searchTimer);
  localStorage.setItem(CODE_KEY, link.code);
  sendSetup(true);
  link.asked = false;
  render();
}

function connect(code, asked) {
  disconnect();
  link.code = code; link.asked = asked;
  link.canal = new Canal(code, {
    on: { pc: onPc },
    onOpen: () => { link.canal.send('ping', {}); },
    onStatus: render
  });
  render();
}
function disconnect() {
  clearTimeout(link.searchTimer);
  if (link.canal) link.canal.close();
  link.canal = null; link.live = false; link.sent = '';
}

// Le PC dessine déjà la 3D : le téléphone garde les chiffres et économise sa batterie
let resting = false;
function saveBattery() {
  const want = link.live && localStorage.getItem(ECO_KEY) !== '0' && outdoor.mode === '3d';
  if (want && decor.it) decor.it.show(false); // répété : changer de parcours relance la 3D
  else if (resting && !want && outdoor.mode === '3d' && decor.it) decor.it.show(true);
  $('outdoorWrap').classList.toggle('sur-pc', want);
  resting = want;
}

/* ---------- Fenêtre « Afficher sur le PC » ---------- */
const box = $('pcBox'), input = $('pcCode'), msg = $('pcMsg');

function render() {
  $('pcOff').hidden = link.live; $('pcOn').hidden = !link.live;
  $('pcBtn').classList.toggle('connected', link.live);
  if (link.live) { msg.textContent = ''; $('pcState').textContent = link.canal.status === 'on' ? '✅ PC relié' : 'Réseau perdu, je réessaie…'; }
  const searching = link.asked && !link.live && !!link.canal;
  $('pcGo').textContent = searching ? 'Recherche…' : 'Relier';
  $('pcGo').disabled = searching;
  saveBattery();
}
function openBox() {
  if (!input.value) input.value = link.code || localStorage.getItem(CODE_KEY) || '';
  render();
  if (!box.open) box.showModal();
}
function pair() {
  const code = cleanCode(input.value);
  if (code.length !== 5) { msg.textContent = 'Le code affiché sur le PC fait 5 caractères.'; return; }
  msg.textContent = '';
  connect(code, true);
  link.searchTimer = setTimeout(() => {
    if (link.live) return;
    const net = link.canal.status === 'on';
    disconnect(); link.asked = false; render();
    msg.textContent = net ? 'Le PC ne répond pas. Vérifiez que la page est ouverte sur le PC et que le code est le bon.' : 'Pas de réseau sur le téléphone. Vérifiez le Wi-Fi ou la 4G, puis réessayez.';
  }, 9000);
}

$('pcUrl').textContent = location.host + location.pathname.replace(/index\.html$/, '') + 'pc';
$('pcBtn').addEventListener('click', openBox);
$('pcClose').addEventListener('click', () => box.close());
box.addEventListener('click', e => { if (e.target === box) box.close(); });
input.addEventListener('input', () => { input.value = cleanCode(input.value); msg.textContent = ''; });
$('pcForm').addEventListener('submit', e => { e.preventDefault(); pair(); });
$('pcStop').addEventListener('click', () => { if (link.canal) link.canal.send('bye', { from: me }); disconnect(); localStorage.removeItem(CODE_KEY); render(); });
$('pcEco').checked = localStorage.getItem(ECO_KEY) !== '0';
$('pcEco').addEventListener('change', e => { localStorage.setItem(ECO_KEY, e.target.checked ? '1' : '0'); saveBattery(); });

setInterval(() => {
  if (link.live && Date.now() - link.seen > 25000) { link.live = false; render(); }
  if (link.live) { sendSetup(); sendTick(); }
  saveBattery();
}, 1000);
on('routeDone', () => sendTick()); // avant la fenêtre « Bravo », qui fige la page
document.addEventListener('visibilitychange', () => sendTick());

// QR code du PC : ?pc=CODE. Sinon, on retrouve tout seul le PC de la dernière fois.
const asked = cleanCode(new URLSearchParams(location.search).get('pc'));
if (asked.length === 5) { history.replaceState(null, '', location.pathname); input.value = asked; openBox(); pair(); }
else {
  const known = cleanCode(localStorage.getItem(CODE_KEY));
  if (known.length === 5) connect(known, false);
}
