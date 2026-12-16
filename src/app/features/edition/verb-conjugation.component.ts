import {ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output} from '@angular/core';
import {conjugate, Conjugation} from '../../core/grammar/conjugation';
import {conjugationEntry, DictionaryEntry} from '../../core/grammar/dictionary';
import {I18nService, TranslationKey} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';

type Preview = {state: 'idle' | 'unknown'} | {state: 'shown' | 'applied'; conjugation: Conjugation};

/**
 * Conjugaison d'un verbe français, sans réseau : les formes sont montrées avant d'être
 * ajoutées à la case. Proposée seulement pour un mot qui a la fin d'un infinitif.
 */
@Component({
  selector: 'app-verb-conjugation',
  imports: [TranslatePipe],
  template: `
    @if (offered()) {
      <button type="button" class="ac-button ac-button--center" data-testid="conjugate" (click)="show()">{{ 'conjugation.show' | t }}</button>
    }
    <div role="status" data-testid="conjugation-status">
      @if (preview(); as result) {
        @switch (result.state) {
          @case ('unknown') {
            <p class="ac-message">{{ 'conjugation.unknown' | t }}</p>
          }
          @case ('applied') {
            <p>{{ 'lookup.applied' | t }}</p>
          }
        }
      }
    </div>
    @if (lines(); as list) {
      <dl data-testid="conjugation">
        @for (line of list; track line.tense) {
          <dt>{{ line.tense | t }}</dt>
          <dd>{{ line.forms }}</dd>
        }
      </dl>
      <button type="button" class="ac-button ac-button--center" data-testid="conjugation-add" (click)="add()">{{ 'conjugation.add' | t }}</button>
    }
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: var(--ac-space-3);
    }

    p, dl { margin-block: var(--ac-space-2); }

    dt { font-weight: 600; }

    dd { margin: 0 0 var(--ac-space-1); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerbConjugationComponent {
  private readonly i18n = inject(I18nService);

  readonly word = input.required<string>();
  readonly chosen = output<DictionaryEntry>();

  protected readonly offered = computed(() => this.i18n.language() === 'fr' && /^\S+(er|[iï]r|re)(\s|$)/i.test(this.word().trim()));
  /** Remis à zéro quand le mot change. */
  protected readonly preview = linkedSignal<string, Preview>({source: this.word, computation: () => ({state: 'idle'})});
  protected readonly lines = computed(() => {
    const preview = this.preview();
    if (!('conjugation' in preview)) return null;
    return (['present', 'imperfect', 'future'] as const).map(tense => ({
      tense: `grammar.tense.${tense}` satisfies TranslationKey as TranslationKey,
      forms: preview.conjugation[tense].filter(form => form !== null).join(', '),
    }));
  });

  protected show(): void {
    const conjugation = conjugate(this.word());
    this.preview.set(conjugation ? {state: 'shown', conjugation} : {state: 'unknown'});
  }

  protected add(): void {
    const preview = this.preview();
    if (!('conjugation' in preview)) return;
    this.preview.set({...preview, state: 'applied'});
    this.chosen.emit(conjugationEntry(this.word(), preview.conjugation));
  }
}
