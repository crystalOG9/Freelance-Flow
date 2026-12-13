/**
 * Clean, zero-noise empty state used across pages and drawers.
 */
export function EmptyState({ icon: Icon, title, description, action, className = '' }) {
  return (
    <div
      className={`bg-[var(--ff-surface)] border border-dashed border-[var(--ff-border-strong)] rounded-2xl px-6 py-12 text-center ${className}`}
    >
      {Icon && (
        <div className="w-11 h-11 rounded-xl bg-[var(--ff-cloud)] border border-[var(--ff-border)] text-[var(--ff-graphite-muted)] flex items-center justify-center mx-auto mb-3.5">
          <Icon className="w-5 h-5" aria-hidden="true" />
        </div>
      )}
      <h3 className="text-base font-semibold text-[var(--ff-graphite)]">{title}</h3>
      {description && (
        <p className="mt-1 text-sm text-[var(--ff-graphite-muted)] max-w-md mx-auto">{description}</p>
      )}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export default EmptyState;
