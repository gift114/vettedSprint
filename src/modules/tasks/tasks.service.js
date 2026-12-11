const repository = require('./tasks.repository');
const AppError = require('../../utils/AppError');

async function createTask(data, userId) {
  return repository.createTask(data, userId);
}

async function listTasks(query, role) {
  return repository.listTasks(query, role);
}

async function getTask(id, role) {
  const task = await repository.findTaskById(id, role);

  if (!task) {
    throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
  }

  return task;
}

async function updateDraft(taskId, versionId, data) {
  const result = await repository.updateDraft(taskId, versionId, data);

  if (result.outcome === 'not_found') {
    throw new AppError('Task version not found', 404, 'TASK_VERSION_NOT_FOUND');
  }

  if (result.outcome === 'immutable') {
    throw new AppError(
      'Published task versions cannot be modified',
      409,
      'PUBLISHED_VERSION_IMMUTABLE'
    );
  }

  return result.version;
}

async function createVersion(taskId, data, userId) {
  const version = await repository.createVersion(taskId, data, userId);

  if (!version) {
    throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
  }

  return version;
}

module.exports = {
  createVersion,
  createTask,
  listTasks,
  getTask,
  updateDraft,
};
