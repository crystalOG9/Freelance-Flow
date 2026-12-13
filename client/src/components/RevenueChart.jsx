import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { formatCurrency } from '../services/api';
import { Button, Card } from './ui';

function CustomTooltip({ active, payload, label, currency = 'USD' }) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="bg-[var(--ff-surface)] rounded-xl p-3 shadow-[var(--ff-shadow-toast)] border border-[var(--ff-border)] space-y-1.5 text-xs">
      <div className="font-bold text-[var(--ff-graphite)] border-b border-[var(--ff-border)] pb-1">
        {label}
      </div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-[var(--ff-graphite-muted)] font-medium">
            <span
              className="w-2.5 h-2.5 rounded-xs shrink-0"
              style={{ backgroundColor: entry.color }}
            />
            {entry.name}
          </span>
          <span className="font-mono-num font-bold text-[var(--ff-graphite)]">
            {formatCurrency(Math.round((entry.value || 0) * 100), currency)}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function RevenueChart({
  data = [],
  currency = 'USD',
  title = 'Monthly Revenue & Outstanding Payments',
  height = 260,
  emptyActionLabel,
  onEmptyAction,
}) {
  const chartData = data.map((row) => ({
    month: row.month,
    invoiced: Number(((row.invoicedMinor || 0) / 100).toFixed(2)),
    paid: Number(((row.paidMinor || 0) / 100).toFixed(2)),
    outstanding: Number(((row.outstandingMinor || 0) / 100).toFixed(2)),
  }));

  if (chartData.length === 0) {
    return (
      <Card padding="md" className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[var(--ff-graphite)] tracking-tight">{title}</h3>
        </div>
        <div className="rounded-xl border border-dashed border-[var(--ff-border-strong)] bg-[var(--ff-cloud)]/60 p-8 text-center space-y-3">
          <BarChart3 className="w-9 h-9 text-[var(--ff-graphite-subtle)] mx-auto" />
          <p className="text-xs sm:text-sm text-[var(--ff-graphite-muted)] max-w-md mx-auto">
            No invoiced revenue recorded yet. Issue your first invoice to chart monthly collections and outstanding balances.
          </p>
          {emptyActionLabel && onEmptyAction && (
            <Button variant="primary" size="sm" onClick={onEmptyAction}>
              {emptyActionLabel}
            </Button>
          )}
        </div>
      </Card>
    );
  }

  return (
    <Card padding="md" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <h3 className="text-base font-bold text-[var(--ff-graphite)] tracking-tight">{title}</h3>
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[var(--ff-graphite-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[var(--ff-chart-invoiced)]" />
            Invoiced
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[var(--ff-chart-paid)]" />
            Paid
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[var(--ff-chart-outstanding)]" />
            Outstanding
          </span>
        </div>
      </div>

      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--ff-border)" vertical={false} />
            <XAxis
              dataKey="month"
              tick={{ fill: 'var(--ff-graphite-muted)', fontSize: 12, fontWeight: 500 }}
              axisLine={{ stroke: 'var(--ff-border)' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: 'var(--ff-graphite-muted)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(val) =>
                formatCurrency(Math.round((Number(val) || 0) * 100), currency).replace(/\.00$/, '')
              }
            />
            <Tooltip
              content={<CustomTooltip currency={currency} />}
              cursor={{ fill: 'var(--ff-cloud)', opacity: 0.65 }}
            />
            <Bar
              dataKey="invoiced"
              name="Invoiced"
              fill="var(--ff-chart-invoiced)"
              radius={[6, 6, 0, 0]}
              maxBarSize={32}
            />
            <Bar
              dataKey="paid"
              name="Paid"
              fill="var(--ff-chart-paid)"
              radius={[6, 6, 0, 0]}
              maxBarSize={32}
            />
            <Bar
              dataKey="outstanding"
              name="Outstanding"
              fill="var(--ff-chart-outstanding)"
              radius={[6, 6, 0, 0]}
              maxBarSize={32}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
