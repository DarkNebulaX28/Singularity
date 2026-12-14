import React from 'react';
import { Download, Package, Box, Layers, Database, ShieldAlert } from 'lucide-react';
import { isClientOnlyMod } from '../utils/client-mod-filter.js';
import { Button } from './ui/index.js';

export interface CatalogItemData {
  id: string;
  slug: string;
  title: string;
  description: string;
  projectType: 'mod' | 'plugin' | 'modpack' | 'datapack';
  categories: string[];
  downloads: number;
  iconUrl?: string;
  author: string;
  providerId: string;
}

interface ContentCardProps {
  item: CatalogItemData;
  onInstall: (item: CatalogItemData) => void;
  isInstalled?: boolean;
}

export const ContentCard: React.FC<ContentCardProps> = ({
  item,
  onInstall,
  isInstalled = false
}) => {
  const formatDownloads = (num: number): string => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(0)}k`;
    return String(num);
  };

  const isClientMod = isClientOnlyMod(item.slug) || isClientOnlyMod(item.title);
  const lowerCategories = (item.categories ?? []).map((c) => c.toLowerCase());

  const hasPluginSupport =
    item.projectType === 'plugin' ||
    lowerCategories.some((c) => ['spigot', 'paper', 'purpur', 'bukkit', 'folia'].includes(c));
  const hasModSupport =
    lowerCategories.some((c) => ['fabric', 'forge', 'neoforge', 'quilt'].includes(c)) ||
    (item.projectType === 'mod' && !hasPluginSupport && !lowerCategories.includes('datapack'));
  const hasDatapackSupport =
    item.projectType === 'datapack' || lowerCategories.includes('datapack');

  const isDualPluginAndMod = hasPluginSupport && hasModSupport;
  const isDualModAndDatapack = hasModSupport && hasDatapackSupport && !hasPluginSupport;
  const isPlugin = item.projectType === 'plugin' || (hasPluginSupport && !hasModSupport && !hasDatapackSupport);
  const isDatapack =
    item.projectType === 'datapack' || (hasDatapackSupport && !hasModSupport && !hasPluginSupport);

  const effectiveType = isDatapack ? 'datapack' : isPlugin ? 'plugin' : item.projectType;

  const typeConfig = isDualPluginAndMod
    ? {
        label: item.projectType === 'plugin' ? 'PLUGIN + MOD' : 'MOD + PLUGIN',
        icon: Package,
        color: 'text-emerald-300 bg-emerald-500/12 border-emerald-400/25'
      }
    : isDualModAndDatapack
    ? {
        label: item.projectType === 'datapack' ? 'DATAPACK + MOD' : 'MOD + DATAPACK',
        icon: Database,
        color: 'text-amber-300 bg-amber-500/12 border-amber-400/25'
      }
    : {
        mod: { label: 'MOD', icon: Box, color: 'text-sky-300 bg-sky-500/10 border-sky-400/25' },
        plugin: { label: 'PLUGIN', icon: Package, color: 'text-cyan-300 bg-cyan-500/10 border-cyan-400/25' },
        modpack: { label: 'MODPACK', icon: Layers, color: 'text-purple-300 bg-purple-500/10 border-purple-400/25' },
        datapack: { label: 'DATAPACK', icon: Database, color: 'text-amber-300 bg-amber-500/10 border-amber-400/25' }
      }[effectiveType] ?? {
        label: effectiveType.toUpperCase(),
        icon: Box,
        color: 'text-slate-300 bg-white/[0.05] border-white/[0.1]'
      };

  const TypeIcon = typeConfig.icon;

  return (
    <div className="eh-surface rounded-2xl p-4 hover:border-white/[0.16] hover:bg-white/[0.03] transition-[border-color,background-color] duration-150 flex flex-col justify-between group">
      <div>
        <div className="flex items-start gap-3 mb-2.5">
          {item.iconUrl ? (
            <img
              src={item.iconUrl}
              alt={item.title}
              className="w-10 h-10 rounded-xl object-cover bg-black/40 border border-white/[0.08] shrink-0"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <div className="w-10 h-10 rounded-xl bg-black/40 border border-white/[0.08] flex items-center justify-center text-cyan-400 shrink-0">
              <TypeIcon className="w-5 h-5" />
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-xs font-semibold text-white group-hover:text-emerald-300 transition-colors truncate">
                {item.title}
              </h4>
              <div className="flex items-center gap-1 shrink-0">
                {isClientMod && (
                  <span className="text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded-md border border-amber-400/30 text-amber-300 bg-amber-500/10 flex items-center gap-0.5">
                    <ShieldAlert className="w-2.5 h-2.5 text-amber-400" />
                    <span>CLIENTE</span>
                  </span>
                )}
                <span className={`text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded-md border ${typeConfig.color}`}>
                  {typeConfig.label}
                </span>
              </div>
            </div>
            <span className="text-[11px] text-slate-400 block mt-0.5 font-mono truncate">
              por <span className="text-slate-300">{item.author}</span>
            </span>
          </div>
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-2 mb-3">
          {item.description}
        </p>

        <div className="flex flex-wrap gap-1 mb-3">
          {item.categories.slice(0, 3).map((cat) => (
            <span
              key={cat}
              className="text-[10px] px-1.5 py-0.5 rounded-md eh-recessed text-slate-400 font-mono"
            >
              #{cat}
            </span>
          ))}
        </div>
      </div>

      <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-slate-400">
          <Download className="w-3 h-3 text-slate-500" />
          <span>{formatDownloads(item.downloads)}</span>
          <span className="text-[10px] px-1.5 py-0.2 rounded bg-white/[0.04] border border-white/[0.06] text-slate-500 uppercase">
            {item.providerId}
          </span>
        </div>

        <Button
          variant={isInstalled ? 'ghost' : item.projectType === 'modpack' ? 'primary' : 'secondary'}
          size="xs"
          disabled={isInstalled}
          onClick={() => onInstall(item)}
          leftIcon={
            item.projectType === 'modpack' ? (
              <Layers className="w-3.5 h-3.5" />
            ) : (
              <Download className="w-3.5 h-3.5 text-emerald-400" />
            )
          }
        >
          {item.projectType === 'modpack'
            ? 'Desplegar'
            : isInstalled
            ? 'Instalado'
            : 'Instalar'}
        </Button>
      </div>
    </div>
  );
};
