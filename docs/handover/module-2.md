# Module 2 — Tasks and Rubrics

## Scope

Task authoring, version management, weighted scoring rubrics,
publication and role-based access control.

## Implemented functionality

- Administrator-only task creation and draft editing.
- Task ownership and publisher references.
- Sequential task version numbering.
- One scoring rubric per task version.
- Between 1 and 50 scoring criteria per rubric.
- Criterion weights must total exactly 100%.
- Positive integer maximum scores.
- Transactional rubric replacement.
- Mandatory valid rubric before publication.
- Published task versions and rubrics are immutable.
- PostgreSQL triggers enforce publication protection.
- Candidates and assessors cannot retrieve draft tasks.
- Candidates cannot retrieve scoring rubrics.
- Existing published versions remain accessible when new drafts exist.

## Database tables

- tasks
- task_versions
- rubrics
- rubric_criteria

Ownership references the users table from Module 1.

## API endpoints

Base URL: /api/v1/tasks

| Method | Path                                 | Access          |
| ------ | ------------------------------------ | --------------- |
| POST   | /                                    | Admin           |
| GET    | /                                    | Authenticated   |
| GET    | /:taskId                             | Authenticated   |
| POST   | /:taskId/versions                    | Admin           |
| PATCH  | /:taskId/versions/:versionId         | Admin           |
| PUT    | /:taskId/versions/:versionId/rubric  | Admin           |
| GET    | /:taskId/versions/:versionId/rubric  | Admin, assessor |
| POST   | /:taskId/versions/:versionId/publish | Admin           |

All endpoints require a valid bearer access token.

## Integration contract for Module 3

Submissions should reference:

- users.id for candidate identity.
- task_versions.id for the exact published assessment version.

Submission creation must reject unpublished task versions.

The candidate identity must come from authenticated req.user.id,
not from a client-supplied user identifier.

Scoring must use the rubric attached to the submitted task version.

## Testing

Run:

    LOG_LEVEL=silent npm run test:db

Integration tests cover authentication, authorization, ownership,
draft visibility, rubric validation, publication, immutability
and concurrent version creation.

The concurrent rubric editing and publication test must also pass.

## API documentation

Swagger UI: /api/docs

OpenAPI JSON: /api/docs.json

## Outstanding release requirements

- Confirm implementation against the original F01 and F03 requirements.
- Confirm proposed role permissions with project stakeholders.
- Review nullable ownership fields and legacy record handling.
- Introduce disposable databases for immutable integration test fixtures.
- Complete OpenAPI response schemas and specification validation.
- Verify database protections under additional concurrency scenarios.
- Obtain a successful fresh npm security audit.
- Confirm GitHub Actions and production deployment.

The local npm audit endpoint returned an error.
No new dependencies were introduced by Module 2.
