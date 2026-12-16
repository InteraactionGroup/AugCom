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

/** Images absentes d'affilée après lesquelles le paquet est tenu pour non installé. */
const MAX_MISSING = 20;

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
  private readonly missingPictograms = new Set<string>();
  private cacheRun = 0;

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
   * fonctionnement hors ligne n'est pas prêt, ou si l'appareil demande d'économiser les données.
   *
   * Un nouvel appel interrompt le précédent. Une image absente du serveur n'est pas redemandée
   * de la session, et l'on s'arrête sans réseau ou si aucune des premières images n'existe
   * (paquet non installé). Renvoie le nombre d'images ajoutées.
   */
  async cachePictograms(urls: readonly string[]): Promise<number> {
    const run = ++this.cacheRun;
    const window = this.document.defaultView;
    if (this.stateSignal() !== 'ready' || !window?.caches || urls.length === 0 || savesData(window.navigator)) {
      return 0;
    }
    const cache = await window.caches.open(PICTOGRAM_CACHE);
    const cached = new Set((await cache.keys()).map(request => request.url));
    let added = 0;
    let missing = 0;
    for (const url of new Set(urls)) {
      if (cached.has(url) || this.missingPictograms.has(url)) continue;
      if (run !== this.cacheRun) break;
      try {
        const response = await fetch(url);
        if (response.ok) {
          // Le service worker garde déjà les images qu'il sert : ne pas les écrire deux fois.
          if (!window.navigator.serviceWorker?.controller) await cache.put(url, response);
          added++;
        } else if (response.status === 404) {
          this.missingPictograms.add(url);
          if (++missing >= MAX_MISSING && added === 0) break;
        } else {
          break;
        }
      } catch {
        break; // hors ligne : les images seront mises en cache à leur premier affichage
      }
    }
    return added;
  }
}

/** L'utilisateur a activé l'économie de données (Chrome, Edge, Android). */
function savesData(navigator: Navigator): boolean {
  return (navigator as Navigator & {connection?: {saveData?: boolean}}).connection?.saveData === true;
}
