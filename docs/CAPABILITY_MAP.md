# Capability Map: Singularity

**Singularity** es una plataforma moderna para la orquestación y administración de servidores de Minecraft, combinando el control de instancias 24/7 y métricas web de **Crafty Controller** con la facilidad de instalación de modpacks, plugins, mods y datapacks de **Prism Launcher**.

---

## Módulos y Responsabilidades

| Module ID | Responsabilidad | Dependencias |
|---|---|---|
| `auth-identity` | Cuentas locales, roles (*Admin*, *Operator*, *Viewer*), tokens JWT (`HS256` estricto), hashing `scrypt`, persistencia SQLite (`node:sqlite` WAL) y **registro de auditoría (`AuditLogRepository`)**. | — |
| `java-manager` | Detección automática de runtimes Java en el SO (Java 8, 11, 17, 21, 25), validación de compatibilidad con versiones de Minecraft, optimización de flags JVM (Aikar's Flags). | — |
| `servers` | Dominio de instancias: creación de servidores, persistencia, editor visual de `server.properties`, diseñador de MOTD y Favicon, gestión de puertos y snapshots/backups en .zip. | `java-manager` |
| `content-catalog` | Abstracción de repositorios (Modrinth API v2, CurseForge, PaperMC/Purpur). Búsqueda, descarga con verificación SHA-1/SHA-512, **1-click update (`UpdateCheckerService`)** y **resolución automática de dependencias Modrinth**. | `servers` |
| `process-supervisor` | Control de procesos Java, streaming interactivo de consola y **métricas en vivo por WebSocket**, autorestart, jugadores con skins (Minotar API) y **diagnóstico + auto-reparación de crashes en 1 clic**. | `servers`, `java-manager` |
| `delivery-api` | Servidor HTTP y WebSocket (Fastify) que expone endpoints RESTful y canales de WebSocket para el panel web y herramientas de CLI. Optimizado para ejecución en local y en VPS Cloud (ej. Oracle Cloud Infrastructure). | `auth-identity`, `servers`, `content-catalog`, `process-supervisor` |
| `sftp-server` | Micro-servidor SFTP seguro embebido (`ssh2`) para edición remota de archivos en tiempo real desde Antigravity IDE / VS Code con aislamiento chroot, protección anti-symlinks y **rate-limiting anti fuerza bruta**. | `auth-identity`, `servers` |
| `web-dashboard` | Interfaz de usuario SPA moderna (React + Tailwind CSS + Lucide + Terminal xterm.js). Asistente de creación de servidor, catálogo interactivo con 1-click install/update, consola con filtros, Command Palette (`Ctrl+K`), diseñador de MOTD y panel de jugadores con skins. | `delivery-api` |
| `desktop-app` | Aplicación de escritorio nativa (Electron) con System Tray, notificaciones del sistema operativo para crashes/estados, selector multi-nodo y botón "Abrir en Antigravity IDE". | `web-dashboard`, `delivery-api` |

---

## Orden de Construcción (Build Order)

```mermaid
flowchart TD
    auth["auth-identity"]
    java["java-manager"]
    servers["servers"]
    catalog["content-catalog"]
    proc["process-supervisor"]
    api["delivery-api"]
    sftp["sftp-server"]
    ui["web-dashboard"]
    desktop["desktop-app"]

    java --> servers
    auth --> api
    auth --> sftp
    servers --> sftp
    servers --> catalog
    servers --> proc
    java --> proc
    servers --> api
    catalog --> api
    proc --> api
    api --> ui
    ui --> desktop
    api --> desktop
```

1. **Fase 1: Fundaciones de Dominio**
   - `auth-identity` & `java-manager`
   - `servers`
2. **Fase 2: Ejecución y Contenido**
   - `process-supervisor` (Procesos, consolas, WebSockets)
   - `content-catalog` (Integración Modrinth, PaperMC, CurseForge)
3. **Fase 3: Mecanismo de Entrega**
   - `delivery-api` (Gateway Fastify + WebSockets)
   - `sftp-server` (Micro-servidor SFTP para Antigravity IDE)
   - `web-dashboard` (UI React / Tailwind / xterm.js)
   - `desktop-app` (Cliente de escritorio Electron + System Tray + Integración IDE)
