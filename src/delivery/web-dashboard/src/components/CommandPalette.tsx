import React, { useState, useEffect, useMemo } from 'react';
import { Search, Plus, Package, Cpu, Terminal, Key, LogOut, Server, Settings, Users, CornerDownLeft } from 'lucide-react';
import { api } from '../services/api-client.js';
import type { NavTab } from './Sidebar.js';
import type { ServerInstanceData } from './ServerCard.js';

interface CommandPaletteProps {
  isOpen: boolean;
  onToggle?: () => void;
  onClose: () => void;
  onNavigate: (tab: NavTab) => void;
  onSelectServer?: (server: ServerInstanceData) => void;
  onOpenCreateWizard: () => void;
  onOpenSftpModal: () => void;
  onOpenPasswordModal: () => void;
  onLogout: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onToggle,
  onClose,
  onNavigate,
  onSelectServer,
  onOpenCreateWizard,
  onOpenSftpModal,
  onOpenPasswordModal,
  onLogout
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [servers, setServers] = useState<ServerInstanceData[]>([]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      api
        .get<ServerInstanceData[]>('/servers')
        .then((list) => {
          if (Array.isArray(list)) setServers(list);
        })
        .catch(() => {});
    }
  }, [isOpen]);

  const actions = useMemo(() => {
    const serverActions = servers.map((srv) => ({
      id: `srv-${srv.id}`,
      label: `Abrir servidor: ${srv.name} (${srv.loader.toUpperCase()} ${srv.gameVersion})`,
      icon: Server,
      category: srv.status === 'online' ? 'Online' : 'Instancia',
      statusDot: srv.status === 'online' ? 'bg-emerald-400' : 'bg-slate-500',
      action: () => {
        onNavigate('servers');
        onSelectServer?.(srv);
        onClose();
      }
    }));

    return [
      ...serverActions,
      {
        id: 'create-server',
        label: 'Crear nuevo servidor Minecraft (Paper, Purpur, Fabric, Forge...)',
        icon: Plus,
        category: 'Servidores',
        statusDot: undefined,
        action: () => {
          onOpenCreateWizard();
          onClose();
        }
      },
      {
        id: 'nav-servers',
        label: 'Ir a Mission Control (Panel Principal de Servidores)',
        icon: Terminal,
        category: 'Navegación',
        statusDot: undefined,
        action: () => {
          onNavigate('servers');
          onClose();
        }
      },
      {
        id: 'nav-catalog',
        label: 'Explorar Catálogo Singularity (Plugins, Mods, Modpacks)',
        icon: Package,
        category: 'Navegación',
        statusDot: undefined,
        action: () => {
          onNavigate('catalog');
          onClose();
        }
      },
      {
        id: 'nav-java',
        label: 'Gestionar Runtimes de Java (Adoptium Temurin JDK)',
        icon: Cpu,
        category: 'Navegación',
        statusDot: undefined,
        action: () => {
          onNavigate('java');
          onClose();
        }
      },
      {
        id: 'nav-users',
        label: 'Gestionar Cuentas y Permisos RBAC',
        icon: Users,
        category: 'Navegación',
        statusDot: undefined,
        action: () => {
          onNavigate('users');
          onClose();
        }
      },
      {
        id: 'nav-settings',
        label: 'Abrir Configuración del Sistema e IDE Predeterminado',
        icon: Settings,
        category: 'Sistema',
        statusDot: undefined,
        action: () => {
          onNavigate('settings');
          onClose();
        }
      },
      {
        id: 'sftp-info',
        label: 'Conectar vía SFTP en Antigravity IDE / VS Code (:2022)',
        icon: Terminal,
        category: 'Herramientas',
        statusDot: undefined,
        action: () => {
          onOpenSftpModal();
          onClose();
        }
      },
      {
        id: 'change-pass',
        label: 'Cambiar contraseña de acceso del operador',
        icon: Key,
        category: 'Seguridad',
        statusDot: undefined,
        action: () => {
          onOpenPasswordModal();
          onClose();
        }
      },
      {
        id: 'logout',
        label: 'Cerrar sesión en Singularity',
        icon: LogOut,
        category: 'Seguridad',
        statusDot: undefined,
        action: () => {
          onLogout();
          onClose();
        }
      }
    ];
  }, [servers, onNavigate, onSelectServer, onOpenCreateWizard, onOpenSftpModal, onOpenPasswordModal, onLogout, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.category.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (onToggle) onToggle();
        else onClose();
        return;
      }
      if (!isOpen) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex]!.action();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, onToggle, filtered, selectedIndex]);

  // High-frequency keyboard launcher: zero open/close animation delay
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-sm flex items-start justify-center pt-20 p-4 select-none"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Paleta de comandos"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl eh-glass rounded-[22px] overflow-hidden"
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.07] bg-black/30">
          <Search className="w-4 h-4 text-emerald-400 shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Busca un servidor, plugin, comando o sección..."
            className="w-full bg-transparent text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 bg-white/[0.06] text-slate-400 rounded-md border border-white/[0.08] shrink-0">
            ESC
          </kbd>
        </div>

        {/* Action List */}
        <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs font-mono text-slate-500">
              No se encontraron acciones ni servidores para &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((act, idx) => {
              const Icon = act.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={act.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={act.action}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs text-left cursor-pointer ${
                    isSelected
                      ? 'bg-white/[0.08] text-white border border-white/[0.1]'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate font-medium">{act.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-mono px-2 py-0.5 rounded-md bg-black/35 text-slate-400 border border-white/[0.06]">
                      {act.statusDot && <span className={`w-1.5 h-1.5 rounded-full ${act.statusDot}`} />}
                      <span>{act.category}</span>
                    </span>
                    {isSelected && <CornerDownLeft className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2.5 border-t border-white/[0.06] bg-black/30 flex items-center justify-between text-[11px] font-mono text-slate-500">
          <span>&uarr;&darr; Navegar &middot; Enter Ejecutar &middot; Esc Cerrar</span>
          <span className="text-cyan-400/80">Singularity Command</span>
        </div>
      </div>
    </div>
  );
};
