const service = require('./evidence.service');
const { successResponse } = require('../../utils/apiResponse');

async function uploadFile(req, res) {
  const data = await service.uploadFile(
    req.user.id,
    req.validated.params.submissionId,
    req.evidenceFile
  );

  return successResponse(res, {
    statusCode: 201,
    message: 'Evidence uploaded successfully',
    data,
  });
}

async function getDownload(req, res) {
  const { submissionId, fileId } = req.validated.params;
  const data = await service.getDownload(req.user.id, submissionId, fileId);

  return successResponse(res, {
    message: 'Temporary download URL generated',
    data,
  });
}

async function addLink(req, res) {
  const data = await service.addLink(
    req.user.id,
    req.validated.params.submissionId,
    req.validated.body
  );

  return successResponse(res, {
    statusCode: 201,
    message: 'Evidence link added successfully',
    data,
  });
}

async function removeLink(req, res) {
  const { submissionId, linkId } = req.validated.params;

  await service.removeLink(req.user.id, submissionId, linkId);

  return successResponse(res, {
    message: 'Evidence link removed successfully',
  });
}

async function removeFile(req, res) {
  const { submissionId, fileId } = req.validated.params;
  const data = await service.removeFile(req.user.id, submissionId, fileId);

  return successResponse(res, {
    message: 'Evidence file removed from submission',
    data,
  });
}

async function finalizeSubmission(req, res) {
  const data = await service.finalizeSubmission(
    req.user.id,
    req.validated.params.submissionId
  );

  return successResponse(res, {
    message: 'Assessment submitted successfully',
    data,
  });
}

module.exports = {
  uploadFile,
  getDownload,
  addLink,
  removeLink,
  removeFile,
  finalizeSubmission,
};
