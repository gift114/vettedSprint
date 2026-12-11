const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

test(
  'PostgreSQL account lifecycle and security',
  { skip: process.env.RUN_DB_TESTS !== 'true' },
  async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DB_NAME, 'skills_assessment_accounts');

    const request = require('supertest');
    const bcrypt = require('bcrypt');
    const jwt = require('jsonwebtoken');
    const emailService = require('../../src/services/email.service');
    const otp = require('../../src/services/otp.service');
    const deliveredCodes = [];

    const originalSend = emailService.sendVerificationCode;

    emailService.sendVerificationCode = async (email, code) => {
      deliveredCodes.push({ email, code });
    };

    const app = require('../../src/app');
    const db = require('../../src/config/database');
    const auth = require('../../src/config/auth');

    const email = `test-${crypto.randomUUID()}@example.com`;
    const password = 'SecureTestPassword2026!';
    const base = '/api/v1/accounts';

    try {
      const registration = await request(app).post(`${base}/register`).send({
        full_name: 'Integration Candidate',
        email,
        password,
      });

      assert.equal(registration.status, 201);
      assert.equal(registration.body.data.role, 'candidate');
      assert.equal(registration.body.data.password_hash, undefined);

      const userId = registration.body.data.id;

      const stored = await db('users').where({ id: userId }).first();

      assert.equal(await bcrypt.compare(password, stored.password_hash), true);

      const duplicate = await request(app).post(`${base}/register`).send({
        full_name: 'Duplicate Candidate',
        email,
        password,
      });

      assert.equal(duplicate.status, 409);

      const escalation = await request(app).post(`${base}/register`).send({
        full_name: 'Unauthorized Admin',
        email,
        password,
        role: 'admin',
      });

      assert.equal(escalation.status, 400);

      assert.equal(registration.body.data.verification_required, true);
      assert.equal(registration.body.data.verification_email_sent, true);
      assert.equal(stored.email_verified_at, null);
      assert.equal(deliveredCodes.length, 1);
      assert.equal(deliveredCodes[0].email, email);

      const code = deliveredCodes[0].code;

      const verificationRecord = await db('email_verifications')
        .where({ user_id: userId })
        .first();

      assert.notEqual(verificationRecord.code_hash, code);
      assert.equal(
        otp.verifyCode(userId, code, verificationRecord.code_hash),
        true
      );

      const blocked = await request(app)
        .post(`${base}/login`)
        .send({ email, password });

      assert.equal(blocked.status, 403);
      assert.equal(blocked.body.code, 'EMAIL_NOT_VERIFIED');

      console.log('PASS: Unverified login blocked');

      await request(app)
        .post(`${base}/verify-email`)
        .send({ email, code })
        .expect(400);

      await request(app)
        .post(`${base}/verify-email`)
        .send({
          email,
          code,
          password: 'IncorrectPassword123!',
        })
        .expect(400);

      const stillUnverified = await db('users').where({ id: userId }).first();

      assert.equal(stillUnverified.email_verified_at, null);

      await db('email_verifications')
        .where({ user_id: userId })
        .update({ attempts: 0 });

      console.log('PASS: OTP alone cannot activate account');

      const wrongCode = code === '000000' ? '111111' : '000000';

      const incorrect = await request(app)
        .post(`${base}/verify-email`)
        .send({ email, code: wrongCode, password });

      assert.equal(incorrect.status, 400);

      const attempted = await db('email_verifications')
        .where({ user_id: userId })
        .first();

      assert.equal(attempted.attempts, 1);

      console.log('PASS: Incorrect OTP rejected and attempt recorded');

      await db('email_verifications')
        .where({ user_id: userId })
        .update({ expires_at: new Date(Date.now() - 1000) });

      const expiredCode = await request(app)
        .post(`${base}/verify-email`)
        .send({ email, code, password });

      assert.equal(expiredCode.status, 400);

      console.log('PASS: Expired OTP rejected');

      const cooldown = await request(app)
        .post(`${base}/resend-otp`)
        .send({ email });

      assert.equal(cooldown.status, 200);
      assert.equal(deliveredCodes.length, 1);

      console.log('PASS: Resend cooldown enforced');

      await db('email_verifications')
        .where({ user_id: userId })
        .update({ last_sent_at: new Date(Date.now() - 61000) });

      const resend = await request(app)
        .post(`${base}/resend-otp`)
        .send({ email });

      assert.equal(resend.status, 200);
      assert.equal(deliveredCodes.length, 2);

      const newCode = deliveredCodes[1].code;

      const refreshed = await db('email_verifications')
        .where({ user_id: userId })
        .first();

      assert.equal(refreshed.attempts, 0);
      assert.equal(otp.verifyCode(userId, newCode, refreshed.code_hash), true);

      console.log('PASS: OTP reissued successfully');

      await db('email_verifications')
        .where({ user_id: userId })
        .update({ attempts: 5 });

      const exhausted = await request(app)
        .post(`${base}/verify-email`)
        .send({ email, code: newCode, password });

      assert.equal(exhausted.status, 400);

      console.log('PASS: Maximum OTP attempts enforced');

      await db('email_verifications')
        .where({ user_id: userId })
        .update({ last_sent_at: new Date(Date.now() - 61000) });

      const finalResend = await request(app)
        .post(`${base}/resend-otp`)
        .send({ email });

      assert.equal(finalResend.status, 200);
      assert.equal(deliveredCodes.length, 3);

      const finalCode = deliveredCodes[2].code;

      const concurrent = await Promise.all([
        request(app)
          .post(`${base}/verify-email`)
          .send({ email, code: finalCode, password }),
        request(app)
          .post(`${base}/verify-email`)
          .send({ email, code: finalCode, password }),
      ]);

      assert.deepEqual(
        concurrent.map((response) => response.status).sort(),
        [200, 400]
      );

      console.log('PASS: Concurrent OTP verification permits only one success');

      const verifiedUser = await db('users').where({ id: userId }).first();

      assert.ok(verifiedUser.email_verified_at);

      const reused = await request(app)
        .post(`${base}/verify-email`)
        .send({ email, code: finalCode, password });

      assert.equal(reused.status, 400);

      console.log('PASS: Consumed OTP cannot be reused');

      const limited = await request(app)
        .post(`${base}/resend-otp`)
        .send({ email });

      assert.equal(limited.status, 429);

      console.log('PASS: Resend rate limit enforced');

      const login = await request(app)
        .post(`${base}/login`)
        .send({ email, password });

      assert.equal(login.status, 200);

      const token = login.body.data.access_token;
      assert.equal(typeof token, 'string');

      const profile = await request(app)
        .get(`${base}/profile`)
        .set('Authorization', `Bearer ${token}`);

      assert.equal(profile.status, 200);
      assert.equal(profile.body.data.id, userId);
      assert.equal(profile.body.data.password_hash, undefined);

      const anonymous = await request(app).get(`${base}/profile`);

      assert.equal(anonymous.status, 401);

      const forged = await request(app)
        .get(`${base}/profile`)
        .set('Authorization', `Bearer ${token}invalid`);

      assert.equal(forged.status, 401);

      const expiredToken = jwt.sign({}, auth.secret, {
        subject: userId,
        algorithm: auth.algorithm,
        issuer: auth.issuer,
        audience: auth.audience,
        expiresIn: -1,
      });

      const expired = await request(app)
        .get(`${base}/profile`)
        .set('Authorization', `Bearer ${expiredToken}`);

      assert.equal(expired.status, 401);

      const wrongPassword = await request(app)
        .post(`${base}/login`)
        .send({ email, password: 'IncorrectPassword!' });

      assert.equal(wrongPassword.status, 401);

      await db('users').where({ id: userId }).update({ is_active: false });

      const inactive = await request(app)
        .get(`${base}/profile`)
        .set('Authorization', `Bearer ${token}`);

      assert.equal(inactive.status, 401);
    } finally {
      emailService.sendVerificationCode = originalSend;

      try {
        await db('users').where({ email }).del();
      } finally {
        await db.destroy();
      }
    }
  }
);
