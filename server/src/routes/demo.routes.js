const express = require('express');
const { randomUUID } = require('node:crypto');
const { db } = require('../db/database');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// POST /api/demo/seed - Seeds sample data strictly for the authenticated tenant
router.post('/seed', (req, res, next) => {
  try {
    const userId = req.user.id;

    // Check if user already has data to prevent duplicate spamming
    const existingClients = db.prepare('SELECT COUNT(*) as count FROM clients WHERE owner_id = ?').get(userId);
    if (existingClients && existingClients.count > 0) {
      return res.status(200).json({
        success: true,
        data: { message: 'Sample data or user data already exists for this account.' }
      });
    }

    // Insert 2 Sample Clients (matching seed.json structure)
    const c1Id = 'c_' + randomUUID().slice(0, 8);
    const c2Id = 'c_' + randomUUID().slice(0, 8);

    db.prepare(`
      INSERT INTO clients (id, owner_id, name, hourly_rate_minor, currency, contact)
      VALUES 
        (?, ?, 'Acme Corporation', 5000, 'USD', 'billing@acme.invalid'),
        (?, ?, 'Globex Creative Studio', 7500, 'USD', 'accounts@globex.invalid')
    `).run(c1Id, userId, c2Id, userId);

    // Insert Projects
    const p1Id = 'p_' + randomUUID().slice(0, 8);
    const p2Id = 'p_' + randomUUID().slice(0, 8);

    db.prepare(`
      INSERT INTO projects (id, owner_id, client_id, title, budget_minor, currency, status)
      VALUES 
        (?, ?, ?, 'E-Commerce Redesign', 150000, 'USD', 'ACTIVE'),
        (?, ?, ?, 'Brand Identity & Packaging', 80000, 'USD', 'ACTIVE')
    `).run(p1Id, userId, c1Id, p2Id, userId, c2Id);

    // Insert Tasks with upcoming due dates
    const today = new Date();
    const d1 = new Date(today); d1.setDate(today.getDate() + 2);
    const d2 = new Date(today); d2.setDate(today.getDate() + 5);
    const d3 = new Date(today); d3.setDate(today.getDate() + 9);

    db.prepare(`
      INSERT INTO tasks (id, owner_id, project_id, title, due_date, status)
      VALUES 
        (?, ?, ?, 'Design Wireframes & User Journey', ?, 'DONE'),
        (?, ?, ?, 'Build Responsive Navigation Header', ?, 'PENDING'),
        (?, ?, ?, 'Review Brand Palette with Client', ?, 'PENDING')
    `).run(
      't_' + randomUUID().slice(0, 8), userId, p1Id, d1.toISOString().split('T')[0],
      't_' + randomUUID().slice(0, 8), userId, p1Id, d2.toISOString().split('T')[0],
      't_' + randomUUID().slice(0, 8), userId, p2Id, d3.toISOString().split('T')[0]
    );

    // Insert Initial Time Logs
    const now = new Date();
    const tStart1 = new Date(now.getTime() - 7200 * 1000).toISOString();
    const tEnd1 = new Date(now.getTime() - 1800 * 1000).toISOString();

    db.prepare(`
      INSERT INTO time_logs (id, owner_id, project_id, started_at, ended_at, duration_seconds, hourly_rate_minor, currency, description)
      VALUES 
        (?, ?, ?, ?, ?, 5400, 5000, 'USD', 'Wireframe concepts and component specs')
    `).run('tl_' + randomUUID().slice(0, 8), userId, p1Id, tStart1, tEnd1);

    return res.status(201).json({
      success: true,
      data: {
        message: 'Sample evaluator data loaded successfully for your account.',
        clientsCreated: 2,
        projectsCreated: 2,
        tasksCreated: 3,
        logsCreated: 1
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
