const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const db = require('../../config/database');
const auth = require('../../config/auth');
const AppError = require('../../utils/AppError');

const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

function generateRefreshToken() {
  return crypto.randomBytes(48).toString('base64url');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function issueAccessToken(user, sessionId) {
  return jwt.sign(
    {
      ver: user.token_version,
      sid: sessionId,
    },
    auth.secret,
    {
      subject: user.id,
      algorithm: auth.algorithm,
      expiresIn: auth.expiresIn,
      issuer: auth.issuer,
      audience: auth.audience,
      jwtid: crypto.randomUUID(),
    }
  );
}

function buildTokens(user, session, refreshToken) {
  return {
    access_token: issueAccessToken(user, session.id),
    refresh_token: refreshToken,
    token_type: 'Bearer',
    expires_in: auth.expiresIn,
    refresh_expires_at: session.expires_at,
  };
}

async function createSession(userId, expectedVersion) {
  return db.transaction(async (trx) => {
    const user = await trx('users').where({ id: userId }).forUpdate().first();

    if (
      !user ||
      !user.is_active ||
      !user.email_verified_at ||
      user.token_version !== expectedVersion
    ) {
      throw new AppError('Account unavailable', 401, 'ACCOUNT_UNAVAILABLE');
    }

    const refreshToken = generateRefreshToken();

    const [session] = await trx('sessions')
      .insert({
        user_id: user.id,
        refresh_token_hash: hashToken(refreshToken),
        token_version: user.token_version,
        expires_at: new Date(Date.now() + SESSION_LIFETIME_MS),
      })
      .returning('*');

    return buildTokens(user, session, refreshToken);
  });
}

async function refreshSession(refreshToken) {
  const tokenHash = hashToken(refreshToken);

  const result = await db.transaction(async (trx) => {
    let existing = await trx('sessions')
      .where({ refresh_token_hash: tokenHash })
      .first();

    if (!existing) {
      const history = await trx('refresh_token_history')
        .where({ token_hash: tokenHash })
        .first();

      if (!history) return null;

      existing = await trx('sessions')
        .where({ id: history.session_id })
        .first();
    }

    if (!existing) return null;

    const user = await trx('users')
      .where({ id: existing.user_id })
      .forUpdate()
      .first();

    const session = await trx('sessions')
      .where({ id: existing.id })
      .forUpdate()
      .first();

    if (
      !user ||
      !session ||
      !user.is_active ||
      !user.email_verified_at ||
      session.revoked_at ||
      session.token_version !== user.token_version ||
      new Date(session.expires_at).getTime() <= Date.now()
    ) {
      return null;
    }

    if (session.refresh_token_hash !== tokenHash) {
      const history = await trx('refresh_token_history')
        .where({
          token_hash: tokenHash,
          session_id: session.id,
        })
        .first();

      if (history) {
        await trx('sessions').where({ id: session.id }).update({
          revoked_at: trx.fn.now(),
          updated_at: trx.fn.now(),
        });
      }

      return null;
    }

    const newRefreshToken = generateRefreshToken();

    await trx('refresh_token_history').insert({
      token_hash: tokenHash,
      session_id: session.id,
    });

    await trx('sessions')
      .where({ id: session.id })
      .update({
        refresh_token_hash: hashToken(newRefreshToken),
        last_used_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      });

    return buildTokens(user, session, newRefreshToken);
  });

  if (!result) {
    throw new AppError(
      'Invalid or expired refresh token',
      401,
      'INVALID_REFRESH_TOKEN'
    );
  }

  return result;
}

async function revokeSession(userId, sessionId) {
  await db('sessions')
    .where({
      id: sessionId,
      user_id: userId,
    })
    .whereNull('revoked_at')
    .update({
      revoked_at: db.fn.now(),
      updated_at: db.fn.now(),
    });
}

async function revokeAllSessions(userId) {
  await db.transaction(async (trx) => {
    const user = await trx('users').where({ id: userId }).forUpdate().first();

    if (!user) return;

    await trx('users').where({ id: userId }).increment('token_version', 1);

    await trx('sessions')
      .where({ user_id: userId })
      .whereNull('revoked_at')
      .update({
        revoked_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      });
  });
}

module.exports = {
  createSession,
  refreshSession,
  revokeSession,
  revokeAllSessions,
};
