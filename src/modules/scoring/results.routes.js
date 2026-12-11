const express = require('express');
const Joi = require('joi');

const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');
const validate = require('../../middleware/validate');
const { successResponse } = require('../../utils/apiResponse');
const service = require('./results.service');

const router = express.Router();

const paramsSchema = Joi.object({
  submissionId: Joi.string().guid({ version: 'uuidv4' }).required(),
});

const moderationSchema = Joi.object({
  final_score: Joi.number().min(0).max(100).precision(2).strict().required(),

  reason: Joi.string().trim().min(10).max(10000).required(),
});

router.use(authenticate, authorize('admin'));

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.get(
  '/:submissionId',
  validate(paramsSchema, 'params'),
  async (req, res) => {
    const data = await service.getResult(req.validated.params.submissionId);

    return successResponse(res, { data });
  }
);

router.post(
  '/:submissionId/moderate',
  validate(paramsSchema, 'params'),
  validate(moderationSchema),
  async (req, res) => {
    const data = await service.moderate(
      req.user.id,
      req.validated.params.submissionId,
      req.validated.body
    );

    return successResponse(res, {
      message: 'Assessment moderation completed',
      data,
    });
  }
);

module.exports = router;
