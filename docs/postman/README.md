# Skills Assessment Platform - Postman Guide

## Getting Started

1. Import skills-assessment.postman_collection.json into Postman.
2. Import local.postman_environment.json.
3. Select the Skills Assessment - Local environment.
4. Start the backend using npm run dev.
5. Send GET /health to confirm availability.

## Environment Variables

- baseUrl: Backend server URL.
- accessToken: JWT returned after successful login.
- refreshToken: Refresh token returned after login.
- shareToken: Employer report-sharing token.
- Resource IDs: Replace with IDs returned by API operations.
- id: User ID for administrator account management.

## Authentication

Register a candidate account, verify the email using
the OTP and original registration password, then log in.

Copy the returned access token and refresh token into
the corresponding Postman environment variables.

Use the appropriate candidate, assessor or administrator
account for role-restricted operations.

## File Uploads

Submission evidence uses a raw binary request body.

Supported formats: PDF, PNG and JPEG.
Maximum file size: 5 MiB.

Set Content-Type to the appropriate MIME type and
provide the X-File-Name header.

## Deployment

Replace baseUrl with the deployed HTTPS backend URL
when testing the hosted API.

## Security

Never commit real credentials, passwords or tokens.
Generated request examples contain placeholders that
must be replaced with valid test data.

## API Documentation

Swagger UI: /api/docs
OpenAPI specification: /api/docs.json
