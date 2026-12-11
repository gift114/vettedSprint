const { recordAuditEvent } = require('../audit/audit.service');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');

const publicFields = [
  'id',
  'full_name',
  'email',
  'role',
  'is_active',
  'email_verified_at',
  'last_login_at',
  'created_at',
  'updated_at',
];

async function listUsers(filters) {
  const { page, limit, role, is_active } = filters;

  const query = db('users');

  if (role !== undefined) {
    query.where({ role });
  }

  if (is_active !== undefined) {
    query.where({ is_active });
  }

  const count = await query.clone().count('* as total').first();

  const users = await query
    .clone()
    .select(publicFields)
    .orderBy('created_at', 'desc')
    .orderBy('id', 'asc')
    .limit(limit)
    .offset((page - 1) * limit);

  const total = Number(count.total);

  return {
    users,
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.ceil(total / limit),
    },
  };
}

async function getUser(id) {
  const user = await db('users').select(publicFields).where({ id }).first();

  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  return user;
}

async function updateStatus(actorId, targetId, isActive) {
  if (actorId === targetId) {
    throw new AppError(
      'You cannot change your own account status',
      403,
      'SELF_STATUS_CHANGE_FORBIDDEN'
    );
  }

  return db.transaction(async (trx) => {
    const actor = await trx('users').where({ id: actorId }).first();

    if (
      !actor ||
      actor.role !== 'admin' ||
      !actor.is_active ||
      !actor.email_verified_at
    ) {
      throw new AppError('Access forbidden', 403, 'ACCESS_FORBIDDEN');
    }

    const target = await trx('users')
      .where({ id: targetId })
      .forUpdate()
      .first();

    if (!target) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    if (target.role === 'admin') {
      throw new AppError(
        'Administrator accounts require operator management',
        403,
        'ADMIN_STATUS_CHANGE_FORBIDDEN'
      );
    }

    if (target.is_active === isActive) {
      return trx('users').select(publicFields).where({ id: targetId }).first();
    }

    const [user] = await trx('users')
      .where({ id: targetId })
      .update({
        is_active: isActive,
        token_version: target.token_version + 1,
        updated_at: trx.fn.now(),
      })
      .returning(publicFields);

    await trx('sessions')
      .where({ user_id: targetId })
      .whereNull('revoked_at')
      .update({
        revoked_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      });

    await recordAuditEvent(
      {
        actor_id: actorId,
        actor_role: 'admin',
        action: 'account.status_change',
        resource_type: 'user',
        resource_id: targetId,
        outcome: 'success',
        metadata: {
          previous_status: target.is_active ? 'active' : 'inactive',
          new_status: isActive ? 'active' : 'inactive',
        },
      },
      trx
    );

    return user;
  });
}

module.exports = {
  listUsers,
  getUser,
  updateStatus,
};
