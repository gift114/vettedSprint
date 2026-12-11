const { recordAuditEvent } = require('../audit/audit.service');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');

async function lockVersion(trx, taskId, versionId) {
  await trx('tasks').where({ id: taskId }).forUpdate().first();

  const version = await trx('task_versions')
    .where({ id: versionId, task_id: taskId })
    .forUpdate()
    .first();

  if (!version) {
    throw new AppError('Task version not found', 404, 'TASK_VERSION_NOT_FOUND');
  }

  if (version.status !== 'draft') {
    throw new AppError(
      'Published versions cannot be modified',
      409,
      'PUBLISHED_VERSION_IMMUTABLE'
    );
  }

  return version;
}

function validateWeights(criteria) {
  const total = criteria.reduce(
    (sum, item) => sum + Math.round(Number(item.weight) * 100),
    0
  );

  if (criteria.length === 0 || total !== 10000) {
    throw new AppError(
      'Rubric criteria weights must total exactly 100%',
      400,
      'INVALID_RUBRIC_WEIGHTS'
    );
  }
}

async function saveRubric(taskId, versionId, data) {
  validateWeights(data.criteria);

  return db.transaction(async (trx) => {
    await lockVersion(trx, taskId, versionId);

    const record = {
      task_version_id: versionId,
      title: data.title,
      description: data.description || null,
      updated_at: trx.fn.now(),
    };

    const [rubric] = await trx('rubrics')
      .insert(record)
      .onConflict('task_version_id')
      .merge(record)
      .returning('*');

    await trx('rubric_criteria').where({ rubric_id: rubric.id }).del();

    const criteria = await trx('rubric_criteria')
      .insert(
        data.criteria.map((criterion, index) => ({
          ...criterion,
          rubric_id: rubric.id,
          position: index + 1,
        }))
      )
      .returning('*');

    await trx('task_versions')
      .where({ id: versionId })
      .update({ updated_at: trx.fn.now() });

    await trx('tasks')
      .where({ id: taskId })
      .update({ updated_at: trx.fn.now() });

    return { ...rubric, criteria };
  });
}

async function getRubric(taskId, versionId, role) {
  return db.transaction(async (trx) => {
    const version = await trx('task_versions')
      .where({ id: versionId, task_id: taskId })
      .forShare()
      .first();

    if (!version || (role !== 'admin' && version.status !== 'published')) {
      throw new AppError(
        'Task version not found',
        404,
        'TASK_VERSION_NOT_FOUND'
      );
    }

    const rubric = await trx('rubrics')
      .where({ task_version_id: versionId })
      .first();

    if (!rubric) {
      throw new AppError('Rubric not found', 404, 'RUBRIC_NOT_FOUND');
    }

    const criteria = await trx('rubric_criteria')
      .where({ rubric_id: rubric.id })
      .orderBy('position', 'asc');

    return { ...rubric, criteria };
  });
}

async function publishTask(taskId, versionId, userId) {
  return db.transaction(async (trx) => {
    await lockVersion(trx, taskId, versionId);

    const rubric = await trx('rubrics')
      .where({ task_version_id: versionId })
      .first();

    if (!rubric) {
      throw new AppError(
        'A rubric is required before publishing',
        409,
        'RUBRIC_REQUIRED'
      );
    }

    const criteria = await trx('rubric_criteria').where({
      rubric_id: rubric.id,
    });

    validateWeights(criteria);

    const [published] = await trx('task_versions')
      .where({ id: versionId })
      .update({
        status: 'published',
        published_by: userId,
        published_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      })
      .returning('*');

    await trx('tasks')
      .where({ id: taskId })
      .update({ updated_at: trx.fn.now() });

    await recordAuditEvent(
      {
        actor_id: userId,
        actor_role: 'admin',
        action: 'task.publish',
        resource_type: 'task_version',
        resource_id: versionId,
        outcome: 'success',
        metadata: {
          previous_status: 'draft',
          new_status: 'published',
          version_number: published.version_number,
        },
      },
      trx
    );

    return published;
  });
}

module.exports = {
  saveRubric,
  getRubric,
  publishTask,
};
