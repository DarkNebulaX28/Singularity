import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { TaskSchedulerService } from '../../../task-scheduler/services/task-scheduler-service.js';
import type { CreateScheduledTaskDto, UpdateScheduledTaskDto } from '../../../task-scheduler/models/scheduled-task.js';
import type { AuthService } from '../../../auth-identity/services/auth-service.js';
import { createAuthHook, requireRole, hasServerAccess } from '../middleware/auth-hook.js';

const createTaskSchema = z.object({
  serverId: z.string().trim().min(1),
  name: z.string().trim().min(1).max(100),
  action: z.enum(['backup', 'restart', 'command']),
  scheduleType: z.enum(['interval', 'daily', 'cron']),
  intervalMinutes: z.number().int().positive().optional(),
  timeOfDay: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  cronExpression: z.string().trim().min(1).optional(),
  payload: z.object({
    command: z.string().max(4096).optional(),
    backupComment: z.string().max(256).optional()
  }).optional(),
  enabled: z.boolean().optional()
});

const updateTaskSchema = createTaskSchema.partial();

const toggleTaskSchema = z.object({
  enabled: z.boolean()
});

interface SchedulerRouteOptions {
  taskScheduler: TaskSchedulerService;
  authService: AuthService;
}

export const schedulerRoutes: FastifyPluginAsync<SchedulerRouteOptions> = async (fastify, options) => {
  const { taskScheduler, authService } = options;
  const authenticate = createAuthHook(authService);

  // Enforce authentication on all scheduler routes
  fastify.addHook('preHandler', authenticate);

  // List tasks (Optional query ?serverId=...)
  fastify.get<{
    Querystring: { serverId?: string };
  }>('/', async (request, reply) => {
    if (request.query.serverId && !hasServerAccess(request.user, request.query.serverId)) {
      return reply.status(403).send({ error: 'Acceso denegado: No tienes permisos sobre este servidor' });
    }
    const filter = request.query.serverId ? { serverId: request.query.serverId } : undefined;
    const tasks = await taskScheduler.listTasks(filter);
    const filteredTasks = tasks.filter((t) => hasServerAccess(request.user, t.serverId));
    return reply.status(200).send(filteredTasks);
  });

  // Get task by ID
  fastify.get<{
    Params: { id: string };
  }>('/:id', async (request, reply) => {
    const task = await taskScheduler.getTask(request.params.id);
    if (!task) {
      return reply.status(404).send({ error: 'Tarea programada no encontrada' });
    }
    if (!hasServerAccess(request.user, task.serverId)) {
      return reply.status(403).send({ error: 'Acceso denegado: No tienes permisos sobre este servidor' });
    }
    return reply.status(200).send(task);
  });

  // Create task (ADMIN, OPERATOR)
  fastify.post<{
    Body: CreateScheduledTaskDto;
  }>('/', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request, reply) => {
    const parsed = createTaskSchema.safeParse(request.body || {});
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message || 'Datos de tarea inválidos' });
    }
    if (!hasServerAccess(request.user, parsed.data.serverId)) {
      return reply.status(403).send({ error: 'Acceso denegado: No tienes permisos sobre este servidor' });
    }
    try {
      const created = await taskScheduler.createTask(parsed.data);
      return reply.status(201).send(created);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al crear tarea programada';
      return reply.status(400).send({ error: message });
    }
  });

  // Update task (ADMIN, OPERATOR)
  fastify.put<{
    Params: { id: string };
    Body: UpdateScheduledTaskDto;
  }>('/:id', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request, reply) => {
    const parsed = updateTaskSchema.safeParse(request.body || {});
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message || 'Datos de actualización inválidos' });
    }
    const existing = await taskScheduler.getTask(request.params.id);
    if (existing && !hasServerAccess(request.user, existing.serverId)) {
      return reply.status(403).send({ error: 'Acceso denegado: No tienes permisos sobre este servidor' });
    }
    try {
      const updated = await taskScheduler.updateTask(request.params.id, parsed.data);
      return reply.status(200).send(updated);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al actualizar tarea programada';
      return reply.status(400).send({ error: message });
    }
  });

  // Toggle enabled/disabled (ADMIN, OPERATOR)
  fastify.post<{
    Params: { id: string };
    Body: { enabled: boolean };
  }>('/:id/toggle', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request, reply) => {
    const parsed = toggleTaskSchema.safeParse(request.body || {});
    if (!parsed.success) {
      return reply.status(400).send({ error: 'El campo enabled (boolean) es requerido' });
    }
    const existing = await taskScheduler.getTask(request.params.id);
    if (existing && !hasServerAccess(request.user, existing.serverId)) {
      return reply.status(403).send({ error: 'Acceso denegado: No tienes permisos sobre este servidor' });
    }
    try {
      const updated = await taskScheduler.toggleTask(request.params.id, parsed.data.enabled);
      return reply.status(200).send(updated);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al cambiar estado de la tarea';
      return reply.status(400).send({ error: message });
    }
  });

  // Run task immediately (ADMIN, OPERATOR)
  fastify.post<{
    Params: { id: string };
  }>('/:id/run', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request, reply) => {
    const existing = await taskScheduler.getTask(request.params.id);
    if (existing && !hasServerAccess(request.user, existing.serverId)) {
      return reply.status(403).send({ error: 'Acceso denegado: No tienes permisos sobre este servidor' });
    }
    const result = await taskScheduler.runTaskNow(request.params.id);
    if (!result.success) {
      return reply.status(500).send(result);
    }
    return reply.status(200).send(result);
  });

  // Delete task (ADMIN, OPERATOR)
  fastify.delete<{
    Params: { id: string };
  }>('/:id', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request, reply) => {
    const existing = await taskScheduler.getTask(request.params.id);
    if (existing && !hasServerAccess(request.user, existing.serverId)) {
      return reply.status(403).send({ error: 'Acceso denegado: No tienes permisos sobre este servidor' });
    }
    const deleted = await taskScheduler.deleteTask(request.params.id);
    if (!deleted) {
      return reply.status(404).send({ error: 'Tarea programada no encontrada' });
    }
    return reply.status(200).send({ success: true, message: 'Tarea eliminada exitosamente' });
  });
};
