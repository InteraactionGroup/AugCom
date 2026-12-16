import {TranslatableError} from '../i18n/translatable-error';
import {Board, ImageRef} from '../model/board.model';
import {BoardFormatError, parseBoard} from '../model/board-validation';
import {createId, nowIso} from '../model/ids';
import {MediaRecord, Profile} from '../model/profile.model';
import {normalizeSettings, ProfileSettings} from '../model/settings.model';

/**
 * Fichier `.augcom` (AugCom 2.0) : texte JSON versionné, lisible et autonome.
 *
 * - `kind: 'backup'` : sauvegarde complète (tous les profils, leurs réglages, grilles et médias) ;
 * - `kind: 'board'` : une grille et les médias qu'elle utilise.
 *
 * Les médias y sont encodés en base64. La restauration n'écrase jamais rien : profils,
 * grilles et médias reçoivent des identifiants neufs et s'ajoutent à ceux de l'appareil.
 * Les fichiers de la version 1 (`.augcom` sans `format`) sont refusés avec un message clair.
 */

export const AUGCOM_FILE_FORMAT = 'augcom';
export const AUGCOM_FILE_VERSION = 1;
export const AUGCOM_FILE_EXTENSION = '.augcom';

/** Taille maximale d'un média importé (octets). */
export const MAX_MEDIA_BYTES = 10 * 1024 * 1024;

export interface ExportedMedia {
  id: string;
  name: string;
  type: string;
  /** Contenu en base64. */
  data: string;
}

export interface ExportedProfile {
  profile: Profile;
  settings: ProfileSettings;
  boards: Board[];
  media: ExportedMedia[];
}

interface FileHeader {
  format: typeof AUGCOM_FILE_FORMAT;
  version: number;
  appVersion: string;
  exportedAt: string;
}

export interface BackupFile extends FileHeader {
  kind: 'backup';
  profiles: ExportedProfile[];
}

export interface BoardFile extends FileHeader {
  kind: 'board';
  board: Board;
  media: ExportedMedia[];
}

export type AugcomFile = BackupFile | BoardFile;

/**
 * Fichier refusé ; `reason` est une clé de traduction, `detail` le complément éventuel :
 * emplacement de la valeur fautive, ou erreur traduisible (grille invalide, image…).
 */
export class AugcomFileError extends Error {
  constructor(readonly reason: AugcomFileErrorReason, readonly detail: string | TranslatableError = '') {
    super(detail ? `${reason} : ${detail instanceof Error ? detail.message : detail}` : reason);
    this.name = 'AugcomFileError';
  }
}

export type AugcomFileErrorReason =
  | 'file.error.notJson'
  | 'file.error.legacy'
  | 'file.error.notAugcom'
  | 'file.error.tooRecent'
  | 'file.error.invalid';

// ─── Écriture ────────────────────────────────────────────────────────────────

export async function exportMedia(record: MediaRecord): Promise<ExportedMedia> {
  return {id: record.id, name: record.name, type: record.type, data: bytesToBase64(new Uint8Array(await record.blob.arrayBuffer()))};
}

export function createBackupFile(appVersion: string, profiles: ExportedProfile[]): BackupFile {
  return {format: AUGCOM_FILE_FORMAT, version: AUGCOM_FILE_VERSION, appVersion, exportedAt: nowIso(), kind: 'backup', profiles};
}

export function createBoardFile(appVersion: string, board: Board, media: ExportedMedia[]): BoardFile {
  const used = mediaIdsOf(board);
  return {
    format: AUGCOM_FILE_FORMAT, version: AUGCOM_FILE_VERSION, appVersion, exportedAt: nowIso(), kind: 'board',
    board, media: media.filter(item => used.has(item.id)),
  };
}

export function serializeAugcomFile(file: AugcomFile): string {
  return JSON.stringify(file);
}

// ─── Lecture ─────────────────────────────────────────────────────────────────

/**
 * Lit et vérifie entièrement un fichier `.augcom`. Lève une {@link AugcomFileError} si le
 * fichier n'est pas utilisable ; rien n'est écrit dans la base à ce stade.
 */
export function parseAugcomFile(text: string): AugcomFile {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new AugcomFileError('file.error.notJson');
  }
  const source = asRecord(value);
  if (source === null) {
    throw new AugcomFileError('file.error.notAugcom');
  }
  if (source['format'] !== AUGCOM_FILE_FORMAT) {
    // Fichiers de la version 1 : grille (`ElementList`, `PageList`) ou utilisateur (`UserList`…).
    if ('ElementList' in source || 'PageList' in source || 'gridExport' in source || 'userExport' in source) {
      throw new AugcomFileError('file.error.legacy');
    }
    throw new AugcomFileError('file.error.notAugcom');
  }
  if (typeof source['version'] !== 'number' || !Number.isInteger(source['version']) || source['version'] < 1) {
    throw new AugcomFileError('file.error.invalid', 'version');
  }
  if (source['version'] > AUGCOM_FILE_VERSION) {
    throw new AugcomFileError('file.error.tooRecent', String(source['version']));
  }
  const header: FileHeader = {
    format: AUGCOM_FILE_FORMAT,
    version: source['version'],
    appVersion: typeof source['appVersion'] === 'string' ? source['appVersion'] : '',
    exportedAt: typeof source['exportedAt'] === 'string' ? source['exportedAt'] : '',
  };
  try {
    if (source['kind'] === 'backup') {
      return {...header, kind: 'backup', profiles: list(source['profiles'], 'profiles').map(parseExportedProfile)};
    }
    if (source['kind'] === 'board') {
      const media = list(source['media'], 'media').map((item, i) => parseExportedMedia(item, `media[${i}]`));
      const board = parseBoard(source['board'], 'board');
      checkMediaReferences([board], media, 'board');
      return {...header, kind: 'board', board, media};
    }
  } catch (error) {
    if (error instanceof AugcomFileError) throw error;
    if (error instanceof BoardFormatError) throw new AugcomFileError('file.error.invalid', error);
    throw error;
  }
  throw new AugcomFileError('file.error.invalid', 'kind');
}

function parseExportedProfile(value: unknown, index: number): ExportedProfile {
  const path = `profiles[${index}]`;
  const source = asRecord(value);
  if (source === null) throw new AugcomFileError('file.error.invalid', path);
  const profile = asRecord(source['profile']);
  if (profile === null || !nonEmpty(profile['id']) || typeof profile['name'] !== 'string') {
    throw new AugcomFileError('file.error.invalid', `${path}.profile`);
  }
  const media = list(source['media'], `${path}.media`).map((item, i) => parseExportedMedia(item, `${path}.media[${i}]`));
  const boards = list(source['boards'], `${path}.boards`).map((board, i) => {
    const parsed = parseBoard(board, `${path}.boards[${i}]`);
    if (parsed.profileId !== profile['id']) {
      throw new AugcomFileError('file.error.invalid', `${path}.boards[${i}].profileId`);
    }
    return parsed;
  });
  checkMediaReferences(boards, media, path);
  const avatar = profile['avatarMediaId'];
  if (avatar !== null && avatar !== undefined && !media.some(item => item.id === avatar)) {
    throw new AugcomFileError('file.error.invalid', `${path}.profile.avatarMediaId`);
  }
  return {
    profile: {
      id: profile['id'] as string,
      name: profile['name'],
      avatarMediaId: typeof avatar === 'string' ? avatar : null,
      createdAt: isoOrNow(profile['createdAt']),
      updatedAt: isoOrNow(profile['updatedAt']),
    },
    settings: normalizeSettings(source['settings']),
    boards,
    media,
  };
}

function parseExportedMedia(value: unknown, path: string): ExportedMedia {
  const source = asRecord(value);
  if (source === null || !nonEmpty(source['id']) || typeof source['name'] !== 'string'
    || typeof source['type'] !== 'string' || !/^image\/[a-z0-9.+-]+$/i.test(source['type'])
    || typeof source['data'] !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(source['data'])
    || source['data'].length % 4 !== 0) {
    throw new AugcomFileError('file.error.invalid', path);
  }
  if (source['data'].length / 4 * 3 > MAX_MEDIA_BYTES) {
    throw new AugcomFileError('file.error.invalid', new TranslatableError('validation.mediaTooLarge', {}, path));
  }
  return {id: source['id'] as string, name: source['name'], type: source['type'], data: source['data']};
}

/** Chaque image personnelle utilisée par une grille doit figurer dans le fichier. */
function checkMediaReferences(boards: Board[], media: ExportedMedia[], path: string): void {
  const available = new Set(media.map(item => item.id));
  for (const board of boards) {
    for (const id of mediaIdsOf(board)) {
      if (!available.has(id)) {
        throw new AugcomFileError('file.error.invalid', new TranslatableError('validation.mediaMissing', {id}, path));
      }
    }
  }
}

// ─── Préparation à l'enregistrement (identifiants neufs) ─────────────────────

export interface ProfileToCreate {
  profile: Profile;
  settings: ProfileSettings;
  boards: Board[];
  media: MediaRecord[];
}

/**
 * Prépare un profil d'une sauvegarde à l'ajout sur l'appareil : identifiants neufs pour le
 * profil, ses grilles et ses médias (références mises à jour), dates de modification à jour.
 */
export function prepareProfileImport(exported: ExportedProfile): ProfileToCreate {
  const profileId = createId();
  const now = nowIso();
  const mediaIds = new Map(exported.media.map(item => [item.id, createId()]));
  const boardIds = new Map(exported.boards.map(board => [board.id, createId()]));
  const settings = structuredClone(exported.settings);
  settings.activeBoardId = settings.activeBoardId === null ? null : boardIds.get(settings.activeBoardId) ?? null;
  return {
    profile: {
      ...exported.profile,
      id: profileId,
      avatarMediaId: exported.profile.avatarMediaId === null ? null : mediaIds.get(exported.profile.avatarMediaId) ?? null,
      updatedAt: now,
    },
    settings,
    boards: exported.boards.map(board => ({
      ...remapBoardMedia(board, mediaIds),
      id: boardIds.get(board.id)!,
      profileId,
      updatedAt: now,
    })),
    media: exported.media.map(item => importedMedia(item, mediaIds.get(item.id)!, profileId, now)),
  };
}

/** Prépare une grille d'un fichier `kind: 'board'` à l'ajout dans un profil. */
export function prepareBoardImport(file: BoardFile, profileId: string): {board: Board; media: MediaRecord[]} {
  const now = nowIso();
  const mediaIds = new Map(file.media.map(item => [item.id, createId()]));
  return {
    board: {...remapBoardMedia(file.board, mediaIds), id: createId(), profileId, updatedAt: now},
    media: file.media.map(item => importedMedia(item, mediaIds.get(item.id)!, profileId, now)),
  };
}

function importedMedia(item: ExportedMedia, id: string, profileId: string, now: string): MediaRecord {
  return {id, profileId, name: item.name, type: item.type, blob: new Blob([base64ToBytes(item.data)], {type: item.type}), createdAt: now};
}

/** Copie de la grille où chaque image personnelle pointe vers son nouvel identifiant. */
function remapBoardMedia(board: Board, ids: Map<string, string>): Board {
  const copy = structuredClone(board);
  for (const page of copy.pages) {
    for (const tile of page.tiles) {
      for (const form of tile.forms) {
        if (form.image?.kind === 'media') {
          const id = ids.get(form.image.mediaId);
          if (!id) throw new AugcomFileError('file.error.invalid', new TranslatableError('validation.mediaMissing', {id: form.image.mediaId}));
          form.image = {kind: 'media', mediaId: id} satisfies ImageRef;
        }
      }
    }
  }
  return copy;
}

/** Identifiants des images personnelles utilisées par une grille. */
export function mediaIdsOf(board: Board): Set<string> {
  const ids = new Set<string>();
  for (const page of board.pages) {
    for (const tile of page.tiles) {
      for (const form of tile.forms) {
        if (form.image?.kind === 'media') ids.add(form.image.mediaId);
      }
    }
  }
  return ids;
}

// ─── Outils ──────────────────────────────────────────────────────────────────

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(data: string): Uint8Array<ArrayBuffer> {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function list(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new AugcomFileError('file.error.invalid', path);
  return value;
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isoOrNow(value: unknown): string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : nowIso();
}
