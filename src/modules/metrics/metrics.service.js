const db = require('../../config/database');
const { requiresSecondReview } = require('../scoring/review-policy');

function percentage(numerator, denominator) {
  if (!denominator) return 0;

  return Math.round((numerator / denominator) * 10000) / 100;
}

async function groupedCount(connection, table, column) {
  const rows = await connection(table)
    .select(column)
    .count('* as total')
    .groupBy(column);

  return Object.fromEntries(
    rows.map((row) => [row[column], Number(row.total)])
  );
}

async function countRows(query) {
  const result = await query.count('* as total').first();
  return Number(result.total);
}

async function getSummary() {
  return db.transaction(async (trx) => {
    await trx.raw('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');

    const users = await groupedCount(trx, 'users', 'role');

    const activeUsers = await groupedCount(
      (table) => trx(table).where({ is_active: true }),
      'users',
      'role'
    );

    const tasks = await countRows(trx('tasks'));

    const taskVersions = await groupedCount(trx, 'task_versions', 'status');

    const submissions = await groupedCount(trx, 'submissions', 'status');

    const assignments = await groupedCount(trx, 'assignments', 'status');

    const submitted = submissions.submitted ?? 0;
    const drafts = submissions.draft ?? 0;

    const reviews = await trx('assignments')
      .where({ status: 'completed' })
      .select('submission_id', 'review_type');

    const primaryIds = new Set(
      reviews
        .filter((row) => row.review_type === 'primary')
        .map((row) => row.submission_id)
    );

    const secondaryIds = new Set(
      reviews
        .filter((row) => row.review_type === 'secondary')
        .map((row) => row.submission_id)
    );

    const sampledIds = [...primaryIds].filter(requiresSecondReview);

    const sampledCompleted = sampledIds.filter((id) =>
      secondaryIds.has(id)
    ).length;

    const reportCount = await countRows(trx('reports'));

    const pdfCount = await countRows(trx('report_files'));

    const moderationCount = await countRows(trx('assessment_moderations'));

    const activeShares = await countRows(
      trx('report_shares')
        .whereNull('revoked_at')
        .where('expires_at', '>', trx.fn.now())
    );

    const revokedShares = await countRows(
      trx('report_shares').whereNotNull('revoked_at')
    );

    const expiredShares = await countRows(
      trx('report_shares')
        .whereNull('revoked_at')
        .where('expires_at', '<=', trx.fn.now())
    );

    const shareAccess = await trx('report_shares')
      .sum('access_count as total')
      .first();

    const reportScores = await trx('reports')
      .avg('final_score as average')
      .first();

    const turnaround = await trx('reports as r')
      .join('submissions as s', 's.id', 'r.submission_id')
      .select(
        trx.raw(`
          AVG(
            EXTRACT(EPOCH FROM (r.issued_at - s.submitted_at))
            / 3600
          ) AS average_hours
        `)
      )
      .first();

    const audit = await groupedCount(trx, 'audit_logs', 'outcome');

    return {
      generated_at: new Date().toISOString(),

      accounts: {
        candidates: users.candidate ?? 0,
        assessors: users.assessor ?? 0,
        administrators: users.admin ?? 0,
        active_candidates: activeUsers.candidate ?? 0,
        active_assessors: activeUsers.assessor ?? 0,
      },

      tasks: {
        total: tasks,
        draft_versions: taskVersions.draft ?? 0,
        published_versions: taskVersions.published ?? 0,
      },

      submissions: {
        total: submitted + drafts,
        draft: drafts,
        submitted,
        finalization_rate_percent: percentage(submitted, submitted + drafts),
      },

      assessments: {
        assigned: assignments.assigned ?? 0,
        in_progress: assignments.in_progress ?? 0,
        completed: assignments.completed ?? 0,
        completed_primary_reviews: primaryIds.size,
        completed_secondary_reviews: secondaryIds.size,
        sampled_primary_reviews: sampledIds.length,
        sampled_secondary_reviews_completed: sampledCompleted,
        sampled_review_completion_percent: percentage(
          sampledCompleted,
          sampledIds.length
        ),
        moderated_submissions: moderationCount,
      },

      reports: {
        issued: reportCount,
        pdf_generated: pdfCount,
        issuance_rate_percent: percentage(reportCount, submitted),
        average_final_score:
          reportScores.average === null
            ? null
            : Number(Number(reportScores.average).toFixed(2)),
        average_submission_to_report_hours:
          turnaround.average_hours === null
            ? null
            : Number(Number(turnaround.average_hours).toFixed(2)),
      },

      sharing: {
        active: activeShares,
        expired: expiredShares,
        revoked: revokedShares,
        successful_access_requests: Number(shareAccess.total ?? 0),
      },

      audit: {
        successful_events: audit.success ?? 0,
        failed_events: audit.failure ?? 0,
        denied_events: audit.denied ?? 0,
      },
    };
  });
}

module.exports = {
  getSummary,
  percentage,
};
