const { getStorageClient } = require('../config/storage');

const CACHE_TTL_MS = 30000;
const DATABASE_DEADLINE_MS = 3000;
const STORAGE_DEADLINE_MS = 5500;

let cachedResult = null;
let cacheExpiresAt = 0;
let inFlight = null;

async function withDeadline(operation, timeoutMs) {
  let timer;

  try {
    return await Promise.race([
      Promise.resolve().then(operation),
      new Promise((resolve) => {
        timer = setTimeout(() => {
          resolve({ status: 'down' });
        }, timeoutMs);
      }),
    ]);
  } catch {
    return { status: 'down' };
  } finally {
    clearTimeout(timer);
  }
}

async function checkDatabase() {
  return withDeadline(async () => {
    const db = require('../config/database');

    await db.raw('SELECT 1').timeout(2000);

    return { status: 'up' };
  }, DATABASE_DEADLINE_MS);
}

async function checkStorage() {
  return withDeadline(async () => {
    const client = getStorageClient();

    await client.assets.list(
      { limit: 1 },
      {
        timeout: 5000,
        maxRetries: 0,
      }
    );

    return { status: 'up' };
  }, STORAGE_DEADLINE_MS);
}

async function getReadiness() {
  if (cachedResult && Date.now() < cacheExpiresAt) {
    return cachedResult;
  }

  if (inFlight) {
    return inFlight;
  }

  inFlight = (async () => {
    const [database, storage] = await Promise.all([
      checkDatabase(),
      checkStorage(),
    ]);

    const ready = database.status === 'up' && storage.status === 'up';

    cachedResult = {
      success: ready,
      status: ready ? 'ready' : 'not_ready',
      checks: {
        database,
        storage,
      },
    };

    cacheExpiresAt = Date.now() + CACHE_TTL_MS;

    return cachedResult;
  })();

  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}

module.exports = {
  checkDatabase,
  checkStorage,
  getReadiness,
};
