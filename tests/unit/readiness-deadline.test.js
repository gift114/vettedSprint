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

test('Readiness dependency deadlines', async (t) => {
  t.mock.timers.enable({
    apis: ['setTimeout'],
  });

  let resolveDatabase;
  let resolveStorage;

  t.mock.method(db, 'raw', () => ({
    timeout: () =>
      new Promise((resolve) => {
        resolveDatabase = resolve;
      }),
  }));

  t.mock.method(storage, 'getStorageClient', () => ({
    assets: {
      list: () =>
        new Promise((resolve) => {
          resolveStorage = resolve;
        }),
    },
  }));

  const {
    checkDatabase,
    checkStorage,
  } = require('../../src/services/readiness.service');

  await t.test('Database deadline returns down', async () => {
    const pending = checkDatabase();

    await Promise.resolve();

    t.mock.timers.tick(3000);

    const result = await pending;

    assert.deepEqual(result, {
      status: 'down',
    });

    resolveDatabase();
  });

  await t.test('Storage deadline returns down', async () => {
    const pending = checkStorage();

    await Promise.resolve();

    t.mock.timers.tick(5500);

    const result = await pending;

    assert.deepEqual(result, {
      status: 'down',
    });

    resolveStorage();
  });

  await t.test('Database can succeed before deadline', async () => {
    const pending = checkDatabase();

    await Promise.resolve();

    resolveDatabase();

    assert.deepEqual(await pending, {
      status: 'up',
    });
  });

  await t.test('Storage can succeed before deadline', async () => {
    const pending = checkStorage();

    await Promise.resolve();

    resolveStorage();

    assert.deepEqual(await pending, {
      status: 'up',
    });
  });
});
