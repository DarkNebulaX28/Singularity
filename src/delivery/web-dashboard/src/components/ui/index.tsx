import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/* -------------------------------------------------------------------------- */
/* Button                                                                     */
/* -------------------------------------------------------------------------- */

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'warning';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const BUTTON_VARIANTS: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'eh-cta-primary bg-gradient-to-b from-emerald-300 to-emerald-400 hover:from-emerald-200 hover:to-emerald-300 text-[#040a08] font-semibold border border-emerald-200/30',
  secondary:
    'bg-white/[0.05] hover:bg-white/[0.09] text-slate-200 hover:text-white border border-white/[0.09] hover:border-white/[0.16] font-medium',
  ghost:
    'bg-transparent hover:bg-white/[0.06] text-slate-400 hover:text-white border border-transparent font-medium',
  danger:
    'bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 hover:text-white border border-rose-500/30 hover:border-rose-400/50 font-medium',
  warning:
    'bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold border border-amber-200/30'
};

const BUTTON_SIZES: Record<NonNullable<ButtonProps['size']>, string> = {
  xs: 'h-7 px-2.5 text-[11px] rounded-lg gap-1.5',
  sm: 'h-8 px-3 text-xs rounded-xl gap-1.5',
  md: 'h-10 px-4 text-xs rounded-xl gap-2',
  lg: 'h-12 px-5 text-sm rounded-2xl gap-2.5'
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center shrink-0 select-none cursor-pointer transition-[transform,background-color,border-color,color,box-shadow] duration-150 ease-out active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50 ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
      {...rest}
    >
      {loading ? (
        <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0" />
      ) : (
        leftIcon && <span className="shrink-0 flex items-center">{leftIcon}</span>
      )}
      {children}
      {!loading && rightIcon && <span className="shrink-0 flex items-center">{rightIcon}</span>}
    </button>
  );
};

/* -------------------------------------------------------------------------- */
/* Surface                                                                    */
/* -------------------------------------------------------------------------- */

export interface SurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'card' | 'glass' | 'recessed';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
}

const SURFACE_VARIANTS: Record<NonNullable<SurfaceProps['variant']>, string> = {
  card: 'eh-surface rounded-2xl',
  glass: 'eh-glass rounded-[22px]',
  recessed: 'eh-recessed rounded-xl'
};

const SURFACE_PADDING: Record<NonNullable<SurfaceProps['padding']>, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-4 sm:p-5',
  lg: 'p-6 sm:p-7'
};

export const Surface: React.FC<SurfaceProps> = ({
  variant = 'card',
  padding = 'md',
  interactive = false,
  className = '',
  children,
  ...rest
}) => {
  return (
    <div
      className={`${SURFACE_VARIANTS[variant]} ${SURFACE_PADDING[padding]} ${
        interactive
          ? 'transition-[border-color,background-color,transform] duration-150 ease-out hover:border-white/[0.15] hover:bg-white/[0.04]'
          : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* StatusPill                                                                 */
/* -------------------------------------------------------------------------- */

export type CoreStatusTone = 'online' | 'starting' | 'stopping' | 'crashed' | 'offline' | 'checking';

export interface StatusPillProps {
  status: CoreStatusTone;
  label?: string;
  className?: string;
}

const STATUS_STYLES: Record<
  CoreStatusTone,
  { label: string; badge: string; dot: string }
> = {
  online: {
    label: 'Online',
    badge: 'bg-emerald-500/10 text-emerald-300 border-emerald-400/25',
    dot: 'bg-emerald-400'
  },
  starting: {
    label: 'Iniciando',
    badge: 'bg-amber-500/10 text-amber-300 border-amber-400/25',
    dot: 'bg-amber-400 animate-pulse'
  },
  stopping: {
    label: 'Deteniendo',
    badge: 'bg-orange-500/10 text-orange-300 border-orange-400/25',
    dot: 'bg-orange-400 animate-pulse'
  },
  checking: {
    label: 'Verificando',
    badge: 'bg-amber-500/10 text-amber-300 border-amber-400/25',
    dot: 'bg-amber-400 animate-pulse'
  },
  crashed: {
    label: 'Crashed',
    badge: 'bg-rose-500/10 text-rose-300 border-rose-400/30',
    dot: 'bg-rose-400'
  },
  offline: {
    label: 'Offline',
    badge: 'bg-white/[0.04] text-slate-400 border-white/[0.08]',
    dot: 'bg-slate-500'
  }
};

export const StatusPill: React.FC<StatusPillProps> = ({ status, label, className = '' }) => {
  const cfg = STATUS_STYLES[status] || STATUS_STYLES.offline;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-medium border tabular-nums shrink-0 ${cfg.badge} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dot}`} />
      <span>{label ?? cfg.label}</span>
    </span>
  );
};

/* -------------------------------------------------------------------------- */
/* SegmentedControl                                                           */
/* -------------------------------------------------------------------------- */

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
}

export interface SegmentedControlProps<T extends string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  className = ''
}: SegmentedControlProps<T>) {
  const activeIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const count = Math.max(1, options.length);
  const heightCls = size === 'sm' ? 'h-8 text-[11px]' : 'h-9 text-xs';

  return (
    <div
      className={`relative grid p-1 rounded-2xl bg-black/40 border border-white/[0.07] select-none ${className}`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      <div
        aria-hidden="true"
        className="absolute top-1 bottom-1 left-1 rounded-xl bg-white/[0.09] border border-white/[0.12] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] pointer-events-none"
        style={{
          width: `calc((100% - 8px) / ${count})`,
          transform: `translateX(${activeIndex * 100}%)`
        }}
      />
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`relative z-10 ${heightCls} px-3 rounded-xl font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer truncate ${
              isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {opt.icon && <span className="shrink-0 flex items-center">{opt.icon}</span>}
            <span className="truncate">{opt.label}</span>
            {opt.badge !== undefined && (
              <span className="text-[10px] font-mono text-slate-400 tabular-nums shrink-0">
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* ModalShell                                                                 */
/* -------------------------------------------------------------------------- */

export interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: string;
  badgeTone?: 'emerald' | 'cyan' | 'amber' | 'rose' | 'neutral';
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const MODAL_WIDTHS: Record<NonNullable<ModalShellProps['maxWidth']>, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl'
};

const MODAL_BADGE_TONES: Record<NonNullable<ModalShellProps['badgeTone']>, string> = {
  emerald: 'bg-emerald-500/12 text-emerald-300 border-emerald-400/25',
  cyan: 'bg-cyan-500/12 text-cyan-300 border-cyan-400/25',
  amber: 'bg-amber-500/12 text-amber-300 border-amber-400/25',
  rose: 'bg-rose-500/12 text-rose-300 border-rose-400/25',
  neutral: 'bg-white/[0.05] text-slate-300 border-white/[0.1]'
};

export const ModalShell: React.FC<ModalShellProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  badge,
  badgeTone = 'neutral',
  maxWidth = 'md',
  footer,
  children
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-eh-backdrop select-none"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full ${MODAL_WIDTHS[maxWidth]} bg-[#0a0f19]/95 backdrop-blur-2xl border border-white/[0.1] shadow-[0_28px_80px_-16px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,255,255,0.11)] rounded-[24px] overflow-hidden flex flex-col max-h-[90vh] animate-eh-modal`}
      >
        <div className="px-6 py-4 border-b border-white/[0.06] bg-black/25 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {icon && (
              <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center shrink-0">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-sm font-semibold tracking-[-0.01em] text-white truncate">
                  {title}
                </h3>
                {badge && (
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-medium border shrink-0 ${MODAL_BADGE_TONES[badgeTone]}`}
                  >
                    {badge}
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="text-xs text-slate-400 truncate mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.07] transition-[background-color,color] duration-150 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 min-h-0 flex-1 overflow-y-auto text-sm text-slate-300 select-text">
          {children}
        </div>

        {footer && (
          <div className="px-6 py-4 border-t border-white/[0.06] bg-black/25 flex items-center justify-end gap-2.5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

/* -------------------------------------------------------------------------- */
/* PageHeader                                                                 */
/* -------------------------------------------------------------------------- */

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  badge,
  icon,
  actions
}) => {
  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          {icon && (
            <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-emerald-400 shrink-0">
              {icon}
            </div>
          )}
          <h1 className="text-xl sm:text-[22px] font-semibold tracking-[-0.02em] text-white">
            {title}
          </h1>
          {badge && (
            <span className="px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-[11px] font-mono text-cyan-300 tabular-nums">
              {badge}
            </span>
          )}
        </div>
        {subtitle && (
          <p className="text-xs text-slate-400 mt-1.5">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
};
