const express = require('express');
const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');
const validate = require('../../middleware/validate');

const controller = require('./sharing.controller');

const {
  createShareSchema,
  listSharesSchema,
  shareIdSchema,
} = require('./sharing.validation');

const router = express.Router();

router.use(authenticate, authorize('candidate'));

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.post('/', validate(createShareSchema), controller.createShare);

router.get('/', validate(listSharesSchema, 'query'), controller.listShares);

router.post(
  '/:shareId/revoke',
  validate(shareIdSchema, 'params'),
  controller.revokeShare
);

module.exports = router;
