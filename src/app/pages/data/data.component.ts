import {ChangeDetectionStrategy, Component, computed, DOCUMENT, inject, OnInit, signal} from '@angular/core';
import {I18nService, TranslationKey, TranslationParams} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {PersonalImageService} from '../../core/media/personal-image.service';
import {AUGCOM_FILE_EXTENSION, AugcomFile, AugcomFileError, parseAugcomFile, serializeAugcomFile} from '../../core/storage/augcom-file';
import {BackupService} from '../../core/storage/backup.service';
import {WorkspaceService} from '../../core/storage/workspace.service';

/** Message affiché après une action (traduit à l'affichage, donc suit le changement de langue). */
interface Message {
  kind: 'success' | 'error';
  key: TranslationKey;
  params?: TranslationParams;
  /** Complément : emplacement fautif ou erreur, traduit à l'affichage (suit la langue). */
  detail?: unknown;
}

type StorageProtection = 'persisted' | 'notPersisted' | 'unknown';

/**
 * Page « Données et sauvegarde » : état de l'enregistrement automatique, sauvegarde
 * complète et export de la grille ouverte en fichier `.augcom`, restauration ou import
 * (toujours par ajout, après confirmation), protection des données par le navigateur.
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
  private readonly personalImages = inject(PersonalImageService);
  private readonly document = inject(DOCUMENT);
  protected readonly workspace = inject(WorkspaceService);
  protected readonly i18n = inject(I18nService);

  protected readonly busy = signal(false);
  protected readonly message = signal<Message | null>(null);
  /** Fichier lu et vérifié, en attente de confirmation. */
  protected readonly candidate = signal<AugcomFile | null>(null);
  protected readonly protection = signal<StorageProtection>('unknown');
  protected readonly usageMb = signal<string | null>(null);
  /** Images personnelles du profil : nombre total et inutilisées ; `null` tant qu'elles ne sont pas comptées. */
  protected readonly imageCounts = signal<{total: number; unused: number} | null>(null);
  protected readonly confirmingImages = signal(false);
  protected readonly accept = `${AUGCOM_FILE_EXTENSION},application/json`;

  protected readonly saveKey = computed<TranslationKey>(() => `save.${this.workspace.saveStatus()}`);

  protected readonly candidateSummary = computed(() => {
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
      this.download(serializeAugcomFile(file), name);
      this.message.set({kind: 'success', key: 'data.export.done', params: {name}});
    }, 'data.export.error');
  }

  protected async downloadBoard(): Promise<void> {
    const board = this.workspace.board();
    if (!board) return;
    await this.run(async () => {
      const file = await this.backup.createBoardExport(board.id);
      const name = safeFileName(board.name) + AUGCOM_FILE_EXTENSION;
      this.download(serializeAugcomFile(file), name);
      this.message.set({kind: 'success', key: 'data.export.done', params: {name}});
    }, 'data.export.error');
  }

  protected async fileChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const chosen = input.files?.[0];
    input.value = '';
    this.candidate.set(null);
    this.message.set(null);
    if (!chosen) return;
    let text: string;
    try {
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

  protected async confirmImport(): Promise<void> {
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

  /** Propose le fichier au téléchargement (seul accès direct au DOM de la page, sans alternative). */
  private download(content: string, name: string): void {
    const url = URL.createObjectURL(new Blob([content], {type: 'application/json'}));
    const link = this.document.createElement('a');
    link.href = url;
    link.download = name;
    link.rel = 'noopener';
    this.document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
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

/** Nom de fichier sans caractère interdit par les systèmes de fichiers courants. */
export function safeFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, 80);
  return cleaned || 'augcom';
}
