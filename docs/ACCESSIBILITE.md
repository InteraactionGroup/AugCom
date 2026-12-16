# Accessibilité d'AugCom 2.0

Cible : **WCAG 2.2 niveau AA**. Ce document tient l'état réel, critère par critère : ce qui est vérifié (et comment), ce qui est seulement déduit du code, ce qui reste à faire. Il est mis à jour à chaque étape qui touche l'interface.

Légende : **Auto** = vérifié par un test automatique (unitaire ou E2E, dans Chrome, Edge et Firefox) · **Code** = assuré par construction, relu mais non testé · **Manuel** = à vérifier à la main · **Non** = non conforme ou non fait.

## Contrôles automatiques (`e2e/e2e-smoke.mjs`)

Sur chaque page (`#/`, `#/edition`, `#/grilles`, `#/profils`, `#/reglages`, `#/donnees`, `#/aide`, `#/a-propos`, page introuvable) :
- un seul `h1` visible, niveaux de titres sans saut, zones `header`, `nav`, `main`, attribut `lang` ;
- nom accessible pour chaque bouton, lien, champ et liste (texte, `aria-label`, `aria-labelledby`, `label`) ;
- `alt` sur chaque image, identifiants uniques ;
- cibles d'au moins 44 × 44 px (liens dans une phrase — paragraphe ou élément de liste — exceptés, comme le permet le critère 2.5.8) ;
- aucun débordement horizontal à 320 px de large (équivalent d'un zoom à 400 %) et à 1280 px ;
- contrastes des couleurs du système de design dans les thèmes clair et sombre, contraste normal et renforcé ;
- parcours au clavier avec de vraies touches : lien d'évitement au premier Tab, flèches dans la grille, Entrée sur un dossier, focus visible sur la première case de la page ouverte ; édition : focus dans la fenêtre d'une case, champs des fenêtres (case, page) ≥ 44 px de haut, déplacement d'une case avec une flèche et Entrée.

Le contrôle a été validé le 14/12/2026 en lui faisant examiner une page avec des défauts injectés (bouton sans nom, image sans `alt`, cible de 21 × 20 px, saut de titre) : tous détectés. Il ne remplace pas un audit complet (axe-core, lecteurs d'écran).

## État par critère (15/12/2026)

| Critère | État | Détail |
|---|---|---|
| 1.1.1 Contenu non textuel | Auto | images décoratives `alt=""` (le mot de la case est écrit) ; en « image seule », le mot reste lisible par les lecteurs d'écran ; icônes `aria-hidden` dans des boutons nommés |
| 1.3.1 Information et relations | Auto + Code | titres, listes, `fieldset`/`legend` pour les choix, `label` pour chaque champ ; la grille est un `group` nommé « Cases de la page … » |
| 1.3.2 Ordre séquentiel logique | Code | les cases sont dans l'ordre de lecture (ligne puis colonne), quel que soit l'ordre dans la grille enregistrée |
| 1.3.4 Orientation | Auto | portrait et paysage (captures 768 × 1024 et 1024 × 768) |
| 1.4.1 Utilisation de la couleur | Code | dossier signalé par un coin replié et le mot « (dossier) » pour les lecteurs d'écran ; boutons actifs marqués par `aria-pressed` et pas seulement la couleur |
| 1.4.3 Contraste (minimum) | Auto | jetons des deux thèmes, contraste normal et renforcé ; **Manuel** : couleurs choisies par l'utilisateur pour une case (l'éditeur avertit sous 4,5:1, sans bloquer) |
| 1.4.4 Redimensionnement du texte | Manuel | unités `rem` ; taille du texte des cases réglable (10 à 48 px) |
| 1.4.10 Redistribution | Auto | 320 px sans défilement horizontal |
| 1.4.11 Contraste du non-textuel | Auto | bordures de champs et anneau de focus ≥ 3:1 |
| 1.4.12 Espacement du texte | Manuel | pas de hauteur fixe sur les textes, à tester avec un outil d'espacement |
| 1.4.13 Contenu au survol ou au focus | Code | aucun contenu n'apparaît au survol (infobulles natives `title` seulement) |
| 2.1.1 Clavier | Auto | tout est utilisable au clavier ; appui long = Maj + Entrée ou touche Menu ; flèches, Début, Fin dans la grille |
| 2.1.2 Pas de piège au clavier | Code | la fenêtre des autres formes est un `dialog` modal natif : Échap la ferme, le focus revient à la case |
| 2.1.4 Raccourcis clavier | Code | aucun raccourci à une seule touche caractère |
| 2.2.1 Réglage du délai | Code | délais d'appui long et de double appui réglables ; aucune limite de temps |
| 2.3.1 Pas plus de trois flashs | Code | aucune animation clignotante ; mouvement réduit respecté |
| 2.4.1 Contourner des blocs | Auto | lien d'évitement vers le contenu principal |
| 2.4.2 Titre de page | Auto | « <page> — AugCom », traduit |
| 2.4.3 Parcours du focus | Auto | grille = un seul arrêt de tabulation (tabindex mobile) ; au changement de page de l'application, focus sur le `h1` ; à l'ouverture d'un dossier, focus sur sa première case ; les boutons qui deviennent inactifs (`aria-disabled`) gardent le focus |
| 2.4.4 Fonction du lien | Code | libellés explicites |
| 2.4.5 Accès multiples | Code | menu, sommaire de l'aide (liens vers chaque section, focus sur le titre de la section atteinte), liens entre les pages |
| 2.4.6 En-têtes et étiquettes | Auto | |
| 2.4.7 Visibilité du focus | Auto | anneau de 3 px doublé d'un halo, à l'intérieur des cases pour ne pas être coupé ; pas d'anneau sur le `h1`, qui reçoit le focus sans être un élément à actionner |
| 2.4.11 Focus non masqué | Manuel | pas d'en-tête fixe ; à vérifier dans la fenêtre modale sur petit écran |
| 2.5.1 Gestes pour le contrôle du pointeur | Code | aucun geste multipoint ni tracé |
| 2.5.2 Annulation du pointeur | Code | le clic s'exécute au relâchement ; l'appui long au bout du délai (exception : fonction essentielle, et le relâchement qui suit est ignoré) |
| 2.5.3 Étiquette dans le nom | Auto | le nom accessible des cases et des boutons contient le texte visible |
| 1.1.1 Aperçu d'impression | Code | masqué aux lecteurs d'écran (copie de la grille) ; le nombre de feuilles est annoncé |
| 2.5.7 Mouvements de glissement | Code | aucun glissement : dans l'édition, une case se déplace en deux appuis (la choisir, puis toucher sa nouvelle place) |
| 2.5.8 Taille de la cible (minimum) | Auto | 44 px partout (24 px exigés) |
| 3.1.1 Langue de la page | Auto | `lang` suit la langue de l'interface, posé dès le premier affichage (langue enregistrée) ; la synthèse vocale parle la même langue |
| 3.1.2 Langue d'un passage | Code | noms des langues balisés (`lang` sur chaque bouton de langue) |
| 3.2.1 / 3.2.2 Au focus, à la saisie | Code | aucun changement de contexte au focus ; un réglage s'applique sans changer de page |
| 3.2.3 / 3.2.4 Navigation et identification cohérentes | Code | même en-tête sur toutes les pages |
| 3.3.1 Identification des erreurs | Auto | fichier refusé : message explicite (`role="status"`), erreur de chargement, champ invalide ou image illisible dans l'édition (`role="alert"`) |
| 3.3.2 Étiquettes ou instructions | Auto | chaque champ a un libellé ; aide pour l'import |
| 3.3.7 Saisie redondante / 3.3.8 Authentification | Sans objet | ni saisie répétée ni authentification |
| 4.1.2 Nom, rôle, valeur | Auto + Code | vrais `button`, `a`, `input`, `select` ; `aria-pressed`, `aria-current="page"` dans la navigation |
| 4.1.3 Messages d'état | Code | annonce de la page ouverte dans la grille, état de l'enregistrement, résultats d'import (`role="status"`, `aria-live`) |

## À faire

- **Manuel, prioritaire** : parcours complet avec NVDA (Windows, Firefox et Chrome), VoiceOver (iPad, Safari) et TalkBack (Android, Chrome) : écran de communication, fenêtre des autres formes, réglages, import, édition d'une case.
- **Manuel** : zoom du navigateur à 200 % et 400 %, espacement du texte (1.4.12), mode « couleurs forcées » de Windows.
- **Proposition** : ajouter axe-core (dépendance de développement) aux tests de bout en bout pour un audit plus complet — nécessite l'accord de l'équipe.
- **Non retenu** : sélection par fixation (dwell) — décision du 14/12/2026, les utilisateurs d'oculomètre passent par la fixation du système ; défilement pour contacteur — fonction absente de la v1, non retenue pour l'instant.
