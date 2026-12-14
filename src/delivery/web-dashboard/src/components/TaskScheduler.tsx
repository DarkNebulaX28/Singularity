import React, { useState, useEffect, useCallback } from 'react';
import { useDialog } from '../context/DialogContext.js';
import { Button, ModalShell, SegmentedControl } from './ui/index.js';
import {
  Clock,
  Play,
  Trash2,
  Plus,
  RefreshCw,
  Archive,
  RotateCw,
  Terminal,
  CheckCircle2,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
  Calendar,
  X,
  Zap,
  Check
} from 'lucide-react';

interface ScheduledTask {
  id: string;
  serverId: string;
  name: string;
  action: 'backup' | 'restart' | 'command';
  scheduleType: 'interval' | 'daily' | 'cron';
  intervalMinutes?: number;
  timeOfDay?: string;
  cronExpression?: string;
  payload?: {
    command?: string;
    advanceWarningsMinutes?: number[];
    backupComment?: string;
  };
  enabled: boolean;
  createdAt: string;
  lastRunAt?: string;
  nextRunAt?: string;
  lastStatus?: 'idle' | 'running' | 'success' | 'failed';
  lastError?: string;
}

interface TaskSchedulerProps {
  serverId: string;
}

export const TaskScheduler: React.FC<TaskSchedulerProps> = ({ serverId }) => {
  const { confirm, toast } = useDialog();
  const [tasks, setTasks] = useState<ScheduledTask[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [executingTaskId, setExecutingTaskId] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [taskName, setTaskName] = useState('');
  const [action, setAction] = useState<'backup' | 'restart' | 'command'>('backup');
  const [scheduleType, setScheduleType] = useState<'interval' | 'daily' | 'cron'>('interval');
  const [intervalMinutes, setIntervalMinutes] = useState(360); // default 6h
  const [timeOfDay, setTimeOfDay] = useState('04:00');
  const [cronExpression, setCronExpression] = useState('0 4 * * *');
  const [command, setCommand] = useState('save-all');
  const [backupComment, setBackupComment] = useState('');
  const [applyToAll, setApplyToAll] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const getAuthHeader = (): Record<string, string> => {
    const token = localStorage.getItem('singularity_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchTasks = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMsg(null);
      const res = await fetch(`/api/tasks?serverId=${encodeURIComponent(serverId)}`, {
        headers: getAuthHeader()
      });
      if (!res.ok) throw new Error('No se pudieron obtener las tareas programadas');
      const data = await res.json();
      setTasks(data);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error al cargar tareas');
    } finally {
      setIsLoading(false);
    }
  }, [serverId]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const handleToggle = async (task: ScheduledTask) => {
    try {
      const res = await fetch(`/api/tasks/${task.id}/toggle`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({ enabled: !task.enabled })
      });
      if (!res.ok) throw new Error('Error al cambiar estado de la tarea');
      toast(
        `Tarea "${task.name}" ${!task.enabled ? 'activada' : 'pausada'}`,
        !task.enabled ? 'success' : 'info'
      );
      fetchTasks();
    } catch (err: any) {
      setErrorMsg(err.message);
      toast(err.message, 'error');
    }
  };

  const handleRunNow = async (taskId: string) => {
    try {
      setExecutingTaskId(taskId);
      setErrorMsg(null);
      const res = await fetch(`/api/tasks/${taskId}/run`, {
        method: 'POST',
        headers: getAuthHeader()
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al ejecutar la tarea');
      const msg = data.message || 'Tarea ejecutada con éxito';
      setSuccessMsg(msg);
      toast(msg, 'success');
      setTimeout(() => setSuccessMsg(null), 4000);
      fetchTasks();
    } catch (err: any) {
      setErrorMsg(err.message);
      toast(err.message, 'error');
    } finally {
      setExecutingTaskId(null);
    }
  };

  const handleDelete = async (taskId: string) => {
    const ok = await confirm({
      title: 'Eliminar Tarea Programada',
      message: '¿Estás seguro de que deseas eliminar esta tarea automatizada del cronograma?',
      confirmLabel: 'Eliminar Tarea',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: 'DELETE',
        headers: getAuthHeader()
      });
      if (!res.ok) throw new Error('Error al eliminar la tarea');
      toast('Tarea programada eliminada', 'info');
      fetchTasks();
    } catch (err: any) {
      setErrorMsg(err.message);
      toast(err.message, 'error');
    }
  };

  const handleQuickTemplate = async (preset: {
    name: string;
    action: 'backup' | 'restart' | 'command';
    scheduleType: 'interval' | 'daily';
    intervalMinutes?: number;
    timeOfDay?: string;
    payload?: Record<string, any>;
  }) => {
    try {
      setIsSaving(true);
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({
          serverId,
          name: preset.name,
          action: preset.action,
          scheduleType: preset.scheduleType,
          intervalMinutes: preset.intervalMinutes,
          timeOfDay: preset.timeOfDay,
          payload: preset.payload || {},
          enabled: true
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al crear plantilla');
      toast(`Tarea "${preset.name}" programada automáticamente`, 'success');
      fetchTasks();
    } catch (err: any) {
      setErrorMsg(err.message);
      toast(err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskName.trim()) return;

    try {
      setIsSaving(true);
      setErrorMsg(null);

      const payload: any = {};
      if (action === 'command') payload.command = command;
      if (action === 'backup' && backupComment.trim()) payload.backupComment = backupComment.trim();

      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({
          serverId: applyToAll ? '*' : serverId,
          name: taskName.trim(),
          action,
          scheduleType,
          intervalMinutes: scheduleType === 'interval' ? Number(intervalMinutes) : undefined,
          timeOfDay: scheduleType === 'daily' ? timeOfDay : undefined,
          cronExpression: scheduleType === 'cron' ? cronExpression : undefined,
          payload,
          enabled: true
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al crear la tarea programada');

      setIsModalOpen(false);
      toast(`Tarea "${taskName.trim()}" creada con éxito`, 'success');
      setTaskName('');
      setBackupComment('');
      setCommand('save-all');
      fetchTasks();
    } catch (err: any) {
      setErrorMsg(err.message);
      toast(err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const formatScheduleText = (task: ScheduledTask) => {
    if (task.scheduleType === 'interval') {
      const mins = task.intervalMinutes || 60;
      if (mins >= 60) {
        const hours = mins / 60;
        return `Cada ${hours} ${hours === 1 ? 'hora' : 'horas'}`;
      }
      return `Cada ${mins} minutos`;
    }
    if (task.scheduleType === 'daily') {
      return `Diario a las ${task.timeOfDay || '04:00'}`;
    }
    if (task.scheduleType === 'cron') {
      return `Cron: ${task.cronExpression || '0 4 * * *'}`;
    }
    return 'Programación personalizada';
  };

  return (
    <div className="h-full flex flex-col eh-surface rounded-2xl p-5 overflow-y-auto space-y-4">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/[0.06] shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-cyan-400">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <span>Programador de Tareas (Cron)</span>
              <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-full bg-white/[0.05] text-emerald-300 border border-white/[0.08]">
                {tasks.length} {tasks.length === 1 ? 'tarea' : 'tareas'}
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Automatiza copias de seguridad periódicas, reinicios nocturnos y comandos de consola.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={fetchTasks}
            disabled={isLoading}
            title="Refrescar lista"
            aria-label="Refrescar tareas"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-cyan-400' : ''}`} />
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => setIsModalOpen(true)}
          >
            Nueva Tarea
          </Button>
        </div>
      </div>

      {/* 1-Click Automation Templates Bar */}
      <div className="p-3 rounded-xl eh-recessed flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <span className="text-[11px] font-mono text-slate-400 font-medium flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-emerald-400" />
          <span>Plantillas 1-Clic:</span>
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="xs"
            disabled={isSaving}
            onClick={() =>
              handleQuickTemplate({
                name: 'Auto-Backup Cada 6 Horas',
                action: 'backup',
                scheduleType: 'interval',
                intervalMinutes: 360,
                payload: { backupComment: 'Auto-Backup programado (6h)' }
              })
            }
          >
            + Auto-Backup (6h)
          </Button>

          <Button
            variant="secondary"
            size="xs"
            disabled={isSaving}
            onClick={() =>
              handleQuickTemplate({
                name: 'Reinicio Nocturno Preventivo',
                action: 'restart',
                scheduleType: 'daily',
                timeOfDay: '04:00'
              })
            }
          >
            + Reinicio (04:00 AM)
          </Button>

          <Button
            variant="secondary"
            size="xs"
            disabled={isSaving}
            onClick={() =>
              handleQuickTemplate({
                name: 'Guardado de Mundo (save-all)',
                action: 'command',
                scheduleType: 'interval',
                intervalMinutes: 30,
                payload: { command: 'save-all' }
              })
            }
          >
            + Save-All (30m)
          </Button>
        </div>
      </div>

      {/* Messages */}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-center justify-between animate-login-alert">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="p-1 hover:bg-white/[0.08] rounded-lg cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/25 text-emerald-200 text-xs flex items-center gap-2 animate-login-alert">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Tasks Grid / List */}
      <div className="flex-1 min-h-0">
        {isLoading && tasks.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-slate-400 gap-3">
            <div className="w-6 h-6 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-mono">Cargando tareas programadas...</span>
          </div>
        ) : tasks.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-slate-400 border border-dashed border-white/[0.1] rounded-2xl p-8 text-center bg-black/20">
            <div className="p-3.5 rounded-2xl bg-white/[0.04] text-slate-400 mb-3 border border-white/[0.08]">
              <Calendar className="w-7 h-7" />
            </div>
            <h3 className="text-sm font-semibold text-white">No hay tareas programadas</h3>
            <p className="text-xs text-slate-400 max-w-sm mt-1 mb-4">
              Usa las plantillas rápidas de arriba para activar auto-backups o reinicios preventivos en 1 clic.
            </p>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setIsModalOpen(true)}
            >
              Crear Tarea Personalizada
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {tasks.map((task) => {
              const isExecuting = executingTaskId === task.id || task.lastStatus === 'running';

              return (
                <div
                  key={task.id}
                  className={`flex flex-col justify-between p-4 rounded-2xl border transition-[border-color,opacity] duration-150 ${
                    task.enabled
                      ? 'eh-recessed hover:border-white/[0.16]'
                      : 'eh-recessed opacity-60'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-1.5">
                        {task.action === 'backup' && (
                          <span className="px-2 py-0.5 rounded-md bg-sky-500/12 border border-sky-400/25 text-sky-300 font-medium text-[10px] flex items-center gap-1">
                            <Archive className="w-3 h-3" />
                            <span>Backup</span>
                          </span>
                        )}
                        {task.action === 'restart' && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/12 border border-amber-400/25 text-amber-300 font-medium text-[10px] flex items-center gap-1">
                            <RotateCw className="w-3 h-3" />
                            <span>Reinicio</span>
                          </span>
                        )}
                        {task.action === 'command' && (
                          <span className="px-2 py-0.5 rounded-md bg-cyan-500/12 border border-cyan-400/25 text-cyan-300 font-medium text-[10px] flex items-center gap-1 font-mono">
                            <Terminal className="w-3 h-3" />
                            <span>Comando</span>
                          </span>
                        )}

                        {task.serverId === '*' && (
                          <span className="px-1.5 py-0.5 rounded-md bg-purple-500/12 border border-purple-400/25 text-purple-300 text-[9px] font-mono">
                            GLOBAL
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggle(task)}
                        className="text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                        title={task.enabled ? 'Desactivar tarea' : 'Activar tarea'}
                      >
                        {task.enabled ? (
                          <ToggleRight className="w-6 h-6 text-emerald-400" />
                        ) : (
                          <ToggleLeft className="w-6 h-6 text-slate-500" />
                        )}
                      </button>
                    </div>

                    <h4 className="text-sm font-semibold text-white line-clamp-1">{task.name}</h4>

                    <div className="mt-2 text-xs font-mono text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span className="text-slate-300">{formatScheduleText(task)}</span>
                    </div>

                    {task.action === 'command' && task.payload?.command && (
                      <div className="mt-2 px-2.5 py-1 rounded-lg bg-black/45 border border-white/[0.06] text-[11px] font-mono text-cyan-300 truncate">
                        /{task.payload.command}
                      </div>
                    )}

                    <div className="mt-2.5 pt-2.5 border-t border-white/[0.06] flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-slate-500 font-sans">Próxima</span>
                      <span className="text-slate-300">
                        {task.nextRunAt ? new Date(task.nextRunAt).toLocaleString() : 'Pendiente'}
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">Estado</span>
                      {task.lastStatus === 'success' && (
                        <span className="text-emerald-400 font-medium flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Exitoso
                        </span>
                      )}
                      {task.lastStatus === 'failed' && (
                        <span className="text-rose-400 font-medium flex items-center gap-1" title={task.lastError}>
                          <AlertCircle className="w-3 h-3" /> Fallido
                        </span>
                      )}
                      {task.lastStatus === 'running' && (
                        <span className="text-emerald-300 font-medium flex items-center gap-1">
                          <div className="w-2.5 h-2.5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
                          En ejecución
                        </span>
                      )}
                      {(!task.lastStatus || task.lastStatus === 'idle') && (
                        <span className="text-slate-400 font-mono text-[10px]">En espera</span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
                    <Button
                      variant="secondary"
                      size="xs"
                      disabled={isExecuting}
                      loading={isExecuting}
                      leftIcon={<Play className="w-3 h-3 text-emerald-400 fill-current" />}
                      onClick={() => handleRunNow(task.id)}
                    >
                      {isExecuting ? 'Ejecutando...' : 'Ejecutar Ahora'}
                    </Button>

                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => handleDelete(task.id)}
                      title="Eliminar tarea"
                      aria-label="Eliminar tarea"
                      className="hover:text-rose-300 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: Create Scheduled Task */}
      <ModalShell
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Nueva Tarea Programada"
        subtitle="Automatización Cron para esta instancia o flota"
        icon={<Clock className="w-4 h-4 text-cyan-400" />}
        maxWidth="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              form="create-task-form"
              variant="primary"
              size="sm"
              loading={isSaving}
            >
              {isSaving ? 'Guardando...' : 'Crear Tarea'}
            </Button>
          </>
        }
      >
        <form id="create-task-form" onSubmit={handleCreateTask} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Nombre Descriptivo
            </label>
            <input
              type="text"
              required
              placeholder="ej. Auto-Backup Nocturno o Reinicio Diario"
              value={taskName}
              onChange={(e) => setTaskName(e.target.value)}
              className="w-full h-10 px-3 rounded-xl eh-recessed text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-400/60"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Tipo de Acción
            </label>
            <SegmentedControl
              value={action}
              onChange={setAction}
              options={[
                { value: 'backup', label: 'Auto-Backup', icon: <Archive className="w-3.5 h-3.5 text-sky-400" /> },
                { value: 'restart', label: 'Reinicio', icon: <RotateCw className="w-3.5 h-3.5 text-amber-400" /> },
                { value: 'command', label: 'Comando', icon: <Terminal className="w-3.5 h-3.5 text-cyan-400" /> }
              ]}
            />
          </div>

          {action === 'backup' && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Nota o Comentario del Backup (Opcional)
              </label>
              <input
                type="text"
                placeholder="ej. Respaldo previo a mantenimiento semanal"
                value={backupComment}
                onChange={(e) => setBackupComment(e.target.value)}
                className="w-full h-10 px-3 rounded-xl eh-recessed text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-400/60"
              />
            </div>
          )}

          {action === 'command' && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Comando de Minecraft a Ejecutar
              </label>
              <input
                type="text"
                required
                placeholder="ej. save-all, say Servidor operativo, chunky continue"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                className="w-full h-10 px-3 rounded-xl eh-recessed text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-400/60"
              />
            </div>
          )}

          <div className="space-y-3">
            <label className="block text-xs font-medium text-slate-300">
              Frecuencia / Programación
            </label>
            <SegmentedControl
              size="sm"
              value={scheduleType}
              onChange={setScheduleType}
              options={[
                { value: 'interval', label: 'Por Intervalo' },
                { value: 'daily', label: 'Diario' },
                { value: 'cron', label: 'Expresión Cron' }
              ]}
            />

            {scheduleType === 'interval' && (
              <select
                value={intervalMinutes}
                onChange={(e) => setIntervalMinutes(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-xl eh-recessed text-xs text-slate-200 focus:outline-none focus:border-emerald-400/60 font-mono"
              >
                <option value={30} className="bg-[#0b101a]">Cada 30 minutos</option>
                <option value={60} className="bg-[#0b101a]">Cada 1 hora</option>
                <option value={120} className="bg-[#0b101a]">Cada 2 horas</option>
                <option value={360} className="bg-[#0b101a]">Cada 6 horas (Recomendado para Backups)</option>
                <option value={720} className="bg-[#0b101a]">Cada 12 horas</option>
                <option value={1440} className="bg-[#0b101a]">Cada 24 horas</option>
              </select>
            )}

            {scheduleType === 'daily' && (
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400">Ejecutar todos los días a las:</span>
                <input
                  type="time"
                  value={timeOfDay}
                  onChange={(e) => setTimeOfDay(e.target.value)}
                  className="h-9 px-3 rounded-xl eh-recessed text-xs font-mono text-slate-200 focus:outline-none focus:border-emerald-400/60"
                />
              </div>
            )}

            {scheduleType === 'cron' && (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="0 4 * * * (minuto hora día mes día-semana)"
                  value={cronExpression}
                  onChange={(e) => setCronExpression(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl eh-recessed text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-400/60"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { expr: '0 * * * *', label: 'Cada hora' },
                    { expr: '0 */6 * * *', label: 'Cada 6h' },
                    { expr: '0 4 * * *', label: 'Diario 4AM' },
                    { expr: '0 3 * * 0', label: 'Domingos 3AM' }
                  ].map((cp) => (
                    <button
                      key={cp.expr}
                      type="button"
                      onClick={() => setCronExpression(cp.expr)}
                      className="px-2 py-1 rounded-lg eh-recessed hover:border-white/[0.18] text-[10px] font-mono text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer"
                    >
                      {cp.label} ({cp.expr})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-white/[0.06]">
            <label className="inline-flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={applyToAll}
                onChange={(e) => setApplyToAll(e.target.checked)}
                className="sr-only peer"
              />
              <span className="w-4 h-4 rounded-[5px] bg-black/40 border border-white/15 peer-checked:bg-emerald-400 peer-checked:border-emerald-400 flex items-center justify-center transition-colors shrink-0">
                <Check
                  className={`w-3 h-3 text-[#040a08] stroke-[3] transition-opacity ${
                    applyToAll ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              </span>
              <span>Aplicar esta tarea como regla GLOBAL para todos los servidores</span>
            </label>
          </div>
        </form>
      </ModalShell>
    </div>
  );
};
