# Pages du site de présentation pour AugCom 2.0 (brouillons)

Le site https://interaactiongroup.github.io/AugCom/ vit sur la branche `gh-pages` (Jekyll, thème Minimal Mistakes). Ses pages « Mode d'emploi » et « Développeurs » décrivent la v1 (cadenas, mode édition, impression PDF) et pointent vers d'anciens fichiers de la racine.

Ce dossier contient leurs **remplaçantes pour AugCom 2.0**, aux mêmes chemins que sur `gh-pages` :

| Fichier ici | Remplace sur `gh-pages` |
|---|---|
| `_pages/userGuide.md` | `_pages/userGuide.md` (« How to use ») |
| `fr/_pages/userGuide.md` | `fr/_pages/userGuide.md` (« Mode d'emploi ») |
| `_pages/developers.md` | `_pages/developers.md` |
| `fr/_pages/developers.md` | `fr/_pages/developers.md` |

**Quand les publier** : au déploiement d'AugCom 2.0 sur `lig-augcom.imag.fr/stable` (avant, le site décrirait une version qui n'est pas en ligne) et après la fusion dans `master` (les liens vers la documentation visent `master`). Le guide complet est dans l'application (page « Aide », `#/aide`) : ces pages restent courtes pour ne pas le recopier.

Publication : copier ces fichiers dans une copie de travail de `gh-pages`, vérifier avec `bundle exec jekyll serve`, commiter sur `gh-pages`.
