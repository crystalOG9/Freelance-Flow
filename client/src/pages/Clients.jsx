import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  FolderKanban,
  Mail,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { apiRequest, formatCurrency } from '../services/api';
import { dollarsToMinor } from '../utils/money';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { ConfirmModal, ProUpgradeModal } from '../components/FeedbackUI';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
} from '../components/ui';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR'];

function getClientInitials(name) {
  const parts = String(name || 'CL').trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return String(name || 'CL').slice(0, 2).toUpperCase();
}

export default function Clients({ refreshTrigger = 0, onDataChanged }) {
  const { user, togglePlan } = useAuth();
  const { toastSuccess, toastError } = useToast();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 250);
  const [activityFilter, setActivityFilter] = useState('ALL');

  const [showModal, setShowModal] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    hourlyRateDollars: '',
    contact: '',
    currency: 'USD',
  });
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgrading, setUpgrading] = useState(false);

  const [selectedClientId, setSelectedClientId] = useState(null);
  const [clientDetail, setClientDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadClients = useCallback(() => apiRequest('/clients'), []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        setLoading(true);
        const data = await loadClients();
        if (!cancelled) setClients(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!cancelled) toastError(err.message || 'Failed to fetch clients.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [loadClients, refreshTrigger, toastError]);

  const openClientDrawer = useCallback(
    async (clientId) => {
      setSelectedClientId(clientId);
      setClientDetail(null);
      try {
        setDetailLoading(true);
        const detail = await apiRequest(`/clients/${clientId}`);
        setClientDetail(detail);
      } catch (err) {
        toastError(err.message || 'Failed to load client details.');
        setSelectedClientId(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [toastError]
  );

  const isFreePlan = user?.plan === 'FREE';
  const hasReachedLimit = isFreePlan && clients.length >= 2;

  const filteredClients = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return clients.filter((client) => {
      const matchesSearch =
        !q ||
        client.name?.toLowerCase().includes(q) ||
        client.contact?.toLowerCase().includes(q);
      const count = Number(client.project_count || 0);
      const matchesActivity =
        activityFilter === 'ALL' ||
        (activityFilter === 'WITH_PROJECTS' && count > 0) ||
        (activityFilter === 'NO_PROJECTS' && count === 0);
      return matchesSearch && matchesActivity;
    });
  }, [clients, debouncedSearch, activityFilter]);

  const openCreateModal = () => {
    if (hasReachedLimit) {
      setShowUpgradeModal(true);
      return;
    }
    setEditingClient(null);
    setFormError(null);
    setFormData({ name: '', hourlyRateDollars: '', contact: '', currency: 'USD' });
    setShowModal(true);
  };

  const openEditModal = (client) => {
    setEditingClient(client);
    setFormError(null);
    setFormData({
      name: client.name,
      hourlyRateDollars: (client.hourly_rate_minor / 100).toFixed(2),
      contact: client.contact,
      currency: client.currency || 'USD',
    });
    setShowModal(true);
  };

  const handleSaveClient = async (e) => {
    e.preventDefault();
    setFormError(null);

    const rateInCents = dollarsToMinor(formData.hourlyRateDollars);
    if (rateInCents === null) {
      setFormError('Please enter a valid non-negative rate (e.g. 75.00).');
      return;
    }

    try {
      setSaving(true);
      if (editingClient) {
        await apiRequest(`/clients/${editingClient.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: formData.name,
            hourlyRateMinor: rateInCents,
            contact: formData.contact,
            currency: formData.currency,
          }),
        });
        toastSuccess('Client updated. Past time logs preserve their snapshotted rate.');
        if (selectedClientId === editingClient.id) {
          openClientDrawer(editingClient.id);
        }
      } else {
        await apiRequest('/clients', {
          method: 'POST',
          body: JSON.stringify({
            name: formData.name,
            hourlyRateMinor: rateInCents,
            contact: formData.contact,
            currency: formData.currency,
          }),
        });
        toastSuccess('Client added successfully.');
      }

      setShowModal(false);
      setEditingClient(null);
      setFormData({ name: '', hourlyRateDollars: '', contact: '', currency: 'USD' });
      const updated = await loadClients();
      setClients(Array.isArray(updated) ? updated : []);
      onDataChanged?.();
    } catch (err) {
      if (err.code === 'TIER_LIMIT_REACHED') {
        setShowModal(false);
        setShowUpgradeModal(true);
      } else {
        setFormError(err.message || 'Failed to save client.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await apiRequest(`/clients/${deleteTarget.id}`, { method: 'DELETE' });
      toastSuccess(`Deleted client ${deleteTarget.name}.`);
      if (selectedClientId === deleteTarget.id) {
        setSelectedClientId(null);
        setClientDetail(null);
      }
      setDeleteTarget(null);
      const updated = await loadClients();
      setClients(Array.isArray(updated) ? updated : []);
      onDataChanged?.();
    } catch (err) {
      toastError(err.message || 'Failed to delete client.');
    } finally {
      setDeleting(false);
    }
  };

  const handleUpgradeToPro = async () => {
    try {
      setUpgrading(true);
      const updatedUser = await togglePlan();
      if (updatedUser?.plan === 'PRO') {
        setShowUpgradeModal(false);
        toastSuccess('Upgraded to Pro plan. You can now add unlimited clients.');
      }
    } finally {
      setUpgrading(false);
    }
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageHeader
        eyebrow="CRM Directory"
        title="Clients"
        description="Manage client accounts, contact details, default billing rates, and linked projects."
        actions={
          <Button
            variant={hasReachedLimit ? 'dark' : 'primary'}
            size="md"
            icon={Plus}
            onClick={openCreateModal}
          >
            {hasReachedLimit ? 'Upgrade for More Clients' : 'Add Client'}
          </Button>
        }
      />

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="w-full sm:max-w-xs">
          <Input
            id="client-search"
            type="search"
            leftIcon={Search}
            placeholder="Search clients or contacts..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search clients"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'ALL', label: `All (${clients.length})` },
            {
              id: 'WITH_PROJECTS',
              label: `Active (${clients.filter((c) => Number(c.project_count || 0) > 0).length})`,
            },
            {
              id: 'NO_PROJECTS',
              label: `No Projects (${clients.filter((c) => Number(c.project_count || 0) === 0).length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActivityFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                activityFilter === tab.id
                  ? 'bg-[var(--ff-graphite)] text-[var(--ff-white)] border-[var(--ff-graphite)]'
                  : 'bg-[var(--ff-surface)] text-[var(--ff-graphite-muted)] border-[var(--ff-border)] hover:text-[var(--ff-graphite)] hover:border-[var(--ff-border-strong)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Client Listing */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-2xl" />
          ))}
        </div>
      ) : filteredClients.length === 0 ? (
        <EmptyState
          icon={Users}
          title={clients.length === 0 ? 'No clients yet' : 'No matching clients'}
          description={
            clients.length === 0
              ? 'Add your first client account to create projects, track billable hours, and issue invoices.'
              : 'Try adjusting your search term or activity filter.'
          }
          action={
            clients.length === 0 ? (
              <Button variant="primary" size="sm" icon={Plus} onClick={openCreateModal}>
                Add Client
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setActivityFilter('ALL');
                }}
              >
                Reset Filters
              </Button>
            )
          }
        />
      ) : (
        <>
          {/* Desktop Attio-style Table */}
          <Card padding="none" className="ff-animate-in hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[var(--ff-border)]">
                <thead className="bg-[var(--ff-surface-subtle)]">
                  <tr>
                    <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Client
                    </th>
                    <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Contact
                    </th>
                    <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Default Rate
                    </th>
                    <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Projects
                    </th>
                    <th className="px-6 py-3.5 text-right text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ff-border)] bg-[var(--ff-surface)]">
                  {filteredClients.map((client) => (
                    <tr
                      key={client.id}
                      onClick={() => openClientDrawer(client.id)}
                      className="hover:bg-[var(--ff-cloud)]/65 transition-colors cursor-pointer group"
                    >
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-[var(--ff-coral-tint)] border border-[var(--ff-peach-border)] text-[var(--ff-coral-text)] flex items-center justify-center text-xs font-bold shrink-0">
                            {getClientInitials(client.name)}
                          </div>
                          <div>
                            <div className="text-sm font-semibold text-[var(--ff-graphite)] group-hover:text-[var(--ff-coral-text)] transition-colors">
                              {client.name}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-xs text-[var(--ff-graphite-muted)]">
                          <Mail className="w-3.5 h-3.5 text-[var(--ff-graphite-subtle)] shrink-0" />
                          <span className="truncate max-w-[220px]">{client.contact}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="font-mono-num text-xs font-bold text-[var(--ff-graphite)]">
                          {formatCurrency(client.hourly_rate_minor, client.currency)}/hr
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <Badge variant={Number(client.project_count || 0) > 0 ? 'coral' : 'neutral'}>
                          {Number(client.project_count || 0)}{' '}
                          {Number(client.project_count || 0) === 1 ? 'project' : 'projects'}
                        </Badge>
                      </td>
                      <td
                        className="px-6 py-4 whitespace-nowrap text-right space-x-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openEditModal(client)}
                          className="p-1.5 rounded-lg text-[var(--ff-graphite-muted)] hover:text-[var(--ff-graphite)] hover:bg-[var(--ff-cloud-muted)] transition-colors cursor-pointer"
                          aria-label={`Edit ${client.name}`}
                          title="Edit client"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(client)}
                          className="p-1.5 rounded-lg text-[var(--ff-danger)] hover:bg-[var(--ff-danger-bg)] transition-colors cursor-pointer"
                          aria-label={`Delete ${client.name}`}
                          title="Delete client"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile Stacked Cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredClients.map((client) => (
              <Card
                key={client.id}
                padding="sm"
                interactive
                onClick={() => openClientDrawer(client.id)}
                className="space-y-3 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[var(--ff-coral-tint)] border border-[var(--ff-peach-border)] text-[var(--ff-coral-text)] flex items-center justify-center text-xs font-bold shrink-0">
                      {getClientInitials(client.name)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[var(--ff-graphite)] truncate">
                        {client.name}
                      </h3>
                      <p className="text-xs text-[var(--ff-graphite-muted)] truncate flex items-center gap-1 mt-0.5">
                        <Mail className="w-3 h-3 shrink-0" />
                        <span className="truncate">{client.contact}</span>
                      </p>
                    </div>
                  </div>
                  <Badge variant="neutral">{client.project_count || 0} proj</Badge>
                </div>

                <div className="pt-2.5 border-t border-[var(--ff-border)] flex items-center justify-between">
                  <span className="font-mono-num text-xs font-bold text-[var(--ff-graphite)]">
                    {formatCurrency(client.hourly_rate_minor, client.currency)}/hr
                  </span>
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="xs" onClick={() => openEditModal(client)}>
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                      onClick={() => setDeleteTarget(client)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Client Detail Drawer */}
      <Drawer
        open={Boolean(selectedClientId)}
        onClose={() => {
          setSelectedClientId(null);
          setClientDetail(null);
        }}
        title={clientDetail?.name || 'Client Details'}
        subtitle={clientDetail?.contact || ''}
        badge={
          clientDetail ? (
            <Badge variant="coral">
              {formatCurrency(clientDetail.hourly_rate_minor, clientDetail.currency)}/hr
            </Badge>
          ) : null
        }
        footer={
          clientDetail && (
            <>
              <Button
                variant="danger-outline"
                size="sm"
                icon={Trash2}
                onClick={() => setDeleteTarget(clientDetail)}
              >
                Delete
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={Pencil}
                onClick={() => openEditModal(clientDetail)}
              >
                Edit Client
              </Button>
            </>
          )
        }
      >
        {detailLoading || !clientDetail ? (
          <div className="space-y-4">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[var(--ff-cloud)] border border-[var(--ff-border)]">
                <div className="text-xs font-medium text-[var(--ff-graphite-muted)]">
                  Billing Rate
                </div>
                <div className="mt-1 font-mono-num text-base font-bold text-[var(--ff-graphite)]">
                  {formatCurrency(clientDetail.hourly_rate_minor, clientDetail.currency)}/hr
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--ff-cloud)] border border-[var(--ff-border)]">
                <div className="text-xs font-medium text-[var(--ff-graphite-muted)]">
                  Currency
                </div>
                <div className="mt-1 font-mono-num text-base font-bold text-[var(--ff-graphite)]">
                  {clientDetail.currency || 'USD'}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ff-graphite-muted)]">
                <Building2 className="w-3.5 h-3.5" />
                <span>Account Contact</span>
              </div>
              <div className="p-3.5 rounded-xl border border-[var(--ff-border)] bg-[var(--ff-surface-subtle)] text-sm font-medium text-[var(--ff-graphite)] flex items-center gap-2">
                <Mail className="w-4 h-4 text-[var(--ff-coral-text)] shrink-0" />
                <span className="break-all">{clientDetail.contact}</span>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ff-graphite-muted)]">
                  <FolderKanban className="w-3.5 h-3.5" />
                  <span>Linked Projects ({clientDetail.projects?.length || 0})</span>
                </div>
              </div>

              {!clientDetail.projects?.length ? (
                <div className="p-5 rounded-xl border border-dashed border-[var(--ff-border-strong)] text-center text-xs text-[var(--ff-graphite-muted)]">
                  No projects linked to this client yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {clientDetail.projects.map((proj) => (
                    <div
                      key={proj.id}
                      className="p-3.5 rounded-xl border border-[var(--ff-border)] bg-[var(--ff-surface)] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--ff-graphite)] truncate">
                          {proj.title}
                        </div>
                        <div className="text-xs text-[var(--ff-graphite-muted)] font-mono-num mt-0.5">
                          Budget {formatCurrency(proj.budget_minor, proj.currency || clientDetail.currency)}
                        </div>
                      </div>
                      <Badge variant={proj.status === 'ACTIVE' ? 'success' : 'neutral'} dot>
                        {proj.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Add / Edit Client Modal */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editingClient ? 'Edit Client' : 'Add Client'}
        description="Configure billing contact and default rate snapshot for this account."
        size="md"
        labelledBy="client-modal-title"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" form="client-form" variant="primary" size="sm" loading={saving}>
              {editingClient ? 'Save Changes' : 'Save Client'}
            </Button>
          </>
        }
      >
        <form id="client-form" onSubmit={handleSaveClient} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-medium">
              {formError}
            </div>
          )}

          <Input
            id="client-name"
            label="Client name"
            required
            placeholder="e.g. Acme Studio"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          />

          <Input
            id="client-contact"
            label="Contact email or phone"
            required
            placeholder="billing@acme.com"
            value={formData.contact}
            onChange={(e) => setFormData({ ...formData, contact: e.target.value })}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              id="client-rate"
              label="Hourly rate"
              required
              type="number"
              step="0.01"
              min="0"
              placeholder="75.00"
              className="sm:col-span-2"
              value={formData.hourlyRateDollars}
              onChange={(e) => setFormData({ ...formData, hourlyRateDollars: e.target.value })}
            />
            <Select
              id="client-currency"
              label="Currency"
              value={formData.currency}
              onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
            >
              {CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </Select>
          </div>

          <p className="text-xs text-[var(--ff-graphite-muted)] leading-relaxed">
            Rates are stored in integer minor units. Existing time logs retain their snapshotted rate.
          </p>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete client?"
        message={`Deleting ${deleteTarget?.name || 'this client'} removes linked projects and unbilled logs unless blocked by issued invoices.`}
        confirmLabel="Delete Client"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <ProUpgradeModal
        open={showUpgradeModal}
        reason="Free tier accounts are limited to 2 active clients."
        upgrading={upgrading}
        onClose={() => setShowUpgradeModal(false)}
        onUpgrade={handleUpgradeToPro}
      />
    </div>
  );
}
