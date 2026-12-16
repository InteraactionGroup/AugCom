import {TestBed} from '@angular/core/testing';
import {parseBoard} from '../model/board-validation';
import {PictogramMatch} from '../pictograms/pictogram-search';
import {PictogramService} from '../pictograms/pictogram.service';
import {WordBoardRequest, WordBoardService} from './word-board.service';
import {gridSize, imageWords, parseWords} from './word-list';

describe('Générateur de grille : mots et taille', () => {
  it('sépare les mots par ligne, virgule ou point-virgule, sinon par espace', () => {
    expect(parseWords('pomme de terre\n\n banane \r\nkiwi')).toStrictEqual(['pomme de terre', 'banane', 'kiwi']);
    expect(parseWords('pomme, pomme de  terre; l\'eau,')).toStrictEqual(['pomme', 'pomme de terre', 'l\'eau']);
    expect(parseWords(' je veux  manger ')).toStrictEqual(['je', 'veux', 'manger']);
    expect(parseWords('- pain\n• lait\n* eau')).toStrictEqual(['pain', 'lait', 'eau']);
    expect(parseWords('arc-en-ciel, ?, 10')).toStrictEqual(['arc-en-ciel', '10']);
    expect(parseWords(' \n ')).toStrictEqual([]);
  });

  it('calcule le quadrillage, ou complète celui demandé', () => {
    expect([1, 2, 6, 12, 13].map(count => gridSize(count, null, null))).toStrictEqual([
      {columns: 1, rows: 1}, {columns: 2, rows: 1}, {columns: 3, rows: 2}, {columns: 4, rows: 3}, {columns: 5, rows: 3},
    ]);
    expect(gridSize(7, 3, null)).toStrictEqual({columns: 3, rows: 3});
    expect(gridSize(7, null, 2)).toStrictEqual({columns: 4, rows: 2});
    expect(gridSize(2, 5, 4)).toStrictEqual({columns: 5, rows: 4});
    expect(gridSize(1600, null, null)).toStrictEqual({columns: 40, rows: 40});
  });

  it('refuse un quadrillage trop petit, trop grand ou impossible', () => {
    const sizes = [[7, 3, 2], [41, 1, null], [2, 41, null], [2, 0, null], [2, null, 0], [2, 1.5, null], [0, null, null], [1601, null, null]] as const;
    expect(sizes.filter(([count, columns, rows]) => gridSize(count, columns, rows) !== null)).toStrictEqual([]);
  });

  it('cherche aussi l\'image sans article et au singulier', () => {
    expect(imageWords('les pommes', 'fr')).toStrictEqual(['les pommes', 'pommes', 'pomme']);
    expect(imageWords('l\'eau', 'fr')).toStrictEqual(['l\'eau', 'eau']);
    expect(imageWords('gâteaux', 'fr')).toStrictEqual(['gâteaux', 'gâteau']);
    expect(imageWords('lait', 'fr')).toStrictEqual(['lait']);
    expect(imageWords('the apples', 'en')).toStrictEqual(['the apples', 'apples', 'apple']);
  });
});

describe('Générateur de grille : création', () => {
  const image = (path: string): PictogramMatch => ({library: 'essai', path, keyword: path, score: 0});
  const match = vi.fn();
  const request: WordBoardRequest = {
    profileId: 'p', name: 'Goûter', language: 'fr', words: ['les pommes', 'mange', 'zut'], size: {columns: 2, rows: 2}, library: 'essai',
  };

  beforeEach(() => {
    match.mockReset();
    TestBed.configureTestingModule({providers: [{provide: PictogramService, useValue: {match}}]});
  });

  it('une case par mot, dans l\'ordre, avec son pictogramme', async () => {
    match.mockResolvedValue({words: new Map([['pomme', image('pomme.svg')]]), verbs: new Map([['mange', image('manger.svg')]])});
    const {board, found} = await TestBed.inject(WordBoardService).create(request);
    expect(found).toBe(2);
    expect(match).toHaveBeenCalledWith(['les pommes', 'pommes', 'pomme', 'mange', 'zut'], 'fr', 'essai');
    expect(board).toMatchObject({name: 'Goûter', profileId: 'p', metadata: {libraries: ['essai']}});
    expect(board.pages[0]).toMatchObject({columns: 2, rows: 2});
    expect(board.pages[0].tiles.map(({x, y, forms}) => [x, y, forms[0].text, forms[0].image])).toStrictEqual([
      [0, 0, 'les pommes', {kind: 'library', library: 'essai', path: 'pomme.svg'}],
      [1, 0, 'mange', {kind: 'library', library: 'essai', path: 'manger.svg'}],
      [0, 1, 'zut', null],
    ]);
    expect(() => parseBoard(board)).not.toThrow();
  });

  it('pictogrammes illisibles : la grille est créée avec le texte seul', async () => {
    match.mockRejectedValue(new Error('hors ligne'));
    const {board, found} = await TestBed.inject(WordBoardService).create(request);
    expect([found, board.pages[0].tiles.length]).toStrictEqual([0, 3]);
  });
});
