const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

test(
  'Administrator account management and access control',
  { skip: process.env.RUN_DB_TESTS !== 'true' },
  async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DB_NAME, 'skills_assessment_accounts');

    const db = require('../../src/config/database');
    const bcrypt = require('bcrypt');
    const request = require('supertest');
    const app = require('../../src/app');

    const prefix = `admin-test-${crypto.randomUUID()}`;
    const password = 'AdminTestPassword2026!';
    const emails = [
      `${prefix}-admin@example.com`,
      `${prefix}-candidate@example.com`,
      `${prefix}-assessor@example.com`,
    ];

    const base = '/api/v1/accounts';

    const login = async (email) => {
      const response = await request(app)
        .post(`${base}/login`)
        .send({ email, password })
        .expect(200);

      return response.body.data;
    };

    try {
      const passwordHash = await bcrypt.hash(password, 12);

      const [admin, candidate, assessor] = await db('users')
        .insert(
          ['admin', 'candidate', 'assessor'].map((role, index) => ({
            full_name: `Test ${role}`,
            email: emails[index],
            password_hash: passwordHash,
            role,
            is_active: true,
            email_verified_at: new Date(),
          }))
        )
        .returning(['id', 'email', 'role']);

      const adminSession = await login(admin.email);
      const candidateSession = await login(candidate.email);
      const assessorSession = await login(assessor.email);

      const adminAuth = `Bearer ${adminSession.access_token}`;

      await request(app).get(`${base}/users`).expect(401);

      for (const session of [candidateSession, assessorSession]) {
        await request(app)
          .get(`${base}/users`)
          .set('Authorization', `Bearer ${session.access_token}`)
          .expect(403);

        await request(app)
          .patch(`${base}/users/${candidate.id}/status`)
          .set('Authorization', `Bearer ${session.access_token}`)
          .send({ is_active: false })
          .expect(403);
      }

      console.log('PASS: Administrator-only access enforced');

      const list = await request(app)
        .get(`${base}/users?role=candidate&page=1&limit=100`)
        .set('Authorization', adminAuth)
        .expect(200);

      assert.ok(list.body.data.every((user) => user.role === 'candidate'));
      assert.ok(list.body.data.every((user) => !('password_hash' in user)));
      assert.equal(list.body.meta.page, 1);

      console.log('PASS: Account filtering and pagination');

      const detail = await request(app)
        .get(`${base}/users/${candidate.id}`)
        .set('Authorization', adminAuth)
        .expect(200);

      assert.equal(detail.body.data.id, candidate.id);
      assert.equal('password_hash' in detail.body.data, false);
      assert.equal('token_version' in detail.body.data, false);

      console.log('PASS: Sensitive account fields excluded');

      await request(app)
        .patch(`${base}/users/${admin.id}/status`)
        .set('Authorization', adminAuth)
        .send({ is_active: false })
        .expect(403);

      console.log('PASS: Administrator self-suspension blocked');

      await request(app)
        .patch(`${base}/users/${candidate.id}/status`)
        .set('Authorization', adminAuth)
        .send({ is_active: false, role: 'admin' })
        .expect(400);

      console.log('PASS: Role injection rejected');

      const suspended = await request(app)
        .patch(`${base}/users/${candidate.id}/status`)
        .set('Authorization', adminAuth)
        .send({ is_active: false })
        .expect(200);

      assert.equal(suspended.body.data.is_active, false);

      await request(app)
        .get(`${base}/profile`)
        .set('Authorization', `Bearer ${candidateSession.access_token}`)
        .expect(401);

      await request(app)
        .post(`${base}/refresh`)
        .send({ refresh_token: candidateSession.refresh_token })
        .expect(401);

      await request(app)
        .post(`${base}/login`)
        .send({ email: candidate.email, password })
        .expect(401);

      console.log('PASS: Suspension blocks login and revokes sessions');

      await request(app)
        .patch(`${base}/users/${candidate.id}/status`)
        .set('Authorization', adminAuth)
        .send({ is_active: true })
        .expect(200);

      const restored = await login(candidate.email);

      await request(app)
        .get(`${base}/profile`)
        .set('Authorization', `Bearer ${restored.access_token}`)
        .expect(200);

      await request(app)
        .get(`${base}/profile`)
        .set('Authorization', `Bearer ${candidateSession.access_token}`)
        .expect(401);

      console.log('PASS: Reactivation requires a fresh session');

      await request(app)
        .get(`${base}/users/${crypto.randomUUID()}`)
        .set('Authorization', adminAuth)
        .expect(404);

      console.log('PASS: Unknown account returns HTTP 404');
    } finally {
      await db.transaction(async (trx) => {
        const users = await trx('users').whereIn('email', emails).select('id');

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
