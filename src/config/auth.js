const Joi = require('joi');
require('./env');

const schema = Joi.object({
  JWT_SECRET: Joi.string().min(64).required(),
  JWT_EXPIRES_IN: Joi.string().valid('5m', '10m', '15m', '30m').default('15m'),
}).unknown(true);

const { value, error } = schema.validate(process.env);

if (error) {
  throw new Error(
    'Invalid authentication configuration: ' +
      error.details.map((detail) => detail.path.join('.')).join(', ')
  );
}

module.exports = Object.freeze({
  secret: value.JWT_SECRET,
  expiresIn: value.JWT_EXPIRES_IN,
  algorithm: 'HS256',
  issuer: 'skills-assessment-backend',
  audience: 'skills-assessment-api',
});
