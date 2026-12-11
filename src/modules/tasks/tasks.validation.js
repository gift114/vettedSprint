const Joi = require('joi');

const taskFields = {
  title: Joi.string().trim().min(3).max(255),
  description: Joi.string().trim().min(1).max(5000),
  instructions: Joi.string().trim().min(1).max(20000),
};

const createTaskSchema = Joi.object({
  title: taskFields.title.required(),
  description: taskFields.description.required(),
  instructions: taskFields.instructions.required(),
}).required();

const updateDraftSchema = Joi.object(taskFields).min(1).required();

const taskIdSchema = Joi.object({
  taskId: Joi.string().guid({ version: 'uuidv4' }).required(),
});

const versionParamsSchema = Joi.object({
  taskId: Joi.string().guid({ version: 'uuidv4' }).required(),
  versionId: Joi.string().guid({ version: 'uuidv4' }).required(),
});

const listTasksSchema = Joi.object({
  limit: Joi.number().integer().min(1).max(100).default(20),
  offset: Joi.number().integer().min(0).max(10000).default(0),
});

module.exports = {
  createTaskSchema,
  updateDraftSchema,
  taskIdSchema,
  versionParamsSchema,
  listTasksSchema,
};
