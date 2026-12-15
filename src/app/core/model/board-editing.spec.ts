import {contrastRatio, toHexColor} from '../../shared/color';
import {canPlace, countFolders, createPage, createTile, deletePage, duplicateTile, freeCells, minimumSize, moveTile, putTile} from './board-editing';
import {Page} from './board.model';
import {parseBoard} from './board-validation';
import {createStarterBoard} from './starter-board';

describe('Modification des cases d\'une page', () => {
  /** 3 × 2 : a en (0,0), b en (1,0), large sur (0,1)-(1,1) ; libres : (2,0) et (2,1). */
  function page(): Page {
    return {
      id: 'p', name: 'P', columns: 3, rows: 2, gap: 0, background: null,
      tiles: [
        {...createTile(0, 0), id: 'a'},
        {...createTile(1, 0), id: 'b'},
        {...createTile(0, 1), id: 'large', width: 2},
      ],
    };
  }
  const position = (p: Page, id: string) => {
    const tile = p.tiles.find(item => item.id === id)!;
    return [tile.x, tile.y];
  };

  it('places libres et place suffisante', () => {
    expect(freeCells(page())).toStrictEqual([{x: 2, y: 0}, {x: 2, y: 1}]);
    expect(canPlace(page(), {x: 2, y: 0, width: 1, height: 2})).toBe(true);
    expect(canPlace(page(), {x: 2, y: 0, width: 2, height: 1})).toBe(false);
    expect(canPlace(page(), {x: 1, y: 0, width: 2, height: 1})).toBe(false);
    expect(canPlace(page(), {x: 1, y: 0, width: 2, height: 1}, ['b'])).toBe(true);
    expect(canPlace(page(), {x: 2, y: 0, width: 0, height: 1})).toBe(false);
  });

  it('déplace vers une place libre, y compris en recouvrant son ancienne place', () => {
    const p = page();
    expect(moveTile(p, 'a', 2, 0)).toBe(true);
    expect(position(p, 'a')).toStrictEqual([2, 0]);
    expect(moveTile(p, 'large', 1, 1)).toBe(true);
    expect(position(p, 'large')).toStrictEqual([1, 1]);
  });

  it('échange deux cases de même taille, refuse sinon sans rien changer', () => {
    const p = page();
    expect(moveTile(p, 'a', 1, 0)).toBe(true);
    expect([position(p, 'a'), position(p, 'b')]).toStrictEqual([[1, 0], [0, 0]]);
    const before = structuredClone(p);
    expect(moveTile(p, 'a', 0, 1)).toBe(false);
    expect(moveTile(p, 'large', 2, 1)).toBe(false);
    expect(p).toStrictEqual(before);
  });

  it('duplique à la première place assez grande, ou renvoie null', () => {
    const p = page();
    expect(duplicateTile(p, 'large')).toBeNull();
    const copy = duplicateTile(p, 'a')!;
    expect([copy.x, copy.y]).toStrictEqual([2, 0]);
    expect(copy.id).not.toBe('a');
    expect(p.tiles).toHaveLength(4);
  });

  it('ajoute puis remplace une case et note sa bibliothèque ; la grille reste valide', () => {
    const board = createStarterBoard('profil', 'fr');
    const home = board.pages[0];
    const tile = createTile(3, 0);
    tile.forms[0] = {text: 'chat', spokenText: null, image: {kind: 'library', library: 'essai', path: 'chat.svg'}, grammar: {}};
    putTile(board, home.id, tile);
    putTile(board, home.id, {...tile, x: 4});
    expect(home.tiles).toHaveLength(6);
    expect(board.metadata.libraries).toStrictEqual(['mulberry-symbols', 'essai']);
    expect(parseBoard(board)).toStrictEqual(board);
  });

  it('pages : création sur le modèle d\'une autre, taille minimale, suppression et dossiers', () => {
    const board = createStarterBoard('profil', 'fr');
    const [home, fruits] = board.pages;
    expect(createPage('Jeux', fruits)).toMatchObject({name: 'Jeux', columns: 5, rows: 2, gap: 5, tiles: []});
    expect(minimumSize(home)).toStrictEqual({columns: 3, rows: 2});
    expect(minimumSize(createPage('Vide', home))).toStrictEqual({columns: 1, rows: 1});
    expect(countFolders(board, fruits.id)).toBe(1);
    expect(deletePage(board, home.id)).toBe(false);
    expect(deletePage(board, fruits.id)).toBe(true);
    expect(board.pages).toHaveLength(4);
    expect(home.tiles.find(tile => tile.forms[0].text === 'fruits')!.targetPageId).toBeNull();
    expect(parseBoard(board)).toStrictEqual(board);
  });

  it('couleurs : conversion en #rrggbb et contraste WCAG', () => {
    expect(toHexColor('red')).toBe('#ff0000');
    expect(toHexColor('#abc')).toBe('#aabbcc');
    expect(toHexColor('#11223380')).toBe('#112233');
    expect(contrastRatio('#000', 'white')).toBeCloseTo(21);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
});
