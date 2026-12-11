const express = require('express');
const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');
const validate = require('../../middleware/validate');

const controller = require('./assignments.controller');
const schemas = require('./assignments.validation');
const scoring = require('../scoring/scoring.controller');
const scoringSchemas = require('../scoring/scoring.validation');

const router = express.Router();

router.use(authenticate);

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.post(
  '/',
  authorize('admin'),
  validate(schemas.createAssignmentSchema),
  controller.create
);

router.get(
  '/',
  authorize('admin', 'assessor'),
  validate(schemas.listAssignmentsSchema, 'query'),
  controller.list
);

router.get(
  '/:assignmentId',
  authorize('assessor'),
  validate(schemas.assignmentIdSchema, 'params'),
  controller.get
);

router.get(
  '/:assignmentId/files/:fileId/download',
  authorize('assessor'),
  validate(schemas.evidenceParamsSchema, 'params'),
  controller.download
);

router.post(
  '/:assignmentId/start',
  authorize('assessor'),
  validate(schemas.assignmentIdSchema, 'params'),
  controller.start
);

router.put(
  '/:assignmentId/scores',
  authorize('assessor'),
  validate(schemas.assignmentIdSchema, 'params'),
  validate(scoringSchemas.saveScoresSchema),
  scoring.save
);

router.post(
  '/:assignmentId/finalize',
  authorize('assessor'),
  validate(schemas.assignmentIdSchema, 'params'),
  scoring.finalize
);

module.exports = router;
