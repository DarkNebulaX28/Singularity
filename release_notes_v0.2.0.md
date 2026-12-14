# 🚀 Singularity v0.2.0-alpha — Notas de Lanzamiento

**Fecha:** 14 de diciembre de 2026  
**Estudio:** NebulaX Studio

Esta versión consolida una auditoría integral de seguridad, rendimiento y arquitectura junto con nuevas capacidades operativas clave para servidores locales, VPS Cloud y aplicación de escritorio Windows.

---

## 🛡️ Seguridad y Endurecimiento (`SEC-06` a `SEC-18`)
- **Cero vulnerabilidades en producción (`npm audit --omit=dev` = 0 en raíz):** Eliminación de `@fastify/jwt` sin uso y actualización de `@fastify/static` (`v11`), `zod` (`v4`) y `monaco-editor` (`v0.58`).
- **Eliminación de secretos e IPs fijas:** Removida la IP hardcodeada en desktop/UI, eliminado el secreto JWT fijo en `docker-compose.yml`, carga automática de `.env` (`dotenv/config`) y alineación completa de `.env.example` a `SINGULARITY_*`.
- **Protección SFTP, File Manager, ZIP y Backups:** Confinamiento `realpathSync` anti-symlinks, cota de `256 KB` en lecturas SFTP `READ`, bloqueo de `SYMLINK`, extracción ZIP sin shell con límites anti Zip-Bomb/Zip-Slip, e inspección previa anti Tar-Slip/symlinks en restauración de backups.
- **Anti-SSRF y Verificación de Integridad:** `safeFetch` con bloqueo de redirecciones hacia redes privadas/IPv6 y validación criptográfica `SHA-512` / `SHA-1` tras descargar mods/modpacks.
- **CORS, WebSocket, JWT y Docker:** Lista blanca CORS (`SINGULARITY_CORS_ORIGIN`), validación de `Origin` en WebSocket, rechazo estricto de JWT con algoritmo distinto de `HS256`, validación Zod en rutas HTTP, **Audit Log en SQLite** (`GET /api/auth/audit-logs`), **rate-limiting en SFTP** y contenedor Docker con **Node.js 24** y usuario no-root (`singularity`).

---

## ⚡ Rendimiento y Experiencia de Usuario
- **Code-Splitting (`React.lazy` + `manualChunks`):** Reducción del bundle inicial del dashboard web en **~97%** (de `5.22 MB` a `134.31 kB`), cargando Monaco Editor, xterm.js y pestañas secundarias bajo demanda.
- **Métricas en Tiempo Real vía WebSocket:** Streaming directo de CPU, RAM, uptime y jugadores conectados por el WebSocket de consola, reduciendo drásticamente el polling HTTP.
- **Streaming de `server.jar` y Timeouts `fetch`:** Descarga atómica por streaming sin cargar archivos grandes completos en RAM.

---

## 🎮 Nuevas Capacidades de Orquestación
- **Persistencia SQLite Nativa (`node:sqlite` WAL):** Implementación real de `SqliteUserRepository`, `SqliteTaskRepository` y `AuditLogRepository` en Node 24, con migración automática desde JSON legado y compatibilidad dual con Electron 34.
- **Actualizaciones en 1 Clic (`UpdateCheckerService`):** Búsqueda de actualizaciones compatibles (`GET /api/catalog/updates/:instanceId`) y botones **"Actualizar"** / **"Actualizar Todo"** en la pestaña de contenido instalado.
- **Auto-Reparación de Crashes en 1 Clic (`POST /api/servers/:id/auto-fix`):** Corrección automática desde el banner de crash para `JAVA_VERSION_MISMATCH`, `OUT_OF_MEMORY`, `CLIENT_SIDE_MOD_ON_SERVER` y `PORT_ALREADY_IN_USE`.
- **Resolución Automática de Dependencias Modrinth:** Descarga e instalación recursiva de dependencias `required` al instalar mods.
- **Backups Seguros en Caliente + Retención:** Envío automático de `save-off` / `save-all flush` / `save-on` si el servidor está en línea y limpieza automática según `SINGULARITY_MAX_BACKUPS` o `maxBackups`.
- **CI/CD & Arquitectura:** Jerarquía centralizada `DomainError` en Fastify y pipeline automatizado en `.github/workflows/ci.yml`.

---

## ✅ Verificación de Calidad
- **Pruebas:** `30/30` suites (`156/156` tests) aprobadas en Vitest.
- **Tipado:** `tsc --noEmit` con `0` errores.
- **Artefactos Windows:** `Singularity-Setup-0.2.0-alpha.exe`, `Singularity-Portable-0.2.0-alpha.exe` y `SHA256SUMS.txt`.
