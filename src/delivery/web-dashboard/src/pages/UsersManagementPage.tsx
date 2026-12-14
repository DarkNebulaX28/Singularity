import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  UserPlus,
  RotateCw,
  Search,
  Shield,
  ShieldAlert,
  Sliders,
  Server,
  Edit,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Dices,
  Eye,
  EyeOff,
  Check,
  History,
  RefreshCw
} from 'lucide-react';
import { api } from '../services/api-client.js';
import { useAuth } from '../context/AuthContext.js';
import { useDialog } from '../context/DialogContext.js';
import { getMinecraftAvatarUrl, STEVE_AVATAR_SVG } from '../utils/minecraft-skin.js';
import type { ServerInstanceData } from '../components/ServerCard.js';
import { Button, ModalShell, PageHeader, SegmentedControl } from '../components/ui/index.js';

interface UserAccount {
  id: string;
  username: string;
  role: 'ADMIN' | 'OPERATOR' | 'VIEWER';
  displayName?: string;
  minecraftUsername?: string;
  isActive?: boolean;
  mustChangePassword?: boolean;
  allowedServers?: string[];
  createdAt?: string;
}

interface AuditLogEntry {
  id: string;
  actorId: string;
  actorUsername: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
  ip?: string;
  createdAt: string;
}

export const UsersManagementPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const { confirm, alert } = useDialog();

  const [activeTab, setActiveTab] = useState<'users' | 'audit'>('users');
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [servers, setServers] = useState<ServerInstanceData[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'ADMIN' | 'OPERATOR' | 'VIEWER'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DISABLED'>('ALL');

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    username: '',
    password: '',
    displayName: '',
    minecraftUsername: '',
    role: 'OPERATOR' as 'ADMIN' | 'OPERATOR' | 'VIEWER',
    isActive: true,
    mustChangePassword: false,
    allServers: true,
    selectedServers: [] as string[]
  });

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [usersRes, serversRes] = await Promise.all([
        api.get<UserAccount[]>('/auth/users'),
        api.get<ServerInstanceData[]>('/servers').catch(() => [] as ServerInstanceData[])
      ]);
      setUsers(Array.isArray(usersRes) ? usersRes : []);
      setServers(Array.isArray(serversRes) ? serversRes : []);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Error al cargar la lista de usuarios.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fetchAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const data = await api.get<{ logs: AuditLogEntry[] } | AuditLogEntry[]>('/auth/audit-logs?limit=100');
      const list = Array.isArray(data) ? data : data.logs || [];
      setAuditLogs(list);
    } catch (err: any) {
      setAuditError(err?.message || 'Error al cargar el registro de auditoría.');
    } finally {
      setAuditLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (activeTab === 'audit') {
      fetchAuditLogs();
    }
  }, [activeTab, fetchAuditLogs]);

  const showTempSuccess = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setShowPassword(false);
    setFormData({
      username: '',
      password: '',
      displayName: '',
      minecraftUsername: '',
      role: 'OPERATOR',
      isActive: true,
      mustChangePassword: false,
      allServers: true,
      selectedServers: []
    });
    setIsModalOpen(true);
  };

  const openEditModal = (u: UserAccount) => {
    setEditingUser(u);
    setShowPassword(false);
    const hasAll = !u.allowedServers || u.allowedServers.includes('*');
    setFormData({
      username: u.username,
      password: '',
      displayName: u.displayName || '',
      minecraftUsername: u.minecraftUsername || '',
      role: u.role,
      isActive: u.isActive !== false,
      mustChangePassword: Boolean(u.mustChangePassword),
      allServers: hasAll,
      selectedServers: hasAll ? [] : [...(u.allowedServers || [])]
    });
    setIsModalOpen(true);
  };

  const handleGeneratePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    let generated = '';
    for (let i = 0; i < 14; i++) {
      generated += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData((prev) => ({ ...prev, password: generated }));
    setShowPassword(true);
  };

  const handleToggleStatus = async (u: UserAccount) => {
    if (u.id === currentUser?.id) return;
    const nextActive = u.isActive === false;
    try {
      await api.put(`/auth/users/${u.id}`, { isActive: nextActive });
      setUsers((prev) => prev.map((item) => (item.id === u.id ? { ...item, isActive: nextActive } : item)));
      showTempSuccess(`Cuenta @${u.username} ${nextActive ? 'habilitada' : 'deshabilitada'}.`);
    } catch (err: any) {
      setErrorMessage(err?.message || 'No se pudo actualizar el estado de la cuenta.');
    }
  };

  const handleDeleteUser = async (u: UserAccount) => {
    if (u.id === currentUser?.id) return;
    const confirmed = await confirm({
      title: 'Eliminar Cuenta de Operador',
      message: `¿Estás seguro de eliminar permanentemente al usuario @${u.username}? Esta acción no se puede deshacer.`,
      confirmLabel: 'Eliminar',
      variant: 'danger'
    });
    if (!confirmed) return;

    try {
      await api.delete(`/auth/users/${u.id}`);
      setUsers((prev) => prev.filter((item) => item.id !== u.id));
      showTempSuccess(`Usuario @${u.username} eliminado.`);
    } catch (err: any) {
      await alert({
        title: 'Error',
        message: err?.message || 'Error al eliminar usuario.',
        variant: 'error'
      });
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    const payload: any = {
      displayName: formData.displayName.trim() || undefined,
      minecraftUsername: formData.minecraftUsername.trim() || undefined,
      role: formData.role,
      isActive: formData.isActive,
      mustChangePassword: formData.mustChangePassword,
      allowedServers: formData.allServers ? ['*'] : formData.selectedServers
    };

    try {
      if (editingUser) {
        if (formData.password.trim()) {
          payload.password = formData.password.trim();
        }
        await api.put(`/auth/users/${editingUser.id}`, payload);
        showTempSuccess(`Permisos y datos de @${editingUser.username} actualizados.`);
      } else {
        payload.username = formData.username.trim();
        payload.password = formData.password.trim();
        await api.post('/auth/users', payload);
        showTempSuccess(`Cuenta @${payload.username} creada correctamente.`);
      }
      setIsModalOpen(false);
      await fetchData();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Error al guardar los cambios del usuario.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      u.username.toLowerCase().includes(q) ||
      (u.displayName && u.displayName.toLowerCase().includes(q)) ||
      (u.minecraftUsername && u.minecraftUsername.toLowerCase().includes(q));
    const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
    const isActive = u.isActive !== false;
    const matchesStatus =
      statusFilter === 'ALL' || (statusFilter === 'ACTIVE' && isActive) || (statusFilter === 'DISABLED' && !isActive);
    return matchesSearch && matchesRole && matchesStatus;
  });

  const totalCount = users.length;
  const activeCount = users.filter((u) => u.isActive !== false).length;
  const operatorCount = users.filter((u) => u.role === 'OPERATOR').length;
  const disabledCount = users.filter((u) => u.isActive === false).length;

  const formatTimestamp = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('es-ES', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6 animate-eh-view">
      {/* Page Header */}
      <PageHeader
        title="Gestor de Cuentas, Accesos & Auditoría"
        subtitle="Administra operadores, permisos por servidor y revisa el historial de seguridad del sistema."
        badge={`${totalCount} ${totalCount === 1 ? 'Cuenta' : 'Cuentas'}`}
        icon={<Users className="w-5 h-5" />}
        actions={
          <div className="flex items-center gap-2.5 flex-wrap">
            <SegmentedControl
              options={[
                { value: 'users', label: 'Cuentas & Roles', icon: <Users className="w-3.5 h-3.5" /> },
                { value: 'audit', label: 'Auditoría de Seguridad', icon: <History className="w-3.5 h-3.5" /> }
              ]}
              value={activeTab}
              onChange={(val) => setActiveTab(val)}
              size="sm"
            />

            {activeTab === 'users' ? (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={fetchData}
                  loading={isLoading}
                  leftIcon={<RotateCw className="w-3.5 h-3.5" />}
                  title="Recargar lista de usuarios"
                >
                  Recargar
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={openCreateModal}
                  leftIcon={<UserPlus className="w-3.5 h-3.5" />}
                >
                  Nuevo Usuario
                </Button>
              </>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={fetchAuditLogs}
                loading={auditLoading}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Actualizar Logs
              </Button>
            )}
          </div>
        }
      />

      {/* Notifications */}
      {successMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {activeTab === 'users' ? (
        <>
          {/* Overview Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="eh-surface rounded-2xl p-4 flex flex-col justify-between">
              <span className="text-slate-400 text-xs font-medium">Total Cuentas</span>
              <div className="flex items-baseline justify-between mt-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-white">{totalCount}</span>
                <Users className="w-4 h-4 text-cyan-400" />
              </div>
            </div>

            <div className="eh-surface rounded-2xl p-4 flex flex-col justify-between">
              <span className="text-slate-400 text-xs font-medium">Cuentas Activas</span>
              <div className="flex items-baseline justify-between mt-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-emerald-400">{activeCount}</span>
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
              </div>
            </div>

            <div className="eh-surface rounded-2xl p-4 flex flex-col justify-between">
              <span className="text-slate-400 text-xs font-medium">Operadores</span>
              <div className="flex items-baseline justify-between mt-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-cyan-400">{operatorCount}</span>
                <Sliders className="w-4 h-4 text-cyan-400" />
              </div>
            </div>

            <div className="eh-surface rounded-2xl p-4 flex flex-col justify-between">
              <span className="text-slate-400 text-xs font-medium">Deshabilitadas</span>
              <div className="flex items-baseline justify-between mt-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-slate-400">{disabledCount}</span>
                <ShieldAlert className="w-4 h-4 text-slate-500" />
              </div>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="eh-surface rounded-2xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                placeholder="Buscar por usuario, alias o nickname Minecraft..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 eh-recessed rounded-xl text-slate-200 text-xs placeholder-slate-500 focus:outline-none focus:border-cyan-500/50 font-mono"
              />
            </div>

            <div className="flex items-center gap-2 text-xs font-mono">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as any)}
                className="px-3 py-2 eh-recessed rounded-xl text-slate-300 text-xs focus:outline-none focus:border-cyan-500/50 cursor-pointer"
              >
                <option value="ALL" className="bg-[#080d16]">Todos los Roles</option>
                <option value="ADMIN" className="bg-[#080d16]">Administradores</option>
                <option value="OPERATOR" className="bg-[#080d16]">Operadores</option>
                <option value="VIEWER" className="bg-[#080d16]">Espectadores</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3 py-2 eh-recessed rounded-xl text-slate-300 text-xs focus:outline-none focus:border-cyan-500/50 cursor-pointer"
              >
                <option value="ALL" className="bg-[#080d16]">Todos los Estados</option>
                <option value="ACTIVE" className="bg-[#080d16]">Solo Activos</option>
                <option value="DISABLED" className="bg-[#080d16]">Solo Deshabilitados</option>
              </select>
            </div>
          </div>

          {/* Users Table */}
          <div className="eh-surface rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-white/[0.02] text-slate-400 font-mono text-[11px] uppercase tracking-wider">
                    <th className="py-3 px-4">Usuario & Avatar</th>
                    <th className="py-3 px-4">Rol Asignado</th>
                    <th className="py-3 px-4">Estado de Acceso</th>
                    <th className="py-3 px-4">Servidores Permitidos</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredUsers.length > 0 ? (
                    filteredUsers.map((u) => {
                      const isCurrent = u.id === currentUser?.id;
                      const isActive = u.isActive !== false;
                      const skinNick = u.minecraftUsername || u.username;
                      const hasAll = !u.allowedServers || u.allowedServers.includes('*');

                      return (
                        <tr
                          key={u.id}
                          className={`hover:bg-white/[0.02] transition-colors ${!isActive ? 'opacity-60' : ''}`}
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-lg eh-recessed flex items-center justify-center overflow-hidden shrink-0">
                                <img
                                  src={getMinecraftAvatarUrl(skinNick, 36)}
                                  alt={u.username}
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).src = STEVE_AVATAR_SVG;
                                  }}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-white font-mono">@{u.username}</span>
                                  {isCurrent && (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                                      TÚ
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-slate-400 block">
                                  {u.displayName || 'Sin alias asignado'}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold ${
                                u.role === 'ADMIN'
                                  ? 'bg-purple-500/15 text-purple-300 border border-purple-500/30'
                                  : u.role === 'OPERATOR'
                                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              <Shield className="w-3 h-3" />
                              <span>{u.role}</span>
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                disabled={isCurrent}
                                onClick={() => handleToggleStatus(u)}
                                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed ${
                                  isActive ? 'bg-emerald-500' : 'bg-slate-700'
                                }`}
                                title={
                                  isCurrent
                                    ? 'No puedes deshabilitar tu propia cuenta'
                                    : isActive
                                    ? 'Deshabilitar cuenta'
                                    : 'Habilitar cuenta'
                                }
                              >
                                <span
                                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-slate-950 shadow transition-transform ${
                                    isActive ? 'translate-x-4' : 'translate-x-0'
                                  }`}
                                />
                              </button>
                              <span
                                className={`font-mono text-xs font-medium ${
                                  isActive ? 'text-emerald-400' : 'text-slate-500'
                                }`}
                              >
                                {isActive ? 'Activo' : 'Deshabilitado'}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap items-center gap-1 max-w-xs">
                              {hasAll ? (
                                <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-white/[0.04] text-slate-300 border border-white/[0.08] inline-flex items-center gap-1">
                                  <Server className="w-3 h-3 text-cyan-400" />
                                  <span>Todos (*)</span>
                                </span>
                              ) : u.allowedServers && u.allowedServers.length > 0 ? (
                                u.allowedServers.map((srvId) => (
                                  <span
                                    key={srvId}
                                    className="px-1.5 py-0.5 rounded text-[10px] font-mono eh-recessed text-slate-300"
                                  >
                                    {srvId}
                                  </span>
                                ))
                              ) : (
                                <span className="text-slate-500 font-mono text-[11px]">Sin servidores</span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => openEditModal(u)}
                                leftIcon={<Edit className="w-3.5 h-3.5" />}
                                title="Editar permisos y credenciales"
                              >
                                Editar
                              </Button>

                              <Button
                                variant="ghost"
                                size="xs"
                                disabled={isCurrent}
                                onClick={() => handleDeleteUser(u)}
                                className="text-slate-400 hover:text-rose-400"
                                title={isCurrent ? 'No puedes eliminarte a ti mismo' : 'Eliminar usuario'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500 font-mono">
                        No se encontraron usuarios que coincidan con la búsqueda.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Security Audit Log View */
        <div className="space-y-4">
          {auditError && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{auditError}</span>
            </div>
          )}

          <div className="eh-surface rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-semibold text-white">Registro de Auditoría de Seguridad</span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                Últimos {auditLogs.length} eventos
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-white/[0.015] text-slate-400 font-mono text-[11px] uppercase tracking-wider">
                    <th className="py-3 px-4">Fecha & Hora</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Acción</th>
                    <th className="py-3 px-4">Objetivo</th>
                    <th className="py-3 px-4">Detalles</th>
                    <th className="py-3 px-4 text-right">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {auditLoading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400 font-mono">
                        Cargando eventos de auditoría...
                      </td>
                    </tr>
                  ) : auditLogs.length > 0 ? (
                    auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap">
                          {formatTimestamp(log.createdAt)}
                        </td>
                        <td className="py-3 px-4 font-mono text-white font-medium">
                          @{log.actorUsername}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/20 text-[10px] font-mono text-cyan-300">
                            {log.action}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-300">
                          {log.targetType}
                          {log.targetId ? <span className="text-slate-500"> · {log.targetId}</span> : null}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-400 max-w-xs truncate" title={log.details || ''}>
                          {log.details || '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[11px] text-slate-500">
                          {log.ip || 'local'}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500 font-mono">
                        No hay eventos de auditoría registrados todavía.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit User Modal */}
      <ModalShell
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingUser ? `Editar Operador @${editingUser.username}` : 'Crear Nueva Cuenta'}
        subtitle="Define privilegios de operador, credenciales de acceso y servidores autorizados."
        icon={editingUser ? <Edit className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
        maxWidth="lg"
        footer={
          <div className="flex items-center justify-end gap-2.5 w-full">
            <Button variant="secondary" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              form="user-rbac-form"
              variant="primary"
              size="sm"
              loading={isSubmitting}
              leftIcon={<Check className="w-3.5 h-3.5" />}
            >
              {editingUser ? 'Guardar Cambios' : 'Crear Usuario'}
            </Button>
          </div>
        }
      >
        <form id="user-rbac-form" onSubmit={handleSubmitForm} className="space-y-4">
          {/* Username */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Nombre de Usuario (@username)
            </label>
            <input
              type="text"
              required
              disabled={Boolean(editingUser)}
              placeholder="ej. operador_dan"
              value={formData.username}
              onChange={(e) => setFormData({ ...formData, username: e.target.value })}
              className="w-full px-3 py-2 text-xs eh-recessed rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500/50 font-mono disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          {/* Password */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-300">
                {editingUser ? 'Nueva Contraseña (opcional)' : 'Contraseña Inicial (mínimo 8 caracteres)'}
              </label>
              <button
                type="button"
                onClick={handleGeneratePassword}
                className="text-[11px] font-mono text-cyan-400 hover:text-cyan-300 flex items-center gap-1 transition-colors"
              >
                <Dices className="w-3.5 h-3.5" />
                <span>Generar Clave</span>
              </button>
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required={!editingUser}
                placeholder={editingUser ? 'Dejar vacío para mantener actual...' : 'Contraseña segura...'}
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="w-full px-3 py-2 pr-10 text-xs eh-recessed rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500/50 font-mono"
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Display Name & Skin */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Nombre Visible (Opcional)</label>
              <input
                type="text"
                placeholder="ej. Dan Moderador"
                value={formData.displayName}
                onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                className="w-full px-3 py-2 text-xs eh-recessed rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500/50"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Skin Minecraft (Nickname)</label>
              <input
                type="text"
                placeholder="ej. Notch o Steve"
                value={formData.minecraftUsername}
                onChange={(e) => setFormData({ ...formData, minecraftUsername: e.target.value })}
                className="w-full px-3 py-2 text-xs eh-recessed rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500/50 font-mono"
              />
            </div>
          </div>

          {/* Role Selection */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Rol y Nivel de Privilegios</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'OPERATOR', label: 'OPERATOR', desc: 'Control de consolas y servidores' },
                { id: 'VIEWER', label: 'VIEWER', desc: 'Solo ver estado y métricas' },
                { id: 'ADMIN', label: 'ADMIN', desc: 'Acceso total y gestión' }
              ].map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setFormData({ ...formData, role: r.id as any })}
                  className={`p-2.5 rounded-xl border text-left flex flex-col justify-between transition-colors ${
                    formData.role === r.id
                      ? 'bg-cyan-500/15 border-cyan-500/40 text-white'
                      : 'eh-recessed text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="font-mono font-bold text-xs">{r.label}</span>
                  <span className="text-[10px] text-slate-400 leading-tight mt-1">{r.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Flags */}
          <div className="pt-2 border-t border-white/[0.06] space-y-2">
            <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.isActive}
                onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                className="w-4 h-4 rounded bg-[#06090f] border-white/20 accent-cyan-500"
              />
              <span>Cuenta Habilitada (Permitir inicio de sesión)</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.mustChangePassword}
                onChange={(e) => setFormData({ ...formData, mustChangePassword: e.target.checked })}
                className="w-4 h-4 rounded bg-[#06090f] border-white/20 accent-cyan-500"
              />
              <span>Obligar al usuario a cambiar su contraseña en el primer login</span>
            </label>
          </div>

          {/* Server Access Granularity */}
          <div className="pt-3 border-t border-white/[0.06] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-cyan-400" />
                Permisos de Servidores
              </span>
              {!formData.allServers && servers.length > 0 && (
                <div className="flex items-center gap-2 text-[10px] font-mono">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, selectedServers: servers.map((s) => s.id) })}
                    className="text-cyan-400 hover:underline"
                  >
                    Marcar todos
                  </button>
                  <span className="text-slate-600">|</span>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, selectedServers: [] })}
                    className="text-slate-400 hover:underline"
                  >
                    Limpiar
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-4 text-xs">
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="radio"
                  name="serverAccess"
                  checked={formData.allServers}
                  onChange={() => setFormData({ ...formData, allServers: true })}
                  className="accent-cyan-500"
                />
                <span>Todos los servidores (*)</span>
              </label>

              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="radio"
                  name="serverAccess"
                  checked={!formData.allServers}
                  onChange={() => setFormData({ ...formData, allServers: false })}
                  className="accent-cyan-500"
                />
                <span>Servidores específicos</span>
              </label>
            </div>

            {!formData.allServers && (
              <div className="mt-2 p-3 rounded-xl eh-recessed space-y-1.5 max-h-36 overflow-y-auto">
                {servers.length > 0 ? (
                  servers.map((s) => {
                    const checked = formData.selectedServers.includes(s.id);
                    return (
                      <label
                        key={s.id}
                        className="flex items-center justify-between p-1.5 rounded hover:bg-white/[0.04] cursor-pointer text-xs"
                      >
                        <span className="text-slate-200 font-medium">
                          {s.name} <span className="font-mono text-[10px] text-slate-500">({s.id})</span>
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...formData.selectedServers, s.id]
                              : formData.selectedServers.filter((id) => id !== s.id);
                            setFormData({ ...formData, selectedServers: next });
                          }}
                          className="accent-cyan-500"
                        />
                      </label>
                    );
                  })
                ) : (
                  <span className="text-xs text-slate-500 font-mono">No hay instancias creadas aún.</span>
                )}
              </div>
            )}
          </div>
        </form>
      </ModalShell>
    </div>
  );
};
