# AugCom

AugCom est une application web libre de **communication alternative et améliorée (CAA)**. Elle permet de composer des phrases avec des grilles de pictogrammes, lues par la synthèse vocale, et s'utilise à la souris, au toucher ou au regard (sélection par fixation, pour l'oculomètre). Elle fait partie des logiciels du groupe [InterAACtion](https://github.com/InteraactionGroup).

- Application : <https://lig-augcom.imag.fr/stable>
- Site de présentation et guide d'utilisation : <https://interaactiongroup.github.io/AugCom/>

> [!NOTE]
> AugCom est en **beta** et prépare une version **2.0** entièrement modernisée. Les données et les grilles de la version actuelle pourraient ne pas être reprises par la 2.0. Suivi : [docs/suivi/MODERNISATION.md](docs/suivi/MODERNISATION.md).

## Fonctionnalités

- Grilles de pictogrammes organisées en pages et en dossiers, barre de phrase et synthèse vocale.
- Formes alternatives des mots (conjugaison, genre et nombre).
- Sélection au clic, à l'appui long, au double clic ou par fixation, avec des durées réglables.
- Plusieurs utilisateurs sur le même appareil, chacun avec ses grilles, ses palettes et ses réglages.
- Bibliothèques de pictogrammes intégrées (ARASAAC, Mulberry, Sclera, ParlerPictos…) et images personnelles.
- Générateur de grille à partir d'une liste de mots.
- Import depuis Speak For Yourself / TD Snap (`.spb`, `.sps`) et LifeCompanion (`.lcc`) ; sauvegardes `.augcom` et `.useraugcom`.
- Export PDF, impression et export `.xlsx`.
- Aucun serveur : toutes les données restent dans le navigateur.

## Démarrer

Prérequis : [Node.js](https://nodejs.org/) (vérifié avec Node 22.17 et npm 10.9) et Google Chrome pour les tests.

```bash
npm install --legacy-peer-deps
```

La version actuelle repose sur Angular 9 (webpack 4). Avec Node 17 ou plus récent, définir cette variable avant toute commande `ng` :

```bash
# Bash
export NODE_OPTIONS=--openssl-legacy-provider
# PowerShell
$env:NODE_OPTIONS='--openssl-legacy-provider'
```

| Commande | Rôle |
|---|---|
| `npm start` | serveur de développement sur <http://localhost:4200/> |
| `npx ng build` | build de développement dans `dist/AugCom` |
| `npx ng build --prod` | build de production (service worker compris) |
| `npm run ligone` | build de production servi sous `/stable/` |
| `npx ng test --watch=false` | tests unitaires (Karma, Chrome sans interface) |

Le build de développement et les tests (150/150) ont été vérifiés le 14/12/2026 ; les autres commandes ne l'ont pas été.

## Documentation

- [docs/](docs/README.md) : architecture, base de données, site de présentation, tutoriels, suivi de la modernisation.
- [CLAUDE.md](CLAUDE.md) : règles de travail, état détaillé du projet et problèmes connus.

## Contribuer

1. Créez une branche (ou un fork) à partir de `master` et proposez vos changements par une pull request.
2. Liez la pull request à son issue en écrivant `fix #<numéro de l'issue>` dans sa description ([documentation GitHub](https://docs.github.com/fr/issues/tracking-your-work-with-issues/linking-a-pull-request-to-an-issue)).
3. Pour mettre un fork à jour : sur GitHub, branche `master`, **Sync fork** puis **Update branch**, puis `git pull` en local.

## Licence

Code : [GNU GPL v3](LICENSE).

Les bibliothèques de pictogrammes ont leurs propres licences. Par exemple, les pictogrammes ARASAAC sont l'œuvre de Sergio Palao, proviennent d'[ARASAAC](https://arasaac.org), sont la propriété du Gouvernement d'Aragon et sont distribués sous licence [CC BY-NC-SA](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.fr). Sclera est sous CC BY-NC, Mulberry sous CC BY-SA. Avec AugCom 2.0, les pictogrammes ne seront plus dans ce dépôt : ils seront à télécharger séparément.
