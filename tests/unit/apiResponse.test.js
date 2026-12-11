const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  successResponse,
  errorResponse,
} = require('../../src/utils/apiResponse');

function mockResponse() {
  return {
    statusCode: null,
    body: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('Success response uses default properties', () => {
  const res = mockResponse();

  successResponse(res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    success: true,
    message: 'Success',
  });
});

test('Success response supports custom status and data', () => {
  const res = mockResponse();

  successResponse(res, {
    statusCode: 201,
    message: 'Resource created',
    data: { id: 1 },
  });

  assert.equal(res.statusCode, 201);
  assert.deepEqual(res.body, {
    success: true,
    message: 'Resource created',
    data: { id: 1 },
  });
});

test('Success response supports pagination metadata', () => {
  const res = mockResponse();

  successResponse(res, {
    data: [],
    meta: {
      page: 1,
      total: 0,
    },
  });

  assert.deepEqual(res.body.data, []);
  assert.deepEqual(res.body.meta, {
    page: 1,
    total: 0,
  });
});

test('Error response uses safe default properties', () => {
  const res = mockResponse();

  errorResponse(res);

  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.body, {
    success: false,
    message: 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
});

test('Error response supports custom error details', () => {
  const res = mockResponse();
  const details = [{ field: 'email' }];

  errorResponse(res, {
    statusCode: 400,
    message: 'Validation failed',
    code: 'VALIDATION_ERROR',
    details,
  });

  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, {
    success: false,
    message: 'Validation failed',
    code: 'VALIDATION_ERROR',
    details,
  });
});

test('Error response omits null details', () => {
  const res = mockResponse();

  errorResponse(res, {
    statusCode: 404,
    message: 'Resource not found',
    code: 'NOT_FOUND',
    details: null,
  });

  assert.equal(res.statusCode, 404);
  assert.equal(Object.hasOwn(res.body, 'details'), false);
});
