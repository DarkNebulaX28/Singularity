import React, { useState, useEffect, useMemo } from 'react';
import {
  Check,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Cpu,
  HardDrive,
  AlertTriangle,
  Info,
  Search,
  Layers,
  Dices
} from 'lucide-react';
import { api } from '../services/api-client.js';
import { useDialog } from '../context/DialogContext.js';
import type { ServerInstanceData } from '../components/ServerCard.js';
import { Button, ModalShell, SegmentedControl } from '../components/ui/index.js';

interface CreateServerWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (server: ServerInstanceData) => void;
}

interface JavaRuntimeInfo {
  id: string;
  majorVersion: number;
  versionString: string;
  path: string;
  vendor: string;
  isPortable: boolean;
}

export interface MinecraftVersionItem {
  id: string;
  name: string;
  type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha';
  releaseTime: string;
  recommendedJava: number;
  isLatestRelease: boolean;
  isLatestSnapshot: boolean;
}

interface VersionsApiResponse {
  latest: {
    release: string;
    snapshot: string;
  };
  versions: MinecraftVersionItem[];
}

export type WizardLoader = 'paper' | 'purpur' | 'spigot' | 'fabric' | 'forge' | 'neoforge' | 'quilt' | 'vanilla';

interface LoaderDefinition {
  id: WizardLoader;
  title: string;
  category: 'plugins' | 'mods' | 'vanilla';
  categoryLabel: string;
  badge: string;
  badgeColor: string;
  desc: string;
  minMcVersion?: string;
  recommendedJava: string;
}

const LOADERS: LoaderDefinition[] = [
  {
    id: 'paper',
    title: 'PaperMC',
    category: 'plugins',
    categoryLabel: 'Plugins Bukkit / Spigot',
    badge: 'Estándar Oro',
    badgeColor: 'bg-emerald-500/12 text-emerald-300 border-emerald-400/25',
    desc: 'El software de servidor más usado. Rendimiento extremo, optimizaciones anti-lag y 100% compatible con plugins Bukkit y Spigot.',
    recommendedJava: 'Java 25 (26.x), Java 21 (1.20.5+) o Java 17'
  },
  {
    id: 'purpur',
    title: 'Purpur',
    category: 'plugins',
    categoryLabel: 'Plugins Bukkit / Spigot',
    badge: 'Ultra Configurable',
    badgeColor: 'bg-purple-500/12 text-purple-300 border-purple-400/25',
    desc: 'Fork de Paper diseñado para control total de mecánicas del juego (montar mobs, portales custom y físicas modificables).',
    recommendedJava: 'Java 21 o Java 17'
  },
  {
    id: 'spigot',
    title: 'Spigot / Bukkit',
    category: 'plugins',
    categoryLabel: 'Plugins Clásicos',
    badge: 'Tradicional',
    badgeColor: 'bg-amber-500/12 text-amber-300 border-amber-400/25',
    desc: 'El motor clásico sucesor de Bukkit. Compatible con la librería histórica de plugins para configuraciones vanilla exactas.',
    recommendedJava: 'Java 8 a 21'
  },
  {
    id: 'fabric',
    title: 'Fabric',
    category: 'mods',
    categoryLabel: 'Mods & Datapacks',
    badge: 'Ligero & Rápido',
    badgeColor: 'bg-cyan-500/12 text-cyan-300 border-cyan-400/25',
    desc: 'Carga mods a velocidad récord con bajo consumo de memoria. Ideal para mods de optimización (Lithium, FerriteCore) y técnicos.',
    recommendedJava: 'Java 25 (26.x), Java 21 (1.21+) o Java 17'
  },
  {
    id: 'neoforge',
    title: 'NeoForge',
    category: 'mods',
    categoryLabel: 'Mods Modernos 1.20.2+',
    badge: 'Modpacks Modernos',
    badgeColor: 'bg-rose-500/12 text-rose-300 border-rose-400/25',
    desc: 'La evolución moderna creada por el equipo principal de Forge. Nuevo estándar oficial para modpacks pesados en Minecraft 1.20.2+.',
    minMcVersion: '1.20.2',
    recommendedJava: 'Java 21 LTS'
  },
  {
    id: 'forge',
    title: 'Forge Clásico',
    category: 'mods',
    categoryLabel: 'Modpacks Clásicos',
    badge: 'Modpacks Masivos',
    badgeColor: 'bg-orange-500/12 text-orange-300 border-orange-400/25',
    desc: 'El loader legendario con el catálogo más grande de modpacks en CurseForge (1.7.10, 1.12.2, 1.16.5 y 1.20.1).',
    recommendedJava: 'Java 8 (1.12.2) o Java 17'
  },
  {
    id: 'quilt',
    title: 'Quilt',
    category: 'mods',
    categoryLabel: 'Ecosistema Modular',
    badge: 'Modular',
    badgeColor: 'bg-indigo-500/12 text-indigo-300 border-indigo-400/25',
    desc: 'Bifurcación modular de Fabric con librerías extendidas. Ejecuta la gran mayoría de mods de Fabric de manera transparente.',
    recommendedJava: 'Java 21 o Java 17'
  },
  {
    id: 'vanilla',
    title: 'Vanilla Oficial',
    category: 'vanilla',
    categoryLabel: 'Mojang Oficial',
    badge: 'Oficial',
    badgeColor: 'bg-white/[0.06] text-slate-300 border-white/[0.12]',
    desc: 'El archivo server.jar oficial directo de Mojang Studios. La experiencia pura de Minecraft sin añadidos ni modificaciones.',
    recommendedJava: 'Java 25 (26.x) o Java 21 LTS'
  }
];

const POPULAR_VERSIONS = [
  { id: '26.3', label: '26.3 (Última Oficial)' },
  { id: '26.1', label: '26.1' },
  { id: '1.21.4', label: '1.21.4' },
  { id: '1.20.1', label: '1.20.1' },
  { id: '1.16.5', label: '1.16.5' },
  { id: '1.12.2', label: '1.12.2' },
  { id: '1.8.8', label: '1.8.8' },
  { id: '1.7.10', label: '1.7.10' }
];

const QUICK_BLUEPRINTS: Array<{
  label: string;
  loader: WizardLoader;
  ver: string;
  ram: number;
  name: string;
}> = [
  { label: 'Paper SMP', loader: 'paper', ver: '1.21.4', ram: 6144, name: 'Survival Paper SMP' },
  { label: 'Fabric Tech', loader: 'fabric', ver: '1.21.4', ram: 6144, name: 'Fabric Tech Server' },
  { label: 'NeoForge Mods', loader: 'neoforge', ver: '1.21.1', ram: 8192, name: 'NeoForge Modpack' },
  { label: 'Vanilla 26.3', loader: 'vanilla', ver: '26.3', ram: 4096, name: 'Vanilla Oficial 26.3' }
];

export const CreateServerWizard: React.FC<CreateServerWizardProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const { toast } = useDialog();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [isCreating, setIsCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<'all' | 'plugins' | 'mods' | 'vanilla'>('all');

  const [name, setName] = useState('Nuevo Servidor');
  const [loader, setLoader] = useState<WizardLoader>('paper');
  const [gameVersion, setGameVersion] = useState('26.3');
  const [memoryMb, setMemoryMb] = useState(4096);
  const [port, setPort] = useState(25565);
  const [javaPath, setJavaPath] = useState<string>('');
  const [motd, setMotd] = useState('§aUn servidor administrado con §bSingularity');

  const [versionsList, setVersionsList] = useState<MinecraftVersionItem[]>([]);
  const [isLoadingVersions, setIsLoadingVersions] = useState(false);
  const [includeSnapshots, setIncludeSnapshots] = useState(false);
  const [versionSearch, setVersionSearch] = useState('');

  const [installedJavas, setInstalledJavas] = useState<JavaRuntimeInfo[]>([]);

  useEffect(() => {
    if (isOpen) {
      api
        .get<JavaRuntimeInfo[]>('/java/detect')
        .then((runtimes) => {
          setInstalledJavas(runtimes);
          if (runtimes.length > 0 && runtimes[0]) {
            setJavaPath(runtimes[0].path);
          }
        })
        .catch(() => {});
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setIsLoadingVersions(true);
      const url = `/servers/versions?includeSnapshots=${includeSnapshots}`;
      api
        .get<VersionsApiResponse>(url)
        .then((res) => {
          if (res.versions && res.versions.length > 0) {
            setVersionsList(res.versions);
            if (res.latest?.release) {
              setGameVersion((curr) => curr || res.latest.release);
            }
          }
        })
        .catch(() => {
          setVersionsList(
            POPULAR_VERSIONS.map((pv) => ({
              id: pv.id,
              name: pv.label,
              type: 'release',
              releaseTime: new Date().toISOString(),
              recommendedJava: pv.id.startsWith('26')
                ? 25
                : pv.id.startsWith('1.21')
                ? 21
                : pv.id.startsWith('1.20')
                ? 17
                : 8,
              isLatestRelease: pv.id === '26.3',
              isLatestSnapshot: false
            }))
          );
        })
        .finally(() => {
          setIsLoadingVersions(false);
        });
    }
  }, [isOpen, includeSnapshots]);

  const recommendedJava = useMemo((): number => {
    const clean = gameVersion.trim();
    const firstPart = parseInt(clean.split('.')[0] ?? '0', 10);
    if (firstPart >= 26) return 25;
    if (firstPart >= 22) return 21;

    const parts = clean.split('.').map((p) => parseInt(p, 10));
    const minor = parts[1] ?? 0;
    const patch = parts[2] ?? 0;

    if (minor > 20 || (minor === 20 && patch >= 5)) return 21;
    if (minor >= 18) return 17;
    if (minor === 17) return 16;
    return 8;
  }, [gameVersion]);

  useEffect(() => {
    if (installedJavas.length > 0) {
      const match = installedJavas.find((j) => j.majorVersion === recommendedJava);
      if (match) {
        setJavaPath(match.path);
      } else if (!javaPath || !installedJavas.some((j) => j.path === javaPath)) {
        setJavaPath(installedJavas[0]?.path || '');
      }
    }
  }, [recommendedJava, installedJavas, javaPath]);

  const hasMatchingJava = useMemo(() => {
    if (installedJavas.length === 0) return true;
    return installedJavas.some((j) => j.majorVersion === recommendedJava);
  }, [installedJavas, recommendedJava]);

  const filteredLoaders = useMemo(() => {
    if (selectedCategory === 'all') return LOADERS;
    return LOADERS.filter((l) => l.category === selectedCategory);
  }, [selectedCategory]);

  const filteredVersions = useMemo(() => {
    if (!versionSearch.trim()) return versionsList;
    const q = versionSearch.toLowerCase().trim();
    return versionsList.filter((v) => v.id.toLowerCase().includes(q) || v.name.toLowerCase().includes(q));
  }, [versionsList, versionSearch]);

  const handleDeploy = async () => {
    setErrorMsg(null);
    setIsCreating(true);

    try {
      const created = await api.post<ServerInstanceData>('/servers', {
        name: name.trim() || 'Servidor Minecraft',
        loader,
        gameVersion,
        memoryMb,
        port,
        javaPath: javaPath || undefined,
        motd
      });

      toast(`Instancia "${created.name}" desplegada exitosamente`, 'success');
      onSuccess(created);
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al crear servidor';
      setErrorMsg(msg);
      toast(msg, 'error');
    } finally {
      setIsCreating(false);
    }
  };

  const stepSubtitle =
    step === 1
      ? 'Selecciona el motor (loader) y nombre de la instancia'
      : step === 2
      ? 'Elige la versión de Minecraft (hasta 26.3) y runtime Java'
      : 'Asigna memoria RAM, puerto de red y mensaje de bienvenida';

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Desplegar Nueva Instancia"
      subtitle={stepSubtitle}
      icon={<Sparkles className="w-4 h-4 text-emerald-400" />}
      badge={`Paso ${step} / 3`}
      badgeTone="emerald"
      maxWidth="2xl"
      footer={
        <div className="w-full flex items-center justify-between gap-3">
          {step > 1 ? (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<ChevronLeft className="w-4 h-4" />}
              onClick={() => setStep((s) => (s - 1) as 1 | 2)}
            >
              Atrás
            </Button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <Button
              variant="primary"
              size="sm"
              rightIcon={<ChevronRight className="w-4 h-4" />}
              onClick={() => setStep((s) => (s + 1) as 2 | 3)}
            >
              Continuar
            </Button>
          ) : (
            <Button
              variant="primary"
              size="md"
              loading={isCreating}
              leftIcon={<Check className="w-4 h-4" />}
              onClick={handleDeploy}
            >
              {isCreating ? 'Desplegando Servidor...' : 'Crear Instancia Ahora'}
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        {/* 3-Segment Step Indicator */}
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-1 rounded-full transition-colors duration-200 ${
                step >= idx ? 'bg-emerald-400' : 'bg-white/[0.08]'
              }`}
            />
          ))}
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-center gap-2 animate-login-alert">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* STEP 1 */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="eh-recessed rounded-2xl p-3.5 space-y-2.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block">
                Plantillas rápidas (1 clic)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {QUICK_BLUEPRINTS.map((bp) => (
                  <button
                    key={bp.label}
                    type="button"
                    onClick={() => {
                      setName(bp.name);
                      setLoader(bp.loader);
                      setGameVersion(bp.ver);
                      setMemoryMb(bp.ram);
                      toast(`Plantilla "${bp.label}" aplicada (${bp.ver} · ${bp.ram / 1024}GB RAM)`, 'info');
                    }}
                    className="px-3 py-2 rounded-xl eh-surface hover:border-emerald-400/35 text-left transition-[border-color,background-color] duration-150 cursor-pointer"
                  >
                    <span className="block text-xs font-medium text-white">{bp.label}</span>
                    <span className="block text-[10px] font-mono text-slate-400 tabular-nums mt-0.5">
                      MC {bp.ver} &middot; {bp.ram / 1024}GB
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Nombre de la Instancia
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Survival SMP, Modded Galaxy, RPG Skyblock"
                  className="flex-1 h-10 px-3.5 text-xs eh-recessed rounded-xl text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-400/60 transition-[border-color] duration-150"
                />
                <Button
                  variant="secondary"
                  size="md"
                  leftIcon={<Dices className="w-3.5 h-3.5 text-cyan-400" />}
                  onClick={() => {
                    const ideas = [
                      'Survival SMP',
                      'Cosmic Realm',
                      'Aether World',
                      'Anarchy Lab',
                      'Pixelmon Arena',
                      'Create City',
                      'Singularity Realm'
                    ];
                    setName(ideas[Math.floor(Math.random() * ideas.length)] || 'Servidor');
                  }}
                >
                  Sugerir
                </Button>
              </div>
            </div>

            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
                <label className="block text-xs font-medium text-slate-300">
                  Software / Loader
                </label>

                <SegmentedControl
                  size="sm"
                  value={selectedCategory}
                  onChange={setSelectedCategory}
                  options={[
                    { value: 'all', label: 'Todos', badge: 8 },
                    { value: 'plugins', label: 'Plugins' },
                    { value: 'mods', label: 'Mods' },
                    { value: 'vanilla', label: 'Oficial' }
                  ]}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
                {filteredLoaders.map((item) => {
                  const isSelected = loader === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setLoader(item.id)}
                      className={`p-3.5 rounded-2xl border text-left transition-[border-color,background-color] duration-150 flex flex-col justify-between cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-500/10 border-emerald-400/50 text-white'
                          : 'eh-recessed text-slate-400 hover:border-white/[0.16] hover:bg-white/[0.03]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className={`text-xs font-semibold ${isSelected ? 'text-white' : 'text-slate-200'}`}>
                            {item.title}
                          </span>
                          <span className={`text-[10px] font-mono px-2 py-0.5 rounded-md border ${item.badgeColor}`}>
                            {item.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed mb-2.5">
                          {item.desc}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-[10px] font-mono text-slate-500">
                        <span>{item.categoryLabel}</span>
                        {isSelected && (
                          <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                            <Check className="w-3 h-3" /> Activo
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-medium text-slate-300 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-400" />
                  Versión de Minecraft
                </label>

                <label className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeSnapshots}
                    onChange={(e) => setIncludeSnapshots(e.target.checked)}
                    className="sr-only peer"
                  />
                  <span className="w-4 h-4 rounded-[5px] bg-black/40 border border-white/15 peer-checked:bg-emerald-400 peer-checked:border-emerald-400 flex items-center justify-center transition-colors">
                    <Check
                      className={`w-3 h-3 text-[#040a08] stroke-[3] transition-opacity ${
                        includeSnapshots ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  </span>
                  <span>Incluir Snapshots</span>
                </label>
              </div>

              <div className="flex flex-wrap gap-1.5 mb-3">
                {POPULAR_VERSIONS.map((pv) => {
                  const isSelected = gameVersion === pv.id;
                  return (
                    <button
                      key={pv.id}
                      type="button"
                      onClick={() => setGameVersion(pv.id)}
                      className={`px-2.5 py-1 rounded-xl text-xs font-mono transition-[background-color,border-color,color] duration-150 border cursor-pointer tabular-nums ${
                        isSelected
                          ? 'bg-emerald-400 text-[#040a08] font-semibold border-emerald-300'
                          : 'eh-recessed text-slate-300 hover:border-white/[0.18] hover:text-white'
                      }`}
                    >
                      {pv.id}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={versionSearch}
                    onChange={(e) => setVersionSearch(e.target.value)}
                    placeholder="Filtrar entre todas las versiones (ej. 26.3, 1.21, 1.20)..."
                    className="w-full h-9 pl-9 pr-3 text-xs eh-recessed rounded-xl text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-400/60 font-mono"
                  />
                </div>

                <select
                  value={gameVersion}
                  onChange={(e) => setGameVersion(e.target.value)}
                  disabled={isLoadingVersions}
                  className="w-full h-10 px-3 text-xs eh-recessed rounded-xl text-slate-100 focus:outline-none focus:border-emerald-400/60 font-mono"
                >
                  {isLoadingVersions ? (
                    <option value={gameVersion}>Cargando catálogo de versiones desde Mojang...</option>
                  ) : filteredVersions.length === 0 ? (
                    <option value={gameVersion}>Sin coincidencias para &ldquo;{versionSearch}&rdquo;</option>
                  ) : (
                    filteredVersions.map((v) => (
                      <option key={v.id} value={v.id} className="bg-[#0b101a]">
                        {v.name} &middot; Java {v.recommendedJava} LTS {v.type === 'snapshot' ? '[SNAPSHOT]' : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2 font-mono tabular-nums">
                <span>Disponibles: {versionsList.length || '100+'}</span>
                <span className="text-cyan-300 font-medium">Seleccionada: {gameVersion}</span>
              </div>

              {loader === 'neoforge' && gameVersion.startsWith('1.1') && (
                <p className="text-[11px] text-amber-400 mt-1.5">
                  Nota: NeoForge requiere Minecraft 1.20.2 o superior. Para {gameVersion} usa Forge Clásico.
                </p>
              )}
            </div>

            <div className="eh-recessed rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-200 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-cyan-400" />
                  Compatibilidad de Java Runtime
                </span>
                <span className="font-mono text-[11px] text-emerald-300 font-medium px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-400/25">
                  Requiere Java {recommendedJava} LTS
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Para Minecraft <strong className="text-slate-200">{gameVersion}</strong> con{' '}
                <strong className="text-slate-200">{loader.toUpperCase()}</strong>, la máquina virtual recomendada es{' '}
                <strong className="text-slate-200">Java {recommendedJava} LTS</strong>.
              </p>

              {!hasMatchingJava && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/25 text-amber-200 text-xs flex items-center gap-2 mt-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    No se detectó <strong>Java {recommendedJava}</strong> en este nodo. Puedes instalarlo en 1 clic desde <strong>Java Runtimes</strong>.
                  </span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Runtime Java a Usar
              </label>
              {installedJavas.length === 0 ? (
                <div className="p-3 rounded-xl eh-recessed text-xs text-slate-400 flex items-center gap-2">
                  <Info className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>
                    Se usará el comando <code className="text-emerald-300 font-mono font-semibold">java</code> del PATH del sistema.
                  </span>
                </div>
              ) : (
                <select
                  value={javaPath}
                  onChange={(e) => setJavaPath(e.target.value)}
                  className="w-full h-10 px-3 text-xs eh-recessed rounded-xl text-slate-100 focus:outline-none focus:border-emerald-400/60 font-mono"
                >
                  {installedJavas.map((j) => (
                    <option key={j.id} value={j.path} className="bg-[#0b101a]">
                      Java {j.majorVersion} ({j.vendor}) {j.majorVersion === recommendedJava ? '[Recomendado]' : ''} - {j.path}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                  <HardDrive className="w-4 h-4 text-emerald-400" />
                  Memoria RAM Asignada (Xmx)
                </label>
                <span className="text-xs font-mono font-semibold text-emerald-300 tabular-nums">
                  {(memoryMb / 1024).toFixed(1)} GB ({memoryMb} MB)
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2 mb-3">
                {[
                  { label: '2 GB', mb: 2048, hint: 'Pruebas' },
                  { label: '4 GB', mb: 4096, hint: 'Estándar' },
                  { label: '6 GB', mb: 6144, hint: 'Mods leves' },
                  { label: '8 GB', mb: 8192, hint: 'Modpacks' },
                  { label: '16 GB', mb: 16384, hint: 'Masivo' }
                ].map((preset) => {
                  const isSelected = memoryMb === preset.mb;
                  return (
                    <button
                      key={preset.mb}
                      type="button"
                      onClick={() => setMemoryMb(preset.mb)}
                      className={`py-2 px-1 rounded-xl text-center transition-[background-color,border-color,color] duration-150 border cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                          : 'eh-recessed text-slate-400 hover:text-slate-200 hover:border-white/[0.16]'
                      }`}
                    >
                      <span className="block text-xs font-mono font-semibold tabular-nums">{preset.label}</span>
                      <span className="block text-[10px] text-slate-500 mt-0.5">{preset.hint}</span>
                    </button>
                  );
                })}
              </div>

              <input
                type="range"
                min={1024}
                max={32768}
                step={512}
                value={memoryMb}
                onChange={(e) => setMemoryMb(parseInt(e.target.value, 10))}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Puerto del Servidor
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  required
                  value={port}
                  onChange={(e) => setPort(parseInt(e.target.value, 10) || 25565)}
                  className="w-36 h-10 px-3 text-xs eh-recessed rounded-xl text-slate-100 font-mono tabular-nums focus:outline-none focus:border-emerald-400/60"
                />
                <span className="text-xs text-slate-400">
                  Puerto estándar: <code className="text-cyan-300 font-mono font-semibold">25565</code>
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                <label className="text-xs font-medium text-slate-300">
                  Mensaje del Día (MOTD)
                </label>

                <div className="flex items-center gap-1 text-[10px] font-mono">
                  <button
                    type="button"
                    onClick={() => setMotd((m) => m + '§a')}
                    className="px-2 py-0.5 rounded-md bg-emerald-500/12 text-emerald-300 border border-emerald-400/25 hover:bg-emerald-500/20 cursor-pointer"
                  >
                    §a Verde
                  </button>
                  <button
                    type="button"
                    onClick={() => setMotd((m) => m + '§b')}
                    className="px-2 py-0.5 rounded-md bg-cyan-500/12 text-cyan-300 border border-cyan-400/25 hover:bg-cyan-500/20 cursor-pointer"
                  >
                    §b Celeste
                  </button>
                  <button
                    type="button"
                    onClick={() => setMotd((m) => m + '§6')}
                    className="px-2 py-0.5 rounded-md bg-amber-500/12 text-amber-300 border border-amber-400/25 hover:bg-amber-500/20 cursor-pointer"
                  >
                    §6 Oro
                  </button>
                  <button
                    type="button"
                    onClick={() => setMotd((m) => m + '§c')}
                    className="px-2 py-0.5 rounded-md bg-rose-500/12 text-rose-300 border border-rose-400/25 hover:bg-rose-500/20 cursor-pointer"
                  >
                    §c Rojo
                  </button>
                  <button
                    type="button"
                    onClick={() => setMotd((m) => m + '§l')}
                    className="px-2 py-0.5 rounded-md bg-white/[0.08] text-white font-semibold border border-white/[0.14] hover:bg-white/[0.14] cursor-pointer"
                  >
                    §l Negrita
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={motd}
                onChange={(e) => setMotd(e.target.value)}
                placeholder="§aBienvenido a §bMi Servidor"
                className="w-full h-10 px-3 text-xs eh-recessed rounded-xl text-slate-100 focus:outline-none focus:border-emerald-400/60 font-mono mb-2.5"
              />

              <div className="p-3.5 rounded-xl bg-black/75 border border-white/[0.08] font-mono text-xs flex items-center justify-between">
                <div className="space-y-0.5 overflow-hidden pr-2">
                  <span className="text-slate-100 font-semibold block truncate">{name}</span>
                  <span className="text-emerald-400 block font-normal break-all">
                    {motd.replace(/§[0-9a-fk-or]/gi, '')}
                  </span>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <span className="text-[10px] text-slate-500 block">0 / 20</span>
                  <span className="text-[10px] text-cyan-400 block">18 ms</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
};
