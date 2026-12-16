import {DestroyRef, inject, Injectable, signal} from '@angular/core';
import {ImageRef} from '../model/board.model';
import {MediaRecord} from '../model/profile.model';
import {AugcomRepository} from '../storage/augcom-repository';

/** Dossier du paquet de pictogrammes, servi à côté de l'application (`public/pictogrammes/`). */
export const PICTOGRAM_ROOT = 'pictogrammes';

/** Adresse relative d'un pictogramme du paquet. */
export function pictogramUrl(image: Extract<ImageRef, {kind: 'library'}>): string {
  return [PICTOGRAM_ROOT, image.library, ...image.path.split('/')].map(encodeURIComponent).join('/');
}

/**
 * Adresse d'affichage des images des cases.
 *
 * - Pictogramme d'une bibliothèque : `pictogrammes/<bibliothèque>/<chemin>` (paquet téléchargé
 *   à part ; absent, l'image échoue et la case s'affiche en texte seul).
 * - Image personnelle : URL `blob:` créée depuis IndexedDB, gardée en cache pour la session.
 *
 * Une adresse en échec est retenue (`failed`) pour ne pas la redemander à chaque affichage.
 */
@Injectable({providedIn: 'root'})
export class ImageUrlService {
  private readonly repository = inject(AugcomRepository);
  private readonly mediaUrls = signal<ReadonlyMap<string, string>>(new Map());
  private readonly loading = new Set<string>();
  private readonly failedUrls = signal<ReadonlySet<string>>(new Set());

  constructor() {
    inject(DestroyRef).onDestroy(() => this.mediaUrls().forEach(url => URL.revokeObjectURL(url)));
  }

  /** Adresse de l'image, ou `null` (pas d'image, image en cours de chargement ou en échec). */
  url(image: ImageRef | null): string | null {
    if (!image) return null;
    let url: string | undefined;
    if (image.kind === 'library') {
      url = pictogramUrl(image);
    } else {
      url = this.mediaUrls().get(image.mediaId);
      if (!url) {
        void this.loadMedia(image.mediaId);
        return null;
      }
    }
    return this.failedUrls().has(url) ? null : url;
  }

  /** Rend affichable une image personnelle qui n'est pas encore enregistrée dans la base. */
  register(record: MediaRecord): void {
    if (this.mediaUrls().has(record.id)) return;
    const url = URL.createObjectURL(record.blob);
    this.mediaUrls.update(map => new Map(map).set(record.id, url));
  }

  markFailed(url: string): void {
    this.failedUrls.update(set => new Set(set).add(url));
  }

  private async loadMedia(id: string): Promise<void> {
    if (this.loading.has(id)) return;
    this.loading.add(id);
    try {
      const record = await this.repository.getMedia(id);
      if (record) {
        const url = URL.createObjectURL(record.blob);
        this.mediaUrls.update(map => new Map(map).set(id, url));
      }
    } catch {
      // média illisible : la case reste en texte seul
    }
  }
}
