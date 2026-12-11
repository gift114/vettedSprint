const Joi = require('joi');
const AppError = require('../../utils/AppError');

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 5;
const MAX_LINKS = 10;

const linkSchema = Joi.object({
  label: Joi.string().trim().min(2).max(150).required(),
  url: Joi.string()
    .trim()
    .max(2048)
    .uri({ scheme: ['https'] })
    .custom((value, helpers) => {
      const url = new URL(value);

      if (url.username || url.password) {
        return helpers.error('any.invalid');
      }

      return value;
    })
    .required(),
}).required();

const fileParamsSchema = Joi.object({
  submissionId: Joi.string().guid({ version: 'uuidv4' }).required(),
  fileId: Joi.string().guid({ version: 'uuidv4' }).required(),
});

const linkParamsSchema = Joi.object({
  submissionId: Joi.string().guid({ version: 'uuidv4' }).required(),
  linkId: Joi.string().guid({ version: 'uuidv4' }).required(),
});

function validateFile(req, res, next) {
  const file = req.body;
  const name = req.get('X-File-Name') || '';
  const mimeType = req.get('Content-Type')?.split(';')[0];

  const types = {
    'application/pdf': {
      extension: /\.pdf$/i,
      signature: Buffer.from('%PDF-'),
    },
    'image/png': {
      extension: /\.png$/i,
      signature: Buffer.from('89504e470d0a1a0a', 'hex'),
    },
    'image/jpeg': {
      extension: /\.jpe?g$/i,
      signature: Buffer.from('ffd8ff', 'hex'),
    },
  };

  const type = types[mimeType];

  if (!type) {
    return next(
      new AppError('Unsupported file type', 415, 'INVALID_FILE_TYPE')
    );
  }

  if (!Buffer.isBuffer(file) || !file.length || file.length > MAX_FILE_SIZE) {
    return next(new AppError('Invalid file size', 400, 'INVALID_FILE_SIZE'));
  }

  if (
    !/^[a-zA-Z0-9][a-zA-Z0-9._ -]{0,149}$/.test(name) ||
    name.includes('..') ||
    !type.extension.test(name)
  ) {
    return next(new AppError('Invalid file name', 400, 'INVALID_FILE_NAME'));
  }

  if (!file.subarray(0, type.signature.length).equals(type.signature)) {
    return next(
      new AppError(
        'File content does not match its type',
        415,
        'INVALID_FILE_CONTENT'
      )
    );
  }

  req.evidenceFile = {
    file,
    name,
    mimeType,
    size: file.length,
  };

  next();
}

module.exports = {
  MAX_FILE_SIZE,
  MAX_FILES,
  MAX_LINKS,
  linkSchema,
  fileParamsSchema,
  linkParamsSchema,
  validateFile,
};
