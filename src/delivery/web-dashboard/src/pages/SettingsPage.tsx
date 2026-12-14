import React, { useState, useEffect } from 'react';
import {
  Settings,
  Terminal,
  Code2,
  Server,
  Shield,
  User,
  Key,
  LogOut,
  Monitor,
  Bell,
  Volume2,
  Copy,
  CheckCircle2,
  Save,
  RotateCcw,
  Laptop,
  Power
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.js';
import { getMinecraftAvatarUrl, STEVE_AVATAR_SVG } from '../utils/minecraft-skin.js';
import { SingularityLogo } from '../components/SingularityLogo.js';
import { Button, PageHeader } from '../components/ui/index.js';
import type { AutoStartSettings, DesktopNotificationConfig } from '../types/desktop.js';

interface SettingsPageProps {
  onOpenProfileModal: (tab?: 'profile' | 'security') => void;
}

type SettingsSection = 'general' | 'terminal' | 'desktop' | 'account';

const DEFAULT_PREFS = {
  fontFamily: 'JetBrains Mono',
  fontSize: 13,
  scrollback: 3000,
  autoScroll: true,
  preferredIde: 'antigravity'
};

export const SettingsPage: React.FC<SettingsPageProps> = ({ onOpenProfileModal }) => {
  const { user, logout } = useAuth();
  const isDesktop = Boolean(window.singularityDesktop?.isElectron);

  const [activeSection, setActiveSection] = useState<SettingsSection>('general');

  const [fontFamily, setFontFamily] = useState<string>(
    () => localStorage.getItem('singularity_term_font') || DEFAULT_PREFS.fontFamily
  );
  const [fontSize, setFontSize] = useState<number>(() => {
    const raw = localStorage.getItem('singularity_term_fontsize');
    const parsed = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(parsed) ? parsed : DEFAULT_PREFS.fontSize;
  });
  const [scrollback, setScrollback] = useState<number>(() => {
    const raw = localStorage.getItem('singularity_term_scrollback');
    const parsed = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(parsed) ? parsed : DEFAULT_PREFS.scrollback;
  });
  const [autoScroll, setAutoScroll] = useState<boolean>(() => {
    const raw = localStorage.getItem('singularity_term_autoscroll');
    return raw === null ? DEFAULT_PREFS.autoScroll : raw === 'true';
  });
  const [preferredIde, setPreferredIde] = useState<string>(
    () => localStorage.getItem('singularity_preferred_ide') || DEFAULT_PREFS.preferredIde
  );

  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [copiedSftp, setCopiedSftp] = useState(false);

  const [autoStart, setAutoStart] = useState<AutoStartSettings>({ enabled: false, startHidden: false });
  const [notifConfig, setNotifConfig] = useState<DesktopNotificationConfig>({
    enabled: true,
    serverStatus: true,
    serverCrash: true,
    playerEvents: false,
    sound: true
  });
  const [testNotifFeedback, setTestNotifFeedback] = useState(false);

  useEffect(() => {
    if (!isDesktop || !window.singularityDesktop) return;
    const desktop = window.singularityDesktop;
    if (desktop.getAutoStartSettings) {
      desktop.getAutoStartSettings().then(setAutoStart).catch(() => {});
    }
    if (desktop.getNotificationConfig) {
      desktop.getNotificationConfig().then(setNotifConfig).catch(() => {});
    }
  }, [isDesktop]);

  const showSavedToast = (msg: string) => {
    setSaveFeedback(msg);
    setTimeout(() => setSaveFeedback(null), 3000);
  };

  const handleSavePreferences = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    localStorage.setItem('singularity_term_font', fontFamily);
    localStorage.setItem('singularity_term_fontsize', String(fontSize));
    localStorage.setItem('singularity_term_scrollback', String(scrollback));
    localStorage.setItem('singularity_term_autoscroll', String(autoScroll));
    localStorage.setItem('singularity_preferred_ide', preferredIde);
    showSavedToast('Preferencias de interfaz y consola guardadas correctamente.');
  };

  const handleResetDefaults = () => {
    setFontFamily(DEFAULT_PREFS.fontFamily);
    setFontSize(DEFAULT_PREFS.fontSize);
    setScrollback(DEFAULT_PREFS.scrollback);
    setAutoScroll(DEFAULT_PREFS.autoScroll);
    setPreferredIde(DEFAULT_PREFS.preferredIde);
    localStorage.setItem('singularity_term_font', DEFAULT_PREFS.fontFamily);
    localStorage.setItem('singularity_term_fontsize', String(DEFAULT_PREFS.fontSize));
    localStorage.setItem('singularity_term_scrollback', String(DEFAULT_PREFS.scrollback));
    localStorage.setItem('singularity_term_autoscroll', String(DEFAULT_PREFS.autoScroll));
    localStorage.setItem('singularity_preferred_ide', DEFAULT_PREFS.preferredIde);
    showSavedToast('Preferencias restauradas a los valores predeterminados.');
  };

  const handleToggleAutoStart = async (enabled: boolean) => {
    if (!window.singularityDesktop?.setAutoStartSettings) return;
    try {
      const updated = await window.singularityDesktop.setAutoStartSettings({
        enabled,
        startHidden: autoStart.startHidden
      });
      setAutoStart(updated);
    } catch {
      // Ignore desktop IPC error
    }
  };

  const handleToggleStartHidden = async (startHidden: boolean) => {
    if (!window.singularityDesktop?.setAutoStartSettings) return;
    try {
      const updated = await window.singularityDesktop.setAutoStartSettings({
        enabled: autoStart.enabled,
        startHidden
      });
      setAutoStart(updated);
    } catch {
      // Ignore desktop IPC error
    }
  };

  const handleUpdateNotificationConfig = async (patch: Partial<DesktopNotificationConfig>) => {
    if (!window.singularityDesktop?.setNotificationConfig) return;
    try {
      const updated = await window.singularityDesktop.setNotificationConfig(patch);
      setNotifConfig(updated);
    } catch {
      // Ignore desktop IPC error
    }
  };

  const handleTestNotification = async () => {
    if (!window.singularityDesktop?.showNotification) return;
    try {
      await window.singularityDesktop.showNotification({
        title: 'Singularity Core',
        body: 'Notificación de prueba desde Event Horizon Desktop.',
        type: 'info',
        silent: !notifConfig.sound
      });
      setTestNotifFeedback(true);
      setTimeout(() => setTestNotifFeedback(false), 3000);
    } catch {
      // Ignore
    }
  };

  const copySftpCommand = async () => {
    const cmd = `sftp -P 2022 ${user?.username || 'admin'}@127.0.0.1`;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedSftp(true);
      setTimeout(() => setCopiedSftp(false), 2000);
    } catch {
      // Ignore
    }
  };

  const skinNick = user?.minecraftUsername || user?.username || 'Steve';

  const navItems: Array<{ id: SettingsSection; label: string; desc: string; icon: React.ReactNode }> = [
    {
      id: 'general',
      label: 'General & IDE',
      desc: 'Puente IDE, SFTP y entorno',
      icon: <Code2 className="w-4 h-4" />
    },
    {
      id: 'terminal',
      label: 'Terminal',
      desc: 'Tipografía, buffer y vista previa',
      icon: <Terminal className="w-4 h-4" />
    },
    ...(isDesktop
      ? [
          {
            id: 'desktop' as const,
            label: 'Escritorio',
            desc: 'Inicio con Windows y alertas',
            icon: <Laptop className="w-4 h-4" />
          }
        ]
      : []),
    {
      id: 'account',
      label: 'Cuenta & Seguridad',
      desc: 'Perfil, skin 3D y contraseña',
      icon: <Shield className="w-4 h-4" />
    }
  ];

  return (
    <div className="space-y-6 animate-eh-view">
      {/* Header */}
      <PageHeader
        title="Configuración del Sistema"
        subtitle="Personaliza la consola táctica, integración con tu IDE, SFTP y preferencias de cuenta."
        badge={isDesktop ? 'Desktop App' : 'Web Console'}
        icon={<Settings className="w-5 h-5" />}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleResetDefaults}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Restaurar
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleSavePreferences()}
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              Guardar Preferencias
            </Button>
          </div>
        }
      />

      {saveFeedback && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{saveFeedback}</span>
        </div>
      )}

      {/* macOS / Linear-style 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Navigation Menu */}
        <aside className="lg:col-span-4 xl:col-span-3 eh-surface rounded-2xl p-2.5 space-y-1">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-start gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                  active
                    ? 'bg-cyan-500/12 text-white border border-cyan-500/25'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.03] border border-transparent'
                }`}
              >
                <span className={`mt-0.5 shrink-0 ${active ? 'text-cyan-400' : 'text-slate-500'}`}>
                  {item.icon}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{item.label}</div>
                  <div className="text-[11px] text-slate-500 truncate">{item.desc}</div>
                </div>
              </button>
            );
          })}
        </aside>

        {/* Right Detail Panel */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-6">
          {activeSection === 'general' && (
            <>
              {/* IDE Preference */}
              <section className="eh-surface rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                  <div className="flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-cyan-400" />
                    <h2 className="text-sm font-semibold text-white">IDE Predeterminado para Edición Externa</h2>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">Puente Local</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { id: 'antigravity', label: 'Antigravity IDE', desc: 'Google AGY' },
                    { id: 'vscode', label: 'VS Code', desc: 'Microsoft' },
                    { id: 'cursor', label: 'Cursor', desc: 'AI Code Editor' },
                    { id: 'explorer', label: 'Explorador', desc: 'Archivos Host' }
                  ].map((ide) => (
                    <button
                      key={ide.id}
                      type="button"
                      onClick={() => setPreferredIde(ide.id)}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        preferredIde === ide.id
                          ? 'bg-cyan-500/15 border-cyan-500/40 text-white'
                          : 'eh-recessed text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span className="block text-xs font-semibold font-mono">{ide.label}</span>
                      <span className="block text-[10px] text-slate-400 mt-0.5">{ide.desc}</span>
                    </button>
                  ))}
                </div>
              </section>

              {/* Micro-Server SFTP */}
              <section className="eh-surface rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-emerald-400" />
                    <h2 className="text-sm font-semibold text-white">Micro-Servidor SFTP Embebido (:2022)</h2>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 font-semibold">
                    ACTIVO
                  </span>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">
                  Conéctate a cualquier instancia desde FileZilla, Cyberduck, VS Code o Antigravity IDE con tus credenciales de Singularity.
                </p>

                <div className="p-3 rounded-xl eh-recessed font-mono text-xs flex items-center justify-between gap-3">
                  <span className="text-slate-200 truncate">
                    sftp -P 2022 {user?.username || 'admin'}@127.0.0.1
                  </span>
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={copySftpCommand}
                    leftIcon={
                      copiedSftp ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )
                    }
                  >
                    {copiedSftp ? 'Copiado' : 'Copiar'}
                  </Button>
                </div>
              </section>

              {/* Execution Environment & Brand */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <section className="eh-surface rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
                    <Monitor className="w-4 h-4 text-cyan-400" />
                    <h2 className="text-sm font-semibold text-white">Entorno de Ejecución</h2>
                  </div>

                  <div className="space-y-2 text-xs font-mono tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Modo</span>
                      <span className="text-emerald-400 font-semibold">
                        {isDesktop ? 'Electron Desktop' : 'Web & Headless API'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Core Port</span>
                      <span className="text-white">:3000 (HTTP/WS)</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">SFTP Port</span>
                      <span className="text-cyan-400 font-semibold">:2022</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Directorio</span>
                      <span className="text-slate-300">data/servers</span>
                    </div>
                  </div>
                </section>

                <section className="eh-surface rounded-2xl p-5 flex flex-col items-center justify-center text-center space-y-3">
                  <SingularityLogo
                    variant="lockup"
                    size="sm"
                    animated
                    versionBadge="v0.1.3-alpha"
                    subtitle="NebulaX Studio · Orbital Voxel Edition"
                  />
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Un producto oficial de <strong className="text-slate-200">NebulaX Studio</strong> &{' '}
                    <strong className="text-slate-200">Xavier Aimacaña</strong> · Licencia MIT (2026).
                  </p>
                </section>
              </div>
            </>
          )}

          {activeSection === 'terminal' && (
            <form onSubmit={handleSavePreferences} className="eh-surface rounded-2xl p-5 space-y-5">
              <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-cyan-400" />
                  <h2 className="text-sm font-semibold text-white">Consola Táctica (XTERM.JS)</h2>
                </div>
                <span className="text-[10px] font-mono text-slate-400">RENDERIZADO EN VIVO</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">Tipografía de Terminal</label>
                  <select
                    value={fontFamily}
                    onChange={(e) => setFontFamily(e.target.value)}
                    className="w-full px-3 py-2 text-xs eh-recessed rounded-xl text-slate-100 focus:outline-none focus:border-cyan-500/50 font-mono"
                  >
                    <option value="JetBrains Mono" className="bg-[#080d16]">JetBrains Mono (Oficial)</option>
                    <option value="Fira Code" className="bg-[#080d16]">Fira Code</option>
                    <option value="Consolas" className="bg-[#080d16]">Consolas</option>
                    <option value="Courier New" className="bg-[#080d16]">Courier New</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">
                    Tamaño de Fuente (<span className="font-mono tabular-nums">{fontSize}px</span>)
                  </label>
                  <select
                    value={fontSize}
                    onChange={(e) => setFontSize(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 text-xs eh-recessed rounded-xl text-slate-100 focus:outline-none focus:border-cyan-500/50 font-mono"
                  >
                    <option value={11} className="bg-[#080d16]">11px (Compacto)</option>
                    <option value={12} className="bg-[#080d16]">12px (Equilibrado)</option>
                    <option value={13} className="bg-[#080d16]">13px (Predeterminado)</option>
                    <option value={14} className="bg-[#080d16]">14px (Grande)</option>
                    <option value={16} className="bg-[#080d16]">16px (Accesible)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">Buffer de Historial (Scrollback)</label>
                  <select
                    value={scrollback}
                    onChange={(e) => setScrollback(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 text-xs eh-recessed rounded-xl text-slate-100 focus:outline-none focus:border-cyan-500/50 font-mono"
                  >
                    <option value={1000} className="bg-[#080d16]">1,000 líneas</option>
                    <option value={3000} className="bg-[#080d16]">3,000 líneas (Predeterminado)</option>
                    <option value={5000} className="bg-[#080d16]">5,000 líneas</option>
                    <option value={10000} className="bg-[#080d16]">10,000 líneas (Alto consumo)</option>
                  </select>
                </div>

                <div className="flex flex-col justify-end">
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl eh-recessed cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoScroll}
                      onChange={(e) => setAutoScroll(e.target.checked)}
                      className="w-4 h-4 rounded bg-[#06090f] border-white/20 accent-cyan-500"
                    />
                    <span className="text-xs text-slate-300 font-medium">Auto-scroll hacia nuevos logs</span>
                  </label>
                </div>
              </div>

              {/* Live Terminal Preview */}
              <div className="p-4 rounded-xl bg-[#04070d] border border-white/[0.08] space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 pb-2 border-b border-white/[0.06]">
                  <span>VISTA PREVIA DE CONSOLA EN VIVO</span>
                  <span className="tabular-nums">
                    {fontFamily} · {fontSize}px · {scrollback.toLocaleString()} líneas
                  </span>
                </div>
                <div
                  data-testid="terminal-live-preview"
                  style={{ fontFamily: `"${fontFamily}", monospace`, fontSize: `${fontSize}px` }}
                  className="leading-relaxed space-y-1 select-none"
                >
                  <div className="text-slate-400">
                    <span className="text-slate-600">[12:00:01]</span>{' '}
                    <span className="text-cyan-400">[Server thread/INFO]</span>: Loading Paper 1.21.4-R0.1-SNAPSHOT...
                  </div>
                  <div className="text-emerald-400">
                    <span className="text-slate-600">[12:00:03]</span>{' '}
                    <span className="text-emerald-300">[Server thread/INFO]</span>: Done (1.842s)! For help, type &quot;help&quot;
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.06]">
                <Button type="submit" variant="primary" size="sm" leftIcon={<Save className="w-3.5 h-3.5" />}>
                  Guardar Preferencias de Terminal
                </Button>
              </div>
            </form>
          )}

          {activeSection === 'desktop' && isDesktop && (
            <section className="eh-surface rounded-2xl p-5 space-y-5">
              <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
                <Power className="w-4 h-4 text-cyan-400" />
                <h2 className="text-sm font-semibold text-white">Integración con Windows Desktop</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-start gap-2.5 p-3.5 rounded-xl eh-recessed cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoStart.enabled}
                    onChange={(e) => handleToggleAutoStart(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded bg-[#06090f] border-white/20 accent-cyan-500"
                  />
                  <div>
                    <span className="block text-xs font-semibold text-slate-200">Iniciar con Windows</span>
                    <span className="block text-[11px] text-slate-400 mt-0.5">
                      Arrancar Singularity automáticamente al iniciar sesión.
                    </span>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 p-3.5 rounded-xl eh-recessed ${
                    autoStart.enabled ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!autoStart.enabled}
                    checked={autoStart.startHidden}
                    onChange={(e) => handleToggleStartHidden(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded bg-[#06090f] border-white/20 accent-cyan-500"
                  />
                  <div>
                    <span className="block text-xs font-semibold text-slate-200">Silencioso en Bandeja</span>
                    <span className="block text-[11px] text-slate-400 mt-0.5">
                      Iniciar minimizado en el tray sin abrir ventana.
                    </span>
                  </div>
                </label>
              </div>

              <div className="pt-4 border-t border-white/[0.06] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Bell className="w-4 h-4 text-cyan-400" />
                    Notificaciones del Centro de Acciones
                  </span>
                  <input
                    type="checkbox"
                    checked={notifConfig.enabled}
                    onChange={(e) => handleUpdateNotificationConfig({ enabled: e.target.checked })}
                    className="w-4 h-4 rounded bg-[#06090f] border-white/20 accent-cyan-500"
                  />
                </div>

                <div
                  className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 ${
                    !notifConfig.enabled ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  <label className="flex items-center gap-2 p-2.5 rounded-xl eh-recessed cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifConfig.serverStatus}
                      onChange={(e) => handleUpdateNotificationConfig({ serverStatus: e.target.checked })}
                      className="accent-cyan-500"
                    />
                    <span className="text-xs text-slate-300">Estado de Servidores</span>
                  </label>

                  <label className="flex items-center gap-2 p-2.5 rounded-xl eh-recessed cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifConfig.serverCrash}
                      onChange={(e) => handleUpdateNotificationConfig({ serverCrash: e.target.checked })}
                      className="accent-cyan-500"
                    />
                    <span className="text-xs text-slate-300">Alertas de Crash</span>
                  </label>

                  <label className="flex items-center gap-2 p-2.5 rounded-xl eh-recessed cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifConfig.playerEvents}
                      onChange={(e) => handleUpdateNotificationConfig({ playerEvents: e.target.checked })}
                      className="accent-cyan-500"
                    />
                    <span className="text-xs text-slate-300">Eventos de Jugadores</span>
                  </label>

                  <label className="flex items-center gap-2 p-2.5 rounded-xl eh-recessed cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifConfig.sound}
                      onChange={(e) => handleUpdateNotificationConfig({ sound: e.target.checked })}
                      className="accent-cyan-500"
                    />
                    <span className="text-xs text-slate-300 flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                      Sonido del Sistema
                    </span>
                  </label>
                </div>

                <div className="pt-2 flex items-center gap-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleTestNotification}
                    leftIcon={<Bell className="w-3.5 h-3.5" />}
                  >
                    Probar Notificación de Windows
                  </Button>
                  {testNotifFeedback && (
                    <span className="text-xs font-mono text-emerald-400">¡Notificación enviada!</span>
                  )}
                </div>
              </div>
            </section>
          )}

          {activeSection === 'account' && (
            <section className="eh-surface rounded-2xl p-5 space-y-5">
              <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-emerald-400" />
                  <h2 className="text-sm font-semibold text-white">Credencial de Operador</h2>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/25 font-semibold">
                  {user?.role}
                </span>
              </div>

              <div className="flex items-center gap-4 p-4 rounded-xl eh-recessed">
                <img
                  src={getMinecraftAvatarUrl(skinNick, 48)}
                  alt={skinNick}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = STEVE_AVATAR_SVG;
                  }}
                  className="w-12 h-12 rounded-xl border border-white/10 object-cover shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold font-mono text-white truncate">@{user?.username}</div>
                  <div className="text-xs text-slate-400 truncate">{user?.displayName || 'Sin alias visible'}</div>
                  <div className="text-[11px] font-mono text-cyan-400 truncate">Skin: {skinNick}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => onOpenProfileModal('profile')}
                  leftIcon={<User className="w-4 h-4 text-cyan-400" />}
                >
                  Editar Perfil & Skin
                </Button>

                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => onOpenProfileModal('security')}
                  leftIcon={<Key className="w-4 h-4 text-emerald-400" />}
                >
                  Cambiar Contraseña
                </Button>

                <Button
                  variant="danger"
                  size="md"
                  onClick={logout}
                  leftIcon={<LogOut className="w-4 h-4" />}
                >
                  Cerrar Sesión
                </Button>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
