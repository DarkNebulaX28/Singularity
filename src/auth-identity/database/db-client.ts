import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';

export interface SqliteStatementLike {
  run: (...params: unknown[]) => { changes?: number | bigint };
  get: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => unknown[];
}

export interface SqliteDatabaseLike {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatementLike;
  close: () => void;
}

export interface DatabaseHandle {
  filePath: string;
  db: SqliteDatabaseLike | null;
  close: () => void;
}

type DatabaseSyncConstructor = new (location: string) => SqliteDatabaseLike;

let cachedCtor: DatabaseSyncConstructor | null | undefined;

function tryLoadNodeSqlite(): DatabaseSyncConstructor | null {
  if (cachedCtor !== undefined) {
    return cachedCtor;
  }
  try {
    const req = createRequire(import.meta.url);
    const mod = req('node:sqlite') as { DatabaseSync?: DatabaseSyncConstructor };
    cachedCtor = typeof mod?.DatabaseSync === 'function' ? mod.DatabaseSync : null;
  } catch {
    // Electron 34 embeds Node 20.19 without node:sqlite; repositories fall back to JSON cleanly
    cachedCtor = null;
  }
  return cachedCtor;
}

export class DbClient {
  private static readonly instances = new Map<string, DatabaseHandle>();

  static getDatabase(dbPath?: string): DatabaseHandle {
    const DatabaseSync = tryLoadNodeSqlite();

    if (dbPath === ':memory:') {
      const memDb = DatabaseSync ? new DatabaseSync(':memory:') : null;
      let closed = false;
      return {
        filePath: ':memory:',
        db: memDb,
        close: () => {
          if (!closed) {
            closed = true;
            try {
              memDb?.close();
            } catch {
              // Ignore already closed
            }
          }
        }
      };
    }

    const targetPath = path.resolve(
      dbPath || process.env['SINGULARITY_DB_PATH'] || path.join(process.cwd(), 'data', 'singularity.db')
    );

    const existing = this.instances.get(targetPath);
    if (existing) {
      return existing;
    }

    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const sqliteDb = DatabaseSync ? new DatabaseSync(targetPath) : null;
    if (sqliteDb) {
      sqliteDb.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    }

    let closed = false;
    const handle: DatabaseHandle = {
      filePath: targetPath,
      db: sqliteDb,
      close: () => {
        if (!closed) {
          closed = true;
          this.instances.delete(targetPath);
          try {
            sqliteDb?.close();
          } catch {
            // Ignore already closed
          }
        }
      }
    };

    this.instances.set(targetPath, handle);
    return handle;
  }

  static close(dbPath?: string): void {
    if (dbPath) {
      const resolved = path.resolve(dbPath);
      this.instances.get(resolved)?.close();
      return;
    }

    for (const handle of Array.from(this.instances.values())) {
      handle.close();
    }
    this.instances.clear();
  }
}
