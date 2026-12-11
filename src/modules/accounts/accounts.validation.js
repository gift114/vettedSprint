const Joi = require('joi');

const password = Joi.string()
  .min(12)
  .max(72)
  .custom((value, helpers) => {
    if (Buffer.byteLength(value, 'utf8') > 72) {
      return helpers.error('string.max', { limit: 72 });
    }
    return value;
  });

const registerSchema = Joi.object({
  full_name: Joi.string().trim().min(2).max(150).required(),
  email: Joi.string().trim().lowercase().email().max(254).required(),
  password: password.required(),
}).required();

const loginSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().max(254).required(),
  password: Joi.string().max(72).required(),
}).required();

const verifyEmailSchema = Joi.object({
  password: password.required(),
  email: Joi.string().trim().lowercase().email().max(254).required(),
  code: Joi.string()
    .pattern(/^\d{6}$/)
    .required(),
}).required();

const resendOtpSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().max(254).required(),
}).required();

const forgotPasswordSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().max(254).required(),
}).required();

const resetPasswordSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().max(254).required(),
  code: Joi.string()
    .pattern(/^\d{6}$/)
    .required(),
  new_password: password.required(),
}).required();

const changePasswordSchema = Joi.object({
  current_password: Joi.string().max(72).required(),
  new_password: password.invalid(Joi.ref('current_password')).required(),
}).required();

const refreshTokenSchema = Joi.object({
  refresh_token: Joi.string()
    .pattern(/^[A-Za-z0-9_-]{64}$/)
    .required(),
}).required();

module.exports = {
  refreshTokenSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  resendOtpSchema,
};
