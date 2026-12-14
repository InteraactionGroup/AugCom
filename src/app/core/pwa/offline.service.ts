import {DOCUMENT, inject, Injectable, isDevMode, signal} from '@angular/core';

/**
 * État du fonctionnement hors ligne :
 * - `unsupported` : navigateur sans service worker (ou page hors contexte sécurisé) ;
 * - `disabled` : mode développement (`ng serve`, tests) — pas de cache, pour toujours voir
 *   le code à jour ;
 * - `installing` : premier chargement, fichiers en cours de mise en cache ;
 * - `ready` : l'application fonctionne sans réseau ;
 * - `error` : l'installation a échoué (voir `error`).
 */
export type OfflineState = 'unsupported' | 'disabled' | 'installing' | 'ready' | 'error';

/** Nom du cache des pictogrammes (identique dans `scripts/service-worker.template.js`). */
export const PICTOGRAM_CACHE = 'augcom-pictogrammes';

/**
 * Enregistre le service worker (`sw.js`, écrit au build par
 * `scripts/generate-service-worker.mjs`) et suit son état.
 */
@Injectable({providedIn: 'root'})
export class OfflineService {
  private readonly document = inject(DOCUMENT);
  private readonly stateSignal = signal<OfflineState>('unsupported');
  readonly state = this.stateSignal.asReadonly();
  readonly error = signal<unknown>(null);

  /** À appeler une fois au démarrage. `enabled` : faux en développement. */
  async register(enabled = !isDevMode()): Promise<void> {
    const container = this.document.defaultView?.navigator.serviceWorker;
    if (!container || !this.document.defaultView?.isSecureContext) {
      this.stateSignal.set('unsupported');
      return;
    }
    if (!enabled) {
      this.stateSignal.set('disabled');
      return;
    }
    this.stateSignal.set(container.controller ? 'ready' : 'installing');
    try {
      await container.register(new URL('sw.js', this.document.baseURI), {scope: './'});
      await container.ready;
      this.stateSignal.set('ready');
    } catch (error) {
      this.error.set(error);
      this.stateSignal.set('error');
    }
  }

  /**
   * Met en cache les pictogrammes donnés (adresses absolues) s'ils n'y sont pas encore, pour
   * qu'ils s'affichent hors ligne même dans les pages jamais ouvertes. Sans effet si le
   * fonctionnement hors ligne n'est pas prêt ; les images absentes du serveur sont ignorées.
   * Renvoie le nombre d'images ajoutées.
   */
  async cachePictograms(urls: readonly string[]): Promise<number> {
    const caches = this.document.defaultView?.caches;
    if (this.stateSignal() !== 'ready' || !caches || urls.length === 0) {
      return 0;
    }
    const cache = await caches.open(PICTOGRAM_CACHE);
    let added = 0;
    for (const url of new Set(urls)) {
      if (await cache.match(url, {ignoreSearch: true})) continue;
      try {
        const response = await fetch(url);
        if (response.ok) {
          await cache.put(url, response);
          added++;
        }
      } catch {
        // hors ligne ou image absente : elle sera mise en cache à son premier affichage
      }
    }
    return added;
  }
}
