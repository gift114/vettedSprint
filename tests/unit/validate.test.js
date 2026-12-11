const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const request = require('supertest');
const Joi = require('joi');

const validate = require('../../src/middleware/validate');

const app = express();

app.use(express.json());

const bodySchema = Joi.object({
  name: Joi.string().min(2).required(),
  email: Joi.string().email().required(),
});

const querySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
});

const paramsSchema = Joi.object({
  id: Joi.number().integer().positive().required(),
});

app.post('/users', validate(bodySchema), (req, res) => {
  res.json(req.validated.body);
});

app.get('/users', validate(querySchema, 'query'), (req, res) => {
  res.json(req.validated.query);
});

app.get('/users/:id', validate(paramsSchema, 'params'), (req, res) => {
  res.json(req.validated.params);
});

app.use((err, req, res, _next) => {
  res.status(err.statusCode || 500).json({
    success: false,
    code: err.code,
    details: err.details,
  });
});

test('Valid request body is accepted', async () => {
  const res = await request(app).post('/users').send({
    name: 'Test User',
    email: 'test@example.com',
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.name, 'Test User');
});

test('Invalid email is rejected', async () => {
  const res = await request(app).post('/users').send({
    name: 'Test User',
    email: 'invalid-email',
  });

  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'VALIDATION_ERROR');
});

test('Missing required fields are reported', async () => {
  const res = await request(app).post('/users').send({});

  assert.equal(res.status, 400);
  assert.equal(res.body.details.length, 2);
});

test('Unexpected fields are rejected', async () => {
  const res = await request(app).post('/users').send({
    name: 'Test User',
    email: 'test@example.com',
    role: 'admin',
  });

  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'VALIDATION_ERROR');
});

test('Query parameters are converted correctly', async () => {
  const res = await request(app).get('/users?page=2');

  assert.equal(res.status, 200);
  assert.equal(res.body.page, 2);
});

test('Invalid query parameters are rejected', async () => {
  const res = await request(app).get('/users?page=-1');

  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'VALIDATION_ERROR');
});

test('Route parameters are converted correctly', async () => {
  const res = await request(app).get('/users/10');

  assert.equal(res.status, 200);
  assert.equal(res.body.id, 10);
});

test('Invalid route parameters are rejected', async () => {
  const res = await request(app).get('/users/abc');

  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'VALIDATION_ERROR');
});

test('Invalid validation source is rejected', () => {
  assert.throws(() => validate(bodySchema, 'invalid'), TypeError);
});
