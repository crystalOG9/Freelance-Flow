const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  baseUrl = `http://localhost:${server.address().port}`;
});

after(() => {
  if (server) server.close();
});

describe('Security Hardening, Type Validation & Pagination Tests', () => {
  let token;
  let clientId1;
  let clientId2;
  let projectId1;

  before(async () => {
    const email = `hardening_${Date.now()}@test.invalid`;
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'password123', displayName: 'Hardening Tester' })
    });
    assert.equal(reg.status, 201);
    token = (await reg.json()).data.token;
  });

  test('1. Security headers are present and X-Powered-By is disabled', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  test('2. Non-string JSON inputs return 400 VALIDATION_ERROR instead of 500 TypeError', async () => {
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ['bad'], password: { bad: true } })
    });
    assert.equal(badLogin.status, 400);
    assert.equal((await badLogin.json()).error.code, 'VALIDATION_ERROR');

    const badClient = await fetch(`${baseUrl}/api/clients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: 12345, hourlyRateMinor: 5000, contact: 'a@b.invalid', currency: 'US1' })
    });
    assert.equal(badClient.status, 400);
    assert.equal((await badClient.json()).error.code, 'VALIDATION_ERROR');

    const badProj = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ clientId: 'c_fake', title: { invalid: 1 }, budgetMinor: 10000 })
    });
    assert.equal(badProj.status, 400);
    assert.equal((await badProj.json()).error.code, 'VALIDATION_ERROR');
  });

  test('3. Pagination limits query responses cleanly and aggregated project burn matches logs', async () => {
    const c1 = await fetch(`${baseUrl}/api/clients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: 'Client One', hourlyRateMinor: 6000, contact: 'c1@test.invalid' })
    });
    assert.equal(c1.status, 201);
    clientId1 = (await c1.json()).data.id;

    const c2 = await fetch(`${baseUrl}/api/clients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: 'Client Two', hourlyRateMinor: 8000, contact: 'c2@test.invalid' })
    });
    assert.equal(c2.status, 201);
    clientId2 = (await c2.json()).data.id;

    const paged = await fetch(`${baseUrl}/api/clients?limit=1&offset=0`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(paged.status, 200);
    assert.equal((await paged.json()).data.length, 1);

    const p1 = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ clientId: clientId1, title: 'Aggregated Alpha', budgetMinor: 12000 })
    });
    assert.equal(p1.status, 201);
    projectId1 = (await p1.json()).data.id;

    const p2 = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ clientId: clientId2, title: 'Aggregated Beta', budgetMinor: 10000 })
    });
    assert.equal(p2.status, 201);

    const logRes = await fetch(`${baseUrl}/api/time-logs/manual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ projectId: projectId1, durationSeconds: 3600, description: 'Aggregated hour' })
    });
    assert.equal(logRes.status, 201);

    const projList = await fetch(`${baseUrl}/api/projects`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(projList.status, 200);
    const items = (await projList.json()).data;
    const alpha = items.find(p => p.id === projectId1);
    assert.equal(alpha.totalLoggedSeconds, 3600);
    assert.equal(alpha.budgetConsumedMinor, 6000);
    assert.equal(alpha.burnRatePercentage, 50);
  });

  test('4. toggle-plan is blocked in strict production mode unless ALLOW_DEMO_PLAN_SWITCH=true', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevAllow = process.env.ALLOW_DEMO_PLAN_SWITCH;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.ALLOW_DEMO_PLAN_SWITCH;

      const blocked = await fetch(`${baseUrl}/api/auth/toggle-plan`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.equal(blocked.status, 403);
      assert.equal((await blocked.json()).error.code, 'DEMO_MODE_ONLY');

      process.env.ALLOW_DEMO_PLAN_SWITCH = 'true';
      const allowed = await fetch(`${baseUrl}/api/auth/toggle-plan`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.equal(allowed.status, 200);
      assert.equal((await allowed.json()).data.user.plan, 'PRO');
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      if (prevAllow !== undefined) process.env.ALLOW_DEMO_PLAN_SWITCH = prevAllow;
      else delete process.env.ALLOW_DEMO_PLAN_SWITCH;
    }
  });

  test('5. /auth/workspace provides isolated single-user workspace session when allowed', async () => {
    const res = await fetch(`${baseUrl}/api/auth/workspace`, { method: 'POST' });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.data.user.id, 'u_workspace');
    assert.ok(json.data.token);

    // Must not access private tenant clients
    const isolated = await fetch(`${baseUrl}/api/clients/${clientId1}`, {
      headers: { Authorization: `Bearer ${json.data.token}` }
    });
    assert.equal(isolated.status, 404);
  });
});
