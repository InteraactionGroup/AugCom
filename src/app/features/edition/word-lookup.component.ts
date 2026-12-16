import {ChangeDetectionStrategy, Component, inject, input, linkedSignal, output} from '@angular/core';
import {DictionaryEntry} from '../../core/grammar/dictionary';
import {DictionaryService} from '../../core/grammar/dictionary.service';
import {I18nService, TranslationKey} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';

type Lookup = {state: 'idle' | 'searching' | 'failed'} | {state: 'done'; entries: DictionaryEntry[]; applied: DictionaryEntry | null};

/** Recherche des formes d'un mot dans DBnary ; l'utilisateur choisit le sens qui convient. */
@Component({
  selector: 'app-word-lookup',
  imports: [TranslatePipe],
  template: `
    <button type="button" class="ac-button ac-button--center" data-testid="lookup" aria-describedby="lookup-hint"
            [attr.aria-disabled]="!word().trim() || lookup().state === 'searching'" (click)="search()">{{ 'lookup.search' | t }}</button>
    <p id="lookup-hint" class="ac-field__hint">{{ 'lookup.hint' | t }}</p>
    <div role="status" data-testid="lookup-status">
      @if (lookup(); as result) {
        @switch (result.state) {
          @case ('searching') {
            <p>{{ 'lookup.searching' | t }}</p>
          }
          @case ('failed') {
            <p class="ac-message ac-message--error">{{ 'lookup.failed' | t }}</p>
          }
          @case ('done') {
            @if (hasVerb(result.entries)) {
              <p>{{ 'lookup.verb' | t }}</p>
            }
            <p>{{ (result.applied ? 'lookup.applied' : result.entries.length ? 'lookup.choose' : 'lookup.none') | t }}</p>
          }
        }
      }
    </div>
    @if (lookup(); as result) {
      @if (result.state === 'done' && result.entries.length) {
        <ul data-testid="lookup-results">
          @for (entry of result.entries; track entry) {
            <li>
              <button type="button" class="ac-button" [attr.aria-pressed]="result.applied === entry" (click)="choose(entry)">
                {{ describe(entry) }}
              </button>
            </li>
          }
        </ul>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: var(--ac-space-3);
    }

    p { margin-block: var(--ac-space-1); }

    ul {
      display: flex;
      flex-wrap: wrap;
      gap: var(--ac-space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li .ac-button { text-align: start; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WordLookupComponent {
  private readonly dictionary = inject(DictionaryService);
  private readonly i18n = inject(I18nService);

  readonly word = input.required<string>();
  readonly chosen = output<DictionaryEntry>();

  /** Remis à zéro quand le mot change : des formes d'un autre mot ne doivent pas être proposées. */
  protected readonly lookup = linkedSignal<string, Lookup>({source: this.word, computation: () => ({state: 'idle'})});

  protected async search(): Promise<void> {
    const word = this.word();
    if (!word.trim() || this.lookup().state === 'searching') return;
    const searching: Lookup = {state: 'searching'};
    this.lookup.set(searching);
    let result: Lookup;
    try {
      result = {state: 'done', entries: await this.dictionary.lookup(word, this.i18n.language()), applied: null};
    } catch {
      result = {state: 'failed'};
    }
    if (this.lookup() === searching) this.lookup.set(result);
  }

  protected choose(entry: DictionaryEntry): void {
    this.lookup.update(result => (result.state === 'done' ? {...result, applied: entry} : result));
    this.chosen.emit(entry);
  }

  protected hasVerb(entries: readonly DictionaryEntry[]): boolean {
    return entries.some(entry => entry.partOfSpeech === 'verb');
  }

  /** « Nom (féminin) : pomme, pommes ». */
  protected describe({partOfSpeech, forms}: DictionaryEntry): string {
    const gender = partOfSpeech === 'noun' ? forms[0].grammar.gender : undefined;
    const part = this.i18n.t(`grammar.partOfSpeech.${partOfSpeech}` as TranslationKey);
    return this.i18n.t('lookup.entry', {
      part: gender ? `${part} (${this.i18n.t(`grammar.gender.${gender}` as TranslationKey).toLowerCase()})` : part,
      forms: [...new Set(forms.map(form => form.text))].join(', '),
    });
  }
}
