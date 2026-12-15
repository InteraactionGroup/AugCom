import {computed, inject, Injectable, signal} from '@angular/core';
import {changeTiles, createPage, deletePage, duplicateTile, moveTile, putTile, TilesChange} from '../../core/model/board-editing';
import {Board, Page, Tile} from '../../core/model/board.model';
import {WorkspaceService} from '../../core/storage/workspace.service';

/** Nombre de modifications que l'on peut annuler. */
const UNDO_LIMIT = 50;

/**
 * État de l'écran d'édition (une instance par écran) : page modifiée, case choisie,
 * modifications annulables. Chaque opération passe par `WorkspaceService.updateBoard`
 * (grille vérifiée puis enregistrée automatiquement) et compte pour une annulation.
 */
@Injectable()
export class EditionState {
  private readonly workspace = inject(WorkspaceService);

  private readonly pageId = signal<string | null>(null);
  /** Grilles d'avant chaque modification, de la plus ancienne à la plus récente. */
  private readonly history = signal<{board: Board; pageId: string}[]>([]);

  private readonly selectedIds = signal<readonly string[]>([]);
  /** Un appui sur une case l'ajoute au choix ou l'en retire, au lieu de la choisir seule. */
  readonly multiple = signal(false);
  /** On attend le choix de la nouvelle place de la case choisie. */
  readonly moving = signal(false);

  readonly pages = computed(() => this.workspace.board()?.pages ?? []);
  readonly page = computed<Page | null>(() => {
    const board = this.workspace.board();
    if (!board) return null;
    return board.pages.find(page => page.id === this.pageId())
      ?? board.pages.find(page => page.id === board.homePageId) ?? null;
  });
  /** Cases choisies, dans l'ordre de la page. */
  readonly selectedTiles = computed<Tile[]>(() => this.page()?.tiles.filter(tile => this.isSelected(tile.id)) ?? []);
  /** La case choisie, s'il y en a exactement une. */
  readonly selected = computed<Tile | null>(() => (this.selectedTiles().length === 1 ? this.selectedTiles()[0] : null));
  readonly canUndo = computed(() => this.history().length > 0);

  openPage(id: string | null): void {
    this.pageId.set(id);
    this.select(null);
  }

  /** Choisit une seule case, ou aucune ; termine le choix de plusieurs cases. */
  select(id: string | null): void {
    this.selectedIds.set(id ? [id] : []);
    this.multiple.set(false);
    this.moving.set(false);
  }

  isSelected(id: string): boolean {
    return this.selectedIds().includes(id);
  }

  /** Commence le choix de plusieurs cases (la case déjà choisie le reste) ou y met fin. */
  toggleMultiple(): void {
    if (this.multiple()) {
      this.select(this.selected()?.id ?? null);
    } else {
      this.moving.set(false);
      this.multiple.set(true);
    }
  }

  /** Ajoute la case au choix ou l'en retire. */
  toggleSelected(id: string): void {
    this.selectedIds.update(ids => (ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]));
  }

  selectAll(): void {
    this.moving.set(false);
    this.selectedIds.set(this.page()?.tiles.map(tile => tile.id) ?? []);
  }

  /** Applique le même changement aux cases choisies, en une seule modification annulable. */
  changeSelected(change: TilesChange): void {
    const ids = this.selectedTiles().map(tile => tile.id);
    this.change((_, page) => {
      changeTiles(page, ids, change);
      return true;
    });
  }

  /** Ajoute ou remplace une case de la page ; `newPage` crée aussi la page (au nom de la case) qu'elle ouvre. */
  save(tile: Tile, newPage = false): void {
    this.change((board, page) => {
      let saved = tile;
      if (newPage) {
        const target = createPage(tile.forms[0].text, page);
        board.pages.push(target);
        saved = {...tile, targetPageId: target.id};
      }
      putTile(board, page.id, saved);
      return true;
    });
    this.select(tile.id);
  }

  /** Déplace la case choisie ; `false` si elle ne tient pas à cet endroit (le déplacement reste en cours). */
  moveSelected(x: number, y: number): boolean {
    const tile = this.selected();
    if (!tile) return false;
    if (tile.x !== x || tile.y !== y) {
      if (!this.change((_, page) => moveTile(page, tile.id, x, y))) return false;
    }
    this.moving.set(false);
    return true;
  }

  /** Duplique la case choisie et choisit la copie ; `null` s'il n'y a pas de place. */
  duplicateSelected(): Tile | null {
    const tile = this.selected();
    if (!tile) return null;
    const copy = this.change((_, page) => duplicateTile(page, tile.id));
    if (copy) this.select(copy.id);
    return copy;
  }

  /** Supprime toutes les cases choisies, en une seule modification annulable. */
  deleteSelected(): void {
    const ids = this.selectedTiles().map(tile => tile.id);
    if (!ids.length) return;
    this.change((_, page) => {
      page.tiles = page.tiles.filter(item => !ids.includes(item.id));
      return true;
    });
    this.select(null);
  }

  /** Ajoute une page ou remplace celle qui a le même identifiant, puis la montre. */
  savePage(page: Page, home: boolean): void {
    this.change(board => {
      const index = board.pages.findIndex(item => item.id === page.id);
      if (index >= 0) board.pages[index] = page;
      else board.pages.push(page);
      if (home) board.homePageId = page.id;
      return true;
    });
    this.openPage(page.id);
  }

  /** Supprime la page montrée (sauf la page d'accueil) et revient à l'accueil de la grille. */
  deletePage(): boolean {
    if (!this.change((board, page) => deletePage(board, page.id))) return false;
    this.openPage(null);
    return true;
  }

  /** Rétablit la grille d'avant la dernière modification et montre la page concernée. */
  undo(): void {
    const last = this.history().at(-1);
    if (!last) return;
    this.workspace.updateBoard(draft => {
      Object.assign(draft, structuredClone(last.board));
    });
    this.history.update(history => history.slice(0, -1));
    this.openPage(last.pageId);
  }

  /** Applique `operation` ; un résultat faux ou nul veut dire « rien n'a changé ». */
  private change<T>(operation: (board: Board, page: Page) => T): T | null {
    const board = this.workspace.board();
    const page = this.page();
    if (!board || !page) return null;
    const draft = structuredClone(board);
    const result = operation(draft, draft.pages.find(item => item.id === page.id)!);
    if (!result) return null;
    this.workspace.updateBoard(target => {
      Object.assign(target, draft);
    });
    this.history.update(history => [...history, {board, pageId: page.id}].slice(-UNDO_LIMIT));
    return result;
  }
}
