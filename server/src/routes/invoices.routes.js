const express = require('express');
const { randomUUID } = require('node:crypto');
const { db } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const { lineAmountMinor, calculateInvoiceTotals } = require('../utils/core.cjs');
const { parsePagination } = require('../utils/validators');
const { generateInvoicePdfBuffer, sanitizePdfText } = require('../services/invoicePdf.service');

const router = express.Router();
router.use(requireAuth);

function parseIsoDateOnly(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const date = new Date(`${trimmed}T00:00:00.000Z`);
  if (isNaN(date.getTime()) || !date.toISOString().startsWith(trimmed)) {
    return null;
  }
  return trimmed;
}

function validateOptionalDateRange(startDate, endDate) {
  let normalizedStart = null;
  let normalizedEnd = null;

  if (startDate !== undefined && startDate !== null && startDate !== '') {
    normalizedStart = parseIsoDateOnly(startDate);
    if (!normalizedStart) {
      return { error: 'startDate must be a valid YYYY-MM-DD date' };
    }
  }

  if (endDate !== undefined && endDate !== null && endDate !== '') {
    normalizedEnd = parseIsoDateOnly(endDate);
    if (!normalizedEnd) {
      return { error: 'endDate must be a valid YYYY-MM-DD date' };
    }
  }

  if (normalizedStart && normalizedEnd && normalizedStart > normalizedEnd) {
    return { error: 'startDate cannot be after endDate' };
  }

  return { startDate: normalizedStart, endDate: normalizedEnd };
}

function getNextInvoiceNumber(ownerId) {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const rows = db
    .prepare('SELECT invoice_number FROM invoices WHERE owner_id = ? AND invoice_number LIKE ?')
    .all(ownerId, `${prefix}%`);

  let maxSeq = 0;
  for (const row of rows) {
    const tail = String(row.invoice_number || '').slice(prefix.length);
    const num = Number.parseInt(tail, 10);
    if (Number.isSafeInteger(num) && num > maxSeq) {
      maxSeq = num;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

function hydrateInvoiceQuery(whereClause, params) {
  return db
    .prepare(`
      SELECT
        i.*,
        COALESCE(i.client_name, c.name) AS client_name,
        COALESCE(i.client_contact, c.contact) AS client_contact,
        COALESCE(i.seller_name, u.display_name) AS seller_name,
        COALESCE(i.seller_email, u.email) AS seller_email
      FROM invoices i
      JOIN clients c ON c.id = i.client_id
      JOIN users u ON u.id = i.owner_id
      ${whereClause}
    `)
    .get(...params);
}

function getInvoiceItems(invoiceId) {
  return db
    .prepare(`
      SELECT
        ii.*,
        COALESCE(NULLIF(TRIM(ii.project_title), ''), p.title) AS project_title,
        COALESCE(NULLIF(TRIM(ii.work_date), ''), substr(tl.started_at, 1, 10)) AS work_date
      FROM invoice_items ii
      LEFT JOIN time_logs tl ON tl.id = ii.time_log_id
      LEFT JOIN projects p ON p.id = tl.project_id
      WHERE ii.invoice_id = ?
      ORDER BY ii.id ASC
    `)
    .all(invoiceId);
}

// GET /api/invoices/unbilled - Fetch eligible unbilled time logs for a client & date range
router.get('/unbilled', (req, res, next) => {
  try {
    const { clientId, startDate, endDate } = req.query;

    if (!clientId) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'clientId is required' }
      });
    }

    const client = db
      .prepare('SELECT id, name, contact, hourly_rate_minor, currency FROM clients WHERE id = ? AND owner_id = ?')
      .get(clientId, req.user.id);

    if (!client) {
      return res.status(404).json({
        success: false,
        error: { code: 'CLIENT_NOT_FOUND', message: 'Client not found' }
      });
    }

    const range = validateOptionalDateRange(startDate, endDate);
    if (range.error) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_DATE_RANGE', message: range.error }
      });
    }

    let query = `
      SELECT tl.*, p.title AS project_title, c.name AS client_name
      FROM time_logs tl
      JOIN projects p ON p.id = tl.project_id
      JOIN clients c ON c.id = p.client_id
      WHERE tl.owner_id = ?
        AND p.client_id = ?
        AND tl.invoice_id IS NULL
        AND tl.ended_at IS NOT NULL
    `;
    const params = [req.user.id, client.id];

    if (range.startDate) {
      query += ' AND tl.started_at >= ?';
      params.push(`${range.startDate}T00:00:00.000Z`);
    }
    if (range.endDate) {
      query += ' AND tl.started_at <= ?';
      params.push(`${range.endDate}T23:59:59.999Z`);
    }

    query += ' ORDER BY tl.started_at ASC';
    const logs = db.prepare(query).all(...params);

    let totalSeconds = 0;
    const enriched = logs.map(l => {
      totalSeconds += l.duration_seconds;
      return {
        ...l,
        workDate: l.started_at ? String(l.started_at).slice(0, 10) : null,
        durationHours: Number((l.duration_seconds / 3600).toFixed(2)),
        billableAmountMinor: lineAmountMinor(l.duration_seconds, l.hourly_rate_minor)
      };
    });

    const totalAmountMinor = enriched.reduce((sum, l) => sum + l.billableAmountMinor, 0);

    return res.json({
      success: true,
      data: {
        client,
        logs: enriched,
        totalCount: enriched.length,
        totalSeconds,
        totalHours: Number((totalSeconds / 3600).toFixed(2)),
        totalAmountMinor
      }
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/invoices/generate - Atomically generate invoice & lock unbilled time logs
router.post('/generate', (req, res, next) => {
  try {
    const {
      clientId,
      timeLogIds,
      startDate,
      endDate,
      dueDate,
      discountMinor = 0,
      taxRateBps = 0,
      notes = '',
      paymentInstructions = '',
      sellerBusiness = '',
    } = req.body;

    if (!clientId || typeof clientId !== 'string') {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'clientId is required' }
      });
    }

    const range = validateOptionalDateRange(startDate, endDate);
    if (range.error) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_DATE_RANGE', message: range.error }
      });
    }

    let normalizedDueDate = null;
    if (dueDate !== undefined && dueDate !== null && dueDate !== '') {
      normalizedDueDate = parseIsoDateOnly(dueDate);
      if (!normalizedDueDate) {
        return res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'dueDate must be a valid YYYY-MM-DD date' }
        });
      }
    }

    const parsedDiscount = Number(discountMinor);
    if (!Number.isSafeInteger(parsedDiscount) || parsedDiscount < 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'discountMinor must be a non-negative integer' }
      });
    }

    const parsedTaxBps = Number(taxRateBps);
    if (!Number.isSafeInteger(parsedTaxBps) || parsedTaxBps < 0 || parsedTaxBps > 10000) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'taxRateBps must be an integer between 0 and 10000' }
      });
    }

    const hasExplicitIds = Array.isArray(timeLogIds);
    if (hasExplicitIds && timeLogIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_ELIGIBLE_LOGS', message: 'At least one eligible unbilled time log is required' }
      });
    }
    if (!hasExplicitIds && !range.startDate && !range.endDate) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Provide timeLogIds or a valid startDate/endDate range'
        }
      });
    }

    // Verify client ownership
    const client = db
      .prepare('SELECT * FROM clients WHERE id = ? AND owner_id = ?')
      .get(clientId, req.user.id);

    if (!client) {
      return res.status(404).json({
        success: false,
        error: { code: 'CLIENT_NOT_FOUND', message: 'Client not found' }
      });
    }

    // Idempotency deduplication for retries
    const rawIdemKey = req.get('Idempotency-Key') || req.body.idempotencyKey;
    const idempotencyKey = typeof rawIdemKey === 'string' && rawIdemKey.trim()
      ? rawIdemKey.trim().slice(0, 128)
      : null;

    if (idempotencyKey) {
      const existing = hydrateInvoiceQuery(
        'WHERE i.owner_id = ? AND i.idempotency_key = ?',
        [req.user.id, idempotencyKey]
      );
      if (existing) {
        const existingItems = db
          .prepare('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC')
          .all(existing.id);
        return res.status(200).json({
          success: true,
          data: {
            ...existing,
            items: existingItems,
            idempotentReplay: true
          }
        });
      }
    }

    db.exec('BEGIN IMMEDIATE;');
    try {
      let logs = [];

      if (hasExplicitIds) {
        const uniqueIds = [...new Set(timeLogIds.map(id => String(id).trim()).filter(Boolean))];
        if (uniqueIds.length === 0 || uniqueIds.length !== timeLogIds.length) {
          db.exec('ROLLBACK;');
          return res.status(400).json({
            success: false,
            error: { code: 'VALIDATION_ERROR', message: 'timeLogIds must contain unique valid IDs' }
          });
        }

        const placeholders = uniqueIds.map(() => '?').join(',');
        logs = db
          .prepare(`
            SELECT tl.*, p.title AS project_title
            FROM time_logs tl
            JOIN projects p ON p.id = tl.project_id
            WHERE tl.id IN (${placeholders}) AND tl.owner_id = ? AND p.client_id = ?
            ORDER BY tl.started_at ASC
          `)
          .all(...uniqueIds, req.user.id, client.id);

        if (logs.length !== uniqueIds.length) {
          db.exec('ROLLBACK;');
          return res.status(400).json({
            success: false,
            error: {
              code: 'INVALID_TIME_LOGS',
              message: 'One or more time logs were not found or do not belong to this client'
            }
          });
        }
      } else {
        let rangeSql = `
          SELECT tl.*, p.title AS project_title
          FROM time_logs tl
          JOIN projects p ON p.id = tl.project_id
          WHERE tl.owner_id = ?
            AND p.client_id = ?
            AND tl.invoice_id IS NULL
            AND tl.ended_at IS NOT NULL
        `;
        const rangeParams = [req.user.id, client.id];
        if (range.startDate) {
          rangeSql += ' AND tl.started_at >= ?';
          rangeParams.push(`${range.startDate}T00:00:00.000Z`);
        }
        if (range.endDate) {
          rangeSql += ' AND tl.started_at <= ?';
          rangeParams.push(`${range.endDate}T23:59:59.999Z`);
        }
        rangeSql += ' ORDER BY tl.started_at ASC';
        logs = db.prepare(rangeSql).all(...rangeParams);

        if (logs.length === 0) {
          db.exec('ROLLBACK;');
          return res.status(400).json({
            success: false,
            error: {
              code: 'NO_ELIGIBLE_LOGS',
              message: 'No eligible unbilled time logs found for the selected client and date range'
            }
          });
        }
      }

      // Disallow active running timers or out-of-range logs
      const runningLog = logs.find(l => l.ended_at === null);
      if (runningLog) {
        db.exec('ROLLBACK;');
        return res.status(400).json({
          success: false,
          error: {
            code: 'ACTIVE_TIMER_INELIGIBLE',
            message: 'Stop an active running timer before billing it on an invoice'
          }
        });
      }

      if (range.startDate || range.endDate) {
        const startBound = range.startDate ? `${range.startDate}T00:00:00.000Z` : null;
        const endBound = range.endDate ? `${range.endDate}T23:59:59.999Z` : null;
        const outOfRange = logs.find(
          l => (startBound && l.started_at < startBound) || (endBound && l.started_at > endBound)
        );
        if (outOfRange) {
          db.exec('ROLLBACK;');
          return res.status(400).json({
            success: false,
            error: {
              code: 'LOG_OUTSIDE_DATE_RANGE',
              message: `Time log ${outOfRange.id} falls outside the requested date range`
            }
          });
        }
      }

      // Duplicate billing guard
      const alreadyBilled = logs.filter(l => l.invoice_id !== null);
      if (alreadyBilled.length > 0) {
        db.exec('ROLLBACK;');
        return res.status(409).json({
          success: false,
          error: {
            code: 'LOG_ALREADY_BILLED',
            message: `Time log ${alreadyBilled[0].id} has already been invoiced.`
          }
        });
      }

      // Server-computed minor-unit arithmetic using BigInt half-up rounding
      let subtotalMinor = 0;
      const lineItems = logs.map((l, idx) => {
        const lineTotal = lineAmountMinor(l.duration_seconds, l.hourly_rate_minor);
        subtotalMinor += lineTotal;
        const workDate = l.started_at ? String(l.started_at).slice(0, 10) : null;
        const desc = sanitizePdfText(l.description, 'Logged hours').slice(0, 500);
        return {
          id: `item_${String(idx + 1).padStart(2, '0')}_${randomUUID().slice(0, 8)}`,
          timeLogId: l.id,
          projectTitle: sanitizePdfText(l.project_title, 'Project').slice(0, 200),
          workDate,
          description: `${sanitizePdfText(l.project_title, 'Project')}: ${desc}`,
          durationSeconds: l.duration_seconds,
          hourlyRateMinor: l.hourly_rate_minor,
          amountMinor: lineTotal
        };
      });

      if (parsedDiscount > subtotalMinor) {
        db.exec('ROLLBACK;');
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Discount cannot exceed the invoice subtotal'
          }
        });
      }

      const totals = calculateInvoiceTotals({
        subtotalMinor,
        discountMinor: parsedDiscount,
        taxRateBps: parsedTaxBps
      });

      const invoiceNumber = getNextInvoiceNumber(req.user.id);
      const invoiceId = 'inv_' + randomUUID().slice(0, 8);
      const today = new Date().toISOString().split('T')[0];
      const targetDueDate =
        normalizedDueDate || new Date(Date.now() + 14 * 86400 * 1000).toISOString().split('T')[0];

      const cleanNotes = sanitizePdfText(notes).slice(0, 1000) || null;
      const cleanInstructions = sanitizePdfText(paymentInstructions).slice(0, 1000) || null;
      const cleanBusiness = sanitizePdfText(sellerBusiness).slice(0, 200) || null;

      // 1. Insert Invoice with snapshotted seller/client metadata & totals
      db.prepare(`
        INSERT INTO invoices (
          id, owner_id, client_id, invoice_number,
          subtotal_minor, discount_minor, tax_rate_bps, tax_amount_minor,
          total_amount_minor, paid_amount_minor, currency, status,
          issue_date, due_date, date_range_start, date_range_end,
          seller_name, seller_email, seller_business,
          client_name, client_contact, notes, payment_instructions, idempotency_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'ISSUED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        invoiceId,
        req.user.id,
        client.id,
        invoiceNumber,
        totals.subtotalMinor,
        totals.discountMinor,
        totals.taxRateBps,
        totals.taxAmountMinor,
        totals.totalAmountMinor,
        client.currency || 'USD',
        today,
        targetDueDate,
        range.startDate,
        range.endDate,
        req.user.displayName,
        req.user.email,
        cleanBusiness,
        client.name,
        client.contact,
        cleanNotes,
        cleanInstructions,
        idempotencyKey
      );

      // 2. Insert Immutable Invoice Line Item Snapshots
      const insertItem = db.prepare(`
        INSERT INTO invoice_items (
          id, invoice_id, time_log_id, project_title, work_date,
          description, duration_seconds, hourly_rate_minor, amount_minor
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const item of lineItems) {
        insertItem.run(
          item.id,
          invoiceId,
          item.timeLogId,
          item.projectTitle,
          item.workDate,
          item.description,
          item.durationSeconds,
          item.hourlyRateMinor,
          item.amountMinor
        );
      }

      // 3. Atomically lock time logs only if still unbilled
      const lockLog = db.prepare(
        'UPDATE time_logs SET invoice_id = ? WHERE id = ? AND owner_id = ? AND invoice_id IS NULL'
      );
      for (const item of lineItems) {
        const result = lockLog.run(invoiceId, item.timeLogId, req.user.id);
        if (result.changes !== 1) {
          db.exec('ROLLBACK;');
          return res.status(409).json({
            success: false,
            error: {
              code: 'LOG_ALREADY_BILLED',
              message: `Time log ${item.timeLogId} could not be locked because it was already invoiced.`
            }
          });
        }
      }

      // 4. Write audit log
      db.prepare(`
        INSERT INTO invoice_audit_logs (
          id, invoice_id, owner_id, action, previous_status, new_status, paid_amount_minor, note
        ) VALUES (?, ?, ?, 'CREATED', NULL, 'ISSUED', 0, ?)
      `).run(
        'aud_' + randomUUID().slice(0, 8),
        invoiceId,
        req.user.id,
        `Issued ${invoiceNumber} for ${lineItems.length} time log(s)`
      );

      db.exec('COMMIT;');

      const createdInvoice = hydrateInvoiceQuery('WHERE i.id = ?', [invoiceId]);
      const items = db
        .prepare('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC')
        .all(invoiceId);

      return res.status(201).json({
        success: true,
        data: {
          ...createdInvoice,
          items
        }
      });
    } catch (err) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback if transaction already closed
      }
      throw err;
    }
  } catch (err) {
    next(err);
  }
});

// GET /api/invoices/analytics/revenue - Monthly revenue summary for Recharts
router.get('/analytics/revenue', (req, res, next) => {
  try {
    const invoices = db
      .prepare(`
        SELECT issue_date, total_amount_minor, paid_amount_minor, status
        FROM invoices
        WHERE owner_id = ? AND status != 'VOID'
        ORDER BY issue_date ASC
      `)
      .all(req.user.id);

    const monthlyMap = {};
    for (const inv of invoices) {
      const month = inv.issue_date.slice(0, 7);
      if (!monthlyMap[month]) {
        monthlyMap[month] = { month, invoicedMinor: 0, paidMinor: 0, outstandingMinor: 0 };
      }

      const total = Number(inv.total_amount_minor) || 0;
      const effectivePaid =
        inv.status === 'PAID'
          ? total
          : inv.status === 'PARTIAL'
          ? Math.min(total, Number(inv.paid_amount_minor) || 0)
          : 0;

      monthlyMap[month].invoicedMinor += total;
      monthlyMap[month].paidMinor += effectivePaid;
      monthlyMap[month].outstandingMinor += Math.max(0, total - effectivePaid);
    }

    return res.json({
      success: true,
      data: Object.values(monthlyMap)
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/invoices - List invoices with search & filtering
router.get('/', (req, res, next) => {
  try {
    const { status, clientId, search } = req.query;
    let sql = `
      SELECT
        i.*,
        COALESCE(i.client_name, c.name) AS client_name,
        COALESCE(i.client_contact, c.contact) AS client_contact,
        (SELECT COUNT(*) FROM invoice_items ii WHERE ii.invoice_id = i.id) AS item_count
      FROM invoices i
      JOIN clients c ON c.id = i.client_id
      WHERE i.owner_id = ?
    `;
    const params = [req.user.id];

    if (status && status !== 'ALL') {
      sql += ' AND i.status = ?';
      params.push(String(status).trim().toUpperCase());
    }
    if (clientId) {
      sql += ' AND i.client_id = ?';
      params.push(String(clientId).trim());
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim().toLowerCase()}%`;
      sql += ' AND (LOWER(i.invoice_number) LIKE ? OR LOWER(COALESCE(i.client_name, c.name)) LIKE ?)';
      params.push(q, q);
    }

    const { limit, offset } = parsePagination(req.query);
    sql += ' ORDER BY i.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    const invoices = db.prepare(sql).all(...params);

    return res.json({
      success: true,
      data: invoices
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/invoices/:id - Invoice details with line items & audit history
router.get('/:id', (req, res, next) => {
  try {
    const invoice = hydrateInvoiceQuery(
      'WHERE i.id = ? AND i.owner_id = ?',
      [req.params.id, req.user.id]
    );

    if (!invoice) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Invoice not found' }
      });
    }

    const items = getInvoiceItems(invoice.id);
    const auditLogs = db
      .prepare('SELECT * FROM invoice_audit_logs WHERE invoice_id = ? ORDER BY created_at DESC')
      .all(invoice.id);

    return res.json({
      success: true,
      data: {
        ...invoice,
        items,
        auditLogs
      }
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/invoices/:id/status - Manage payment status without mutating original financial totals
router.patch('/:id/status', (req, res, next) => {
  try {
    const { status, paidAmountMinor, note } = req.body;
    const normalizedStatus = typeof status === 'string' ? status.trim().toUpperCase() : '';

    if (!['ISSUED', 'PARTIAL', 'PAID', 'VOID'].includes(normalizedStatus)) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Status must be ISSUED, PARTIAL, PAID, or VOID' }
      });
    }

    const invoice = db
      .prepare('SELECT * FROM invoices WHERE id = ? AND owner_id = ?')
      .get(req.params.id, req.user.id);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Invoice not found' }
      });
    }

    if (invoice.status === 'VOID' && normalizedStatus !== 'VOID') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVOICE_VOIDED',
          message: 'Voided invoices are immutable and cannot be reopened'
        }
      });
    }

    let nextPaidMinor = invoice.paid_amount_minor || 0;
    if (normalizedStatus === 'PAID') {
      nextPaidMinor = invoice.total_amount_minor;
    } else if (normalizedStatus === 'ISSUED') {
      nextPaidMinor = 0;
    } else if (normalizedStatus === 'PARTIAL') {
      const parsedPaid = Number(paidAmountMinor);
      if (
        !Number.isSafeInteger(parsedPaid) ||
        parsedPaid <= 0 ||
        parsedPaid >= invoice.total_amount_minor
      ) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Partial payment requires a positive paidAmountMinor strictly less than the invoice total'
          }
        });
      }
      nextPaidMinor = parsedPaid;
    }

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        'UPDATE invoices SET status = ?, paid_amount_minor = ? WHERE id = ? AND owner_id = ?'
      ).run(normalizedStatus, nextPaidMinor, invoice.id, req.user.id);

      db.prepare(`
        INSERT INTO invoice_audit_logs (
          id, invoice_id, owner_id, action, previous_status, new_status, paid_amount_minor, note
        ) VALUES (?, ?, ?, 'STATUS_CHANGE', ?, ?, ?, ?)
      `).run(
        'aud_' + randomUUID().slice(0, 8),
        invoice.id,
        req.user.id,
        invoice.status,
        normalizedStatus,
        nextPaidMinor,
        sanitizePdfText(note).slice(0, 300) || `Status changed from ${invoice.status} to ${normalizedStatus}`
      );

      db.exec('COMMIT;');
    } catch (txErr) {
      db.exec('ROLLBACK;');
      throw txErr;
    }

    const updated = hydrateInvoiceQuery('WHERE i.id = ? AND i.owner_id = ?', [invoice.id, req.user.id]);
    const items = getInvoiceItems(invoice.id);
    const auditLogs = db
      .prepare('SELECT * FROM invoice_audit_logs WHERE invoice_id = ? ORDER BY created_at DESC')
      .all(invoice.id);

    return res.json({
      success: true,
      data: {
        ...updated,
        items,
        auditLogs
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/invoices/:id/pdf - Generate & stream PDF via PDFKit (Gated: PRO plan only)
router.get('/:id/pdf', async (req, res, next) => {
  try {
    // Server-enforced Freemium Pro Entitlement Gate (from live DB user record)
    if (req.user.plan !== 'PRO') {
      return res.status(403).json({
        success: false,
        error: {
          code: 'PRO_REQUIRED',
          message: 'PDF Invoicing is a Pro tier feature. Upgrade to download PDF invoices.'
        }
      });
    }

    const invoice = hydrateInvoiceQuery(
      'WHERE i.id = ? AND i.owner_id = ?',
      [req.params.id, req.user.id]
    );

    if (!invoice) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Invoice not found' }
      });
    }

    const items = getInvoiceItems(invoice.id);

    const pdfBuffer = await generateInvoicePdfBuffer(invoice, items);
    const safeFilename = String(invoice.invoice_number || 'invoice').replace(/[^A-Za-z0-9._-]/g, '_');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.pdf"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Length', String(pdfBuffer.length));
    return res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
