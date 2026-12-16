import {ChangeDetectionStrategy, Component, computed, inject, input, output} from '@angular/core';
import {I18nService} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {toHexColor} from '../../shared/color';
import {colorLabel, PaletteChoice, paletteColors, paletteName} from '../../shared/palette';

let nextId = 0;

/**
 * Choix d'une couleur facultative : case à cocher (sinon, couleur par défaut), couleurs
 * d'une palette du profil, ou couleur libre. Les couleurs de la palette sont des boutons
 * radio : un seul arrêt de tabulation, flèches pour passer de l'une à l'autre.
 */
@Component({
  selector: 'app-color-field',
  imports: [TranslatePipe],
  template: `
    <div class="color">
      <label class="check">
        <input type="checkbox" [checked]="value() !== null" (change)="toggle($any($event.target).checked)">
        {{ label() }}
      </label>
      @if (value(); as color) {
        <input type="color" [value]="current()" [attr.aria-label]="valueLabel()" (input)="changed.emit($any($event.target).value)">
      }
    </div>
    @if (value() && palettes().length) {
      <div class="palette">
        <div class="ac-field">
          <label [for]="id">{{ 'palette.label' | t }}</label>
          <select [id]="id" (change)="choice.index.set(+$any($event.target).value)">
            @for (palette of palettes(); track $index) {
              <option [value]="$index" [selected]="$index === index()">{{ name(palette.name) }}</option>
            }
          </select>
        </div>
        <div class="swatches" role="radiogroup" [attr.aria-label]="valueLabel()">
          @for (color of colors(); track $index) {
            <span class="swatch" [style.background-color]="color">
              <input type="radio" [name]="id" [value]="color" [checked]="hex(color) === current()" [title]="colorName(color)"
                     [attr.aria-label]="colorName(color)" (change)="changed.emit(hex(color))">
            </span>
          }
        </div>
      </div>
    }
  `,
  styleUrl: './edit-dialog.scss',
  styles: `
    :host { display: block; }
    .palette { margin-block: var(--ac-space-2) var(--ac-space-3); }
    .swatches { display: flex; flex-wrap: wrap; gap: 12px; padding: 6px; }
    .swatch {
      position: relative;
      width: var(--ac-target-min);
      height: var(--ac-target-min);
      border: var(--ac-border-width) solid var(--ac-color-border-strong);
      border-radius: var(--ac-radius);
      forced-color-adjust: none;
    }
    .swatch input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
    .swatch:has(:checked) { box-shadow: 0 0 0 2px var(--ac-color-surface-raised), 0 0 0 5px var(--ac-color-text); }
    .swatch:has(:focus-visible) { outline: 3px solid var(--ac-color-focus); outline-offset: 5px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ColorFieldComponent {
  private readonly i18n = inject(I18nService);
  private readonly workspace = inject(WorkspaceService);
  protected readonly choice = inject(PaletteChoice);

  readonly value = input.required<string | null>();
  /** Texte de la case à cocher. */
  readonly label = input.required<string>();
  /** Nom accessible du choix de la couleur. */
  readonly valueLabel = input.required<string>();
  /** Couleur de départ quand on coche : celle qui s'affiche déjà. */
  readonly initial = input.required<string>();
  readonly changed = output<string | null>();

  protected readonly id = `color-field-${nextId++}`;
  protected readonly hex = toHexColor;
  protected readonly palettes = computed(() => this.workspace.settings().palettes);
  /** La palette choisie a pu être supprimée depuis : on montre alors la première. */
  protected readonly index = computed(() => (this.palettes()[this.choice.index()] ? this.choice.index() : 0));
  protected readonly colors = computed(() => paletteColors(this.palettes()[this.index()]));
  protected readonly current = computed(() => toHexColor(this.value() ?? this.initial()));

  protected toggle(custom: boolean): void {
    this.changed.emit(custom ? toHexColor(this.initial()) : null);
  }

  protected name(name: string): string {
    return paletteName(this.i18n, name);
  }

  protected colorName(color: string): string {
    return colorLabel(this.i18n, color);
  }
}
