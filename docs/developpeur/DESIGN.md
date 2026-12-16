# Système de design d'AugCom 2.0

Un seul système de style : des **jetons** CSS `--ac-*` et des **classes partagées** `ac-*`. Les composants Angular n'écrivent que leur mise en page propre (grille, barre de phrase…) et n'utilisent aucune valeur en dur : couleurs, tailles, espacements, rayons, ombres et durées viennent des jetons.

## Fichiers (`src/styles/`, chargés par `src/styles.scss`)

| Fichier | Contenu |
|---|---|
| `_tokens.scss` | jetons et thèmes |
| `_base.scss` | remise à zéro légère, éléments HTML nus |
| `_components.scss` | classes partagées `ac-*` |
| `_a11y.scss` | focus visible, `ac-sr-only`, mouvement réduit, couleurs forcées (chargé en dernier) |

## Thèmes

| Réglage | Attribut sur `<html>` | Effet |
|---|---|---|
| Clair (par défaut) | `data-theme="light"` | fond blanc |
| Sombre | `data-theme="dark"` | fond noir |
| Contraste renforcé (basse vision) | `data-high-contrast`, ajouté au thème | clair : blanc, traits noirs, accent bleu foncé ; sombre : noir pur, traits blancs, accent jaune ; aussi appliqué si `prefers-contrast: more` |

Le thème ne suit pas celui du système (décision du 16/12/2026). `color-scheme: only light` et `<meta name="darkreader-lock">` évitent qu'un navigateur ou l'extension Dark Reader assombrisse le thème clair.

Le thème est un réglage du **profil** (`settings.display.theme` et `settings.display.highContrast`), choisi par le bouton soleil ou lune de l'en-tête ou dans la page « Réglages ». `ThemeService` pose l'attribut et le recopie dans `localStorage` (`augcom.theme`), que le petit script de `src/index.html` relit avant le premier affichage pour éviter un éclair de mauvais thème.

Contrastes (vérifiés par l'E2E sur le CSS construit, en clair et en sombre, contraste normal et renforcé) : texte ≥ 4,5:1 sur fond, surfaces et messages (≥ 7:1 en contraste renforcé) ; texte des boutons d'accent et de danger ≥ 4,5:1 ; bordures de champs et anneau de focus ≥ 3:1.

## Jetons principaux

- **Couleurs** : `--ac-color-bg`, `-surface`, `-surface-alt`, `-surface-raised`, `-overlay`, `-text`, `-text-muted`, `-border`, `-border-strong`, `-accent`, `-accent-hover`, `-on-accent`, `-accent-subtle`, `-success(-subtle)`, `-danger`, `-on-danger`, `-danger-subtle`, `-info-subtle`, `-focus`, `-focus-halo` ; communication : `-sentence-bg`, `-board-bg`, `-tile-bg`, `-tile-border`, `-tile-text`, `-picto-bg` (toujours blanc : les pictogrammes sont dessinés pour un fond clair).
- **Typographie** : `--ac-font`, `--ac-line-height`, `--ac-text-sm` à `--ac-text-2xl`.
- **Espacements** : `--ac-space-1` (0,25 rem) à `--ac-space-6` (3 rem).
- **Formes** : `--ac-radius-sm`, `--ac-radius`, `--ac-radius-lg`, `--ac-radius-pill`, `--ac-border-width`, `--ac-tile-border-width`, `--ac-shadow-sm/md/lg`.
- **Tailles** : `--ac-target-min` (44 px, toute cible), `--ac-target-large` (64 px, boutons de la barre de phrase), `--ac-content-narrow`, `--ac-content-wide`.
- **Mouvement, superposition** : `--ac-transition-fast`, `--ac-transition`, `--ac-z-*`.

## Classes partagées

| Classe | Rôle |
|---|---|
| `ac-button` (+ `--primary`, `--danger`, `--ghost`, `--icon`, `--large`) | boutons ; `aria-pressed="true"` les marque actifs ; `--icon` exige un `aria-label` |
| `ac-field`, `ac-field__hint` | libellé + champ (`select`, `input`, curseur, fichier) |
| `ac-choices` | groupe de boutons radio en grandes cibles (`fieldset` + `legend`) |
| `ac-card` | section encadrée |
| `ac-details` | partie repliable (`details`) : options avancées ou peu utilisées ; ses avertissements restent en dehors, visibles |
| `ac-button--stacked` | icône au-dessus d'un petit texte |
| `ac-message` (+ `--success`, `--error`), `ac-message__detail` | messages |
| `ac-page`, `ac-lead`, `ac-actions`, `ac-list` | mise en page |
| `ac-sr-only` | texte réservé aux lecteurs d'écran |
| `ac-icon` (composant `app-icon`) | icônes SVG dessinées pour AugCom (`shared/icon.component.ts`), décoratives |

## Priorité tablette

- L'écran de communication (`#/`, route marquée `data: {fullBleed: true}`) occupe exactement la hauteur de l'écran (`100dvh`) : la grille s'étire, sans défilement de la page ; elle ne défile en interne que si les cases devaient passer sous 44 px.
- Cases et boutons : `touch-action: manipulation` (pas de délai de double toucher), pas de sélection de texte ni de menu contextuel au toucher long, retour visuel à l'appui.
- `viewport-fit=cover` et marges `safe-area-inset` dans l'en-tête (iPad, encoches).
- Vérifié en E2E à 1024 × 768 (tablette paysage) ; en captures à 768 × 1024 et 375 × 667. Sur téléphone (< 30 rem), l'en-tête passe sur deux lignes, les langues en abrégé.
