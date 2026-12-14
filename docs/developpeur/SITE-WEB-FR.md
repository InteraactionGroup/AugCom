# Site de présentation

Le site de présentation d'AugCom (guide utilisateur, grilles à partager, contact, références, partenaires, page développeurs) est distinct de l'application. Il est publié par GitHub Pages depuis la branche **`gh-pages`** de ce dépôt (Jekyll, thème distant `mmistakes/minimal-mistakes`, `baseurl: /AugCom`). Il ouvre l'application à l'adresse <https://lig-augcom.imag.fr/stable>.

Pour le modifier, travailler sur la branche `gh-pages`.

## Contenu de la branche

| Élément | Rôle |
|---|---|
| `_config.yml` | configuration : nom du site, version, adresse e-mail, libellés, pages incluses, thème |
| `_data/navigation.yml` | barre de navigation |
| `_includes/footer.html` | pied de page |
| `_includes/masthead.html` | en-tête et passage d'une page à l'autre |
| `_pages/` | pages en anglais |
| `fr/_pages/` | pages en français |
| `_sass/` | styles du site |
| `assets/` | images et grilles à partager (`assets/grids/*.augcom`) |
| `index.md`, `index-fr.md` | pages d'accueil anglaise et française |
| `404.html` | page d'erreur 404 personnalisée |

## À mettre à jour (relevé du 14/12/2026)

- La page « Développeurs » (`_pages/developers.md`, `fr/_pages/developers.md`) renvoie vers `README.md`, `DATABASE(FR).md` et `GENERATEGRID(FR).md` à la racine de `master`, et vers un `WEBSITE-FR.md` du dépôt GazePlay. Ces documents sont désormais dans `docs/` de ce dépôt.
- `_config.yml` : `version: 1.O` (lettre O au lieu du chiffre 0), description par défaut de Jekyll jamais remplacée, deux thèmes déclarés (`remote_theme` et `theme`).
- Le guide utilisateur décrit la version 1 ; il sera à refaire pour AugCom 2.0 (issue #432).
