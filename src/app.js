const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const pinoHttp = require('pino-http');

const config = require('./config/env');
const logger = require('./config/logger');
const apiRoutes = require('./routes');
const healthRoutes = require('./routes/health');
const docsRoutes = require('./routes/docs');
const apiLimiter = require('./middleware/rateLimiter');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', config.trustProxyHops);

// HTTP request logging
app.use(pinoHttp({ logger }));

// Security headers
app.use(helmet());

// Cross-origin access control
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || config.cors.origins.includes(origin)) {
        return callback(null, true);
      }

      return callback(null, false);
    },
  })
);

// Health and liveness endpoints
app.use('/health', healthRoutes);

// Interactive API documentation
app.use('/api', docsRoutes);

// API rate limiting
app.use('/api/v1', apiLimiter);

// Request body parsing
app.use(express.json({ limit: '1mb' }));
app.use(
  express.urlencoded({
    extended: false,
    limit: '1mb',
  })
);

// Root endpoint
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Skills Assessment Platform Backend',
  });
});

// Versioned API routes
app.use('/api/v1', apiRoutes);

// Centralized error handling
app.use(notFound);
app.use(errorHandler);

module.exports = app;
