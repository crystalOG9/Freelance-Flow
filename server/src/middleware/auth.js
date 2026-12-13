const jwt = require('jsonwebtoken');
const { db } = require('../db/database');

const configuredSecret = process.env.JWT_SECRET;
if (process.env.NODE_ENV === 'production' && (!configuredSecret || configuredSecret.length < 16)) {
  throw new Error('Fatal: JWT_SECRET (min 16 characters) must be configured in production.');
}
const JWT_SECRET = configuredSecret || 'freelanceflow-dev-secret-key-change-in-prod';

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication token required'
      }
    });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const liveUser = db
      .prepare('SELECT id, email, display_name, plan FROM users WHERE id = ?')
      .get(decoded.id);

    if (!liveUser) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Account not found or session revoked'
        }
      });
    }

    req.user = {
      id: liveUser.id,
      email: liveUser.email,
      displayName: liveUser.display_name,
      plan: liveUser.plan || 'FREE'
    };
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'INVALID_TOKEN',
        message: 'Invalid or expired session token'
      }
    });
  }
}

function generateToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      displayName: user.display_name || user.displayName,
      plan: user.plan || 'FREE'
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

module.exports = { requireAuth, generateToken, JWT_SECRET };
