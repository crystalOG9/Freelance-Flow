import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, DollarSign, Plus } from 'lucide-react';
import { apiRequest, downloadProtectedPdf, formatCurrency } from '../services/api';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { useDebounce } from '../hooks/useDebounce';
import MetricCard from '../components/MetricCard';
import RevenueChart from '../components/RevenueChart';
import { ConfirmModal, ProUpgradeModal } from '../components/FeedbackUI';
import InvoiceTable from '../components/invoices/InvoiceTable';
import InvoiceDetailModal from '../components/invoices/InvoiceDetailModal';
import InvoiceWizardModal from '../components/invoices/InvoiceWizardModal';
import { getStatusMeta } from '../components/invoices/invoiceStatus';
import { Button, FadeIn, PageHeader, StaggerGroup, StaggerItem } from '../components/ui';

export default function Invoices({
  refreshTrigger = 0,
  initialInvoiceId = null,
  onInvoiceRouteChange,
}) {
  const { user, togglePlan } = useAuth();
  const { toastSuccess, toastError } = useToast();

  const [invoices, setInvoices] = useState([]);
  const [clients, setClients] = useState([]);
  const [revenueData, setRevenueData] = useState([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 280);

  const [showWizard, setShowWizard] = useState(false);
  const [wizardInstanceKey, setWizardInstanceKey] = useState(0);
  const [viewInvoice, setViewInvoice] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [voidTarget, setVoidTarget] = useState(null);
  const [voiding, setVoiding] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgrading, setUpgrading] = useState(false);

  const loadMetadata = useCallback(async () => {
    const [clientData, revData] = await Promise.all([
      apiRequest('/clients'),
      apiRequest('/invoices/analytics/revenue'),
    ]);
    return {
      clientData: Array.isArray(clientData) ? clientData : [],
      revData: Array.isArray(revData) ? revData : [],
    };
  }, []);

  const loadInvoicesOnly = useCallback(async (statusVal, searchVal) => {
    const params = new URLSearchParams();
    if (statusVal && statusVal !== 'ALL') params.set('status', statusVal);
    if (searchVal && searchVal.trim()) params.set('search', searchVal.trim());
    const qs = params.toString();
    const res = await apiRequest(`/invoices${qs ? `?${qs}` : ''}`);
    return Array.isArray(res) ? res : [];
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function syncMeta() {
      try {
        const { clientData, revData } = await loadMetadata();
        if (cancelled) return;
        setClients(clientData);
        setRevenueData(revData);
      } catch (err) {
        if (!cancelled) toastError(err.message || 'Failed to load billing summary.');
      }
    }
    syncMeta();
    return () => {
      cancelled = true;
    };
  }, [loadMetadata, refreshTrigger, toastError]);

  useEffect(() => {
    let cancelled = false;
    async function syncList() {
      try {
        setLoading(true);
        const invData = await loadInvoicesOnly(statusFilter, debouncedSearch);
        if (!cancelled) setInvoices(invData);
      } catch (err) {
        if (!cancelled) toastError(err.message || 'Failed to load invoices.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    syncList();
    return () => {
      cancelled = true;
    };
  }, [loadInvoicesOnly, refreshTrigger, statusFilter, debouncedSearch, toastError]);

  useEffect(() => {
    if (!initialInvoiceId) return undefined;
    let cancelled = false;
    async function openDeepLinkedInvoice() {
      try {
        const detail = await apiRequest(`/invoices/${initialInvoiceId}`);
        if (!cancelled) setViewInvoice(detail);
      } catch (err) {
        if (!cancelled) {
          toastError(err.message || 'Requested invoice could not be found.');
          onInvoiceRouteChange?.(null);
        }
      }
    }
    openDeepLinkedInvoice();
    return () => {
      cancelled = true;
    };
  }, [initialInvoiceId, onInvoiceRouteChange, toastError]);

  const openWizard = () => {
    setWizardInstanceKey((prev) => prev + 1);
    setShowWizard(true);
  };

  const handleCloseDetails = () => {
    setViewInvoice(null);
    onInvoiceRouteChange?.(null);
  };

  const handleOpenDetails = async (invoiceId) => {
    try {
      const detail = await apiRequest(`/invoices/${invoiceId}`);
      setViewInvoice(detail);
      onInvoiceRouteChange?.(detail.id);
    } catch (err) {
      toastError(err.message || 'Failed to load invoice details.');
    }
  };

  const refreshAllAfterMutation = async () => {
    const [invData, meta] = await Promise.all([
      loadInvoicesOnly(statusFilter, debouncedSearch),
      loadMetadata(),
    ]);
    setInvoices(invData);
    setClients(meta.clientData);
    setRevenueData(meta.revData);
  };

  const handleInvoiceCreated = async (created) => {
    toastSuccess(`Generated ${created.invoice_number} and marked selected logs as billed.`);
    setShowWizard(false);
    await refreshAllAfterMutation();
    window.dispatchEvent(new CustomEvent('ff:time-logs-changed'));
    setViewInvoice(created);
    onInvoiceRouteChange?.(created.id);
  };

  const handleStatusChange = async (invoiceId, status, extra = {}) => {
    try {
      const updatedDetail = await apiRequest(`/invoices/${invoiceId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, ...extra }),
      });
      toastSuccess(`Invoice marked ${getStatusMeta(status).label}.`);
      await refreshAllAfterMutation();
      if (viewInvoice && viewInvoice.id === invoiceId) {
        setViewInvoice(updatedDetail);
      }
      return true;
    } catch (err) {
      toastError(err.message || 'Failed to update payment status.');
      return false;
    }
  };

  const handleConfirmVoid = async () => {
    if (!voidTarget) return;
    try {
      setVoiding(true);
      await handleStatusChange(voidTarget.id, 'VOID');
      setVoidTarget(null);
    } finally {
      setVoiding(false);
    }
  };

  const handleDownloadPdf = async (invoice) => {
    if (user?.plan !== 'PRO') {
      setShowUpgradeModal(true);
      return;
    }
    try {
      setDownloadingId(invoice.id);
      await downloadProtectedPdf(
        `/invoices/${invoice.id}/pdf`,
        `${invoice.invoice_number || 'invoice'}.pdf`
      );
      toastSuccess(`Downloaded ${invoice.invoice_number}.pdf.`);
    } catch (err) {
      if (err.code === 'PRO_REQUIRED') {
        setShowUpgradeModal(true);
      } else {
        toastError(err.message || 'Could not download invoice PDF.');
      }
    } finally {
      setDownloadingId(null);
    }
  };

  const handleUpgradeToPro = async () => {
    try {
      setUpgrading(true);
      const updatedUser = await togglePlan();
      if (updatedUser?.plan === 'PRO') {
        setShowUpgradeModal(false);
        toastSuccess('Upgraded to Pro plan. PDF invoice exports are now unlocked.');
      } else {
        toastError('Plan upgrade unavailable in this environment.');
      }
    } finally {
      setUpgrading(false);
    }
  };

  const totalInvoicedMinor = revenueData.reduce((sum, r) => sum + (r.invoicedMinor || 0), 0);
  const totalPaidMinor = revenueData.reduce((sum, r) => sum + (r.paidMinor || 0), 0);
  const totalOutstandingMinor = revenueData.reduce((sum, r) => sum + (r.outstandingMinor || 0), 0);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageHeader
        eyebrow="Billing & Revenue"
        title="Invoices & Financials"
        description="Lock unbilled hours into immutable invoices, track partial payments, and export PDFs."
        actions={
          <Button
            variant="primary"
            size="md"
            icon={Plus}
            disabled={clients.length === 0}
            onClick={openWizard}
          >
            Create Invoice
          </Button>
        }
      />

      <StaggerGroup className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StaggerItem>
          <MetricCard
            title="Total Invoiced"
            value={formatCurrency(totalInvoicedMinor)}
            subtitle="Excluding voided statements"
            icon={DollarSign}
          />
        </StaggerItem>
        <StaggerItem>
          <MetricCard
            title="Collected / Paid"
            value={formatCurrency(totalPaidMinor)}
            subtitle="Settled and partial payments"
            icon={CheckCircle2}
          />
        </StaggerItem>
        <StaggerItem>
          <MetricCard
            title="Outstanding Balance"
            value={formatCurrency(totalOutstandingMinor)}
            subtitle="Open client receivables"
            icon={Clock}
          />
        </StaggerItem>
      </StaggerGroup>

      <FadeIn delay={0.08}>
        <RevenueChart
          data={revenueData}
          title="Monthly Revenue vs. Outstanding Receivables"
          height={255}
          emptyActionLabel={clients.length > 0 ? 'Create First Invoice' : undefined}
          onEmptyAction={clients.length > 0 ? openWizard : undefined}
        />
      </FadeIn>

      <FadeIn delay={0.12}>
        <InvoiceTable
          invoices={invoices}
          loading={loading}
          clientsCount={clients.length}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          userPlan={user?.plan}
          downloadingId={downloadingId}
          onOpenWizard={openWizard}
          onViewInvoice={handleOpenDetails}
          onDownloadPdf={handleDownloadPdf}
        />
      </FadeIn>

      <InvoiceDetailModal
        invoice={viewInvoice}
        userPlan={user?.plan}
        downloadingId={downloadingId}
        onClose={handleCloseDetails}
        onStatusChange={handleStatusChange}
        onRequestVoid={setVoidTarget}
        onDownloadPdf={handleDownloadPdf}
      />

      <InvoiceWizardModal
        key={wizardInstanceKey}
        open={showWizard}
        clients={clients}
        onClose={() => setShowWizard(false)}
        onCreated={handleInvoiceCreated}
      />

      <ConfirmModal
        open={Boolean(voidTarget)}
        title="Void this invoice?"
        message={`Voiding ${voidTarget?.invoice_number || 'this invoice'} excludes it from revenue totals and locks edits.`}
        confirmLabel="Void Invoice"
        loading={voiding}
        onCancel={() => setVoidTarget(null)}
        onConfirm={handleConfirmVoid}
      />

      <ProUpgradeModal
        open={showUpgradeModal}
        reason="Free tier accounts cannot download PDF invoices. Upgrade to Pro to unlock formatted FreelanceFlow PDF exports."
        upgrading={upgrading}
        onClose={() => setShowUpgradeModal(false)}
        onUpgrade={handleUpgradeToPro}
      />
    </div>
  );
}
