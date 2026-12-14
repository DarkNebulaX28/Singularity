import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Package,
  Trash2,
  Box,
  Layers,
  Database,
  Plus,
  Upload,
  AlertCircle,
  CheckCircle2,
  Search,
  RotateCw,
  ArrowUpCircle
} from 'lucide-react';
import { api } from '../services/api-client.js';
import { useDialog } from '../context/DialogContext.js';
import { Button, SegmentedControl } from './ui/index.js';

interface UpdateVersionData {
  id: string;
  projectId: string;
  versionNumber: string;
  fileName: string;
  downloadUrl: string;
  hashes?: { sha1?: string; sha512?: string };
}

interface AvailableUpdateEntry {
  item: InstalledItemData;
  latestVersion: UpdateVersionData;
}

export interface InstalledItemData {
  id: string;
  projectId: string;
  providerId: string;
  projectType: 'mod' | 'plugin' | 'modpack' | 'datapack';
  versionId: string;
  versionNumber: string;
  fileName: string;
  destinationFolder?: string;
  installedAt: string;
}

interface ManifestResponse {
  instanceId: string;
  installedItems: InstalledItemData[];
}

interface InstalledContentListProps {
  serverId: string;
  loader?: string;
  onExploreCatalog: () => void;
}

export const InstalledContentList: React.FC<InstalledContentListProps> = ({
  serverId,
  loader,
  onExploreCatalog
}) => {
  const { confirm, alert, toast } = useDialog();
  const [items, setItems] = useState<InstalledItemData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'plugin' | 'mod' | 'datapack' | 'custom'>('all');
  const [updatesMap, setUpdatesMap] = useState<Record<string, UpdateVersionData>>({});
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [isUpdatingAll, setIsUpdatingAll] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isPluginEngine = Boolean(
    loader && ['paper', 'purpur', 'spigot', 'bukkit'].includes(loader.toLowerCase())
  );
  const isVanillaEngine = Boolean(loader && loader.toLowerCase() === 'vanilla');
  const defaultFolder = isVanillaEngine ? 'datapacks' : isPluginEngine ? 'plugins' : 'mods';
  const uploadButtonLabel = isVanillaEngine
    ? 'Subir Datapack (.zip)'
    : isPluginEngine
    ? 'Subir Plugin (.jar) / .zip'
    : 'Subir Mod (.jar) / .zip';

  const fetchInstalled = useCallback(
    async (quiet = false) => {
      if (!quiet) setIsRefreshing(true);
      try {
        const data = await api.get<ManifestResponse>(`/catalog/installed/${serverId}`);
        setItems(data.installedItems || []);
      } catch {
        // ignore
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [serverId]
  );

  useEffect(() => {
    fetchInstalled();
  }, [fetchInstalled]);

  const handleUploadFiles = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setIsUploading(true);

    const jarFiles: File[] = [];
    const zipFiles: File[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (!f) continue;
      if (f.name.toLowerCase().endsWith('.zip')) {
        zipFiles.push(f);
      } else {
        jarFiles.push(f);
      }
    }

    const targetFoldersDesc: string[] = [];
    if (jarFiles.length > 0) targetFoldersDesc.push(`/${defaultFolder}`);
    if (zipFiles.length > 0) targetFoldersDesc.push('/datapacks');

    setUploadStatus(`Subiendo ${files.length} archivo(s) a ${targetFoldersDesc.join(' y ')}...`);

    try {
      if (jarFiles.length > 0) {
        const jarData = new FormData();
        for (const jf of jarFiles) jarData.append('files', jf);
        await api.upload(`/servers/${serverId}/files/upload?path=${defaultFolder}`, jarData);
      }
      if (zipFiles.length > 0) {
        const zipData = new FormData();
        for (const zf of zipFiles) zipData.append('files', zf);
        await api.upload(`/servers/${serverId}/files/upload?path=datapacks`, zipData);
      }

      const msg = `${files.length} archivo(s) instalado(s) en ${targetFoldersDesc.join(' y ')} con éxito.`;
      setUploadStatus(msg);
      toast(msg, 'success');
      await fetchInstalled(true);
      setTimeout(() => setUploadStatus(null), 4000);
    } catch (err: unknown) {
      const errMsg = `Error al subir: ${err instanceof Error ? err.message : String(err)}`;
      setUploadStatus(errMsg);
      toast(errMsg, 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleUninstall = async (projectId: string, fileName: string) => {
    const ok = await confirm({
      title: 'Desinstalar Contenido',
      message: `¿Desinstalar "${fileName}"? Se eliminará el archivo del servidor de forma permanente.`,
      confirmLabel: 'Desinstalar',
      variant: 'danger'
    });
    if (!ok) return;

    setIsDeleting(projectId);
    try {
      await api.delete(`/catalog/installed/${serverId}/${projectId}`);
      toast(`${fileName} desinstalado`, 'info');
      await fetchInstalled(true);
    } catch (err: unknown) {
      await alert({
        title: 'Error al Desinstalar',
        message: err instanceof Error ? err.message : 'Error al desinstalar archivo',
        variant: 'error'
      });
    } finally {
      setIsDeleting(null);
    }
  };

  const handleCheckUpdates = async () => {
    setIsCheckingUpdates(true);
    try {
      const res = await api.get<{ instanceId: string; updates: AvailableUpdateEntry[] }>(
        `/catalog/updates/${serverId}`
      );
      const nextMap: Record<string, UpdateVersionData> = {};
      for (const entry of res.updates || []) {
        nextMap[entry.item.projectId] = entry.latestVersion;
      }
      setUpdatesMap(nextMap);
      const count = Object.keys(nextMap).length;
      toast(
        count > 0
          ? `${count} actualización(es) disponible(s)`
          : 'Todo el contenido del catálogo está al día',
        count > 0 ? 'info' : 'success'
      );
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Error al buscar actualizaciones', 'error');
    } finally {
      setIsCheckingUpdates(false);
    }
  };

  const handleUpdateItem = async (item: InstalledItemData, latest: UpdateVersionData) => {
    setUpdatingId(item.projectId);
    try {
      await api.post('/catalog/install', {
        instanceId: serverId,
        providerId: item.providerId,
        projectId: item.projectId,
        projectType: item.projectType,
        versionId: latest.id,
        versionNumber: latest.versionNumber,
        fileName: latest.fileName,
        downloadUrl: latest.downloadUrl,
        hashes: latest.hashes
      });
      setUpdatesMap((prev) => {
        const copy = { ...prev };
        delete copy[item.projectId];
        return copy;
      });
      toast(`${item.fileName} actualizado a v${latest.versionNumber}`, 'success');
      await fetchInstalled(true);
    } catch (err: unknown) {
      await alert({
        title: 'Error al Actualizar',
        message: err instanceof Error ? err.message : 'No se pudo actualizar el elemento',
        variant: 'error'
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleUpdateAll = async () => {
    const entries = items
      .filter((it) => updatesMap[it.projectId])
      .map((it) => ({ item: it, latest: updatesMap[it.projectId]! }));
    if (entries.length === 0) return;

    setIsUpdatingAll(true);
    let updatedCount = 0;
    for (const { item, latest } of entries) {
      try {
        await api.post('/catalog/install', {
          instanceId: serverId,
          providerId: item.providerId,
          projectId: item.projectId,
          projectType: item.projectType,
          versionId: latest.id,
          versionNumber: latest.versionNumber,
          fileName: latest.fileName,
          downloadUrl: latest.downloadUrl,
          hashes: latest.hashes
        });
        updatedCount++;
      } catch {
        // continue
      }
    }
    setUpdatesMap({});
    setIsUpdatingAll(false);
    toast(`${updatedCount} elemento(s) actualizado(s) correctamente`, 'success');
    await fetchInstalled(true);
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (typeFilter === 'plugin' && item.projectType !== 'plugin' && item.destinationFolder !== 'plugins') {
        return false;
      }
      if (typeFilter === 'mod' && item.projectType !== 'mod' && item.destinationFolder !== 'mods') {
        return false;
      }
      if (typeFilter === 'datapack' && item.projectType !== 'datapack' && item.destinationFolder !== 'datapacks') {
        return false;
      }
      if (typeFilter === 'custom' && item.providerId !== 'custom') {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.fileName.toLowerCase().includes(q) ||
          item.projectId.toLowerCase().includes(q) ||
          item.providerId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, typeFilter, searchQuery]);

  const getIcon = (type: string) => {
    switch (type) {
      case 'mod':
        return <Box className="w-4 h-4 text-sky-400" />;
      case 'plugin':
        return <Package className="w-4 h-4 text-cyan-400" />;
      case 'datapack':
        return <Database className="w-4 h-4 text-amber-400" />;
      default:
        return <Layers className="w-4 h-4 text-purple-400" />;
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 text-center text-xs font-mono text-slate-500">
        Cargando elementos instalados...
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          handleUploadFiles(e.dataTransfer.files);
        }
      }}
      className={`eh-surface rounded-2xl p-5 flex flex-col space-y-4 transition-[border-color,box-shadow] duration-150 ${
        isDragOver ? 'border-emerald-400/60 ring-2 ring-emerald-400/20' : ''
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-white/[0.06] gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Package className="w-4 h-4 text-emerald-400" />
            <span>Mods, Plugins y Datapacks</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono tabular-nums bg-white/[0.05] text-emerald-300 border border-white/[0.08]">
              {items.length} archivos
            </span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Arrastra archivos <code className="text-cyan-300 font-mono">.jar</code> o <code className="text-amber-300 font-mono">.zip</code> aquí para instalar en <code className="text-slate-300 font-mono">/{defaultFolder}</code> o <code className="text-slate-300 font-mono">/datapacks</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="file"
            ref={fileInputRef}
            accept=".jar,.zip,.mrpack"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                handleUploadFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />

          <Button
            variant="ghost"
            size="sm"
            onClick={() => fetchInstalled()}
            disabled={isRefreshing}
            title="Re-escanear carpetas /mods y /plugins"
            aria-label="Refrescar contenido"
          >
            <RotateCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-cyan-400' : ''}`} />
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleCheckUpdates}
            disabled={isCheckingUpdates || items.length === 0}
            leftIcon={<ArrowUpCircle className={`w-3.5 h-3.5 text-cyan-400 ${isCheckingUpdates ? 'animate-pulse' : ''}`} />}
          >
            {isCheckingUpdates ? 'Buscando...' : 'Buscar Actualizaciones'}
          </Button>

          {Object.keys(updatesMap).length > 1 && (
            <Button
              variant="warning"
              size="sm"
              loading={isUpdatingAll}
              leftIcon={<ArrowUpCircle className="w-3.5 h-3.5" />}
              onClick={handleUpdateAll}
            >
              {isUpdatingAll ? 'Actualizando...' : `Actualizar Todo (${Object.keys(updatesMap).length})`}
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            loading={isUploading}
            leftIcon={<Upload className="w-3.5 h-3.5 text-emerald-400" />}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploadButtonLabel}
          </Button>

          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={onExploreCatalog}
          >
            Explorar Catálogo
          </Button>
        </div>
      </div>

      {uploadStatus && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center gap-2 animate-login-alert ${
            uploadStatus.startsWith('Error')
              ? 'bg-rose-500/10 border border-rose-500/25 text-rose-200'
              : 'bg-emerald-500/10 border border-emerald-400/25 text-emerald-200'
          }`}
        >
          {isUploading ? (
            <div className="w-3.5 h-3.5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin shrink-0" />
          ) : uploadStatus.startsWith('Error') ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{uploadStatus}</span>
        </div>
      )}

      {items.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar archivo instalado (.jar)..."
              className="w-full h-9 pl-8 pr-3 rounded-xl eh-recessed text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-400/50"
            />
          </div>

          <SegmentedControl
            size="sm"
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: 'all', label: 'Todos' },
              { value: 'plugin', label: 'Plugins' },
              { value: 'mod', label: 'Mods' },
              { value: 'datapack', label: 'Datapacks' },
              { value: 'custom', label: 'Manual' }
            ]}
          />
        </div>
      )}

      {items.length === 0 ? (
        <div className="py-12 text-center border border-dashed border-white/[0.1] rounded-2xl bg-black/20">
          <Package className="w-8 h-8 text-slate-600 mx-auto mb-2" />
          <h4 className="text-xs font-semibold text-slate-200">No hay contenido instalado</h4>
          <p className="text-[11px] text-slate-500 mt-1 max-w-sm mx-auto mb-4">
            Arrastra tus archivos <code className="text-slate-300">.jar</code> aquí para subirlos a <code className="text-slate-300">/{defaultFolder}</code> o explora el Catálogo Singularity.
          </p>
          <div className="flex items-center justify-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Upload className="w-3.5 h-3.5 text-emerald-400" />}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploadButtonLabel}
            </Button>
            <Button variant="primary" size="sm" onClick={onExploreCatalog}>
              Abrir Catálogo
            </Button>
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-8 text-center text-xs font-mono text-slate-500 border border-dashed border-white/[0.08] rounded-xl">
          No hay archivos que coincidan con &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <div className="space-y-2">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between p-3 rounded-xl eh-recessed hover:border-white/[0.15] transition-colors gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.07] shrink-0">
                  {getIcon(item.projectType)}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-white font-mono truncate">
                      {item.fileName}
                    </span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.2 rounded-md uppercase font-medium border ${
                        item.destinationFolder === 'plugins' || item.projectType === 'plugin'
                          ? 'bg-cyan-500/10 text-cyan-300 border-cyan-400/25'
                          : item.destinationFolder === 'datapacks' || item.projectType === 'datapack'
                          ? 'bg-amber-500/10 text-amber-300 border-amber-400/25'
                          : 'bg-sky-500/10 text-sky-300 border-sky-400/25'
                      }`}
                    >
                      /{item.destinationFolder || defaultFolder}
                    </span>
                    {item.providerId === 'custom' ? (
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-md bg-purple-500/15 text-purple-300 border border-purple-400/25">
                        Manual
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded-md bg-white/[0.04] text-slate-400 border border-white/[0.07]">
                        v{item.versionNumber}
                      </span>
                    )}
                    <span className="text-[10px] font-mono text-slate-500 uppercase">
                      {item.providerId}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-slate-500 block mt-0.5">
                    {item.providerId === 'custom'
                      ? `Detectado en disco · ${new Date(item.installedAt).toLocaleString()}`
                      : `Instalado desde catálogo · ${new Date(item.installedAt).toLocaleString()}`}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {updatesMap[item.projectId] && (
                  <Button
                    variant="warning"
                    size="xs"
                    disabled={updatingId === item.projectId || isUpdatingAll}
                    loading={updatingId === item.projectId}
                    leftIcon={<ArrowUpCircle className="w-3.5 h-3.5" />}
                    onClick={() => handleUpdateItem(item, updatesMap[item.projectId]!)}
                  >
                    {updatingId === item.projectId
                      ? 'Actualizando...'
                      : `v${updatesMap[item.projectId]!.versionNumber}`}
                  </Button>
                )}

                <Button
                  variant="ghost"
                  size="xs"
                  disabled={isDeleting === item.projectId}
                  onClick={() => handleUninstall(item.projectId, item.fileName)}
                  title="Desinstalar y eliminar archivo"
                  aria-label="Desinstalar"
                  className="hover:text-rose-300 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
