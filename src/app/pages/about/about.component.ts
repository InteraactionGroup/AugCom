import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {APP_VERSION} from '../../core/app-version';
import {I18nService, TranslationKey} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {PictogramMatch} from '../../core/pictograms/pictogram-search';
import {PictogramService} from '../../core/pictograms/pictogram.service';
import {OfflineService} from '../../core/pwa/offline.service';

/**
 * Page « À propos » (`#/a-propos`) : version et licence d'AugCom, fonctionnement hors ligne,
 * paquet de pictogrammes (bibliothèques, licences et mentions obligatoires) et recherche.
 */
@Component({
  selector: 'app-about',
  imports: [TranslatePipe],
  templateUrl: './about.component.html',
  styleUrl: './about.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutComponent {
  protected readonly version = APP_VERSION;
  protected readonly offline = inject(OfflineService);
  protected readonly pictograms = inject(PictogramService);
  private readonly i18n = inject(I18nService);

  protected readonly offlineKey = computed<TranslationKey>(() => `about.offline.${this.offline.state()}`);
  protected readonly query = signal('');
  protected readonly results = signal<PictogramMatch[] | null>(null);
  protected readonly searching = signal(false);
  protected readonly searchError = signal<unknown>(null);
  private lastSearch = 0;

  constructor() {
    void this.pictograms.load();
  }

  protected libraryName(id: string): string {
    return this.pictograms.catalog()?.libraries.find(library => library.id === id)?.name ?? id;
  }

  protected imageUrl(match: PictogramMatch): string {
    return this.pictograms.url([match.library, ...match.path.split('/')].map(encodeURIComponent).join('/'));
  }

  protected count(value: number): string {
    return new Intl.NumberFormat(this.i18n.language()).format(value);
  }

  protected errorText(error: unknown): string {
    return this.i18n.describeError(error);
  }

  protected async search(event: Event): Promise<void> {
    event.preventDefault();
    const query = this.query().trim();
    const id = ++this.lastSearch;
    if (!query) {
      this.results.set(null);
      return;
    }
    this.searching.set(true);
    this.searchError.set(null);
    try {
      const matches = await this.pictograms.search(query, this.i18n.language());
      if (id === this.lastSearch) this.results.set(matches);
    } catch (error) {
      if (id === this.lastSearch) {
        this.results.set(null);
        this.searchError.set(error);
      }
    } finally {
      if (id === this.lastSearch) this.searching.set(false);
    }
  }

  protected setQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }
}
