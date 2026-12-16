import type {Database, SqlValue} from 'sql.js';
import {TranslatableError} from '../i18n/translatable-error';
import {hasTable} from './sqlite';

/**
 * Lecture d'un fichier TD Snap (`.sps` : ensemble de pages ; `.spb` : une page ou un petit
 * groupe de pages), qui est une base SQLite. Ce module ne fait que lire ; la conversion en
 * grille est dans `snap-converter.ts`.
 */

/** Une ligne d'une table, telle qu'enregistrée. */
export type SnapRow = Record<string, SqlValue>;

export interface SnapSource {
  properties: SnapRow;
  pages: SnapRow[];
  layouts: SnapRow[];
  placements: SnapRow[];
  elements: SnapRow[];
  buttons: SnapRow[];
  commands: SnapRow[];
  links: SnapRow[];
  /** Images PNG, JPEG… ajoutées par l'auteur du fichier, par `PageSetData.Id`. */
  images: Map<number, Uint8Array<ArrayBuffer>>;
}

const REQUIRED = ['PageSetProperties', 'Page', 'PageLayout', 'ElementPlacement', 'ElementReference', 'Button'];

/** Lit les tables utiles. Les colonnes varient d'une version de Snap à l'autre : elles sont toutes lues. */
export function readSnapDatabase(db: Database): SnapSource {
  if (!REQUIRED.every(table => hasTable(db, table))) {
    throw new TranslatableError('snap.error.notSnap');
  }
  const optional = (table: string) => (hasTable(db, table) ? rows(db, `SELECT * FROM ${table}`) : []);
  const properties = rows(db, 'SELECT * FROM PageSetProperties')[0];
  if (!properties) throw new TranslatableError('snap.error.notSnap');
  const images = new Map<number, Uint8Array<ArrayBuffer>>();
  if (hasTable(db, 'PageSetData')) {
    // « SYM: » : symboles SymbolStix, propriétaires, non repris ; « SND: » : sons.
    for (const row of rows(db, 'SELECT Id, Data FROM PageSetData WHERE Identifier LIKE \'IMG:%\'')) {
      if (row['Data'] instanceof Uint8Array) images.set(Number(row['Id']), new Uint8Array(row['Data']));
    }
  }
  return {
    properties,
    pages: rows(db, 'SELECT * FROM Page ORDER BY Id'),
    layouts: rows(db, 'SELECT * FROM PageLayout ORDER BY Id'),
    placements: rows(db, 'SELECT * FROM ElementPlacement ORDER BY Id'),
    elements: rows(db, 'SELECT * FROM ElementReference'),
    buttons: rows(db, 'SELECT * FROM Button'),
    commands: optional('CommandSequence'),
    links: optional('ButtonPageLink'),
    images,
  };
}

function rows(db: Database, sql: string): SnapRow[] {
  const statement = db.prepare(sql);
  try {
    const result: SnapRow[] = [];
    while (statement.step()) result.push(statement.getAsObject());
    return result;
  } finally {
    statement.free();
  }
}
