const db = require('../../config/database');

async function createTask(data, userId) {
  return db.transaction(async (trx) => {
    const [task] = await trx('tasks')
      .insert({ created_by: userId })
      .returning('*');

    const [version] = await trx('task_versions')
      .insert({
        task_id: task.id,
        version_number: 1,
        created_by: userId,
        title: data.title,
        description: data.description,
        instructions: data.instructions,
        status: 'draft',
      })
      .returning('*');

    return { ...task, version };
  });
}

async function listTasks({ limit, offset }, role) {
  const publishedOnly = role !== 'admin';

  const latestVersion = db('task_versions as latest')
    .max('latest.version_number')
    .whereRaw('latest.task_id = t.id');

  if (publishedOnly) {
    latestVersion.where('latest.status', 'published');
  }

  const query = db('tasks as t')
    .join('task_versions as v', 'v.task_id', 't.id')
    .where('v.version_number', latestVersion);

  if (publishedOnly) {
    query.where('v.status', 'published');
  }

  return query
    .select(
      't.id',
      'v.id as version_id',
      'v.title',
      'v.description',
      'v.version_number',
      'v.status',
      't.created_at',
      'v.updated_at'
    )
    .orderBy('t.created_at', 'desc')
    .orderBy('t.id', 'asc')
    .limit(limit)
    .offset(offset);
}

async function findTaskById(id, role) {
  const task = await db('tasks').where({ id }).first();

  if (!task) return null;

  const query = db('task_versions')
    .where({ task_id: id })
    .orderBy('version_number', 'desc');

  if (role !== 'admin') {
    query
      .where('status', 'published')
      .select(
        'id',
        'task_id',
        'version_number',
        'title',
        'description',
        'instructions',
        'status',
        'published_at'
      );
  }

  const versions = await query;

  if (role !== 'admin') {
    if (versions.length === 0) return null;

    return { id: task.id, versions };
  }

  return { ...task, versions };
}

async function createVersion(taskId, data, userId) {
  return db.transaction(async (trx) => {
    const task = await trx('tasks').where({ id: taskId }).forUpdate().first();

    if (!task) return null;

    const latest = await trx('task_versions')
      .where({ task_id: taskId })
      .max('version_number as number')
      .first();

    const [version] = await trx('task_versions')
      .insert({
        task_id: taskId,
        version_number: Number(latest.number || 0) + 1,
        title: data.title,
        description: data.description,
        instructions: data.instructions,
        status: 'draft',
        created_by: userId,
      })
      .returning('*');

    await trx('tasks')
      .where({ id: taskId })
      .update({ updated_at: trx.fn.now() });

    return version;
  });
}

async function updateDraft(taskId, versionId, data) {
  return db.transaction(async (trx) => {
    await trx('tasks').where({ id: taskId }).forUpdate().first();

    const version = await trx('task_versions')
      .where({ id: versionId, task_id: taskId })
      .forUpdate()
      .first();

    if (!version) return { outcome: 'not_found' };

    if (version.status !== 'draft') {
      return { outcome: 'immutable' };
    }

    const [updated] = await trx('task_versions')
      .where({ id: versionId })
      .update({
        ...data,
        updated_at: trx.fn.now(),
      })
      .returning('*');

    await trx('tasks')
      .where({ id: taskId })
      .update({ updated_at: trx.fn.now() });

    return { outcome: 'updated', version: updated };
  });
}

module.exports = {
  createTask,
  createVersion,
  listTasks,
  findTaskById,
  updateDraft,
};
