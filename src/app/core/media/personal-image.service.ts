import {inject, Injectable} from '@angular/core';
import {TranslatableError} from '../i18n/translatable-error';
import {createId, nowIso} from '../model/ids';
import {MediaRecord} from '../model/profile.model';
import {mediaIdsOf} from '../storage/augcom-file';
import {AugcomRepository} from '../storage/augcom-repository';
import {WorkspaceService} from '../storage/workspace.service';

/** Plus grand côté d'une image enregistrée, en pixels (net pour une grande case sur tablette). */
export const MAX_IMAGE_SIDE = 800;
const JPEG_QUALITY = 0.85;
/** Poids au-delà duquel un PNG est toujours réencodé, en octets. */
const SMALL_PNG = 300_000;

export interface PrepareOptions {
  /** Fond à peindre sous l'image. */
  backdrop?: string | null;
  /**
   * Garde tel quel un PNG déjà petit : réencoder les 1 300 pictogrammes d'un fichier importé
   * prendrait deux minutes. Pas pour les images choisies une par une, dont les métadonnées
   * doivent être retirées.
   */
  keepSmallPng?: boolean;
}

/**
 * Images personnelles du profil ouvert : préparation d'un fichier choisi ou d'une photo,
 * enregistrement, liste, suppression de celles qui ne servent plus.
 */
@Injectable({providedIn: 'root'})
export class PersonalImageService {
  private readonly repository = inject(AugcomRepository);
  private readonly workspace = inject(WorkspaceService);

  /**
   * Réduit l'image et la réencode ; rien n'est enregistré. Le réencodage retire aussi les
   * métadonnées de la photo (lieu et date de prise de vue, appareil).
   */
  async prepare(
    file: Blob, name: string, profileId = this.workspace.profile()?.id, {backdrop, keepSmallPng}: PrepareOptions = {},
  ): Promise<MediaRecord> {
    if (!profileId) throw new TranslatableError('error.noProfile');
    const blob = keepSmallPng && !backdrop && await isSmallPng(file) ? new Blob([file], {type: 'image/png'}) : await reduceImage(file, backdrop);
    return {id: createId(), profileId, name, type: blob.type, blob, createdAt: nowIso()};
  }

  save(record: MediaRecord): Promise<void> {
    return this.repository.saveMedia(record);
  }

  /** Images du profil ouvert, de la plus récente à la plus ancienne. */
  async list(): Promise<MediaRecord[]> {
    const profile = this.workspace.profile();
    if (!profile) return [];
    return (await this.repository.listMedia(profile.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /** Images qui ne figurent dans aucune grille du profil et n'en sont pas la photo. */
  async listUnused(): Promise<MediaRecord[]> {
    const profile = this.workspace.profile();
    // Sans l'enregistrement des dernières modifications, une image pourrait sembler inutilisée à tort.
    if (!profile || !await this.workspace.flush()) return [];
    const used = new Set((await this.repository.listBoards(profile.id)).flatMap(board => [...mediaIdsOf(board)]));
    if (profile.avatarMediaId) used.add(profile.avatarMediaId);
    return (await this.list()).filter(record => !used.has(record.id));
  }

  /** Supprime définitivement les images inutilisées ; renvoie leur nombre. */
  async deleteUnused(): Promise<number> {
    const unused = await this.listUnused();
    for (const record of unused) {
      await this.repository.deleteMedia(record.id);
    }
    return unused.length;
  }
}

/**
 * Image réduite à {@link MAX_IMAGE_SIDE} pixels au plus, sans agrandissement, dans le sens
 * prévu par la photo. JPEG, ou PNG si elle a des zones transparentes. Un fichier que le
 * navigateur ne sait pas afficher lève une `TranslatableError`.
 */
export async function reduceImage(file: Blob, backdrop?: string | null): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new TranslatableError('error.imageUnreadable');
    }
    const side = Math.max(image.naturalWidth, image.naturalHeight);
    if (side === 0) throw new TranslatableError('error.imageUnreadable');
    // Une image vectorielle s'agrandit sans perte : sa taille d'origine est souvent petite.
    const vector = file.type === 'image/svg+xml';
    const scale = vector ? MAX_IMAGE_SIDE / side : Math.min(1, MAX_IMAGE_SIDE / side);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new TranslatableError('error.imageUnreadable');
    context.imageSmoothingQuality = 'high';
    if (backdrop) {
      context.fillStyle = backdrop;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const transparent = hasTransparency(context.getImageData(0, 0, canvas.width, canvas.height).data);
    const blob = await new Promise<Blob | null>(resolve =>
      canvas.toBlob(resolve, transparent ? 'image/png' : 'image/jpeg', JPEG_QUALITY));
    if (!blob) throw new TranslatableError('error.imageUnreadable');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** PNG d'au plus {@link MAX_IMAGE_SIDE} pixels de côté, d'après son en-tête. */
async function isSmallPng(file: Blob): Promise<boolean> {
  if (file.size < 24 || file.size > SMALL_PNG) return false;
  const header = new DataView(await file.slice(0, 24).arrayBuffer());
  const side = Math.max(header.getUint32(16), header.getUint32(20));
  return header.getUint32(0) === 0x89504e47 && side > 0 && side <= MAX_IMAGE_SIDE;
}

function hasTransparency(pixels: Uint8ClampedArray): boolean {
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] < 255) return true;
  }
  return false;
}
