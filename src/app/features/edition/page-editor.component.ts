import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {minimumSize} from '../../core/model/board-editing';
import {PAGE_LIMITS} from '../../core/model/board-validation';
import {Page} from '../../core/model/board.model';
import {IconComponent} from '../../shared/icon.component';
import {ColorFieldComponent} from './color-field.component';

export interface PageChange {
  page: Page;
  /** En faire la page d'accueil de la grille. */
  home: boolean;
}

/**
 * Fenêtre modale de réglage d'une page (nouvelle ou existante) : nom, quadrillage, espace,
 * fond, page d'accueil, suppression. Elle travaille sur une copie, appliquée par
 * « Enregistrer ». Le quadrillage ne peut pas devenir plus petit que les cases de la page.
 */
@Component({
  selector: 'app-page-editor',
  imports: [TranslatePipe, ColorFieldComponent, IconComponent],
  template: `
    <dialog #dialog class="editor" aria-labelledby="page-editor-title" (close)="cancelled.emit()">
      <form novalidate (submit)="submit($event)">
        <h2 id="page-editor-title">
          {{ isNew() ? ('pageEditor.add' | t) : ('pageEditor.modify' | t: {page: page().name}) }}
        </h2>

        <div class="ac-field">
          <label for="page-name">{{ 'pageEditor.name' | t }}</label>
          <input #nameInput id="page-name" type="text" autocomplete="off" required [value]="draft().name"
                 [attr.aria-invalid]="nameMissing()" [attr.aria-describedby]="nameMissing() ? 'page-name-error' : null"
                 (input)="update({name: valueOf($event)})">
          @if (nameMissing()) {
            <p id="page-name-error" class="ac-message ac-message--error" role="alert">{{ 'pageEditor.nameRequired' | t }}</p>
          }
        </div>

        <fieldset class="group">
          <legend>{{ 'pageEditor.size' | t }}</legend>
          <div class="row">
            <div class="ac-field">
              <label for="page-columns">{{ 'pageEditor.columns' | t }}</label>
              <div class="stepper">
                <button type="button" class="ac-button ac-button--icon" [attr.aria-label]="'pageEditor.columnsLess' | t"
                        [attr.aria-disabled]="draft().columns <= minimum().columns" (click)="step('columns', -1)"><app-icon name="minus"/></button>
                <input id="page-columns" type="number" [min]="minimum().columns" [max]="limits.maxColumns" [value]="draft().columns"
                       (input)="update({columns: numberOf($event)})">
                <button type="button" class="ac-button ac-button--icon" [attr.aria-label]="'pageEditor.columnsMore' | t"
                        [attr.aria-disabled]="draft().columns >= limits.maxColumns" (click)="step('columns', 1)"><app-icon name="add"/></button>
              </div>
            </div>
            <div class="ac-field">
              <label for="page-rows">{{ 'pageEditor.rows' | t }}</label>
              <div class="stepper">
                <button type="button" class="ac-button ac-button--icon" [attr.aria-label]="'pageEditor.rowsLess' | t"
                        [attr.aria-disabled]="draft().rows <= minimum().rows" (click)="step('rows', -1)"><app-icon name="minus"/></button>
                <input id="page-rows" type="number" [min]="minimum().rows" [max]="limits.maxRows" [value]="draft().rows"
                       (input)="update({rows: numberOf($event)})">
                <button type="button" class="ac-button ac-button--icon" [attr.aria-label]="'pageEditor.rowsMore' | t"
                        [attr.aria-disabled]="draft().rows >= limits.maxRows" (click)="step('rows', 1)"><app-icon name="add"/></button>
              </div>
            </div>
            <div class="ac-field">
              <label for="page-gap">{{ 'pageEditor.gap' | t }}</label>
              <input id="page-gap" type="number" min="0" [max]="limits.maxGap" [value]="draft().gap"
                     (input)="update({gap: numberOf($event)})">
            </div>
          </div>
          @if (!sizeValid()) {
            <p class="ac-message ac-message--error" role="alert" data-testid="page-size-error">
              {{ 'pageEditor.sizeError' | t: {minColumns: minimum().columns, minRows: minimum().rows, max: limits.maxColumns} }}
            </p>
          }
          @if (!gapValid()) {
            <p class="ac-message ac-message--error" role="alert">{{ 'pageEditor.gapError' | t: {max: limits.maxGap} }}</p>
          }
        </fieldset>

        <app-color-field data-testid="color-page" [value]="draft().background" [initial]="themeBackground()"
                         [label]="'pageEditor.background' | t" [valueLabel]="'pageEditor.backgroundValue' | t"
                         (changed)="update({background: $event})"/>

        @if (isHome()) {
          <p class="ac-field__hint">{{ 'pageEditor.isHome' | t }}</p>
        } @else {
          <label class="check">
            <input type="checkbox" data-testid="page-home" [checked]="home()" (change)="home.set($any($event.target).checked)">
            {{ 'pageEditor.home' | t }}
          </label>
          @if (!isNew()) {
            <p class="ac-field__hint" data-testid="page-folders">
              {{ folders() ? ('pageEditor.folders' | t: {count: folders()}) : ('pageEditor.noFolder' | t) }}
            </p>
            <button type="button" class="ac-button delete" data-testid="page-delete" (click)="deleted.emit()">
              {{ 'pageEditor.delete' | t }}
            </button>
          }
        }

        <div class="ac-actions editor__actions">
          <button type="submit" class="ac-button ac-button--primary" data-testid="page-save">{{ 'tileEditor.save' | t }}</button>
          <button type="button" class="ac-button" data-testid="page-cancel" (click)="cancelled.emit()">{{ 'tileEditor.cancel' | t }}</button>
        </div>
      </form>
    </dialog>
  `,
  styleUrl: './edit-dialog.scss',
  styles: `
    .stepper { display: flex; gap: var(--ac-space-1); }
    .stepper input { width: 4.5rem; text-align: center; }
    .delete { border-color: var(--ac-color-danger); color: var(--ac-color-danger); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageEditorComponent {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly nameInput = viewChild.required<ElementRef<HTMLInputElement>>('nameInput');

  readonly page = input.required<Page>();
  readonly isNew = input(false);
  readonly isHome = input(false);
  /** Nombre de cases des autres pages qui ouvrent celle-ci. */
  readonly folders = input(0);
  readonly saved = output<PageChange>();
  readonly deleted = output<void>();
  readonly cancelled = output<void>();

  protected readonly limits = PAGE_LIMITS;
  protected readonly draft = linkedSignal(() => structuredClone(this.page()));
  protected readonly home = signal(false);
  private readonly submitted = signal(false);
  protected readonly nameMissing = computed(() => this.submitted() && !this.draft().name.trim());
  protected readonly minimum = computed(() => minimumSize(this.page()));
  protected readonly sizeValid = computed(() => {
    const {columns, rows} = this.draft();
    return between(columns, this.minimum().columns, PAGE_LIMITS.maxColumns) && between(rows, this.minimum().rows, PAGE_LIMITS.maxRows);
  });
  protected readonly gapValid = computed(() => between(this.draft().gap, 0, PAGE_LIMITS.maxGap));

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.nameInput().nativeElement.focus();
    });
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  /** Nombre saisi ; champ vide ou illisible : `NaN`, refusé à l'enregistrement. */
  protected numberOf(event: Event): number {
    return (event.target as HTMLInputElement).valueAsNumber;
  }

  protected update(changes: Partial<Page>): void {
    this.draft.update(page => ({...page, ...changes}));
  }

  protected step(side: 'columns' | 'rows', delta: 1 | -1): void {
    const max = side === 'columns' ? PAGE_LIMITS.maxColumns : PAGE_LIMITS.maxRows;
    const value = this.draft()[side] || 0;
    this.update({[side]: Math.min(max, Math.max(this.minimum()[side], value + delta))});
  }

  protected themeBackground(): string {
    return getComputedStyle(document.documentElement).getPropertyValue('--ac-color-board-bg');
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.submitted.set(true);
    if (!this.draft().name.trim()) {
      this.nameInput().nativeElement.focus();
      return;
    }
    if (!this.sizeValid() || !this.gapValid()) return;
    this.saved.emit({page: {...this.draft(), name: this.draft().name.trim()}, home: this.home()});
  }
}

function between(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}
