import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  DollarSign,
  FileText,
  FolderKanban,
  Plus,
} from 'lucide-react';
import MetricCard from '../components/MetricCard';
import RevenueChart from '../components/RevenueChart';
import {
  Badge,
  Button,
  Card,
  DashboardSkeleton,
  EmptyState,
  FadeIn,
  StaggerGroup,
  StaggerItem,
} from '../components/ui';
import { apiRequest, formatCurrency } from '../services/api';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';

function formatHoursShort(seconds) {
  const hrs = (Number(seconds || 0) / 3600).toFixed(1);
  return `${hrs}h`;
}

export default function Dashboard({
  refreshTrigger = 0,
  setActiveTab,
  onOpenProject,
  onOpenInvoice,
  onDataChanged,
}) {
  const { user } = useAuth();
  const { toastSuccess, toastError } = useToast();
  const [metrics, setMetrics] = useState(null);
  const [revenueData, setRevenueData] = useState([]);
  const [recentLogs, setRecentLogs] = useState([]);
  const [recentInvoices, setRecentInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const loadDashboardData = useCallback(async () => {
    const [dashData, revData, logsData, invData] = await Promise.all([
      apiRequest('/dashboard'),
      apiRequest('/invoices/analytics/revenue'),
      apiRequest('/time-logs').catch(() => []),
      apiRequest('/invoices').catch(() => []),
    ]);
    return {
      dashData,
      revData: Array.isArray(revData) ? revData : [],
      logsData: Array.isArray(logsData) ? logsData : [],
      invData: Array.isArray(invData) ? invData : [],
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        setLoading(true);
        const { dashData, revData, logsData, invData } = await loadDashboardData();
        if (cancelled) return;
        setMetrics(dashData);
        setRevenueData(revData);
        setRecentLogs(logsData.slice(0, 4));
        setRecentInvoices(invData.slice(0, 4));
      } catch (err) {
        if (!cancelled) {
          toastError(err.message || 'Failed to load dashboard metrics.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [loadDashboardData, refreshTrigger, toastError]);

  const handleLoadSampleData = async () => {
    try {
      setSeeding(true);
      const res = await apiRequest('/demo/seed', { method: 'POST' });
      toastSuccess(res.message || 'Sample data loaded into your workspace.');
      const { dashData, revData, logsData, invData } = await loadDashboardData();
      setMetrics(dashData);
      setRevenueData(revData);
      setRecentLogs(logsData.slice(0, 4));
      setRecentInvoices(invData.slice(0, 4));
      onDataChanged?.();
    } catch (err) {
      toastError(err.message || 'Failed to load sample data.');
    } finally {
      setSeeding(false);
    }
  };

  const handleToggleTask = async (taskId, currentStatus) => {
    try {
      const newStatus = currentStatus === 'DONE' ? 'PENDING' : 'DONE';
      await apiRequest(`/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      const { dashData, revData, logsData, invData } = await loadDashboardData();
      setMetrics(dashData);
      setRevenueData(revData);
      setRecentLogs(logsData.slice(0, 4));
      setRecentInvoices(invData.slice(0, 4));
    } catch (err) {
      toastError(err.message || 'Failed to update task status.');
    }
  };

  const currentMonthPaidMinor = useMemo(() => {
    if (!revenueData.length) return 0;
    const latest = revenueData[revenueData.length - 1];
    return Number(latest?.paidMinor || 0);
  }, [revenueData]);

  const recentActivity = useMemo(() => {
    const logItems = recentLogs.map((log) => ({
      id: `log_${log.id}`,
      type: 'time',
      title: log.description || `Tracked time on ${log.project_title || 'Project'}`,
      meta: `${log.project_title || 'Project'} • ${
        log.ended_at ? formatHoursShort(log.duration_seconds) : 'In progress'
      }`,
      timestamp: log.started_at || log.created_at,
      onClick: () => setActiveTab('time'),
    }));
    const invoiceItems = recentInvoices.map((inv) => ({
      id: `inv_${inv.id}`,
      type: 'invoice',
      title: `Invoice ${inv.invoice_number} • ${inv.client_name || 'Client'}`,
      meta: `${formatCurrency(inv.total_amount_minor ?? inv.total_minor ?? 0)} • ${inv.status}`,
      timestamp: inv.issue_date || inv.created_at,
      onClick: () => (onOpenInvoice ? onOpenInvoice(inv.id) : setActiveTab('invoices')),
    }));

    return [...logItems, ...invoiceItems]
      .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
      .slice(0, 5);
  }, [recentInvoices, recentLogs, onOpenInvoice, setActiveTab]);

  if (loading && !metrics) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <DashboardSkeleton />
      </div>
    );
  }

  const firstName = (user?.displayName || 'Freelancer').split(' ')[0];

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-7">
      {/* Welcome & Quick Controls */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-[var(--ff-border)]">
        <div className="min-w-0">
          <div className="mb-1.5">
            <Badge variant={metrics?.plan === 'PRO' ? 'coral' : 'neutral'}>
              {metrics?.plan === 'PRO' ? 'Pro Plan' : 'Free Plan'}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-[var(--ff-graphite)] tracking-tight">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1 text-sm text-[var(--ff-graphite-muted)]">
            Track active engagements, upcoming task deadlines, billable hours, and revenue in one view.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {(metrics?.totalClientsCount || 0) === 0 && (
            <Button variant="secondary" size="md" onClick={handleLoadSampleData} loading={seeding}>
              Load sample data
            </Button>
          )}
          <Button variant="secondary" size="md" icon={Plus} onClick={() => setActiveTab('projects')}>
            New Project
          </Button>
          <Button variant="primary" size="md" icon={Plus} onClick={() => setActiveTab('invoices')}>
            New Invoice
          </Button>
        </div>
      </div>

      {/* 4 Core KPI Cards */}
      <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StaggerItem>
          <MetricCard
            title="Active Projects"
            value={metrics?.activeProjectsCount || 0}
            subtitle={`${metrics?.totalClientsCount || 0} ${
              metrics?.plan === 'FREE' ? '/ 2 Free clients' : 'clients connected'
            }`}
            icon={FolderKanban}
            onClick={() => setActiveTab('projects')}
          />
        </StaggerItem>
        <StaggerItem>
          <MetricCard
            title="Pending Invoices"
            value={metrics?.pendingInvoicesCount || 0}
            subtitle={`Outstanding ${formatCurrency(metrics?.pendingInvoicesAmountMinor || 0)}`}
            icon={FileText}
            onClick={() => setActiveTab('invoices')}
          />
        </StaggerItem>
        <StaggerItem>
          <MetricCard
            title="Latest Month Paid"
            value={formatCurrency(currentMonthPaidMinor)}
            subtitle="Settled revenue this period"
            icon={DollarSign}
            onClick={() => setActiveTab('invoices')}
          />
        </StaggerItem>
        <StaggerItem>
          <MetricCard
            title="Logged Hours"
            value={`${metrics?.totalLoggedHours || 0} hrs`}
            subtitle={`Billable value ${formatCurrency(metrics?.totalBillableMinor || 0)}`}
            icon={Clock}
            onClick={() => setActiveTab('time')}
          />
        </StaggerItem>
      </StaggerGroup>

      {/* Revenue Analytics + Recent Activity */}
      <FadeIn delay={0.08} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <RevenueChart
            data={revenueData}
            title="Monthly Revenue vs. Outstanding"
            height={260}
            emptyActionLabel="Create First Invoice"
            onEmptyAction={() => setActiveTab('invoices')}
          />
        </div>

        <Card padding="md" className="flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--ff-coral-text)]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[var(--ff-graphite)] tracking-tight">
                Recent Activity
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('time')}
              className="text-xs font-semibold text-[var(--ff-coral-text)] hover:underline cursor-pointer"
            >
              Ledger
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-[var(--ff-graphite-subtle)]">
              <Clock className="w-8 h-8 mb-2 opacity-60" aria-hidden="true" />
              <p className="text-xs text-[var(--ff-graphite-muted)]">
                Log time or create an invoice to see workspace activity.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--ff-border)]">
              {recentActivity.map((item) => (
                <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={item.onClick}
                    className="w-full text-left flex items-start gap-2.5 group cursor-pointer rounded-lg p-1 -m-1 hover:bg-[var(--ff-cloud)] transition-colors"
                  >
                    <span
                      className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                        item.type === 'invoice' ? 'bg-[var(--ff-coral)]' : 'bg-[var(--ff-graphite)]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[var(--ff-graphite)] truncate group-hover:text-[var(--ff-coral-text)] transition-colors">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[var(--ff-graphite-muted)] truncate mt-0.5">
                        {item.meta}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </FadeIn>

      {/* Active Projects & Upcoming Deadlines */}
      <FadeIn delay={0.14} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Active Projects */}
        <div className="lg:col-span-2 space-y-3.5">
          <div className="flex justify-between items-center">
            <h2 className="text-base font-bold text-[var(--ff-graphite)] tracking-tight">
              Active Projects
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('projects')}
              className="text-xs font-semibold text-[var(--ff-coral-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>All projects</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!metrics?.activeProjects?.length ? (
            <EmptyState
              icon={FolderKanban}
              title="No active projects"
              description="Load sample workspace records above or create your first engagement."
              action={
                <Button variant="primary" size="sm" onClick={() => setActiveTab('projects')}>
                  Create Project
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {metrics.activeProjects.map((project) => (
                <Card
                  key={project.id}
                  padding="md"
                  interactive
                  onClick={() =>
                    onOpenProject ? onOpenProject(project.id) : setActiveTab('projects')
                  }
                  className="cursor-pointer space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--ff-graphite-muted)] truncate">
                      {project.client_name}
                    </span>
                    <Badge variant="success" dot>
                      {project.status}
                    </Badge>
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-[var(--ff-graphite)] leading-snug">
                    {project.title}
                  </h3>
                  <div className="pt-2.5 border-t border-[var(--ff-border)] flex items-center justify-between text-xs">
                    <span className="text-[var(--ff-graphite-muted)]">Project Budget</span>
                    <span className="font-mono-num font-bold text-[var(--ff-graphite)]">
                      {formatCurrency(project.budget_minor)}
                    </span>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* Right: Upcoming Deadlines */}
        <div className="space-y-3.5">
          <div className="flex justify-between items-center">
            <h2 className="text-base font-bold text-[var(--ff-graphite)] tracking-tight">
              Upcoming Deadlines
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('tasks')}
              className="text-xs font-semibold text-[var(--ff-coral-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>All tasks</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <Card padding="md">
            {!metrics?.upcomingDeadlines?.length ? (
              <div className="text-center py-8 text-[var(--ff-graphite-subtle)]">
                <Calendar className="w-8 h-8 mx-auto mb-2 opacity-60" aria-hidden="true" />
                <p className="text-xs text-[var(--ff-graphite-muted)]">No upcoming deadlines</p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--ff-border)]">
                {metrics.upcomingDeadlines.map((task) => (
                  <li key={task.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleToggleTask(task.id, task.status)}
                      aria-label={`Mark ${task.title} as ${
                        task.status === 'DONE' ? 'pending' : 'done'
                      }`}
                      className="mt-0.5 text-[var(--ff-graphite-subtle)] hover:text-[var(--ff-coral-text)] transition-[color,transform] duration-150 active:scale-90 cursor-pointer shrink-0"
                    >
                      {task.status === 'DONE' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Circle className="w-4 h-4" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-xs font-semibold truncate ${
                          task.status === 'DONE'
                            ? 'line-through text-[var(--ff-graphite-subtle)]'
                            : 'text-[var(--ff-graphite)]'
                        }`}
                      >
                        {task.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="text-[11px] font-medium text-[var(--ff-graphite-muted)] truncate">
                          {task.project_title}
                        </span>
                        <Badge variant="warning" className="font-mono-num text-[10px]">
                          {task.due_date}
                        </Badge>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </FadeIn>
    </div>
  );
}
