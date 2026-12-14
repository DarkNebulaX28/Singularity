import React, { useState, useEffect, useCallback } from 'react';
import type { ServerConnectionProfile } from '../types/desktop.js';
import { useDialog } from '../context/DialogContext.js';
import { Button, ModalShell, StatusPill } from './ui/index.js';
import {
  Cloud,
  Monitor,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  Edit2,
  RefreshCw,
  ExternalLink,
  X,
  Server,
  Zap,
  Radio,
  Terminal,
  Clock
} from 'lucide-react';

interface ConnectionSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSwitched?: (profile: ServerConnectionProfile) => void;
}

interface LatencyState {
  [profileId: string]: {
    ok: boolean;
    latencyMs?: number;
    error?: string;
    checking: boolean;
  };
}

export const ConnectionSwitcherModal: React.FC<ConnectionSwitcherModalProps> = ({
  isOpen,
  onClose,
  onSwitched
}) => {
  const { confirm } = useDialog();
  const [profiles, setProfiles] = useState<ServerConnectionProfile[]>([]);
  const [activeProfile, setActiveProfile] = useState<ServerConnectionProfile | null>(null);
  const [latencies, setLatencies] = useState<LatencyState>({});
  const [isSwitching, setIsSwitching] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formSftpHost, setFormSftpHost] = useState('');
  const [formSftpPort, setFormSftpPort] = useState('2022');
  const [isSaving, setIsSaving] = useState(false);

  const isElectron = typeof window !== 'undefined' && !!window.singularityDesktop?.isElectron;

  const testProfileLatency = useCallback(async (p: ServerConnectionProfile) => {
    setLatencies((prev) => ({
      ...prev,
      [p.id]: { ok: false, checking: true }
    }));

    try {
      if (window.singularityDesktop?.testConnection) {
        const res = await window.singularityDesktop.testConnection(p.url);
        setLatencies((prev) => ({
          ...prev,
          [p.id]: { ok: res.ok, latencyMs: res.latencyMs, error: res.error, checking: false }
        }));
      } else {
        const start = performance.now();
        const res = await fetch(`${p.url.replace(/\/+$/, '')}/api/health`, {
          signal: AbortSignal.timeout(4000)
        });
        const latencyMs = Math.round(performance.now() - start);
        setLatencies((prev) => ({
          ...prev,
          [p.id]: { ok: res.ok, latencyMs, checking: false }
        }));
      }
    } catch (err: unknown) {
      setLatencies((prev) => ({
        ...prev,
        [p.id]: {
          ok: false,
          error: err instanceof Error ? err.message : 'Sin conexión',
          checking: false
        }
      }));
    }
  }, []);

  const pingAll = useCallback(
    (list: ServerConnectionProfile[]) => {
      list.forEach((p) => {
        testProfileLatency(p);
      });
    },
    [testProfileLatency]
  );

  const loadConnections = useCallback(async () => {
    if (!isElectron || !window.singularityDesktop) {
      const demoProfiles: ServerConnectionProfile[] = [
        {
          id: 'browser-current',
          name: 'Entorno Web Actual',
          type:
            window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost'
              ? 'local'
              : 'remote',
          url: window.location.origin,
          sftpHost: window.location.hostname,
          sftpPort: 2022,
          isDefault: true
        }
      ];
      setProfiles(demoProfiles);
      setActiveProfile(demoProfiles[0] || null);
      pingAll(demoProfiles);
      return;
    }

    try {
      const list = await window.singularityDesktop.getConnections();
      const current = await window.singularityDesktop.getActiveConnection();
      setProfiles(list);
      setActiveProfile(current);
      pingAll(list);
    } catch (err: unknown) {
      console.error('[ConnectionSwitcherModal] Error cargando conexiones:', err);
    }
  }, [isElectron, pingAll]);

  useEffect(() => {
    if (isOpen) {
      loadConnections();
      setError(null);
    }
  }, [isOpen, loadConnections]);

  const handleSwitch = async (profile: ServerConnectionProfile) => {
    if (profile.id === activeProfile?.id) return;

    if (!isElectron || !window.singularityDesktop) {
      window.location.href = profile.url;
      return;
    }

    setIsSwitching(profile.id);
    setError(null);

    try {
      const res = await window.singularityDesktop.switchConnection(profile.id);
      if (res.success) {
        setActiveProfile(res.profile);
        if (onSwitched) onSwitched(res.profile);
        onClose();
      } else {
        setError(res.error || 'No se pudo conectar al servidor seleccionado');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Fallo en la comunicación IPC');
    } finally {
      setIsSwitching(null);
    }
  };

  const handleOpenAdd = () => {
    setEditingId(null);
    setFormName('');
    setFormUrl('');
    setFormSftpHost('');
    setFormSftpPort('2022');
    setIsFormOpen(true);
    setError(null);
  };

  const handleOpenEdit = (p: ServerConnectionProfile) => {
    setEditingId(p.id);
    setFormName(p.name);
    setFormUrl(p.url);
    setFormSftpHost(p.sftpHost || '');
    setFormSftpPort(p.sftpPort ? String(p.sftpPort) : '2022');
    setIsFormOpen(true);
    setError(null);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formUrl.trim()) {
      setError('Por favor indica un nombre y la URL del servidor');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const isLocal = formUrl.includes('127.0.0.1') || formUrl.includes('localhost');
      const payload: Omit<ServerConnectionProfile, 'id'> & { id?: string } = {
        id: editingId || undefined,
        name: formName.trim(),
        type: isLocal ? 'local' : 'remote',
        url: formUrl.trim(),
        sftpHost: formSftpHost.trim() || undefined,
        sftpPort: formSftpPort.trim() ? parseInt(formSftpPort.trim(), 10) : undefined
      };

      if (isElectron && window.singularityDesktop?.saveConnection) {
        await window.singularityDesktop.saveConnection(payload);
        await loadConnections();
      } else {
        const updated = [...profiles];
        const existingIdx = updated.findIndex((x) => x.id === editingId);
        const item: ServerConnectionProfile = {
          ...payload,
          id: editingId || `custom_${Date.now()}`
        };
        if (existingIdx >= 0) {
          updated[existingIdx] = item;
        } else {
          updated.push(item);
        }
        setProfiles(updated);
      }

      setIsFormOpen(false);
      setEditingId(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al guardar la conexión');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (profiles.length <= 1) {
      setError('No puedes eliminar la única conexión disponible');
      return;
    }

    const ok = await confirm({
      title: 'Eliminar Perfil de Conexión',
      message: '¿Estás seguro de eliminar este perfil de conexión remota?',
      confirmLabel: 'Eliminar Perfil',
      variant: 'danger'
    });
    if (!ok) return;

    try {
      if (isElectron && window.singularityDesktop?.deleteConnection) {
        await window.singularityDesktop.deleteConnection(id);
        await loadConnections();
      } else {
        setProfiles(profiles.filter((p) => p.id !== id));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al eliminar');
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Conexiones & Nodos Singularity"
      subtitle="Cambia entre tu VPS Cloud y el servidor local en 1 clic"
      icon={<Radio className="w-4 h-4 text-cyan-400" />}
      badge={isElectron ? 'Desktop Native' : undefined}
      badgeTone="emerald"
      maxWidth="xl"
      footer={
        <div className="w-full flex items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>Los cambios persisten en tu configuración local.</span>
          </div>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {!isElectron && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/25 text-amber-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Estás en el navegador. Al cambiar de servidor serás redirigido a la nueva URL.
            </span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-center justify-between gap-2 animate-login-alert">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-rose-400 hover:text-white cursor-pointer"
              aria-label="Cerrar error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="font-mono tabular-nums">Perfiles guardados ({profiles.length})</span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="xs"
              leftIcon={<RefreshCw className="w-3 h-3" />}
              onClick={() => pingAll(profiles)}
            >
              Medir Ping
            </Button>
            {!isFormOpen && (
              <Button
                variant="primary"
                size="xs"
                leftIcon={<Plus className="w-3 h-3" />}
                onClick={handleOpenAdd}
              >
                Añadir Nodo
              </Button>
            )}
          </div>
        </div>

        {isFormOpen && (
          <form
            onSubmit={handleSaveForm}
            className="p-4 rounded-2xl eh-recessed space-y-3 animate-login-alert"
          >
            <h4 className="text-xs font-semibold text-slate-200 flex items-center gap-2">
              <Server className="w-4 h-4 text-cyan-400" />
              {editingId ? 'Editar Conexión' : 'Registrar Nuevo Servidor Remoto'}
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Nombre Descriptivo</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. NebulaX Cloud VPS 2"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full h-9 px-3 text-xs eh-recessed rounded-xl text-slate-100 focus:outline-none focus:border-cyan-400/60"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">URL Endpoint Web</label>
                <input
                  type="text"
                  required
                  placeholder="https://singularity.tudominio.top"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  className="w-full h-9 px-3 text-xs eh-recessed rounded-xl text-slate-100 focus:outline-none focus:border-cyan-400/60 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Host SFTP (Opcional)</label>
                <input
                  type="text"
                  placeholder="vps.ejemplo.com o IP"
                  value={formSftpHost}
                  onChange={(e) => setFormSftpHost(e.target.value)}
                  className="w-full h-9 px-3 text-xs eh-recessed rounded-xl text-slate-100 focus:outline-none focus:border-cyan-400/60 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Puerto SFTP (Opcional)</label>
                <input
                  type="number"
                  placeholder="2022"
                  value={formSftpPort}
                  onChange={(e) => setFormSftpPort(e.target.value)}
                  className="w-full h-9 px-3 text-xs eh-recessed rounded-xl text-slate-100 focus:outline-none focus:border-cyan-400/60 font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.06]">
              <Button variant="ghost" size="xs" onClick={() => setIsFormOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="xs"
                loading={isSaving}
                leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              >
                {editingId ? 'Actualizar Perfil' : 'Guardar Servidor'}
              </Button>
            </div>
          </form>
        )}

        <div className="space-y-2.5">
          {profiles.map((p) => {
            const isActive = p.id === activeProfile?.id;
            const latInfo = latencies[p.id];
            const isCheckingLatency = latInfo?.checking;

            return (
              <div
                key={p.id}
                className={`p-4 rounded-2xl border transition-[border-color,background-color] duration-150 ${
                  isActive
                    ? 'bg-emerald-500/[0.06] border-emerald-400/35'
                    : 'eh-surface hover:border-white/[0.15]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`p-2.5 rounded-xl border shrink-0 ${
                        p.type === 'remote'
                          ? 'bg-cyan-500/10 border-cyan-400/25 text-cyan-400'
                          : 'bg-emerald-500/10 border-emerald-400/25 text-emerald-400'
                      }`}
                    >
                      {p.type === 'remote' ? <Cloud className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-semibold text-white truncate">{p.name}</h4>
                        {isActive && <StatusPill status="online" label="Activo" />}
                        <span className="text-[10px] font-mono text-slate-400 uppercase">
                          {p.type === 'remote' ? 'Cloud VPS' : 'PC Local'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 font-mono">
                        <span className="flex items-center gap-1 text-slate-300 truncate">
                          <ExternalLink className="w-3 h-3 text-slate-500 shrink-0" />
                          <span className="truncate">{p.url}</span>
                        </span>
                        {p.sftpPort && (
                          <span className="flex items-center gap-1 text-slate-400 text-[11px] tabular-nums">
                            <Terminal className="w-3 h-3 text-cyan-400" />
                            SFTP :{p.sftpPort}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <div className="text-[11px] font-mono tabular-nums">
                      {isCheckingLatency ? (
                        <span className="flex items-center gap-1 text-slate-400">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          <span>Midiendo...</span>
                        </span>
                      ) : latInfo?.ok ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium border ${
                            (latInfo.latencyMs || 0) < 60
                              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-400/25'
                              : (latInfo.latencyMs || 0) < 180
                              ? 'bg-amber-500/10 text-amber-300 border-amber-400/25'
                              : 'bg-rose-500/10 text-rose-300 border-rose-400/25'
                          }`}
                        >
                          <Zap className="w-3 h-3" />
                          <span>{latInfo.latencyMs} ms</span>
                        </span>
                      ) : latInfo?.error ? (
                        <StatusPill status="crashed" label="Offline" />
                      ) : (
                        <span className="text-slate-500 text-[10px]">Sin medir</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => handleOpenEdit(p)}
                        title="Editar conexión"
                        aria-label="Editar conexión"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </Button>
                      {profiles.length > 1 && !p.isDefault && (
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => handleDelete(p.id)}
                          title="Eliminar conexión"
                          aria-label="Eliminar conexión"
                          className="hover:text-rose-300 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      {!isActive ? (
                        <Button
                          variant="primary"
                          size="xs"
                          loading={isSwitching === p.id}
                          onClick={() => handleSwitch(p)}
                          leftIcon={<Zap className="w-3 h-3" />}
                        >
                          Conectar
                        </Button>
                      ) : (
                        <span className="px-2 py-1 text-[11px] text-slate-400 font-mono">
                          Conectado
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ModalShell>
  );
};
