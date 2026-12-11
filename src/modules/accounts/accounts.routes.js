const express = require('express');

const controller = require('./accounts.controller');
const schemas = require('./accounts.validation');
const validate = require('../../middleware/validate');
const authenticate = require('../../middleware/authenticate');
const authRateLimiter = require('../../middleware/authRateLimiter');

const {
  registrationLimiter,
  verificationLimiter,
  resendLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
  changePasswordLimiter,
  refreshLimiter,
} = require('../../middleware/verificationRateLimiter');

const router = express.Router();

router.post(
  '/register',
  registrationLimiter,
  validate(schemas.registerSchema),
  controller.register
);

router.post(
  '/login',
  authRateLimiter,
  validate(schemas.loginSchema),
  controller.login
);

router.post(
  '/verify-email',
  verificationLimiter,
  validate(schemas.verifyEmailSchema),
  controller.verifyEmail
);

router.post(
  '/resend-otp',
  resendLimiter,
  validate(schemas.resendOtpSchema),
  controller.resendOtp
);

router.post(
  '/forgot-password',
  forgotPasswordLimiter,
  validate(schemas.forgotPasswordSchema),
  controller.forgotPassword
);

router.post(
  '/reset-password',
  resetPasswordLimiter,
  validate(schemas.resetPasswordSchema),
  controller.resetPassword
);

router.post(
  '/change-password',
  authenticate,
  changePasswordLimiter,
  validate(schemas.changePasswordSchema),
  controller.changePassword
);

router.post(
  '/refresh',
  refreshLimiter,
  validate(schemas.refreshTokenSchema),
  controller.refresh
);

router.post('/logout', authenticate, controller.logout);

router.post('/logout-all', authenticate, controller.logoutAll);

router.get('/profile', authenticate, controller.profile);

router.use('/users', require('./admin.routes'));

module.exports = router;
