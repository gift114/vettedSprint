const service = require('./tasks.service');
const { successResponse } = require('../../utils/apiResponse');

async function createTask(req, res) {
  const task = await service.createTask(req.validated.body, req.user.id);

  return successResponse(res, {
    statusCode: 201,
    message: 'Task created successfully',
    data: task,
  });
}

async function listTasks(req, res) {
  const tasks = await service.listTasks(req.validated.query, req.user.role);

  return successResponse(res, {
    message: 'Tasks retrieved successfully',
    data: tasks,
  });
}

async function getTask(req, res) {
  const task = await service.getTask(
    req.validated.params.taskId,
    req.user.role
  );

  return successResponse(res, {
    message: 'Task retrieved successfully',
    data: task,
  });
}

async function updateDraft(req, res) {
  const { taskId, versionId } = req.validated.params;

  const version = await service.updateDraft(
    taskId,
    versionId,
    req.validated.body
  );

  return successResponse(res, {
    message: 'Draft updated successfully',
    data: version,
  });
}

async function createVersion(req, res) {
  const version = await service.createVersion(
    req.validated.params.taskId,
    req.validated.body,
    req.user.id
  );

  return successResponse(res, {
    statusCode: 201,
    message: 'Task version created successfully',
    data: version,
  });
}

module.exports = {
  createVersion,
  createTask,
  listTasks,
  getTask,
  updateDraft,
};
