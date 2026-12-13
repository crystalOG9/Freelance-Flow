const express = require('express');
const { randomUUID } = require('node:crypto');
const { db } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const { lineAmountMinor } = require('../utils/core.cjs');
const {
  parseRequiredString,
  parseCurrencyCode,
  parsePagination,
  validationError
} = require('../utils/validators');

const router = express.Router();
router.use(requireAuth);

// GET /api/projects - List projects with optional filters (eliminates N+1 log queries)
router.get('/', (req, res, next) => {
  try {
    const { clientId, status } = req.query;
    const { limit, offset } = parsePagination(req.query);
    let query = `
      SELECT p.*, c.name as client_name, c.hourly_rate_minor as client_rate,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.owner_id = p.owner_id) as total_tasks,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.owner_id = p.owner_id AND t.status = 'DONE') as completed_tasks
      FROM projects p
      JOIN clients c ON c.id = p.client_id
      WHERE p.owner_id = ?
    `;
    const params = [req.user.id];

    if (clientId && typeof clientId === 'string') {
      query += ` AND p.client_id = ?`;
      params.push(clientId.trim());
    }
    if (status && typeof status === 'string') {
      query += ` AND p.status = ?`;
      params.push(status.trim().toUpperCase());
    }

    query += ` ORDER BY p.created_at DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    const projects = db.prepare(query).all(...params);

    // Aggregate log consumption in a single query instead of per-project N+1 calls
    const allLogs = db
      .prepare('SELECT project_id, duration_seconds, hourly_rate_minor FROM time_logs WHERE owner_id = ?')
      .all(req.user.id);
    const logsByProject = new Map();
    for (const log of allLogs) {
      let stats = logsByProject.get(log.project_id);
      if (!stats) {
        stats = { totalSeconds: 0, consumedMinor: 0 };
        logsByProject.set(log.project_id, stats);
      }
      stats.totalSeconds += log.duration_seconds;
      stats.consumedMinor += lineAmountMinor(log.duration_seconds, log.hourly_rate_minor);
    }

    const enriched = projects.map(p => {
      const stats = logsByProject.get(p.id) || { totalSeconds: 0, consumedMinor: 0 };
      const burnRatePercentage = p.budget_minor > 0
        ? Math.round((stats.consumedMinor / p.budget_minor) * 100)
        : 0;

      return {
        ...p,
        totalLoggedSeconds: stats.totalSeconds,
        totalLoggedHours: Number((stats.totalSeconds / 3600).toFixed(2)),
        budgetConsumedMinor: stats.consumedMinor,
        budgetRemainingMinor: Math.max(0, p.budget_minor - stats.consumedMinor),
        burnRatePercentage
      };
    });

    return res.json({
      success: true,
      data: enriched
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects - Create project
router.post('/', (req, res, next) => {
  try {
    const { clientId, title, budgetMinor, currency } = req.body;

    const clientIdRes = parseRequiredString(clientId, 'clientId', 64);
    const titleRes = parseRequiredString(title, 'title', 200);
    const currencyRes = parseCurrencyCode(currency, 'USD');

    if (clientIdRes.error) return validationError(res, clientIdRes.error);
    if (titleRes.error) return validationError(res, titleRes.error);
    if (currencyRes.error) return validationError(res, currencyRes.error);
    if (budgetMinor === undefined) return validationError(res, 'budgetMinor is required');

    // Verify client belongs to current user
    const client = db.prepare('SELECT id FROM clients WHERE id = ? AND owner_id = ?').get(clientIdRes.value, req.user.id);
    if (!client) {
      return res.status(404).json({
        success: false,
        error: { code: 'CLIENT_NOT_FOUND', message: 'Associated client not found' }
      });
    }

    const budget = Number(budgetMinor);
    if (!Number.isSafeInteger(budget) || budget < 0) {
      return validationError(res, 'budgetMinor must be a non-negative integer in cents');
    }

    const projectId = 'p_' + randomUUID().slice(0, 8);
    db.prepare(`
      INSERT INTO projects (id, owner_id, client_id, title, budget_minor, currency, status)
      VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')
    `).run(projectId, req.user.id, clientIdRes.value, titleRes.value, budget, currencyRes.value);

    const created = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);

    return res.status(201).json({
      success: true,
      data: created
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/projects/:id - Detail view with tasks and logs
router.get('/:id', (req, res, next) => {
  try {
    const project = db.prepare(`
      SELECT p.*, c.name as client_name, c.contact as client_contact, c.hourly_rate_minor as client_rate
      FROM projects p
      JOIN clients c ON c.id = p.client_id
      WHERE p.id = ? AND p.owner_id = ?
    `).get(req.params.id, req.user.id);

    if (!project) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Project not found' }
      });
    }

    const tasks = db.prepare('SELECT * FROM tasks WHERE project_id = ? AND owner_id = ? ORDER BY due_date ASC').all(project.id, req.user.id);
    const logs = db.prepare('SELECT * FROM time_logs WHERE project_id = ? AND owner_id = ? ORDER BY started_at DESC').all(project.id, req.user.id);

    let consumedMinor = 0;
    let totalSeconds = 0;
    for (const log of logs) {
      totalSeconds += log.duration_seconds;
      consumedMinor += lineAmountMinor(log.duration_seconds, log.hourly_rate_minor);
    }

    const burnRatePercentage = project.budget_minor > 0 
      ? Math.round((consumedMinor / project.budget_minor) * 100) 
      : 0;

    return res.json({
      success: true,
      data: {
        ...project,
        tasks,
        timeLogs: logs,
        totalLoggedSeconds: totalSeconds,
        totalLoggedHours: Number((totalSeconds / 3600).toFixed(2)),
        budgetConsumedMinor: consumedMinor,
        budgetRemainingMinor: Math.max(0, project.budget_minor - consumedMinor),
        burnRatePercentage
      }
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/projects/:id - Update project
router.put('/:id', (req, res, next) => {
  try {
    const project = db.prepare('SELECT * FROM projects WHERE id = ? AND owner_id = ?').get(req.params.id, req.user.id);
    if (!project) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Project not found' }
      });
    }

    const { title, budgetMinor, status } = req.body;
    const titleRes = title !== undefined ? parseRequiredString(title, 'title', 200) : { value: project.title };
    if (titleRes.error) return validationError(res, titleRes.error);

    let updatedStatus = project.status;
    if (status !== undefined) {
      const statusRes = parseRequiredString(status, 'status', 20);
      if (statusRes.error) return validationError(res, statusRes.error);
      updatedStatus = statusRes.value.toUpperCase();
    }

    const updatedBudget = budgetMinor !== undefined ? Number(budgetMinor) : project.budget_minor;
    if (!Number.isSafeInteger(updatedBudget) || updatedBudget < 0) {
      return validationError(res, 'budgetMinor must be a non-negative integer in cents');
    }

    if (!['ACTIVE', 'COMPLETED'].includes(updatedStatus)) {
      return validationError(res, 'Status must be ACTIVE or COMPLETED');
    }

    db.prepare(`
      UPDATE projects
      SET title = ?, budget_minor = ?, status = ?
      WHERE id = ? AND owner_id = ?
    `).run(titleRes.value, updatedBudget, updatedStatus, project.id, req.user.id);

    const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(project.id);

    return res.json({
      success: true,
      data: updated
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/projects/:id
router.delete('/:id', (req, res, next) => {
  try {
    const project = db.prepare('SELECT id FROM projects WHERE id = ? AND owner_id = ?').get(req.params.id, req.user.id);
    if (!project) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Project not found' }
      });
    }

    db.prepare('DELETE FROM projects WHERE id = ? AND owner_id = ?').run(project.id, req.user.id);

    return res.json({
      success: true,
      data: { message: 'Project deleted successfully' }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
