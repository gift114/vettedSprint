const definitions = [
  ['POST', '/accounts/register', 'account.register', 'user'],
  ['POST', '/accounts/login', 'account.login', 'user'],
  ['POST', '/accounts/verify-email', 'account.verify_email', 'user'],
  ['POST', '/accounts/resend-otp', 'account.resend_otp', 'user'],
  ['POST', '/accounts/forgot-password', 'account.forgot_password', 'user'],
  ['POST', '/accounts/reset-password', 'account.reset_password', 'user'],
  ['POST', '/accounts/change-password', 'account.change_password', 'user'],
  ['POST', '/accounts/refresh', 'account.refresh', 'session'],
  ['POST', '/accounts/logout', 'account.logout', 'session'],
  ['POST', '/accounts/logout-all', 'account.logout_all', 'session'],
  ['PATCH', '/accounts/users/:id/status', 'account.status_change', 'user'],

  ['POST', '/tasks', 'task.create', 'task'],
  ['POST', '/tasks/:taskId/versions', 'task.version_create', 'task'],
  [
    'PATCH',
    '/tasks/:taskId/versions/:versionId',
    'task.version_update',
    'task_version',
  ],
  [
    'PUT',
    '/tasks/:taskId/versions/:versionId/rubric',
    'rubric.save',
    'task_version',
  ],
  [
    'POST',
    '/tasks/:taskId/versions/:versionId/publish',
    'task.publish',
    'task_version',
  ],

  ['POST', '/submissions', 'submission.create', 'submission'],
  ['PATCH', '/submissions/:submissionId', 'submission.update', 'submission'],
  [
    'POST',
    '/submissions/:submissionId/files',
    'submission.file_upload',
    'submission',
  ],
  [
    'DELETE',
    '/submissions/:submissionId/files/:fileId',
    'submission.file_remove',
    'submission',
  ],
  [
    'POST',
    '/submissions/:submissionId/links',
    'submission.link_add',
    'submission',
  ],
  [
    'DELETE',
    '/submissions/:submissionId/links/:linkId',
    'submission.link_remove',
    'submission',
  ],
  [
    'POST',
    '/submissions/:submissionId/finalize',
    'submission.finalize',
    'submission',
  ],

  ['POST', '/assignments', 'assignment.create', 'assignment'],
  [
    'POST',
    '/assignments/:assignmentId/start',
    'assignment.start',
    'assignment',
  ],
  [
    'PUT',
    '/assignments/:assignmentId/scores',
    'assessment.score_save',
    'assignment',
  ],
  [
    'POST',
    '/assignments/:assignmentId/finalize',
    'assessment.finalize',
    'assignment',
  ],
  [
    'POST',
    '/results/:submissionId/moderate',
    'assessment.moderate',
    'submission',
  ],

  ['POST', '/reports', 'report.issue', 'report'],
  ['POST', '/reports/:reportId/pdf', 'report.pdf_generate', 'report'],
  ['GET', '/reports/:reportId/download', 'report.download', 'report'],

  ['POST', '/sharing', 'share.create', 'report_share'],
  ['POST', '/sharing/:shareId/revoke', 'share.revoke', 'report_share'],
  ['GET', '/employer/report', 'share.report_access', 'report_share'],
  ['GET', '/employer/download', 'share.pdf_access', 'report_share'],

  ['POST', '/verification/report', 'report.verify', 'report'],
];

const events = definitions.map(([method, path, action, resourceType]) => ({
  method,
  pattern: new RegExp(
    '^' + path.replace(/:[A-Za-z]+/g, '([^/]+)') + '/?$',
    'i'
  ),
  action,
  resourceType,
}));

function findAuditEvent(method, path) {
  return events.find(
    (event) => event.method === method && event.pattern.test(path)
  );
}

module.exports = { findAuditEvent };
