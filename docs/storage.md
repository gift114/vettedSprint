# Private File Storage

## Architecture

PostgreSQL stores application data and file metadata.
ImageKit stores PDF submissions, reports and attachments.

The project uses ImageKit's free storage plan.

## Configuration

Required environment variables:

- IMAGEKIT_PRIVATE_KEY
- IMAGEKIT_URL_ENDPOINT
- IMAGEKIT_FOLDER

Optional configuration:

- IMAGEKIT_PUBLIC_KEY

Use a restricted API key with media read and write
permissions and no account management permissions.

Never commit actual credentials.

## Storage directories

- /skills-assessment/submissions
- /skills-assessment/reports
- /skills-assessment/attachments

## Shared storage service

Location: src/services/storage.service.js

Available functions:

- uploadPrivateFile({ file, fileName, folder })
- getFileMetadata(fileId)
- generateSignedUrl(filePath, expiresIn)
- deleteFile(fileId)

## Security requirements

- All uploads must be private.
- Unique filenames are mandatory.
- Signed URLs expire within 300 seconds.
- Verify user permissions before generating download URLs.
- Never log signed URLs or private API keys.
- Validate file type and size before uploading.
- Store file identifiers and paths in PostgreSQL.
- Never store permanent signed URLs.

## Completed manual integration tests

- API authentication
- Media read and write permissions
- Private PDF upload
- File metadata retrieval
- Unauthorized access rejection
- Signed PDF download
- Downloaded file integrity
- Tampered signature rejection
- Expired URL rejection
- File deletion
- Deleted metadata verification

## Outstanding work

- Permanent automated storage tests
- Application-level file authorization
- Upload size and content validation
- CDN cache invalidation verification
- Free-tier quota monitoring
- Production dependency audit retry
