const Joi = require('joi');

const saveScoresSchema = Joi.object({
  scores: Joi.array()
    .items(
      Joi.object({
        criterion_id: Joi.string().guid({ version: 'uuidv4' }).required(),
        score: Joi.number().min(0).max(1000).precision(2).strict().required(),
        comment: Joi.string().trim().max(5000).allow('', null),
      })
    )
    .min(1)
    .max(50)
    .required(),

  feedback: Joi.string().trim().max(10000).allow('', null),
});

module.exports = { saveScoresSchema };
