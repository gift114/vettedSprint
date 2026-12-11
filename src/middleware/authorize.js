const AppError = require('../utils/AppError');

function authorize(...allowedRoles) {
  return function (req, res, next) {
    if (!req.user) {
      return next(
        new AppError('Authentication required', 401, 'AUTHENTICATION_REQUIRED')
      );
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError('Insufficient permissions', 403, 'ACCESS_FORBIDDEN')
      );
    }

    return next();
  };
}

module.exports = authorize;
