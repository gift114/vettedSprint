const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.RATE_LIMIT_MAX = '1';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '5433';
process.env.DB_NAME = 'skills_test';
process.env.DB_USER = 'skills_test';
process.env.DB_PASSWORD = 'test-only-password';
process.env.DB_SSL = 'false';

const app = require('../../src/app');

test('Health endpoint returns HTTP 200', async () => {
  const res = await request(app).get('/health');

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.status, 'healthy');
  assert.equal(res.body.service, 'skills-assessment-backend');
});

test('Health endpoint returns valid timestamp', async () => {
  const res = await request(app).get('/health');

  assert.ok(Number.isFinite(Date.parse(res.body.timestamp)));
});

test('Health endpoint returns valid uptime', async () => {
  const res = await request(app).get('/health');

  assert.ok(Number.isInteger(res.body.uptime));
  assert.ok(res.body.uptime >= 0);
});

test('Liveness endpoint returns HTTP 200', async () => {
  const res = await request(app).get('/health/live');

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    success: true,
    status: 'alive',
  });
});

test('Health responses cannot be cached', async () => {
  for (const path of ['/health', '/health/live']) {
    const res = await request(app).get(path);

    assert.equal(res.headers['cache-control'], 'no-store');
  }
});

test('Health endpoints remain accessible after API rate limit', async () => {
  const allowed = await request(app).get('/api/v1');
  assert.equal(allowed.status, 200);

  const blocked = await request(app).get('/api/v1');
  assert.equal(blocked.status, 429);

  const health = await request(app).get('/health');
  assert.equal(health.status, 200);

  const live = await request(app).get('/health/live');
  assert.equal(live.status, 200);
});
