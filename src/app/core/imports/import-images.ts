import {PersonalImageService} from '../media/personal-image.service';
import {MediaRecord} from '../model/profile.model';

/**
 * Images préparées en même temps. Chrome peut différer l'encodage de chacune d'une demi-seconde :
 * une par une, 80 images prennent près d'une minute ; toutes ensemble, la mémoire d'une
 * tablette pourrait manquer.
 */
const IMAGE_BATCH = 12;

/** Bilan des images d'un import. */
export interface ImportResult {
  /** Cases qui avaient une image dans le fichier. */
  wanted: number;
  /** Cases qui en ont une dans AugCom. */
  found: number;
}

export interface ImageSource<K> {
  key: K;
  name: string;
  /** Fond à peindre sous l'image. */
  backdrop?: string | null;
  read: () => Blob | Promise<Blob>;
}

/** Réduit les images d'un fichier importé ; une image illisible est laissée de côté (la case garde son texte). */
export async function prepareImages<K>(
  sources: readonly ImageSource<K>[], images: PersonalImageService, profileId: string,
): Promise<Map<K, MediaRecord>> {
  const media = new Map<K, MediaRecord>();
  const prepare = async ({key, name, backdrop, read}: ImageSource<K>) => {
    try {
      media.set(key, await images.prepare(await read(), name, profileId, {backdrop, keepSmallPng: true}));
    } catch {
      // image illisible
    }
  };
  for (let i = 0; i < sources.length; i += IMAGE_BATCH) {
    await Promise.all(sources.slice(i, i + IMAGE_BATCH).map(prepare));
  }
  return media;
}
