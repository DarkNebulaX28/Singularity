import path from 'node:path';
import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import type {
  InstallContentRequest,
  InstalledItem,
  InstanceManifest,
  ProjectType
} from '../models/catalog-item.js';
import type { CurseForgeProvider } from '../providers/curseforge-provider.js';
import { isClientOnlyMod, pruneClientOnlyMods } from './client-mod-filter.js';
import { extractZip } from './zip-extractor.js';

const PLUGIN_LOADERS = new Set(['paper', 'purpur', 'spigot', 'bukkit', 'folia']);
const MOD_LOADERS = new Set(['fabric', 'neoforge', 'forge', 'quilt']);

function validateSafeDownloadUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`URL de descarga inválida: ${rawUrl}`);
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`Protocolo no permitido en URL de descarga: ${parsed.protocol}`);
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const isPrivateOrLoopback =
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '127.0.0.1' ||
    host.startsWith('127.') ||
    host === '0.0.0.0' ||
    host.startsWith('0.') ||
    host === '::1' ||
    host === '::' ||
    host.startsWith('::ffff:') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80') ||
    host === '169.254.169.254' ||
    host.startsWith('169.254.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^0x[0-9a-f]+$/i.test(host) ||
    /^\d+$/.test(host);

  if (isPrivateOrLoopback) {
    throw new Error('Acceso denegado: No se permiten descargas desde direcciones locales o redes privadas (SSRF).');
  }

  return parsed.toString();
}

async function safeFetch(
  rawUrl: string,
  headers: Record<string, string> = { 'User-Agent': 'NebulaX-Singularity/0.1.3 (contact@nebulaxstudio.top)' },
  maxRedirects = 5,
  timeoutMs = 30_000
): Promise<Response> {
  let currentUrl = validateSafeDownloadUrl(rawUrl);

  for (let i = 0; i <= maxRedirects; i++) {
    const res = await fetch(currentUrl, {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs)
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error(`Redirección HTTP ${res.status} sin cabecera Location`);
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = validateSafeDownloadUrl(nextUrl);
      continue;
    }

    return res;
  }

  throw new Error('Demasiadas redirecciones al descargar recurso');
}

async function verifyFileHash(
  filePath: string,
  hashes?: { sha1?: string; sha512?: string }
): Promise<void> {
  if (!hashes) return;

  let algo: 'sha512' | 'sha1' | null = null;
  let expected = '';
  if (hashes.sha512 && /^[0-9a-f]{128}$/i.test(hashes.sha512)) {
    algo = 'sha512';
    expected = hashes.sha512.toLowerCase();
  } else if (hashes.sha1 && /^[0-9a-f]{40}$/i.test(hashes.sha1)) {
    algo = 'sha1';
    expected = hashes.sha1.toLowerCase();
  }

  if (!algo) return;

  const data = await fs.readFile(filePath);
  const actual = createHash(algo).update(data).digest('hex').toLowerCase();
  if (actual !== expected) {
    await fs.rm(filePath, { force: true }).catch(() => {});
    throw new Error(`Verificación de integridad (${algo.toUpperCase()}) fallida para ${path.basename(filePath)}`);
  }
}

async function downloadFile(
  url: string,
  destPath: string,
  hashes?: { sha1?: string; sha512?: string }
): Promise<void> {
  const safeUrl = validateSafeDownloadUrl(url);
  await fs.mkdir(path.dirname(destPath), { recursive: true });
  const tempPath = `${destPath}.tmp-${Date.now()}`;

  const res = await safeFetch(safeUrl);

  if (!res.ok || !res.body) {
    throw new Error(`Error HTTP ${res.status} al descargar archivo desde ${url}`);
  }

  const fileStream = createWriteStream(tempPath);
  await pipeline(Readable.fromWeb(res.body as WebReadableStream), fileStream);
  await verifyFileHash(tempPath, hashes);
  await fs.rename(tempPath, destPath);
}

async function downloadInBatches(tasks: (() => Promise<void>)[], concurrency = 5): Promise<void> {
  let index = 0;
  async function worker() {
    while (index < tasks.length) {
      const taskIndex = index++;
      const task = tasks[taskIndex];
      if (task) {
        try {
          await task();
        } catch (err) {
          console.warn(`[ContentInstaller] Advertencia al descargar archivo de modpack:`, err);
        }
      }
    }
  }

  const workerCount = Math.max(1, Math.min(concurrency, tasks.length));
  const workers = Array.from({ length: workerCount }, () => worker());
  await Promise.all(workers);
}

export class ContentInstallerService {
  constructor(
    private readonly dataDir: string = path.join(process.cwd(), 'data', 'servers'),
    private readonly curseforgeProvider?: CurseForgeProvider
  ) {}

  private getInstanceDir(instanceId: string): string {
    const safeId = path.basename(instanceId).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeId) {
      throw new Error(`ID de instancia inválido: ${instanceId}`);
    }
    return path.join(this.dataDir, safeId);
  }

  private getManifestPath(instanceId: string): string {
    return path.join(this.getInstanceDir(instanceId), 'singularity-manifest.json');
  }

  private async getInstanceLoader(instanceId: string): Promise<string | null> {
    try {
      const metaPath = path.join(this.getInstanceDir(instanceId), 'singularity-instance.json');
      const raw = await fs.readFile(metaPath, 'utf8');
      const data = JSON.parse(raw) as { loader?: string };
      return data.loader ? data.loader.toLowerCase() : null;
    } catch {
      return null;
    }
  }

  private async getWorldLevelName(instanceDir: string): Promise<string> {
    try {
      const propsPath = path.join(instanceDir, 'server.properties');
      const raw = await fs.readFile(propsPath, 'utf8');
      const match = raw.match(/^\s*level-name\s*=\s*(.+)$/m);
      const levelName = match?.[1]?.trim();
      if (levelName) {
        const sanitized = path.basename(levelName).replace(/[^a-zA-Z0-9_-]/g, '');
        if (sanitized) return sanitized;
      }
    } catch {
      // Default to 'world' if server.properties doesn't exist yet
    }
    return 'world';
  }

  /**
   * Computes the target subfolder considering both projectType and the server instance engine.
   * - Datapacks always go to datapacks/ (and sync to <level-name>/datapacks/).
   * - Modpacks unpack at instance root ('').
   * - On Paper/Purpur/Spigot servers, executable jars go to plugins/.
   * - On Fabric/NeoForge/Forge/Quilt servers, executable jars go to mods/.
   * - On Vanilla servers, content goes to datapacks/.
   */
  getSubfolder(projectType: ProjectType, serverLoader?: string | null): string {
    if (projectType === 'datapack') {
      return 'datapacks';
    }
    if (projectType === 'modpack') {
      return '';
    }

    const cleanLoader = serverLoader?.toLowerCase();
    if (cleanLoader && PLUGIN_LOADERS.has(cleanLoader)) {
      return 'plugins';
    }
    if (cleanLoader && MOD_LOADERS.has(cleanLoader)) {
      return 'mods';
    }
    if (cleanLoader === 'vanilla') {
      return 'datapacks';
    }

    switch (projectType) {
      case 'mod':
        return 'mods';
      case 'plugin':
        return 'plugins';
      default:
        return 'mods';
    }
  }

  async getStoredManifest(instanceId: string): Promise<InstanceManifest> {
    const manifestPath = this.getManifestPath(instanceId);
    try {
      const raw = await fs.readFile(manifestPath, 'utf8');
      return JSON.parse(raw) as InstanceManifest;
    } catch {
      return {
        instanceId,
        installedItems: [],
        updatedAt: new Date().toISOString()
      };
    }
  }

  async getManifest(instanceId: string): Promise<InstanceManifest> {
    const baseManifest = await this.getStoredManifest(instanceId);

    // Scan actual files on disk in mods/, plugins/, datapacks/, and <world>/datapacks/
    // to discover any custom user-uploaded .jar or .zip files
    const instanceDir = this.getInstanceDir(instanceId);
    const levelName = await this.getWorldLevelName(instanceDir);
    const trackedFiles = new Set(baseManifest.installedItems.map((item) => item.fileName.toLowerCase()));
    const customItems: InstalledItem[] = [];

    const foldersToScan: Array<{ folder: string; labelFolder: string; type: ProjectType }> = [
      { folder: 'plugins', labelFolder: 'plugins', type: 'plugin' },
      { folder: 'mods', labelFolder: 'mods', type: 'mod' },
      { folder: 'datapacks', labelFolder: 'datapacks', type: 'datapack' },
      { folder: path.join(levelName, 'datapacks'), labelFolder: 'datapacks', type: 'datapack' }
    ];

    for (const { folder, labelFolder, type } of foldersToScan) {
      const folderPath = path.join(instanceDir, folder);
      try {
        const entries = await fs.readdir(folderPath, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isFile()) {
            const lowerName = entry.name.toLowerCase();
            const isValidExt = type === 'datapack' ? lowerName.endsWith('.zip') : lowerName.endsWith('.jar');
            if (isValidExt && !trackedFiles.has(lowerName)) {
              let mtime = new Date().toISOString();
              try {
                const stat = await fs.stat(path.join(folderPath, entry.name));
                mtime = stat.mtime.toISOString();
              } catch {
                // Ignore stat error
              }

              customItems.push({
                id: `custom_${entry.name}`,
                projectId: `custom_${entry.name}`,
                providerId: 'custom',
                projectType: type,
                versionId: 'local',
                versionNumber: 'Personalizado',
                fileName: entry.name,
                destinationFolder: labelFolder,
                installedAt: mtime
              });
              trackedFiles.add(lowerName);
            }
          }
        }
      } catch {
        // Folder might not exist yet, ignore
      }
    }

    return {
      ...baseManifest,
      installedItems: [...baseManifest.installedItems, ...customItems]
    };
  }

  async saveManifest(manifest: InstanceManifest): Promise<void> {
    const manifestPath = this.getManifestPath(manifest.instanceId);
    await fs.mkdir(path.dirname(manifestPath), { recursive: true });
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  }

  private async resolveAndInstallModrinthDependencies(
    parentRequest: InstallContentRequest,
    serverLoader: string | null,
    visitedProjects: Set<string>,
    depth: number
  ): Promise<void> {
    try {
      const versionUrl = `https://api.modrinth.com/v2/version/${encodeURIComponent(parentRequest.versionId)}`;
      const res = await safeFetch(versionUrl);
      if (!res.ok || typeof (res as { json?: unknown }).json !== 'function') return;

      const versionData = (await res.json()) as {
        dependencies?: Array<{
          version_id?: string | null;
          project_id?: string | null;
          dependency_type?: string;
        }>;
      };

      const requiredDeps = (versionData.dependencies || []).filter(
        (d) => d.dependency_type === 'required' && (d.project_id || d.version_id)
      );
      if (requiredDeps.length === 0) return;

      const currentManifest = await this.getStoredManifest(parentRequest.instanceId);
      const installedProjectIds = new Set(currentManifest.installedItems.map((i) => i.projectId));

      for (const dep of requiredDeps) {
        const depProjectId = dep.project_id || undefined;
        if (depProjectId && (visitedProjects.has(depProjectId) || installedProjectIds.has(depProjectId))) {
          continue;
        }

        type ModrinthVersionLookup = {
          id: string;
          project_id: string;
          version_number: string;
          files: Array<{ url: string; filename: string; primary?: boolean; hashes?: { sha1?: string; sha512?: string } }>;
        };
        let depVersion: ModrinthVersionLookup | null = null;

        if (dep.version_id) {
          const depVerRes = await safeFetch(`https://api.modrinth.com/v2/version/${encodeURIComponent(dep.version_id)}`);
          if (depVerRes.ok && typeof (depVerRes as { json?: unknown }).json === 'function') {
            depVersion = (await depVerRes.json()) as ModrinthVersionLookup;
          }
        } else if (depProjectId) {
          const loadersParam = serverLoader ? `?loaders=${encodeURIComponent(JSON.stringify([serverLoader]))}` : '';
          const depProjRes = await safeFetch(
            `https://api.modrinth.com/v2/project/${encodeURIComponent(depProjectId)}/version${loadersParam}`
          );
          if (depProjRes.ok && typeof (depProjRes as { json?: unknown }).json === 'function') {
            const list = (await depProjRes.json()) as ModrinthVersionLookup[];
            depVersion = list[0] ?? null;
          }
        }

        const resolvedDep = depVersion as ModrinthVersionLookup | null;
        if (!resolvedDep || visitedProjects.has(resolvedDep.project_id) || installedProjectIds.has(resolvedDep.project_id)) {
          continue;
        }

        const file =
          resolvedDep.files?.find((f) => f.primary) ??
          resolvedDep.files?.[0];
        if (!file?.url || !file?.filename) continue;

        await this.install(
          {
            instanceId: parentRequest.instanceId,
            providerId: 'modrinth',
            projectId: resolvedDep.project_id,
            projectType: parentRequest.projectType,
            versionId: resolvedDep.id,
            versionNumber: resolvedDep.version_number,
            fileName: file.filename,
            downloadUrl: file.url,
            hashes: file.hashes
          },
          visitedProjects,
          depth + 1
        );
        installedProjectIds.add(resolvedDep.project_id);
      }
    } catch {
      // Non-fatal: dependency resolution should never break primary install when offline/mocked
    }
  }

  async install(
    request: InstallContentRequest,
    visitedProjects: Set<string> = new Set(),
    depth: number = 0
  ): Promise<InstalledItem> {
    const safeFileName = path.basename(request.fileName.trim());
    if (!safeFileName || safeFileName === '.' || safeFileName === '..') {
      throw new Error('Nombre de archivo inválido para instalación.');
    }
    const safeDownloadUrl = validateSafeDownloadUrl(request.downloadUrl);
    visitedProjects.add(request.projectId);
    let sanitizedRequest: InstallContentRequest = {
      ...request,
      fileName: safeFileName,
      downloadUrl: safeDownloadUrl
    };

    const instanceDir = this.getInstanceDir(sanitizedRequest.instanceId);
    const serverLoader = await this.getInstanceLoader(sanitizedRequest.instanceId);
    const isPluginEngine = Boolean(serverLoader && PLUGIN_LOADERS.has(serverLoader));
    const isModEngine = Boolean(serverLoader && MOD_LOADERS.has(serverLoader));
    const isDatapackTarget =
      sanitizedRequest.projectType === 'datapack' || serverLoader === 'vanilla';

    const fnLower = sanitizedRequest.fileName.toLowerCase();

    // 1A. Self-healing guard for DATAPACKS (or Vanilla servers):
    // If installing a Datapack (e.g. Terralith, Incendium, Nullscape) or onto a Vanilla server,
    // and the requested file is a .jar Mod/Plugin instead of a .zip Datapack, automatically resolve the Datapack .zip from Modrinth!
    if (isDatapackTarget && fnLower.endsWith('.jar')) {
      if (sanitizedRequest.providerId === 'modrinth') {
        try {
          const dpLoaders = JSON.stringify(['datapack']);
          const resolveUrl = `https://api.modrinth.com/v2/project/${encodeURIComponent(sanitizedRequest.projectId)}/version?loaders=${encodeURIComponent(dpLoaders)}`;
          const verRes = await fetch(resolveUrl, {
            headers: { 'User-Agent': 'NebulaX-Singularity/0.1.0 (contact@nebulaxstudio.top)' }
          });
          if (verRes.ok) {
            const dpVersions = (await verRes.json()) as Array<{
              id: string;
              version_number: string;
              files: Array<{ url: string; filename: string; primary?: boolean }>;
            }>;
            const bestDpVer = dpVersions[0];
            const zipFile =
              bestDpVer?.files?.find((f) => f.filename.toLowerCase().endsWith('.zip')) ??
              bestDpVer?.files?.find((f) => f.primary) ??
              bestDpVer?.files?.[0];
            if (bestDpVer && zipFile?.url && zipFile?.filename) {
              sanitizedRequest = {
                ...sanitizedRequest,
                versionId: bestDpVer.id,
                versionNumber: bestDpVer.version_number,
                fileName: path.basename(zipFile.filename),
                downloadUrl: validateSafeDownloadUrl(zipFile.url),
                projectType: 'datapack'
              };
            } else {
              throw new Error(
                `El archivo '${sanitizedRequest.fileName}' es un Mod/Plugin (.jar) y este proyecto no dispone de una versión Datapack (.zip) compatible.`
              );
            }
          }
        } catch (err: unknown) {
          if (err instanceof Error && err.message.includes('no dispone de una versión Datapack')) {
            throw err;
          }
        }
      } else if (!sanitizedRequest.force) {
        throw new Error(
          `El archivo '${sanitizedRequest.fileName}' es un archivo ejecutable (.jar) y no puede instalarse como Datapack (.zip).`
        );
      }
    }

    // 1B. Self-healing guard for PLUGIN ENGINES (Paper/Purpur/Spigot/Bukkit):
    // If target server is a Plugin engine and not installing a datapack/modpack,
    // but the requested fileName is explicitly a Mod loader build (e.g. Chunky-Fabric or Chunky-NeoForge),
    // automatically resolve the Bukkit/Paper/Spigot plugin build from Modrinth or reject incompatible mod JARs.
    const isExplicitModJar =
      /(?:^|[-_.])(fabric|neoforge|forge|quilt)(?:[-_.]|\.jar$)/i.test(fnLower) &&
      !/(bukkit|spigot|paper|purpur|folia)/i.test(fnLower);

    if (
      !isDatapackTarget &&
      sanitizedRequest.projectType !== 'modpack' &&
      isPluginEngine &&
      isExplicitModJar
    ) {
      if (sanitizedRequest.providerId === 'modrinth') {
        try {
          const pluginLoaders = JSON.stringify(['paper', 'purpur', 'spigot', 'bukkit', 'folia']);
          const resolveUrl = `https://api.modrinth.com/v2/project/${encodeURIComponent(sanitizedRequest.projectId)}/version?loaders=${encodeURIComponent(pluginLoaders)}`;
          const verRes = await fetch(resolveUrl, {
            headers: { 'User-Agent': 'NebulaX-Singularity/0.1.0 (contact@nebulaxstudio.top)' }
          });
          if (verRes.ok) {
            const pluginVersions = (await verRes.json()) as Array<{
              id: string;
              version_number: string;
              files: Array<{ url: string; filename: string; primary?: boolean }>;
            }>;
            const bestPluginVer = pluginVersions[0];
            const primaryFile =
              bestPluginVer?.files?.find((f) => f.filename.toLowerCase().endsWith('.jar') && f.primary) ??
              bestPluginVer?.files?.find((f) => f.primary) ??
              bestPluginVer?.files?.[0];
            if (bestPluginVer && primaryFile?.url && primaryFile?.filename) {
              sanitizedRequest = {
                ...sanitizedRequest,
                versionId: bestPluginVer.id,
                versionNumber: bestPluginVer.version_number,
                fileName: path.basename(primaryFile.filename),
                downloadUrl: validateSafeDownloadUrl(primaryFile.url),
                projectType: 'plugin'
              };
            } else {
              throw new Error(
                `El archivo '${sanitizedRequest.fileName}' es un Mod (Fabric/Forge/NeoForge) y este proyecto no dispone de una versión de Plugin compatible con ${serverLoader?.toUpperCase()}.`
              );
            }
          }
        } catch (err: unknown) {
          if (err instanceof Error && err.message.includes('no dispone de una versión de Plugin')) {
            throw err;
          }
        }
      } else if (!sanitizedRequest.force) {
        throw new Error(
          `El archivo '${sanitizedRequest.fileName}' es una versión de Mod (Fabric/Forge/NeoForge) y no puede ejecutarse como Plugin en un servidor ${serverLoader?.toUpperCase()}. Selecciona la edición Bukkit/Paper/Spigot.`
        );
      }
    }

    // 1C. Self-healing guard for MOD ENGINES (Fabric/NeoForge/Forge/Quilt):
    // If target server is a Mod engine (e.g. Fabric or NeoForge) and not installing a datapack/modpack,
    // but the requested fileName is explicitly a Plugin JAR (Bukkit/Paper/Spigot) or a DIFFERENT Mod Loader JAR (e.g. Forge on Fabric, or Fabric on NeoForge),
    // automatically resolve the matching Mod Loader build from Modrinth!
    if (
      !isDatapackTarget &&
      sanitizedRequest.projectType !== 'modpack' &&
      isModEngine &&
      serverLoader
    ) {
      const targetModRegex = new RegExp(
        `(?:^|[-_.])${serverLoader === 'quilt' ? '(quilt|fabric)' : serverLoader}(?:[-_.]|\\.jar$)`,
        'i'
      );
      const hasTargetModToken = targetModRegex.test(fnLower);

      const isExplicitPluginJar =
        /(?:^|[-_.])(bukkit|spigot|paper|purpur|folia)(?:[-_.]|\.jar$)/i.test(fnLower) &&
        !hasTargetModToken;

      const otherModLoaders = ['fabric', 'neoforge', 'forge', 'quilt'].filter(
        (l) => l !== serverLoader && !(serverLoader === 'quilt' && l === 'fabric')
      );
      const isWrongModLoaderJar =
        !hasTargetModToken &&
        otherModLoaders.some((l) =>
          new RegExp(`(?:^|[-_.])${l}(?:[-_.]|\\.jar$)`, 'i').test(fnLower)
        );

      if (isExplicitPluginJar || isWrongModLoaderJar) {
        if (sanitizedRequest.providerId === 'modrinth') {
          try {
            const modLoaders = JSON.stringify(
              serverLoader === 'quilt' ? ['quilt', 'fabric'] : [serverLoader]
            );
            const resolveUrl = `https://api.modrinth.com/v2/project/${encodeURIComponent(sanitizedRequest.projectId)}/version?loaders=${encodeURIComponent(modLoaders)}`;
            const verRes = await fetch(resolveUrl, {
              headers: { 'User-Agent': 'NebulaX-Singularity/0.1.0 (contact@nebulaxstudio.top)' }
            });
            if (verRes.ok) {
              const modVersions = (await verRes.json()) as Array<{
                id: string;
                version_number: string;
                files: Array<{ url: string; filename: string; primary?: boolean }>;
              }>;
              const bestModVer = modVersions[0];
              const primaryFile =
                bestModVer?.files?.find((f) => f.filename.toLowerCase().endsWith('.jar') && f.primary) ??
                bestModVer?.files?.find((f) => f.primary) ??
                bestModVer?.files?.[0];
              if (bestModVer && primaryFile?.url && primaryFile?.filename) {
                sanitizedRequest = {
                  ...sanitizedRequest,
                  versionId: bestModVer.id,
                  versionNumber: bestModVer.version_number,
                  fileName: path.basename(primaryFile.filename),
                  downloadUrl: validateSafeDownloadUrl(primaryFile.url),
                  projectType: 'mod'
                };
              } else {
                throw new Error(
                  `El archivo '${sanitizedRequest.fileName}' no es compatible con ${serverLoader.toUpperCase()} y este proyecto no dispone de una versión de Mod para ${serverLoader.toUpperCase()}.`
                );
              }
            }
          } catch (err: unknown) {
            if (err instanceof Error && err.message.includes('no dispone de una versión de Mod')) {
              throw err;
            }
          }
        } else if (!sanitizedRequest.force) {
          throw new Error(
            `El archivo '${sanitizedRequest.fileName}' pertenece a otro cargador y no puede ejecutarse en un servidor ${serverLoader.toUpperCase()}. Selecciona la versión para ${serverLoader.toUpperCase()}.`
          );
        }
      }
    }

    // 1D. Client-only mod prevention for dedicated servers
    const isModOnModEngine =
      !isPluginEngine &&
      !isDatapackTarget &&
      (sanitizedRequest.projectType === 'mod' || !sanitizedRequest.projectType);
    if (!sanitizedRequest.force && isModOnModEngine) {
      if (isClientOnlyMod(sanitizedRequest.fileName) || isClientOnlyMod(sanitizedRequest.projectId)) {
        throw new Error(
          `El mod '${sanitizedRequest.fileName}' es exclusivo de cliente (gráficos, sonido o interfaz) y no puede ejecutarse en un servidor dedicado porque causaría un crash al iniciar.`
        );
      }
    }

    // 2. Modpack / ZIP Archive extraction workflow (.mrpack or .zip when NOT a datapack)
    const isModpack =
      sanitizedRequest.projectType === 'modpack' ||
      sanitizedRequest.fileName.toLowerCase().endsWith('.mrpack') ||
      (sanitizedRequest.projectType !== 'datapack' &&
        !isDatapackTarget &&
        sanitizedRequest.fileName.toLowerCase().endsWith('.zip'));

    if (isModpack) {
      return this.installModpack(instanceDir, sanitizedRequest);
    }

    // 3. Single JAR / Datapack (.zip) file installation workflow
    const effectiveInputType: ProjectType = isDatapackTarget
      ? 'datapack'
      : sanitizedRequest.projectType;
    const subfolder = this.getSubfolder(effectiveInputType, serverLoader);
    const destinationDir = path.join(instanceDir, subfolder);
    await fs.mkdir(destinationDir, { recursive: true });

    const finalPath = path.join(destinationDir, sanitizedRequest.fileName);
    const tempPath = path.join(destinationDir, `temp-${Date.now()}-${sanitizedRequest.fileName}`);

    // Download content stream with SSRF redirect guard & hash verification
    const res = await safeFetch(sanitizedRequest.downloadUrl);

    if (!res.ok || !res.body) {
      throw new Error(
        `Error al descargar ${sanitizedRequest.fileName} desde ${sanitizedRequest.downloadUrl} (HTTP ${res.status})`
      );
    }

    // Write file atomically
    const fileStream = createWriteStream(tempPath);
    await pipeline(Readable.fromWeb(res.body as WebReadableStream), fileStream);
    await verifyFileHash(tempPath, sanitizedRequest.hashes);
    await fs.rename(tempPath, finalPath);

    // If installing a datapack, also mirror it into <level-name>/datapacks/ so Minecraft loads it automatically
    if (subfolder === 'datapacks') {
      try {
        const levelName = await this.getWorldLevelName(instanceDir);
        const worldDatapacksDir = path.join(instanceDir, levelName, 'datapacks');
        await fs.mkdir(worldDatapacksDir, { recursive: true });
        await fs.copyFile(finalPath, path.join(worldDatapacksDir, sanitizedRequest.fileName));
      } catch {
        // Non-fatal if world directory cannot be written
      }
    }

    // Record accurate effective type based on destination subfolder
    const effectiveProjectType: ProjectType =
      subfolder === 'plugins'
        ? 'plugin'
        : subfolder === 'datapacks'
        ? 'datapack'
        : subfolder === 'mods'
        ? 'mod'
        : sanitizedRequest.projectType;

    const installedItem: InstalledItem = {
      id: `${sanitizedRequest.providerId}-${sanitizedRequest.projectId}`,
      projectId: sanitizedRequest.projectId,
      providerId: sanitizedRequest.providerId,
      projectType: effectiveProjectType,
      versionId: sanitizedRequest.versionId,
      versionNumber: sanitizedRequest.versionNumber,
      fileName: sanitizedRequest.fileName,
      destinationFolder: subfolder,
      installedAt: new Date().toISOString()
    };

    // Update manifest
    const manifest = await this.getStoredManifest(sanitizedRequest.instanceId);
    const filtered = manifest.installedItems.filter(
      (item) => item.projectId !== sanitizedRequest.projectId
    );
    filtered.push(installedItem);

    await this.saveManifest({
      instanceId: sanitizedRequest.instanceId,
      installedItems: filtered,
      updatedAt: new Date().toISOString()
    });

    if (sanitizedRequest.providerId === 'modrinth' && depth < 2 && sanitizedRequest.versionId) {
      await this.resolveAndInstallModrinthDependencies(sanitizedRequest, serverLoader, visitedProjects, depth);
    }

    return installedItem;
  }

  private async installModpack(
    instanceDir: string,
    request: InstallContentRequest
  ): Promise<InstalledItem> {
    await fs.mkdir(instanceDir, { recursive: true });
    await fs.mkdir(path.join(instanceDir, 'mods'), { recursive: true });

    const tempArchive = path.join(instanceDir, `temp-modpack-${Date.now()}.zip`);
    const tempExtractDir = path.join(instanceDir, `temp-unpack-${Date.now()}`);

    // Download modpack archive
    const res = await safeFetch(request.downloadUrl);

    if (!res.ok || !res.body) {
      throw new Error(
        `Error al descargar modpack ${request.fileName} desde ${request.downloadUrl} (HTTP ${res.status})`
      );
    }

    const fileStream = createWriteStream(tempArchive);
    await pipeline(Readable.fromWeb(res.body as WebReadableStream), fileStream);

    try {
      // Extract ZIP / mrpack using system extractor
      await extractZip(tempArchive, tempExtractDir);

      let downloadedCount = 0;

      // 1. Modrinth Pack (modrinth.index.json)
      const modrinthIndexPath = path.join(tempExtractDir, 'modrinth.index.json');
      const hasModrinthIndex = await fs.access(modrinthIndexPath).then(() => true).catch(() => false);

      if (hasModrinthIndex) {
        const rawIndex = await fs.readFile(modrinthIndexPath, 'utf8');
        interface ModrinthFileEntry {
          path: string;
          hashes?: { sha1?: string; sha512?: string };
          env?: { client?: string; server?: string };
          downloads?: string[];
        }
        interface ModrinthPackData {
          files?: ModrinthFileEntry[];
        }

        const packData = JSON.parse(rawIndex) as ModrinthPackData;
        const downloadTasks: (() => Promise<void>)[] = [];

        for (const file of packData.files || []) {
          // Skip client-only mods
          if (file.env?.server === 'unsupported') continue;
          if (isClientOnlyMod(file.path)) continue;

          const downloadUrl = file.downloads?.[0];
          if (!downloadUrl) continue;

          const resolvedInstanceDir = path.resolve(instanceDir);
          const targetFile = path.resolve(resolvedInstanceDir, file.path);
          if (!targetFile.startsWith(resolvedInstanceDir + path.sep)) {
            continue;
          }
          downloadTasks.push(async () => {
            await downloadFile(downloadUrl, targetFile, file.hashes);
            downloadedCount++;
          });
        }

        await downloadInBatches(downloadTasks, 5);
      }

      // 2. CurseForge Pack (manifest.json)
      const curseforgeManifestPath = path.join(tempExtractDir, 'manifest.json');
      const hasCurseforgeManifest = await fs.access(curseforgeManifestPath).then(() => true).catch(() => false);

      if (hasCurseforgeManifest) {
        const rawManifest = await fs.readFile(curseforgeManifestPath, 'utf8');
        interface CurseForgePackData {
          files?: { projectID: number; fileID: number; required?: boolean }[];
        }

        const cfData = JSON.parse(rawManifest) as CurseForgePackData;
        const fileIds = (cfData.files || []).map((f) => f.fileID);

        if (fileIds.length > 0 && this.curseforgeProvider) {
          const filesMeta = await this.curseforgeProvider.getFilesByIds(fileIds);
          const downloadTasks: (() => Promise<void>)[] = [];

          for (const f of filesMeta) {
            if (isClientOnlyMod(f.fileName)) continue;

            const targetFile = path.join(instanceDir, 'mods', f.fileName);
            downloadTasks.push(async () => {
              await downloadFile(f.downloadUrl, targetFile);
              downloadedCount++;
            });
          }

          await downloadInBatches(downloadTasks, 5);
        }
      }

      // 3. Copy overrides directory (configs, scripts, defaultconfigs)
      const overridesDir = path.join(tempExtractDir, 'overrides');
      const hasOverrides = await fs.access(overridesDir).then(() => true).catch(() => false);
      if (hasOverrides) {
        await fs.cp(overridesDir, instanceDir, { recursive: true, force: true });
      }

      // 4. Copy server-overrides directory (Modrinth format)
      const serverOverridesDir = path.join(tempExtractDir, 'server-overrides');
      const hasServerOverrides = await fs.access(serverOverridesDir).then(() => true).catch(() => false);
      if (hasServerOverrides) {
        await fs.cp(serverOverridesDir, instanceDir, { recursive: true, force: true });
      }

      // 5. If pre-bundled mods exist in tempExtractDir/mods, copy them directly
      const extractedModsDir = path.join(tempExtractDir, 'mods');
      const hasExtractedMods = await fs.access(extractedModsDir).then(() => true).catch(() => false);
      if (hasExtractedMods) {
        await fs.cp(extractedModsDir, path.join(instanceDir, 'mods'), { recursive: true, force: true });
      }

      // 6. Prune any remaining client-only mods from mods/ folder
      const modsDir = path.join(instanceDir, 'mods');
      const prunedMods = await pruneClientOnlyMods(modsDir);

      const installedItem: InstalledItem = {
        id: `${request.providerId}-${request.projectId}`,
        projectId: request.projectId,
        providerId: request.providerId,
        projectType: 'modpack',
        versionId: request.versionId,
        versionNumber: request.versionNumber,
        fileName: request.fileName,
        destinationFolder: '',
        prunedClientMods: prunedMods,
        installedAt: new Date().toISOString()
      };

      // Update manifest
      const manifest = await this.getStoredManifest(request.instanceId);
      const filtered = manifest.installedItems.filter(
        (item) => item.projectId !== request.projectId
      );
      filtered.push(installedItem);

      await this.saveManifest({
        instanceId: request.instanceId,
        installedItems: filtered,
        updatedAt: new Date().toISOString()
      });

      return installedItem;
    } finally {
      // Cleanup temp files
      await fs.rm(tempArchive, { force: true }).catch(() => {});
      await fs.rm(tempExtractDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  async uninstall(instanceId: string, projectId: string): Promise<void> {
    const manifest = await this.getManifest(instanceId);
    const itemToUninstall = manifest.installedItems.find((item) => item.projectId === projectId);

    if (!itemToUninstall) {
      return;
    }

    const instanceDir = this.getInstanceDir(instanceId);
    const serverLoader = await this.getInstanceLoader(instanceId);
    const subfolder = itemToUninstall.destinationFolder ?? this.getSubfolder(itemToUninstall.projectType, serverLoader);
    const filePath = path.join(instanceDir, subfolder, itemToUninstall.fileName);

    try {
      await fs.unlink(filePath);
    } catch {
      // Ignore if already deleted from disk
    }

    if (subfolder === 'datapacks' || itemToUninstall.projectType === 'datapack') {
      try {
        const levelName = await this.getWorldLevelName(instanceDir);
        const worldDpPath = path.join(instanceDir, levelName, 'datapacks', itemToUninstall.fileName);
        await fs.unlink(worldDpPath);
      } catch {
        // Ignore if not in world/datapacks
      }
    }

    const updatedItems = manifest.installedItems.filter(
      (item) => item.projectId !== projectId && item.providerId !== 'custom'
    );
    await this.saveManifest({
      instanceId,
      installedItems: updatedItems,
      updatedAt: new Date().toISOString()
    });
  }
}
