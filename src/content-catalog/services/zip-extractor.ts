import path from 'node:path';
import fs from 'node:fs/promises';
import { existsSync, realpathSync } from 'node:fs';
import AdmZip from 'adm-zip';

const MAX_ZIP_ENTRIES = 10_000;
const MAX_UNCOMPRESSED_BYTES = 1024 * 1024 * 1024; // 1 GB

/**
 * Extracts a ZIP archive safely into a destination directory with strict Zip-Slip,
 * symlink, and Zip-Bomb protections without invoking external shell tools.
 */
export async function extractZip(archivePath: string, targetDir: string): Promise<void> {
  const resolvedTarget = path.resolve(targetDir);
  await fs.mkdir(resolvedTarget, { recursive: true });
  const realTarget = realpathSync(resolvedTarget);

  const zip = new AdmZip(archivePath);
  const entries = zip.getEntries();

  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new Error(`Archivo ZIP bloqueado: excede el límite de ${MAX_ZIP_ENTRIES} entradas.`);
  }

  let totalUncompressedBytes = 0;

  for (const entry of entries) {
    const entryName = entry.entryName.replace(/\\/g, '/');
    if (!entryName || entryName.includes('\0')) continue;

    const unixMode = (entry.header.attr >>> 16) & 0o170000;
    if (unixMode === 0o120000) {
      throw new Error(`Archivo ZIP bloqueado por seguridad (symlink no permitido): ${entryName}`);
    }

    const candidatePath = path.resolve(realTarget, entryName);
    const isExact = candidatePath === realTarget;
    const isInside = candidatePath.startsWith(realTarget + path.sep);
    if (!isExact && !isInside) {
      throw new Error(`Archivo ZIP bloqueado por seguridad (Zip-Slip detectado): ${entryName}`);
    }

    // Verify existing ancestor is inside realTarget
    let probe = path.dirname(candidatePath);
    while (!existsSync(probe)) {
      const parent = path.dirname(probe);
      if (parent === probe) break;
      probe = parent;
    }
    if (existsSync(probe)) {
      const realProbe = realpathSync(probe);
      if (realProbe !== realTarget && !realProbe.startsWith(realTarget + path.sep)) {
        throw new Error(`Archivo ZIP bloqueado por seguridad (escape de symlink): ${entryName}`);
      }
    }

    if (entry.isDirectory) {
      await fs.mkdir(candidatePath, { recursive: true });
    } else {
      totalUncompressedBytes += entry.header.size || 0;
      if (totalUncompressedBytes > MAX_UNCOMPRESSED_BYTES) {
        throw new Error('Archivo ZIP bloqueado: tamaño descomprimido excede el límite permitido (1 GB).');
      }
      await fs.mkdir(path.dirname(candidatePath), { recursive: true });
      const data = entry.getData();
      await fs.writeFile(candidatePath, data);
    }
  }
}
