import React, { useState, useEffect } from 'react';
import {
  Server,
  Package,
  Cpu,
  Settings,
  Users,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Cloud,
  Monitor,
  ChevronsUpDown,
  Plus,
  Terminal,
  LogOut
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.js';
import { getMinecraftAvatarUrl, STEVE_AVATAR_SVG } from '../utils/minecraft-skin.js';
import { SingularityLogo } from './SingularityLogo.js';
import type { ServerInstanceData } from './ServerCard.js';
import type { ServerConnectionProfile } from '../types/desktop.js';

export type NavTab = 'servers' | 'catalog' | 'java' | 'users' | 'settings';

export interface SidebarProps {
  currentTab: NavTab;
  selectedServerId?: string | null;
  servers: ServerInstanceData[];
  isAdmin?: boolean;
  coreVersion?: string;
  coreLatency?: number | null;
  onSelectTab: (tab: NavTab) => void;
  onSelectServer: (server: ServerInstanceData) => void;
  onOpenCreateWizard: () => void;
  onOpenCommandPalette: () => void;
  onOpenConnectionModal: () => void;
  onOpenProfileModal: (tab?: 'profile' | 'security') => void;
  onOpenSftpModal: () => void;
  onLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  selectedServerId,
  servers,
  isAdmin = true,
  coreVersion = '0.2.0-alpha',
  coreLatency = null,
  onSelectTab,
  onSelectServer,
  onOpenCreateWizard,
  onOpenCommandPalette,
  onOpenConnectionModal,
  onOpenProfileModal,
  onOpenSftpModal,
  onLogout
}) => {
  const { user } = useAuth();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('singularity_sidebar_collapsed') === 'true';
  });
  const [activeProfile, setActiveProfile] = useState<ServerConnectionProfile | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.singularityDesktop?.getActiveConnection) {
      window.singularityDesktop.getActiveConnection().then(setActiveProfile).catch(() => {});
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('singularity_sidebar_collapsed', String(next));
      return next;
    });
  };

  const shortVersion = coreVersion.startsWith('v') ? coreVersion : `v${coreVersion.split('-')[0]}`;
  const onlineCount = servers.filter((s) => s.status === 'online').length;
  const skinNick = user?.minecraftUsername || user?.username || 'Steve';

  const isLocal =
    activeProfile?.type === 'local' ||
    (typeof window !== 'undefined' &&
      (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost'));
  const nodeName = activeProfile?.name || (isLocal ? 'Servidor Local' : 'NebulaX Cloud');

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    {
      id: 'servers',
      label: 'Mission Control',
      icon: Server,
      count: servers.length > 0 ? servers.length : undefined
    },
    { id: 'catalog', label: 'Catálogo', icon: Package },
    { id: 'java', label: 'Java Runtimes', icon: Cpu },
    ...(isAdmin ? [{ id: 'users' as NavTab, label: 'Cuentas & Accesos', icon: Users }] : []),
    { id: 'settings', label: 'Configuración', icon: Settings }
  ];

  const getStatusDotClass = (status: ServerInstanceData['status']): string => {
    if (status === 'online') return 'bg-emerald-400';
    if (status === 'starting' || status === 'stopping') return 'bg-amber-400 animate-pulse';
    if (status === 'crashed') return 'bg-rose-400';
    return 'bg-slate-600';
  };

  return (
    <aside
      className={`${
        collapsed ? 'w-[68px]' : 'w-[256px]'
      } h-full bg-[#030509] flex flex-col justify-between shrink-0 select-none transition-[width] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]`}
    >
      {/* Top Section: Brand + Active Node + Ctrl K + Primary Nav */}
      <div className="flex flex-col min-h-0 flex-1">
        {/* Brand Row */}
        <div className={`h-14 px-3 flex items-center ${collapsed ? 'justify-center' : 'justify-between'} shrink-0`}>
          {collapsed ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Expandir barra lateral"
              aria-label="Expandir barra lateral"
              className="p-1 rounded-xl hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <SingularityLogo variant="badge" size="sm" animated />
            </button>
          ) : (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <SingularityLogo variant="badge" size="sm" animated />
                <div className="min-w-0 leading-none">
                  <div className="text-xs font-semibold tracking-wider text-white uppercase truncate">
                    Singularity
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 mt-0.5 truncate">
                    NebulaX Studio
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label="Contraer barra lateral"
                title="Contraer barra lateral"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/[0.06] transition-[background-color,color] duration-150 cursor-pointer shrink-0"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {/* Active Node Pill + Command Trigger */}
        <div className="px-2.5 pb-3 space-y-2 shrink-0">
          {collapsed ? (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label="Expandir barra lateral"
                title="Expandir barra lateral"
                className="w-10 h-8 rounded-xl text-slate-500 hover:text-slate-200 hover:bg-white/[0.06] flex items-center justify-center transition-colors cursor-pointer"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenConnectionModal}
                title={`${nodeName}${coreLatency !== null ? ` · ${coreLatency} ms` : ''}`}
                aria-label="Cambiar nodo de conexión"
                className="relative w-10 h-10 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] flex items-center justify-center transition-colors cursor-pointer"
              >
                {isLocal ? (
                  <Monitor className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Cloud className="w-4 h-4 text-cyan-400" />
                )}
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400" />
              </button>
              <button
                type="button"
                onClick={onOpenCommandPalette}
                title="Buscar o ejecutar comando (Ctrl+K)"
                aria-label="Abrir paleta de comandos"
                className="w-10 h-9 rounded-xl eh-recessed hover:border-white/[0.16] flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4 text-emerald-400" />
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={onOpenConnectionModal}
                className="w-full px-2.5 py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] hover:border-white/[0.12] flex items-center justify-between gap-2 transition-[background-color,border-color,transform] duration-150 active:scale-[0.985] cursor-pointer"
                title="Cambiar entre VPS Cloud y Servidor Local"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isLocal ? (
                    <Monitor className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Cloud className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  )}
                  <span className="text-xs font-medium text-slate-200 truncate">{nodeName}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {coreLatency !== null && (
                    <span className="text-[10px] font-mono text-emerald-400 tabular-nums">
                      {coreLatency}ms
                    </span>
                  )}
                  <ChevronsUpDown className="w-3.5 h-3.5 text-slate-500" />
                </div>
              </button>

              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="w-full h-9 px-3 rounded-xl eh-recessed hover:border-white/[0.15] flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 transition-[border-color,color,transform] duration-150 active:scale-[0.985] cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Search className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">Buscar...</span>
                </span>
                <kbd className="px-1.5 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-[10px] font-mono text-slate-400 leading-none shrink-0">
                  Ctrl K
                </kbd>
              </button>
            </>
          )}
        </div>

        {/* Primary Navigation */}
        <div className="px-2.5 shrink-0">
          {!collapsed && (
            <div className="px-2 pb-1.5 text-[10px] font-mono uppercase tracking-[0.14em] text-slate-500">
              Plataforma
            </div>
          )}
          <nav className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isTabMatch = currentTab === item.id;
              const isServerDetailOpen = item.id === 'servers' && Boolean(selectedServerId);
              const isActive = isTabMatch && !isServerDetailOpen;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  title={collapsed ? item.label : undefined}
                  className={`relative w-full flex items-center ${
                    collapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2'
                  } rounded-xl text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.985] cursor-pointer ${
                    isActive
                      ? 'bg-white/[0.07] text-white border border-white/[0.09]'
                      : isServerDetailOpen
                      ? 'bg-white/[0.025] text-slate-300 border border-transparent hover:bg-white/[0.05]'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2 bottom-2 w-[2.5px] rounded-full bg-emerald-400"
                    />
                  )}
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-emerald-400' : isServerDetailOpen ? 'text-emerald-400/70' : 'text-slate-400'
                      }`}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </div>
                  {!collapsed && item.count !== undefined && (
                    <span className="px-1.5 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.07] text-[10px] font-mono text-slate-300 tabular-nums shrink-0">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Living Instances List */}
        <div className="mt-4 pt-3 border-t border-white/[0.05] px-2.5 flex-1 min-h-0 flex flex-col">
          {!collapsed && (
            <div className="px-2 pb-2 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-slate-500">
                  Instancias
                </span>
                {servers.length > 0 && (
                  <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                    {onlineCount}/{servers.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onOpenCreateWizard}
                aria-label="Nueva instancia"
                title="Crear nueva instancia"
                className="p-1 rounded-md text-slate-500 hover:text-emerald-300 hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-0.5 pb-2">
            {servers.length === 0 ? (
              !collapsed && (
                <button
                  type="button"
                  onClick={onOpenCreateWizard}
                  className="w-full px-3 py-2 rounded-xl border border-dashed border-white/[0.09] hover:border-emerald-400/35 text-[11px] text-slate-500 hover:text-emerald-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Crear instancia</span>
                </button>
              )
            ) : (
              servers.map((srv) => {
                const isSelected = currentTab === 'servers' && selectedServerId === srv.id;
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => onSelectServer(srv)}
                    title={collapsed ? `${srv.name} (${srv.status}) :${srv.port}` : `${srv.loader} ${srv.gameVersion} · :${srv.port}`}
                    className={`w-full flex items-center ${
                      collapsed ? 'justify-center px-2 py-2' : 'justify-between px-2.5 py-2'
                    } rounded-xl text-xs transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.985] cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500/10 border border-emerald-400/25 text-white'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${getStatusDotClass(srv.status)}`}
                      />
                      {!collapsed && (
                        <span className="truncate font-medium">{srv.name}</span>
                      )}
                    </div>
                    {!collapsed && (
                      <span className="text-[10px] font-mono text-slate-500 tabular-nums shrink-0 ml-2">
                        :{srv.port}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Operator Footer */}
      <div className="p-2.5 border-t border-white/[0.06] shrink-0">
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={() => onOpenProfileModal('profile')}
                title={`${user.displayName || user.username} (${user.role})`}
                className="relative w-9 h-9 rounded-xl bg-white/[0.04] border border-white/[0.09] overflow-hidden cursor-pointer"
              >
                <img
                  src={getMinecraftAvatarUrl(skinNick, 36)}
                  alt={user.username}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = STEVE_AVATAR_SVG;
                  }}
                  className="w-full h-full object-cover"
                />
                {user.mustChangePassword && (
                  <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-amber-400" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="w-9 h-8 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-500/10 flex items-center justify-center transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {user && (
              <div className="flex items-center justify-between gap-2 px-1.5 py-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => onOpenProfileModal('profile')}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-xl p-1 -m-1 hover:bg-white/[0.04] transition-colors cursor-pointer"
                  title="Ver perfil y seguridad"
                >
                  <div className="relative w-8 h-8 rounded-lg bg-black/40 border border-white/[0.1] overflow-hidden shrink-0">
                    <img
                      src={getMinecraftAvatarUrl(skinNick, 32)}
                      alt={user.username}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = STEVE_AVATAR_SVG;
                      }}
                      className="w-full h-full object-cover"
                    />
                    {user.mustChangePassword && (
                      <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-200 truncate leading-tight">
                      {user.displayName || user.username}
                    </div>
                    <div className="text-[10px] font-mono text-emerald-400/90 uppercase tracking-wider mt-0.5">
                      {user.role}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={onOpenSftpModal}
                    title="Conexión SFTP :2022"
                    aria-label="Conexión SFTP"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-cyan-300 hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    title="Cerrar sesión"
                    aria-label="Cerrar sesión"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div className="px-1.5 flex items-center justify-between text-[10px] font-mono text-slate-600 tabular-nums">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/80" />
                <span>Core activo</span>
              </span>
              <span>{shortVersion}</span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
