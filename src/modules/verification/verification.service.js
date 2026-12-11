const db = require('../../config/database');
const AppError = require('../../utils/AppError');

async function verifyReport(reference) {
  const report = await db('reports')
    .where({ reference })
    .select('reference', 'issued_at')
    .first();

  if (!report) {
    throw new AppError(
      'Report reference not found',
      404,
      'REPORT_NOT_VERIFIED'
    );
  }

  return {
    verified: true,
    reference: report.reference,
    issued_at: report.issued_at,
    issuer: 'Skills Assessment Platform',
  };
}

module.exports = {
  verifyReport,
};
