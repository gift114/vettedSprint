const { recordAuditEvent } = require('../audit/audit.service');
const crypto = require('node:crypto');
const db = require('../../config/database');
const storage = require('../../services/storage.service');
const logger = require('../../config/logger');
const AppError = require('../../utils/AppError');
const { MAX_FILES, MAX_LINKS } = require('./evidence.validation');

async function lockSubmission(trx, candidateId, submissionId) {
  const submission = await trx('submissions')
    .where({ id: submissionId, candidate_id: candidateId })
    .forUpdate()
    .first();

  if (!submission) {
    throw new AppError('Submission not found', 404, 'SUBMISSION_NOT_FOUND');
  }

  if (submission.status !== 'draft') {
    throw new AppError(
      'Submitted assessments cannot be modified',
      409,
      'SUBMISSION_IMMUTABLE'
    );
  }

  return submission;
}

async function countEvidence(trx, table, submissionId) {
  const result = await trx(table)
    .where({ submission_id: submissionId })
    .count('* as total')
    .first();

  return Number(result.total);
}

async function uploadFile(candidateId, submissionId, evidence) {
  let uploaded;

  try {
    return await db.transaction(async (trx) => {
      await lockSubmission(trx, candidateId, submissionId);

      const count = await countEvidence(trx, 'submission_files', submissionId);

      if (count >= MAX_FILES) {
        throw new AppError(
          'Maximum file count reached',
          409,
          'FILE_LIMIT_REACHED'
        );
      }

      try {
        uploaded = await storage.uploadPrivateFile({
          file: evidence.file.toString('base64'),
          fileName: `${crypto.randomUUID()}-${evidence.name}`,
          folder: 'submissions',
        });
      } catch {
        throw new AppError(
          'Evidence storage unavailable',
          503,
          'STORAGE_UNAVAILABLE'
        );
      }

      const [record] = await trx('submission_files')
        .insert({
          submission_id: submissionId,
          storage_file_id: uploaded.fileId,
          storage_path: uploaded.filePath,
          original_name: evidence.name,
          mime_type: evidence.mimeType,
          size_bytes: evidence.size,
        })
        .returning([
          'id',
          'original_name',
          'mime_type',
          'size_bytes',
          'created_at',
        ]);

      await trx('submissions')
        .where({ id: submissionId })
        .update({ updated_at: trx.fn.now() });

      return record;
    });
  } catch (error) {
    if (uploaded?.fileId) {
      try {
        const existing = await db('submission_files')
          .where({ storage_file_id: uploaded.fileId })
          .first();

        if (!existing) {
          await storage.deleteFile(uploaded.fileId);
        }
      } catch {
        logger.error(
          { storageFileId: uploaded.fileId },
          'Evidence storage reconciliation required'
        );
      }
    }

    throw error;
  }
}

async function getDownload(candidateId, submissionId, fileId) {
  const file = await db('submission_files as f')
    .join('submissions as s', 'f.submission_id', 's.id')
    .where({
      's.candidate_id': candidateId,
      's.id': submissionId,
      'f.id': fileId,
    })
    .select('f.storage_path', 'f.original_name')
    .first();

  if (!file) {
    throw new AppError('File not found', 404, 'FILE_NOT_FOUND');
  }

  return {
    file_name: file.original_name,
    download_url: storage.generateSignedUrl(file.storage_path, 300),
    expires_in: 300,
  };
}

async function addLink(candidateId, submissionId, data) {
  return db.transaction(async (trx) => {
    await lockSubmission(trx, candidateId, submissionId);

    const count = await countEvidence(trx, 'submission_links', submissionId);

    if (count >= MAX_LINKS) {
      throw new AppError(
        'Maximum link count reached',
        409,
        'LINK_LIMIT_REACHED'
      );
    }

    const existing = await trx('submission_links')
      .where({ submission_id: submissionId, url: data.url })
      .first();

    if (existing) {
      throw new AppError('Link already exists', 409, 'LINK_ALREADY_EXISTS');
    }

    const [link] = await trx('submission_links')
      .insert({
        submission_id: submissionId,
        label: data.label,
        url: data.url,
      })
      .returning('*');

    await trx('submissions')
      .where({ id: submissionId })
      .update({ updated_at: trx.fn.now() });

    return link;
  });
}

async function removeLink(candidateId, submissionId, linkId) {
  return db.transaction(async (trx) => {
    await lockSubmission(trx, candidateId, submissionId);

    const deleted = await trx('submission_links')
      .where({ id: linkId, submission_id: submissionId })
      .del();

    if (!deleted) {
      throw new AppError('Link not found', 404, 'LINK_NOT_FOUND');
    }

    await trx('submissions')
      .where({ id: submissionId })
      .update({ updated_at: trx.fn.now() });
  });
}

async function removeFile(candidateId, submissionId, fileId) {
  const file = await db.transaction(async (trx) => {
    await lockSubmission(trx, candidateId, submissionId);

    const [record] = await trx('submission_files')
      .where({ id: fileId, submission_id: submissionId })
      .del()
      .returning('*');

    if (!record) {
      throw new AppError('File not found', 404, 'FILE_NOT_FOUND');
    }

    await trx('submissions')
      .where({ id: submissionId })
      .update({ updated_at: trx.fn.now() });

    return record;
  });

  let cleanupPending = false;

  try {
    await storage.deleteFile(file.storage_file_id);
  } catch {
    cleanupPending = true;

    logger.error(
      { storageFileId: file.storage_file_id },
      'Evidence file cleanup required'
    );
  }

  return { cleanup_pending: cleanupPending };
}

async function finalizeSubmission(candidateId, submissionId) {
  return db.transaction(async (trx) => {
    const submission = await lockSubmission(trx, candidateId, submissionId);

    const files = await countEvidence(trx, 'submission_files', submissionId);

    const links = await countEvidence(trx, 'submission_links', submissionId);

    if (!submission.response_text?.trim() && !files && !links) {
      throw new AppError(
        'Provide assessment content or evidence before submitting',
        400,
        'EMPTY_SUBMISSION'
      );
    }

    const [updated] = await trx('submissions')
      .where({ id: submissionId })
      .update({
        status: 'submitted',
        submitted_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      })
      .returning('*');

    await recordAuditEvent(
      {
        actor_id: candidateId,
        actor_role: 'candidate',
        action: 'submission.finalize',
        resource_type: 'submission',
        resource_id: submissionId,
        outcome: 'success',
        metadata: { previous_status: 'draft', new_status: 'submitted' },
      },
      trx
    );

    return updated;
  });
}

module.exports = {
  uploadFile,
  getDownload,
  addLink,
  removeLink,
  removeFile,
  finalizeSubmission,
};
