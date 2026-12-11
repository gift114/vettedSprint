const Joi = require('joi');

const criterionSchema = Joi.object({
  name: Joi.string().trim().min(2).max(255).required(),
  description: Joi.string().trim().min(1).max(5000).required(),
  weight: Joi.number().positive().max(100).precision(2).required(),
  max_score: Joi.number().integer().min(1).max(1000).required(),
});

const saveRubricSchema = Joi.object({
  title: Joi.string().trim().min(3).max(255).required(),
  description: Joi.string().trim().max(5000).allow('', null),
  criteria: Joi.array().items(criterionSchema).min(1).max(50).required(),
}).required();

module.exports = { saveRubricSchema };
