# API Documentation

## Overview

The Skills Assessment Platform uses OpenAPI 3.0.3
and Swagger UI for interactive API documentation.

## Documentation Endpoints

| Endpoint       | Purpose                    |
| -------------- | -------------------------- |
| /api/docs/     | Interactive Swagger UI     |
| /api/docs.json | OpenAPI JSON specification |

## Local Access

Start the backend:

    npm run dev

Open Swagger UI:

    http://localhost:5000/api/docs/

## Source Files

- src/docs/openapi.json
- src/routes/docs.js
- tests/integration/docs.test.js

## Current API Endpoints

- GET /
- GET /api/v1
- GET /health
- GET /health/live
- GET /health/ready

## Developer Responsibilities

Every developer implementing a new module must:

1. Document new endpoints in src/docs/openapi.json.
2. Define request parameters and request bodies.
3. Document successful and unsuccessful responses.
4. Define authentication requirements where applicable.
5. Reuse existing schemas where appropriate.
6. Provide safe example request and response data.
7. Add automated tests for new functionality.
8. Verify documentation before submitting changes.

## Security

- Existing Helmet security headers remain enabled.
- Swagger assets are served locally.
- Persistent authorization is disabled.
- External Swagger validation is disabled.
- Documentation is currently publicly accessible.
- Documentation endpoints are outside the API rate limiter.
- Credentials and sensitive data must never appear in examples.

## Testing

Run documentation tests:

    node --test tests/integration/docs.test.js

Run the complete test suite:

    npm test

## Deployment

The OpenAPI specification uses a relative server URL.

After deployment, Swagger will be accessible through
the hosted backend URL followed by /api/docs/.

## Known Limitations

- OpenAPI documentation is maintained manually.
- Automated tests do not provide full OpenAPI validation.
- Public documentation access must be reviewed before
  production release.
- Cloud deployment remains pending.
