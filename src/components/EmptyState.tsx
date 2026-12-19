import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondaryAction,
}: EmptyStateProps) {
  return (
    <div className="card-soft px-6 py-12 sm:py-14 text-center animate-card-in">
      {/* Friendly illustration-style spot graphic */}
      <div className="relative inline-flex items-center justify-center w-20 h-20 mx-auto mb-5">
        <svg
          viewBox="0 0 96 96"
          className="absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          <circle cx="48" cy="48" r="44" fill="#eefaf8" />
          <circle cx="72" cy="24" r="10" fill="#e8f6ec" />
          <circle cx="20" cy="68" r="7" fill="#fef3c7" />
          <circle
            cx="48"
            cy="48"
            r="34"
            fill="none"
            stroke="#0d9488"
            strokeOpacity="0.18"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
        </svg>
        <span className="relative inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-white text-teal-700 shadow-[0_4px_14px_rgba(15,46,74,0.08)]">
          <Icon className="w-6 h-6" />
        </span>
      </div>

      <h3 className="font-display text-lg font-semibold text-navy-900">{title}</h3>
      <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {(actionLabel || secondaryLabel) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 active:scale-[0.98] rounded-xl shadow-[0_4px_12px_rgba(13,148,136,0.22)] transition-all whitespace-nowrap"
            >
              {actionLabel}
            </button>
          )}
          {secondaryLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-navy-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
            >
              {secondaryLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
