import { Download, Eye, FileText, Loader2, Search } from 'lucide-react';
import { formatCurrency } from '../../services/api';
import { Badge, Button, Card, EmptyState, Input, Skeleton } from '../ui';
import { getStatusMeta, INVOICE_STATUS_TABS } from './invoiceStatus';

export default function InvoiceTable({
  invoices,
  loading,
  clientsCount,
  statusFilter,
  onStatusFilterChange,
  searchQuery,
  onSearchChange,
  userPlan,
  downloadingId,
  onOpenWizard,
  onViewInvoice,
  onDownloadPdf,
}) {
  return (
    <div className="space-y-4">
      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {INVOICE_STATUS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onStatusFilterChange(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[var(--ff-graphite)] text-[var(--ff-white)] border-[var(--ff-graphite)]'
                  : 'bg-[var(--ff-surface)] text-[var(--ff-graphite-muted)] border-[var(--ff-border)] hover:text-[var(--ff-graphite)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="w-full md:w-64">
          <Input
            id="invoice-search"
            type="search"
            leftIcon={Search}
            placeholder="Search invoice # or client..."
            aria-label="Search invoices by number or client"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-2xl" />
          ))}
        </div>
      ) : invoices.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={
            statusFilter !== 'ALL' || searchQuery
              ? 'No matching invoices found'
              : 'No invoices generated yet'
          }
          description={
            statusFilter !== 'ALL' || searchQuery
              ? 'Adjust your search query or clear status filters.'
              : 'Track billable hours, then create an invoice to lock logs and export crisp PDF statements.'
          }
          action={
            clientsCount > 0 && statusFilter === 'ALL' && !searchQuery ? (
              <Button variant="primary" size="sm" onClick={onOpenWizard}>
                Create Invoice
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Desktop Stripe-inspired Ledger */}
          <Card padding="none" className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[var(--ff-border)]">
                <thead className="bg-[var(--ff-surface-subtle)]">
                  <tr>
                    <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Invoice #
                    </th>
                    <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Client
                    </th>
                    <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Dates
                    </th>
                    <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Amount
                    </th>
                    <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Status
                    </th>
                    <th className="px-6 py-3.5 text-right text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ff-border)] bg-[var(--ff-surface)]">
                  {invoices.map((invoice) => {
                    const statusMeta = getStatusMeta(invoice.status);
                    const isVoid = invoice.status === 'VOID';
                    const isDownloading = downloadingId === invoice.id;

                    return (
                      <tr
                        key={invoice.id}
                        onClick={() => onViewInvoice(invoice.id)}
                        className="hover:bg-[var(--ff-cloud)]/60 transition-colors cursor-pointer group"
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="font-mono-num text-sm font-bold text-[var(--ff-coral-text)] group-hover:underline">
                            {invoice.invoice_number}
                          </div>
                          <div className="text-[11px] text-[var(--ff-graphite-subtle)]">
                            {Number(invoice.item_count || 0)}{' '}
                            {Number(invoice.item_count || 0) === 1 ? 'line item' : 'line items'}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-semibold text-[var(--ff-graphite)]">
                            {invoice.client_name}
                          </div>
                          <div className="text-xs text-[var(--ff-graphite-muted)]">
                            {invoice.client_contact}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs text-[var(--ff-graphite-muted)] font-mono-num">
                          <div>
                            Issued:{' '}
                            <strong className="text-[var(--ff-graphite)]">{invoice.issue_date}</strong>
                          </div>
                          <div className="text-[var(--ff-graphite-subtle)]">
                            Due: {invoice.due_date}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap font-mono-num">
                          <div
                            className={`text-sm font-bold ${
                              isVoid
                                ? 'line-through text-[var(--ff-graphite-subtle)]'
                                : 'text-[var(--ff-graphite)]'
                            }`}
                          >
                            {formatCurrency(invoice.total_amount_minor, invoice.currency)}
                          </div>
                          {invoice.status === 'PARTIAL' && (
                            <div className="text-[11px] text-[var(--ff-coral-text)] font-semibold">
                              Paid: {formatCurrency(invoice.paid_amount_minor, invoice.currency)}
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <Badge variant={statusMeta.badgeVariant} dot>
                            {statusMeta.label}
                          </Badge>
                        </td>
                        <td
                          className="px-6 py-4 whitespace-nowrap text-right space-x-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            variant="secondary"
                            size="xs"
                            icon={Eye}
                            onClick={() => onViewInvoice(invoice.id)}
                          >
                            Preview
                          </Button>

                          <button
                            type="button"
                            onClick={() => onDownloadPdf(invoice)}
                            disabled={isDownloading}
                            title={userPlan === 'PRO' ? 'Download PDF' : 'Pro plan feature'}
                            className={`inline-flex items-center gap-1 h-7 px-2.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-60 ${
                              userPlan === 'PRO'
                                ? 'bg-[var(--ff-coral-tint)] text-[var(--ff-coral-text)] border-[var(--ff-peach-border)] hover:bg-[var(--ff-coral)] hover:text-[var(--ff-coral-ink)]'
                                : 'bg-[var(--ff-cloud)] text-[var(--ff-graphite-muted)] border-[var(--ff-border)] hover:text-[var(--ff-graphite)]'
                            }`}
                          >
                            {isDownloading ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                            <span>{isDownloading ? 'PDF…' : `PDF${userPlan !== 'PRO' ? ' (Pro)' : ''}`}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile Invoice Cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {invoices.map((invoice) => {
              const statusMeta = getStatusMeta(invoice.status);
              const isVoid = invoice.status === 'VOID';
              const isDownloading = downloadingId === invoice.id;

              return (
                <Card
                  key={invoice.id}
                  padding="sm"
                  interactive
                  onClick={() => onViewInvoice(invoice.id)}
                  className="space-y-2.5 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono-num text-xs font-bold text-[var(--ff-coral-text)]">
                        {invoice.invoice_number}
                      </span>
                      <h3 className="text-sm font-bold text-[var(--ff-graphite)] truncate">
                        {invoice.client_name}
                      </h3>
                    </div>
                    <Badge variant={statusMeta.badgeVariant} dot>
                      {statusMeta.label}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between text-xs text-[var(--ff-graphite-muted)] font-mono-num">
                    <span>Due {invoice.due_date}</span>
                    <span
                      className={`text-sm font-bold ${
                        isVoid
                          ? 'line-through text-[var(--ff-graphite-subtle)]'
                          : 'text-[var(--ff-graphite)]'
                      }`}
                    >
                      {formatCurrency(invoice.total_amount_minor, invoice.currency)}
                    </span>
                  </div>

                  <div
                    className="pt-2.5 border-t border-[var(--ff-border)] flex items-center justify-end gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      variant="secondary"
                      size="xs"
                      icon={Eye}
                      onClick={() => onViewInvoice(invoice.id)}
                    >
                      View
                    </Button>
                    <Button
                      variant={userPlan === 'PRO' ? 'primary' : 'ghost'}
                      size="xs"
                      icon={Download}
                      loading={isDownloading}
                      onClick={() => onDownloadPdf(invoice)}
                    >
                      PDF{userPlan !== 'PRO' ? ' (Pro)' : ''}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
