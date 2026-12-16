const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'development';
process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '5433';
process.env.DB_NAME = 'skills_test';
process.env.DB_USER = 'skills_test';
process.env.DB_PASSWORD = 'test-only-password';
process.env.DB_SSL = 'false';
process.env.SMTP_HOST = 'smtp.example.com';
process.env.SMTP_PORT = '465';
process.env.SMTP_SECURE = 'TRUE';
process.env.SMTP_USER = 'sender@example.com';
process.env.SMTP_PASSWORD = 'test-password';
process.env.SMTP_FROM_NAME = 'Skills Assessment';
process.env.SMTP_FROM_EMAIL = 'sender@example.com';

const nodemailer = require('nodemailer');
const originalCreateTransport = nodemailer.createTransport;
let transportOptions;
let message;

nodemailer.createTransport = (options) => {
  transportOptions = options;
  return {
    sendMail: async (mail) => {
      message = mail;
      return { accepted: [mail.to] };
    },
  };
};

const emailService = require('../../src/services/email.service');

test('SMTP transport uses validated settings and sends the verification code', async () => {
  try {
    await emailService.sendVerificationCode('candidate@example.com', '123456');

    assert.equal(transportOptions.host, 'smtp.example.com');
    assert.equal(transportOptions.port, 465);
    assert.equal(transportOptions.secure, true);
    assert.deepEqual(transportOptions.auth, {
      user: 'sender@example.com',
      pass: 'test-password',
    });
    assert.deepEqual(message.from, {
      name: 'Skills Assessment',
      address: 'sender@example.com',
    });
    assert.equal(message.to, 'candidate@example.com');
    assert.match(message.text, /Your verification code is: 123456/);
  } finally {
    nodemailer.createTransport = originalCreateTransport;
  }
});
