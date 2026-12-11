const service = require('./accounts.service');
const sessionService = require('./session.service');
const passwordService = require('./password.service');
const verification = require('./verification.service');
const { successResponse } = require('../../utils/apiResponse');

async function register(req, res) {
  const user = await service.register(req.validated.body);

  return successResponse(res, {
    statusCode: 201,
    message: 'Account created. Email verification required.',
    data: user,
  });
}

async function login(req, res) {
  const result = await service.login(req.validated.body);

  res.set('Cache-Control', 'no-store');

  return successResponse(res, {
    message: 'Login successful',
    data: result,
  });
}

function profile(req, res) {
  res.set('Cache-Control', 'no-store');

  return successResponse(res, {
    message: 'Profile retrieved successfully',
    data: req.user,
  });
}

async function verifyEmail(req, res) {
  const { email, code, password } = req.validated.body;

  await verification.verify(email, code, password);

  return successResponse(res, {
    message: 'Email verified successfully. You can now log in.',
  });
}

async function resendOtp(req, res) {
  await verification.resend(req.validated.body.email);

  return successResponse(res, {
    message: 'If eligible, a verification code will be sent.',
  });
}

async function forgotPassword(req, res) {
  await passwordService.forgotPassword(req.validated.body.email);

  return successResponse(res, {
    message: 'If eligible, a password reset code will be sent.',
  });
}

async function resetPassword(req, res) {
  const { email, code, new_password } = req.validated.body;

  await passwordService.resetPassword(email, code, new_password);

  return successResponse(res, {
    message: 'Password reset successful. Please log in again.',
  });
}

async function changePassword(req, res) {
  const { current_password, new_password } = req.validated.body;

  await passwordService.changePassword(
    req.user.id,
    current_password,
    new_password
  );

  return successResponse(res, {
    message: 'Password changed successfully. Please log in again.',
  });
}

async function refresh(req, res) {
  const tokens = await sessionService.refreshSession(
    req.validated.body.refresh_token
  );

  res.set('Cache-Control', 'no-store');

  return successResponse(res, {
    message: 'Session refreshed successfully',
    data: tokens,
  });
}

async function logout(req, res) {
  await sessionService.revokeSession(req.user.id, req.sessionId);

  return successResponse(res, {
    message: 'Logged out successfully',
  });
}

async function logoutAll(req, res) {
  await sessionService.revokeAllSessions(req.user.id);

  return successResponse(res, {
    message: 'Logged out from all devices',
  });
}

module.exports = {
  refresh,
  logout,
  logoutAll,
  forgotPassword,
  resetPassword,
  changePassword,
  register,
  login,
  profile,
  verifyEmail,
  resendOtp,
};
