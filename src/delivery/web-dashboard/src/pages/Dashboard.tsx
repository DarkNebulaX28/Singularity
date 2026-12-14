import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Server,
  RotateCw,
  Search,
  Copy,
  Check,
  Play,
  Square,
  LayoutGrid,
  List,
  Plus
} from 'lucide-react';
import { api } from '../services/api-client.js';
import { useDialog } from '../context/DialogContext.js';
import { ServerCard, type ServerInstanceData } from '../components/ServerCard.js';
import { CreateServerWizard } from './CreateServerWizard.js';
import { Button, SegmentedControl, Surface } from '../components/ui/index.js';

interface DashboardProps {
  onSelectServer: (server: ServerInstanceData) => void;
  onOpenWizard: () => void;
  isWizardOpen: boolean;
  onCloseWizard: () => void;
}

const FLEET_VIEW_KEY = 'singularity_fleet_view';

export const Dashboard: React.FC<DashboardProps> = ({
  onSelectServer,
  onOpenWizard,
  isWizardOpen,
  onCloseWizard
}) => {
  const { confirm, toast } = useDialog();
  const [servers, setServers] = useState<ServerInstanceData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(FLEET_VIEW_KEY) === 'list' ? 'list' : 'grid';
    }
    return 'grid';
  });
  const [copiedSftp, setCopiedSftp] = useState(false);

  const handleChangeViewMode = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem(FLEET_VIEW_KEY, mode);
    }
  };

  const handleCopySftp = () => {
    const host =
      typeof window !== 'undefined' && window.location.hostname ? window.location.hostname : 'localhost';
    navigator.clipboard.writeText(`sftp://admin@${host}:2022`);
    setCopiedSftp(true);
    toast('URI SFTP (:2022) copiada al portapapeles', 'success');
    setTimeout(() => setCopiedSftp(false), 2000);
  };

  const fetchServers = useCallback(async (quiet = false) => {
    if (!quiet) setIsRefreshing(true);
    try {
      const data = await api.get<ServerInstanceData[]>('/servers');
      setServers(data);
    } catch {
      // ignore transient polling errors
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchServers();

    const interval = setInterval(() => {
      fetchServers(true);
    }, 3000);

    return () => clearInterval(interval);
  }, [fetchServers]);

  const handleStartAll = async () => {
    const offlineServers = servers.filter((s) => s.status === 'offline' || s.status === 'crashed');
    if (offlineServers.length === 0) {
      toast('Todos los servidores ya están en línea o iniciando', 'info');
      return;
    }

    const ok = await confirm({
      title: 'Iniciar Flota de Servidores',
      message: `¿Deseas arrancar simultáneamente ${offlineServers.length} instancia(s) detenida(s)?`,
      confirmLabel: `Iniciar (${offlineServers.length})`,
      variant: 'info'
    });
    if (!ok) return;

    setIsBatchRunning(true);
    try {
      await Promise.allSettled(offlineServers.map((s) => api.post(`/servers/${s.id}/start`)));
      toast(`Secuencia de arranque enviada a ${offlineServers.length} servidor(es)`, 'success');
      fetchServers(true);
    } finally {
      setIsBatchRunning(false);
    }
  };

  const handleStopAll = async () => {
    const activeServers = servers.filter((s) => s.status === 'online' || s.status === 'starting');
    if (activeServers.length === 0) return;

    const ok = await confirm({
      title: 'Detener Todos los Servidores',
      message: `¿Confirmas el apagado ordenado (/stop) de las ${activeServers.length} instancia(s) actualmente en línea?`,
      confirmLabel: `Detener Todos (${activeServers.length})`,
      variant: 'warning'
    });
    if (!ok) return;

    setIsBatchRunning(true);
    try {
      await Promise.allSettled(activeServers.map((s) => api.post(`/servers/${s.id}/stop`)));
      toast(`Orden de parada enviada a ${activeServers.length} servidor(es)`, 'info');
      fetchServers(true);
    } finally {
      setIsBatchRunning(false);
    }
  };

  const filteredServers = useMemo(() => {
    return servers.filter((s) => {
      if (statusFilter === 'online' && s.status !== 'online') return false;
      if (statusFilter === 'offline' && s.status === 'online') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          s.name.toLowerCase().includes(q) ||
          s.loader.toLowerCase().includes(q) ||
          s.gameVersion.toLowerCase().includes(q) ||
          s.port.toString().includes(q)
        );
      }
      return true;
    });
  }, [servers, statusFilter, searchQuery]);

  const onlineCount = servers.filter((s) => s.status === 'online').length;
  const startingCount = servers.filter((s) => s.status === 'starting').length;
  const totalMemoryAllocatedMb = servers.reduce((acc, s) => acc + s.memoryMb, 0);

  return (
    <div className="space-y-5">
      {/* Unified Glass Telemetry & Fleet Control Strip */}
      <Surface variant="card" padding="none" className="overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06]">
          <div className="p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                Instancias Activas
              </span>
              <div className="text-xl font-semibold font-mono tabular-nums text-white mt-1 flex items-baseline gap-1.5">
                <span className="text-emerald-400">{onlineCount}</span>
                <span className="text-xs text-slate-500">/ {servers.length}</span>
              </div>
            </div>
            {startingCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-400/25 text-[10px] font-mono text-amber-300 tabular-nums">
                {startingCount} iniciando
              </span>
            )}
          </div>

          <div className="p-4">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
              RAM Reservada
            </span>
            <div className="text-xl font-semibold font-mono tabular-nums text-white mt-1 flex items-baseline gap-1.5">
              <span>{(totalMemoryAllocatedMb / 1024).toFixed(1)} GB</span>
              <span className="text-[11px] text-slate-500 font-normal">
                ({totalMemoryAllocatedMb} MB)
              </span>
            </div>
          </div>

          <div className="p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                Acceso SFTP
              </span>
              <div className="text-sm font-semibold font-mono tabular-nums text-cyan-300 mt-1.5">
                Puerto :2022
              </div>
            </div>
            <Button
              variant="secondary"
              size="xs"
              onClick={handleCopySftp}
              leftIcon={copiedSftp ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            >
              {copiedSftp ? 'Copiado' : 'Copiar URI'}
            </Button>
          </div>

          <div className="p-4 flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 block">
                Control de Flota
              </span>
              <div className="flex items-center gap-1.5 mt-1.5">
                {servers.length === 0 && (
                  <span className="text-xs font-mono text-slate-500">Sin instancias</span>
                )}
                {servers.length > 0 && (
                  <Button
                    variant="secondary"
                    size="xs"
                    disabled={isBatchRunning || onlineCount === servers.length}
                    onClick={handleStartAll}
                    leftIcon={<Play className="w-3 h-3 text-emerald-400 fill-current" />}
                    title="Iniciar todas las instancias detenidas"
                  >
                    Iniciar
                  </Button>
                )}
                {onlineCount > 0 && (
                  <Button
                    variant="danger"
                    size="xs"
                    disabled={isBatchRunning}
                    onClick={handleStopAll}
                    leftIcon={<Square className="w-3 h-3 fill-current" />}
                    title="Detener ordenadamente las instancias en línea"
                  >
                    Detener
                  </Button>
                )}
              </div>
            </div>

            <Button
              variant="ghost"
              size="xs"
              onClick={() => fetchServers()}
              title="Refrescar telemetría de flota"
              aria-label="Refrescar flota"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-cyan-400' : ''}`} />
            </Button>
          </div>
        </div>
      </Surface>

      {/* Filter Toolbar & Grid/List Switcher */}
      {servers.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre, loader, versión o puerto..."
              className="w-full h-10 pl-10 pr-3.5 text-xs eh-recessed rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-400/50 font-mono transition-[border-color] duration-150"
            />
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <SegmentedControl
              size="sm"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all', label: 'Todos', badge: servers.length },
                { value: 'online', label: 'Online', badge: onlineCount },
                { value: 'offline', label: 'Detenidos', badge: servers.length - onlineCount }
              ]}
            />

            <div className="flex items-center p-1 rounded-xl bg-black/40 border border-white/[0.07]">
              <button
                type="button"
                onClick={() => handleChangeViewMode('grid')}
                aria-label="Vista en tarjetas"
                title="Vista en tarjetas"
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white/[0.1] text-white'
                    : 'text-slate-500 hover:text-slate-200'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleChangeViewMode('list')}
                aria-label="Vista en lista compacta"
                title="Vista en lista compacta"
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white/[0.1] text-white'
                    : 'text-slate-500 hover:text-slate-200'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Servers Grid / List */}
      {isLoading ? (
        <div className="py-20 text-center text-xs text-slate-500 font-mono">
          Cargando instancias de servidor...
        </div>
      ) : servers.length === 0 ? (
        <Surface variant="card" padding="lg" className="text-center border-dashed border-white/[0.12]">
          <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mx-auto mb-3 text-emerald-400">
            <Server className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-semibold text-white">
            No tienes servidores desplegados
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto mt-1.5 mb-5 leading-relaxed">
            Crea tu primera instancia de Minecraft (PaperMC, Purpur, Spigot, Fabric, Forge, NeoForge, Quilt o Vanilla Oficial) con el asistente guiado.
          </p>
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={onOpenWizard}
          >
            Abrir Asistente de Creación
          </Button>
        </Surface>
      ) : filteredServers.length === 0 ? (
        <Surface variant="card" padding="lg" className="text-center border-dashed border-white/[0.1]">
          <p className="text-xs font-mono text-slate-400">
            No hay servidores que coincidan con los filtros aplicados.
          </p>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
            }}
            className="mt-2 text-emerald-400"
          >
            Limpiar filtros
          </Button>
        </Surface>
      ) : viewMode === 'list' ? (
        <div className="space-y-2">
          {filteredServers.map((srv) => (
            <ServerCard
              key={srv.id}
              server={srv}
              viewMode="list"
              onRefresh={() => fetchServers(true)}
              onSelect={onSelectServer}
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredServers.map((srv) => (
            <ServerCard
              key={srv.id}
              server={srv}
              viewMode="grid"
              onRefresh={() => fetchServers(true)}
              onSelect={onSelectServer}
            />
          ))}
        </div>
      )}

      {/* Creation Wizard Modal */}
      <CreateServerWizard
        isOpen={isWizardOpen}
        onClose={onCloseWizard}
        onSuccess={() => {
          fetchServers();
        }}
      />
    </div>
  );
};
