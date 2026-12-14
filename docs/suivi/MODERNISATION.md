# AugCom 2.0 — suivi de la modernisation

Document de suivi vivant, à mettre à jour à chaque étape. Le diagnostic détaillé (architecture, stockage, problèmes connus) est dans [`CLAUDE.md`](../../CLAUDE.md) ; ce document trace ce qui est **fait**, **vérifié** et **reste à décider**.

Convention : **Fait** (constaté dans le code ou par exécution) / **Hypothèse** / **Risque** / **Décision** / **Question**.

---

## Décisions

- **Décision (14/12/2026)** : AugCom fait peau neuve en version 2.0. Le site est en beta : tout peut être modifié ; la perte de compatibilité des anciennes données (base `saveAugcom`, `.augcom`, `.useraugcom`) et des anciennes grilles est acceptée. On garde le principe de l'existant : CAA hors ligne, grilles et pages, synthèse vocale, sélection par fixation, utilisateurs locaux, imports depuis d'autres logiciels, exports et impression.
- **Décision (14/12/2026)** : une seule application AugCom, développée sur la branche `AddClaudeCodeAugcom` ; la variante AFSR est abandonnée (routes `:lang/…`, `BoardService.AFSR`, `dialog-link-afsr`, appel à l'API GitHub `AFSR/AugCom-AFSR`, templates dupliqués : à retirer ; issue #483). Le build servi sous `/stable/` (aujourd'hui `npm run ligone`) reste nécessaire pour l'hébergement.
- **Décision (14/12/2026)** : prendre en charge tous les navigateurs courants (Chrome, Edge, Firefox, Safari dont iPad) ; plus de blocage par user-agent.
- **Décision (14/12/2026)** : les pictogrammes ne sont plus mis sur GitHub ; ils seront téléchargés séparément. **Fait** : toutes les images de `src/assets/libs/` (52 898 fichiers) sont suivies par Git, y compris `FR_Pictogrammes_couleur` et `FR_Noir_et_blanc_pictogrammes`, présents dans `.gitignore` mais commités avant la règle (rectification : le 14/12/2026 je les avais d'abord crus absents du dépôt). Ce sont des pictogrammes ARASAAC (Sergio Palao, CC BY-NC-SA ; conditions dans `FR_Noir_et_blanc_pictogrammes/_LIRE_CONDITIONS_D_UTILISATION.txt`, le fichier du dossier couleur est vide).
- **Décision (14/12/2026)** : **toutes** les bibliothèques sortent du dépôt (ARASAAC dont `FR_*`, Sclera, Mulberry, ParlerPictos, Font Awesome, Proloquo) et sont distribuées sous forme d'un **paquet à télécharger** (archive figée, avec les licences et les mentions de chaque bibliothèque). L'API ARASAAC (`https://api.arasaac.org/v1/…`, vérifiée le 14/12/2026) peut servir à construire ce paquet.
- **Décision (14/12/2026)** : licence du code = celle de GazePlay-Eval, **GNU GPL v3** (déjà celle d'AugCom). Remarque : la copie modernisée de GazePlay-Eval (`Documents\Tests\GazePlay-Eval`) n'a plus de fichier `LICENSE`, l'ancienne (`GazePlayEvalForm`) en a un.
- **Décision (14/12/2026)** : déploiement manuel conservé — l'archive du build de production (aujourd'hui `AugComLigone.zip`, publiée par `release.yml`) est envoyée sur le serveur de `lig-augcom.imag.fr`, décompressée et placée à son emplacement. La 2.0 doit continuer à produire une archive prête à décompresser (pictogrammes compris ou à côté, à définir).
- **Décision (14/12/2026)** : toutes les fonctions sont gardées (imports Speak For Yourself / TD Snap, LifeCompanion, Proloquo ; exports PDF, `.xlsx`, impression).
- **Décision (14/12/2026)** : services distants gardés si possible (DBnary, reconnaissance vocale), avec un fonctionnement dégradé propre sans réseau ou sans prise en charge par le navigateur.
- **Décision (14/12/2026)** : hébergement inchangé (`https://lig-augcom.imag.fr/stable`) ; site de présentation `gh-pages` maintenu.
- **Décision (14/12/2026)** : phase 1 par un nouveau socle Angular 21, dans lequel les fonctions sont reportées une par une.
- **Décision (14/12/2026)** : modèle de modernisation = GazePlay-Eval (Angular 21 standalone et signals, système de design par jetons, traduction FR/EN avec contrôle de parité, cible WCAG 2.2 AA, Vitest + E2E, CI, `CLAUDE.md` tenu à jour).

## 1. État de référence (14/12/2026)

- Branche `AddClaudeCodeAugcom` @ `6e8f37f8` (= `master`, dernier commit du 20/05/2025).
- Environnement : Windows 11, Node 22.17.0, npm 10.9.2, Chrome 159.
- Dépendances installées (`node_modules` présent, installé en septembre 2024) ; non réinstallées.
- **Fait** : `npx ng build` échoue avec `ERR_OSSL_EVP_UNSUPPORTED` (webpack 4 sous Node 22) ; réussit avec `NODE_OPTIONS=--openssl-legacy-provider` (avertissements CSS seulement). Bundle principal de développement : 6,1 Mo.
- **Fait** : `npx ng test --watch=false --progress=false` (avec la même option) : **150/150** réussis, Chrome Headless 159. Ce sont presque tous des tests de création.
- **Fait** : dépôt de 1,24 Go (pack Git), 53 469 fichiers suivis dont 52 898 pictogrammes dans `src/assets/libs/`.
- **Fait** : CI GitHub sous Node 10 (`nodejs.yml`), publication d'une préversion à chaque push sur `master` (`release.yml`), `.travis.yml` obsolète.
- Non vérifié : `npm run ligone`, `ng e2e` (Protractor), `ng lint`, `npm audit`, comportement à l'écran.

## 2. Phase 0 — Socle de travail (TERMINÉE le 14/12/2026)

**Objectif.** Pouvoir travailler sur le projet sans redécouvrir son fonctionnement à chaque fois.

**Fait :**
- `CLAUDE.md` : projet, pile, architecture, stockage, problèmes connus, commandes vérifiées, opérations sensibles, conventions pour AugCom 2.0, feuille de route.
- `docs/` : `developpeur/` (architecture, base de données, site de présentation), `utilisateur/` (générer une grille), `suivi/` (ce document) ; index dans `docs/README.md`.
- Tutoriels de la racine déplacés dans `docs/` et corrigés : `DATABASE(FR|EN).md` → `developpeur/BASE-DE-DONNEES-FR.md` / `DATABASE-EN.md` (exemples de code inversés entre « créer une table » et « ajouter des données »), `GENERATEGRID(FR|EN).md` → `utilisateur/GENERER-UNE-GRILLE-FR.md` / `GRID-GENERATOR-EN.md` (image anglaise `fillChampsEN.png` introuvable : le fichier s'appelle `fillChampEN.png` ; messages d'erreur alignés sur l'application), `WEBSITE(-FR).md` → `developpeur/SITE-WEB-FR.md` / `WEBSITE-EN.md` (`masterhead.html` → `masthead.html`, `en/_pages` → `fr/_pages`).
- `README.md` réécrit en français (présentation, installation, commandes vérifiées, documentation, contribution).

**Non fait volontairement.** Pas de tests de caractérisation des anciens formats : la compatibilité n'est plus requise.

**Risque.** Le site de présentation (`gh-pages`) renvoie vers les anciens emplacements `DATABASE(FR).md` et `GENERATEGRID(FR).md` de `master` : liens à corriger sur `gh-pages` (voir `docs/developpeur/SITE-WEB-FR.md`).

## 3. Phase 1 — Outillage (socle en place le 14/12/2026)

**Objectif.** Un socle moderne, testé et construit par la CI, dans lequel les fonctions de la v1 seront reportées une par une.

**Fait :**
- **Décision** : Angular 21.2 (et non 22.3, sortie entre-temps) : la 22 exige Node ≥ 22.22.3 (poste : 22.17.0) et TypeScript 6. Montée à prévoir plus tard.
- v1 déplacée dans `legacy/` (code, configuration, `node_modules`, `dist`) avec `legacy/README.md` ; elle se construit et ses 150 tests passent toujours depuis ce dossier (vérifié le 14/12/2026). `.travis.yml`, `yarn.lock` (vide), `AugCom.iml` et `.github/workflows/nodejs.yml` (Node 10) supprimés.
- Pictogrammes retirés du suivi Git : 52 894 fichiers de `src/assets/libs/` (restés sur le disque, dans `legacy/src/assets/libs/`, ignorés par `.gitignore`). Les 4 CSV de `proloquo/` restent suivis : ce sont des données de l'import Proloquo, pas des images. L'historique Git n'est pas réécrit (question ouverte).
- Nouveau projet à la racine : Angular 21.2, TypeScript 5.9 strict, **sans zone.js**, dépendances de l'application limitées à `@angular/*`, `rxjs`, `tslib` ; structure (lien d'évitement, en-tête, choix de la langue, pied de page), accueil provisoire, page introuvable, traduction FR/EN (`core/i18n`, pipe `t`, test de parité), titre de page traduit (`core/a11y`), jetons `--ac-*` clairs et sombres.
- Tests : Vitest 4 dans Chrome (Playwright, aucun navigateur téléchargé) : 12/12. E2E sans dépendance (pilotes de GazePlay-Eval) : 9/9 dans Chrome 159, Edge 159, Firefox 158.
- Build de production : 225 Ko initiaux (61 Ko transférés), contre 6,1 Mo pour le bundle de développement de la v1. `npm run build:stable` produit `<base href="/stable/">`.
- CI (`.github/workflows/ci.yml`) : `npm ci`, build, tests unitaires, E2E Chrome et Firefox, `npm audit --omit=dev --audit-level=critical`. Publication (`release.yml`) : sur `master` ou à la demande, `AugCom.zip` (build `/stable/`, fichiers à la racine de l'archive) en préversion `v2.0.0-build.<n>`, avec `gh` (plus d'action tierce). Ni l'une ni l'autre n'ont encore tourné sur GitHub (branche non poussée).
- `npm audit --omit=dev` : 0 vulnérabilité. `npm audit` complet : 15 alertes dans les outils de la CLI Angular (`tar`, `glob`, `minimatch`, `css-what`), non corrigibles sans casser la CLI ; non livrées dans l'application.

**Risque** : sous Git Bash (Windows), `npx ng build --base-href /stable/` donne `C:/Program Files/Git/stable/` (conversion des chemins) ; passer par `npm run build:stable`.

**Changement pour le déploiement** : l'ancienne archive contenait un dossier `AugCom/` ; `AugCom.zip` contient directement `index.html` et les fichiers.

**Reste à faire en phase 1** : voir la CI tourner sur GitHub (après un push).

## 4. Phases suivantes (à valider une par une)

| Phase | Contenu | État |
|---|---|---|
| 1. Outillage | socle Angular 21, Vitest, E2E, CI, archive de déploiement, v1 dans `legacy/` | socle en place (voir §3) |
| 2. Données | nouveau modèle typé, couche IndexedDB unique, sauvegarde automatique, nouveau `.augcom` versionné | à faire |
| 3. Interface | système de design par jetons, thèmes, priorité tablette, un seul système de style | à faire |
| 4. Accessibilité | clavier, grandes cibles, fixation fiabilisée, `docs/ACCESSIBILITE.md` | à faire |
| 5. Traduction | dictionnaires `fr`/`en` typés, test de parité, langue de la synthèse vocale | à faire |
| 6. Performance et PWA | index chargés à la demande, Web Worker, manifest, hors ligne, pictogrammes hors du dépôt, licences | à faire |
| 7. Documentation utilisateur | guide et lexique dans l'application, site de présentation | à faire |

## 5. Questions ouvertes

Les questions du 14/12/2026 ont reçu une réponse (voir Décisions). Restent :
- **Question** : réécrire l'historique Git pour réduire le dépôt (1,24 Go) ? Retirer les images dans un commit ne fait pas baisser la taille d'un clone ; seule une réécriture de l'historique (ex. `git filter-repo`) le fait, mais elle oblige chaque personne ayant un clone ou un fork à repartir d'un nouveau clone.
- **Question** : où héberger le paquet de pictogrammes (pièce jointe d'une release GitHub, serveur `lig-augcom.imag.fr`…) et comment l'application le trouve (dossier attendu à côté du build, téléchargement au premier lancement…) ? À trancher en phase 6, ou dès la phase 1 si la CI en a besoin.

## 6. Licence des pictogrammes ARASAAC (étude du 14/12/2026)

**Fait** : les conditions jointes aux pictogrammes (`_LIRE_CONDITIONS_D_UTILISATION.txt`) et celles de l'Aula Abierta d'ARASAAC (<https://aulaabierta.arasaac.org/en/terms-of-use>, renvoi vers CC BY-NC-SA 4.0) indiquent : propriété du Gouvernement d'Aragon, auteur Sergio Palao, licence Creative Commons BY-NC-SA ; usage non commercial ; source, auteur et licence cités ; œuvres dérivées sous la même licence. La page officielle `https://arasaac.org/terms-of-use` n'a pas pu être lue (contenu chargé en JavaScript).

**Déduit** (pas un avis juridique) : AugCom peut utiliser les pictogrammes ARASAAC.
- Code (GPL v3) et pictogrammes (CC BY-NC-SA) restent deux œuvres distinctes, chacune sous sa licence. Téléchargés à part, les pictogrammes ne sont pas dans le dépôt de code, ce qui rend la séparation nette.
- À faire dans l'application : une mention visible (page « À propos » ou « Crédits », et dans les exports PDF/impressions qui contiennent des pictogrammes), par exemple : « Pictogrammes : Sergio Palao. Origine : ARASAAC (https://arasaac.org). Licence : CC BY-NC-SA. Propriété : Gouvernement d'Aragon (Espagne). »
- Les grilles partagées et les pictogrammes modifiés (couleur, recadrage) restent sous CC BY-NC-SA.
- La GPL permet à un tiers de vendre AugCom ; il ne pourrait pas vendre les pictogrammes avec. AugCom étant gratuit, la restriction « non commercial » ne gêne pas le projet.
- Autres bibliothèques à vérifier de la même façon avant de les distribuer : Sclera (CC BY-NC annoncée), Mulberry (CC BY-SA, `LICENSE.txt` présent), ParlerPictos, Font Awesome.

**Recommandé** : confirmer auprès d'ARASAAC (<https://aulaabierta.arasaac.org/en/contact_us>) l'usage dans une application libre GPL et la version exacte de la licence.

## 7. Anomalies relevées en route (non corrigées)

- **Fait** : `TileComponent.action`, retour à la page précédente par un dossier : `pathTab.slice(0, length - 1)` utilise `length` global (`window.length`, nombre de cadres, 0 en général) au lieu de `pathTab.length` ; le résultat n'est juste que par hasard (`slice(0, -1)`).
- **Fait** : `DATABASE(FR|EN).md` montrait le code de création de table sous « ajouter des données » et inversement (corrigé dans `docs/`).
- **Fait** : les modifications de l'utilisateur par défaut (id `1`) ne sont jamais enregistrées (`IndexeddbaccessService.update()` / `updateConfig()`).
- **Hypothèse** : `BoardService.resetBoard()` ne réinitialise pas une grille modifiée en place (même objet `Board`). À vérifier à l'écran.
