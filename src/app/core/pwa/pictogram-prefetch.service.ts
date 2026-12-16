import {computed, DOCUMENT, effect, inject, Injectable} from '@angular/core';
import {pictogramUrl} from '../media/image-url.service';
import {WorkspaceService} from '../storage/workspace.service';
import {OfflineService} from './offline.service';

/**
 * Hors ligne, les pictogrammes de la grille ouverte doivent s'afficher même dans les pages
 * jamais visitées : ils sont mis en cache en arrière-plan quand la grille s'ouvre, puis
 * seulement quand la liste de ses pictogrammes change (pas à chaque modification).
 */
@Injectable({providedIn: 'root'})
export class PictogramPrefetchService {
  private readonly document = inject(DOCUMENT);
  private readonly offline = inject(OfflineService);
  private readonly workspace = inject(WorkspaceService);

  private readonly urls = computed(() => {
    const urls = new Set<string>();
    for (const page of this.workspace.board()?.pages ?? []) {
      for (const tile of page.tiles) {
        for (const {image} of tile.forms) {
          if (image?.kind === 'library') urls.add(pictogramUrl(image));
        }
      }
    }
    return [...urls];
  }, {equal: (a, b) => a.length === b.length && a.every((url, i) => url === b[i])});

  constructor() {
    effect(() => {
      if (this.offline.state() !== 'ready') return;
      const urls = this.urls().map(url => new URL(url, this.document.baseURI).href);
      const idle = this.document.defaultView?.requestIdleCallback?.bind(this.document.defaultView)
        ?? ((callback: () => void) => setTimeout(callback, 1000));
      idle(() => void this.offline.cachePictograms(urls));
    });
  }
}
