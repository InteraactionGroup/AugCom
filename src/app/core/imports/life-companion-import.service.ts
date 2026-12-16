import {inject, Injectable} from '@angular/core';
import {readZip, ZipEntry} from '../../shared/unzip';
import {I18nService} from '../i18n/i18n.service';
import {TranslatableError} from '../i18n/translatable-error';
import {PersonalImageService} from '../media/personal-image.service';
import {ImageRef} from '../model/board.model';
import {MediaRecord} from '../model/profile.model';
import {PictogramService} from '../pictograms/pictogram.service';
import {AugcomRepository} from '../storage/augcom-repository';
import {WorkspaceService} from '../storage/workspace.service';
import {ImportResult, prepareImages} from './import-images';
import {convertLifeCompanion, LifeCompanionConversion, LifeCompanionImage} from './life-companion-converter';

const CONFIGURATION = 'lifecompanion-configuration.xml';
const DESCRIPTION = 'lifecompanion-configuration-description.xml';
const KEY_LIST = 'keylist/lifecompanion-keylist.xml';

/** Fichier LifeCompanion lu et converti ; rien n'est encore enregistré. */
export interface LifeCompanionDraft extends LifeCompanionConversion {
  /** Images de l'archive, par nom de fichier sans extension. */
  images: Map<string, ZipEntry>;
}

/**
 * Import d'une configuration LifeCompanion dans le profil ouvert, toujours par ajout : `.lcc`
 * (les pictogrammes n'y sont que cités) ou `.lccm`, version mobile qui les contient tous.
 */
@Injectable({providedIn: 'root'})
export class LifeCompanionImportService {
  private readonly i18n = inject(I18nService);
  private readonly personalImages = inject(PersonalImageService);
  private readonly pictograms = inject(PictogramService);
  private readonly repository = inject(AugcomRepository);
  private readonly workspace = inject(WorkspaceService);

  async read(file: File): Promise<LifeCompanionDraft> {
    const profile = this.workspace.profile();
    if (!profile) throw new TranslatableError('error.noProfile');
    const entries = await readZip(file);
    const configuration = await readXml(entries.get(CONFIGURATION));
    if (!configuration) throw new TranslatableError('lifeCompanion.error.notLifeCompanion');
    const conversion = convertLifeCompanion({
      configuration,
      keyList: await readXml(entries.get(KEY_LIST)),
      description: await readXml(entries.get(DESCRIPTION)),
    }, {
      profileId: profile.id,
      fallbackName: file.name.replace(/\.[^.]*$/, '') || file.name,
      nextLabel: this.i18n.t('snap.next'),
      menuLabel: this.i18n.t('lifeCompanion.menu'),
    });
    const images = new Map([...entries.values()].filter(({name}) => /(^|\/)images\/[^/]+$/.test(name))
      .map(entry => [entry.name.replace(/^.*\//, '').replace(/\.[^.]*$/, ''), entry]));
    return {...conversion, images};
  }

  /** Trouve les images, puis ajoute la grille et ses médias en une transaction. */
  async add(draft: LifeCompanionDraft): Promise<ImportResult> {
    // Avant d'ajouter quoi que ce soit : le rechargement final serait refusé.
    if (!await this.workspace.flush()) throw new TranslatableError('error.unsavedChanges');
    const board = structuredClone(draft.board);
    const tiles = board.pages.flatMap(page => page.tiles).filter(tile => draft.wantedImages.has(tile.id));
    const wanted = [...draft.wantedImages.values()];
    const installed = await this.findInstalled(wanted, draft);
    const media = await this.prepareMedia(wanted.filter(image => !installed(image)), draft);

    const libraries = new Set<string>();
    for (const tile of tiles) {
      const wantedImage = draft.wantedImages.get(tile.id)!;
      const record = media.get(fileName(wantedImage, draft));
      const image: ImageRef | null = record ? {kind: 'media', mediaId: record.id} : installed(wantedImage);
      tile.forms[0].image = image;
      if (image?.kind === 'library') libraries.add(image.library);
    }
    board.metadata.libraries = [...libraries];
    await this.repository.addBoardWithMedia(board, [...media.values()]);
    await this.workspace.reload();
    return {wanted: tiles.length, found: tiles.filter(tile => tile.forms[0].image).length};
  }

  /**
   * Pictogramme installé pour une image : la même image (même empreinte) si l'archive n'en a
   * pas de version retouchée ; à défaut d'image dans l'archive, celle du même mot. Un
   * pictogramme installé est préféré à sa copie : il garde sa bibliothèque et sa licence.
   */
  private async findInstalled(wanted: LifeCompanionImage[], draft: LifeCompanionDraft): Promise<(image: LifeCompanionImage) => ImageRef | null> {
    const missing = wanted.filter(image => !draft.images.has(fileName(image, draft)));
    try {
      const files = await this.pictograms.findFiles([...new Set(wanted.map(image => image.id))]);
      const {words} = await this.pictograms.match(
        [...new Set(missing.filter(image => !files.has(image.id)).flatMap(image => image.words))], draft.language ?? this.i18n.language());
      return image => {
        const name = fileName(image, draft);
        if (name !== image.id) return null;
        const match = files.get(image.id) ?? (draft.images.has(name) ? undefined : image.words.map(word => words.get(word)).find(Boolean));
        return match ? {kind: 'library', library: match.library, path: match.path} : null;
      };
    } catch {
      // Sans paquet de pictogrammes : les images de l'archive, ou le texte seul.
      return () => null;
    }
  }

  private prepareMedia(wanted: LifeCompanionImage[], draft: LifeCompanionDraft): Promise<Map<string, MediaRecord>> {
    const files = new Map(wanted.map(image => [fileName(image, draft), image]));
    const sources = [...files].filter(([key]) => draft.images.has(key)).map(([key, {name, backdrop}]) =>
      // Seule la version retouchée est recolorée.
      ({key, name, backdrop: key.includes('_') ? backdrop : null, read: () => readImage(draft.images.get(key)!)}));
    return prepareImages(sources, this.personalImages, draft.board.profileId);
  }
}

/** Nom de l'image dans l'archive : version retouchée pour la case, sinon image d'origine. */
function fileName(image: LifeCompanionImage, {images}: LifeCompanionDraft): string {
  const edited = `${image.id}_${image.ownerId}`;
  return images.has(edited) ? edited : image.id;
}

async function readImage(entry: ZipEntry): Promise<Blob> {
  const blob = await entry.read();
  return entry.name.toLowerCase().endsWith('.svg') ? new Blob([blob], {type: 'image/svg+xml'}) : blob;
}

async function readXml(entry: ZipEntry | undefined): Promise<Document | null> {
  if (!entry) return null;
  const xml = new DOMParser().parseFromString(await (await entry.read()).text(), 'application/xml');
  if (xml.querySelector('parsererror')) throw new TranslatableError('lifeCompanion.error.damaged');
  return xml;
}
