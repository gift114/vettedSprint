const { test } = require('node:test');
const assert = require('node:assert/strict');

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

test('Readiness caching and concurrent request protection', async (t) => {
  let databaseCalls = 0;
  let storageCalls = 0;
  let currentTime = Date.now();

  t.mock.method(Date, 'now', () => currentTime);

  t.mock.method(db, 'raw', () => {
    databaseCalls++;

    return {
      timeout: async () => {},
    };
  });

  t.mock.method(storage, 'getStorageClient', () => ({
    assets: {
      list: async () => {
        storageCalls++;
      },
    },
  }));

  const { getReadiness } = require('../../src/services/readiness.service');

  await t.test('Concurrent requests share dependency checks', async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => getReadiness())
    );

    assert.equal(results.length, 5);

    for (const result of results) {
      assert.equal(result.success, true);
      assert.equal(result.status, 'ready');
      assert.equal(result.checks.database.status, 'up');
      assert.equal(result.checks.storage.status, 'up');
    }

    assert.equal(databaseCalls, 1);
    assert.equal(storageCalls, 1);
  });

  await t.test('Subsequent requests reuse cached results', async () => {
    const result = await getReadiness();

    assert.equal(result.success, true);
    assert.equal(databaseCalls, 1);
    assert.equal(storageCalls, 1);
  });

  await t.test('Cache remains valid before expiration', async () => {
    currentTime += 29000;

    const result = await getReadiness();

    assert.equal(result.success, true);
    assert.equal(databaseCalls, 1);
    assert.equal(storageCalls, 1);
  });

  await t.test('Expired cache triggers fresh dependency checks', async () => {
    currentTime += 1001;

    const result = await getReadiness();

    assert.equal(result.success, true);
    assert.equal(databaseCalls, 2);
    assert.equal(storageCalls, 2);
  });
});
