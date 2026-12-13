import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest, formatCurrency } from '../services/api';
import { dollarsToMinor } from '../utils/money';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../context/useToast';
import { ConfirmModal } from '../components/FeedbackUI';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EASE_SMOOTH,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  StaggerGroup,
  StaggerItem,
} from '../components/ui';

export default function Projects({
  refreshTrigger = 0,
  initialProjectId = null,
  onProjectRouteChange,
  onDataChanged,
}) {
  const { toastSuccess, toastError } = useToast();
  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 250);

  const [showModal, setShowModal] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [formData, setFormData] = useState({
    clientId: '',
    title: '',
    budgetDollars: '',
    status: 'ACTIVE',
  });
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId || null);
  const [projectDetail, setProjectDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadData = useCallback(async () => {
    const [projData, clientData] = await Promise.all([
      apiRequest('/projects'),
      apiRequest('/clients'),
    ]);
    return {
      projData: Array.isArray(projData) ? projData : [],
      clientData: Array.isArray(clientData) ? clientData : [],
    };
  }, []);

  const fetchProjectDetail = useCallback(
    async (projectId) => {
      if (!projectId) {
        setProjectDetail(null);
        return;
      }
      try {
        setDetailLoading(true);
        const detail = await apiRequest(`/projects/${projectId}`);
        setProjectDetail(detail);
      } catch (err) {
        toastError(err.message || 'Failed to load project details.');
        setSelectedProjectId(null);
        onProjectRouteChange?.(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [onProjectRouteChange, toastError]
  );

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        setLoading(true);
        const { projData, clientData } = await loadData();
        if (cancelled) return;
        setProjects(projData);
        setClients(clientData);
        if (clientData.length > 0) {
          setFormData((prev) => ({ ...prev, clientId: prev.clientId || clientData[0].id }));
        }
      } catch (err) {
        if (!cancelled) toastError(err.message || 'Failed to fetch projects.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [loadData, refreshTrigger, toastError]);

  useEffect(() => {
    if (!initialProjectId) return undefined;
    let cancelled = false;
    async function loadRouteProject() {
      try {
        const detail = await apiRequest(`/projects/${initialProjectId}`);
        if (cancelled) return;
        setSelectedProjectId(initialProjectId);
        setProjectDetail(detail);
      } catch (err) {
        if (!cancelled) {
          toastError(err.message || 'Failed to load project details.');
          onProjectRouteChange?.(null);
        }
      }
    }
    loadRouteProject();
    return () => {
      cancelled = true;
    };
  }, [initialProjectId, onProjectRouteChange, toastError]);

  const openDetailDrawer = (projectId) => {
    setSelectedProjectId(projectId);
    onProjectRouteChange?.(projectId);
    fetchProjectDetail(projectId);
  };

  const closeDetailDrawer = () => {
    setSelectedProjectId(null);
    setProjectDetail(null);
    onProjectRouteChange?.(null);
  };

  const openCreateModal = () => {
    setEditingProject(null);
    setFormError(null);
    setFormData({
      clientId: clients[0]?.id || '',
      title: '',
      budgetDollars: '',
      status: 'ACTIVE',
    });
    setShowModal(true);
  };

  const openEditModal = (project) => {
    setEditingProject(project);
    setFormError(null);
    setFormData({
      clientId: project.client_id,
      title: project.title,
      budgetDollars: (project.budget_minor / 100).toFixed(0),
      status: project.status || 'ACTIVE',
    });
    setShowModal(true);
  };

  const handleSaveProject = async (e) => {
    e.preventDefault();
    setFormError(null);

    const budgetInCents = dollarsToMinor(formData.budgetDollars);
    if (budgetInCents === null) {
      setFormError('Please enter a valid non-negative budget (e.g. 1500.00).');
      return;
    }

    try {
      setSaving(true);
      if (editingProject) {
        await apiRequest(`/projects/${editingProject.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            title: formData.title,
            budgetMinor: budgetInCents,
            status: formData.status,
          }),
        });
        toastSuccess('Project updated.');
        if (selectedProjectId === editingProject.id) {
          fetchProjectDetail(editingProject.id);
        }
      } else {
        await apiRequest('/projects', {
          method: 'POST',
          body: JSON.stringify({
            clientId: formData.clientId,
            title: formData.title,
            budgetMinor: budgetInCents,
          }),
        });
        toastSuccess('Project created.');
      }

      setShowModal(false);
      setEditingProject(null);
      const { projData, clientData } = await loadData();
      setProjects(projData);
      setClients(clientData);
      onDataChanged?.();
    } catch (err) {
      setFormError(err.message || 'Failed to save project.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (project) => {
    const nextStatus = project.status === 'ACTIVE' ? 'COMPLETED' : 'ACTIVE';
    try {
      await apiRequest(`/projects/${project.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      toastSuccess(`Marked "${project.title}" as ${nextStatus.toLowerCase()}.`);
      const { projData, clientData } = await loadData();
      setProjects(projData);
      setClients(clientData);
      if (selectedProjectId === project.id) {
        fetchProjectDetail(project.id);
      }
      onDataChanged?.();
    } catch (err) {
      toastError(err.message || 'Failed to update project status.');
    }
  };

  const handleToggleDetailTask = async (taskId, currentStatus) => {
    try {
      const nextStatus = currentStatus === 'DONE' ? 'PENDING' : 'DONE';
      await apiRequest(`/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      if (selectedProjectId) fetchProjectDetail(selectedProjectId);
      const { projData } = await loadData();
      setProjects(projData);
      onDataChanged?.();
    } catch (err) {
      toastError(err.message || 'Failed to update task.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await apiRequest(`/projects/${deleteTarget.id}`, { method: 'DELETE' });
      toastSuccess(`Deleted project "${deleteTarget.title}".`);
      if (selectedProjectId === deleteTarget.id) {
        closeDetailDrawer();
      }
      setDeleteTarget(null);
      const { projData, clientData } = await loadData();
      setProjects(projData);
      setClients(clientData);
      onDataChanged?.();
    } catch (err) {
      toastError(err.message || 'Failed to delete project.');
    } finally {
      setDeleting(false);
    }
  };

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status === 'ACTIVE'),
    [projects]
  );

  const filteredProjects = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return projects.filter((p) => {
      const matchesStatus = statusFilter === 'ALL' || p.status === statusFilter;
      const matchesSearch =
        !q ||
        p.title?.toLowerCase().includes(q) ||
        p.client_name?.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [projects, statusFilter, debouncedSearch]);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageHeader
        eyebrow="Delivery"
        title="Projects"
        description="Track client deliverables, budget consumption, linked tasks, and time burn."
        actions={
          <Button
            variant="primary"
            size="md"
            icon={Plus}
            disabled={clients.length === 0}
            onClick={openCreateModal}
          >
            New Project
          </Button>
        }
      />

      {/* Search, Filters & View Mode Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-full sm:w-64">
            <Input
              id="project-search"
              type="search"
              leftIcon={Search}
              placeholder="Search projects or clients..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search projects"
            />
          </div>

          {[
            { id: 'ALL', label: `All (${projects.length})` },
            {
              id: 'ACTIVE',
              label: `Active (${projects.filter((p) => p.status === 'ACTIVE').length})`,
            },
            {
              id: 'COMPLETED',
              label: `Completed (${projects.filter((p) => p.status === 'COMPLETED').length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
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

        <div className="hidden md:flex items-center bg-[var(--ff-surface)] border border-[var(--ff-border)] rounded-xl p-1 self-start">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Card grid view"
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              viewMode === 'grid'
                ? 'bg-[var(--ff-graphite)] text-[var(--ff-white)]'
                : 'text-[var(--ff-graphite-muted)] hover:text-[var(--ff-graphite)]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Cards</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            aria-label="Table list view"
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              viewMode === 'table'
                ? 'bg-[var(--ff-graphite)] text-[var(--ff-white)]'
                : 'text-[var(--ff-graphite-muted)] hover:text-[var(--ff-graphite)]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Table</span>
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-44 w-full rounded-2xl" />
          ))}
        </div>
      ) : filteredProjects.length === 0 ? (
        statusFilter === 'COMPLETED' && !debouncedSearch.trim() ? (
          <Card padding="md" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--ff-graphite)]">
                  No completed projects yet
                </h2>
                <p className="text-xs sm:text-sm text-[var(--ff-graphite-muted)] mt-0.5">
                  Projects marked Complete move here for archiving and final budget review.
                </p>
              </div>
              {activeProjects.length > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setStatusFilter('ACTIVE')}
                >
                  View Active ({activeProjects.length})
                </Button>
              )}
            </div>

            {activeProjects.length > 0 && (
              <div className="pt-3 border-t border-[var(--ff-border)] space-y-2.5">
                <p className="text-xs font-semibold text-[var(--ff-graphite-muted)]">
                  Ready to close out an active engagement?
                </p>
                <div className="divide-y divide-[var(--ff-border)] rounded-xl border border-[var(--ff-border)] bg-[var(--ff-surface-subtle)]">
                  {activeProjects.map((proj) => (
                    <div
                      key={proj.id}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div
                        onClick={() => openDetailDrawer(proj.id)}
                        className="min-w-0 cursor-pointer group"
                      >
                        <div className="text-sm font-semibold text-[var(--ff-graphite)] group-hover:text-[var(--ff-coral-text)] truncate">
                          {proj.title}
                        </div>
                        <div className="text-xs text-[var(--ff-graphite-muted)] font-mono-num">
                          {proj.client_name} • {proj.totalLoggedHours || 0}h logged •{' '}
                          {proj.completed_tasks || 0}/{proj.total_tasks || 0} tasks done
                        </div>
                      </div>
                      <Button
                        variant="primary"
                        size="xs"
                        icon={CheckCircle2}
                        onClick={() => handleToggleStatus(proj)}
                        className="self-start sm:self-auto shrink-0"
                      >
                        Mark Complete
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        ) : debouncedSearch.trim() ? (
          <div className="py-8 text-center text-sm text-[var(--ff-graphite-muted)]">
            No matching projects for &ldquo;{debouncedSearch.trim()}&rdquo;.{' '}
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="font-semibold text-[var(--ff-coral-text)] hover:underline cursor-pointer"
            >
              Clear search
            </button>
          </div>
        ) : null
      ) : viewMode === 'table' ? (
        <AnimatePresence mode="wait">
        <motion.div
          key="projects-table"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: EASE_SMOOTH }}
        >
        <Card padding="none" className="hidden md:block overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[var(--ff-border)]">
              <thead className="bg-[var(--ff-surface-subtle)]">
                <tr>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                    Project
                  </th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                    Client
                  </th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                    Status
                  </th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                    Burn / Budget
                  </th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ff-graphite-muted)]">
                    Progress
                  </th>
                  <th className="px-6 py-3.5 text-right text-xs font-semibold text-[var(--ff-graphite-muted)]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ff-border)]">
                {filteredProjects.map((project) => (
                  <tr
                    key={project.id}
                    onClick={() => openDetailDrawer(project.id)}
                    className="hover:bg-[var(--ff-cloud)]/65 transition-colors cursor-pointer group"
                  >
                    <td className="px-6 py-4 whitespace-nowrap font-semibold text-sm text-[var(--ff-graphite)] group-hover:text-[var(--ff-coral-text)]">
                      {project.title}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs text-[var(--ff-graphite-muted)]">
                      {project.client_name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(project)}
                        className="cursor-pointer"
                        title="Toggle status"
                      >
                        <Badge variant={project.status === 'ACTIVE' ? 'success' : 'neutral'} dot>
                          {project.status}
                        </Badge>
                      </button>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap font-mono-num text-xs">
                      <span className="font-bold text-[var(--ff-graphite)]">
                        {formatCurrency(project.budgetConsumedMinor)}
                      </span>{' '}
                      <span className="text-[var(--ff-graphite-subtle)]">
                        / {formatCurrency(project.budget_minor)} ({project.burnRatePercentage || 0}%)
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs text-[var(--ff-graphite-muted)] font-mono-num">
                      {project.completed_tasks || 0}/{project.total_tasks || 0} tasks •{' '}
                      {project.totalLoggedHours || 0}h
                    </td>
                    <td
                      className="px-6 py-4 whitespace-nowrap text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="xs"
                          icon={project.status === 'ACTIVE' ? CheckCircle2 : RotateCcw}
                          onClick={() => handleToggleStatus(project)}
                        >
                          {project.status === 'ACTIVE' ? 'Complete' : 'Reopen'}
                        </Button>
                        <button
                          type="button"
                          onClick={() => openEditModal(project)}
                          aria-label={`Edit ${project.title}`}
                          className="p-1.5 rounded-lg text-[var(--ff-graphite-muted)] hover:bg-[var(--ff-cloud-muted)] cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(project)}
                          aria-label={`Delete ${project.title}`}
                          className="p-1.5 rounded-lg text-[var(--ff-danger)] hover:bg-[var(--ff-danger-bg)] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        </motion.div>
        </AnimatePresence>
      ) : (
        <StaggerGroup className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {filteredProjects.map((project) => {
            const burnPct = project.burnRatePercentage || 0;
            const burnBarClass =
              burnPct >= 100
                ? 'bg-[var(--ff-danger)]'
                : burnPct >= 75
                  ? 'bg-[var(--ff-warning)]'
                  : 'bg-[var(--ff-coral)]';

            return (
              <StaggerItem key={project.id}>
              <Card
                padding="md"
                interactive
                onClick={() => openDetailDrawer(project.id)}
                className="h-full space-y-4 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-[var(--ff-graphite-muted)] truncate">
                        {project.client_name}
                      </span>
                      <Badge variant={project.status === 'ACTIVE' ? 'success' : 'neutral'} dot>
                        {project.status}
                      </Badge>
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-[var(--ff-graphite)] mt-1 truncate">
                      {project.title}
                    </h3>
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(project)}
                      title={
                        project.status === 'ACTIVE'
                          ? 'Mark project complete'
                          : 'Reopen as active project'
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface-subtle)] hover:border-[var(--ff-coral)] hover:text-[var(--ff-coral-text)] text-[11px] font-semibold text-[var(--ff-graphite)] transition-colors cursor-pointer"
                    >
                      {project.status === 'ACTIVE' ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Complete</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw className="w-3.5 h-3.5 text-[var(--ff-coral-text)]" />
                          <span>Reopen</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(project)}
                      aria-label={`Edit ${project.title}`}
                      className="p-1.5 rounded-lg text-[var(--ff-graphite-muted)] hover:text-[var(--ff-graphite)] hover:bg-[var(--ff-cloud-muted)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(project)}
                      aria-label={`Delete ${project.title}`}
                      className="p-1.5 rounded-lg text-[var(--ff-danger)] hover:bg-[var(--ff-danger-bg)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-[var(--ff-graphite-muted)]">
                      Budget consumed ({burnPct}%)
                    </span>
                    <span className="font-mono-num font-bold text-[var(--ff-graphite)]">
                      {formatCurrency(project.budgetConsumedMinor)} /{' '}
                      {formatCurrency(project.budget_minor)}
                    </span>
                  </div>
                  <div className="w-full bg-[var(--ff-cloud-muted)] rounded-full h-2 overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: Math.min(100, burnPct) / 100 }}
                      transition={{ duration: 0.5, ease: EASE_SMOOTH }}
                      className={`h-2 w-full rounded-full origin-left ${burnBarClass}`}
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--ff-border)] flex justify-between items-center text-xs text-[var(--ff-graphite-muted)]">
                  <div className="flex items-center gap-1.5 font-mono-num">
                    <Clock className="w-3.5 h-3.5 text-[var(--ff-coral-text)]" />
                    <span>{project.totalLoggedHours || 0} hrs logged</span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono-num">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      {project.completed_tasks || 0} / {project.total_tasks || 0} tasks
                    </span>
                  </div>
                </div>
              </Card>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      )}

      {/* Linear-style Project Detail Drawer */}
      <Drawer
        open={Boolean(selectedProjectId)}
        onClose={closeDetailDrawer}
        title={projectDetail?.title || 'Project Details'}
        subtitle={
          projectDetail
            ? `${projectDetail.client_name} • ${projectDetail.client_contact || ''}`
            : ''
        }
        badge={
          projectDetail ? (
            <Badge variant={projectDetail.status === 'ACTIVE' ? 'success' : 'neutral'} dot>
              {projectDetail.status}
            </Badge>
          ) : null
        }
        footer={
          projectDetail && (
            <>
              <Button
                variant="danger-outline"
                size="sm"
                icon={Trash2}
                onClick={() => setDeleteTarget(projectDetail)}
              >
                Delete
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleToggleStatus(projectDetail)}
              >
                Mark {projectDetail.status === 'ACTIVE' ? 'Completed' : 'Active'}
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={Pencil}
                onClick={() => openEditModal(projectDetail)}
              >
                Edit Project
              </Button>
            </>
          )
        }
      >
        {detailLoading || !projectDetail ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-36 w-full rounded-xl" />
            <Skeleton className="h-36 w-full rounded-xl" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Budget & Hours Summary */}
            <div className="p-4 rounded-2xl bg-[var(--ff-cloud)] border border-[var(--ff-border)] space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[var(--ff-graphite-muted)]">
                  Budget Burn ({projectDetail.burnRatePercentage || 0}%)
                </span>
                <span className="font-mono-num text-[var(--ff-graphite)]">
                  {formatCurrency(projectDetail.budgetConsumedMinor)} /{' '}
                  {formatCurrency(projectDetail.budget_minor)}
                </span>
              </div>
              <div className="w-full bg-[var(--ff-surface)] rounded-full h-2.5 overflow-hidden border border-[var(--ff-border)]">
                <div
                  className="h-2.5 w-full bg-[var(--ff-coral)] origin-left rounded-full"
                  style={{
                    transform: `scaleX(${Math.min(100, projectDetail.burnRatePercentage || 0) / 100})`,
                  }}
                />
              </div>
              <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
                <div>
                  <span className="text-[var(--ff-graphite-muted)] block">Remaining</span>
                  <span className="font-mono-num font-bold text-[var(--ff-graphite)]">
                    {formatCurrency(projectDetail.budgetRemainingMinor)}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--ff-graphite-muted)] block">Hours Logged</span>
                  <span className="font-mono-num font-bold text-[var(--ff-graphite)]">
                    {projectDetail.totalLoggedHours || 0} hrs
                  </span>
                </div>
              </div>
            </div>

            {/* Project Tasks */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[var(--ff-graphite-muted)]">
                Tasks ({projectDetail.tasks?.length || 0})
              </h3>
              {!projectDetail.tasks?.length ? (
                <p className="text-xs text-[var(--ff-graphite-muted)] p-4 rounded-xl border border-dashed border-[var(--ff-border-strong)] text-center">
                  No tasks attached to this project.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--ff-border)] border border-[var(--ff-border)] rounded-xl bg-[var(--ff-surface)]">
                  {projectDetail.tasks.map((task) => {
                    const isDone = task.status === 'DONE';
                    return (
                      <li key={task.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleDetailTask(task.id, task.status)}
                            className="text-[var(--ff-graphite-subtle)] hover:text-[var(--ff-coral-text)] cursor-pointer shrink-0"
                            aria-label={`Toggle ${task.title}`}
                          >
                            {isDone ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <Circle className="w-4 h-4" />
                            )}
                          </button>
                          <span
                            className={`text-xs font-medium truncate ${
                              isDone
                                ? 'line-through text-[var(--ff-graphite-subtle)]'
                                : 'text-[var(--ff-graphite)]'
                            }`}
                          >
                            {task.title}
                          </span>
                        </div>
                        {task.due_date && (
                          <span className="text-[11px] font-mono-num text-[var(--ff-graphite-muted)] shrink-0">
                            {task.due_date}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Recent Time Logs */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[var(--ff-graphite-muted)]">
                Time Logs ({projectDetail.timeLogs?.length || 0})
              </h3>
              {!projectDetail.timeLogs?.length ? (
                <p className="text-xs text-[var(--ff-graphite-muted)] p-4 rounded-xl border border-dashed border-[var(--ff-border-strong)] text-center">
                  No hours tracked yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {projectDetail.timeLogs.slice(0, 6).map((log) => (
                    <li
                      key={log.id}
                      className="p-3 rounded-xl border border-[var(--ff-border)] bg-[var(--ff-surface)] flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--ff-graphite)] truncate">
                          {log.description || 'Work session'}
                        </div>
                        <div className="text-[11px] text-[var(--ff-graphite-muted)] mt-0.5">
                          {log.started_at ? new Date(log.started_at).toLocaleDateString() : 'N/A'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num font-bold text-[var(--ff-graphite)]">
                          {((log.duration_seconds || 0) / 3600).toFixed(2)}h
                        </div>
                        <Badge variant={log.invoice_id ? 'neutral' : 'coral'}>
                          {log.invoice_id ? 'Billed' : 'Unbilled'}
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Add / Edit Project Modal */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editingProject ? 'Edit Project' : 'Create Project'}
        description="Assign budget limits and track progress against client engagements."
        size="md"
        labelledBy="project-modal-title"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" form="project-form" variant="primary" size="sm" loading={saving}>
              {editingProject ? 'Save Changes' : 'Create Project'}
            </Button>
          </>
        }
      >
        <form id="project-form" onSubmit={handleSaveProject} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-medium">
              {formError}
            </div>
          )}

          {!editingProject && (
            <Select
              id="project-client"
              label="Client"
              required
              value={formData.clientId}
              onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({formatCurrency(c.hourly_rate_minor, c.currency)}/hr)
                </option>
              ))}
            </Select>
          )}

          <Input
            id="project-title"
            label="Project title"
            required
            placeholder="e.g. Brand System & Marketing Site"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
          />

          <Input
            id="project-budget"
            label="Total budget ($)"
            required
            type="number"
            step="0.01"
            min="0"
            placeholder="1500.00"
            value={formData.budgetDollars}
            onChange={(e) => setFormData({ ...formData, budgetDollars: e.target.value })}
          />

          {editingProject && (
            <Select
              id="project-status"
              label="Status"
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
            >
              <option value="ACTIVE">Active</option>
              <option value="COMPLETED">Completed</option>
            </Select>
          )}
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete project?"
        message={`Deleting "${deleteTarget?.title || 'this project'}" also removes its tasks and unbilled time logs.`}
        confirmLabel="Delete Project"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
