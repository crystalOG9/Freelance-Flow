import { useState } from 'react';
import { Ban, CheckCircle2, Download, FileText } from 'lucide-react';
import { formatCurrency } from '../../services/api';
import { dollarsToMinor } from '../../utils/money';
import { useToast } from '../../context/useToast';
import { Badge, Button, Modal } from '../ui';
import { BrandMark } from '../BrandLogo';
import { getStatusMeta } from './invoiceStatus';

export default function InvoiceDetailModal({
  invoice,
  userPlan,
  downloadingId,
  onClose,
  onStatusChange,
  onRequestVoid,
  onDownloadPdf,
}) {
  const { toastError } = useToast();
  const [partialDollars, setPartialDollars] = useState('');
  const [showPartialInput, setShowPartialInput] = useState(false);

  const viewStatus = invoice ? getStatusMeta(invoice.status) : null;
  const viewSubtotal = invoice ? (invoice.subtotal_minor ?? invoice.total_amount_minor) : 0;
  const viewDiscount = invoice?.discount_minor || 0;
  const viewTax = invoice?.tax_amount_minor || 0;
  const viewTaxRatePct = invoice
    ? ((invoice.tax_rate_bps || 0) / 100).toFixed((invoice.tax_rate_bps || 0) % 100 === 0 ? 0 : 2)
    : '0';
  const viewPaid = invoice
    ? invoice.status === 'PAID'
      ? invoice.total_amount_minor
      : invoice.paid_amount_minor || 0
    : 0;
  const viewBalance = invoice ? Math.max(0, invoice.total_amount_minor - viewPaid) : 0;
  const viewHours = invoice
    ? ((invoice.items || []).reduce((sum, item) => sum + (item.duration_seconds || 0), 0) / 3600).toFixed(2)
    : '0.00';

  const handleSubmitPartialPayment = async (e) => {
    e.preventDefault();
    if (!invoice) return;
    const paidMinor = dollarsToMinor(partialDollars);
    if (paidMinor === null || paidMinor <= 0 || paidMinor >= invoice.total_amount_minor) {
      toastError('Enter a valid amount greater than $0.00 and less than the invoice total.');
      return;
    }
    const ok = await onStatusChange(invoice.id, 'PARTIAL', { paidAmountMinor: paidMinor });
    if (ok) {
      setShowPartialInput(false);
      setPartialDollars('');
    }
  };

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title={invoice?.invoice_number || 'Invoice Document'}
      description={
        invoice
          ? `Issued ${invoice.issue_date} • Due ${invoice.due_date}${
              invoice.date_range_start || invoice.date_range_end
                ? ` • Period ${invoice.date_range_start || 'Start'} – ${
                    invoice.date_range_end || 'Present'
                  }`
                : ''
            }`
          : ''
      }
      icon={FileText}
      size="xl"
      labelledBy="invoice-details-title"
      footer={
        invoice && (
          <div className="w-full flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {(invoice.status === 'ISSUED' || invoice.status === 'PARTIAL') && (
                <>
                  <Button
                    variant="dark"
                    size="sm"
                    icon={CheckCircle2}
                    onClick={() => onStatusChange(invoice.id, 'PAID')}
                  >
                    Mark Paid
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowPartialInput((prev) => !prev)}
                  >
                    Partial Payment
                  </Button>
                  <Button
                    variant="danger-outline"
                    size="sm"
                    icon={Ban}
                    onClick={() => onRequestVoid(invoice)}
                  >
                    Void
                  </Button>
                </>
              )}
              {(invoice.status === 'PAID' || invoice.status === 'PARTIAL') && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onStatusChange(invoice.id, 'ISSUED')}
                >
                  Reopen Unpaid
                </Button>
              )}
            </div>

            <Button
              variant="primary"
              size="sm"
              icon={Download}
              loading={downloadingId === invoice.id}
              onClick={() => onDownloadPdf(invoice)}
            >
              {`Download PDF ${userPlan !== 'PRO' ? '(Pro)' : ''}`}
            </Button>
          </div>
        )
      }
    >
      {invoice && (
        <div className="space-y-6">
          {/* Authentic Paper Document Surface */}
          <div className="rounded-2xl border border-[var(--ff-border)] bg-[var(--ff-white)] p-5 sm:p-7 space-y-6 shadow-[var(--ff-shadow-doc)]">
            {/* Document Letterhead */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--ff-border)]">
              <div className="flex items-center gap-3.5 min-w-0">
                <BrandMark size={40} />
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-semibold text-[var(--ff-coral-text)]">
                    Statement of Services
                  </div>
                  <div className="font-display text-xl sm:text-2xl font-bold text-[var(--ff-graphite)] truncate">
                    {invoice.seller_business || invoice.seller_name || 'FreelanceFlow'}
                  </div>
                </div>
              </div>

              <div className="flex sm:flex-col sm:items-end items-center justify-between gap-2">
                <Badge variant={viewStatus.badgeVariant} dot>
                  {viewStatus.label}
                </Badge>
                <span className="font-mono-num text-lg sm:text-xl font-bold text-[var(--ff-graphite)]">
                  {formatCurrency(invoice.total_amount_minor, invoice.currency)}
                </span>
              </div>
            </div>

            {/* Parties */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-[var(--ff-cloud)]/70 border border-[var(--ff-border)] space-y-1">
                <div className="text-xs font-medium text-[var(--ff-graphite-muted)]">
                  From
                </div>
                <div className="text-sm font-bold text-[var(--ff-graphite)]">
                  {invoice.seller_name}
                </div>
                {invoice.seller_business && (
                  <div className="text-[var(--ff-graphite)] font-medium">
                    {invoice.seller_business}
                  </div>
                )}
                <div className="text-[var(--ff-graphite-muted)]">{invoice.seller_email}</div>
              </div>

              <div className="p-4 rounded-xl bg-[var(--ff-cloud)]/70 border border-[var(--ff-border)] space-y-1">
                <div className="text-xs font-medium text-[var(--ff-graphite-muted)]">
                  Billed To
                </div>
                <div className="text-sm font-bold text-[var(--ff-graphite)]">
                  {invoice.client_name}
                </div>
                <div className="text-[var(--ff-graphite-muted)]">{invoice.client_contact}</div>
              </div>
            </div>

            {/* Line Items Table (Desktop) */}
            <div className="hidden sm:block border border-[var(--ff-border)] rounded-xl overflow-hidden">
              <table className="min-w-full divide-y divide-[var(--ff-border)] text-xs">
                <thead className="bg-[var(--ff-surface-subtle)]">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold text-xs text-[var(--ff-graphite-muted)]">
                      Description
                    </th>
                    <th className="px-4 py-2.5 text-left font-semibold text-xs text-[var(--ff-graphite-muted)]">
                      Work Date
                    </th>
                    <th className="px-4 py-2.5 text-right font-semibold text-xs text-[var(--ff-graphite-muted)]">
                      Hours
                    </th>
                    <th className="px-4 py-2.5 text-right font-semibold text-xs text-[var(--ff-graphite-muted)]">
                      Rate
                    </th>
                    <th className="px-4 py-2.5 text-right font-semibold text-xs text-[var(--ff-graphite-muted)]">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ff-border)] bg-[var(--ff-white)]">
                  {invoice.items?.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3 font-medium text-[var(--ff-graphite)]">
                        {item.description}
                      </td>
                      <td className="px-4 py-3 text-[var(--ff-graphite-muted)] font-mono-num">
                        {item.work_date || invoice.issue_date}
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--ff-graphite-muted)] font-mono-num">
                        {(item.duration_seconds / 3600).toFixed(2)}h
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--ff-graphite-muted)] font-mono-num">
                        {formatCurrency(item.hourly_rate_minor, invoice.currency)}/hr
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-[var(--ff-graphite)] font-mono-num">
                        {formatCurrency(item.amount_minor, invoice.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Line Items Mobile Stack */}
            <div className="sm:hidden space-y-2">
              {invoice.items?.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl border border-[var(--ff-border)] bg-[var(--ff-surface-subtle)] space-y-1 text-xs"
                >
                  <div className="font-semibold text-[var(--ff-graphite)]">{item.description}</div>
                  <div className="flex justify-between text-[var(--ff-graphite-muted)] font-mono-num">
                    <span>
                      {item.work_date || invoice.issue_date} •{' '}
                      {(item.duration_seconds / 3600).toFixed(2)}h @{' '}
                      {formatCurrency(item.hourly_rate_minor, invoice.currency)}
                    </span>
                    <span className="font-bold text-[var(--ff-graphite)]">
                      {formatCurrency(item.amount_minor, invoice.currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Summary & Instructions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start pt-2">
              <div className="space-y-3 text-xs">
                {invoice.payment_instructions && (
                  <div className="p-3.5 rounded-xl bg-[var(--ff-cloud)]/70 border border-[var(--ff-border)]">
                    <div className="font-semibold text-[var(--ff-graphite)] mb-1">
                      Payment Instructions
                    </div>
                    <p className="text-[var(--ff-graphite-muted)] leading-relaxed">
                      {invoice.payment_instructions}
                    </p>
                  </div>
                )}
                {invoice.notes && (
                  <div className="p-3.5 rounded-xl bg-[var(--ff-cloud)]/70 border border-[var(--ff-border)]">
                    <div className="font-semibold text-[var(--ff-graphite)] mb-1">Notes</div>
                    <p className="text-[var(--ff-graphite-muted)] leading-relaxed">{invoice.notes}</p>
                  </div>
                )}
              </div>

              <div className="w-full md:w-72 md:ml-auto bg-[var(--ff-cloud)]/85 p-4 rounded-xl border border-[var(--ff-border)] space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--ff-graphite-muted)]">Total Hours</span>
                  <span className="font-mono-num font-bold text-[var(--ff-graphite)]">
                    {viewHours} hrs
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ff-graphite-muted)]">Subtotal</span>
                  <span className="font-mono-num font-bold text-[var(--ff-graphite)]">
                    {formatCurrency(viewSubtotal, invoice.currency)}
                  </span>
                </div>
                {viewDiscount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[var(--ff-graphite-muted)]">Discount</span>
                    <span className="font-mono-num font-bold text-emerald-700">
                      -{formatCurrency(viewDiscount, invoice.currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[var(--ff-graphite-muted)]">Tax ({viewTaxRatePct}%)</span>
                  <span className="font-mono-num font-bold text-[var(--ff-graphite)]">
                    {formatCurrency(viewTax, invoice.currency)}
                  </span>
                </div>
                <div className="flex justify-between pt-2.5 border-t border-[var(--ff-border)] text-sm font-bold text-[var(--ff-graphite)]">
                  <span>Invoice Total</span>
                  <span className="font-mono-num text-[var(--ff-coral-text)]">
                    {formatCurrency(invoice.total_amount_minor, invoice.currency)}
                  </span>
                </div>
                {viewPaid > 0 && invoice.status !== 'VOID' && (
                  <>
                    <div className="flex justify-between pt-1">
                      <span className="text-[var(--ff-graphite-muted)]">Paid to Date</span>
                      <span className="font-mono-num font-bold text-emerald-700">
                        {formatCurrency(viewPaid, invoice.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-[var(--ff-graphite)]">
                      <span>Balance Due</span>
                      <span className="font-mono-num">
                        {formatCurrency(viewBalance, invoice.currency)}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Partial Payment Form */}
          {showPartialInput && invoice.status !== 'VOID' && (
            <form
              onSubmit={handleSubmitPartialPayment}
              className="p-4 rounded-xl bg-[var(--ff-coral-tint)] border border-[var(--ff-peach-border)] flex flex-wrap items-center gap-3 text-xs"
            >
              <label htmlFor="partial-paid-input" className="font-semibold text-[var(--ff-graphite)]">
                Amount received ($):
              </label>
              <input
                id="partial-paid-input"
                type="text"
                inputMode="decimal"
                required
                placeholder="e.g. 50.00"
                value={partialDollars}
                onChange={(e) => setPartialDollars(e.target.value)}
                className="ff-input px-3 py-1.5 rounded-lg text-xs w-36"
              />
              <Button type="submit" variant="primary" size="xs">
                Save Payment
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setShowPartialInput(false)}
              >
                Cancel
              </Button>
            </form>
          )}

          {/* Audit Trail */}
          {invoice.auditLogs?.length > 0 && (
            <div className="text-xs space-y-2 pt-1">
              <div className="font-semibold text-xs text-[var(--ff-graphite-muted)]">
                Payment &amp; Audit Trail
              </div>
              <div className="space-y-1.5">
                {invoice.auditLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap justify-between gap-2 text-[var(--ff-graphite-muted)] p-2.5 rounded-lg bg-[var(--ff-cloud)]/70"
                  >
                    <span>{entry.note}</span>
                    <span className="font-mono-num text-[11px]">{entry.created_at}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
