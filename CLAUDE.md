# CLAUDE.md — AugCom

Guide de travail pour Claude Code. Légende : **[actuel]** = fonctionnement en place (version 1, beta) · **[risque]** = problème ou point de vigilance connu · **[futur]** = objectif d'AugCom 2.0, non réalisé.

## Projet
AugCom est une application web progressive (PWA) de **communication alternative et améliorée (CAA)**, 100 % côté client (aucun serveur) : grilles de pictogrammes organisées en pages et dossiers, barre de phrase lue par la synthèse vocale, formes alternatives (conjugaison, genre et nombre), sélection au clic, à l'appui long, au double clic ou **par fixation (dwell, pour l'oculomètre)**, plusieurs utilisateurs locaux, imports depuis d'autres logiciels de CAA, exports et impression. Projet du groupe InterAACtion (dépôt `InteraactionGroup/AugCom`).

**AugCom 2.0 (décision du 14/12/2026)** : l'application fait peau neuve. Le site est en beta : **tout peut être modifié**, y compris le modèle de données, la base IndexedDB et le format des sauvegardes ; il est accepté que les anciennes données et grilles ne soient plus compatibles. Seul le **principe de l'existant** est à garder (CAA hors ligne, grilles et pages, synthèse vocale, sélection par fixation, utilisateurs locaux, imports tiers, exports). Modèle à suivre : GazePlay-Eval (`C:\Users\arrig\Documents\Tests\GazePlay-Eval`, son `CLAUDE.md`), modernisé de la même façon.

Langue du projet : interface en français par défaut (anglais disponible) ; documentation, commentaires de commit et nouveaux tests en français.

## Pile [actuel]
- Angular **9.1** (NgModule unique `app.module.ts`, `*ngIf`/`*ngFor`, routage par hash), TypeScript **3.8**, RxJS 6, zone.js 0.10. AOT désactivé en développement.
- Styles : Bootstrap 4 (+ son JS et jQuery en scripts globaux), deux thèmes Angular Material préconstruits chargés en même temps (`indigo-pink` et `purple-green`), Tailwind 1 (configuration vide), **Fomantic UI depuis un CDN** (`keyboard.component.html`, `user-page.component.html`), `src/styles.css` et un `.css` par composant.
- Scripts globaux (`angular.json`) : jQuery, Bootstrap JS, `src/assets/js/sql.js` (lecture des `.spb/.sps`), `annyang.min.js` (reconnaissance vocale).
- Bibliothèques : angular-gridster2 (grille et édition), ng2-dragula, ng2-img-max, jspdf, html2canvas, html-to-image, docx, xlsx, jszip, file-saver, ngx-xml2json, angular2-uuid, ng-connection-service.
- Tests : Karma + Jasmine (ChromeHeadless), Protractor (`e2e/`, jamais exécuté en CI), tslint + codelyzer.
- PWA : `@angular/service-worker` (`ngsw-config.json`) en production.

## Architecture [actuel]
- Entrée : `src/main.ts` → `AppModule` → `AppComponent` (`app.component.*`) : détection du navigateur par user-agent ; **Firefox et Safari sont bloqués** par un message en anglais (bouton « continuer à vos risques ») ; sinon `app-main`, `app-dwell-cursor`, `app-popup`.
- Routes (`app-routing.module.ts`, hash) : `logging` (choix de l'utilisateur, page d'accueil), `keyboard` (grille de communication), `edit`, `generatorGrid`, `settings`, `account`, `share` (import), `print`, `loading`. Chaque route existe aussi préfixée par `:lang/` (variante AFSR, sans `AuthGuardService`) ; `:lang/connect/:id` charge directement un utilisateur. `AuthGuardService` n'est pas une authentification : il vérifie la clé `logged` du `localStorage`. `PendingChangesGuard` sur `edit`.
- `src/app/components/` : 67 composants, tous déclarés dans `app.module.ts`. Principaux :
  - `keyboard` (page de communication : `usertoolbar`, `dialogbar` = barre de phrase, `layout` → `tile` = case, `snap-bar`), `alternative-forms` (formes d'un mot, choix d'image), `dwell-cursor` (indicateur de fixation) ;
  - `edition` (édition d'une case : texte, image, couleurs, interactions), `image-selection-page`, `generator-grid` (génération d'une grille depuis une liste de mots) ;
  - `account` + `account-menu` (menu des paramètres : compte, sauvegardes, apparence, palettes, visualisation, langue, grammaire, import, export, impression…) avec leurs sous-composants (`application-theme`, `pictogram-style`, `palettes`, `grid-format-management`, `page-title-management`, `exportStyle`, `saves`, `reset-*`…) ;
  - `import` (`.augcom`), `import-user` (`.useraugcom`), `spb2aug` (Speak For Yourself / TD Snap `.spb .sps`, via sql.js), `life-companion2aug` (LifeCompanion `.lcc`, XML) ; `export` (`.augcom`, utilisateur, PDF, `.xlsx`), `print` ;
  - une vingtaine de boîtes de dialogue `dialog-*` (Material `MatDialog`).
- `src/app/services/` : 28 services `providedIn: 'root'`, aux propriétés publiques modifiées directement par les composants (pas de flux de données unidirectionnel). Les plus importants :
  - `board.service.ts` (673 lignes) : grille courante (`board: Grid`), chemin courant (`currentPath`, ex. `#HOME.page2`), libellés selon la conjugaison et l'accord ; injecté presque partout ;
  - `indexeddbaccess.service.ts` : toute la persistance (voir Stockage) ;
  - `configuration.service.ts` : préférences sous forme de constantes `DEFAULT_*` / `*_VALUE` (langue, temps de fixation, appui long, voix, couleurs, tailles, en-tête et pied de page d'export) ;
  - `multilinguism.service.ts` : traduction FR/EN depuis `src/assets/multilinguism.json` (386 entrées, recherche linéaire à chaque appel, `[UNTRANSLATED] <id>` si absent) ;
  - `historic.service.ts` (synthèse vocale Web Speech API), `voice-recognition.service.ts` (annyang), `dwell-cursor.service.ts`, `edition.service.ts`, `layout.service.ts`, `palette.service.ts`, `print.service.ts`, `export-manager.service.ts`, `search-picto-in-library.service.ts` (recherche avec distance de Levenshtein dans les index JSON), `dbnary.service.ts` (formes des mots via le service SPARQL distant `kaiko.getalp.org`), `proloquoParser.ts`, `speakForYourselfParser.ts`.
- Modèle (`src/app/types.ts`) : `Grid` (métadonnées, `NumberOfCols/Rows`, `ElementList`, `ImageList`, `PageList`) ; `GridElement` (position `x/y/cols/rows` gridster, `Type` `'empty' | 'button' | FolderGoTo`, `PartOfSpeech`, `style`, `ElementFormsList` = formes, `InteractionsList` = interactions `click`/`longPress`/`doubleClick` → actions `display`/`say`/`otherforms`/`backFromVariant`/`back`/`backHome`/`pronomChangeInfo`/`turnupvolume`/`turndownvolume`/`mute`, exécutées par `TileComponent.action`) ; `Page` ; `User` (`id`, `name`, `base64image`, `gridsID`) ; `Configuration`. `GridElementGenerated` est une copie quasi identique de `GridElement`. Grille par défaut : `src/app/data/ExempleOfBoard.ts`.
- Pictogrammes (`src/assets/`) : index JSON (`arasaac*.json`, `sclera.json`, `mulberry-symbols-lcc.json`, `parlerpictos.json`, `symbol-info.json`, `fontawesome.json`…) **importés dans le bundle** ; images dans `src/assets/libs/<bibliothèque>/`, **toutes suivies par Git** (52 898 fichiers) : `FR_Pictogrammes_couleur` (13 102) et `FR_Noir_et_blanc_pictogrammes` (11 238), ~1 Go, pictogrammes **ARASAAC** nommés en français (auteur Sergio Palao, CC BY-NC-SA, conditions dans `FR_Noir_et_blanc_pictogrammes/_LIRE_CONDITIONS_D_UTILISATION.txt`, le fichier du dossier couleur est vide ; utilisés par `alternative-forms` et `generator-grid`) ; `arasaac` (7 142, noms hachés), `sclera` (11 549), `mulberry-symbols` (3 441, `LICENSE.txt`), `mulberry-symbols-lcc` (3 433), `parlerpictos` (2 470), `fontawesome` (519), `proloquo` (4 CSV). Les deux dossiers `FR_*` figurent dans `.gitignore`, mais ils ont été commités avant : la règle ne s'applique pas à eux. **Décision du 14/12/2026 : les pictogrammes sortent du dépôt GitHub et seront téléchargés séparément** (voir feuille de route, phase 6).
- Variante **AFSR / Ligone** : `BoardService.AFSR`, routes `:lang/…`, `dialog-link-afsr`, vérification de version via l'API GitHub `AFSR/AugCom-AFSR` ; build `npm run ligone` (`--base-href /stable/`). **Abandonnée (décision du 14/12/2026)** : AugCom 2.0 est une seule application, développée sur cette branche ; tout le code AFSR (routes `:lang/…`, `BoardService.AFSR`, `dialog-link-afsr`, appel à l'API GitHub, templates dupliqués) est à retirer, mais l'application reste servie sous `/stable/` sur `lig-augcom.imag.fr`.
- Site de présentation : branche `gh-pages` (Jekyll), publié sur https://interaactiongroup.github.io/AugCom/, distinct de l'application (https://lig-augcom.imag.fr/stable) ; voir `docs/developpeur/SITE-WEB-FR.md`. Ses pages « Développeurs » renvoient encore vers les anciens tutoriels de la racine (déplacés dans `docs/` le 14/12/2026).

## Documentation
- `README.md` (français) : présentation, installation, commandes, contribution.
- `docs/README.md` : index. `docs/developpeur/` (`ARCHITECTURE.md` = carte détaillée du code v1, `BASE-DE-DONNEES-FR.md`, `SITE-WEB-FR.md`, versions `-EN`), `docs/utilisateur/` (tutoriels, FR et EN), `docs/suivi/MODERNISATION.md` (journal d'AugCom 2.0 : décisions, phases, questions ouvertes, anomalies relevées — **à mettre à jour à chaque étape**, avec ce fichier).
- Documentation en français ; les documents décrivant la version 1 le signalent en tête. Captures des tutoriels : `src/assets/tuto/` (certaines servent aussi à `dialog-help`, ne pas les déplacer sans adapter le composant).

## Stockage local [actuel]
- **IndexedDB `saveAugcom` v1** (`indexeddbaccess.service.ts`), base rouverte à chaque opération, callbacks, erreurs par `alert()`, aucune migration :
  - `UserList` : clé `1` → tableau de `User` ;
  - `Grid` : clé = id de grille (`gridsID` de l'utilisateur ; `1` = grille par défaut) → `Grid` complète (images en base64 incluses) ;
  - `Palette` et `Configuration` : clé = id de l'utilisateur.
- **localStorage** : `logged` (id de l'utilisateur connecté), `name`, `image` (photo en base64).
- Fichiers : `.augcom` (sauvegarde ou pages exportées), `.useraugcom` (utilisateur).
- **[risque]** les modifications de l'« Utilisateur par défaut » (id `1`) ne sont jamais enregistrées : `update()` et `updateConfig()` l'excluent ; elles sont perdues au rechargement (lié à l'issue #475).
- **[risque]** `BoardService.resetBoard()` réassigne l'objet `Board` importé, qui a pu être modifié en place : la réinitialisation peut ne rien réinitialiser (non vérifié).
- **[risque]** plusieurs transactions sont lancées sans attendre leur fin ni gérer leurs erreurs ; la photo de l'utilisateur en `localStorage` peut dépasser le quota.

## Problèmes connus [risque]
- **Build impossible avec Node 22 sans option** : `ERR_OSSL_EVP_UNSUPPORTED` (webpack 4). Contournement vérifié : `NODE_OPTIONS=--openssl-legacy-provider`. Installation : `npm install --legacy-peer-deps` (README, issue #364).
- CI obsolète : `.github/workflows/nodejs.yml` et `release.yml` sous **Node 10** ; `release.yml` publie une préversion à chaque push sur `master` (et `npm run build --prod` passe `--prod` à npm, pas à `ng`) ; `.travis.yml` mort.
- Dépendances à retirer : `http` (`0.0.1-security`, paquet vide de remplacement d'un paquet malveillant), `boostrap` (faute de frappe, paquet tiers), `save`, `snackbar` ; `xlsx` 0.18.5 (vulnérabilités connues, SheetJS n'est plus publié sur npm) ; doublon `html2canvas` / `html-to-image`.
- Fomantic UI chargé depuis un CDN : casse le hors ligne de la PWA et appelle un tiers. Autres appels distants : `kaiko.getalp.org` (DBnary), `api.github.com`, images hébergées chez shareicon et freeimages.
- `src/index.html` : `<link rel="manifest">` pointe vers un PNG (installation PWA cassée), `lang="en"` alors que l'interface est en français par défaut.
- Dépôt de **1,24 Go** à cause des pictogrammes ; bundle principal de développement ≈ 6 Mo (index JSON importés), budget relevé à 10 Mo.
- Qualité (relevé du 14/12/2026, hors tests) : 52 `console.log` (dont le user-agent), 14 `alert()`, 13 accès DOM directs, 67 `: any`, 79 styles inline, 56 `(click)` sur `div/span/img` (inaccessibles au clavier), 41 attributs `aria-*`/`alt` seulement, 20 ternaires `=== 'FR' ?` au lieu de la traduction ; blocs AFSR et non-AFSR dupliqués dans les templates.
- Tests : 150 tests, presque tous « should be created » ; aucune vérification de comportement, ni des imports/exports.
- Licences des pictogrammes (ARASAAC CC BY-NC-SA, Sclera CC BY-NC, Mulberry CC BY-SA…) : attribution non affichée dans l'application (obligatoire pour ARASAAC : auteur, provenance, licence).
- Issues ouvertes notables : #453 (mise à jour d'Angular), #475 (sauvegarde automatique), #403 (CSS), #297 (langue de la synthèse vocale), #483 (version AFSR, abandonnée), #476 (pictos anglais non trouvés, corrigé par la PR #485).

## Commandes
**Vérification ordinaire** (n'écrivent que des artefacts : `dist/`, `coverage/`, ou un dossier temporaire) — avec Node 22, définir d'abord `NODE_OPTIONS=--openssl-legacy-provider` (Bash : `export NODE_OPTIONS=--openssl-legacy-provider` ; PowerShell : `$env:NODE_OPTIONS='--openssl-legacy-provider'`) :
- `npx ng build` — build de développement. Vérifié le 14/12/2026 (Node 22.17, npm 10.9) : réussi (avertissements CSS seulement) ; sans `NODE_OPTIONS` : échec `ERR_OSSL_EVP_UNSUPPORTED`. Pour ne pas toucher `dist/` : `--output-path <dossier temporaire>`.
- `npx ng test --watch=false --progress=false` — Karma, ChromeHeadless (Chrome installé). Vérifié le 14/12/2026 : **150/150** réussis (Chrome 159).
- `npm start` (`ng serve`, http://localhost:4200/#/logging).
- `npm run ligone` — build de production pour `/stable/` (non vérifié).
- `ng e2e` (Protractor) : non vérifié, considéré comme hors service.
- `git status` / `git diff` / `git log`.

**Opérations sensibles — accord explicite de l'utilisateur requis** : installation, suppression ou mise à jour de dépendances (`npm install`, `npm ci`, `npm audit fix`), suppression ou déplacement de fichiers (en particulier `src/assets/libs/`), commandes destructrices, manipulation des données du navigateur, changement de branche, commit, push, toute commande touchant l'index Git ou l'historique.

## Conventions
**[actuel]** `.editorconfig` : 2 espaces, quotes simples en TS ; tslint (`ng lint`). Composants NgModule, services `providedIn: 'root'`, nommage anglais du code, JSDoc en anglais sur une partie des fonctions.

**Pour tout nouveau code d'AugCom 2.0 [futur, à appliquer dès la migration]** — mêmes principes que GazePlay-Eval :
- Composants standalone, `@if`/`@for`, signals ; pas de jQuery, pas d'accès DOM direct hors cas justifié, pas de `any` sans raison, pas de `console.log` ni d'`alert()` (messages dans l'interface).
- Aucun texte affiché en dur : clé de traduction dans `fr` **et** `en`, parité vérifiée par un test.
- Styles via des jetons (`--ac-*` ou équivalent) et des classes partagées, thèmes clair / sombre / contraste renforcé ; un seul système de style ; fonctionnement hors ligne : aucune ressource chargée depuis un CDN.
- Accessibilité : vrais `button`/`a`, nom accessible pour les boutons icônes, alternative clavier à tout geste, cibles larges ; cible WCAG 2.2 AA (état à tenir dans `docs/ACCESSIBILITE.md`).
- Persistance par une couche unique (promesses, gestion d'erreur, migrations additives à partir de la base 2.0), testée sur une base temporaire.
- Toute modification de comportement ajoute ou met à jour ses tests ; descriptions de tests en français.

## AugCom 2.0 — feuille de route [futur]
Analyse du 14/12/2026 ; ordre proposé, chaque phase validée par l'utilisateur avant la suivante.
0. **Socle de travail** : ce fichier, `docs/` (développeur, utilisateur, suivi), README. *Terminée le 14/12/2026.*
1. **Outillage** : nouveau socle Angular 21 (standalone, signals), TypeScript 5.9, Node 22, Vitest dans un vrai navigateur, E2E, CI (build, tests, `npm audit`) ; portage des composants un par un ; remplacement des dépendances abandonnées (gridster, dragula, ng2-img-max, tslint, Protractor, xlsx…).
2. **Données** : nouveau modèle typé (fusion `GridElement`/`GridElementGenerated`), couche IndexedDB unique, sauvegarde automatique (utilisateur par défaut compris), sauvegarde/restauration complète en fichier, nouveau format `.augcom` versionné.
3. **Interface** : système de design par jetons, thèmes, priorité tablette, suppression de Bootstrap 4/jQuery/Tailwind/Fomantic et des thèmes Material en double.
4. **Accessibilité** : clavier, grandes cibles, sélection par fixation fiabilisée, éventuellement défilement pour contacteur.
5. **Traduction** : dictionnaires `fr`/`en` typés, pipe, test de parité, fin des ternaires FR/EN, langue de la synthèse vocale suivant celle de l'interface.
6. **Performance et PWA** : index de pictogrammes chargés à la demande, recherche dans un Web Worker, manifest corrigé, vrai hors ligne, pictogrammes hors du dépôt Git (LFS, paquet séparé ou téléchargement), mentions des licences.
7. **Documentation utilisateur** : guide et lexique dans l'application (comme GazePlay-Eval).

**Décisions du 14/12/2026** (détail dans `docs/suivi/MODERNISATION.md`) :
- une seule application : variante AFSR/Ligone abandonnée, tout se fait sur cette branche ;
- tous les navigateurs courants visés (Chrome, Edge, Firefox, Safari dont iPad) : plus de blocage par user-agent ; détecter les fonctions manquantes (synthèse ou reconnaissance vocale) et le signaler ;
- **toutes** les bibliothèques de pictogrammes sortent du dépôt GitHub et sont distribuées dans un **paquet à télécharger** (archive figée, licences et mentions comprises) ; l'API publique ARASAAC (`https://api.arasaac.org/v1/…`, vérifiée le 14/12/2026 : recherche en français et image PNG par identifiant) peut servir à le construire ; ARASAAC est utilisable si l'on respecte CC BY-NC-SA (attribution visible : Sergio Palao, ARASAAC, Gouvernement d'Aragon, licence ; aucun usage commercial des pictogrammes ; pictogrammes modifiés et grilles qui les contiennent sous la même licence) — à confirmer auprès d'ARASAAC (formulaire de contact), leurs conditions officielles n'ayant pas pu être lues (page en JavaScript) ;
- licence du code : **GNU GPL v3**, comme GazePlay-Eval (déjà celle d'AugCom) ; les pictogrammes gardent leur propre licence ;
- déploiement : l'archive du build de production (aujourd'hui `AugComLigone.zip` de la release GitHub) est envoyée à la main sur le serveur de `lig-augcom.imag.fr`, puis décompressée à sa place ;
- **toutes** les fonctions sont gardées : imports Speak For Yourself / TD Snap, LifeCompanion, Proloquo ; exports PDF, `.xlsx`, impression ;
- services distants gardés si possible (DBnary pour la conjugaison, reconnaissance vocale), avec un fonctionnement dégradé propre hors ligne ;
- hébergement inchangé (`lig-augcom.imag.fr/stable`) et site `gh-pages` maintenu (à mettre à jour pour la 2.0) ;
- phase 1 par un **nouveau socle Angular 21** dans lequel les fonctions sont reportées une par une.

## Règles
- Ne jamais supprimer, vider ou migrer de façon destructive des données utilisateur ou des fichiers du dépôt sans accord explicite (la perte de compatibilité des anciennes données est acceptée, pas la suppression silencieuse).
- Ne pas affirmer qu'une commande, un test ou un comportement fonctionne sans l'avoir vérifié ; distinguer vérifié / déduit / à confirmer, et dater les vérifications dans ce fichier.
- Tenir ce fichier à jour à la fin de chaque étape (état, commandes vérifiées, décisions).
- Les consignes de l'utilisateur pour la session priment sur ce fichier.
