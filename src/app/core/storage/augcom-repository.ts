import {TranslatableError} from '../i18n/translatable-error';
import {inject, Injectable} from '@angular/core';
import {Board} from '../model/board.model';
import {parseBoard} from '../model/board-validation';
import {MediaRecord, Profile} from '../model/profile.model';
import {normalizeSettings, ProfileSettings} from '../model/settings.model';
import {AppDatabase, BY_PROFILE, requestResult, STORES} from './app-database';

/** Clé du store `meta` qui retient le profil ouvert en dernier. */
const ACTIVE_PROFILE_KEY = 'activeProfileId';

interface SettingsRecord {
  profileId: string;
  settings: ProfileSettings;
}

/**
 * Couche de persistance unique d'AugCom : toute lecture ou écriture de la base passe ici.
 *
 * - Chaque méthode renvoie une promesse résolue quand la transaction est validée ; une
 *   erreur (quota dépassé, base indisponible) rejette la promesse, à afficher par l'appelant.
 * - Les grilles sont vérifiées par {@link parseBoard} à l'écriture comme à la lecture : une
 *   grille incohérente n'est jamais enregistrée, ni servie à l'application.
 * - Les réglages lus sont normalisés : une valeur abîmée reprend sa valeur par défaut.
 */
@Injectable({providedIn: 'root'})
export class AugcomRepository {
  private readonly db = inject(AppDatabase);

  // ─── Profils ───────────────────────────────────────────────────────────────

  listProfiles(): Promise<Profile[]> {
    return this.db.transaction(STORES.profiles, 'readonly', async tx => {
      const profiles = await requestResult<Profile[]>(tx.objectStore(STORES.profiles).getAll());
      return profiles.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    });
  }

  getProfile(id: string): Promise<Profile | undefined> {
    return this.db.transaction(STORES.profiles, 'readonly',
      tx => requestResult<Profile | undefined>(tx.objectStore(STORES.profiles).get(id)));
  }

  /** Enregistre un profil et, dans la même transaction, sa nouvelle photo s'il y en a une. */
  async saveProfile(profile: Profile, photo: MediaRecord | null = null): Promise<void> {
    if (photo && photo.profileId !== profile.id) {
      throw new TranslatableError('error.mediaNotOwned', {media: photo.id, profile: profile.id});
    }
    return this.db.transaction([STORES.profiles, STORES.media], 'readwrite', async tx => {
      if (photo) tx.objectStore(STORES.media).put(photo);
      await requestResult(tx.objectStore(STORES.profiles).put(profile));
    });
  }

  /**
   * Crée un profil avec ses réglages et ses grilles, en une seule transaction : en cas
   * d'échec, rien n'est enregistré.
   */
  async createProfile(profile: Profile, settings: ProfileSettings, boards: Board[], media: MediaRecord[] = []): Promise<void> {
    const checked = boards.map(board => this.checkBoard(board, profile.id));
    for (const record of media) {
      if (record.profileId !== profile.id) {
        throw new TranslatableError('error.mediaNotOwned', {media: record.id, profile: profile.id});
      }
    }
    return this.db.transaction([STORES.profiles, STORES.settings, STORES.boards, STORES.media], 'readwrite', async tx => {
      tx.objectStore(STORES.profiles).put(profile);
      tx.objectStore(STORES.settings).put({profileId: profile.id, settings: normalizeSettings(settings)} satisfies SettingsRecord);
      checked.forEach(board => tx.objectStore(STORES.boards).put(board));
      media.forEach(record => tx.objectStore(STORES.media).put(record));
    });
  }

  /** Supprime un profil avec ses grilles, ses médias et ses réglages (une transaction). */
  deleteProfile(id: string): Promise<void> {
    return this.db.transaction([STORES.profiles, STORES.settings, STORES.boards, STORES.media, STORES.meta], 'readwrite',
      async tx => {
        const boardKeys = await requestResult(tx.objectStore(STORES.boards).index(BY_PROFILE).getAllKeys(id));
        const mediaKeys = await requestResult(tx.objectStore(STORES.media).index(BY_PROFILE).getAllKeys(id));
        boardKeys.forEach(key => tx.objectStore(STORES.boards).delete(key));
        mediaKeys.forEach(key => tx.objectStore(STORES.media).delete(key));
        tx.objectStore(STORES.settings).delete(id);
        tx.objectStore(STORES.profiles).delete(id);
        const active = await requestResult<{key: string; value: string} | undefined>(
          tx.objectStore(STORES.meta).get(ACTIVE_PROFILE_KEY));
        if (active?.value === id) {
          tx.objectStore(STORES.meta).delete(ACTIVE_PROFILE_KEY);
        }
      });
  }

  async getActiveProfileId(): Promise<string | null> {
    const entry = await this.db.transaction(STORES.meta, 'readonly',
      tx => requestResult<{key: string; value: string} | undefined>(tx.objectStore(STORES.meta).get(ACTIVE_PROFILE_KEY)));
    return entry?.value ?? null;
  }

  setActiveProfileId(id: string): Promise<void> {
    return this.db.transaction(STORES.meta, 'readwrite', async tx => {
      await requestResult(tx.objectStore(STORES.meta).put({key: ACTIVE_PROFILE_KEY, value: id}));
    });
  }

  // ─── Réglages ──────────────────────────────────────────────────────────────

  async getSettings(profileId: string): Promise<ProfileSettings> {
    const record = await this.db.transaction(STORES.settings, 'readonly',
      tx => requestResult<SettingsRecord | undefined>(tx.objectStore(STORES.settings).get(profileId)));
    return normalizeSettings(record?.settings);
  }

  saveSettings(profileId: string, settings: ProfileSettings): Promise<void> {
    const record: SettingsRecord = {profileId, settings: normalizeSettings(settings)};
    return this.db.transaction(STORES.settings, 'readwrite', async tx => {
      await requestResult(tx.objectStore(STORES.settings).put(record));
    });
  }

  // ─── Grilles ───────────────────────────────────────────────────────────────

  /** Grilles d'un profil, de la plus ancienne à la plus récente. Rejette si l'une est abîmée. */
  listBoards(profileId: string): Promise<Board[]> {
    return this.db.transaction(STORES.boards, 'readonly', async tx => {
      const boards = await requestResult<unknown[]>(tx.objectStore(STORES.boards).index(BY_PROFILE).getAll(profileId));
      return boards.map(board => parseBoard(board)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    });
  }

  async getBoard(id: string): Promise<Board | undefined> {
    const board = await this.db.transaction(STORES.boards, 'readonly',
      tx => requestResult<unknown>(tx.objectStore(STORES.boards).get(id)));
    return board === undefined ? undefined : parseBoard(board);
  }

  /** Enregistre une grille (création ou remplacement) après vérification complète. */
  async saveBoard(board: Board): Promise<void> {
    const checked = this.checkBoard(board, board.profileId);
    return this.db.transaction([STORES.profiles, STORES.boards], 'readwrite', async tx => {
      const owner = await requestResult(tx.objectStore(STORES.profiles).getKey(checked.profileId));
      if (owner === undefined) {
        throw new TranslatableError('error.unknownProfile', {id: checked.profileId});
      }
      await requestResult(tx.objectStore(STORES.boards).put(checked));
    });
  }

  /** Ajoute une grille et ses médias à un profil existant, en une seule transaction. */
  async addBoardWithMedia(board: Board, media: MediaRecord[]): Promise<void> {
    const checked = this.checkBoard(board, board.profileId);
    if (media.some(record => record.profileId !== checked.profileId)) {
      throw new TranslatableError('error.mediaNotOwned', {media: '?', profile: checked.profileId});
    }
    return this.db.transaction([STORES.profiles, STORES.boards, STORES.media], 'readwrite', async tx => {
      const owner = await requestResult(tx.objectStore(STORES.profiles).getKey(checked.profileId));
      if (owner === undefined) {
        throw new TranslatableError('error.unknownProfile', {id: checked.profileId});
      }
      media.forEach(record => tx.objectStore(STORES.media).put(record));
      tx.objectStore(STORES.boards).put(checked);
    });
  }

  deleteBoard(id: string): Promise<void> {
    return this.db.transaction(STORES.boards, 'readwrite', async tx => {
      await requestResult(tx.objectStore(STORES.boards).delete(id));
    });
  }

  // ─── Médias ────────────────────────────────────────────────────────────────

  getMedia(id: string): Promise<MediaRecord | undefined> {
    return this.db.transaction(STORES.media, 'readonly',
      tx => requestResult<MediaRecord | undefined>(tx.objectStore(STORES.media).get(id)));
  }

  listMedia(profileId: string): Promise<MediaRecord[]> {
    return this.db.transaction(STORES.media, 'readonly',
      tx => requestResult<MediaRecord[]>(tx.objectStore(STORES.media).index(BY_PROFILE).getAll(profileId)));
  }

  saveMedia(record: MediaRecord): Promise<void> {
    return this.db.transaction(STORES.media, 'readwrite', async tx => {
      await requestResult(tx.objectStore(STORES.media).put(record));
    });
  }

  deleteMedia(id: string): Promise<void> {
    return this.db.transaction(STORES.media, 'readwrite', async tx => {
      await requestResult(tx.objectStore(STORES.media).delete(id));
    });
  }

  /** Vérifie la grille (lève une `BoardFormatError`) et son appartenance au profil. */
  private checkBoard(board: Board, profileId: string): Board {
    const checked = parseBoard(board);
    if (checked.profileId !== profileId) {
      throw new TranslatableError('error.boardNotOwned', {board: checked.id, profile: profileId});
    }
    return checked;
  }
}
