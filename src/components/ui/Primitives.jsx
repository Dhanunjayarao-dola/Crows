import { forwardRef } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, Loader2, X } from 'lucide-react';

export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  disabled = false,
  loading = false,
  children,
  ...props
}) {
  const variants = {
    primary:
      'bg-[var(--crow-accent)] text-white hover:bg-[var(--crow-accent-hover)] border border-transparent',
    secondary:
      'bg-[var(--crow-bg-surface)] text-[var(--crow-text-primary)] hover:bg-[var(--crow-bg-hover)] border border-[var(--crow-border)]',
    ghost:
      'bg-transparent text-[var(--crow-text-secondary)] hover:text-[var(--crow-text-primary)] hover:bg-[var(--crow-bg-surface)] border border-transparent',
    danger:
      'bg-[var(--crow-error-bg)] text-[var(--crow-error)] hover:opacity-90 border border-[var(--crow-error)]/40',
  };

  const sizes = {
    sm: 'h-8 px-3 text-xs font-medium rounded-md',
    md: 'h-9 px-4 text-sm font-medium rounded-md',
    lg: 'h-10 px-5 text-sm font-semibold rounded-md',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export const Input = forwardRef(function Input(
  { label, id, error, hint, className = '', ...props },
  ref
) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={id} className="text-xs font-medium text-[var(--crow-text-secondary)]">
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={id}
        className={`h-9 w-full rounded-md border bg-[var(--crow-bg-main)] px-3 text-sm text-[var(--crow-text-primary)] placeholder:text-[var(--crow-text-muted)] transition-colors focus:border-[var(--crow-accent)] focus:outline-none ${
          error ? 'border-[var(--crow-error)]' : 'border-[var(--crow-border)]'
        } ${className}`}
        {...props}
      />
      {hint && !error && <p className="text-xs text-[var(--crow-text-muted)]">{hint}</p>}
      {error && <p className="text-xs text-[var(--crow-error)]">{error}</p>}
    </div>
  );
});

export function Textarea({ label, id, error, rows = 3, className = '', ...props }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={id} className="text-xs font-medium text-[var(--crow-text-secondary)]">
          {label}
        </label>
      )}
      <textarea
        id={id}
        rows={rows}
        className={`w-full rounded-md border bg-[var(--crow-bg-main)] px-3 py-2 text-sm text-[var(--crow-text-primary)] placeholder:text-[var(--crow-text-muted)] transition-colors focus:border-[var(--crow-accent)] focus:outline-none ${
          error ? 'border-[var(--crow-error)]' : 'border-[var(--crow-border)]'
        } ${className}`}
        {...props}
      />
      {error && <p className="text-xs text-[var(--crow-error)]">{error}</p>}
    </div>
  );
}

export function Select({ label, id, options = [], className = '', ...props }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={id} className="text-xs font-medium text-[var(--crow-text-secondary)]">
          {label}
        </label>
      )}
      <select
        id={id}
        className={`h-9 w-full rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] px-3 text-sm text-[var(--crow-text-primary)] focus:border-[var(--crow-accent)] focus:outline-none ${className}`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Card({ children, className = '', padding = 'p-5' }) {
  return (
    <section
      className={`rounded-lg border border-[var(--crow-border)] bg-[var(--crow-bg-secondary)] ${padding} ${className}`}
    >
      {children}
    </section>
  );
}

export function Badge({ tone = 'neutral', children, className = '' }) {
  const tones = {
    neutral:
      'bg-[var(--crow-bg-surface)] text-[var(--crow-text-secondary)] border-[var(--crow-border)]',
    accent:
      'bg-[var(--crow-accent-subtle)] text-[var(--crow-accent-lavender)] border-[var(--crow-accent)]/30',
    success:
      'bg-[var(--crow-success-bg)] text-[var(--crow-success)] border-[var(--crow-success)]/30',
    warning:
      'bg-[var(--crow-warning-bg)] text-[var(--crow-warning)] border-[var(--crow-warning)]/30',
    error: 'bg-[var(--crow-error-bg)] text-[var(--crow-error)] border-[var(--crow-error)]/30',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Alert({ tone = 'info', title, children, className = '' }) {
  const config = {
    info: {
      style: 'border-[var(--crow-accent)]/35 bg-[var(--crow-accent-subtle)] text-[var(--crow-text-primary)]',
      Icon: Info,
      iconColor: 'text-[var(--crow-accent-lavender)]',
    },
    success: {
      style: 'border-[var(--crow-success)]/35 bg-[var(--crow-success-bg)] text-[var(--crow-text-primary)]',
      Icon: CheckCircle2,
      iconColor: 'text-[var(--crow-success)]',
    },
    warning: {
      style: 'border-[var(--crow-warning)]/35 bg-[var(--crow-warning-bg)] text-[var(--crow-text-primary)]',
      Icon: AlertTriangle,
      iconColor: 'text-[var(--crow-warning)]',
    },
    error: {
      style: 'border-[var(--crow-error)]/35 bg-[var(--crow-error-bg)] text-[var(--crow-text-primary)]',
      Icon: AlertCircle,
      iconColor: 'text-[var(--crow-error)]',
    },
  };

  const { style, Icon, iconColor } = config[tone] || config.info;

  return (
    <div role="status" className={`flex items-start gap-3 rounded-md border p-3.5 text-sm ${style} ${className}`}>
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold text-[var(--crow-text-primary)]">{title}</p>}
        <div className="text-xs text-[var(--crow-text-secondary)] mt-0.5">{children}</div>
      </div>
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-lg rounded-lg border border-[var(--crow-border)] bg-[var(--crow-bg-secondary)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--crow-border)] px-5 py-3.5">
          <h3 className="text-base font-semibold text-[var(--crow-text-primary)]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-[var(--crow-text-secondary)] hover:bg-[var(--crow-bg-surface)] hover:text-[var(--crow-text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-[var(--crow-border)] px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--crow-border)] bg-[var(--crow-bg-main)]/50 px-6 py-10 text-center">
      {Icon && <Icon className="mb-3 h-7 w-7 text-[var(--crow-text-muted)]" aria-hidden="true" />}
      <p className="text-sm font-semibold text-[var(--crow-text-primary)]">{title}</p>
      {description && (
        <p className="mt-1 max-w-md text-xs text-[var(--crow-text-secondary)]">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = 'Loading workspace...' }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-16 text-sm text-[var(--crow-text-secondary)]">
      <Loader2 className="h-4 w-4 animate-spin text-[var(--crow-accent)]" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
