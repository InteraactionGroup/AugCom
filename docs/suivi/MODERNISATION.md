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
- **Décision (16/12/2026)** : imports Proloquo et Speak For Yourself abandonnés (décision de l'utilisateur, 16/12/2026 : hors licence). Les imports prévus sont donc terminés : TD Snap et LifeCompanion.
- **Décision (14/12/2026)** : services distants gardés si possible (DBnary, reconnaissance vocale), avec un fonctionnement dégradé propre sans réseau ou sans prise en charge par le navigateur.
- **Décision (14/12/2026)** : hébergement inchangé (`https://lig-augcom.imag.fr/stable`) ; site de présentation `gh-pages` maintenu.
- **Décision (14/12/2026)** : phase 1 par un nouveau socle Angular 21, dans lequel les fonctions sont reportées une par une.
- **Décision (14/12/2026)** : la sélection par fixation (dwell, composant `dwell-cursor` de la v1) est abandonnée : AugCom est un site web, et les utilisateurs d'oculomètre disposent de la fixation du système (Contrôle oculaire de Windows, logiciels des fabricants), qui fonctionne dans toutes les pages. Réglages `dwellEnabled`/`dwellMs` retirés du modèle.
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

## 3. Phase 1 — Outillage (terminée le 14/12/2026)

**Objectif.** Un socle moderne, testé et construit par la CI, dans lequel les fonctions de la v1 seront reportées une par une.

**Fait :**
- **Décision** : Angular 21.2 (et non 22.3, sortie entre-temps) : la 22 exige Node ≥ 22.22.3 (poste : 22.17.0) et TypeScript 6. Montée à prévoir plus tard.
- v1 déplacée dans `legacy/` (code, configuration, `node_modules`, `dist`) avec `legacy/README.md` ; elle se construit et ses 150 tests passent toujours depuis ce dossier (vérifié le 14/12/2026). `.travis.yml`, `yarn.lock` (vide), `AugCom.iml` et `.github/workflows/nodejs.yml` (Node 10) supprimés.
- Pictogrammes retirés du suivi Git : 52 894 fichiers de `src/assets/libs/` (restés sur le disque, dans `legacy/src/assets/libs/`, ignorés par `.gitignore`). Les 4 CSV de `proloquo/` restent suivis : ce sont des données de l'import Proloquo, pas des images. L'historique Git n'est pas réécrit (question ouverte).
- Nouveau projet à la racine : Angular 21.2, TypeScript 5.9 strict, **sans zone.js**, dépendances de l'application limitées à `@angular/*`, `rxjs`, `tslib` ; structure (lien d'évitement, en-tête, choix de la langue, pied de page), accueil provisoire, page introuvable, traduction FR/EN (`core/i18n`, pipe `t`, test de parité), titre de page traduit (`core/a11y`), jetons `--ac-*` clairs et sombres.
- Tests : Vitest 4 dans Chrome (Playwright, aucun navigateur téléchargé) : 12/12. E2E sans dépendance (pilotes de GazePlay-Eval) : 9/9 dans Chrome 159, Edge 159, Firefox 158.
- Build de production : 225 Ko initiaux (61 Ko transférés), contre 6,1 Mo pour le bundle de développement de la v1. `npm run build:stable` produit `<base href="/stable/">`.
- CI (`.github/workflows/ci.yml`) : `npm ci`, build, tests unitaires, E2E Chrome et Firefox, `npm audit --omit=dev --audit-level=critical`. Publication (`release.yml`) : sur `master` ou à la demande, `AugCom.zip` (build `/stable/`, fichiers à la racine de l'archive) en préversion `v2.0.0-build.<n>`, avec `gh` (plus d'action tierce). **Vérifié le 14/12/2026** : CI verte sur GitHub (pull request brouillon #498, à ne pas fusionner) : build, tests, E2E 9/9 dans Chrome 158 et Firefox 161, audit sans vulnérabilité ; `release.yml` ne tournera qu'après fusion dans `master`.
- `npm audit --omit=dev` : 0 vulnérabilité. `npm audit` complet : 15 alertes dans les outils de la CLI Angular (`tar`, `glob`, `minimatch`, `css-what`), non corrigibles sans casser la CLI ; non livrées dans l'application.

**Risque** : sous Git Bash (Windows), `npx ng build --base-href /stable/` donne `C:/Program Files/Git/stable/` (conversion des chemins) ; passer par `npm run build:stable`.

**Changement pour le déploiement** : l'ancienne archive contenait un dossier `AugCom/` ; `AugCom.zip` contient directement `index.html` et les fichiers.

Phase 1 commitée (425051d2) et poussée le 14/12/2026.

## 3 bis. Phase 2 — Données (commitée le 14/12/2026, 7ce6c745)

**Objectif.** Un modèle typé, une couche IndexedDB unique et testée, un enregistrement automatique fiable pour tous les profils, une sauvegarde complète en fichier. Détail technique : [`docs/developpeur/DONNEES-2.0.md`](../developpeur/DONNEES-2.0.md).

**Fait :**
- **Décision** : pas de reprise des données de la v1 : la base `saveAugcom` n'est ni lue ni modifiée ; les fichiers `.augcom`/`.useraugcom` de la v1 sont reconnus et refusés avec un message clair. (Une conversion pourra être ajoutée plus tard si le besoin apparaît.)
- Modèle (`src/app/core/model/`) : `Board` → `Page` → `Tile` → `WordForm`, `Profile`, `MediaRecord`, `ProfileSettings`. Fusion de `GridElement`/`GridElementGenerated` ; une case appartient à une seule page ; actions renommées ; images = pictogramme d'une bibliothèque (chemin relatif dans le paquet) ou média personnel (`Blob` en base, plus de base64 dans les grilles). Validation complète des grilles (`parseBoard`, erreurs localisées) et normalisation des réglages (`normalizeSettings`, valeurs bornées).
- Grille de départ : la grille d'exemple de la v1 (5 pages, 13 cases, Mulberry), en français ou en anglais.
- Base `AugComDB` v1 (`src/app/core/storage/`) : stores `profiles`, `boards`, `media`, `settings`, `meta` ; transactions attendues (tout ou rien) ; accès unique par `AugcomRepository` ; grilles vérifiées à l'écriture et à la lecture.
- `WorkspaceService` : profil, réglages et grille ouverts en signaux ; enregistrement automatique regroupé (0,5 s), sans écritures concurrentes, réessayé après échec, forcé quand la page est masquée ou fermée ; état affiché (`saveStatus`). Le profil créé au premier lancement s'enregistre comme les autres (corrige le bug de l'utilisateur par défaut de la v1).
- Nouveau format `.augcom` versionné (`format`, `version`, `kind: backup | board`), médias en base64 ; lecture entièrement vérifiée avant écriture ; restauration toujours par ajout (identifiants neufs), jamais par remplacement.
- Page « Données et sauvegarde » (`#/donnees`, lien « Données » dans l'en-tête) : état, sauvegarde complète, export de la grille ouverte, import avec résumé et confirmation, protection des données (`navigator.storage.persist()`), espace utilisé. Jeton `--ac-color-danger` ajouté (contraste 5,9:1 en clair, 9,0:1 en sombre).
- Tests : 60/60 (dont migration, transactions, cascade de suppression, données abîmées, enregistrement automatique avec minuteurs simulés, aller-retour de sauvegarde avec image, fichiers refusés), sur des bases temporaires. E2E 10/10 dans Chrome 159, Edge 159, Firefox 158, avec un nouveau parcours : premier lancement, export d'une grille, réimport, persistance après rechargement. Build : 286 Ko initiaux (77 Ko transférés).

**Risques** : deux onglets sur le même profil → la dernière écriture l'emporte (synchronisation à prévoir) ; sans protection accordée, le navigateur peut effacer IndexedDB (Safari : après 7 jours sans visite).

**Non fait (phases suivantes)** : affichage et édition des grilles (report de la communication et de l'édition de la v1), gestion des profils à l'écran (création, renommage, suppression), langue de l'interface enregistrée dans les réglages (phase 5).

## 3 ter. Phase 3 — Interface (commitée le 14/12/2026, a65ac088)

**Objectif.** Un système de design unique par jetons, des thèmes, une interface pensée d'abord pour la tablette, et le premier vrai écran : la communication. Détail : [`docs/developpeur/DESIGN.md`](../developpeur/DESIGN.md).

**Fait :**
- Styles réorganisés dans `src/styles/` (jetons, base, composants partagés `ac-*`, accessibilité) ; plus aucun style de bouton ou de message propre à une page.
- **Décision** : quatre thèmes — comme l'appareil (défaut, suit aussi `prefers-contrast: more`), clair, sombre, contraste renforcé (noir, blanc, jaune). Choix enregistré dans les réglages du profil (`display.theme`), appliqué avant le premier affichage grâce à une copie dans `localStorage`. Contrastes vérifiés par l'E2E dans les trois thèmes.
- **Décision** : les couleurs par défaut des cases suivent le thème (`tileBackground`, `tileBorder`, `tileText` à `null`) ; une couleur choisie pour le profil ou la case reste prioritaire. Les pictogrammes gardent toujours un fond blanc (illisibles sinon sur fond sombre).
- **Report de la v1 — écran de communication** (`#/`, écran principal, pleine hauteur) : barre de phrase (mots avec image, toucher un mot le prononce, lire, effacer le dernier mot, tout effacer ; le dernier mot reste visible), navigation dans les dossiers (page précédente, accueil de la grille ; vraie pile, sans le bug `window.length`), grille sur un quadrillage CSS (positions et tailles des cases, espacement, fond de page), cases masquées non affichées, actions `display`, `speak`, `showForms` (fenêtre des autres formes), `back`, `home`, `volumeUp`, `volumeDown`, `mute` ; gestes clic, appui long, double appui avec les délais du profil ; alternatives au clavier (Entrée/Espace, Maj + Entrée ou touche Menu pour l'appui long).
- Synthèse vocale (`SpeechService`) : voix, volume, débit et hauteur du profil ; absence de synthèse détectée et signalée à l'écran.
- Page « Réglages » (`#/reglages`) : thème, contenu des cases, position de l'image, taille du texte, voix (avec essai), délais d'appui long et de double appui.
- Images : `pictogrammes/<bibliothèque>/<chemin>` (paquet à part) ou image personnelle (`blob:`) ; une image absente laisse la case en texte seul. Les 13 pictogrammes de la grille d'exemple ont été copiés en local dans `public/pictogrammes/` (ignoré par Git) pour vérifier l'affichage.
- En-tête : navigation Communiquer / Réglages / Données ; sur téléphone, deux lignes et langues abrégées (nom complet pour les lecteurs d'écran).
- Tests : 72/72 (écran de communication : clic, dossiers, barre de phrase, appui long au clavier et maintenu, double appui, cases masquées, réglages d'affichage ; réglages et thème). E2E 13/13 dans Chrome 159, Edge 159, Firefox 158, avec et sans pictogrammes (communication à 1024 × 768 sans défilement et cases ≥ 44 px, contrastes des thèmes, thème conservé au rechargement). Build : 338 Ko initiaux (88 Ko transférés).

**Non fait** : édition des grilles, accord et conjugaison selon le pronom (`pronomChangeInfo`, `backFromVariant`), saisie libre de texte dans la barre de phrase, gestion des profils à l'écran.

**Risque** : `npm run build` copie `public/pictogrammes/` dans `dist/` : avec le paquet complet installé en local, le build (et une archive faite à la main) le contiendrait. La CI n'a pas de pictogrammes. À régler avec le paquet (phase 6).

**Décision (14/12/2026)** : la page d'accueil provisoire (`pages/home/`) est supprimée avec ses textes (`home.*`, `title.home`) : l'écran principal est la communication.

## 3 quater. Phase 4 — Accessibilité (commitée le 14/12/2026, 0aeb2b7e)

**Objectif.** Utilisation complète au clavier, focus maîtrisé, grandes cibles, contrôles automatiques, état tenu critère par critère. Détail : [`docs/ACCESSIBILITE.md`](../ACCESSIBILITE.md).

**Fait :**
- **Décision** : sélection par fixation abandonnée (voir Décisions) ; réglages `dwellEnabled`/`dwellMs` retirés. Défilement pour contacteur : absent de la v1, non retenu pour l'instant.
- Grille au clavier : un seul arrêt de tabulation (tabindex mobile), flèches vers la case voisine (cases de plusieurs lignes ou colonnes prises en compte, pas de bouclage), Début et Fin ; cases dans l'ordre de lecture (DOM, Tab, lecteurs d'écran).
- Focus : à l'ouverture d'un dossier, sur la première case de la page (annoncée aux lecteurs d'écran) ; à chaque changement de page de l'application, sur le `h1` ; boutons de la barre de phrase et de navigation en `aria-disabled` (le focus n'est plus perdu quand ils deviennent inactifs) ; anneau de focus des cases à l'intérieur de la case.
- Tests E2E : touches réelles (pilotes DevTools et WebDriver BiDi étendus : `pressKey` avec flèches, Entrée, Échap, Début, Fin, Maj) ; contrôle automatique de chaque page (un `h1`, titres, zones, noms accessibles, `alt`, id uniques, cibles ≥ 44 px), validé sur une page aux défauts injectés.
- Tests : 83/83 ; E2E 15/15 dans Chrome 159, Edge 159, Firefox 158.

**Reste à faire** : tests manuels avec NVDA, VoiceOver (iPad) et TalkBack ; zoom 200/400 % et espacement du texte ; axe-core à proposer (nouvelle dépendance de développement).

## 3 quinquies. Phase 5 — Traduction (commitée le 14/12/2026, 96f328a0)

**Objectif.** Langue enregistrée, synthèse vocale dans la langue de l'interface, aucun texte affiché en dur.

**Fait :**
- **Langue du profil** (`settings.language`, `LanguagePreferenceService`) : le choix dans l'en-tête traduit l'interface tout de suite et s'enregistre dans le profil ; un profil chargé impose sa langue. Pour le premier affichage, la dernière langue est gardée dans `localStorage` (`augcom.language`) et posée sur `<html lang>` par le script d'`index.html`.
- **Premier lancement** : langue du navigateur (`navigator.languages`, première langue prise en charge, sinon le français) ; le premier profil et sa grille de départ sont créés dans cette langue. Vérifié : navigateur `en-US` → interface et grille en anglais ; `de-DE` → français.
- **Synthèse vocale** : elle parle la langue de l'interface. Une voix par langue (`speech.voices: {fr, en}` au lieu de `voiceUri`), la liste des réglages ne propose que les voix de la langue affichée, avec un message si aucune n'est installée ; voix disparue → voix par défaut de la langue.
- **Textes en dur** : relevé des gabarits (aucun texte ni `aria-label`/`title`/`alt` en dur). Les erreurs (validation des grilles, fichiers, base) portent une clé de traduction (`TranslatableError`) : `message` en français pour les journaux et les tests, texte affiché dans la langue courante (`I18nService.describeError`), y compris le détail d'un fichier refusé ; nombres décimaux des réglages au format de la langue (« 1,5 » / « 1.5 »).
- **Contenu non traduit** (décision du projet) : noms de profil et de grille, mots des cases ; changer de langue ne traduit pas la grille.
- Tests : 95/95 (9 fichiers) ; E2E 15/15 dans Chrome 159, Edge 159, Firefox 158 (navigateurs de test réglés en français ; langue conservée au rechargement).

**Reste à faire** : grilles de départ dans d'autres langues si de nouvelles langues sont ajoutées ; traduction des textes des futures fonctions au fil des reports.

## 3 sexies. Phase 6 — Performance et PWA (commitée le 14/12/2026, d65ab35f)

**Objectif.** Paquet de pictogrammes séparé, index chargés à la demande, recherche dans un Web Worker, application installable et utilisable hors ligne, mentions des licences. Détail : [`docs/developpeur/PICTOGRAMMES.md`](../developpeur/PICTOGRAMMES.md).

**Fait :**
- **Paquet de pictogrammes** : `scripts/pictogrammes/build-pack.mjs` construit `pictogrammes/` (catalogue, `LICENCES.md`, un `index.json` par bibliothèque, images) depuis les bibliothèques et index de la v1 ; 8 bibliothèques, 52 856 images, 1,5 Go. Mulberry SVG : mots-clés français repris de l'index LifeCompanion.
- **Recherche** dans un Web Worker, index chargés à la première recherche ; pertinence avec tolérance aux fautes de frappe (Damerau) ; sans accents ; dans la langue de l'interface.
- **Page « À propos »** (`#/a-propos`, lien en pied de page) : version, licence GPL v3, état hors ligne, bibliothèques installées avec licence, mention obligatoire et usage commercial, recherche.
- **PWA** : manifeste et icônes (tirées du logo), service worker généré au build (précache de l'application, pictogrammes en cache au premier affichage, ceux de la grille ouverte en arrière-plan), enregistrement hors développement.
- **Performance** : pages Réglages, Données et À propos chargées à la demande ; paquet initial 334 Ko (91 Ko transférés), contre 345 Ko.
- Tests : 110/110 (11 fichiers) ; E2E 18/18 dans Chrome 159, Edge 159, Firefox 158 (nouveaux : manifeste, recherche dans le worker, rechargement sans réseau) ; aussi 18/18 dans Chrome avec le vrai paquet partiel (Mulberry, Parler Pictos, Font Awesome).

**Reste à faire / à décider :**
- *(fait le 16/12/2026, § 6 ; reste Parler Pictos)* confirmer les licences marquées `toConfirm` (ARASAAC, Sclera, Parler Pictos, Font Awesome) avant de publier le paquet ; `LICENSE.txt` de Mulberry vide dans la v1 ;
- où publier le paquet (1,5 Go : préversion GitHub, serveur `lig-augcom.imag.fr`…) ;
- icônes : le logo source fait 319 px, un logo vectoriel donnerait des icônes plus nettes ;
- mots-clés français LifeCompanion de qualité inégale (traductions automatiques) ;
- service worker à vérifier sur iPad (Safari) et sur le serveur réel (HTTPS, sous `/stable/`).

## 3 septies. Phase 7 — Documentation utilisateur (commitée le 14/12/2026, 07cf4f83 + correctif 357d762a)

**Objectif.** Guide et lexique dans l'application, site de présentation à jour.

**Fait :**
- **Page « Aide »** (`#/aide`, dans le menu) : sommaire, dix sections (premiers pas, communiquer, autres formes, clavier, réglages, sauvegarde, hors ligne et installation, pictogrammes, accessibilité et aides techniques, problèmes fréquents), tableaux des gestes et des touches, lexique de 13 termes ; français et anglais. Le guide ne décrit que ce qui existe dans la 2.0 (l'édition des grilles est annoncée comme à venir) et reprend les libellés exacts des boutons.
- Structure typée (`help-content.ts`, clés `help.*`) : un texte manquant dans une langue est une erreur de compilation.
- Sommaire : liens vers une section (`#/aide#clavier`) ; le routeur fait défiler (`anchorScrolling`), le focus va au titre de la section ; un lien vers la même page ne ramène plus le focus au `h1`.
- Petit écran : les quatre liens du menu tiennent sur une ligne à 320 px (français et anglais) ; l'invite de la barre de phrase passe à la ligne au lieu d'être coupée (défaut de la phase 3).
- **Site `gh-pages`** : pages « Mode d'emploi » et « Développeurs » (FR/EN) réécrites pour la 2.0 dans `docs/site/`, à publier au déploiement de la 2.0 (le site décrit la v1, encore en ligne ; l'ancienne page « Développeurs » pointe vers des fichiers qui n'existent plus).
- Tests : 115/115 (12 fichiers) ; E2E 19/19 dans Chrome 159, Edge 159, Firefox 158 (nouveau : sommaire de l'aide).

**À noter** : les textes de l'aide sont dans les dictionnaires, chargés au démarrage : paquet initial 353 Ko (97 Ko transférés), +19 Ko. À découper par page si les textes grossissent.

**Reste à faire** : publier `docs/site/` sur `gh-pages` au déploiement ; captures d'écran pour le site ; compléter l'aide au fil des reports (édition, profils, imports, impression).

## 3 octies. Point d'étape du 14/12/2026 au soir et suite

**Fait dans la journée** : les phases 0 à 7 de la feuille de route, toutes commitées et poussées sur `AddClaudeCodeAugcom` (PR brouillon #498, CI verte sur 357d762a).

| Phase | Commit |
|---|---|
| 0 | f2958ee9 |
| 1 | 425051d2 |
| 2 | 7ce6c745 |
| 3 | a65ac088 |
| 4 | 0aeb2b7e |
| 5 | 96f328a0 |
| 6 | d65ab35f |
| 7 | 07cf4f83, plus le correctif 357d762a (menu à 320 px avec les polices Linux de la CI) |

Bilan des tests : 115/115 unitaires ; E2E 19/19 dans Chrome, Edge et Firefox.

**À reprendre** (ordre à choisir avec l'utilisateur) :
1. **Report des fonctions de la v1 encore absentes** :
   - édition des grilles (cases, pages, dossiers, images personnelles, recherche de pictogrammes déjà prête) ;
   - profils à l'écran ;
   - accord et conjugaison ;
   - imports Speak For Yourself / TD Snap, LifeCompanion, Proloquo ;
   - exports PDF et `.xlsx`, impression ;
   - générateur de grille.

   Chaque report met l'aide à jour.
2. **Pictogrammes** :
   - licences : vérifiées le 16/12/2026 (§ 6), reste l'accord du RÉCIT pour Parler Pictos ;
   - choisir l'hébergement du paquet (1,5 Go) ;
   - construire le paquet complet.
3. **Vérifications manuelles** :
   - NVDA, VoiceOver (iPad), TalkBack ;
   - zoom à 200 et 400 % ;
   - Safari et iPad ;
   - service worker sur le serveur réel (HTTPS, `/stable/`).
4. **Déploiement de la 2.0** : archive de préversion sur `lig-augcom.imag.fr/stable`, puis publication de `docs/site/` sur `gh-pages`.

## 3 nonies. Report de la v1 — édition des grilles

**Partie 1, cases (commitée le 15/12/2026, 5cd294d5)** : écran `#/edition`, ouvert par le crayon de l'écran de communication sur la page affichée.
- ajouter (place libre), modifier, déplacer (échange entre cases de même taille), dupliquer, supprimer ; annulation des 50 dernières modifications tant que l'on reste sur l'écran ;
- fenêtre d'une case : mot, texte prononcé, pictogramme (recherche dans le paquet installé), page ouverte, taille, couleurs, case masquée ; avertissement si le contraste du texte est inférieur à 4,5 ;
- déplacement en deux appuis (choisir, puis toucher la nouvelle place) au lieu du glisser-déposer de la v1 : même geste au doigt, au clavier et avec les aides techniques. Glisser-déposer en complément : à décider ;
- pas de demande de confirmation à la suppression : elle s'annule. La page ouverte par un dossier supprimé est conservée.

Vérifié le 15/12/2026 : 129/129 tests unitaires, E2E 20/20 dans Chrome, Edge et Firefox, captures à 1024 × 768 et 320 × 640.

**Partie 2, pages (commitée le 15/12/2026, 00cd42f5)** :
- « Nouvelle page » (même quadrillage et même fond que la page montrée) ; « Réglages de la page » : nom, colonnes et lignes (1 à 40, jamais plus petit que les cases présentes), espace entre les cases, fond, page d'accueil, suppression ;
- supprimer une page transforme les dossiers qui l'ouvraient en simples mots (leur nombre est affiché avant) ; la page d'accueil ne se supprime pas ; tout s'annule ;
- dans la fenêtre d'une case, « Ouvre la page » propose de créer la page au nom de la case, en une seule modification ;
- une page qu'aucune case n'ouvre est signalée dans ses réglages ;
- **décision** : réglage du profil « Montrer le crayon sur l'écran de communication » (actif par défaut) ; masqué, l'édition reste accessible depuis les Réglages. Ce n'est pas une protection par mot de passe.

Vérifié le 15/12/2026 : 135/135 tests unitaires, E2E 21/21 dans Chrome, Edge et Firefox.

**Partie 3, images personnelles (commitée le 15/12/2026, c995f343)** :
- dans la fenêtre d'une case : choisir un fichier, prendre une photo (champ affiché sur les écrans tactiles), reprendre une image déjà enregistrée (« Mes images ») ;
- image réduite à 800 px de côté au plus (1 000 px dans la v1) et réencodée en JPEG, ou en PNG si elle a des zones transparentes ; le réencodage retire les métadonnées (lieu, date) ;
- enregistrée dans la base avec la case seulement : annuler la fenêtre n'enregistre rien ; en cas d'échec (place insuffisante), message et case inchangée ;
- supprimer une case garde son image, pour permettre l'annulation et la réutilisation ; la page « Données » compte les images inutilisées du profil et les supprime après confirmation.

Vérifié le 15/12/2026 : 142/142 tests unitaires, E2E 22/22 dans Chrome, Edge et Firefox. **À vérifier à la main** : appareil photo et photos HEIC sur iPad, appareil photo sur Android. **[risque]** un autre onglet ouvert sur l'édition peut perdre une image qu'il pourrait encore rétablir par « Annuler ».

**Partie 4, gestion des grilles (commitée le 15/12/2026, 067e7fd1)** : page `#/grilles` (« Grilles » dans le menu).
- utiliser, modifier, renommer, dupliquer, exporter ou supprimer une grille du profil ; créer une grille vide (une page de 4 × 3) ou une grille d'exemple ;
- suppression définitive, après confirmation ; la dernière grille d'un profil ne se supprime pas ;
- **correction** : changer de grille est refusé si les dernières modifications de la grille ouverte ne s'enregistrent pas ; avant, elles pouvaient être perdues.

Vérifié le 15/12/2026 : 147/147 tests unitaires, E2E 23/23 dans Chrome, Edge et Firefox.

**Partie 5, actions et autres formes (commitée le 15/12/2026, b9e3b597)**, dans la fenêtre d'une case :
- formes du mot : ajouter, modifier (texte, prononciation, image, grammaire), supprimer, choisir celle de la case ; une nouvelle forme reprend l'image de la case ;
- nature du mot, genre, nombre, personne, temps : enregistrés, pas encore utilisés (ils serviront à l'accord et à la conjugaison) ; un temps inconnu venu d'un import est conservé ;
- actions au toucher, à l'appui long et au double toucher ; avertissement si les formes ne sont montrées par aucun geste ou si la case ne fait rien ;
- **correction** : un bouton enfoncé (langue, « Déplacer », forme choisie) devenait illisible au survol de la souris (texte clair sur fond clair).

Vérifié le 15/12/2026 : 150/150 tests unitaires, E2E 25/25 dans Chrome, Edge et Firefox.

**Partie 6, palettes de couleurs (commitée le 15/12/2026, 323949b4)** :
- les couleurs d'une case et le fond d'une page se choisissent dans une palette du profil ou librement ; la palette choisie reste la même d'un champ à l'autre ;
- chaque couleur a un nom pour les lecteurs d'écran (« vert clair, #bfef45 ») ; flèches du clavier pour passer de l'une à l'autre ;
- Réglages : créer, modifier, supprimer (avec confirmation) une palette, rétablir celles d'origine ; les cases gardent leurs couleurs ;
- les sept palettes de la v1 sont reprises ; leurs noms enregistrés ne changent pas, ils sont traduits à l'affichage.

Vérifié le 15/12/2026 : 155/155 tests unitaires, E2E 26/26 dans Chrome, Edge et Firefox.

**Partie 7, plusieurs cases à la fois (commitée le 15/12/2026, 3e3aecf0)** :
- « Plusieurs cases » puis un appui sur chaque case (ou « Tout choisir ») ; Échap met fin au choix ;
- changer ensemble couleurs, actions ou visibilité : seul ce qui est touché s'applique, le reste reste propre à chaque case ;
- supprimer les cases choisies ; chaque opération s'annule en une fois ;
- déplacer et dupliquer restent réservés à une seule case.

Vérifié le 15/12/2026 : 158/158 tests unitaires, E2E 27/27 dans Chrome, Edge et Firefox.

L'édition des grilles est complète.

## 3 decies. Profils (commités le 15/12/2026, 40b29c35)

Page `#/profils` (« Profils » dans le menu) :
- ouvrir, créer (grille d'exemple ou vide), modifier (nom, photo), exporter ou supprimer un profil ; la suppression se confirme et le dernier profil ne se supprime pas ;
- chaque profil a ses grilles, ses images, ses réglages et sa langue ; pas de mot de passe (dit à l'écran et dans l'aide) ;
- **correction** : changer de profil ou restaurer un fichier est refusé si les dernières modifications ne s'enregistrent pas (avant, elles étaient perdues) ;
- **correction** : un profil illisible ne bloque plus l'application, on peut en ouvrir un autre ou le supprimer.

Vérifié le 15/12/2026 : 164/164 tests unitaires, E2E 28/28 dans Chrome, Edge et Firefox.

## 3 undecies. Accord et conjugaison (commités le 15/12/2026, 9f6491ae)

Remplace l'action `pronomChangeInfo` de la v1 : l'accord **se déduit de la phrase affichée**, sans action à cocher. Effacer un mot le corrige.
- verbe : personne et nombre du dernier pronom ou nom (un nom = troisième personne) ; infinitif après un autre verbe ;
- nom : nombre du déterminant qui le précède ; adjectif : genre et nombre du nom ou du pronom, ou du déterminant s'il est avant le nom ;
- temps : présent, passé (passé, sinon imparfait), futur ; choix affiché si la grille a des verbes à plusieurs temps, non enregistré (présent à l'ouverture) ;
- la forme est choisie parmi celles de la case ; sans forme adaptée, la première est gardée ; une forme sans image garde celle de la case ;
- réglage « Accorder les mots selon la phrase », actif par défaut ;
- grille d'exemple : dossier « phrases » (page « Phrases », 25 cases en français, 22 en anglais), « moi » et « vous » pronoms, pluriel des fruits ; nouveaux profils et nouvelles grilles d'exemple seulement.

**Limites** : le sujet est le dernier pronom ou nom, même s'il est complément (« la pomme de nous ») ou coordonné (« toi et moi ») ; pas d'accord du participe passé.

Vérifié le 15/12/2026 : 174/174 tests unitaires, E2E 29/29 dans Chrome, Edge et Firefox.

## 3 duodecies. Formes des mots avec DBnary (commitées le 15/12/2026, 8be69916)

Bouton « Chercher les autres formes (Internet) » dans la fenêtre d'une case :
- le mot (et lui seul) est envoyé à DBnary, uniquement quand on appuie ; ni cookie ni adresse de la page ; pages « À propos » et « Aide » corrigées en ce sens ;
- une proposition par sens (« livre » masculin ou féminin, « petit » adjectif ou nom) ; le choix remplit la nature, la grammaire et ajoute les formes manquantes, sans rien retirer ; majuscules de la case reprises ;
- mot absent, service en panne ou hors ligne : message, la saisie à la main reste possible.

**Fait, vérifié le 15/12/2026** : le service n'a plus de conjugaisons. Aucune forme française ou anglaise n'a de personne (seuls le catalan et le serbo-croate en ont) et les verbes n'ont que l'infinitif ; la v1, qui en lisait le présent, ne peut donc plus rien remplir pour les verbes. En anglais, seuls les pluriels et les comparatifs sont donnés.

Conjugaisons françaises : voir §3 terdecies.

Vérifié le 15/12/2026 : 183/183 tests unitaires, E2E 30/30 dans Chrome, Edge et Firefox (réponse simulée) ; vrai service essayé dans Chrome depuis l'application (cheval, petit, manger, livre, mot inconnu).

## 3 terdecies. Conjugueur français (commité le 15/12/2026, 44f01148)

Bouton « Conjuguer (présent, imparfait, futur) » dans la fenêtre d'une case, proposé si le mot a la fin d'un infinitif et que l'interface est en français :
- fonctionne sans Internet ; les formes sont montrées, puis ajoutées à la case si on le demande ; rien n'est retiré ;
- règles pour les verbes en -er (manger, commencer, acheter, préférer, appeler, essuyer…), en -ir comme « finir » et en -dre comme « attendre » ; table pour les irréguliers ;
- « faire du vélo » : le verbe est conjugué, la suite est gardée ;
- verbe sans modèle connu (« clore », « gésir »…) ou pronominal (« se laver ») : signalé, pas conjugué ;
- orthographes retenues : « je paie », « je cèderai », « il épèle » (admises), « il appelle », « il jette ».

**Limites** : un mot en -er ou en -ir qui n'est pas un verbe (« hiver ») est conjugué si on le demande ; pas de passé composé, conditionnel, subjonctif ni impératif.

Vérifié le 15/12/2026 : 315 verbes comparés aux tableaux du Wiktionnaire, 5 619 formes confirmées, aucune erreur (« souvenir » et « enfuir », présentés là-bas à la forme pronominale ou impersonnelle, ont les mêmes formes) ; 212/212 tests unitaires, E2E 31/31 dans Chrome, Edge et Firefox.

## 3 quaterdecies. Élisions (commitées le 15/12/2026, c3d7306e)

Dans la barre de phrase et à la lecture : « je » + « aime » → « j'aime », « la » + « école » → « l'école ».
- mots concernés : je, me, te, se, le, la, de, ne, que (et « parce que », « est-ce que »…), jusque, lorsque, puisque, quoique ; « si » devant « il » et « ils » ; « ce » devant « est » et « était » ;
- h muet (« l'hôpital ») ou aspiré (« le haricot ») ; pas d'élision devant « oui », « onze », « yaourt », ni « le » devant « à » ;
- les cases ne changent pas, effacer un mot défait l'élision ; une prononciation personnalisée est gardée ;
- en français seulement ; désactivées avec l'accord automatique ; « étais » ajouté à la grille d'exemple.

**Limites** : contractions, voir §3 quindecies ; un mot touché seul est prononcé seul (« je », puis « aime ») ; quelques mots rares en h sont mal classés.

Vérifié le 15/12/2026 : règle du h comparée à 5 308 mots classés par le Wiktionnaire, environ 93 % d'accord, écarts sur des mots rares ; une soixantaine de mots courants relus ; 242/242 tests unitaires, E2E 31/31 dans Chrome, Edge et Firefox.

## 3 quindecies. Contractions (commitées le 15/12/2026, 551bd137)

Même mécanisme que les élisions, dans la barre de phrase et à la lecture :
- « à le » → « au », « à les » → « aux », « de le » → « du », « de les » → « des », aussi quand « le parc » est une seule case ; les deux mots n'en font plus qu'un à l'écran, et reviennent si l'on efface le suivant ;
- devant voyelle ou h muet : « cet arbre », « mon amie », « ton école », « son histoire » ; « bel », « nouvel », « vieil », « fol », « mol » si la case suivante a la nature « nom » ;
- pas de contraction devant un verbe (« à le voir ») : il faut que la case du verbe ait sa nature.

**Limites** : « de le voir » devient « du voir » si « voir » n'a pas de nature ; « de » + « des » reste tel quel (« envie de des pommes »), « pas un » ne devient pas « pas de ».

Vérifié le 15/12/2026 : 272/272 tests unitaires, E2E 31/31 dans Chrome, Edge et Firefox.

## 3 sexdecies. Impression des grilles (commitée le 16/12/2026)

Page `#/impression`, ouverte par « Imprimer » dans « Mes grilles » :
- une feuille par page, cases étirées sur toute la feuille ; choix des pages, A4, A3 ou A5, paysage ou portrait, nom des pages, couleurs ; aperçu identique à l'impression ;
- les dossiers portent le numéro de la feuille de leur page (« p. 3 ») ; les cases masquées ne s'impriment pas ;
- bas de page : mentions des pictogrammes (catalogue du paquet, sinon nom de la bibliothèque), nom de la grille, numéro de feuille ;
- taille du texte commune à la page, réduite seulement pour un texte qui ne tient pas ;
- PDF par la fenêtre d'impression du navigateur, sans dépendance (la v1 utilisait une fenêtre séparée, jspdf et html2canvas).

**CI** : celle de 551bd137 a échoué dans Firefox (30/31) sur un message intermittent du service worker à propos d'un pictogramme absent ; l'E2E l'ignore désormais, comme il le faisait déjà dans Chrome.

**Limites** : en-tête et pied de page personnalisés de la v1 (texte ou image) non repris ; une forme par case (la première).

Vérifié le 15/12/2026 : PDF produits avec Chrome en A4 paysage (relu) et portrait (nombre de feuilles et format) : 6 feuilles, aucune feuille blanche ; 278/278 tests unitaires, E2E 32/32 dans Chrome, Edge et Firefox (aperçu et appel de l'impression). **À vérifier à la main** : impression réelle dans Firefox et Safari (iPad), vraie imprimante.

## 3 septdecies. Point d'étape du 15/12/2026 au soir et ordre du jour

**Fait le 15/12/2026, commité et poussé** :

| Contenu | Commit |
|---|---|
| Édition des grilles : cases, pages, images personnelles | 5cd294d5, 00cd42f5, c995f343 |
| Page « Mes grilles » | 067e7fd1 |
| Actions et autres formes, palettes, plusieurs cases à la fois | b9e3b597, 323949b4, 3e3aecf0 |
| Page « Profils » | 40b29c35 |
| Accord et conjugaison selon la phrase | 9f6491ae |
| Formes des noms et adjectifs par DBnary | 8be69916 |
| Conjugueur français sans réseau | 44f01148 |
| Élisions, contractions | c3d7306e, 551bd137 |

**Commité le 16/12/2026** : impression des grilles (§ 3 sexdecies), correction du test E2E pour Firefox, ce point d'étape. Sur ce code : 278/278 tests unitaires, E2E 32/32 dans Chrome, Edge et Firefox.

**CI** : rouge sur 551bd137 (Firefox, 30/31), verte le 16/12/2026 sur 93fc9708 (Chrome et Firefox 32/32). Le message de Firefox étant intermittent, à surveiller sur les passages suivants.

**Ordre du jour de la prochaine séance** :
1. ~~Commiter l'impression et la correction de l'E2E, vérifier la CI~~ : fait le 16/12/2026.
2. ~~Import TD Snap (`.spb`, `.sps`)~~ : commité le 16/12/2026 (§ 3 octodecies).
3. ~~Import LifeCompanion (`.lcc`, `.lccm`)~~ : § 3 quatervicies. Proloquo et Speak For Yourself : abandonnés le 16/12/2026 (hors licence).
4. ~~Export `.xlsx`~~ : commité le 16/12/2026 (§ 3 novodecies). Générateur de grille : § 3 tervicies.

**À faire à la main** : impression sur une vraie imprimante, depuis Firefox et l'iPad ; AugCom sur iPad et Android ; lecteurs d'écran.

**À décider avant le déploiement** : hébergement du paquet de pictogrammes (environ 1,6 Go sans Parler Pictos), accord du RÉCIT pour Parler Pictos (§ 6), publication de `docs/site/` sur `gh-pages`, essai sur le serveur sous `/stable/`.

## 3 octodecies. Import TD Snap (commité le 16/12/2026)

Page « Données » : un fichier `.spb` ou `.sps` se choisit comme un `.augcom` ; un résumé dit ce qui ne sera pas repris, puis la grille s'ajoute au profil. Code dans `src/app/core/imports/`. Ces fichiers sont des bases SQLite, lues avec `sql.js` 1.17 (MIT, accord de l'utilisateur), chargé seulement à l'import : le démarrage ne grossit pas, mais le moteur (688 Ko) est mis en cache pour le hors ligne.

Repris : pages, dispositions, places et tailles, textes et messages, couleurs, dossiers, images ajoutées par l'auteur, cases masquées, barre latérale (colonne à gauche de chaque page).

**Différences avec la v1** :
- les actions (ajouter, prononcer, retour, accueil, volume, clavier) viennent des commandes du fichier, et non du texte des cases ;
- les images de l'auteur sont reprises (la v1 les ignorait) ;
- les lignes qu'on fait défiler dans Snap deviennent des pages « Suite », sans colonne ajoutée exprès ;
- l'accueil d'un `.spb` n'est plus la page d'identifiant 4.

**Fait** : le format n'est pas documenté ; le sens des commandes est déduit de deux fichiers réels.

**Limites** :
- les symboles SymbolStix (propriétaires) sont remplacés par le pictogramme du même mot, ou de l'infinitif (ci-dessous) ; un homonyme peut encore donner une image fausse (« pas » : la marche, et non la négation) : **images à relire après l'import** ;
- prédiction, terminaisons, touches Majuscule, Espace et Effacer, partage, tableau blanc : non repris ;
- les touches de clavier ajoutent chaque lettre comme un mot ; les sons enregistrés sont lus par la synthèse vocale ;
- le fichier « Speak For Yourself » de la v1 (`speakForYourselfParser.ts`) est un autre format : non traité, import abandonné le 16/12/2026.

Vérifié le 16/12/2026 avec Chrome : fichier de 1 page (12 cases) et classeur de 123 pages (133 pages, 9 227 cases dans AugCom) lus en moins de 0,5 s, ajoutés en 0,3 s et 6 s ; 4 523 images trouvées sur 8 947 avec la seule bibliothèque `FR_Pictogrammes_couleur`. 290/290 tests unitaires, E2E 33/33 dans Chrome, Edge et Firefox. Ces deux fichiers ne sont pas dans le dépôt. **À vérifier à la main** : iPad et tablette Android (choix du fichier, mémoire).

**Images des verbes conjugués (commitées le 16/12/2026)** : « mange » prend le pictogramme de « manger », grâce au conjugueur (français seulement ; `core/pictograms/verb-match.ts`, choix dans `core/imports/word-image.ts`).
- La couleur des verbes est reconnue dans chaque grille (au moins cinq verbes différents et la moitié des mots de cette couleur). L'infinitif ne sert alors que sur ces cases : « bois » y est « boire », le matériau ailleurs.
- Sans couleur de verbes, un mot à la fois nom et verbe reste sans image. Une forme de plusieurs verbes aussi, sauf « suis » (être).
- **Limite** : sans couleur de verbes, un nom sans pictogramme qui est aussi une forme de verbe prend l'image du verbe (« raie » → « rayer »).

Vérifié le 16/12/2026 sur le classeur de 123 pages : 5 533 images sur 8 947 (4 523 avant) ; les 27 formes conjuguées trouvées, relues une par une, ont le bon infinitif. 296/296 tests unitaires, E2E 33/33 dans Chrome, Edge et Firefox.

## 3 novodecies. Export `.xlsx` (commité le 16/12/2026)

« Exporter les mots », dans « Mes grilles », crée un classeur de deux feuilles :
- **Arborescence**, comme dans la v1 : un mot par ligne, décalé d'une colonne par niveau de dossier, dossiers en gras ;
- **Cases** (nouveau) : une ligne par case, avec page, place, texte, prononciation, autres formes, nature, page ouverte, case masquée ; titres figés et filtres.

**Différences avec la v1** :
- chaque page figure sous la case qui l'ouvre par le chemin le plus court (la v1 suivait le premier lien venu, ce qui décalait beaucoup les grilles aux liens nombreux) ;
- les pages sans accès depuis l'accueil sont ajoutées à la fin ;
- le fichier est écrit sans dépendance (`shared/xlsx.ts`, contenu dans `core/exports/board-spreadsheet.ts`).

**Limites** : sans images ; non compressé (2 Mo pour 9 227 cases) ; ne se réimporte pas.

**Question** : la v1 a aussi un export Word (`.docx` : mots et images, un tableau par dossier), absent de la liste des décisions du 14/12/2026. Le reporter ?

Vérifié le 16/12/2026 : grille d'exemple et classeur de 133 pages ouverts dans Excel et LibreOffice, toutes les lignes présentes ; 303/303 tests unitaires, E2E 33/33 dans Chrome, Edge et Firefox.

## 3 vicies. Consommation, cohérence graphique, ergonomie (commité le 16/12/2026)

**Consommation de l'application**, mesurée dans Chrome avec un classeur de 133 pages (1 611 pictogrammes) :

| Mesure | Avant | Après |
|---|---|---|
| Téléchargement à la première ouverture | 164 Mo (3 518 requêtes) | 74 Mo (1 612 requêtes) |
| Paquet de pictogrammes absent, 30 s | 8 101 requêtes, sans fin | 124 requêtes |
| Mémoire après 40 modifications de plus | 195 Mo | 12 Mo |
| Durée d'une modification (médiane) | 134 ms | 74 ms |

- Mise en cache des pictogrammes (`PictogramPrefetchService`, `OfflineService.cachePictograms`) : une seule à la fois, relancée seulement si la liste des pictogrammes change ; une image absente n'est pas redemandée ; rien si l'appareil économise les données.
- `updateBoard` garde l'objet des pages inchangées (`shared/same-data.ts`) : l'annulation les partage.
- Au repos, l'application ne consomme presque rien (0,02 s de processeur en 10 s).

**Projet** : la CI ne se lance plus sur une PR qui ne change que la documentation. Sous IntelliJ, exclure de l'indexation `.angular`, `coverage`, `public/pictogrammes` (réglage local, `.idea/` n'est pas dans Git).

**Cohérence graphique** : plus de cadre bleu autour des titres ; bouton « Choisir un fichier » comme les autres ; coin des dossiers visible dans tous les thèmes ; cadre de la case choisie par-dessus l'image ; parties repliables communes (`ac-details`).

**Ergonomie** :
- communication : « Effacer », « Tout effacer » et « Modifier » écrits sous ou à côté des icônes ; sur téléphone, logo et langues masqués pendant la communication et la modification ;
- « Mes grilles » : utiliser, modifier, imprimer ; le reste sous « Autres actions » ;
- fenêtre d'une case : mot, image et page ouverte d'abord ; taille et couleurs, autres formes, actions repliées (leurs avertissements restent visibles) ;
- Réglages : délais en secondes, mots courants pour la voix, palettes repliées.

## 3 unvicies. Version 1 retirée du projet (16/12/2026, demande de l'utilisateur)

Le dossier `legacy/` ne servait ni au site ni à la CI ; il pesait 2,5 Go sur le poste.
- **Code de la v1** : dans l'historique, commit `6e8f37f8` de `master` (`git show 6e8f37f8:src/app/…`). Fichiers d'essai LifeCompanion : `src/assets/fileForTest/`.
- **Pictogrammes et index** (52 898 fichiers et 8 index, dont les CSV Proloquo) : déplacés dans `Documents/AugCom-pictogrammes`, hors du dépôt. Contrôle : `build-pack.mjs --dry-run` donne le même bilan avant et après (52 856 images).
- **Captures des tutoriels** : `docs/images/v1/`.

## 3 duovicies. Fluidité : préchargement et transitions (commité le 16/12/2026)

- **Préchargement** : les pages se chargent dans les temps libres du navigateur, une fois la grille et ses images affichées (`IdlePreloadingStrategy`) ; pas si l'appareil économise les données.
- **Transitions** (`styles/_motion.scss`) : fondu de 200 ms entre les pages et à l'ouverture des fenêtres, de 120 ms à l'ouverture d'un dossier. Aucune si le système limite les animations. Pas de `withViewTransitions` : le navigateur ignore les appuis pendant l'animation.

Premier clic sur chaque page, réseau lent (200 Ko/s, 150 ms) et processeur ralenti 4 fois, médiane de 5 essais :

| | Avant | Après |
|---|---|---|
| Grilles | 504 ms | 141 ms |
| Profils | 437 ms | 48 ms |
| Réglages | 463 ms | 101 ms |
| Données | 561 ms | 44 ms |
| Aide | 224 ms | 95 ms |
| Premier affichage de la grille | 3,52 s | 3,60 s |

308/308 tests unitaires, E2E 33/33 dans Chrome, Edge et Firefox.

## 3 tervicies. Générateur de grille (commité le 16/12/2026)

Page « Grilles », « Nouvelle grille », contenu « Liste de mots » : une case par mot, dans l'ordre, avec son pictogramme. La grille s'ouvre ensuite en modification, avec le nombre de mots illustrés. Code : `core/generator/`, `pages/boards/word-list-form.component.ts`.

**Différences avec la v1** :
- pas de page à part ; taille calculée si elle n'est pas donnée ;
- expressions acceptées (« pomme de terre ») : une par ligne ou séparées par des virgules ; une seule ligne sans virgule se découpe aux espaces, comme dans la v1 ;
- la grille s'ajoute au profil (la v1 remplaçait la grille ouverte) ;
- image cherchée sans l'article, au singulier, puis à l'infinitif ; pas d'image « approchante » (la v1 prenait le premier nom qui contenait le mot), une image fausse gênant plus qu'une image absente ;
- bibliothèque préférée au choix parmi toutes celles du paquet ;
- **non repris** : la dictée de la liste. Le clavier des tablettes et Windows (Windows + H) dictent dans tout champ ; celle du navigateur envoie la voix à un serveur. À décider.

**Corrigé en l'essayant avec de vraies bibliothèques** (Mulberry et ARASAAC) :
- faux amis des mots-clés traduits de l'anglais : « manger » donnait une mangeoire, « une » la lettre A, « je » la lettre I (`matchWords`, aussi utilisé par l'import TD Snap) ;
- 3 363 images vides (0 octet) d'ARASAAC en couleurs étaient annoncées par le paquet ; elles l'étaient déjà dans la dernière v1, et intactes avant juin 2022 (§ 6). `build-pack.mjs` les ignore : 49 493 images au lieu de 52 856. Le choix d'une bibliothèque complète reste à faire avant de publier le paquet.

**Limites** : « encore », « fini » ou « j'ai faim » n'ont pas d'image dans ces bibliothèques sous ce nom ; nature des mots non remplie (pas d'accord ni de conjugaison automatiques).

317/317 tests unitaires, E2E 34/34 dans Chrome, Edge et Firefox.

## 3 quatervicies. Import LifeCompanion (commité le 16/12/2026)

Page « Données », fichiers `.lcc` et `.lccm`. Code : `core/imports/life-companion-converter.ts` (conversion, fonction pure), `life-companion-import.service.ts` (archive, images, ajout), `import-images.ts` (commun avec TD Snap), `shared/unzip.ts` (lecture ZIP par le navigateur, sans dépendance).

**Fichiers étudiés** : la configuration publique « CommuniPlus » (Centre de Kerpape, CoWork'HIT, LifeCompanion 1.7.0) dans les deux formats. Les XML de configuration, de liste de touches et de séquences y sont identiques. Le `.lccm` (version mobile, 60 Mo) contient 1 325 des 1 326 images citées, le `.lcc` (14 Mo) seulement 12 : **préférer le `.lccm`**. Ces fichiers ne sont pas dans le dépôt ; les tests fabriquent une petite archive.

**Conversion** :
- la grille qui affiche la liste de touches devient une page par dossier, avec des pages « suite » ; les autres grilles deviennent des pages ;
- les barres de menu latérales sont réunies dans une page « Menu », ouverte par une case de chaque page ;
- couleurs héritées de la grille, de la pile ou de la configuration ; icônes recolorées en blanc peintes sur le fond de leur case (invisibles sinon) ;
- lignes et colonnes vides retirées (place de la barre de texte et des prédictions), sauf dans les pages de la liste de touches, où chaque case garde sa place ;
- commandes de la barre de phrase (dire, effacer) ignorées : AugCom a les siennes ;
- écartés et comptés : jeux, minuteurs, dessin, séquences, prédictions, textes calculés ;
- images : version retouchée de l'archive, sinon pictogramme installé de même empreinte, sinon image de l'archive, sinon pictogramme du même mot.

**Vérifié dans Chrome avec les vrais fichiers** (161 pages, 2 670 cases, 1 788 cases à illustrer ; 31 pages et 53 cases annoncées comme non reprises) :

| Fichier | Paquet de pictogrammes | Cases illustrées | Durée de l'ajout | Images enregistrées |
|---|---|---|---|---|
| `.lccm` | non | 1 788 | 3 s | 41 Mo |
| `.lccm` | oui | 1 788 | 2 s | 1,4 Mo |
| `.lcc` | oui | 1 788 | 1,5 s | 0,4 Mo |
| `.lcc` | non | 5 | 1,4 s | 0,4 Mo |

Le premier essai prenait 125 s (réencodage de chaque image) : les PNG déjà petits sont maintenant gardés tels quels à l'import.

**Corrigé en route** : la grille ouverte n'était pas retenue si la page était rechargée moins d'une demi-seconde après le choix (défaut antérieur ; le test E2E hors ligne ne passait que grâce à lui). `selectBoard` enregistre maintenant sans délai.

**Limites** :
- sans paquet installé, les pictogrammes venus du `.lccm` sont enregistrés comme images personnelles : leur bibliothèque et leur licence (ARASAAC…) ne sont pas reconnues ;
- les pages du cahier de vie, du planning et des tests sont reprises comme de simples cases ;
- anciens fichiers LifeCompanion (noms longs, couleurs `r;g;b;a`) : lecture déduite du code de la v1, non essayée sur un vrai fichier ;
- une modification de case faite moins d'une demi-seconde avant un rechargement peut encore être perdue (hypothèse : même cause, non mesurée).

328/328 tests unitaires, E2E 35/35 dans Chrome, Edge et Firefox.

## 3 quinvicies. Premiers retours d'essai de l'utilisateur (16/12/2026)

- **Dossiers** : toucher un dossier ouvre seulement sa page (il ajoutait aussi son nom à la phrase, comme dans la v1). Une case qui devient un dossier perd ses actions par défaut, et les retrouve si elle redevient un mot ; des actions choisies à la main sont gardées (`interactionsFor`). Schéma de grille **version 2** : les grilles en version 1 sont converties à la lecture. Limite : un dossier de version 1 réglé exprès pour écrire et dire son mot perd aussi ces actions.
- **Temps des verbes** : le choix présent / passé / futur ne s'affiche que sur une page qui contient des verbes, avec l'étiquette « Verbes : », en un seul sélecteur.
- **Thèmes** : blanc ou noir, comme GazePlay-Eval, par un bouton soleil ou lune dans l'en-tête ; blanc par défaut. « Comme l'appareil » est retiré (sous un Windows sombre, AugCom s'ouvrait en noir) : ce choix devient « Clair ». Le contraste renforcé est une case à part, en blanc comme en noir ; l'ancien thème « contraste renforcé » devient « Sombre » avec contraste renforcé. Le thème clair ne peut plus être assombri par le navigateur (`only light`) ni par Dark Reader (`darkreader-lock`, non essayé avec l'extension).
- **Boutons** : groupes de boutons et boutons seuls centrés, dans les fenêtres et les pages.
- **Navigation** : « Communiquer » devient « Grille en cours », « Grilles » devient « Mes grilles ».
- **Écran de modification** : les commandes de la page (réglages, nouvelle page, impression) sont dans un menu « Options » avec une explication sous chacune ; les outils d'une case n'apparaissent que lorsqu'une case est choisie ; boutons − et + pour les colonnes et les lignes.
- **Import LifeCompanion** (CommuniPlus) : 629 dossiers ouvrent seulement leur page ; « Je veux ... » et « J'ai un problème avec ... » écrivent aussi leur début de phrase, comme dans le fichier d'origine.

333/333 tests unitaires, E2E 35/35 dans Chrome, Edge et Firefox.

### Point d'étape du 16/12/2026 au soir et ordre du jour

**Fait le 16/12/2026** : impression, import TD Snap, export `.xlsx`, optimisation et ergonomie, v1 retirée, préchargement et transitions, générateur de grille, import LifeCompanion, licences et images vides des pictogrammes, paquet de pictogrammes et essai local sous `/stable/`, puis les retours d'essai ci-dessus.

**À faire à la reprise**
1. Vérifier la CI du dernier commit (PR brouillon #498) : non vérifiée le soir du 16/12.
2. Suite de l'essai local par l'utilisateur : thème clair bien blanc dans son navigateur, dossiers, menu « Options », boutons centrés. Autres retours à corriger.
3. Relire `docs/site/` (pages du site) : « Communiquer » s'appelle « Grille en cours » ; ajouter LifeCompanion, le générateur de grille, l'export `.xlsx` et les nouveaux thèmes. Publication sur `gh-pages` au déploiement, avec accord.

**Du côté de l'utilisateur**
- message au RÉCIT pour publier Parler Pictos ;
- essais sur tablette (iPad, Android), avec un lecteur d'écran et avec une imprimante ;
- envoi de `dist/AugCom.zip` (à jour des retours d'essai) et de `dist/AugCom-pictogrammes.zip` sur le serveur, voir `docs/developpeur/PICTOGRAMMES.md`.

**Laissé de côté, sauf demande** : export Word, dictée du générateur de grille. Imports Proloquo et Speak For Yourself abandonnés.

## 4. Phases suivantes (à valider une par une)

| Phase | Contenu | État |
|---|---|---|
| 1. Outillage | socle Angular 21, Vitest, E2E, CI, archive de déploiement, v1 dans `legacy/` | terminée (voir §3) |
| 2. Données | nouveau modèle typé, couche IndexedDB unique, sauvegarde automatique, nouveau `.augcom` versionné | commitée (voir §3 bis) |
| 3. Interface | système de design par jetons, thèmes, priorité tablette, un seul système de style ; écran de communication | commitée (voir §3 ter) |
| 4. Accessibilité | clavier complet, focus, grandes cibles, contrôles automatiques, `docs/ACCESSIBILITE.md` | commitée (voir §3 quater) |
| 5. Traduction | langue enregistrée dans le profil, langue du navigateur au premier lancement, voix par langue, erreurs traduites | commitée (voir §3 quinquies) |
| 6. Performance et PWA | index chargés à la demande, Web Worker, manifest, hors ligne, pictogrammes hors du dépôt, licences | commitée (voir §3 sexies) |
| 7. Documentation utilisateur | guide et lexique dans l'application, site de présentation | commitée (voir §3 septies) |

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

### Vérification de toutes les bibliothèques (16/12/2026)

Pages des auteurs lues ce jour, archives de web.archive.org pour les anciennes versions. Lecture des textes, pas un avis juridique.

| Bibliothèque | Licence retenue | Source | Publiable |
|---|---|---|---|
| Mulberry (SVG et PNG) | CC BY-SA 4.0 (2.0 UK jusqu'à janvier 2019) | `LICENSE.txt` du dépôt `mulberrysymbols/mulberry-symbols` et son historique | oui |
| ARASAAC (3 jeux) | CC BY-NC-SA (4.0 d'après le lien de l'Aula Abierta) | notice jointe aux images, <https://aulaabierta.arasaac.org/en/terms-of-use>, textes du site arasaac.org | oui, sans usage commercial |
| Sclera | CC BY-NC 2.0 BE | <https://www.sclera.be/fr/picto/copyright> | oui, sans usage commercial |
| Font Awesome 4 | SIL OFL 1.1 (polices), et non CC BY 4.0 qui vaut pour les versions 5 et suivantes | <https://fontawesome.com/v4/license/> | oui ; logos de marques seulement pour désigner la marque |
| Parler Pictos | CC BY-NC-SA 4.0 **à confirmer** | voir ci-dessous | **attendre l'accord** |

- **Version de Font Awesome (déduit)** : les icônes présentes (Gratipay, Viacoin, MaxCDN…) sont celles de la série 4.
- **Parler Pictos (fait)** : la page d'accueil archivée en mai 2020 renvoyait à CC BY-NC-SA 4.0 ; ce lien n'y est plus en mai 2022. Le site actuel annonce à la fois des ressources « libres et gratuites, sans exception », « Tous droits réservés » et des conditions générales qui interdisent toute reproduction sans accord écrit. Une licence Creative Commons ne se retire pas pour les copies déjà reçues, mais rien ne prouve que nos fichiers datent de cette période (ajoutés à la v1 en juin 2022). Demander un accord écrit au RÉCIT ; d'ici là, ne pas publier cette bibliothèque.
- **Sclera** : un usage commercial demande un accord signé ; AugCom est gratuit.
- **ARASAAC** : accord non nécessaire d'après la licence pour un usage non commercial avec mention ; les prévenir reste une courtoisie utile.
- **Mulberry (fait)** : nos 3 436 SVG (version 3.4) sont identiques à ceux du dépôt officiel au commit `c7a36cd`, qui porte la licence 4.0.
- **Mentions** : affichées dans « À propos », sur les impressions et dans `LICENCES.md` du paquet.

### Images vides d'ARASAAC en couleurs : origine retrouvée (16/12/2026)

- **Fait** : 3 369 images (dont 3 363 citées par l'index) et la notice de licence de `FR_Pictogrammes_couleur` font 0 octet. Elles étaient intactes à leur ajout (commit `b2b89d14e`, juin 2020) ; le commit `2635db6ab` (juin 2022, « lcc to augcom ») les a vidées, avec `LICENSE.txt`, `VERSION.txt` et `categories.pdf` de Mulberry.
- **Vérifié** : les 3 369 originaux s'extraient de l'historique et s'ouvrent tous (PNG, environ 500 × 500, 185 Mo) ; les autres images du dossier n'ont pas changé depuis 2020. Aucun téléchargement n'est donc nécessaire.
- **Fait, avec l'accord de l'utilisateur** : les 3 373 fichiers vides de `Documents/AugCom-pictogrammes` ont été remplacés par leurs originaux (empreintes Git vérifiées), les autres fichiers n'ont pas été touchés. Bilan du paquet : 52 856 images, 1 675 Mo ; sans Parler Pictos, 50 386 images, 1 621 Mo.

## 7. Anomalies relevées en route (non corrigées)

- **Fait** : `TileComponent.action`, retour à la page précédente par un dossier : `pathTab.slice(0, length - 1)` utilise `length` global (`window.length`, nombre de cadres, 0 en général) au lieu de `pathTab.length` ; le résultat n'est juste que par hasard (`slice(0, -1)`).
- **Fait** : `DATABASE(FR|EN).md` montrait le code de création de table sous « ajouter des données » et inversement (corrigé dans `docs/`).
- **Fait** : les modifications de l'utilisateur par défaut (id `1`) ne sont jamais enregistrées (`IndexeddbaccessService.update()` / `updateConfig()`).
- **Hypothèse** : `BoardService.resetBoard()` ne réinitialise pas une grille modifiée en place (même objet `Board`). À vérifier à l'écran.
