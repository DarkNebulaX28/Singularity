import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { AuthService } from '../../../auth-identity/services/auth-service.js';
import type { AuditLogRepository } from '../../../auth-identity/repositories/audit-log-repository.js';
import { createAuthHook, requireRole } from '../middleware/auth-hook.js';
import type {
  CreateUserRequest,
  UpdateUserRequest,
  UpdateProfileRequest
} from '../../../auth-identity/models/user.js';

export interface AuthRoutesOptions {
  authService: AuthService;
  auditRepo?: AuditLogRepository;
}

interface LoginAttemptRecord {
  failures: number;
  resetAt: number;
}

const LOGIN_WINDOW_MS = 60_000;
const MAX_FAILED_ATTEMPTS = 10;
const MAX_TRACKED_KEYS = 10_000;

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Usuario requerido').max(64),
  password: z.string().min(1, 'Contraseña requerida').max(256)
});

const updateProfileSchema = z.object({
  displayName: z.string().trim().max(64).optional(),
  minecraftUsername: z.string().trim().max(32).optional()
});

const changePasswordSchema = z.object({
  userId: z.string().trim().min(1),
  currentPassword: z.string().min(1).max(256),
  newPassword: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres').max(256)
});

const createUserSchema = z.object({
  username: z.string().trim().min(2).max(64),
  password: z.string().min(8).max(256),
  role: z.enum(['ADMIN', 'OPERATOR', 'VIEWER']),
  mustChangePassword: z.boolean().optional(),
  isActive: z.boolean().optional(),
  displayName: z.string().trim().max(64).optional(),
  minecraftUsername: z.string().trim().max(32).optional(),
  allowedServers: z.array(z.string().min(1).max(64)).optional()
});

const updateUserSchema = z.object({
  role: z.enum(['ADMIN', 'OPERATOR', 'VIEWER']).optional(),
  isActive: z.boolean().optional(),
  mustChangePassword: z.boolean().optional(),
  displayName: z.string().trim().max(64).optional(),
  minecraftUsername: z.string().trim().max(32).optional(),
  allowedServers: z.array(z.string().min(1).max(64)).optional(),
  newPassword: z.string().min(8).max(256).optional()
});

function pruneExpiredLoginAttempts(map: Map<string, LoginAttemptRecord>, now: number): void {
  if (map.size < 500) return;
  for (const [k, v] of map.entries()) {
    if (now >= v.resetAt) {
      map.delete(k);
    }
  }
  while (map.size >= MAX_TRACKED_KEYS) {
    const oldestKey = map.keys().next().value;
    if (!oldestKey) break;
    map.delete(oldestKey);
  }
}

export const authRoutes: FastifyPluginAsync<AuthRoutesOptions> = async (fastify, opts) => {
  const { authService, auditRepo } = opts;
  const authenticate = createAuthHook(authService);
  const loginAttempts = new Map<string, LoginAttemptRecord>();

  // Public: Login (with Brute-Force Rate Limiting)
  fastify.post<{
    Body: { username: string; password: string };
  }>('/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body || {});
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Usuario y contraseña requeridos' });
    }
    const { username, password } = parsed.data;

    const clientIp = request.ip || 'unknown';
    const rateKey = `${clientIp}:${username.toLowerCase()}`;
    const now = Date.now();
    pruneExpiredLoginAttempts(loginAttempts, now);
    const record = loginAttempts.get(rateKey);

    if (record && now < record.resetAt && record.failures >= MAX_FAILED_ATTEMPTS) {
      const retryAfterSec = Math.ceil((record.resetAt - now) / 1000);
      return reply.status(429).send({
        error: `Demasiados intentos fallidos de inicio de sesión. Intenta nuevamente en ${retryAfterSec} segundos.`
      });
    }

    try {
      const result = await authService.login(username, password);
      loginAttempts.delete(rateKey);
      auditRepo?.record({
        actorId: result.user.id,
        actorUsername: result.user.username,
        action: 'AUTH_LOGIN',
        targetType: 'auth',
        ip: clientIp
      });
      return reply.status(200).send(result);
    } catch (err: unknown) {
      const current = loginAttempts.get(rateKey);
      if (!current || now >= current.resetAt) {
        loginAttempts.set(rateKey, { failures: 1, resetAt: now + LOGIN_WINDOW_MS });
      } else {
        current.failures += 1;
      }

      const message = err instanceof Error ? err.message : 'Error de autenticación';
      return reply.status(401).send({ error: message });
    }
  });

  // Protected: Current user profile
  fastify.get('/me', { preHandler: [authenticate] }, async (request, reply) => {
    if (!request.user) {
      return reply.status(401).send({ error: 'No autenticado' });
    }

    const user = authService.getUserById(request.user.userId);
    if (!user) {
      return reply.status(404).send({ error: 'Usuario no encontrado' });
    }

    return reply.status(200).send({
      id: user.id,
      username: user.username,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
      isActive: user.isActive,
      displayName: user.displayName,
      minecraftUsername: user.minecraftUsername,
      allowedServers: user.allowedServers,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt
    });
  });

  // Protected: Update own user profile (Display Name, Minecraft skin nickname)
  fastify.put<{
    Body: UpdateProfileRequest;
  }>('/me', { preHandler: [authenticate] }, async (request, reply) => {
    if (!request.user) {
      return reply.status(401).send({ error: 'No autenticado' });
    }

    const parsed = updateProfileSchema.safeParse(request.body || {});
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message || 'Datos de perfil inválidos' });
    }

    try {
      const updated = await authService.updateProfile(request.user.userId, parsed.data);
      return reply.status(200).send(updated);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al actualizar perfil';
      return reply.status(400).send({ error: message });
    }
  });

  // Protected: Change password
  fastify.post<{
    Body: { userId: string; currentPassword: string; newPassword: string };
  }>('/change-password', { preHandler: [authenticate] }, async (request, reply) => {
    const parsed = changePasswordSchema.safeParse(request.body || {});
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message || 'Todos los campos son requeridos' });
    }
    const { userId, currentPassword, newPassword } = parsed.data;

    // Only allow changing own password unless ADMIN
    if (request.user?.role !== 'ADMIN' && request.user?.userId !== userId) {
      return reply.status(403).send({ error: 'No autorizado para cambiar contraseñas de otros usuarios' });
    }

    try {
      await authService.changePassword(userId, currentPassword, newPassword);
      auditRepo?.record({
        actorId: request.user?.userId || userId,
        actorUsername: request.user?.username || 'unknown',
        action: 'AUTH_CHANGE_PASSWORD',
        targetType: 'user',
        targetId: userId,
        ip: request.ip
      });
      return reply.status(200).send({ message: 'Contraseña actualizada exitosamente' });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al cambiar contraseña';
      return reply.status(400).send({ error: message });
    }
  });

  // Protected (ADMIN only): List users
  fastify.get(
    '/users',
    { preHandler: [authenticate, requireRole(['ADMIN'])] },
    async (_request, reply) => {
      const users = authService.listUsers();
      return reply.status(200).send(users);
    }
  );

  // Protected (ADMIN only): Create user
  fastify.post<{
    Body: CreateUserRequest;
  }>(
    '/users',
    { preHandler: [authenticate, requireRole(['ADMIN'])] },
    async (request, reply) => {
      const parsed = createUserSchema.safeParse(request.body || {});
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.issues[0]?.message || 'Datos de usuario inválidos' });
      }
      try {
        const created = await authService.createUser(parsed.data);
        auditRepo?.record({
          actorId: request.user?.userId || 'system',
          actorUsername: request.user?.username || 'system',
          action: 'USER_CREATE',
          targetType: 'user',
          targetId: created.id,
          details: `${created.username} (${created.role})`,
          ip: request.ip
        });
        return reply.status(201).send(created);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Error al crear usuario';
        return reply.status(400).send({ error: message });
      }
    }
  );

  // Protected (ADMIN only): Update user (Role, Active Status, Server Permissions, Password Reset)
  fastify.put<{
    Params: { id: string };
    Body: UpdateUserRequest;
  }>(
    '/users/:id',
    { preHandler: [authenticate, requireRole(['ADMIN'])] },
    async (request, reply) => {
      if (!request.user) {
        return reply.status(401).send({ error: 'No autenticado' });
      }

      const parsed = updateUserSchema.safeParse(request.body || {});
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.issues[0]?.message || 'Datos de actualización inválidos' });
      }

      try {
        const updated = await authService.updateUser(request.user.userId, request.params.id, parsed.data);
        return reply.status(200).send(updated);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Error al actualizar usuario';
        return reply.status(400).send({ error: message });
      }
    }
  );

  // Protected (ADMIN only): Delete user
  fastify.delete<{
    Params: { id: string };
  }>(
    '/users/:id',
    { preHandler: [authenticate, requireRole(['ADMIN'])] },
    async (request, reply) => {
      if (!request.user) {
        return reply.status(401).send({ error: 'No autenticado' });
      }

      try {
        await authService.deleteUser(request.user.userId, request.params.id);
        auditRepo?.record({
          actorId: request.user.userId,
          actorUsername: request.user.username,
          action: 'USER_DELETE',
          targetType: 'user',
          targetId: request.params.id,
          ip: request.ip
        });
        return reply.status(200).send({ success: true, message: 'Usuario eliminado exitosamente' });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Error al eliminar usuario';
        return reply.status(400).send({ error: message });
      }
    }
  );

  // Protected (ADMIN only): Read audit logs
  fastify.get<{
    Querystring: { limit?: string };
  }>(
    '/audit-logs',
    { preHandler: [authenticate, requireRole(['ADMIN'])] },
    async (request, reply) => {
      const limit = request.query.limit ? parseInt(request.query.limit, 10) : 100;
      const logs = auditRepo ? auditRepo.list(Number.isFinite(limit) ? limit : 100) : [];
      return reply.status(200).send(logs);
    }
  );
};
