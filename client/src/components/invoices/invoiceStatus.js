export const INVOICE_STATUS_TABS = [
  { id: 'ALL', label: 'All' },
  { id: 'ISSUED', label: 'Unpaid' },
  { id: 'PARTIAL', label: 'Partially Paid' },
  { id: 'PAID', label: 'Paid' },
  { id: 'VOID', label: 'Void' },
];

export function getStatusMeta(status) {
  switch (status) {
    case 'PAID':
      return {
        label: 'Paid',
        badgeVariant: 'success',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'PARTIAL':
      return {
        label: 'Partially Paid',
        badgeVariant: 'coral',
        classes: 'bg-[var(--ff-coral-tint)] text-[var(--ff-coral-text)] border-[var(--ff-peach-border)]',
      };
    case 'VOID':
      return {
        label: 'Void',
        badgeVariant: 'neutral',
        classes: 'bg-[var(--ff-cloud)] text-[var(--ff-graphite-muted)] border-[var(--ff-border)]',
      };
    case 'ISSUED':
    default:
      return {
        label: 'Unpaid',
        badgeVariant: 'warning',
        classes: 'bg-amber-50 text-amber-800 border-amber-200',
      };
  }
}
