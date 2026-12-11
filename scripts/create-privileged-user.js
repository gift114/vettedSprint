const bcrypt = require('bcrypt');
const Joi = require('joi');
const db = require('../src/config/database');
const repository = require('../src/modules/accounts/accounts.repository');

const verification = require('../src/modules/accounts/verification.service');

const schema = Joi.object({
  full_name: Joi.string().trim().min(2).max(150).required(),
  email: Joi.string().trim().lowercase().email().max(254).required(),
  password: Joi.string().min(12).max(72).required(),
  role: Joi.string().valid('admin', 'assessor').required(),
});

async function main() {
  const { value, error } = schema.validate({
    full_name: process.env.ACCOUNT_NAME,
    email: process.env.ACCOUNT_EMAIL,
    password: process.env.ACCOUNT_PASSWORD,
    role: process.env.ACCOUNT_ROLE,
  });

  if (error) {
    throw new Error('Invalid account provisioning parameters.');
  }

  if (Buffer.byteLength(value.password, 'utf8') > 72) {
    throw new Error('Password exceeds bcrypt byte limit.');
  }

  const passwordHash = await bcrypt.hash(value.password, 12);

  const result = await db.transaction(async (trx) => {
    const user = await repository.createUser(
      {
        full_name: value.full_name,
        email: value.email,
        password_hash: passwordHash,
        role: value.role,
        is_active: true,
      },
      trx
    );

    const code = await verification.issueCode(trx, user);

    return { user, code };
  });

  const user = result.user;

  const emailSent = await verification.deliverCode(user.email, result.code);

  console.log('Email verification required.');
  console.log('Verification email sent:', emailSent);

  if (!emailSent) {
    console.log('Use the resend OTP endpoint after 60 seconds.');
  }

  console.log('Privileged account created successfully.');
  console.log({
    id: user.id,
    email: user.email,
    role: user.role,
  });
}

main()
  .catch((error) => {
    console.error(
      error.code === '23505'
        ? 'Email is already registered.'
        : 'Account provisioning failed.'
    );
    process.exitCode = 1;
  })
  .finally(() => db.destroy());
