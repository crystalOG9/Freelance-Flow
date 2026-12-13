/**
 * Linear-inspired page header with optional eyebrow, subtitle, and responsive action area.
 */
export function PageHeader({ title, description, actions, className = '' }) {
  return (
    <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 ${className}`}>
      <div className="min-w-0">
        <h1 className="text-2xl sm:text-[28px] font-bold text-[var(--ff-graphite)] tracking-tight leading-tight">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-[var(--ff-graphite-muted)] max-w-2xl">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
      )}
    </div>
  );
}

export default PageHeader;
