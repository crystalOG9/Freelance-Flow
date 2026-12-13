const bcrypt = require('bcryptjs');
const { db } = require('./database');

const DEMO_PASSWORD = process.env.EVALUATOR_DEMO_PASSWORD || 'Freelance@123';

function seedProAccount(passwordHash) {
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get('pro@freelanceflow.app');
  if (existing) return false;

  const ownerId = 'u_pro_001';
  db.prepare(`
    INSERT INTO users (id, email, password_hash, display_name, plan, created_at)
    VALUES (?, 'pro@freelanceflow.app', ?, 'Aarav Mehta', 'PRO', '2026-10-01 09:00:00')
  `).run(ownerId, passwordHash);

  const insertClient = db.prepare(`
    INSERT INTO clients (id, owner_id, name, hourly_rate_minor, currency, contact)
    VALUES (?, ?, ?, ?, 'USD', ?)
  `);
  insertClient.run('c_pro_1', ownerId, 'Northstar Fintech', 12000, 'billing@northstarfintech.com');
  insertClient.run('c_pro_2', ownerId, 'Kiteworks Studio', 9500, 'accounts@kiteworks.studio');
  insertClient.run('c_pro_3', ownerId, 'Veridian Health', 14000, 'ap@veridianhealth.org');

  const insertProject = db.prepare(`
    INSERT INTO projects (id, owner_id, client_id, title, budget_minor, currency, status)
    VALUES (?, ?, ?, ?, ?, 'USD', ?)
  `);
  insertProject.run('p_pro_1', ownerId, 'c_pro_1', 'Billing Portal Redesign', 480000, 'ACTIVE');
  insertProject.run('p_pro_2', ownerId, 'c_pro_1', 'Q4 Design Token Audit', 180000, 'COMPLETED');
  insertProject.run('p_pro_3', ownerId, 'c_pro_2', 'Marketing Site Refresh', 300000, 'ACTIVE');
  insertProject.run('p_pro_4', ownerId, 'c_pro_3', 'Patient Intake Flow', 420000, 'ACTIVE');

  const insertTask = db.prepare(`
    INSERT INTO tasks (id, owner_id, project_id, title, due_date, status)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertTask.run('t_pro_1', ownerId, 'p_pro_1', 'Define typography & color tokens', '2026-12-01', 'DONE');
  insertTask.run('t_pro_2', ownerId, 'p_pro_1', 'Build invoice filter & summary cards', '2026-12-06', 'PENDING');
  insertTask.run('t_pro_3', ownerId, 'p_pro_1', 'QA tax calculation & PDF export layout', '2026-12-09', 'PENDING');
  insertTask.run('t_pro_4', ownerId, 'p_pro_2', 'Finalize component contrast documentation', '2026-11-24', 'DONE');
  insertTask.run('t_pro_5', ownerId, 'p_pro_3', 'Deliver responsive landing wireframes', '2026-12-02', 'DONE');
  insertTask.run('t_pro_6', ownerId, 'p_pro_3', 'Implement pricing toggle & mobile nav', '2026-12-07', 'PENDING');
  insertTask.run('t_pro_7', ownerId, 'p_pro_3', 'Audit Core Web Vitals & image loading', '2026-12-10', 'PENDING');
  insertTask.run('t_pro_8', ownerId, 'p_pro_4', 'Map 3-step patient registration flow', '2026-11-30', 'DONE');
  insertTask.run('t_pro_9', ownerId, 'p_pro_4', 'Review WCAG focus states with engineering', '2026-12-08', 'PENDING');

  const insertInvoice = db.prepare(`
    INSERT INTO invoices (
      id, owner_id, client_id, invoice_number,
      subtotal_minor, discount_minor, tax_rate_bps, tax_amount_minor, total_amount_minor, paid_amount_minor,
      currency, status, issue_date, due_date,
      seller_name, seller_email, seller_business, client_name, client_contact, payment_instructions
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, 'Aarav Mehta', 'pro@freelanceflow.app', 'Mehta Digital Studio', ?, ?, 'Pay via ACH or wire within 14 days.')
  `);
  insertInvoice.run('inv_pro_1', ownerId, 'c_pro_1', 'INV-2026-001', 90000, 0, 1000, 9000, 99000, 99000, 'PAID', '2026-10-18', '2026-11-02', 'Northstar Fintech', 'billing@northstarfintech.com');
  insertInvoice.run('inv_pro_2', ownerId, 'c_pro_2', 'INV-2026-002', 76000, 6000, 500, 3500, 73500, 40000, 'PARTIAL', '2026-11-20', '2026-12-05', 'Kiteworks Studio', 'accounts@kiteworks.studio');
  insertInvoice.run('inv_pro_3', ownerId, 'c_pro_1', 'INV-2026-003', 54000, 0, 0, 0, 54000, 0, 'ISSUED', '2026-12-02', '2026-12-16', 'Northstar Fintech', 'billing@northstarfintech.com');

  const insertLog = db.prepare(`
    INSERT INTO time_logs (id, owner_id, project_id, started_at, ended_at, duration_seconds, hourly_rate_minor, currency, description, invoice_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?)
  `);
  insertLog.run('tl_pro_1', ownerId, 'p_pro_2', '2026-10-10T09:00:00.000Z', '2026-10-10T13:00:00.000Z', 14400, 12000, 'Color & contrast token inventory', 'inv_pro_1');
  insertLog.run('tl_pro_2', ownerId, 'p_pro_2', '2026-10-14T14:00:00.000Z', '2026-10-14T17:30:00.000Z', 12600, 12000, 'Component WCAG contrast verification', 'inv_pro_1');
  insertLog.run('tl_pro_3', ownerId, 'p_pro_3', '2026-11-08T10:00:00.000Z', '2026-11-08T15:00:00.000Z', 18000, 9500, 'Responsive landing layout wireframes', 'inv_pro_2');
  insertLog.run('tl_pro_4', ownerId, 'p_pro_3', '2026-11-12T11:00:00.000Z', '2026-11-12T14:00:00.000Z', 10800, 9500, 'Pricing comparison grid build', 'inv_pro_2');
  insertLog.run('tl_pro_5', ownerId, 'p_pro_1', '2026-12-01T09:00:00.000Z', '2026-12-01T13:30:00.000Z', 16200, 12000, 'Billing portal component architecture', 'inv_pro_3');
  insertLog.run('tl_pro_6', ownerId, 'p_pro_1', '2026-12-03T09:00:00.000Z', '2026-12-03T11:30:00.000Z', 9000, 12000, 'Interactive invoice filter modal & ledger state', null);
  insertLog.run('tl_pro_7', ownerId, 'p_pro_4', '2026-12-03T14:00:00.000Z', '2026-12-03T17:00:00.000Z', 10800, 14000, 'Patient onboarding accessibility & form audit', null);
  insertLog.run('tl_pro_8', ownerId, 'p_pro_3', '2026-12-04T08:30:00.000Z', '2026-12-04T10:30:00.000Z', 7200, 9500, 'Hero section typography & mobile spacing pass', null);

  const insertItem = db.prepare(`
    INSERT INTO invoice_items (id, invoice_id, time_log_id, project_title, work_date, description, duration_seconds, hourly_rate_minor, amount_minor)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertItem.run('ii_pro_1', 'inv_pro_1', 'tl_pro_1', 'Q4 Design Token Audit', '2026-10-10', 'Color & contrast token inventory', 14400, 12000, 48000);
  insertItem.run('ii_pro_2', 'inv_pro_1', 'tl_pro_2', 'Q4 Design Token Audit', '2026-10-14', 'Component WCAG contrast verification', 12600, 12000, 42000);
  insertItem.run('ii_pro_3', 'inv_pro_2', 'tl_pro_3', 'Marketing Site Refresh', '2026-11-08', 'Responsive landing layout wireframes', 18000, 9500, 47500);
  insertItem.run('ii_pro_4', 'inv_pro_2', 'tl_pro_4', 'Marketing Site Refresh', '2026-11-12', 'Pricing comparison grid build', 10800, 9500, 28500);
  insertItem.run('ii_pro_5', 'inv_pro_3', 'tl_pro_5', 'Billing Portal Redesign', '2026-12-02', 'Billing portal component architecture', 16200, 12000, 54000);

  const insertAudit = db.prepare(`
    INSERT INTO invoice_audit_logs (id, invoice_id, owner_id, action, previous_status, new_status, paid_amount_minor, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAudit.run('ia_pro_1', 'inv_pro_1', ownerId, 'CREATED', null, 'ISSUED', 0, 'Invoice INV-2026-001 issued');
  insertAudit.run('ia_pro_2', 'inv_pro_1', ownerId, 'PAYMENT_RECORDED', 'ISSUED', 'PAID', 99000, 'Marked PAID via wire transfer');
  insertAudit.run('ia_pro_3', 'inv_pro_2', ownerId, 'CREATED', null, 'ISSUED', 0, 'Invoice INV-2026-002 issued');
  insertAudit.run('ia_pro_4', 'inv_pro_2', ownerId, 'PARTIAL_PAYMENT', 'ISSUED', 'PARTIAL', 40000, 'Deposit recorded ($400.00)');
  insertAudit.run('ia_pro_5', 'inv_pro_3', ownerId, 'CREATED', null, 'ISSUED', 0, 'Invoice INV-2026-003 issued');

  return true;
}

function seedFreeAccount(passwordHash) {
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get('free@freelanceflow.app');
  if (existing) return false;

  const ownerId = 'u_free_001';
  db.prepare(`
    INSERT INTO users (id, email, password_hash, display_name, plan, created_at)
    VALUES (?, 'free@freelanceflow.app', ?, 'Rohan Nair', 'FREE', '2026-11-05 09:00:00')
  `).run(ownerId, passwordHash);

  const insertClient = db.prepare(`
    INSERT INTO clients (id, owner_id, name, hourly_rate_minor, currency, contact)
    VALUES (?, ?, ?, ?, 'USD', ?)
  `);
  insertClient.run('c_free_1', ownerId, 'Studio Harbor', 6500, 'hello@studioharbor.co');
  insertClient.run('c_free_2', ownerId, 'Pinecone Bakery', 5500, 'orders@pineconebakery.co');

  const insertProject = db.prepare(`
    INSERT INTO projects (id, owner_id, client_id, title, budget_minor, currency, status)
    VALUES (?, ?, ?, ?, ?, 'USD', 'ACTIVE')
  `);
  insertProject.run('p_free_1', ownerId, 'c_free_1', 'Portfolio & Case Study Site', 130000);
  insertProject.run('p_free_2', ownerId, 'c_free_2', 'Custom Cake Order Portal', 110000);

  const insertTask = db.prepare(`
    INSERT INTO tasks (id, owner_id, project_id, title, due_date, status)
    VALUES (?, ?, ?, ?, ?, 'PENDING')
  `);
  insertTask.run('t_free_1', ownerId, 'p_free_1', 'Set up responsive project grid', '2026-12-02');
  insertTask.run('t_free_2', ownerId, 'p_free_1', 'Write 3 client case study summaries', '2026-12-06');
  insertTask.run('t_free_3', ownerId, 'p_free_1', 'Compress gallery assets & add alt text', '2026-12-09');
  insertTask.run('t_free_4', ownerId, 'p_free_2', 'Design flavor & pickup date selector', '2026-12-01');
  insertTask.run('t_free_5', ownerId, 'p_free_2', 'Validate delivery zip codes at checkout', '2026-12-08');

  const insertInvoice = db.prepare(`
    INSERT INTO invoices (
      id, owner_id, client_id, invoice_number,
      subtotal_minor, discount_minor, tax_rate_bps, tax_amount_minor, total_amount_minor, paid_amount_minor,
      currency, status, issue_date, due_date,
      seller_name, seller_email, seller_business, client_name, client_contact, payment_instructions
    ) VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, ?, 'USD', ?, ?, ?, 'Rohan Nair', 'free@freelanceflow.app', 'Nair Interactive', ?, ?, 'Bank transfer upon receipt.')
  `);
  insertInvoice.run('inv_free_1', ownerId, 'c_free_1', 'INV-2026-001', 26000, 26000, 26000, 'PAID', '2026-11-15', '2026-11-29', 'Studio Harbor', 'hello@studioharbor.co');
  insertInvoice.run('inv_free_2', ownerId, 'c_free_2', 'INV-2026-002', 16500, 16500, 0, 'ISSUED', '2026-12-03', '2026-12-17', 'Pinecone Bakery', 'orders@pineconebakery.co');

  const insertLog = db.prepare(`
    INSERT INTO time_logs (id, owner_id, project_id, started_at, ended_at, duration_seconds, hourly_rate_minor, currency, description, invoice_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?)
  `);
  insertLog.run('tl_free_1', ownerId, 'p_free_1', '2026-11-10T10:00:00.000Z', '2026-11-10T14:00:00.000Z', 14400, 6500, 'Responsive portfolio grid implementation', 'inv_free_1');
  insertLog.run('tl_free_2', ownerId, 'p_free_2', '2026-12-02T10:00:00.000Z', '2026-12-02T13:00:00.000Z', 10800, 5500, 'Flavor & pickup date selector UI', 'inv_free_2');
  insertLog.run('tl_free_3', ownerId, 'p_free_1', '2026-12-04T09:00:00.000Z', '2026-12-04T11:00:00.000Z', 7200, 6500, 'Case study layout & image compression prep', null);

  const insertItem = db.prepare(`
    INSERT INTO invoice_items (id, invoice_id, time_log_id, project_title, work_date, description, duration_seconds, hourly_rate_minor, amount_minor)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertItem.run('ii_free_1', 'inv_free_1', 'tl_free_1', 'Portfolio & Case Study Site', '2026-11-10', 'Responsive portfolio grid implementation', 14400, 6500, 26000);
  insertItem.run('ii_free_2', 'inv_free_2', 'tl_free_2', 'Custom Cake Order Portal', '2026-12-02', 'Flavor & pickup date selector UI', 10800, 5500, 16500);

  const insertAudit = db.prepare(`
    INSERT INTO invoice_audit_logs (id, invoice_id, owner_id, action, previous_status, new_status, paid_amount_minor, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAudit.run('ia_free_1', 'inv_free_1', ownerId, 'CREATED', null, 'ISSUED', 0, 'Invoice INV-2026-001 issued');
  insertAudit.run('ia_free_2', 'inv_free_1', ownerId, 'PAYMENT_RECORDED', 'ISSUED', 'PAID', 26000, 'Paid in full');
  insertAudit.run('ia_free_3', 'inv_free_2', ownerId, 'CREATED', null, 'ISSUED', 0, 'Invoice INV-2026-002 issued');

  return true;
}

/**
 * Idempotently provisions Pro and Free evaluator accounts on fresh deployments.
 * Existing accounts and modifications are left untouched.
 */
function ensureEvaluatorAccounts() {
  const proMissing = !db.prepare('SELECT id FROM users WHERE email = ?').get('pro@freelanceflow.app');
  const freeMissing = !db.prepare('SELECT id FROM users WHERE email = ?').get('free@freelanceflow.app');
  if (!proMissing && !freeMissing) {
    return { seededPro: false, seededFree: false };
  }

  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);
  db.exec('BEGIN IMMEDIATE;');
  try {
    const seededPro = seedProAccount(passwordHash);
    const seededFree = seedFreeAccount(passwordHash);
    db.exec('COMMIT;');
    return { seededPro, seededFree };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

if (require.main === module) {
  const result = ensureEvaluatorAccounts();
  console.log('[FreelanceFlow] Evaluator seed check complete:', result);
}

module.exports = { ensureEvaluatorAccounts };
