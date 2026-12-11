const crypto = require('node:crypto');

const SECOND_REVIEW_PERCENTAGE = 20;
const MODERATION_THRESHOLD = 10;

function requiresSecondReview(submissionId) {
  const hash = crypto.createHash('sha256').update(submissionId).digest();

  const bucket = hash.readUInt32BE(0) / 4294967296;

  return bucket < SECOND_REVIEW_PERCENTAGE / 100;
}

module.exports = {
  SECOND_REVIEW_PERCENTAGE,
  MODERATION_THRESHOLD,
  requiresSecondReview,
};
