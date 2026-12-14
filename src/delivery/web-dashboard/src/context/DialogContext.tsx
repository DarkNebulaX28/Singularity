import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { AlertTriangle, Trash2, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import { Button, ModalShell } from '../components/ui/index.js';

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'info';
}

export interface AlertOptions {
  title?: string;
  message: string;
  buttonLabel?: string;
  variant?: 'error' | 'warning' | 'success' | 'info';
}

export interface ToastItem {
  id: string;
  message: string;
  variant: 'success' | 'error' | 'warning' | 'info';
}

interface DialogContextValue {
  confirm: (options: ConfirmOptions | string) => Promise<boolean>;
  alert: (options: AlertOptions | string) => Promise<void>;
  toast: (message: string, variant?: ToastItem['variant']) => void;
}

const DialogContext = createContext<DialogContextValue | null>(null);

interface ActiveDialogState {
  mode: 'confirm' | 'alert';
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  variant: 'danger' | 'warning' | 'info' | 'error' | 'success';
  resolve: (result: boolean) => void;
}

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeDialog, setActiveDialog] = useState<ActiveDialogState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, variant: ToastItem['variant'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const confirm = useCallback((options: ConfirmOptions | string): Promise<boolean> => {
    const opts: ConfirmOptions = typeof options === 'string' ? { message: options } : options;
    const isDeleteMsg = /eliminar|borrar|desinstalar/i.test(opts.message);
    return new Promise<boolean>((resolve) => {
      setActiveDialog({
        mode: 'confirm',
        title: opts.title || (isDeleteMsg ? 'Confirmar Eliminación' : 'Confirmación Requerida'),
        message: opts.message,
        confirmLabel: opts.confirmLabel || (isDeleteMsg ? 'Eliminar Definitivamente' : 'Confirmar'),
        cancelLabel: opts.cancelLabel || 'Cancelar',
        variant: opts.variant || (isDeleteMsg ? 'danger' : 'warning'),
        resolve
      });
    });
  }, []);

  const alert = useCallback((options: AlertOptions | string): Promise<void> => {
    const opts: AlertOptions = typeof options === 'string' ? { message: options } : options;
    return new Promise<void>((resolve) => {
      setActiveDialog({
        mode: 'alert',
        title: opts.title || 'Aviso del Sistema',
        message: opts.message,
        confirmLabel: opts.buttonLabel || 'Entendido',
        cancelLabel: '',
        variant: opts.variant || 'error',
        resolve: () => resolve()
      });
    });
  }, []);

  const handleClose = useCallback(
    (result: boolean) => {
      if (!activeDialog) return;
      const resolver = activeDialog.resolve;
      setActiveDialog(null);
      resolver(result);
    },
    [activeDialog]
  );

  // Keyboard support: Escape to cancel, Enter to confirm
  useEffect(() => {
    if (!activeDialog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose(false);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleClose(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDialog, handleClose]);

  const getVariantConfig = (variant: ActiveDialogState['variant']) => {
    switch (variant) {
      case 'danger':
        return {
          icon: <Trash2 className="w-4 h-4 text-rose-400" />,
          badge: 'Destructiva',
          badgeTone: 'rose' as const,
          btnVariant: 'danger' as const
        };
      case 'error':
        return {
          icon: <ShieldAlert className="w-4 h-4 text-rose-400" />,
          badge: 'Error',
          badgeTone: 'rose' as const,
          btnVariant: 'danger' as const
        };
      case 'warning':
        return {
          icon: <AlertTriangle className="w-4 h-4 text-amber-400" />,
          badge: 'Atención',
          badgeTone: 'amber' as const,
          btnVariant: 'warning' as const
        };
      case 'success':
        return {
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />,
          badge: 'Completado',
          badgeTone: 'emerald' as const,
          btnVariant: 'primary' as const
        };
      default:
        return {
          icon: <Info className="w-4 h-4 text-cyan-400" />,
          badge: 'Sistema',
          badgeTone: 'cyan' as const,
          btnVariant: 'primary' as const
        };
    }
  };

  const cfg = activeDialog ? getVariantConfig(activeDialog.variant) : null;

  return (
    <DialogContext.Provider value={{ confirm, alert, toast }}>
      {children}

      {activeDialog && cfg && (
        <ModalShell
          isOpen
          onClose={() => handleClose(false)}
          title={activeDialog.title}
          icon={cfg.icon}
          badge={cfg.badge}
          badgeTone={cfg.badgeTone}
          maxWidth="md"
          footer={
            <>
              {activeDialog.mode === 'confirm' && (
                <Button variant="secondary" size="sm" onClick={() => handleClose(false)}>
                  {activeDialog.cancelLabel}
                </Button>
              )}
              <Button
                variant={cfg.btnVariant}
                size="sm"
                autoFocus
                onClick={() => handleClose(true)}
              >
                {activeDialog.confirmLabel}
              </Button>
            </>
          }
        >
          <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed whitespace-pre-line">
            {activeDialog.message}
          </p>
        </ModalShell>
      )}

      {/* Non-Blocking Event Horizon Toasts Stack */}
      {toasts.length > 0 && (
        <div className="fixed top-[72px] right-6 z-[110] flex flex-col gap-2 max-w-md w-[calc(100vw-2rem)] sm:w-auto pointer-events-none">
          {toasts.map((t) => {
            const borderTone =
              t.variant === 'error'
                ? 'border-rose-500/35'
                : t.variant === 'warning'
                ? 'border-amber-500/35'
                : t.variant === 'success'
                ? 'border-emerald-500/35'
                : 'border-white/[0.1]';

            return (
              <div
                key={t.id}
                className={`pointer-events-auto eh-glass px-3.5 py-3 rounded-2xl border ${borderTone} flex items-start justify-between gap-3 text-xs text-slate-100 animate-eh-toast`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {t.variant === 'error' ? (
                    <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  ) : t.variant === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  ) : t.variant === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  )}
                  <span className="font-medium leading-snug break-words">{t.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                  aria-label="Cerrar notificación"
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-[background-color,color] duration-150 shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </DialogContext.Provider>
  );
};

export function useDialog(): DialogContextValue {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog debe usarse dentro de un DialogProvider');
  }
  return ctx;
}
