// Retouches appliquées aux fichiers de Vélo Maison pendant la fabrication : on court au lieu de rouler.
// Les fichiers de velo/ restent identiques à l'original. Si une ligne visée a changé là-bas, la fabrication s'arrête et dit laquelle.
export const ADAPT = {
  world3d: [
    // image qui saccade : les façades détaillées s'allègent aussi
    ['    this.town?.step(p.x', '    if (this.town) this.town.sobre = this.tier < 3;\n    this.town?.step(p.x'],
    // qualité « légère » demandée : quartiers simples dès la construction, pas seulement un rendu réduit
    ['private get top() { return !this.noPost', "private get top() { return this.quality !== 'light' && !this.noPost"],
    // caméra de poursuite plus basse et plus proche, à l'échelle d'un coureur ; l'effet de vitesse reste discret à 10-20 km/h
    ['const rush = Math.min(1, Math.max(0, (vis - 3) / 12));', 'const rush = Math.min(1, Math.max(0, (vis - 1.5) / 14));'],
    ['const back = 4.1 - rush * 1.1, height = 1.85 - rush * 0.5;', 'const back = 3.5 - rush * 0.8, height = 1.5 - rush * 0.3;'],
    // vue « yeux du coureur » : un coureur regarde de plus haut qu'un cycliste couché sur son guidon
    ["cm === 'bars' ? off(0.55, myLane, 1.32)", "cm === 'bars' ? off(0.25, myLane, 1.62)"],
    ["(cm === 'bars' ? 1.1 : 0.2)", "(cm === 'bars' ? 1.35 : 0.55)"],
    // vue de côté prise depuis la chaussée : de l'autre bord, une haie ou un mur cacherait le coureur
    ["cm === 'side' ? off(0.6, myLane + 4.2, 1.25)", "cm === 'side' ? off(0.6, myLane - 4.2, 1.25)"],
    // tache d'ombre sous les pieds, sans vélo
    ['.scale(0.36, 1, 1.7)', '.scale(0.6, 1, 0.75)'],
    // tant que les vraies rues arrivent, pas de fermes ni de sapins inventés : au centre de Metz, ils trompent plus qu'ils n'aident
    ['t.m.visible = Math.hypot(', 't.m.visible = !(this as { waiting?: boolean }).waiting && Math.hypot('],
    // les deux applis partagent la même adresse, donc la même mémoire : chacune garde ses réglages
    ["localStorage.getItem('gfxAuto')", "localStorage.getItem('zwift_t900c_gfx')"],
    ["localStorage.setItem('gfxAuto'", "localStorage.setItem('zwift_t900c_gfx'"],
    ["(localStorage.getItem('camMode') as 'chase') || 'chase'", "'chase'"],
  ],
  life: [ // en face, des coureurs et non des cyclistes
    ['v: 6.5 + i * 0.9', 'v: 2.6 + i * 0.35'],
    ['o.v = 6 + Math.random() * 3.5', 'o.v = 2.4 + Math.random() * 1.4'],
  ],
  // planche de feuillages photographiés : sans la bonne adresse, les arbres retombaient sur un dessin
  flora: [['`./tex/flora${small', '`./decor3d/dist/tex/flora${small']],
  town: [
    ["import { weatherize } from './sky';", "import { weatherize } from './sky';\nimport { detail, mur, paves, volumes } from '../src/facades3d';\nimport { vieuxMetz } from '../src/matieres';"],
    // immeubles que l'on longe : façade en volume à la place de la façade dessinée (ordinateur)
    ['for (let f = 0; f < floors; f++) face(f === 0 ? (i === fe', `const relief = g.rich && b.min < 48 && !timber && 'hapeg'.includes(k) && b.st !== STYLE.arcade && nn[0] * (g.at(b.n.d).x - b.cx) + nn[2] * (g.at(b.n.d).z - b.cz) > (b.min < 30 ? -1e9 : -4)
        && mur({ cle: walls, ax, az, bx, bz, l, nn, y0, base, floors, fh, couleur: b.wc && !jaumont ? String(b.wc) : undefined, graine: s + i * 7, loin: b.min, moderne: b.st === STYLE.modern, vieux: jaumont, pierre: b.st === STYLE.modern ? false : jaumont ? rnd(s + 3) < 0.42 || k === 'p' : b.st === STYLE.stone, boutique: (i === fe && shop) || (jaumont && town && b.min < 15 && floors > 1 && l > 3.5 && b.st !== STYLE.modern && !b.role && rnd(s + 77) < 0.55), entree: i === fe });
      if (!relief) for (let f = 0; f < floors; f++) face(f === 0 ? (i === fe`],
    // façades détaillées près du coureur seulement : le quartier se reconstruit quand on s'en approche, et s'allège derrière
    ['job?: Generator<void>; dirty?: boolean }', 'job?: Generator<void>; dirty?: boolean; fin?: boolean }'],
    ['  private live = new Set<Cell>();', '  private live = new Set<Cell>();\n  /** la carte graphique peine : plus de façades détaillées */\n  sobre = false;'],
    ['const walls = new Buf(), roof = new Buf(), pave', 'const walls = new Buf(); detail(walls, c.fin); const roof = new Buf(), pave'],
    ['trees, alsace, pave, cars);\n', 'trees, alsace, pave, cars); if (c.fin) yield;\n'],
    ['        if (c && dist(c) < reach + 100', `        if (c && this.g.rich) { const fin = !this.sobre && dist(c) < (c.fin ? 380 : 220); if (fin !== !!c.fin) { c.fin = fin; if (c.group) c.dirty = true; c.job = undefined; } }
        if (c && dist(c) < reach + 100`],
    // vieille ville de Metz : pavés d'une façade à l'autre, bande de dalles au milieu, ni bordure ni ligne
    ['this.soil.push(soilAt(g.lat - s.z / KZ, g.lon + s.x / this.sx));', "this.soil.push(soilAt(g.lat - s.z / KZ, g.lon + s.x / this.sx) ?? (g.rich && vieuxMetz(g.lat - s.z / KZ, g.lon + s.x / this.sx) ? { col: '#aaa294', half: 0, park: false, vieux: true } as ReturnType<typeof soilAt> : undefined));"],
    ['const soil = this.soil[i];\n', 'const soil = this.soil[i], vieux = !!(soil as { vieux?: boolean } | undefined)?.vieux;\n'],
    ['      if (soil) { // place pavée', `      if (vieux) {
        paves(walls, true).quad(e(a, -HALF, 0.03), e(a, HALF, 0.03), e(b, HALF, 0.03), e(b, -HALF, 0.03), [0, 1, 0]);
        if (Math.max(this.front[0][i], this.front[1][i], this.front[0][i + 1], this.front[1][i + 1]) < 10) slab.color('#968d7f').quad(e(a, -0.62, 0.032), e(a, 0.62, 0.032), e(b, 0.62, 0.032), e(b, -0.62, 0.032), [0, 1, 0], [0, a.d / 1.6, 0.8, a.d / 1.6, 0.8, b.d / 1.6, 0, b.d / 1.6]);
      } else if (soil) { // place pavée`],
    ['          if (low) { asph', `          if (vieux) { paves(walls, false).quad(e(p0, sg * HALF, 0.03), e(p0, sg * (w0 + 1.4), 0.03), e(p1, sg * (w1 + 1.4), 0.03), e(p1, sg * HALF, 0.03), [0, 1, 0]); continue; }
          if (low) { asph`],
    ["asph.color(p.k === 0 ? '#7b7d80' : '#62666b'); strip(asph, h, 0.08);", "if (g.rich && vieuxMetz(g.lat - p.az / KZ, g.lon + p.ax / this.sx)) strip(paves(walls, false), h + 1.2, 0.08); else { asph.color(p.k === 0 ? '#7b7d80' : '#62666b'); strip(asph, h, 0.08); }"],
    ["const n = 32, q = CELL / n; pave.color('#bdb3a3');", "const n = 32, q = CELL / n, cour = g.rich && vieuxMetz(lat, g.lon + ((c.ix + 0.5) * CELL) / this.sx) ? paves(walls, false) : pave.color('#bdb3a3');"],
    ['pave.quad(A, B, D, E, [0, 1, 0], [A[0] / 4', 'cour.quad(A, B, D, E, [0, 1, 0], [A[0] / 4'],
    ['if (g.rich && b.min < 34 && bays >= 1', 'if (!relief && g.rich && b.min < 34 && bays >= 1'],
    ['for (const e of [add(walls, M.walls), add(roof, M.roof)]) if (e) e.castShadow = true;', 'for (const e of [add(walls, M.walls), add(roof, M.roof)]) if (e) e.castShadow = true;\n    for (const [B, m] of volumes(walls)) { yield; const e = add(B, m); if (e) e.castShadow = true; }'],
  ],
  landmarks: [
    ["import { weatherize } from './sky';", "import { weatherize } from './sky';\nimport { monument } from '../src/matieres';"],
    // monuments : même pierre photographiée que les façades (ordinateur)
    ['    weatherize(this.stone); weatherize(this.plain);\n', '    if (!small) { monument(this.stone); monument(this.plain); }\n    weatherize(this.stone); weatherize(this.plain);\n'],
    // vus du dehors en plein jour, les vitraux sont sombres
    ["g.addColorStop(0, '#5673a8'); g.addColorStop(0.5, '#665f9a'); g.addColorStop(1, '#40578a');", "g.addColorStop(0, '#4c5868'); g.addColorStop(0.5, '#3f4654'); g.addColorStop(1, '#333b47');"],
    ["['#8aa2e0', '#c25f66', '#e0bd58', '#5fa0ae', '#9a70ba', '#b4cbf0']", "['#5d6f93', '#7c4f56', '#8f7d55', '#50707a', '#645878', '#7f90a5']"],
    ["['#6e7fb0', '#a3555a', '#c2a24a', '#4f7f8a']", "['#46546e', '#5a3d42', '#6b6046', '#3d5259']"],
  ],
  look: [['`./tex/${name}.webp`', '`./decor3d/dist/tex/${name}.webp`'],
    // étalonnage : ombres de contact plus franches, couleurs plus sobres, verts moins acides
    ['- 0.012 * z * 0.3 - 0.01)', '- 0.012 * z - 0.02)'], // sans quoi des bandes sombres barrent la chaussée
    ['1.0 - occ * 0.16', '1.0 - occ * 0.19'], ['0.18 + 0.25 * smoothstep(0.6, 2.0,', '0.08 + 0.25 * smoothstep(0.6, 2.0,'],
    ['c = mix(vec3(l), c, 1.07);', 'c = mix(vec3(l), c, 0.93); { float v = max(0.0, c.g - max(c.r, c.b)); c.g -= v * 0.3; c.r += v * 0.3; c.b += v * 0.08; }'],
  ],
};

export function adapt(name, code) {
  for (const [a, b] of ADAPT[name] ?? []) {
    const n = code.split(a).length - 1;
    if (n !== 1) throw new Error(`velo/${name}.ts a changé : « ${a} » trouvé ${n} fois au lieu d'une. Mettre à jour tools/adapt.mjs.`);
    code = code.replace(a, () => b);
  }
  return code;
}
