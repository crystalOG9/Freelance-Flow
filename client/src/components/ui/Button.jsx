import { Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary:
    'bg-[var(--ff-coral)] text-[var(--ff-coral-ink)] hover:bg-[var(--ff-coral-hover)] active:bg-[var(--ff-coral-active)] border border-transparent shadow-[var(--ff-shadow-btn)] font-semibold',
  secondary:
    'bg-[var(--ff-white)] text-[var(--ff-graphite)] border border-[var(--ff-border-strong)] hover:bg-[var(--ff-cloud)] hover:border-[var(--ff-graphite-subtle)] shadow-[var(--ff-shadow-xs)] font-medium',
  dark:
    'bg-[var(--ff-graphite)] text-[var(--ff-white)] hover:bg-[var(--ff-graphite-deep)] border border-transparent shadow-[var(--ff-shadow-btn-dark)] font-medium',
  ghost:
    'bg-transparent text-[var(--ff-graphite-muted)] hover:text-[var(--ff-graphite)] hover:bg-[var(--ff-cloud-muted)] border border-transparent font-medium',
  danger:
    'bg-[var(--ff-danger)] text-[var(--ff-ink-white)] hover:opacity-90 border border-transparent shadow-xs font-medium',
  'danger-outline':
    'bg-[var(--ff-white)] text-[var(--ff-danger)] border border-[var(--ff-danger-border)] hover:bg-[var(--ff-danger-bg)] font-medium',
};

const SIZE_CLASSES = {
  xs: 'h-7 px-2.5 text-xs rounded-lg gap-1.5',
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-10 px-4 text-sm rounded-xl gap-2',
  lg: 'h-11 px-5 text-sm rounded-xl gap-2',
};

/**
 * Reusable button aligned with Cloud x Graphite x Coral visual hierarchy.
 */
export function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  loading = false,
  disabled = false,
  icon: Icon,
  className = '',
  ...props
}) {
  const isDisabled = disabled || loading;
  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center whitespace-nowrap select-none transition-[background-color,border-color,box-shadow,transform,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-coral-active)] disabled:opacity-55 disabled:cursor-not-allowed hover:-translate-y-px active:translate-y-0 active:scale-[0.975] cursor-pointer ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary} ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
      ) : Icon ? (
        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      ) : null}
      {children}
    </button>
  );
}

export default Button;
