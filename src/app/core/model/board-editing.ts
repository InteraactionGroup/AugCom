import {Board, defaultInteractions, defaultTileStyle, Interactions, interactionsFor, Page, Tile, TileStyle} from './board.model';
import {createId} from './ids';

/** Rectangle occupé sur le quadrillage d'une page. */
export type TileArea = Pick<Tile, 'x' | 'y' | 'width' | 'height'>;

function overlaps(a: TileArea, b: TileArea): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Le rectangle tient dans la page sans recouvrir de case (celles de `ignored` ne comptent pas). */
export function canPlace(page: Page, area: TileArea, ignored: readonly string[] = []): boolean {
  return area.x >= 0 && area.y >= 0 && area.width >= 1 && area.height >= 1
    && area.x + area.width <= page.columns && area.y + area.height <= page.rows
    && !page.tiles.some(tile => !ignored.includes(tile.id) && overlaps(tile, area));
}

/** Places libres d'une page (une colonne sur une ligne), dans l'ordre de lecture. */
export function freeCells(page: Page): {x: number; y: number}[] {
  const cells: {x: number; y: number}[] = [];
  for (let y = 0; y < page.rows; y++) {
    for (let x = 0; x < page.columns; x++) {
      if (canPlace(page, {x, y, width: 1, height: 1})) cells.push({x, y});
    }
  }
  return cells;
}

/** Nouvelle case d'une colonne sur une ligne, sans texte ni image. */
export function createTile(x: number, y: number): Tile {
  return {
    id: createId(), x, y, width: 1, height: 1,
    targetPageId: null, partOfSpeech: 'none', hidden: false,
    forms: [{text: '', spokenText: null, image: null, grammar: {}}],
    style: defaultTileStyle(),
    interactions: defaultInteractions(),
  };
}

/**
 * Déplace une case vers (x, y) ; si une case de même taille s'y trouve, les deux échangent
 * leur place. Modifie `page` et renvoie `true`, ou ne change rien et renvoie `false` si la
 * case n'y tient pas.
 */
export function moveTile(page: Page, tileId: string, x: number, y: number): boolean {
  const tile = page.tiles.find(item => item.id === tileId);
  if (!tile) return false;
  if (canPlace(page, {...tile, x, y}, [tile.id])) {
    tile.x = x;
    tile.y = y;
    return true;
  }
  const other = page.tiles.find(item => item.id !== tile.id && item.x === x && item.y === y
    && item.width === tile.width && item.height === tile.height);
  if (!other) return false;
  [other.x, other.y, tile.x, tile.y] = [tile.x, tile.y, x, y];
  return true;
}

/** Copie une case à la première place assez grande ; renvoie la copie, ou `null` sans place. */
export function duplicateTile(page: Page, tileId: string): Tile | null {
  const tile = page.tiles.find(item => item.id === tileId);
  const cell = tile && freeCells(page).find(place => canPlace(page, {...tile, ...place}));
  if (!tile || !cell) return null;
  const copy: Tile = {...structuredClone(tile), ...cell, id: createId()};
  page.tiles.push(copy);
  return copy;
}

/** Nouvelle page vide, avec le quadrillage et le fond de `like`. */
export function createPage(name: string, like: Page): Page {
  return {id: createId(), name, columns: like.columns, rows: like.rows, gap: like.gap, background: like.background, tiles: []};
}

/** Plus petit quadrillage qui contient toutes les cases de la page. */
export function minimumSize(page: Page): {columns: number; rows: number} {
  return {
    columns: Math.max(1, ...page.tiles.map(tile => tile.x + tile.width)),
    rows: Math.max(1, ...page.tiles.map(tile => tile.y + tile.height)),
  };
}

/** Nombre de cases (dossiers) des autres pages qui ouvrent cette page. */
export function countFolders(board: Board, pageId: string): number {
  return board.pages.filter(page => page.id !== pageId)
    .reduce((count, page) => count + page.tiles.filter(tile => tile.targetPageId === pageId).length, 0);
}

/**
 * Supprime une page et ses cases ; les dossiers qui l'ouvraient deviennent de simples mots.
 * Renvoie `false` sans rien changer pour la page d'accueil, qui doit toujours exister.
 */
export function deletePage(board: Board, pageId: string): boolean {
  if (pageId === board.homePageId || !board.pages.some(page => page.id === pageId)) return false;
  board.pages = board.pages.filter(page => page.id !== pageId);
  for (const page of board.pages) {
    for (const tile of page.tiles) {
      if (tile.targetPageId !== pageId) continue;
      tile.targetPageId = null;
      tile.interactions = interactionsFor(false, tile.interactions);
    }
  }
  return true;
}

/** Changement commun à plusieurs cases : ce qui est absent (ou `hidden` nul) reste propre à chacune. */
export interface TilesChange {
  style: Partial<TileStyle>;
  interactions: Partial<Interactions>;
  hidden: boolean | null;
}

export function changeTiles(page: Page, tileIds: readonly string[], {style, interactions, hidden}: TilesChange): void {
  for (const tile of page.tiles) {
    if (!tileIds.includes(tile.id)) continue;
    tile.style = {...tile.style, ...style};
    // Copie par case : les listes d'actions ne doivent pas être partagées.
    tile.interactions = {...tile.interactions, ...structuredClone(interactions)};
    tile.hidden = hidden ?? tile.hidden;
  }
}

/** Ajoute la case à la page, ou remplace celle qui a le même identifiant. */
export function putTile(board: Board, pageId: string, tile: Tile): void {
  const page = board.pages.find(item => item.id === pageId);
  if (!page) return;
  const index = page.tiles.findIndex(item => item.id === tile.id);
  if (index >= 0) page.tiles[index] = tile;
  else page.tiles.push(tile);
  // Bibliothèques citées par la grille : nécessaires aux mentions de licence.
  for (const {image} of tile.forms) {
    if (image?.kind === 'library' && !board.metadata.libraries.includes(image.library)) {
      board.metadata.libraries.push(image.library);
    }
  }
}
