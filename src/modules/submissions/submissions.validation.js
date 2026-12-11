const Joi = require('joi');

const createSubmissionSchema = Joi.object({
  task_version_id: Joi.string().guid({ version: 'uuidv4' }).required(),
  response_text: Joi.string().trim().max(50000).allow('', null),
}).required();

const updateSubmissionSchema = Joi.object({
  response_text: Joi.string().trim().max(50000).allow('', null).required(),
}).required();

const submissionIdSchema = Joi.object({
  submissionId: Joi.string().guid({ version: 'uuidv4' }).required(),
});

const listSubmissionsSchema = Joi.object({
  status: Joi.string().valid('draft', 'submitted'),
  limit: Joi.number().integer().min(1).max(100).default(20),
  offset: Joi.number().integer().min(0).max(10000).default(0),
});

const adminQueueSchema = Joi.object({
  task_version_id: Joi.string().guid({ version: 'uuidv4' }),
  assignment_status: Joi.string().valid(
    'unassigned',
    'assigned',
    'in_progress',
    'completed'
  ),
  limit: Joi.number().integer().min(1).max(100).default(20),
  offset: Joi.number().integer().min(0).max(10000).default(0),
});

module.exports = {
  adminQueueSchema,
  createSubmissionSchema,
  updateSubmissionSchema,
  submissionIdSchema,
  listSubmissionsSchema,
};
