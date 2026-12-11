const service = require('./submissions.service');
const { successResponse } = require('../../utils/apiResponse');

async function createSubmission(req, res) {
  const submission = await service.createSubmission(
    req.user.id,
    req.validated.body
  );

  return successResponse(res, {
    statusCode: 201,
    message: 'Draft submission created successfully',
    data: submission,
  });
}

async function listSubmissions(req, res) {
  const submissions = await service.listSubmissions(
    req.user.id,
    req.validated.query
  );

  return successResponse(res, {
    message: 'Submissions retrieved successfully',
    data: submissions,
  });
}

async function getSubmission(req, res) {
  const submission = await service.getSubmission(
    req.user.id,
    req.validated.params.submissionId
  );

  return successResponse(res, {
    message: 'Submission retrieved successfully',
    data: submission,
  });
}

async function updateDraft(req, res) {
  const submission = await service.updateDraft(
    req.user.id,
    req.validated.params.submissionId,
    req.validated.body
  );

  return successResponse(res, {
    message: 'Draft submission updated successfully',
    data: submission,
  });
}

async function listAdminQueue(req, res) {
  const submissions = await service.listAdminQueue(req.validated.query);

  return successResponse(res, {
    message: 'Administrative submission queue retrieved',
    data: submissions,
  });
}

module.exports = {
  listAdminQueue,
  createSubmission,
  listSubmissions,
  getSubmission,
  updateDraft,
};
