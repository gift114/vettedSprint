const dotenv = require('dotenv');
const Joi = require('joi');

dotenv.config({ quiet: true });

const envSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),

  PORT: Joi.number().integer().min(1).max(65535).default(5000),

  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent')
    .default('info'),

  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().integer().min(1).max(65535).default(5432),
  DB_NAME: Joi.string().required(),
  DB_USER: Joi.string().required(),
  DB_PASSWORD: Joi.string().min(12).required(),
  DB_SSL: Joi.boolean().default(false),

  IMAGEKIT_PUBLIC_KEY: Joi.string().allow('').default(''),

  IMAGEKIT_PRIVATE_KEY: Joi.string().allow('').default(''),

  IMAGEKIT_URL_ENDPOINT: Joi.string()
    .uri({ scheme: ['https'] })
    .allow('')
    .default(''),

  IMAGEKIT_FOLDER: Joi.string()
    .pattern(/^\/[a-zA-Z0-9_-]+$/)
    .default('/skills-assessment'),

  OTP_SECRET: Joi.string().min(64),

  SMTP_HOST: Joi.string(),
  SMTP_PORT: Joi.number().integer().min(1).max(65535),
  SMTP_SECURE: Joi.boolean(),
  SMTP_USER: Joi.string(),
  SMTP_PASSWORD: Joi.string(),
  SMTP_FROM_NAME: Joi.string().default('Skills Assessment Platform'),
  SMTP_FROM_EMAIL: Joi.string().email(),

  TRUST_PROXY_HOPS: Joi.number().integer().min(0).max(5).default(0),

  CORS_ORIGINS: Joi.string().default('http://localhost:3000'),

  RATE_LIMIT_WINDOW_MS: Joi.number().integer().positive().default(900000),

  RATE_LIMIT_MAX: Joi.number().integer().positive().default(100),
}).unknown(true);

const { value, error } = envSchema.validate(process.env, {
  abortEarly: false,
  convert: true,
});

if (error) {
  const messages = error.details.map((detail) => detail.message).join('; ');

  throw new Error(`Environment validation failed: ${messages}`);
}

if (
  value.NODE_ENV === 'production' &&
  (!value.IMAGEKIT_PRIVATE_KEY || !value.IMAGEKIT_URL_ENDPOINT)
) {
  throw new Error('ImageKit credentials are required in production');
}

if (value.NODE_ENV === 'production') {
  const required = [
    'OTP_SECRET',
    'SMTP_HOST',
    'SMTP_PORT',
    'SMTP_SECURE',
    'SMTP_USER',
    'SMTP_PASSWORD',
    'SMTP_FROM_EMAIL',
  ];

  const missing = required.filter(
    (key) => value[key] === undefined || value[key] === ''
  );

  if (missing.length > 0) {
    throw new Error(`Missing production configuration: ${missing.join(', ')}`);
  }

  if (value.OTP_SECRET === process.env.JWT_SECRET) {
    throw new Error('JWT and OTP secrets must be different');
  }
}

module.exports = Object.freeze({
  nodeEnv: value.NODE_ENV,
  port: value.PORT,
  trustProxyHops: value.TRUST_PROXY_HOPS,
  logLevel: value.LOG_LEVEL,

  database: Object.freeze({
    host: value.DB_HOST,
    port: value.DB_PORT,
    name: value.DB_NAME,
    user: value.DB_USER,
    password: value.DB_PASSWORD,
    ssl: value.DB_SSL,
  }),

  imagekit: Object.freeze({
    publicKey: value.IMAGEKIT_PUBLIC_KEY,
    privateKey: value.IMAGEKIT_PRIVATE_KEY,
    urlEndpoint: value.IMAGEKIT_URL_ENDPOINT,
    folder: value.IMAGEKIT_FOLDER,
  }),

  smtp: Object.freeze({
    host: value.SMTP_HOST,
    port: value.SMTP_PORT,
    secure: value.SMTP_SECURE,
    user: value.SMTP_USER,
    password: value.SMTP_PASSWORD,
    fromName: value.SMTP_FROM_NAME,
    fromEmail: value.SMTP_FROM_EMAIL,
  }),

  cors: Object.freeze({
    origins: Object.freeze(
      value.CORS_ORIGINS.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    ),
  }),

  rateLimit: Object.freeze({
    windowMs: value.RATE_LIMIT_WINDOW_MS,
    max: value.RATE_LIMIT_MAX,
  }),
});
