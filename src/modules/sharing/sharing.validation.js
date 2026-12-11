const Joi = require('joi');

const uuid = Joi.string().guid({ version: 'uuidv4' });

const createShareSchema = Joi.object({
  report_id: uuid.required(),

  recipient_label: Joi.string().trim().min(2).max(150).optional(),

  expires_in_days: Joi.number().integer().min(1).max(30).default(7),
});

const listSharesSchema = Joi.object({
  report_id: uuid.optional(),

  status: Joi.string().valid('active', 'expired', 'revoked').optional(),

  limit: Joi.number().integer().min(1).max(100).default(20),

  offset: Joi.number().integer().min(0).max(10000).default(0),
});

const shareIdSchema = Joi.object({
  shareId: uuid.required(),
});

module.exports = {
  createShareSchema,
  listSharesSchema,
  shareIdSchema,
};
