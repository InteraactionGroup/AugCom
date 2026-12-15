import {ChangeDetectionStrategy, Component, computed, inject, input, output, signal} from '@angular/core';
import {I18nService} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {ImageUrlService} from '../../core/media/image-url.service';
import {ImageRef} from '../../core/model/board.model';
import {PictogramMatch} from '../../core/pictograms/pictogram-search';
import {PictogramService} from '../../core/pictograms/pictogram.service';

const MAX_RESULTS = 24;

/**
 * Recherche et choix d'un pictogramme du paquet installé. Tant que rien n'est saisi dans le
 * champ, la recherche porte sur le mot de la case.
 *
 * Pas de `<form>` ici : le composant est placé dans celui de la case (Entrée est donc
 * interceptée pour chercher sans enregistrer la case).
 */
@Component({
  selector: 'app-pictogram-picker',
  imports: [TranslatePipe],
  template: `
    @if (pictograms.state() === 'missing' || pictograms.state() === 'error') {
      <p class="ac-field__hint">
        {{ (pictograms.state() === 'missing' ? 'tileEditor.image.missing' : 'about.pictograms.error') | t }}
      </p>
    } @else {
      <div class="search" role="search">
        <div class="ac-field">
          <label for="picker-query">{{ 'tileEditor.image.search' | t }}</label>
          <input id="picker-query" type="search" autocomplete="off" [value]="query()"
                 (input)="typed.set($any($event.target).value)" (keydown.enter)="$event.preventDefault(); search()">
        </div>
        <button type="button" class="ac-button" data-testid="picker-search" (click)="search()">{{ 'about.search.submit' | t }}</button>
      </div>
      <p role="status" class="ac-field__hint">
        @if (searching()) {
          {{ 'about.search.searching' | t }}
        } @else if (failed()) {
          {{ 'about.search.error' | t }}
        } @else if (results(); as list) {
          {{ 'about.search.count' | t: {count: list.length} }}
        }
      </p>
      @if (results(); as list) {
        <ul class="results" data-testid="picker-results">
          @for (match of list; track match.library + '/' + match.path) {
            <li>
              <button type="button" class="ac-button result" (click)="pick(match)"
                      [attr.aria-label]="'tileEditor.image.choose' | t: {word: match.keyword, library: libraryName(match.library)}">
                @if (images.url(imageRef(match)); as url) {
                  <img [src]="url" alt="" loading="lazy" (error)="images.markFailed(url)">
                }
                <span>{{ match.keyword }}</span>
              </button>
            </li>
          }
        </ul>
      }
    }
  `,
  styles: `
    :host { display: block; }

    .search {
      display: flex;
      flex-wrap: wrap;
      gap: var(--ac-space-2);
      align-items: flex-end;

      .ac-field {
        flex: 1 1 12rem;
        margin: 0;
      }
    }

    .results {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
      gap: var(--ac-space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .result {
      flex-direction: column;
      width: 100%;
      height: 100%;
      padding: var(--ac-space-1);
      overflow-wrap: anywhere;

      img {
        width: 4.5rem;
        height: 4.5rem;
        border-radius: var(--ac-radius-sm);
        background: var(--ac-color-picto-bg);
        object-fit: contain;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PictogramPickerComponent {
  protected readonly pictograms = inject(PictogramService);
  protected readonly images = inject(ImageUrlService);
  private readonly i18n = inject(I18nService);

  /** Mot de la case, cherché par défaut. */
  readonly word = input('');
  readonly picked = output<ImageRef>();

  protected readonly typed = signal<string | null>(null);
  protected readonly query = computed(() => this.typed() ?? this.word());
  protected readonly results = signal<PictogramMatch[] | null>(null);
  protected readonly searching = signal(false);
  protected readonly failed = signal(false);
  private lastSearch = 0;

  constructor() {
    void this.pictograms.load();
  }

  protected libraryName(id: string): string {
    return this.pictograms.catalog()?.libraries.find(library => library.id === id)?.name ?? id;
  }

  protected imageRef(match: PictogramMatch): ImageRef {
    return {kind: 'library', library: match.library, path: match.path};
  }

  protected pick(match: PictogramMatch): void {
    this.picked.emit(this.imageRef(match));
  }

  protected async search(): Promise<void> {
    const id = ++this.lastSearch;
    if (!this.query().trim()) {
      this.results.set(null);
      this.searching.set(false);
      return;
    }
    this.searching.set(true);
    this.failed.set(false);
    try {
      const matches = await this.pictograms.search(this.query(), this.i18n.language(), undefined, MAX_RESULTS);
      if (id === this.lastSearch) this.results.set(matches);
    } catch {
      if (id === this.lastSearch) {
        this.results.set(null);
        this.failed.set(true);
      }
    } finally {
      if (id === this.lastSearch) this.searching.set(false);
    }
  }
}
