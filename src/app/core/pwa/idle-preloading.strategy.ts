import {DOCUMENT, inject, Injectable} from '@angular/core';
import {toObservable} from '@angular/core/rxjs-interop';
import {PreloadingStrategy, Route} from '@angular/router';
import {defer, EMPTY, filter, fromEvent, Observable, of, switchMap, take} from 'rxjs';
import {WorkspaceService} from '../storage/workspace.service';
import {savesData} from './saves-data';

/** Attente avant de précharger quand le navigateur ne signale pas ses temps libres (Safari). */
const FALLBACK_DELAY_MS = 1000;

/**
 * Précharge les pages dans les temps libres du navigateur, une fois la grille affichée avec
 * ses images (elles passent avant) : le premier clic sur une page est alors immédiat. Rien n'est préchargé si l'appareil
 * demande d'économiser les données (les pages se chargent alors au clic).
 */
@Injectable({providedIn: 'root'})
export class IdlePreloadingStrategy implements PreloadingStrategy {
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly boardLoaded = toObservable(inject(WorkspaceService).state).pipe(filter(state => state !== 'loading'), take(1));

  preload(_route: Route, load: () => Observable<unknown>): Observable<unknown> {
    const window = this.window;
    if (!window || savesData(window.navigator)) return EMPTY;
    const idle = new Observable<void>(subscriber => {
      const run = () => {
        subscriber.next();
        subscriber.complete();
      };
      if (window.requestIdleCallback) {
        const id = window.requestIdleCallback(run);
        return () => window.cancelIdleCallback(id);
      }
      const id = setTimeout(run, FALLBACK_DELAY_MS);
      return () => clearTimeout(id);
    });
    const pageLoaded = defer(() => (window.document.readyState === 'complete' ? of(null) : fromEvent(window, 'load').pipe(take(1))));
    return this.boardLoaded.pipe(switchMap(() => pageLoaded), switchMap(() => idle), switchMap(load));
  }
}
