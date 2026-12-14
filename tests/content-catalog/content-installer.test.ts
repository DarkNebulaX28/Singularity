import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import path from 'node:path';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { ContentInstallerService } from '../../src/content-catalog/services/content-installer.js';
import type { InstallContentRequest } from '../../src/content-catalog/models/catalog-item.js';

function createMockStream(content: Buffer): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(content);
      controller.close();
    }
  });
}

describe('ContentInstallerService', () => {
  const testServersDir = path.join(process.cwd(), 'data', 'test-catalog-servers');
  const instanceId = 'srv_test_installer';
  const instanceDir = path.join(testServersDir, instanceId);

  let installer: ContentInstallerService;

  beforeEach(async () => {
    try {
      await fs.rm(testServersDir, { recursive: true, force: true });
    } catch {}
    await fs.mkdir(path.join(instanceDir, 'mods'), { recursive: true });
    await fs.mkdir(path.join(instanceDir, 'plugins'), { recursive: true });
    await fs.mkdir(path.join(instanceDir, 'datapacks'), { recursive: true });

    installer = new ContentInstallerService(testServersDir);
  });

  afterEach(async () => {
    try {
      await fs.rm(testServersDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup
    }
  });

  it('should install a server mod into mods/ folder and record it in singularity-manifest.json', async () => {
    const mockFileContent = Buffer.from('mock-jar-content');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      body: createMockStream(mockFileContent)
    } as unknown as Response);

    const request: InstallContentRequest = {
      instanceId,
      providerId: 'modrinth',
      projectId: 'fabric-api',
      projectType: 'mod',
      versionId: 'ver_01',
      versionNumber: '0.92.0',
      fileName: 'fabric-api-0.92.0.jar',
      downloadUrl: 'https://example.com/fabric-api-0.92.0.jar',
      hashes: {
        sha1: createHash('sha1').update(mockFileContent).digest('hex')
      }
    };

    const installed = await installer.install(request);

    expect(installed.fileName).toBe('fabric-api-0.92.0.jar');
    expect(installed.projectType).toBe('mod');

    // Check file on disk
    const targetFile = path.join(instanceDir, 'mods', 'fabric-api-0.92.0.jar');
    const exists = await fs
      .access(targetFile)
      .then(() => true)
      .catch(() => false);
    expect(exists).toBe(true);

    // Check manifest
    const manifest = await installer.getManifest(instanceId);
    expect(manifest.installedItems.length).toBe(1);
    expect(manifest.installedItems[0]?.fileName).toBe('fabric-api-0.92.0.jar');
  });

  it('should reject a client-only mod on dedicated server with an informative error', async () => {
    const request: InstallContentRequest = {
      instanceId,
      providerId: 'modrinth',
      projectId: 'sodium',
      projectType: 'mod',
      versionId: 'ver_sodium',
      versionNumber: '0.5.8',
      fileName: 'sodium-fabric-0.5.8.jar',
      downloadUrl: 'https://example.com/sodium-fabric-0.5.8.jar'
    };

    await expect(installer.install(request)).rejects.toThrow(
      /es exclusivo de cliente/
    );
  });

  it('should automatically route mods and plugins to plugins/ folder on a Paper server instance', async () => {
    // Write Paper server metadata
    await fs.writeFile(
      path.join(instanceDir, 'singularity-instance.json'),
      JSON.stringify({ loader: 'paper', gameVersion: '1.21.4' })
    );

    const mockFileContent = Buffer.from('mock-auraskills-content');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      body: createMockStream(mockFileContent)
    } as unknown as Response);

    // Request comes with projectType: 'mod' (like Modrinth categorizes AuraSkills)
    const request: InstallContentRequest = {
      instanceId,
      providerId: 'modrinth',
      projectId: 'uDdZAVls',
      projectType: 'mod',
      versionId: '9rSJ3THD',
      versionNumber: '2.4.0',
      fileName: 'AuraSkills-2.4.0.jar',
      downloadUrl: 'https://cdn.modrinth.com/data/uDdZAVls/versions/9rSJ3THD/AuraSkills-2.4.0.jar'
    };

    const installed = await installer.install(request);

    // Check that it was placed in plugins/ and not mods/
    const pluginPath = path.join(instanceDir, 'plugins', 'AuraSkills-2.4.0.jar');
    const modPath = path.join(instanceDir, 'mods', 'AuraSkills-2.4.0.jar');

    const inPlugins = await fs.access(pluginPath).then(() => true).catch(() => false);
    const inMods = await fs.access(modPath).then(() => true).catch(() => false);

    expect(inPlugins).toBe(true);
    expect(inMods).toBe(false);
    expect(installed.projectType).toBe('plugin');
  });

  it('should uninstall an item, delete its file and remove from manifest', async () => {
    const mockFileContent = Buffer.from('mock-plugin-content');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      body: createMockStream(mockFileContent)
    } as unknown as Response);

    const request: InstallContentRequest = {
      instanceId,
      providerId: 'modrinth',
      projectId: 'plugin_01',
      projectType: 'plugin',
      versionId: 'v1',
      versionNumber: '1.0.0',
      fileName: 'viaversion.jar',
      downloadUrl: 'https://example.com/viaversion.jar'
    };

    await installer.install(request);
    let manifest = await installer.getManifest(instanceId);
    expect(manifest.installedItems.length).toBe(1);

    // Uninstall
    await installer.uninstall(instanceId, 'plugin_01');
    manifest = await installer.getManifest(instanceId);
    expect(manifest.installedItems.length).toBe(0);

    const fileStillExists = await fs
      .access(path.join(instanceDir, 'plugins', 'viaversion.jar'))
      .then(() => true)
      .catch(() => false);
    expect(fileStillExists).toBe(false);
  });

  it('should discover custom user-uploaded .jar files on disk and allow uninstalling them', async () => {
    // Manually place custom plugin and mod on disk
    await fs.writeFile(path.join(instanceDir, 'plugins', 'CustomAuth.jar'), 'custom-auth-bytes');
    await fs.writeFile(path.join(instanceDir, 'mods', 'CustomWeaponMod.jar'), 'custom-weapon-bytes');

    const manifest = await installer.getManifest(instanceId);
    const customPlugin = manifest.installedItems.find((i) => i.fileName === 'CustomAuth.jar');
    const customMod = manifest.installedItems.find((i) => i.fileName === 'CustomWeaponMod.jar');

    expect(customPlugin).toBeDefined();
    expect(customPlugin?.providerId).toBe('custom');
    expect(customPlugin?.projectType).toBe('plugin');
    expect(customPlugin?.versionNumber).toBe('Personalizado');

    expect(customMod).toBeDefined();
    expect(customMod?.providerId).toBe('custom');
    expect(customMod?.projectType).toBe('mod');
    expect(customMod?.versionNumber).toBe('Personalizado');

    // Uninstall custom plugin
    await installer.uninstall(instanceId, customPlugin!.projectId);
    const manifestAfter = await installer.getManifest(instanceId);
    expect(manifestAfter.installedItems.some((i) => i.fileName === 'CustomAuth.jar')).toBe(false);

    const pluginExists = await fs
      .access(path.join(instanceDir, 'plugins', 'CustomAuth.jar'))
      .then(() => true)
      .catch(() => false);
    expect(pluginExists).toBe(false);
  });

  it('should block SSRF download URLs targeting localhost or private networks (SEC-03)', async () => {
    const ssrfRequest: InstallContentRequest = {
      instanceId,
      providerId: 'modrinth',
      projectId: 'ssrf-test',
      projectType: 'mod',
      versionId: 'v1',
      versionNumber: '1.0.0',
      fileName: 'mod.jar',
      downloadUrl: 'http://127.0.0.1:8080/internal-secret.jar'
    };

    await expect(installer.install(ssrfRequest)).rejects.toThrow(/No se permiten descargas desde direcciones locales o redes privadas/);

    const metadataRequest: InstallContentRequest = {
      ...ssrfRequest,
      downloadUrl: 'http://169.254.169.254/latest/meta-data/'
    };

    await expect(installer.install(metadataRequest)).rejects.toThrow(/No se permiten descargas desde direcciones locales o redes privadas/);
  });

  it('should sanitize path traversal sequences in fileName during install (SEC-03)', async () => {
    const mockFileContent = Buffer.from('safe-content');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      body: createMockStream(mockFileContent)
    } as unknown as Response);

    const request: InstallContentRequest = {
      instanceId,
      providerId: 'modrinth',
      projectId: 'traversal-test',
      projectType: 'mod',
      versionId: 'v1',
      versionNumber: '1.0.0',
      fileName: '../../escaped.jar',
      downloadUrl: 'https://example.com/escaped.jar'
    };

    const installed = await installer.install(request);
    expect(installed.fileName).toBe('escaped.jar');

    const safePath = path.join(instanceDir, 'mods', 'escaped.jar');
    const existsInMods = await fs.access(safePath).then(() => true).catch(() => false);
    expect(existsInMods).toBe(true);
  });

  it('should install a .zip datapack into datapacks/ and world/datapacks/ without treating it as a modpack', async () => {
    await fs.writeFile(
      path.join(instanceDir, 'singularity-instance.json'),
      JSON.stringify({ loader: 'paper', gameVersion: '1.21.4' })
    );

    const mockZipContent = Buffer.from('mock-datapack-zip-bytes');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      body: createMockStream(mockZipContent)
    } as unknown as Response);

    const request: InstallContentRequest = {
      instanceId,
      providerId: 'modrinth',
      projectId: 'terralith',
      projectType: 'datapack',
      versionId: 'ver_dp_1',
      versionNumber: '2.5.8',
      fileName: 'Terralith_1.21_v2.5.8.zip',
      downloadUrl: 'https://cdn.modrinth.com/data/terralith/Terralith_1.21_v2.5.8.zip'
    };

    const installed = await installer.install(request);

    expect(installed.projectType).toBe('datapack');
    expect(installed.destinationFolder).toBe('datapacks');
    expect(installed.fileName).toBe('Terralith_1.21_v2.5.8.zip');

    // Verify it exists in both /datapacks and /world/datapacks
    const dpRootFile = path.join(instanceDir, 'datapacks', 'Terralith_1.21_v2.5.8.zip');
    const dpWorldFile = path.join(instanceDir, 'world', 'datapacks', 'Terralith_1.21_v2.5.8.zip');

    const inDpRoot = await fs.access(dpRootFile).then(() => true).catch(() => false);
    const inDpWorld = await fs.access(dpWorldFile).then(() => true).catch(() => false);

    expect(inDpRoot).toBe(true);
    expect(inDpWorld).toBe(true);
  });

  it('should self-heal when installing a hybrid project onto a Fabric mod server if a Bukkit/Forge jar was passed', async () => {
    await fs.writeFile(
      path.join(instanceDir, 'singularity-instance.json'),
      JSON.stringify({ loader: 'fabric', gameVersion: '1.21.4' })
    );

    const mockJarContent = Buffer.from('mock-chunky-fabric-jar');
    globalThis.fetch = vi
      .fn()
      // Call 1: Modrinth self-healing lookup for loaders=["fabric"]
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [
          {
            id: 'ver_chunky_fabric',
            version_number: '1.4.27',
            files: [
              {
                url: 'https://cdn.modrinth.com/data/fALzjamp/versions/ver_chunky_fabric/Chunky-Fabric-1.4.27.jar',
                filename: 'Chunky-Fabric-1.4.27.jar',
                primary: true
              }
            ]
          }
        ]
      } as unknown as Response)
      // Call 2: Actual file download
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        body: createMockStream(mockJarContent)
      } as unknown as Response);

    const request: InstallContentRequest = {
      instanceId,
      providerId: 'modrinth',
      projectId: 'fALzjamp',
      projectType: 'mod',
      versionId: 'ver_chunky_bukkit',
      versionNumber: '1.4.27',
      fileName: 'Chunky-Bukkit-1.4.27.jar',
      downloadUrl: 'https://cdn.modrinth.com/data/fALzjamp/versions/ver_chunky_bukkit/Chunky-Bukkit-1.4.27.jar'
    };

    const installed = await installer.install(request);

    expect(installed.fileName).toBe('Chunky-Fabric-1.4.27.jar');
    expect(installed.projectType).toBe('mod');
    expect(installed.destinationFolder).toBe('mods');

    const modFile = path.join(instanceDir, 'mods', 'Chunky-Fabric-1.4.27.jar');
    const existsInMods = await fs.access(modFile).then(() => true).catch(() => false);
    expect(existsInMods).toBe(true);
  });

  it('should reject file when SHA-1 hash verification fails', async () => {
    const mockFileContent = Buffer.from('corrupted-or-tampered-bytes');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      body: createMockStream(mockFileContent)
    } as unknown as Response);

    const request: InstallContentRequest = {
      instanceId,
      providerId: 'modrinth',
      projectId: 'hash-test',
      projectType: 'mod',
      versionId: 'v1',
      versionNumber: '1.0.0',
      fileName: 'tampered.jar',
      downloadUrl: 'https://example.com/tampered.jar',
      hashes: {
        sha1: '0000000000000000000000000000000000000000'
      }
    };

    await expect(installer.install(request)).rejects.toThrow(/Verificación de integridad/);
  });

  it('should block SSRF HTTP 302 redirect targeting localhost', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 302,
      headers: new Headers({ location: 'http://127.0.0.1:8080/internal' })
    } as unknown as Response);

    const request: InstallContentRequest = {
      instanceId,
      providerId: 'modrinth',
      projectId: 'ssrf-redirect',
      projectType: 'mod',
      versionId: 'v1',
      versionNumber: '1.0.0',
      fileName: 'redirect.jar',
      downloadUrl: 'https://example.com/redirect.jar'
    };

    await expect(installer.install(request)).rejects.toThrow(/SSRF/);
  });

  it('should automatically resolve and install required Modrinth dependencies', async () => {
    await fs.writeFile(
      path.join(instanceDir, 'singularity-instance.json'),
      JSON.stringify({ loader: 'fabric', gameVersion: '1.21.4' })
    );

    const modBytes = Buffer.from('sodium-extra-bytes');
    const depBytes = Buffer.from('fabric-api-dep-bytes');

    globalThis.fetch = vi
      .fn()
      // 1. Download primary mod
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        body: createMockStream(modBytes)
      } as unknown as Response)
      // 2. Lookup primary mod version dependencies
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          dependencies: [{ project_id: 'fabric-api', version_id: 'ver_fapi', dependency_type: 'required' }]
        })
      } as unknown as Response)
      // 3. Lookup dependency version details
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'ver_fapi',
          project_id: 'fabric-api',
          version_number: '0.110.0',
          files: [
            {
              url: 'https://cdn.modrinth.com/data/fabric-api/fabric-api-0.110.0.jar',
              filename: 'fabric-api-0.110.0.jar',
              primary: true,
              hashes: { sha1: createHash('sha1').update(depBytes).digest('hex') }
            }
          ]
        })
      } as unknown as Response)
      // 4. Download dependency jar
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        body: createMockStream(depBytes)
      } as unknown as Response)
      // 5. Dependency version dependencies lookup (empty)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ dependencies: [] })
      } as unknown as Response);

    const request: InstallContentRequest = {
      instanceId,
      providerId: 'modrinth',
      projectId: 'lithium',
      projectType: 'mod',
      versionId: 'ver_lithium',
      versionNumber: '0.14.0',
      fileName: 'lithium-fabric-0.14.0.jar',
      downloadUrl: 'https://cdn.modrinth.com/data/lithium/lithium-fabric-0.14.0.jar',
      hashes: { sha1: createHash('sha1').update(modBytes).digest('hex') }
    };

    await installer.install(request);

    const manifest = await installer.getManifest(instanceId);
    expect(manifest.installedItems.some((i) => i.projectId === 'lithium')).toBe(true);
    expect(manifest.installedItems.some((i) => i.projectId === 'fabric-api')).toBe(true);
    const depExists = await fs.access(path.join(instanceDir, 'mods', 'fabric-api-0.110.0.jar')).then(() => true).catch(() => false);
    expect(depExists).toBe(true);
  });
});
