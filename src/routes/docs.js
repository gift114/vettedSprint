const express = require('express');
const swaggerUi = require('swagger-ui-express');
const openapi = require('../docs/openapi.json');

const router = express.Router();

router.get('/docs.json', (req, res) => {
  res.status(200).json(openapi);
});

router.use(
  '/docs',
  swaggerUi.serve,
  swaggerUi.setup(null, {
    customSiteTitle: 'Skills Assessment Platform API',
    swaggerOptions: {
      url: '/api/docs.json',
      persistAuthorization: false,
      displayRequestDuration: true,
      docExpansion: 'list',
      validatorUrl: null,
    },
  })
);

module.exports = router;
