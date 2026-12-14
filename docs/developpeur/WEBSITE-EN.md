# Presentation website

> The French version, [SITE-WEB-FR.md](SITE-WEB-FR.md), is the reference (it also lists what needs updating).

AugCom's presentation website (user guide, grids to share, contact, references, partners, developers page) is separate from the application. It is published by GitHub Pages from the **`gh-pages`** branch of this repository (Jekyll, remote theme `mmistakes/minimal-mistakes`, `baseurl: /AugCom`). It opens the application at <https://lig-augcom.imag.fr/stable>.

To change it, work on the `gh-pages` branch.

## Content of the branch

| Item | Role |
|---|---|
| `_config.yml` | configuration: site name, version, e-mail, labels, included pages, theme |
| `_data/navigation.yml` | navigation bar |
| `_includes/footer.html` | footer |
| `_includes/masthead.html` | header and navigation between pages |
| `_pages/` | pages in English |
| `fr/_pages/` | pages in French |
| `_sass/` | styles of the site |
| `assets/` | images and grids to share (`assets/grids/*.augcom`) |
| `index.md`, `index-fr.md` | English and French home pages |
| `404.html` | custom 404 error page |
