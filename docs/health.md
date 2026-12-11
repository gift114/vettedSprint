# Health and Readiness Monitoring

## Overview

The Skills Assessment Platform provides three health
monitoring endpoints for infrastructure monitoring,
deployment verification and application diagnostics.

## Endpoints

| Method | Endpoint      | Purpose                    |
| ------ | ------------- | -------------------------- |
| GET    | /health       | General application health |
| GET    | /health/live  | Application liveness       |
| GET    | /health/ready | Dependency readiness       |

All health endpoints are public and excluded from the
versioned API rate limiter.

Responses include Cache-Control: no-store.

## General Health

GET /health

Returns HTTP 200 when the application is responding.

Includes the service name, timestamp and process uptime.

## Liveness

GET /health/live

Returns HTTP 200 when the application process is responding.

The endpoint does not query PostgreSQL or ImageKit.

It should be used for container liveness monitoring.

## Readiness

GET /health/ready

Checks PostgreSQL and ImageKit concurrently.

Returns HTTP 200 when both dependencies are available.

Example:

{
"success": true,
"status": "ready",
"checks": {
"database": {
"status": "up"
},
"storage": {
"status": "up"
}
}
}

Returns HTTP 503 when either dependency is unavailable.

Dependency errors are sanitized before being returned.

## Dependency Checks

PostgreSQL:

- Executes SELECT 1.
- Query timeout: 2000 milliseconds.
- Readiness deadline: 3000 milliseconds.

ImageKit:

- Performs an authenticated asset listing request.
- Does not upload, download or delete files.
- SDK timeout: 5000 milliseconds.
- Readiness deadline: 5500 milliseconds.
- Automatic retries are disabled.

## Caching and Concurrency

Readiness results are cached internally for 30 seconds.

Both successful and unsuccessful results are cached.

Concurrent readiness requests share one in-flight check.

Caching reduces unnecessary dependency requests and
protects free-tier infrastructure resources.

The cache is maintained separately by each application
instance.

## Monitoring Recommendations

Use /health/live for liveness monitoring.

Use /health/ready for readiness monitoring.

Do not use dependency readiness failures alone to trigger
application restarts.

Configure readiness probe timeouts above the application
readiness deadline, allowing additional network overhead.

## Automated Testing

Health monitoring tests cover:

- General health responses.
- Liveness responses.
- Dependency availability and failure.
- HTTP 200 and HTTP 503 responses.
- Error sanitization.
- Cache reuse and expiration.
- Concurrent request protection.
- Dependency recovery.
- Deadline enforcement.

Run the complete test suite:

    npm test

## Known Limitations

- Cached dependency status may be stale for 30 seconds.
- Response deadlines do not guarantee cancellation of
  underlying dependency operations.
- ImageKit readiness verifies authenticated API access,
  not complete file delivery functionality.
- Application startup requires PostgreSQL connectivity.
- Production monitoring configuration remains pending.
- Production-only dependency audit remains pending.
