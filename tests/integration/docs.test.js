const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

Object.assign(process.env, {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  DB_HOST: '127.0.0.1',
  DB_PORT: '5433',
  DB_NAME: 'skills_test',
  DB_USER: 'skills_test',
  DB_PASSWORD: 'test-only-password',
  DB_SSL: 'false',
  RATE_LIMIT_MAX: '1',
  RATE_LIMIT_WINDOW_MS: '900000',
});

const app = require('../../src/app');
const openapi = require('../../src/docs/openapi.json');

test('OpenAPI specification is accessible', async () => {
  const res = await request(app).get('/api/docs.json');

  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /application\/json/);
  assert.deepEqual(res.body, openapi);
});

test('OpenAPI specification documents required endpoints', () => {
  const endpoints = [
    '/',
    '/api/v1',
    '/health',
    '/health/live',
    '/health/ready',
  ];

  assert.equal(openapi.openapi, '3.0.3');

  for (const endpoint of endpoints) {
    assert.ok(openapi.paths[endpoint]?.get);
    assert.ok(openapi.paths[endpoint].get.responses['200']);
  }
});

test('OpenAPI documents readiness failure', () => {
  assert.ok(openapi.paths['/health/ready'].get.responses['503']);
});

test('OpenAPI documents API rate limiting', () => {
  assert.ok(openapi.paths['/api/v1'].get.responses['429']);
});

test('Swagger UI is accessible', async () => {
  const res = await request(app).get('/api/docs/');

  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /text\/html/);
  assert.match(res.text, /Skills Assessment Platform API/);
});

test('Swagger static assets are accessible', async () => {
  const assets = [
    'swagger-ui.css',
    'swagger-ui-bundle.js',
    'swagger-ui-standalone-preset.js',
    'swagger-ui-init.js',
  ];

  for (const asset of assets) {
    const res = await request(app).get(`/api/docs/${asset}`);

    assert.equal(res.status, 200, asset);
  }
});

test('Swagger initialization references local specification', async () => {
  const res = await request(app).get('/api/docs/swagger-ui-init.js');

  assert.equal(res.status, 200);
  assert.match(res.text, /\/api\/docs\.json/);
});

test('Swagger retains security headers', async () => {
  const res = await request(app).get('/api/docs/');

  assert.equal(res.status, 200);
  assert.ok(res.headers['content-security-policy']);
  assert.match(res.headers['content-security-policy'], /script-src 'self'/);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['x-powered-by'], undefined);
});

test('Documentation remains accessible after API rate limit', async () => {
  const first = await request(app).get('/api/v1');
  const second = await request(app).get('/api/v1');

  assert.equal(first.status, 200);
  assert.equal(second.status, 429);

  const docs = await request(app).get('/api/docs/');
  const spec = await request(app).get('/api/docs.json');

  assert.equal(docs.status, 200);
  assert.equal(spec.status, 200);
});
