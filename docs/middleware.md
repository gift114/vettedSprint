# Shared Middleware and Utilities

## Purpose

All application modules should use the shared middleware
and utilities to maintain consistent request validation,
error handling, security and API responses.

## Components

| Component         | Location                       |
| ----------------- | ------------------------------ |
| AppError          | src/utils/AppError.js          |
| API responses     | src/utils/apiResponse.js       |
| Error handler     | src/middleware/errorHandler.js |
| Not-found handler | src/middleware/notFound.js     |
| Validation        | src/middleware/validate.js     |
| Rate limiter      | src/middleware/rateLimiter.js  |

## Standard success response

{
"success": true,
"message": "Success",
"data": {}
}

Use successResponse() for new application endpoints.

Optional pagination information can be provided using
the meta property.

## Standard error response

{
"success": false,
"message": "Validation failed",
"code": "VALIDATION_ERROR"
}

Optional structured details can be included.

## Operational errors

Use AppError for expected application errors.

Example:

throw new AppError(
'Resource not found',
404,
'RESOURCE_NOT_FOUND'
);

Never include credentials or sensitive internal
information in operational error messages.

Unexpected internal errors return generic HTTP 500
responses.

## Request validation

Use Joi schemas with the shared validate middleware.

Supported validation sources:

- body
- query
- params

Access validated values through:

- req.validated.body
- req.validated.query
- req.validated.params

Do not use unvalidated input for business operations.

## Rate limiting

Default configuration:

- 100 requests per IP address
- 15-minute window
- HTTP 429 when the limit is exceeded
- Standard rate limit headers
- Retry-After header

Environment variables:

- RATE_LIMIT_MAX
- RATE_LIMIT_WINDOW_MS

Rate limiting applies to /api/v1 routes before
request body parsing.

The current implementation uses an in-memory store.

## Automated testing

Run all tests using:

npm test

Current verified test count: 37, including one parent test.

Tests do not require live PostgreSQL or ImageKit services.

## Outstanding considerations

- Configure trusted proxies for the hosting environment.
- Add distributed rate limiting if scaling horizontally.
- Test rate limit counter expiration.
- Add stricter limits for authentication endpoints.
- Expand HTTP parser error coverage.
- Retry the production dependency security audit.
