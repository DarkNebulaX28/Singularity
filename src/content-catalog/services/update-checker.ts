import type { IContentProvider } from '../providers/content-provider.interface.js';
import type { ContentInstallerService } from './content-installer.js';
import type { InstalledItem, ContentVersion } from '../models/catalog-item.js';

export interface AvailableUpdate {
  item: InstalledItem;
  latestVersion: ContentVersion;
}

export class UpdateCheckerService {
  constructor(
    private readonly providers: Map<string, IContentProvider>,
    private readonly installer: ContentInstallerService
  ) {}

  /**
   * Checks installed catalog items for an instance against their upstream providers
   * and returns items that have a newer compatible version available.
   */
  async checkUpdates(
    instanceId: string,
    gameVersion?: string,
    loader?: string
  ): Promise<AvailableUpdate[]> {
    const manifest = await this.installer.getStoredManifest(instanceId);
    const updates: AvailableUpdate[] = [];

    for (const item of manifest.installedItems) {
      if (!item.providerId || item.providerId === 'custom') continue;
      const provider = this.providers.get(item.providerId);
      if (!provider || !provider.isEnabled) continue;

      try {
        const versions = await provider.getVersions(item.projectId, gameVersion, loader);
        const latest = versions[0];
        if (!latest) continue;

        if (latest.id !== item.versionId && latest.versionNumber !== item.versionNumber) {
          updates.push({
            item,
            latestVersion: latest
          });
        }
      } catch {
        // Ignore single-provider lookup errors so other items still check cleanly
      }
    }

    return updates;
  }
}
