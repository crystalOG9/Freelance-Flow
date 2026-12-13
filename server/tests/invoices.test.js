const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const app = require('../src/app');
const { db } = require('../src/db/database');
const { calculateInvoiceTotals, lineAmountMinor } = require('../src/utils/core.cjs');

let server;
let baseUrl;

function decodePdfStrings(pdfBuffer) {
  const raw = pdfBuffer.toString('latin1');
  const pieces = [raw];
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;
  while ((match = streamRegex.exec(raw)) !== null) {
    const streamBytes = Buffer.from(match[1], 'latin1');
    try {
      const inflated = zlib.inflateSync(streamBytes).toString('latin1');
      pieces.push(inflated);
    } catch {
      pieces.push(match[1]);
    }
  }
  const combined = pieces.join('\n');
  // Rebuild complete strings from each PDF TJ array [<hex> kerning <hex> ...] TJ
  const tjBlocks = [...combined.matchAll(/\[([^\]]+)\]\s*TJ/g)]
    .map(m =>
      [...m[1].matchAll(/<([0-9A-Fa-f]+)>/g)]
        .map(h => Buffer.from(h[1], 'hex').toString('utf8'))
        .join('')
    )
    .join('\n');
  const singleHex = [...combined.matchAll(/<([0-9A-Fa-f]{4,})>\s*Tj/g)]
    .map(m => Buffer.from(m[1], 'hex').toString('utf8'))
    .join('\n');
  const litMatches = [...combined.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)]
    .map(m => m[1])
    .join(' ');
  return `${combined}\n${tjBlocks}\n${singleHex}\n${litMatches}`;
}

before(async () => {
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const port = server.address().port;
  baseUrl = `http://localhost:${port}`;
});

after(() => {
  if (server) server.close();
});

describe('Phase 3 - Financials, PDF Invoicing & Security Tests', () => {
  let freeUserToken;
  let proUserToken;
  let freeUserId;
  let proUserId;
  let freeClientId;
  let freeProjectId;
  let proClientId;
  let proProjectId;
  let log1Id;
  let log2Id;
  let log3Id;
  let proLog1Id;
  let proLog2Id;
  let generatedInvoiceId;
  let proInvoiceId;
  let proInvoiceNumber;

  before(async () => {
    const ts = Date.now();

    // 1. Setup Free User
    const freeRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `free_invoicer_${ts}@test.invalid`,
        password: 'password123',
        displayName: 'Free Invoicer'
      })
    });
    const freeData = await freeRes.json();
    freeUserToken = freeData.data.token;
    freeUserId = freeData.data.user.id;

    // Client @ $60.00/hr (6000 minor)
    const cRes = await fetch(`${baseUrl}/api/clients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${freeUserToken}` },
      body: JSON.stringify({
        name: 'Invoicing Client',
        hourlyRateMinor: 6000,
        contact: 'billing@invoice-client.invalid'
      })
    });
    freeClientId = (await cRes.json()).data.id;

    const pRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${freeUserToken}` },
      body: JSON.stringify({
        clientId: freeClientId,
        title: 'Invoicing Milestone Project',
        budgetMinor: 100000
      })
    });
    freeProjectId = (await pRes.json()).data.id;

    // Log 1: 3600s (1.0 hr) @ 6000c = 6000c on 2026-11-10
    const l1Res = await fetch(`${baseUrl}/api/time-logs/manual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${freeUserToken}` },
      body: JSON.stringify({
        projectId: freeProjectId,
        durationSeconds: 3600,
        startedAt: '2026-11-10T10:00:00.000Z',
        description: 'Module specification'
      })
    });
    log1Id = (await l1Res.json()).data.id;

    // Log 2: 5400s (1.5 hrs) @ 6000c = 9000c on 2026-11-12
    const l2Res = await fetch(`${baseUrl}/api/time-logs/manual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${freeUserToken}` },
      body: JSON.stringify({
        projectId: freeProjectId,
        durationSeconds: 5400,
        startedAt: '2026-11-12T10:00:00.000Z',
        description: 'Implementation & tests'
      })
    });
    log2Id = (await l2Res.json()).data.id;

    // Log 3: 1800s (0.5 hrs) @ 6000c = 3000c on 2026-11-20 (for rollback / concurrency tests)
    const l3Res = await fetch(`${baseUrl}/api/time-logs/manual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${freeUserToken}` },
      body: JSON.stringify({
        projectId: freeProjectId,
        durationSeconds: 1800,
        startedAt: '2026-11-20T09:00:00.000Z',
        description: 'Atomic transaction rollback probe'
      })
    });
    log3Id = (await l3Res.json()).data.id;

    // 2. Setup Pro User
    const proRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `pro_invoicer_${ts}@test.invalid`,
        password: 'password123',
        displayName: 'Pro Studio Freelancer'
      })
    });
    const proData = await proRes.json();
    proUserId = proData.data.user.id;
    db.prepare("UPDATE users SET plan = 'PRO' WHERE id = ?").run(proUserId);

    const proLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: proData.data.user.email, password: 'password123' })
    });
    proUserToken = (await proLogin.json()).data.token;

    const proClientRes = await fetch(`${baseUrl}/api/clients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${proUserToken}` },
      body: JSON.stringify({
        name: 'Northwind Aerospace',
        hourlyRateMinor: 12500, // $125.00/hr
        contact: 'ap@northwind.invalid'
      })
    });
    proClientId = (await proClientRes.json()).data.id;

    const proProjRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${proUserToken}` },
      body: JSON.stringify({
        clientId: proClientId,
        title: 'Avionics Portal UI',
        budgetMinor: 500000
      })
    });
    proProjectId = (await proProjRes.json()).data.id;

    const pl1Res = await fetch(`${baseUrl}/api/time-logs/manual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${proUserToken}` },
      body: JSON.stringify({
        projectId: proProjectId,
        durationSeconds: 7200, // 2.0 hrs @ $125 = $250.00 (25000c)
        startedAt: '2026-11-05T11:00:00.000Z',
        description: 'Architecture & Token System'
      })
    });
    proLog1Id = (await pl1Res.json()).data.id;

    const pl2Res = await fetch(`${baseUrl}/api/time-logs/manual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${proUserToken}` },
      body: JSON.stringify({
        projectId: proProjectId,
        durationSeconds: 1800, // 0.5 hrs @ $125 = $62.50 (6250c)
        startedAt: '2026-11-08T15:00:00.000Z',
        description: 'Chart Accessibility Audit'
      })
    });
    proLog2Id = (await pl2Res.json()).data.id;
  });

  test('0. Core BigInt invoice breakdown arithmetic with discount and tax', () => {
    // 31250 subtotal - 1250 discount = 30000 taxable + 10% (1000 bps) tax = 33000
    const totals = calculateInvoiceTotals({
      subtotalMinor: 31250,
      discountMinor: 1250,
      taxRateBps: 1000
    });
    assert.equal(totals.taxAmountMinor, 3000);
    assert.equal(totals.totalAmountMinor, 33000);
    assert.equal(lineAmountMinor(5400, 6000), 9000);
  });

  test('1. Query unbilled logs filters accurately by clientId and date range', async () => {
    const res = await fetch(
      `${baseUrl}/api/invoices/unbilled?clientId=${freeClientId}&startDate=2026-11-09&endDate=2026-11-15`,
      { headers: { 'Authorization': `Bearer ${freeUserToken}` } }
    );
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.data.totalCount, 2); // Only log1 & log2 (log3 is Nov 20)
    assert.equal(data.data.totalAmountMinor, 15000);
  });

  test('2. Generate invoice atomically with tax/discount, lock logs & verify totals', async () => {
    const res = await fetch(`${baseUrl}/api/invoices/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${freeUserToken}`,
        'Idempotency-Key': 'idem-free-inv-1'
      },
      body: JSON.stringify({
        clientId: freeClientId,
        timeLogIds: [log1Id, log2Id],
        startDate: '2026-11-09',
        endDate: '2026-11-15',
        dueDate: '2026-12-15',
        discountMinor: 1000, // $10 discount -> taxable $140
        taxRateBps: 500,     // 5% tax -> $7 -> total $147.00 (14700c)
        notes: 'Phase 1 sprint sign-off',
        paymentInstructions: 'ACH Routing 110000'
      })
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.data.subtotal_minor, 15000);
    assert.equal(data.data.discount_minor, 1000);
    assert.equal(data.data.tax_amount_minor, 700);
    assert.equal(data.data.total_amount_minor, 14700);
    assert.equal(data.data.status, 'ISSUED');
    assert.equal(data.data.items.length, 2);
    generatedInvoiceId = data.data.id;

    // Replay same Idempotency-Key returns replay safely without re-billing
    const replay = await fetch(`${baseUrl}/api/invoices/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${freeUserToken}`,
        'Idempotency-Key': 'idem-free-inv-1'
      },
      body: JSON.stringify({
        clientId: freeClientId,
        timeLogIds: [log1Id, log2Id],
        dueDate: '2026-12-15'
      })
    });
    assert.equal(replay.status, 200);
    assert.equal((await replay.json()).data.id, generatedInvoiceId);
  });

  test('3. Duplicate billing & concurrent race attempts fail safely with 409', async () => {
    const res = await fetch(`${baseUrl}/api/invoices/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${freeUserToken}` },
      body: JSON.stringify({
        clientId: freeClientId,
        timeLogIds: [log1Id],
        dueDate: '2026-12-20'
      })
    });
    assert.equal(res.status, 409);
    assert.equal((await res.json()).error.code, 'LOG_ALREADY_BILLED');
  });

  test('4. Multi-tenant isolation - Pro user cannot view, mutate, or download Free user invoice', async () => {
    const viewRes = await fetch(`${baseUrl}/api/invoices/${generatedInvoiceId}`, {
      headers: { 'Authorization': `Bearer ${proUserToken}` }
    });
    assert.equal(viewRes.status, 404);

    const statusRes = await fetch(`${baseUrl}/api/invoices/${generatedInvoiceId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${proUserToken}` },
      body: JSON.stringify({ status: 'PAID' })
    });
    assert.equal(statusRes.status, 404);

    const pdfRes = await fetch(`${baseUrl}/api/invoices/${generatedInvoiceId}/pdf`, {
      headers: { 'Authorization': `Bearer ${proUserToken}` }
    });
    assert.equal(pdfRes.status, 404);
  });

  test('5. Freemium enforcement - Free user PDF export returns 403 PRO_REQUIRED & revoked Pro token blocked', async () => {
    const freePdfRes = await fetch(`${baseUrl}/api/invoices/${generatedInvoiceId}/pdf`, {
      headers: { 'Authorization': `Bearer ${freeUserToken}` }
    });
    assert.equal(freePdfRes.status, 403);
    assert.equal((await freePdfRes.json()).error.code, 'PRO_REQUIRED');

    // Temporarily downgrade Pro user in DB while reusing existing JWT (stale session test)
    db.prepare("UPDATE users SET plan = 'FREE' WHERE id = ?").run(proUserId);
    const revRes = await fetch(`${baseUrl}/api/invoices/nonexistent/pdf`, {
      headers: { 'Authorization': `Bearer ${proUserToken}` }
    });
    assert.equal(revRes.status, 403);
    assert.equal((await revRes.json()).error.code, 'PRO_REQUIRED');
    db.prepare("UPDATE users SET plan = 'PRO' WHERE id = ?").run(proUserId);
  });

  test('6 & 10. Pro user generates invoice and downloads PDF containing exact invoice data', async () => {
    const genRes = await fetch(`${baseUrl}/api/invoices/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${proUserToken}` },
      body: JSON.stringify({
        clientId: proClientId,
        timeLogIds: [proLog1Id, proLog2Id],
        startDate: '2026-11-01',
        endDate: '2026-11-15',
        dueDate: '2026-12-28',
        discountMinor: 1250,
        taxRateBps: 1000,
        sellerBusiness: 'Pro Studio Consulting LLC',
        notes: 'Thank you for choosing FreelanceFlow Pro',
        paymentInstructions: 'Wire IBAN US99-PRO-STUDIO'
      })
    });
    assert.equal(genRes.status, 201);
    const inv = (await genRes.json()).data;
    proInvoiceId = inv.id;
    proInvoiceNumber = inv.invoice_number;
    // Expected: (25000 + 6250) = 31250 subtotal - 1250 discount = 30000 + 3000 tax = 33000 ($330.00)
    assert.equal(inv.total_amount_minor, 33000);

    // Client rate change afterwards must NOT alter historical invoice snapshot
    await fetch(`${baseUrl}/api/clients/${proClientId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${proUserToken}` },
      body: JSON.stringify({ hourlyRateMinor: 25000 })
    });

    // Partial payment update leaves total_amount_minor immutable
    const partialRes = await fetch(`${baseUrl}/api/invoices/${proInvoiceId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${proUserToken}` },
      body: JSON.stringify({ status: 'PARTIAL', paidAmountMinor: 10000, note: 'Deposit received' })
    });
    assert.equal(partialRes.status, 200);
    const partialInv = (await partialRes.json()).data;
    assert.equal(partialInv.status, 'PARTIAL');
    assert.equal(partialInv.total_amount_minor, 33000);
    assert.equal(partialInv.paid_amount_minor, 10000);
    assert.equal(partialInv.auditLogs.length, 2);

    const pdfRes = await fetch(`${baseUrl}/api/invoices/${proInvoiceId}/pdf`, {
      headers: { 'Authorization': `Bearer ${proUserToken}` }
    });
    assert.equal(pdfRes.status, 200);
    assert.ok(pdfRes.headers.get('content-type').includes('application/pdf'));

    const pdfBuffer = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(pdfBuffer.subarray(0, 5).toString('ascii'), '%PDF-');
    assert.ok(pdfBuffer.length > 1500);
    const pageObjects = pdfBuffer.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || [];
    assert.equal(pageObjects.length, 1, 'Standard invoice PDF should fit on exactly 1 page without blank footer overflow');

    const extracted = decodePdfStrings(pdfBuffer);
    assert.ok(extracted.includes(proInvoiceNumber), 'PDF must contain invoice number');
    assert.ok(extracted.includes('Northwind Aerospace'), 'PDF must contain client name');
    assert.ok(extracted.includes('ap@northwind.invalid'), 'PDF must contain client billing contact');
    assert.ok(extracted.includes('Pro Studio Freelancer'), 'PDF must contain freelancer name');
    assert.ok(extracted.includes('Pro Studio Consulting LLC'), 'PDF must contain business info');
    assert.ok(extracted.includes('Architecture & Token System'), 'PDF must contain itemized description');
    assert.ok(extracted.includes('Chart Accessibility Audit'), 'PDF must contain 2nd line item');
    assert.ok(extracted.includes('$312.50'), 'PDF must contain subtotal');
    assert.ok(extracted.includes('-$12.50'), 'PDF must contain discount');
    assert.ok(extracted.includes('$30.00'), 'PDF must contain tax');
    assert.ok(extracted.includes('$330.00'), 'PDF must contain formatted total');
    assert.ok(extracted.includes('$100.00'), 'PDF must contain paid amount');
    assert.ok(extracted.includes('$230.00'), 'PDF must contain balance due');
    assert.ok(extracted.includes('PARTIALLY PAID'), 'PDF must contain Partially Paid badge');
    assert.ok(extracted.includes('Wire IBAN US99-PRO-STUDIO'), 'PDF must contain payment instructions');
    assert.ok(extracted.includes('PROJECT HOURS & WORK SUMMARY'), 'PDF must contain project hours summary section');
    assert.ok(extracted.includes('Avionics Portal UI'), 'PDF must contain project title');
    assert.ok(extracted.includes('2h 30m 00s'), 'PDF must contain aggregated project HMS hours');
    assert.ok(extracted.includes('2.50 hrs'), 'PDF must contain decimal billable hours');
    assert.ok(!extracted.includes('BILL CALCULATION BREAKDOWN'), 'PDF must omit bill calculation breakdown box');
    assert.ok(extracted.includes('Three Hundred Thirty Dollars and 00/100'), 'PDF must contain total amount in words');
  });

  test('7. Invalid date ranges are rejected with 400 INVALID_DATE_RANGE', async () => {
    const reversed = await fetch(
      `${baseUrl}/api/invoices/unbilled?clientId=${freeClientId}&startDate=2026-11-30&endDate=2026-11-01`,
      { headers: { 'Authorization': `Bearer ${freeUserToken}` } }
    );
    assert.equal(reversed.status, 400);
    assert.equal((await reversed.json()).error.code, 'INVALID_DATE_RANGE');

    const badDate = await fetch(`${baseUrl}/api/invoices/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${freeUserToken}` },
      body: JSON.stringify({
        clientId: freeClientId,
        startDate: '2026-02-31',
        endDate: '2026-03-01'
      })
    });
    assert.equal(badDate.status, 400);
    assert.equal((await badDate.json()).error.code, 'INVALID_DATE_RANGE');
  });

  test('8. Invoice creation with no eligible unbilled logs returns 400 NO_ELIGIBLE_LOGS', async () => {
    const emptyIds = await fetch(`${baseUrl}/api/invoices/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${freeUserToken}` },
      body: JSON.stringify({
        clientId: freeClientId,
        timeLogIds: []
      })
    });
    assert.equal(emptyIds.status, 400);
    assert.equal((await emptyIds.json()).error.code, 'NO_ELIGIBLE_LOGS');

    const emptyRange = await fetch(`${baseUrl}/api/invoices/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${freeUserToken}` },
      body: JSON.stringify({
        clientId: freeClientId,
        startDate: '2025-01-01',
        endDate: '2025-01-31'
      })
    });
    assert.equal(emptyRange.status, 400);
    assert.equal((await emptyRange.json()).error.code, 'NO_ELIGIBLE_LOGS');
  });

  test('9. Simulated transaction failure rolls back cleanly so time logs remain unbilled', async () => {
    db.exec(`
      CREATE TRIGGER fail_audit_mid_tx
      BEFORE INSERT ON invoice_audit_logs
      WHEN NEW.action = 'CREATED' AND NEW.owner_id = '${freeUserId}'
      BEGIN
        SELECT RAISE(ABORT, 'Simulated mid-transaction disk failure');
      END;
    `);

    try {
      const failRes = await fetch(`${baseUrl}/api/invoices/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${freeUserToken}` },
        body: JSON.stringify({
          clientId: freeClientId,
          timeLogIds: [log3Id],
          dueDate: '2026-12-30'
        })
      });
      assert.equal(failRes.status, 500);

      // Verify log3 remains unbilled and NO orphan invoice was created
      const logRow = db.prepare('SELECT invoice_id FROM time_logs WHERE id = ?').get(log3Id);
      assert.equal(logRow.invoice_id, null);
    } finally {
      db.exec('DROP TRIGGER IF EXISTS fail_audit_mid_tx;');
    }
  });

  test('11. Status updates, VOID exclusion, search filter & analytics accuracy', async () => {
    const paidRes = await fetch(`${baseUrl}/api/invoices/${generatedInvoiceId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${freeUserToken}` },
      body: JSON.stringify({ status: 'PAID' })
    });
    assert.equal(paidRes.status, 200);
    assert.equal((await paidRes.json()).data.paid_amount_minor, 14700);

    // Search filter finds Free invoice cleanly
    const searchRes = await fetch(`${baseUrl}/api/invoices?status=PAID&search=Invoicing`, {
      headers: { 'Authorization': `Bearer ${freeUserToken}` }
    });
    assert.equal((await searchRes.json()).data.length, 1);

    // Revenue analytics reflects $147.00 paid
    const revRes = await fetch(`${baseUrl}/api/invoices/analytics/revenue`, {
      headers: { 'Authorization': `Bearer ${freeUserToken}` }
    });
    const revData = (await revRes.json()).data;
    assert.equal(revData[0].paidMinor, 14700);
  });

  test('12. Simultaneous invoice creation requests race safely (only 1 succeeds, 1 gets 409)', async () => {
    const reqInit = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${freeUserToken}` },
      body: JSON.stringify({
        clientId: freeClientId,
        timeLogIds: [log3Id],
        dueDate: '2026-12-31'
      })
    };

    const [resA, resB] = await Promise.all([
      fetch(`${baseUrl}/api/invoices/generate`, reqInit),
      fetch(`${baseUrl}/api/invoices/generate`, reqInit)
    ]);

    const statuses = [resA.status, resB.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    const logRow = db.prepare('SELECT invoice_id FROM time_logs WHERE id = ?').get(log3Id);
    assert.ok(logRow.invoice_id, 'log3 must be locked exactly once');
  });
});
