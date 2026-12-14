import type { FastifyPluginAsync } from 'fastify';
import type { WebSocket, RawData } from 'ws';
import type { ProcessRunner } from '../../process-supervisor/services/process-runner.js';
import type { AuthService } from '../../auth-identity/services/auth-service.js';
import type { AuthTokenPayload } from '../../auth-identity/models/user.js';
import { hasServerAccess } from '../http/middleware/auth-hook.js';

export interface ConsoleSocketOptions {
  processRunner: ProcessRunner;
  authService: AuthService;
}

export const consoleSocketPlugin: FastifyPluginAsync<ConsoleSocketOptions> = async (fastify, opts) => {
  const { processRunner, authService } = opts;

  const verifyAndResolveUser = (token: string): AuthTokenPayload => {
    const payload = authService.verifyToken(token);
    const dbUser = authService.getUserById(payload.userId);
    if (dbUser) {
      if (dbUser.isActive === false) {
        throw new Error('Cuenta deshabilitada');
      }
      payload.role = dbUser.role;
      payload.allowedServers = dbUser.allowedServers || ['*'];
    }
    return payload;
  };

  const allowedCorsOrigins = (process.env['SINGULARITY_CORS_ORIGIN'] || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const isAllowedOrigin = (request: any): boolean => {
    const origin = request.headers?.origin;
    if (!origin) return true;
    try {
      const parsed = new URL(origin);
      if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        return true;
      }
      if (request.headers?.host && parsed.host === request.headers.host) {
        return true;
      }
      return allowedCorsOrigins.includes(origin);
    } catch {
      return false;
    }
  };

  const handleSocketConnection = (socket: WebSocket, request: any) => {
    if (!isAllowedOrigin(request)) {
      socket.close(1008, 'Forbidden Origin');
      return;
    }

    const instanceId = request.params?.id;
    let authenticatedUser: AuthTokenPayload | null = null;

    const sendJson = (payload: unknown) => {
      if (socket.readyState === 1 /* OPEN */) {
        socket.send(JSON.stringify(payload));
      }
    };

    // Check query token
    const queryToken = request.query?.token;
    if (queryToken) {
      try {
        const user = verifyAndResolveUser(queryToken);
        if (!hasServerAccess(user, instanceId)) {
          sendJson({ type: 'error', message: 'Acceso denegado: No tienes permisos para acceder a este servidor' });
          socket.close(1008, 'Forbidden');
          return;
        }
        authenticatedUser = user;
      } catch {
        sendJson({ type: 'error', message: 'Token de autenticación inválido o expirado' });
        socket.close(1008, 'Unauthorized');
        return;
      }
    }

    // If not authenticated via query string, wait for initial auth message
    let authTimeout: NodeJS.Timeout | null = null;
    if (!authenticatedUser) {
      authTimeout = setTimeout(() => {
        if (!authenticatedUser) {
          sendJson({ type: 'error', message: 'Timeout de autenticación WebSocket' });
          socket.close(1008, 'Unauthorized');
        }
      }, 5000);
    }

    let isStreaming = false;
    const startStreaming = () => {
      if (isStreaming) return;
      isStreaming = true;

      // 1. Send buffer history
      const buffer = processRunner.getBuffer(instanceId);
      const lines = buffer ? buffer.getLines() : [];
      sendJson({ type: 'history', lines });

      // 2. Event listeners
      const onLog = (event: { instanceId: string; line: string }) => {
        if (event.instanceId === instanceId) {
          sendJson({ type: 'log', line: event.line });
        }
      };

      const onPlayer = (event: { instanceId: string; event: unknown }) => {
        if (event.instanceId === instanceId) {
          sendJson({ type: 'player-event', data: event.event });
        }
      };

      const onCrash = (event: { instanceId: string; diagnostic: unknown }) => {
        if (event.instanceId === instanceId) {
          sendJson({ type: 'crash', diagnostic: event.diagnostic });
        }
      };

      const onStatus = (event: { instanceId: string; status: string }) => {
        if (event.instanceId === instanceId) {
          sendJson({ type: 'status', status: event.status });
        }
      };

      processRunner.on('console-line', onLog);
      processRunner.on('log', onLog);
      processRunner.on('player-event', onPlayer);
      processRunner.on('crash-detected', onCrash);
      processRunner.on('status-change', onStatus);
      processRunner.on('status-changed', onStatus);

      // Stream live CPU/RAM/uptime & player list every 3s while server is active
      const metricsTimer = setInterval(async () => {
        if (socket.readyState !== 1) return;
        const liveState = processRunner.getState(instanceId);
        if (!liveState || liveState.status === 'offline' || liveState.status === 'crashed') return;
        try {
          const metrics = await processRunner.getMetrics(instanceId);
          const players = processRunner.getPlayers(instanceId);
          if (metrics) {
            sendJson({
              type: 'metrics',
              data: {
                cpuPercent: metrics.cpuPercent,
                memoryBytes: metrics.memoryBytes,
                uptimeSeconds: metrics.uptimeSeconds,
                players
              }
            });
          }
        } catch {
          // Ignore transient pidusage errors
        }
      }, 3000);
      metricsTimer.unref?.();

      // Clean up when socket disconnects
      socket.on('close', () => {
        clearInterval(metricsTimer);
        processRunner.off('console-line', onLog);
        processRunner.off('log', onLog);
        processRunner.off('player-event', onPlayer);
        processRunner.off('crash-detected', onCrash);
        processRunner.off('status-change', onStatus);
        processRunner.off('status-changed', onStatus);
      });
    };

    if (authenticatedUser) {
      startStreaming();
    }

    // Handle incoming client messages
    socket.on('message', (raw: RawData) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (!authenticatedUser) {
          if (msg.type === 'auth' && typeof msg.token === 'string') {
            try {
              const user = verifyAndResolveUser(msg.token);
              if (!hasServerAccess(user, instanceId)) {
                sendJson({ type: 'error', message: 'Acceso denegado: No tienes permisos para acceder a este servidor' });
                socket.close(1008, 'Forbidden');
                return;
              }
              authenticatedUser = user;
              if (authTimeout) clearTimeout(authTimeout);
              sendJson({ type: 'authenticated', success: true });
              startStreaming();
            } catch {
              sendJson({ type: 'error', message: 'Token de autenticación inválido o expirado' });
              socket.close(1008, 'Unauthorized');
            }
          } else {
            sendJson({ type: 'error', message: 'Debe autenticarse primero' });
            socket.close(1008, 'Unauthorized');
          }
          return;
        }

        // Handle heartbeat ping
        if (msg.type === 'ping') {
          sendJson({ type: 'pong', timestamp: Date.now() });
          return;
        }

        // Handle commands (Only ADMIN and OPERATOR)
        if (msg.type === 'command' && typeof msg.command === 'string') {
          if (msg.command.length > 4096) {
            sendJson({ type: 'error', message: 'El comando excede la longitud máxima permitida (4096 caracteres).' });
            return;
          }
          if (authenticatedUser.role !== 'ADMIN' && authenticatedUser.role !== 'OPERATOR') {
            sendJson({
              type: 'error',
              message: 'Permisos insuficientes: Tu rol (VIEWER) es de solo lectura y no permite enviar comandos.'
            });
            return;
          }
          processRunner.sendCommand(instanceId, msg.command);
        }
      } catch {
        sendJson({ type: 'error', message: 'Mensaje JSON inválido' });
      }
    });
  };

  // Register primary route
  fastify.get<{
    Params: { id: string };
    Querystring: { token?: string };
  }>('/ws/servers/:id/console', { websocket: true }, handleSocketConnection);

  // Register alternative route for reverse proxies forwarding /api only
  fastify.get<{
    Params: { id: string };
    Querystring: { token?: string };
  }>('/api/ws/servers/:id/console', { websocket: true }, handleSocketConnection);
};
