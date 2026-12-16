/** Partie de sql.js utilisée par AugCom (la bibliothèque est livrée sans types). */
declare module 'sql.js' {
  export type SqlValue = number | string | Uint8Array | null;

  export interface Statement {
    bind(values: SqlValue[]): boolean;
    step(): boolean;
    getAsObject(): Record<string, SqlValue>;
    free(): boolean;
  }

  export interface Database {
    prepare(sql: string): Statement;
    run(sql: string, params?: SqlValue[]): Database;
    export(): Uint8Array<ArrayBuffer>;
    close(): void;
  }

  export interface SqlJs {
    Database: new (data?: Uint8Array) => Database;
  }

  export default function initSqlJs(options?: {wasmBinary?: ArrayBuffer}): Promise<SqlJs>;
}
