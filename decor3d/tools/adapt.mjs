// Retouches appliquées aux fichiers de Vélo Maison pendant la fabrication : on court au lieu de rouler.
// Les fichiers de velo/ restent identiques à l'original. Si une ligne visée a changé là-bas, la fabrication s'arrête et dit laquelle.
export const ADAPT = {
  world3d: [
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
  look: [['`./tex/${name}.webp`', '`./decor3d/dist/tex/${name}.webp`']],
};

export function adapt(name, code) {
  for (const [a, b] of ADAPT[name] ?? []) {
    const n = code.split(a).length - 1;
    if (n !== 1) throw new Error(`velo/${name}.ts a changé : « ${a} » trouvé ${n} fois au lieu d'une. Mettre à jour tools/adapt.mjs.`);
    code = code.replace(a, () => b);
  }
  return code;
}
