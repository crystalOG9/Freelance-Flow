const express = require('express');
const { randomUUID } = require('node:crypto');
const { db } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const { lineAmountMinor } = require('../utils/core.cjs');
const {
  parseRequiredString,
  parseOptionalString,
  parsePagination,
  validationError
} = require('../utils/validators');

const router = express.Router();
router.use(requireAuth);

// GET /api/time-logs/active - Fetch running timer if any
router.get('/active', (req, res, next) => {
  try {
    const active = db.prepare(`
      SELECT tl.*, p.title as project_title, c.name as client_name
      FROM time_logs tl
      JOIN projects p ON p.id = tl.project_id
      JOIN clients c ON c.id = p.client_id
      WHERE tl.owner_id = ? AND tl.ended_at IS NULL
      LIMIT 1
    `).get(req.user.id);

    return res.json({
      success: true,
      data: active || null
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/time-logs/start - Start real-time stopwatch
router.post('/start', (req, res, next) => {
  try {
    const { projectId, description } = req.body;

    const projectRes = parseRequiredString(projectId, 'projectId', 64);
    if (projectRes.error) return validationError(res, projectRes.error);
    const descRes = parseOptionalString(description, 'description', 500);
    if (descRes.error) return validationError(res, descRes.error);

    // Verify project belongs to user and get client rate
    const project = db.prepare(`
      SELECT p.id, p.title, c.hourly_rate_minor, c.currency
      FROM projects p
      JOIN clients c ON c.id = p.client_id
      WHERE p.id = ? AND p.owner_id = ?
    `).get(projectRes.value, req.user.id);

    if (!project) {
      return res.status(404).json({
        success: false,
        error: { code: 'PROJECT_NOT_FOUND', message: 'Project not found' }
      });
    }

    // Enforce single active timer constraint
    const existing = db.prepare(`
      SELECT tl.id, p.title
      FROM time_logs tl
      JOIN projects p ON p.id = tl.project_id
      WHERE tl.owner_id = ? AND tl.ended_at IS NULL
    `).get(req.user.id);

    if (existing) {
      return res.status(409).json({
        success: false,
        error: {
          code: 'ACTIVE_TIMER_EXISTS',
          message: `An active timer is already running for project "${existing.title}". Stop it before starting a new one.`
        }
      });
    }

    const logId = 'tl_' + randomUUID().slice(0, 8);
    const startedAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO time_logs (
        id, owner_id, project_id, started_at, ended_at, 
        duration_seconds, hourly_rate_minor, currency, description
      ) VALUES (?, ?, ?, ?, NULL, 0, ?, ?, ?)
    `).run(
      logId,
      req.user.id,
      project.id,
      startedAt,
      project.hourly_rate_minor,
      project.currency,
      descRes.value || 'Stopwatch session'
    );

    const created = db.prepare(`
      SELECT tl.*, p.title as project_title, c.name as client_name
      FROM time_logs tl
      JOIN projects p ON p.id = tl.project_id
      JOIN clients c ON c.id = p.client_id
      WHERE tl.id = ?
    `).get(logId);

    return res.status(201).json({
      success: true,
      data: created
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/time-logs/stop - Stop running stopwatch with authoritative duration
router.post('/stop', (req, res, next) => {
  try {
    const { id } = req.body;
    let query = 'SELECT * FROM time_logs WHERE owner_id = ? AND ended_at IS NULL';
    const params = [req.user.id];

    if (id) {
      query += ' AND id = ?';
      params.push(id);
    }

    const log = db.prepare(query).get(...params);
    if (!log) {
      return res.status(404).json({
        success: false,
        error: { code: 'NO_ACTIVE_TIMER', message: 'No active running timer found to stop' }
      });
    }

    const endedAt = new Date().toISOString();
    const startMs = new Date(log.started_at).getTime();
    const endMs = new Date(endedAt).getTime();
    const durationSeconds = Math.max(1, Math.round((endMs - startMs) / 1000));

    db.prepare(`
      UPDATE time_logs
      SET ended_at = ?, duration_seconds = ?
      WHERE id = ? AND owner_id = ?
    `).run(endedAt, durationSeconds, log.id, req.user.id);

    const updated = db.prepare(`
      SELECT tl.*, p.title as project_title, c.name as client_name
      FROM time_logs tl
      JOIN projects p ON p.id = tl.project_id
      JOIN clients c ON c.id = p.client_id
      WHERE tl.id = ?
    `).get(log.id);

    const billableAmountMinor = lineAmountMinor(updated.duration_seconds, updated.hourly_rate_minor);

    return res.json({
      success: true,
      data: {
        ...updated,
        billableAmountMinor
      }
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/time-logs/manual - Log past work
router.post('/manual', (req, res, next) => {
  try {
    const { projectId, durationSeconds, durationHours, startedAt, description } = req.body;

    const projectRes = parseRequiredString(projectId, 'projectId', 64);
    if (projectRes.error) return validationError(res, projectRes.error);
    const descRes = parseOptionalString(description, 'description', 500);
    if (descRes.error) return validationError(res, descRes.error);

    // Calculate duration in seconds
    let seconds = 0;
    if (durationSeconds !== undefined) {
      seconds = Number(durationSeconds);
    } else if (durationHours !== undefined) {
      seconds = Math.round(Number(durationHours) * 3600);
    }

    if (!Number.isSafeInteger(seconds) || seconds <= 0 || seconds > 86400 * 31) {
      return validationError(res, 'Duration must be a positive integer within 31 days');
    }

    if (startedAt !== undefined) {
      const parsedStart = new Date(startedAt);
      if (isNaN(parsedStart.getTime())) {
        return validationError(res, 'startedAt must be a valid ISO date or timestamp');
      }
    }

    // Verify project belongs to user and get client rate snapshot
    const project = db.prepare(`
      SELECT p.id, c.hourly_rate_minor, c.currency
      FROM projects p
      JOIN clients c ON c.id = p.client_id
      WHERE p.id = ? AND p.owner_id = ?
    `).get(projectRes.value, req.user.id);

    if (!project) {
      return res.status(404).json({
        success: false,
        error: { code: 'PROJECT_NOT_FOUND', message: 'Project not found' }
      });
    }

    const logId = 'tl_' + randomUUID().slice(0, 8);
    const startTimestamp = startedAt ? new Date(startedAt).toISOString() : new Date().toISOString();
    const endTimestamp = new Date(new Date(startTimestamp).getTime() + seconds * 1000).toISOString();

    db.prepare(`
      INSERT INTO time_logs (
        id, owner_id, project_id, started_at, ended_at, 
        duration_seconds, hourly_rate_minor, currency, description
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      logId,
      req.user.id,
      project.id,
      startTimestamp,
      endTimestamp,
      seconds,
      project.hourly_rate_minor,
      project.currency,
      descRes.value || 'Manual time entry'
    );

    const created = db.prepare(`
      SELECT tl.*, p.title as project_title, c.name as client_name
      FROM time_logs tl
      JOIN projects p ON p.id = tl.project_id
      JOIN clients c ON c.id = p.client_id
      WHERE tl.id = ?
    `).get(logId);

    return res.status(201).json({
      success: true,
      data: {
        ...created,
        billableAmountMinor: lineAmountMinor(created.duration_seconds, created.hourly_rate_minor)
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/time-logs - List logs with filters
router.get('/', (req, res, next) => {
  try {
    const { projectId, clientId, isBilled } = req.query;
    const { limit, offset } = parsePagination(req.query);
    let query = `
      SELECT tl.*, p.title as project_title, c.name as client_name, c.id as client_id
      FROM time_logs tl
      JOIN projects p ON p.id = tl.project_id
      JOIN clients c ON c.id = p.client_id
      WHERE tl.owner_id = ?
    `;
    const params = [req.user.id];

    if (projectId && typeof projectId === 'string') {
      query += ` AND tl.project_id = ?`;
      params.push(projectId.trim());
    }
    if (clientId && typeof clientId === 'string') {
      query += ` AND c.id = ?`;
      params.push(clientId.trim());
    }
    if (isBilled === 'true') {
      query += ` AND tl.invoice_id IS NOT NULL`;
    } else if (isBilled === 'false') {
      query += ` AND tl.invoice_id IS NULL AND tl.ended_at IS NOT NULL`;
    }

    query += ` ORDER BY tl.started_at DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);
    const logs = db.prepare(query).all(...params);

    const enriched = logs.map(l => ({
      ...l,
      durationHours: Number((l.duration_seconds / 3600).toFixed(2)),
      billableAmountMinor: lineAmountMinor(l.duration_seconds, l.hourly_rate_minor)
    }));

    return res.json({
      success: true,
      data: enriched
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/time-logs/:id - Delete an unbilled time log
router.delete('/:id', (req, res, next) => {
  try {
    const log = db.prepare('SELECT * FROM time_logs WHERE id = ? AND owner_id = ?').get(req.params.id, req.user.id);
    if (!log) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Time log not found' }
      });
    }

    if (log.invoice_id) {
      return res.status(400).json({
        success: false,
        error: { code: 'ALREADY_BILLED', message: 'Cannot delete an invoiced time log' }
      });
    }

    db.prepare('DELETE FROM time_logs WHERE id = ? AND owner_id = ?').run(log.id, req.user.id);

    return res.json({
      success: true,
      data: { message: 'Time log deleted successfully' }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
