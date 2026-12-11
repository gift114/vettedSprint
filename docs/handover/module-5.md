# Module 5 — Assessment Reports and PDF Generation

## Implementation status

Core report issuance, PDF generation and private download
functionality implemented and tested.

## Implemented functionality

- Administrator-controlled report issuance.
- Completed assessment result eligibility.
- Unique assessment report references.
- Immutable assessment result snapshots.
- Candidate-specific report access.
- Administrator report listing and retrieval.
- Published task and rubric version preservation.
- Criterion scores and assessment feedback.
- PDF generation using PDFKit.
- Private ImageKit storage.
- SHA-256 file integrity checks.
- Temporary signed download URLs.
- Concurrent duplicate issuance protection.
- Idempotent PDF generation.

## Database tables

- reports
- report_files

## API endpoints

Base path: /api/v1

| Method | Endpoint                    | Access         |
| ------ | --------------------------- | -------------- |
| POST   | /reports                    | Admin          |
| GET    | /reports                    | Admin or owner |
| GET    | /reports/:reportId          | Admin or owner |
| POST   | /reports/:reportId/pdf      | Admin          |
| GET    | /reports/:reportId/download | Admin or owner |

## Report lifecycle

Completed assessment result
-> Immutable report issuance
-> PDF generation
-> Private storage
-> Authorized temporary download

## Security

- Candidates can only access their own reports.
- Assessors cannot access report endpoints.
- Issued report snapshots cannot be updated or deleted
  through protected database operations.
- Duplicate report issuance is prevented.
- Storage identifiers are excluded from public metadata.
- Signed download URLs expire after 300 seconds.
- Report responses use Cache-Control: no-store.
- Assessor identities are excluded from report snapshots.
- Internal moderation reasons are not disclosed.

## Verification

93 automated tests passed, with zero failures or skips.

Dedicated report integration tests verify:

- Report issuance permissions.
- Incomplete assessment rejection.
- Immutable report snapshots.
- Concurrent issuance protection.
- Candidate ownership.
- Database-level report immutability.
- PDF generation.
- SHA-256 checksum.
- Concurrent PDF generation.
- Download authorization.
- PDF availability tracking.

Live ImageKit verification confirmed:

- Actual PDF generation.
- Private PDF upload.
- Unsigned access denied.
- Signed download successful.
- Downloaded PDF checksum matches.
- Temporary remote PDF removed.

The automated integration tests mock remote storage.
Live storage was verified separately.

## Module 6 integration contract

Sharing and verification must use issued report records.

- Report references identify immutable report snapshots.
- Public verification must expose minimal information.
- Report references alone must not authorize private access.
- Employer sharing must require candidate authorization.
- Sharing credentials must support expiration and revocation.
- Private storage paths must not be publicly exposed.

## Dependencies

PDFKit added for server-side PDF generation.

Existing PostgreSQL and ImageKit infrastructure reused.

## Outstanding release requirements

- Confirm original F05 and F06 requirements.
- Confirm report disclosure and correction policies.
- Full Unicode PDF font support.
- Visual PDF inspection.
- PDF recovery and regeneration after storage loss.
- Persistent storage cleanup and retry mechanisms.
- Bound remote upload duration and concurrency.
- Stronger database-level result eligibility validation.
- Complete OpenAPI response schemas.
- Audit logging.
- Production deployment and security review.

The SHA-256 checksum is an integrity fingerprint,
not a cryptographic digital signature.

Signed URLs remain usable until expiration even after
the recipient loses application access.
