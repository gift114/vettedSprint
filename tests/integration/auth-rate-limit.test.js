const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const request = require('supertest');

const authRateLimiter = require('../../src/middleware/authRateLimiter');

test('Repeated authentication failures trigger HTTP 429', async () => {
  const app = express();

  app.post('/login', authRateLimiter, (req, res) => {
    res.status(401).json({
      success: false,
    });
  });

  for (let attempt = 1; attempt <= 5; attempt++) {
    const response = await request(app).post('/login');
    assert.equal(response.status, 401);
  }

  const blocked = await request(app).post('/login');

  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.code, 'AUTH_RATE_LIMIT_EXCEEDED');
});
