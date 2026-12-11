# Module 4 — Assignment and Scoring

## Implementation status

Core assignment, scoring and moderation functionality implemented.

## Implemented functionality

- Administrator-controlled assessor allocation.
- Assignment eligibility and duplicate protection.
- Assessor-specific assessment queues.
- Restricted access to assigned submissions.
- Temporary signed evidence download URLs.
- Independent primary and secondary reviews.
- Draft criterion scores and assessment feedback.
- Server-calculated weighted scores.
- Mandatory completion of all rubric criteria.
- Transactional assessment finalization.
- Database-level finalized score immutability.
- Deterministic second-review sampling.
- Consolidated assessment results.
- Administrator-controlled discrepancy moderation.

## Database tables

- assignments
- assessments
- assessment_scores
- assessment_moderations

## Assignment lifecycle

assigned -> in_progress -> completed

## Assessment lifecycle

draft -> finalized

Finalized assessments and their criterion scores cannot
be modified through the normal API or protected database
operations.

## Scoring formula

Overall percentage:

SUM(criterion score / criterion maximum score * criterion weight)

The backend calculates and rounds the result to two decimal
places using PostgreSQL numeric arithmetic.

## Provisional review policy

- Approximately 20 percent of submissions require a second review.
- Sampling is deterministic using the submission UUID.
- Primary and secondary assessors must be different users.
- Assessors cannot access each other's scores through the API.
- Single-review results use the primary score.
- Differences of up to 10 percentage points are averaged.
- Differences above 10 percentage points require moderation.
- Moderation requires an administrator and a written reason.

These policies require confirmation against the original
project specification.

## API endpoints

Base path: /api/v1

| Method | Endpoint                                          | Access            |
| ------ | ------------------------------------------------- | ----------------- |
| POST   | /assignments                                      | Admin             |
| GET    | /assignments                                      | Admin or assessor |
| GET    | /assignments/:assignmentId                        | Assigned assessor |
| GET    | /assignments/:assignmentId/files/:fileId/download | Assigned assessor |
| POST   | /assignments/:assignmentId/start                  | Assigned assessor |
| PUT    | /assignments/:assignmentId/scores                 | Assigned assessor |
| POST   | /assignments/:assignmentId/finalize               | Assigned assessor |
| GET    | /results/:submissionId                            | Admin             |
| POST   | /results/:submissionId/moderate                   | Admin             |

## Verification

92 automated tests passed before final documentation.

Dedicated integration tests cover:

- Assignment eligibility and permissions.
- Duplicate and independent assessor protection.
- Assessment ownership isolation.
- Criterion validation and score injection prevention.
- Incomplete assessment rejection.
- Weighted score calculation.
- Concurrent assessment finalization.
- Finalized score immutability.
- Independent secondary scoring.
- Administrator moderation.
- Deterministic sampling.
- Single-review results.
- Mandatory secondary reviews.
- Score averaging.
- Late optional secondary review rejection.

## Module 5 integration contract

Reports must use consolidated results from:

src/modules/scoring/results.service.js

Only results with status completed should be eligible for
final assessment report generation.

Reports must preserve the exact published task version,
rubric, final score and calculation method.

Candidate-facing reports must not expose unnecessary
assessor identities or internal moderation information.

## Outstanding release requirements

- Confirm original F04 requirements and review policies.
- Dedicated assessor evidence download authorization tests.
- Automatic secondary assessor allocation.
- Reassignment and assessor unavailability workflows.
- Persisted review policy versions and immutable result snapshots.
- Stronger database protection against late assignment changes.
- Full candidate identity anonymization where required.
- Administrator audit events.
- Complete OpenAPI response schemas.
- Production deployment and final security review.

No additional npm dependencies were introduced.
