const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.RATE_LIMIT_MAX = '5';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '5433';
process.env.DB_NAME = 'skills_test';
process.env.DB_USER = 'skills_test';
process.env.DB_PASSWORD = 'test-only-password';
process.env.DB_SSL = 'false';

const app = require('../../src/app');

test('Application middleware integration', async (t) => {
  await t.test('Root endpoint returns HTTP 200', async () => {
    const res = await request(app).get('/');

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  await t.test('Versioned API and security headers', async () => {
    const res = await request(app).get('/api/v1');

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.headers['x-content-type-options']);
    assert.ok(res.headers['ratelimit']);
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  await t.test('Unknown route returns HTTP 404', async () => {
    const res = await request(app).get('/api/v1/nonexistent');

    assert.equal(res.status, 404);
    assert.equal(res.body.code, 'ROUTE_NOT_FOUND');
  });

  await t.test('Malformed JSON returns HTTP 400', async () => {
    const res = await request(app)
      .post('/api/v1')
      .set('Content-Type', 'application/json')
      .send('{"invalid":');

    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'INVALID_JSON');
  });

  await t.test('Oversized payload returns HTTP 413', async () => {
    const res = await request(app)
      .post('/api/v1')
      .send({ data: 'a'.repeat(2 * 1024 * 1024) });

    assert.equal(res.status, 413);
    assert.equal(res.body.code, 'PAYLOAD_TOO_LARGE');
  });

  await t.test('Fifth API request is allowed', async () => {
    const res = await request(app).get('/api/v1');

    assert.equal(res.status, 200);
  });

  await t.test('Excessive requests return HTTP 429', async () => {
    const res = await request(app).get('/api/v1');

    assert.equal(res.status, 429);
    assert.equal(res.body.code, 'RATE_LIMIT_EXCEEDED');
    assert.ok(res.headers['retry-after']);
    assert.ok(res.headers['ratelimit']);
    assert.equal(res.headers['x-ratelimit-limit'], undefined);
  });

  await t.test('Root remains accessible after rate limit', async () => {
    const res = await request(app).get('/');

    assert.equal(res.status, 200);
  });
});
