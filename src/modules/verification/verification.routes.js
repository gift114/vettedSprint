const express = require('express');
const validate = require('../../middleware/validate');
const publicAccessRateLimiter = require('../../middleware/publicAccessRateLimiter');
const { successResponse } = require('../../utils/apiResponse');
const verification = require('./verification.service');
const { verifyReportSchema } = require('./verification.validation');

const router = express.Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.use(publicAccessRateLimiter);

router.post('/report', validate(verifyReportSchema), async (req, res) => {
  const data = await verification.verifyReport(req.validated.body.reference);

  return successResponse(res, {
    message: 'Report reference verified',
    data,
  });
});

module.exports = router;
