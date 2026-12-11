const express = require('express');
const authenticate = require('../../middleware/authenticate');
const authorize = require('../../middleware/authorize');
const validate = require('../../middleware/validate');

const controller = require('./reports.controller');

const {
  generateReportSchema,
  reportIdSchema,
  listReportsSchema,
} = require('./reports.validation');

const router = express.Router();

router.use(authenticate);

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.post(
  '/',
  authorize('admin'),
  validate(generateReportSchema),
  controller.generateReport
);

router.get(
  '/',
  authorize('admin', 'candidate'),
  validate(listReportsSchema, 'query'),
  controller.listReports
);

router.get(
  '/:reportId',
  authorize('admin', 'candidate'),
  validate(reportIdSchema, 'params'),
  controller.getReport
);

const reportFiles = require('./report-files.service');
const { successResponse } = require('../../utils/apiResponse');

router.post(
  '/:reportId/pdf',
  authorize('admin'),
  validate(reportIdSchema, 'params'),
  async (req, res) => {
    const data = await reportFiles.generatePdf(
      req.user.id,
      req.validated.params.reportId
    );

    return successResponse(res, {
      message: 'Report PDF available',
      data,
    });
  }
);

router.get(
  '/:reportId/download',
  authorize('admin', 'candidate'),
  validate(reportIdSchema, 'params'),
  async (req, res) => {
    const data = await reportFiles.getPdfDownload(
      req.user,
      req.validated.params.reportId
    );

    return successResponse(res, {
      message: 'Temporary download URL generated',
      data,
    });
  }
);

module.exports = router;
