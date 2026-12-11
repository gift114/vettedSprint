const app = require('./app');
const config = require('./config/env');
const logger = require('./config/logger');
const db = require('./config/database');

let server;
let shuttingDown = false;

async function start() {
  try {
    await db.raw('SELECT 1');

    logger.info('PostgreSQL connection established');

    if (shuttingDown) return;

    server = app.listen(config.port);

    server.once('listening', () => {
      logger.info(
        {
          port: config.port,
          environment: config.nodeEnv,
        },
        'Skills Assessment API started'
      );
    });

    server.on('error', (err) => {
      logger.fatal({ err }, 'HTTP server error');
      void shutdown('SERVER_ERROR', 1);
    });
  } catch (err) {
    logger.fatal({ err }, 'Application startup failed');
    await shutdown('STARTUP_ERROR', 1);
  }
}

async function shutdown(signal, exitCode = 0) {
  if (shuttingDown) return;

  shuttingDown = true;

  logger.info({ signal }, 'Graceful shutdown initiated');

  const timeout = setTimeout(() => {
    logger.error('Graceful shutdown timed out');
    process.exit(1);
  }, 15000);

  timeout.unref();

  try {
    if (server && server.listening) {
      await new Promise((resolve, reject) => {
        server.close((err) => {
          if (err) return reject(err);
          resolve();
        });
      });

      logger.info('HTTP server closed');
    }
  } catch (err) {
    logger.error({ err }, 'HTTP server shutdown failed');
    exitCode = 1;
  }

  try {
    await db.destroy();

    logger.info('PostgreSQL connection pool closed');
  } catch (err) {
    logger.error({ err }, 'Database shutdown failed');
    exitCode = 1;
  } finally {
    clearTimeout(timeout);
    process.exitCode = exitCode;
  }
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

void start();
