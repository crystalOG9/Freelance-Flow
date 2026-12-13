import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  CheckSquare,
  Circle,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../context/useToast';
import { ConfirmModal } from '../components/FeedbackUI';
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
} from '../components/ui';

function getDueBadge(dueDate, isDone) {
  if (!dueDate) return null;
  if (isDone) return { variant: 'neutral', label: dueDate };
  const today = new Date().toISOString().split('T')[0];
  if (dueDate < today) return { variant: 'danger', label: `Overdue • ${dueDate}` };
  if (dueDate === today) return { variant: 'coral', label: `Today • ${dueDate}` };
  return { variant: 'neutral', label: dueDate };
}

export default function Tasks({ refreshTrigger = 0 }) {
  const { toastSuccess, toastError } = useToast();
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 250);

  const [showModal, setShowModal] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [formData, setFormData] = useState({ projectId: '', title: '', dueDate: '' });
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    const [taskData, projData] = await Promise.all([
      apiRequest('/tasks'),
      apiRequest('/projects'),
    ]);
    return {
      taskData: Array.isArray(taskData) ? taskData : [],
      projData: Array.isArray(projData) ? projData : [],
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        setLoading(true);
        const { taskData, projData } = await loadData();
        if (cancelled) return;
        setTasks(taskData);
        setProjects(projData);
        if (projData.length > 0) {
          setFormData((prev) => ({ ...prev, projectId: prev.projectId || projData[0].id }));
        }
      } catch (err) {
        if (!cancelled) toastError(err.message || 'Failed to load tasks.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [loadData, refreshTrigger, toastError]);

  const openCreateModal = () => {
    setEditingTask(null);
    setFormError(null);
    setFormData({
      projectId: projectFilter !== 'ALL' ? projectFilter : projects[0]?.id || '',
      title: '',
      dueDate: '',
    });
    setShowModal(true);
  };

  const openEditModal = (task) => {
    setEditingTask(task);
    setFormError(null);
    setFormData({
      projectId: task.project_id,
      title: task.title,
      dueDate: task.due_date || '',
    });
    setShowModal(true);
  };

  const handleToggleTask = async (taskId, currentStatus) => {
    try {
      const newStatus = currentStatus === 'DONE' ? 'PENDING' : 'DONE';
      await apiRequest(`/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      const { taskData, projData } = await loadData();
      setTasks(taskData);
      setProjects(projData);
    } catch (err) {
      toastError(err.message || 'Failed to toggle task.');
    }
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    setFormError(null);
    try {
      setSaving(true);
      if (editingTask) {
        await apiRequest(`/tasks/${editingTask.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: formData.title,
            dueDate: formData.dueDate || null,
          }),
        });
        toastSuccess('Task updated.');
      } else {
        await apiRequest('/tasks', {
          method: 'POST',
          body: JSON.stringify(formData),
        });
        toastSuccess('Task created.');
      }
      setShowModal(false);
      setEditingTask(null);
      const { taskData, projData } = await loadData();
      setTasks(taskData);
      setProjects(projData);
    } catch (err) {
      setFormError(err.message || 'Failed to save task.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await apiRequest(`/tasks/${deleteTarget.id}`, { method: 'DELETE' });
      toastSuccess('Task deleted.');
      setDeleteTarget(null);
      const { taskData, projData } = await loadData();
      setTasks(taskData);
      setProjects(projData);
    } catch (err) {
      toastError(err.message || 'Failed to delete task.');
    } finally {
      setDeleting(false);
    }
  };

  const filteredTasks = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return tasks.filter((task) => {
      const matchesStatus = statusFilter === 'ALL' || task.status === statusFilter;
      const matchesProject = projectFilter === 'ALL' || task.project_id === projectFilter;
      const matchesSearch =
        !q ||
        task.title?.toLowerCase().includes(q) ||
        task.project_title?.toLowerCase().includes(q) ||
        task.client_name?.toLowerCase().includes(q);
      return matchesStatus && matchesProject && matchesSearch;
    });
  }, [tasks, statusFilter, projectFilter, debouncedSearch]);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageHeader
        eyebrow="Execution"
        title="Tasks"
        description="Manage milestones, deliverables, and due dates across your active engagements."
        actions={
          <Button
            variant="primary"
            size="md"
            icon={Plus}
            disabled={projects.length === 0}
            onClick={openCreateModal}
          >
            New Task
          </Button>
        }
      />

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-full sm:w-64">
            <Input
              id="task-search"
              type="search"
              leftIcon={Search}
              placeholder="Search tasks or projects..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search tasks"
            />
          </div>

          <select
            id="tasks-project-filter"
            name="tasksProjectFilter"
            aria-label="Filter by project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="ff-input h-10 px-3 rounded-xl text-xs font-medium bg-[var(--ff-white)]"
          >
            <option value="ALL">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'ALL', label: `All (${tasks.length})` },
            {
              id: 'PENDING',
              label: `Pending (${tasks.filter((t) => t.status === 'PENDING').length})`,
            },
            { id: 'DONE', label: `Completed (${tasks.filter((t) => t.status === 'DONE').length})` },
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
      </div>

      {/* Task List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-2xl" />
          ))}
        </div>
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title={tasks.length === 0 ? 'No tasks yet' : 'No matching tasks'}
          description={
            projects.length === 0
              ? 'Create a project first before adding tasks.'
              : 'Add a milestone task to stay on top of project deadlines.'
          }
          action={
            projects.length > 0 && (
              <Button variant="primary" size="sm" icon={Plus} onClick={openCreateModal}>
                New Task
              </Button>
            )
          }
        />
      ) : (
        <Card padding="none" className="ff-animate-in divide-y divide-[var(--ff-border)] overflow-hidden">
          {filteredTasks.map((task) => {
            const isDone = task.status === 'DONE';
            const dueBadge = getDueBadge(task.due_date, isDone);

            return (
              <div
                key={task.id}
                className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between hover:bg-[var(--ff-cloud)]/55 transition-colors gap-3"
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => handleToggleTask(task.id, task.status)}
                    aria-label={`Mark ${task.title} as ${isDone ? 'pending' : 'done'}`}
                    className="mt-0.5 sm:mt-0 text-[var(--ff-graphite-subtle)] hover:text-[var(--ff-coral-text)] transition-[color,transform] duration-150 active:scale-90 cursor-pointer shrink-0"
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>

                  <div className="min-w-0">
                    <h4
                      className={`text-sm font-semibold truncate ${
                        isDone
                          ? 'line-through text-[var(--ff-graphite-subtle)]'
                          : 'text-[var(--ff-graphite)]'
                      }`}
                    >
                      {task.title}
                    </h4>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-[var(--ff-graphite-muted)] mt-0.5">
                      <span className="font-medium text-[var(--ff-coral-text)]">
                        {task.project_title}
                      </span>
                      <span className="text-[var(--ff-graphite-subtle)]">•</span>
                      <span>{task.client_name}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 pl-8 sm:pl-0 shrink-0">
                  {dueBadge && (
                    <Badge variant={dueBadge.variant} className="font-mono-num">
                      <Calendar className="w-3 h-3" aria-hidden="true" />
                      <span>{dueBadge.label}</span>
                    </Badge>
                  )}

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(task)}
                      aria-label={`Edit ${task.title}`}
                      className="p-1.5 rounded-lg text-[var(--ff-graphite-muted)] hover:text-[var(--ff-graphite)] hover:bg-[var(--ff-cloud-muted)] transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(task)}
                      aria-label={`Delete ${task.title}`}
                      className="p-1.5 rounded-lg text-[var(--ff-graphite-muted)] hover:text-[var(--ff-danger)] hover:bg-[var(--ff-danger-bg)] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {/* Add / Edit Task Modal */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editingTask ? 'Edit Task' : 'New Task'}
        description="Assign deliverables and optional target due dates to a project."
        size="md"
        labelledBy="task-modal-title"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" form="task-form" variant="primary" size="sm" loading={saving}>
              {editingTask ? 'Save Changes' : 'Save Task'}
            </Button>
          </>
        }
      >
        <form id="task-form" onSubmit={handleSaveTask} className="space-y-4">
          {formError && (
            <div className="p-3 bg-[var(--ff-danger-bg)] border border-[var(--ff-danger-border)] text-[var(--ff-danger)] rounded-xl text-xs font-medium">
              {formError}
            </div>
          )}

          {!editingTask && (
            <Select
              id="task-project"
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
          )}

          <Input
            id="task-title"
            label="Task title"
            required
            placeholder="e.g. Finalize homepage typography"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
          />

          <Input
            id="task-due"
            label="Due date"
            type="date"
            value={formData.dueDate}
            onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
          />
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete task?"
        message={`Remove "${deleteTarget?.title || 'this task'}" from the workspace?`}
        confirmLabel="Delete Task"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
