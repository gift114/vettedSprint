const service = require('./scoring.service');
const { successResponse } = require('../../utils/apiResponse');

async function save(req, res) {
  const data = await service.saveScores(
    req.user.id,
    req.validated.params.assignmentId,
    req.validated.body
  );

  return successResponse(res, {
    message: 'Draft scores saved',
    data,
  });
}

async function finalize(req, res) {
  const data = await service.finalizeAssessment(
    req.user.id,
    req.validated.params.assignmentId
  );

  return successResponse(res, {
    message: 'Assessment finalized successfully',
    data,
  });
}

module.exports = { save, finalize };
