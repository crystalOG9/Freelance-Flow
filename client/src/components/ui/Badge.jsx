const BADGE_VARIANTS = {
  neutral: 'bg-[var(--ff-cloud-muted)] text-[var(--ff-graphite-muted)] border-[var(--ff-border)]',
  graphite: 'bg-[var(--ff-pro-avatar-bg)] text-[var(--ff-pro-avatar-fg)] border-[var(--ff-sidebar-border)]',
  coral: 'bg-[var(--ff-coral-tint)] text-[var(--ff-coral-text)] border-[var(--ff-peach-border)]',
  peach: 'bg-[var(--ff-coral-tint)] text-[var(--ff-coral-text)] border-[var(--ff-peach-border)]',
  success: 'bg-[var(--ff-success-bg)] text-[var(--ff-success)] border-[var(--ff-success-border)]',
  warning: 'bg-[var(--ff-warning-bg)] text-[var(--ff-warning)] border-[var(--ff-warning-border)]',
  danger: 'bg-[var(--ff-danger-bg)] text-[var(--ff-danger)] border-[var(--ff-danger-border)]',
  info: 'bg-[var(--ff-info-bg)] text-[var(--ff-info)] border-[var(--ff-info-border)]',
};

const DOT_COLORS = {
  neutral: 'bg-[var(--ff-graphite-subtle)]',
  graphite: 'bg-[var(--ff-pro-avatar-fg)]',
  coral: 'bg-[var(--ff-coral-text)]',
  peach: 'bg-[var(--ff-coral)]',
  success: 'bg-[var(--ff-success)]',
  warning: 'bg-[var(--ff-warning)]',
  danger: 'bg-[var(--ff-danger)]',
  info: 'bg-[var(--ff-info)]',
};

/**
 * Compact status pill for client/project/task/invoice states.
 */
export function Badge({ children, variant = 'neutral', dot = false, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium rounded-full border whitespace-nowrap ${
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.neutral
      } ${className}`}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_COLORS[variant] || DOT_COLORS.neutral}`}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}

export default Badge;
