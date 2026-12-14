import { randomUUID } from 'node:crypto';
import { DbClient, type DatabaseHandle, type SqliteDatabaseLike } from '../database/db-client.js';

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorUsername: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
  ip?: string;
  createdAt: string;
}

export type CreateAuditLogInput = Omit<AuditLogEntry, 'id' | 'createdAt'>;

interface AuditRow {
  id: string;
  actor_id: string;
  actor_username: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: string | null;
  ip: string | null;
  created_at: string;
}

export class AuditLogRepository {
  private readonly db: SqliteDatabaseLike | null;
  private readonly memoryLogs: AuditLogEntry[] = [];
  private schemaInitialized = false;

  constructor(dbOrPath?: DatabaseHandle | SqliteDatabaseLike | string) {
    if (dbOrPath && typeof dbOrPath === 'object' && 'db' in dbOrPath) {
      this.db = dbOrPath.db;
    } else if (dbOrPath && typeof dbOrPath === 'object' && typeof (dbOrPath as SqliteDatabaseLike).prepare === 'function') {
      this.db = dbOrPath as SqliteDatabaseLike;
    } else {
      const handle = DbClient.getDatabase(typeof dbOrPath === 'string' ? dbOrPath : undefined);
      this.db = handle.db;
    }
  }

  initSchema(): void {
    if (this.schemaInitialized || !this.db) return;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        actor_id TEXT NOT NULL,
        actor_username TEXT NOT NULL,
        action TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT,
        details TEXT,
        ip TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);
    `);
    this.schemaInitialized = true;
  }

  record(input: CreateAuditLogInput): AuditLogEntry {
    const entry: AuditLogEntry = {
      id: `aud_${randomUUID().slice(0, 12)}`,
      actorId: input.actorId,
      actorUsername: input.actorUsername,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      details: input.details,
      ip: input.ip,
      createdAt: new Date().toISOString()
    };

    if (!this.db) {
      this.memoryLogs.unshift(entry);
      if (this.memoryLogs.length > 500) {
        this.memoryLogs.length = 500;
      }
      return entry;
    }

    if (!this.schemaInitialized) {
      this.initSchema();
    }

    this.db
      .prepare(`
        INSERT INTO audit_logs (
          id, actor_id, actor_username, action, target_type, target_id, details, ip, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        entry.id,
        entry.actorId,
        entry.actorUsername,
        entry.action,
        entry.targetType,
        entry.targetId ?? null,
        entry.details ?? null,
        entry.ip ?? null,
        entry.createdAt
      );

    return entry;
  }

  list(limit: number = 100): AuditLogEntry[] {
    const safeLimit = Math.max(1, Math.min(limit, 500));
    if (!this.db) {
      return this.memoryLogs.slice(0, safeLimit);
    }

    if (!this.schemaInitialized) {
      this.initSchema();
    }

    const rows = this.db
      .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?')
      .all(safeLimit) as unknown as AuditRow[];

    return rows.map((r) => ({
      id: r.id,
      actorId: r.actor_id,
      actorUsername: r.actor_username,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id ?? undefined,
      details: r.details ?? undefined,
      ip: r.ip ?? undefined,
      createdAt: r.created_at
    }));
  }
}
