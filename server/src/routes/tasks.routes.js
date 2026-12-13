const express = require('express');
const { randomUUID } = require('node:crypto');
const { db } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const { parseRequiredString, parseOptionalString, parsePagination, validationError } = require('../utils/validators');

const router = express.Router();
router.use(requireAuth);

// GET /api/tasks - List tasks
router.get('/', (req, res, next) => {
  try {
    const { projectId, status } = req.query;
    const { limit, offset } = parsePagination(req.query);
    let query = `
      SELECT t.*, p.title as project_title, c.name as client_name
      FROM tasks t
      JOIN projects p ON p.id = t.project_id
      JOIN clients c ON c.id = p.client_id
      WHERE t.owner_id = ?
    `;
    const params = [req.user.id];

    if (projectId && typeof projectId === 'string') {
      query += ` AND t.project_id = ?`;
      params.push(projectId.trim());
    }
    if (status && typeof status === 'string') {
      query += ` AND t.status = ?`;
      params.push(status.trim().toUpperCase());
    }

    query += ` ORDER BY t.due_date ASC, t.created_at DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);
    const tasks = db.prepare(query).all(...params);

    return res.json({
      success: true,
      data: tasks
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/tasks - Create task
router.post('/', (req, res, next) => {
  try {
    const { projectId, title, dueDate } = req.body;

    const projectRes = parseRequiredString(projectId, 'projectId', 64);
    const titleRes = parseRequiredString(title, 'title', 250);
    const dueRes = dueDate ? parseOptionalString(dueDate, 'dueDate', 32) : { value: null };

    if (projectRes.error) return validationError(res, projectRes.error);
    if (titleRes.error) return validationError(res, titleRes.error);
    if (dueRes.error) return validationError(res, dueRes.error);

    // Verify project belongs to current user
    const project = db.prepare('SELECT id FROM projects WHERE id = ? AND owner_id = ?').get(projectRes.value, req.user.id);
    if (!project) {
      return res.status(404).json({
        success: false,
        error: { code: 'PROJECT_NOT_FOUND', message: 'Associated project not found' }
      });
    }

    const taskId = 't_' + randomUUID().slice(0, 8);
    db.prepare(`
      INSERT INTO tasks (id, owner_id, project_id, title, due_date, status)
      VALUES (?, ?, ?, ?, ?, 'PENDING')
    `).run(taskId, req.user.id, projectRes.value, titleRes.value, dueRes.value || null);

    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);

    return res.status(201).json({
      success: true,
      data: task
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/tasks/:id - Update task status / details
router.patch('/:id', (req, res, next) => {
  try {
    const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND owner_id = ?').get(req.params.id, req.user.id);
    if (!task) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Task not found' }
      });
    }

    const { status, title, dueDate } = req.body;
    let updatedStatus = task.status;
    if (status !== undefined) {
      const statusRes = parseRequiredString(status, 'status', 20);
      if (statusRes.error) return validationError(res, statusRes.error);
      updatedStatus = statusRes.value.toUpperCase();
    }
    const titleRes = title !== undefined ? parseRequiredString(title, 'title', 250) : { value: task.title };
    if (titleRes.error) return validationError(res, titleRes.error);
    const dueRes = dueDate !== undefined ? parseOptionalString(dueDate, 'dueDate', 32) : { value: task.due_date };
    if (dueRes.error) return validationError(res, dueRes.error);

    if (!['PENDING', 'DONE'].includes(updatedStatus)) {
      return validationError(res, 'Status must be PENDING or DONE');
    }

    db.prepare(`
      UPDATE tasks
      SET status = ?, title = ?, due_date = ?
      WHERE id = ? AND owner_id = ?
    `).run(updatedStatus, titleRes.value, dueRes.value ?? null, task.id, req.user.id);

    const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(task.id);

    return res.json({
      success: true,
      data: updated
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/tasks/:id
router.delete('/:id', (req, res, next) => {
  try {
    const task = db.prepare('SELECT id FROM tasks WHERE id = ? AND owner_id = ?').get(req.params.id, req.user.id);
    if (!task) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Task not found' }
      });
    }

    db.prepare('DELETE FROM tasks WHERE id = ? AND owner_id = ?').run(task.id, req.user.id);

    return res.json({
      success: true,
      data: { message: 'Task deleted successfully' }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
