import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Clock, Play, Plus, Trash2 } from 'lucide-react';
import { apiRequest, formatCurrency } from '../services/api';
import { useToast } from '../context/useToast';
import { ConfirmModal } from '../components/FeedbackUI';
import Stopwatch from '../components/Stopwatch';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  StaggerGroup,
  StaggerItem,
} from '../components/ui';

export default function TimeTracking({ refreshTrigger = 0, onTimerStopped }) {
  const { toastSuccess, toastError } = useToast();
  const [timeLogs, setTimeLogs] = useState([]);
  const [projects, setProjects] = useState([]);
  const [activeTimer, setActiveTimer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [billingFilter, setBillingFilter] = useState('ALL');
  const [projectFilter, setProjectFilter] = useState('ALL');

  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState(() => ({
    projectId: '',
    durationHours: '',
    startedAt: new Date().toISOString().split('T')[0],
    description: '',
  }));
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    const [logsData, projData, activeData] = await Promise.all([
      apiRequest('/time-logs'),
      apiRequest('/projects'),
      apiRequest('/time-logs/active').catch(() => null),
    ]);
    return {
      logsData: Array.isArray(logsData) ? logsData : [],
      projData: Array.isArray(projData) ? projData : [],
      activeData: activeData || null,
    };
  }, []);

  const refreshLogs = useCallback(async () => {
    try {
      const { logsData, projData, activeData } = await loadData();
      setTimeLogs(logsData);
      setProjects(projData);
      setActiveTimer(activeData);
    } catch (err) {
      toastError(err.message || 'Failed to load time tracking data.');
    }
  }, [loadData, toastError]);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        setLoading(true);
        const { logsData, projData, activeData } = await loadData();
        if (cancelled) return;
        setTimeLogs(logsData);
        setProjects(projData);
        setActiveTimer(activeData);
        if (projData.length > 0) {
          setFormData((prev) => ({ ...prev, projectId: prev.projectId || projData[0].id }));
        }
      } catch (err) {
        if (!cancelled) toastError(err.message || 'Failed to load time tracking data.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();

    const onSync = () => {
      refreshLogs();
    };
    window.addEventListener('ff:time-logs-changed', onSync);
    return () => {
      cancelled = true;
      window.removeEventListener('ff:time-logs-changed', onSync);
    };
  }, [loadData, refreshLogs, refreshTrigger, toastError]);

  const handleManualEntry = async (e) => {
    e.preventDefault();
    setFormError(null);

    const hours = parseFloat(formData.durationHours);
    if (isNaN(hours) || hours <= 0) {
      setFormError('Please enter a valid positive duration in hours.');
      return;
    }

    try {
      setSaving(true);
      await apiRequest('/time-logs/manual', {
        method: 'POST',
        body: JSON.stringify({
          projectId: formData.projectId,
          durationHours: hours,
          startedAt: formData.startedAt,
          description: formData.description,
        }),
      });

      toastSuccess('Time entry saved and hourly rate snapshotted.');
      setShowModal(false);
      setFormData((prev) => ({ ...prev, durationHours: '', description: '' }));
      await refreshLogs();
      window.dispatchEvent(new CustomEvent('ff:time-logs-changed'));
    } catch (err) {
      setFormError(err.message || 'Failed to save time log.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await apiRequest(`/time-logs/${deleteTarget.id}`, { method: 'DELETE' });
      toastSuccess('Unbilled time log deleted.');
      setDeleteTarget(null);
      await refreshLogs();
      window.dispatchEvent(new CustomEvent('ff:time-logs-changed'));
    } catch (err) {
      toastError(err.message || 'Failed to delete time log.');
    } finally {
      setDeleting(false);
    }
  };

  const totalSeconds = useMemo(
    () => timeLogs.reduce((sum, log) => sum + (log.duration_seconds || 0), 0),
    [timeLogs]
  );
  const totalBillableMinor = useMemo(
    () => timeLogs.reduce((sum, log) => sum + (log.billableAmountMinor || 0), 0),
    [timeLogs]
  );
  const unbilledCount = useMemo(
    () => timeLogs.filter((log) => !log.invoice_id && log.ended_at).length,
    [timeLogs]
  );

  const filteredLogs = useMemo(() => {
    return timeLogs.filter((log) => {
      const matchesProject = projectFilter === 'ALL' || log.project_id === projectFilter;
      if (!matchesProject) return false;
      if (billingFilter === 'UNBILLED') return !log.invoice_id && Boolean(log.ended_at);
      if (billingFilter === 'BILLED') return Boolean(log.invoice_id);
      return true;
    });
  }, [timeLogs, billingFilter, projectFilter]);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageHeader
        eyebrow="Time Ledger"
        title="Time Tracking"
        description="Capture live work sessions with the stopwatch or log manual hours with snapshotted rates."
        actions={
          <>
            <Stopwatch refreshTrigger={refreshTrigger} onTimerStopped={onTimerStopped} />
            <Button
              variant="primary"
              size="md"
              icon={Plus}
              disabled={projects.length === 0}
              onClick={() => {
                setFormError(null);
                setShowModal(true);
              }}
            >
              Manual Entry
            </Button>
          </>
        }
      />

      {/* Active Session Indicator */}
      {activeTimer && (
        <div className="p-4 rounded-2xl bg-[var(--ff-coral-tint)] border border-[var(--ff-peach-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="relative flex h-3 w-3 shrink-0" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--ff-coral)] opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-[var(--ff-coral-active)]" />
            </span>
            <div>
              <p className="text-xs font-semibold text-[var(--ff-graphite)]">
                Live timer running for{' '}
                <span className="font-bold">{activeTimer.project_title || 'Active Project'}</span>
              </p>
              <p className="text-[11px] text-[var(--ff-graphite-muted)] mt-0.5">
                Persisted cleanly across page navigation and reloads.
              </p>
            </div>
          </div>
          <Badge variant="coral" icon={Play}>
            Recording live
          </Badge>
        </div>
      )}

      {/* Summary KPIs */}
      <StaggerGroup className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StaggerItem>
          <Card padding="md" className="h-full">
            <span className="text-xs font-semibold text-[var(--ff-graphite-muted)]">Total Logged</span>
            <div className="mt-2 font-mono-num text-2xl font-bold text-[var(--ff-graphite)]">
              {(totalSeconds / 3600).toFixed(2)} hrs
            </div>
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card padding="md" className="h-full">
            <span className="text-xs font-semibold text-[var(--ff-graphite-muted)]">
              Billable Value
            </span>
            <div className="mt-2 font-mono-num text-2xl font-bold text-[var(--ff-graphite)]">
              {formatCurrency(totalBillableMinor)}
            </div>
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card padding="md" className="h-full">
            <span className="text-xs font-semibold text-[var(--ff-graphite-muted)]">
              Unbilled Ready
            </span>
            <div className="mt-2 font-mono-num text-2xl font-bold text-[var(--ff-coral-text)]">
              {unbilledCount} logs
            </div>
          </Card>
        </StaggerItem>
      </StaggerGroup>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'ALL', label: `All (${timeLogs.length})` },
            { id: 'UNBILLED', label: `Unbilled (${unbilledCount})` },
            { id: 'BILLED', label: `Billed (${timeLogs.filter((l) => Boolean(l.invoice_id)).length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setBillingFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                billingFilter === tab.id
                  ? 'bg-[var(--ff-graphite)] text-[var(--ff-white)] border-[var(--ff-graphite)]'
                  : 'bg-[var(--ff-surface)] text-[var(--ff-graphite-muted)] border-[var(--ff-border)] hover:text-[var(--ff-graphite)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          id="timelogs-project-filter"
          name="timeLogsProjectFilter"
          aria-label="Filter time logs by project"
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="ff-input h-10 px-3 rounded-xl text-xs font-medium bg-[var(--ff-white)] w-full sm:w-56"
        >
          <option value="ALL">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </div>

      {/* Time Log Ledger */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-2xl" />
          ))}
        </div>
      ) : filteredLogs.length === 0 ? (
        <EmptyState
          icon={Clock}
          title={timeLogs.length === 0 ? 'No time logged yet' : 'No matching time logs'}
          description="Start the live stopwatch above or record a manual time entry."
          action={
            projects.length > 0 && (
              <Button variant="primary" size="sm" icon={Plus} onClick={() => setShowModal(true)}>
                Manual Entry
              </Button>
            )
          }
        />
      ) : (
        <>
          <Card padding="none" className="ff-animate-in hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[var(--ff-border)]">
                <thead className="bg-[var(--ff-surface-subtle)]">
                  <tr>
                    <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Project &amp; Date
                    </th>
                    <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Notes
                    </th>
                    <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Duration
                    </th>
                    <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                      Billable Value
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
                  {filteredLogs.map((log) => {
                    const dateStr = log.started_at
                      ? new Date(log.started_at).toLocaleDateString()
                      : 'N/A';
                    const isBilled = Boolean(log.invoice_id);
                    const isRunning = !log.ended_at;

                    return (
                      <tr key={log.id} className="hover:bg-[var(--ff-cloud)]/55 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-semibold text-[var(--ff-graphite)]">
                            {log.project_title}
                          </div>
                          <div className="text-xs text-[var(--ff-graphite-muted)] flex items-center gap-1 mt-0.5">
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span>
                              {dateStr} • {log.client_name}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-xs text-[var(--ff-graphite)] max-w-xs truncate">
                            {log.description || 'Logged session'}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap font-mono-num">
                          <div className="text-sm font-bold text-[var(--ff-graphite)]">
                            {log.durationHours} hrs
                          </div>
                          <div className="text-[11px] text-[var(--ff-graphite-subtle)]">
                            {Math.floor((log.duration_seconds || 0) / 60)} mins
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap font-mono-num">
                          <div className="text-xs font-bold text-[var(--ff-graphite)]">
                            {formatCurrency(log.billableAmountMinor)}
                          </div>
                          <div className="text-[11px] text-[var(--ff-graphite-subtle)]">
                            @{formatCurrency(log.hourly_rate_minor)}/hr
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {isRunning ? (
                            <Badge variant="warning" dot>
                              Running
                            </Badge>
                          ) : isBilled ? (
                            <Badge variant="neutral">
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>Billed</span>
                            </Badge>
                          ) : (
                            <Badge variant="coral" dot>
                              Unbilled
                            </Badge>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right">
                          {!isBilled && !isRunning && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(log)}
                              aria-label="Delete unbilled time log"
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile Stacked Cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredLogs.map((log) => {
              const dateStr = log.started_at
                ? new Date(log.started_at).toLocaleDateString()
                : 'N/A';
              const isBilled = Boolean(log.invoice_id);
              const isRunning = !log.ended_at;

              return (
                <Card key={log.id} padding="sm" className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[var(--ff-graphite)] truncate">
                        {log.project_title}
                      </h3>
                      <p className="text-xs text-[var(--ff-graphite-muted)] truncate">
                        {log.client_name} • {dateStr}
                      </p>
                    </div>
                    {isRunning ? (
                      <Badge variant="warning" dot>
                        Running
                      </Badge>
                    ) : isBilled ? (
                      <Badge variant="neutral">Billed</Badge>
                    ) : (
                      <Badge variant="coral" dot>
                        Unbilled
                      </Badge>
                    )}
                  </div>

                  {log.description && (
                    <p className="text-xs text-[var(--ff-graphite)]">{log.description}</p>
                  )}

                  <div className="pt-2.5 border-t border-[var(--ff-border)] flex items-center justify-between text-xs">
                    <div className="font-mono-num">
                      <span className="font-bold text-[var(--ff-graphite)]">
                        {log.durationHours}h
                      </span>
                      <span className="text-[var(--ff-graphite-muted)] ml-2">
                        ({formatCurrency(log.billableAmountMinor)})
                      </span>
                    </div>
                    {!isBilled && !isRunning && (
                      <Button
                        variant="ghost"
                        size="xs"
                        className="text-rose-600 hover:bg-rose-50"
                        onClick={() => setDeleteTarget(log)}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* Manual Time Entry Modal */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title="Manual Time Entry"
        description="Log completed work hours with the project client's hourly rate snapshotted."
        size="md"
        labelledBy="manual-time-title"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" form="manual-time-form" variant="primary" size="sm" loading={saving}>
              Save Entry
            </Button>
          </>
        }
      >
        <form id="manual-time-form" onSubmit={handleManualEntry} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-medium">
              {formError}
            </div>
          )}

          <Select
            id="manual-project"
            label="Project"
            required
            value={formData.projectId}
            onChange={(e) => setFormData({ ...formData, projectId: e.target.value })}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.client_name})
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              id="manual-hours"
              label="Duration (hours)"
              hint="e.g. 1.5 = 90 min"
              required
              type="number"
              step="0.25"
              min="0.05"
              placeholder="2.5"
              value={formData.durationHours}
              onChange={(e) => setFormData({ ...formData, durationHours: e.target.value })}
            />
            <Input
              id="manual-date"
              label="Date"
              required
              type="date"
              value={formData.startedAt}
              onChange={(e) => setFormData({ ...formData, startedAt: e.target.value })}
            />
          </div>

          <Input
            id="manual-description"
            label="Session notes"
            placeholder="e.g. Implemented client invoice PDF layout"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          />
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete unbilled time log?"
        message="This unbilled entry will be permanently removed from your project ledger."
        confirmLabel="Delete Entry"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
