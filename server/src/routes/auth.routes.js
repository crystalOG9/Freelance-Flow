const express = require('express');
const bcrypt = require('bcryptjs');
const { randomUUID } = require('node:crypto');
const { db } = require('../db/database');
const { generateToken, requireAuth } = require('../middleware/auth');
const { parseRequiredString, validationError } = require('../utils/validators');

const router = express.Router();

// POST /api/auth/register
router.post('/register', (req, res, next) => {
  try {
    const emailRes = parseRequiredString(req.body?.email, 'email', 255);
    const passRes = parseRequiredString(req.body?.password, 'password', 256);
    const nameRes = parseRequiredString(req.body?.displayName, 'displayName', 120);

    if (emailRes.error || passRes.error || nameRes.error) {
      return validationError(res, 'Valid string values for email, password, and displayName are required');
    }

    const normalizedEmail = emailRes.value.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return validationError(res, 'Please enter a valid email address');
    }

    if (passRes.value.length < 6) {
      return validationError(res, 'Password must be at least 6 characters');
    }

    // Check existing email
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      return res.status(409).json({
        success: false,
        error: { code: 'EMAIL_EXISTS', message: 'An account with this email already exists' }
      });
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(passRes.value, salt);
    const userId = 'u_' + randomUUID().slice(0, 8);

    db.prepare(`
      INSERT INTO users (id, email, password_hash, display_name, plan)
      VALUES (?, ?, ?, ?, 'FREE')
    `).run(userId, normalizedEmail, passwordHash, nameRes.value);

    const user = { id: userId, email: normalizedEmail, displayName: nameRes.value, plan: 'FREE' };
    const token = generateToken(user);

    return res.status(201).json({
      success: true,
      data: { user, token }
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', (req, res, next) => {
  try {
    const emailRes = parseRequiredString(req.body?.email, 'email', 255);
    const passRes = parseRequiredString(req.body?.password, 'password', 256);

    if (emailRes.error || passRes.error) {
      return validationError(res, 'Email and password must be non-empty strings');
    }

    const normalizedEmail = emailRes.value.toLowerCase();
    const user = db.prepare('SELECT id, email, password_hash, display_name, plan FROM users WHERE email = ?').get(normalizedEmail);
    if (!user) {
      return res.status(401).json({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' }
      });
    }

    const match = bcrypt.compareSync(passRes.value, user.password_hash);
    if (!match) {
      return res.status(401).json({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' }
      });
    }

    const userData = {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      plan: user.plan
    };
    const token = generateToken(userData);

    return res.json({
      success: true,
      data: { user: userData, token }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res, next) => {
  try {
    const user = db.prepare('SELECT id, email, display_name, plan, created_at FROM users WHERE id = ?').get(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found' }
      });
    }

    return res.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        plan: user.plan,
        createdAt: user.created_at
      }
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/toggle-plan - Switch plan between FREE and PRO (disabled in production unless explicitly enabled)
router.post('/toggle-plan', requireAuth, (req, res, next) => {
  try {
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_PLAN_SWITCH !== 'true') {
      return res.status(403).json({
        success: false,
        error: {
          code: 'DEMO_MODE_ONLY',
          message: 'Self-serve plan switching is disabled in production. Use verified billing upgrades.'
        }
      });
    }

    const user = db.prepare('SELECT id, plan, email, display_name FROM users WHERE id = ?').get(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found' }
      });
    }

    const newPlan = user.plan === 'FREE' ? 'PRO' : 'FREE';
    db.prepare('UPDATE users SET plan = ? WHERE id = ?').run(newPlan, user.id);

    const updatedUser = {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      plan: newPlan
    };
    const token = generateToken(updatedUser);

    return res.json({
      success: true,
      data: {
        user: updatedUser,
        token
      }
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/workspace - Provision or resume local single-user workspace session without login gate
router.post('/workspace', (req, res, next) => {
  try {
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_WORKSPACE_AUTO_LOGIN !== 'true') {
      return res.status(403).json({
        success: false,
        error: {
          code: 'WORKSPACE_AUTH_REQUIRED',
          message: 'Direct local workspace entry is disabled in production.'
        }
      });
    }

    const workspaceEmail = 'workspace@freelanceflow.local';
    let user = db
      .prepare('SELECT id, email, display_name, plan FROM users WHERE email = ?')
      .get(workspaceEmail);

    if (!user) {
      const workspaceId = 'u_workspace';
      const unguessableHash = bcrypt.hashSync(randomUUID() + randomUUID(), 10);
      db.prepare(`
        INSERT OR IGNORE INTO users (id, email, password_hash, display_name, plan)
        VALUES (?, ?, ?, 'Workspace Owner', 'FREE')
      `).run(workspaceId, workspaceEmail, unguessableHash);
      user = db
        .prepare('SELECT id, email, display_name, plan FROM users WHERE email = ?')
        .get(workspaceEmail);
    }

    const userData = {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      plan: user.plan || 'FREE'
    };
    const token = generateToken(userData);

    return res.json({
      success: true,
      data: { user: userData, token }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
