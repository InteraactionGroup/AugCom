import {defaultInteractions, defaultTileStyle, Tile} from '../../core/model/board.model';
import {nextTile, readingOrder} from './tile-navigation';

function tile(id: string, x: number, y: number, width = 1, height = 1): Tile {
  return {
    id, x, y, width, height, targetPageId: null, partOfSpeech: 'none', hidden: false,
    forms: [{text: id, spokenText: null, image: null, grammar: {}}], style: defaultTileStyle(), interactions: defaultInteractions(),
  };
}

/**
 *   colonnes : 0  1  2
 *   ligne 0  : a  b  b      (b occupe 2 colonnes)
 *   ligne 1  : c  .  d
 *   ligne 2  : e  e  e      (e occupe toute la ligne)
 */
const a = tile('a', 0, 0);
const b = tile('b', 1, 0, 2);
const c = tile('c', 0, 1);
const d = tile('d', 2, 1);
const e = tile('e', 0, 2, 3);
const tiles = [e, d, b, c, a];

const move = (from: Tile, key: string) => nextTile(tiles, from, key)?.id ?? nextTile(tiles, from, key);

describe('Navigation au clavier dans la grille', () => {
  it('ordre de lecture : ligne puis colonne, quel que soit l\'ordre des données', () => {
    expect(readingOrder(tiles).map(t => t.id)).toStrictEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('flèches gauche et droite : case voisine sur la même ligne', () => {
    expect(move(a, 'ArrowRight')).toBe('b');
    expect(move(b, 'ArrowLeft')).toBe('a');
    expect(move(c, 'ArrowRight')).toBe('d');
  });

  it('flèches haut et bas : tient compte des cases de plusieurs colonnes', () => {
    expect(move(a, 'ArrowDown')).toBe('c');
    expect(move(b, 'ArrowDown')).toBe('d');
    expect(move(d, 'ArrowUp')).toBe('b');
    expect(move(c, 'ArrowDown')).toBe('e');
    expect(move(e, 'ArrowUp')).toBe('c');
  });

  it('bord de la grille : touche prise en charge mais aucune case (pas de bouclage)', () => {
    expect(nextTile(tiles, a, 'ArrowLeft')).toBeNull();
    expect(nextTile(tiles, a, 'ArrowUp')).toBeNull();
    expect(nextTile(tiles, e, 'ArrowDown')).toBeNull();
  });

  it('Début et Fin : première et dernière case ; autre touche : non prise en charge', () => {
    expect(move(d, 'Home')).toBe('a');
    expect(move(a, 'End')).toBe('e');
    expect(nextTile(tiles, a, 'Enter')).toBeUndefined();
    expect(nextTile(tiles, a, 'a')).toBeUndefined();
  });
});
