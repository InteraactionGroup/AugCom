import {TranslatableError} from '../i18n/translatable-error';
import {inject, Injectable, InjectionToken, signal} from '@angular/core';

/**
 * Base IndexedDB d'AugCom 2.0 : point d'entrée unique.
 *
 * Historique du schéma (migrations strictement additives : une étape ne fait que créer ce
 * qui manque, elle ne supprime ni ne vide jamais un store) :
 *  - v1 : `profiles` (clé `id`), `boards` (clé `id`, index `profileId`), `media` (clé `id`,
 *    index `profileId`), `settings` (clé `profileId`), `meta` (clé `key`).
 *
 * La base de la version 1 d'AugCom (`saveAugcom`) n'est ni lue ni modifiée (décision du
 * 14/12/2026 : pas de reprise des anciennes données).
 */

export const APP_DB_VERSION = 1;

export const STORES = {
  profiles: 'profiles',
  boards: 'boards',
  media: 'media',
  settings: 'settings',
  meta: 'meta',
} as const;
export type StoreName = typeof STORES[keyof typeof STORES];

/** Index par profil des stores `boards` et `media`. */
export const BY_PROFILE = 'profileId';

/** Nom de la base ; remplacé dans les tests par un nom temporaire. */
export const APP_DB_NAME = new InjectionToken<string>('APP_DB_NAME', {factory: () => 'AugComDB'});

/** Applique les étapes de migration entre `oldVersion` et la version courante. */
export function upgradeAppDatabase(db: IDBDatabase, oldVersion: number): void {
  if (oldVersion < 1) {
    if (!db.objectStoreNames.contains(STORES.profiles)) {
      db.createObjectStore(STORES.profiles, {keyPath: 'id'});
    }
    if (!db.objectStoreNames.contains(STORES.boards)) {
      db.createObjectStore(STORES.boards, {keyPath: 'id'}).createIndex(BY_PROFILE, 'profileId');
    }
    if (!db.objectStoreNames.contains(STORES.media)) {
      db.createObjectStore(STORES.media, {keyPath: 'id'}).createIndex(BY_PROFILE, 'profileId');
    }
    if (!db.objectStoreNames.contains(STORES.settings)) {
      db.createObjectStore(STORES.settings, {keyPath: 'profileId'});
    }
    if (!db.objectStoreNames.contains(STORES.meta)) {
      db.createObjectStore(STORES.meta, {keyPath: 'key'});
    }
  }
}

/** Résultat d'une requête IndexedDB sous forme de promesse. */
export function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new TranslatableError('error.db.request'));
  });
}

/** Promesse résolue quand la transaction est validée (les écritures sont alors durables). */
export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new TranslatableError('error.db.transaction'));
    tx.onabort = () => reject(tx.error ?? new TranslatableError('error.db.aborted'));
  });
}

/**
 * Accès à la base : connexion partagée par l'onglet, transactions sous forme de promesses.
 *
 * Si un autre onglet ouvre une version plus récente du schéma, la connexion est fermée pour
 * ne pas bloquer sa migration ; l'opération suivante rouvre la base. Si c'est cet onglet qui
 * attend la migration (un ancien onglet reste ouvert), `upgradeBlocked` passe à `true`.
 */
@Injectable({providedIn: 'root'})
export class AppDatabase {
  private readonly name = inject(APP_DB_NAME);
  private connection: Promise<IDBDatabase> | null = null;

  /** Une mise à niveau du schéma attend la fermeture d'un autre onglet. */
  readonly upgradeBlocked = signal(false);

  /** Ouvre la base (une seule fois par onglet). Rejette si IndexedDB est indisponible. */
  open(): Promise<IDBDatabase> {
    if (this.connection) {
      return this.connection;
    }
    this.connection = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new TranslatableError('error.db.unavailable'));
        return;
      }
      const request = indexedDB.open(this.name, APP_DB_VERSION);
      request.onupgradeneeded = event => upgradeAppDatabase(request.result, event.oldVersion);
      request.onblocked = () => this.upgradeBlocked.set(true);
      request.onsuccess = () => {
        this.upgradeBlocked.set(false);
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          this.connection = null;
        };
        resolve(db);
      };
      request.onerror = () => reject(request.error ?? new TranslatableError('error.db.open'));
    }).catch(error => {
      // L'échec n'est pas mémorisé : l'opération suivante retentera l'ouverture.
      this.connection = null;
      throw error;
    });
    return this.connection;
  }

  /**
   * Exécute `work` dans une transaction et renvoie son résultat une fois la transaction
   * validée. `work` ne doit attendre que des requêtes de cette transaction (une attente
   * extérieure la ferait se terminer avant la fin du travail).
   */
  async transaction<T>(
    stores: StoreName | StoreName[],
    mode: IDBTransactionMode,
    work: (tx: IDBTransaction) => Promise<T> | T,
  ): Promise<T> {
    const db = await this.open();
    const tx = db.transaction(stores, mode);
    const done = transactionDone(tx);
    try {
      const result = await work(tx);
      await done;
      return result;
    } catch (error) {
      try {
        tx.abort();
      } catch {
        // transaction déjà terminée
      }
      done.catch(() => undefined);
      throw error;
    }
  }

  /** Ferme la connexion (les opérations suivantes la rouvrent). */
  async close(): Promise<void> {
    const pending = this.connection;
    this.connection = null;
    if (pending) {
      try {
        (await pending).close();
      } catch {
        // ouverture déjà en échec
      }
    }
  }

  /** Supprime toute la base. Réservé aux tests (bases temporaires). */
  async deleteForTests(): Promise<void> {
    await this.close();
    await new Promise<void>(resolve => {
      const request = indexedDB.deleteDatabase(this.name);
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
  }
}
