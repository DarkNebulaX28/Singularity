import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  AlertTriangle,
  ShieldCheck,
  Check,
  KeyRound,
  Cloud,
  Monitor,
  Settings2,
  RefreshCw,
  WifiOff
} from 'lucide-react';
import { ConnectionSwitcherModal } from '../components/ConnectionSwitcherModal.js';
import { SingularityLogo } from '../components/SingularityLogo.js';
import type { ServerConnectionProfile } from '../types/desktop.js';

export interface LoginPageProps {
  onLogin: (username: string, password: string) => Promise<void>;
  isLoading?: boolean;
  initialError?: string | null;
}

const SAVED_OPERATOR_KEY = 'singularity_last_operator';
const MAX_LATENCY_POINTS = 14;

function formatUptime(seconds?: number | null): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '--';
  }
  const totalMinutes = Math.floor(seconds / 60);
  if (totalMinutes < 1) return '< 1m';
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function buildSparklineGeometry(values: number[]): { linePoints: string; areaPoints: string } {
  const width = 120;
  const height = 28;
  const padY = 4;
  const data = values.length === 1 ? [values[0]!, values[0]!] : values;
  if (data.length === 0) {
    return { linePoints: '', areaPoints: '' };
  }

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = Math.max(4, max - min);

  const coords = data.map((val, idx) => {
    const x = data.length === 1 ? width : (idx / (data.length - 1)) * width;
    const normalized = (val - min) / range;
    const y = height - padY - normalized * (height - padY * 2);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  const linePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const areaPoints = `0,${height} ${linePoints} ${width},${height}`;
  return { linePoints, areaPoints };
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLogin,
  isLoading = false,
  initialError = null
}) => {
  const [username, setUsername] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(SAVED_OPERATOR_KEY) || '';
    }
    return '';
  });
  const [password, setPassword] = useState('');
  const [rememberOperator, setRememberOperator] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockActive, setCapsLockActive] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [shakeMonolith, setShakeMonolith] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [autoFilled, setAutoFilled] = useState(false);

  // Connection management & modal state
  const [isConnectionModalOpen, setIsConnectionModalOpen] = useState(false);
  const [profiles, setProfiles] = useState<ServerConnectionProfile[]>([]);
  const [activeProfile, setActiveProfile] = useState<ServerConnectionProfile | null>(null);
  const [isSwitchingProfile, setIsSwitchingProfile] = useState(false);

  // Real-time backend health & telemetry
  const [serverStatus, setServerStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const [latency, setLatency] = useState<number | null>(null);
  const [latencyHistory, setLatencyHistory] = useState<number[]>([]);
  const [coreVersion, setCoreVersion] = useState<string>('0.2.0-alpha');
  const [coreUptime, setCoreUptime] = useState<number | null>(null);
  const [rippleKey, setRippleKey] = useState<number>(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const emblemRef = useRef<HTMLDivElement | null>(null);

  const handleEmblemPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const el = emblemRef.current;
    if (!el || typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    const rotY = Math.max(-7, Math.min(7, nx * 7));
    const rotX = Math.max(-7, Math.min(7, -ny * 7));
    el.style.transform = `perspective(800px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
  };

  const handleEmblemPointerLeave = () => {
    const el = emblemRef.current;
    if (el) {
      el.style.transform = 'perspective(800px) rotateX(0deg) rotateY(0deg)';
    }
  };

  const handleEmblemPing = () => {
    setRippleKey((k) => k + 1);
    checkHealth();
  };

  const isElectronApp =
    typeof window !== 'undefined' && Boolean(window.singularityDesktop?.isElectron);

  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === '127.0.0.1' ||
      window.location.hostname === 'localhost' ||
      activeProfile?.type === 'local');

  // GPU-only cursor spotlight with lerp damping; stops rAF when settled (0% idle CPU)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let targetX = window.innerWidth * 0.38;
    let targetY = window.innerHeight * 0.42;
    let currentX = targetX;
    let currentY = targetY;
    let rafId: number | null = null;

    el.style.setProperty('--mx', `${currentX}px`);
    el.style.setProperty('--my', `${currentY}px`);

    const step = () => {
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      currentX += dx * 0.08;
      currentY += dy * 0.08;
      el.style.setProperty('--mx', `${currentX.toFixed(1)}px`);
      el.style.setProperty('--my', `${currentY.toFixed(1)}px`);

      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
        rafId = null;
        return;
      }
      rafId = window.requestAnimationFrame(step);
    };

    const handlePointerMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const loadDesktopConnections = useCallback(async () => {
    if (typeof window === 'undefined' || !window.singularityDesktop) return;
    try {
      const [list, current] = await Promise.all([
        window.singularityDesktop.getConnections(),
        window.singularityDesktop.getActiveConnection()
      ]);
      setProfiles(list);
      setActiveProfile(current);
    } catch {
      // Ignore if IPC unavailable
    }
  }, []);

  useEffect(() => {
    loadDesktopConnections();
  }, [loadDesktopConnections]);

  const checkHealth = useCallback(async () => {
    setServerStatus((prev) => (prev === 'online' ? 'online' : 'checking'));
    const start = performance.now();
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const measured = Math.max(1, Math.round(performance.now() - start));
        try {
          const data = (await res.json()) as { version?: string; uptime?: number };
          if (data?.version) setCoreVersion(data.version);
          if (typeof data?.uptime === 'number') setCoreUptime(data.uptime);
        } catch {
          // Keep previous version/uptime if JSON parsing fails
        }
        setLatency(measured);
        setLatencyHistory((prev) => [...prev.slice(-(MAX_LATENCY_POINTS - 1)), measured]);
        setServerStatus('online');
      } else {
        setServerStatus('offline');
      }
    } catch {
      setServerStatus('offline');
    }
  }, []);

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 10000);
    return () => clearInterval(interval);
  }, [checkHealth]);

  const triggerShake = () => {
    setShakeMonolith(false);
    window.requestAnimationFrame(() => setShakeMonolith(true));
  };

  const handleKeyEvent = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockActive(e.getModifierState('CapsLock'));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = username.trim();
    if (!cleanUser || !password.trim()) {
      setError('Ingresa tu usuario y contraseña para continuar.');
      triggerShake();
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      if (typeof window !== 'undefined') {
        if (rememberOperator) {
          localStorage.setItem(SAVED_OPERATOR_KEY, cleanUser);
        } else {
          localStorage.removeItem(SAVED_OPERATOR_KEY);
        }
      }
      await onLogin(cleanUser, password);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al autenticar credenciales');
      triggerShake();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickSwitch = async (profile: ServerConnectionProfile) => {
    if (!window.singularityDesktop?.switchConnection || profile.id === activeProfile?.id || isSwitchingProfile) {
      return;
    }
    setIsSwitchingProfile(true);
    setError(null);
    try {
      const res = await window.singularityDesktop.switchConnection(profile.id);
      if (res.success) {
        setActiveProfile(res.profile);
      } else {
        setError(res.error || 'No se pudo conectar al nodo seleccionado.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al cambiar de nodo.');
    } finally {
      setIsSwitchingProfile(false);
    }
  };

  const fillDefaultCredentials = () => {
    setUsername('admin');
    setPassword('singularity');
    setAutoFilled(true);
    setError(null);
    setTimeout(() => setAutoFilled(false), 2200);
  };

  const remoteProfile = profiles.find((p) => p.type === 'remote');
  const localProfile = profiles.find((p) => p.type === 'local');
  const showSegmentedSwitcher = isElectronApp && Boolean(remoteProfile && localProfile);
  const isLocalActive = activeProfile?.type === 'local' || (!activeProfile && isLocalHost);

  const activeNodeName =
    activeProfile?.name ||
    (isLocalHost ? 'Servidor Local (PC)' : `Nodo Cloud (${typeof window !== 'undefined' ? window.location.hostname : 'remote'})`);

  const activeNodeUrl =
    activeProfile?.url || (typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:3000');

  const { linePoints, areaPoints } = buildSparklineGeometry(latencyHistory);

  const statusTone =
    serverStatus === 'online'
      ? {
          dot: 'bg-emerald-400',
          ring: 'border-emerald-400/25',
          glow: 'rgba(16, 185, 129, 0.16)',
          label: 'Core en línea'
        }
      : serverStatus === 'checking'
      ? {
          dot: 'bg-amber-400 animate-pulse',
          ring: 'border-amber-400/25',
          glow: 'rgba(245, 158, 11, 0.14)',
          label: 'Verificando…'
        }
      : {
          dot: 'bg-rose-400',
          ring: 'border-rose-400/25',
          glow: 'rgba(244, 63, 94, 0.14)',
          label: 'Sin conexión'
        };

  return (
    <div
      ref={stageRef}
      className="h-screen w-full overflow-y-auto overflow-x-hidden bg-[#04060a] text-slate-200 flex flex-col justify-between relative font-sans"
    >
      {/* Ambient Space Canvas: Overhead Wash + Radially Masked Micro-Dots + GPU Cursor Spotlight */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 72% 46% at 50% -6%, rgba(16, 185, 129, 0.12), rgba(6, 182, 212, 0.05) 45%, transparent 78%)'
        }}
      />
      <div className="fixed inset-0 bg-horizon-dots pointer-events-none" />
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(560px circle at var(--mx, 38%) var(--my, 42%), rgba(16, 185, 129, 0.07), rgba(6, 182, 212, 0.03) 45%, transparent 72%)'
        }}
      />

      {/* Minimal Top Bar */}
      <header className="relative z-10 w-full max-w-[1180px] mx-auto px-6 sm:px-10 pt-6 pb-2 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-xs font-mono tracking-wider">
          <SingularityLogo variant="symbol" size="xs" />
          <span className="font-semibold text-white">SINGULARITY</span>
          <span className="text-slate-600">&middot;</span>
          <span className="text-slate-400">NEBULAX STUDIO</span>
        </div>

        <div className="flex items-center gap-2.5">
          {isElectronApp && (
            <span className="px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-400/20 text-[10px] font-mono font-semibold text-cyan-300 tracking-wider">
              DESKTOP APP
            </span>
          )}
          <button
            type="button"
            onClick={checkHealth}
            className="lg:hidden flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[11px] font-mono text-slate-300 tabular-nums"
            title="Verificar conexión con el Core"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusTone.dot}`} />
            <span>{serverStatus === 'online' && latency !== null ? `${latency} ms` : statusTone.label}</span>
          </button>
        </div>
      </header>

      {/* Main Event Horizon Layout */}
      <main className="relative z-10 flex-1 w-full max-w-[1180px] mx-auto px-6 sm:px-10 py-6 sm:py-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 xl:gap-16 items-center">
          {/* LEFT STAGE (58% / 7 Cols): Orbital Hero & Glass Telemetry Dock */}
          <section className="hidden lg:flex lg:col-span-7 flex-col justify-between gap-10 animate-login-enter">
            {/* Interactive 3-Layer Orbital Centerpiece */}
            <button
              type="button"
              onClick={handleEmblemPing}
              onPointerMove={handleEmblemPointerMove}
              onPointerLeave={handleEmblemPointerLeave}
              aria-label="Actualizar estado del Core"
              title="Clic para sondear el Core"
              className="horizon-emblem-stage group relative w-[280px] h-[280px] flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50 cursor-pointer"
            >
              {/* Status-Reactive Core Aura */}
              <div
                className="absolute inset-6 rounded-full blur-3xl transition-colors duration-300 pointer-events-none"
                style={{ backgroundColor: statusTone.glow }}
              />

              {/* Quantum Ping Ripple on Click */}
              {rippleKey > 0 && (
                <span
                  key={rippleKey}
                  aria-hidden="true"
                  className="absolute inset-3 rounded-full border border-emerald-400/60 pointer-events-none animate-horizon-ripple"
                />
              )}

              {/* 3 Concentric Orbital SVG Layers */}
              <svg
                viewBox="0 0 280 280"
                className="absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="horizon-arc-outer" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#34d399" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="horizon-arc-mid" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* Layer 3 (Inner Containment Halo r=92) */}
                <circle
                  cx="140"
                  cy="140"
                  r="92"
                  fill="none"
                  stroke="rgba(255,255,255,0.07)"
                  strokeWidth="1"
                />

                {/* Layer 2 (Middle Counter-Rotating Energy Arc r=112) */}
                <g className="animate-horizon-orbit-reverse" style={{ transformOrigin: '140px 140px' }}>
                  <circle
                    cx="140"
                    cy="140"
                    r="112"
                    fill="none"
                    stroke="rgba(255,255,255,0.05)"
                    strokeWidth="1"
                  />
                  <circle
                    cx="140"
                    cy="140"
                    r="112"
                    fill="none"
                    stroke="url(#horizon-arc-mid)"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeDasharray="85 619"
                  />
                  <circle cx="252" cy="140" r="2.2" fill="#22d3ee" />
                </g>

                {/* Layer 1 (Outer Calibrated Degree Ring r=132) */}
                <g className="animate-horizon-orbit" style={{ transformOrigin: '140px 140px' }}>
                  <circle
                    cx="140"
                    cy="140"
                    r="132"
                    fill="none"
                    stroke="rgba(255,255,255,0.045)"
                    strokeWidth="1"
                    strokeDasharray="3 7"
                  />
                  <g stroke="rgba(148,163,184,0.35)" strokeWidth="1.2" strokeLinecap="round">
                    <line x1="140" y1="4" x2="140" y2="11" />
                    <line x1="276" y1="140" x2="269" y2="140" />
                    <line x1="140" y1="276" x2="140" y2="269" />
                    <line x1="4" y1="140" x2="11" y2="140" />
                  </g>
                  <circle
                    cx="140"
                    cy="140"
                    r="132"
                    fill="none"
                    stroke="url(#horizon-arc-outer)"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeDasharray="120 710"
                  />
                  <circle cx="272" cy="140" r="2.5" fill="#34d399" />
                </g>
              </svg>

              {/* Native 164px Crisp Hero Vector with Subtle 3D Tilt */}
              <div
                ref={emblemRef}
                className="relative flex items-center justify-center transition-transform duration-200 ease-out will-change-transform"
              >
                <SingularityLogo variant="symbol" size="hero" animated />
              </div>

              {/* Subtle Hover Telemetry Hint */}
              <span className="pointer-events-none absolute -bottom-3 px-2.5 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-[10px] font-mono text-slate-400 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-[opacity,transform] duration-150 ease-out">
                Clic para sondear el Core
              </span>
            </button>

            {/* Editorial Display Headline + Glass Telemetry Dock */}
            <div className="space-y-6">
              <h1 className="text-4xl xl:text-[2.75rem] font-semibold tracking-[-0.03em] leading-[1.06] bg-gradient-to-b from-white via-white to-slate-400 bg-clip-text text-transparent">
                Orquestación Minecraft
                <br />
                de precisión.
              </h1>

              {/* Real-Time Glass Telemetry Dock */}
              <button
                type="button"
                onClick={checkHealth}
                title="Haz clic para actualizar latencia"
                className="w-full max-w-md text-left rounded-2xl bg-white/[0.03] hover:bg-white/[0.045] border border-white/[0.07] backdrop-blur-xl p-4 transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.99] cursor-pointer"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <span className={`w-2 h-2 rounded-full ${statusTone.dot}`} />
                    <span className="text-xs font-medium text-slate-200">{statusTone.label}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-[11px] font-mono text-slate-300 tabular-nums">
                    v{coreVersion}
                  </span>
                </div>

                <div className="mt-3 pt-3 border-t border-white/[0.06] flex items-center justify-between gap-4">
                  <div className="w-[120px] h-[28px] shrink-0">
                    {linePoints ? (
                      <svg viewBox="0 0 120 28" className="w-full h-full overflow-visible" aria-hidden="true">
                        <defs>
                          <linearGradient id="login-spark-fill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
                            <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        <polygon points={areaPoints} fill="url(#login-spark-fill)" />
                        <polyline
                          fill="none"
                          stroke="#34d399"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={linePoints}
                        />
                      </svg>
                    ) : (
                      <div className="w-full h-full flex items-center">
                        <div className="w-full h-px bg-white/[0.08]" />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-400">
                    <span className="text-emerald-300 font-semibold">
                      {serverStatus === 'online' && latency !== null ? `${latency} ms` : '-- ms'}
                    </span>
                    <span className="text-slate-600">&middot;</span>
                    <span>Up {serverStatus === 'online' ? formatUptime(coreUptime) : '--'}</span>
                  </div>
                </div>
              </button>
            </div>
          </section>

          {/* RIGHT MONOLITH (42% / 5 Cols): Floating Liquid-Glass Access Terminal */}
          <section
            className="lg:col-span-5 w-full max-w-[432px] mx-auto animate-login-enter"
            style={{ animationDelay: '60ms' }}
          >
            {/* Compact Mobile Header (< lg) */}
            <div className="lg:hidden flex items-center gap-3.5 mb-5">
              <SingularityLogo variant="badge" size="md" animated />
              <div>
                <h1 className="text-lg font-semibold tracking-[-0.02em] text-white">
                  Orquestación Minecraft
                </h1>
                <p className="text-xs text-slate-400 font-mono tabular-nums">
                  v{coreVersion} &middot; {statusTone.label}
                </p>
              </div>
            </div>

            <div
              onAnimationEnd={() => setShakeMonolith(false)}
              className={`login-glass-monolith rounded-[28px] p-6 sm:p-8 ${
                shakeMonolith ? 'animate-login-shake' : ''
              }`}
            >
              {/* Integrated Node Switcher */}
              <div className="mb-6">
                {showSegmentedSwitcher && remoteProfile && localProfile ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 grid grid-cols-2 p-1 rounded-2xl bg-black/40 border border-white/[0.06]">
                        <div
                          aria-hidden="true"
                          className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-xl bg-white/[0.09] border border-white/[0.12] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
                          style={{
                            transform: isLocalActive ? 'translateX(100%)' : 'translateX(0%)'
                          }}
                        />
                        <button
                          type="button"
                          disabled={isSwitchingProfile}
                          onClick={() => handleQuickSwitch(remoteProfile)}
                          className={`relative z-10 h-9 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                            !isLocalActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <Cloud className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Cloud VPS</span>
                        </button>
                        <button
                          type="button"
                          disabled={isSwitchingProfile}
                          onClick={() => handleQuickSwitch(localProfile)}
                          className={`relative z-10 h-9 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                            isLocalActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <Monitor className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Local PC</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsConnectionModalOpen(true)}
                        aria-label="Gestionar nodos de conexión"
                        title="Gestionar nodos y servidores remotos"
                        className="h-11 w-11 rounded-2xl bg-black/40 hover:bg-white/[0.07] border border-white/[0.06] text-slate-400 hover:text-white flex items-center justify-center transition-[background-color,color,transform] duration-150 ease-out active:scale-95 shrink-0 cursor-pointer"
                      >
                        <Settings2 className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={checkHealth}
                      className="w-full px-1 flex items-center justify-between text-[11px] font-mono text-slate-400 hover:text-slate-300 transition-colors cursor-pointer"
                    >
                      <span className="truncate flex items-center gap-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusTone.dot}`} />
                        <span className="truncate">{activeNodeUrl.replace(/^https?:\/\//, '')}</span>
                      </span>
                      <span className="tabular-nums text-slate-300 shrink-0 ml-2">
                        {serverStatus === 'online' && latency !== null ? `${latency} ms` : statusTone.label}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-black/35 border border-white/[0.07]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center border shrink-0 ${
                          isLocalActive
                            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
                            : 'bg-cyan-500/10 border-cyan-500/25 text-cyan-400'
                        }`}
                      >
                        {isLocalActive ? <Monitor className="w-4 h-4" /> : <Cloud className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">{activeNodeName}</div>
                        <div className="text-[11px] font-mono text-slate-400 truncate tabular-nums">
                          {activeNodeUrl.replace(/^https?:\/\//, '')}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsConnectionModalOpen(true)}
                      className="px-2.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] font-medium text-slate-200 transition-[background-color,transform] duration-150 ease-out active:scale-95 shrink-0 cursor-pointer"
                    >
                      Cambiar
                    </button>
                  </div>
                )}
              </div>

              {/* Form Heading */}
              <div className="mb-6">
                <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-white">
                  Iniciar sesión
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Credenciales de operador
                </p>
              </div>

              {/* Offline Recovery Strip */}
              {serverStatus === 'offline' && (
                <div className="mb-4 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs flex items-center justify-between gap-3 animate-login-alert">
                  <div className="flex items-center gap-2 min-w-0">
                    <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="truncate">El nodo no responde ahora mismo.</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={checkHealth}
                      className="px-2.5 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 font-medium flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Reintentar</span>
                    </button>
                    {isElectronApp && !isLocalActive && localProfile && (
                      <button
                        type="button"
                        onClick={() => handleQuickSwitch(localProfile)}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white font-medium transition-colors cursor-pointer"
                      >
                        Local PC
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Error Alert */}
              <div aria-live="polite">
                {error && (
                  <div className="mb-4 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-start gap-2.5 animate-login-alert">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
                    <span className="leading-relaxed">{error}</span>
                  </div>
                )}
              </div>

              {/* Login Form */}
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="singularity-login-username"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Usuario
                  </label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500 group-focus-within:text-emerald-400 transition-colors duration-150">
                      <User className="w-4 h-4" />
                    </div>
                    <input
                      id="singularity-login-username"
                      name="username"
                      type="text"
                      required
                      autoFocus={!username}
                      autoComplete="username"
                      spellCheck={false}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="admin"
                      className="w-full h-12 pl-10 pr-3.5 bg-black/35 login-input-recessed border border-white/[0.08] rounded-2xl text-slate-100 text-sm font-mono placeholder-slate-600 focus:outline-none focus:border-emerald-400/60 focus:ring-4 focus:ring-emerald-500/10 transition-[border-color,box-shadow,background-color] duration-150 ease-out"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="singularity-login-password"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Contraseña
                    </label>
                    {capsLockActive && (
                      <span className="text-[11px] font-mono text-amber-400 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        <span>Bloq Mayús</span>
                      </span>
                    )}
                  </div>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500 group-focus-within:text-emerald-400 transition-colors duration-150">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="singularity-login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoFocus={Boolean(username)}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyUp={handleKeyEvent}
                      onKeyDown={handleKeyEvent}
                      placeholder="••••••••••••"
                      className="w-full h-12 pl-10 pr-11 bg-black/35 login-input-recessed border border-white/[0.08] rounded-2xl text-slate-100 text-sm font-mono placeholder-slate-600 focus:outline-none focus:border-emerald-400/60 focus:ring-4 focus:ring-emerald-500/10 transition-[border-color,box-shadow,background-color] duration-150 ease-out"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute inset-y-0 right-1 my-1 px-2.5 flex items-center rounded-xl text-slate-500 hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50 transition-colors duration-150 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Custom Remember Checkbox + Local Initial Key Helper */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-2.5 text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberOperator}
                      onChange={(e) => setRememberOperator(e.target.checked)}
                      className="sr-only peer"
                    />
                    <span className="w-4 h-4 rounded-[5px] bg-black/40 border border-white/15 peer-checked:bg-emerald-400 peer-checked:border-emerald-400 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-400/40 flex items-center justify-center transition-[background-color,border-color] duration-150">
                      <Check
                        className={`w-3 h-3 text-[#040a08] stroke-[3] transition-opacity duration-150 ${
                          rememberOperator ? 'opacity-100' : 'opacity-0'
                        }`}
                      />
                    </span>
                    <span>Recordar usuario</span>
                  </label>

                  {isLocalHost && (
                    <button
                      type="button"
                      onClick={fillDefaultCredentials}
                      className="text-[11px] font-mono text-slate-400 hover:text-emerald-300 transition-colors flex items-center gap-1.5 cursor-pointer"
                      title="Autocompletar credenciales iniciales de instalación local"
                    >
                      {autoFilled ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400 font-medium">Lista</span>
                        </>
                      ) : (
                        <>
                          <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Usar clave inicial</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {/* Specular Primary CTA */}
                <button
                  type="submit"
                  disabled={isSubmitting || isLoading}
                  className="w-full h-12 mt-2 px-4 rounded-2xl login-cta-beam bg-gradient-to-b from-emerald-300 to-emerald-400 hover:from-emerald-200 hover:to-emerald-300 text-[#040a08] font-semibold text-sm flex items-center justify-center gap-2.5 transition-[transform,background-color,box-shadow] duration-150 ease-out active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed group cursor-pointer"
                >
                  {isSubmitting || isLoading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-[#040a08] border-t-transparent rounded-full animate-spin" />
                      <span>Verificando acceso...</span>
                    </>
                  ) : (
                    <>
                      <span>Entrar al panel</span>
                      <kbd className="px-1.5 py-0.5 rounded-md bg-black/15 text-[11px] font-mono leading-none group-hover:translate-x-0.5 transition-transform duration-150 ease-out">
                        &crarr;
                      </kbd>
                    </>
                  )}
                </button>
              </form>

              {/* Discreet Security Verification Note */}
              <div className="mt-6 pt-4 border-t border-white/[0.06] flex items-center justify-center gap-2 text-[11px] text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400/80 shrink-0" />
                <span>Sesión cifrada con protección anti-fuerza bruta</span>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Single-Line Discreet Footer */}
      <footer className="relative z-10 w-full max-w-[1180px] mx-auto px-6 sm:px-10 py-4 text-center sm:text-left text-[11px] font-mono text-slate-500 tabular-nums">
        NebulaX Studio &middot; Singularity v{coreVersion}
      </footer>

      {/* Connection Switcher Modal */}
      <ConnectionSwitcherModal
        isOpen={isConnectionModalOpen}
        onClose={() => {
          setIsConnectionModalOpen(false);
          loadDesktopConnections();
        }}
        onSwitched={(p) => {
          setActiveProfile(p);
          loadDesktopConnections();
        }}
      />
    </div>
  );
};
