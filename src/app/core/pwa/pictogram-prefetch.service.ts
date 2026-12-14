import {DOCUMENT, effect, inject, Injectable} from '@angular/core';
import {ImageUrlService} from '../media/image-url.service';
import {WorkspaceService} from '../storage/workspace.service';
import {OfflineService} from './offline.service';

/**
 * Hors ligne, les pictogrammes de la grille ouverte doivent s'afficher même dans les pages
 * jamais visitées : dès que la grille est chargée (et à chaque changement de grille), ses
 * pictogrammes de bibliothèque sont mis en cache en arrière-plan.
 */
@Injectable({providedIn: 'root'})
export class PictogramPrefetchService {
  private readonly document = inject(DOCUMENT);
  private readonly offline = inject(OfflineService);
  private readonly images = inject(ImageUrlService);
  private readonly workspace = inject(WorkspaceService);

  constructor() {
    effect(() => {
      const board = this.workspace.board();
      if (!board || this.offline.state() !== 'ready') return;
      const urls = board.pages.flatMap(page => page.tiles.flatMap(tile => tile.forms))
        .filter(form => form.image?.kind === 'library')
        .map(form => new URL(this.images.url(form.image) ?? '', this.document.baseURI).href)
        .filter(url => url !== this.document.baseURI);
      const idle = this.document.defaultView?.requestIdleCallback?.bind(this.document.defaultView)
        ?? ((callback: () => void) => setTimeout(callback, 1000));
      idle(() => void this.offline.cachePictograms(urls));
    });
  }
}
