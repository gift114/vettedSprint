const service = require('./assignments.service');
const { successResponse } = require('../../utils/apiResponse');

async function create(req, res) {
  const data = await service.createAssignment(req.user.id, req.validated.body);

  return successResponse(res, {
    statusCode: 201,
    message: 'Assessor assigned successfully',
    data,
  });
}

async function list(req, res) {
  const data = await service.listAssignments(req.user, req.validated.query);

  return successResponse(res, { data });
}

async function get(req, res) {
  const data = await service.getAssignment(
    req.user.id,
    req.validated.params.assignmentId
  );

  return successResponse(res, { data });
}

async function download(req, res) {
  const { assignmentId, fileId } = req.validated.params;

  const data = await service.getEvidenceDownload(
    req.user.id,
    assignmentId,
    fileId
  );

  return successResponse(res, { data });
}

async function start(req, res) {
  const data = await service.startAssignment(
    req.user.id,
    req.validated.params.assignmentId
  );

  return successResponse(res, {
    message: 'Assessment started',
    data,
  });
}

module.exports = { create, list, get, download, start };
