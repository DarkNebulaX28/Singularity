import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import {
  Play,
  Square,
  RotateCw,
  Terminal as TerminalIcon,
  Sliders,
  Package,
  HardDrive,
  Code2,
  Download,
  Copy,
  Check,
  Activity,
  AlertTriangle,
  X,
  ChevronDown,
  FolderOpen,
  Archive,
  Clock,
  Cpu
} from 'lucide-react';
import { api } from '../services/api-client.js';
import { useDialog } from '../context/DialogContext.js';
import type { ServerInstanceData } from '../components/ServerCard.js';
import { ConsoleTerminal } from '../components/ConsoleTerminal.js';
import { PlayerManager, type PlayerData } from '../components/PlayerManager.js';
import { CrashAlertBanner, type CrashDiagnosticData } from '../components/CrashAlertBanner.js';
import { MetricSparkline } from '../components/MetricSparkline.js';
import { Button } from '../components/ui/index.js';

const InstalledContentList = lazy(() =>
  import('../components/InstalledContentList.js').then((m) => ({ default: m.InstalledContentList }))
);
const PropertiesEditor = lazy(() =>
  import('../components/PropertiesEditor.js').then((m) => ({ default: m.PropertiesEditor }))
);
const FileManager = lazy(() =>
  import('../components/FileManager.js').then((m) => ({ default: m.FileManager }))
);
const BackupManager = lazy(() =>
  import('../components/BackupManager.js').then((m) => ({ default: m.BackupManager }))
);
const TaskScheduler = lazy(() =>
  import('../components/TaskScheduler.js').then((m) => ({ default: m.TaskScheduler }))
);

interface ServerDetailPageProps {
  serverId: string;
  onBack: () => void;
  onNavigateToCatalog?: () => void;
}

const MAX_METRIC_SAMPLES = 16;

export const ServerDetailPage: React.FC<ServerDetailPageProps> = ({
  serverId,
  onNavigateToCatalog
}) => {
  const { toast } = useDialog();
  const [server, setServer] = useState<ServerInstanceData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    'console' | 'files' | 'properties' | 'content' | 'backups' | 'scheduler'
  >('console');
  const [activeCrash, setActiveCrash] = useState<CrashDiagnosticData | null>(null);
  const [isActing, setIsActing] = useState(false);
  const [isDownloadingJar, setIsDownloadingJar] = useState(false);
  const [jarDownloadMsg, setJarDownloadMsg] = useState<string | null>(null);
  const [actionErrorMsg, setActionErrorMsg] = useState<string | null>(null);
  const [copiedSftp, setCopiedSftp] = useState(false);

  const [players, setPlayers] = useState<PlayerData[]>([]);
  const [metrics, setMetrics] = useState<{
    cpuPercent: number;
    memoryBytes: number;
    uptimeSeconds: number;
  } | null>(null);
  const [cpuHistory, setCpuHistory] = useState<number[]>([]);
  const [ramHistory, setRamHistory] = useState<number[]>([]);

  const formatUptime = (seconds: number): string => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Desktop IDE Bridge Integration
  const isDesktop =
    typeof window !== 'undefined' &&
    (Boolean(window.singularityDesktop?.isElectron) ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');
  const [availableIdes, setAvailableIdes] = useState<
    Array<{ id: string; name: string; isAvailable: boolean }>
  >([]);
  const [isIdeMenuOpen, setIsIdeMenuOpen] = useState(false);
  const [ideFeedbackMsg, setIdeFeedbackMsg] = useState<string | null>(null);
  const ideMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isDesktop) {
      const desktopApi = window.singularityDesktop;
      if (desktopApi?.getAvailableIdes) {
        desktopApi
          .getAvailableIdes()
          .then((ides) => setAvailableIdes(ides))
          .catch(() => {});
      } else {
        api
          .get<Array<{ id: string; name: string; isAvailable: boolean }>>('/servers/ides')
          .then((ides) => setAvailableIdes(ides))
          .catch(() => {});
      }
    }
  }, [isDesktop]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ideMenuRef.current && !ideMenuRef.current.contains(e.target as Node)) {
        setIsIdeMenuOpen(false);
      }
    };
    if (isIdeMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isIdeMenuOpen]);

  const handleStatusChange = useCallback((status: string) => {
    setServer((prev) => (prev ? { ...prev, status: status as ServerInstanceData['status'] } : prev));
  }, []);

  const handlePlayerEvent = useCallback((event: unknown) => {
    const ev = event as { type: string; username: string };
    if (ev.type === 'join') {
      setPlayers((prev) => [
        ...prev.filter((p) => p.username !== ev.username),
        { username: ev.username, joinedAt: new Date().toISOString() }
      ]);
    } else if (ev.type === 'leave') {
      setPlayers((prev) => prev.filter((p) => p.username !== ev.username));
    }
  }, []);

  const handleOpenInIde = async (preferred?: string) => {
    if (!server) return;
    const desktopApi = window.singularityDesktop as
      | (typeof window.singularityDesktop & {
          openInIde: (
            id: string,
            ide?: string,
            extra?: Record<string, unknown>
          ) => Promise<{ success: boolean; ideUsed: string; error?: string }>;
        })
      | undefined;
    const ideToUse = preferred || localStorage.getItem('singularity_preferred_ide') || 'antigravity';
    setIsIdeMenuOpen(false);

    try {
      if (desktopApi?.openInIde) {
        try {
          setIdeFeedbackMsg('Sincronizando IDE...');
          let syncFiles: Array<{ relativePath: string; content: string }> | undefined;
          try {
            const bundle = await api.get<{ files: Array<{ relativePath: string; content: string }> }>(
              `/servers/${server.id}/files/workspace-bundle`
            );
            syncFiles = bundle.files;
          } catch {
            // Ignore bundle error if offline or local
          }

          const res = await desktopApi.openInIde(server.id, ideToUse, {
            syncFiles,
            remoteApiUrl: window.location.origin,
            authToken: localStorage.getItem('singularity_token') || undefined
          });
          if (res.success) {
            localStorage.setItem('singularity_preferred_ide', ideToUse);
            setIdeFeedbackMsg(`Abierto en ${res.ideUsed}`);
            setTimeout(() => setIdeFeedbackMsg(null), 3500);
            return;
          } else {
            setIdeFeedbackMsg(null);
            setActionErrorMsg(res.error || 'No se pudo abrir el editor seleccionado.');
            return;
          }
        } catch {
          setIdeFeedbackMsg(null);
        }
      }

      const res = await api.post<{ success: boolean; ideUsed: string; error?: string }>(
        `/servers/${server.id}/open-ide`,
        { ide: ideToUse }
      );
      if (res.success) {
        localStorage.setItem('singularity_preferred_ide', ideToUse);
        setIdeFeedbackMsg(`Abierto en ${res.ideUsed}`);
        setTimeout(() => setIdeFeedbackMsg(null), 3000);
      } else {
        setActionErrorMsg(res.error || 'No se pudo abrir el editor seleccionado.');
      }
    } catch (err: unknown) {
      setActionErrorMsg(err instanceof Error ? err.message : 'Error al invocar IDE');
    }
  };

  const copySftp = () => {
    const sftpHost = window.location.hostname || 'localhost';
    navigator.clipboard.writeText(`sftp://admin@${sftpHost}:2022`);
    setCopiedSftp(true);
    toast('URI SFTP (:2022) copiada', 'success');
    setTimeout(() => setCopiedSftp(false), 2000);
  };

  const handleDownloadJar = async () => {
    if (!server) return;
    setIsDownloadingJar(true);
    setJarDownloadMsg(null);
    setActionErrorMsg(null);
    try {
      const res = await api.post<{ message: string }>(`/servers/${server.id}/download-jar`);
      setJarDownloadMsg(res.message || 'server.jar descargado exitosamente');
      setTimeout(() => setJarDownloadMsg(null), 6000);
    } catch (err: unknown) {
      setActionErrorMsg(err instanceof Error ? err.message : 'Error al descargar server.jar');
    } finally {
      setIsDownloadingJar(false);
    }
  };

  const fetchServerDetails = useCallback(async () => {
    try {
      const data = await api.get<
        ServerInstanceData & {
          players?: PlayerData[];
          metrics?: { cpuPercent: number; memoryBytes: number; uptimeSeconds: number } | null;
        }
      >(`/servers/${serverId}`);
      setServer(data);
      if (Array.isArray(data.players)) {
        setPlayers(data.players);
      }
      if (data.metrics) {
        setMetrics(data.metrics);
      } else {
        setMetrics(null);
      }
    } catch {
      // ignore
    } finally {
      setIsLoading(false);
    }
  }, [serverId]);

  useEffect(() => {
    setCpuHistory([]);
    setRamHistory([]);
    fetchServerDetails();
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        fetchServerDetails();
      }
    }, 15000);
    const onVisibilityChange = () => {
      if (!document.hidden) {
        fetchServerDetails();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [fetchServerDetails]);

  if (isLoading || !server) {
    return (
      <div className="py-20 text-center text-xs font-mono text-slate-500">
        Cargando detalles de la instancia {serverId}...
      </div>
    );
  }

  const isOnline = server.status === 'online';
  const ramUsedMb = metrics ? Math.round(metrics.memoryBytes / (1024 * 1024)) : 0;

  const handleStart = async () => {
    setIsActing(true);
    setActionErrorMsg(null);
    try {
      await api.post(`/servers/${server.id}/start`);
      fetchServerDetails();
    } catch (err: unknown) {
      setActionErrorMsg(err instanceof Error ? err.message : 'Error al iniciar servidor');
    } finally {
      setIsActing(false);
    }
  };

  const handleStop = async () => {
    setIsActing(true);
    setActionErrorMsg(null);
    try {
      await api.post(`/servers/${server.id}/stop`);
      fetchServerDetails();
    } catch (err: unknown) {
      setActionErrorMsg(err instanceof Error ? err.message : 'Error al detener servidor');
    } finally {
      setIsActing(false);
    }
  };

  const handleRestart = async () => {
    setIsActing(true);
    setActionErrorMsg(null);
    try {
      await api.post(`/servers/${server.id}/restart`);
      fetchServerDetails();
    } catch (err: unknown) {
      setActionErrorMsg(err instanceof Error ? err.message : 'Error al reiniciar servidor');
    } finally {
      setIsActing(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-3 overflow-hidden">
      {/* Compact Single-Row Action & Spec Bar */}
      <div className="eh-surface rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap text-xs font-mono tabular-nums">
          <span className="px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-300 border border-cyan-400/25 font-medium">
            {server.loader.toUpperCase()} {server.gameVersion}
          </span>
          <span className="text-slate-400">
            RAM {server.memoryMb >= 1024 ? `${(server.memoryMb / 1024).toFixed(1)} GB` : `${server.memoryMb} MB`}
          </span>
          {server.pid && <span className="text-slate-500">&middot; PID {server.pid}</span>}
          {isOnline && metrics && (
            <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-400/25 text-[11px]">
              <Activity className="w-3 h-3" />
              <span>
                CPU {metrics.cpuPercent.toFixed(1)}% &middot; {ramUsedMb}/{server.memoryMb} MB &middot;{' '}
                {formatUptime(metrics.uptimeSeconds)}
              </span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isOnline && (
            <Button
              variant="secondary"
              size="sm"
              loading={isDownloadingJar}
              leftIcon={<Download className="w-3.5 h-3.5 text-emerald-400" />}
              onClick={handleDownloadJar}
              title="Descargar o verificar server.jar desde el repositorio oficial"
            >
              {isDownloadingJar ? 'Descargando...' : 'Instalar Jar'}
            </Button>
          )}

          {isDesktop && (
            <div className="relative inline-flex items-center" ref={ideMenuRef}>
              <button
                type="button"
                onClick={() => handleOpenInIde()}
                className="h-8 px-3 rounded-l-xl bg-white/[0.05] hover:bg-white/[0.09] text-cyan-300 border border-r-0 border-white/[0.09] font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Abrir directorio de la instancia en tu editor preferido"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{ideFeedbackMsg || 'Abrir en IDE'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsIdeMenuOpen((prev) => !prev)}
                aria-label="Seleccionar editor"
                className="h-8 px-2 rounded-r-xl bg-white/[0.05] hover:bg-white/[0.09] text-cyan-300 border border-white/[0.09] text-xs flex items-center transition-colors cursor-pointer"
                title="Seleccionar editor o explorador"
              >
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    isIdeMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isIdeMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-60 rounded-2xl eh-glass z-50 py-1.5 animate-eh-modal">
                  <div className="px-3 py-1.5 text-[10px] font-mono text-slate-400 uppercase tracking-wider border-b border-white/[0.06] mb-1">
                    Abrir instancia en
                  </div>
                  {availableIdes.length > 0 ? (
                    availableIdes.map((ide) => (
                      <button
                        key={ide.id}
                        type="button"
                        onClick={() => handleOpenInIde(ide.id)}
                        className="w-full px-3 py-2 text-left text-xs flex items-center justify-between text-slate-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          {ide.id === 'explorer' ? (
                            <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                          ) : (
                            <Code2 className="w-3.5 h-3.5 text-cyan-400" />
                          )}
                          <span className="font-medium">{ide.name}</span>
                        </div>
                        {ide.isAvailable ? (
                          <span className="text-[10px] font-mono text-emerald-300 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-400/25">
                            Listo
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono text-slate-500">No detectado</span>
                        )}
                      </button>
                    ))
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenInIde('antigravity')}
                        className="w-full px-3 py-2 text-left text-xs flex items-center gap-2 text-slate-200 hover:bg-white/[0.06] cursor-pointer"
                      >
                        <Code2 className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Antigravity IDE</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenInIde('vscode')}
                        className="w-full px-3 py-2 text-left text-xs flex items-center gap-2 text-slate-200 hover:bg-white/[0.06] cursor-pointer"
                      >
                        <Code2 className="w-3.5 h-3.5 text-blue-400" />
                        <span>Visual Studio Code</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenInIde('explorer')}
                        className="w-full px-3 py-2 text-left text-xs flex items-center gap-2 text-slate-200 hover:bg-white/[0.06] cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                        <span>Explorador de Archivos</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {isOnline ? (
            <>
              <Button
                variant="danger"
                size="sm"
                disabled={isActing}
                onClick={handleStop}
                leftIcon={<Square className="w-3.5 h-3.5" />}
              >
                Detener
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={isActing}
                onClick={handleRestart}
                leftIcon={<RotateCw className="w-3.5 h-3.5" />}
              >
                Reiniciar
              </Button>
            </>
          ) : (
            <Button
              variant="primary"
              size="sm"
              disabled={isActing}
              onClick={handleStart}
              leftIcon={<Play className="w-3.5 h-3.5 fill-current" />}
            >
              Iniciar Servidor
            </Button>
          )}
        </div>
      </div>

      {jarDownloadMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/25 text-emerald-200 text-xs flex items-center gap-2 animate-login-alert shrink-0">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{jarDownloadMsg}</span>
        </div>
      )}

      {actionErrorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-center justify-between gap-3 animate-login-alert shrink-0">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-rose-300">No se pudo completar la operación:</p>
              <p className="mt-0.5 text-rose-100">{actionErrorMsg}</p>
              {actionErrorMsg.includes('SFTP') && (
                <div className="mt-2">
                  <Button
                    variant="secondary"
                    size="xs"
                    leftIcon={copiedSftp ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    onClick={copySftp}
                  >
                    Copiar URL SFTP (:2022)
                  </Button>
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActionErrorMsg(null)}
            className="p-1 hover:bg-white/[0.08] rounded-lg text-rose-300 shrink-0 cursor-pointer"
            aria-label="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {activeCrash && (
        <CrashAlertBanner
          diagnostic={activeCrash}
          onDismiss={() => setActiveCrash(null)}
          onAction={async (code) => {
            try {
              const res = await api.post<{ success: boolean; message: string }>(
                `/servers/${server.id}/auto-fix`,
                { code }
              );
              toast(res.message || 'Corrección aplicada automáticamente', 'success');
              setActiveCrash(null);
              await fetchServerDetails();
            } catch (err: unknown) {
              toast(
                err instanceof Error ? err.message : 'No se pudo aplicar la auto-reparación',
                'error'
              );
              if (code === 'OUT_OF_MEMORY') {
                setActiveTab('properties');
              }
            }
          }}
        />
      )}

      {/* Modern Recessed Pill Navigation Tabs */}
      <div className="shrink-0">
        <div className="eh-recessed rounded-2xl p-1 inline-flex items-center gap-1 max-w-full overflow-x-auto no-scrollbar text-xs">
          {[
            { id: 'console' as const, label: 'Consola', icon: TerminalIcon },
            { id: 'files' as const, label: 'Archivos', icon: FolderOpen },
            { id: 'properties' as const, label: 'Propiedades', icon: Sliders },
            { id: 'content' as const, label: 'Mods & Plugins', icon: Package },
            { id: 'backups' as const, label: 'Backups', icon: Archive },
            { id: 'scheduler' as const, label: 'Tareas', icon: Clock }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-medium whitespace-nowrap transition-[background-color,color,border-color] duration-150 cursor-pointer ${
                  isActive
                    ? 'bg-white/[0.09] text-white border border-white/[0.12]'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-400' : ''}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Panels */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <Suspense
          fallback={
            <div className="h-full flex items-center justify-center text-xs font-mono text-slate-500">
              Cargando módulo...
            </div>
          }
        >
          {activeTab === 'console' && (
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 h-full min-h-0">
              {/* Main Interactive Terminal View (3 Cols) */}
              <div className="lg:col-span-3 h-full min-h-0 flex flex-col">
                <ConsoleTerminal
                  serverId={server.id}
                  isOnline={isOnline}
                  onCrashDetected={(diag) => setActiveCrash(diag)}
                  onStatusChange={handleStatusChange}
                  onPlayerEvent={handlePlayerEvent}
                  onMetricsUpdate={(data) => {
                    setMetrics({
                      cpuPercent: data.cpuPercent,
                      memoryBytes: data.memoryBytes,
                      uptimeSeconds: data.uptimeSeconds
                    });
                    const mb = Math.round(data.memoryBytes / (1024 * 1024));
                    setCpuHistory((prev) => [...prev.slice(-(MAX_METRIC_SAMPLES - 1)), data.cpuPercent]);
                    setRamHistory((prev) => [...prev.slice(-(MAX_METRIC_SAMPLES - 1)), mb]);
                    if (Array.isArray(data.players)) {
                      setPlayers(data.players);
                    }
                  }}
                />
              </div>

              {/* Right Rail: Live Telemetry + Player Manager */}
              <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
                <div className="eh-surface rounded-2xl p-3.5 space-y-3 shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Telemetría</span>
                    </span>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {isOnline && metrics ? formatUptime(metrics.uptimeSeconds) : '--:--:--'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="eh-recessed rounded-xl p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="text-slate-500">CPU</span>
                        <span className="text-emerald-300 font-semibold tabular-nums">
                          {isOnline && metrics ? `${metrics.cpuPercent.toFixed(1)}%` : '0.0%'}
                        </span>
                      </div>
                      <MetricSparkline data={cpuHistory} color="#34d399" height={24} width={96} />
                    </div>

                    <div className="eh-recessed rounded-xl p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="text-slate-500">RAM</span>
                        <span className="text-cyan-300 font-semibold tabular-nums">
                          {isOnline && metrics ? `${ramUsedMb} MB` : '0 MB'}
                        </span>
                      </div>
                      <MetricSparkline data={ramHistory} color="#22d3ee" height={24} width={96} />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[11px] font-mono">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <HardDrive className="w-3 h-3 text-slate-500" />
                      <span>SFTP :2022</span>
                    </span>
                    <button
                      type="button"
                      onClick={copySftp}
                      className="flex items-center gap-1 text-cyan-300 hover:text-white transition-colors cursor-pointer"
                    >
                      <span>{copiedSftp ? 'Copiado' : 'Copiar URI'}</span>
                      {copiedSftp ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0">
                  <PlayerManager
                    serverId={server.id}
                    isOnline={isOnline}
                    players={players}
                    onPlayerActionSent={() => fetchServerDetails()}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'properties' && (
            <div className="h-full overflow-y-auto pr-1">
              <PropertiesEditor
                serverId={server.id}
                serverName={server.name}
                onSaved={() => fetchServerDetails()}
              />
            </div>
          )}

          {activeTab === 'content' && (
            <div className="h-full overflow-y-auto">
              <InstalledContentList
                serverId={server.id}
                loader={server.loader}
                onExploreCatalog={() => onNavigateToCatalog?.()}
              />
            </div>
          )}

          {activeTab === 'files' && (
            <div className="h-full overflow-hidden">
              <FileManager serverId={server.id} />
            </div>
          )}

          {activeTab === 'backups' && (
            <div className="h-full overflow-hidden">
              <BackupManager serverId={server.id} isOnline={isOnline} />
            </div>
          )}

          {activeTab === 'scheduler' && (
            <div className="h-full overflow-hidden">
              <TaskScheduler serverId={server.id} />
            </div>
          )}
        </Suspense>
      </div>
    </div>
  );
};
