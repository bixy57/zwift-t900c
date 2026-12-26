// Pont entre l'appli du tapis (index.html) et le décor 3D de Vélo Maison.
// L'appli donne un tracé et une position ; le décor avance d'un mètre par mètre couru.
import type { Scene, WebGLRenderer } from 'three';
import type { Kit } from '../velo/avatar';
import { covered, Dem, RealStream } from '../velo/real';
import { haversine, type Route, type RoutePoint } from '../velo/route';
import { nuit, precharge, Reflets } from './matieres';
import { realTimeOfDay, World3D, type TimeOfDay } from '../velo/world3d';

type LatLon = [number, number];
export interface Course {
  key: string; name: string;
  /** longueur à courir (m) : le tracé est coupé ou reparcouru pour tomber juste */
  totalM: number;
  /** vrai tracé ; absent : route inventée */
  path?: LatLon[];
  /** altitudes [distance (m), altitude (m)] ; absentes : relief de l'IGN le long du tracé */
  profile?: [number, number][];
}
export interface Hooks {
  onStatus(text: string): void;
  /** profil d'altitude tiré du relief réel, pour que la pente du tapis soit celle du décor */
  onProfile(key: string, profile: [number, number][]): void;
}

const VIEWS = ['chase', 'bars', 'side', 'drone'] as const;
const STEP = 15;

/** Tracé de la bonne longueur : une boucle trop courte est reprise au début, un tracé trop long perd sa fin
 *  (ou son début si c'est un aller simple, pour garder l'arrivée). Un point tous les 15 m au plus. */
export function fit(path: LatLon[], totalM: number): RoutePoint[] {
  const P = path.map(([lat, lon]) => ({ lat, lon }));
  let len = 0;
  for (let i = 1; i < P.length; i++) len += haversine(P[i - 1], P[i]);
  const loop = haversine(P[0], P[P.length - 1]) < 60;
  let line = P;
  if (len < totalM && !loop) line = [...P, ...P.slice(0, -1).reverse()]; // aller simple trop court : on revient sur ses pas
  const turn = line, round = haversine(turn[0], turn[turn.length - 1]) < 60;
  for (let k = 0, l = len * (line === P ? 1 : 2); round && len > 100 && l < totalM && k < 200; k++, l += len * (turn === P ? 1 : 2)) line = [...line, ...turn];
  const keepEnd = !loop && len > totalM;
  if (keepEnd) line = [...line].reverse();
  const out: RoutePoint[] = [{ ...line[0], ele: 0, d: 0 }];
  for (let i = 1; i < line.length; i++) {
    const a = out[out.length - 1], b = line[i], l = haversine(a, b);
    if (l < 0.5) continue;
    const go = Math.min(l, totalM - a.d), n = Math.ceil(go / STEP);
    for (let k = 1; k <= n; k++) { const t = (go * k) / n / l; out.push({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t, ele: 0, d: a.d + (go * k) / n }); }
    if (out[out.length - 1].d >= totalM - 0.5) break;
  }
  if (!keepEnd) return out;
  const end = out[out.length - 1].d;
  return out.reverse().map((p) => ({ ...p, d: end - p.d }));
}

/** Route inventée, doucement sinueuse, pour les parcours sans tracé. */
function invent(totalM: number): RoutePoint[] {
  const out: RoutePoint[] = [];
  let lat = 48.69, lon = 6.18;
  for (let d = 0; ; d = Math.min(totalM, d + STEP)) {
    out.push({ lat, lon, ele: 0, d });
    if (d >= totalM) return out;
    const a = 1.1 * Math.sin(d / 620) + 0.45 * Math.sin(d / 230 + 1), s = Math.min(STEP, totalM - d);
    lat += (Math.cos(a) * s) / 110540; lon += (Math.sin(a) * s) / (111320 * Math.cos((lat * Math.PI) / 180));
  }
}

function lift(pts: RoutePoint[], profile: [number, number][]) {
  let i = 1;
  for (const p of pts) {
    while (i < profile.length - 1 && profile[i][0] < p.d) i++;
    const a = profile[i - 1], b = profile[i] ?? a, t = b[0] > a[0] ? Math.max(0, Math.min(1, (p.d - a[0]) / (b[0] - a[0]))) : 0;
    p.ele = a[1] + (b[1] - a[1]) * t;
  }
}

/** Altitudes du relief le long du tracé, un point tous les 25 m, lissées sur 100 m. */
function read(dem: Dem, pts: RoutePoint[]): [number, number][] | undefined {
  const len = pts[pts.length - 1].d, raw: number[] = [];
  let i = 0;
  for (let d = 0; d <= len; d += 25) { while (i < pts.length - 1 && pts[i].d < d) i++; const e = dem.at(pts[i].lat, pts[i].lon); if (!Number.isFinite(e)) return undefined; raw.push(e); }
  return raw.map((_, k) => { let s = 0, n = 0; for (let q = -2; q <= 2; q++) if (raw[k + q] !== undefined) { s += raw[k + q]; n++; } return [k * 25, s / n]; });
}

const frame = () => new Promise((r) => setTimeout(r, 30));

export class Decor {
  private world: World3D;
  private stream?: RealStream;
  private course?: Course;
  private token = 0;
  private built = false;
  private length = 1;
  private view = 0;
  private time = 'auto';
  private holding = false;
  /** données de l'IGN et d'OpenStreetMap à l'écran */
  real = false;

  constructor(canvas: HTMLCanvasElement, private hooks: Hooks, kit?: Kit) {
    this.world = new World3D(canvas);
    this.world.minPr = 0.5;
    this.setQuality('auto'); // sur ordinateur, on part du rendu complet et on allège seulement si l'image saccade
    if (kit) this.world.kit = kit;
    this.world.onFail = (e) => { this.world.stop(); hooks.onStatus(`Décor 3D arrêté : ${e.message}`); };
    setInterval(() => { if (this.built && this.time === 'auto') this.paint(); }, 5 * 60000);
  }

  async load(c: Course) {
    if (this.course?.key === c.key) return;
    const token = ++this.token, old = () => token !== this.token;
    this.course = c; this.built = false; this.real = false;
    this.stream?.cancel(); this.stream = undefined;
    this.world.stop();
    const pts = c.path && c.path.length > 1 ? fit(c.path, c.totalM) : invent(c.totalM);
    const route: Route = { name: c.name, points: pts, lengthM: pts[pts.length - 1].d, climbM: 0, imaginary: !c.path };
    let profile = c.profile, dem: Dem | undefined;
    if (c.path) {
      this.hooks.onStatus('Chargement du relief et des vraies rues…');
      const stream = (this.stream = new RealStream(route));
      dem = await Dem.load(route);
      if (old()) return;
      if (!profile && dem) { profile = read(dem, pts); if (profile) this.hooks.onProfile(c.key, profile); }
      // premières rues : attendues un peu, sinon elles se posent en courant
      await Promise.race([stream.ready, new Promise((r) => setTimeout(r, 20000))]);
      if (old()) return;
    } else this.hooks.onStatus('Construction du décor…');
    if (profile) lift(pts, profile);
    await frame(); // laisse le message s'afficher : la construction occupe le téléphone un instant
    if (old()) return;
    this.length = route.lengthM;
    this.world.d = 0;
    const s = this.stream;
    this.hold(!!s && covered(pts[0].lat, pts[0].lon) && s.state === 'loading');
    this.world.build(route, false, s && { dem: s.dem ?? dem, chunks: s.chunks });
    this.real = !!s?.chunks.length;
    if (s) s.onChunk = (x) => { this.world.addReal(x); this.real = true; this.hooks.onStatus(''); };
    this.paint();
    this.built = true;
    this.world.start();
    const p = pts[0];
    this.hooks.onStatus(!s || this.real ? '' : s.state === 'failed' ? 'Vraies rues indisponibles : paysage inventé autour du vrai tracé.'
      : covered(p.lat, p.lon) ? 'Les vraies rues arrivent…' : 'Rues en cours de chargement…');
  }

  /** distance courue (m), vitesse (m/s), et le fantôme s'il y en a un */
  update(distanceM: number, speedMs: number, ghost?: { d: number; speedMs: number }) {
    const wrap = (d: number) => (d > this.length ? d % this.length : Math.max(0, d)); // une séance peut durer plus que le parcours
    this.world.d = wrap(distanceM);
    this.world.speedMs = speedMs;
    if (this.stream) { this.stream.d = this.world.d; if (this.holding && this.stream.state !== 'loading') this.hold(false); }
    this.world.otherStates = ghost ? [{ id: 'fantome', name: 'Record', d: wrap(ghost.d), speed: ghost.speedMs * 3.6, lane: -0.3, kit: { base: '#7dd3fc', stripe: '#ffffff' } }] : [];
  }

  /** Paysage inventé caché tant que les vraies rues peuvent encore arriver ; il revient là où elles ont manqué. */
  private hold(on: boolean) {
    this.holding = on;
    Object.assign(this.world, { waiting: on, nearKey: NaN });
  }

  nextView() { this.view = (this.view + 1) % VIEWS.length; return this.setView(VIEWS[this.view]); }
  setView(v: string) { this.view = Math.max(0, VIEWS.indexOf(v as (typeof VIEWS)[number])); this.world.camMode = VIEWS[this.view]; return VIEWS[this.view]; }
  /** « auto », « high » (tout, sans s'alléger) ou « light ». Vrai s'il faut reconstruire le décor : les quartiers ne sont pas les mêmes. */
  setQuality(q: string) {
    const w = this.world as unknown as { top: number }, before = w.top;
    this.world.setQuality(q === 'high' || q === 'light' ? q : 'auto');
    if (w.top === 3) precharge();
    if (!this.course || w.top === before) return false;
    this.course = undefined;
    return true;
  }
  setTime(t: string) { this.time = t; if (this.built) this.paint(); }
  private reflets?: Reflets;
  private paint() {
    const time = (this.time === 'auto' ? realTimeOfDay() : this.time) as TimeOfDay;
    this.world.setAmbience(time, 'clear');
    // vitres et pavés renvoient le ciel de l'heure choisie
    const w = this.world as unknown as { scene: Scene; renderer: WebGLRenderer; soft: boolean; lit: [number, number] };
    if (time === 'night') w.lit[1] *= 1.8; // la ville la nuit n'est jamais toute noire
    if (!w.soft) w.scene.environment = (this.reflets ??= new Reflets(w.renderer)).maj();
    nuit(time);
  }
  /** À l'arrêt, plus rien n'est dessiné ni téléchargé en avance. */
  show(on: boolean) { if (on && this.built) this.world.start(); else if (!on) this.world.stop(); }
  get graphics() { return this.world.graphics; }
}
