import {computed, inject, Injectable, signal} from '@angular/core';
import {createPage, deletePage, duplicateTile, moveTile, putTile} from '../../core/model/board-editing';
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

  readonly selectedId = signal<string | null>(null);
  /** On attend le choix de la nouvelle place de la case choisie. */
  readonly moving = signal(false);

  readonly pages = computed(() => this.workspace.board()?.pages ?? []);
  readonly page = computed<Page | null>(() => {
    const board = this.workspace.board();
    if (!board) return null;
    return board.pages.find(page => page.id === this.pageId())
      ?? board.pages.find(page => page.id === board.homePageId) ?? null;
  });
  readonly selected = computed<Tile | null>(() => this.page()?.tiles.find(tile => tile.id === this.selectedId()) ?? null);
  readonly canUndo = computed(() => this.history().length > 0);

  openPage(id: string | null): void {
    this.pageId.set(id);
    this.select(null);
  }

  select(id: string | null): void {
    this.selectedId.set(id);
    this.moving.set(false);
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

  deleteSelected(): void {
    const tile = this.selected();
    if (!tile) return;
    this.change((_, page) => {
      page.tiles = page.tiles.filter(item => item.id !== tile.id);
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
