import {DOCUMENT, inject, Injectable} from '@angular/core';
import {I18nService} from '../i18n/i18n.service';
import {TranslatableError} from '../i18n/translatable-error';
import {PersonalImageService} from '../media/personal-image.service';
import {ImageRef, Tile} from '../model/board.model';
import {MediaRecord} from '../model/profile.model';
import {PictogramService} from '../pictograms/pictogram.service';
import {AugcomRepository} from '../storage/augcom-repository';
import {WorkspaceService} from '../storage/workspace.service';
import {ImportResult, prepareImages} from './import-images';
import {convertSnap, SnapConversion} from './snap-converter';
import {readSnapDatabase} from './snap-reader';
import {loadSqlite} from './sqlite';
import {verbColors, wordImage, WordMatches} from './word-image';

/** Fichier Snap lu et converti ; rien n'est encore enregistré. */
export interface SnapDraft extends SnapConversion {
  images: Map<number, Uint8Array<ArrayBuffer>>;
}

/** Import d'un fichier TD Snap (`.spb`, `.sps`) dans le profil ouvert, toujours par ajout. */
@Injectable({providedIn: 'root'})
export class SnapImportService {
  private readonly document = inject(DOCUMENT);
  private readonly i18n = inject(I18nService);
  private readonly personalImages = inject(PersonalImageService);
  private readonly pictograms = inject(PictogramService);
  private readonly repository = inject(AugcomRepository);
  private readonly workspace = inject(WorkspaceService);

  async read(file: File): Promise<SnapDraft> {
    const profile = this.workspace.profile();
    if (!profile) throw new TranslatableError('error.noProfile');
    const [sqlite, data] = await Promise.all([loadSqlite(this.document.baseURI), file.arrayBuffer()]);
    const db = new sqlite.Database(new Uint8Array(data));
    try {
      const source = readSnapDatabase(db);
      const conversion = convertSnap(source, {
        profileId: profile.id,
        fallbackName: file.name.replace(/\.[^.]*$/, '') || file.name,
        nextLabel: this.i18n.t('snap.next'),
      });
      return {...conversion, images: source.images};
    } finally {
      db.close();
    }
  }

  /** Trouve les images, puis ajoute la grille et ses médias en une transaction. */
  async add(draft: SnapDraft): Promise<ImportResult> {
    // Avant d'ajouter quoi que ce soit : le rechargement final serait refusé.
    if (!await this.workspace.flush()) throw new TranslatableError('error.unsavedChanges');
    const board = structuredClone(draft.board);
    const tiles = board.pages.flatMap(page => page.tiles).filter(tile => draft.wantedImages.has(tile.id));
    const media = await this.prepareMedia(draft, tiles);
    const pictograms = await this.findPictograms(draft);
    const colors = verbColors(board.pages.flatMap(page => page.tiles), pictograms.verbs);
    const libraries = new Set<string>();
    for (const tile of tiles) {
      const image = this.imageFor(tile, draft, media, pictograms, colors);
      tile.forms[0].image = image;
      if (image?.kind === 'library') libraries.add(image.library);
    }
    board.metadata.libraries = [...libraries];
    await this.repository.addBoardWithMedia(board, [...media.values()]);
    await this.workspace.reload();
    return {wanted: tiles.length, found: tiles.filter(tile => tile.forms[0].image).length};
  }

  private imageFor(tile: Tile, draft: SnapDraft, media: Map<number, MediaRecord>, pictograms: WordMatches, colors: Set<string>): ImageRef | null {
    const wanted = draft.wantedImages.get(tile.id)!;
    if ('imageId' in wanted) {
      const record = media.get(wanted.imageId);
      return record ? {kind: 'media', mediaId: record.id} : null;
    }
    const match = wordImage(wanted.words, tile.style.background, pictograms, colors);
    return match ? {kind: 'library', library: match.library, path: match.path} : null;
  }

  /** Images du fichier réellement utilisées, réduites ; une image illisible est laissée de côté. */
  private prepareMedia(draft: SnapDraft, tiles: Tile[]): Promise<Map<number, MediaRecord>> {
    const names = new Map<number, string>();
    for (const tile of tiles) {
      const wanted = draft.wantedImages.get(tile.id)!;
      if ('imageId' in wanted && !names.has(wanted.imageId)) names.set(wanted.imageId, tile.forms[0].text);
    }
    const sources = [...names].map(([key, name]) => ({key, name, read: () => new Blob([draft.images.get(key)!])}));
    return prepareImages(sources, this.personalImages, draft.board.profileId);
  }

  /** Sans paquet de pictogrammes, ou s'il est illisible, les cases gardent leur texte seul. */
  private async findPictograms(draft: SnapDraft): Promise<WordMatches> {
    const words = new Set([...draft.wantedImages.values()].flatMap(wanted => ('words' in wanted ? wanted.words : [])));
    try {
      return await this.pictograms.match([...words], draft.language ?? this.i18n.language());
    } catch {
      return {words: new Map(), verbs: new Map()};
    }
  }
}
