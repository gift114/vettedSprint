# Module 6 — Sharing and Report Verification

## Implemented functionality

- Candidate-controlled report sharing.
- Cryptographically random 256-bit sharing tokens.
- SHA-256 token storage.
- Configurable sharing expiration.
- Candidate ownership enforcement.
- Sharing credential revocation.
- Employer access without account registration.
- Secure PDF download authorization.
- Minimal public report reference verification.
- Share access counters and timestamps.
- Public endpoint rate limiting.
- Sharing token log redaction.

## Database

Table: report_shares

## API endpoints

Base path: /api/v1

| Method | Endpoint                 | Access        |
| ------ | ------------------------ | ------------- |
| POST   | /sharing                 | Candidate     |
| GET    | /sharing                 | Candidate     |
| POST   | /sharing/:shareId/revoke | Candidate     |
| GET    | /employer/report         | X-Share-Token |
| GET    | /employer/download       | X-Share-Token |
| POST   | /verification/report     | Public        |

## Sharing policies

- Default expiration: seven days.
- Maximum expiration: 30 days.
- Maximum active shares: ten per report.
- Sharing token returned only at creation.
- Revoked credentials cannot be restored.
- Suspended candidates cannot provide employer access.
- Signed download URLs expire within five minutes
  and are bounded by the remaining share lifetime.

## Frontend integration

The candidate creates a share and receives the token.

The frontend must transmit the token using the
X-Share-Token header when accessing employer endpoints.

Tokens must not be logged or included in API query strings.

Public verification requires only the issued report reference.

## Outstanding release requirements

- Confirm original F07 requirements.
- Confirm employer disclosure and sharing policies.
- Distributed rate limiting for multi-instance deployment.
- Frontend sharing link and token handling.
- Explicit policy for shares after account reactivation.
- Additional share limit and rate-limit boundary tests.
- Audit logging integration.
- Production HTTPS and proxy configuration.

Employer access is possession-based. Recipient labels
do not authenticate employer identities.

Previously issued signed URLs remain usable until expiration.

Public verification confirms that a report reference exists.
It does not independently authenticate arbitrary PDF files.
