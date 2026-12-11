const { recordAuditEvent } = require('../audit/audit.service');
const { randomBytes, createHash } = require('node:crypto');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function publicShare(share) {
  let status = 'active';

  if (share.revoked_at) {
    status = 'revoked';
  } else if (new Date(share.expires_at).getTime() <= Date.now()) {
    status = 'expired';
  }

  return {
    id: share.id,
    report_id: share.report_id,
    recipient_label: share.recipient_label,
    status,
    expires_at: share.expires_at,
    revoked_at: share.revoked_at,
    access_count: share.access_count,
    last_accessed_at: share.last_accessed_at,
    created_at: share.created_at,
  };
}

async function createShare(candidateId, data) {
  return db.transaction(async (trx) => {
    const report = await trx('reports')
      .where({
        id: data.report_id,
        candidate_id: candidateId,
      })
      .forUpdate()
      .first();

    if (!report) {
      throw new AppError('Report not found', 404, 'REPORT_NOT_FOUND');
    }

    const active = await trx('report_shares')
      .where({ report_id: report.id })
      .whereNull('revoked_at')
      .where('expires_at', '>', trx.fn.now())
      .count('* as total')
      .first();

    if (Number(active.total) >= 10) {
      throw new AppError(
        'Maximum active shares reached',
        409,
        'SHARE_LIMIT_REACHED'
      );
    }

    const token = randomBytes(32).toString('base64url');

    const expiresAt = new Date(Date.now() + data.expires_in_days * 86400000);

    const [share] = await trx('report_shares')
      .insert({
        report_id: report.id,
        created_by: candidateId,
        token_hash: hashToken(token),
        recipient_label: data.recipient_label ?? null,
        expires_at: expiresAt,
      })
      .returning('*');

    await recordAuditEvent(
      {
        actor_id: candidateId,
        actor_role: 'candidate',
        action: 'share.create',
        resource_type: 'report_share',
        resource_id: share.id,
        outcome: 'success',
        metadata: { expires_in_days: data.expires_in_days },
      },
      trx
    );

    return {
      ...publicShare(share),
      share_token: token,
    };
  });
}

async function listShares(candidateId, filters) {
  const query = db('report_shares').where({ created_by: candidateId });

  if (filters.report_id) {
    query.where({ report_id: filters.report_id });
  }

  if (filters.status === 'active') {
    query.whereNull('revoked_at').where('expires_at', '>', db.fn.now());
  }

  if (filters.status === 'expired') {
    query.whereNull('revoked_at').where('expires_at', '<=', db.fn.now());
  }

  if (filters.status === 'revoked') {
    query.whereNotNull('revoked_at');
  }

  const shares = await query
    .orderBy('created_at', 'desc')
    .orderBy('id', 'asc')
    .limit(filters.limit)
    .offset(filters.offset);

  return shares.map(publicShare);
}

async function revokeShare(candidateId, shareId) {
  return db.transaction(async (trx) => {
    const share = await trx('report_shares')
      .where({
        id: shareId,
        created_by: candidateId,
      })
      .forUpdate()
      .first();

    if (!share) {
      throw new AppError('Share not found', 404, 'SHARE_NOT_FOUND');
    }

    if (share.revoked_at) {
      return publicShare(share);
    }

    const [updated] = await trx('report_shares')
      .where({ id: shareId })
      .update({
        revoked_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      })
      .returning('*');

    await recordAuditEvent(
      {
        actor_id: candidateId,
        actor_role: 'candidate',
        action: 'share.revoke',
        resource_type: 'report_share',
        resource_id: shareId,
        outcome: 'success',
        metadata: { new_status: 'revoked' },
      },
      trx
    );

    return publicShare(updated);
  });
}

module.exports = {
  hashToken,
  createShare,
  listShares,
  revokeShare,
};
