const reports = require('./reports.service');
const { successResponse } = require('../../utils/apiResponse');

async function generateReport(req, res) {
  const report = await reports.generateReport(
    req.user.id,
    req.validated.body.submission_id
  );

  return successResponse(res, {
    statusCode: 201,
    message: 'Assessment report issued successfully',
    data: report,
  });
}

async function listReports(req, res) {
  const data = await reports.listReports(req.user, req.validated.query);

  return successResponse(res, {
    message: 'Reports retrieved successfully',
    data,
  });
}

async function getReport(req, res) {
  const data = await reports.getReport(req.user, req.validated.params.reportId);

  return successResponse(res, {
    message: 'Report retrieved successfully',
    data,
  });
}

module.exports = {
  generateReport,
  listReports,
  getReport,
};
