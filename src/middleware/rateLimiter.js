const { rateLimit } = require('express-rate-limit');
const config = require('../config/env');
const { errorResponse } = require('../utils/apiResponse');

const apiLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  limit: config.rateLimit.max,

  standardHeaders: 'draft-8',
  legacyHeaders: false,

  handler(req, res) {
    return errorResponse(res, {
      statusCode: 429,
      message: 'Too many requests. Please try again later.',
      code: 'RATE_LIMIT_EXCEEDED',
    });
  },
});

module.exports = apiLimiter;
