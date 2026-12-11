const express = require('express');
const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');
const { successResponse } = require('../../utils/apiResponse');
const metrics = require('./metrics.service');

const router = express.Router();

router.use(authenticate, authorize('admin'));

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.get('/summary', async (req, res) => {
  const data = await metrics.getSummary();

  return successResponse(res, {
    message: 'Platform metrics retrieved',
    data,
  });
});

module.exports = router;
