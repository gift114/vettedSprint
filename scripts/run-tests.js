const { spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');

const result = spawnSync(
  process.execPath,
  ['--test', ...process.argv.slice(2)],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'test',
      JWT_SECRET: randomBytes(64).toString('hex'),
      OTP_SECRET: randomBytes(64).toString('hex'),
      JWT_EXPIRES_IN: '15m',
      // Tests must never send real email.
      BREVO_API_KEY: '',
    },
  }
);

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
