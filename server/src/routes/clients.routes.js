const express = require('express');
const { randomUUID } = require('node:crypto');
const { db } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const {
  parseRequiredString,
  parseOptionalString,
  parseCurrencyCode,
  parsePagination,
  validationError
} = require('../utils/validators');

const router = express.Router();
router.use(requireAuth);

// GET /api/clients - List all clients owned by current user
router.get('/', (req, res, next) => {
  try {
    const { limit, offset } = parsePagination(req.query);
    const clients = db.prepare(`
      SELECT c.*, 
        (SELECT COUNT(*) FROM projects p WHERE p.client_id = c.id AND p.owner_id = c.owner_id) as project_count
      FROM clients c
      WHERE c.owner_id = ?
      ORDER BY c.created_at DESC
      LIMIT ? OFFSET ?
    `).all(req.user.id, limit, offset);

    return res.json({
      success: true,
      data: clients
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/clients - Create client (Enforces Free Tier 2-client ceiling)
router.post('/', (req, res, next) => {
  try {
    const { name, hourlyRateMinor, currency, contact } = req.body;

    const nameRes = parseRequiredString(name, 'name', 200);
    const contactRes = parseRequiredString(contact, 'contact', 255);
    const currencyRes = parseCurrencyCode(currency, 'USD');

    if (nameRes.error) return validationError(res, nameRes.error);
    if (contactRes.error) return validationError(res, contactRes.error);
    if (currencyRes.error) return validationError(res, currencyRes.error);

    if (hourlyRateMinor === undefined) {
      return validationError(res, 'hourlyRateMinor is required');
    }
    const rate = Number(hourlyRateMinor);
    if (!Number.isSafeInteger(rate) || rate < 0) {
      return validationError(res, 'hourlyRateMinor must be a non-negative integer in cents');
    }

    const clientId = 'c_' + randomUUID().slice(0, 8);
    db.exec('BEGIN IMMEDIATE;');
    try {
      // Transactional Freemium Limit Check against live user record
      const userRow = db.prepare('SELECT plan FROM users WHERE id = ?').get(req.user.id);
      const activePlan = userRow?.plan || req.user.plan;
      const countRow = db.prepare('SELECT COUNT(*) as count FROM clients WHERE owner_id = ?').get(req.user.id);
      const clientCount = countRow ? countRow.count : 0;

      if (activePlan === 'FREE' && clientCount >= 2) {
        db.exec('ROLLBACK;');
        return res.status(403).json({
          success: false,
          error: {
            code: 'TIER_LIMIT_REACHED',
            message: 'Free tier is limited to 2 clients. Upgrade to Pro for unlimited clients.'
          }
        });
      }

      db.prepare(`
        INSERT INTO clients (id, owner_id, name, hourly_rate_minor, currency, contact)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(clientId, req.user.id, nameRes.value, rate, currencyRes.value, contactRes.value);

      db.exec('COMMIT;');
    } catch (txErr) {
      db.exec('ROLLBACK;');
      throw txErr;
    }

    const newClient = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId);

    return res.status(201).json({
      success: true,
      data: newClient
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/clients/:id - Scoped detail view
router.get('/:id', (req, res, next) => {
  try {
    const client = db.prepare('SELECT * FROM clients WHERE id = ? AND owner_id = ?').get(req.params.id, req.user.id);
    if (!client) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Client not found' }
      });
    }

    const projects = db.prepare('SELECT * FROM projects WHERE client_id = ? AND owner_id = ? ORDER BY created_at DESC').all(client.id, req.user.id);

    return res.json({
      success: true,
      data: { ...client, projects }
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/clients/:id - Update client info
router.put('/:id', (req, res, next) => {
  try {
    const client = db.prepare('SELECT * FROM clients WHERE id = ? AND owner_id = ?').get(req.params.id, req.user.id);
    if (!client) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Client not found' }
      });
    }

    const { name, hourlyRateMinor, currency, contact } = req.body;
    const nameRes = name !== undefined ? parseRequiredString(name, 'name', 200) : { value: client.name };
    const contactRes = contact !== undefined ? parseRequiredString(contact, 'contact', 255) : { value: client.contact };
    const currencyRes = currency !== undefined ? parseCurrencyCode(currency, client.currency) : { value: client.currency };

    if (nameRes.error) return validationError(res, nameRes.error);
    if (contactRes.error) return validationError(res, contactRes.error);
    if (currencyRes.error) return validationError(res, currencyRes.error);

    const updatedRate = hourlyRateMinor !== undefined ? Number(hourlyRateMinor) : client.hourly_rate_minor;
    if (!Number.isSafeInteger(updatedRate) || updatedRate < 0) {
      return validationError(res, 'hourlyRateMinor must be a non-negative integer in cents');
    }

    const cleanOpt = parseOptionalString(req.body?.note, 'note', 100);
    if (cleanOpt.error) return validationError(res, cleanOpt.error);

    db.prepare(`
      UPDATE clients 
      SET name = ?, hourly_rate_minor = ?, currency = ?, contact = ?
      WHERE id = ? AND owner_id = ?
    `).run(nameRes.value, updatedRate, currencyRes.value, contactRes.value, client.id, req.user.id);

    const updated = db.prepare('SELECT * FROM clients WHERE id = ?').get(client.id);

    return res.json({
      success: true,
      data: updated
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/clients/:id - Delete client
router.delete('/:id', (req, res, next) => {
  try {
    const client = db.prepare('SELECT * FROM clients WHERE id = ? AND owner_id = ?').get(req.params.id, req.user.id);
    if (!client) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Client not found' }
      });
    }

    db.prepare('DELETE FROM clients WHERE id = ? AND owner_id = ?').run(client.id, req.user.id);

    return res.json({
      success: true,
      data: { message: 'Client deleted successfully' }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
