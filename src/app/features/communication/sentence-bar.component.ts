import {ChangeDetectionStrategy, Component, effect, ElementRef, inject, viewChild} from '@angular/core';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {ImageUrlService} from '../../core/media/image-url.service';
import {SpeechService} from '../../core/speech/speech.service';
import {IconComponent} from '../../shared/icon.component';
import {CommunicationState} from './communication.state';

/**
 * Barre de phrase : mots choisis (toucher un mot le prononce), lecture de la phrase,
 * effacement du dernier mot, effacement de la phrase. Le dernier mot reste visible.
 */
@Component({
  selector: 'app-sentence-bar',
  imports: [TranslatePipe, IconComponent],
  template: `
    <section class="sentence" [attr.aria-label]="'comm.sentence.label' | t">
      <ol class="sentence__words" #words aria-describedby="sentence-hint">
        @for (item of state.shownSentence(); track item.key) {
          <li>
            <button type="button" class="sentence__word" (click)="state.speakItem(item)">
              @if (images.url(item.image); as url) {
                <img [src]="url" alt="" draggable="false" (error)="images.markFailed(url)">
              }
              <span>{{ item.text }}</span>
            </button>
          </li>
        } @empty {
          <li class="sentence__empty">{{ 'comm.sentence.empty' | t }}</li>
        }
      </ol>
      <p id="sentence-hint" class="ac-sr-only">{{ 'comm.sentence.hint' | t }}</p>

      <div class="sentence__actions">
        <button type="button" class="ac-button ac-button--primary ac-button--large" data-testid="speak-sentence"
                [attr.aria-disabled]="state.sentence().length === 0" (click)="state.speakSentence()">
          <app-icon name="speak"/>
          <span>{{ 'comm.sentence.speak' | t }}</span>
        </button>
        <button type="button" class="ac-button ac-button--large ac-button--stacked" data-testid="backspace"
                [attr.aria-label]="'comm.sentence.backspace' | t" [title]="'comm.sentence.backspace' | t"
                [attr.aria-disabled]="state.sentence().length === 0" (click)="state.removeLast()">
          <app-icon name="backspace"/>
          <span class="sentence__label">{{ 'comm.sentence.backspaceShort' | t }}</span>
        </button>
        <button type="button" class="ac-button ac-button--large ac-button--stacked" data-testid="clear"
                [attr.aria-disabled]="state.sentence().length === 0" (click)="state.clear()">
          <app-icon name="clear"/>
          <span class="sentence__label">{{ 'comm.sentence.clear' | t }}</span>
        </button>
      </div>
    </section>
    @if (!speech.supported) {
      <p class="sentence__notice" role="note">{{ 'comm.speechUnsupported' | t }}</p>
    } @else if (state.muted()) {
      <p class="sentence__notice" role="status">{{ 'comm.muted' | t }}</p>
    }
  `,
  styleUrl: './sentence-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SentenceBarComponent {
  protected readonly state = inject(CommunicationState);
  protected readonly speech = inject(SpeechService);
  protected readonly images = inject(ImageUrlService);
  private readonly words = viewChild.required<ElementRef<HTMLElement>>('words');

  constructor() {
    // Le dernier mot ajouté reste visible quand la phrase dépasse la largeur.
    effect(() => {
      this.state.sentence();
      const list = this.words().nativeElement;
      queueMicrotask(() => list.scrollTo?.({left: list.scrollWidth}));
    });
  }
}
