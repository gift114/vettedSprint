const bcrypt = require('bcrypt');
const sessionService = require('./session.service');
const crypto = require('node:crypto');

const repository = require('./accounts.repository');
const db = require('../../config/database');
const verification = require('./verification.service');
const AppError = require('../../utils/AppError');

const dummyHash = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), 12);

async function register(data) {
  const passwordHash = await bcrypt.hash(data.password, 12);

  try {
    const result = await db.transaction(async (trx) => {
      const user = await repository.createUser(
        {
          full_name: data.full_name,
          email: data.email,
          password_hash: passwordHash,
          role: 'candidate',
          is_active: true,
        },
        trx
      );

      const code = await verification.issueCode(trx, user);

      return { user, code };
    });

    const emailSent = await verification.deliverCode(
      result.user.email,
      result.code
    );

    return {
      ...result.user,
      verification_required: true,
      verification_email_sent: emailSent,
    };
  } catch (error) {
    if (error.code === '23505') {
      throw new AppError(
        'Email is already registered',
        409,
        'EMAIL_ALREADY_REGISTERED'
      );
    }
    throw error;
  }
}

async function login(data) {
  const user = await repository.findByEmail(data.email);

  const validLength = Buffer.byteLength(data.password, 'utf8') <= 72;

  const validPassword = await bcrypt.compare(
    validLength ? data.password : 'invalid-password',
    user ? user.password_hash : dummyHash
  );

  if (!user || !validLength || !validPassword || !user.is_active) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.email_verified_at) {
    throw new AppError(
      'Verify your email before logging in',
      403,
      'EMAIL_NOT_VERIFIED'
    );
  }

  const updated = await repository.updateLastLogin(user.id, user.token_version);

  if (!updated) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const tokens = await sessionService.createSession(
    user.id,
    user.token_version
  );

  return {
    ...tokens,
    user: await repository.findById(user.id),
  };
}

module.exports = { register, login };
