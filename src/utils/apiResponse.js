function successResponse(
  res,
  { statusCode = 200, message = 'Success', data, meta } = {}
) {
  return res.status(statusCode).json({
    success: true,
    message,
    ...(data !== undefined && { data }),
    ...(meta !== undefined && { meta }),
  });
}

function errorResponse(
  res,
  {
    statusCode = 500,
    message = 'Internal server error',
    code = 'INTERNAL_ERROR',
    details = null,
  } = {}
) {
  return res.status(statusCode).json({
    success: false,
    message,
    code,
    ...(details !== null && { details }),
  });
}

module.exports = {
  successResponse,
  errorResponse,
};
