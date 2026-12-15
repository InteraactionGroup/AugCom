# Données d'AugCom 2.0

Ce document décrit le modèle, la base IndexedDB et le format de fichier `.augcom` de la version 2.0 (code dans `src/app/core/model/` et `src/app/core/storage/`). La version 1 est décrite dans [BASE-DE-DONNEES-FR.md](BASE-DE-DONNEES-FR.md) ; ses données ne sont **pas** reprises (décision du 14/12/2026).

## Modèle (`core/model/`)

| Élément | Fichier | Contenu |
|---|---|---|
| `Profile` | `profile.model.ts` | un utilisateur de l'appareil : `id`, `name`, `avatarMediaId`, dates |
| `MediaRecord` | `profile.model.ts` | image personnelle (`Blob`) d'un profil |
| `ProfileSettings` | `settings.model.ts` | langue de l'interface, grille ouverte, sélection (appui long, double clic), synthèse vocale (une voix par langue : `speech.voices`), affichage des cases, accord automatique, palettes |
| `Board` | `board.model.ts` | grille : `pages`, `homePageId`, `metadata` (auteur, licence, bibliothèques), `schemaVersion` |
| `Page` | `board.model.ts` | quadrillage `columns` × `rows`, `gap`, `background`, `tiles` |
| `Tile` | `board.model.ts` | case : position `x`/`y` et taille `width`/`height` (en cases), `targetPageId` (dossier), `partOfSpeech`, `hidden`, `forms`, `style`, `interactions` |
| `WordForm` | `board.model.ts` | forme d'un mot : `text`, `spokenText`, `image`, `grammar` (personne, nombre, genre, temps) |

Correspondance avec la v1 : `GridElement` et `GridElementGenerated` sont fusionnés dans `Tile` ; une case appartient à **une** page (dans la v1, `PageList[].ElementIDsList` pouvait en principe partager une case) ; `Type: {GoTo}` devient `targetPageId` ; `VisibilityLevel` devient `hidden` ; `ElementFormsList[].LexicInfos` devient `forms[].grammar` ; les actions `display`, `say`, `otherforms`, `back`, `backHome`, `turnupvolume`, `turndownvolume`, `mute` deviennent `display`, `speak`, `showForms`, `back`, `home`, `volumeUp`, `volumeDown`, `mute` (`backFromVariant` et `pronomChangeInfo` seront revus au report de la barre de phrase) ; les images sont `{kind: 'library', library, path}` (pictogramme du paquet) ou `{kind: 'media', mediaId}` (image personnelle), au lieu d'un chemin `assets/libs/…` ou d'une image en base64 dans la grille.

**Validation** (`board-validation.ts`) : `parseBoard()` vérifie entièrement une grille venue de la base ou d'un fichier et la renvoie typée, sans propriété inconnue. Elle refuse, avec le chemin de la valeur fautive : identifiants en double, page d'accueil ou dossier vers une page inconnue, case hors de sa page ou qui en chevauche une autre, case sans forme, action inconnue, couleur invalide, chemin d'image absolu ou remontant (`..`), page de plus de 40 × 40. Les réglages, eux, sont normalisés (`normalizeSettings()`) : une valeur abîmée reprend sa valeur par défaut.

**Grille de départ** (`starter-board.ts`) : la grille d'exemple de la v1 (`legacy/src/assets/defaultsave.json` : 5 pages, 13 cases, pictogrammes Mulberry) et une page « Phrases » (`starter-words.ts`, pour l'accord et la conjugaison), en français ou en anglais selon la langue du profil.

## Base IndexedDB (`core/storage/app-database.ts`)

Base `AugComDB`, version 1. Toute ouverture passe par `AppDatabase` (connexion partagée, fermée si un autre onglet migre le schéma, signal `upgradeBlocked`).

| Store | Clé | Index | Contenu |
|---|---|---|---|
| `profiles` | `id` | — | `Profile` |
| `boards` | `id` | `profileId` | `Board` |
| `media` | `id` | `profileId` | `MediaRecord` |
| `settings` | `profileId` | — | `{profileId, settings}` |
| `meta` | `key` | — | `activeProfileId` (profil ouvert en dernier) |

Règles : migrations strictement additives (`upgradeAppDatabase`), écritures dans une transaction attendue (`AppDatabase.transaction`, tout ou rien), suppression d'un profil en cascade (grilles, médias, réglages) dans une seule transaction. La base `saveAugcom` de la v1 n'est ni lue ni modifiée.

**Accès** : uniquement par `AugcomRepository` (grilles vérifiées à l'écriture et à la lecture). **État de l'application** : `WorkspaceService` (signaux `profile`, `profiles`, `settings`, `boards`, `board`, `state`, `saveStatus`) ; les modifications passent par `updateBoard()` / `updateSettings()`, s'affichent tout de suite et sont enregistrées automatiquement après 0,5 s (`AutoSaver` : dernière valeur seulement, jamais deux écritures en même temps, valeur gardée et réessayée en cas d'échec) ; les écritures en attente sont forcées quand la page est masquée ou fermée. Le premier lancement crée « Mon profil » (« My profile ») et la grille de départ.

## Fichier `.augcom` (`core/storage/augcom-file.ts`)

JSON versionné :

```json
{
  "format": "augcom",
  "version": 1,
  "appVersion": "2.0.0",
  "exportedAt": "2026-12-14T15:00:00.000Z",
  "kind": "backup",
  "profiles": [{"profile": {}, "settings": {}, "boards": [], "media": [{"id": "", "name": "", "type": "image/png", "data": "<base64>"}]}]
}
```

- `kind: "backup"` : sauvegarde complète (tous les profils) ; `kind: "board"` : `board` et les `media` qu'elle utilise.
- Lecture (`parseAugcomFile`) : tout est vérifié avant la moindre écriture ; motifs de refus traduits (`file.error.*`) : pas du JSON, fichier de la v1, pas un fichier AugCom, version plus récente, fichier abîmé (grille invalide, image référencée absente, média qui n'est pas une image ou de plus de 10 Mo).
- Restauration (`BackupService.restore`) : **ajoute** toujours ; profils, grilles et médias reçoivent des identifiants neufs (références mises à jour) ; chaque profil est créé en une transaction. Une grille importée s'ajoute au profil ouvert.

## Interface

Page « Données et sauvegarde » (`#/donnees`, `pages/data/`) : profil et grille ouverts, état de l'enregistrement, sauvegarde complète, export de la grille ouverte, import avec résumé et confirmation, images personnelles inutilisées (nombre, suppression après confirmation), protection des données (`navigator.storage.persist()`) et espace utilisé.

## Points de vigilance

- **[risque]** Deux onglets ouverts sur le même profil : la dernière écriture l'emporte (pas encore de synchronisation entre onglets, `BroadcastChannel` à prévoir).
- **[risque]** Sans protection accordée par le navigateur, IndexedDB peut être vidée en cas de manque de place (et après 7 jours sans visite sous Safari) : d'où la page de sauvegarde et la demande de protection.
- La licence de Mulberry Symbols (grille de départ) est à confirmer lors de la constitution du paquet de pictogrammes (`LICENSE.txt` de la copie locale vide).
