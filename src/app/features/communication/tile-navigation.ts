import {Tile} from '../../core/model/board.model';

/** Emplacement repéré sur le quadrillage : une case, ou une place libre (édition). */
export type GridArea = Pick<Tile, 'id' | 'x' | 'y' | 'width' | 'height'>;

/** Cases dans l'ordre de lecture (ligne, puis colonne) : ordre du DOM, de Tab et des lecteurs d'écran. */
export function readingOrder<T extends GridArea>(tiles: readonly T[]): T[] {
  return [...tiles].sort((a, b) => a.y - b.y || a.x - b.x);
}

/**
 * Éloignement entre deux intervalles de lignes ou de colonnes [début, fin[ : 0 s'ils se
 * chevauchent, 1 s'ils sont voisins, et ainsi de suite.
 */
function gap(start1: number, end1: number, start2: number, end2: number): number {
  if (start1 < end2 && start2 < end1) return 0;
  return Math.max(start2 - end1, start1 - end2) + 1;
}

/**
 * Case atteinte depuis `current` avec une touche de navigation au clavier :
 * - flèches : case la plus proche dans cette direction, en préférant celles qui partagent
 *   la même ligne (gauche, droite) ou la même colonne (haut, bas) ; les cases de plusieurs
 *   colonnes ou lignes sont prises en compte ;
 * - Début / Fin : première / dernière case dans l'ordre de lecture.
 *
 * Renvoie `undefined` si la touche n'est pas une touche de navigation, `null` si elle l'est
 * mais qu'aucune case n'existe dans cette direction (bord de la grille : pas de bouclage).
 */
export function nextTile<T extends GridArea>(tiles: readonly T[], current: T, key: string): T | null | undefined {
  const ordered = readingOrder(tiles);
  switch (key) {
    case 'Home':
      return ordered[0] ?? null;
    case 'End':
      return ordered[ordered.length - 1] ?? null;
    case 'ArrowRight':
    case 'ArrowLeft':
    case 'ArrowDown':
    case 'ArrowUp':
      break;
    default:
      return undefined;
  }
  let best: T | null = null;
  let bestScore = Infinity;
  for (const tile of ordered) {
    if (tile.id === current.id) continue;
    let along: number;
    let across: number;
    switch (key) {
      case 'ArrowRight':
        if (tile.x < current.x + current.width) continue;
        along = tile.x - (current.x + current.width);
        across = gap(tile.y, tile.y + tile.height, current.y, current.y + current.height);
        break;
      case 'ArrowLeft':
        if (tile.x + tile.width > current.x) continue;
        along = current.x - (tile.x + tile.width);
        across = gap(tile.y, tile.y + tile.height, current.y, current.y + current.height);
        break;
      case 'ArrowDown':
        if (tile.y < current.y + current.height) continue;
        along = tile.y - (current.y + current.height);
        across = gap(tile.x, tile.x + tile.width, current.x, current.x + current.width);
        break;
      default:
        if (tile.y + tile.height > current.y) continue;
        along = current.y - (tile.y + tile.height);
        across = gap(tile.x, tile.x + tile.width, current.x, current.x + current.width);
    }
    // Même ligne (ou colonne) d'abord, puis la plus proche.
    const score = across * 1000 + along;
    if (score < bestScore) {
      bestScore = score;
      best = tile;
    }
  }
  return best;
}
