const Joi = require('joi');

const uuid = Joi.string().guid({ version: 'uuidv4' });

const generateReportSchema = Joi.object({
  submission_id: uuid.required(),
});

const reportIdSchema = Joi.object({
  reportId: uuid.required(),
});

const listReportsSchema = Joi.object({
  submission_id: uuid.optional(),
  limit: Joi.number().integer().min(1).max(100).default(20),
  offset: Joi.number().integer().min(0).max(10000).default(0),
});

module.exports = {
  generateReportSchema,
  reportIdSchema,
  listReportsSchema,
};
