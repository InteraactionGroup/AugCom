import {TranslatableError} from '../i18n/translatable-error';
import type {TranslationKey} from '../i18n/locales/fr';
import type {TranslationParams} from '../i18n/interpolate';
import {
  Board,
  BOARD_SCHEMA_VERSION,
  GENDERS,
  Grammar,
  ImageRef,
  INTERACTIONS,
  Interactions,
  interactionsFor,
  NUMBERS,
  Page,
  PARTS_OF_SPEECH,
  PERSONS,
  Tile,
  TILE_ACTIONS,
  TileAction,
  TileStyle,
  WordForm,
} from './board.model';
import {isColor} from './settings.model';

/** Limites d'une page (au-delà, la grille est refusée). */
export const PAGE_LIMITS = {maxColumns: 40, maxRows: 40, maxGap: 100} as const;

/**
 * Erreur de format d'une grille. `path` situe la valeur fautive
 * (ex. `pages[1].tiles[3].forms[0].text`), la clé de traduction dit ce qui est attendu.
 */
export class BoardFormatError extends TranslatableError {
  constructor(path: string, key: TranslationKey, params: TranslationParams = {}) {
    super(key, params, path);
    this.name = 'BoardFormatError';
  }
}

/**
 * Vérifie entièrement une grille venue de l'extérieur (fichier importé, base) et la renvoie
 * sous forme typée, sans propriété inconnue. Rien n'est corrigé en silence : la moindre
 * incohérence lève une {@link BoardFormatError}.
 *
 * Contrôles de cohérence : identifiants uniques (pages, cases), page d'accueil existante,
 * dossiers pointant vers une page de la grille, cases à l'intérieur de leur page et sans
 * chevauchement, au moins une forme par case.
 */
export function parseBoard(value: unknown, path = 'grille'): Board {
  const source = record(value, path);
  const schemaVersion = integer(source['schemaVersion'], `${path}.schemaVersion`, 1);
  if (schemaVersion > BOARD_SCHEMA_VERSION) {
    throw new BoardFormatError(`${path}.schemaVersion`,
      'validation.tooRecent', {version: schemaVersion, supported: BOARD_SCHEMA_VERSION});
  }
  const pages = array(source['pages'], `${path}.pages`).map((page, i) => parsePage(page, `${path}.pages[${i}]`));
  if (pages.length === 0) {
    throw new BoardFormatError(`${path}.pages`, 'validation.pages');
  }
  if (schemaVersion < 2) {
    // Version 1 : les dossiers ajoutaient leur nom à la phrase, faute d'un autre réglage par défaut.
    for (const tile of pages.flatMap(page => page.tiles)) {
      if (tile.targetPageId) tile.interactions = interactionsFor(true, tile.interactions);
    }
  }
  const metadata = record(source['metadata'], `${path}.metadata`);
  const board: Board = {
    id: text(source['id'], `${path}.id`),
    schemaVersion: BOARD_SCHEMA_VERSION,
    profileId: text(source['profileId'], `${path}.profileId`),
    name: text(source['name'], `${path}.name`),
    createdAt: date(source['createdAt'], `${path}.createdAt`),
    updatedAt: date(source['updatedAt'], `${path}.updatedAt`),
    homePageId: text(source['homePageId'], `${path}.homePageId`),
    pages,
    metadata: {
      author: string(metadata['author'], `${path}.metadata.author`),
      license: string(metadata['license'], `${path}.metadata.license`),
      libraries: array(metadata['libraries'], `${path}.metadata.libraries`)
        .map((library, i) => text(library, `${path}.metadata.libraries[${i}]`)),
    },
  };
  checkConsistency(board, path);
  return board;
}

function parsePage(value: unknown, path: string): Page {
  const source = record(value, path);
  const page: Page = {
    id: text(source['id'], `${path}.id`),
    name: string(source['name'], `${path}.name`),
    columns: integer(source['columns'], `${path}.columns`, 1, PAGE_LIMITS.maxColumns),
    rows: integer(source['rows'], `${path}.rows`, 1, PAGE_LIMITS.maxRows),
    gap: integer(source['gap'], `${path}.gap`, 0, PAGE_LIMITS.maxGap),
    background: nullable(source['background'], `${path}.background`, colorValue),
    tiles: [],
  };
  page.tiles = array(source['tiles'], `${path}.tiles`).map((tile, i) => parseTile(tile, `${path}.tiles[${i}]`, page));
  return page;
}

function parseTile(value: unknown, path: string, page: Page): Tile {
  const source = record(value, path);
  const tile: Tile = {
    id: text(source['id'], `${path}.id`),
    x: integer(source['x'], `${path}.x`, 0, page.columns - 1),
    y: integer(source['y'], `${path}.y`, 0, page.rows - 1),
    width: integer(source['width'], `${path}.width`, 1, page.columns),
    height: integer(source['height'], `${path}.height`, 1, page.rows),
    targetPageId: nullable(source['targetPageId'], `${path}.targetPageId`, text),
    partOfSpeech: oneOf(source['partOfSpeech'], PARTS_OF_SPEECH, `${path}.partOfSpeech`),
    hidden: boolean(source['hidden'], `${path}.hidden`),
    forms: array(source['forms'], `${path}.forms`).map((form, i) => parseForm(form, `${path}.forms[${i}]`)),
    style: parseStyle(source['style'], `${path}.style`),
    interactions: parseInteractions(source['interactions'], `${path}.interactions`),
  };
  if (tile.x + tile.width > page.columns || tile.y + tile.height > page.rows) {
    throw new BoardFormatError(path, 'validation.outside', {columns: page.columns, rows: page.rows});
  }
  if (tile.forms.length === 0) {
    throw new BoardFormatError(`${path}.forms`, 'validation.forms');
  }
  return tile;
}

function parseForm(value: unknown, path: string): WordForm {
  const source = record(value, path);
  return {
    text: string(source['text'], `${path}.text`),
    spokenText: nullable(source['spokenText'], `${path}.spokenText`, string),
    image: nullable(source['image'], `${path}.image`, parseImage),
    grammar: parseGrammar(source['grammar'], `${path}.grammar`),
  };
}

function parseImage(value: unknown, path: string): ImageRef {
  const source = record(value, path);
  if (source['kind'] === 'library') {
    return {
      kind: 'library',
      library: text(source['library'], `${path}.library`),
      path: relativePath(source['path'], `${path}.path`),
    };
  }
  if (source['kind'] === 'media') {
    return {kind: 'media', mediaId: text(source['mediaId'], `${path}.mediaId`)};
  }
  throw new BoardFormatError(`${path}.kind`, 'validation.imageKind');
}

function parseGrammar(value: unknown, path: string): Grammar {
  const source = record(value, path);
  const grammar: Grammar = {};
  if (source['person'] !== undefined) grammar.person = oneOf(source['person'], PERSONS, `${path}.person`);
  if (source['number'] !== undefined) grammar.number = oneOf(source['number'], NUMBERS, `${path}.number`);
  if (source['gender'] !== undefined) grammar.gender = oneOf(source['gender'], GENDERS, `${path}.gender`);
  if (source['tense'] !== undefined) grammar.tense = text(source['tense'], `${path}.tense`);
  return grammar;
}

function parseStyle(value: unknown, path: string): TileStyle {
  const source = record(value, path);
  return {
    background: nullable(source['background'], `${path}.background`, colorValue),
    border: nullable(source['border'], `${path}.border`, colorValue),
    text: nullable(source['text'], `${path}.text`, colorValue),
  };
}

function parseInteractions(value: unknown, path: string): Interactions {
  const source = record(value, path);
  const result = {} as Interactions;
  for (const kind of INTERACTIONS) {
    const actions = array(source[kind], `${path}.${kind}`)
      .map((action, i) => oneOf(action, TILE_ACTIONS, `${path}.${kind}[${i}]`) as TileAction);
    result[kind] = actions;
  }
  return result;
}

function checkConsistency(board: Board, path: string): void {
  const pageIds = new Set<string>();
  const tileIds = new Set<string>();
  board.pages.forEach((page, p) => {
    if (pageIds.has(page.id)) {
      throw new BoardFormatError(`${path}.pages[${p}].id`, 'validation.duplicatePage', {id: page.id});
    }
    pageIds.add(page.id);
    const occupied = new Map<string, number>();
    page.tiles.forEach((tile, t) => {
      const tilePath = `${path}.pages[${p}].tiles[${t}]`;
      if (tileIds.has(tile.id)) {
        throw new BoardFormatError(`${tilePath}.id`, 'validation.duplicateTile', {id: tile.id});
      }
      tileIds.add(tile.id);
      for (let x = tile.x; x < tile.x + tile.width; x++) {
        for (let y = tile.y; y < tile.y + tile.height; y++) {
          const other = occupied.get(`${x},${y}`);
          if (other !== undefined) {
            throw new BoardFormatError(tilePath, 'validation.overlap', {other, column: x + 1, row: y + 1});
          }
          occupied.set(`${x},${y}`, t);
        }
      }
    });
  });
  if (!pageIds.has(board.homePageId)) {
    throw new BoardFormatError(`${path}.homePageId`, 'validation.unknownPage', {id: board.homePageId});
  }
  board.pages.forEach((page, p) => page.tiles.forEach((tile, t) => {
    if (tile.targetPageId !== null && !pageIds.has(tile.targetPageId)) {
      throw new BoardFormatError(`${path}.pages[${p}].tiles[${t}].targetPageId`, 'validation.unknownPage', {id: tile.targetPageId});
    }
  }));
}

// ─── Lecture des valeurs élémentaires ─────────────────────────────────────────

function record(value: unknown, path: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new BoardFormatError(path, 'validation.object');
  }
  return value as Record<string, unknown>;
}

function array(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new BoardFormatError(path, 'validation.array');
  }
  return value;
}

function string(value: unknown, path: string): string {
  if (typeof value !== 'string') {
    throw new BoardFormatError(path, 'validation.text');
  }
  return value;
}

/** Texte non vide. */
function text(value: unknown, path: string): string {
  const result = string(value, path);
  if (!result.trim()) {
    throw new BoardFormatError(path, 'validation.nonEmpty');
  }
  return result;
}

function boolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') {
    throw new BoardFormatError(path, 'validation.boolean');
  }
  return value;
}

function integer(value: unknown, path: string, min: number, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new BoardFormatError(path, 'validation.integer', {min, max});
  }
  return value;
}

function date(value: unknown, path: string): string {
  const result = text(value, path);
  if (Number.isNaN(Date.parse(result))) {
    throw new BoardFormatError(path, 'validation.date');
  }
  return result;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], path: string): T {
  if (!allowed.includes(value as T)) {
    throw new BoardFormatError(path, 'validation.oneOf', {values: allowed.join(', ')});
  }
  return value as T;
}

function colorValue(value: unknown, path: string): string {
  if (!isColor(value)) {
    throw new BoardFormatError(path, 'validation.color');
  }
  return value;
}

/** Chemin relatif sans remontée (`..`) ni adresse absolue : il désigne un fichier du paquet de pictogrammes. */
function relativePath(value: unknown, path: string): string {
  const result = text(value, path);
  if (/^[a-z][a-z0-9+.-]*:/i.test(result) || result.startsWith('/') || result.startsWith('\\')
    || result.split(/[\\/]/).includes('..')) {
    throw new BoardFormatError(path, 'validation.libraryPath');
  }
  return result;
}

function nullable<T>(value: unknown, path: string, parse: (value: unknown, path: string) => T): T | null {
  return value === null ? null : parse(value, path);
}
