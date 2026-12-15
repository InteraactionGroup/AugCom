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
import {I18nService, TranslationKey} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {ImageUrlService} from '../../core/media/image-url.service';
import {PersonalImageService} from '../../core/media/personal-image.service';
import {canPlace} from '../../core/model/board-editing';
import {
  GENDERS,
  Grammar,
  ImageRef,
  INTERACTIONS,
  Interactions,
  NUMBERS,
  Page,
  PartOfSpeech,
  PARTS_OF_SPEECH,
  PERSONS,
  TENSES,
  Tile,
  TileStyle,
  WordForm,
} from '../../core/model/board.model';
import {MediaRecord} from '../../core/model/profile.model';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {contrastRatio, toHexColor} from '../../shared/color';
import {PersonalImageChoice, PersonalImagePickerComponent} from './personal-image-picker.component';
import {PictogramPickerComponent} from './pictogram-picker.component';
import {TileActionsComponent} from './tile-actions.component';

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
 * n'est appliqué avant « Enregistrer ».
 *
 * Un mot peut avoir plusieurs formes : le texte, la prononciation, l'image et la grammaire
 * affichés sont ceux de la forme choisie (`formIndex`) ; la première est celle de la case.
 */
@Component({
  selector: 'app-tile-editor',
  imports: [TranslatePipe, PersonalImagePickerComponent, PictogramPickerComponent, TileActionsComponent],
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
  protected readonly formIndex = signal(0);
  protected readonly form = computed(() => this.draft().forms[this.formIndex()]);
  protected readonly partsOfSpeech = PARTS_OF_SPEECH;
  /** Listes de la grammaire ; un temps venu d'un import, absent de la liste, reste proposé tel quel. */
  protected readonly grammarFields = computed(() => {
    const tense = this.form().grammar.tense;
    const tenses: readonly string[] = TENSES;
    return [
      {name: 'gender', values: GENDERS},
      {name: 'number', values: NUMBERS},
      {name: 'person', values: PERSONS},
      {name: 'tense', values: tense && !tenses.includes(tense) ? [...tenses, tense] : tenses},
    ] satisfies {name: keyof Grammar; values: readonly string[]}[];
  });
  /** Plusieurs formes, mais aucun geste ne les montre. */
  protected readonly formsUnreachable = computed(() => this.draft().forms.length > 1
    && !INTERACTIONS.some(kind => this.draft().interactions[kind].includes('showForms')));
  /** Aucun geste n'a d'effet et la case n'ouvre pas de page. */
  protected readonly inactive = computed(() => !this.draft().targetPageId && !this.newPage()
    && INTERACTIONS.every(kind => this.draft().interactions[kind].length === 0));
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

  protected addForm(): void {
    this.draft.update(tile => ({
      ...tile,
      forms: [...tile.forms, {text: '', spokenText: null, image: structuredClone(tile.forms[0].image), grammar: {}}],
    }));
    // Pas de message d'erreur sur une forme que l'on vient d'ajouter.
    this.submitted.set(false);
    this.selectForm(this.draft().forms.length - 1);
  }

  protected selectForm(index: number): void {
    this.formIndex.set(index);
    this.textInput().nativeElement.focus();
  }

  protected removeForm(): void {
    const index = this.formIndex();
    if (index === 0) return;
    this.selectForm(index - 1);
    this.draft.update(tile => ({...tile, forms: tile.forms.filter((_, i) => i !== index)}));
  }

  /** La forme choisie devient la première, donc celle que montre la case. */
  protected makeDefaultForm(): void {
    const form = this.form();
    this.draft.update(tile => ({...tile, forms: [form, ...tile.forms.filter(item => item !== form)]}));
    this.selectForm(0);
  }

  protected setPartOfSpeech(value: string): void {
    this.update({partOfSpeech: value as PartOfSpeech});
  }

  protected setGrammar(name: keyof Grammar, value: string): void {
    const {[name]: _, ...others} = this.form().grammar;
    this.updateForm({grammar: value ? {...others, [name]: value} as Grammar : others});
  }

  protected setInteractions(interactions: Interactions): void {
    this.update({interactions});
  }

  protected grammarKey(name: string): TranslationKey {
    return `grammar.${name}` as TranslationKey;
  }

  /** Valeur traduite si elle est connue, sinon telle qu'enregistrée (temps venu d'un import). */
  protected grammarValue(name: keyof Grammar, value: string): string {
    if (name === 'tense' && !(TENSES as readonly string[]).includes(value)) return value;
    return this.i18n.t(`grammar.${name}.${value}` as TranslationKey);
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
    const missing = this.draft().forms.findIndex(form => !form.text.trim());
    if (missing >= 0) {
      this.selectForm(missing);
      return;
    }
    if (!this.fits() || this.saving()) return;
    this.draft.update(tile => ({...tile, forms: tile.forms.map(form => ({...form, text: form.text.trim()}))}));
    // L'image d'abord : une grille ne doit jamais citer une image absente de la base.
    // Par identifiant : plusieurs formes peuvent partager la même image.
    const records = new Map<string, MediaRecord>();
    for (const {image, text} of this.draft().forms) {
      const record = image?.kind === 'media' ? this.newImages.get(image.mediaId) : undefined;
      if (record && !records.has(record.id)) records.set(record.id, {...record, name: text});
    }
    if (records.size) {
      this.saving.set(true);
      this.imageError.set(false);
      try {
        for (const record of records.values()) {
          await this.personalImages.save(record);
        }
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
    const index = this.formIndex();
    this.draft.update(tile => ({...tile, forms: tile.forms.map((form, i) => (i === index ? {...form, ...changes} : form))}));
  }
}
