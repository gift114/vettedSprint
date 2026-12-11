const { rateLimit } = require('express-rate-limit');
const { errorResponse } = require('../utils/apiResponse');

module.exports = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler(req, res) {
    return errorResponse(res, {
      statusCode: 429,
      message: 'Too many authentication attempts. Try again later.',
      code: 'AUTH_RATE_LIMIT_EXCEEDED',
    });
  },
});
