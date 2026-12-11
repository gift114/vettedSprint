const { test } = require('node:test');
const assert = require('node:assert/strict');

test(
  'Audit integrity and administrative metrics',
  { skip: process.env.RUN_DB_TESTS !== 'true' },
  async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DB_NAME, 'skills_assessment_accounts');

    const crypto = require('node:crypto');
    const bcrypt = require('bcrypt');
    const request = require('supertest');
    const db = require('../../src/config/database');
    const app = require('../../src/app');
    const {
      recordAuditEvent,
    } = require('../../src/modules/audit/audit.service');

    const suffix = crypto.randomUUID();
    const password = 'AuditTestPassword123!';
    const passwordHash = await bcrypt.hash(password, 12);
    const ids = [];
    const tokens = {};

    try {
      for (const role of ['admin', 'candidate', 'assessor']) {
        const email = `${role}-${suffix}@example.com`;

        const [user] = await db('users')
          .insert({
            full_name: `Audit Test ${role}`,
            email,
            password_hash: passwordHash,
            role,
            is_active: true,
            email_verified_at: db.fn.now(),
          })
          .returning('id');

        ids.push(user.id);

        const login = await request(app)
          .post('/api/v1/accounts/login')
          .send({ email, password })
          .expect(200);

        tokens[role] = `Bearer ${login.body.data.access_token}`;
      }

      for (const endpoint of ['/api/v1/audit', '/api/v1/metrics/summary']) {
        await request(app).get(endpoint).expect(401);

        for (const role of ['candidate', 'assessor']) {
          await request(app)
            .get(endpoint)
            .set('Authorization', tokens[role])
            .expect(403);
        }
      }

      console.log('PASS: Administrator-only access');

      const event = await recordAuditEvent({
        actor_id: ids[0],
        actor_role: 'admin',
        action: 'test.audit_integrity',
        resource_type: 'user',
        resource_id: ids[1],
        outcome: 'success',
      });

      await assert.rejects(db('audit_logs').where({ id: event.id }).del(), {
        code: '23514',
      });

      await assert.rejects(
        db('audit_logs').where({ id: event.id }).update({ outcome: 'failure' }),
        { code: '23514' }
      );

      await assert.rejects(
        recordAuditEvent({
          actor_role: 'admin',
          action: 'test.invalid_metadata',
          resource_type: 'user',
          metadata: { password: 'forbidden' },
        }),
        /Invalid audit event/
      );

      console.log('PASS: Audit immutability and metadata security');

      const audit = await request(app)
        .get('/api/v1/audit')
        .query({
          actor_id: ids[0],
          action: 'test.audit_integrity',
        })
        .set('Authorization', tokens.admin)
        .expect(200);

      assert.equal(audit.body.data[0].id, event.id);
      assert.equal(audit.body.meta.total, 1);
      assert.equal(audit.headers['cache-control'], 'no-store');

      await request(app)
        .get('/api/v1/audit?limit=101')
        .set('Authorization', tokens.admin)
        .expect(400);

      console.log('PASS: Audit filtering and pagination');

      await request(app)
        .post('/api/v1/accounts/logout')
        .set('Authorization', tokens.candidate)
        .expect(200);

      let logged;

      for (let i = 0; i < 40; i += 1) {
        logged = await db('audit_logs')
          .where({
            actor_id: ids[1],
            action: 'account.logout',
            outcome: 'success',
          })
          .first();

        if (logged) break;

        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      assert.ok(logged);

      console.log('PASS: Automatic audit persistence');

      const metrics = await request(app)
        .get('/api/v1/metrics/summary')
        .set('Authorization', tokens.admin)
        .expect(200);

      const data = metrics.body.data;

      assert.ok(data.accounts.candidates >= 1);
      assert.ok(data.accounts.assessors >= 1);

      assert.equal(
        data.submissions.total,
        data.submissions.draft + data.submissions.submitted
      );

      assert.ok(data.reports.pdf_generated <= data.reports.issued);

      assert.equal(metrics.headers['cache-control'], 'no-store');

      console.log('PASS: Pilot metrics consistency');
    } finally {
      try {
        if (ids.length > 0) {
          await db.transaction(async (trx) => {
            await trx('sessions').whereIn('user_id', ids).del();

            await trx('users').whereIn('id', ids).update({
              is_active: false,
              updated_at: trx.fn.now(),
            });
          });
        }
      } finally {
        await db.destroy();
      }
    }
  }
);
