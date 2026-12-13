import { useState } from 'react';
import { ChevronRight, FileText } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest, formatCurrency } from '../../services/api';
import { dollarsToMinor, percentToBps } from '../../utils/money';
import { Button, EASE_SMOOTH, Input, Modal, Skeleton } from '../ui';

export default function InvoiceWizardModal({ open, clients, onClose, onCreated }) {
  const [step, setStep] = useState(1);
  const [wizardClientId, setWizardClientId] = useState(() => clients[0]?.id || '');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [unbilledLogs, setUnbilledLogs] = useState([]);
  const [selectedLogIds, setSelectedLogIds] = useState([]);
  const [loadingUnbilled, setLoadingUnbilled] = useState(false);
  const [dueDate, setDueDate] = useState(
    () => new Date(Date.now() + 14 * 86400 * 1000).toISOString().split('T')[0]
  );
  const [discountDollars, setDiscountDollars] = useState('');
  const [taxRatePct, setTaxRatePct] = useState('');
  const [sellerBusiness, setSellerBusiness] = useState('');
  const [paymentInstructions, setPaymentInstructions] = useState('');
  const [notes, setNotes] = useState('');
  const [idempotencyKey] = useState(
    () => `inv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );
  const [wizardError, setWizardError] = useState(null);
  const [generating, setGenerating] = useState(false);

  const fetchUnbilledForClient = async (clientId, rangeStart = startDate, rangeEnd = endDate) => {
    setWizardError(null);
    if (rangeStart && rangeEnd && rangeStart > rangeEnd) {
      setWizardError('Start date cannot be after end date.');
      return false;
    }
    setLoadingUnbilled(true);
    try {
      const params = new URLSearchParams({ clientId });
      if (rangeStart) params.set('startDate', rangeStart);
      if (rangeEnd) params.set('endDate', rangeEnd);
      const data = await apiRequest(`/invoices/unbilled?${params.toString()}`);
      setUnbilledLogs(data.logs || []);
      setSelectedLogIds((data.logs || []).map((l) => l.id));
      return true;
    } catch (err) {
      setWizardError(err.message || 'Failed to fetch unbilled time logs.');
      return false;
    } finally {
      setLoadingUnbilled(false);
    }
  };

  const handleContinueFromStep1 = async (clientIdOverride) => {
    const targetClientId = clientIdOverride || wizardClientId;
    if (!targetClientId) {
      setWizardError('Please select a client.');
      return;
    }
    setWizardClientId(targetClientId);
    const ok = await fetchUnbilledForClient(targetClientId, startDate, endDate);
    if (ok) setStep(2);
  };

  const handleApplyDateFilter = async (nextStart, nextEnd) => {
    setStartDate(nextStart);
    setEndDate(nextEnd);
    if (wizardClientId) {
      await fetchUnbilledForClient(wizardClientId, nextStart, nextEnd);
    }
  };

  const handleToggleLog = (logId) => {
    setSelectedLogIds((prev) =>
      prev.includes(logId) ? prev.filter((id) => id !== logId) : [...prev, logId]
    );
  };

  const handleToggleAllLogs = () => {
    if (selectedLogIds.length === unbilledLogs.length) {
      setSelectedLogIds([]);
    } else {
      setSelectedLogIds(unbilledLogs.map((l) => l.id));
    }
  };

  const selectedLogs = unbilledLogs.filter((l) => selectedLogIds.includes(l.id));
  const selectedTotalSeconds = selectedLogs.reduce((sum, l) => sum + (l.duration_seconds || 0), 0);
  const selectedSubtotalMinor = selectedLogs.reduce(
    (sum, l) => sum + (l.billableAmountMinor || 0),
    0
  );
  const parsedDiscount = discountDollars.trim() ? dollarsToMinor(discountDollars) : 0;
  const parsedTaxBps = taxRatePct.trim() ? percentToBps(taxRatePct) : 0;
  const previewDiscountMinor = parsedDiscount ?? 0;
  const previewTaxRateBps = parsedTaxBps ?? 0;
  const previewTaxableMinor = Math.max(0, selectedSubtotalMinor - previewDiscountMinor);
  const previewTaxMinor = Number(
    (BigInt(previewTaxableMinor) * BigInt(previewTaxRateBps) + 5000n) / 10000n
  );
  const previewFinalTotalMinor = previewTaxableMinor + previewTaxMinor;

  const handleGenerateInvoice = async () => {
    if (selectedLogIds.length === 0) {
      setWizardError('Please select at least one unbilled time log.');
      return;
    }
    if (discountDollars.trim() && parsedDiscount === null) {
      setWizardError('Discount must be a valid non-negative decimal amount.');
      return;
    }
    if (taxRatePct.trim() && parsedTaxBps === null) {
      setWizardError('Tax rate must be between 0 and 100%.');
      return;
    }
    if (previewDiscountMinor > selectedSubtotalMinor) {
      setWizardError('Discount cannot exceed subtotal.');
      return;
    }

    setWizardError(null);
    setGenerating(true);

    try {
      const created = await apiRequest('/invoices/generate', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          clientId: wizardClientId,
          timeLogIds: selectedLogIds,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          dueDate,
          discountMinor: previewDiscountMinor,
          taxRateBps: previewTaxRateBps,
          sellerBusiness: sellerBusiness.trim() || undefined,
          paymentInstructions: paymentInstructions.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      await onCreated(created);
    } catch (err) {
      setWizardError(err.message || 'Failed to generate invoice.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={generating ? undefined : onClose}
      title={
        step === 1
          ? 'Create Invoice • Select Client'
          : 'Create Invoice • Lock Hours & Issue'
      }
      description={
        step === 1
          ? 'Step 1 of 2: Choose a client and optional date filter to fetch unbilled hours.'
          : 'Step 2 of 2: Verify selected sessions, discount/tax rules, and payment instructions.'
      }
      icon={FileText}
      size="lg"
      labelledBy="wizard-modal-title"
      footer={
        step === 2 ? (
          <div className="w-full flex items-center justify-between gap-3">
            <Button variant="secondary" size="sm" onClick={() => setStep(1)} disabled={generating}>
              Back
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={generating}
              disabled={selectedLogIds.length === 0}
              onClick={handleGenerateInvoice}
            >
              {`Generate Invoice (${formatCurrency(previewFinalTotalMinor)})`}
            </Button>
          </div>
        ) : (
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
        )
      }
    >
      <div className="space-y-4">
        {wizardError && (
          <div className="ff-animate-in p-3 bg-[var(--ff-danger-bg)] border border-[var(--ff-danger-border)] text-[var(--ff-danger)] rounded-xl text-xs font-medium">
            {wizardError}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
        {step === 1 && (
          <motion.div
            key="wizard-step-1"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.18, ease: EASE_SMOOTH }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[var(--ff-cloud)] border border-[var(--ff-border)]">
              <Input
                id="wizard-s1-start"
                label="Start date (optional)"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <Input
                id="wizard-s1-end"
                label="End date (optional)"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--ff-graphite-muted)]">
                Select a client to load eligible unbilled logs:
              </p>

              <div className="space-y-2">
                {clients.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() => handleContinueFromStep1(c.id)}
                    className="w-full text-left p-3.5 bg-[var(--ff-surface)] border border-[var(--ff-border)] hover:border-[var(--ff-coral)] hover:bg-[var(--ff-coral-tint)]/45 rounded-xl cursor-pointer transition-colors flex justify-between items-center gap-3"
                  >
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-[var(--ff-graphite)] truncate">
                        {c.name}
                      </h4>
                      <span className="text-xs text-[var(--ff-graphite-muted)] font-mono-num">
                        {formatCurrency(c.hourly_rate_minor, c.currency)}/hr • {c.contact}
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--ff-graphite-subtle)] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="wizard-step-2"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 14 }}
            transition={{ duration: 0.18, ease: EASE_SMOOTH }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[var(--ff-cloud)] border border-[var(--ff-border)]">
              <Input
                id="wizard-start-date"
                label="Start date filter"
                type="date"
                value={startDate}
                onChange={(e) => handleApplyDateFilter(e.target.value, endDate)}
              />
              <Input
                id="wizard-end-date"
                label="End date filter"
                type="date"
                value={endDate}
                onChange={(e) => handleApplyDateFilter(startDate, e.target.value)}
              />
            </div>

            <div className="flex flex-wrap justify-between items-center gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[var(--ff-graphite)] font-mono-num">
                  Unbilled logs ({selectedLogIds.length}/{unbilledLogs.length})
                </span>
                {unbilledLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={handleToggleAllLogs}
                    className="text-xs font-semibold text-[var(--ff-coral-text)] hover:underline cursor-pointer"
                  >
                    {selectedLogIds.length === unbilledLogs.length ? 'Clear all' : 'Select all'}
                  </button>
                )}
              </div>
              <span className="text-xs font-semibold text-[var(--ff-graphite-muted)] font-mono-num">
                Billable: {(selectedTotalSeconds / 3600).toFixed(2)} hrs
              </span>
            </div>

            {loadingUnbilled ? (
              <Skeleton className="h-32 w-full rounded-xl" />
            ) : unbilledLogs.length === 0 ? (
              <div className="p-6 bg-[var(--ff-cloud)] border border-dashed border-[var(--ff-border-strong)] rounded-xl text-center text-xs text-[var(--ff-graphite-muted)]">
                No eligible unbilled time logs found for this client and date range.
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto border border-[var(--ff-border)] rounded-xl divide-y divide-[var(--ff-border)] text-xs bg-[var(--ff-surface)]">
                {unbilledLogs.map((log) => {
                  const isSelected = selectedLogIds.includes(log.id);
                  return (
                    <div
                      key={log.id}
                      onClick={() => handleToggleLog(log.id)}
                      className={`p-3 flex items-center justify-between cursor-pointer transition-colors gap-3 ${
                        isSelected
                          ? 'bg-[var(--ff-coral-tint)]/75'
                          : 'hover:bg-[var(--ff-cloud)]/55'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          id={`wizard-log-${log.id}`}
                          name={`wizardLog_${log.id}`}
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
                          aria-label={`Select ${log.project_title} log`}
                          className="rounded accent-[var(--ff-coral)] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--ff-graphite)] truncate">
                            {log.project_title}
                          </p>
                          <span className="text-[11px] text-[var(--ff-graphite-muted)] block truncate">
                            {log.workDate} • {log.description || 'Work session'}
                          </span>
                        </div>
                      </div>

                      <div className="text-right font-mono-num shrink-0">
                        <div className="font-bold text-[var(--ff-graphite)]">
                          {formatCurrency(log.billableAmountMinor)}
                        </div>
                        <div className="text-[11px] text-[var(--ff-graphite-subtle)]">
                          {log.durationHours}h @ {formatCurrency(log.hourly_rate_minor)}/hr
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                id="wizard-due-date"
                label="Due date"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
              <Input
                id="wizard-discount"
                label="Discount ($)"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={discountDollars}
                onChange={(e) => setDiscountDollars(e.target.value)}
              />
              <Input
                id="wizard-tax"
                label="Tax rate (%)"
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={taxRatePct}
                onChange={(e) => setTaxRatePct(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                id="wizard-business"
                label="Business name (optional)"
                placeholder="e.g. Mercer Design LLC"
                value={sellerBusiness}
                onChange={(e) => setSellerBusiness(e.target.value)}
              />
              <Input
                id="wizard-payment-inst"
                label="Payment terms (optional)"
                placeholder="e.g. Wire / ACH Net 14"
                value={paymentInstructions}
                onChange={(e) => setPaymentInstructions(e.target.value)}
              />
            </div>

            <Input
              id="wizard-notes"
              label="Invoice note (optional)"
              placeholder="Thank you for your business."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

            <div className="p-4 rounded-xl bg-[var(--ff-cloud)] border border-[var(--ff-border)] space-y-1.5 text-xs font-mono-num">
              <div className="flex justify-between text-[var(--ff-graphite-muted)]">
                <span>Subtotal ({(selectedTotalSeconds / 3600).toFixed(2)} hrs)</span>
                <span>{formatCurrency(selectedSubtotalMinor)}</span>
              </div>
              {previewDiscountMinor > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>-{formatCurrency(previewDiscountMinor)}</span>
                </div>
              )}
              {previewTaxMinor > 0 && (
                <div className="flex justify-between text-[var(--ff-graphite-muted)]">
                  <span>Estimated Tax</span>
                  <span>{formatCurrency(previewTaxMinor)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[var(--ff-border)] font-bold text-sm text-[var(--ff-graphite)]">
                <span>Invoice Total</span>
                <span className="text-[var(--ff-coral-text)]">
                  {formatCurrency(previewFinalTotalMinor)}
                </span>
              </div>
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </div>
    </Modal>
  );
}
