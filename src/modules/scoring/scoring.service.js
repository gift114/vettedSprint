const { recordAuditEvent } = require('../audit/audit.service');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const { getOwnedAssignment } = require('../assignments/assignments.service');

async function lockDraft(trx, assessorId, assignmentId) {
  const assignment = await getOwnedAssignment(
    trx,
    assessorId,
    assignmentId,
    true
  );

  if (assignment.status !== 'in_progress') {
    throw new AppError(
      'Assignment must be in progress',
      409,
      'INVALID_ASSIGNMENT_STATE'
    );
  }

  const assessment = await trx('assessments')
    .where({ assignment_id: assignment.id })
    .forUpdate()
    .first();

  if (!assessment || assessment.status !== 'draft') {
    throw new AppError(
      'Draft assessment required',
      409,
      'ASSESSMENT_IMMUTABLE'
    );
  }

  return { assignment, assessment };
}

async function getCriteria(trx, assignmentId) {
  return trx('assignments as a')
    .join('submissions as s', 's.id', 'a.submission_id')
    .join('rubrics as r', 'r.task_version_id', 's.task_version_id')
    .join('rubric_criteria as c', 'c.rubric_id', 'r.id')
    .where('a.id', assignmentId)
    .select('c.id', 'c.max_score', 'c.weight');
}

async function saveScores(assessorId, assignmentId, data) {
  return db.transaction(async (trx) => {
    const { assessment } = await lockDraft(trx, assessorId, assignmentId);

    const criteria = await getCriteria(trx, assignmentId);
    const allowed = new Map(
      criteria.map((criterion) => [criterion.id, criterion])
    );

    const seen = new Set();

    for (const entry of data.scores) {
      const criterion = allowed.get(entry.criterion_id);

      if (
        !criterion ||
        entry.score > Number(criterion.max_score) ||
        seen.has(entry.criterion_id)
      ) {
        throw new AppError(
          'Invalid or duplicate criterion score',
          400,
          'INVALID_CRITERION_SCORE'
        );
      }

      seen.add(entry.criterion_id);
    }

    for (const entry of data.scores) {
      await trx('assessment_scores')
        .insert({
          assessment_id: assessment.id,
          criterion_id: entry.criterion_id,
          score: entry.score,
          comment: entry.comment ?? null,
        })
        .onConflict(['assessment_id', 'criterion_id'])
        .merge({
          score: entry.score,
          comment: entry.comment ?? null,
          updated_at: trx.fn.now(),
        });
    }

    const changes = { updated_at: trx.fn.now() };

    if (data.feedback !== undefined) {
      changes.feedback = data.feedback;
    }

    const [updated] = await trx('assessments')
      .where({ id: assessment.id })
      .update(changes)
      .returning('*');

    const scores = await trx('assessment_scores').where({
      assessment_id: assessment.id,
    });

    return { ...updated, scores };
  });
}

async function finalizeAssessment(assessorId, assignmentId) {
  return db.transaction(async (trx) => {
    const existing = await getOwnedAssignment(trx, assessorId, assignmentId);

    await trx('submissions')
      .where({ id: existing.submission_id })
      .forUpdate()
      .first();

    const { assessment, assignment } = await lockDraft(
      trx,
      assessorId,
      assignmentId
    );

    const criteria = await getCriteria(trx, assignmentId);

    const result = await trx('assessment_scores as sc')
      .join('rubric_criteria as c', 'c.id', 'sc.criterion_id')
      .where('sc.assessment_id', assessment.id)
      .select(
        trx.raw('COUNT(sc.id) AS total'),
        trx.raw('ROUND(SUM(sc.score / c.max_score * c.weight), 2) AS score')
      )
      .first();

    if (criteria.length === 0 || Number(result.total) !== criteria.length) {
      throw new AppError(
        'Every rubric criterion must be scored',
        400,
        'INCOMPLETE_ASSESSMENT'
      );
    }

    const [finalized] = await trx('assessments')
      .where({ id: assessment.id })
      .update({
        status: 'finalized',
        overall_score: result.score,
        finalized_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      })
      .returning('*');

    await trx('assignments').where({ id: assignment.id }).update({
      status: 'completed',
      completed_at: trx.fn.now(),
      updated_at: trx.fn.now(),
    });

    await recordAuditEvent(
      {
        actor_id: assessorId,
        actor_role: 'assessor',
        action: 'assessment.finalize',
        resource_type: 'assignment',
        resource_id: assignmentId,
        outcome: 'success',
        metadata: {
          previous_status: 'draft',
          new_status: 'finalized',
          review_type: assignment.review_type,
        },
      },
      trx
    );

    return finalized;
  });
}

module.exports = {
  saveScores,
  finalizeAssessment,
};
