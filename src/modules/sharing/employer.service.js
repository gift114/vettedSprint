const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const storage = require('../../services/storage.service');
const { hashToken } = require('./sharing.service');

async function accessSharedReport(token, download = false) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new AppError(
      'Valid sharing credential required',
      401,
      'INVALID_SHARE_TOKEN'
    );
  }

  return db.transaction(async (trx) => {
    const share = await trx('report_shares')
      .where({ token_hash: hashToken(token) })
      .forUpdate()
      .first();

    if (
      !share ||
      share.revoked_at ||
      new Date(share.expires_at).getTime() <= Date.now()
    ) {
      throw new AppError(
        'Sharing credential is invalid or unavailable',
        404,
        'SHARE_UNAVAILABLE'
      );
    }

    const owner = await trx('users')
      .where({
        id: share.created_by,
        role: 'candidate',
        is_active: true,
      })
      .whereNotNull('email_verified_at')
      .first();

    if (!owner) {
      throw new AppError(
        'Sharing credential is invalid or unavailable',
        404,
        'SHARE_UNAVAILABLE'
      );
    }

    const report = await trx('reports').where({ id: share.report_id }).first();

    const file = await trx('report_files')
      .where({ report_id: report.id })
      .first();

    let data;

    if (download) {
      if (!file) {
        throw new AppError(
          'Report PDF not available',
          404,
          'REPORT_PDF_NOT_FOUND'
        );
      }

      const remaining = Math.floor(
        (new Date(share.expires_at).getTime() - Date.now()) / 1000
      );

      if (remaining < 1) {
        throw new AppError(
          'Sharing credential is unavailable',
          404,
          'SHARE_UNAVAILABLE'
        );
      }

      const expiresIn = Math.min(300, remaining);

      data = {
        file_name: file.file_name,
        mime_type: file.mime_type,
        size_bytes: file.size_bytes,
        sha256: file.sha256,
        download_url: storage.generateSignedUrl(file.storage_path, expiresIn),
        expires_in: expiresIn,
      };
    } else {
      const snapshot = report.snapshot;

      data = {
        reference: report.reference,
        issued_at: report.issued_at,
        candidate: {
          full_name: snapshot.candidate.full_name,
        },
        task: {
          title: snapshot.task.title,
          version_number: snapshot.task.version_number,
        },
        rubric: snapshot.rubric,
        result: snapshot.result,
        reviews: snapshot.reviews,
        pdf_available: Boolean(file),
        share_expires_at: share.expires_at,
      };
    }

    await trx('report_shares')
      .where({ id: share.id })
      .update({
        access_count: trx.raw('access_count + 1'),
        last_accessed_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      });

    return data;
  });
}

module.exports = {
  accessSharedReport,
};
