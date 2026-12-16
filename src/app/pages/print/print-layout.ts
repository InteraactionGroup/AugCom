/**
 * Mise en page de l'impression, en millimètres : une page de la grille par feuille, cases
 * étirées sur toute la surface, taille du texte adaptée aux cases.
 */
import {Page, Tile} from '../../core/model/board.model';
import {ProfileSettings} from '../../core/model/settings.model';

/** Formats proposés : petit et grand côté, en millimètres. */
export const PAPERS = {A4: [210, 297], A3: [297, 420], A5: [148, 210]} as const;
export type Paper = keyof typeof PAPERS;
export const ORIENTATIONS = ['landscape', 'portrait'] as const;
export type Orientation = typeof ORIENTATIONS[number];

/** Marge de la feuille : la plupart des imprimantes ne vont pas jusqu'au bord. */
export const MARGIN = 8;
export const HEADER_HEIGHT = 9;
export const FOOTER_HEIGHT = 7;
/** Bord et marge intérieure d'une case, des deux côtés. */
const TILE_INSET = 4;
const MM_PER_PIXEL = 25.4 / 96;
const MAX_GAP = 4;

const MIN_FONT = 2;
const LINE_HEIGHT = 1.15;
/** Largeur moyenne d'un caractère gras, par rapport à la taille du texte (un peu large, par prudence). */
const CHARACTER_WIDTH = 0.6;

export interface SheetLayout {
  width: number;
  height: number;
  gridWidth: number;
  gridHeight: number;
  gap: number;
}

export function sheetLayout(page: Pick<Page, 'gap'>, paper: Paper, orientation: Orientation, withName: boolean): SheetLayout {
  const [short, long] = PAPERS[paper];
  const [width, height] = orientation === 'landscape' ? [long, short] : [short, long];
  return {
    width,
    height,
    gridWidth: width - 2 * MARGIN,
    gridHeight: height - 2 * MARGIN - FOOTER_HEIGHT - (withName ? HEADER_HEIGHT : 0),
    gap: Math.min(page.gap * MM_PER_PIXEL, MAX_GAP),
  };
}

/** Taille du texte d'une case (mm) : la même pour toute la page, sauf pour un texte qui n'y tiendrait pas. */
export function tileFontSize(
  text: string,
  tile: Pick<Tile, 'width' | 'height'>,
  page: Pick<Page, 'columns' | 'rows'>,
  layout: SheetLayout,
  imagePosition: ProfileSettings['display']['imagePosition'] | null,
): number {
  const side = (size: number, count: number, span: number) =>
    (size - layout.gap * (count - 1)) / count * span + layout.gap * (span - 1) - TILE_INSET;
  const unitHeight = side(layout.gridHeight, page.rows, 1);
  const beside = imagePosition === 'left' || imagePosition === 'right';
  const width = side(layout.gridWidth, page.columns, tile.width) * (beside ? 0.5 : 1);
  const height = side(layout.gridHeight, page.rows, tile.height) * (imagePosition && !beside ? 0.45 : 1);

  let font = Math.min(Math.max(unitHeight * 0.16, 3), 9);
  while (font > MIN_FONT && !fits(text, font, width, height)) font -= 0.25;
  return Math.max(font, MIN_FONT);
}

function fits(text: string, font: number, width: number, height: number): boolean {
  const perLine = Math.floor(width / (font * CHARACTER_WIDTH));
  let lines = 1;
  let used = 0;
  for (const word of text.split(/\s+/)) {
    if (word.length > perLine) return false;
    if (used && used + 1 + word.length > perLine) {
      lines++;
      used = word.length;
    } else {
      used += (used ? 1 : 0) + word.length;
    }
  }
  return lines * font * LINE_HEIGHT <= height;
}
