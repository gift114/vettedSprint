const express = require('express');
const employer = require('./employer.service');
const publicAccessRateLimiter = require('../../middleware/publicAccessRateLimiter');
const { successResponse } = require('../../utils/apiResponse');

const router = express.Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
  next();
});

router.use(publicAccessRateLimiter);

router.get('/report', async (req, res) => {
  const data = await employer.accessSharedReport(req.get('X-Share-Token'));

  return successResponse(res, {
    message: 'Shared assessment report retrieved',
    data,
  });
});

router.get('/download', async (req, res) => {
  const data = await employer.accessSharedReport(
    req.get('X-Share-Token'),
    true
  );

  return successResponse(res, {
    message: 'Temporary report download URL generated',
    data,
  });
});

module.exports = router;
