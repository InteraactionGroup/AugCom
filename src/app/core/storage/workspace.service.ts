import {TranslatableError} from '../i18n/translatable-error';
import {computed, DestroyRef, DOCUMENT, inject, Injectable, signal} from '@angular/core';
import {Language} from '../i18n/i18n.service';
import {Board} from '../model/board.model';
import {parseBoard} from '../model/board-validation';
import {createId, nowIso} from '../model/ids';
import {Profile} from '../model/profile.model';
import {defaultSettings, normalizeSettings, ProfileSettings} from '../model/settings.model';
import {createStarterBoard} from '../model/starter-board';
import {AugcomRepository} from './augcom-repository';
import {AutoSaver, SaveStatus} from './auto-saver';

export type WorkspaceState = 'loading' | 'ready' | 'error';

/** Nom du profil créé au premier lancement (donnée enregistrée : écrit une fois, dans la langue du moment). */
const FIRST_PROFILE_NAME: Record<Language, string> = {fr: 'Mon profil', en: 'My profile'};

/**
 * Espace de travail : profil, réglages et grille ouverts, sous forme de signaux.
 *
 * Toute modification passe par {@link updateBoard} ou {@link updateSettings} : elle est
 * appliquée immédiatement à l'écran puis enregistrée automatiquement (regroupée sur une
 * demi-seconde). Les écritures en attente sont forcées quand la page est masquée ou fermée.
 *
 * Le premier lancement crée un profil, ses réglages et la grille d'exemple. Aucun profil
 * n'est traité à part : tous s'enregistrent de la même façon.
 */
@Injectable({providedIn: 'root'})
export class WorkspaceService {
  private readonly repository = inject(AugcomRepository);
  private readonly document = inject(DOCUMENT);

  private readonly stateSignal = signal<WorkspaceState>('loading');
  private readonly errorSignal = signal<unknown>(null);
  private readonly profileSignal = signal<Profile | null>(null);
  private readonly profilesSignal = signal<Profile[]>([]);
  private readonly settingsSignal = signal<ProfileSettings>(defaultSettings());
  private readonly boardsSignal = signal<Board[]>([]);
  private readonly boardSignal = signal<Board | null>(null);
  private started: Promise<void> | null = null;

  private readonly boardSaver = new AutoSaver<Board>(board => this.repository.saveBoard(board));
  private readonly settingsSaver = new AutoSaver<{profileId: string; settings: ProfileSettings}>(
    ({profileId, settings}) => this.repository.saveSettings(profileId, settings));

  readonly state = this.stateSignal.asReadonly();
  /** Erreur de chargement (base indisponible, données abîmées). */
  readonly error = this.errorSignal.asReadonly();
  readonly profile = this.profileSignal.asReadonly();
  /** Tous les profils de l'appareil. */
  readonly profiles = this.profilesSignal.asReadonly();
  readonly settings = this.settingsSignal.asReadonly();
  /** Grilles du profil (la grille ouverte y figure avec ses dernières modifications). */
  readonly boards = this.boardsSignal.asReadonly();
  readonly board = this.boardSignal.asReadonly();

  /** État global de la sauvegarde automatique (le plus préoccupant des deux). */
  readonly saveStatus = computed<SaveStatus>(() => {
    const statuses = [this.boardSaver.status(), this.settingsSaver.status()];
    for (const status of ['error', 'saving', 'pending', 'saved'] as const) {
      if (statuses.includes(status)) return status;
    }
    return 'idle';
  });

  constructor() {
    const flushWhenHidden = () => {
      if (this.document.visibilityState === 'hidden') void this.flush();
    };
    const flushOnLeave = () => void this.flush();
    this.document.addEventListener('visibilitychange', flushWhenHidden);
    this.document.defaultView?.addEventListener('pagehide', flushOnLeave);
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('visibilitychange', flushWhenHidden);
      this.document.defaultView?.removeEventListener('pagehide', flushOnLeave);
    });
  }

  /**
   * Charge l'espace de travail (une seule fois ; les appels suivants renvoient la même
   * promesse). Ne rejette jamais : en cas d'échec, `state` vaut `error`.
   */
  start(language: Language = 'fr'): Promise<void> {
    this.started ??= this.load(language);
    return this.started;
  }

  /** Recharge depuis la base (après une restauration, par exemple). */
  async reload(): Promise<void> {
    await this.flush();
    this.started = this.load(this.settingsSignal().language);
    return this.started;
  }

  /** Ouvre un autre profil (les modifications en cours sont d'abord enregistrées). */
  async switchProfile(profileId: string): Promise<void> {
    await this.flush();
    await this.repository.setActiveProfileId(profileId);
    await this.reload();
  }

  /**
   * Ouvre une autre grille du profil. Refusé si les dernières modifications de la grille
   * ouverte ne s'enregistrent pas : la suivante prendrait leur place dans la file d'écriture.
   */
  async selectBoard(boardId: string): Promise<void> {
    const board = this.findBoard(boardId);
    if (boardId === this.boardSignal()?.id) return;
    await this.flushBoard();
    this.boardSignal.set(board);
    this.updateSettings(settings => {
      settings.activeBoardId = boardId;
    });
  }

  /** Ajoute une grille au profil, sans l'ouvrir. Enregistrée au retour de la promesse. */
  async addBoard(board: Board): Promise<Board> {
    const added = parseBoard(board);
    await this.repository.saveBoard(added);
    this.boardsSignal.update(boards => [...boards, added]);
    return added;
  }

  /** Copie une grille sous un autre nom (les images personnelles, propres au profil, sont partagées). */
  async duplicateBoard(boardId: string, name: string): Promise<Board> {
    const now = nowIso();
    return this.addBoard({...structuredClone(this.findBoard(boardId)), id: createId(), name, createdAt: now, updatedAt: now});
  }

  async renameBoard(boardId: string, name: string): Promise<void> {
    if (boardId === this.boardSignal()?.id) {
      this.updateBoard(board => {
        board.name = name;
      });
      return this.flushBoard();
    }
    const renamed = parseBoard({...structuredClone(this.findBoard(boardId)), name, updatedAt: nowIso()});
    await this.repository.saveBoard(renamed);
    this.boardsSignal.update(boards => boards.map(board => (board.id === boardId ? renamed : board)));
  }

  /**
   * Supprime définitivement une grille (pas la dernière du profil). Si elle est ouverte, une
   * autre s'ouvre d'abord : plus aucune écriture en attente ne peut la faire réapparaître.
   */
  async deleteBoard(boardId: string): Promise<void> {
    this.findBoard(boardId);
    const other = this.boardsSignal().find(board => board.id !== boardId);
    if (!other) {
      throw new TranslatableError('error.lastBoard');
    }
    if (boardId === this.boardSignal()?.id) {
      await this.selectBoard(other.id);
    }
    await this.repository.deleteBoard(boardId);
    this.boardsSignal.update(boards => boards.filter(board => board.id !== boardId));
  }

  /**
   * Modifie la grille ouverte : `change` reçoit une copie à modifier. La grille obtenue est
   * vérifiée ; si elle est incohérente, rien n'est appliqué et l'erreur est levée.
   */
  updateBoard(change: (draft: Board) => void): Board {
    const current = this.boardSignal();
    if (!current) {
      throw new TranslatableError('error.noBoard');
    }
    const draft = structuredClone(current);
    change(draft);
    draft.updatedAt = nowIso();
    const next = parseBoard(draft);
    this.boardSignal.set(next);
    this.boardsSignal.update(boards => boards.map(board => (board.id === next.id ? next : board)));
    this.boardSaver.schedule(next);
    return next;
  }

  /** Modifie les réglages du profil : `change` reçoit une copie à modifier (valeurs normalisées ensuite). */
  updateSettings(change: (draft: ProfileSettings) => void): ProfileSettings {
    const profile = this.profileSignal();
    if (!profile) {
      throw new TranslatableError('error.noProfile');
    }
    const draft = structuredClone(this.settingsSignal());
    change(draft);
    const next = normalizeSettings(draft);
    this.settingsSignal.set(next);
    this.settingsSaver.schedule({profileId: profile.id, settings: next});
    return next;
  }

  /** Enregistre tout de suite les modifications en attente. Renvoie `false` en cas d'échec. */
  async flush(): Promise<boolean> {
    const [board, settings] = await Promise.all([this.boardSaver.flush(), this.settingsSaver.flush()]);
    return board && settings;
  }

  hasUnsavedChanges(): boolean {
    return this.boardSaver.hasUnsavedChanges() || this.settingsSaver.hasUnsavedChanges();
  }

  private findBoard(id: string): Board {
    const board = this.boardsSignal().find(item => item.id === id);
    if (!board) {
      throw new TranslatableError('error.unknownBoard', {id});
    }
    return board;
  }

  /** Enregistre la grille ouverte, ou lève une erreur affichable. */
  private async flushBoard(): Promise<void> {
    if (!await this.boardSaver.flush()) {
      throw new TranslatableError('error.unsavedBoard');
    }
  }

  private async load(language: Language): Promise<void> {
    this.stateSignal.set('loading');
    this.errorSignal.set(null);
    try {
      const profile = await this.activeOrFirstProfile(language);
      let settings = await this.repository.getSettings(profile.id);
      let boards = await this.repository.listBoards(profile.id);
      if (boards.length === 0) {
        const starter = createStarterBoard(profile.id, settings.language);
        await this.repository.saveBoard(starter);
        boards = [starter];
      }
      const board = boards.find(item => item.id === settings.activeBoardId) ?? boards[0];
      if (settings.activeBoardId !== board.id) {
        settings = {...settings, activeBoardId: board.id};
        await this.repository.saveSettings(profile.id, settings);
      }
      const profiles = await this.repository.listProfiles();
      this.boardSaver.discard();
      this.settingsSaver.discard();
      this.profileSignal.set(profile);
      this.profilesSignal.set(profiles);
      this.settingsSignal.set(settings);
      this.boardsSignal.set(boards);
      this.boardSignal.set(board);
      this.stateSignal.set('ready');
    } catch (error) {
      this.errorSignal.set(error);
      this.stateSignal.set('error');
    }
  }

  /** Profil ouvert en dernier, sinon le premier, sinon un nouveau profil (premier lancement). */
  private async activeOrFirstProfile(language: Language): Promise<Profile> {
    const activeId = await this.repository.getActiveProfileId();
    const active = activeId ? await this.repository.getProfile(activeId) : undefined;
    if (active) {
      return active;
    }
    const [first] = await this.repository.listProfiles();
    if (first) {
      await this.repository.setActiveProfileId(first.id);
      return first;
    }
    const now = nowIso();
    const profile: Profile = {id: createId(), name: FIRST_PROFILE_NAME[language], avatarMediaId: null, createdAt: now, updatedAt: now};
    const board = createStarterBoard(profile.id, language);
    await this.repository.createProfile(profile, {...defaultSettings(language), activeBoardId: board.id}, [board]);
    await this.repository.setActiveProfileId(profile.id);
    return profile;
  }
}
