const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const db = require('../../config/database');
const otp = require('../../services/otp.service');
const emailService = require('../../services/email.service');
const AppError = require('../../utils/AppError');

function hashResetCode(userId, code) {
  return otp.hashCode(`password-reset:${userId}`, code);
}

function matchesCode(userId, code, storedHash) {
  return crypto.timingSafeEqual(
    Buffer.from(hashResetCode(userId, code), 'hex'),
    Buffer.from(storedHash, 'hex')
  );
}

async function forgotPassword(email) {
  const result = await db.transaction(async (trx) => {
    const user = await trx('users').where({ email }).forUpdate().first();

    if (!user || !user.is_active || !user.email_verified_at) {
      return null;
    }

    const existing = await trx('password_resets')
      .where({ user_id: user.id })
      .first();

    if (
      existing &&
      Date.now() - new Date(existing.last_sent_at).getTime() < otp.OTP_RESEND_MS
    ) {
      return null;
    }

    const code = otp.generateCode();
    const now = new Date();

    const record = {
      user_id: user.id,
      code_hash: hashResetCode(user.id, code),
      expires_at: new Date(now.getTime() + otp.OTP_EXPIRY_MS),
      last_sent_at: now,
      attempts: 0,
      consumed_at: null,
      updated_at: now,
    };

    await trx('password_resets')
      .insert(record)
      .onConflict('user_id')
      .merge(record);

    return { email: user.email, code };
  });

  if (result) {
    try {
      await emailService.sendEmail({
        to: result.email,
        subject: 'Reset your Skills Assessment password',
        text: [
          `Your password reset code is: ${result.code}`,
          '',
          'This code expires in 10 minutes.',
          'Do not share this code with anyone.',
          '',
          'If you did not request this reset, ignore this email.',
        ].join('\n'),
      });
    } catch {
      // Keep the public response independent of delivery status.
    }
  }
}

async function resetPassword(email, code, newPassword) {
  const passwordHash = await bcrypt.hash(newPassword, 12);

  const result = await db.transaction(async (trx) => {
    const user = await trx('users').where({ email }).forUpdate().first();

    if (!user || !user.is_active || !user.email_verified_at) {
      return false;
    }

    const record = await trx('password_resets')
      .where({ user_id: user.id })
      .forUpdate()
      .first();

    if (
      !record ||
      record.consumed_at ||
      new Date(record.expires_at).getTime() <= Date.now() ||
      record.attempts >= otp.OTP_MAX_ATTEMPTS
    ) {
      return false;
    }

    if (!matchesCode(user.id, code, record.code_hash)) {
      await trx('password_resets')
        .where({ id: record.id })
        .update({
          attempts: record.attempts + 1,
          updated_at: trx.fn.now(),
        });

      return false;
    }

    await trx('users')
      .where({ id: user.id })
      .update({
        password_hash: passwordHash,
        password_changed_at: trx.fn.now(),
        token_version: user.token_version + 1,
        updated_at: trx.fn.now(),
      });

    await trx('password_resets').where({ id: record.id }).update({
      consumed_at: trx.fn.now(),
      updated_at: trx.fn.now(),
    });

    return true;
  });

  if (!result) {
    throw new AppError(
      'Invalid or expired password reset code',
      400,
      'INVALID_RESET_CODE'
    );
  }
}

async function changePassword(userId, currentPassword, newPassword) {
  const passwordHash = await bcrypt.hash(newPassword, 12);

  await db.transaction(async (trx) => {
    const user = await trx('users').where({ id: userId }).forUpdate().first();

    if (
      !user ||
      !user.is_active ||
      !user.email_verified_at ||
      Buffer.byteLength(currentPassword, 'utf8') > 72 ||
      !(await bcrypt.compare(currentPassword, user.password_hash))
    ) {
      throw new AppError(
        'Invalid current password',
        401,
        'INVALID_CREDENTIALS'
      );
    }

    await trx('users')
      .where({ id: userId })
      .update({
        password_hash: passwordHash,
        password_changed_at: trx.fn.now(),
        token_version: user.token_version + 1,
        updated_at: trx.fn.now(),
      });

    await trx('password_resets').where({ user_id: userId }).del();
  });
}

module.exports = {
  forgotPassword,
  resetPassword,
  changePassword,
};
