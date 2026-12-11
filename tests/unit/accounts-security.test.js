const { test } = require('node:test');
const assert = require('node:assert/strict');

const authorize = require('../../src/middleware/authorize');
const {
  registerSchema,
  loginSchema,
} = require('../../src/modules/accounts/accounts.validation');

const validAccount = {
  full_name: 'Test Candidate',
  email: 'candidate@example.com',
  password: 'SecurePassword2026!',
};

test('Registration accepts valid candidate data', () => {
  const { error } = registerSchema.validate(validAccount);
  assert.equal(error, undefined);
});

test('Registration rejects administrator role injection', () => {
  const { error } = registerSchema.validate({
    ...validAccount,
    role: 'admin',
  });
  assert.ok(error);
});

test('Registration rejects assessor role injection', () => {
  const { error } = registerSchema.validate({
    ...validAccount,
    role: 'assessor',
  });
  assert.ok(error);
});

test('Registration rejects weak passwords', () => {
  const { error } = registerSchema.validate({
    ...validAccount,
    password: 'weak',
  });
  assert.ok(error);
});

test('Registration rejects invalid email addresses', () => {
  const { error } = registerSchema.validate({
    ...validAccount,
    email: 'invalid-email',
  });
  assert.ok(error);
});

test('Registration normalizes email addresses', () => {
  const { value, error } = registerSchema.validate({
    ...validAccount,
    email: ' CANDIDATE@EXAMPLE.COM ',
  });

  assert.equal(error, undefined);
  assert.equal(value.email, 'candidate@example.com');
});

test('Registration rejects passwords exceeding bcrypt byte limit', () => {
  const { error } = registerSchema.validate({
    ...validAccount,
    password: 'é'.repeat(40),
  });
  assert.ok(error);
});

test('Registration rejects account status injection', () => {
  const { error } = registerSchema.validate({
    ...validAccount,
    is_active: false,
  });
  assert.ok(error);
});

test('Login rejects missing passwords', () => {
  const { error } = loginSchema.validate({
    email: validAccount.email,
  });
  assert.ok(error);
});

test('Authorization permits administrators', () => {
  const middleware = authorize('admin');
  let result = 'not-called';

  middleware({ user: { role: 'admin' } }, {}, (error) => {
    result = error;
  });

  assert.equal(result, undefined);
});

test('Authorization rejects unauthorized candidates', () => {
  const middleware = authorize('admin');
  let result;

  middleware({ user: { role: 'candidate' } }, {}, (error) => {
    result = error;
  });

  assert.equal(result.statusCode, 403);
});

test('Authorization rejects unauthenticated requests', () => {
  const middleware = authorize('admin');
  let result;

  middleware({}, {}, (error) => {
    result = error;
  });

  assert.equal(result.statusCode, 401);
});

test('Authorization supports multiple permitted roles', () => {
  const middleware = authorize('admin', 'assessor');
  let result = 'not-called';

  middleware({ user: { role: 'assessor' } }, {}, (error) => {
    result = error;
  });

  assert.equal(result, undefined);
});
