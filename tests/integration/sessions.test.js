const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

test(
  'Session lifecycle and refresh token security',
  { skip: process.env.RUN_DB_TESTS !== 'true' },
  async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DB_NAME, 'skills_assessment_accounts');

    const request = require('supertest');
    const db = require('../../src/config/database');
    const emailService = require('../../src/services/email.service');

    const originalSend = emailService.sendVerificationCode;
    let verificationCode;

    emailService.sendVerificationCode = async (email, code) => {
      verificationCode = code;
    };

    const app = require('../../src/app');
    const email = `session-${crypto.randomUUID()}@example.com`;
    const password = 'SessionPassword2026!';

    const post = (path, body = {}) =>
      request(app).post(`/api/v1/accounts/${path}`).send(body);

    const profile = (token) =>
      request(app)
        .get('/api/v1/accounts/profile')
        .set('Authorization', `Bearer ${token}`);

    try {
      await post('register', {
        full_name: 'Session Test User',
        email,
        password,
      }).expect(201);

      await post('verify-email', {
        email,
        code: verificationCode,
        password,
      }).expect(200);

      const first = await post('login', {
        email,
        password,
      }).expect(200);

      const deviceA = first.body.data;

      assert.ok(deviceA.access_token);
      assert.ok(deviceA.refresh_token);

      console.log('PASS: Login issues both tokens');

      const second = await post('login', {
        email,
        password,
      }).expect(200);

      const deviceB = second.body.data;

      assert.notEqual(deviceA.refresh_token, deviceB.refresh_token);

      await profile(deviceA.access_token).expect(200);
      await profile(deviceB.access_token).expect(200);

      console.log('PASS: Multiple device sessions supported');

      const user = await db('users').where({ email }).first();

      const sessions = await db('sessions').where({ user_id: user.id });

      assert.equal(sessions.length, 2);

      const hash = crypto
        .createHash('sha256')
        .update(deviceA.refresh_token)
        .digest('hex');

      assert.ok(
        sessions.some((session) => session.refresh_token_hash === hash)
      );

      console.log('PASS: Refresh tokens stored as hashes');

      const refreshed = await post('refresh', {
        refresh_token: deviceA.refresh_token,
      }).expect(200);

      const rotated = refreshed.body.data;

      assert.notEqual(rotated.refresh_token, deviceA.refresh_token);

      await profile(rotated.access_token).expect(200);

      console.log('PASS: Refresh token rotation');

      await post('refresh', {
        refresh_token: deviceA.refresh_token,
      }).expect(401);

      await profile(rotated.access_token).expect(401);
      await profile(deviceA.access_token).expect(401);

      await post('refresh', {
        refresh_token: rotated.refresh_token,
      }).expect(401);

      console.log('PASS: Refresh token replay revokes compromised session');

      await profile(deviceB.access_token).expect(200);

      const extra = await post('login', {
        email,
        password,
      }).expect(200);

      const logoutDevice = extra.body.data;

      await post('logout')
        .set('Authorization', `Bearer ${logoutDevice.access_token}`)
        .expect(200);

      await profile(logoutDevice.access_token).expect(401);

      await post('refresh', {
        refresh_token: logoutDevice.refresh_token,
      }).expect(401);

      console.log('PASS: Logout revokes current session');

      await profile(deviceB.access_token).expect(200);

      console.log('PASS: Other device remains authenticated');

      const third = await post('login', {
        email,
        password,
      }).expect(200);

      const deviceC = third.body.data;

      await post('logout-all')
        .set('Authorization', `Bearer ${deviceB.access_token}`)
        .expect(200);

      await profile(deviceB.access_token).expect(401);
      await profile(deviceC.access_token).expect(401);

      await post('refresh', {
        refresh_token: deviceB.refresh_token,
      }).expect(401);

      await post('refresh', {
        refresh_token: deviceC.refresh_token,
      }).expect(401);

      console.log('PASS: Logout-all revokes every session');

      const fourth = await post('login', {
        email,
        password,
      }).expect(200);

      const deviceD = fourth.body.data;

      await db('sessions')
        .where({ user_id: user.id })
        .whereNull('revoked_at')
        .update({
          expires_at: new Date(Date.now() - 1000),
        });

      await profile(deviceD.access_token).expect(401);

      await post('refresh', {
        refresh_token: deviceD.refresh_token,
      }).expect(401);

      console.log('PASS: Expired sessions rejected');

      await post('refresh', {
        refresh_token: 'invalid-token',
      }).expect(400);

      console.log('PASS: Malformed refresh token rejected');
    } finally {
      emailService.sendVerificationCode = originalSend;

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

      await db.destroy();
    }
  }
);
