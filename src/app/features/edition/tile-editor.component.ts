import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {I18nService} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {ImageUrlService} from '../../core/media/image-url.service';
import {PersonalImageService} from '../../core/media/personal-image.service';
import {canPlace} from '../../core/model/board-editing';
import {ImageRef, Page, Tile, TileStyle, WordForm} from '../../core/model/board.model';
import {MediaRecord} from '../../core/model/profile.model';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {contrastRatio, toHexColor} from '../../shared/color';
import {PersonalImageChoice, PersonalImagePickerComponent} from './personal-image-picker.component';
import {PictogramPickerComponent} from './pictogram-picker.component';

type ColorPart = keyof TileStyle;

/** Couleurs du thème, utilisées quand ni la case ni le profil n'en choisissent une. */
const THEME_COLORS: Record<ColorPart, string> = {
  background: '--ac-color-tile-bg',
  border: '--ac-color-tile-border',
  text: '--ac-color-tile-text',
};
const MIN_CONTRAST = 4.5;
/** Valeur de la liste « Ouvre la page » pour une page à créer. */
const NEW_PAGE = 'new';

export interface TileChange {
  tile: Tile;
  /** Créer la page que la case ouvre (`tile.targetPageId` est alors nul). */
  newPage: boolean;
}

/**
 * Fenêtre modale d'ajout ou de modification d'une case. Elle travaille sur une copie : rien
 * n'est appliqué avant « Enregistrer ». Seule la première forme du mot se modifie ici ; les
 * autres formes et les interactions de la case sont conservées.
 */
@Component({
  selector: 'app-tile-editor',
  imports: [TranslatePipe, PersonalImagePickerComponent, PictogramPickerComponent],
  templateUrl: './tile-editor.component.html',
  styleUrl: './edit-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TileEditorComponent {
  protected readonly images = inject(ImageUrlService);
  private readonly personalImages = inject(PersonalImageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly workspace = inject(WorkspaceService);
  private readonly i18n = inject(I18nService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly textInput = viewChild.required<ElementRef<HTMLInputElement>>('textInput');

  readonly tile = input.required<Tile>();
  readonly isNew = input(false);
  readonly page = input.required<Page>();
  readonly pages = input.required<Page[]>();
  readonly saved = output<TileChange>();
  readonly cancelled = output<void>();

  protected readonly colorParts: readonly ColorPart[] = ['background', 'border', 'text'];
  protected readonly draft = linkedSignal(() => structuredClone(this.tile()));
  protected readonly form = computed(() => this.draft().forms[0]);
  protected readonly NEW_PAGE = NEW_PAGE;
  protected readonly newPage = signal(false);
  private readonly submitted = signal(false);
  protected readonly saving = signal(false);
  /** Échec de l'enregistrement de l'image (mémoire du navigateur pleine, par exemple). */
  protected readonly imageError = signal(false);
  /** Nouvelles images choisies dans cette fenêtre, enregistrées seulement avec la case. */
  private readonly newImages = new Map<string, MediaRecord>();
  protected readonly textMissing = computed(() => this.submitted() && !this.form().text.trim());
  protected readonly fits = computed(() => {
    const {id, x, y, width, height} = this.draft();
    return Number.isInteger(width) && Number.isInteger(height) && canPlace(this.page(), {x, y, width, height}, [id]);
  });

  /** Contraste du texte sur le fond, écrit dans la langue de l'interface, s'il est trop faible. */
  protected readonly lowContrast = computed(() => {
    const {background, text} = this.draft().style;
    if (!background && !text) return null;
    const ratio = contrastRatio(this.effectiveColor('background'), this.effectiveColor('text'));
    if (ratio >= MIN_CONTRAST) return null;
    // Arrondi vers le bas : 4,46 ne doit pas s'afficher « 4,5 ».
    return new Intl.NumberFormat(this.i18n.language()).format(Math.floor(ratio * 10) / 10);
  });

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.textInput().nativeElement.focus();
    });
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected setText(text: string): void {
    this.updateForm({text});
  }

  protected setSpoken(text: string): void {
    this.updateForm({spokenText: text.trim() ? text : null});
  }

  protected setImage(image: ImageRef | null): void {
    this.updateForm({image});
  }

  protected setPersonalImage({record, isNew}: PersonalImageChoice): void {
    if (isNew) this.newImages.set(record.id, record);
    this.setImage({kind: 'media', mediaId: record.id});
  }

  protected setFolder(pageId: string): void {
    this.newPage.set(pageId === NEW_PAGE);
    this.update({targetPageId: this.newPage() ? null : pageId || null});
  }

  protected setSize(side: 'width' | 'height', value: string): void {
    this.update({[side]: Number(value)});
  }

  protected setHidden(hidden: boolean): void {
    this.update({hidden});
  }

  /** Couleur propre à la case (au départ, celle qui s'affiche déjà) ou retour à la couleur par défaut. */
  protected toggleColor(part: ColorPart, custom: boolean): void {
    this.setColor(part, custom ? toHexColor(this.effectiveColor(part)) : null);
  }

  protected setColor(part: ColorPart, color: string | null): void {
    this.update({style: {...this.draft().style, [part]: color}});
  }

  protected hex(color: string): string {
    return toHexColor(color);
  }

  protected partName(part: ColorPart): string {
    return this.i18n.t(`tileEditor.color.${part}`);
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    if (!this.form().text.trim()) {
      this.textInput().nativeElement.focus();
      return;
    }
    if (!this.fits() || this.saving()) return;
    this.updateForm({text: this.form().text.trim()});
    // L'image d'abord : une grille ne doit jamais citer une image absente de la base.
    const {image, text} = this.form();
    const record = image?.kind === 'media' ? this.newImages.get(image.mediaId) : undefined;
    if (record) {
      this.saving.set(true);
      this.imageError.set(false);
      try {
        await this.personalImages.save({...record, name: text});
      } catch {
        this.imageError.set(true);
        return;
      } finally {
        this.saving.set(false);
      }
      if (this.destroyRef.destroyed) return;
    }
    this.saved.emit({tile: this.draft(), newPage: this.newPage()});
  }

  private effectiveColor(part: ColorPart): string {
    const {tileBackground, tileBorder, tileText} = this.workspace.settings().display;
    const profile = {background: tileBackground, border: tileBorder, text: tileText}[part];
    return this.draft().style[part] ?? profile
      ?? getComputedStyle(document.documentElement).getPropertyValue(THEME_COLORS[part]);
  }

  private update(changes: Partial<Tile>): void {
    this.draft.update(tile => ({...tile, ...changes}));
  }

  private updateForm(changes: Partial<WordForm>): void {
    this.draft.update(tile => ({...tile, forms: [{...tile.forms[0], ...changes}, ...tile.forms.slice(1)]}));
  }
}
