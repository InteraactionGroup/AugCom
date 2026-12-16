import {createTile} from '../model/board-editing';
import {Tile} from '../model/board.model';
import {PictogramMatch} from '../pictograms/pictogram-search';
import {verbColors, wordImage, WordMatches} from './word-image';

const GREEN = '#2ef085';
const WHITE = '#ffffff';

const image = (path: string): PictogramMatch => ({library: 'essai', path, keyword: path, score: 0});
const matches: WordMatches = {
  words: new Map([['bois', image('materiau')], ['vent', image('vent')], ['rire', image('rire')]]),
  verbs: new Map([['bois', image('boire')], ['mange', image('manger')], ['raie', image('rayer')], ['veux', image('vouloir')], ['vais', image('aller')]]),
};

function tiles(background: string | null, ...labels: string[]): Tile[] {
  return labels.map(label => {
    const tile = createTile(0, 0);
    tile.forms[0].text = label;
    tile.style.background = background;
    return tile;
  });
}

describe('Image d\'un mot importé', () => {
  it('couleur des verbes : au moins cinq verbes différents et la moitié des mots, infinitifs compris', () => {
    const verbs = tiles(GREEN, 'mange', 'veux', 'vais', 'bois', 'dormir', 'besoin', 'mange');
    const nouns = tiles(WHITE, 'mange', 'veux', 'vais', 'bois', 'dormir', 'vent', 'lune', 'eau', 'pain', 'sel', 'roi');
    expect(verbColors([...verbs, ...nouns, ...tiles(null, 'mange')], matches.verbs)).toEqual(new Set([GREEN]));
    expect(verbColors(tiles(GREEN, 'mange', 'mange', 'mange', 'veux', 'vais'), matches.verbs)).toEqual(new Set());
  });

  it('grille avec une couleur de verbes : l\'infinitif seulement sur cette couleur', () => {
    const path = (word: string, background: string | null) => wordImage([word], background, matches, new Set([GREEN]))?.path;
    expect([path('bois', GREEN), path('bois', WHITE), path('bois', null)]).toEqual(['boire', 'materiau', 'materiau']);
    expect([path('raie', WHITE), path('mange', GREEN), path('rire', GREEN)]).toEqual([undefined, 'manger', 'rire']);
  });

  it('grille sans couleur de verbes : un mot ambigu reste sans image', () => {
    const path = (...words: string[]) => wordImage(words, WHITE, matches, new Set())?.path;
    expect([path('bois'), path('mange'), path('vent'), path('vent (3)', 'vent'), path('inconnu')]).toEqual([undefined, 'manger', 'vent', 'vent', undefined]);
  });
});
