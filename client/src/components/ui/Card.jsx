/**
 * Crisp White card surface with soft neutral border and optional hover/interactive framing.
 */
export function Card({
  children,
  className = '',
  padding = 'md',
  interactive = false,
  as: Component = 'div',
  ...props
}) {
  const paddingClasses = {
    none: '',
    sm: 'p-4',
    md: 'p-5 sm:p-6',
    lg: 'p-6 sm:p-7',
  };

  return (
    <Component
      className={`bg-[var(--ff-surface)] text-[var(--ff-graphite)] border border-[var(--ff-border)] rounded-2xl shadow-[var(--ff-shadow-sm)] ${
        interactive
          ? 'transition-[transform,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:translate-y-0 hover:border-[var(--ff-border-strong)] hover:shadow-[var(--ff-shadow-card-hover)]'
          : 'transition-[background-color,border-color] duration-200 ease-out'
      } ${paddingClasses[padding] ?? paddingClasses.md} ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}

export function CardHeader({ title, description, action, className = '' }) {
  return (
    <div className={`flex items-start justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <h3 className="text-base font-semibold text-[var(--ff-graphite)] tracking-tight">{title}</h3>
        {description && (
          <p className="mt-0.5 text-xs sm:text-sm text-[var(--ff-graphite-muted)]">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export default Card;
