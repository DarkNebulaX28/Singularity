import React from 'react';
import { AlertOctagon, Wrench, X } from 'lucide-react';
import { Button } from './ui/index.js';

export interface CrashDiagnosticData {
  code: string;
  reason: string;
  suggestedFix: string;
  detectedAt?: string;
}

interface CrashAlertBannerProps {
  diagnostic: CrashDiagnosticData;
  onDismiss: () => void;
  onAction?: (actionCode: string) => void;
}

export const CrashAlertBanner: React.FC<CrashAlertBannerProps> = ({
  diagnostic,
  onDismiss,
  onAction
}) => {
  return (
    <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 backdrop-blur-md text-slate-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 animate-login-alert shrink-0">
      <div className="flex items-start gap-3 min-w-0">
        <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-400/25 text-rose-300 shrink-0 mt-0.5">
          <AlertOctagon className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-xs font-semibold font-mono tracking-wide text-rose-300 uppercase">
              {diagnostic.code}
            </h4>
            <span className="text-[10px] px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-400/25 text-rose-200 font-mono">
              Diagnóstico Inteligente
            </span>
          </div>
          <p className="text-xs text-slate-200 mt-1 leading-relaxed">
            {diagnostic.reason}
          </p>
          <div className="flex items-center gap-1.5 text-emerald-300 text-[11px] mt-1 font-mono">
            <Wrench className="w-3 h-3 shrink-0" />
            <span>Solución: {diagnostic.suggestedFix}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 self-end md:self-center shrink-0">
        {onAction && (
          <Button variant="danger" size="sm" onClick={() => onAction(diagnostic.code)}>
            Auto-Reparar
          </Button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          title="Cerrar aviso"
          aria-label="Cerrar aviso"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
