const { createHash } = require('node:crypto');
const db = require('../../config/database');
const logger = require('../../config/logger');
const AppError = require('../../utils/AppError');
const storage = require('../../services/storage.service');
const { generateReportPdf } = require('./pdf.service');

function publicMetadata(file) {
  return {
    id: file.id,
    report_id: file.report_id,
    file_name: file.file_name,
    mime_type: file.mime_type,
    size_bytes: file.size_bytes,
    sha256: file.sha256,
    created_at: file.created_at,
  };
}

async function generatePdf(adminId, reportId) {
  let uploaded = null;

  try {
    return await db.transaction(async (trx) => {
      const admin = await trx('users')
        .where({
          id: adminId,
          role: 'admin',
          is_active: true,
        })
        .whereNotNull('email_verified_at')
        .first();

      if (!admin) {
        throw new AppError('Access forbidden', 403, 'ACCESS_FORBIDDEN');
      }

      const report = await trx('reports')
        .where({ id: reportId })
        .forUpdate()
        .first();

      if (!report) {
        throw new AppError('Report not found', 404, 'REPORT_NOT_FOUND');
      }

      const existing = await trx('report_files')
        .where({ report_id: reportId })
        .first();

      if (existing) {
        return publicMetadata(existing);
      }

      const pdf = await generateReportPdf(report.snapshot);

      if (pdf.length > 5 * 1024 * 1024) {
        throw new AppError(
          'Generated PDF exceeds size limit',
          413,
          'REPORT_FILE_TOO_LARGE'
        );
      }

      const checksum = createHash('sha256').update(pdf).digest('hex');

      const fileName = `${report.reference}.pdf`;

      uploaded = await storage.uploadPrivateFile({
        file: pdf.toString('base64'),
        fileName,
        folder: 'reports',
      });

      const [file] = await trx('report_files')
        .insert({
          report_id: reportId,
          storage_file_id: uploaded.fileId,
          storage_path: uploaded.filePath,
          file_name: fileName,
          mime_type: 'application/pdf',
          size_bytes: pdf.length,
          sha256: checksum,
        })
        .returning('*');

      return publicMetadata(file);
    });
  } catch (error) {
    if (uploaded?.fileId) {
      try {
        const persisted = await db('report_files')
          .where({
            storage_file_id: uploaded.fileId,
          })
          .first();

        if (!persisted) {
          await storage.deleteFile(uploaded.fileId);
        }
      } catch {
        logger.error({ reportId }, 'Report PDF cleanup requires attention');
      }
    }

    throw error;
  }
}

async function getPdfDownload(user, reportId) {
  if (!['admin', 'candidate'].includes(user.role)) {
    throw new AppError('Access forbidden', 403, 'ACCESS_FORBIDDEN');
  }

  const query = db('report_files as f')
    .join('reports as r', 'r.id', 'f.report_id')
    .where('r.id', reportId);

  if (user.role === 'candidate') {
    query.where('r.candidate_id', user.id);
  }

  const file = await query.select('f.*').first();

  if (!file) {
    throw new AppError('Report PDF not found', 404, 'REPORT_PDF_NOT_FOUND');
  }

  return {
    file_name: file.file_name,
    mime_type: file.mime_type,
    size_bytes: file.size_bytes,
    sha256: file.sha256,
    download_url: storage.generateSignedUrl(file.storage_path, 300),
    expires_in: 300,
  };
}

module.exports = {
  generatePdf,
  getPdfDownload,
};
