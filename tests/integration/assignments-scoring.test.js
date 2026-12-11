const test = require('node:test');
const assert = require('node:assert/strict');

test(
  'Assignment, independent scoring and moderation lifecycle',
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
      requiresSecondReview,
    } = require('../../src/modules/scoring/review-policy');

    const users = {};
    const tokens = {};
    const suffix = crypto.randomUUID();
    const password = 'TemporaryTestPassword123!';
    const hash = await bcrypt.hash(password, 12);

    const auth = (name) => `Bearer ${tokens[name]}`;

    const api = '/api/v1/assignments';

    try {
      for (const [name, role] of [
        ['admin', 'admin'],
        ['candidate', 'candidate'],
        ['primary', 'assessor'],
        ['secondary', 'assessor'],
        ['outsider', 'assessor'],
      ]) {
        const email = `${name}-${suffix}@example.com`;

        const [user] = await db('users')
          .insert({
            full_name: `Test ${name}`,
            email,
            password_hash: hash,
            role,
            is_active: true,
            email_verified_at: db.fn.now(),
          })
          .returning('*');

        users[name] = user;

        const login = await request(app)
          .post('/api/v1/accounts/login')
          .send({ email, password })
          .expect(200);

        tokens[name] = login.body.data.access_token;
      }

      const taskResponse = await request(app)
        .post('/api/v1/tasks')
        .set('Authorization', auth('admin'))
        .send({
          title: `Scoring assessment ${suffix}`,
          description: 'Docker deployment assessment',
          instructions: 'Deploy and document an application.',
        })
        .expect(201);

      const task = taskResponse.body.data;
      const version = task.version;

      const versionPath = `/api/v1/tasks/${task.id}/versions/${version.id}`;

      await request(app)
        .put(`${versionPath}/rubric`)
        .set('Authorization', auth('admin'))
        .send({
          title: 'Deployment scoring rubric',
          criteria: [
            {
              name: 'Deployment',
              description: 'Application deployment quality',
              weight: 60,
              max_score: 10,
            },
            {
              name: 'Documentation',
              description: 'Technical documentation quality',
              weight: 40,
              max_score: 20,
            },
          ],
        })
        .expect(200);

      await request(app)
        .post(`${versionPath}/publish`)
        .set('Authorization', auth('admin'))
        .expect(200);

      const rubric = await db('rubrics')
        .where({ task_version_id: version.id })
        .first();

      const criteria = await db('rubric_criteria')
        .where({ rubric_id: rubric.id })
        .orderBy('position');

      const submissionResponse = await request(app)
        .post('/api/v1/submissions')
        .set('Authorization', auth('candidate'))
        .send({
          task_version_id: version.id,
          response_text: 'Deployment successfully completed.',
        })
        .expect(201);

      const submission = submissionResponse.body.data;

      const queuePath = '/api/v1/submissions/queue';

      const queue = (filters = {}) =>
        request(app)
          .get(queuePath)
          .set('Authorization', auth('admin'))
          .query({ task_version_id: version.id, ...filters });

      await request(app).get(queuePath).expect(401);

      for (const role of ['candidate', 'primary']) {
        await request(app)
          .get(queuePath)
          .set('Authorization', auth(role))
          .expect(403);
      }

      const draftQueue = await queue().expect(200);
      assert.equal(draftQueue.body.data.length, 0);

      await queue({ limit: 101 }).expect(400);

      console.log('PASS: Queue authorization and draft exclusion');

      const assignmentData = {
        submission_id: submission.id,
        assessor_id: users.primary.id,
        review_type: 'primary',
      };

      await request(app)
        .post(api)
        .set('Authorization', auth('admin'))
        .send(assignmentData)
        .expect(409);

      await request(app)
        .post(`/api/v1/submissions/${submission.id}/finalize`)
        .set('Authorization', auth('candidate'))
        .expect(200);

      console.log('PASS: Draft submissions cannot be assigned');

      const pendingQueue = await queue({
        assignment_status: 'unassigned',
      }).expect(200);

      assert.equal(pendingQueue.body.data.length, 1);
      assert.equal(pendingQueue.body.data[0].id, submission.id);
      assert.equal(pendingQueue.body.data[0].primary_assignment_id, null);

      const nextPage = await queue({
        limit: 1,
        offset: 1,
      }).expect(200);

      assert.equal(nextPage.body.data.length, 0);

      console.log('PASS: Submitted queue filtering and pagination');

      await request(app).get(api).expect(401);

      await request(app)
        .post(api)
        .set('Authorization', auth('candidate'))
        .send(assignmentData)
        .expect(403);

      await request(app)
        .post(api)
        .set('Authorization', auth('admin'))
        .send({
          ...assignmentData,
          assessor_id: users.candidate.id,
        })
        .expect(404);

      await request(app)
        .post(api)
        .set('Authorization', auth('admin'))
        .send({
          ...assignmentData,
          review_type: 'secondary',
        })
        .expect(409);

      const primaryResponse = await request(app)
        .post(api)
        .set('Authorization', auth('admin'))
        .send(assignmentData)
        .expect(201);

      const primary = primaryResponse.body.data;

      await request(app)
        .post(api)
        .set('Authorization', auth('admin'))
        .send(assignmentData)
        .expect(409);

      await request(app)
        .post(api)
        .set('Authorization', auth('admin'))
        .send({
          ...assignmentData,
          review_type: 'secondary',
        })
        .expect(409);

      const secondaryResponse = await request(app)
        .post(api)
        .set('Authorization', auth('admin'))
        .send({
          ...assignmentData,
          assessor_id: users.secondary.id,
          review_type: 'secondary',
        })
        .expect(201);

      const secondary = secondaryResponse.body.data;

      const assignedQueue = await queue({
        assignment_status: 'assigned',
      }).expect(200);

      assert.equal(assignedQueue.body.data.length, 1);
      assert.equal(
        assignedQueue.body.data[0].primary_assignment_id,
        primary.id
      );
      assert.equal(
        assignedQueue.body.data[0].secondary_assignment_id,
        secondary.id
      );

      const unassignedQueue = await queue({
        assignment_status: 'unassigned',
      }).expect(200);

      assert.equal(unassignedQueue.body.data.length, 0);

      console.log('PASS: Queue reflects primary and secondary assignments');

      console.log('PASS: Assignment permissions and duplicate protection');
      console.log('PASS: Independent assessors enforced');

      const primaryPath = `${api}/${primary.id}`;
      const secondaryPath = `${api}/${secondary.id}`;
      const resultPath = `/api/v1/results/${submission.id}`;

      const outsiderQueue = await request(app)
        .get(api)
        .set('Authorization', auth('outsider'))
        .expect(200);

      assert.equal(outsiderQueue.body.data.length, 0);

      await request(app)
        .get(primaryPath)
        .set('Authorization', auth('outsider'))
        .expect(404);

      await request(app)
        .get(primaryPath)
        .set('Authorization', auth('secondary'))
        .expect(404);

      await request(app)
        .get(resultPath)
        .set('Authorization', auth('primary'))
        .expect(403);

      const detail = await request(app)
        .get(primaryPath)
        .set('Authorization', auth('primary'))
        .expect(200);

      assert.equal(detail.body.data.rubric.criteria.length, 2);
      assert.equal(detail.body.data.submission.candidate_id, undefined);

      console.log('PASS: Assessor queue and assignment isolation');

      await request(app)
        .post(`${primaryPath}/start`)
        .set('Authorization', auth('primary'))
        .expect(200);

      await request(app)
        .post(`${primaryPath}/start`)
        .set('Authorization', auth('primary'))
        .expect(409);

      await request(app)
        .post(`${primaryPath}/finalize`)
        .set('Authorization', auth('primary'))
        .expect(400);

      const save = (path, name, scores, extra = {}) =>
        request(app)
          .put(`${path}/scores`)
          .set('Authorization', auth(name))
          .send({ scores, ...extra });

      await save(primaryPath, 'primary', [
        { criterion_id: criteria[0].id, score: 11 },
      ]).expect(400);

      await save(primaryPath, 'primary', [
        { criterion_id: crypto.randomUUID(), score: 5 },
      ]).expect(400);

      await save(primaryPath, 'primary', [
        { criterion_id: criteria[0].id, score: 5 },
        { criterion_id: criteria[0].id, score: 6 },
      ]).expect(400);

      await save(
        primaryPath,
        'primary',
        [{ criterion_id: criteria[0].id, score: 8 }],
        { overall_score: 100 }
      ).expect(400);

      await save(primaryPath, 'primary', [
        { criterion_id: criteria[0].id, score: 8 },
      ]).expect(200);

      await request(app)
        .post(`${primaryPath}/finalize`)
        .set('Authorization', auth('primary'))
        .expect(400);

      await save(
        primaryPath,
        'primary',
        [{ criterion_id: criteria[1].id, score: 15 }],
        { feedback: 'Good deployment and documentation.' }
      ).expect(200);

      console.log('PASS: Criterion validation and score injection blocked');
      console.log('PASS: Incomplete assessment rejected');

      const finalResponses = await Promise.all(
        [1, 2].map(() =>
          request(app)
            .post(`${primaryPath}/finalize`)
            .set('Authorization', auth('primary'))
        )
      );

      assert.deepEqual(
        finalResponses.map((response) => response.status).sort(),
        [200, 409]
      );

      const finalized = finalResponses.find(
        (response) => response.status === 200
      ).body.data;

      assert.equal(Number(finalized.overall_score), 78);

      console.log('PASS: Weighted primary score equals 78%');
      console.log('PASS: Concurrent finalization protection');

      await save(primaryPath, 'primary', [
        { criterion_id: criteria[0].id, score: 10 },
      ]).expect(409);

      await assert.rejects(
        db('assessments')
          .where({ id: finalized.id })
          .update({ overall_score: 100 }),
        { code: '23514' }
      );

      await assert.rejects(
        db('assessment_scores')
          .where({ assessment_id: finalized.id })
          .update({ score: 0 }),
        { code: '23514' }
      );

      console.log('PASS: Finalized scores immutable at API and database');

      const pending = await request(app)
        .get(resultPath)
        .set('Authorization', auth('admin'))
        .expect(200);

      assert.equal(pending.body.data.status, 'pending_secondary_review');

      const blind = await request(app)
        .get(secondaryPath)
        .set('Authorization', auth('secondary'))
        .expect(200);

      assert.equal(blind.body.data.assessment, null);

      assert.ok(
        !JSON.stringify(blind.body.data).includes(
          'Good deployment and documentation.'
        )
      );

      console.log('PASS: Secondary review cannot see primary feedback');

      await request(app)
        .post(`${secondaryPath}/start`)
        .set('Authorization', auth('secondary'))
        .expect(200);

      await save(secondaryPath, 'secondary', [
        { criterion_id: criteria[0].id, score: 5 },
        { criterion_id: criteria[1].id, score: 10 },
      ]).expect(200);

      const secondFinal = await request(app)
        .post(`${secondaryPath}/finalize`)
        .set('Authorization', auth('secondary'))
        .expect(200);

      assert.equal(Number(secondFinal.body.data.overall_score), 50);

      const disputed = await request(app)
        .get(resultPath)
        .set('Authorization', auth('admin'))
        .expect(200);

      assert.equal(disputed.body.data.score_difference, 28);
      assert.equal(disputed.body.data.status, 'moderation_required');

      console.log('PASS: Secondary score equals 50%');
      console.log('PASS: 28-point discrepancy requires moderation');

      const moderation = {
        final_score: 65,
        reason: 'Reviewed evidence and reconciled scoring differences.',
      };

      await request(app)
        .post(`${resultPath}/moderate`)
        .set('Authorization', auth('primary'))
        .send(moderation)
        .expect(403);

      const moderated = await request(app)
        .post(`${resultPath}/moderate`)
        .set('Authorization', auth('admin'))
        .send(moderation)
        .expect(200);

      assert.equal(moderated.body.data.status, 'completed');
      assert.equal(moderated.body.data.final_score, 65);
      assert.equal(moderated.body.data.calculation_method, 'moderated');

      await request(app)
        .post(`${resultPath}/moderate`)
        .set('Authorization', auth('admin'))
        .send(moderation)
        .expect(409);

      await assert.rejects(
        db('assessment_moderations')
          .where({ submission_id: submission.id })
          .update({ final_score: 100 }),
        { code: '23514' }
      );

      console.log('PASS: Administrator-only moderation');
      console.log('PASS: Moderated result immutable');

      let sampled = 0;

      for (let i = 0; i < 10000; i++) {
        const id = `sampling-test-${i}`;
        const selected = requiresSecondReview(id);

        assert.equal(requiresSecondReview(id), selected);

        if (selected) sampled++;
      }

      assert.ok(sampled >= 1800 && sampled <= 2200);

      console.log(`PASS: Deterministic sampling rate ${sampled / 100}%`);
    } finally {
      const ids = Object.values(users).map((user) => user.id);

      try {
        if (ids.length) {
          await db('sessions').whereIn('user_id', ids).del();

          await db('users').whereIn('id', ids).update({ is_active: false });
        }
      } finally {
        await db.destroy();
      }
    }
  }
);
