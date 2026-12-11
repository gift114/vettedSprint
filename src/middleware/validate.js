const AppError = require('../utils/AppError');

function validate(schema, source = 'body') {
  if (!['body', 'query', 'params'].includes(source)) {
    throw new TypeError('Invalid validation source');
  }

  return (req, res, next) => {
    const { error, value } = schema.validate(req[source], {
      abortEarly: false,
      allowUnknown: false,
      convert: true,
    });

    if (error) {
      const details = error.details.map((detail) => ({
        field: detail.path.join('.'),
        message: detail.message,
      }));

      return next(
        new AppError(
          'Request validation failed',
          400,
          'VALIDATION_ERROR',
          details
        )
      );
    }

    req.validated = {
      ...req.validated,
      [source]: value,
    };

    return next();
  };
}

module.exports = validate;
