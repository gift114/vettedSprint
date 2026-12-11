# Module 1 — Accounts and Access Control

## Implementation status

Core implementation completed and locally tested.
Production release and pull request approval remain pending.

## Features

- Candidate registration and bcrypt password hashing.
- Administrator and assessor provisioning through a restricted CLI.
- Email verification using six-digit OTP codes.
- OTP expiration, resend cooldown and attempt limits.
- Password recovery and authenticated password changes.
- JWT authentication and role-based access control.
- Access tokens and rotating refresh tokens.
- Hashed refresh token storage and replay detection.
- Single-device and all-device logout.
- Account suspension and reactivation.
- Administrator-only account listing and filtering.

## API endpoints

All endpoints use the prefix /api/v1/accounts.

| Method | Endpoint          | Access        |
| ------ | ----------------- | ------------- |
| POST   | /register         | Public        |
| POST   | /verify-email     | Public        |
| POST   | /resend-otp       | Public        |
| POST   | /login            | Public        |
| POST   | /forgot-password  | Public        |
| POST   | /reset-password   | Public        |
| POST   | /refresh          | Refresh token |
| GET    | /profile          | Authenticated |
| POST   | /change-password  | Authenticated |
| POST   | /logout           | Authenticated |
| POST   | /logout-all       | Authenticated |
| GET    | /users            | Administrator |
| GET    | /users/:id        | Administrator |
| PATCH  | /users/:id/status | Administrator |

## Database tables

- users
- email_verifications
- password_resets
- sessions
- refresh_token_history

## Security configuration

- bcrypt cost: 12.
- Default access token lifetime: 15 minutes.
- Fixed refresh session lifetime: 7 days.
- OTP lifetime: 10 minutes.
- OTP resend cooldown: 60 seconds.
- Maximum OTP attempts: 5 per issued code.
- Password changes invalidate previous sessions.
- Refresh token replay revokes the affected session.
- Administrators cannot suspend administrator accounts.

## Integration contract

Other modules should use authenticate and authorize middleware.
Authenticated user information is available through req.user.
User identifiers are PostgreSQL UUIDs.

Frontend clients must serialize refresh requests.
Refresh tokens must not be written to application logs.
Production browser token storage must be agreed before deployment.

## Local verification

Use the isolated accounts database:

    DB_NAME=skills_assessment_accounts npm run db:migrate
    npm run test:db

Last verified result: 88 passing tests, zero failures and zero skipped.

## Privileged account provisioning

Use npm run account:create with the following environment variables:

- ACCOUNT_NAME
- ACCOUNT_EMAIL
- ACCOUNT_PASSWORD
- ACCOUNT_ROLE

Never commit passwords or SMTP credentials.

## Documentation

Swagger UI: /api/docs
OpenAPI JSON: /api/docs.json

## Outstanding release requirements

- Confirm implementation against the original F08 specification.
- Address account pre-registration and verification binding risks.
- Validate SMTP and OTP configuration for production.
- Agree secure frontend refresh token storage.
- Verify concurrent refresh and additional password recovery edge cases.
- Implement persistent account-level throttling where required.
- Configure trusted reverse proxies and HTTPS.
- Establish expired-session and token-history cleanup.
- Integrate administrative audit events in the audit module.
- Expand OpenAPI response schemas.
- Complete production deployment and peer review.

Gmail SMTP is a temporary development and pilot email provider.
