// Façades en vrai volume pour les immeubles que l'on longe : fenêtres en retrait, encadrements de pierre, volets, corniches,
// devantures et lanternes. Proportions et couleurs d'après les rues du centre de Metz.
import * as THREE from 'three';
import { Buf, type V3 } from '../velo/buf';
import { GRIS, matieres } from './matieres';

const NOMS = ['pierre', 'enduit', 'peint', 'verre', 'allume', 'lampe', 'paves', 'pavesBord'] as const;

const teinte = new THREE.Color();
/** Même usage que Buf, écrit directement en tableaux binaires : une rue détaillée compte des centaines de milliers de points. */
class Lot extends Buf {
  private P = new Float32Array(1536); private U = new Float32Array(1024); private K = new Float32Array(1536); private N = new Int8Array(1536); private I = new Uint32Array(768);
  private n = 0; private m = 0; private t: V3 = [1, 1, 1];
  override color(c: string | number, k = 1) { teinte.set(c); this.t = [teinte.r * k, teinte.g * k, teinte.b * k]; return this; }
  override quad(a: V3, b: V3, c: V3, d: V3, n: V3, uv: [number, number, number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0, 0, 0]) {
    if ((this.n + 4) * 3 > this.P.length) {
      const plus = <T extends Float32Array | Int8Array | Uint32Array>(x: T): T => { const y = new (x.constructor as new (n: number) => T)(x.length * 2); y.set(x); return y; };
      this.P = plus(this.P); this.U = plus(this.U); this.K = plus(this.K); this.N = plus(this.N); this.I = plus(this.I);
    }
    const i = this.n, { P, U, K, N, I, t } = this; let q = i * 3;
    for (const p of [a, b, c, d]) for (let k = 0; k < 3; k++, q++) { P[q] = p[k]; K[q] = t[k]; N[q] = Math.round(n[k] * 127); }
    for (let k = 0; k < 8; k++) U[i * 2 + k] = uv[k];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const f = (uy * wz - uz * wy) * n[0] + (uz * wx - ux * wz) * n[1] + (ux * wy - uy * wx) * n[2] >= 0, m = this.m;
    I[m] = i; I[m + 1] = f ? i + 1 : i + 2; I[m + 2] = f ? i + 2 : i + 1; I[m + 3] = i; I[m + 4] = f ? i + 2 : i + 3; I[m + 5] = f ? i + 3 : i + 2;
    this.n += 4; this.m += 6;
  }
  override mesh(mat: THREE.Material, order = 0) {
    if (!this.m) return undefined;
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, n * 3), 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this.U.slice(0, n * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(this.K.slice(0, n * 3), 3));
    g.setIndex(new THREE.BufferAttribute(this.I.slice(0, this.m), 1));
    const e = new THREE.Mesh(g, mat); e.receiveShadow = true; e.renderOrder = order; return e;
  }
}
type Lots = Record<(typeof NOMS)[number], Buf>;
const lots = new WeakMap<Buf, Lots>();
function lotsDe(cle: Buf) { let l = lots.get(cle); if (!l) lots.set(cle, (l = Object.fromEntries(NOMS.map((n) => [n, new Lot()])) as Lots)); return l; }
/** Volumes préparés pendant la construction d'un quartier, à ajouter à ses maillages. */
export function volumes(cle: Buf): [Buf, THREE.Material][] { const l = lots.get(cle); lots.delete(cle); return l ? NOMS.map((n) => [l[n], matieres()[n]]) : []; }

/** Sol en pavés : au milieu de la rue du parcours, ou tout autour. */
export const paves = (cle: Buf, route: boolean) => lotsDe(cle)[route ? 'paves' : 'pavesBord'].color('#837869', GRIS);

/** Quartier proche : tous les détails. Quartier lointain : murs, vitres et encadrements à plat, dix fois moins lourds. */
const proches = new WeakSet<Buf>();
export function detail(cle: Buf, proche?: boolean) { if (proche) proches.add(cle); }

const rnd = (s: number) => { const x = Math.sin(s * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };
const ENDUITS = ['#cbb994', '#b3a999', '#d6c39a', '#bfb3a0', '#d9cdb4', '#a39a8b', '#c9ac7e', '#c7c0b3'];
const PIERRES = ['#ceb688', '#c2aa7e', '#d5c197', '#bda683'];
const VOLETS = ['#e9e7e0', '#8d9a93', '#6f7f78', '#d8d2c2', '#7c6a55', '#56666e'];
const BOUTIQUES = ['#22332c', '#2a2f3a', '#561f1f', '#3a2b1f', '#1f3345', '#d9d2c2', '#30302e', '#6b2a2f'];
const PORTES = ['#4a3322', '#2f4038', '#5b2723', '#39444c', '#6a5038'];

export interface Mur {
  cle: Buf; ax: number; az: number; bx: number; bz: number; l: number; nn: V3;
  y0: number; base: number; floors: number; fh: number; couleur?: string; graine: number;
  /** distance à la route : les plus proches ont droit aux petits détails */
  loin: number; moderne: boolean; vieux: boolean; pierre: boolean; boutique: boolean; entree: boolean;
}

/** Dessine un mur complet ; faux si ce mur ne s'y prête pas. */
export function mur(m: Mur): boolean {
  const { l, nn, y0, floors, fh, graine } = m, top = y0 + floors * fh;
  if (l < 0.6 || fh < 2.3) return false;
  const L = lotsDe(m.cle), r = (q: number) => rnd(graine * 1.7 + q), riche = proches.has(m.cle) && m.loin < 28, fin = riche && m.loin < 22;
  const dx = (m.bx - m.ax) / l, dz = (m.bz - m.az) / l;
  const P = (t: number, y: number, out = 0): V3 => [m.ax + dx * t + nn[0] * out, y, m.az + dz * t + nn[2] * out];
  const enPierre = m.pierre, corps = enPierre ? L.pierre : L.enduit;
  const teinteMur = m.couleur ?? (enPierre ? PIERRES[Math.floor(r(1) * 4)] : m.moderne ? '#e4ddd0' : ENDUITS[Math.floor(r(1) * 8)]), teintePierre = PIERRES[Math.floor(r(2) * 4)];
  const sale = (y: number): [number, number] => [y - y0, top - y];
  /** morceau de mur à fleur */
  const pan = (B: Buf, c: string, t0: number, t1: number, a: number, b: number, k = 1, out = 0) => {
    if (t1 - t0 < 0.005 || b - a < 0.005) return;
    B.color(c, GRIS * k).quad(P(t0, a, out), P(t1, a, out), P(t1, b, out), P(t0, b, out), nn, [...sale(a), ...sale(a), ...sale(b), ...sale(b)]);
  };
  /** bloc en saillie : devant, dessus, dessous et côtés */
  const bloc = (B: Buf, c: string, t0: number, t1: number, a: number, b: number, out: number, k = 1, from = 0) => {
    const g = B === L.pierre || B === L.enduit ? GRIS * k : k, uv = [...sale(a), ...sale(a), ...sale(b), ...sale(b)] as [number, number, number, number, number, number, number, number];
    B.color(c, g).quad(P(t0, a, out), P(t1, a, out), P(t1, b, out), P(t0, b, out), nn, uv);
    if (!riche) return;
    if (b < y0 + 2) B.quad(P(t0, b, from), P(t1, b, from), P(t1, b, out), P(t0, b, out), [0, 1, 0], uv); // au-dessus des yeux, le dessus ne se voit pas ; en dessous, c'est le dessous
    else B.quad(P(t0, a, from), P(t1, a, from), P(t1, a, out), P(t0, a, out), [0, -1, 0], uv);
    B.quad(P(t0, a, from), P(t0, a, out), P(t0, b, out), P(t0, b, from), [-dx, 0, -dz], uv); B.quad(P(t1, a, from), P(t1, a, out), P(t1, b, out), P(t1, b, from), [dx, 0, dz], uv);
  };

  // soubassement
  if (y0 - m.base > 0.02) pan(L.pierre, '#a89d8a', 0, l, m.base, y0, 0.8);
  const n = l < 1.9 ? 0 : Math.max(1, Math.round((l - 0.5) / (m.moderne ? 3 : 2.35))), pas = n ? l / n : l;
  if (!n) { pan(corps, teinteMur, 0, l, y0, top); }

  const RET = m.moderne ? 0.14 : 0.24, porte = m.entree || r(5) < 0.4 ? Math.floor(r(6) * n) : -1, volets = !m.moderne && !enPierre && pas > 2.1 && r(7) < 0.5, teinteVolet = VOLETS[Math.floor(r(8) * 6)];
  const cadre = m.moderne ? '#5b6166' : r(9) < 0.8 ? '#eceae3' : '#6b5844';

  /** Fenêtre ou porte-fenêtre percée dans le mur : tableau, menuiserie, vitre, rideaux. */
  const baie = (t: number, y: number, w: number, h: number, q: number, encadre: boolean) => {
    if (!riche) { // de loin : encadrement, menuiserie et deux vantaux à plat
      const F = (B: Buf, c: string, g: number, t0: number, t1: number, y1: number, y2: number, out: number) => B.color(c, g).quad(P(t0, y1, out), P(t1, y1, out), P(t1, y2, out), P(t0, y2, out), nn), x = t - w / 2, X = t + w / 2, V = rnd(graine + q * 5.1) < 0.45 ? L.allume : L.verre;
      if (encadre) F(L.pierre, teintePierre, GRIS, x - 0.17, X + 0.17, y - 0.14, y + h + 0.17, 0.03);
      F(L.peint, cadre, 1, x, X, y, y + h, 0.05); F(V, '#4e5a62', 1, x + 0.07, t - 0.05, y + 0.08, y + h - 0.07, 0.08); F(V, '#4e5a62', 1, t + 0.05, X - 0.07, y + 0.08, y + h - 0.07, 0.08); return;
    }
    const a = t - w / 2, b = t + w / 2, tableau = encadre ? L.pierre : corps, tt = encadre ? teintePierre : teinteMur, uv = [2, 9, 2, 9, 2, 9, 2, 9] as [number, number, number, number, number, number, number, number];
    tableau.color(tt, GRIS * 0.92);
    tableau.quad(P(a, y), P(a, y, -RET), P(a, y + h, -RET), P(a, y + h), [dx, 0, dz], uv); tableau.quad(P(b, y), P(b, y, -RET), P(b, y + h, -RET), P(b, y + h), [-dx, 0, -dz], uv);
    tableau.quad(P(a, y + h), P(b, y + h), P(b, y + h, -RET), P(a, y + h, -RET), [0, -1, 0], uv); tableau.quad(P(a, y), P(b, y), P(b, y, -RET), P(a, y, -RET), [0, 1, 0], uv);
    // vitre sombre, plus claire en bas ; voilages dans une fenêtre sur deux
    const v = -RET + 0.02, clair = rnd(graine + q * 3.3) < 0.55;
    (rnd(graine + q * 5.1) < 0.45 ? L.allume : L.verre).color('#4e5a62').quad(P(a, y, v), P(b, y, v), P(b, y + h, v), P(a, y + h, v), nn);
    if (clair) { const e = w * (0.16 + 0.2 * rnd(graine + q)); L.verre.color('#b9b5aa'); L.verre.quad(P(a, y, v + 0.004), P(a + e, y, v + 0.004), P(a + e * 0.8, y + h, v + 0.004), P(a, y + h, v + 0.004), nn); L.verre.quad(P(b - e, y, v + 0.004), P(b, y, v + 0.004), P(b, y + h, v + 0.004), P(b - e * 0.8, y + h, v + 0.004), nn); }
    const barre = (t0: number, t1: number, y1: number, y2: number, out: number) => L.peint.color(cadre).quad(P(t0, y1, v + out), P(t1, y1, v + out), P(t1, y2, v + out), P(t0, y2, v + out), nn);
    const j = 0.055; barre(a, a + j, y, y + h, 0.06); barre(b - j, b, y, y + h, 0.06); barre(a + j, b - j, y + h - j, y + h, 0.06); barre(a + j, b - j, y, y + j * 1.4, 0.06); barre(t - 0.045, t + 0.045, y + j, y + h - j, 0.07);
    if (fin && !m.moderne) for (const k of h > 1.7 ? [0.34, 0.68] : [0.5]) barre(a + j, b - j, y + h * k, y + h * k + 0.028, 0.045);
    if (encadre) { // chambranle, linteau et appui
      const e = 0.17, s = 0.045; bloc(L.pierre, teintePierre, a - e, a, y - 0.02, y + h + e, s); bloc(L.pierre, teintePierre, b, b + e, y - 0.02, y + h + e, s); bloc(L.pierre, teintePierre, a, b, y + h, y + h + e, s);
      bloc(L.pierre, teintePierre, a - e - 0.05, b + e + 0.05, y - 0.14, y - 0.02, 0.13, 1.04);
    } else bloc(L.peint, '#8b8f90', a - 0.04, b + 0.04, y - 0.05, y, 0.07);
  };
  const volet = (t0: number, w: number, y: number, h: number) => {
    const k = 0.92 + rnd(graine + t0) * 0.12; bloc(L.peint, teinteVolet, t0, t0 + w, y, y + h, 0.075, k * 0.86, 0.035); if (!riche) return;
    const cote = 0.06; for (const [p, q] of [[t0, t0 + cote], [t0 + w - cote, t0 + w]]) bloc(L.peint, teinteVolet, p, q, y, y + h, 0.09, k, 0.075);
    const N = fin ? 9 : 0; for (let i = 0; i < N; i++) { const a = y + 0.06 + ((h - 0.12) * i) / N, b = a + ((h - 0.12) / N) * 0.8; L.peint.color(teinteVolet, k).quad(P(t0 + cote, a, 0.092), P(t0 + w - cote, a, 0.092), P(t0 + w - cote, b, 0.076), P(t0 + cote, b, 0.076), [nn[0] * 0.9, 0.42, nn[2] * 0.9]); }
  };
  /** Garde-corps en fer forgé devant une porte-fenêtre. */
  const balcon = (t: number, w: number, y: number, out: number) => {
    if (!riche) return;
    const a = t - w / 2, b = t + w / 2, F = '#23272a';
    if (out > 0.2) { bloc(L.pierre, teintePierre, a - 0.05, b + 0.05, y - 0.16, y, out + 0.04, 0.95); for (const s of [a + 0.15, b - 0.35]) bloc(L.pierre, teintePierre, s, s + 0.2, y - 0.5, y - 0.16, out * 0.6, 0.9); }
    bloc(L.peint, F, a, b, y + 0.96, y + 1.0, out, 1, out - 0.045); bloc(L.peint, F, a, b, y + 0.08, y + 0.1, out, 1, out - 0.03);
    if (fin) for (let i = 0, N = Math.round(w / 0.13); i <= N; i++) { const q = a + ((b - a) * i) / N; L.peint.color(F).quad(P(q - 0.009, y + 0.05, out - 0.015), P(q + 0.009, y + 0.05, out - 0.015), P(q + 0.009, y + 0.97, out - 0.015), P(q - 0.009, y + 0.97, out - 0.015), nn); }
    if (out > 0.2) for (const s of [a, b]) L.peint.color(F).quad(P(s, y + 0.96, 0), P(s, y + 0.96, out), P(s, y + 1, out), P(s, y + 1, 0), [dx, 0, dz]);
  };

  /** Rez-de-chaussée commerçant : coffrage en bois peint, vitrine, bandeau, parfois un store. */
  const devanture = (h: number, g0: number, g1: number, q: number) => {
    const c = BOUTIQUES[Math.floor(r(11 + q) * 8)], e = Math.min(0.35, (g1 - g0) * 0.05), a = g0 + e, b = g1 - e, H = Math.min(h - 0.25, 3), vit = -0.16;
    pan(corps, teinteMur, g0, a, y0, y0 + h); pan(corps, teinteMur, b, g1, y0, y0 + h); pan(corps, teinteMur, a, b, y0 + H, y0 + h);
    (r(21 + q) < 0.85 ? L.allume : L.verre).color('#4a5358').quad(P(a, y0, vit), P(b, y0, vit), P(b, y0 + H, vit), P(a, y0 + H, vit), nn);
    // l'intérieur se devine : présentoir clair en bas, fond plus sombre, quelques lampes
    L.verre.color('#8d7a5e', 0.6).quad(P(a, y0 + 0.55, vit + 0.003), P(b, y0 + 0.55, vit + 0.003), P(b, y0 + 0.95, vit + 0.003), P(a, y0 + 0.95, vit + 0.003), nn);
    for (let t = a + 0.5; t < b - 0.3; t += 1.15) L.lampe.color('#e8c48c').quad(P(t, y0 + H - 0.72, vit + 0.004), P(t + 0.16, y0 + H - 0.72, vit + 0.004), P(t + 0.16, y0 + H - 0.66, vit + 0.004), P(t, y0 + H - 0.66, vit + 0.004), nn);
    const N = Math.max(1, Math.round((b - a) / 1.7)), p = (b - a) / N, pt = Math.floor(r(12 + q) * N);
    for (let i = 0; i <= N; i++) { const t = a + i * p, w = i === 0 || i === N ? 0.16 : 0.06; bloc(L.peint, c, Math.max(a, t - w), Math.min(b, t + w), y0, y0 + H, 0.06, 1, vit); }
    for (let i = 0; i < N; i++) { const t = a + i * p; if (i === pt) { bloc(L.peint, c, t + 0.06, t + p - 0.06, y0 + 2.12, y0 + 2.2, 0, 1, vit); bloc(L.peint, c, t + 0.06, t + p - 0.06, y0, y0 + 0.32, -0.08, 1.1, vit); } else { bloc(L.peint, c, t + 0.06, t + p - 0.06, y0, y0 + 0.55, 0.02, 1.08, vit); bloc(L.peint, c, t + 0.16, t + p - 0.16, y0 + 0.12, y0 + 0.44, 0.045, 0.9, 0.02); } }
    bloc(L.peint, c, a, b, y0 + H - 0.55, y0 + H - 0.06, 0.1); bloc(L.peint, c, a - 0.06, b + 0.06, y0 + H - 0.06, y0 + H + 0.05, 0.22, 1.12);
    if (r(13 + q) < 0.35 && b - a > 2.5) { const s = ['#7d2f2a', '#2f4a3c', '#c9bfa8', '#33425a'][Math.floor(r(14 + q) * 4)], y = y0 + H - 0.5; L.peint.color(s).quad(P(a + 0.1, y, 0.12), P(b - 0.1, y, 0.12), P(b - 0.1, y - 0.45, 1.15), P(a + 0.1, y - 0.45, 1.15), [nn[0] * 0.4, 0.9, nn[2] * 0.4]); L.peint.color(s, 0.9).quad(P(a + 0.1, y - 0.45, 1.15), P(b - 0.1, y - 0.45, 1.15), P(b - 0.1, y - 0.66, 1.15), P(a + 0.1, y - 0.66, 1.15), nn); }
  };

  for (let f = 0; n && f < floors; f++) {
    const a = y0 + f * fh, b = a + fh;
    if (f === 0 && m.boutique && l > 2.6) { // une longue façade se partage en plusieurs commerces
      const N = Math.max(1, Math.round(l / 6.5)); for (let q = 0; q < N; q++) devanture(fh, (l * q) / N, (l * (q + 1)) / N, q * 41); continue;
    }
    const w = Math.min(pas - 0.75, m.moderne ? 1.45 : 1.02), h = m.moderne ? Math.min(1.4, fh - 1.1) : Math.min(fh - 0.95, f === 0 ? 1.7 : 2 - Math.min(0.55, (f - 1) * 0.17)), appui = m.moderne ? 0.92 : f === 0 ? 0.95 : Math.max(0.35, Math.min(0.72, fh - h - 0.42));
    if (w < 0.5) { pan(corps, teinteMur, 0, l, a, b); continue; }
    let t0 = 0;
    for (let q = 0; q < n; q++) {
      const t = (q + 0.5) * pas, id = f * 31 + q;
      if (f === 0 && q === porte) { // porte d'immeuble, imposte vitrée, encadrement de pierre
        const W = Math.min(1.25, pas - 0.6), H = Math.min(2.55, fh - 0.35), c = PORTES[Math.floor(r(15) * 5)];
        pan(corps, teinteMur, t0, t - W / 2, a, b); pan(corps, teinteMur, t - W / 2, t + W / 2, a + H, b);
        const e = 0.2; bloc(L.pierre, teintePierre, t - W / 2 - e, t - W / 2, a, a + H + e, 0.07); bloc(L.pierre, teintePierre, t + W / 2, t + W / 2 + e, a, a + H + e, 0.07); bloc(L.pierre, teintePierre, t - W / 2, t + W / 2, a + H, a + H + e, 0.07); bloc(L.pierre, teintePierre, t - W / 2 - e - 0.08, t + W / 2 + e + 0.08, a + H + e, a + H + e + 0.13, 0.2, 1.04);
        const v = -0.26; for (const s of [-1, 1]) corps.color(teinteMur, GRIS * 0.85).quad(P(t + (s * W) / 2, a), P(t + (s * W) / 2, a, v), P(t + (s * W) / 2, a + H, v), P(t + (s * W) / 2, a + H), [-dx * s, 0, -dz * s], [2, 9, 2, 9, 2, 9, 2, 9]);
        L.peint.color(c).quad(P(t - W / 2, a, v), P(t + W / 2, a, v), P(t + W / 2, a + H - 0.45, v), P(t - W / 2, a + H - 0.45, v), nn); L.verre.color('#4e5a62').quad(P(t - W / 2, a + H - 0.45, v), P(t + W / 2, a + H - 0.45, v), P(t + W / 2, a + H, v), P(t - W / 2, a + H, v), nn);
        bloc(L.peint, c, t - W / 2, t + W / 2, a + H - 0.49, a + H - 0.41, v + 0.05, 1.1, v);
        for (const s of [-1, 1]) for (const [y1, y2] of [[0.18, 0.75], [0.9, 1.9]]) { const c0 = t + (s * W) / 4; bloc(L.peint, c, c0 - W * 0.17, c0 + W * 0.17, a + y1, a + y2, v + 0.03, 1.12, v); }
        L.peint.color('#b59a5a').box(...P(t + 0.07, a + 1.02, v + 0.05), 0.025, 0.1, 0.025); bloc(L.pierre, '#b5aa98', t - W / 2 - 0.1, t + W / 2 + 0.1, a - 0.12, a + 0.02, 0.22);
        t0 = t + W / 2; continue;
      }
      pan(corps, teinteMur, t0, t - w / 2, a, b); pan(corps, teinteMur, t - w / 2, t + w / 2, a, a + appui); pan(corps, teinteMur, t - w / 2, t + w / 2, a + appui + h, b);
      baie(t, a + appui, w, h, id, !m.moderne);
      if (volets && f > 0 && rnd(graine + id) < 0.9) { const lv = Math.min(w * 0.5, (pas - w) / 2 - 0.19); if (lv > 0.22) for (const s of [-1, 1]) volet(s < 0 ? t - w / 2 - 0.17 - lv : t + w / 2 + 0.17, lv, a + appui, h); }
      else if (!m.moderne && f > 0 && appui < 0.6 && r(16) < 0.75) balcon(t, w - 0.02, a + appui, 0.06);
      else if (f === 1 && !m.moderne && r(17) < 0.25 && q % 2 === 0) balcon(t, w + 0.7, a + appui - 0.02, 0.62);
      t0 = t + w / 2;
    }
    pan(corps, teinteMur, t0, l, a, b);
    if (f && !m.moderne && (f === 1 || r(18) < 0.45)) { bloc(L.pierre, teintePierre, 0, l, a - 0.14, a + 0.04, 0.07); if (f === 1) bloc(L.pierre, teintePierre, 0, l, a + 0.04, a + 0.1, 0.12, 1.04); }
  }

  if (n && !m.moderne) {
    // corniche à trois ressauts et gouttière
    bloc(L.pierre, teintePierre, -0.02, l + 0.02, top - 0.46, top - 0.3, 0.08); bloc(L.pierre, teintePierre, -0.05, l + 0.05, top - 0.3, top - 0.16, 0.2, 0.98); bloc(L.pierre, teintePierre, -0.1, l + 0.1, top - 0.16, top, 0.34, 1.03);
    bloc(L.peint, '#7f868a', -0.1, l + 0.1, top - 0.02, top + 0.09, 0.46, 1, 0.34);
    if (fin && l > 9) for (let t = 0.3; t < l - 0.2; t += 0.42) bloc(L.pierre, teintePierre, t, t + 0.16, top - 0.46, top - 0.3, 0.16, 0.95, 0.08);
    // chaînes d'angle : pierres longues et courtes en alternance
    if (fin && !enPierre && l > 4 && r(19) < 0.7) for (let y = y0 + (m.boutique ? fh : 0), i = 0; y < top - 0.55; y += 0.38, i++) { const w = i % 2 ? 0.52 : 0.34; bloc(L.pierre, teintePierre, 0, w, y + 0.012, y + 0.368, 0.035, 0.97 + rnd(graine + i) * 0.08); bloc(L.pierre, teintePierre, l - w, l, y + 0.012, y + 0.368, 0.035, 0.97 + rnd(graine + i + 50) * 0.08); }
    // descente d'eau
    if (riche && l > 3) { const p = P(0.16, y0 - 0.1, 0.1); L.peint.color('#79807f').pole(p[0], p[1], p[2], 0.05, top - y0); }
  }
  // lanterne sur console en fer forgé, comme dans les vieilles rues
  if (riche && m.vieux && m.entree && m.loin < 13 && floors > 1 && r(20) < 0.6) {
    const y = y0 + Math.min(4.6, fh * 1.5), t = Math.min(l - 0.3, 0.45), F = '#1f2426';
    L.peint.color(F).box(...P(t, y + 0.72, 0.45), 0.45, 0.035, 0.018, nn[0], nn[2]); L.peint.box(...P(t, y + 0.2, 0.02), 0.03, 0.7, 0.02, nn[0], nn[2]);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 1.57, b = ((i + 1) / 8) * 1.57, A = P(t, y + 0.72 - 0.42 * (1 - Math.sin(a)), 0.55 * (1 - Math.cos(a)) + 0.02), B = P(t, y + 0.72 - 0.42 * (1 - Math.sin(b)), 0.55 * (1 - Math.cos(b)) + 0.02); L.peint.quad(A, B, [B[0], B[1] + 0.03, B[2]], [A[0], A[1] + 0.03, A[2]], [dx, 0, dz]); }
    const c = P(t, y - 0.02, 0.85), q = (r0: number, r1: number, ya: number, yb: number, B: Buf, col: string) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.785, b = a + 1.571; B.color(col).quad([c[0] + Math.cos(a) * r0, c[1] + ya, c[2] + Math.sin(a) * r0], [c[0] + Math.cos(b) * r0, c[1] + ya, c[2] + Math.sin(b) * r0], [c[0] + Math.cos(b) * r1, c[1] + yb, c[2] + Math.sin(b) * r1], [c[0] + Math.cos(a) * r1, c[1] + yb, c[2] + Math.sin(a) * r1], [Math.cos(a + 0.785), 0.2, Math.sin(a + 0.785)]); } };
    q(0.12, 0.2, 0.02, 0.45, L.lampe, '#ffffff'); q(0.23, 0.05, 0.45, 0.62, L.peint, F); q(0.06, 0.13, -0.05, 0.02, L.peint, F); L.peint.color(F).box(c[0], c[1] + 0.6, c[2], 0.02, 0.14, 0.02);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.785; L.peint.color(F).quad([c[0] + Math.cos(a) * 0.125, c[1] + 0.02, c[2] + Math.sin(a) * 0.125], [c[0] + Math.cos(a) * 0.125 + dx * 0.02, c[1] + 0.02, c[2] + Math.sin(a) * 0.125 + dz * 0.02], [c[0] + Math.cos(a) * 0.205 + dx * 0.02, c[1] + 0.45, c[2] + Math.sin(a) * 0.205 + dz * 0.02], [c[0] + Math.cos(a) * 0.205, c[1] + 0.45, c[2] + Math.sin(a) * 0.205], nn); }
  }
  return true;
}
