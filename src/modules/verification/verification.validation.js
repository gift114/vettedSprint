const Joi = require('joi');

const verifyReportSchema = Joi.object({
  reference: Joi.string()
    .trim()
    .uppercase()
    .pattern(/^SAP-[0-9]{4}-[A-F0-9]{32}$/)
    .required(),
});

module.exports = {
  verifyReportSchema,
};
