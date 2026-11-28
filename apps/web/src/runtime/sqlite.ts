/**
 * SQLite (WASM) in the worker, loaded on first use, seeded with the sample shop.
 */
import type { SqlAdapter } from "@mcp-studio/core";
import initSqlJs, { type Database, type SqlValue } from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { shopSeedSql } from "./shopData";

const MAX_ROWS = 200;

let dbPromise: Promise<Database> | null = null;

function open(): Promise<Database> {
  dbPromise ??= initSqlJs({ locateFile: () => wasmUrl }).then((SQL) => {
    const db = new SQL.Database();
    db.exec(shopSeedSql());
    return db;
  });
  return dbPromise;
}

export function resetDatabase() {
  dbPromise?.then((db) => db.close()).catch(() => undefined);
  dbPromise = null;
}

export const sqliteAdapter: SqlAdapter = {
  async query(sql, params, options) {
    const db = await open();
    const readOnly = options?.readOnly ?? true;
    // Defence in depth: read-only tools run inside a savepoint that is always rolled back.
    if (readOnly) db.exec("SAVEPOINT studio_read_only");
    try {
      const statement = db.prepare(sql);
      try {
        statement.bind(params.map((p) => (p === undefined ? null : typeof p === "boolean" ? Number(p) : (p as SqlValue))));
        const rows: Record<string, unknown>[] = [];
        while (statement.step()) {
          if (rows.length >= MAX_ROWS) break;
          rows.push(statement.getAsObject());
        }
        return { rows, columns: statement.getColumnNames(), changes: db.getRowsModified() };
      } finally {
        statement.free();
      }
    } finally {
      if (readOnly) db.exec("ROLLBACK TO studio_read_only; RELEASE studio_read_only;");
    }
  },
};
