# AugCom 1 (référence)

Ce dossier contient la **version 1** d'AugCom (Angular 9), déplacée ici le 14/12/2026 au début de la phase 1 d'AugCom 2.0. Elle sert de **référence en lecture** pour reporter les fonctions une par une dans la nouvelle application (racine du dépôt). Elle n'est ni construite ni testée par la CI, et elle sera supprimée quand toutes ses fonctions auront été reportées.

Description de son code : [docs/developpeur/ARCHITECTURE.md](../docs/developpeur/ARCHITECTURE.md). Version 1 en ligne : `master` jusqu'à la fusion d'AugCom 2.0.

## La lancer en local

Toutes les commandes se lancent **dans ce dossier**. Avec Node 17 ou plus récent :

```bash
cd legacy
export NODE_OPTIONS=--openssl-legacy-provider   # PowerShell : $env:NODE_OPTIONS='--openssl-legacy-provider'
npm install --legacy-peer-deps                   # seulement si node_modules est absent
npx ng serve                                     # http://localhost:4200/
npx ng test --watch=false --progress=false       # 150 tests (Karma)
```

## Pictogrammes

Les images des bibliothèques (`src/assets/libs/`, ~1,6 Go) ne sont plus suivies par Git depuis le 14/12/2026 : elles restent sur le disque des personnes qui les avaient, et seront distribuées dans un paquet à télécharger. Sans elles, la v1 démarre mais n'affiche pas les pictogrammes. Seuls les fichiers CSV de `src/assets/libs/proloquo/` (structure de la grille Proloquo, utilisée par l'import) restent dans le dépôt.
