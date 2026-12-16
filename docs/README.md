# Documentation d'AugCom

| Dossier | Pour qui | Contenu |
|---|---|---|
| [`developpeur/`](developpeur/) | personnes qui modifient le code | architecture, base de données, site de présentation |
| [`utilisateur/`](utilisateur/) | personnes qui utilisent l'application | tutoriels d'utilisation |
| [`suivi/`](suivi/) | équipe du projet | suivi de la modernisation (AugCom 2.0), décisions, questions ouvertes |

Les règles de travail et l'état détaillé du projet sont dans [`CLAUDE.md`](../CLAUDE.md), à la racine du dépôt.

## Pictogrammes et hors ligne
- [developpeur/PICTOGRAMMES.md](developpeur/PICTOGRAMMES.md) : paquet de pictogrammes (format, construction, licences), recherche, service worker et installation.

## Accessibilité
- [ACCESSIBILITE.md](ACCESSIBILITE.md) : état d'AugCom 2.0 au regard du WCAG 2.2 AA, critère par critère, contrôles automatiques et tests manuels à faire.

## Développeur
- [ARCHITECTURE.md](developpeur/ARCHITECTURE.md) : plan du code de la version 1 (retirée du projet, [consultable dans l'historique](https://github.com/InteraactionGroup/AugCom/tree/6e8f37f8)) (démarrage, navigation, cases, stockage, imports et exports).
- [DESIGN.md](developpeur/DESIGN.md) : système de design d'AugCom 2.0 (jetons, thèmes, classes partagées, priorité tablette).
- [DONNEES-2.0.md](developpeur/DONNEES-2.0.md) : modèle, base IndexedDB et fichier `.augcom` d'AugCom 2.0.
- [BASE-DE-DONNEES-FR.md](developpeur/BASE-DE-DONNEES-FR.md) · [DATABASE-EN.md](developpeur/DATABASE-EN.md) : la base IndexedDB de la version 1.
- [SITE-WEB-FR.md](developpeur/SITE-WEB-FR.md) · [WEBSITE-EN.md](developpeur/WEBSITE-EN.md) : le site de présentation (branche `gh-pages`).

## Utilisateur
- **AugCom 2.0** : le guide et le lexique sont dans l'application (page « Aide », `#/aide`, en français et en anglais) ; contenu dans `src/app/pages/help/help-content.ts` et les dictionnaires `fr.ts`/`en.ts` (clés `help.*`).
- [site/](site/) : pages du site de présentation pour la 2.0 (mode d'emploi, développeurs), à copier sur `gh-pages` au déploiement.
- Version 1 : [GENERER-UNE-GRILLE-FR.md](utilisateur/GENERER-UNE-GRILLE-FR.md) · [GRID-GENERATOR-EN.md](utilisateur/GRID-GENERATOR-EN.md) (générateur de grille de la v1 ; celui de la 2.0 est dans la page « Grilles ») ; mode d'emploi de la v1 sur <https://interaactiongroup.github.io/AugCom/>.

## Suivi
- [MODERNISATION.md](suivi/MODERNISATION.md) : état de référence, phases d'AugCom 2.0, ce qui est fait, vérifié et reste à décider.

## Conventions
- Documentation en français. Les tutoriels repris de la version 1 gardent leur version anglaise (suffixe `-EN`).
- Les captures d'écran des tutoriels sont dans `docs/images/v1/`.
- Les documents qui décrivent la version 1 le disent en tête : ils seront réécrits au fil d'AugCom 2.0.
