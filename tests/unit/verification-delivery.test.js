const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'test';
process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '5433';
process.env.DB_NAME = 'skills_test';
process.env.DB_USER = 'skills_test';
process.env.DB_PASSWORD = 'test-only-password';
process.env.DB_SSL = 'false';

const emailService = require('../../src/services/email.service');
const logger = require('../../src/config/logger');
const verification = require('../../src/modules/accounts/verification.service');

test('Failed verification email delivery is logged without exposing recipient or code', async () => {
  const originalSend = emailService.sendVerificationCode;
  const originalWarn = logger.warn;
  let warning;

  emailService.sendVerificationCode = async () => {
    throw Object.assign(new Error('SMTP authentication failed'), {
      code: 'EAUTH',
      responseCode: 535,
    });
  };
  logger.warn = (fields, message) => {
    warning = { fields, message };
  };

  try {
    const sent = await verification.deliverCode(
      'candidate@example.com',
      '123456'
    );

    assert.equal(sent, false);
    assert.deepEqual(warning, {
      fields: {
        errorName: 'Error',
        errorCode: 'EAUTH',
        responseCode: 535,
      },
      message: 'Verification email delivery failed',
    });
    assert.ok(!JSON.stringify(warning).includes('candidate@example.com'));
    assert.ok(!JSON.stringify(warning).includes('123456'));
  } finally {
    emailService.sendVerificationCode = originalSend;
    logger.warn = originalWarn;
  }
});
