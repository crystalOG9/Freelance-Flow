import { Badge, Card } from './ui';

export default function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  badgeText,
  badgeVariant = 'coral',
  onClick,
}) {
  return (
    <Card
      padding="md"
      interactive={Boolean(onClick)}
      onClick={onClick}
      className={onClick ? 'group cursor-pointer' : 'group'}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold text-[var(--ff-graphite-muted)] tracking-tight">
          {title}
        </span>
        {Icon && (
          <div className="w-8 h-8 rounded-xl bg-[var(--ff-coral-tint)] border border-[var(--ff-peach-border)] text-[var(--ff-coral-text)] flex items-center justify-center shrink-0 transition-[transform,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:border-[var(--ff-coral)]/50">
            <Icon className="w-4 h-4" aria-hidden="true" />
          </div>
        )}
      </div>

      <div className="mt-3 flex items-baseline justify-between gap-2">
        <div className="font-mono-num text-2xl font-bold text-[var(--ff-graphite)] tracking-tight">
          {value}
        </div>
        {badgeText && <Badge variant={badgeVariant}>{badgeText}</Badge>}
      </div>

      {subtitle && (
        <div className="mt-1.5 text-xs text-[var(--ff-graphite-muted)] truncate">{subtitle}</div>
      )}
    </Card>
  );
}
