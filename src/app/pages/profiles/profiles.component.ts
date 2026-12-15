import {NgTemplateOutlet} from '@angular/common';
import {afterNextRender, ChangeDetectionStrategy, Component, DOCUMENT, ElementRef, inject, Injector, signal} from '@angular/core';
import {RouterLink} from '@angular/router';
import {I18nService, TranslationKey, TranslationParams} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {ImageUrlService} from '../../core/media/image-url.service';
import {PersonalImageService} from '../../core/media/personal-image.service';
import {MediaRecord, Profile} from '../../core/model/profile.model';
import {createEmptyBoard, createStarterBoard} from '../../core/model/starter-board';
import {AUGCOM_FILE_EXTENSION, serializeAugcomFile} from '../../core/storage/augcom-file';
import {BackupService} from '../../core/storage/backup.service';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {downloadJson, safeFileName} from '../../shared/download';

interface Message {
  kind: 'success' | 'error';
  key: TranslationKey;
  params?: TranslationParams;
  detail?: unknown;
}

/** Modification en cours ; la photo n'est enregistrée qu'avec le profil. */
interface Draft {
  profileId: string;
  name: string;
  avatarMediaId: string | null;
  newPhoto: MediaRecord | null;
}

const CONTENTS = ['sample', 'empty'] as const;
type Content = typeof CONTENTS[number];

/**
 * Page « Profils » (`#/profils`) : personnes qui utilisent AugCom sur cet appareil. Ouvrir,
 * créer, modifier (nom, photo), exporter, supprimer après confirmation. La liste reste
 * utilisable quand le profil ouvert est illisible : on peut alors en ouvrir un autre.
 */
@Component({
  selector: 'app-profiles',
  imports: [NgTemplateOutlet, TranslatePipe, RouterLink],
  templateUrl: './profiles.component.html',
  styleUrl: './profiles.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilesComponent {
  protected readonly workspace = inject(WorkspaceService);
  protected readonly images = inject(ImageUrlService);
  protected readonly i18n = inject(I18nService);
  private readonly personalImages = inject(PersonalImageService);
  private readonly backup = inject(BackupService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly contents = CONTENTS;
  protected readonly busy = signal(false);
  protected readonly message = signal<Message | null>(null);
  protected readonly draft = signal<Draft | null>(null);
  protected readonly deleting = signal<string | null>(null);
  protected readonly newName = signal('');
  protected readonly newContent = signal<Content>('sample');

  constructor() {
    void this.workspace.start(this.i18n.language());
  }

  protected isOpen(profile: Profile): boolean {
    return this.workspace.state() === 'ready' && this.workspace.profile()?.id === profile.id;
  }

  protected photo(mediaId: string | null): string | null {
    return this.images.url(mediaId ? {kind: 'media', mediaId} : null);
  }

  /** Première lettre du nom, à défaut de photo (caractère entier, y compris hors du plan de base). */
  protected initial(name: string): string {
    return (Array.from(name.trim())[0] ?? '?').toUpperCase();
  }

  protected date(iso: string): string {
    return new Intl.DateTimeFormat(this.i18n.language(), {dateStyle: 'long'}).format(new Date(iso));
  }

  protected label(action: TranslationKey, profile: Profile): string {
    return this.i18n.t('boards.actionLabel', {action: this.i18n.t(action), name: profile.name});
  }

  protected contentKey(content: Content): TranslationKey {
    return `boards.content.${content}`;
  }

  protected open(profile: Profile): Promise<void> {
    return this.run(async () => {
      await this.workspace.switchProfile(profile.id);
      // Profil illisible : la page affiche l'erreur de chargement et garde la liste.
      if (this.workspace.state() === 'ready') {
        this.message.set({kind: 'success', key: 'profiles.opened', params: {name: profile.name}});
      }
      this.focus('h1');
    });
  }

  protected edit(profile: Profile): void {
    this.message.set(null);
    this.deleting.set(null);
    this.draft.set({profileId: profile.id, name: profile.name, avatarMediaId: profile.avatarMediaId, newPhoto: null});
    this.focus('#profile-name');
  }

  protected update(changes: Partial<Draft>): void {
    this.draft.update(draft => draft && {...draft, ...changes});
  }

  protected photoChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const draft = this.draft();
    if (!file || !draft) return Promise.resolve();
    return this.run(async () => {
      try {
        const record = await this.personalImages.prepare(file, file.name, draft.profileId);
        // Fenêtre refermée, ou autre profil en cours de modification, pendant la préparation.
        if (this.draft()?.profileId !== draft.profileId) return;
        this.images.register(record);
        this.update({avatarMediaId: record.id, newPhoto: record});
      } finally {
        input.value = '';
      }
    });
  }

  protected save(event: Event): Promise<void> {
    event.preventDefault();
    const draft = this.draft();
    const name = draft?.name.trim();
    if (!draft || !name) return Promise.resolve();
    return this.run(async () => {
      const {profileId, avatarMediaId, newPhoto} = draft;
      await this.workspace.updateProfile(profileId, {name, avatarMediaId}, newPhoto ? {...newPhoto, name} : null);
      this.closeEditor();
      this.message.set({kind: 'success', key: 'profiles.saved', params: {name}});
    });
  }

  protected closeEditor(): void {
    const id = this.draft()?.profileId;
    this.draft.set(null);
    if (id) this.focus(`[data-edit="${CSS.escape(id)}"]`);
  }

  protected export(profile: Profile): Promise<void> {
    return this.run(async () => {
      const name = safeFileName(profile.name) + AUGCOM_FILE_EXTENSION;
      downloadJson(this.document, serializeAugcomFile(await this.backup.createBackup(profile.id)), name);
      this.message.set({kind: 'success', key: 'data.export.done', params: {name}});
    });
  }

  protected askDelete(profile: Profile): void {
    this.message.set(null);
    this.draft.set(null);
    this.deleting.set(profile.id);
    this.focus('[data-cancel-delete]');
  }

  protected cancelDelete(): void {
    const id = this.deleting();
    this.deleting.set(null);
    if (id) this.focus(`[data-delete="${CSS.escape(id)}"]`);
  }

  protected remove(profile: Profile): Promise<void> {
    return this.run(async () => {
      await this.workspace.deleteProfile(profile.id);
      this.deleting.set(null);
      this.message.set({kind: 'success', key: 'profiles.deleted', params: {name: profile.name}});
      this.focus('h1');
    });
  }

  /** Crée le profil, dans la langue affichée, et l'ouvre. */
  protected create(event: Event): Promise<void> {
    event.preventDefault();
    const name = this.newName().trim();
    if (!name) return Promise.resolve();
    return this.run(async () => {
      const make = this.newContent() === 'sample' ? createStarterBoard : createEmptyBoard;
      await this.workspace.createProfile(name, this.i18n.language(), make);
      this.newName.set('');
      this.message.set({kind: 'success', key: 'profiles.created', params: {name}});
      this.focus('h1');
    });
  }

  /** Une opération à la fois ; un échec est affiché. */
  private async run(action: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set(null);
    try {
      await action();
    } catch (error) {
      this.message.set({kind: 'error', key: 'boards.error', detail: error});
    } finally {
      this.busy.set(false);
    }
  }

  private focus(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {injector: this.injector});
  }
}
