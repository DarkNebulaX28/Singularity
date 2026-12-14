import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Package,
  Key,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldAlert,
  Sparkles,
  Server,
  Box,
  Layers,
  Database,
  Compass,
  X
} from 'lucide-react';
import { api } from '../services/api-client.js';
import { ContentCard, type CatalogItemData } from '../components/ContentCard.js';
import { ContentInstallModal } from '../components/ContentInstallModal.js';
import type { ServerInstanceData } from '../components/ServerCard.js';
import { isClientOnlyMod } from '../utils/client-mod-filter.js';
import { useDialog } from '../context/DialogContext.js';
import { Button, PageHeader, SegmentedControl } from '../components/ui/index.js';

interface CatalogExplorerProps {
  defaultServerId?: string;
  defaultProjectType?: 'all' | 'mod' | 'plugin' | 'modpack' | 'datapack';
}

interface ProviderInfo {
  id: string;
  name: string;
  isEnabled: boolean;
}

const POPULAR_MODS = [
  { label: 'Sodium', query: 'sodium', type: 'mod' as const },
  { label: 'Iris Shaders', query: 'iris', type: 'mod' as const },
  { label: 'Lithium', query: 'lithium', type: 'mod' as const },
  { label: 'EssentialsX', query: 'essentialsx', type: 'plugin' as const },
  { label: 'LuckPerms', query: 'luckperms', type: 'plugin' as const },
  { label: 'Simple Voice Chat', query: 'voice chat', type: 'mod' as const },
  { label: 'Cobblemon', query: 'cobblemon', type: 'modpack' as const },
  { label: 'Create', query: 'create', type: 'mod' as const }
];

const PROJECT_TYPE_OPTIONS = [
  { id: 'all' as const, label: 'Todo', icon: Compass },
  { id: 'mod' as const, label: 'Mods', icon: Box },
  { id: 'plugin' as const, label: 'Plugins', icon: Layers },
  { id: 'modpack' as const, label: 'Modpacks', icon: Package },
  { id: 'datapack' as const, label: 'Datapacks', icon: Database }
];

export const CatalogExplorer: React.FC<CatalogExplorerProps> = ({
  defaultServerId,
  defaultProjectType = 'all'
}) => {
  const { alert } = useDialog();

  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState<'modrinth' | 'curseforge' | 'papermc'>('modrinth');
  const [projectType, setProjectType] = useState<'all' | 'mod' | 'plugin' | 'modpack' | 'datapack'>(
    defaultProjectType
  );
  const [hideClientMods, setHideClientMods] = useState(true);

  const [servers, setServers] = useState<ServerInstanceData[]>([]);
  const [targetServerId, setTargetServerId] = useState<string>(defaultServerId || '');
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [hasCurseforgeKey, setHasCurseforgeKey] = useState(false);

  const [showKeyModal, setShowKeyModal] = useState(false);
  const [cfApiKeyInput, setCfApiKeyInput] = useState('');
  const [savingKey, setSavingKey] = useState(false);

  const [results, setResults] = useState<CatalogItemData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedInstallItem, setSelectedInstallItem] = useState<CatalogItemData | null>(null);
  const [installSuccessBanner, setInstallSuccessBanner] = useState<string | null>(null);

  useEffect(() => {
    const loadMetadata = async () => {
      try {
        const [srvRes, provRes, cfRes] = await Promise.all([
          api.get<ServerInstanceData[]>('/servers').catch(() => [] as ServerInstanceData[]),
          api.get<ProviderInfo[]>('/catalog/providers').catch(() => [] as ProviderInfo[]),
          api.get<{ isConfigured: boolean }>('/catalog/curseforge-key').catch(() => ({ isConfigured: false }))
        ]);

        const list = Array.isArray(srvRes) ? srvRes : [];
        setServers(list);
        if (!targetServerId && list.length > 0) {
          setTargetServerId(list[0].id);
        }
        setProviders(Array.isArray(provRes) ? provRes : []);
        setHasCurseforgeKey(Boolean(cfRes.isConfigured));
      } catch {
        // Metadata load errors handled non-fatally
      }
    };
    loadMetadata();
  }, [targetServerId]);

  const targetServer = servers.find((s) => s.id === targetServerId);

  // Auto-filter projectType based on target server software if user hasn't picked one manually
  useEffect(() => {
    if (!targetServer || defaultProjectType !== 'all') return;
    const sw = targetServer.loader.toLowerCase();
    if (['paper', 'spigot', 'purpur', 'folia', 'velocity', 'waterfall'].includes(sw)) {
      if (projectType === 'all') setProjectType('plugin');
    } else if (['fabric', 'forge', 'neoforge', 'quilt'].includes(sw)) {
      if (projectType === 'all') setProjectType('mod');
    }
  }, [targetServer, defaultProjectType]);

  const performSearch = useCallback(
    async (overrideQuery?: string, overrideType?: string, overrideProvider?: string) => {
      const q = overrideQuery !== undefined ? overrideQuery : query;
      const pType = overrideType !== undefined ? overrideType : projectType;
      const prov = overrideProvider !== undefined ? overrideProvider : provider;

      if (prov === 'curseforge' && !hasCurseforgeKey) {
        setShowKeyModal(true);
        setResults([]);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          query: q.trim(),
          provider: prov,
          limit: '24'
        });

        if (pType !== 'all') {
          params.set('projectType', pType);
        }

        if (targetServer) {
          const sw = targetServer.loader.toLowerCase();
          const isPluginServer = ['paper', 'spigot', 'purpur', 'folia', 'velocity', 'waterfall'].includes(sw);
          const isModServer = ['fabric', 'forge', 'neoforge', 'quilt'].includes(sw);
          const compatible =
            pType === 'all' ||
            (pType === 'plugin' && isPluginServer) ||
            ((pType === 'mod' || pType === 'modpack') && isModServer) ||
            pType === 'datapack';

          if (compatible) {
            if (targetServer.gameVersion) {
              params.set('gameVersion', targetServer.gameVersion);
            }
            if (pType !== 'datapack' && (isPluginServer || isModServer)) {
              params.set('loader', sw);
            }
          }
        }

        const data = await api.get<{ items?: CatalogItemData[]; totalHits?: number } | CatalogItemData[]>(
          `/catalog/search?${params.toString()}`
        );

        const list = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
        setResults(list);
      } catch (err: any) {
        setError(err?.message || 'Error al buscar en el catálogo remoto.');
        setResults([]);
      } finally {
        setLoading(false);
      }
    },
    [query, projectType, provider, hasCurseforgeKey, targetServer]
  );

  useEffect(() => {
    performSearch();
  }, [provider, projectType, targetServerId]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performSearch();
  };

  const handleSaveCurseforgeKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfApiKeyInput.trim()) return;
    setSavingKey(true);
    try {
      await api.post('/catalog/curseforge-key', { apiKey: cfApiKeyInput.trim() });
      setHasCurseforgeKey(true);
      setShowKeyModal(false);
      setCfApiKeyInput('');
      performSearch(query, projectType, 'curseforge');
    } catch (err: any) {
      await alert({
        title: 'Error de Configuración',
        message: err?.message || 'No se pudo guardar la API Key de CurseForge',
        variant: 'error'
      });
    } finally {
      setSavingKey(false);
    }
  };

  const filteredResults = hideClientMods
    ? results.filter((item) => !isClientOnlyMod(item.slug || item.title))
    : results;

  const hiddenCount = results.length - filteredResults.length;
  const curseforgeEnabled = providers.find((p) => p.id === 'curseforge')?.isEnabled ?? hasCurseforgeKey;

  const providerOptions: Array<{ value: 'modrinth' | 'curseforge' | 'papermc'; label: string }> = [
    { value: 'modrinth', label: 'Modrinth v2' },
    { value: 'curseforge', label: curseforgeEnabled ? 'CurseForge' : 'CurseForge (Key)' },
    { value: 'papermc', label: 'PaperMC' }
  ];

  return (
    <div className="space-y-6 animate-eh-view">
      {/* Page Header */}
      <PageHeader
        title="Catálogo Unificado de Contenido"
        subtitle="Explora e instala mods, plugins, modpacks y datapacks directamente desde Modrinth, CurseForge y PaperMC."
        badge="v2 API"
        icon={<Package className="w-5 h-5" />}
        actions={
          <div className="flex items-center gap-2.5 flex-wrap">
            <SegmentedControl
              options={providerOptions}
              value={provider}
              onChange={(val) => setProvider(val)}
              size="sm"
            />
            {provider === 'curseforge' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowKeyModal(true)}
                leftIcon={<Key className="w-3.5 h-3.5 text-amber-400" />}
              >
                API Key
              </Button>
            )}
          </div>
        }
      />

      {/* Install Success Notification */}
      {installSuccessBanner && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{installSuccessBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setInstallSuccessBanner(null)}
            className="text-emerald-400/70 hover:text-emerald-300 p-1 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* CurseForge API Key Setup Banner / Panel */}
      {(showKeyModal || (provider === 'curseforge' && !hasCurseforgeKey)) && (
        <div className="eh-surface rounded-2xl p-5 border border-amber-500/25 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
                <Key className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Configurar API Key de CurseForge
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  CurseForge requiere una clave de desarrollador gratuita de{' '}
                  <span className="font-mono text-amber-300">console.curseforge.com</span> para consultar su catálogo.
                </p>
              </div>
            </div>
            {hasCurseforgeKey && (
              <button
                type="button"
                onClick={() => setShowKeyModal(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/[0.04]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <form onSubmit={handleSaveCurseforgeKey} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="password"
              value={cfApiKeyInput}
              onChange={(e) => setCfApiKeyInput(e.target.value)}
              placeholder="$2a$10$..."
              className="flex-1 px-3.5 py-2 eh-recessed rounded-xl text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400/60"
            />
            <Button
              type="submit"
              variant="warning"
              size="md"
              loading={savingKey}
              disabled={!cfApiKeyInput.trim()}
            >
              Guardar API Key
            </Button>
          </form>
        </div>
      )}

      {/* Search & Filter Command Bar */}
      <div className="eh-surface rounded-2xl p-4 space-y-3.5">
        <form onSubmit={handleSearchSubmit} className="flex flex-col lg:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar mods, plugins, modpacks (ej. sodium, luckperms, create)..."
              className="w-full pl-10 pr-4 py-2.5 eh-recessed rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500/50 transition-colors"
            />
          </div>

          {/* Target Server Selector */}
          <div className="flex items-center gap-2">
            <div className="relative flex items-center eh-recessed rounded-xl px-3 py-2 min-w-[210px]">
              <Server className="w-3.5 h-3.5 text-cyan-400 mr-2 shrink-0" />
              <select
                value={targetServerId}
                onChange={(e) => setTargetServerId(e.target.value)}
                className="bg-transparent text-xs text-slate-200 focus:outline-none w-full cursor-pointer"
                aria-label="Servidor destino"
              >
                <option value="" className="bg-[#080d16]">
                  Todos los servidores
                </option>
                {servers.map((srv) => (
                  <option key={srv.id} value={srv.id} className="bg-[#080d16]">
                    {srv.name} ({srv.loader} {srv.gameVersion})
                  </option>
                ))}
              </select>
            </div>

            <Button type="submit" variant="primary" size="md" loading={loading}>
              Buscar
            </Button>
          </div>
        </form>

        {/* Type Pills + Client-Mod Toggle + Quick Chips */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/[0.06]">
          <div className="flex flex-wrap items-center gap-1.5">
            {PROJECT_TYPE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = projectType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setProjectType(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    active
                      ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hideClientMods}
              onChange={(e) => setHideClientMods(e.target.checked)}
              className="w-3.5 h-3.5 rounded bg-[#06090f] border-white/20 accent-cyan-500"
            />
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400/80" />
            <span>Ocultar mods solo-cliente</span>
            {hiddenCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] font-mono tabular-nums text-slate-300">
                {hiddenCount} ocultos
              </span>
            )}
          </label>
        </div>

        {/* Quick Popular Searches */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 text-slate-500 mr-1">
            <Sparkles className="w-3 h-3 text-cyan-400" />
            Populares:
          </span>
          {POPULAR_MODS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => {
                setQuery(chip.query);
                setProjectType(chip.type);
                performSearch(chip.query, chip.type);
              }}
              className="px-2.5 py-1 rounded-md eh-recessed text-slate-300 hover:text-cyan-300 hover:border-cyan-500/30 transition-colors"
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="eh-surface rounded-2xl py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
          <p className="text-xs font-mono">Consultando catálogo remoto...</p>
        </div>
      ) : filteredResults.length > 0 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span className="font-mono tabular-nums">
              {filteredResults.length} resultados encontrados
              {targetServer ? ` para ${targetServer.loader} ${targetServer.gameVersion}` : ''}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredResults.map((item) => (
              <ContentCard
                key={`${item.providerId}-${item.id}`}
                item={item}
                onInstall={(it) => setSelectedInstallItem(it)}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="eh-surface rounded-2xl py-16 text-center space-y-2">
          <Package className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-sm font-medium text-slate-300">No se encontraron resultados</p>
          <p className="text-xs text-slate-500">
            Prueba con otro término de búsqueda o cambia el filtro de tipo de proyecto.
          </p>
        </div>
      )}

      {/* Install Modal */}
      {selectedInstallItem && (
        <ContentInstallModal
          item={selectedInstallItem}
          defaultServerId={targetServerId || undefined}
          onClose={() => setSelectedInstallItem(null)}
          onSuccess={() => {
            const title = selectedInstallItem.title;
            setSelectedInstallItem(null);
            setInstallSuccessBanner(
              `${title} instalado correctamente. Reinicia el servidor si es necesario para aplicar cambios.`
            );
          }}
        />
      )}
    </div>
  );
};
