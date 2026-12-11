const crypto = require('node:crypto');

const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_RESEND_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function generateCode() {
  return crypto.randomInt(0, 1000000).toString().padStart(6, '0');
}

function hashCode(userId, code) {
  const secret = process.env.OTP_SECRET;

  if (!secret || secret.length < 64) {
    throw new Error('Invalid OTP secret configuration');
  }

  return crypto
    .createHmac('sha256', secret)
    .update(`${userId}:${code}`)
    .digest('hex');
}

function verifyCode(userId, code, storedHash) {
  if (!/^\d{6}$/.test(code)) {
    return false;
  }

  if (!/^[a-f0-9]{64}$/.test(storedHash)) {
    return false;
  }

  const expected = Buffer.from(storedHash, 'hex');
  const actual = Buffer.from(hashCode(userId, code), 'hex');

  return crypto.timingSafeEqual(expected, actual);
}

module.exports = {
  generateCode,
  hashCode,
  verifyCode,
  OTP_EXPIRY_MS,
  OTP_RESEND_MS,
  OTP_MAX_ATTEMPTS,
};
