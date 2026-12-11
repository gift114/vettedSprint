const { recordAuditEvent } = require('../audit/audit.service');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const {
  requiresSecondReview,
  MODERATION_THRESHOLD,
} = require('./review-policy');

async function calculateResult(connection, submissionId) {
  const submission = await connection('submissions')
    .where({ id: submissionId, status: 'submitted' })
    .first();

  if (!submission) {
    throw new AppError('Submission not found', 404, 'SUBMISSION_NOT_FOUND');
  }

  const reviews = await connection('assignments as a')
    .leftJoin('assessments as ass', 'ass.assignment_id', 'a.id')
    .where('a.submission_id', submissionId)
    .select(
      'a.review_type',
      'a.status',
      'ass.overall_score',
      'ass.finalized_at'
    );

  const primary = reviews.find((review) => review.review_type === 'primary');

  const secondary = reviews.find(
    (review) => review.review_type === 'secondary'
  );

  const secondRequired =
    requiresSecondReview(submissionId) || Boolean(secondary);

  const result = {
    submission_id: submissionId,
    second_review_required: secondRequired,
    primary_score: null,
    secondary_score: null,
    score_difference: null,
    final_score: null,
    status: 'pending_primary_review',
    calculation_method: null,
  };

  if (primary?.status !== 'completed') {
    return result;
  }

  result.primary_score = Number(primary.overall_score);

  if (!secondRequired) {
    return {
      ...result,
      status: 'completed',
      final_score: result.primary_score,
      calculation_method: 'primary',
    };
  }

  if (secondary?.status !== 'completed') {
    return {
      ...result,
      status: 'pending_secondary_review',
    };
  }

  result.secondary_score = Number(secondary.overall_score);

  const primaryCents = Math.round(result.primary_score * 100);
  const secondaryCents = Math.round(result.secondary_score * 100);

  result.score_difference = Math.abs(primaryCents - secondaryCents) / 100;

  const moderation = await connection('assessment_moderations')
    .where({ submission_id: submissionId })
    .first();

  if (moderation) {
    return {
      ...result,
      status: 'completed',
      final_score: Number(moderation.final_score),
      calculation_method: 'moderated',
      moderation_reason: moderation.reason,
    };
  }

  if (result.score_difference > MODERATION_THRESHOLD) {
    return {
      ...result,
      status: 'moderation_required',
    };
  }

  return {
    ...result,
    status: 'completed',
    final_score: Math.round((primaryCents + secondaryCents) / 2) / 100,
    calculation_method: 'average',
  };
}

async function getResult(submissionId) {
  return db.transaction(async (trx) => {
    await trx('submissions').where({ id: submissionId }).forShare().first();

    return calculateResult(trx, submissionId);
  });
}

async function moderate(adminId, submissionId, data) {
  return db.transaction(async (trx) => {
    await trx('submissions').where({ id: submissionId }).forUpdate().first();

    const result = await calculateResult(trx, submissionId);

    if (result.status !== 'moderation_required') {
      throw new AppError(
        'Submission is not awaiting moderation',
        409,
        'MODERATION_NOT_REQUIRED'
      );
    }

    await trx('assessment_moderations').insert({
      submission_id: submissionId,
      moderator_id: adminId,
      final_score: data.final_score,
      reason: data.reason,
    });

    await recordAuditEvent(
      {
        actor_id: adminId,
        actor_role: 'admin',
        action: 'assessment.moderate',
        resource_type: 'submission',
        resource_id: submissionId,
        outcome: 'success',
        metadata: {
          previous_status: 'moderation_required',
          new_status: 'completed',
          calculation_method: 'moderated',
        },
      },
      trx
    );

    return calculateResult(trx, submissionId);
  });
}

module.exports = {
  calculateResult,
  getResult,
  moderate,
};
