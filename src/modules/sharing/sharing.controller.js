const sharing = require('./sharing.service');
const { successResponse } = require('../../utils/apiResponse');

async function createShare(req, res) {
  const data = await sharing.createShare(req.user.id, req.validated.body);

  return successResponse(res, {
    statusCode: 201,
    message: 'Report sharing credential created',
    data,
  });
}

async function listShares(req, res) {
  const data = await sharing.listShares(req.user.id, req.validated.query);

  return successResponse(res, {
    message: 'Report shares retrieved successfully',
    data,
  });
}

async function revokeShare(req, res) {
  const data = await sharing.revokeShare(
    req.user.id,
    req.validated.params.shareId
  );

  return successResponse(res, {
    message: 'Report sharing credential revoked',
    data,
  });
}

module.exports = {
  createShare,
  listShares,
  revokeShare,
};
