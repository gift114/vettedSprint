const jwt = require('jsonwebtoken');
const db = require('../config/database');
const auth = require('../config/auth');
const AppError = require('../utils/AppError');
const repository = require('../modules/accounts/accounts.repository');

async function authenticate(req, res, next) {
  const header = req.get('authorization') || '';
  const match = /^Bearer ([^\s]+)$/i.exec(header);

  if (!match) {
    return next(
      new AppError('Authentication required', 401, 'AUTHENTICATION_REQUIRED')
    );
  }

  let payload;

  try {
    payload = jwt.verify(match[1], auth.secret, {
      algorithms: [auth.algorithm],
      issuer: auth.issuer,
      audience: auth.audience,
    });

    if (
      typeof payload.sub !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        payload.sub
      ) ||
      typeof payload.exp !== 'number'
    ) {
      throw new Error('Invalid token claims');
    }
  } catch {
    return next(
      new AppError(
        'Invalid or expired access token',
        401,
        'INVALID_ACCESS_TOKEN'
      )
    );
  }

  const user = await repository.findAuthenticationState(payload.sub);

  if (!user || !user.is_active || !user.email_verified_at) {
    return next(
      new AppError('Account unavailable', 401, 'ACCOUNT_UNAVAILABLE')
    );
  }

  if (!Number.isInteger(payload.ver) || payload.ver !== user.token_version) {
    return next(
      new AppError(
        'Session expired. Please log in again.',
        401,
        'SESSION_REVOKED'
      )
    );
  }

  if (
    typeof payload.sid !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      payload.sid
    )
  ) {
    return next(new AppError('Invalid session', 401, 'INVALID_SESSION'));
  }

  const session = await db('sessions')
    .where({
      id: payload.sid,
      user_id: user.id,
      token_version: payload.ver,
    })
    .whereNull('revoked_at')
    .where('expires_at', '>', db.fn.now())
    .first('id');

  if (!session) {
    return next(
      new AppError('Session expired or revoked', 401, 'SESSION_REVOKED')
    );
  }

  req.sessionId = session.id;

  delete user.token_version;

  req.user = user;
  return next();
}

module.exports = authenticate;
