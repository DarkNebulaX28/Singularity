import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext.js';
import { Search, LogOut, Shield, Terminal, Key, Cloud, Monitor } from 'lucide-react';
import { getMinecraftAvatarUrl, STEVE_AVATAR_SVG } from '../utils/minecraft-skin';
import type { ServerConnectionProfile } from '../types/desktop.js';

interface HeaderProps {
  onOpenCommandPalette: () => void;
  onOpenSftpModal: () => void;
  onOpenProfileModal?: () => void;
  onOpenConnectionModal?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenCommandPalette,
  onOpenSftpModal,
  onOpenProfileModal,
  onOpenConnectionModal
}) => {
  const { user, logout } = useAuth();
  const skinNick = user?.minecraftUsername || user?.username || 'Steve';

  const [activeProfile, setActiveProfile] = useState<ServerConnectionProfile | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.singularityDesktop?.getActiveConnection) {
      window.singularityDesktop.getActiveConnection().then(setActiveProfile).catch(() => {});
    }
  }, []);

  const isLocal =
    activeProfile?.type === 'local' ||
    (typeof window !== 'undefined' &&
      (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost'));

  const nodeLabel =
    activeProfile?.name || (isLocal ? 'Local Host' : 'NebulaX Cloud');

  return (
    <header className="h-14 border-b border-white/[0.06] bg-[#070a11]/80 backdrop-blur-xl px-4 sm:px-5 flex items-center justify-between gap-3 z-20 select-none shrink-0">
      {/* Left: Raycast-style Recessed Command Palette Trigger */}
      <button
        type="button"
        onClick={onOpenCommandPalette}
        className="flex items-center gap-2.5 h-9 px-3 text-xs text-slate-400 eh-recessed rounded-xl hover:border-white/[0.15] hover:text-slate-100 transition-[border-color,color,transform] duration-150 ease-out active:scale-[0.985] group cursor-pointer"
      >
        <Search className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span className="hidden sm:inline">Buscar servidor, plugin o comando...</span>
        <span className="sm:hidden">Buscar...</span>
        <kbd className="ml-2 sm:ml-6 px-1.5 py-0.5 text-[10px] font-mono bg-white/[0.05] text-slate-300 rounded-md border border-white/[0.08] leading-none">
          Ctrl K
        </kbd>
      </button>

      {/* Right: Node Switcher, SFTP Pill & Operator Profile */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenConnectionModal}
          className="flex items-center gap-2 h-9 px-3 text-xs font-mono font-medium rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.07] hover:border-white/[0.14] text-slate-300 hover:text-white transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98] cursor-pointer"
          title="Cambiar entre servidor VPS Cloud y Servidor Local"
        >
          {isLocal ? (
            <Monitor className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : (
            <Cloud className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          )}
          <span className="hidden sm:inline truncate max-w-[140px]">{nodeLabel}</span>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenSftpModal}
          className="flex items-center gap-1.5 h-9 px-3 text-xs font-mono font-medium text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/15 border border-cyan-400/20 hover:border-cyan-400/35 rounded-xl transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.98] cursor-pointer"
          title="Micro-servidor SFTP Port 2022 para Antigravity IDE y VS Code"
        >
          <Terminal className="w-3.5 h-3.5 shrink-0" />
          <span className="tabular-nums hidden md:inline">SFTP :2022</span>
        </button>

        {user && (
          <div className="flex items-center gap-1.5 pl-2.5 ml-0.5 border-l border-white/[0.07]">
            <button
              type="button"
              onClick={onOpenProfileModal}
              className="flex items-center gap-2.5 px-2 py-1 rounded-xl hover:bg-white/[0.05] border border-transparent hover:border-white/[0.08] transition-[background-color,border-color,transform] duration-150 ease-out text-left group active:scale-[0.98] cursor-pointer"
              title="Ver mi perfil y personalizar avatar de Minecraft"
            >
              <div className="w-7 h-7 rounded-lg bg-black/40 border border-white/[0.1] flex items-center justify-center overflow-hidden shrink-0">
                <img
                  src={getMinecraftAvatarUrl(skinNick, 28)}
                  alt={user.username}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = STEVE_AVATAR_SVG;
                  }}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="hidden sm:flex flex-col text-right">
                <span className="text-xs font-medium text-slate-200 group-hover:text-white transition-colors leading-tight">
                  {user.displayName || user.username}
                </span>
                <span className="text-[10px] font-mono font-medium tracking-wider text-emerald-400 flex items-center justify-end gap-1">
                  <Shield className="w-2.5 h-2.5" />
                  {user.role}
                </span>
              </div>
            </button>

            {user.mustChangePassword && (
              <button
                type="button"
                onClick={onOpenProfileModal}
                className="p-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-400/30 transition-colors cursor-pointer"
                title="Debes cambiar tu contraseña inicial"
              >
                <Key className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={logout}
              className="p-2 text-slate-400 hover:text-rose-300 rounded-xl hover:bg-rose-500/10 border border-transparent hover:border-rose-500/25 transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.97] cursor-pointer"
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
