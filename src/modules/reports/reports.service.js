const { recordAuditEvent } = require('../audit/audit.service');
const { randomUUID } = require('node:crypto');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const { calculateResult } = require('../scoring/results.service');

async function generateReport(adminId, submissionId) {
  return db.transaction(async (trx) => {
    const submission = await trx('submissions')
      .where({ id: submissionId, status: 'submitted' })
      .forUpdate()
      .first();

    if (!submission) {
      throw new AppError('Submission not found', 404, 'SUBMISSION_NOT_FOUND');
    }

    const existing = await trx('reports')
      .where({ submission_id: submissionId })
      .first();

    if (existing) {
      throw new AppError('Report already issued', 409, 'REPORT_ALREADY_EXISTS');
    }

    const result = await calculateResult(trx, submissionId);

    if (result.status !== 'completed') {
      throw new AppError(
        'Assessment result is not complete',
        409,
        'RESULT_NOT_COMPLETED'
      );
    }

    const candidate = await trx('users')
      .where({ id: submission.candidate_id })
      .select('id', 'full_name')
      .first();

    const task = await trx('task_versions')
      .where({ id: submission.task_version_id })
      .select('id', 'task_id', 'title', 'version_number')
      .first();

    const rubric = await trx('rubrics')
      .where({ task_version_id: task.id })
      .first();

    const criteria = await trx('rubric_criteria')
      .where({ rubric_id: rubric.id })
      .select('id', 'name', 'description', 'weight', 'max_score', 'position')
      .orderBy('position');

    const reviews = await trx('assignments as a')
      .join('assessments as ass', 'ass.assignment_id', 'a.id')
      .where({
        'a.submission_id': submissionId,
        'a.status': 'completed',
        'ass.status': 'finalized',
      })
      .select('ass.id', 'a.review_type', 'ass.overall_score', 'ass.feedback')
      .orderBy('a.review_type');

    const reviewSnapshots = [];

    for (const review of reviews) {
      const scores = await trx('assessment_scores')
        .where({ assessment_id: review.id })
        .select('criterion_id', 'score', 'comment');

      reviewSnapshots.push({
        review_type: review.review_type,
        overall_score: Number(review.overall_score),
        feedback: review.feedback,
        scores: scores.map((score) => ({
          ...score,
          score: Number(score.score),
        })),
      });
    }

    const issuedAt = new Date().toISOString();

    const reference =
      `SAP-${new Date().getUTCFullYear()}-` +
      randomUUID().replace(/-/g, '').toUpperCase();

    const snapshot = {
      schema_version: 1,
      reference,
      issued_at: issuedAt,
      candidate,
      task,
      rubric: {
        title: rubric.title,
        description: rubric.description,
        criteria: criteria.map((criterion) => ({
          ...criterion,
          weight: Number(criterion.weight),
        })),
      },
      result: {
        final_score: result.final_score,
        calculation_method: result.calculation_method,
        second_review_required: result.second_review_required,
      },
      reviews: reviewSnapshots,
    };

    const [report] = await trx('reports')
      .insert({
        reference,
        submission_id: submissionId,
        candidate_id: candidate.id,
        task_version_id: task.id,
        issued_by: adminId,
        final_score: result.final_score,
        calculation_method: result.calculation_method,
        snapshot_version: 1,
        snapshot: JSON.stringify(snapshot),
        issued_at: issuedAt,
      })
      .returning('*');

    await recordAuditEvent(
      {
        actor_id: adminId,
        actor_role: 'admin',
        action: 'report.issue',
        resource_type: 'report',
        resource_id: report.id,
        outcome: 'success',
        metadata: { calculation_method: report.calculation_method },
      },
      trx
    );

    return {
      id: report.id,
      reference: report.reference,
      submission_id: report.submission_id,
      final_score: Number(report.final_score),
      calculation_method: report.calculation_method,
      issued_at: report.issued_at,
      snapshot: report.snapshot,
    };
  });
}

async function listReports(user, filters) {
  const query = db('reports as r')
    .leftJoin('report_files as f', 'f.report_id', 'r.id')
    .join('task_versions as v', 'v.id', 'r.task_version_id');

  if (user.role === 'candidate') {
    query.where('r.candidate_id', user.id);
  }

  if (filters.submission_id) {
    query.where('r.submission_id', filters.submission_id);
  }

  const reports = await query
    .select(
      'r.id',
      'r.reference',
      'r.submission_id',
      'r.final_score',
      'r.calculation_method',
      'r.issued_at',
      'v.title as task_title',
      'v.version_number',
      db.raw('(f.id IS NOT NULL) as pdf_available')
    )
    .orderBy('r.issued_at', 'desc')
    .orderBy('r.id', 'asc')
    .limit(filters.limit)
    .offset(filters.offset);

  return reports.map((report) => ({
    ...report,
    final_score: Number(report.final_score),
  }));
}

async function getReport(user, reportId) {
  const query = db('reports as r')
    .leftJoin('report_files as f', 'f.report_id', 'r.id')
    .where('r.id', reportId);

  if (user.role === 'candidate') {
    query.where('r.candidate_id', user.id);
  }

  const report = await query
    .select(
      'r.id',
      'r.reference',
      'r.submission_id',
      'r.final_score',
      'r.calculation_method',
      'r.issued_at',
      'r.snapshot',
      db.raw('(f.id IS NOT NULL) as pdf_available')
    )
    .first();

  if (!report) {
    throw new AppError('Report not found', 404, 'REPORT_NOT_FOUND');
  }

  return {
    ...report,
    final_score: Number(report.final_score),
  };
}

module.exports = {
  generateReport,
  listReports,
  getReport,
};
