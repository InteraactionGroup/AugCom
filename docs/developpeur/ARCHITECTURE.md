# Architecture d'AugCom (version 1)

> Ce document décrit le code de la **version 1** (Angular 9), relevé le 14/12/2026 et retiré du projet le 16/12/2026. Il reste [consultable dans l'historique](https://github.com/InteraactionGroup/AugCom/tree/6e8f37f8) (commit `6e8f37f8`) ; les chemins ci-dessous sont relatifs à cette version. Il sert de carte pour reporter les fonctions dans AugCom 2.0 (racine du dépôt, décrite dans [`CLAUDE.md`](../../CLAUDE.md)). Suivi : [`MODERNISATION.md`](../suivi/MODERNISATION.md).

## Vue d'ensemble

AugCom est une application monopage Angular, sans serveur : tout tourne dans le navigateur et les données restent dans le navigateur (IndexedDB et `localStorage`). En production, un service worker la rend utilisable hors ligne (en théorie : voir les limites dans `CLAUDE.md`).

```
src/
├── app/
│   ├── components/        67 composants (pages, barres, cases, boîtes de dialogue, imports)
│   ├── services/          28 services partagés (état global et logique)
│   ├── data/              ExempleOfBoard.ts : grille par défaut
│   ├── types.ts           modèle de données (Grid, GridElement, Page, User, Configuration…)
│   ├── libTypes.ts        formes des index de pictogrammes
│   ├── csvType.ts, sparqlJsonResults.ts
│   ├── animations.ts      animations entre les routes
│   ├── app.module.ts      NgModule unique (tous les composants y sont déclarés)
│   └── app-routing.module.ts
├── assets/
│   ├── libs/              images des bibliothèques de pictogrammes (~1,6 Go en local)
│   ├── *.json             index de pictogrammes, dictionnaire de traduction (multilinguism.json)
│   ├── js/                scripts globaux (sql.js, annyang…)
│   ├── icons/, images/    icônes de l'interface, logos
│   ├── tuto/              captures des tutoriels et de l'aide
│   └── fileForTest/       fichiers utilisés par les tests
├── environments/
├── index.html, main.ts, polyfills.ts, styles.css, manifest.webmanifest
```

## Démarrage et navigation

1. `main.ts` démarre `AppModule`. `AppComponent` détecte le navigateur ; Firefox et Safari voient un avertissement bloquant (on peut passer outre).
2. `MainComponent` contient le `router-outlet` et les animations de route. `DwellCursorComponent` et `PopupComponent` sont toujours présents.
3. À la création d'`IndexeddbaccessService`, `loadUsersList()` ouvre la base `saveAugcom` (la crée au premier lancement avec les valeurs par défaut), charge la liste des utilisateurs et, si `localStorage.logged` existe, recharge l'utilisateur connecté.
4. Route par défaut : `#/logging` (`UserPageComponent`) : choix, ajout ou suppression d'un utilisateur. Le choix enregistre `logged`, `name`, `image` dans `localStorage` puis `loadInfoFromCurrentUser()` charge configuration, palettes et grille, et navigue vers `keyboard`.
5. Les routes sans préfixe (`keyboard`, `edit`, `settings`, `account`, `share`, `print`, `generatorGrid`) sont protégées par `AuthGuardService` (simple présence de `logged`). Les routes `:lang/…` servent la variante AFSR ; `:lang/connect/:id` charge un utilisateur par son id.

## Page de communication (`keyboard`)

```
KeyboardComponent
├── UsertoolbarComponent   barre du haut : menu, édition, verrou des options, recherche, reconnaissance vocale
├── DialogbarComponent     barre de phrase (vignettes ajoutées, lecture, effacement)
├── LayoutComponent        grille angular-gridster2 de la page courante
│   └── TileComponent      une case
└── SnapBarComponent
```

- **Page courante** : `BoardService.currentPath` (ex. `#HOME.idPage.idSousPage`) ; `getCurrentFolder()` en donne la dernière page. Les cases affichées sont celles de `Page.ElementIDsList` (`BoardService.getNormalTempList()`).
- **Interactions d'une case** (`TileComponent`) : `pointerdown`/`pointerup` (et `touchstart`/`touchend`) mesurent l'appui pour distinguer `click`, `longPress` (`LONGPRESS_TIMEOUT_VALUE`) et `doubleClick` (`DOUBLE_CLICK_TIMEOUT_VALUE`) ; `pointerenter`/`pointerleave` déclenchent la **fixation** (`DWELL_TIME_TIMEOUT_VALUE`, indicateur de `DwellCursorService`) si elle est activée.
- **Actions** (`TileComponent.action`) : chaque interaction de `GridElement.InteractionsList` liste des actions exécutées dans l'ordre : `display` (ajoute la vignette à la barre de phrase, `HistoricService.push`), `say` (synthèse vocale, `HistoricService.say`), `otherforms` (affiche les formes alternatives), `backFromVariant`, `back`, `backHome`, `pronomChangeInfo`, `turnupvolume`, `turndownvolume`, `mute`.
- **Dossiers** : une case dont `Type` est `{GoTo: idPage}` ajoute la page au chemin (ou remonte si c'est la page précédente).
- **Grammaire** : la nature (`PartOfSpeech`) met à jour la personne, le genre et le nombre courants (`currentVerbTerminaison`, `currentNounTerminaison`) ; `BoardService.getLabel()` choisit la forme de `ElementFormsList` correspondante (conjugaison, accord). Les formes peuvent venir de DBnary (`DbnaryService`, service SPARQL distant).
- **Synthèse vocale** : `HistoricService` (Web Speech API), voix `CURRENT_VOICE_VALUE`, volume, débit et hauteur de `ConfigurationService`.

## Édition

- Le mode édition (`UsertoolbarService.edit`) ajoute le bouton « + » et les poignées gridster (déplacer, redimensionner) ; un double clic sur une case ouvre `EditionComponent` (`#/edit`, `PendingChangesGuard`).
- `EditionService` garde la case en cours de modification : informations, apparence (couleurs, image ou pictogramme via `ImageSelectionPageComponent` et la recherche dans les bibliothèques), autres formes (`AlternativeFormsComponent`), interactions.
- `GeneratorGridComponent` (`#/generatorGrid`) crée une grille à partir d'un nom, d'un nombre de lignes et de colonnes et d'une liste de mots (pictogrammes trouvés dans les bibliothèques).
- Après une modification, `IndexeddbaccessService.update()` enregistre grille, palettes et configuration (sauf pour l'utilisateur par défaut, id `1` : voir `CLAUDE.md`).

## Paramètres (`account`)

`AccountComponent` + `AccountMenuComponent` affichent un menu de rubriques ; chacune est un composant : compte (`account-information`), sauvegardes (`saves`), apparence (`application-theme`, `pictogram-style`, `palettes`), visualisation (`visualisation`, `page-title-management`, `grid-format-management`), langue (`langue`), interactions (`settings` : appui long, double clic, fixation), import (`import`), export (`export`, `exportStyle`), impression (`print`), réinitialisations (`reset-grid`, `reset-configuration`).

## Stockage

Détail dans [BASE-DE-DONNEES-FR.md](BASE-DE-DONNEES-FR.md). En résumé : base IndexedDB `saveAugcom` v1 (`UserList`, `Grid`, `Palette`, `Configuration`), clés `logged`, `name`, `image` dans `localStorage`.

## Imports et exports

| Fonction | Composant / service | Format |
|---|---|---|
| Sauvegarde complète, pages | `import`, `export`, `export-save-dialog` | `.augcom` (JSON) |
| Utilisateur | `import-user`, `export-save-user-dialog` | `.useraugcom` |
| Speak For Yourself / TD Snap | `spb2aug`, `speakForYourselfParser.ts` | `.spb`, `.sps` (SQLite, lu avec sql.js) |
| LifeCompanion | `life-companion2aug` | `.lcc` (archive XML) |
| Proloquo | `proloquoParser.ts` | — |
| PDF, impression | `export`, `print.service.ts`, `exportStyle` (en-tête, pied de page) | PDF (jspdf, html2canvas) |
| Tableau | `export` | `.xlsx` |

## Pictogrammes

`SearchPictoInLibraryService.searchInLib()` cherche dans les index JSON ARASAAC (noir et blanc, couleur) et Mulberry, filtre par inclusion et similarité (distance de Levenshtein ≥ 0,5), trie par longueur et garde les 100 premiers. Les images sont lues dans `src/assets/libs/<bibliothèque>/`. Les dossiers `FR_Pictogrammes_couleur` et `FR_Noir_et_blanc_pictogrammes` (pictogrammes ARASAAC nommés en français), utilisés par `alternative-forms` et `generator-grid`, figurent dans `.gitignore` mais sont suivis par Git (commités avant la règle). Toutes les images de `src/assets/libs/` (52 898 fichiers) sortiront du dépôt avec AugCom 2.0.

## Traduction

`MultilinguismService.translate(id)` lit `src/assets/multilinguism.json` (`{id, FR, EN}`), selon `ConfigurationService.LANGUAGE_VALUE`. Une vingtaine de textes sont encore choisis par un ternaire `LANGUAGE_VALUE === 'FR' ? … : …` dans le code.

## Tests

Un fichier `.spec.ts` par composant et par service (Karma, Jasmine, ChromeHeadless) : 150 tests, essentiellement des tests de création. `e2e/` contient une configuration Protractor qui n'est plus utilisée.
