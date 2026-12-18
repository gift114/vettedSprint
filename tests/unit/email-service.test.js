const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '5433';
process.env.DB_NAME = 'skills_test';
process.env.DB_USER = 'skills_test';
process.env.DB_PASSWORD = 'test-only-password';
process.env.DB_SSL = 'false';

const emailService = require('../../src/services/email.service');

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
  delete process.env.BREVO_API_KEY;
  delete process.env.SMTP_FROM_EMAIL;
  delete process.env.SMTP_FROM_NAME;
});

test('sends over HTTPS with the API key when BREVO_API_KEY is set', async () => {
  process.env.BREVO_API_KEY = 'test-api-key-value';
  process.env.SMTP_FROM_EMAIL = 'sender@example.com';
  process.env.SMTP_FROM_NAME = 'Skills Assessment Platform';

  let captured;

  global.fetch = async (url, options) => {
    captured = { url, options };

    return { ok: true, status: 201, json: async () => ({ messageId: 'abc' }) };
  };

  await emailService.sendVerificationCode('person@example.com', '123456');

  assert.equal(captured.url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(captured.options.method, 'POST');
  assert.equal(captured.options.headers['api-key'], 'test-api-key-value');

  const body = JSON.parse(captured.options.body);

  assert.deepEqual(body.sender, {
    name: 'Skills Assessment Platform',
    email: 'sender@example.com',
  });
  assert.deepEqual(body.to, [{ email: 'person@example.com' }]);
  assert.match(body.textContent, /Your verification code is: 123456/);
  assert.ok(captured.options.signal, 'request must have a timeout signal');
});

test('throws a coded error without leaking the response body', async () => {
  process.env.BREVO_API_KEY = 'test-api-key-value';
  process.env.SMTP_FROM_EMAIL = 'sender@example.com';

  global.fetch = async () => ({
    ok: false,
    status: 401,
    json: async () => ({ message: 'secret provider detail' }),
  });

  await assert.rejects(
    () =>
      emailService.sendEmail({
        to: 'person@example.com',
        subject: 'Subject',
        text: 'Body',
      }),
    (error) => {
      assert.equal(error.code, 'EMAIL_API_401');
      assert.doesNotMatch(error.message, /secret provider detail/);

      return true;
    }
  );
});

test('network failures reject so delivery is reported as failed', async () => {
  process.env.BREVO_API_KEY = 'test-api-key-value';
  process.env.SMTP_FROM_EMAIL = 'sender@example.com';

  global.fetch = async () => {
    throw new TypeError('fetch failed');
  };

  await assert.rejects(() =>
    emailService.sendEmail({
      to: 'person@example.com',
      subject: 'Subject',
      text: 'Body',
    })
  );
});

test('real SMTP stays disabled in tests when no API key is set', async () => {
  let fetchCalled = false;

  global.fetch = async () => {
    fetchCalled = true;
  };

  await assert.rejects(
    () =>
      emailService.sendEmail({
        to: 'person@example.com',
        subject: 'Subject',
        text: 'Body',
      }),
    /Real SMTP delivery is disabled during tests/
  );

  assert.equal(fetchCalled, false);
});

function loadProductionConfig(extra) {
  const secret = (character) => character.repeat(64);

  return spawnSync(process.execPath, ['-e', "require('./src/config/env')"], {
    cwd: path.join(__dirname, '..', '..'),
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'production',
      DB_HOST: '127.0.0.1',
      DB_NAME: 'skills_test',
      DB_USER: 'skills_test',
      DB_PASSWORD: 'test-only-password',
      IMAGEKIT_PRIVATE_KEY: 'private_test_key',
      IMAGEKIT_URL_ENDPOINT: 'https://ik.imagekit.io/test',
      JWT_SECRET: secret('a'),
      OTP_SECRET: secret('b'),
      ...extra,
    },
  });
}

test('production accepts the HTTPS email API without SMTP settings', () => {
  const result = loadProductionConfig({
    BREVO_API_KEY: 'test-api-key-value',
    SMTP_FROM_EMAIL: 'sender@example.com',
  });

  assert.equal(result.status, 0, result.stderr);
});

test('production still requires SMTP settings when no API key is set', () => {
  const result = loadProductionConfig({
    SMTP_FROM_EMAIL: 'sender@example.com',
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Missing production configuration: .*SMTP_HOST/);
});

test('production requires a sender address even with the email API', () => {
  const result = loadProductionConfig({ BREVO_API_KEY: 'test-api-key-value' });

  assert.notEqual(result.status, 0);
  assert.match(
    result.stderr,
    /Missing production configuration: SMTP_FROM_EMAIL/
  );
});
