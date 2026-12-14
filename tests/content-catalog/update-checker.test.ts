import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import path from 'node:path';
import fs from 'node:fs/promises';
import { ContentInstallerService } from '../../src/content-catalog/services/content-installer.js';
import { UpdateCheckerService } from '../../src/content-catalog/services/update-checker.js';
import type { IContentProvider } from '../../src/content-catalog/providers/content-provider.interface.js';

describe('UpdateCheckerService', () => {
  const testServersDir = path.join(process.cwd(), 'data', 'test-update-checker');
  const instanceId = 'srv_update_test';
  let installer: ContentInstallerService;

  beforeEach(async () => {
    await fs.rm(testServersDir, { recursive: true, force: true }).catch(() => {});
    await fs.mkdir(path.join(testServersDir, instanceId), { recursive: true });
    installer = new ContentInstallerService(testServersDir);
    await installer.saveManifest({
      instanceId,
      updatedAt: new Date().toISOString(),
      installedItems: [
        {
          id: 'modrinth-fabric-api',
          projectId: 'fabric-api',
          providerId: 'modrinth',
          projectType: 'mod',
          versionId: 'ver_old',
          versionNumber: '0.90.0',
          fileName: 'fabric-api-0.90.0.jar',
          destinationFolder: 'mods',
          installedAt: new Date().toISOString()
        },
        {
          id: 'custom-local',
          projectId: 'custom_local.jar',
          providerId: 'custom',
          projectType: 'mod',
          versionId: 'local',
          versionNumber: 'Personalizado',
          fileName: 'local.jar',
          destinationFolder: 'mods',
          installedAt: new Date().toISOString()
        }
      ]
    });
  });

  afterEach(async () => {
    await fs.rm(testServersDir, { recursive: true, force: true }).catch(() => {});
  });

  it('should detect newer compatible versions and skip custom items', async () => {
    const mockProvider: IContentProvider = {
      id: 'modrinth',
      name: 'Modrinth',
      isEnabled: true,
      search: vi.fn(),
      getVersions: vi.fn().mockResolvedValue([
        {
          id: 'ver_new',
          projectId: 'fabric-api',
          versionNumber: '0.92.0',
          gameVersions: ['1.21.4'],
          loaders: ['fabric'],
          fileName: 'fabric-api-0.92.0.jar',
          downloadUrl: 'https://cdn.modrinth.com/fabric-api-0.92.0.jar',
          fileSize: 1024,
          hashes: {}
        }
      ])
    };

    const providers = new Map<string, IContentProvider>([['modrinth', mockProvider]]);
    const checker = new UpdateCheckerService(providers, installer);

    const updates = await checker.checkUpdates(instanceId, '1.21.4', 'fabric');
    expect(updates).toHaveLength(1);
    expect(updates[0]?.item.projectId).toBe('fabric-api');
    expect(updates[0]?.latestVersion.versionNumber).toBe('0.92.0');
  });

  it('should return empty list when installed item is already at latest version', async () => {
    const mockProvider: IContentProvider = {
      id: 'modrinth',
      name: 'Modrinth',
      isEnabled: true,
      search: vi.fn(),
      getVersions: vi.fn().mockResolvedValue([
        {
          id: 'ver_old',
          projectId: 'fabric-api',
          versionNumber: '0.90.0',
          gameVersions: ['1.21.4'],
          loaders: ['fabric'],
          fileName: 'fabric-api-0.90.0.jar',
          downloadUrl: 'https://cdn.modrinth.com/fabric-api-0.90.0.jar',
          fileSize: 1024,
          hashes: {}
        }
      ])
    };

    const providers = new Map<string, IContentProvider>([['modrinth', mockProvider]]);
    const checker = new UpdateCheckerService(providers, installer);

    const updates = await checker.checkUpdates(instanceId, '1.21.4', 'fabric');
    expect(updates).toHaveLength(0);
  });
});
