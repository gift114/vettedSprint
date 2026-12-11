const express = require('express');
const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');
const validate = require('../../middleware/validate');
const controller = require('./submissions.controller');
const schemas = require('./submissions.validation');

const router = express.Router();

router.use(authenticate);

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.get(
  '/queue',
  authorize('admin'),
  validate(schemas.adminQueueSchema, 'query'),
  controller.listAdminQueue
);

router.use(authorize('candidate'));

router.post(
  '/',
  validate(schemas.createSubmissionSchema),
  controller.createSubmission
);

router.get(
  '/',
  validate(schemas.listSubmissionsSchema, 'query'),
  controller.listSubmissions
);

router.get(
  '/:submissionId',
  validate(schemas.submissionIdSchema, 'params'),
  controller.getSubmission
);

router.patch(
  '/:submissionId',
  validate(schemas.submissionIdSchema, 'params'),
  validate(schemas.updateSubmissionSchema),
  controller.updateDraft
);

const evidence = require('./evidence.controller');
const evidenceSchemas = require('./evidence.validation');

router.post(
  '/:submissionId/files',
  validate(schemas.submissionIdSchema, 'params'),
  express.raw({
    type: ['application/pdf', 'image/png', 'image/jpeg'],
    limit: evidenceSchemas.MAX_FILE_SIZE,
    inflate: false,
  }),
  evidenceSchemas.validateFile,
  evidence.uploadFile
);

router.get(
  '/:submissionId/files/:fileId/download',
  validate(evidenceSchemas.fileParamsSchema, 'params'),
  evidence.getDownload
);

router.delete(
  '/:submissionId/files/:fileId',
  validate(evidenceSchemas.fileParamsSchema, 'params'),
  evidence.removeFile
);

router.post(
  '/:submissionId/links',
  validate(schemas.submissionIdSchema, 'params'),
  validate(evidenceSchemas.linkSchema),
  evidence.addLink
);

router.delete(
  '/:submissionId/links/:linkId',
  validate(evidenceSchemas.linkParamsSchema, 'params'),
  evidence.removeLink
);

router.post(
  '/:submissionId/finalize',
  validate(schemas.submissionIdSchema, 'params'),
  evidence.finalizeSubmission
);

module.exports = router;
