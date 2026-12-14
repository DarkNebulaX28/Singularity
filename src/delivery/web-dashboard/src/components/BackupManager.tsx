import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Archive,
  Download,
  RotateCcw,
  Trash2,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Clock,
  HardDrive,
  FileArchive,
  RotateCw
} from 'lucide-react';
import { api } from '../services/api-client.js';
import { useDialog } from '../context/DialogContext.js';
import { Button, ModalShell } from './ui/index.js';

export interface BackupData {
  id: string;
  serverId: string;
  filename: string;
  sizeBytes: number;
  createdAt: string;
  comment?: string;
  format: 'tar.gz' | 'zip';
}

interface BackupManagerProps {
  serverId: string;
  isOnline: boolean;
}

const BACKUP_COMMENT_PRESETS = [
  'Punto estable pre-mantenimiento',
  'Antes de instalar plugins / mods',
  'Respaldo previo a actualización MC',
  'Snapshot de seguridad del mundo'
];

export const BackupManager: React.FC<BackupManagerProps> = ({ serverId, isOnline }) => {
  const { confirm, alert, toast } = useDialog();
  const [backups, setBackups] = useState<BackupData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isNewBackupModalOpen, setIsNewBackupModalOpen] = useState(false);
  const [backupComment, setBackupComment] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [restoringBackup, setRestoringBackup] = useState<BackupData | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);

  const fetchBackups = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await api.get<BackupData[]>(`/servers/${serverId}/backups`);
      setBackups(data);
    } catch {
      // ignore
    } finally {
      setIsLoading(false);
    }
  }, [serverId]);

  useEffect(() => {
    fetchBackups();
  }, [fetchBackups]);

  const handleCreateBackup = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsCreating(true);
    setFeedbackMessage(null);
    try {
      await api.post(`/servers/${serverId}/backups`, {
        comment: backupComment.trim() || undefined
      });
      setIsNewBackupModalOpen(false);
      setBackupComment('');
      const msg = 'Copia de seguridad empaquetada y verificada exitosamente.';
      setFeedbackMessage({ type: 'success', text: msg });
      toast(msg, 'success');
      setTimeout(() => setFeedbackMessage(null), 4000);
      await fetchBackups();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al crear copia de seguridad';
      setFeedbackMessage({ type: 'error', text: msg });
      toast(msg, 'error');
    } finally {
      setIsCreating(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoringBackup) return;
    setIsRestoring(true);
    setFeedbackMessage(null);
    try {
      await api.post(`/servers/${serverId}/backups/${restoringBackup.id}/restore`);
      setRestoringBackup(null);
      const msg = 'Copia de seguridad restaurada correctamente en la instancia.';
      setFeedbackMessage({ type: 'success', text: msg });
      toast(msg, 'success');
      setTimeout(() => setFeedbackMessage(null), 5000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al restaurar copia de seguridad';
      setFeedbackMessage({ type: 'error', text: msg });
      toast(msg, 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDeleteBackup = async (backup: BackupData) => {
    const ok = await confirm({
      title: 'Eliminar Copia de Seguridad',
      message: `¿Eliminar la copia de seguridad "${backup.filename}"? Esta acción liberará espacio en disco pero no se puede deshacer.`,
      confirmLabel: 'Eliminar Copia',
      variant: 'danger'
    });
    if (!ok) return;

    try {
      await api.delete(`/servers/${serverId}/backups/${backup.id}`);
      toast(`Respaldo ${backup.filename} eliminado`, 'info');
      await fetchBackups();
    } catch (err: unknown) {
      await alert({
        title: 'Error al Eliminar Copia',
        message: err instanceof Error ? err.message : 'Error al eliminar copia',
        variant: 'error'
      });
    }
  };

  const formatSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  };

  const totalDiskBytes = useMemo(() => {
    return backups.reduce((acc, b) => acc + (b.sizeBytes || 0), 0);
  }, [backups]);

  const latestBackupDate = useMemo(() => {
    if (backups.length === 0) return 'Sin respaldos';
    const sorted = [...backups].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return sorted[0] ? new Date(sorted[0].createdAt).toLocaleString() : 'Sin respaldos';
  }, [backups]);

  return (
    <div className="eh-surface rounded-2xl flex flex-col h-full overflow-hidden">
      {/* Top Header */}
      <div className="p-4 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-3 bg-black/25">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Archive className="w-4 h-4 text-emerald-400" />
            <span>Copias de Seguridad &amp; Restauración</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Empaquetado comprimido (<code className="text-cyan-300 font-mono">.tar.gz</code>) de mundos, plugins y configuraciones.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={fetchBackups}
            disabled={isLoading}
            title="Refrescar lista de respaldos"
            aria-label="Refrescar respaldos"
          >
            <RotateCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-cyan-400' : ''}`} />
          </Button>

          <Button
            variant="primary"
            size="sm"
            disabled={isCreating}
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => setIsNewBackupModalOpen(true)}
          >
            Crear Respaldo
          </Button>
        </div>
      </div>

      {/* Storage Telemetry Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06] border-b border-white/[0.06] bg-black/20 text-xs font-mono tabular-nums">
        <div className="px-4 py-2.5 flex items-center justify-between">
          <span className="text-slate-500 text-[11px]">Snapshots</span>
          <span className="text-white font-semibold">{backups.length} archivos</span>
        </div>
        <div className="px-4 py-2.5 flex items-center justify-between">
          <span className="text-slate-500 text-[11px]">Uso en disco</span>
          <span className="text-cyan-300 font-semibold">{formatSize(totalDiskBytes)}</span>
        </div>
        <div className="px-4 py-2.5 flex items-center justify-between">
          <span className="text-slate-500 text-[11px]">Último punto</span>
          <span className="text-slate-300 truncate max-w-[170px]">{latestBackupDate}</span>
        </div>
      </div>

      {feedbackMessage && (
        <div
          className={`p-3 border-b text-xs flex items-center gap-2 animate-login-alert ${
            feedbackMessage.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-400/25 text-emerald-200'
              : 'bg-rose-500/10 border-rose-500/25 text-rose-200'
          }`}
        >
          {feedbackMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{feedbackMessage.text}</span>
        </div>
      )}

      {/* Backups List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {isLoading ? (
          <div className="py-20 text-center text-xs font-mono text-slate-500">
            Cargando copias de seguridad...
          </div>
        ) : backups.length === 0 ? (
          <div className="py-16 text-center space-y-3 border border-dashed border-white/[0.1] rounded-2xl bg-black/20">
            <FileArchive className="w-10 h-10 text-slate-600 mx-auto" />
            <p className="text-xs font-mono text-slate-300">
              No hay copias de seguridad creadas para este servidor.
            </p>
            <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
              Haz clic en &ldquo;Crear Respaldo&rdquo; para generar un punto de restauración comprimido.
            </p>
          </div>
        ) : (
          backups.map((b) => (
            <div
              key={b.id}
              className="p-3.5 rounded-xl eh-recessed hover:border-white/[0.15] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.07] text-emerald-400 shrink-0">
                  <Archive className="w-4 h-4" />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-semibold text-white truncate">{b.filename}</span>
                    <span className="px-1.5 py-0.2 rounded-md text-[10px] font-mono uppercase bg-white/[0.05] text-slate-300 border border-white/[0.08]">
                      {b.format}
                    </span>
                  </div>

                  {b.comment && (
                    <p className="text-xs text-cyan-300">{b.comment}</p>
                  )}

                  <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-slate-400 flex-wrap">
                    <span className="flex items-center gap-1">
                      <HardDrive className="w-3 h-3 text-slate-500" />
                      {formatSize(b.sizeBytes)}
                    </span>
                    <span className="text-slate-600">&middot;</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-500" />
                      {new Date(b.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                <Button
                  variant="secondary"
                  size="xs"
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                  onClick={() => {
                    toast(`Descargando ${b.filename}...`, 'info');
                    api.download(`/servers/${serverId}/backups/${b.id}/download`, b.filename).catch((err: unknown) => {
                      const msg = err instanceof Error ? err.message : 'Error al descargar copia de seguridad';
                      setFeedbackMessage({ type: 'error', text: msg });
                      toast(msg, 'error');
                    });
                  }}
                >
                  Descargar
                </Button>

                <Button
                  variant="secondary"
                  size="xs"
                  leftIcon={<RotateCcw className="w-3.5 h-3.5 text-amber-400" />}
                  onClick={() => setRestoringBackup(b)}
                >
                  Restaurar
                </Button>

                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => handleDeleteBackup(b)}
                  title="Eliminar copia de seguridad"
                  aria-label="Eliminar copia"
                  className="hover:text-rose-300 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* New Backup Modal */}
      <ModalShell
        isOpen={isNewBackupModalOpen}
        onClose={() => setIsNewBackupModalOpen(false)}
        title="Crear Punto de Restauración"
        subtitle="Empaquetado .tar.gz de la instancia"
        icon={<Archive className="w-4 h-4 text-emerald-400" />}
        maxWidth="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setIsNewBackupModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={isCreating}
              onClick={() => handleCreateBackup()}
            >
              {isCreating ? 'Empaquetando...' : 'Generar Backup'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateBackup} className="space-y-4">
          <p className="text-xs text-slate-400 leading-relaxed">
            Se creará un archivo comprimido <code className="text-cyan-300 font-mono">.tar.gz</code> que incluye el mundo, plugins, mods y configuraciones actuales.
          </p>

          <div className="space-y-2">
            <label className="text-xs text-slate-300 font-medium block">
              Nota o Etiqueta del Respaldo
            </label>
            <input
              type="text"
              autoFocus
              placeholder="ej. Antes de instalar nuevo modpack / Versión 1.2"
              value={backupComment}
              onChange={(e) => setBackupComment(e.target.value)}
              className="w-full h-10 px-3 text-xs eh-recessed rounded-xl text-white font-mono focus:outline-none focus:border-emerald-400/60"
            />

            <div className="flex flex-wrap gap-1.5 pt-1">
              {BACKUP_COMMENT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setBackupComment(preset)}
                  className="px-2 py-1 rounded-lg eh-recessed hover:border-white/[0.18] text-[10px] font-mono text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer"
                >
                  + {preset}
                </button>
              ))}
            </div>
          </div>
        </form>
      </ModalShell>

      {/* Restore Confirmation Modal */}
      <ModalShell
        isOpen={Boolean(restoringBackup)}
        onClose={() => setRestoringBackup(null)}
        title="Confirmar Restauración"
        icon={<AlertTriangle className="w-4 h-4 text-amber-400" />}
        badge="Precaución"
        badgeTone="amber"
        maxWidth="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setRestoringBackup(null)}>
              Cancelar
            </Button>
            <Button
              variant="warning"
              size="sm"
              disabled={isOnline}
              loading={isRestoring}
              onClick={handleConfirmRestore}
            >
              {isRestoring ? 'Restaurando...' : 'Sí, Restaurar Respaldo'}
            </Button>
          </>
        }
      >
        {restoringBackup && (
          <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
            {isOnline ? (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200">
                <p className="font-semibold text-rose-300">El servidor está actualmente en línea.</p>
                <p className="mt-1">
                  Para restaurar un respaldo sin corromper el mapa o bases de datos, debes <strong>detener el servidor</strong> antes de proceder.
                </p>
              </div>
            ) : (
              <p>
                Estás a punto de restaurar la copia de seguridad{' '}
                <strong className="font-mono text-white">{restoringBackup.filename}</strong> creada el{' '}
                <strong>{new Date(restoringBackup.createdAt).toLocaleString()}</strong>.
              </p>
            )}
            <p className="text-slate-400">
              Esta operación reemplazará los archivos actuales del mundo, plugins y configuraciones con los datos del respaldo.
            </p>
          </div>
        )}
      </ModalShell>
    </div>
  );
};
