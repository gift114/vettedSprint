const express = require('express');
const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');
const validate = require('../../middleware/validate');
const controller = require('./tasks.controller');
const schemas = require('./tasks.validation');

const router = express.Router();

router.use(authenticate);

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.post(
  '/',
  authorize('admin'),
  validate(schemas.createTaskSchema),
  controller.createTask
);

router.get(
  '/',
  validate(schemas.listTasksSchema, 'query'),
  controller.listTasks
);

router.get(
  '/:taskId',
  validate(schemas.taskIdSchema, 'params'),
  controller.getTask
);

router.patch(
  '/:taskId/versions/:versionId',
  authorize('admin'),
  validate(schemas.versionParamsSchema, 'params'),
  validate(schemas.updateDraftSchema),
  controller.updateDraft
);

router.post(
  '/:taskId/versions',
  authorize('admin'),
  validate(schemas.taskIdSchema, 'params'),
  validate(schemas.createTaskSchema),
  controller.createVersion
);

const rubricController = require('../rubrics/rubrics.controller');
const rubricSchemas = require('../rubrics/rubrics.validation');

router.put(
  '/:taskId/versions/:versionId/rubric',
  authorize('admin'),
  validate(schemas.versionParamsSchema, 'params'),
  validate(rubricSchemas.saveRubricSchema),
  rubricController.saveRubric
);

router.get(
  '/:taskId/versions/:versionId/rubric',
  authorize('admin', 'assessor'),
  validate(schemas.versionParamsSchema, 'params'),
  rubricController.getRubric
);

router.post(
  '/:taskId/versions/:versionId/publish',
  authorize('admin'),
  validate(schemas.versionParamsSchema, 'params'),
  rubricController.publishTask
);

module.exports = router;
