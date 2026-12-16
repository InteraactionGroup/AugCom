import {TranslatableError} from '../i18n/translatable-error';
import {inject, Injectable} from '@angular/core';
import {APP_VERSION} from '../app-version';
import {AugcomRepository} from './augcom-repository';
import {
  AugcomFile,
  BoardFile,
  createBackupFile,
  createBoardFile,
  exportMedia,
  ExportedProfile,
  prepareBoardImport,
  prepareProfileImport,
} from './augcom-file';
import {WorkspaceService} from './workspace.service';

/** Résumé d'une restauration, pour le message affiché. */
export interface RestoreResult {
  profiles: number;
  boards: number;
}

/**
 * Sauvegarde et restauration en fichier `.augcom`.
 *
 * La restauration ajoute : elle ne remplace ni ne supprime aucun profil, aucune grille
 * existante. Chaque profil restauré est créé en une transaction (tout ou rien).
 */
@Injectable({providedIn: 'root'})
export class BackupService {
  private readonly repository = inject(AugcomRepository);
  private readonly workspace = inject(WorkspaceService);

  /** Sauvegarde de tous les profils de l'appareil, ou d'un seul. */
  async createBackup(profileId?: string): Promise<AugcomFile> {
    await this.workspace.flush();
    const profiles: ExportedProfile[] = [];
    for (const profile of await this.repository.listProfiles()) {
      if (profileId && profile.id !== profileId) continue;
      const media = await this.repository.listMedia(profile.id);
      profiles.push({
        profile,
        settings: await this.repository.getSettings(profile.id),
        boards: await this.repository.listBoards(profile.id),
        media: await Promise.all(media.map(exportMedia)),
      });
    }
    return createBackupFile(APP_VERSION, profiles);
  }

  /** Export d'une grille avec les images personnelles qu'elle utilise. */
  async createBoardExport(boardId: string): Promise<BoardFile> {
    await this.workspace.flush();
    const board = await this.repository.getBoard(boardId);
    if (!board) {
      throw new TranslatableError('error.unknownBoard', {id: boardId});
    }
    const media = await this.repository.listMedia(board.profileId);
    return createBoardFile(APP_VERSION, board, await Promise.all(media.map(exportMedia)));
  }

  /**
   * Ajoute le contenu d'un fichier vérifié : les profils d'une sauvegarde, ou la grille d'un
   * export de grille dans le profil ouvert. L'espace de travail est ensuite rechargé.
   */
  async restore(file: AugcomFile): Promise<RestoreResult> {
    // Avant d'ajouter quoi que ce soit : le rechargement final serait refusé.
    if (!await this.workspace.flush()) {
      throw new TranslatableError('error.unsavedChanges');
    }
    let result: RestoreResult;
    if (file.kind === 'backup') {
      for (const exported of file.profiles) {
        const prepared = prepareProfileImport(exported);
        await this.repository.createProfile(prepared.profile, prepared.settings, prepared.boards, prepared.media);
      }
      result = {profiles: file.profiles.length, boards: file.profiles.reduce((sum, item) => sum + item.boards.length, 0)};
    } else {
      const profile = this.workspace.profile();
      if (!profile) {
        throw new TranslatableError('error.noProfile');
      }
      const {board, media} = prepareBoardImport(file, profile.id);
      await this.repository.addBoardWithMedia(board, media);
      result = {profiles: 0, boards: 1};
    }
    await this.workspace.reload();
    return result;
  }
}
