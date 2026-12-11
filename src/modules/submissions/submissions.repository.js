const db = require('../../config/database');

async function createSubmission(candidateId, data) {
  return db.transaction(async (trx) => {
    const version = await trx('task_versions')
      .where({
        id: data.task_version_id,
        status: 'published',
      })
      .first();

    if (!version) {
      return null;
    }

    const [submission] = await trx('submissions')
      .insert({
        candidate_id: candidateId,
        task_version_id: version.id,
        response_text: data.response_text || null,
        status: 'draft',
      })
      .returning('*');

    return submission;
  });
}

async function listSubmissions(candidateId, filters) {
  const query = db('submissions as s')
    .join('task_versions as v', 's.task_version_id', 'v.id')
    .where('s.candidate_id', candidateId);

  if (filters.status) {
    query.where('s.status', filters.status);
  }

  return query
    .select(
      's.*',
      'v.title as task_title',
      'v.version_number as task_version_number'
    )
    .orderBy('s.created_at', 'desc')
    .orderBy('s.id', 'asc')
    .limit(filters.limit)
    .offset(filters.offset);
}

async function findSubmission(candidateId, submissionId) {
  return db.transaction(async (trx) => {
    const submission = await trx('submissions')
      .where({
        id: submissionId,
        candidate_id: candidateId,
      })
      .forShare()
      .first();

    if (!submission) {
      return null;
    }

    const files = await trx('submission_files')
      .where({ submission_id: submissionId })
      .select('id', 'original_name', 'mime_type', 'size_bytes', 'created_at')
      .orderBy('created_at', 'asc');

    const links = await trx('submission_links')
      .where({ submission_id: submissionId })
      .orderBy('created_at', 'asc');

    return { ...submission, files, links };
  });
}

async function updateDraft(candidateId, submissionId, data) {
  return db.transaction(async (trx) => {
    const submission = await trx('submissions')
      .where({
        id: submissionId,
        candidate_id: candidateId,
      })
      .forUpdate()
      .first();

    if (!submission) {
      return { outcome: 'not_found' };
    }

    if (submission.status !== 'draft') {
      return { outcome: 'immutable' };
    }

    const [updated] = await trx('submissions')
      .where({ id: submissionId })
      .update({
        response_text: data.response_text,
        updated_at: trx.fn.now(),
      })
      .returning('*');

    return { outcome: 'updated', submission: updated };
  });
}

async function listAdminQueue(filters) {
  const query = db('submissions as s')
    .join('users as u', 's.candidate_id', 'u.id')
    .join('task_versions as v', 's.task_version_id', 'v.id')
    .leftJoin('assignments as p', function () {
      this.on('p.submission_id', '=', 's.id').andOnVal(
        'p.review_type',
        '=',
        'primary'
      );
    })
    .leftJoin('assignments as r', function () {
      this.on('r.submission_id', '=', 's.id').andOnVal(
        'r.review_type',
        '=',
        'secondary'
      );
    })
    .where('s.status', 'submitted');

  if (filters.task_version_id) {
    query.where('s.task_version_id', filters.task_version_id);
  }

  if (filters.assignment_status === 'unassigned') {
    query.whereNull('p.id');
  } else if (filters.assignment_status) {
    query.where('p.status', filters.assignment_status);
  }

  return query
    .select(
      's.id',
      's.candidate_id',
      'u.full_name as candidate_name',
      's.task_version_id',
      'v.title as task_title',
      'v.version_number as task_version_number',
      's.status',
      's.submitted_at',
      'p.id as primary_assignment_id',
      'p.status as primary_assignment_status',
      'r.id as secondary_assignment_id',
      'r.status as secondary_assignment_status'
    )
    .orderBy('s.submitted_at', 'desc')
    .orderBy('s.id', 'asc')
    .limit(filters.limit)
    .offset(filters.offset);
}

module.exports = {
  listAdminQueue,
  createSubmission,
  listSubmissions,
  findSubmission,
  updateDraft,
};
