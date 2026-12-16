# AugCom

AugCom est une application web libre de **communication alternative et améliorée (CAA)**. Elle permet de composer des phrases avec des grilles de pictogrammes, lues par la synthèse vocale, et s'utilise à la souris, au toucher ou au clavier (avec un oculomètre, par la sélection par fixation du système). Elle fait partie des logiciels du groupe [InterAACtion](https://github.com/InteraactionGroup).

- Application : <https://lig-augcom.imag.fr/stable>
- Site de présentation et guide d'utilisation : <https://interaactiongroup.github.io/AugCom/>

> [!NOTE]
> AugCom est en **beta** et se reconstruit en version **2.0** sur un socle neuf : les fonctions de la version 1 y reviennent une par une. Les données et les grilles de la version 1 pourraient ne pas être reprises. Suivi : [docs/suivi/MODERNISATION.md](docs/suivi/MODERNISATION.md).

## Fonctionnalités (version 1, en cours de report dans la 2.0)

- Grilles de pictogrammes organisées en pages et en dossiers, barre de phrase et synthèse vocale.
- Formes alternatives des mots (conjugaison, genre et nombre).
- Sélection au clic, à l'appui long ou au double clic, avec des durées réglables, et au clavier.
- Plusieurs utilisateurs sur le même appareil, chacun avec ses grilles, ses palettes et ses réglages.
- Bibliothèques de pictogrammes (ARASAAC, Mulberry, Sclera, ParlerPictos…) et images personnelles.
- Générateur de grille à partir d'une liste de mots.
- Import depuis Speak For Yourself / TD Snap, LifeCompanion et Proloquo ; sauvegardes `.augcom`.
- Export PDF, impression et export `.xlsx`.
- Aucun serveur : toutes les données restent dans le navigateur.

Dans la 2.0, le mode d'emploi et un lexique sont intégrés à l'application (menu « Aide »).

## Démarrer

Prérequis : [Node.js](https://nodejs.org/) 22.12 ou plus récent (vérifié avec Node 22.17 et npm 10.9) ; Google Chrome pour les tests unitaires, Chrome, Edge ou Firefox pour les tests de bout en bout.

```bash
npm ci
npm start          # http://localhost:4200/
```

| Commande | Rôle |
|---|---|
| `npm start` | serveur de développement sur <http://localhost:4200/> |
| `npm run build` | build de production dans `dist/AugCom/browser` |
| `npm run build:stable` | build de production servi sous `/stable/` (archive de déploiement) |
| `npx ng test --watch=false` | tests unitaires (Vitest, dans le Google Chrome installé) |
| `npm run e2e` | tests de bout en bout de l'application construite (Chrome, Edge, Firefox) |

Pile : Angular 21 (composants autonomes, signals, sans zone.js), TypeScript 5.9, Vitest. Le code de la version 1 (Angular 9) reste consultable [dans l'historique](https://github.com/InteraactionGroup/AugCom/tree/6e8f37f8).

## Déploiement

À chaque mise à jour de `master`, GitHub Actions publie une préversion avec l'archive `AugCom.zip`, construite pour être servie sous `/stable/`. Pour la mettre en ligne : télécharger l'archive, l'envoyer sur le serveur et la décompresser à l'emplacement de l'application.

## Pictogrammes

Les pictogrammes ne sont pas dans ce dépôt : ils seront distribués dans un paquet à télécharger, avec la licence de chaque bibliothèque.

## Documentation

- [docs/](docs/README.md) : architecture, base de données, site de présentation, tutoriels, suivi de la modernisation.
- [CLAUDE.md](CLAUDE.md) : règles de travail, état détaillé du projet et problèmes connus.

## Contribuer

1. Créez une branche (ou un fork) à partir de `master` et proposez vos changements par une pull request ; la CI construit l'application et lance les tests unitaires et de bout en bout.
2. Liez la pull request à son issue en écrivant `fix #<numéro de l'issue>` dans sa description ([documentation GitHub](https://docs.github.com/fr/issues/tracking-your-work-with-issues/linking-a-pull-request-to-an-issue)).
3. Pour mettre un fork à jour : sur GitHub, branche `master`, **Sync fork** puis **Update branch**, puis `git pull` en local.

## Licence

Code : [GNU GPL v3](LICENSE).

Les bibliothèques de pictogrammes ont leurs propres licences. Par exemple, les pictogrammes ARASAAC sont l'œuvre de Sergio Palao, proviennent d'[ARASAAC](https://arasaac.org), sont la propriété du Gouvernement d'Aragon et sont distribués sous licence [CC BY-NC-SA](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.fr). Sclera est sous CC BY-NC, Mulberry sous CC BY-SA.
