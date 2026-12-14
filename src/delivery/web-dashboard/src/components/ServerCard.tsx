import React, { useState } from 'react';
import { Play, Square, RotateCw, Trash2, Cpu, HardDrive, Terminal, Copy, Check, AlertTriangle, X } from 'lucide-react';
import { api } from '../services/api-client.js';
import { useDialog } from '../context/DialogContext.js';
import { Button, StatusPill } from './ui/index.js';

export interface ServerInstanceData {
  id: string;
  name: string;
  loader: 'vanilla' | 'paper' | 'purpur' | 'fabric' | 'forge' | 'neoforge' | 'spigot' | 'quilt';
  gameVersion: string;
  memoryMb: number;
  port: number;
  status: 'offline' | 'starting' | 'online' | 'stopping' | 'crashed';
  eulaAccepted: boolean;
  autoRestart: boolean;
  createdAt: string;
  pid?: number | null;
}

export interface ServerCardProps {
  server: ServerInstanceData;
  onRefresh: () => void;
  onSelect: (server: ServerInstanceData) => void;
  viewMode?: 'grid' | 'list';
}

const LOADER_BADGES: Record<string, string> = {
  paper: 'text-cyan-300 bg-cyan-500/10 border-cyan-400/25',
  purpur: 'text-purple-300 bg-purple-500/10 border-purple-400/25',
  fabric: 'text-sky-300 bg-sky-500/10 border-sky-400/25',
  forge: 'text-amber-300 bg-amber-500/10 border-amber-400/25',
  neoforge: 'text-orange-300 bg-orange-500/10 border-orange-400/25',
  spigot: 'text-yellow-300 bg-yellow-500/10 border-yellow-400/25',
  quilt: 'text-indigo-300 bg-indigo-500/10 border-indigo-400/25',
  vanilla: 'text-emerald-300 bg-emerald-500/10 border-emerald-400/25'
};

export const ServerCard: React.FC<ServerCardProps> = ({
  server,
  onRefresh,
  onSelect,
  viewMode = 'grid'
}) => {
  const { confirm, toast } = useDialog();
  const [isActing, setIsActing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [cardError, setCardError] = useState<string | null>(null);

  const handleStart = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsActing(true);
    setCardError(null);
    try {
      await api.post(`/servers/${server.id}/start`);
      onRefresh();
    } catch (err: unknown) {
      setCardError(err instanceof Error ? err.message : 'Error al iniciar servidor');
    } finally {
      setIsActing(false);
    }
  };

  const handleStop = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsActing(true);
    setCardError(null);
    try {
      await api.post(`/servers/${server.id}/stop`);
      onRefresh();
    } catch (err: unknown) {
      setCardError(err instanceof Error ? err.message : 'Error al detener servidor');
    } finally {
      setIsActing(false);
    }
  };

  const handleRestart = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsActing(true);
    setCardError(null);
    try {
      await api.post(`/servers/${server.id}/restart`);
      onRefresh();
    } catch (err: unknown) {
      setCardError(err instanceof Error ? err.message : 'Error al reiniciar servidor');
    } finally {
      setIsActing(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await confirm({
      title: 'Eliminar Instancia de Servidor',
      message: `¿Estás seguro de eliminar el servidor "${server.name}" (${server.loader.toUpperCase()} ${server.gameVersion})?\n\nEsta acción borrará todos los mundos y archivos de disco de forma permanente.`,
      confirmLabel: 'Eliminar Instancia',
      variant: 'danger'
    });
    if (!ok) return;

    setIsDeleting(true);
    setCardError(null);
    try {
      await api.delete(`/servers/${server.id}`);
      toast(`Servidor "${server.name}" eliminado`, 'success');
      onRefresh();
    } catch (err: unknown) {
      setCardError(err instanceof Error ? err.message : 'Error al eliminar servidor');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopyAddress = (e: React.MouseEvent) => {
    e.stopPropagation();
    const host =
      typeof window !== 'undefined' && window.location.hostname ? window.location.hostname : 'localhost';
    navigator.clipboard.writeText(`${host}:${server.port}`);
    setCopiedAddr(true);
    toast(`Dirección ${host}:${server.port} copiada`, 'success');
    setTimeout(() => setCopiedAddr(false), 1800);
  };

  const loaderBadgeColor =
    LOADER_BADGES[server.loader] ?? 'text-slate-300 bg-white/[0.05] border-white/[0.1]';

  const topLineTone =
    server.status === 'online'
      ? 'from-emerald-400/80 via-cyan-400/40 to-transparent'
      : server.status === 'starting' || server.status === 'stopping'
      ? 'from-amber-400/80 via-amber-400/20 to-transparent'
      : server.status === 'crashed'
      ? 'from-rose-400/80 via-rose-400/20 to-transparent'
      : 'from-white/[0.08] to-transparent';

  const ramLabel =
    server.memoryMb >= 1024 ? `${(server.memoryMb / 1024).toFixed(1)} GB` : `${server.memoryMb} MB`;

  if (viewMode === 'list') {
    return (
      <div
        onClick={() => onSelect(server)}
        className="group eh-surface rounded-xl px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 cursor-pointer transition-[border-color,background-color] duration-150 ease-out hover:border-white/[0.16] hover:bg-white/[0.035]"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <StatusPill status={server.status} />
          <span className="text-sm font-semibold text-slate-100 group-hover:text-white truncate">
            {server.name}
          </span>
          <span
            className={`hidden md:inline-flex text-[10px] font-mono font-medium px-2 py-0.5 rounded-md border shrink-0 ${loaderBadgeColor}`}
          >
            {server.loader.toUpperCase()} {server.gameVersion}
          </span>
          <button
            type="button"
            onClick={handleCopyAddress}
            title="Copiar IP:Puerto"
            className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md eh-recessed text-[11px] font-mono tabular-nums text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer shrink-0"
          >
            <span>:{server.port}</span>
            {copiedAddr ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden lg:inline-block text-xs font-mono tabular-nums text-slate-400">
            {ramLabel}
          </span>
          <div className="flex items-center gap-1.5">
            {server.status === 'online' ? (
              <>
                <Button
                  variant="warning"
                  size="xs"
                  disabled={isActing}
                  onClick={handleStop}
                  title="Detener servidor"
                  aria-label="Detener servidor"
                >
                  <Square className="w-3 h-3" />
                </Button>
                <Button
                  variant="secondary"
                  size="xs"
                  disabled={isActing}
                  onClick={handleRestart}
                  title="Reiniciar servidor"
                  aria-label="Reiniciar servidor"
                >
                  <RotateCw className="w-3 h-3" />
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                size="xs"
                disabled={isActing}
                onClick={handleStart}
                leftIcon={<Play className="w-3 h-3 fill-current" />}
              >
                Iniciar
              </Button>
            )}
            <Button
              variant="secondary"
              size="xs"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(server);
              }}
              leftIcon={<Terminal className="w-3 h-3" />}
            >
              Consola
            </Button>
            <Button
              variant="ghost"
              size="xs"
              disabled={isDeleting}
              onClick={handleDelete}
              title="Eliminar instancia"
              aria-label="Eliminar instancia"
              className="hover:text-rose-300 hover:bg-rose-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={() => onSelect(server)}
      className="group relative eh-surface rounded-2xl p-4 sm:p-5 cursor-pointer overflow-hidden flex flex-col justify-between transition-[border-color,background-color,transform] duration-150 ease-out hover:border-white/[0.16] hover:bg-white/[0.03]"
    >
      {/* Subtle Top Status Line */}
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r ${topLineTone}`}
      />

      {/* Top Row: Name, Loader, Status */}
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-sm text-slate-100 group-hover:text-white transition-colors truncate">
              {server.name}
            </h3>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              <span
                className={`text-[10px] font-mono font-medium px-2 py-0.5 rounded-md border ${loaderBadgeColor}`}
              >
                {server.loader.toUpperCase()} {server.gameVersion}
              </span>
              <button
                type="button"
                onClick={handleCopyAddress}
                title="Copiar dirección IP:Puerto del servidor"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md eh-recessed hover:border-white/[0.16] text-[10px] font-mono tabular-nums text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer"
              >
                <span>:{server.port}</span>
                {copiedAddr ? (
                  <Check className="w-2.5 h-2.5 text-emerald-400" />
                ) : (
                  <Copy className="w-2.5 h-2.5" />
                )}
              </button>
            </div>
          </div>

          <StatusPill status={server.status} />
        </div>

        {/* Inline Error Alert */}
        {cardError && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="mt-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-[11px] font-mono flex items-center justify-between gap-2 animate-login-alert"
          >
            <span className="flex items-center gap-1.5 truncate">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="truncate">{cardError}</span>
            </span>
            <button
              type="button"
              onClick={() => setCardError(null)}
              aria-label="Cerrar error"
              className="text-rose-400 hover:text-white shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Specs Badges */}
        <div className="grid grid-cols-2 gap-2 mt-4 pt-3.5 border-t border-white/[0.06] text-xs font-mono tabular-nums text-slate-300">
          <div className="flex items-center gap-2 eh-recessed px-2.5 py-2 rounded-xl">
            <HardDrive className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>{ramLabel}</span>
          </div>

          <div className="flex items-center gap-2 eh-recessed px-2.5 py-2 rounded-xl">
            <Cpu className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>PID {server.pid ? server.pid : '---'}</span>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="mt-4 pt-3.5 border-t border-white/[0.06] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {server.status === 'online' ? (
            <>
              <Button
                variant="danger"
                size="xs"
                disabled={isActing}
                onClick={handleStop}
                title="Detener servidor (/stop)"
                aria-label="Detener servidor"
              >
                <Square className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="secondary"
                size="xs"
                disabled={isActing}
                onClick={handleRestart}
                title="Reiniciar servidor"
                aria-label="Reiniciar servidor"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </Button>
            </>
          ) : (
            <Button
              variant="primary"
              size="xs"
              disabled={isActing}
              onClick={handleStart}
              leftIcon={<Play className="w-3 h-3 fill-current" />}
            >
              Iniciar
            </Button>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="secondary"
            size="xs"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(server);
            }}
            leftIcon={<Terminal className="w-3.5 h-3.5 text-cyan-400" />}
          >
            Consola
          </Button>
          <Button
            variant="ghost"
            size="xs"
            disabled={isDeleting}
            onClick={handleDelete}
            title="Eliminar instancia"
            aria-label="Eliminar instancia"
            className="hover:text-rose-300 hover:bg-rose-500/10"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
};
