const express = require('express');
const Joi = require('joi');
const db = require('../../config/database');
const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');
const validate = require('../../middleware/validate');
const { successResponse } = require('../../utils/apiResponse');

const router = express.Router();

const querySchema = Joi.object({
  actor_id: Joi.string().guid(),
  actor_role: Joi.string().valid(
    'candidate',
    'assessor',
    'admin',
    'system',
    'anonymous',
    'employer'
  ),
  action: Joi.string().max(100),
  resource_type: Joi.string().max(80),
  resource_id: Joi.string().guid(),
  outcome: Joi.string().valid('success', 'failure', 'denied'),
  from: Joi.date().iso(),
  to: Joi.date()
    .iso()
    .when('from', {
      is: Joi.exist(),
      then: Joi.date().min(Joi.ref('from')),
    }),
  limit: Joi.number().integer().min(1).max(100).default(20),
  offset: Joi.number().integer().min(0).max(10000).default(0),
});

router.use(authenticate, authorize('admin'));

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.get('/', validate(querySchema, 'query'), async (req, res) => {
  const filters = req.validated.query;

  const query = db('audit_logs');

  for (const field of [
    'actor_id',
    'actor_role',
    'action',
    'resource_type',
    'resource_id',
    'outcome',
  ]) {
    if (filters[field] !== undefined) {
      query.where(field, filters[field]);
    }
  }

  if (filters.from) {
    query.where('created_at', '>=', filters.from);
  }

  if (filters.to) {
    query.where('created_at', '<=', filters.to);
  }

  const [records, count] = await Promise.all([
    query
      .clone()
      .select('*')
      .orderBy('created_at', 'desc')
      .orderBy('id', 'desc')
      .limit(filters.limit)
      .offset(filters.offset),

    query.clone().count('* as total').first(),
  ]);

  return successResponse(res, {
    message: 'Audit records retrieved',
    data: records,
    meta: {
      total: Number(count.total),
      limit: filters.limit,
      offset: filters.offset,
    },
  });
});

module.exports = router;
