# Paquet de pictogrammes et fonctionnement hors ligne (AugCom 2.0)

## Principe

Les pictogrammes ne sont **pas** dans le dépôt GitHub ni dans l'archive `AugCom.zip` : ils forment un **paquet** séparé (≈ 1,7 Go pour les 8 bibliothèques de la v1), à décompresser à côté d'AugCom. Sans paquet, AugCom fonctionne : les cases s'affichent avec leur texte seul, et la page « À propos » explique comment installer le paquet.

```
<site>/stable/
  index.html, *.js, *.css, sw.js, manifest.webmanifest, icons/…   ← AugCom.zip
  pictogrammes/                                                    ← paquet
    catalogue.json            bibliothèques, licences, mentions (PictogramCatalog)
    LICENCES.md               licences lisibles par un humain
    <bibliothèque>/index.json mots-clés de chaque image (PictogramIndex), chargé à la demande
    <bibliothèque>/<chemin>   images
```

Dans une grille, une image de bibliothèque est `{kind: 'library', library: '<bibliothèque>', path: '<chemin>'}` et s'affiche depuis `pictogrammes/<bibliothèque>/<chemin>` (`ImageUrlService`).

## Construire le paquet

```bash
node scripts/pictogrammes/build-pack.mjs --dry-run              # bilan sans rien écrire
node scripts/pictogrammes/build-pack.mjs                        # tout → dist/paquet-pictogrammes/pictogrammes
node scripts/pictogrammes/build-pack.mjs --libs mulberry-symbols --out public/pictogrammes   # développement
```

- Sources, hors du dépôt : dossier `AugCom-pictogrammes` (par défaut `../../AugCom-pictogrammes`, soit `Documents/AugCom-pictogrammes` sur le poste de développement ; autre emplacement avec `--source`), avec `libs/<bibliothèque>/` et les index JSON de la v1. Sans ce dossier, le retrouver dans l'historique (`src/assets/` du commit `6e8f37f8`, sauf 3 373 fichiers qui y sont vides : `FR_Pictogrammes_couleur` au commit `b2b89d14e`, licence de `mulberry-symbols` au commit `2635db6ab^`). Bibliothèques décrites dans `scripts/pictogrammes/libraries.json` (dossier, type d'index, nom, licence, mention, usage commercial).
- Types d'index repris : `dictionary` (format LifeCompanion : `images[{id, nm, kws}]`, fichier `<id>.png`), `word-list` (`FR_*` : nom de fichier = mot), `mulberry-svg` (`symbol-info.json` en anglais ; mots-clés français repris de l'index LifeCompanion, rangé dans le même ordre, chaque paire vérifiée par le nom anglais).
- Seules les images présentes à la fois dans l'index et sur le disque sont reprises ; les doublons d'index sont fusionnés. Les fichiers vides (0 octet) sont ignorés. Bilan du 16/12/2026 : 52 856 images, 1 675 Mo (50 386 images, 1 621 Mo sans Parler Pictos) ; aucun fichier vide ; 27 images ARASAAC indexées absentes du disque ; 272 doublons dans Parler Pictos.
- Une image déjà copiée (même taille) n'est pas recopiée.
- Pour distribuer : compresser le dossier `pictogrammes/` en `.zip`. Licences vérifiées le 16/12/2026 (`docs/suivi/MODERNISATION.md` § 6). **[à faire]** Parler Pictos reste marquée `toConfirm` (le script le rappelle) : sans accord du RÉCIT, la laisser hors du paquet publié avec `--libs`.
- **[qualité]** les mots-clés français des index LifeCompanion sont souvent des traductions automatiques (« A » → « une », « lower case » → « un boîtier inférieur ») : repris tels quels, à corriger à la source si besoin.

## Mettre en ligne sous `/stable/`

Deux archives, à décompresser **dans le même dossier** `/stable/` du serveur :

1. `AugCom.zip` (application, environ 1 Mo) : `index.html` et les fichiers, directement à la racine de l'archive ;
2. `AugCom-pictogrammes.zip` (environ 1,7 Go, à envoyer une seule fois) : contient le dossier `pictogrammes/`.

À chaque nouvelle version d'AugCom, ne remplacer que les fichiers de l'application et **garder le dossier `pictogrammes/`**. Prévoir environ 4 Go libres pendant la décompression. Les noms de fichiers ont des accents (UTF-8) : après l'envoi, contrôler une image, par exemple `/stable/pictogrammes/FR_Pictogrammes_couleur/école.png`. Le site doit être en HTTPS, sinon le navigateur refuse le mode hors ligne.

**Essai local du 16/12/2026** (Chrome, serveur qui ne répond que sous `/stable/`, paquet de 7 bibliothèques sans Parler Pictos, 50 386 images) : 9 pages, recherche dans toutes les bibliothèques, noms accentués, import d'un `.lcc` (1 763 cases illustrées sur 1 788, les images de Parler Pictos manquant), grille importée utilisable sans réseau ; aucune image cassée, aucune 404, aucune requête hors de `/stable/`. Premier affichage : environ 2,3 Mo non compressés. Non vérifié sur le vrai serveur.

## Recherche

`PictogramService` lit `catalogue.json` à la première demande, puis cherche dans un **Web Worker** (`pictogram-search.worker.ts`) qui télécharge et garde les index : rien n'est chargé au démarrage, la frappe reste fluide. Sans Web Worker, la recherche se fait sur le fil principal. Pertinence (`pictogram-search.ts`) : mot identique, début du mot-clé, début d'un mot du mot-clé, contient (≥ 3 lettres), faute de frappe (distance de Damerau ≤ 1, ≤ 2 à partir de 7 lettres) ; sans accents ni majuscules ; dans la langue de l'interface (toutes les langues si la bibliothèque n'a pas celle-là). La page « À propos » permet d'essayer ; l'éditeur de grilles s'en servira.

## Hors ligne et installation (PWA)

- `public/manifest.webmanifest` + `public/icons/` (192, 512, maskable, Apple) : AugCom s'installe comme une application (Chrome, Edge, Android, iPad « Sur l'écran d'accueil »).
- `npm run build` et `npm run build:stable` lancent `scripts/generate-service-worker.mjs`, qui écrit `sw.js` d'après `scripts/service-worker.template.js` : liste de tous les fichiers du build et version (empreinte de leur contenu). **Ne jamais modifier `sw.js` dans `dist/`.**
- Stratégies : fichiers de l'application mis en cache à l'installation (cache `augcom-app-<version>`, les anciens sont supprimés) ; navigations réseau d'abord ; images de pictogrammes en cache à leur premier affichage (cache `augcom-pictogrammes`, gardé d'une version à l'autre) ; `catalogue.json` et index réseau d'abord. Hors ligne, une image jamais vue répond 504 (la case garde son texte).
- `OfflineService` enregistre `sw.js` (sauf en développement : `ng serve`, tests) et expose l'état ; `PictogramPrefetchService` met en cache en arrière-plan les pictogrammes de toute la grille ouverte (pages jamais visitées comprises).
- Nouvelle version déployée : installée en arrière-plan, active au chargement suivant (`skipWaiting` + `clients.claim`).
- Contrôlé par l'E2E (Chrome, Edge, Firefox) : manifeste et icônes, service worker actif, rechargement **sans réseau** (application, page chargée à la demande, pictogramme déjà vu), recherche dans le worker avec un mini-paquet d'essai (`e2e/fixtures/pictogrammes/`, servi quand le build n'a pas de paquet).
