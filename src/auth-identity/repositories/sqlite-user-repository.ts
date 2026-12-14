import fs from 'node:fs';
import { DbClient, type DatabaseHandle, type SqliteDatabaseLike } from '../database/db-client.js';
import type { User, UserPublic, UserRole } from '../models/user.js';
import type { IUserRepository } from './user-repository.interface.js';
import { JsonUserRepository } from './json-user-repository.js';

interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  role: string;
  must_change_password: number;
  is_active: number;
  display_name: string | null;
  minecraft_username: string | null;
  allowed_servers: string;
  created_at: string;
  updated_at: string;
}

function isDatabaseHandle(val: unknown): val is DatabaseHandle {
  return Boolean(val && typeof val === 'object' && 'db' in val && 'filePath' in val);
}

function isSqliteDatabaseLike(val: unknown): val is SqliteDatabaseLike {
  return Boolean(val && typeof val === 'object' && typeof (val as SqliteDatabaseLike).prepare === 'function');
}

function rowToUser(row: UserRow): User {
  let allowedServers: string[] = ['*'];
  try {
    const parsed = JSON.parse(row.allowed_servers);
    if (Array.isArray(parsed)) {
      allowedServers = parsed.map(String);
    }
  } catch {
    allowedServers = ['*'];
  }

  return {
    id: row.id,
    username: row.username,
    passwordHash: row.password_hash,
    role: row.role as UserRole,
    mustChangePassword: row.must_change_password === 1,
    isActive: row.is_active === 1,
    displayName: row.display_name ?? undefined,
    minecraftUsername: row.minecraft_username ?? undefined,
    allowedServers,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export class SqliteUserRepository implements IUserRepository {
  private readonly db: SqliteDatabaseLike | null;
  private readonly fallback: JsonUserRepository | null;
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

    this.fallback = this.db ? null : new JsonUserRepository(this.filePath);
  }

  initSchema(): void {
    if (this.fallback) {
      this.fallback.initSchema();
      return;
    }
    if (this.schemaInitialized || !this.db) return;

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL,
        must_change_password INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        display_name TEXT,
        minecraft_username TEXT,
        allowed_servers TEXT NOT NULL DEFAULT '["*"]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username));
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
    const countRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
    if (countRow.cnt > 0) return;

    const jsonPath = this.filePath.endsWith('.json') ? this.filePath : `${this.filePath}.json`;
    if (!fs.existsSync(jsonPath)) return;

    try {
      const raw = fs.readFileSync(jsonPath, 'utf8');
      const legacyUsers = JSON.parse(raw) as User[];
      if (!Array.isArray(legacyUsers) || legacyUsers.length === 0) return;

      const insert = this.db.prepare(`
        INSERT OR IGNORE INTO users (
          id, username, password_hash, role, must_change_password, is_active,
          display_name, minecraft_username, allowed_servers, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const u of legacyUsers) {
        insert.run(
          u.id,
          u.username,
          u.passwordHash,
          u.role,
          u.mustChangePassword ? 1 : 0,
          u.isActive !== false ? 1 : 0,
          u.displayName ?? null,
          u.minecraftUsername ?? null,
          JSON.stringify(u.allowedServers || ['*']),
          u.createdAt || new Date().toISOString(),
          u.updatedAt || new Date().toISOString()
        );
      }
    } catch {
      // Ignore corrupt legacy JSON
    }
  }

  findById(id: string): User | null {
    if (this.fallback) return this.fallback.findById(id);
    this.ensureSchema();
    const row = this.db!.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
    return row ? rowToUser(row) : null;
  }

  findByUsername(username: string): User | null {
    if (this.fallback) return this.fallback.findByUsername(username);
    this.ensureSchema();
    const row = this.db!
      .prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)')
      .get(username) as UserRow | undefined;
    return row ? rowToUser(row) : null;
  }

  create(data: Omit<User, 'createdAt' | 'updatedAt'>): User {
    if (this.fallback) return this.fallback.create(data);
    this.ensureSchema();
    if (this.findByUsername(data.username)) {
      throw new Error(`El usuario '${data.username}' ya existe.`);
    }

    const now = new Date().toISOString();
    const user: User = {
      ...data,
      mustChangePassword: Boolean(data.mustChangePassword),
      isActive: data.isActive !== false,
      allowedServers: data.allowedServers || ['*'],
      createdAt: now,
      updatedAt: now
    };

    this.db!
      .prepare(`
        INSERT INTO users (
          id, username, password_hash, role, must_change_password, is_active,
          display_name, minecraft_username, allowed_servers, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        user.id,
        user.username,
        user.passwordHash,
        user.role,
        user.mustChangePassword ? 1 : 0,
        user.isActive ? 1 : 0,
        user.displayName ?? null,
        user.minecraftUsername ?? null,
        JSON.stringify(user.allowedServers),
        user.createdAt,
        user.updatedAt
      );

    return user;
  }

  updatePassword(id: string, newPasswordHash: string, mustChangePassword: boolean = false): void {
    if (this.fallback) {
      this.fallback.updatePassword(id, newPasswordHash, mustChangePassword);
      return;
    }
    this.ensureSchema();
    this.db!
      .prepare('UPDATE users SET password_hash = ?, must_change_password = ?, updated_at = ? WHERE id = ?')
      .run(newPasswordHash, mustChangePassword ? 1 : 0, new Date().toISOString(), id);
  }

  updateRole(id: string, role: UserRole): void {
    if (this.fallback) {
      this.fallback.updateRole(id, role);
      return;
    }
    this.ensureSchema();
    this.db!
      .prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ?')
      .run(role, new Date().toISOString(), id);
  }

  updateStatus(id: string, isActive: boolean): void {
    if (this.fallback) {
      this.fallback.updateStatus(id, isActive);
      return;
    }
    this.ensureSchema();
    this.db!
      .prepare('UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?')
      .run(isActive ? 1 : 0, new Date().toISOString(), id);
  }

  updateProfile(id: string, profile: { displayName?: string; minecraftUsername?: string }): User | null {
    if (this.fallback) return this.fallback.updateProfile(id, profile);
    this.ensureSchema();
    const existing = this.findById(id);
    if (!existing) return null;

    const displayName = profile.displayName !== undefined ? profile.displayName : existing.displayName;
    const minecraftUsername =
      profile.minecraftUsername !== undefined ? profile.minecraftUsername : existing.minecraftUsername;
    const updatedAt = new Date().toISOString();

    this.db!
      .prepare('UPDATE users SET display_name = ?, minecraft_username = ?, updated_at = ? WHERE id = ?')
      .run(displayName ?? null, minecraftUsername ?? null, updatedAt, id);

    return this.findById(id);
  }

  update(
    id: string,
    updates: Partial<Omit<User, 'id' | 'passwordHash' | 'createdAt' | 'updatedAt'>>
  ): User | null {
    if (this.fallback) return this.fallback.update(id, updates);
    this.ensureSchema();
    const existing = this.findById(id);
    if (!existing) return null;

    const role = updates.role ?? existing.role;
    const mustChangePassword = updates.mustChangePassword ?? existing.mustChangePassword;
    const isActive = updates.isActive ?? existing.isActive;
    const displayName = updates.displayName !== undefined ? updates.displayName : existing.displayName;
    const minecraftUsername =
      updates.minecraftUsername !== undefined ? updates.minecraftUsername : existing.minecraftUsername;
    const allowedServers = updates.allowedServers ?? existing.allowedServers;
    const updatedAt = new Date().toISOString();

    this.db!
      .prepare(`
        UPDATE users
        SET role = ?, must_change_password = ?, is_active = ?,
            display_name = ?, minecraft_username = ?, allowed_servers = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        role,
        mustChangePassword ? 1 : 0,
        isActive ? 1 : 0,
        displayName ?? null,
        minecraftUsername ?? null,
        JSON.stringify(allowedServers),
        updatedAt,
        id
      );

    return this.findById(id);
  }

  list(): UserPublic[] {
    if (this.fallback) return this.fallback.list();
    this.ensureSchema();
    const rows = this.db!.prepare('SELECT * FROM users ORDER BY created_at ASC').all() as unknown as UserRow[];
    return rows.map((row) => {
      const u = rowToUser(row);
      return {
        id: u.id,
        username: u.username,
        role: u.role,
        mustChangePassword: u.mustChangePassword,
        isActive: u.isActive,
        displayName: u.displayName,
        minecraftUsername: u.minecraftUsername,
        allowedServers: u.allowedServers,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt
      };
    });
  }

  delete(id: string): boolean {
    if (this.fallback) return this.fallback.delete(id);
    this.ensureSchema();
    const res = this.db!.prepare('DELETE FROM users WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  count(): number {
    if (this.fallback) return this.fallback.count();
    this.ensureSchema();
    const row = this.db!.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
    return row.cnt;
  }
}
