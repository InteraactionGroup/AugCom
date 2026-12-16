import {ChangeDetectionStrategy, Component, computed, inject, model} from '@angular/core';
import {gridSize, parseWords} from '../../core/generator/word-list';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {PAGE_LIMITS} from '../../core/model/board-validation';
import {PictogramService} from '../../core/pictograms/pictogram.service';

/** Saisie du générateur de grille ; une taille vide est calculée. */
export interface WordListForm {
  text: string;
  columns: string;
  rows: string;
  /** Bibliothèque de pictogrammes préférée, ou '' (ordre du paquet). */
  library: string;
}

export const EMPTY_WORD_LIST: WordListForm = {text: '', columns: '', rows: '', library: ''};

/** Mots et quadrillage demandés ; `size` vaut `null` si les mots n'y tiennent pas. */
export function readWordList(form: WordListForm) {
  const words = parseWords(form.text);
  const size = gridSize(words.length, form.columns ? Number(form.columns) : null, form.rows ? Number(form.rows) : null);
  return {words, size};
}

/** Champs du générateur de grille, dans le formulaire « Nouvelle grille ». */
@Component({
  selector: 'app-word-list-form',
  imports: [TranslatePipe],
  template: `
    <div class="ac-field">
      <label for="word-list">{{ 'wordList.words' | t }}</label>
      <p id="word-list-hint" class="ac-field__hint">{{ 'wordList.hint' | t }}</p>
      <textarea id="word-list" rows="6" autocomplete="off" data-testid="word-list" aria-describedby="word-list-hint"
                [value]="form().text" (input)="set('text', $event)"></textarea>
    </div>
    <p role="status" class="ac-field__hint" data-testid="word-list-summary">
      @if (request().size; as size) {
        {{ 'wordList.summary' | t: {count: request().words.length, columns: size.columns, rows: size.rows} }}
      }
    </p>
    @if (pictograms.state() === 'missing' || pictograms.state() === 'error') {
      <p class="ac-message">{{ 'wordList.noPictograms' | t }}</p>
    }
    <details class="ac-details">
      <summary>{{ 'wordList.more' | t }}</summary>
      <div class="ac-field">
        <label for="word-columns">{{ 'pageEditor.columns' | t }}</label>
        <input id="word-columns" type="number" min="1" [max]="limits.maxColumns" [placeholder]="'wordList.auto' | t"
               [value]="form().columns" (input)="set('columns', $event)">
      </div>
      <div class="ac-field">
        <label for="word-rows">{{ 'pageEditor.rows' | t }}</label>
        <input id="word-rows" type="number" min="1" [max]="limits.maxRows" [placeholder]="'wordList.auto' | t"
               [value]="form().rows" (input)="set('rows', $event)">
      </div>
      @if (libraries().length > 1) {
        <div class="ac-field">
          <label for="word-library">{{ 'wordList.library' | t }}</label>
          <select id="word-library" (change)="set('library', $event)">
            <option value="" [selected]="!form().library">{{ 'wordList.anyLibrary' | t }}</option>
            @for (library of libraries(); track library.id) {
              <option [value]="library.id" [selected]="library.id === form().library">{{ library.name }}</option>
            }
          </select>
        </div>
      }
    </details>
    <div role="alert">
      @if (request().words.length && !request().size) {
        <p class="ac-message ac-message--error" data-testid="word-list-error">
          {{ 'wordList.sizeError' | t: {count: request().words.length, max: limits.maxColumns} }}
        </p>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .ac-details { margin-block-end: var(--ac-space-3); }
    input[type='number'] { width: 10rem; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WordListFormComponent {
  protected readonly pictograms = inject(PictogramService);
  readonly form = model.required<WordListForm>();

  protected readonly limits = PAGE_LIMITS;
  protected readonly request = computed(() => readWordList(this.form()));
  protected readonly libraries = computed(() => this.pictograms.catalog()?.libraries ?? []);

  constructor() {
    void this.pictograms.load();
  }

  protected set(field: keyof WordListForm, event: Event): void {
    const {value} = event.target as HTMLInputElement;
    this.form.update(form => ({...form, [field]: value}));
  }
}
