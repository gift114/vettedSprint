const pino = require('pino');
const config = require('./env');

const logger = pino({
  level: config.logLevel,

  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers["x-share-token"]',
      'share_token',
      'token_hash',
      'download_url',

      'req.headers.cookie',
      'res.headers["set-cookie"]',
      'password',
      'token',
      'serviceRoleKey',
    ],
    censor: '[REDACTED]',
  },

  ...(config.nodeEnv === 'development' && {
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:standard',
        ignore: 'pid,hostname',
      },
    },
  }),
});

module.exports = logger;
