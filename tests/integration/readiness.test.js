const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '5433';
process.env.DB_NAME = 'skills_test';
process.env.DB_USER = 'skills_test';
process.env.DB_PASSWORD = 'test-only-password';
process.env.DB_SSL = 'false';

const storage = require('../../src/config/storage');
const db = require('../../src/config/database');

test('Readiness dependency failure and recovery', async (t) => {
  let databaseUp = true;
  let storageUp = true;
  let currentTime = Date.now();

  t.mock.method(Date, 'now', () => currentTime);

  t.mock.method(db, 'raw', () => ({
    timeout: async () => {
      if (!databaseUp) {
        throw new Error('Sensitive database error');
      }
    },
  }));

  t.mock.method(storage, 'getStorageClient', () => ({
    assets: {
      list: async () => {
        if (!storageUp) {
          throw new Error('Sensitive storage error');
        }
      },
    },
  }));

  const app = require('../../src/app');

  async function refreshReadiness() {
    currentTime += 30001;
    return request(app).get('/health/ready');
  }

  await t.test('Both dependencies available', async () => {
    const res = await refreshReadiness();

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.status, 'ready');
    assert.equal(res.body.checks.database.status, 'up');
    assert.equal(res.body.checks.storage.status, 'up');
    assert.equal(res.headers['cache-control'], 'no-store');
  });

  await t.test('Database unavailable', async () => {
    databaseUp = false;
    storageUp = true;

    const res = await refreshReadiness();

    assert.equal(res.status, 503);
    assert.equal(res.body.success, false);
    assert.equal(res.body.status, 'not_ready');
    assert.equal(res.body.checks.database.status, 'down');
    assert.equal(res.body.checks.storage.status, 'up');
    assert.ok(!res.text.includes('Sensitive database error'));
  });

  await t.test('Storage unavailable', async () => {
    databaseUp = true;
    storageUp = false;

    const res = await refreshReadiness();

    assert.equal(res.status, 503);
    assert.equal(res.body.checks.database.status, 'up');
    assert.equal(res.body.checks.storage.status, 'down');
    assert.ok(!res.text.includes('Sensitive storage error'));
  });

  await t.test('Both dependencies unavailable', async () => {
    databaseUp = false;
    storageUp = false;

    const res = await refreshReadiness();

    assert.equal(res.status, 503);
    assert.equal(res.body.checks.database.status, 'down');
    assert.equal(res.body.checks.storage.status, 'down');
    assert.equal(res.headers['cache-control'], 'no-store');
  });

  await t.test('Liveness remains independent of dependencies', async () => {
    const res = await request(app).get('/health/live');

    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'alive');
  });

  await t.test('Failed readiness remains cached', async () => {
    databaseUp = true;
    storageUp = true;

    const res = await request(app).get('/health/ready');

    assert.equal(res.status, 503);
    assert.equal(res.body.status, 'not_ready');
  });

  await t.test('Readiness recovers after cache expiration', async () => {
    const res = await refreshReadiness();

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.status, 'ready');
    assert.equal(res.body.checks.database.status, 'up');
    assert.equal(res.body.checks.storage.status, 'up');
  });
});
