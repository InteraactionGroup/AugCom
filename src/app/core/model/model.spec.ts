import {Board} from './board.model';
import {BoardFormatError, parseBoard} from './board-validation';
import {createId} from './ids';
import {defaultSettings, normalizeSettings} from './settings.model';
import {createStarterBoard} from './starter-board';

/** Copie profonde modifiable d'une grille (pour fabriquer des cas invalides). */
function clone(board: Board): any {
  return JSON.parse(JSON.stringify(board));
}

/** Message de l'erreur levée par `parseBoard`, ou `null` si la grille est acceptée. */
function rejection(value: unknown): string | null {
  try {
    parseBoard(value);
    return null;
  } catch (error) {
    expect(error).toBeInstanceOf(BoardFormatError);
    return (error as Error).message;
  }
}

describe('createId', () => {
  it('produit des UUID v4 distincts', () => {
    const ids = new Set(Array.from({length: 100}, createId));
    expect(ids.size).toBe(100);
    for (const id of ids) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
  });

  it('fonctionne sans crypto.randomUUID (page en http simple)', () => {
    const original = crypto.randomUUID;
    Object.defineProperty(crypto, 'randomUUID', {value: undefined, configurable: true});
    try {
      expect(createId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', {value: original, configurable: true});
    }
  });
});

describe('Grille de départ', () => {
  it('reprend la grille d\'exemple de la v1, plus la page « Phrases » ; accueil en premier', () => {
    const board = createStarterBoard('profil-1', 'fr');
    expect(board.pages.map(page => page.name)).toStrictEqual(['Accueil', 'Fruits', 'Lieux', 'Dedans', 'Dehors', 'Phrases']);
    expect(board.pages.map(page => page.tiles.length)).toStrictEqual([6, 2, 2, 2, 2, 25]);
    expect(board.homePageId).toBe(board.pages[0].id);
    expect(board.profileId).toBe('profil-1');
  });

  it('les dossiers ouvrent les bonnes pages', () => {
    const board = createStarterBoard('p', 'fr');
    const byName = new Map(board.pages.map(page => [page.id, page.name]));
    const folders = board.pages.flatMap(page => page.tiles)
      .filter(tile => tile.targetPageId)
      .map(tile => `${tile.forms[0].text} → ${byName.get(tile.targetPageId!)}`);
    expect(folders).toStrictEqual(['fruits → Fruits', 'lieux → Lieux', 'phrases → Phrases', 'dedans → Dedans', 'dehors → Dehors']);
  });

  it('existe en anglais', () => {
    const board = createStarterBoard('p', 'en');
    expect(board.name).toBe('Sample board');
    expect(board.pages[0].tiles.map(tile => tile.forms[0].text)).toStrictEqual(['me', 'fruit', 'you', 'places', 'no', 'sentences']);
    expect(parseBoard(clone(board))).toStrictEqual(board);
  });

  it('est valide et sort de la validation à l\'identique', () => {
    const board = createStarterBoard('p', 'fr');
    expect(parseBoard(clone(board))).toStrictEqual(board);
  });

  it('a des identifiants neufs à chaque création', () => {
    const a = createStarterBoard('p', 'fr');
    const b = createStarterBoard('p', 'fr');
    expect(a.id).not.toBe(b.id);
    expect(a.pages[0].tiles[0].id).not.toBe(b.pages[0].tiles[0].id);
  });
});

describe('parseBoard', () => {
  const valid = () => clone(createStarterBoard('p', 'fr'));

  it('retire les propriétés inconnues', () => {
    const board = valid();
    board.extra = 'x';
    board.pages[0].tiles[0].ancien = true;
    const parsed = parseBoard(board) as any;
    expect(parsed.extra).toBeUndefined();
    expect(parsed.pages[0].tiles[0].ancien).toBeUndefined();
  });

  it('accepte une image personnelle et des informations grammaticales', () => {
    const board = valid();
    board.pages[0].tiles[0].forms.push({
      text: 'mangeons', spokenText: null, image: {kind: 'media', mediaId: 'm1'},
      grammar: {person: 'first', number: 'plural', tense: 'present'},
    });
    expect(parseBoard(board).pages[0].tiles[0].forms[1].grammar).toStrictEqual({person: 'first', number: 'plural', tense: 'present'});
  });

  it('refuse ce qui n\'est pas une grille', () => {
    expect(rejection(null)).toBe('grille : objet attendu');
    expect(rejection([])).toBe('grille : objet attendu');
    expect(rejection('texte')).toBe('grille : objet attendu');
  });

  it('version 1 : un dossier ouvre seulement sa page, sauf actions choisies à la main', () => {
    const board = valid();
    board.schemaVersion = 1;
    const folders = board.pages[0].tiles.filter((tile: {targetPageId: string | null}) => tile.targetPageId);
    folders[0].interactions.click = ['display', 'speak'];
    folders[1].interactions.click = ['speak'];
    const parsed = parseBoard(board);
    const click = (id: string) => parsed.pages[0].tiles.find(tile => tile.id === id)!.interactions.click;
    expect(parsed.schemaVersion).toBe(2);
    expect(click(folders[0].id)).toStrictEqual([]);
    expect(click(folders[1].id)).toStrictEqual(['speak']);
    expect(click(board.pages[0].tiles.find((tile: {targetPageId: string | null}) => !tile.targetPageId).id)).toStrictEqual(['display', 'speak']);
  });

  it('refuse une version de schéma plus récente', () => {
    const board = valid();
    board.schemaVersion = 99;
    expect(rejection(board)).toContain('version 99 plus récente');
  });

  it('situe précisément la valeur fautive', () => {
    const board = valid();
    board.pages[1].tiles[0].forms[0].text = 42;
    expect(rejection(board)).toBe('grille.pages[1].tiles[0].forms[0].text : texte attendu');
  });

  it('refuse une case hors de sa page', () => {
    const board = valid();
    board.pages[0].tiles[0].x = 4;
    board.pages[0].tiles[0].width = 2;
    expect(rejection(board)).toContain('case hors de sa page');
  });

  it('refuse deux cases qui se chevauchent', () => {
    const board = valid();
    board.pages[0].tiles[1].x = 0;
    expect(rejection(board)).toContain('chevauche la case 0');
  });

  it('refuse un dossier vers une page inconnue et une page d\'accueil inconnue', () => {
    const folder = valid();
    folder.pages[0].tiles[1].targetPageId = 'absente';
    expect(rejection(folder)).toContain('targetPageId : page inconnue (absente)');
    const home = valid();
    home.homePageId = 'absente';
    expect(rejection(home)).toContain('homePageId : page inconnue');
  });

  it('refuse des identifiants en double', () => {
    const pages = valid();
    pages.pages[1].id = pages.pages[0].id;
    expect(rejection(pages)).toContain('identifiant de page en double');
    const tiles = valid();
    tiles.pages[1].tiles[0].id = tiles.pages[0].tiles[0].id;
    expect(rejection(tiles)).toContain('identifiant de case en double');
  });

  it('refuse une case sans forme, une action inconnue, une couleur invalide', () => {
    const forms = valid();
    forms.pages[0].tiles[0].forms = [];
    expect(rejection(forms)).toContain('au moins une forme attendue');
    const action = valid();
    action.pages[0].tiles[0].interactions.click = ['exploser'];
    expect(rejection(action)).toContain('interactions.click[0]');
    const color = valid();
    color.pages[0].tiles[0].style.background = 'url(javascript:alert(1))';
    expect(rejection(color)).toContain('style.background : couleur attendue');
  });

  it('refuse un chemin d\'image qui sort de la bibliothèque', () => {
    for (const path of ['../secret.png', 'https://exemple.org/a.png', '/etc/passwd', 'a/../../b.png', 'data:image/png;base64,AAA']) {
      const board = valid();
      board.pages[0].tiles[0].forms[0].image.path = path;
      expect(rejection(board)).toContain('chemin relatif dans la bibliothèque attendu');
    }
  });

  it('refuse une page trop grande et une grille sans page', () => {
    const big = valid();
    big.pages[0].columns = 41;
    expect(rejection(big)).toContain('pages[0].columns : entier entre 1 et 40');
    const empty = valid();
    empty.pages = [];
    expect(rejection(empty)).toContain('au moins une page attendue');
  });
});

describe('Réglages', () => {
  it('normalizeSettings(undefined) donne les réglages par défaut', () => {
    expect(normalizeSettings(undefined)).toStrictEqual(defaultSettings());
  });

  it('garde les valeurs valides', () => {
    const settings = defaultSettings('en');
    settings.selection.longPressMs = 1500;
    settings.speech.voices = {fr: 'Google français', en: null};
    settings.display.tileContent = 'textOnly';
    expect(normalizeSettings(JSON.parse(JSON.stringify(settings)))).toStrictEqual(settings);
  });

  it('ramène les nombres dans leurs limites et remplace les valeurs invalides', () => {
    const settings = normalizeSettings({
      language: 'de',
      selection: {longPressMs: 50, doubleClickMs: 'vite', dwellEnabled: true},
      speech: {volume: 3, rate: -1, pitch: Number.NaN, voices: {fr: '', en: 42, de: 'x'}},
      display: {tileContent: 'video', fontSizePx: 4, tileBackground: 'rgb(1,2,3)'},
      palettes: [{name: 'Ma palette', colors: ['#ff0000', 'pas une couleur', null]}, {name: 3}],
    });
    expect(settings.language).toBe('fr');
    expect(settings.selection).toStrictEqual({longPressMs: 100, doubleClickMs: 300});
    expect(settings.speech).toStrictEqual({voices: {fr: null, en: null}, volume: 1, rate: 0.1, pitch: 1});
    expect(settings.display.tileContent).toBe('imageAndText');
    expect(settings.display.fontSizePx).toBe(8);
    expect(settings.display.tileBackground).toBeNull();
    expect(settings.palettes).toStrictEqual([{name: 'Ma palette', colors: ['#ff0000', null, null]}]);
  });

  it('thème : valeur connue gardée, inconnue ou « system » remplacée par « light », ancien « contrast » converti ; couleurs de case invalides → couleurs du thème', () => {
    expect(normalizeSettings({display: {theme: 'dark'}}).display).toMatchObject({theme: 'dark', highContrast: false});
    expect(normalizeSettings({display: {theme: 'contrast'}}).display).toMatchObject({theme: 'dark', highContrast: true});
    for (const theme of ['system', 'rose']) {
      expect(normalizeSettings({display: {theme}}).display).toMatchObject({theme: 'light', highContrast: false});
    }
    expect(normalizeSettings({display: {tileBorder: '#ff0000', tileText: 'expression(1)'}}).display)
      .toStrictEqual({...defaultSettings().display, tileBorder: '#ff0000', tileText: null});
  });

  it('les palettes par défaut sont des copies indépendantes', () => {
    const a = defaultSettings();
    a.palettes[0].colors[0] = '#123456';
    expect(defaultSettings().palettes[0].colors[0]).toBe('#ffffff');
  });
});
