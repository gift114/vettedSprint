const express = require('express');
const Joi = require('joi');
const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');
const validate = require('../../middleware/validate');
const { successResponse } = require('../../utils/apiResponse');
const service = require('./admin.service');

const router = express.Router();

const listSchema = Joi.object({
  page: Joi.number().integer().min(1).max(100000).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  role: Joi.string().valid('candidate', 'assessor', 'admin'),
  is_active: Joi.boolean(),
});

const idSchema = Joi.object({
  id: Joi.string().guid().required(),
});

const statusSchema = Joi.object({
  is_active: Joi.boolean().strict().required(),
}).required();

router.use(authenticate, authorize('admin'));

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.get('/', validate(listSchema, 'query'), async (req, res) => {
  const result = await service.listUsers(req.validated.query);

  return successResponse(res, {
    message: 'Users retrieved successfully',
    data: result.users,
    meta: result.pagination,
  });
});

router.get('/:id', validate(idSchema, 'params'), async (req, res) => {
  const user = await service.getUser(req.validated.params.id);

  return successResponse(res, {
    message: 'User retrieved successfully',
    data: user,
  });
});

router.patch(
  '/:id/status',
  validate(idSchema, 'params'),
  validate(statusSchema),
  async (req, res) => {
    const user = await service.updateStatus(
      req.user.id,
      req.validated.params.id,
      req.validated.body.is_active
    );

    return successResponse(res, {
      message: 'Account status updated successfully',
      data: user,
    });
  }
);

module.exports = router;
