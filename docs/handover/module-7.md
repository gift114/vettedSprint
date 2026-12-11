# Module 7 — Audit Logs and Pilot Metrics

## Implemented

- Append-only PostgreSQL audit records.
- Database protection against update, deletion and truncation.
- Centralized API audit event mapping.
- Successful, failed and denied request tracking.
- Restricted audit metadata.
- Administrator-only audit filtering and pagination.
- Administrator-only platform metrics.
- Swagger documentation.
- Dedicated integration tests.

## API endpoints

| Method | Endpoint                | Access        |
| ------ | ----------------------- | ------------- |
| GET    | /api/v1/audit           | Administrator |
| GET    | /api/v1/metrics/summary | Administrator |

## Metrics

- Account counts and active accounts.
- Tasks and publication status.
- Submission finalization rate.
- Primary and secondary review completion.
- Sampled review completion and moderation.
- Report issuance and PDF generation.
- Average final score.
- Average submission-to-report turnaround.
- Sharing status and successful access requests.
- Audit event outcomes.

## Security

Audit metadata is restricted to approved fields.
Passwords, OTPs, authentication tokens, sharing credentials
and raw assessment evidence must not be persisted in audit logs.

## Limitations and release considerations

- Audit middleware uses asynchronous best-effort persistence.
- Critical mutations still require transactional audit integration.
- Requests rejected before the audit middleware are not recorded.
- Some anonymous events lack verified actor attribution.
- Audit retention and archival policies remain undefined.
- Metrics are lifetime aggregates, not date-filtered pilot cohorts.
- Active sharing counts do not exclude suspended account owners.
- Secondary-review metrics depend on the current sampling policy.
- Successful sharing requests do not represent unique employers.
- Test fixtures accumulate in the isolated test database.
- Original F11 requirements require confirmation.
- Production deployment and final security review remain pending.

## Dependencies

No additional npm dependencies or paid services introduced.
