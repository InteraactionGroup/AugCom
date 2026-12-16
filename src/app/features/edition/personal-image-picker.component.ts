import {ChangeDetectionStrategy, Component, DestroyRef, inject, output, signal} from '@angular/core';
import {I18nService} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {ImageUrlService} from '../../core/media/image-url.service';
import {PersonalImageService} from '../../core/media/personal-image.service';
import {MediaRecord} from '../../core/model/profile.model';

/** Image personnelle choisie ; `isNew` : pas encore enregistrée dans la base. */
export interface PersonalImageChoice {
  record: MediaRecord;
  isNew: boolean;
}

/**
 * Choix d'une image personnelle : fichier de l'appareil, photo prise sur place (appareils
 * tactiles), ou image déjà enregistrée dans le profil. Une nouvelle image est seulement
 * préparée ici : la fenêtre de la case l'enregistre avec la case.
 */
@Component({
  selector: 'app-personal-image-picker',
  imports: [TranslatePipe],
  template: `
    <div class="ac-actions">
      <label class="ac-button file">
        {{ 'personalImage.file' | t }}
        <input id="image-file" class="ac-sr-only" type="file" accept="image/*" aria-describedby="image-file-hint" (change)="fileChosen($event)">
      </label>
      @if (touch) {
        <label class="ac-button file">
          {{ 'personalImage.camera' | t }}
          <input id="image-camera" class="ac-sr-only" type="file" accept="image/*" capture="environment" (change)="fileChosen($event)">
        </label>
      }
    </div>
    <p id="image-file-hint" class="ac-field__hint">{{ 'personalImage.hint' | t }}</p>
    <p role="status" class="ac-field__hint">
      @if (preparing()) {
        {{ 'personalImage.preparing' | t }}
      }
    </p>
    @if (error(); as reason) {
      <p class="ac-message ac-message--error" role="alert" data-testid="image-error">{{ i18n.describeError(reason) }}</p>
    }
    @if (library().length) {
      <details class="ac-details" (toggle)="opened.set($any($event.target).open)">
        <summary>{{ 'personalImage.library' | t: {count: library().length} }}</summary>
        @if (opened()) {
          <ul class="library" data-testid="image-library">
            @for (record of library(); track record.id) {
              <li>
                <button type="button" class="ac-button item" (click)="picked.emit({record, isNew: false})">
                  @if (images.url({kind: 'media', mediaId: record.id}); as url) {
                    <img [src]="url" alt="" (error)="images.markFailed(url)">
                  }
                  <span>{{ record.name }}</span>
                </button>
              </li>
            }
          </ul>
        }
      </details>
    }
  `,
  styles: `
    :host { display: block; margin-block-start: var(--ac-space-3); }

    /* Le champ natif est masqué à l'œil seulement : le libellé, en forme de bouton, montre son focus. */
    .file {
      position: relative;

      &:focus-within {
        outline: 3px solid var(--ac-color-focus);
        outline-offset: 2px;
      }
    }

    summary {
      min-height: var(--ac-target-min);
      padding-block: var(--ac-space-2);
      font-weight: 600;
      cursor: pointer;
    }

    .library {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
      gap: var(--ac-space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .item {
      flex-direction: column;
      width: 100%;
      height: 100%;
      padding: var(--ac-space-1);
      overflow-wrap: anywhere;

      img {
        width: 4.5rem;
        height: 4.5rem;
        border-radius: var(--ac-radius-sm);
        background: var(--ac-color-picto-bg);
        object-fit: contain;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonalImagePickerComponent {
  protected readonly images = inject(ImageUrlService);
  protected readonly i18n = inject(I18nService);
  private readonly personalImages = inject(PersonalImageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly picked = output<PersonalImageChoice>();

  /** Écran tactile : champ séparé pour l'appareil photo (tous les navigateurs mobiles ne le proposent pas dans le premier). */
  protected readonly touch = matchMedia('(pointer: coarse)').matches;
  protected readonly library = signal<MediaRecord[]>([]);
  protected readonly opened = signal(false);
  protected readonly preparing = signal(false);
  protected readonly error = signal<unknown>(null);
  private lastFile = 0;

  constructor() {
    // Liste illisible : on peut toujours choisir un fichier.
    this.personalImages.list().then(records => this.library.set(records), () => undefined);
  }

  protected async fileChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const id = ++this.lastFile;
    this.error.set(null);
    this.preparing.set(true);
    try {
      const record = await this.personalImages.prepare(file, file.name);
      if (id !== this.lastFile || this.destroyRef.destroyed) return;
      this.images.register(record);
      this.picked.emit({record, isNew: true});
    } catch (error) {
      if (id === this.lastFile) this.error.set(error);
    } finally {
      if (id === this.lastFile) this.preparing.set(false);
      // Permet de rechoisir le même fichier.
      input.value = '';
    }
  }
}
