const service = require('./rubrics.service');
const { successResponse } = require('../../utils/apiResponse');

async function saveRubric(req, res) {
  const { taskId, versionId } = req.validated.params;

  const rubric = await service.saveRubric(
    taskId,
    versionId,
    req.validated.body
  );

  return successResponse(res, {
    message: 'Rubric saved successfully',
    data: rubric,
  });
}

async function getRubric(req, res) {
  const { taskId, versionId } = req.validated.params;

  const rubric = await service.getRubric(taskId, versionId, req.user.role);

  return successResponse(res, {
    message: 'Rubric retrieved successfully',
    data: rubric,
  });
}

async function publishTask(req, res) {
  const { taskId, versionId } = req.validated.params;

  const version = await service.publishTask(taskId, versionId, req.user.id);

  return successResponse(res, {
    message: 'Task version published successfully',
    data: version,
  });
}

module.exports = {
  saveRubric,
  getRubric,
  publishTask,
};
