const app = require('./app');
const { db } = require('./db/database');
const { ensureEvaluatorAccounts } = require('./db/seedEvaluatorAccounts');

const PORT = process.env.PORT || 5000;

if (process.env.SEED_EVALUATOR_ACCOUNTS !== 'false') {
  const seedResult = ensureEvaluatorAccounts();
  if (seedResult.seededPro || seedResult.seededFree) {
    console.log('[FreelanceFlow] Seeded evaluator accounts:', seedResult);
  }
}

const server = app.listen(PORT, () => {
  console.log(`[FreelanceFlow] Server running on http://localhost:${PORT}`);
});

function shutdown(signal) {
  console.log(`[FreelanceFlow] Received ${signal}. Closing server gracefully...`);
  server.close(() => {
    try {
      db.close();
    } catch {
      // Ignore if DB was already closed
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
