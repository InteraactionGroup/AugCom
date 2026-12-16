import {afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, signal, viewChild} from '@angular/core';
import {I18nService} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {TilesChange} from '../../core/model/board-editing';
import {defaultTileStyle, InteractionKind, INTERACTIONS, Interactions, Tile, TileStyle} from '../../core/model/board.model';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {toHexColor} from '../../shared/color';
import {ColorFieldComponent} from './color-field.component';
import {COLOR_PARTS, ColorPart, effectiveColor, lowContrast} from './tile-colors';
import {TileActionsComponent} from './tile-actions.component';

/**
 * Fenêtre modale de modification de plusieurs cases : couleurs, actions, visibilité. Au
 * départ rien n'est demandé ; seuls les réglages touchés ici s'appliquent à toutes les
 * cases, les autres restent propres à chacune.
 */
@Component({
  selector: 'app-tiles-editor',
  imports: [TranslatePipe, ColorFieldComponent, TileActionsComponent],
  template: `
    <dialog #dialog class="editor" aria-labelledby="tiles-editor-title" (close)="cancelled.emit()">
      <form novalidate (submit)="submit($event)">
        <h2 id="tiles-editor-title" #title tabindex="-1">{{ 'tilesEditor.title' | t: {count: tiles().length} }}</h2>
        <p>{{ words() }}</p>
        <p class="ac-field__hint">{{ 'tilesEditor.hint' | t }}</p>

        <fieldset class="group">
          <legend>{{ 'tileEditor.colors' | t }}</legend>
          @for (part of parts; track part) {
            <div [attr.data-testid]="'tiles-color-' + part">
              <label class="check">
                <input type="checkbox" data-testid="change-color" [checked]="changes(part)"
                       (change)="toggleColor(part, $any($event.target).checked)">
                {{ 'tilesEditor.changeColor' | t: {part: partName(part)} }}
              </label>
              @if (changes(part)) {
                <app-color-field class="nested" [value]="style()[part] ?? null" [initial]="initialColor(part)"
                                 [label]="'tilesEditor.customColor' | t: {part: partName(part)}"
                                 [valueLabel]="'tileEditor.color.value' | t: {part: partName(part)}" (changed)="setColor(part, $event)"/>
              }
            </div>
          }
          @if (unreadable(); as list) {
            <p class="ac-message ac-message--error" role="status" data-testid="tiles-contrast">{{ 'tilesEditor.contrast' | t: {words: list} }}</p>
          }
        </fieldset>

        <fieldset class="group">
          <legend>{{ 'tileActions.title' | t }}</legend>
          <app-tile-actions [interactions]="shown()" [mixed]="mixed()" (changed)="setInteractions($event)"/>
        </fieldset>

        <div class="ac-field">
          <label for="tiles-hidden">{{ 'tilesEditor.visibility' | t }}</label>
          <select id="tiles-hidden" (change)="setHidden($any($event.target).value)">
            <option value="">{{ 'tilesEditor.keep' | t }}</option>
            <option value="show">{{ 'tilesEditor.show' | t }}</option>
            <option value="hide">{{ 'tilesEditor.hide' | t }}</option>
          </select>
        </div>

        <div class="ac-actions editor__actions">
          <button type="submit" class="ac-button ac-button--primary" data-testid="tiles-save">{{ 'tileEditor.save' | t }}</button>
          <button type="button" class="ac-button" data-testid="tiles-cancel" (click)="cancelled.emit()">{{ 'tileEditor.cancel' | t }}</button>
        </div>
      </form>
    </dialog>
  `,
  styleUrl: './edit-dialog.scss',
  styles: `
    .nested { margin-inline-start: var(--ac-space-4); }
    h2:focus { outline: none; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TilesEditorComponent {
  private readonly i18n = inject(I18nService);
  private readonly workspace = inject(WorkspaceService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  readonly tiles = input.required<Tile[]>();
  /** Changements demandés, ou `null` si rien n'a été touché. */
  readonly saved = output<TilesChange | null>();
  readonly cancelled = output<void>();

  protected readonly parts = COLOR_PARTS;
  /** Couleurs à appliquer ; partie absente = inchangée, `null` = couleur par défaut. */
  protected readonly style = signal<Partial<TileStyle>>({});
  private readonly interactions = signal<Partial<Interactions>>({});
  private readonly hidden = signal<boolean | null>(null);
  private readonly display = computed(() => this.workspace.settings().display);

  protected readonly words = computed(() => this.tiles().map(tile => tile.forms[0].text).join(', '));
  /** Gestes dont les actions diffèrent d'une case à l'autre et n'ont pas été remplacées ici. */
  protected readonly mixed = computed(() => INTERACTIONS.filter(kind => !this.interactions()[kind] && !this.common(kind)));
  protected readonly shown = computed<Interactions>(() => ({
    click: this.actionsOf('click'),
    longPress: this.actionsOf('longPress'),
    doubleClick: this.actionsOf('doubleClick'),
  }));
  /** Mots des cases que les couleurs choisies rendraient difficiles à lire. */
  protected readonly unreadable = computed(() => {
    if (!this.changes('background') && !this.changes('text')) return '';
    return this.tiles().filter(tile => lowContrast({...tile.style, ...this.style()}, this.display()) !== null)
      .map(tile => tile.forms[0].text).join(', ');
  });

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.title().nativeElement.focus();
    });
  }

  protected changes(part: ColorPart): boolean {
    return part in this.style();
  }

  protected partName(part: ColorPart): string {
    return this.i18n.t(`tileEditor.color.${part}`);
  }

  /** Couleur de départ : celle de la première case. */
  protected initialColor(part: ColorPart): string {
    return effectiveColor(this.tiles()[0]?.style ?? defaultTileStyle(), this.display(), part);
  }

  protected toggleColor(part: ColorPart, change: boolean): void {
    const {[part]: _, ...others} = this.style();
    this.style.set(change ? {...others, [part]: toHexColor(this.initialColor(part))} : others);
  }

  protected setColor(part: ColorPart, color: string | null): void {
    this.style.update(style => ({...style, [part]: color}));
  }

  /** Ne retient que les gestes modifiés : les autres gardent les actions de chaque case. */
  protected setInteractions(next: Interactions): void {
    const shown = this.shown();
    const changed = INTERACTIONS.filter(kind => next[kind] !== shown[kind]).map(kind => [kind, next[kind]]);
    this.interactions.update(current => ({...current, ...Object.fromEntries(changed)}));
  }

  protected setHidden(value: string): void {
    this.hidden.set(value ? value === 'hide' : null);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const change: TilesChange = {style: this.style(), interactions: this.interactions(), hidden: this.hidden()};
    const touched = Object.keys(change.style).length > 0 || Object.keys(change.interactions).length > 0 || change.hidden !== null;
    this.saved.emit(touched ? change : null);
  }

  private actionsOf(kind: InteractionKind): Interactions[InteractionKind] {
    return this.interactions()[kind] ?? this.common(kind) ?? [];
  }

  /** Actions du geste si elles sont les mêmes, dans le même ordre, pour toutes les cases. */
  private common(kind: InteractionKind): Interactions[InteractionKind] | null {
    const [first, ...others] = this.tiles().map(tile => tile.interactions[kind]);
    return first && others.every(actions => actions.join() === first.join()) ? first : null;
  }
}
