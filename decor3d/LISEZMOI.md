# Décor 3D

Le mode « 🏙️ Décor 3D » de l'appli reprend le monde 3D de [Vélo Maison](https://github.com/bixy57/V-lo-home) : vraies rues,
bâtiments, relief et photos aériennes de l'IGN, arbres, monuments. L'appli ne charge ce dossier que si on choisit ce mode.

| Dossier | Contenu |
| --- | --- |
| `velo/` | fichiers recopiés de V-lo-home, **à ne pas modifier ici** (commit d'origine dans `velo/SOURCE.txt`) |
| `src/runner3d.ts`, `runnerpose.ts` | le coureur et sa foulée, à la place du cycliste |
| `src/runnerbody.ts` | corps du coureur, produit par `npm run sculpte` |
| `src/decor.ts` | lien avec l'appli : tracé, distance, vitesse, fantôme, vues |
| `tools/adapt.mjs` | retouches faites à la fabrication (caméra plus basse, coureurs en face…) |
| `dist/` | ce que le site sert : `decor.js`, matières, tracés des parcours |

## Reprendre les nouveautés de Vélo Maison (Metz, Marly, Cuvry…)

    cd decor3d
    npm install
    git clone --depth 1 https://github.com/bixy57/V-lo-home /tmp/V-lo-home
    npm run synchro -- /tmp/V-lo-home
    npm run build

Si une ligne visée par `tools/adapt.mjs` a changé là-bas, la fabrication s'arrête et dit laquelle.
`npm run build` inscrit aussi la version dans `index.html` (`DECOR_VERSION`) : les deux sont à envoyer ensemble.

## Tracés

`dist/parcours.json` contient les tracés des parcours Cuvry et Moselle calés sur les rues (OpenStreetMap, à pied), sans les
allers-retours dus aux points de passage approximatifs. Ce ne sont pas les tracés officiels des courses. L'appli les coupe ou les
prolonge pour tomber sur la distance officielle : un mètre sur le tapis fait un mètre dans le décor.

## Sources

IGN (BD TOPO, RGE ALTI, BD ORTHO, LiDAR HD), © contributeurs OpenStreetMap, relief Mapzen, photos de rue Panoramax, matières Poly Haven (CC0).

Les parcours marqués `trace: true` dans `index.html` (groupe « Mes parcours ») ont leur tracé complet dans `parcours.json`,
non recalé. Les GPX importés et ceux de Vélo Maison restent dans le navigateur (IndexedDB) : ne jamais en ajouter ici.
