const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const request = require('supertest');

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '5433';
process.env.DB_NAME = 'skills_test';
process.env.DB_USER = 'skills_test';
process.env.DB_PASSWORD = 'test-only-password';
process.env.DB_SSL = 'false';

const AppError = require('../../src/utils/AppError');
const errorHandler = require('../../src/middleware/errorHandler');
const notFound = require('../../src/middleware/notFound');

const app = express();

app.get('/operational-error', (_req, _res) => {
  throw new AppError('Resource not found', 404, 'RESOURCE_NOT_FOUND');
});

app.get('/validation-error', (_req, _res) => {
  throw new AppError('Validation failed', 400, 'VALIDATION_ERROR', [
    { field: 'email' },
  ]);
});

app.get('/unexpected-error', (_req, _res) => {
  throw new Error('Sensitive database information');
});

app.get('/async-error', async (_req, _res) => {
  throw new Error('Sensitive asynchronous error');
});

app.get('/internal-app-error', (_req, _res) => {
  throw new AppError('Sensitive internal information', 500, 'DATABASE_FAILURE');
});

app.use(notFound);
app.use(errorHandler);

test('Operational errors preserve safe error information', async () => {
  const res = await request(app).get('/operational-error');

  assert.equal(res.status, 404);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, 'Resource not found');
  assert.equal(res.body.code, 'RESOURCE_NOT_FOUND');
});

test('Validation errors preserve structured details', async () => {
  const res = await request(app).get('/validation-error');

  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'VALIDATION_ERROR');
  assert.deepEqual(res.body.details, [{ field: 'email' }]);
});

test('Unexpected errors return a sanitized response', async () => {
  const res = await request(app).get('/unexpected-error');

  assert.equal(res.status, 500);
  assert.deepEqual(res.body, {
    success: false,
    message: 'Internal server error',
    code: 'INTERNAL_ERROR',
  });

  assert.ok(!res.text.includes('Sensitive database information'));
});

test('Asynchronous errors are handled safely', async () => {
  const res = await request(app).get('/async-error');

  assert.equal(res.status, 500);
  assert.equal(res.body.code, 'INTERNAL_ERROR');
  assert.ok(!res.text.includes('Sensitive asynchronous error'));
});

test('Internal AppError information is not exposed', async () => {
  const res = await request(app).get('/internal-app-error');

  assert.equal(res.status, 500);
  assert.equal(res.body.code, 'INTERNAL_ERROR');
  assert.ok(!res.text.includes('DATABASE_FAILURE'));
  assert.ok(!res.text.includes('Sensitive internal information'));
});

test('Unknown routes return standardized errors', async () => {
  const res = await request(app).get('/unknown');

  assert.equal(res.status, 404);
  assert.equal(res.body.success, false);
  assert.equal(res.body.code, 'ROUTE_NOT_FOUND');
});

test('Error handler delegates when headers are already sent', () => {
  const error = new Error('Response already started');
  let forwardedError;

  errorHandler(error, {}, { headersSent: true }, (err) => {
    forwardedError = err;
  });

  assert.equal(forwardedError, error);
});
