import React, { useState } from 'react';
import {
  Server,
  Package,
  Cpu,
  Users,
  Settings,
  ArrowLeft,
  Plus,
  Terminal,
  Search,
  Copy,
  Check,
  ChevronRight
} from 'lucide-react';
import { Button, StatusPill } from './ui/index.js';
import { useDialog } from '../context/DialogContext.js';
import type { NavTab } from './Sidebar.js';
import type { ServerInstanceData } from './ServerCard.js';

export interface HeaderProps {
  currentTab: NavTab;
  selectedServer?: ServerInstanceData | null;
  serverCount: number;
  onlineCount: number;
  coreVersion?: string;
  onClearSelectedServer: () => void;
  onOpenCreateWizard: () => void;
  onOpenCommandPalette: () => void;
  onOpenSftpModal: () => void;
}

const TAB_META: Record<NavTab, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  servers: { label: 'Mission Control', icon: Server },
  catalog: { label: 'Catálogo Unificado', icon: Package },
  java: { label: 'Java Runtimes', icon: Cpu },
  users: { label: 'Cuentas & Accesos', icon: Users },
  settings: { label: 'Configuración', icon: Settings }
};

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  selectedServer,
  serverCount,
  onlineCount,
  coreVersion = '0.2.0-alpha',
  onClearSelectedServer,
  onOpenCreateWizard,
  onOpenCommandPalette,
  onOpenSftpModal
}) => {
  const { toast } = useDialog();
  const [copiedAddr, setCopiedAddr] = useState(false);

  const meta = TAB_META[currentTab];
  const TabIcon = meta.icon;
  const shortVersion = coreVersion.startsWith('v') ? coreVersion : `v${coreVersion}`;

  const handleCopyAddress = () => {
    if (!selectedServer) return;
    const host =
      typeof window !== 'undefined' && window.location.hostname ? window.location.hostname : 'localhost';
    navigator.clipboard.writeText(`${host}:${selectedServer.port}`);
    setCopiedAddr(true);
    toast(`Dirección ${host}:${selectedServer.port} copiada`, 'success');
    setTimeout(() => setCopiedAddr(false), 1800);
  };

  return (
    <header className="relative z-10 h-[52px] border-b border-white/[0.06] bg-black/20 px-4 sm:px-6 flex items-center justify-between gap-3 select-none shrink-0">
      {/* Left: Contextual Breadcrumb */}
      <div className="flex items-center gap-2 min-w-0">
        {selectedServer && currentTab === 'servers' ? (
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClearSelectedServer}
              className="flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <Server className="w-3.5 h-3.5 text-emerald-400/80" />
              <span className="hidden sm:inline">Servidores</span>
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-600 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-white truncate max-w-[180px] sm:max-w-[260px]">
              {selectedServer.name}
            </span>
            <StatusPill status={selectedServer.status} className="hidden sm:inline-flex" />
            <button
              type="button"
              onClick={handleCopyAddress}
              title="Copiar dirección IP:Puerto"
              className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] text-[11px] font-mono text-slate-300 tabular-nums transition-colors cursor-pointer shrink-0"
            >
              <span>:{selectedServer.port}</span>
              {copiedAddr ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-slate-500" />
              )}
            </button>
          </nav>
        ) : (
          <div className="flex items-center gap-2.5 min-w-0">
            <TabIcon className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-white truncate">
              {meta.label}
            </span>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.07] text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
              {currentTab === 'servers' ? `${onlineCount}/${serverCount} online` : shortVersion}
            </span>
          </div>
        )}
      </div>

      {/* Right: Contextual Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Buscar o ejecutar comando"
          className="sm:hidden p-2 rounded-xl bg-white/[0.04] border border-white/[0.07] text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenSftpModal}
          className="hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/15 border border-cyan-400/20 text-[11px] font-mono font-medium text-cyan-300 transition-colors cursor-pointer"
          title="Micro-servidor SFTP Port 2022"
        >
          <Terminal className="w-3.5 h-3.5" />
          <span className="tabular-nums">SFTP :2022</span>
        </button>

        {currentTab === 'servers' && selectedServer ? (
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
            onClick={onClearSelectedServer}
          >
            <span className="hidden sm:inline">Volver a flota</span>
            <span className="sm:hidden">Volver</span>
          </Button>
        ) : (
          currentTab === 'servers' && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={onOpenCreateWizard}
            >
              <span className="hidden sm:inline">Nuevo servidor</span>
              <span className="sm:hidden">Nuevo</span>
            </Button>
          )
        )}
      </div>
    </header>
  );
};
