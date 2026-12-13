const express = require('express');
const { db } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const { lineAmountMinor } = require('../utils/core.cjs');

const router = express.Router();
router.use(requireAuth);

// GET /api/dashboard - Aggregated metrics for home view
router.get('/', (req, res, next) => {
  try {
    const userId = req.user.id;

    // Active Projects Count
    const activeProjectsRow = db.prepare("SELECT COUNT(*) as count FROM projects WHERE owner_id = ? AND status = 'ACTIVE'").get(userId);
    const activeProjectsCount = activeProjectsRow ? activeProjectsRow.count : 0;

    // Total Clients Count
    const clientsRow = db.prepare("SELECT COUNT(*) as count FROM clients WHERE owner_id = ?").get(userId);
    const totalClientsCount = clientsRow ? clientsRow.count : 0;

    // Pending Invoices Count and Remaining Balance Amount
    const pendingInvoicesRow = db.prepare(`
      SELECT COUNT(*) as count, COALESCE(SUM(total_amount_minor - paid_amount_minor), 0) as total
      FROM invoices
      WHERE owner_id = ? AND status IN ('ISSUED', 'PARTIAL')
    `).get(userId);
    const pendingInvoicesCount = pendingInvoicesRow ? (pendingInvoicesRow.count || 0) : 0;
    const pendingInvoicesAmountMinor = pendingInvoicesRow && pendingInvoicesRow.total ? pendingInvoicesRow.total : 0;

    // Upcoming Deadlines (next 5 incomplete tasks with due dates)
    const upcomingDeadlines = db.prepare(`
      SELECT t.id, t.title, t.due_date, t.status, p.title as project_title, c.name as client_name
      FROM tasks t
      JOIN projects p ON p.id = t.project_id
      JOIN clients c ON c.id = p.client_id
      WHERE t.owner_id = ? AND t.status = 'PENDING' AND t.due_date IS NOT NULL
      ORDER BY t.due_date ASC
      LIMIT 5
    `).all(userId);

    // Total Hours Logged & Minor-Unit Total (grouped by bucket for exact BigInt rounding at scale)
    const groupedLogs = db.prepare(`
      SELECT duration_seconds, hourly_rate_minor, COUNT(*) as log_count
      FROM time_logs
      WHERE owner_id = ?
      GROUP BY duration_seconds, hourly_rate_minor
    `).all(userId);
    let totalSeconds = 0;
    let totalBillableMinor = 0;
    for (const row of groupedLogs) {
      totalSeconds += row.duration_seconds * row.log_count;
      totalBillableMinor += lineAmountMinor(row.duration_seconds, row.hourly_rate_minor) * row.log_count;
    }

    // Active Projects List preview
    const activeProjects = db.prepare(`
      SELECT p.*, c.name as client_name
      FROM projects p
      JOIN clients c ON c.id = p.client_id
      WHERE p.owner_id = ? AND p.status = 'ACTIVE'
      ORDER BY p.created_at DESC
      LIMIT 4
    `).all(userId);

    return res.json({
      success: true,
      data: {
        activeProjectsCount,
        totalClientsCount,
        pendingInvoicesCount,
        pendingInvoicesAmountMinor,
        totalLoggedHours: Number((totalSeconds / 3600).toFixed(1)),
        totalBillableMinor,
        upcomingDeadlines,
        activeProjects,
        plan: req.user.plan
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
