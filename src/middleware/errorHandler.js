const AppError = require('../utils/AppError');
const { errorResponse } = require('../utils/apiResponse');
const logger = require('../config/logger');

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const log = req.log || logger;

  if (err instanceof AppError && err.statusCode < 500) {
    return errorResponse(res, {
      statusCode: err.statusCode,
      message: err.message,
      code: err.code,
      details: err.details,
    });
  }

  if (err.type === 'entity.parse.failed') {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Invalid JSON request body',
      code: 'INVALID_JSON',
    });
  }

  if (err.type === 'entity.too.large') {
    return errorResponse(res, {
      statusCode: 413,
      message: 'Request body is too large',
      code: 'PAYLOAD_TOO_LARGE',
    });
  }

  log.error(
    {
      errorName: err.name,
      errorCode: err.code,
      requestId: req.id,
    },
    'Request failed'
  );

  return errorResponse(res, {
    statusCode: 500,
    message: 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
}

module.exports = errorHandler;
