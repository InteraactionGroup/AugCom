import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TenseChoice} from '../../core/grammar/agreement';
import {I18nService, TranslationKey} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {ImageUrlService} from '../../core/media/image-url.service';
import {InteractionKind, Tile, WordForm} from '../../core/model/board.model';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {IconComponent} from '../../shared/icon.component';
import {CommunicationState} from './communication.state';
import {SentenceBarComponent} from './sentence-bar.component';
import {TileComponent} from './tile.component';
import {nextTile, readingOrder} from './tile-navigation';

/**
 * Écran de communication (écran principal, `#/`) : barre de phrase, navigation dans les
 * dossiers et grille de la page courante, qui occupe toute la hauteur disponible.
 *
 * Clavier : la grille est un seul arrêt de tabulation (tabindex mobile) ; les flèches vont
 * d'une case à l'autre, Début et Fin à la première et à la dernière. À l'ouverture d'une
 * page, le focus passe à sa première case s'il était dans la grille ou perdu, et la page
 * est annoncée aux lecteurs d'écran.
 */
@Component({
  selector: 'app-communication',
  imports: [TranslatePipe, RouterLink, IconComponent, SentenceBarComponent, TileComponent],
  providers: [CommunicationState],
  templateUrl: './communication.page.html',
  styleUrl: './communication.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {class: 'communication'},
})
export class CommunicationPage {
  protected readonly workspace = inject(WorkspaceService);
  protected readonly state = inject(CommunicationState);
  protected readonly images = inject(ImageUrlService);
  private readonly i18n = inject(I18nService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('formsDialog');

  /** Cases visibles de la page, dans l'ordre de lecture (les cases masquées ne servent qu'en édition). */
  protected readonly tiles = computed(() => readingOrder(this.state.page()?.tiles.filter(tile => !tile.hidden) ?? []));

  /** Case qui a reçu le focus en dernier ; elle porte le seul `tabindex="0"` de la grille. */
  private readonly activeTileId = signal<string | null>(null);
  protected readonly focusableTileId = computed(() => {
    const tiles = this.tiles();
    const id = this.activeTileId();
    return tiles.some(tile => tile.id === id) ? id : tiles[0]?.id ?? null;
  });

  /** Formes proposées dans la fenêtre : « bois » (je) et « bois » (tu) n'y figurent qu'une fois. */
  protected readonly choices = computed(() => {
    const forms = this.state.formsTile()?.forms ?? [];
    const key = (form: WordForm) => JSON.stringify([form.text, form.spokenText, form.image]);
    return forms.filter((form, i) => forms.findIndex(other => key(other) === key(form)) === i);
  });

  /** Message lu par les lecteurs d'écran (changement de page). */
  protected readonly announcement = signal('');

  constructor() {
    void this.workspace.start(this.i18n.language());

    // Fenêtre des autres formes : ouverte en modal (focus piégé, Échap pour fermer ; le
    // navigateur rend le focus à la case à la fermeture).
    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) return;
      if (this.state.formsTile()) {
        if (!dialog.open) dialog.showModal?.();
      } else if (dialog.open) {
        dialog.close();
      }
    });

    // Changement de page de la grille : annonce et focus.
    let previousPageId: string | undefined;
    effect(() => {
      const page = this.state.page();
      if (!page) return;
      untracked(() => {
        if (previousPageId !== undefined && previousPageId !== page.id) {
          this.announcement.set(this.i18n.t('comm.pageAnnounce', {page: page.name}));
          const moveFocus = this.focusWasInBoard();
          this.activeTileId.set(null);
          if (moveFocus) {
            afterNextRender(() => this.focusTile(this.focusableTileId()), {injector: this.injector});
          }
        }
        previousPageId = page.id;
      });
    });
  }

  protected activate(tile: Tile, kind: InteractionKind): void {
    this.state.trigger(tile, kind);
  }

  protected tenseKey(tense: TenseChoice): TranslationKey {
    return `comm.tense.${tense}`;
  }

  protected tileArea(tile: Tile): string {
    return `${tile.y + 1} / ${tile.x + 1} / span ${tile.height} / span ${tile.width}`;
  }

  /** Flèches, Début, Fin : déplacement du focus dans la grille. */
  protected boardKeyDown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const current = this.tileOf(event.target);
    if (!current) return;
    const next = nextTile(this.tiles(), current, event.key);
    if (next === undefined) return;
    event.preventDefault();
    if (next) this.focusTile(next.id);
  }

  protected boardFocusIn(event: FocusEvent): void {
    const tile = this.tileOf(event.target);
    if (tile) this.activeTileId.set(tile.id);
  }

  protected closeForms(): void {
    this.state.formsTile.set(null);
  }

  protected errorText(error: unknown): string {
    return this.i18n.describeError(error);
  }

  private tileOf(target: EventTarget | null): Tile | undefined {
    const id = (target as HTMLElement | null)?.closest?.<HTMLElement>('[data-tile-id]')?.dataset['tileId'];
    return id ? this.tiles().find(tile => tile.id === id) : undefined;
  }

  private focusTile(id: string | null): void {
    if (!id) return;
    this.activeTileId.set(id);
    this.host.nativeElement.querySelector<HTMLElement>(`[data-tile-id="${CSS.escape(id)}"]`)?.focus();
  }

  /** Le focus était sur une case, sur la navigation de la grille, ou perdu (élément retiré du DOM). */
  private focusWasInBoard(): boolean {
    const active = this.document.activeElement;
    if (!active || active === this.document.body) return true;
    return !!active.closest('[data-testid=board], .board-nav');
  }
}
