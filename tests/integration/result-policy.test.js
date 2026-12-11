const test = require('node:test');
const assert = require('node:assert/strict');

test(
  'Single review, mandatory second review and score averaging',
  { skip: process.env.RUN_DB_TESTS !== 'true' },
  async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DB_NAME, 'skills_assessment_accounts');

    const crypto = require('node:crypto');
    const db = require('../../src/config/database');
    const results = require('../../src/modules/scoring/results.service');

    const {
      requiresSecondReview,
    } = require('../../src/modules/scoring/review-policy');

    const {
      createAssignment,
      startAssignment,
    } = require('../../src/modules/assignments/assignments.service');

    const {
      saveScores,
      finalizeAssessment,
    } = require('../../src/modules/scoring/scoring.service');

    const users = [];
    const suffix = crypto.randomUUID();

    async function createUser(role, name) {
      const [user] = await db('users')
        .insert({
          full_name: `Policy Test ${name}`,
          email: `${name}-${suffix}@example.com`,
          password_hash: 'unused-test-only-hash',
          role,
          is_active: true,
          email_verified_at: db.fn.now(),
        })
        .returning('*');

      users.push(user.id);
      return user;
    }

    function selectId(required) {
      let id;

      do {
        id = crypto.randomUUID();
      } while (requiresSecondReview(id) !== required);

      return id;
    }

    try {
      const admin = await createUser('admin', 'admin');
      const primary = await createUser('assessor', 'primary');
      const secondary = await createUser('assessor', 'secondary');

      const [task] = await db('tasks')
        .insert({ created_by: admin.id })
        .returning('*');

      const [version] = await db('task_versions')
        .insert({
          task_id: task.id,
          version_number: 1,
          title: 'Result policy test',
          description: 'Assessment result policy',
          instructions: 'Complete the assessment.',
          status: 'draft',
          created_by: admin.id,
        })
        .returning('*');

      const [rubric] = await db('rubrics')
        .insert({
          task_version_id: version.id,
          title: 'Result policy rubric',
        })
        .returning('*');

      const [criterion] = await db('rubric_criteria')
        .insert({
          rubric_id: rubric.id,
          name: 'Technical quality',
          description: 'Quality of completed work',
          weight: 100,
          max_score: 100,
          position: 1,
        })
        .returning('*');

      await db('task_versions').where({ id: version.id }).update({
        status: 'published',
        published_at: db.fn.now(),
        published_by: admin.id,
      });

      async function createSubmission(required, name) {
        const candidate = await createUser('candidate', name);
        const id = selectId(required);

        await db('submissions').insert({
          id,
          candidate_id: candidate.id,
          task_version_id: version.id,
          response_text: 'Completed assessment.',
          status: 'draft',
        });

        await db('submissions').where({ id }).update({
          status: 'submitted',
          submitted_at: db.fn.now(),
        });

        return id;
      }

      async function completeReview(submissionId, assessor, reviewType, score) {
        const assignment = await createAssignment(admin.id, {
          submission_id: submissionId,
          assessor_id: assessor.id,
          review_type: reviewType,
        });

        await startAssignment(assessor.id, assignment.id);

        await saveScores(assessor.id, assignment.id, {
          scores: [{ criterion_id: criterion.id, score }],
        });

        await finalizeAssessment(assessor.id, assignment.id);
      }

      const single = await createSubmission(false, 'single');

      await completeReview(single, primary, 'primary', 82);

      const singleResult = await results.getResult(single);

      assert.equal(singleResult.status, 'completed');
      assert.equal(singleResult.final_score, 82);
      assert.equal(singleResult.calculation_method, 'primary');

      console.log('PASS: Single-review result equals 82%');

      await assert.rejects(
        createAssignment(admin.id, {
          submission_id: single,
          assessor_id: secondary.id,
          review_type: 'secondary',
        }),
        { code: 'RESULT_ALREADY_COMPLETED' }
      );

      console.log('PASS: Late optional review rejected');

      const sampled = await createSubmission(true, 'sampled');

      await completeReview(sampled, primary, 'primary', 80);

      const pending = await results.getResult(sampled);

      assert.equal(pending.second_review_required, true);
      assert.equal(pending.status, 'pending_secondary_review');
      assert.equal(pending.final_score, null);

      console.log('PASS: Sampled submission requires second review');

      await completeReview(sampled, secondary, 'secondary', 90);

      const averaged = await results.getResult(sampled);

      assert.equal(averaged.status, 'completed');
      assert.equal(averaged.score_difference, 10);
      assert.equal(averaged.final_score, 85);
      assert.equal(averaged.calculation_method, 'average');

      console.log('PASS: Scores within tolerance averaged to 85%');

      await assert.rejects(
        results.moderate(admin.id, sampled, {
          final_score: 100,
          reason: 'Unnecessary moderation attempt.',
        }),
        { code: 'MODERATION_NOT_REQUIRED' }
      );

      console.log('PASS: Unnecessary moderation rejected');
    } finally {
      try {
        if (users.length) {
          await db('users').whereIn('id', users).update({ is_active: false });
        }
      } finally {
        await db.destroy();
      }
    }
  }
);
