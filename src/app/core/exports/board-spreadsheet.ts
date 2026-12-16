import type {TranslationKey} from '../i18n/locales/fr';
import {Board, Page, Tile} from '../model/board.model';
import type {XlsxCell, XlsxSheet} from '../../shared/xlsx';

/**
 * Grille en tableau, pour relire ou partager son vocabulaire :
 * - une feuille « arborescence », comme dans la v1 : un mot par ligne, décalé d'une colonne par
 *   niveau de dossier ;
 * - une feuille « cases », une ligne par case, à trier et filtrer.
 * Les cases vont dans l'ordre de lecture. Les images ne sont pas exportées.
 */
export function boardSheets(board: Board, t: (key: TranslationKey) => string): XlsxSheet[] {
  return [treeSheet(board, t('spreadsheet.tree')), tilesSheet(board, t)];
}

function treeSheet(board: Board, name: string): XlsxSheet {
  const pages = new Map(board.pages.map(page => [page.id, page]));
  const children = new Map<string, Page>();
  const placed = new Set<string>();

  /**
   * Chaque page figure une seule fois, sous la case qui l'ouvre par le chemin le plus court : les
   * grilles ont souvent des liens dans tous les sens (retour à l'accueil, barre latérale).
   */
  const place = (root: Page) => {
    placed.add(root.id);
    const queue = [root];
    for (const page of queue) {
      for (const tile of reading(page)) {
        const target = tile.targetPageId === null ? undefined : pages.get(tile.targetPageId);
        if (!target || placed.has(target.id)) continue;
        placed.add(target.id);
        children.set(tile.id, target);
        queue.push(target);
      }
    }
  };

  const rows: XlsxCell[][] = [];
  const write = (page: Page, level: number) => {
    for (const tile of reading(page)) {
      const child = children.get(tile.id);
      const text = tileText(tile) || (child?.name ?? '');
      if (text || child) rows.push([...Array<null>(level).fill(null), tile.targetPageId ? {text, bold: true} : text]);
      if (child) write(child, level + 1);
    }
  };

  const home = pages.get(board.homePageId)!;
  place(home);
  write(home, 0);
  // Pages qu'aucune case n'ouvre depuis l'accueil : à la fin, sous leur nom.
  for (const page of board.pages) {
    if (placed.has(page.id)) continue;
    place(page);
    rows.push([{text: page.name, bold: true}]);
    write(page, 1);
  }
  const depth = rows.reduce((max, row) => Math.max(max, row.length), 1);
  return {name, rows, widths: Array<number>(depth).fill(24)};
}

function tilesSheet(board: Board, t: (key: TranslationKey) => string): XlsxSheet {
  const names = new Map(board.pages.map(page => [page.id, page.name]));
  const titles = (['page', 'row', 'column', 'text', 'spoken', 'forms', 'partOfSpeech', 'opens', 'hidden'] as const)
    .map(column => t(`spreadsheet.${column}`));
  const rows = board.pages.flatMap(page => reading(page).map((tile): XlsxCell[] => [
    page.name,
    tile.y + 1,
    tile.x + 1,
    tile.forms[0].text,
    tile.forms[0].spokenText,
    tile.forms.slice(1).map(form => form.text).filter(Boolean).join(', '),
    tile.partOfSpeech === 'none' ? null : t(`grammar.partOfSpeech.${tile.partOfSpeech}`),
    tile.targetPageId === null ? null : names.get(tile.targetPageId) ?? null,
    tile.hidden ? t('spreadsheet.yes') : null,
  ]));
  return {name: t('spreadsheet.tiles'), header: true, widths: [24, 8, 10, 28, 28, 28, 16, 24, 10], rows: [titles, ...rows]};
}

/** Cases de la page, ligne par ligne. */
function reading(page: Page): Tile[] {
  return [...page.tiles].sort((a, b) => a.y - b.y || a.x - b.x);
}

function tileText(tile: Tile): string {
  return tile.forms[0].text || (tile.forms[0].spokenText ?? '');
}
