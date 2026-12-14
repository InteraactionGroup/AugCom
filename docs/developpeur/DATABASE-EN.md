# Database (version 1)

> Describes the **current** database, handled by `legacy/src/app/services/indexeddbaccess.service.ts`. AugCom 2.0 will replace it with a new database; old data will not be carried over (decision of 14/12/2026). The French version, [BASE-DE-DONNEES-FR.md](BASE-DE-DONNEES-FR.md), is the reference.

AugCom has no server: everything is stored in the browser, in an **IndexedDB** database named `saveAugcom` (version 1).

## See the database in the browser

In Google Chrome: right click then "Inspect" (or F12), **Application** tab.

![Application tab](../../legacy/src/assets/tuto/Appli.png)

Under **Storage**, expand **IndexedDB**: you will find the `saveAugcom` database, its tables and their data.

![Storage](../../legacy/src/assets/tuto/Stockage.png)

## Content

| Table | Key | Value |
|---|---|---|
| `UserList` | `1` | array of all users (`User`: `id`, `name`, `base64image`, `gridsID`) |
| `Grid` | grid id (`1` = default grid, otherwise an id from `gridsID`) | full grid (`Grid`), base64 images included |
| `Palette` | user id (`1` = default user) | colour palettes |
| `Configuration` | user id | preferences (`Configuration`) |

In `localStorage`: `logged` (id of the logged user), `name` and `image` (their picture in base64).

Key `1` is the default user with its default values (configuration, grid, palettes).

If you delete the database in the browser, it is created again with the default values on the next load of the application: **all other users and their grids are lost**.

## Use in the code

Every operation starts by opening the database:

```ts
this.openRequest = indexedDB.open('saveAugcom', 1);

// ERROR
this.openRequest.onerror = event => {
  alert('Database error: ' + event.target.errorCode);
};

// SUCCESS
this.openRequest.onsuccess = event => {
  const db = event.target.result;
  // …
};
```

### Create a table

Tables can only be created during `onupgradeneeded` (creation of the database or change of version), with `createObjectStore()` from the browser's IndexedDB API (no package needed):

```ts
this.openRequest.onupgradeneeded = event => {
  const db = event.target.result;
  const transaction = event.target.transaction;
  db.createObjectStore('Palette', {autoIncrement: true});
  transaction.objectStore('Palette').add(this.paletteService.palettes);
};
```

Version 1 has no migration: adding a table means raising the version passed to `indexedDB.open` in **every** call and handling the old version in `onupgradeneeded`.

### Add, modify, delete

In `onsuccess`, open a transaction on the table:

```ts
const paletteObjectStore = db.transaction(['Palette'], 'readwrite').objectStore('Palette');

paletteObjectStore.add(this.paletteService.palettes);                                     // add, automatic key
paletteObjectStore.put(this.paletteService.palettes, this.userPageService.currentUser.id); // add or replace at this key
paletteObjectStore.delete(this.userPageService.currentUser.id);                            // delete
```

`put` replaces the value if the key exists and adds it otherwise; `add` fails if the key already exists.

## Known limits

- Changes made by the default user (id `1`) are never saved (`update()` and `updateConfig()` skip it).
- The database is opened again for every operation; errors are shown with `alert()`; transactions are not awaited.
- The user's picture, copied to `localStorage`, can exceed its quota.
