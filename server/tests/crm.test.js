const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const port = server.address().port;
  baseUrl = `http://localhost:${port}`;
});

after(() => {
  if (server) server.close();
});

describe('Phase 1 - CRM Core & Multi-Tenant Isolation Tests', () => {
  let user1Token;
  let user2Token;
  let user1ClientId;
  let user2ClientId;
  let user1ProjectId;

  test('1. User Registration & Login (User 1 - Alex)', async () => {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `alex_${Date.now()}@test.invalid`,
        password: 'password123',
        displayName: 'Alex Demo'
      })
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.equal(regData.success, true);
    assert.ok(regData.data.token);
    user1Token = regData.data.token;
  });

  test('2. User Registration (User 2 - Sam)', async () => {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `sam_${Date.now()}@test.invalid`,
        password: 'password123',
        displayName: 'Sam Demo'
      })
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    user2Token = regData.data.token;
  });

  test('3. Client CRUD - User 1 creates first client', async () => {
    const res = await fetch(`${baseUrl}/api/clients`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${user1Token}`
      },
      body: JSON.stringify({
        name: 'Client Alpha',
        hourlyRateMinor: 5000,
        contact: 'alpha@test.invalid'
      })
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.data.name, 'Client Alpha');
    assert.equal(data.data.hourly_rate_minor, 5000);
    user1ClientId = data.data.id;
  });

  test('4. Free Tier Limit - User 1 creates second client successfully', async () => {
    const res = await fetch(`${baseUrl}/api/clients`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${user1Token}`
      },
      body: JSON.stringify({
        name: 'Client Beta',
        hourlyRateMinor: 7500,
        contact: 'beta@test.invalid'
      })
    });
    assert.equal(res.status, 201);
  });

  test('5. Free Tier Limit - User 1 attempting 3rd client is rejected with 403 TIER_LIMIT_REACHED', async () => {
    const res = await fetch(`${baseUrl}/api/clients`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${user1Token}`
      },
      body: JSON.stringify({
        name: 'Client Gamma (3rd client)',
        hourlyRateMinor: 6000,
        contact: 'gamma@test.invalid'
      })
    });
    assert.equal(res.status, 403);
    const data = await res.json();
    assert.equal(data.success, false);
    assert.equal(data.error.code, 'TIER_LIMIT_REACHED');
  });

  test('6. User 2 creates their own client', async () => {
    const res = await fetch(`${baseUrl}/api/clients`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${user2Token}`
      },
      body: JSON.stringify({
        name: 'User 2 Solo Client',
        hourlyRateMinor: 8000,
        contact: 'user2@test.invalid'
      })
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    user2ClientId = data.data.id;
  });

  test('7. Multi-Tenant Isolation - User 1 list only returns User 1 clients', async () => {
    const res = await fetch(`${baseUrl}/api/clients`, {
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.data.length, 2);
    const names = data.data.map(c => c.name);
    assert.ok(names.includes('Client Alpha'));
    assert.ok(names.includes('Client Beta'));
    assert.ok(!names.includes('User 2 Solo Client'));
  });

  test('8. Multi-Tenant Isolation - User 1 cannot access User 2 client ID (returns 404)', async () => {
    const res = await fetch(`${baseUrl}/api/clients/${user2ClientId}`, {
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert.equal(res.status, 404);
  });

  test('9. Project Creation - User 1 creates project linked to Client Alpha', async () => {
    const res = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${user1Token}`
      },
      body: JSON.stringify({
        clientId: user1ClientId,
        title: 'Alpha Website Redesign',
        budgetMinor: 100000
      })
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.data.title, 'Alpha Website Redesign');
    assert.equal(data.data.budget_minor, 100000);
    user1ProjectId = data.data.id;
  });

  test('10. Multi-Tenant Protection - User 2 cannot create project linked to User 1 client', async () => {
    const res = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${user2Token}`
      },
      body: JSON.stringify({
        clientId: user1ClientId, // User 1's client
        title: 'Malicious Project Link',
        budgetMinor: 50000
      })
    });
    assert.equal(res.status, 404);
  });

  test('11. Task Creation & Status Toggle', async () => {
    const createRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${user1Token}`
      },
      body: JSON.stringify({
        projectId: user1ProjectId,
        title: 'Initial Discovery Call',
        dueDate: '2026-12-01'
      })
    });
    assert.equal(createRes.status, 201);
    const createData = await createRes.json();
    const taskId = createData.data.id;
    assert.equal(createData.data.status, 'PENDING');

    // Toggle to DONE
    const patchRes = await fetch(`${baseUrl}/api/tasks/${taskId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${user1Token}`
      },
      body: JSON.stringify({ status: 'DONE' })
    });
    assert.equal(patchRes.status, 200);
    const patchData = await patchRes.json();
    assert.equal(patchData.data.status, 'DONE');
  });

  test('12. Dashboard View returns aggregated metrics', async () => {
    const res = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.data.activeProjectsCount, 1);
    assert.equal(data.data.totalClientsCount, 2);
    assert.ok(Array.isArray(data.data.upcomingDeadlines));
  });
});
