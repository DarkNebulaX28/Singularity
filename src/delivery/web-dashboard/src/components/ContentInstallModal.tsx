import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  HardDrive,
  ShieldAlert,
  FolderCheck,
  Sparkles,
  Layers,
  Cpu,
  Package
} from 'lucide-react';
import { api } from '../services/api-client.js';
import { isClientOnlyMod } from '../utils/client-mod-filter.js';
import type { CatalogItemData } from './ContentCard.js';
import type { ServerInstanceData } from './ServerCard.js';
import { Button, ModalShell, SegmentedControl } from './ui/index.js';

interface ContentInstallModalProps {
  item: CatalogItemData | null;
  defaultServerId?: string;
  onClose: () => void;
  onSuccess: () => void;
}

interface ContentVersionData {
  id: string;
  versionNumber: string;
  fileName: string;
  downloadUrl: string;
  gameVersions: string[];
  loaders: string[];
}

export const ContentInstallModal: React.FC<ContentInstallModalProps> = ({
  item,
  defaultServerId,
  onClose,
  onSuccess
}) => {
  const [servers, setServers] = useState<ServerInstanceData[]>([]);
  const [isLoadingServers, setIsLoadingServers] = useState(true);
  const [selectedServerId, setSelectedServerId] = useState<string>(defaultServerId || '');
  const [versions, setVersions] = useState<ContentVersionData[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');
  const [isLoadingVersions, setIsLoadingVersions] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isModpack = item?.projectType === 'modpack';
  const [installMode, setInstallMode] = useState<'new_server' | 'existing_server'>('existing_server');
  const [artifactMode, setArtifactMode] = useState<'engine' | 'datapack'>('engine');

  const [newServerName, setNewServerName] = useState('');
  const [newServerLoader, setNewServerLoader] = useState<
    'fabric' | 'forge' | 'neoforge' | 'paper' | 'purpur' | 'spigot' | 'vanilla'
  >('paper');
  const [newServerGameVersion, setNewServerGameVersion] = useState('1.21.4');
  const [newServerMemoryMb, setNewServerMemoryMb] = useState(6144);
  const [newServerPort, setNewServerPort] = useState(25565);
  const [deployStep, setDeployStep] = useState<string | null>(null);

  const lowerCategories = (item?.categories ?? []).map((c) => c.toLowerCase());
  const hasDatapackSupport =
    item?.projectType === 'datapack' || lowerCategories.includes('datapack');
  const hasModOrPluginSupport =
    item?.projectType === 'mod' ||
    item?.projectType === 'plugin' ||
    lowerCategories.some((c) =>
      ['fabric', 'forge', 'neoforge', 'quilt', 'paper', 'spigot', 'bukkit', 'purpur', 'folia'].includes(c)
    );

  useEffect(() => {
    let active = true;
    setIsLoadingServers(true);
    api
      .get<ServerInstanceData[]>('/servers')
      .then((data) => {
        if (!active) return;
        const list = data || [];
        setServers(list);
        if (defaultServerId) {
          setSelectedServerId(defaultServerId);
        } else if (list.length > 0 && !selectedServerId && list[0]) {
          setSelectedServerId(list[0].id);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoadingServers(false);
      });
    return () => {
      active = false;
    };
  }, [defaultServerId]);

  useEffect(() => {
    if (!item) return;
    setNewServerName(item.title);
    setArtifactMode(item.projectType === 'datapack' ? 'datapack' : 'engine');

    if (defaultServerId && servers.some((s) => s.id === defaultServerId)) {
      setSelectedServerId(defaultServerId);
    } else if (servers.length > 0) {
      if (item.projectType === 'plugin') {
        const pluginServers = servers.filter((s) =>
          ['paper', 'purpur', 'spigot', 'bukkit'].includes(s.loader.toLowerCase())
        );
        const preferred = pluginServers[pluginServers.length - 1] || servers[servers.length - 1];
        if (preferred) setSelectedServerId(preferred.id);
      } else if (item.projectType === 'mod') {
        const modServers = servers.filter((s) =>
          ['fabric', 'neoforge', 'forge', 'quilt'].includes(s.loader.toLowerCase())
        );
        const exactMatch = modServers.filter((s) =>
          lowerCategories.includes(s.loader.toLowerCase())
        );
        const preferred =
          exactMatch[exactMatch.length - 1] ||
          modServers[modServers.length - 1] ||
          servers[servers.length - 1];
        if (preferred) setSelectedServerId(preferred.id);
      } else {
        const latest = servers[servers.length - 1];
        if (latest) setSelectedServerId(latest.id);
      }
    }

    if (item.projectType === 'modpack') {
      setInstallMode('new_server');
      setNewServerLoader('fabric');
    } else if (item.projectType === 'plugin') {
      setInstallMode(servers.length > 0 ? 'existing_server' : 'new_server');
      setNewServerLoader('paper');
    } else if (item.projectType === 'datapack') {
      setInstallMode(servers.length > 0 ? 'existing_server' : 'new_server');
      setNewServerLoader('paper');
    } else {
      setInstallMode(servers.length > 0 ? 'existing_server' : 'new_server');
      const preferredModLoader = (['fabric', 'neoforge', 'forge'] as const).find((l) =>
        lowerCategories.includes(l)
      );
      setNewServerLoader(preferredModLoader || 'fabric');
    }
  }, [item, servers, defaultServerId]);

  const targetServer = servers.find((s) => s.id === selectedServerId);
  const effectiveLoader =
    installMode === 'existing_server' ? targetServer?.loader : newServerLoader;
  const effectiveGameVersion =
    installMode === 'existing_server' ? targetServer?.gameVersion : newServerGameVersion;

  const isDatapackMode =
    !isModpack &&
    (artifactMode === 'datapack' ||
      (item?.projectType === 'datapack' && !hasModOrPluginSupport) ||
      effectiveLoader?.toLowerCase() === 'vanilla');

  const isPluginServer = Boolean(
    !isDatapackMode &&
      effectiveLoader &&
      ['paper', 'purpur', 'spigot', 'bukkit'].includes(effectiveLoader.toLowerCase())
  );

  const isModServer = Boolean(
    !isDatapackMode &&
      effectiveLoader &&
      ['fabric', 'neoforge', 'forge', 'quilt'].includes(effectiveLoader.toLowerCase())
  );

  useEffect(() => {
    if (!item) return;
    if (installMode === 'existing_server' && isLoadingServers) return;
    if (installMode === 'existing_server' && servers.length > 0 && !targetServer) return;

    let cancelled = false;
    setIsLoadingVersions(true);
    setErrorMsg(null);

    const queryParams = new URLSearchParams();
    const resolvedLoaderQuery = isDatapackMode ? 'datapack' : effectiveLoader;

    if (installMode === 'existing_server' && targetServer) {
      queryParams.set('gameVersion', targetServer.gameVersion);
      if (resolvedLoaderQuery) queryParams.set('loader', resolvedLoaderQuery);
    } else if (installMode === 'new_server' && !isModpack) {
      if (newServerGameVersion.trim()) {
        queryParams.set('gameVersion', newServerGameVersion.trim());
      }
      if (resolvedLoaderQuery) queryParams.set('loader', resolvedLoaderQuery);
    }

    api
      .get<ContentVersionData[]>(
        `/catalog/versions/${item.providerId}/${encodeURIComponent(item.id)}?${queryParams.toString()}`
      )
      .then((data) => {
        if (cancelled) return;
        if (data && data.length > 0) {
          setVersions(data);
          setSelectedVersionId(data[0]!.id);
        } else {
          setVersions([]);
          setSelectedVersionId('');
          setErrorMsg('No se encontraron versiones compatibles con este motor/versión.');
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Error al obtener versiones de contenido';
        setErrorMsg(msg);
        setVersions([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingVersions(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    item,
    installMode,
    isLoadingServers,
    servers.length,
    selectedServerId,
    targetServer?.gameVersion,
    targetServer?.loader,
    newServerLoader,
    newServerGameVersion,
    isModpack,
    isDatapackMode,
    effectiveLoader
  ]);

  const selectedVersion = versions.find((v) => v.id === selectedVersionId) || versions[0];

  useEffect(() => {
    if (isModpack && selectedVersion) {
      if (selectedVersion.loaders && selectedVersion.loaders.length > 0) {
        const found = selectedVersion.loaders.find((l) =>
          ['fabric', 'forge', 'neoforge', 'paper', 'purpur', 'spigot', 'quilt', 'vanilla'].includes(
            l.toLowerCase()
          )
        );
        if (found) {
          const l = found.toLowerCase();
          setNewServerLoader(l === 'quilt' ? 'fabric' : (l as any));
        }
      }

      if (selectedVersion.gameVersions && selectedVersion.gameVersions.length > 0) {
        const foundMc = selectedVersion.gameVersions.find((v) => /^\d+\.\d+(\.\d+)?$/.test(v));
        if (foundMc) {
          setNewServerGameVersion(foundMc);
        }
      }
    }
  }, [isModpack, selectedVersion]);

  if (!item) return null;

  const isClientMod =
    !isPluginServer &&
    !isDatapackMode &&
    (item.projectType === 'mod' || !item.projectType) &&
    (isClientOnlyMod(item.slug) ||
      isClientOnlyMod(item.title) ||
      (selectedVersion ? isClientOnlyMod(selectedVersion.fileName) : false));

  const targetSubfolder = isModpack
    ? ''
    : isDatapackMode
    ? 'datapacks'
    : isPluginServer || item.projectType === 'plugin'
    ? 'plugins'
    : 'mods';

  const resolvedInstallType: 'modpack' | 'datapack' | 'plugin' | 'mod' = isModpack
    ? 'modpack'
    : isDatapackMode
    ? 'datapack'
    : isPluginServer
    ? 'plugin'
    : 'mod';

  const handleInstall = async () => {
    if (!selectedVersion) return;

    setIsInstalling(true);
    setErrorMsg(null);

    try {
      if (installMode === 'new_server') {
        setDeployStep('Creando instancia del servidor...');
        const newServer = await api.post<ServerInstanceData>('/servers', {
          name: newServerName.trim() || item.title,
          loader: newServerLoader,
          gameVersion: newServerGameVersion,
          memoryMb: newServerMemoryMb,
          port: newServerPort
        });

        setDeployStep(
          resolvedInstallType === 'modpack'
            ? 'Descargando y extrayendo modpack...'
            : resolvedInstallType === 'datapack'
            ? 'Instalando datapack en /datapacks...'
            : `Instalando ${resolvedInstallType === 'plugin' ? 'plugin en /plugins' : `mod (${newServerLoader.toUpperCase()}) en /mods`}...`
        );

        await api.post('/catalog/install', {
          instanceId: newServer.id,
          providerId: item.providerId,
          projectId: item.id,
          projectType: resolvedInstallType,
          versionId: selectedVersion.id,
          versionNumber: selectedVersion.versionNumber,
          fileName: selectedVersion.fileName,
          downloadUrl: selectedVersion.downloadUrl
        });

        setSuccessMsg(`Servidor "${newServer.name}" creado y ${item.title} instalado.`);
      } else {
        if (!selectedServerId) {
          setErrorMsg('Selecciona un servidor de destino');
          setIsInstalling(false);
          return;
        }

        await api.post('/catalog/install', {
          instanceId: selectedServerId,
          providerId: item.providerId,
          projectId: item.id,
          projectType: resolvedInstallType,
          versionId: selectedVersion.id,
          versionNumber: selectedVersion.versionNumber,
          fileName: selectedVersion.fileName,
          downloadUrl: selectedVersion.downloadUrl
        });

        setSuccessMsg(
          `${item.title} (${selectedVersion.fileName}) instalado en /${targetSubfolder || 'raíz'}.`
        );
      }

      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1400);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al procesar la instalación');
    } finally {
      setIsInstalling(false);
      setDeployStep(null);
    }
  };

  const modalTitle = isModpack
    ? 'Desplegar Modpack'
    : isDatapackMode
    ? 'Instalar Datapack'
    : isPluginServer
    ? 'Instalar Plugin'
    : 'Instalar Mod';

  const modeBadge = isDatapackMode
    ? 'Datapack (.zip)'
    : isPluginServer
    ? `Plugin (${effectiveLoader?.toUpperCase()})`
    : `Mod (${effectiveLoader?.toUpperCase() || 'MOD'})`;

  return (
    <ModalShell
      isOpen
      onClose={onClose}
      title={modalTitle}
      subtitle={`${item.title} · ${item.providerId.toUpperCase()}`}
      icon={<Package className="w-4 h-4 text-emerald-400" />}
      badge={modeBadge}
      badgeTone={isDatapackMode ? 'amber' : isPluginServer ? 'cyan' : 'emerald'}
      maxWidth="xl"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={isInstalling}
            disabled={
              versions.length === 0 ||
              isClientMod ||
              (installMode === 'existing_server' && (!selectedServerId || servers.length === 0))
            }
            onClick={handleInstall}
            leftIcon={installMode === 'new_server' ? <Sparkles className="w-3.5 h-3.5" /> : undefined}
          >
            {isInstalling
              ? deployStep || 'Instalando...'
              : isClientMod
              ? 'Mod de Cliente Incompatible'
              : installMode === 'new_server'
              ? 'Crear Servidor e Instalar'
              : 'Confirmar e Instalar'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!isModpack && hasDatapackSupport && hasModOrPluginSupport && effectiveLoader?.toLowerCase() !== 'vanilla' && (
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl eh-recessed text-xs">
            <span className="text-slate-400 pl-1">Formato híbrido:</span>
            <SegmentedControl
              size="sm"
              value={artifactMode}
              onChange={setArtifactMode}
              options={[
                {
                  value: 'engine',
                  label: isPluginServer ? 'Plugin (.jar)' : `Mod ${effectiveLoader?.toUpperCase() || ''}`
                },
                { value: 'datapack', label: 'Datapack (.zip)' }
              ]}
            />
          </div>
        )}

        <SegmentedControl
          value={installMode}
          onChange={setInstallMode}
          options={[
            { value: 'existing_server', label: 'Servidor existente', icon: <HardDrive className="w-3.5 h-3.5 text-emerald-400" /> },
            { value: 'new_server', label: 'Crear nuevo servidor', icon: <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> }
          ]}
        />

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-center gap-2 animate-login-alert">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/25 text-emerald-200 text-xs flex items-center gap-2 animate-login-alert">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        {isClientMod && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 text-amber-200 text-xs flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
            <div className="leading-relaxed">
              <span className="font-semibold text-amber-300">Mod exclusivo de cliente:</span> Este mod es solo para el cliente de Minecraft y provocaría un fallo en un servidor dedicado.
            </div>
          </div>
        )}

        {installMode === 'existing_server' && (
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              1. Servidor de Destino
            </label>
            {servers.length === 0 ? (
              <div className="p-3 rounded-xl eh-recessed text-xs text-slate-400">
                No hay servidores creados. Usa la pestaña &ldquo;Crear nuevo servidor&rdquo;.
              </div>
            ) : (
              <select
                value={selectedServerId}
                onChange={(e) => setSelectedServerId(e.target.value)}
                className="w-full h-10 px-3 text-xs eh-recessed rounded-xl text-slate-100 font-mono focus:outline-none focus:border-emerald-400/60"
              >
                {servers.map((s) => (
                  <option key={s.id} value={s.id} className="bg-[#0b101a]">
                    {s.name} ({s.loader.toUpperCase()} &middot; MC {s.gameVersion})
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {installMode === 'new_server' && (
          <div className="p-4 rounded-2xl eh-recessed space-y-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <Layers className="w-4 h-4" />
              <span>1. Parámetros del Nuevo Servidor</span>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Nombre del Servidor
              </label>
              <input
                type="text"
                value={newServerName}
                onChange={(e) => setNewServerName(e.target.value)}
                placeholder="Ej. Mi Servidor Survival"
                className="w-full h-9 px-3 text-xs eh-recessed rounded-xl text-slate-100 font-mono focus:outline-none focus:border-emerald-400/60"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Motor (Loader)
                </label>
                <select
                  value={newServerLoader}
                  onChange={(e) => setNewServerLoader(e.target.value as any)}
                  className="w-full h-9 px-3 text-xs eh-recessed rounded-xl text-slate-100 font-mono focus:outline-none focus:border-emerald-400/60"
                >
                  <option value="paper" className="bg-[#0b101a]">Paper (Plugins)</option>
                  <option value="purpur" className="bg-[#0b101a]">Purpur (Plugins)</option>
                  <option value="spigot" className="bg-[#0b101a]">Spigot (Plugins)</option>
                  <option value="fabric" className="bg-[#0b101a]">Fabric (Mods)</option>
                  <option value="neoforge" className="bg-[#0b101a]">NeoForge (Mods)</option>
                  <option value="forge" className="bg-[#0b101a]">Forge (Mods)</option>
                  <option value="vanilla" className="bg-[#0b101a]">Vanilla</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Versión de Minecraft
                </label>
                <input
                  type="text"
                  value={newServerGameVersion}
                  onChange={(e) => setNewServerGameVersion(e.target.value)}
                  placeholder="1.21.4"
                  className="w-full h-9 px-3 text-xs eh-recessed rounded-xl text-slate-100 font-mono focus:outline-none focus:border-emerald-400/60"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                <span>Memoria RAM Asignada ({newServerMemoryMb} MB)</span>
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { label: '4 GB', val: 4096 },
                  { label: '6 GB', val: 6144 },
                  { label: '8 GB', val: 8192 },
                  { label: '12 GB', val: 12288 }
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => setNewServerMemoryMb(preset.val)}
                    className={`py-1.5 px-2 text-xs font-mono rounded-xl border transition-colors cursor-pointer tabular-nums ${
                      newServerMemoryMb === preset.val
                        ? 'bg-emerald-500/15 text-emerald-300 font-semibold border-emerald-400/45'
                        : 'bg-black/30 text-slate-400 border-white/[0.08] hover:border-white/[0.18]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Puerto del Servidor
              </label>
              <input
                type="number"
                value={newServerPort}
                onChange={(e) => setNewServerPort(parseInt(e.target.value, 10) || 25565)}
                className="w-full h-9 px-3 text-xs eh-recessed rounded-xl text-slate-100 font-mono tabular-nums focus:outline-none focus:border-emerald-400/60"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5 flex items-center justify-between">
            <span>2. Archivo Compatible ({versions.length})</span>
            {(isDatapackMode || effectiveLoader) && (
              <span className="text-[11px] font-mono text-cyan-300">
                {isDatapackMode ? 'DATAPACK (.ZIP)' : effectiveLoader?.toUpperCase()} ({effectiveGameVersion})
              </span>
            )}
          </label>
          {isLoadingVersions || isLoadingServers ? (
            <div className="flex items-center gap-2 p-3 rounded-xl eh-recessed text-xs text-slate-400 font-mono">
              <div className="w-3.5 h-3.5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin shrink-0" />
              <span>
                Filtrando archivos para {isDatapackMode ? 'DATAPACK (.ZIP)' : effectiveLoader?.toUpperCase() || 'servidor'}...
              </span>
            </div>
          ) : versions.length === 0 ? (
            <div className="p-3 rounded-xl eh-recessed text-xs text-slate-500 font-mono">
              Sin archivos compatibles disponibles para este motor.
            </div>
          ) : (
            <select
              value={selectedVersionId}
              onChange={(e) => setSelectedVersionId(e.target.value)}
              className="w-full h-10 px-3 text-xs eh-recessed rounded-xl text-slate-100 font-mono focus:outline-none focus:border-emerald-400/60"
            >
              {versions.map((v) => {
                const loaderTag =
                  v.loaders && v.loaders.length > 0
                    ? `[${v.loaders.slice(0, 3).join('/').toUpperCase()}] `
                    : '';
                return (
                  <option key={v.id} value={v.id} className="bg-[#0b101a]">
                    {loaderTag}v{v.versionNumber} &mdash; {v.fileName}
                  </option>
                );
              })}
            </select>
          )}
        </div>

        <div className="p-3 rounded-xl eh-recessed text-[11px] font-mono text-slate-400 space-y-1">
          <div className="flex items-center gap-1.5">
            <FolderCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="truncate">
              Destino:{' '}
              <span className="text-cyan-300">
                /data/servers/{installMode === 'existing_server' ? selectedServerId || '...' : 'nuevo_servidor'}
                {targetSubfolder ? `/${targetSubfolder}/` : '/'}
                {selectedVersion?.fileName || ''}
              </span>
            </span>
          </div>
          {isPluginServer && (
            <p className="text-[11px] text-emerald-300/90 font-sans">
              Se descargará en <code>/plugins</code> para {effectiveLoader?.toUpperCase()}.
            </p>
          )}
          {isModServer && (
            <p className="text-[11px] text-sky-300/90 font-sans">
              Se descargará la edición nativa para {effectiveLoader?.toUpperCase()} en <code>/mods</code>.
            </p>
          )}
          {isDatapackMode && (
            <p className="text-[11px] text-amber-300/90 font-sans">
              Se instalará el <code>.zip</code> en <code>/datapacks</code> y se sincronizará con <code>/world/datapacks</code>.
            </p>
          )}
        </div>
      </div>
    </ModalShell>
  );
};
