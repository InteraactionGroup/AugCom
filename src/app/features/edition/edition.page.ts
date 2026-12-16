import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {I18nService, TranslationKey} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {countFolders, createPage, createTile, freeCells, TilesChange} from '../../core/model/board-editing';
import {Page, Tile} from '../../core/model/board.model';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {IconComponent} from '../../shared/icon.component';
import {GridArea, nextTile, readingOrder} from '../communication/tile-navigation';
import {EditTileComponent} from './edit-tile.component';
import {EditionState} from './edition.state';
import {PageChange, PageEditorComponent} from './page-editor.component';
import {TileChange, TileEditorComponent} from './tile-editor.component';
import {TilesEditorComponent} from './tiles-editor.component';

/** Emplacement affiché : une case, ou une place libre (`tile` nul). */
interface EditArea extends GridArea {
  tile: Tile | null;
}

interface Status {
  key: TranslationKey;
  params: Record<string, string | number>;
}

/**
 * Écran d'édition d'une grille (`#/edition`, `?page=<id>` pour ouvrir une page précise).
 *
 * On choisit une case puis une opération (modifier, déplacer, dupliquer, supprimer) ; une
 * place libre ajoute une case. Le déplacement se fait en deux appuis, sans glisser : il est
 * donc identique au doigt, à la souris, au clavier et avec les aides techniques. « Plusieurs
 * cases » permet d'en choisir plusieurs, à modifier ou supprimer ensemble. Au clavier,
 * la grille est un seul arrêt de tabulation, comme en communication.
 */
@Component({
  selector: 'app-edition',
  imports: [TranslatePipe, RouterLink, IconComponent, EditTileComponent, PageEditorComponent, TileEditorComponent, TilesEditorComponent],
  providers: [EditionState],
  templateUrl: './edition.page.html',
  styleUrl: './edition.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {'(document:pointerdown)': 'pointerOutside($event)'},
})
export class EditionPage {
  protected readonly workspace = inject(WorkspaceService);
  protected readonly state = inject(EditionState);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly areas = computed<EditArea[]>(() => {
    const page = this.state.page();
    if (!page) return [];
    return readingOrder<EditArea>([
      ...page.tiles.map(tile => ({id: tile.id, x: tile.x, y: tile.y, width: tile.width, height: tile.height, tile})),
      ...freeCells(page).map(({x, y}) => ({id: `free-${x}-${y}`, x, y, width: 1, height: 1, tile: null})),
    ]);
  });

  private readonly activeId = signal<string | null>(null);
  protected readonly focusableId = computed(() => {
    const areas = this.areas();
    return areas.some(area => area.id === this.activeId()) ? this.activeId() : areas[0]?.id ?? null;
  });

  /** Case ouverte dans la fenêtre de modification. */
  protected readonly editing = signal<{tile: Tile; isNew: boolean} | null>(null);
  /** Cases ouvertes dans la fenêtre de modification de plusieurs cases. */
  protected readonly editingMany = signal<Tile[] | null>(null);
  /** Page ouverte dans la fenêtre de réglage d'une page. */
  protected readonly editingPage = signal<{page: Page; isNew: boolean; isHome: boolean; folders: number} | null>(null);
  /** Menu « Options de la page ». */
  protected readonly menuOpen = signal(false);
  private readonly menu = viewChild<ElementRef<HTMLElement>>('menu');
  private readonly menuButton = viewChild<ElementRef<HTMLButtonElement>>('menuButton');
  protected readonly status = signal<Status>({key: 'edit.hint', params: {}});

  constructor() {
    void this.workspace.start(inject(I18nService).language());
    this.state.openPage(inject(ActivatedRoute).snapshot.queryParamMap.get('page'));
    // Grille qui vient d'être créée à partir d'une liste de mots : dire combien ont une image.
    const generated = inject(Router).currentNavigation()?.extras.state?.['generated'] as {found: number; total: number} | undefined;
    if (generated) this.status.set({key: 'edit.status.generated', params: {...generated}});
  }

  protected gridArea(area: GridArea): string {
    return `${area.y + 1} / ${area.x + 1} / span ${area.height} / span ${area.width}`;
  }

  protected openPage(id: string): void {
    this.state.openPage(id);
    this.say('edit.hint');
  }

  protected closeMenu(refocus: boolean): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    if (refocus) this.menuButton()?.nativeElement.focus();
  }

  /** Le focus passe ailleurs (tabulation) ; sans nouvelle cible, c'est un appui : voir `pointerOutside`. */
  protected menuFocusOut(event: FocusEvent): void {
    if (event.relatedTarget && !this.menu()?.nativeElement.contains(event.relatedTarget as Node)) this.closeMenu(false);
  }

  protected pointerOutside(event: Event): void {
    if (!this.menu()?.nativeElement.contains(event.target as Node)) this.closeMenu(false);
  }

  protected choose(area: EditArea): void {
    if (this.state.moving()) {
      this.moveTo(area);
    } else if (this.state.multiple()) {
      // Une place libre n'ajoute pas de case ici : un appui à côté ne doit pas perdre le choix.
      if (area.tile) this.state.toggleSelected(area.tile.id);
      this.sayCount();
    } else if (area.tile) {
      this.state.select(area.tile.id);
      this.say('edit.status.selected', area.tile);
    } else {
      this.state.select(null);
      this.say('edit.hint');
      this.editing.set({tile: createTile(area.x, area.y), isNew: true});
    }
  }

  protected toggleMultiple(): void {
    this.state.toggleMultiple();
    const tile = this.state.selected();
    if (this.state.multiple()) this.sayCount();
    else if (tile) this.say('edit.status.selected', tile);
    else this.say('edit.hint');
  }

  protected selectAll(): void {
    this.state.selectAll();
    this.sayCount();
  }

  protected modify(): void {
    const tile = this.state.selected();
    if (!tile) {
      if (this.state.selectedTiles().length) this.editingMany.set(this.state.selectedTiles());
      return;
    }
    this.state.moving.set(false);
    this.editing.set({tile, isNew: false});
  }

  /** Commence le déplacement (le focus passe à la case, d'où l'on part avec les flèches) ou y renonce. */
  protected toggleMove(): void {
    const tile = this.state.selected();
    if (!tile) return;
    this.state.moving.update(moving => !moving);
    this.say(this.state.moving() ? 'edit.status.moving' : 'edit.status.selected', tile);
    if (this.state.moving()) this.focusArea(tile.x, tile.y);
  }

  protected duplicate(): void {
    const tile = this.state.selected();
    if (!tile) return;
    this.attempt(() => {
      const copy = this.state.duplicateSelected();
      this.say(copy ? 'edit.status.duplicated' : 'edit.status.noRoom', tile);
      if (copy) this.focusArea(copy.x, copy.y);
    });
  }

  protected remove(): void {
    const tiles = this.state.selectedTiles();
    if (!tiles.length) return;
    const [tile] = tiles;
    this.attempt(() => {
      this.state.deleteSelected();
      if (tiles.length === 1) this.say('edit.status.deleted', tile);
      else this.status.set({key: 'edit.status.manyDeleted', params: {count: tiles.length}});
      this.focusArea(tile.x, tile.y);
    });
  }

  protected undo(): void {
    if (!this.state.canUndo()) return;
    this.attempt(() => {
      this.state.undo();
      this.say('edit.status.undone');
    });
  }

  /** Ouvre la fenêtre de réglage de la page montrée, ou d'une nouvelle page. */
  protected editPage(isNew: boolean): void {
    const board = this.workspace.board();
    const current = this.state.page();
    if (!board || !current) return;
    this.state.moving.set(false);
    this.closeMenu(false);
    this.editingPage.set({
      page: isNew ? createPage('', current) : current,
      isNew,
      isHome: !isNew && current.id === board.homePageId,
      folders: isNew ? 0 : countFolders(board, current.id),
    });
  }

  protected savePage({page, home}: PageChange): void {
    const isNew = this.editingPage()?.isNew;
    this.attempt(() => {
      this.state.savePage(page, home);
      this.status.set({key: isNew ? 'edit.status.pageAdded' : 'edit.status.pageModified', params: {page: page.name}});
    });
    this.closePageEditor();
  }

  protected deletePage(): void {
    const name = this.state.page()?.name ?? '';
    this.attempt(() => {
      if (this.state.deletePage()) this.status.set({key: 'edit.status.pageDeleted', params: {page: name}});
    });
    this.closePageEditor();
  }

  /** Le focus va au titre : il annonce la page montrée, qui a pu changer. */
  protected closePageEditor(): void {
    this.editingPage.set(null);
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('h1')?.focus(), {injector: this.injector});
  }

  protected saveTile({tile, newPage}: TileChange): void {
    const isNew = this.editing()?.isNew;
    this.attempt(() => {
      this.state.save(tile, newPage);
      this.say(newPage ? 'edit.status.savedWithPage' : isNew ? 'edit.status.added' : 'edit.status.modified', tile);
    });
    this.closeEditor();
  }

  /** Les cases restent choisies : on peut enchaîner une autre modification. */
  protected saveMany(change: TilesChange | null): void {
    const count = this.state.selectedTiles().length;
    if (change) {
      this.attempt(() => {
        this.state.changeSelected(change);
        this.status.set({key: 'edit.status.manyModified', params: {count}});
      });
    }
    this.closeManyEditor();
  }

  protected closeManyEditor(): void {
    const tile = this.editingMany()?.[0];
    this.editingMany.set(null);
    if (tile) this.focusArea(tile.x, tile.y);
  }

  protected closeEditor(): void {
    const tile = this.editing()?.tile;
    this.editing.set(null);
    if (tile) this.focusArea(tile.x, tile.y);
  }

  protected boardKeyDown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape' && this.state.moving()) {
      event.preventDefault();
      this.toggleMove();
      return;
    }
    if (event.key === 'Escape' && this.state.multiple()) {
      event.preventDefault();
      this.toggleMultiple();
      return;
    }
    const current = this.areaOf(event.target);
    const next = current && nextTile(this.areas(), current, event.key);
    if (next === undefined) return;
    event.preventDefault();
    if (next) this.focusElement(next.id);
  }

  protected boardFocusIn(event: FocusEvent): void {
    const area = this.areaOf(event.target);
    if (area) this.activeId.set(area.id);
  }

  private moveTo(area: EditArea): void {
    const tile = this.state.selected();
    if (!tile) return;
    this.attempt(() => {
      const moved = this.state.moveSelected(area.x, area.y);
      this.say(moved ? 'edit.status.moved' : 'edit.status.cannotMove', tile);
      if (moved) this.focusArea(area.x, area.y);
    });
  }

  /** Une grille refusée par la validation n'est pas appliquée : l'écran le dit et reste utilisable. */
  private attempt(operation: () => void): void {
    try {
      operation();
    } catch {
      this.say('edit.status.failed');
    }
  }

  private say(key: TranslationKey, tile?: Tile): void {
    this.status.set({key, params: tile ? {word: tile.forms[0].text} : {}});
  }

  private sayCount(): void {
    this.status.set({key: 'edit.status.many', params: {count: this.state.selectedTiles().length}});
  }

  private areaOf(target: EventTarget | null): EditArea | undefined {
    const id = (target as HTMLElement | null)?.closest?.<HTMLElement>('[data-area-id]')?.dataset['areaId'];
    return id ? this.areas().find(area => area.id === id) : undefined;
  }

  /** Met le focus, une fois l'écran à jour, sur la case ou la place libre située en (x, y). */
  private focusArea(x: number, y: number): void {
    afterNextRender(() => {
      const area = this.areas().find(item => x >= item.x && x < item.x + item.width && y >= item.y && y < item.y + item.height);
      if (area) this.focusElement(area.id);
    }, {injector: this.injector});
  }

  private focusElement(id: string): void {
    this.activeId.set(id);
    this.host.nativeElement.querySelector<HTMLElement>(`[data-area-id="${CSS.escape(id)}"]`)?.focus();
  }
}
