import {XlsxCell} from '../../shared/xlsx';
import {FR} from '../i18n/locales/fr';
import {createTile} from '../model/board-editing';
import {Board, Page} from '../model/board.model';
import {createEmptyBoard} from '../model/starter-board';
import {boardSheets} from './board-spreadsheet';

/** Page dont les cases vont de gauche à droite ; « mot>page » ouvre une page. */
function page(id: string, ...labels: string[]): Page {
  return {
    id, name: `Page ${id}`, columns: 10, rows: 5, gap: 0, background: null,
    tiles: labels.map((label, x) => {
      const [text, target] = label.split('>');
      const tile = createTile(x, 0);
      tile.forms[0].text = text;
      tile.targetPageId = target ?? null;
      return tile;
    }),
  };
}

function board(...pages: Page[]): Board {
  return {...createEmptyBoard('p', 'fr'), homePageId: pages[0].id, pages};
}

/** Lignes en texte : une tabulation par niveau, les cellules en gras entre étoiles. */
const lines = (rows: XlsxCell[][]) =>
  rows.map(row => row.map(cell => (cell !== null && typeof cell === 'object' ? `*${cell.text}*` : cell ?? '')).join('\t'));
const sheets = (value: Board) => boardSheets(value, key => FR[key]);

describe('Grille en tableau', () => {
  it('arborescence : un mot par ligne, décalé par niveau ; chaque page une fois, malgré les liens en boucle', () => {
    const [tree] = sheets(board(
      page('a', 'je', 'jeux>b', 'lieux>c'),
      page('b', 'accueil>a', 'balle', 'parc>c'),
      page('c', 'école>d'),
      page('d', 'cour'),
    ));
    // « lieux » est ouvert depuis l'accueil : la page y figure, et non sous « parc », plus profond.
    expect(lines(tree.rows)).toEqual(['je', '*jeux*', '\t*accueil*', '\tballe', '\t*parc*', '*lieux*', '\t*école*', '\t\tcour']);
    expect(tree).toMatchObject({name: 'Arborescence', widths: [24, 24, 24]});
  });

  it('arborescence : pages sans accès à la fin, sous leur nom ; case sans texte ignorée, ou nommée d\'après sa page', () => {
    const [tree] = sheets(board(page('a', '', '>b'), page('b', 'un'), page('seule', 'deux>suite'), page('suite', 'trois')));
    expect(lines(tree.rows)).toEqual(['*Page b*', '\tun', '*Page seule*', '\t*deux*', '\t\ttrois']);
  });

  it('cases : titres, ordre de lecture, formes, nature, page ouverte, case masquée', () => {
    const home = page('a', 'manger', 'jeux>b');
    Object.assign(home.tiles[0], {y: 1, partOfSpeech: 'verb', hidden: true});
    home.tiles[0].forms[0].spokenText = 'je veux manger';
    home.tiles[0].forms.push({text: 'mange', spokenText: null, image: null, grammar: {}}, {text: 'mangeons', spokenText: null, image: null, grammar: {}});
    const tiles = sheets(board(home, page('b')))[1];
    expect(tiles).toMatchObject({name: 'Cases', header: true});
    expect(tiles.rows).toEqual([
      ['Page', 'Ligne', 'Colonne', 'Texte', 'Prononciation', 'Autres formes', 'Nature du mot', 'Ouvre la page', 'Masquée'],
      ['Page a', 1, 2, 'jeux', null, '', null, 'Page b', null],
      ['Page a', 2, 1, 'manger', 'je veux manger', 'mange, mangeons', 'Verbe', null, 'oui'],
    ]);
  });
});
