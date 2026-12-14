# CLAUDE.md — AugCom

Guide de travail pour Claude Code. Légende : **[2.0]** = nouvelle application (racine du dépôt) · **[v1]** = ancienne application (`legacy/`, référence en lecture) · **[risque]** = problème ou point de vigilance connu · **[futur]** = objectif non réalisé.

## Projet
AugCom est une application web de **communication alternative et améliorée (CAA)**, 100 % côté client (aucun serveur) : grilles de pictogrammes organisées en pages et dossiers, barre de phrase lue par la synthèse vocale, formes alternatives (conjugaison, genre et nombre), sélection au clic, à l'appui long, au double clic ou **par fixation (dwell, pour l'oculomètre)**, plusieurs utilisateurs locaux, imports depuis d'autres logiciels de CAA, exports et impression. Projet du groupe InterAACtion (dépôt `InteraactionGroup/AugCom`).

**AugCom 2.0 (décision du 14/12/2026)** : l'application est reconstruite sur un socle neuf, à la racine du dépôt ; les fonctions de la v1 (`legacy/`) y sont reportées une par une. Le site est en beta : **tout peut être modifié** (modèle de données, base IndexedDB, format des sauvegardes) ; les anciennes données et grilles peuvent ne plus être compatibles. Seul le **principe de l'existant** est à garder. Modèle à suivre : GazePlay-Eval (`C:\Users\arrig\Documents\Tests\GazePlay-Eval`, son `CLAUDE.md`).

Langue du projet : interface en français par défaut (anglais disponible) ; documentation, commentaires, messages de commit et tests en français.

## Application 2.0 [2.0]
**Pile** : Angular **21.2** (composants standalone, `@if`/`@for`, signals, **sans zone.js** : `provideZonelessChangeDetection`, routage par hash), TypeScript 5.9 strict (`strictTemplates`), SCSS. Dépendances de l'application : uniquement `@angular/*`, `rxjs`, `tslib`. Tests : Vitest 4 dans un vrai navigateur (Chrome piloté par Playwright), E2E sans dépendance. Angular 22 existe (22.3, décembre 2026) mais exige Node ≥ 22.22.3 et TypeScript 6 : montée à prévoir quand l'environnement le permettra.

**Structure** :
- `src/main.ts` → `src/app/app.config.ts` (routeur par hash, `AppTitleStrategy`) → `src/app/app.ts` (lien d'évitement, en-tête avec choix de la langue, `main#main-content`, pied de page).
- `src/app/app.routes.ts` : chaque route a un `title` (clé de traduction) ; `''` → `pages/home`, `donnees` → `pages/data` (données et sauvegarde), `**` → `pages/not-found`.
- `src/app/core/model/` : modèle typé (`Board` → `Page` → `Tile` → `WordForm`, `Profile`, `MediaRecord`, `ProfileSettings`), validation complète des grilles (`parseBoard`), normalisation des réglages, grille de départ, `createId()`.
- `src/app/core/storage/` : base `AugComDB` (`AppDatabase`, migrations additives), `AugcomRepository` (seul accès à la base), `WorkspaceService` (profil, réglages et grille ouverts en signaux, enregistrement automatique par `AutoSaver`), fichier `.augcom` (`augcom-file.ts`), `BackupService` (sauvegarde, restauration par ajout). Détail : `docs/developpeur/DONNEES-2.0.md`. Chargement lancé au démarrage (`provideAppInitializer`, non bloquant).
- `src/app/core/i18n/` : `I18nService` (langue en signal, `t(clé, paramètres)`, attribut `lang` du document), pipe `t` (`translate.pipe.ts`), dictionnaires `locales/fr.ts` (référence, `TranslationKey`) et `locales/en.ts` (`Record<TranslationKey, string>`). Parité vérifiée par `i18n.spec.ts`.
- `src/app/core/a11y/app-title.strategy.ts` : titre du document « <page> — AugCom », retraduit au changement de langue.
- `src/styles.scss` : jetons `--ac-*` (couleurs claires et sombres selon `prefers-color-scheme`, espacements, rayon, `--ac-target-min` = 44 px), base, focus visible, mouvement réduit. Système de design complet en phase 3.
- `public/` : fichiers copiés tels quels (`favicon.png`, `images/logo-augcom.png`). `public/pictogrammes/` est réservé au paquet de pictogrammes et ignoré par Git.
- `e2e/e2e-smoke.mjs` : tests de bout en bout (pilotes repris de GazePlay-Eval).
- `.github/workflows/ci.yml` (build, tests, E2E Chrome + Firefox, audit) ; `release.yml` (sur `master` ou à la demande : `npm run build:stable`, `AugCom.zip` publié en préversion `v<version>-build.<n>` ; l'archive contient directement `index.html` et les fichiers, sans dossier parent).

**État au 14/12/2026** : socle (accueil provisoire, page introuvable, langue FR/EN) et couche de données de la phase 2 (profil et grille d'exemple créés au premier lancement, enregistrement automatique, page « Données et sauvegarde »). Aucun affichage de grille ni aucune fonction de communication de la v1 n'est encore reporté. Données de la v1 (`saveAugcom`, anciens `.augcom`) non reprises : fichiers v1 refusés avec un message.

## Version 1 [v1] — `legacy/`
Référence en lecture pour le portage, ni construite ni testée par la CI ; à supprimer quand tout sera reporté. Lancement : `legacy/README.md`. Carte détaillée : `docs/developpeur/ARCHITECTURE.md`, base de données : `docs/developpeur/BASE-DE-DONNEES-FR.md`. Chemins ci-dessous relatifs à `legacy/`.
- Pile : Angular 9.1 (NgModule unique, `*ngIf`), TypeScript 3.8, Bootstrap 4 + jQuery, deux thèmes Material, Tailwind 1 vide, **Fomantic UI depuis un CDN** ; scripts globaux `sql.js` (lecture `.spb/.sps`) et `annyang` (reconnaissance vocale) ; angular-gridster2, ng2-dragula, ng2-img-max, jspdf, html2canvas, html-to-image, docx, xlsx, jszip, file-saver, ngx-xml2json ; Karma, Protractor, tslint.
- Entrée : `AppComponent` bloque Firefox et Safari par le user-agent. Routes par hash : `logging` (choix de l'utilisateur), `keyboard` (communication), `edit`, `generatorGrid`, `settings`, `account`, `share` (import), `print`, plus les routes AFSR `:lang/…`. `AuthGuardService` vérifie seulement la clé `logged` du `localStorage`.
- 67 composants (`src/app/components/`) dont `keyboard` (→ `usertoolbar`, `dialogbar` = barre de phrase, `layout` → `tile` = case), `alternative-forms`, `dwell-cursor`, `edition`, `image-selection-page`, `generator-grid`, `account` + `account-menu` et leurs rubriques, `import`, `import-user`, `spb2aug` (Speak For Yourself / TD Snap), `life-companion2aug` (`.lcc`), `export`, `print`, une vingtaine de `dialog-*`.
- 28 services (`src/app/services/`) aux propriétés publiques modifiées directement : `board.service.ts` (grille et chemin courants, libellés selon conjugaison et accord), `indexeddbaccess.service.ts` (persistance), `configuration.service.ts` (préférences `DEFAULT_*`/`*_VALUE`), `multilinguism.service.ts` (`src/assets/multilinguism.json`, 386 entrées), `historic.service.ts` (synthèse vocale), `voice-recognition.service.ts`, `dwell-cursor.service.ts`, `search-picto-in-library.service.ts` (Levenshtein sur les index JSON), `dbnary.service.ts` (SPARQL distant `kaiko.getalp.org`), `proloquoParser.ts`, `speakForYourselfParser.ts`, `print.service.ts`…
- Modèle (`src/app/types.ts`) : `Grid` (`ElementList`, `ImageList`, `PageList`), `GridElement` (position gridster `x/y/cols/rows`, `Type` `'empty' | 'button' | {GoTo}`, `PartOfSpeech`, `style`, `ElementFormsList`, `InteractionsList` : `click`/`longPress`/`doubleClick` → actions `display`, `say`, `otherforms`, `backFromVariant`, `back`, `backHome`, `pronomChangeInfo`, `turnupvolume`, `turndownvolume`, `mute`, exécutées par `TileComponent.action`), `Page`, `User`, `Configuration` ; `GridElementGenerated` est un doublon. Grille par défaut : `src/app/data/ExempleOfBoard.ts`.
- Stockage : IndexedDB `saveAugcom` v1 (`UserList` clé `1`, `Grid` par id de grille, `Palette` et `Configuration` par id d'utilisateur), `localStorage` (`logged`, `name`, `image`), fichiers `.augcom` et `.useraugcom`.
- **[risque] bugs connus, à ne pas reproduire** : modifications de l'utilisateur par défaut (id `1`) jamais enregistrées ; `resetBoard()` réutilise l'objet `Board` modifié (non vérifié) ; `TileComponent.action` utilise `length` global (`window.length`) au lieu de `pathTab.length` ; transactions IndexedDB non attendues ; `alert()` en cas d'erreur.
- Pictogrammes : index JSON dans `src/assets/` (importés dans le bundle) ; images dans `src/assets/libs/<bibliothèque>/` (~1,6 Go : `FR_Pictogrammes_couleur`, `FR_Noir_et_blanc_pictogrammes`, `arasaac`, `sclera`, `mulberry-symbols`, `mulberry-symbols-lcc`, `parlerpictos`, `fontawesome`), **plus suivies par Git depuis le 14/12/2026** (restées sur le disque, ignorées par `.gitignore`) ; seuls les 4 CSV de `src/assets/libs/proloquo/` (structure de la grille Proloquo) restent dans le dépôt. `FR_*` = pictogrammes ARASAAC nommés en français (conditions dans `FR_Noir_et_blanc_pictogrammes/_LIRE_CONDITIONS_D_UTILISATION.txt`).
- Captures des tutoriels : `src/assets/tuto/` (utilisées par `docs/utilisateur/` et par `dialog-help`).
- Commandes (dans `legacy/`, avec Node 22 : `NODE_OPTIONS=--openssl-legacy-provider`) : `npx ng build` et `npx ng test --watch=false --progress=false` vérifiés le 14/12/2026 depuis `legacy/`, après le déplacement (150/150 ; build réussi, bundle principal 6,07 Mo).

## Documentation
- `README.md` : présentation, installation, commandes, contribution, licences.
- `docs/README.md` : index. `docs/developpeur/` (architecture v1, base de données v1, site de présentation), `docs/utilisateur/` (tutoriels v1, FR et EN), `docs/suivi/MODERNISATION.md` (journal d'AugCom 2.0 : décisions, phases, questions, anomalies — **à mettre à jour à chaque étape**, avec ce fichier).
- Site de présentation : branche `gh-pages` (Jekyll), https://interaactiongroup.github.io/AugCom/ ; ses pages « Développeurs » renvoient encore vers les anciens tutoriels de la racine.

## Commandes [2.0]
**Vérification ordinaire** (n'écrivent que des artefacts : `dist/`, `.angular/`, `coverage/`) :
- `npm run build` — build de production dans `dist/AugCom/browser`. Vérifié le 14/12/2026 (Node 22.17, npm 10.9) : 286 Ko initiaux (77 Ko transférés) après la phase 2.
- `npm run build:stable` — même build servi sous `/stable/` (archive de déploiement). Vérifié le 14/12/2026 : `<base href="/stable/">`. **[risque]** sous Git Bash, ne pas écrire `npx ng build --base-href /stable/` : le chemin est converti en `C:/Program Files/Git/stable/` ; passer par le script npm.
- `npx ng test --watch=false` — Vitest dans le Google Chrome installé (Playwright, sans interface, 1024×768) ; `CHROME_BIN` pour un autre Chromium. Aucun navigateur téléchargé. Vérifié le 14/12/2026 : 60/60 (5 fichiers). Les tests de stockage utilisent une base temporaire (`APP_DB_NAME` = `AugComDB-test-<uuid>`, supprimée après chaque test) : ne jamais tester sur `AugComDB`.
- `npm run e2e` (après `npm run build`) — sert `dist/` en local, pilote Chrome/Edge (DevTools) et Firefox (WebDriver BiDi) avec des profils temporaires ; `node e2e/e2e-smoke.mjs chrome firefox` pour choisir (navigateur demandé introuvable = échec) ; `CHROME_BIN`/`EDGE_BIN`/`FIREFOX_BIN`. Vérifié le 14/12/2026 : 10/10 dans Chrome 159, Edge 159, Firefox 158 (chargement, 3 routes à 1280 et 320 px sans débordement, page introuvable, changement de langue, lien d'évitement au clavier, données : premier lancement, export puis réimport d'une grille, persistance après rechargement, aucune requête externe, aucune erreur, aucune 404). CI GitHub verte sur la PR brouillon #498 (14/12/2026, avant la phase 2). Safari : vérification manuelle.
- `npm audit --omit=dev` : 0 vulnérabilité (14/12/2026). `npm audit` complet : 15 alertes (14 modérées, 1 élevée) dans les outils de `@angular/cli` et `@angular/build` (`tar`, `glob`, `minimatch`, `css-what`), non corrigibles sans `--force` (qui casserait la CLI) ; non livrées dans l'application.
- `npm start` (`ng serve`, http://localhost:4200/) ; `npm test` = mode watch ; `git status` / `git diff` / `git log`.

**Opérations sensibles — accord explicite de l'utilisateur requis** : installation, suppression ou mise à jour de dépendances (`npm install`, `npm ci`, `npm audit fix`), suppression ou déplacement de fichiers (en particulier les pictogrammes de `legacy/src/assets/libs/`), commandes destructrices, manipulation des données du navigateur, migration IndexedDB, changement de branche, commit, push, toute commande touchant l'index Git ou l'historique.

## Conventions [2.0]
- Composants standalone, `ChangeDetectionStrategy.OnPush`, signals ; `inject()` plutôt que l'injection par constructeur ; pas de zone.js (ne pas compter sur une détection automatique après un `setTimeout` ou un événement hors Angular : passer par un signal).
- Aucun texte affiché en dur : passer par le pipe `t` ou `I18nService.t`, et ajouter la clé dans `fr.ts` **et** `en.ts` (le compilateur et `i18n.spec.ts` vérifient la parité). Ne jamais traduire les valeurs enregistrées ou exportées.
- Styles en SCSS, couleurs et tailles uniquement via les jetons `--ac-*` ; aucune ressource chargée depuis un serveur externe (contrôlé par l'E2E).
- Accessibilité (cible WCAG 2.2 AA, état à tenir dans `docs/ACCESSIBILITE.md` dès la phase 4) : vrais `button`/`a`, nom accessible pour les boutons icônes, alternative clavier à tout geste (glisser, survol, fixation), cibles d'au moins `--ac-target-min`, chaque page a un `h1` et un `title`.
- Pas de `any` sans raison, pas de `console.log` ni d'`alert()` (messages dans l'interface), pas de jQuery ni d'accès DOM direct hors cas justifié.
- Persistance par une couche unique (`AugcomRepository` : promesses, transactions attendues, migrations additives dans `upgradeAppDatabase`), testée sur une base temporaire. Toute modification de grille ou de réglage passe par `WorkspaceService.updateBoard()`/`updateSettings()` (validation puis enregistrement automatique). Toute grille venue de l'extérieur passe par `parseBoard()`. Un import ajoute, ne remplace jamais. Changement du modèle : incrémenter `BOARD_SCHEMA_VERSION` ou `AUGCOM_FILE_VERSION` et prévoir la lecture de l'ancienne version.
- Tests : Vitest (globales `describe`/`it`/`expect`/`vi`), descriptions en français ; `vi.spyOn` appelle la vraie méthode (préciser `.mockReturnValue`/`.mockImplementation`) ; minuteurs avec `vi.useFakeTimers()` ; `async`/`await` plutôt que `done` ; `toStrictEqual` pour les comparaisons d'objets. Toute modification de comportement ajoute ou met à jour ses tests ; une page ajoutée l'est aussi dans `ROUTES` de l'E2E.
- `.editorconfig` : 2 espaces, quotes simples en TS. JSDoc sur les fonctions complexes, pas de commentaires paraphrasant le code.
- Report d'une fonction de la v1 : lire son code dans `legacy/`, reprendre le comportement (pas le code), ne pas reproduire les bugs connus ci-dessus, noter le report dans `docs/suivi/MODERNISATION.md`.

## AugCom 2.0 — feuille de route [futur]
Chaque phase est validée par l'utilisateur avant la suivante.
0. **Socle de travail** : ce fichier, `docs/`, README. *Terminée le 14/12/2026 (commit f2958ee9).*
1. **Outillage** : v1 déplacée dans `legacy/`, pictogrammes retirés du suivi Git, socle Angular 21 à la racine, Vitest, E2E, CI, archive de déploiement. *Terminée le 14/12/2026 (commit 425051d2, PR brouillon #498, CI verte).*
2. **Données** : nouveau modèle typé (fusion `GridElement`/`GridElementGenerated`), couche IndexedDB unique, sauvegarde automatique (utilisateur par défaut compris), sauvegarde/restauration complète en fichier, nouveau format `.augcom` versionné. *En place le 14/12/2026, à valider.*
3. **Interface** : système de design par jetons, thèmes, priorité tablette, un seul système de style.
4. **Accessibilité** : clavier, grandes cibles, sélection par fixation fiabilisée, éventuellement défilement pour contacteur.
5. **Traduction** : préférence de langue enregistrée, langue de la synthèse vocale suivant celle de l'interface.
6. **Performance et PWA** : paquet de pictogrammes, index chargés à la demande, recherche dans un Web Worker, manifest, service worker, mentions des licences.
7. **Documentation utilisateur** : guide et lexique dans l'application, site de présentation.

Le report des fonctions de la v1 (communication, édition, utilisateurs, imports, exports…) se fait au fil de ces phases.

**Décisions du 14/12/2026** (détail dans `docs/suivi/MODERNISATION.md`) :
- une seule application : variante AFSR abandonnée (pas de routes `:lang/…`, pas de `BoardService.AFSR`, pas d'appel à `AFSR/AugCom-AFSR`), tout se fait sur la branche `AddClaudeCodeAugcom` ;
- tous les navigateurs courants visés (Chrome, Edge, Firefox, Safari dont iPad) : pas de blocage par user-agent ; détecter les fonctions manquantes (synthèse ou reconnaissance vocale) et le signaler ;
- **toutes** les bibliothèques de pictogrammes hors du dépôt GitHub, distribuées dans un **paquet à télécharger** (archive figée, licences et mentions comprises) ; l'API publique ARASAAC (`https://api.arasaac.org/v1/…`) peut servir à le construire ; ARASAAC utilisable en respectant CC BY-NC-SA (attribution visible : Sergio Palao, ARASAAC, Gouvernement d'Aragon, licence ; pas d'usage commercial des pictogrammes ; pictogrammes modifiés et grilles qui les contiennent sous la même licence), à confirmer auprès d'ARASAAC ;
- licence du code : **GNU GPL v3** (`package.json` : `GPL-3.0-only`) ; les pictogrammes gardent leur propre licence ;
- déploiement manuel : l'archive `AugCom.zip` de la préversion GitHub est envoyée sur le serveur de `lig-augcom.imag.fr`, décompressée et placée sous `/stable/` ;
- **toutes** les fonctions sont gardées : imports Speak For Yourself / TD Snap, LifeCompanion, Proloquo ; exports PDF, `.xlsx`, impression ;
- services distants gardés si possible (DBnary, reconnaissance vocale), avec un fonctionnement dégradé propre hors ligne ;
- hébergement inchangé (`lig-augcom.imag.fr/stable`), site `gh-pages` maintenu ;
- nouveau socle Angular 21 dans lequel les fonctions sont reportées une par une.
- pas de reprise des données de la v1 (base `saveAugcom`, anciens `.augcom`/`.useraugcom`) : la 2.0 part de sa propre base `AugComDB` ; **[risque]** deux onglets sur le même profil : la dernière écriture l'emporte.

## Règles
- Ne jamais supprimer, vider ou migrer de façon destructive des données utilisateur ou des fichiers du dépôt sans accord explicite (la perte de compatibilité des anciennes données est acceptée, pas la suppression silencieuse).
- Ne pas affirmer qu'une commande, un test ou un comportement fonctionne sans l'avoir vérifié ; distinguer vérifié / déduit / à confirmer, et dater les vérifications dans ce fichier.
- Tenir ce fichier à jour à la fin de chaque étape (état, commandes vérifiées, décisions).
- Les consignes de l'utilisateur pour la session priment sur ce fichier.
