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

describe('Phase 2 - Time Tracking Engine Tests', () => {
  let user1Token;
  let user2Token;
  let user1ProjectId;
  let user1ClientId;
  let activeTimerId;

  before(async () => {
    // 1. Setup User 1 with Client & Project
    const u1Res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `timetracker_${Date.now()}@test.invalid`,
        password: 'password123',
        displayName: 'Timer Tester'
      })
    });
    const u1Data = await u1Res.json();
    user1Token = u1Data.data.token;

    // Create client with $50.00/hr (5000 cents)
    const cRes = await fetch(`${baseUrl}/api/clients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${user1Token}` },
      body: JSON.stringify({
        name: 'Time Client Inc',
        hourlyRateMinor: 5000,
        contact: 'time@client.invalid'
      })
    });
    const cData = await cRes.json();
    user1ClientId = cData.data.id;

    // Create project with $500.00 budget (50000 cents)
    const pRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${user1Token}` },
      body: JSON.stringify({
        clientId: user1ClientId,
        title: 'Time Tracking Project',
        budgetMinor: 50000
      })
    });
    const pData = await pRes.json();
    user1ProjectId = pData.data.id;

    // 2. Setup User 2 for isolation tests
    const u2Res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `other_${Date.now()}@test.invalid`,
        password: 'password123',
        displayName: 'Other Tester'
      })
    });
    const u2Data = await u2Res.json();
    user2Token = u2Data.data.token;
  });

  test('1. Start real-time stopwatch creates active log and snapshots rate', async () => {
    const res = await fetch(`${baseUrl}/api/time-logs/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${user1Token}` },
      body: JSON.stringify({
        projectId: user1ProjectId,
        description: 'Working on core dashboard'
      })
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.ok(data.data.id);
    assert.equal(data.data.ended_at, null);
    assert.equal(data.data.hourly_rate_minor, 5000); // Snapshotted from client
    activeTimerId = data.data.id;
  });

  test('2. Query active timer returns current running session', async () => {
    const res = await fetch(`${baseUrl}/api/time-logs/active`, {
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.ok(data.data);
    assert.equal(data.data.id, activeTimerId);
  });

  test('3. Concurrency Protection - Starting 2nd timer while 1st runs returns 409 Conflict', async () => {
    const res = await fetch(`${baseUrl}/api/time-logs/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${user1Token}` },
      body: JSON.stringify({
        projectId: user1ProjectId,
        description: 'Attempting conflicting timer'
      })
    });
    assert.equal(res.status, 409);
    const data = await res.json();
    assert.equal(data.success, false);
    assert.equal(data.error.code, 'ACTIVE_TIMER_EXISTS');
  });

  test('4. Stop timer computes duration and clears active state', async () => {
    // Small delay to ensure timestamp difference
    await new Promise(resolve => setTimeout(resolve, 100));

    const res = await fetch(`${baseUrl}/api/time-logs/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${user1Token}` },
      body: JSON.stringify({ id: activeTimerId })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.ok(data.data.ended_at !== null);
    assert.ok(data.data.duration_seconds >= 1);
    assert.ok(data.data.billableAmountMinor >= 1);

    // Verify active timer is now cleared
    const checkRes = await fetch(`${baseUrl}/api/time-logs/active`, {
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    const checkData = await checkRes.json();
    assert.equal(checkData.data, null);
  });

  test('5. Manual time entry records past work with duration validation', async () => {
    const res = await fetch(`${baseUrl}/api/time-logs/manual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${user1Token}` },
      body: JSON.stringify({
        projectId: user1ProjectId,
        durationSeconds: 5400, // 1.5 hours
        startedAt: '2026-11-20T10:00:00.000Z',
        description: 'Manual hours logged for wireframe review'
      })
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.data.duration_seconds, 5400);
    assert.equal(data.data.hourly_rate_minor, 5000);
    // 5400 * 5000 / 3600 = 7500 cents ($75.00)
    assert.equal(data.data.billableAmountMinor, 7500);
  });

  test('6. Rate Snapshotting - Client rate modification does not mutate existing time logs', async () => {
    // Update client rate from 5000 to 10000 ($100/hr)
    const updateRes = await fetch(`${baseUrl}/api/clients/${user1ClientId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${user1Token}` },
      body: JSON.stringify({
        hourlyRateMinor: 10000
      })
    });
    assert.equal(updateRes.status, 200);

    // Query time logs; previous 5400s log must still have hourly_rate_minor = 5000
    const logsRes = await fetch(`${baseUrl}/api/time-logs?projectId=${user1ProjectId}`, {
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert.equal(logsRes.status, 200);
    const logsData = await logsRes.json();
    const manualLog = logsData.data.find(l => l.duration_seconds === 5400);
    assert.ok(manualLog);
    assert.equal(manualLog.hourly_rate_minor, 5000);
    assert.equal(manualLog.billableAmountMinor, 7500);
  });

  test('7. Project Budget Burn Rate accurately reflects consumed budget', async () => {
    const res = await fetch(`${baseUrl}/api/projects/${user1ProjectId}`, {
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    const project = data.data;

    // Budget: 50000. Logged: 5400s + stopped timer (>0s). Consumed >= 7500
    assert.ok(project.budgetConsumedMinor >= 7500);
    assert.ok(project.burnRatePercentage >= 15);
    assert.ok(project.budgetRemainingMinor <= 42500);
  });

  test('8. Multi-Tenant Isolation - User 2 cannot access or delete User 1 time logs', async () => {
    // User 2 tries to query time logs for User 1 project
    const logsRes = await fetch(`${baseUrl}/api/time-logs?projectId=${user1ProjectId}`, {
      headers: { 'Authorization': `Bearer ${user2Token}` }
    });
    assert.equal(logsRes.status, 200);
    const logsData = await logsRes.json();
    // User 2 should get empty list
    assert.equal(logsData.data.length, 0);

    // User 2 tries to delete User 1's activeTimerId
    const delRes = await fetch(`${baseUrl}/api/time-logs/${activeTimerId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${user2Token}` }
    });
    assert.equal(delRes.status, 404);
  });
});
