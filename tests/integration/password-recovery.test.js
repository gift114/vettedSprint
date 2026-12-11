const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

test(
  'Password recovery and session invalidation',
  { skip: process.env.RUN_DB_TESTS !== 'true' },
  async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DB_NAME, 'skills_assessment_accounts');

    const request = require('supertest');
    const db = require('../../src/config/database');
    const emailService = require('../../src/services/email.service');

    const originalSend = emailService.sendEmail;
    const originalVerification = emailService.sendVerificationCode;

    let verificationCode;
    let resetCode;

    emailService.sendVerificationCode = async (email, code) => {
      verificationCode = code;
    };

    emailService.sendEmail = async ({ text }) => {
      resetCode = text.match(/\b\d{6}\b/)[0];
    };

    const app = require('../../src/app');
    const base = '/api/v1/accounts';
    const email = `recovery-${crypto.randomUUID()}@example.com`;

    const password = 'OriginalPassword2026!';
    const newPassword = 'RecoveredPassword2026!';
    const finalPassword = 'ChangedPassword2026!';

    const post = (endpoint, data) =>
      request(app).post(`${base}/${endpoint}`).send(data);

    const profile = (token) =>
      request(app)
        .get(`${base}/profile`)
        .set('Authorization', `Bearer ${token}`);

    try {
      const registration = await post('register', {
        full_name: 'Recovery Test Candidate',
        email,
        password,
      });

      assert.equal(registration.status, 201);

      const verified = await post('verify-email', {
        email,
        code: verificationCode,
        password,
      });

      assert.equal(verified.status, 200);

      const login = await post('login', { email, password });
      assert.equal(login.status, 200);

      const oldToken = login.body.data.access_token;

      const forgot = await post('forgot-password', { email });
      assert.equal(forgot.status, 200);
      assert.match(resetCode, /^\d{6}$/);

      console.log('PASS: Password reset code generated');

      const unknown = await post('forgot-password', {
        email: `unknown-${crypto.randomUUID()}@example.com`,
      });

      assert.equal(unknown.status, 200);
      assert.deepEqual(unknown.body, forgot.body);

      console.log('PASS: Generic recovery response');

      const wrong = await post('reset-password', {
        email,
        code: resetCode === '000000' ? '111111' : '000000',
        new_password: newPassword,
      });

      assert.equal(wrong.status, 400);

      console.log('PASS: Incorrect reset code rejected');

      const reset = await post('reset-password', {
        email,
        code: resetCode,
        new_password: newPassword,
      });

      assert.equal(reset.status, 200);

      console.log('PASS: Password reset successful');

      const reused = await post('reset-password', {
        email,
        code: resetCode,
        new_password: finalPassword,
      });

      assert.equal(reused.status, 400);

      console.log('PASS: Reset code reuse rejected');

      const revoked = await profile(oldToken);
      assert.equal(revoked.status, 401);
      assert.equal(revoked.body.code, 'SESSION_REVOKED');

      console.log('PASS: Previous access token revoked');

      const oldLogin = await post('login', { email, password });
      assert.equal(oldLogin.status, 401);

      console.log('PASS: Old password rejected');

      const newLogin = await post('login', {
        email,
        password: newPassword,
      });

      assert.equal(newLogin.status, 200);

      console.log('PASS: New password accepted');

      const newToken = newLogin.body.data.access_token;

      const incorrectChange = await post('change-password', {
        current_password: password,
        new_password: finalPassword,
      }).set('Authorization', `Bearer ${newToken}`);

      assert.equal(incorrectChange.status, 401);

      console.log('PASS: Incorrect current password rejected');

      const changed = await post('change-password', {
        current_password: newPassword,
        new_password: finalPassword,
      }).set('Authorization', `Bearer ${newToken}`);

      assert.equal(changed.status, 200);

      console.log('PASS: Authenticated password change');

      assert.equal((await profile(newToken)).status, 401);

      console.log('PASS: Token revoked after password change');

      const finalLogin = await post('login', {
        email,
        password: finalPassword,
      });

      assert.equal(finalLogin.status, 200);

      assert.equal(
        (await profile(finalLogin.body.data.access_token)).status,
        200
      );

      console.log('PASS: Login and profile access restored');
    } finally {
      emailService.sendEmail = originalSend;
      emailService.sendVerificationCode = originalVerification;

      try {
        await db.transaction(async (trx) => {
          const users = await trx('users').where({ email }).select('id');

          const ids = users.map((user) => user.id);

          if (ids.length > 0) {
            await trx('sessions').whereIn('user_id', ids).del();

            await trx('users').whereIn('id', ids).update({
              is_active: false,
              updated_at: trx.fn.now(),
            });
          }
        });
      } finally {
        await db.destroy();
      }
    }
  }
);
