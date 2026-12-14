import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { useAuth } from './context/AuthContext.js';
import { api } from './services/api-client.js';
import { Header } from './components/Header.js';
import { Sidebar, type NavTab } from './components/Sidebar.js';
import { CommandPalette } from './components/CommandPalette.js';
import { Dashboard } from './pages/Dashboard.js';
import { LoginPage } from './pages/LoginPage.js';
import { UserProfileModal } from './components/UserProfileModal.js';
import { ConnectionSwitcherModal } from './components/ConnectionSwitcherModal.js';
import { SingularityLogo } from './components/SingularityLogo.js';
import { Button, ModalShell } from './components/ui/index.js';
import type { ServerInstanceData } from './components/ServerCard.js';
import {
  Terminal,
  AlertTriangle,
  CheckCircle2,
  Copy
} from 'lucide-react';

const ServerDetailPage = lazy(() => import('./pages/ServerDetailPage.js').then((m) => ({ default: m.ServerDetailPage })));
const CatalogExplorer = lazy(() => import('./pages/CatalogExplorer.js').then((m) => ({ default: m.CatalogExplorer })));
const UsersManagementPage = lazy(() => import('./pages/UsersManagementPage.js').then((m) => ({ default: m.UsersManagementPage })));
const JavaManagerPage = lazy(() => import('./pages/JavaManagerPage.js').then((m) => ({ default: m.JavaManagerPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage.js').then((m) => ({ default: m.SettingsPage })));

export const App: React.FC = () => {
  const { user, token, isLoading, login, logout } = useAuth();

  // Navigation State
  const [currentTab, setCurrentTab] = useState<NavTab>('servers');

  // Modals
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isSftpModalOpen, setIsSftpModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState<'profile' | 'security'>('profile');
  const [isConnectionModalOpen, setIsConnectionModalOpen] = useState(false);
  const [isCreateWizardOpen, setIsCreateWizardOpen] = useState(false);

  // Selected Server & Living Fleet State
  const [selectedServer, setSelectedServer] = useState<ServerInstanceData | null>(null);
  const [catalogTargetServerId, setCatalogTargetServerId] = useState<string | undefined>(undefined);
  const [catalogDefaultType, setCatalogDefaultType] = useState<'all' | 'mod' | 'plugin'>('all');
  const [servers, setServers] = useState<ServerInstanceData[]>([]);
  const [coreVersion, setCoreVersion] = useState<string>('0.2.0-alpha');
  const [coreLatency, setCoreLatency] = useState<number | null>(null);
  const [copiedSftp, setCopiedSftp] = useState(false);

  useEffect(() => {
    const start = performance.now();
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { version?: string } | null) => {
        setCoreLatency(Math.max(1, Math.round(performance.now() - start)));
        if (data?.version) setCoreVersion(data.version);
      })
      .catch(() => {});
  }, []);

  const refreshServers = useCallback(() => {
    if (!token || !user) return;
    api
      .get<ServerInstanceData[]>('/servers')
      .then((list) => {
        if (Array.isArray(list)) {
          setServers(list);
          setSelectedServer((prev) => {
            if (!prev) return null;
            return list.find((s) => s.id === prev.id) || prev;
          });
        }
      })
      .catch(() => {});
  }, [token, user]);

  useEffect(() => {
    if (!token || !user) return;
    refreshServers();
    const timer = setInterval(refreshServers, 5000);
    return () => clearInterval(timer);
  }, [token, user, currentTab, isCreateWizardOpen, refreshServers]);

  const openProfileModal = (tab: 'profile' | 'security' = 'profile') => {
    setProfileModalTab(tab);
    setIsProfileModalOpen(true);
  };

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#04060a] text-slate-400 gap-4 select-none">
        <SingularityLogo variant="badge" size="lg" animated />
        <span className="text-[11px] font-mono tracking-[0.2em] text-slate-500 uppercase">
          Iniciando Singularity
        </span>
      </div>
    );
  }

  // 1. Unauthenticated Login Screen
  if (!token || !user) {
    return (
      <LoginPage
        onLogin={async (uname, pass) => {
          await login(uname, pass);
        }}
      />
    );
  }

  const onlineCount = servers.filter((s) => s.status === 'online').length;

  // 2. Main Authenticated Floating Workspace Layout
  return (
    <div className="h-screen w-screen flex bg-[#030509] relative overflow-hidden">
      {/* Full-Height Living Sidebar Rail */}
      <Sidebar
        currentTab={currentTab}
        selectedServerId={selectedServer?.id}
        servers={servers}
        isAdmin={user.role === 'ADMIN'}
        coreVersion={coreVersion}
        coreLatency={coreLatency}
        onSelectTab={(tab) => {
          setCurrentTab(tab);
          setSelectedServer(null);
        }}
        onSelectServer={(srv) => {
          setCurrentTab('servers');
          setSelectedServer(srv);
        }}
        onOpenCreateWizard={() => {
          setCurrentTab('servers');
          setSelectedServer(null);
          setIsCreateWizardOpen(true);
        }}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        onOpenConnectionModal={() => setIsConnectionModalOpen(true)}
        onOpenProfileModal={(tab) => openProfileModal(tab || 'profile')}
        onOpenSftpModal={() => setIsSftpModalOpen(true)}
        onLogout={logout}
      />

      {/* Right Floating Workspace Sheet */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 md:my-2.5 md:mr-2.5 md:rounded-[22px] eh-workspace-sheet overflow-hidden">
        {/* Subtle Clipped Top Radial Ambient Light */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-56 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 65% 100% at 50% 0%, rgba(16, 185, 129, 0.06), rgba(6, 182, 212, 0.02) 55%, transparent 100%)'
          }}
        />

        {/* Contextual Top Bar inside the Sheet */}
        <Header
          currentTab={currentTab}
          selectedServer={selectedServer}
          serverCount={servers.length}
          onlineCount={onlineCount}
          coreVersion={coreVersion}
          onClearSelectedServer={() => setSelectedServer(null)}
          onOpenCreateWizard={() => {
            setCurrentTab('servers');
            setSelectedServer(null);
            setIsCreateWizardOpen(true);
          }}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onOpenSftpModal={() => setIsSftpModalOpen(true)}
        />

        {/* Workspace Content */}
        <main
          className={`relative z-10 flex-1 flex flex-col min-h-0 ${
            selectedServer ? 'p-3 sm:p-4 overflow-hidden' : 'p-5 sm:p-6 overflow-y-auto'
          }`}
        >
          {/* First Login Mandatory Password Change Warning */}
          {user.mustChangePassword && (
            <div className="mb-4 p-4 rounded-2xl bg-amber-500/10 border border-amber-400/25 backdrop-blur-md flex items-center justify-between gap-4 shrink-0 animate-eh-view">
              <div className="flex items-center gap-3 min-w-0">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <h4 className="text-xs font-semibold text-amber-300">
                    Rotación de contraseña requerida
                  </h4>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Estás usando las credenciales por defecto. Por seguridad de tu servidor, debes actualizar tu contraseña.
                  </p>
                </div>
              </div>
              <Button variant="warning" size="sm" onClick={() => openProfileModal('security')}>
                Actualizar ahora
              </Button>
            </div>
          )}

          {/* Tab Views */}
          <div
            key={`${currentTab}-${selectedServer?.id || 'list'}`}
            className={`flex-1 flex flex-col min-h-0 animate-eh-view ${selectedServer ? 'overflow-hidden' : ''}`}
          >
            <Suspense
              fallback={
                <div className="flex-1 flex items-center justify-center text-xs font-mono text-slate-500">
                  Cargando vista...
                </div>
              }
            >
              {currentTab === 'servers' && (
                selectedServer ? (
                  <ServerDetailPage
                    serverId={selectedServer.id}
                    onBack={() => setSelectedServer(null)}
                    onNavigateToCatalog={() => {
                      const isPluginLoader = ['paper', 'purpur', 'spigot', 'bukkit'].includes(
                        selectedServer.loader.toLowerCase()
                      );
                      setCatalogTargetServerId(selectedServer.id);
                      setCatalogDefaultType(isPluginLoader ? 'plugin' : 'mod');
                      setSelectedServer(null);
                      setCurrentTab('catalog');
                    }}
                  />
                ) : (
                  <Dashboard
                    onSelectServer={(srv) => setSelectedServer(srv)}
                    onOpenWizard={() => setIsCreateWizardOpen(true)}
                    isWizardOpen={isCreateWizardOpen}
                    onCloseWizard={() => setIsCreateWizardOpen(false)}
                  />
                )
              )}

              {currentTab === 'catalog' && (
                <CatalogExplorer
                  defaultServerId={catalogTargetServerId}
                  defaultProjectType={catalogDefaultType}
                />
              )}

              {currentTab === 'users' && <UsersManagementPage />}

              {currentTab === 'java' && <JavaManagerPage />}

              {currentTab === 'settings' && (
                <SettingsPage
                  coreVersion={coreVersion}
                  onOpenProfileModal={(tab) => openProfileModal(tab || 'profile')}
                />
              )}
            </Suspense>
          </div>
        </main>
      </div>

      {/* Command Palette (Ctrl+K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onToggle={() => setIsCommandPaletteOpen((prev) => !prev)}
        onClose={() => setIsCommandPaletteOpen(false)}
        onNavigate={(tab) => {
          setCurrentTab(tab);
          setSelectedServer(null);
        }}
        onSelectServer={(srv) => {
          setCurrentTab('servers');
          setSelectedServer(srv);
        }}
        onOpenCreateWizard={() => {
          setSelectedServer(null);
          setCurrentTab('servers');
          setIsCreateWizardOpen(true);
        }}
        onOpenSftpModal={() => setIsSftpModalOpen(true)}
        onOpenPasswordModal={() => openProfileModal('security')}
        onLogout={logout}
      />

      {/* SFTP Guide Modal for Antigravity IDE */}
      <ModalShell
        isOpen={isSftpModalOpen}
        onClose={() => setIsSftpModalOpen(false)}
        title="Conexión SFTP Directa"
        subtitle="Antigravity IDE y VS Code"
        icon={<Terminal className="w-4 h-4 text-cyan-400" />}
        badge="Puerto :2022"
        badgeTone="cyan"
        maxWidth="md"
        footer={
          <div className="w-full flex items-center justify-between gap-3">
            <Button
              variant="ghost"
              size="sm"
              leftIcon={copiedSftp ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-cyan-400" />}
              onClick={() => {
                const sftpHost = window.location.hostname || 'localhost';
                navigator.clipboard.writeText(`sftp://${user.username}@${sftpHost}:2022`);
                setCopiedSftp(true);
                setTimeout(() => setCopiedSftp(false), 2000);
              }}
            >
              {copiedSftp ? '¡URI Copiada!' : 'Copiar URI SFTP'}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setIsSftpModalOpen(false)}>
              Entendido
            </Button>
          </div>
        }
      >
        <p className="text-xs text-slate-400 leading-relaxed mb-4">
          Singularity incluye un servidor SFTP nativo en el puerto 2022. Conéctalo desde Antigravity IDE o VS Code para editar archivos en vivo con latencia cero.
        </p>

        <div className="eh-recessed p-3.5 rounded-xl font-mono text-xs space-y-2 tabular-nums">
          <div className="flex justify-between text-slate-300">
            <span className="text-slate-500">Host:</span>
            <span>{typeof window !== 'undefined' ? window.location.hostname || 'localhost' : 'localhost'}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span className="text-slate-500">Puerto SFTP:</span>
            <span className="text-emerald-400 font-semibold">2022</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span className="text-slate-500">Usuario:</span>
            <span>{user.username}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span className="text-slate-500">Raíz de Servidores:</span>
            <span className="text-slate-400">/data/servers</span>
          </div>
        </div>
      </ModalShell>

      {/* User Profile & Security Personalization Modal */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        initialTab={profileModalTab}
        onClose={() => setIsProfileModalOpen(false)}
      />

      {/* Server & Environment Connection Switcher Modal */}
      <ConnectionSwitcherModal
        isOpen={isConnectionModalOpen}
        onClose={() => {
          setIsConnectionModalOpen(false);
          refreshServers();
        }}
        onSwitched={() => {
          refreshServers();
        }}
      />
    </div>
  );
};
