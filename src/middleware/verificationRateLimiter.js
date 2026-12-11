const { rateLimit } = require('express-rate-limit');
const { errorResponse } = require('../utils/apiResponse');

function createLimiter(limit) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) =>
      errorResponse(res, {
        statusCode: 429,
        message: 'Too many requests. Please try again later.',
        code: 'AUTH_RATE_LIMIT_EXCEEDED',
      }),
  });
}

module.exports = {
  refreshLimiter: createLimiter(20),
  forgotPasswordLimiter: createLimiter(3),
  resetPasswordLimiter: createLimiter(5),
  changePasswordLimiter: createLimiter(5),
  registrationLimiter: createLimiter(5),
  verificationLimiter: createLimiter(10),
  resendLimiter: createLimiter(3),
};
