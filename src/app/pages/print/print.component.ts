import {ChangeDetectionStrategy, Component, computed, DestroyRef, DOCUMENT, effect, ElementRef, inject, signal} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {ActivatedRoute, RouterLink} from '@angular/router';
import {I18nService, TranslationKey} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {ImageUrlService} from '../../core/media/image-url.service';
import {Tile} from '../../core/model/board.model';
import {PictogramService} from '../../core/pictograms/pictogram.service';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {Orientation, ORIENTATIONS, Paper, PAPERS, sheetLayout, tileFontSize} from './print-layout';

/** Attente maximale des images avant d'imprimer. */
const IMAGES_TIMEOUT_MS = 10_000;

/**
 * Impression d'une grille (`#/impression?grille=<id>`, sinon la grille ouverte) : une feuille
 * par page. Les dossiers portent le numéro de la feuille de leur page. Le PDF s'obtient par
 * la fenêtre d'impression du navigateur. L'aperçu est ce qui s'imprime : le reste de
 * l'application est masqué par les styles d'impression (`styles/_print.scss`).
 */
@Component({
  selector: 'app-print',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './print.component.html',
  styleUrl: './print.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrintComponent {
  protected readonly workspace = inject(WorkspaceService);
  protected readonly images = inject(ImageUrlService);
  private readonly pictograms = inject(PictogramService);
  private readonly i18n = inject(I18nService);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);

  protected readonly papers = Object.keys(PAPERS) as Paper[];
  protected readonly orientations = ORIENTATIONS;
  protected readonly paper = signal<Paper>('A4');
  protected readonly orientation = signal<Orientation>('landscape');
  protected readonly names = signal(true);
  protected readonly colors = signal(true);
  protected readonly excluded = signal<ReadonlySet<string>>(new Set());
  protected readonly preparing = signal(false);

  protected readonly display = computed(() => this.workspace.settings().display);
  protected readonly board = computed(() => {
    if (this.workspace.state() !== 'ready') return null;
    const id = this.query()?.get('grille');
    return this.workspace.boards().find(board => board.id === id) ?? this.workspace.board();
  });

  protected readonly sheets = computed(() => {
    const pages = this.board()?.pages.filter(page => !this.excluded().has(page.id)) ?? [];
    const numbers = new Map(pages.map((page, i) => [page.id, i + 1]));
    const {tileContent, imagePosition} = this.display();
    return pages.map(page => {
      const layout = sheetLayout(page, this.paper(), this.orientation(), this.names());
      const tiles = page.tiles.filter(tile => !tile.hidden);
      return {
        page,
        layout,
        credits: tileContent === 'textOnly' ? '' : this.credits(tiles),
        tiles: tiles.map(tile => {
          const [form] = tile.forms;
          const image = tileContent === 'textOnly' ? null : this.images.url(form.image);
          return {
            tile,
            image,
            showText: tileContent !== 'imageOnly' || !image,
            fontSize: tileFontSize(form.text, tile, page, layout, image ? imagePosition : null),
            area: `${tile.y + 1} / ${tile.x + 1} / span ${tile.height} / span ${tile.width}`,
            target: tile.targetPageId ? numbers.get(tile.targetPageId) ?? null : null,
          };
        }),
      };
    });
  });

  constructor() {
    void this.workspace.start(this.i18n.language());
    void this.pictograms.load();

    // Format et orientation du papier : une règle `@page` ne peut pas dépendre d'un composant.
    const style = this.document.createElement('style');
    this.document.head.append(style);
    effect(() => {
      style.textContent = `@page { size: ${this.paper()} ${this.orientation()}; margin: 0; }`;
    });
    inject(DestroyRef).onDestroy(() => style.remove());
  }

  protected mm(value: number): string {
    return `calc(var(--mm) * ${value.toFixed(3)})`;
  }

  protected orientationKey(orientation: Orientation): TranslationKey {
    return `print.orientation.${orientation}`;
  }

  protected toggle(pageId: string): void {
    this.excluded.update(excluded => {
      const next = new Set(excluded);
      if (!next.delete(pageId)) next.add(pageId);
      return next;
    });
  }

  protected selectAll(selected: boolean): void {
    this.excluded.set(new Set(selected ? [] : this.board()?.pages.map(page => page.id)));
  }

  /** Ouvre la fenêtre d'impression une fois les images chargées (ou en échec). */
  protected async print(): Promise<void> {
    if (!this.sheets().length || this.preparing()) return;
    this.preparing.set(true);
    const pending = [...this.host.nativeElement.querySelectorAll<HTMLImageElement>('.sheet img')].filter(image => !image.complete);
    const loaded = pending.map(image => new Promise<unknown>(resolve => {
      image.addEventListener('load', resolve, {once: true});
      image.addEventListener('error', resolve, {once: true});
    }));
    try {
      await Promise.race([Promise.all(loaded), new Promise(resolve => setTimeout(resolve, loaded.length ? IMAGES_TIMEOUT_MS : 0))]);
      this.document.defaultView?.print();
    } finally {
      this.preparing.set(false);
    }
  }

  /** Mentions exigées par les licences des pictogrammes de la page ; à défaut de catalogue, le nom des bibliothèques. */
  private credits(tiles: readonly Tile[]): string {
    const libraries = new Set(tiles.flatMap(({forms: [{image}]}) => (image?.kind === 'library' ? [image.library] : [])));
    const known = this.pictograms.catalog()?.libraries ?? [];
    const credits = new Set([...libraries].map(id => known.find(library => library.id === id)?.attribution
      ?? this.i18n.t('print.library', {name: id})));
    return [...credits].join(' ');
  }
}
