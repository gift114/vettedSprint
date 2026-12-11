const Joi = require('joi');

const uuid = Joi.string().guid({ version: 'uuidv4' });

const createAssignmentSchema = Joi.object({
  submission_id: uuid.required(),
  assessor_id: uuid.required(),
  review_type: Joi.string().valid('primary', 'secondary').default('primary'),
});

const assignmentIdSchema = Joi.object({
  assignmentId: uuid.required(),
});

const evidenceParamsSchema = Joi.object({
  assignmentId: uuid.required(),
  fileId: uuid.required(),
});

const listAssignmentsSchema = Joi.object({
  status: Joi.string().valid('assigned', 'in_progress', 'completed'),
  submission_id: uuid.optional(),
  limit: Joi.number().integer().min(1).max(100).default(20),
  offset: Joi.number().integer().min(0).max(10000).default(0),
});

module.exports = {
  createAssignmentSchema,
  assignmentIdSchema,
  evidenceParamsSchema,
  listAssignmentsSchema,
};
