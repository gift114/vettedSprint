const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const storage = require('../../services/storage.service');
const { requiresSecondReview } = require('../scoring/review-policy');

async function createAssignment(adminId, data) {
  try {
    return await db.transaction(async (trx) => {
      const submission = await trx('submissions')
        .where({ id: data.submission_id })
        .forUpdate()
        .first();

      if (!submission || submission.status !== 'submitted') {
        throw new AppError(
          'Finalized submission required',
          409,
          'SUBMISSION_NOT_READY'
        );
      }

      const assessor = await trx('users')
        .where({
          id: data.assessor_id,
          role: 'assessor',
          is_active: true,
        })
        .whereNotNull('email_verified_at')
        .first();

      if (!assessor) {
        throw new AppError(
          'Eligible assessor not found',
          404,
          'ASSESSOR_NOT_FOUND'
        );
      }

      if (data.review_type === 'secondary') {
        const primary = await trx('assignments')
          .where({
            submission_id: submission.id,
            review_type: 'primary',
          })
          .first();

        if (
          primary?.status === 'completed' &&
          !requiresSecondReview(submission.id)
        ) {
          throw new AppError(
            'Assessment result is already complete',
            409,
            'RESULT_ALREADY_COMPLETED'
          );
        }

        if (!primary) {
          throw new AppError(
            'Primary assignment required',
            409,
            'PRIMARY_ASSIGNMENT_REQUIRED'
          );
        }
      }

      const [assignment] = await trx('assignments')
        .insert({
          submission_id: submission.id,
          assessor_id: assessor.id,
          assigned_by: adminId,
          review_type: data.review_type,
          status: 'assigned',
        })
        .returning('*');

      return assignment;
    });
  } catch (error) {
    if (error.code === '23505') {
      throw new AppError(
        'Review or assessor already assigned',
        409,
        'ASSIGNMENT_CONFLICT'
      );
    }

    throw error;
  }
}

async function listAssignments(user, filters) {
  const query = db('assignments as a')
    .join('submissions as s', 's.id', 'a.submission_id')
    .join('task_versions as v', 'v.id', 's.task_version_id');

  if (user.role === 'assessor') {
    query.where('a.assessor_id', user.id);
  }

  if (filters.status) {
    query.where('a.status', filters.status);
  }

  if (filters.submission_id) {
    query.where('a.submission_id', filters.submission_id);
  }

  return query
    .select(
      'a.id',
      'a.submission_id',
      'a.assessor_id',
      'a.review_type',
      'a.status',
      'a.created_at',
      'a.completed_at',
      'v.title as task_title',
      'v.version_number'
    )
    .orderBy('a.created_at', 'desc')
    .orderBy('a.id', 'asc')
    .limit(filters.limit)
    .offset(filters.offset);
}

async function getOwnedAssignment(
  connection,
  assessorId,
  assignmentId,
  lock = false
) {
  const query = connection('assignments').where({
    id: assignmentId,
    assessor_id: assessorId,
  });

  if (lock) {
    query.forUpdate();
  }

  const assignment = await query.first();

  if (!assignment) {
    throw new AppError('Assignment not found', 404, 'ASSIGNMENT_NOT_FOUND');
  }

  return assignment;
}

async function getAssignment(assessorId, assignmentId) {
  return db.transaction(async (trx) => {
    const assignment = await getOwnedAssignment(trx, assessorId, assignmentId);

    const submission = await trx('submissions')
      .where({ id: assignment.submission_id })
      .select('id', 'task_version_id', 'response_text', 'submitted_at')
      .first();

    const task = await trx('task_versions')
      .where({ id: submission.task_version_id })
      .select('id', 'title', 'description', 'instructions')
      .first();

    const rubric = await trx('rubrics')
      .where({ task_version_id: submission.task_version_id })
      .first();

    const criteria = await trx('rubric_criteria')
      .where({ rubric_id: rubric.id })
      .orderBy('position');

    const files = await trx('submission_files')
      .where({ submission_id: submission.id })
      .select('id', 'original_name', 'mime_type', 'size_bytes');

    const links = await trx('submission_links')
      .where({ submission_id: submission.id })
      .select('id', 'label', 'url');

    const assessment = await trx('assessments')
      .where({ assignment_id: assignment.id })
      .first();

    const scores = assessment
      ? await trx('assessment_scores').where({ assessment_id: assessment.id })
      : [];

    return {
      assignment,
      submission,
      task,
      rubric: { ...rubric, criteria },
      files,
      links,
      assessment: assessment ? { ...assessment, scores } : null,
    };
  });
}

async function getEvidenceDownload(assessorId, assignmentId, fileId) {
  const assignment = await getOwnedAssignment(db, assessorId, assignmentId);

  const file = await db('submission_files')
    .where({
      id: fileId,
      submission_id: assignment.submission_id,
    })
    .first();

  if (!file) {
    throw new AppError('File not found', 404, 'FILE_NOT_FOUND');
  }

  return {
    file_name: file.original_name,
    download_url: storage.generateSignedUrl(file.storage_path, 300),
    expires_in: 300,
  };
}

async function startAssignment(assessorId, assignmentId) {
  return db.transaction(async (trx) => {
    const assignment = await getOwnedAssignment(
      trx,
      assessorId,
      assignmentId,
      true
    );

    if (assignment.status !== 'assigned') {
      throw new AppError(
        'Assignment has already started',
        409,
        'INVALID_ASSIGNMENT_STATE'
      );
    }

    await trx('assignments').where({ id: assignment.id }).update({
      status: 'in_progress',
      started_at: trx.fn.now(),
      updated_at: trx.fn.now(),
    });

    const [assessment] = await trx('assessments')
      .insert({
        assignment_id: assignment.id,
        status: 'draft',
      })
      .returning('*');

    return assessment;
  });
}

module.exports = {
  createAssignment,
  listAssignments,
  getOwnedAssignment,
  getAssignment,
  getEvidenceDownload,
  startAssignment,
};
