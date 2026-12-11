const repository = require('./submissions.repository');
const AppError = require('../../utils/AppError');

async function createSubmission(candidateId, data) {
  try {
    const submission = await repository.createSubmission(candidateId, data);

    if (!submission) {
      throw new AppError(
        'Published task version not found',
        404,
        'TASK_VERSION_NOT_FOUND'
      );
    }

    return submission;
  } catch (error) {
    if (error.code === '23505') {
      throw new AppError(
        'A submission already exists for this task version',
        409,
        'SUBMISSION_ALREADY_EXISTS'
      );
    }

    throw error;
  }
}

async function listSubmissions(candidateId, filters) {
  return repository.listSubmissions(candidateId, filters);
}

async function getSubmission(candidateId, submissionId) {
  const submission = await repository.findSubmission(candidateId, submissionId);

  if (!submission) {
    throw new AppError('Submission not found', 404, 'SUBMISSION_NOT_FOUND');
  }

  return submission;
}

async function updateDraft(candidateId, submissionId, data) {
  const result = await repository.updateDraft(candidateId, submissionId, data);

  if (result.outcome === 'not_found') {
    throw new AppError('Submission not found', 404, 'SUBMISSION_NOT_FOUND');
  }

  if (result.outcome === 'immutable') {
    throw new AppError(
      'Submitted assessments cannot be modified',
      409,
      'SUBMISSION_IMMUTABLE'
    );
  }

  return result.submission;
}

async function listAdminQueue(filters) {
  return repository.listAdminQueue(filters);
}

module.exports = {
  listAdminQueue,
  createSubmission,
  listSubmissions,
  getSubmission,
  updateDraft,
};
