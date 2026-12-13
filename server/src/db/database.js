const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../freelanceflow.db');

// Ensure database directory exists
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new DatabaseSync(dbPath);

// Enable WAL mode & foreign keys for concurrency and relational integrity
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

function ensureColumn(tableName, columnName, definition) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
  if (!columns.some(col => col.name === columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition};`);
  }
}

function migrateInvoicesTableIfNeeded() {
  const tableRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'invoices'")
    .get();
  if (!tableRow || !tableRow.sql) return;

  const needsStatusUpgrade = !tableRow.sql.includes("'PARTIAL'");
  if (needsStatusUpgrade) {
    const existingCols = new Set(db.prepare('PRAGMA table_info(invoices)').all().map(c => c.name));
    const colExpr = (name, fallback) => (existingCols.has(name) ? name : fallback);

    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN TRANSACTION;');
    try {
      db.exec(`
        CREATE TABLE invoices_new (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL,
          client_id TEXT NOT NULL,
          invoice_number TEXT NOT NULL,
          subtotal_minor INTEGER NOT NULL DEFAULT 0 CHECK(subtotal_minor >= 0),
          discount_minor INTEGER NOT NULL DEFAULT 0 CHECK(discount_minor >= 0),
          tax_rate_bps INTEGER NOT NULL DEFAULT 0 CHECK(tax_rate_bps >= 0 AND tax_rate_bps <= 10000),
          tax_amount_minor INTEGER NOT NULL DEFAULT 0 CHECK(tax_amount_minor >= 0),
          total_amount_minor INTEGER NOT NULL CHECK(total_amount_minor >= 0),
          paid_amount_minor INTEGER NOT NULL DEFAULT 0 CHECK(paid_amount_minor >= 0),
          currency TEXT DEFAULT 'USD',
          status TEXT DEFAULT 'ISSUED' CHECK(status IN ('DRAFT', 'ISSUED', 'PARTIAL', 'PAID', 'VOID')),
          issue_date TEXT NOT NULL,
          due_date TEXT NOT NULL,
          date_range_start TEXT,
          date_range_end TEXT,
          seller_name TEXT,
          seller_email TEXT,
          seller_business TEXT,
          client_name TEXT,
          client_contact TEXT,
          notes TEXT,
          payment_instructions TEXT,
          idempotency_key TEXT,
          pdf_path TEXT,
          created_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
          FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT
        );
      `);

      db.exec(`
        INSERT INTO invoices_new (
          id, owner_id, client_id, invoice_number,
          subtotal_minor, discount_minor, tax_rate_bps, tax_amount_minor,
          total_amount_minor, paid_amount_minor, currency, status,
          issue_date, due_date, date_range_start, date_range_end,
          seller_name, seller_email, seller_business,
          client_name, client_contact, notes, payment_instructions,
          idempotency_key, pdf_path, created_at
        )
        SELECT
          id, owner_id, client_id, invoice_number,
          ${colExpr('subtotal_minor', 'total_amount_minor')},
          ${colExpr('discount_minor', '0')},
          ${colExpr('tax_rate_bps', '0')},
          ${colExpr('tax_amount_minor', '0')},
          total_amount_minor,
          ${colExpr('paid_amount_minor', "CASE WHEN status = 'PAID' THEN total_amount_minor ELSE 0 END")},
          currency, status,
          issue_date, due_date,
          ${colExpr('date_range_start', 'NULL')},
          ${colExpr('date_range_end', 'NULL')},
          ${colExpr('seller_name', 'NULL')},
          ${colExpr('seller_email', 'NULL')},
          ${colExpr('seller_business', 'NULL')},
          ${colExpr('client_name', 'NULL')},
          ${colExpr('client_contact', 'NULL')},
          ${colExpr('notes', 'NULL')},
          ${colExpr('payment_instructions', 'NULL')},
          ${colExpr('idempotency_key', 'NULL')},
          pdf_path, created_at
        FROM invoices;
      `);

      db.exec('DROP TABLE invoices;');
      db.exec('ALTER TABLE invoices_new RENAME TO invoices;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }
}

// Initialize Schema
function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      plan TEXT DEFAULT 'FREE' CHECK(plan IN ('FREE', 'PRO')),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      hourly_rate_minor INTEGER NOT NULL CHECK(hourly_rate_minor >= 0),
      currency TEXT DEFAULT 'USD',
      contact TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      client_id TEXT NOT NULL,
      title TEXT NOT NULL,
      budget_minor INTEGER NOT NULL CHECK(budget_minor >= 0),
      currency TEXT DEFAULT 'USD',
      status TEXT DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'COMPLETED')),
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      due_date TEXT,
      status TEXT DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'DONE')),
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      client_id TEXT NOT NULL,
      invoice_number TEXT NOT NULL,
      subtotal_minor INTEGER NOT NULL DEFAULT 0 CHECK(subtotal_minor >= 0),
      discount_minor INTEGER NOT NULL DEFAULT 0 CHECK(discount_minor >= 0),
      tax_rate_bps INTEGER NOT NULL DEFAULT 0 CHECK(tax_rate_bps >= 0 AND tax_rate_bps <= 10000),
      tax_amount_minor INTEGER NOT NULL DEFAULT 0 CHECK(tax_amount_minor >= 0),
      total_amount_minor INTEGER NOT NULL CHECK(total_amount_minor >= 0),
      paid_amount_minor INTEGER NOT NULL DEFAULT 0 CHECK(paid_amount_minor >= 0),
      currency TEXT DEFAULT 'USD',
      status TEXT DEFAULT 'ISSUED' CHECK(status IN ('DRAFT', 'ISSUED', 'PARTIAL', 'PAID', 'VOID')),
      issue_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      date_range_start TEXT,
      date_range_end TEXT,
      seller_name TEXT,
      seller_email TEXT,
      seller_business TEXT,
      client_name TEXT,
      client_contact TEXT,
      notes TEXT,
      payment_instructions TEXT,
      idempotency_key TEXT,
      pdf_path TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS time_logs (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK(duration_seconds >= 0),
      hourly_rate_minor INTEGER NOT NULL CHECK(hourly_rate_minor >= 0),
      currency TEXT DEFAULT 'USD',
      description TEXT,
      invoice_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS invoice_items (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL,
      time_log_id TEXT,
      project_title TEXT,
      work_date TEXT,
      description TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      hourly_rate_minor INTEGER NOT NULL,
      amount_minor INTEGER NOT NULL,
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
      FOREIGN KEY (time_log_id) REFERENCES time_logs(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS invoice_audit_logs (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      action TEXT NOT NULL,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      paid_amount_minor INTEGER NOT NULL DEFAULT 0,
      note TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  migrateInvoicesTableIfNeeded();
  ensureColumn('invoice_items', 'project_title', 'TEXT');
  ensureColumn('invoice_items', 'work_date', 'TEXT');

  db.exec(`
    -- Multi-tenant and relational performance indexes
    CREATE INDEX IF NOT EXISTS idx_clients_owner ON clients(owner_id, id);
    CREATE INDEX IF NOT EXISTS idx_projects_owner_client ON projects(owner_id, client_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_owner_proj ON tasks(owner_id, project_id);
    CREATE INDEX IF NOT EXISTS idx_timelogs_owner ON time_logs(owner_id, project_id);
    CREATE INDEX IF NOT EXISTS idx_timelogs_unbilled ON time_logs(owner_id, invoice_id);
    CREATE INDEX IF NOT EXISTS idx_timelogs_active ON time_logs(owner_id, ended_at);
    CREATE INDEX IF NOT EXISTS idx_tasks_owner_due ON tasks(owner_id, status, due_date);
    CREATE INDEX IF NOT EXISTS idx_invoices_owner ON invoices(owner_id, status);
    CREATE INDEX IF NOT EXISTS idx_invoices_owner_date ON invoices(owner_id, issue_date);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_owner_number ON invoices(owner_id, invoice_number);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_idempotency ON invoices(owner_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_invoice_audit_invoice ON invoice_audit_logs(invoice_id, created_at);
  `);
}

initSchema();

module.exports = { db, initSchema };
