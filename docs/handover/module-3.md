# Module 3 — Submissions and Evidence

## Implemented functionality

- Candidate-only submission creation.
- Published assessment version validation.
- One submission per candidate per task version.
- Draft creation, editing, listing and retrieval.
- Candidate ownership isolation.
- Private ImageKit evidence uploads.
- Temporary signed download URLs.
- HTTPS supporting links.
- Draft evidence removal.
- Empty submission rejection.
- Concurrent finalization protection.
- Database-level submission and evidence immutability.

## Database tables

- submissions
- submission_files
- submission_links

## Submission lifecycle

draft -> submitted

Submitted assessment content and evidence cannot be modified.

## Evidence limits

- Maximum five files per submission.
- Maximum 5 MiB per file.
- PDF, PNG and JPEG only.
- Maximum ten supporting links.
- HTTPS links without embedded credentials.
- Signed download URLs expire after 300 seconds.

## API endpoints

Base URL: /api/v1/submissions

| Method | Path                                  | Purpose              |
| ------ | ------------------------------------- | -------------------- |
| POST   | /                                     | Create draft         |
| GET    | /                                     | List own submissions |
| GET    | /:submissionId                        | Retrieve submission  |
| PATCH  | /:submissionId                        | Update draft         |
| POST   | /:submissionId/files                  | Upload evidence      |
| GET    | /:submissionId/files/:fileId/download | Signed download      |
| DELETE | /:submissionId/files/:fileId          | Remove file          |
| POST   | /:submissionId/links                  | Add link             |
| DELETE | /:submissionId/links/:linkId          | Remove link          |
| POST   | /:submissionId/finalize               | Finalize submission  |

All endpoints require candidate authentication.

## Frontend integration

Uploads use raw binary request bodies.

Required headers:

- Authorization: Bearer ACCESS_TOKEN
- Content-Type: application/pdf, image/png or image/jpeg
- X-File-Name: evidence.pdf

Do not use multipart/form-data for the current upload endpoint.

Use the returned signed URL to retrieve evidence.
Do not persist signed URLs as permanent file references.

## Module 4 integration contract

Assignments must reference finalized submissions.

Scoring must use the rubric associated with the exact
task_version_id stored on the submission.

Assessor evidence access must be restricted to authorized
assignments. Candidate endpoints must not be reused to
bypass ownership restrictions.

Assessment progress should be stored separately from
immutable submission content.

## Verification

90 automated tests passed, including submission lifecycle,
ownership, validation and concurrent finalization.

Live ImageKit storage service checks passed:

- Private upload.
- Unsigned access rejection.
- Signed download.
- Byte-for-byte file integrity.
- Temporary remote file deletion.

Automated submission integration tests use mocked storage.
The live test exercises the storage service directly.

## Outstanding release requirements

- Confirm original F02 and F09 requirements.
- Confirm file formats, limits, deadlines and retake policy.
- Add malware scanning and stronger content validation.
- Add persistent remote storage cleanup and reconciliation.
- Bound storage request duration and upload concurrency.
- Test evidence count limits and storage failure recovery.
- Enforce non-empty finalization at database level.
- Use disposable databases for immutable test fixtures.
- Complete OpenAPI response schemas and validation.
- Verify fresh dependency audit and GitHub Actions.
- Verify production storage quotas and deployment.

No additional npm dependencies were introduced.
