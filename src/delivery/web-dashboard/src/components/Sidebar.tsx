import React, { useState } from 'react';
import { Server, Package, Cpu, Settings, Users, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { SingularityLogo } from './SingularityLogo.js';

export type NavTab = 'servers' | 'catalog' | 'java' | 'users' | 'settings';

interface SidebarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  serverCount: number;
  isAdmin?: boolean;
  coreVersion?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  serverCount,
  isAdmin = true,
  coreVersion = '0.2.0-alpha'
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('singularity_sidebar_collapsed') === 'true';
  });

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('singularity_sidebar_collapsed', String(next));
      return next;
    });
  };

  const shortVersion = coreVersion.startsWith('v') ? coreVersion : `v${coreVersion.split('-')[0]}`;

  const navItems = [
    {
      id: 'servers' as NavTab,
      label: 'Mission Control',
      icon: Server,
      badge: serverCount > 0 ? `${serverCount}` : undefined
    },
    {
      id: 'catalog' as NavTab,
      label: 'Catálogo Unificado',
      icon: Package,
      badge: 'Mods'
    },
    {
      id: 'java' as NavTab,
      label: 'Java Runtimes',
      icon: Cpu,
      badge: 'JDK'
    },
    ...(isAdmin
      ? [
          {
            id: 'users' as NavTab,
            label: 'Cuentas & Accesos',
            icon: Users,
            badge: 'RBAC'
          }
        ]
      : []),
    {
      id: 'settings' as NavTab,
      label: 'Configuración',
      icon: Settings
    }
  ];

  return (
    <aside
      className={`${
        collapsed ? 'w-[72px]' : 'w-64'
      } border-r border-white/[0.06] bg-[#070a11]/92 backdrop-blur-xl flex flex-col justify-between shrink-0 select-none transition-[width] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]`}
    >
      <div>
        {/* Brand Header */}
        <div className="h-14 px-3.5 flex items-center justify-between border-b border-white/[0.06]">
          <div className="flex items-center min-w-0">
            {collapsed ? (
              <SingularityLogo variant="badge" size="sm" animated />
            ) : (
              <SingularityLogo
                variant="lockup"
                size="sm"
                animated
                versionBadge={shortVersion}
                subtitle="NEBULAX STUDIO"
              />
            )}
          </div>

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expandir barra lateral' : 'Contraer barra lateral'}
            title={collapsed ? 'Expandir barra lateral' : 'Contraer barra lateral'}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/[0.06] transition-[background-color,color] duration-150 cursor-pointer shrink-0"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="p-2.5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                title={collapsed ? item.label : undefined}
                className={`relative w-full flex items-center ${
                  collapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2.5'
                } rounded-xl text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98] cursor-pointer ${
                  isActive
                    ? 'bg-white/[0.06] text-white border border-white/[0.09]'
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
                    className={`w-4 h-4 shrink-0 transition-colors duration-150 ${
                      isActive ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </div>
                {!collapsed && item.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-medium tabular-nums shrink-0 border ${
                      isActive
                        ? 'bg-emerald-500/12 text-emerald-300 border-emerald-400/25'
                        : 'bg-black/30 text-slate-400 border-white/[0.06]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer System Status */}
      <div className="p-3 border-t border-white/[0.06] bg-black/25">
        {collapsed ? (
          <div className="flex justify-center" title="Core Node Online">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
          </div>
        ) : (
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span className="font-mono text-slate-300 font-medium">Core Node</span>
            </span>
            <span className="font-mono tabular-nums text-slate-500">{shortVersion}</span>
          </div>
        )}
      </div>
    </aside>
  );
};
