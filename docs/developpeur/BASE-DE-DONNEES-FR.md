# Base de données (version 1)

> Décrit la base **actuelle**, gérée par `legacy/src/app/services/indexeddbaccess.service.ts`. AugCom 2.0 la remplacera par une nouvelle base, sans reprise des anciennes données (décision du 14/12/2026).

AugCom ne dispose d'aucun serveur : tout est enregistré dans le navigateur, dans une base **IndexedDB** nommée `saveAugcom` (version 1).

## Voir la base dans le navigateur

Dans Google Chrome : clic droit puis « Inspecter » (ou F12), onglet **Application**.

![Onglet Application](../../legacy/src/assets/tuto/Appli.png)

Dans **Stockage**, dépliez **IndexedDB** : vous y trouverez la base `saveAugcom`, ses tables et leurs données.

![Stockage](../../legacy/src/assets/tuto/Stockage.png)

## Contenu

| Table | Clé | Valeur |
|---|---|---|
| `UserList` | `1` | tableau de tous les utilisateurs (`User` : `id`, `name`, `base64image`, `gridsID`) |
| `Grid` | id de la grille (`1` = grille par défaut, sinon un id de `gridsID`) | grille complète (`Grid`), images en base64 comprises |
| `Palette` | id de l'utilisateur (`1` = utilisateur par défaut) | palettes de couleurs |
| `Configuration` | id de l'utilisateur | préférences (`Configuration`) |

S'y ajoutent, dans le `localStorage`, les clés `logged` (id de l'utilisateur connecté), `name` et `image` (sa photo en base64).

La clé `1` correspond à l'utilisateur par défaut et à ses valeurs par défaut (configuration, grille, palettes).

Si vous supprimez la base dans le navigateur, elle est recréée avec les valeurs par défaut au prochain chargement de l'application : **tous les autres utilisateurs et leurs grilles sont perdus**.

## Utilisation dans le code

Chaque opération commence par ouvrir la base :

```ts
this.openRequest = indexedDB.open('saveAugcom', 1);

// ERREUR
this.openRequest.onerror = event => {
  alert('Database error: ' + event.target.errorCode);
};

// SUCCÈS
this.openRequest.onsuccess = event => {
  const db = event.target.result;
  // …
};
```

### Créer une table

Les tables ne peuvent être créées que pendant `onupgradeneeded` (création de la base ou changement de version), avec `createObjectStore()` de l'API IndexedDB du navigateur (aucun paquet nécessaire) :

```ts
this.openRequest.onupgradeneeded = event => {
  const db = event.target.result;
  const transaction = event.target.transaction;
  db.createObjectStore('Palette', {autoIncrement: true});
  transaction.objectStore('Palette').add(this.paletteService.palettes);
};
```

La version 1 ne gère aucune migration : ajouter une table impose d'augmenter la version passée à `indexedDB.open` dans **tous** les appels et de traiter l'ancienne version dans `onupgradeneeded`.

### Ajouter, modifier, supprimer

Dans `onsuccess`, ouvrir une transaction sur la table :

```ts
const paletteObjectStore = db.transaction(['Palette'], 'readwrite').objectStore('Palette');

paletteObjectStore.add(this.paletteService.palettes);                                     // ajout, clé automatique
paletteObjectStore.put(this.paletteService.palettes, this.userPageService.currentUser.id); // ajout ou remplacement à cette clé
paletteObjectStore.delete(this.userPageService.currentUser.id);                            // suppression
```

`put` remplace la valeur si la clé existe et l'ajoute sinon ; `add` échoue si la clé existe déjà.

## Limites connues

- Les modifications de l'utilisateur par défaut (id `1`) ne sont jamais enregistrées (`update()` et `updateConfig()` l'excluent).
- La base est rouverte à chaque opération ; les erreurs s'affichent par `alert()` ; les transactions ne sont pas attendues.
- La photo de l'utilisateur, copiée dans le `localStorage`, peut en dépasser le quota.
