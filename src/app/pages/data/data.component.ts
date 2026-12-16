import {ChangeDetectionStrategy, Component, computed, DOCUMENT, inject, OnInit, signal} from '@angular/core';
import {I18nService, TranslationKey, TranslationParams} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {ImportResult} from '../../core/imports/import-images';
import {LifeCompanionImportService} from '../../core/imports/life-companion-import.service';
import {SnapImportService} from '../../core/imports/snap-import.service';
import {isSqliteFile} from '../../core/imports/sqlite';
import {PersonalImageService} from '../../core/media/personal-image.service';
import {Board} from '../../core/model/board.model';
import {AUGCOM_FILE_EXTENSION, AugcomFile, AugcomFileError, parseAugcomFile, serializeAugcomFile} from '../../core/storage/augcom-file';
import {BackupService} from '../../core/storage/backup.service';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {downloadJson, safeFileName} from '../../shared/download';
import {isZipFile} from '../../shared/unzip';

/** Message affiché après une action (traduit à l'affichage, donc suit le changement de langue). */
interface Message {
  kind: 'success' | 'error';
  key: TranslationKey;
  params?: TranslationParams;
  /** Complément : emplacement fautif ou erreur, traduit à l'affichage (suit la langue). */
  detail?: unknown;
}

/** Grille d'un autre logiciel, lue et convertie, en attente de confirmation. */
interface ForeignBoard {
  board: Board;
  note: TranslationKey;
  /** Ce qui ne sera pas repris. */
  losses: [TranslationKey, number][];
  add: () => Promise<ImportResult>;
}

type StorageProtection = 'persisted' | 'notPersisted' | 'unknown';

/**
 * Page « Données et sauvegarde » : état de l'enregistrement automatique, sauvegarde
 * complète et export de la grille ouverte en fichier `.augcom`, restauration ou import
 * (toujours par ajout, après confirmation), fichiers TD Snap et LifeCompanion compris, protection des données par le navigateur.
 */
@Component({
  selector: 'app-data',
  imports: [TranslatePipe],
  templateUrl: './data.component.html',
  styleUrl: './data.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataComponent implements OnInit {
  private readonly backup = inject(BackupService);
  private readonly snap = inject(SnapImportService);
  private readonly lifeCompanion = inject(LifeCompanionImportService);
  private readonly personalImages = inject(PersonalImageService);
  private readonly document = inject(DOCUMENT);
  protected readonly workspace = inject(WorkspaceService);
  protected readonly i18n = inject(I18nService);

  protected readonly busy = signal(false);
  protected readonly message = signal<Message | null>(null);
  /** Fichier lu et vérifié, en attente de confirmation. */
  protected readonly candidate = signal<AugcomFile | null>(null);
  protected readonly foreign = signal<ForeignBoard | null>(null);
  protected readonly protection = signal<StorageProtection>('unknown');
  protected readonly usageMb = signal<string | null>(null);
  /** Images personnelles du profil : nombre total et inutilisées ; `null` tant qu'elles ne sont pas comptées. */
  protected readonly imageCounts = signal<{total: number; unused: number} | null>(null);
  protected readonly confirmingImages = signal(false);
  protected readonly accept = `${AUGCOM_FILE_EXTENSION},application/json,.spb,.sps,.lcc,.lccm`;

  protected readonly saveKey = computed<TranslationKey>(() => `save.${this.workspace.saveStatus()}`);

  protected readonly candidateSummary = computed(() => {
    const draft = this.foreign();
    if (draft) return this.i18n.t('data.import.boardSummary', {name: draft.board.name, pages: draft.board.pages.length});
    const file = this.candidate();
    if (!file) return null;
    if (file.kind === 'backup') {
      return this.i18n.t('data.import.backupSummary', {
        date: this.formatDate(file.exportedAt),
        profiles: file.profiles.length,
        boards: file.profiles.reduce((sum, item) => sum + item.boards.length, 0),
      });
    }
    return this.i18n.t('data.import.boardSummary', {name: file.board.name, pages: file.board.pages.length});
  });

  protected readonly losses = computed(() => (this.foreign()?.losses ?? [])
    .filter(([, count]) => count > 0)
    .map(([key, count]) => this.i18n.t(key, {count})));

  ngOnInit(): void {
    void this.workspace.start(this.i18n.language()).then(() => this.countImages());
    void this.readStorageState();
  }

  protected retry(): void {
    void this.workspace.reload().then(() => this.countImages());
  }

  protected async downloadBackup(): Promise<void> {
    await this.run(async () => {
      const file = await this.backup.createBackup();
      const name = this.i18n.t('data.export.backupFile', {date: new Date().toISOString().slice(0, 10)}) + AUGCOM_FILE_EXTENSION;
      downloadJson(this.document, serializeAugcomFile(file), name);
      this.message.set({kind: 'success', key: 'data.export.done', params: {name}});
    }, 'data.export.error');
  }

  protected async downloadBoard(): Promise<void> {
    const board = this.workspace.board();
    if (!board) return;
    await this.run(async () => {
      const file = await this.backup.createBoardExport(board.id);
      const name = safeFileName(board.name) + AUGCOM_FILE_EXTENSION;
      downloadJson(this.document, serializeAugcomFile(file), name);
      this.message.set({kind: 'success', key: 'data.export.done', params: {name}});
    }, 'data.export.error');
  }

  protected async fileChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const chosen = input.files?.[0];
    input.value = '';
    this.cancelImport();
    this.message.set(null);
    if (!chosen) return;
    let text: string;
    try {
      if (await isSqliteFile(chosen)) {
        await this.run(async () => this.foreign.set(await this.readSnap(chosen)), 'snap.error.read');
        return;
      }
      if (await isZipFile(chosen)) {
        await this.run(async () => this.foreign.set(await this.readLifeCompanion(chosen)), 'snap.error.read');
        return;
      }
      text = await chosen.text();
    } catch {
      this.message.set({kind: 'error', key: 'file.error.read'});
      return;
    }
    try {
      this.candidate.set(parseAugcomFile(text));
    } catch (error) {
      if (error instanceof AugcomFileError) {
        this.message.set({kind: 'error', key: error.reason, detail: error.detail || undefined});
      } else {
        this.message.set({kind: 'error', key: 'file.error.invalid', detail: error});
      }
    }
  }

  private async readSnap(file: File): Promise<ForeignBoard> {
    const draft = await this.snap.read(file);
    const {tiles, links, sounds} = draft.losses;
    return {
      board: draft.board, note: 'snap.note', add: () => this.snap.add(draft),
      losses: [['snap.losses.tiles', tiles], ['snap.losses.links', links], ['snap.losses.sounds', sounds]],
    };
  }

  private async readLifeCompanion(file: File): Promise<ForeignBoard> {
    const draft = await this.lifeCompanion.read(file);
    return {
      board: draft.board, note: 'lifeCompanion.note', add: () => this.lifeCompanion.add(draft),
      losses: [['lifeCompanion.losses.pages', draft.losses.pages], ['snap.losses.tiles', draft.losses.tiles]],
    };
  }

  protected async confirmImport(): Promise<void> {
    const draft = this.foreign();
    if (draft) {
      await this.run(async () => {
        const result = await draft.add();
        this.foreign.set(null);
        this.message.set({kind: 'success', key: 'snap.done', params: {name: draft.board.name, found: result.found, wanted: result.wanted}});
        await this.countImages();
        await this.readStorageState();
      }, 'data.import.error');
      return;
    }
    const file = this.candidate();
    if (!file) return;
    await this.run(async () => {
      const result = await this.backup.restore(file);
      this.candidate.set(null);
      this.message.set({kind: 'success', key: 'data.import.done', params: {profiles: result.profiles, boards: result.boards}});
      await this.countImages();
      await this.readStorageState();
    }, 'data.import.error');
  }

  /** Suppression définitive, demandée puis confirmée. */
  protected async deleteUnusedImages(): Promise<void> {
    this.confirmingImages.set(false);
    await this.run(async () => {
      const count = await this.personalImages.deleteUnused();
      this.message.set({kind: 'success', key: 'data.images.deleted', params: {count}});
      await this.countImages();
      await this.readStorageState();
    }, 'data.images.error');
  }

  protected cancelImport(): void {
    this.foreign.set(null);
    this.candidate.set(null);
  }

  protected async requestProtection(): Promise<void> {
    const granted = await this.document.defaultView?.navigator.storage?.persist?.().catch(() => false);
    await this.readStorageState();
    if (!granted) {
      this.message.set({kind: 'error', key: 'data.storage.refused'});
    }
  }

  protected errorText(error: unknown): string {
    return this.i18n.describeError(error);
  }

  private async run(action: () => Promise<void>, errorKey: TranslationKey): Promise<void> {
    this.busy.set(true);
    this.message.set(null);
    try {
      await action();
    } catch (error) {
      this.message.set({kind: 'error', key: errorKey, detail: error});
    } finally {
      this.busy.set(false);
    }
  }

  private async countImages(): Promise<void> {
    try {
      const [all, unused] = [await this.personalImages.list(), await this.personalImages.listUnused()];
      this.imageCounts.set({total: all.length, unused: unused.length});
    } catch {
      this.imageCounts.set(null);
    }
  }

  private async readStorageState(): Promise<void> {
    const storage = this.document.defaultView?.navigator.storage;
    try {
      if (storage?.persisted) {
        this.protection.set(await storage.persisted() ? 'persisted' : 'notPersisted');
      }
      if (storage?.estimate) {
        const {usage} = await storage.estimate();
        if (usage !== undefined) {
          this.usageMb.set(new Intl.NumberFormat(this.i18n.language(), {maximumFractionDigits: 1}).format(usage / 1_000_000));
        }
      }
    } catch {
      this.protection.set('unknown');
    }
  }

  private formatDate(iso: string): string {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? '?' : new Intl.DateTimeFormat(this.i18n.language(), {dateStyle: 'long', timeStyle: 'short'}).format(date);
  }
}
