const { test } = require('node:test');
const assert = require('node:assert/strict');
const AppError = require('../../src/utils/AppError');

test('AppError extends the native Error class', () => {
  const error = new AppError('Resource not found', 404);

  assert.ok(error instanceof Error);
  assert.ok(error instanceof AppError);
  assert.equal(error.name, 'AppError');
});

test('AppError preserves custom error properties', () => {
  const details = [{ field: 'email' }];

  const error = new AppError(
    'Validation failed',
    400,
    'VALIDATION_ERROR',
    details
  );

  assert.equal(error.message, 'Validation failed');
  assert.equal(error.statusCode, 400);
  assert.equal(error.code, 'VALIDATION_ERROR');
  assert.deepEqual(error.details, details);
  assert.equal(error.isOperational, true);
});

test('AppError provides default properties', () => {
  const error = new AppError('Unexpected error');

  assert.equal(error.statusCode, 500);
  assert.equal(error.code, 'INTERNAL_ERROR');
  assert.equal(error.details, null);
});

test('AppError rejects invalid HTTP status codes', () => {
  for (const status of [200, 399, 600, 404.5, '404']) {
    assert.throws(() => new AppError('Invalid status', status), TypeError);
  }
});

test('AppError accepts valid HTTP error boundaries', () => {
  assert.equal(new AppError('Error', 400).statusCode, 400);
  assert.equal(new AppError('Error', 599).statusCode, 599);
});

test('AppError captures a stack trace', () => {
  const error = new AppError('Test error');

  assert.equal(typeof error.stack, 'string');
  assert.ok(error.stack.includes('Test error'));
});
