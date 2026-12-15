import {NgTemplateOutlet} from '@angular/common';
import {afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, Injector, signal} from '@angular/core';
import {I18nService, TranslationKey} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {DEFAULT_PALETTES, Palette} from '../../core/model/settings.model';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {toHexColor} from '../../shared/color';
import {colorLabel, paletteColors, paletteName} from '../../shared/palette';

interface Draft {
  /** Palette modifiée, ou `null` pour une nouvelle. */
  index: number | null;
  name: string;
  colors: string[];
}

/**
 * Palettes de couleurs du profil : créer, modifier, supprimer (après confirmation), remettre
 * les palettes d'origine supprimées. Les couleurs déjà données aux cases ne changent pas.
 */
@Component({
  selector: 'app-palettes',
  imports: [NgTemplateOutlet, TranslatePipe],
  template: `
    <p role="status" data-testid="palette-status">
      @if (status(); as current) { {{ current.key | t: {name: current.name} }} }
    </p>
    <ul>
      @for (palette of palettes(); track $index; let index = $index) {
        <li data-testid="palette">
          <h3>{{ name(palette) }}</h3>
          @if (draft()?.index === index) {
            <ng-container [ngTemplateOutlet]="form"/>
          } @else {
            <div class="chips" aria-hidden="true">
              @for (color of colorsOf(palette); track $index) { <span [style.background-color]="color"></span> }
            </div>
            @if (deleting() === index) {
              <div class="ac-message ac-message--error">
                <p>{{ 'palettes.deleteWarning' | t: {name: name(palette)} }}</p>
                <div class="ac-actions">
                  <button type="button" class="ac-button ac-button--danger" data-testid="palette-delete-confirm" (click)="remove(index)">
                    {{ 'edit.delete' | t }}
                  </button>
                  <button type="button" class="ac-button" data-focus="cancel" (click)="cancelDelete()">{{ 'tileEditor.cancel' | t }}</button>
                </div>
              </div>
            } @else {
              <div class="ac-actions">
                <button type="button" class="ac-button" data-testid="palette-edit" [attr.data-focus]="'edit-' + index"
                        [attr.aria-label]="label('edit.modify', palette)" (click)="edit(index)">{{ 'edit.modify' | t }}</button>
                <button type="button" class="ac-button" data-testid="palette-delete" [attr.data-focus]="'delete-' + index"
                        [attr.aria-label]="label('edit.delete', palette)" (click)="askDelete(index)">{{ 'edit.delete' | t }}</button>
              </div>
            }
          }
        </li>
      }
    </ul>

    @if (creating()) {
      <h3>{{ 'palettes.new' | t }}</h3>
      <ng-container [ngTemplateOutlet]="form"/>
    } @else {
      <div class="ac-actions">
        <button type="button" class="ac-button" data-testid="palette-new" data-focus="new" (click)="edit(null)">{{ 'palettes.new' | t }}</button>
        @if (missing().length) {
          <button type="button" class="ac-button" data-testid="palette-restore" (click)="restore()">{{ 'palettes.restore' | t }}</button>
        }
      </div>
    }

    <ng-template #form>
      @if (draft(); as current) {
        <form novalidate (submit)="save($event)">
          <div class="ac-field">
            <label for="palette-name">{{ 'palettes.name' | t }}</label>
            <input id="palette-name" type="text" autocomplete="off" data-focus="name" [value]="current.name"
                   (input)="update({name: $any($event.target).value})">
          </div>
          <ol class="colors">
            @for (color of current.colors; track $index; let index = $index) {
              <li>
                <input type="color" [value]="hex(color)" [attr.data-focus]="'color-' + index"
                       [attr.aria-label]="'palettes.color' | t: {number: index + 1}" (input)="setColor(index, $any($event.target).value)">
                <button type="button" class="ac-button" [attr.aria-label]="'palettes.removeColor' | t: {number: index + 1, color: colorName(color)}"
                        (click)="removeColor(index)">{{ 'palettes.remove' | t }}</button>
              </li>
            }
          </ol>
          <div class="ac-actions">
            <button type="button" class="ac-button" data-testid="palette-add-color" data-focus="add" (click)="addColor()">
              {{ 'palettes.addColor' | t }}
            </button>
            <button type="submit" class="ac-button ac-button--primary" data-testid="palette-save" [attr.aria-disabled]="!valid()">
              {{ 'tileEditor.save' | t }}
            </button>
            <button type="button" class="ac-button" data-testid="palette-cancel" (click)="close()">{{ 'tileEditor.cancel' | t }}</button>
          </div>
          @if (!valid()) {
            <p class="ac-field__hint">{{ 'palettes.required' | t }}</p>
          }
        </form>
      }
    </ng-template>
  `,
  styles: `
    ul, ol { margin: 0; padding: 0; list-style: none; }
    ul > li { padding-block: var(--ac-space-3); border-block-end: var(--ac-border-width) solid var(--ac-color-border); }
    h3 { margin-block: 0 var(--ac-space-2); overflow-wrap: anywhere; }
    .ac-actions { margin-block-start: var(--ac-space-2); }
    .chips { display: flex; flex-wrap: wrap; gap: 4px; }
    .chips span {
      width: 1.5rem;
      height: 1.5rem;
      border: var(--ac-border-width) solid var(--ac-color-border-strong);
      border-radius: var(--ac-radius-sm);
      forced-color-adjust: none;
    }
    .colors { display: flex; flex-wrap: wrap; gap: var(--ac-space-2) var(--ac-space-3); }
    .colors li { display: flex; gap: var(--ac-space-1); }
    .colors input {
      width: 4rem;
      height: var(--ac-target-min);
      padding: 2px;
      border: var(--ac-border-width) solid var(--ac-color-border-strong);
      border-radius: var(--ac-radius);
      background: var(--ac-color-surface);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PalettesComponent {
  private readonly workspace = inject(WorkspaceService);
  private readonly i18n = inject(I18nService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly hex = toHexColor;
  protected readonly colorsOf = paletteColors;
  protected readonly palettes = computed(() => this.workspace.settings().palettes);
  protected readonly draft = signal<Draft | null>(null);
  /** Calculé ici : dans un gabarit, `draft()?.index` vaut `null` (et non `undefined`) sans brouillon. */
  protected readonly creating = computed(() => this.draft()?.index === null);
  protected readonly deleting = signal<number | null>(null);
  protected readonly status = signal<{key: TranslationKey; name: string} | null>(null);
  protected readonly valid = computed(() => !!this.draft()?.name.trim() && this.draft()!.colors.length > 0);
  protected readonly missing = computed(() => DEFAULT_PALETTES.filter(({name}) => !this.palettes().some(item => item.name === name)));

  protected name(palette: Palette): string {
    return paletteName(this.i18n, palette.name);
  }

  protected colorName(color: string): string {
    return colorLabel(this.i18n, color);
  }

  protected label(action: TranslationKey, palette: Palette): string {
    return this.i18n.t('boards.actionLabel', {action: this.i18n.t(action), name: this.name(palette)});
  }

  protected edit(index: number | null): void {
    const palette = index === null ? null : this.palettes()[index];
    this.deleting.set(null);
    this.status.set(null);
    this.draft.set({index, name: palette ? this.name(palette) : '', colors: palette ? paletteColors(palette) : ['#ffffff']});
    this.focus('name');
  }

  protected close(): void {
    const index = this.draft()?.index ?? null;
    this.draft.set(null);
    this.focus(index === null ? 'new' : `edit-${index}`);
  }

  protected update(changes: Partial<Draft>): void {
    this.draft.update(draft => draft && {...draft, ...changes});
  }

  protected setColor(index: number, color: string): void {
    this.update({colors: this.draft()!.colors.map((item, i) => (i === index ? color : item))});
  }

  protected addColor(): void {
    const colors = this.draft()!.colors;
    this.update({colors: [...colors, '#ffffff']});
    this.focus(`color-${colors.length}`);
  }

  protected removeColor(index: number): void {
    const colors = this.draft()!.colors.filter((_, i) => i !== index);
    this.update({colors});
    this.focus(colors.length ? `color-${Math.min(index, colors.length - 1)}` : 'add');
  }

  protected save(event: Event): void {
    event.preventDefault();
    const draft = this.draft();
    if (!draft || !this.valid()) return;
    const {index, colors} = draft;
    const shown = draft.name.trim();
    const previous = index === null ? null : this.palettes()[index];
    // Nom affiché inchangé : une palette d'origine garde son nom enregistré, donc sa traduction.
    const name = previous && this.name(previous) === shown ? previous.name : shown;
    this.workspace.updateSettings(settings => {
      settings.palettes.splice(index ?? settings.palettes.length, index === null ? 0 : 1, {name, colors});
    });
    this.close();
    this.status.set({key: 'palettes.saved', name: shown});
  }

  protected askDelete(index: number): void {
    this.draft.set(null);
    this.status.set(null);
    this.deleting.set(index);
    this.focus('cancel');
  }

  protected cancelDelete(): void {
    const index = this.deleting();
    this.deleting.set(null);
    this.focus(`delete-${index}`);
  }

  protected remove(index: number): void {
    const name = this.name(this.palettes()[index]);
    this.workspace.updateSettings(settings => {
      settings.palettes.splice(index, 1);
    });
    this.deleting.set(null);
    this.status.set({key: 'palettes.deleted', name});
    this.focus('new');
  }

  protected restore(): void {
    const missing = this.missing().map(({name, colors}) => ({name, colors: [...colors]}));
    this.workspace.updateSettings(settings => {
      settings.palettes.push(...missing);
    });
    this.status.set({key: 'palettes.restored', name: ''});
    this.focus('new');
  }

  private focus(name: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`[data-focus="${name}"]`)?.focus(), {injector: this.injector});
  }
}
