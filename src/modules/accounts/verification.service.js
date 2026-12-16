const bcrypt = require('bcrypt');
const db = require('../../config/database');
const otp = require('../../services/otp.service');
const emailService = require('../../services/email.service');
const logger = require('../../config/logger');
const AppError = require('../../utils/AppError');

async function issueCode(trx, user) {
  const now = new Date();
  const code = otp.generateCode();

  const record = {
    user_id: user.id,
    code_hash: otp.hashCode(user.id, code),
    expires_at: new Date(now.getTime() + otp.OTP_EXPIRY_MS),
    last_sent_at: now,
    attempts: 0,
    consumed_at: null,
    updated_at: now,
  };

  await trx('email_verifications')
    .insert(record)
    .onConflict('user_id')
    .merge(record);

  return code;
}

async function deliverCode(email, code) {
  try {
    await emailService.sendVerificationCode(email, code);
    return true;
  } catch (error) {
    logger.warn(
      {
        errorName: error.name,
        errorCode: error.code,
        responseCode: error.responseCode,
      },
      'Verification email delivery failed'
    );
    return false;
  }
}

async function resend(email) {
  const result = await db.transaction(async (trx) => {
    const user = await trx('users').where({ email }).forUpdate().first();

    if (!user || !user.is_active || user.email_verified_at) {
      return null;
    }

    const existing = await trx('email_verifications')
      .where({ user_id: user.id })
      .first();

    if (
      existing &&
      Date.now() - new Date(existing.last_sent_at).getTime() < otp.OTP_RESEND_MS
    ) {
      return null;
    }

    return {
      email: user.email,
      code: await issueCode(trx, user),
    };
  });

  if (result) {
    await deliverCode(result.email, result.code);
  }
}

async function verify(email, code, password) {
  const result = await db.transaction(async (trx) => {
    const user = await trx('users').where({ email }).forUpdate().first();

    if (!user || !user.is_active || user.email_verified_at) {
      return 'invalid';
    }

    const record = await trx('email_verifications')
      .where({ user_id: user.id })
      .forUpdate()
      .first();

    if (
      !record ||
      record.consumed_at ||
      new Date(record.expires_at).getTime() <= Date.now() ||
      record.attempts >= otp.OTP_MAX_ATTEMPTS
    ) {
      return 'invalid';
    }

    if (
      !otp.verifyCode(user.id, code, record.code_hash) ||
      typeof password !== 'string' ||
      Buffer.byteLength(password, 'utf8') > 72 ||
      !(await bcrypt.compare(password, user.password_hash))
    ) {
      await trx('email_verifications')
        .where({ id: record.id })
        .update({
          attempts: record.attempts + 1,
          updated_at: trx.fn.now(),
        });

      return 'invalid';
    }

    await trx('email_verifications').where({ id: record.id }).update({
      consumed_at: trx.fn.now(),
      updated_at: trx.fn.now(),
    });

    await trx('users').where({ id: user.id }).update({
      email_verified_at: trx.fn.now(),
      updated_at: trx.fn.now(),
    });

    return 'verified';
  });

  if (result !== 'verified') {
    throw new AppError(
      'Invalid or expired verification code',
      400,
      'INVALID_VERIFICATION_CODE'
    );
  }
}

module.exports = {
  issueCode,
  deliverCode,
  resend,
  verify,
};
