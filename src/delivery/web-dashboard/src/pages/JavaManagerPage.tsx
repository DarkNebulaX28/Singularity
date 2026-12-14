import React, { useState, useEffect, useCallback } from 'react';
import {
  Coffee,
  Download,
  CheckCircle2,
  Copy,
  RefreshCw,
  Cpu,
  Terminal,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Sparkles,
  Layers
} from 'lucide-react';
import { api } from '../services/api-client.js';
import { Button, PageHeader, SegmentedControl } from '../components/ui/index.js';

interface JavaRuntimeInfo {
  id: string;
  majorVersion: number;
  versionString: string;
  path: string;
  vendor: string;
  isPortable: boolean;
}

const TEMURIN_PRESETS = [
  {
    version: 25,
    label: 'Java 25 (Latest)',
    mcRange: 'Minecraft 26.x+ / Experimental',
    recommended: false,
    tag: 'Bleeding Edge'
  },
  {
    version: 21,
    label: 'Java 21 LTS',
    mcRange: 'Minecraft 1.20.5 – 1.21.x',
    recommended: true,
    tag: 'Recomendado'
  },
  {
    version: 17,
    label: 'Java 17 LTS',
    mcRange: 'Minecraft 1.18 – 1.20.4',
    recommended: true,
    tag: 'Estándar'
  },
  {
    version: 11,
    label: 'Java 11 LTS',
    mcRange: 'Minecraft 1.17 / Legacy Plugins',
    recommended: false,
    tag: 'Legacy'
  },
  {
    version: 8,
    label: 'Java 8 LTS',
    mcRange: 'Minecraft 1.8 – 1.16.5',
    recommended: false,
    tag: 'Clásico'
  }
];

const COMPATIBILITY_MATRIX = [
  { mc: '1.21.x / 1.20.5+', java: 'Java 21 LTS', notes: 'Obligatorio en Paper/Fabric modernos' },
  { mc: '1.18 – 1.20.4', java: 'Java 17 LTS', notes: 'Soporte óptimo para mods y plugins' },
  { mc: '1.17.x', java: 'Java 16 / 17 LTS', notes: 'Transición a Java moderno' },
  { mc: '1.8 – 1.16.5', java: 'Java 8 / 11 LTS', notes: 'Forge/Spigot clásicos requieren Java 8' }
];

const RAM_OPTIONS = [4, 6, 8, 12, 16];

export const JavaManagerPage: React.FC = () => {
  const [runtimes, setRuntimes] = useState<JavaRuntimeInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingVersion, setDownloadingVersion] = useState<number | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [copiedFlags, setCopiedFlags] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [flagProfile, setFlagProfile] = useState<'aikar' | 'zgc'>('aikar');
  const [ramGb, setRamGb] = useState<number>(8);

  const fetchRuntimes = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<JavaRuntimeInfo[]>('/java/detect');
      setRuntimes(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Error al escanear runtimes de Java en el host.'
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRuntimes();
  }, [fetchRuntimes]);

  const handleDownloadJava = async (version: number) => {
    setDownloadingVersion(version);
    setStatusMessage(null);
    try {
      await api.post('/java/download', { majorVersion: version });
      setStatusMessage({
        type: 'success',
        text: `Eclipse Temurin Java ${version} instalado y verificado correctamente.`
      });
      await fetchRuntimes();
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || `No se pudo descargar Java ${version}.`
      });
    } finally {
      setDownloadingVersion(null);
    }
  };

  const handleCopyPath = async (path: string) => {
    try {
      await navigator.clipboard.writeText(path);
      setCopiedPath(path);
      setTimeout(() => setCopiedPath(null), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const generateJvmFlags = (): string => {
    const mem = `${ramGb}G`;
    if (flagProfile === 'zgc') {
      return `-Xms${mem} -Xmx${mem} -XX:+UseZGC -XX:+ZGenerational -XX:+AlwaysPreTouch -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC`;
    }
    return `-Xms${mem} -Xmx${mem} -XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:+AlwaysPreTouch -XX:G1NewSizePercent=30 -XX:G1MaxNewSizePercent=40 -XX:G1HeapRegionSize=8M -XX:G1ReservePercent=20 -XX:G1HeapWastePercent=5 -XX:G1MixedGCCountTarget=4 -XX:InitiatingHeapOccupancyPercent=15 -XX:G1MixedGCLiveThresholdPercent=90 -XX:G1RSetUpdatingPauseTimePercent=5 -XX:SurvivorRatio=32 -XX:+PerfDisableSharedMem -XX:MaxTenuringThreshold=1`;
  };

  const jvmFlagsString = generateJvmFlags();

  const handleCopyFlags = async () => {
    try {
      await navigator.clipboard.writeText(jvmFlagsString);
      setCopiedFlags(true);
      setTimeout(() => setCopiedFlags(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="space-y-6 animate-eh-view">
      {/* Header */}
      <PageHeader
        title="Gestor de Runtimes Java & JVM"
        subtitle="Detecta instalaciones locales, descarga Eclipse Temurin oficiales y genera flags JVM optimizados."
        badge={`${runtimes.length} Detectados`}
        icon={<Coffee className="w-5 h-5" />}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={fetchRuntimes}
            loading={loading}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Re-escanear Host
          </Button>
        }
      />

      {/* Feedback Banner */}
      {statusMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/25 text-rose-300'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Section 1: Host Detected Runtimes */}
      <section className="eh-surface rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-white">Runtimes Detectados en el Sistema</h2>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-400">
            {runtimes.length} disponibles
          </span>
        </div>

        {loading ? (
          <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
            <span className="text-xs font-mono">Escaneando rutas de Java en el sistema...</span>
          </div>
        ) : runtimes.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {runtimes.map((rt) => (
              <div
                key={rt.path}
                className="eh-recessed rounded-xl p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-white font-mono tabular-nums">
                      Java {rt.majorVersion}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-cyan-500/10 border border-cyan-500/20 text-[10px] font-mono text-cyan-300">
                      {rt.versionString}
                    </span>
                    {rt.isPortable && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-mono text-emerald-300">
                        Portable
                      </span>
                    )}
                    <span className="text-[10px] font-mono text-slate-500">
                      {rt.vendor}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-400 truncate" title={rt.path}>
                    {rt.path}
                  </p>
                </div>

                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => handleCopyPath(rt.path)}
                  leftIcon={
                    copiedPath === rt.path ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )
                  }
                >
                  {copiedPath === rt.path ? 'Copiado' : 'Ruta'}
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-slate-400 font-mono">
            No se detectaron instalaciones de Java en el host. Descarga una versión de Eclipse Temurin abajo.
          </div>
        )}
      </section>

      {/* Section 2: Eclipse Temurin Downloads */}
      <section className="eh-surface rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
          <div className="flex items-center gap-2.5">
            <Download className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">Descargas Oficiales Eclipse Temurin (Adoptium)</h2>
          </div>
          <span className="text-[11px] font-mono text-slate-400">Instalación aislada por Singularity</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {TEMURIN_PRESETS.map((preset) => {
            const installed = runtimes.some((r) => r.majorVersion === preset.version);
            const isDownloading = downloadingVersion === preset.version;

            return (
              <div
                key={preset.version}
                className={`eh-recessed rounded-xl p-4 flex flex-col justify-between gap-3 ${
                  preset.recommended ? 'border-cyan-500/25' : ''
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white font-mono tabular-nums">
                      {preset.label}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                        preset.recommended
                          ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/25'
                          : 'bg-white/[0.05] text-slate-400'
                      }`}
                    >
                      {preset.tag}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">{preset.mcRange}</p>
                </div>

                <Button
                  variant={installed ? 'secondary' : preset.recommended ? 'primary' : 'secondary'}
                  size="sm"
                  loading={isDownloading}
                  disabled={downloadingVersion !== null}
                  onClick={() => handleDownloadJava(preset.version)}
                  leftIcon={
                    installed ? (
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )
                  }
                  className="w-full"
                >
                  {isDownloading
                    ? 'Descargando...'
                    : installed
                    ? 'Reinstalar'
                    : `Instalar Java ${preset.version}`}
                </Button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 3: JVM Flags Optimizer & Compatibility Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* JVM Flags Generator */}
        <section className="xl:col-span-2 eh-surface rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
            <div className="flex items-center gap-2.5">
              <Terminal className="w-4 h-4 text-cyan-400" />
              <div>
                <h2 className="text-sm font-semibold text-white">Generador de Flags JVM</h2>
                <p className="text-[11px] text-slate-400">
                  Configura el recolector de basura y la memoria asignada.
                </p>
              </div>
            </div>

            <SegmentedControl
              options={[
                { value: 'aikar', label: 'Aikar G1GC' },
                { value: 'zgc', label: 'Generational ZGC' }
              ]}
              value={flagProfile}
              onChange={(val) => setFlagProfile(val)}
              size="sm"
            />
          </div>

          {/* RAM Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              Memoria Heap Asignada (-Xms / -Xmx)
            </span>
            <div className="flex items-center gap-1.5">
              {RAM_OPTIONS.map((gb) => (
                <button
                  key={gb}
                  type="button"
                  onClick={() => setRamGb(gb)}
                  className={`px-3 py-1 rounded-lg text-xs font-mono tabular-nums transition-colors ${
                    ramGb === gb
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/35'
                      : 'eh-recessed text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {gb} GB
                </button>
              ))}
            </div>
          </div>

          {/* Generated Command Box */}
          <div className="eh-recessed rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
              <span>{flagProfile === 'aikar' ? 'AIKAR FLAGS (G1GC)' : 'GENERATIONAL ZGC (JAVA 21+)'}</span>
              <Button
                variant="ghost"
                size="xs"
                onClick={handleCopyFlags}
                leftIcon={
                  copiedFlags ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )
                }
              >
                {copiedFlags ? 'Copiado' : 'Copiar Flags'}
              </Button>
            </div>
            <pre className="text-[11px] font-mono text-cyan-200/90 whitespace-pre-wrap break-all leading-relaxed select-all">
              {jvmFlagsString}
            </pre>
          </div>
        </section>

        {/* Compatibility Matrix */}
        <section className="eh-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-white/[0.06] pb-3">
            <Layers className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">Matriz de Compatibilidad</h2>
          </div>

          <div className="space-y-2.5">
            {COMPATIBILITY_MATRIX.map((row) => (
              <div key={row.mc} className="eh-recessed rounded-xl p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white font-mono tabular-nums">
                    {row.mc}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-mono text-emerald-300">
                    {row.java}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">{row.notes}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
