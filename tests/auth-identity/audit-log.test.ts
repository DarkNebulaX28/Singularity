import { describe, it, expect } from 'vitest';
import { DbClient } from '../../src/auth-identity/database/db-client.js';
import { AuditLogRepository } from '../../src/auth-identity/repositories/audit-log-repository.js';

describe('Auth & Identity > AuditLogRepository', () => {
  it('should record and list audit log entries in chronological order', () => {
    const handle = DbClient.getDatabase(':memory:');
    const repo = new AuditLogRepository(handle);
    repo.initSchema();

    repo.record({
      actorId: 'usr_1',
      actorUsername: 'admin',
      action: 'LOGIN',
      targetType: 'auth',
      ip: '127.0.0.1'
    });

    repo.record({
      actorId: 'usr_1',
      actorUsername: 'admin',
      action: 'SERVER_CREATE',
      targetType: 'server',
      targetId: 'srv_abc',
      details: 'Survival SMP'
    });

    const logs = repo.list(10);
    expect(logs).toHaveLength(2);
    expect(logs[0]?.action).toBe('SERVER_CREATE');
    expect(logs[1]?.action).toBe('LOGIN');

    handle.close();
  });
});
