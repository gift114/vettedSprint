const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

test(
  'Critical account changes require successful audit persistence',
  { skip: process.env.RUN_DB_TESTS !== 'true' },
  async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DB_NAME, 'skills_assessment_accounts');

    const db = require('../../src/config/database');
    const bcrypt = require('bcrypt');
    const adminService = require('../../src/modules/accounts/admin.service');

    const suffix = randomUUID();
    const actorId = randomUUID();
    const targetId = randomUUID();

    try {
      const passwordHash = await bcrypt.hash('AuditTestPassword123!', 12);

      await db('users').insert([
        {
          id: actorId,
          full_name: 'Audit Test Admin',
          email: `admin-${suffix}@example.com`,
          password_hash: passwordHash,
          role: 'admin',
          email_verified_at: new Date(),
        },
        {
          id: targetId,
          full_name: 'Audit Test Candidate',
          email: `candidate-${suffix}@example.com`,
          password_hash: passwordHash,
          role: 'candidate',
          email_verified_at: new Date(),
        },
      ]);

      // Reject audit inserts for this specific test account.
      await db.raw(`
        CREATE FUNCTION audit_test_${targetId.replace(/-/g, '')}()
        RETURNS trigger AS $$
        BEGIN
          IF NEW.resource_id = '${targetId}'::uuid
             AND NEW.action = 'account.status_change' THEN
            RAISE EXCEPTION 'Simulated audit failure';
          END IF;
          RETURN NEW;
        END;
        $$ LANGUAGE plpgsql
      `);

      const name = `audit_test_${targetId.replace(/-/g, '')}`;

      try {
        await db.raw(`
          CREATE TRIGGER ${name}
          BEFORE INSERT ON audit_logs
          FOR EACH ROW EXECUTE FUNCTION ${name}()
        `);

        await assert.rejects(
          adminService.updateStatus(actorId, targetId, false),
          /Simulated audit failure/
        );

        const unchanged = await db('users').where({ id: targetId }).first();

        assert.equal(unchanged.is_active, true);

        console.log('PASS: Audit failure rolls back suspension');
      } finally {
        await db.raw(`DROP TRIGGER IF EXISTS ${name} ON audit_logs`);
        await db.raw(`DROP FUNCTION IF EXISTS ${name}()`);
      }

      await adminService.updateStatus(actorId, targetId, false);

      const records = await db('audit_logs').where({
        actor_id: actorId,
        resource_id: targetId,
        action: 'account.status_change',
        outcome: 'success',
      });

      assert.equal(records.length, 1);

      const suspended = await db('users').where({ id: targetId }).first();

      assert.equal(suspended.is_active, false);

      console.log('PASS: Account change and audit committed together');
    } finally {
      await db('users')
        .whereIn('id', [actorId, targetId])
        .update({ is_active: false });

      await db.destroy();
    }
  }
);
