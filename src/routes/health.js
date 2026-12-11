const express = require('express');
const { getReadiness } = require('../services/readiness.service');

const router = express.Router();

router.get('/', (req, res) => {
  res.set('Cache-Control', 'no-store');

  return res.status(200).json({
    success: true,
    status: 'healthy',
    service: 'skills-assessment-backend',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
  });
});

router.get('/live', (req, res) => {
  res.set('Cache-Control', 'no-store');

  return res.status(200).json({
    success: true,
    status: 'alive',
  });
});

router.get('/ready', async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const result = await getReadiness();

  return res.status(result.success ? 200 : 503).json(result);
});

module.exports = router;
