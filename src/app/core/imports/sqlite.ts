import type {Database, SqlJs} from 'sql.js';

/** Moteur SQLite copié par le build (`angular.json`), à côté de l'application. */
const WASM_PATH = 'sqljs/sql-wasm-browser.wasm';

let engine: Promise<SqlJs> | undefined;

/**
 * Moteur SQLite (sql.js), chargé à la première demande seulement. Le fichier WebAssembly est
 * lu ici, et non par sql.js, pour ne pas dépendre du type MIME annoncé par le serveur.
 */
export function loadSqlite(baseUri: string): Promise<SqlJs> {
  if (!engine) {
    engine = Promise.all([import('sql.js'), fetch(new URL(WASM_PATH, baseUri))]).then(async ([module, response]) => {
      if (!response.ok) throw new Error(`${WASM_PATH} : ${response.status}`);
      return module.default({wasmBinary: await response.arrayBuffer()});
    });
    engine.catch(() => engine = undefined);
  }
  return engine;
}

/** Les bases SQLite commencent toutes par ce texte. */
export async function isSqliteFile(file: Blob): Promise<boolean> {
  return (await file.slice(0, 15).text()) === 'SQLite format 3';
}

export function hasTable(db: Database, name: string): boolean {
  const statement = db.prepare('SELECT 1 FROM sqlite_master WHERE type = \'table\' AND name = ?');
  try {
    statement.bind([name]);
    return statement.step();
  } finally {
    statement.free();
  }
}
