import fs from 'node:fs';
import { DbClient, type DatabaseHandle, type SqliteDatabaseLike } from '../../auth-identity/database/db-client.js';
import type { ScheduledTask, ScheduleType, ScheduledTaskAction, TaskExecutionStatus, TaskPayload } from '../models/scheduled-task.js';
import type { ITaskRepository } from './task-repository.interface.js';
import { JsonTaskRepository } from './json-task-repository.js';

interface TaskRow {
  id: string;
  server_id: string;
  name: string;
  action: string;
  schedule_type: string;
  interval_minutes: number | null;
  time_of_day: string | null;
  cron_expression: string | null;
  payload: string | null;
  enabled: number;
  created_at: string;
  last_run_at: string | null;
  next_run_at: string | null;
  last_status: string | null;
  last_error: string | null;
}

function isDatabaseHandle(val: unknown): val is DatabaseHandle {
  return Boolean(val && typeof val === 'object' && 'db' in val && 'filePath' in val);
}

function isSqliteDatabaseLike(val: unknown): val is SqliteDatabaseLike {
  return Boolean(val && typeof val === 'object' && typeof (val as SqliteDatabaseLike).prepare === 'function');
}

function rowToTask(row: TaskRow): ScheduledTask {
  let payload: TaskPayload | undefined;
  if (row.payload) {
    try {
      payload = JSON.parse(row.payload) as TaskPayload;
    } catch {
      payload = undefined;
    }
  }

  return {
    id: row.id,
    serverId: row.server_id,
    name: row.name,
    action: row.action as ScheduledTaskAction,
    scheduleType: row.schedule_type as ScheduleType,
    intervalMinutes: row.interval_minutes ?? undefined,
    timeOfDay: row.time_of_day ?? undefined,
    cronExpression: row.cron_expression ?? undefined,
    payload,
    enabled: row.enabled === 1,
    createdAt: row.created_at,
    lastRunAt: row.last_run_at ?? undefined,
    nextRunAt: row.next_run_at ?? undefined,
    lastStatus: (row.last_status as TaskExecutionStatus) ?? undefined,
    lastError: row.last_error ?? undefined
  };
}

export class SqliteTaskRepository implements ITaskRepository {
  private readonly db: SqliteDatabaseLike | null;
  private readonly fallback: JsonTaskRepository | null;
  private readonly filePath?: string;
  private schemaInitialized = false;

  constructor(dbOrPath?: DatabaseHandle | SqliteDatabaseLike | string) {
    if (isDatabaseHandle(dbOrPath)) {
      this.db = dbOrPath.db;
      this.filePath = dbOrPath.filePath;
    } else if (isSqliteDatabaseLike(dbOrPath)) {
      this.db = dbOrPath;
    } else {
      const handle = DbClient.getDatabase(typeof dbOrPath === 'string' ? dbOrPath : undefined);
      this.db = handle.db;
      this.filePath = handle.filePath;
    }

    this.fallback = this.db ? null : new JsonTaskRepository(this.filePath);
  }

  initSchema(): void {
    if (this.fallback) {
      this.fallback.initSchema();
      return;
    }
    if (this.schemaInitialized || !this.db) return;

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS scheduled_tasks (
        id TEXT PRIMARY KEY,
        server_id TEXT NOT NULL,
        name TEXT NOT NULL,
        action TEXT NOT NULL,
        schedule_type TEXT NOT NULL,
        interval_minutes INTEGER,
        time_of_day TEXT,
        cron_expression TEXT,
        payload TEXT,
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        last_run_at TEXT,
        next_run_at TEXT,
        last_status TEXT,
        last_error TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_server_id ON scheduled_tasks (server_id);
    `);
    this.schemaInitialized = true;
    this.migrateLegacyJsonIfEmpty();
  }

  private ensureSchema(): void {
    if (!this.schemaInitialized) {
      this.initSchema();
    }
  }

  private migrateLegacyJsonIfEmpty(): void {
    if (!this.db || !this.filePath || this.filePath === ':memory:') return;
    const countRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM scheduled_tasks').get() as { cnt: number };
    if (countRow.cnt > 0) return;

    const jsonPath = this.filePath.endsWith('.json') ? this.filePath : `${this.filePath}.json`;
    if (!fs.existsSync(jsonPath)) return;

    try {
      const raw = fs.readFileSync(jsonPath, 'utf8');
      const legacyTasks = JSON.parse(raw) as ScheduledTask[];
      if (!Array.isArray(legacyTasks) || legacyTasks.length === 0) return;

      const insert = this.db.prepare(`
        INSERT OR IGNORE INTO scheduled_tasks (
          id, server_id, name, action, schedule_type, interval_minutes,
          time_of_day, cron_expression, payload, enabled, created_at,
          last_run_at, next_run_at, last_status, last_error
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const t of legacyTasks) {
        insert.run(
          t.id,
          t.serverId,
          t.name,
          t.action,
          t.scheduleType,
          t.intervalMinutes ?? null,
          t.timeOfDay ?? null,
          t.cronExpression ?? null,
          t.payload ? JSON.stringify(t.payload) : null,
          t.enabled ? 1 : 0,
          t.createdAt,
          t.lastRunAt ?? null,
          t.nextRunAt ?? null,
          t.lastStatus ?? null,
          t.lastError ?? null
        );
      }
    } catch {
      // Ignore corrupt legacy JSON
    }
  }

  async create(task: ScheduledTask): Promise<ScheduledTask> {
    if (this.fallback) return this.fallback.create(task);
    this.ensureSchema();
    this.db!
      .prepare(`
        INSERT INTO scheduled_tasks (
          id, server_id, name, action, schedule_type, interval_minutes,
          time_of_day, cron_expression, payload, enabled, created_at,
          last_run_at, next_run_at, last_status, last_error
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        task.id,
        task.serverId,
        task.name,
        task.action,
        task.scheduleType,
        task.intervalMinutes ?? null,
        task.timeOfDay ?? null,
        task.cronExpression ?? null,
        task.payload ? JSON.stringify(task.payload) : null,
        task.enabled ? 1 : 0,
        task.createdAt,
        task.lastRunAt ?? null,
        task.nextRunAt ?? null,
        task.lastStatus ?? null,
        task.lastError ?? null
      );
    return { ...task };
  }

  async findById(id: string): Promise<ScheduledTask | null> {
    if (this.fallback) return this.fallback.findById(id);
    this.ensureSchema();
    const row = this.db!
      .prepare('SELECT * FROM scheduled_tasks WHERE id = ?')
      .get(id) as TaskRow | undefined;
    return row ? rowToTask(row) : null;
  }

  async list(filter?: { serverId?: string }): Promise<ScheduledTask[]> {
    if (this.fallback) return this.fallback.list(filter);
    this.ensureSchema();
    if (filter?.serverId && filter.serverId !== '*') {
      const rows = this.db!
        .prepare('SELECT * FROM scheduled_tasks WHERE server_id = ? OR server_id = ? ORDER BY created_at ASC')
        .all(filter.serverId, '*') as unknown as TaskRow[];
      return rows.map(rowToTask);
    }

    const rows = this.db!
      .prepare('SELECT * FROM scheduled_tasks ORDER BY created_at ASC')
      .all() as unknown as TaskRow[];
    return rows.map(rowToTask);
  }

  async update(task: ScheduledTask): Promise<ScheduledTask> {
    if (this.fallback) return this.fallback.update(task);
    this.ensureSchema();
    this.db!
      .prepare(`
        UPDATE scheduled_tasks
        SET server_id = ?, name = ?, action = ?, schedule_type = ?,
            interval_minutes = ?, time_of_day = ?, cron_expression = ?,
            payload = ?, enabled = ?, last_run_at = ?, next_run_at = ?,
            last_status = ?, last_error = ?
        WHERE id = ?
      `)
      .run(
        task.serverId,
        task.name,
        task.action,
        task.scheduleType,
        task.intervalMinutes ?? null,
        task.timeOfDay ?? null,
        task.cronExpression ?? null,
        task.payload ? JSON.stringify(task.payload) : null,
        task.enabled ? 1 : 0,
        task.lastRunAt ?? null,
        task.nextRunAt ?? null,
        task.lastStatus ?? null,
        task.lastError ?? null,
        task.id
      );
    return { ...task };
  }

  async delete(id: string): Promise<boolean> {
    if (this.fallback) return this.fallback.delete(id);
    this.ensureSchema();
    const res = this.db!.prepare('DELETE FROM scheduled_tasks WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }
}
